import { execFile as execFileCallback } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function pageNumber(fileName) {
  return Number(/-(\d+)\.png$/u.exec(fileName)?.[1] ?? NaN);
}

export async function captureScanOcrCandidates({
  root,
  manifest,
  structuredOrigin,
  pdftoppmPath,
  tesseractPath,
  tessdataPath,
}) {
  const rootPath = await realpath(root);
  const artifactById = new Map(manifest.entries.map((entry) => [entry.sourceId, entry]));
  const sources = [];

  for (const gap of structuredOrigin.needsTranscription) {
    const artifact = artifactById.get(gap.sourceId);
    if (artifact?.sourceClass !== "kitchen_scan") {
      throw new Error(`OCR_SOURCE_NOT_A_KITCHEN_SCAN:${gap.sourceId}`);
    }
    const sourcePath = await realpath(resolve(rootPath, artifact.relativePath));
    if (!sourcePath.startsWith(`${rootPath}${sep}`)) {
      throw new Error(`OCR_SOURCE_OUTSIDE_ROOT:${gap.sourceId}`);
    }
    const sourceBytes = await readFile(sourcePath);
    if (sha256(sourceBytes) !== artifact.sha256) {
      throw new Error(`SCAN_SOURCE_HASH_MISMATCH:${gap.sourceId}`);
    }

    const renderDirectory = await mkdtemp(join(tmpdir(), "nntn-cookbook-ocr-"));
    try {
      await execFile(pdftoppmPath, ["-r", "220", "-png", sourcePath, join(renderDirectory, "page")], {
        maxBuffer: 20 * 1024 * 1024,
      });
      const renderedPages = (await readdir(renderDirectory))
        .filter((fileName) => /^page-\d+\.png$/u.test(fileName))
        .sort((left, right) => pageNumber(left) - pageNumber(right));
      if (renderedPages.length === 0) throw new Error(`OCR_RENDER_PRODUCED_NO_PAGES:${gap.sourceId}`);

      const pages = [];
      for (const fileName of renderedPages) {
        const { stdout } = await execFile(tesseractPath, [
          join(renderDirectory, fileName),
          "stdout",
          "-l",
          "tha+eng",
          "--psm",
          "4",
        ], {
          env: { ...process.env, TESSDATA_PREFIX: tessdataPath },
          encoding: "utf8",
          maxBuffer: 20 * 1024 * 1024,
        });
        pages.push({
          evidenceId: `${artifact.sourceId}:ocr:page:${pageNumber(fileName)}`,
          pageNumber: pageNumber(fileName),
          evidenceKind: "ocr_candidate_transcript",
          rawOcrText: stdout.replaceAll("\r\n", "\n").trimEnd(),
          reviewState: "needs_review",
        });
      }
      sources.push({
        sourceId: artifact.sourceId,
        relativePath: artifact.relativePath,
        authorityRank: artifact.authorityRank,
        sourceSha256: artifact.sha256,
        assignmentState: "unassigned",
        pages,
      });
    } finally {
      await rm(renderDirectory, { recursive: true, force: true });
    }
  }

  const [thaiModel, englishModel, version] = await Promise.all([
    readFile(join(tessdataPath, "tha.traineddata")),
    readFile(join(tessdataPath, "eng.traineddata")),
    execFile(tesseractPath, ["--version"], { encoding: "utf8" }),
  ]);
  sources.sort((left, right) => left.sourceId.localeCompare(right.sourceId, "en"));
  const pages = sources.flatMap((source) => source.pages);
  return {
    schemaVersion: "cookbook-scan-ocr-candidates-v1",
    policy: {
      automaticApproval: "forbidden",
      recipeAssignment: "forbidden_without_owner_review",
      rawPdfAuthority: "preserved",
      ocrRole: "candidate_transcript_only",
    },
    engine: {
      version: version.stdout.split("\n", 1)[0],
      languages: ["tha", "eng"],
      pageSegmentationMode: 4,
      renderDpi: 220,
      thaiModelSha256: sha256(thaiModel),
      englishModelSha256: sha256(englishModel),
    },
    summary: {
      sources: sources.length,
      pages: pages.length,
      nonEmptyPages: pages.filter(({ rawOcrText }) => rawOcrText.length > 0).length,
    },
    sources,
  };
}

function parseArgs(argv) {
  const options = {};
  const allowed = new Set([
    "--root", "--manifest", "--structured-origin", "--pdftoppm",
    "--tesseract", "--tessdata", "--output",
  ]);
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) {
      throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    }
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["root", "manifest", "structured-origin", "pdftoppm", "tesseract", "tessdata", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [manifestBytes, structuredBytes] = await Promise.all([
    readFile(options.manifest),
    readFile(options["structured-origin"]),
  ]);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const structuredOrigin = JSON.parse(structuredBytes.toString("utf8"));
  if (structuredOrigin.inputHashes?.manifestSha256 !== sha256(manifestBytes)) {
    throw new Error("OCR_INPUT_HASH_MISMATCH");
  }
  const report = {
    ...await captureScanOcrCandidates({
      root: options.root,
      manifest,
      structuredOrigin,
      pdftoppmPath: options.pdftoppm,
      tesseractPath: options.tesseract,
      tessdataPath: options.tessdata,
    }),
    inputHashes: {
      manifestSha256: sha256(manifestBytes),
      structuredOriginSha256: sha256(structuredBytes),
    },
  };
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(report.summary)}\n${options.output}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
