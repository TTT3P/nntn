import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { parseCookbookV6 } from "../src/domain/cookbookV6/parseCookbookV6.ts";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function configurationIssuesFor(recipe, recipeById) {
  if (recipe.recordRole !== "menu_config") return [];
  const issues = [];
  const requireOneParent = (code) => {
    if (recipe.parentRecipeIds.length !== 1) issues.push({ recipeId: recipe.recipeId, code });
  };
  if (recipe.configKind === null) {
    issues.push({ recipeId: recipe.recipeId, code: "configuration_kind_required" });
  } else if (recipe.configKind === "size" || recipe.configKind === "portion") {
    requireOneParent("portion_parent_required");
    if (recipe.portionSpec === null) issues.push({ recipeId: recipe.recipeId, code: "portion_spec_required" });
  } else if (recipe.configKind === "set") {
    if (recipe.parentRecipeIds.length > 0) issues.push({ recipeId: recipe.recipeId, code: "set_parent_forbidden" });
    if (recipe.components.length === 0) issues.push({ recipeId: recipe.recipeId, code: "set_components_required" });
  } else if (recipe.configKind === "variant") {
    requireOneParent("variant_parent_required");
    if (recipe.variantAxis === null) issues.push({ recipeId: recipe.recipeId, code: "variant_axis_required" });
    if (recipe.variantValue.trim() === "") issues.push({ recipeId: recipe.recipeId, code: "variant_value_required" });
  } else if (recipe.configKind === "costing_aggregate" && recipe.parentRecipeIds.length > 0) {
    issues.push({ recipeId: recipe.recipeId, code: "costing_aggregate_parent_forbidden" });
  }
  for (const dependencyRecipeId of recipe.parentRecipeIds) {
    const dependency = recipeById.get(dependencyRecipeId);
    if (dependency?.active !== true) {
      issues.push({ recipeId: recipe.recipeId, code: "dependency_inactive", dependencyRecipeId });
    } else if ((recipe.configKind === "size" || recipe.configKind === "portion" || recipe.configKind === "variant") &&
      dependency.recordRole === "menu_config") {
      issues.push({ recipeId: recipe.recipeId, code: "parent_must_be_recipe_master", dependencyRecipeId });
    }
  }
  for (const { recipeId: dependencyRecipeId } of recipe.components) {
    if (recipeById.get(dependencyRecipeId)?.active !== true) {
      issues.push({ recipeId: recipe.recipeId, code: "dependency_inactive", dependencyRecipeId });
    }
  }
  return issues;
}

