import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function canonicalBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function requiredArray(value, code) {
  if (!Array.isArray(value)) throw new Error(code);
  return value;
}

export function buildOwnerV6Acceptance({ dryRun, decisionSet, dryRunSha256, decisionSetSha256 }) {
  if (dryRun?.schemaVersion !== "cookbook-origin-v6-dry-run-v1" || dryRun.writeOperation !== "none" ||
    dryRun.v6SourceBytesChanged !== false || dryRun.scope?.databaseWrite !== false ||
    dryRun.scope?.publication !== false || dryRun.scope?.deployment !== false) {
    throw new Error("SAFE_OWNER_DRY_RUN_REQUIRED");
  }
  if (requiredArray(dryRun.unresolved, "DRY_RUN_UNRESOLVED_REQUIRED").length !== 0 ||
    requiredArray(dryRun.scope?.unmappedDecisionIds, "UNMAPPED_DECISIONS_REQUIRED").length !== 0) {
    throw new Error("OWNER_DRY_RUN_MUST_BE_FULLY_MAPPED");
  }
  if (dryRun.inputHashes?.ownerDecisionSha256 !== decisionSetSha256) {
    throw new Error("OWNER_DECISION_HASH_MISMATCH");
  }

  const recipes = requiredArray(dryRun.proposedDocument?.recipes, "V6_RECIPES_REQUIRED");
  if (recipes.length !== 87) throw new Error("V6_87_RECIPE_MANIFEST_REQUIRED");
  const recipeIds = recipes.map(({ recipeId }) => recipeId);
  if (recipeIds.some((recipeId) => typeof recipeId !== "string" || recipeId.length === 0) ||
    new Set(recipeIds).size !== recipeIds.length) throw new Error("V6_RECIPE_IDENTITY_INVALID");

  const decisions = requiredArray(decisionSet?.decisions, "OWNER_DECISIONS_REQUIRED");
  const decisionsByRecipe = new Map(recipeIds.map((recipeId) => [recipeId, []]));
  for (const decision of decisions) {
    for (const recipeCode of requiredArray(decision.recipeCodes, "OWNER_DECISION_RECIPE_CODES_REQUIRED")) {
      decisionsByRecipe.get(recipeCode)?.push(decision.decisionId);
    }
  }
  const uncoveredRecipeIds = [...decisionsByRecipe]
    .filter(([, decisionIds]) => decisionIds.length === 0)
    .map(([recipeId]) => recipeId);
  if (uncoveredRecipeIds.length !== 0) {
    throw new Error(`UNCOVERED_V6_RECIPES:${uncoveredRecipeIds.join(",")}`);
  }

  const deferredDecisionIds = new Set(requiredArray(
    dryRun.scope?.deferredDecisionIds,
    "DEFERRED_DECISIONS_REQUIRED",
  ));
  const deferredRecipeIds = new Set();
  for (const decision of decisions) {
    if (!deferredDecisionIds.has(decision.decisionId)) continue;
    const explicitRecipeIds = requiredArray(
      decision.selectedValue?.deferredRecipeIds,
      `DEFERRED_RECIPE_IDS_REQUIRED:${decision.decisionId}`,
    );
    for (const recipeId of explicitRecipeIds) {
      if (!decisionsByRecipe.has(recipeId)) throw new Error(`UNKNOWN_DEFERRED_RECIPE:${recipeId}`);
      deferredRecipeIds.add(recipeId);
    }
  }

  const candidateBytes = canonicalBytes(dryRun.proposedDocument);
  const candidateSha256 = sha256(candidateBytes);
  if (candidateSha256 !== dryRun.afterSha256) throw new Error("V6_CANDIDATE_HASH_MISMATCH");

  const entries = [...recipes]
    .sort((left, right) => left.recipeId.localeCompare(right.recipeId, "en"))
    .map((recipe) => ({
      recipeId: recipe.recipeId,
      name: recipe.name,
      active: recipe.active,
      ingredientCount: requiredArray(recipe.ingredients, `V6_RECIPE_INGREDIENTS_REQUIRED:${recipe.recipeId}`).length,
      acceptanceState: recipe.active === false
        ? "retired_lineage"
        : deferredRecipeIds.has(recipe.recipeId)
          ? "explicitly_deferred"
          : "accepted_candidate",
      sourceReviewState: recipe.reviewState,
      decisionIds: [...decisionsByRecipe.get(recipe.recipeId)].sort(),
    }));
  const counts = {
    recipes: entries.length,
    ingredients: entries.reduce((sum, { ingredientCount }) => sum + ingredientCount, 0),
    active: entries.filter(({ active }) => active).length,
    acceptedCandidate: entries.filter(({ acceptanceState }) => acceptanceState === "accepted_candidate").length,
    explicitlyDeferred: entries.filter(({ acceptanceState }) => acceptanceState === "explicitly_deferred").length,
    retiredLineage: entries.filter(({ acceptanceState }) => acceptanceState === "retired_lineage").length,
  };
  if (counts.active !== 85 || counts.retiredLineage !== 2 ||
    counts.acceptedCandidate + counts.explicitlyDeferred !== counts.active) {
    throw new Error("V6_ACCEPTANCE_COUNTS_DRIFT");
  }

  const manifest = {
    schemaVersion: "cookbook-v6-owner-acceptance-v1",
    manifestId: "owner-v6-candidate-2026-08-17",
    inputs: {
      dryRunSha256,
      ownerDecisionSha256: decisionSetSha256,
      baseV6Sha256: dryRun.beforeSha256,
      candidateV6Sha256: candidateSha256,
    },
    safety: {
      writeOperation: "none",
      realV6SourceChanged: false,
      databaseWrite: false,
      publication: false,
      deployment: false,
    },
    counts,
    deferredDecisionIds: [...deferredDecisionIds].sort(),
    entries,
  };
  return { manifest, candidateBytes };
}

function parseArgs(argv) {
  const allowed = new Set(["--dry-run", "--owner-decisions", "--manifest-output", "--candidate-output"]);
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) throw new Error(`INVALID_ARGUMENT:${flag}`);
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["dry-run", "owner-decisions", "manifest-output", "candidate-output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [dryRunBytes, decisionSetBytes] = await Promise.all([
    readFile(options["dry-run"]),
    readFile(options["owner-decisions"]),
  ]);
  const { manifest, candidateBytes } = buildOwnerV6Acceptance({
    dryRun: JSON.parse(dryRunBytes.toString("utf8")),
    decisionSet: JSON.parse(decisionSetBytes.toString("utf8")),
    dryRunSha256: sha256(dryRunBytes),
    decisionSetSha256: sha256(decisionSetBytes),
  });
  const manifestBytes = canonicalBytes(manifest);
  await Promise.all([
    mkdir(dirname(options["manifest-output"]), { recursive: true }),
    mkdir(dirname(options["candidate-output"]), { recursive: true }),
  ]);
  await Promise.all([
    writeFile(options["manifest-output"], manifestBytes),
    writeFile(options["candidate-output"], candidateBytes),
  ]);
  process.stdout.write(`${JSON.stringify({
    recipes: manifest.counts.recipes,
    acceptedCandidate: manifest.counts.acceptedCandidate,
    explicitlyDeferred: manifest.counts.explicitlyDeferred,
    retiredLineage: manifest.counts.retiredLineage,
    manifestSha256: sha256(manifestBytes),
    candidateSha256: sha256(candidateBytes),
    writeOperation: "none",
  })}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
