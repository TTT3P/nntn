import assert from "node:assert/strict";
import test from "node:test";
import { buildUnresolvedDryRun } from "./propose-origin-to-v6.mjs";

test("builds a no-write V6 dry run and keeps unresolved origin/web evidence visible", () => {
  const v6Document = { schemaVersion: "6.0.0", recipes: [{ recipeId: "RCP-001" }] };
  const reconciliation = {
    recipes: [{
      recipeCode: "RCP-001",
      originFieldParsingState: "pending_structured_field_extraction",
      originEvidence: [{ sourceId: "origin-a", sourceLocator: "page:1" }],
      legacyQuantities: [{ evidenceId: "legacy-bom:1" }],
      methodReconciliation: { classification: "web_baseline", sourceLocator: "cookingbook.sop_steps:id=2" },
      yieldReconciliation: { classification: "web_baseline", sourceLocator: "cookingbook.recipes:id=1:yield_pct" },
      componentRelationships: [{ evidenceId: "legacy-component:3" }],
    }],
    originSourcesWithTranscripts: [{
      sourceId: "scan-with-transcript",
      transcriptSourceId: "transcript",
      reviewRequirement: "page_level",
    }],
    originSourcesNeedingTranscription: [{ sourceId: "scan-without-transcript" }],
  };
  const report = buildUnresolvedDryRun({
    v6Document,
    v6SourceSha256: "a".repeat(64),
    reconciliation,
  });

  assert.equal(report.writeOperation, "none");
  assert.equal(report.v6BytesChanged, false);
  assert.equal(report.beforeSha256, "a".repeat(64));
  assert.equal(report.afterSha256, "a".repeat(64));
  assert.deepEqual(report.proposedDocument, v6Document);
  assert.equal(report.appliedChanges.length, 0);
  assert.deepEqual(report.unresolved.map(({ field }) => field), [
    "origin_fields",
    "kitchen_quantity",
    "method",
    "yield",
    "component",
    "origin_transcript_review",
    "origin_transcription",
  ]);
});

test("is deterministic and does not add a runtime timestamp", () => {
  const input = {
    v6Document: { schemaVersion: "6.0.0", recipes: [] },
    v6SourceSha256: "b".repeat(64),
    reconciliation: { recipes: [] },
  };
  const first = buildUnresolvedDryRun(input);
  const second = buildUnresolvedDryRun(input);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(Object.hasOwn(first, "generatedAt"), false);
});