export function checkPhase1Readiness({ document: rawDocument, manifest }) {
  const document = parseCookbookV6(rawDocument);
  if (manifest?.schemaVersion !== "cookbook-v6-owner-acceptance-v1" || !Array.isArray(manifest.entries)) {
    throw new Error("INVALID_ACCEPTANCE_MANIFEST");
  }
  const entries = manifest.entries;
  const entryById = new Map(entries.map((entry) => [entry.recipeId, entry]));
  if (entryById.size !== entries.length) throw new Error("DUPLICATE_MANIFEST_RECIPE");
  const recipeById = new Map(document.recipes.map((recipe) => [recipe.recipeId, recipe]));
  const missingRecipeIds = entries.filter(({ recipeId }) => !recipeById.has(recipeId)).map(({ recipeId }) => recipeId);
  const unexpectedRecipeIds = document.recipes.filter(({ recipeId }) => !entryById.has(recipeId)).map(({ recipeId }) => recipeId);
  const identityMismatchIds = entries.filter((entry) => {
    const recipe = recipeById.get(entry.recipeId);
    return recipe !== undefined && (recipe.name !== entry.name || recipe.active !== entry.active);
  }).map(({ recipeId }) => recipeId);
  const expectedIngredients = entries.reduce((sum, entry) => {
    if (!Number.isInteger(entry.ingredientCount) || entry.ingredientCount < 0) throw new Error("INVALID_MANIFEST_INGREDIENT_COUNT");
    return sum + entry.ingredientCount;
  }, 0);
  const actualIngredients = document.recipes.reduce((sum, recipe) => sum + recipe.ingredients.length, 0);
  const accepted = document.recipes.filter((recipe) => entryById.get(recipe.recipeId)?.acceptanceState === "accepted_candidate");
  const issueRecipeIds = new Set();
  const issues = {
    unresolvedDecisionLines: [],
    missingProvenanceLines: [],
    unresolvedBlockers: [],
    canonicalDraftRecipeIds: [],
    missingMethodRecipeIds: [],
    missingYieldRecipeIds: [],
    configurationIssues: [],
    notReadyRecipeIds: [],
  };
  const directIssueById = new Map();
  for (const recipe of accepted) {
    let hasIssue = false;
    for (const line of recipe.ingredients.filter(({ active }) => active)) {
      if (line.decisionStatus === "needs_review" || line.decisionStatus === "conflict") {
        issues.unresolvedDecisionLines.push({ recipeId: recipe.recipeId, lineId: line.lineId, decisionStatus: line.decisionStatus });
        hasIssue = true;
      }
      if (line.selectedSource === null || line.selectedSource.trim() === "") {
        issues.missingProvenanceLines.push({ recipeId: recipe.recipeId, lineId: line.lineId });
        hasIssue = true;
      }
    }
    const unresolved = recipe.blockers.filter(({ resolved }) => !resolved);
    issues.unresolvedBlockers.push(...unresolved.map(({ code, message }) => ({ recipeId: recipe.recipeId, code, message })));
    hasIssue ||= unresolved.length > 0;
    const methodNotApplicable = recipe.blockers.some(({ code, resolved, resolutionKind }) =>
      code === "missing_method" && resolved && resolutionKind === "not_applicable");
    if (recipe.recordRole === undefined) {
      issues.configurationIssues.push({ recipeId: recipe.recipeId, code: "record_role_required" });
      hasIssue = true;
    }
    if (recipe.recordRole === "menu_config") {
      const configurationIssues = configurationIssuesFor(recipe, recipeById);
      issues.configurationIssues.push(...configurationIssues);
      hasIssue ||= configurationIssues.length > 0;
    } else {
      if (recipe.methodSteps.length === 0 && !methodNotApplicable) {
        issues.missingMethodRecipeIds.push(recipe.recipeId); hasIssue = true;
      }
      if (recipe.yieldText.trim() === "") {
        issues.missingYieldRecipeIds.push(recipe.recipeId); hasIssue = true;
      }
    }
    if (recipe.reviewState.toUpperCase() === "DRAFT") {
      issues.canonicalDraftRecipeIds.push(recipe.recipeId); hasIssue = true;
    }
    if (hasIssue) issueRecipeIds.add(recipe.recipeId);
    directIssueById.set(recipe.recipeId, hasIssue);
  }
  const acceptedById = new Map(accepted.map((recipe) => [recipe.recipeId, recipe]));
  const readinessById = new Map();
  const isRecipeReady = (recipeId) => {
    if (readinessById.has(recipeId)) return readinessById.get(recipeId);
    const recipe = acceptedById.get(recipeId);
    if (recipe === undefined || directIssueById.get(recipeId) === true) {
      readinessById.set(recipeId, false); return false;
    }
    const dependencies = recipe.recordRole === "menu_config"
      ? recipe.configKind === "set"
        ? recipe.components.map(({ recipeId: componentRecipeId }) => componentRecipeId)
        : recipe.parentRecipeIds
      : [];
    const ready = dependencies.every(isRecipeReady);
    readinessById.set(recipeId, ready);
    return ready;
  };
  for (const recipe of accepted.filter(({ recordRole }) => recordRole === "menu_config")) {
    const dependencies = recipe.configKind === "set"
      ? recipe.components.map(({ recipeId }) => recipeId)
      : recipe.parentRecipeIds;
    for (const dependencyRecipeId of dependencies) {
      if (!isRecipeReady(dependencyRecipeId) &&
        !issues.configurationIssues.some((issue) => issue.recipeId === recipe.recipeId &&
          issue.dependencyRecipeId === dependencyRecipeId)) {
        issues.configurationIssues.push({ recipeId: recipe.recipeId, code: "dependency_not_ready", dependencyRecipeId });
        issueRecipeIds.add(recipe.recipeId);
      }
    }
  }
  issues.notReadyRecipeIds.push(...issueRecipeIds);
  const countMismatch = manifest.counts?.recipes !== document.recipes.length ||
    manifest.counts?.active !== document.recipes.filter(({ active }) => active).length ||
    manifest.counts?.ingredients !== actualIngredients || expectedIngredients !== actualIngredients;
  const counts = {
    recipes: document.recipes.length,
    activeRecipes: document.recipes.filter(({ active }) => active).length,
    acceptedRecipes: accepted.length,
    deferredRecipes: entries.filter(({ acceptanceState }) => acceptanceState === "explicitly_deferred").length,
    retiredRecipes: entries.filter(({ acceptanceState }) => acceptanceState === "retired_lineage").length,
    ingredients: actualIngredients,
    unresolvedDecisions: issues.unresolvedDecisionLines.length,
    missingProvenance: issues.missingProvenanceLines.length,
    unresolvedBlockers: issues.unresolvedBlockers.length,
    canonicalDraftRecipes: issues.canonicalDraftRecipeIds.length,
    missingMethods: issues.missingMethodRecipeIds.length,
    missingYields: issues.missingYieldRecipeIds.length,
    configurationIssues: issues.configurationIssues.length,
    notReadyRecipes: issueRecipeIds.size,
  };
  const ready = !countMismatch && missingRecipeIds.length === 0 && unexpectedRecipeIds.length === 0 &&
    identityMismatchIds.length === 0 && Object.entries(counts).every(([key, value]) =>
      !["unresolvedDecisions", "missingProvenance", "unresolvedBlockers", "canonicalDraftRecipes", "missingMethods", "missingYields", "configurationIssues", "notReadyRecipes"].includes(key) || value === 0);
  return { schemaVersion: "cookbook-phase1-readiness-v1", ready, countMismatch, missingRecipeIds, unexpectedRecipeIds, identityMismatchIds, counts, issues };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [inputBytes, manifestBytes] = await Promise.all([readFile(options.input), readFile(options.manifest)]);
  const receipt = checkPhase1Readiness({ document: JSON.parse(inputBytes), manifest: JSON.parse(manifestBytes) });
  const output = { ...receipt, inputs: { cookbookSha256: sha256(inputBytes), manifestSha256: sha256(manifestBytes) } };
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, `${JSON.stringify(output, null, 2)}\n`);
  console.log(JSON.stringify(output, null, 2));
  if (!receipt.ready) process.exitCode = 1;
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index]; const value = argv[index + 1];
    if (!["--input", "--manifest", "--output"].includes(flag) || !value || value.startsWith("--")) throw new Error(`INVALID_ARGUMENT:${flag}`);
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["input", "manifest", "output"]) if (!options[key]) throw new Error(`MISSING_ARGUMENT:${key}`);
  return options;
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? "")).href) {
  main().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
