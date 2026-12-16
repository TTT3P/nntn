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
  const allowed = new Set(["--structured-origin", "--legacy", "--output"]);
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["structured-origin", "legacy", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

function countsBy(values, key) {
  return Object.fromEntries([...new Set(values.map((value) => value[key]))].sort()
    .map((state) => [state, values.filter((value) => value[key] === state).length]));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [structuredBytes, legacyBytes] = await Promise.all([
    readFile(options["structured-origin"]),
    readFile(options.legacy),
  ]);
  const structured = JSON.parse(structuredBytes.toString("utf8"));
  const legacy = JSON.parse(legacyBytes.toString("utf8"));
  const recipeByCode = new Map(legacy.tables.recipes.map((recipe) => [recipe.rcp_code, recipe]));
  const loader = await createServer({
    root: moduleRoot,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  try {
    const { compareCompiledLegacyQuantities } = await loader.ssrLoadModule(
      "/src/migration/cookbookOrigin/compareCompiledLegacyQuantities.ts",
    );
    const recipes = structured.recipes.map((recipe) => {
      const latest = recipe.sourceRecords.find(({ selectedAsLatestCompiledBaseline }) =>
        selectedAsLatestCompiledBaseline) ?? null;
      const legacyRecipe = recipeByCode.get(recipe.recipeCode) ?? null;
      const legacyLines = legacyRecipe === null ? [] : legacy.tables.bom_items
        .filter(({ recipe_id }) => recipe_id === legacyRecipe.id);
      return compareCompiledLegacyQuantities({
        recipeCode: recipe.recipeCode,
        compiledQuantities: latest?.quantities ?? [],
        legacyLines,
      });
    });
    const comparisons = recipes.flatMap(({ comparisons: values }) => values);
    const unmatchedLegacyRows = recipes.flatMap((recipe) => recipe.unmatchedLegacyRows);
    const report = {
      schemaVersion: "compiled-legacy-quantity-comparison-v1",
      policy: {
        lineMatch: "recipe_code_plus_explicit_line_number_only",
        ingredientIdentity: "never_approved_by_display_name",
        reverseConversion: "forbidden",
        legacyLineage: "legacy_derived_untraced_until_conversion_evidence_is_approved",
      },
      inputHashes: {
        structuredOriginSha256: sha256(structuredBytes),
        legacySha256: sha256(legacyBytes),
      },
      summary: {
        compiledQuantityCandidates: comparisons.length,
        matchStates: countsBy(comparisons, "matchState"),
        valueComparisons: countsBy(comparisons, "valueComparison"),
        unmatchedLegacyRows: unmatchedLegacyRows.length,
      },
      recipes,
    };
    await mkdir(dirname(options.output), { recursive: true });
    await writeFile(options.output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    process.stdout.write(`${JSON.stringify(report.summary)}\n${options.output}\n`);
  } finally {
    await loader.close();
  }
}

await main();
