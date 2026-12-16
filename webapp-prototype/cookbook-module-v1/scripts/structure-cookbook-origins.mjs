import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const moduleRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function parseArgs(argv) {
  const options = {};
  const allowed = new Set(["--manifest", "--extraction", "--coverage", "--owner-decisions", "--output"]);
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["manifest", "extraction", "coverage", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [manifestBytes, extractionBytes, coverageBytes, ownerDecisionBytes] = await Promise.all([
    readFile(options.manifest),
    readFile(options.extraction),
    readFile(options.coverage),
    options["owner-decisions"] === undefined ? null : readFile(options["owner-decisions"]),
  ]);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const extraction = JSON.parse(extractionBytes.toString("utf8"));
  const coverage = JSON.parse(coverageBytes.toString("utf8"));
  const ownerDecisions = ownerDecisionBytes === null
    ? { decisions: [] }
    : JSON.parse(ownerDecisionBytes.toString("utf8"));
  if (extraction.manifestSha256 !== sha256(manifestBytes) ||
    coverage.inputHashes?.manifestSha256 !== sha256(manifestBytes) ||
    coverage.inputHashes?.extractionSha256 !== sha256(extractionBytes)) {
    throw new Error("STRUCTURED_ORIGIN_INPUT_HASH_MISMATCH");
  }

  const loader = await createServer({
    root: moduleRoot,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  try {
    const { structureOriginRecipeEvidence } = await loader.ssrLoadModule(
      "/src/migration/cookbookOrigin/structureOriginRecipeEvidence.ts",
    );
    const report = structureOriginRecipeEvidence({
      artifacts: manifest.entries,
      extractions: extraction.results,
      relationships: extraction.relationships,
      coverageEntries: coverage.catalogEntries,
      ownerSourceIdentityDecisions: ownerDecisions.decisions,
    });
    const output = {
      schemaVersion: "cookbook-structured-origin-evidence-v1",
      inputHashes: {
        manifestSha256: sha256(manifestBytes),
        extractionSha256: sha256(extractionBytes),
        coverageSha256: sha256(coverageBytes),
        ...(ownerDecisionBytes === null ? {} : { ownerDecisionsSha256: sha256(ownerDecisionBytes) }),
      },
      ...report,
    };
    await mkdir(dirname(options.output), { recursive: true });
    await writeFile(options.output, `${JSON.stringify(output, null, 2)}\n`, "utf8");
    process.stdout.write(`${JSON.stringify(output.summary)}\n${options.output}\n`);
  } finally {
    await loader.close();
  }
}

await main();
