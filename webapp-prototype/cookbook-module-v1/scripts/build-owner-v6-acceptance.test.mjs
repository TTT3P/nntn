import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { buildOwnerV6Acceptance } from "./build-owner-v6-acceptance.mjs";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const canonicalBytes = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

function fixture() {
  const recipes = Array.from({ length: 87 }, (_, index) => ({
    recipeId: `RCP-T${String(index + 1).padStart(3, "0")}`,
    name: `สูตร ${index + 1}`,
    active: index < 85,
    reviewState: "waiting_for_kitchen",
    ingredients: index === 0 ? [{ lineId: "one" }] : [],
  }));
  const candidateSha256 = sha256(canonicalBytes({ recipes }));
  const decisionSet = {
    decisions: [{
      decisionId: "decision-all",
      recipeCodes: recipes.map(({ recipeId }) => recipeId),
      selectedValue: { deferredRecipeIds: [recipes[0].recipeId] },
    }],
  };
  const decisionSetSha256 = sha256(canonicalBytes(decisionSet));
  const dryRun = {
    schemaVersion: "cookbook-origin-v6-dry-run-v1",
    beforeSha256: "a".repeat(64),
    afterSha256: candidateSha256,
    proposedDocument: { recipes },
    unresolved: [],
    writeOperation: "none",
    v6SourceBytesChanged: false,
    inputHashes: { ownerDecisionSha256: decisionSetSha256 },
    scope: {
      unmappedDecisionIds: [],
      deferredDecisionIds: ["decision-all"],
      databaseWrite: false,
      publication: false,
      deployment: false,
    },
  };
  return { recipes, decisionSet, decisionSetSha256, dryRun };
}

test("builds a fully covered 87-recipe owner acceptance manifest and canonical candidate", () => {
  const input = fixture();
  const result = buildOwnerV6Acceptance({
    dryRun: input.dryRun,
    decisionSet: input.decisionSet,
    dryRunSha256: "b".repeat(64),
    decisionSetSha256: input.decisionSetSha256,
  });

  assert.deepEqual(result.manifest.counts, {
    recipes: 87,
    ingredients: 1,
    active: 85,
    acceptedCandidate: 84,
    explicitlyDeferred: 1,
    retiredLineage: 2,
  });
  assert.equal(result.manifest.entries[0].acceptanceState, "explicitly_deferred");
  assert.equal(result.manifest.entries.at(-1).acceptanceState, "retired_lineage");
  assert.equal(sha256(result.candidateBytes), input.dryRun.afterSha256);
});

test("fails closed when any V6 recipe lacks an owner decision", () => {
  const input = fixture();
  input.decisionSet.decisions[0].recipeCodes.pop();
  input.decisionSetSha256 = sha256(canonicalBytes(input.decisionSet));
  input.dryRun.inputHashes.ownerDecisionSha256 = input.decisionSetSha256;

  assert.throws(() => buildOwnerV6Acceptance({
    dryRun: input.dryRun,
    decisionSet: input.decisionSet,
    dryRunSha256: "b".repeat(64),
    decisionSetSha256: input.decisionSetSha256,
  }), /UNCOVERED_V6_RECIPES/u);
});

test("rejects an owner proposal that grants database authority", () => {
  const input = fixture();
  input.dryRun.scope.databaseWrite = true;

  assert.throws(() => buildOwnerV6Acceptance({
    dryRun: input.dryRun,
    decisionSet: input.decisionSet,
    dryRunSha256: "b".repeat(64),
    decisionSetSha256: input.decisionSetSha256,
  }), /SAFE_OWNER_DRY_RUN_REQUIRED/u);
});
