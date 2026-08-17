import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createServer } from "vite";

const executeFile = promisify(execFile);
const moduleRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function parseArgs(args) {
  const values = {};
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!["--root", "--manifest", "--output", "--pdftotext"].includes(flag) || !value) {
      throw new Error("Usage: --root <path> --manifest <path> --output <path> --pdftotext <path>");
    }
    if (values[flag] !== undefined) throw new Error(`Duplicate argument: ${flag}`);
    values[flag] = value;
  }
  for (const required of ["--root", "--manifest", "--output", "--pdftotext"]) {
    if (!values[required]) throw new Error(`Missing required argument: ${required}`);
  }
  return {
    root: resolve(values["--root"]),
    manifestPath: resolve(values["--manifest"]),
    outputPath: resolve(values["--output"]),
    pdfToTextPath: resolve(values["--pdftotext"]),
  };
}

async function pdfText(pdfToTextPath, sourcePath) {
  const { stdout } = await executeFile(
    pdfToTextPath,
    ["-layout", "-enc", "UTF-8", sourcePath, "-"],
    { encoding: "utf8", maxBuffer: 100 * 1024 * 1024 },
  );
  return stdout;
}

async function main() {
  const { root, manifestPath, outputPath, pdfToTextPath } = parseArgs(process.argv.slice(2));
  const manifestBytes = await readFile(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  if (!Array.isArray(manifest.entries)) throw new Error("INVALID_ORIGIN_MANIFEST");

  const loader = await createServer({
    root: moduleRoot,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  try {
    const [{ extractDocxOrigin }, { extractTextOrigin }] = await Promise.all([
      loader.ssrLoadModule("/src/migration/cookbookOrigin/adapters/extractDocxOrigin.ts"),
      loader.ssrLoadModule("/src/migration/cookbookOrigin/adapters/extractTextOrigin.ts"),
    ]);
    const results = [];
    for (const artifact of manifest.entries) {
      const extension = extname(artifact.relativePath).toLowerCase();
      if (![".docx", ".pdf", ".md", ".txt"].includes(extension)) {
        results.push({
          sourceId: artifact.sourceId,
          status: "skipped_unsupported",
          reason: `UNSUPPORTED_MEDIA_TYPE:${artifact.mediaType}`,
          blocks: [],
        });
        continue;
      }
      const sourcePath = resolve(root, artifact.relativePath);
      if (!sourcePath.startsWith(`${root}${sep}`)) throw new Error("SOURCE_PATH_ESCAPES_ROOT");
      const bytes = new Uint8Array(await readFile(sourcePath));
      if (extension === ".docx") {
        results.push(await extractDocxOrigin({ artifact, bytes }));
      } else {
        results.push(await extractTextOrigin({
          artifact,
          bytes,
          ...(extension === ".pdf" ? { pdfText: await pdfText(pdfToTextPath, sourcePath) } : {}),
        }));
      }
    }

    const sourceIdByPath = new Map(manifest.entries.map(({ sourceId, relativePath }) =>
      [relativePath, sourceId]));
    const transcriptSourceId = sourceIdByPath.get("original-scan/2026-08-02_ถอดลายมือ.md");
    const handwrittenScanSourceId = sourceIdByPath.get("original-scan/2026-08-02_ลายมือครัว-23หน้า.pdf");
    const relationships = transcriptSourceId && handwrittenScanSourceId
      ? [{
        relationshipId: "handwriting-transcript-to-23-page-scan",
        type: "transcription_of",
        transcriptSourceId,
        artifactSourceId: handwrittenScanSourceId,
        reviewState: "needs_review",
        reviewRequirement: "page_level",
      }]
      : [];

    const output = {
      schemaVersion: 1,
      manifestSha256: sha256(manifestBytes),
      relationships,
      results,
    };
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  } finally {
    await loader.close();
  }
}

await main();
