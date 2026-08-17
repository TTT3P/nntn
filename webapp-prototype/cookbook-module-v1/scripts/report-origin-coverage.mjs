import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const moduleRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function parseArgs(args) {
  const values = {};
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!["--catalog", "--v6", "--manifest", "--extraction", "--output"].includes(flag) || !value) {
      throw new Error("Usage: --catalog <path> --v6 <path> --manifest <path> --extraction <path> --output <path>");
    }
    if (values[flag] !== undefined) throw new Error(`Duplicate argument: ${flag}`);
    values[flag] = value;
  }
  for (const flag of ["--catalog", "--v6", "--manifest", "--extraction", "--output"]) {
    if (!values[flag]) throw new Error(`Missing required argument: ${flag}`);
  }
  return Object.fromEntries(Object.entries(values).map(([flag, path]) => [flag, resolve(path)]));
}

async function main() {
  const paths = parseArgs(process.argv.slice(2));
  const [catalogBytes, v6Bytes, manifestBytes, extractionBytes] = await Promise.all([
    readFile(paths["--catalog"]),
    readFile(paths["--v6"]),
    readFile(paths["--manifest"]),
    readFile(paths["--extraction"]),
  ]);
  const catalog = JSON.parse(catalogBytes.toString("utf8"));
  const v6 = JSON.parse(v6Bytes.toString("utf8"));
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const extraction = JSON.parse(extractionBytes.toString("utf8"));
  if (manifest.catalog?.sha256 !== sha256(catalogBytes) ||
    extraction.manifestSha256 !== sha256(manifestBytes)) {
    throw new Error("ORIGIN_COVERAGE_INPUT_HASH_MISMATCH");
  }

  const loader = await createServer({
    root: moduleRoot,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  try {
    const { mapOriginRecipeIdentity } = await loader.ssrLoadModule(
      "/src/migration/cookbookOrigin/mapOriginRecipeIdentity.ts",
    );
    const report = mapOriginRecipeIdentity({
      catalog,
      v6Recipes: v6.recipes.map(({ recipeId, code, name }) => ({ recipeId, code, name })),
      artifacts: manifest.entries,
      extractions: extraction.results,
    });
    const catalogTotal = Object.values(report.counts).reduce((sum, count) => sum + count, 0);
    if (catalog.length !== 85 || catalogTotal !== 85 || v6.recipes.length !== 87 ||
      report.v6OnlyEntries.length !== 2) {
      throw new Error("ORIGIN_COVERAGE_TOTAL_MISMATCH");
    }

    const output = {
      schemaVersion: 1,
      inputHashes: {
        catalogSha256: sha256(catalogBytes),
        v6Sha256: sha256(v6Bytes),
        manifestSha256: sha256(manifestBytes),
        extractionSha256: sha256(extractionBytes),
      },
      denominators: { catalog: 85, v6Only: 2 },
      ...report,
    };
    await mkdir(dirname(paths["--output"]), { recursive: true });
    await writeFile(paths["--output"], `${JSON.stringify(output, null, 2)}\n`, "utf8");
  } finally {
    await loader.close();
  }
}

await main();
