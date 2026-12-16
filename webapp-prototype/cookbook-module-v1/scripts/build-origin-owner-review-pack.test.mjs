import assert from "node:assert/strict";
import test from "node:test";
import { buildOriginOwnerReviewPack } from "./build-origin-owner-review-pack.mjs";

function fixture() {
  return {
    reconciliation: {
      inputHashes: {
        "structured-originSha256": "structured-new",
        "origin-manifestSha256": "manifest-stable",
      },
      recipes: [
        {
          recipeCode: "RCP-001",
          catalogRecipe: { name: "สูตรหนึ่ง" },
          originCoverageState: "found",
          originHistoryRecords: [{ sourceId: "compiled-v1" }],
          originAmendments: [{ evidenceId: "amendment-1" }],
          compiledLegacyQuantityComparison: {
            comparisons: [
              {
                matchState: "matched_line_number",
                valueComparison: "exact_same_value",
              },
              {
                matchState: "matched_line_number",
                valueComparison: "stored_value_difference",
              },
              {
                matchState: "unmatched_line_number",
                valueComparison: "not_compared",
              },
            ],
            unmatchedLegacyRows: [{ id: 10 }],
          },
        },
        {
          recipeCode: "RCP-002",
          catalogRecipe: { name: "สูตรสอง" },
          originCoverageState: "not_found",
          originHistoryRecords: [],
          originAmendments: [],
          compiledLegacyQuantityComparison: {
            comparisons: [],
            unmatchedLegacyRows: [],
          },
        },
      ],
    },
    dryRun: {
      schemaVersion: "cookbook-origin-v6-unresolved-dry-run-v1",
      writeOperation: "none",
      v6BytesChanged: false,
      appliedChanges: [],
      unresolved: [
        {
          recipeCode: "RCP-001",
          field: "origin_quantity_candidates",
          reason: "ORIGIN_QUANTITY_LINE_IDENTITY_REVIEW_REQUIRED",
          evidence: [{ evidenceId: "origin-line-1" }],
        },
        {
          recipeCode: "RCP-001",
          field: "kitchen_quantity",
          reason: "ORIGIN_QUANTITY_APPROVAL_REQUIRED",
          evidence: [{ evidenceId: "legacy-line-1" }],
        },
        {
          recipeCode: "RCP-002",
          field: "origin_fields",
          reason: "ORIGIN_RECIPE_NOT_FOUND",
          evidence: [],
        },
        {
          recipeCode: null,
          field: "unassigned_origin_source",
          reason: "OWNER_RECIPE_IDENTITY_DECISION_REQUIRED",
          evidence: [{ sourceId: "docx-1" }],
        },
        {
          recipeCode: null,
          field: "unassigned_origin_amendment",
          reason: "OWNER_RECIPE_OR_SPECIFICATION_DECISION_REQUIRED",
          evidence: [{ evidenceId: "amendment-unassigned-1" }],
        },
        {
          recipeCode: null,
          field: "origin_transcription",
          reason: "SOURCE_TRANSCRIPTION_AND_REVIEW_REQUIRED",
          evidence: [{
            sourceId: "scan-1",
            relativePath: "true-originals/scan-1.pdf",
          }],
        },
      ],
    },
    ocrCandidates: {
      inputHashes: {
        manifestSha256: "manifest-stable",
        structuredOriginSha256: "structured-old",
      },
      policy: { automaticApproval: "forbidden" },
      summary: { sources: 1, pages: 2, nonEmptyPages: 2 },
      sources: [{
        sourceId: "scan-1",
        relativePath: "true-originals/scan-1.pdf",
        sourceSha256: "a".repeat(64),
        pages: [
          { pageNumber: 1, rawOcrText: "หน้า 1", reviewState: "needs_review" },
          { pageNumber: 2, rawOcrText: "หน้า 2", reviewState: "needs_review" },
        ],
      }],
    },
  };
}

test("groups every unresolved entry into owner review cards without approving evidence", () => {
  const pack = buildOriginOwnerReviewPack(fixture());

  assert.equal(pack.policy.automaticApproval, "forbidden");
  assert.equal(pack.policy.v6Mutation, "forbidden");
  assert.equal(pack.summary.rawUnresolvedEntries, 6);
  assert.equal(pack.summary.recipeDecisionCards, 2);
  assert.equal(pack.summary.globalDecisionCards, 3);
  assert.equal(pack.summary.totalDecisionCards, 5);
  assert.equal(pack.summary.groupedEntryReferences, 6);
  assert.deepEqual(pack.summary.ocrCandidates, { sources: 1, pages: 2, nonEmptyPages: 2 });

  assert.deepEqual(pack.summary.quantityComparison, {
    exactSameValue: 1,
    storedValueDifference: 1,
    unmatchedCompiledLines: 1,
    unmatchedLegacyRows: 1,
  });

  const first = pack.recipeDecisionCards[0];
  assert.equal(first.recipeCode, "RCP-001");
  assert.equal(first.decisionState, "pending_owner_review");
  assert.equal(first.unresolvedEntries.length, 2);
  assert.deepEqual(first.signals, {
    originNotFound: false,
    originHistoryRecords: 1,
    amendments: 1,
    exactSameValue: 1,
    storedValueDifference: 1,
    unmatchedCompiledLines: 1,
    unmatchedLegacyRows: 1,
  });

  assert.deepEqual(
    pack.globalDecisionCards.map(({ field }) => field),
    ["origin_transcription", "unassigned_origin_amendment", "unassigned_origin_source"],
  );
  assert.equal(pack.globalDecisionCards.every(({ decisionState }) =>
    decisionState === "pending_owner_review"), true);
  assert.equal(
    pack.globalDecisionCards.find(({ field }) => field === "origin_transcription")
      .ocrCandidate.sourceId,
    "scan-1",
  );
});

test("is deterministic and rejects a dry run that could have mutated V6", () => {
  const input = fixture();
  assert.equal(
    JSON.stringify(buildOriginOwnerReviewPack(input)),
    JSON.stringify(buildOriginOwnerReviewPack(input)),
  );

  input.dryRun.v6BytesChanged = true;
  assert.throws(
    () => buildOriginOwnerReviewPack(input),
    /OWNER_REVIEW_PACK_REQUIRES_NO_WRITE_DRY_RUN/,
  );
});

test("reuses OCR from an older structured run only when the source manifest and scan identities are unchanged", () => {
  const input = fixture();

  assert.doesNotThrow(() => buildOriginOwnerReviewPack(input));

  input.reconciliation.inputHashes["origin-manifestSha256"] = "manifest-new";
  assert.throws(
    () => buildOriginOwnerReviewPack(input),
    /OWNER_REVIEW_OCR_INPUT_HASH_MISMATCH/,
  );
});

test("rejects stale OCR source paths and missing source hashes", () => {
  const changedPath = fixture();
  changedPath.ocrCandidates.sources[0].relativePath = "true-originals/replaced.pdf";
  assert.throws(
    () => buildOriginOwnerReviewPack(changedPath),
    /OCR_CANDIDATE_SOURCE_IDENTITY_MISMATCH:scan-1/,
  );

  const missingHash = fixture();
  delete missingHash.ocrCandidates.sources[0].sourceSha256;
  assert.throws(
    () => buildOriginOwnerReviewPack(missingHash),
    /OCR_CANDIDATE_SOURCE_HASH_REQUIRED:scan-1/,
  );
});
