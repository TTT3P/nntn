import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

function asRecipes(document, label) {
  if (document !== null && typeof document === "object" && Array.isArray(document.recipes)) {
    return document.recipes;
  }
  if (label === "LEGACY" && document !== null && typeof document === "object" &&
    Array.isArray(document.tables?.recipes) && Array.isArray(document.tables?.sop_steps)) {
    const latestSopByRecipeId = new Map();
    const orderedSop = [...document.tables.sop_steps].sort((left, right) =>
      Number(right.version ?? 0) - Number(left.version ?? 0) ||
      String(right.updated_at ?? "").localeCompare(String(left.updated_at ?? ""), "en") ||
      Number(right.id ?? 0) - Number(left.id ?? 0));
    for (const sop of orderedSop) {
      if (!latestSopByRecipeId.has(sop.recipe_id)) latestSopByRecipeId.set(sop.recipe_id, sop);
    }
    return document.tables.recipes.map((recipe) => {
      const sop = latestSopByRecipeId.get(recipe.id);
      return {
        recipeCode: recipe.rcp_code,
        name: recipe.name,
        status: typeof sop?.status === "string" ? sop.status : "",
        version: sop?.version === null || sop?.version === undefined ? "" : String(sop.version),
        methodText: typeof sop?.steps_freeform === "string" ? sop.steps_freeform : null,
      };
    });
  }
  {
    throw new Error(`INVALID_${label}_DOCUMENT`);
  }
}

function requiredCode(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`INVALID_${label}_RECIPE_CODE`);
  }
  return value.trim();
}

function indexByCode(recipes, codeOf, label) {
  const index = new Map();
  for (const recipe of recipes) {
    const code = requiredCode(codeOf(recipe), label);
    if (index.has(code)) throw new Error(`DUPLICATE_${label}_RECIPE_CODE:${code}`);
    index.set(code, recipe);
  }
  return index;
}

function legacyMethod(recipe) {
  return typeof recipe.methodText === "string" && recipe.methodText.trim().length > 0
    ? recipe.methodText.trim()
    : null;
}

function v6Methods(recipe) {
  if (!Array.isArray(recipe.methodSteps)) return [];
  return recipe.methodSteps
    .map((step) => step?.instruction)
    .filter((instruction) => typeof instruction === "string" && instruction.trim().length > 0)
    .map((instruction) => instruction.trim());
}

export function buildSopMigrationAudit({ legacySnapshot, v6Document }) {
  const legacyRecipes = asRecipes(legacySnapshot, "LEGACY");
  const allV6Recipes = asRecipes(v6Document, "V6");
  const v6RecipesWithoutCode = allV6Recipes
    .filter((recipe) => typeof recipe?.code !== "string" || recipe.code.trim().length === 0)
    .map((recipe) => ({ recipeId: recipe?.recipeId ?? null, name: recipe?.name ?? "" }));
  const codedV6Recipes = allV6Recipes.filter((recipe) => typeof recipe?.code === "string" && recipe.code.trim().length > 0);

  const legacyByCode = indexByCode(legacyRecipes, (recipe) => recipe?.recipeCode, "LEGACY");
  const v6ByCode = indexByCode(codedV6Recipes, (recipe) => recipe?.code, "V6");
  const matchedCodes = [...legacyByCode.keys()].filter((code) => v6ByCode.has(code)).sort();
  const legacyOnlyRecipeCodes = [...legacyByCode.keys()].filter((code) => !v6ByCode.has(code)).sort();
  const v6OnlyRecipeCodes = [...v6ByCode.keys()].filter((code) => !legacyByCode.has(code)).sort();

  const legacyMethodCandidates = [];
  const manualMethodComparisons = [];
  const v6OnlyMethods = [];
  const missingMethodsBoth = [];

  for (const recipeCode of matchedCodes) {
    const legacy = legacyByCode.get(recipeCode);
    const v6 = v6ByCode.get(recipeCode);
    const legacyMethodText = legacyMethod(legacy);
    const v6MethodSteps = v6Methods(v6);

    if (legacyMethodText !== null && v6MethodSteps.length === 0) {
      legacyMethodCandidates.push({
        recipeCode,
        legacyName: typeof legacy.name === "string" ? legacy.name : "",
        v6Name: typeof v6.name === "string" ? v6.name : "",
        legacyStatus: typeof legacy.status === "string" ? legacy.status : "",
        legacyVersion: typeof legacy.version === "string" ? legacy.version : "",
        legacyMethodText,
      });
    } else if (legacyMethodText !== null && v6MethodSteps.length > 0) {
      manualMethodComparisons.push({ recipeCode, legacyMethodText, v6MethodSteps });
    } else if (legacyMethodText === null && v6MethodSteps.length > 0) {
      v6OnlyMethods.push({ recipeCode, v6MethodSteps });
    } else {
      missingMethodsBoth.push(recipeCode);
    }
  }

  return {
    schemaVersion: "legacy-sop-migration-audit-v1",
    summary: {
      legacyRecipes: legacyRecipes.length,
      v6Recipes: allV6Recipes.length,
      matchedRecipes: matchedCodes.length,
      legacyOnlyRecipes: legacyOnlyRecipeCodes.length,
      v6OnlyRecipes: v6OnlyRecipeCodes.length,
      v6RecipesWithoutCode: v6RecipesWithoutCode.length,
      legacyMethodCandidates: legacyMethodCandidates.length,
      manualMethodComparisons: manualMethodComparisons.length,
      v6OnlyMethods: v6OnlyMethods.length,
      missingMethodsBoth: missingMethodsBoth.length,
    },
    legacyOnlyRecipeCodes,
    v6OnlyRecipeCodes,
    v6RecipesWithoutCode,
    legacyMethodCandidates,
    manualMethodComparisons,
    v6OnlyMethods,
    missingMethodsBoth,
  };
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (!["--legacy", "--v6", "--out"].includes(flag)) throw new Error(`UNKNOWN_ARGUMENT:${flag}`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`MISSING_VALUE:${flag}`);
    options[flag.slice(2)] = value;
    index += 1;
  }
  for (const name of ["legacy", "v6", "out"]) {
    if (typeof options[name] !== "string") throw new Error(`MISSING_ARGUMENT:--${name}`);
  }
  return options;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [legacyBytes, v6Bytes] = await Promise.all([readFile(options.legacy), readFile(options.v6)]);
  const audit = buildSopMigrationAudit({
    legacySnapshot: JSON.parse(legacyBytes.toString("utf8")),
    v6Document: JSON.parse(v6Bytes.toString("utf8")),
  });
  const report = {
    ...audit,
    inputs: {
      legacyPath: options.legacy,
      legacySha256: sha256(legacyBytes),
      v6Path: options.v6,
      v6Sha256: sha256(v6Bytes),
    },
  };
  await writeFile(options.out, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report.summary)}\n${options.out}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
