import assert from "node:assert/strict";
import test from "node:test";
import { buildCookbookReconciliation } from "./build-cookbook-reconciliation.mjs";

const catalog = [
  { code: "RCP-001", name: "สูตรหนึ่ง" },
  { code: "RCP-002", name: "สูตรสอง" },
];

const coverage = {
  catalogEntries: [
    {
      recipeCode: "RCP-001",
      recipeName: "สูตรหนึ่ง",
      state: "found",
      evidence: [{ sourceId: "origin-a", sourceLocator: "page:2", authorityRank: 2, matchType: "explicit_code" }],
      suggestions: [],
    },
    { recipeCode: "RCP-002", recipeName: "สูตรสอง", state: "not_found", evidence: [], suggestions: [] },
  ],
};

const extraction = {
  results: [{
    sourceId: "origin-a",
    status: "extracted",
    blocks: [{ sourceLocator: "page:2", rawText: "RCP-001 สูตรหนึ่ง\nน้ำปลา 1 ช้อนโต๊ะ" }],
  }],
};

const legacy = {
  tables: {
    recipes: [
      { id: 1, rcp_code: "RCP-001", name: "สูตรหนึ่งเว็บ", is_active: true, category: "ข้าว/จานเดียว", yield_pct: 0.9 },
      { id: 9, rcp_code: "PKG-001", name: "แบ่งถุง", is_active: true, category: "อื่น" },
      { id: 10, rcp_code: "RCP-099", name: "สูตรเก่า", is_active: false, category: null },
    ],
    bom_items: [{ id: 11, recipe_id: 1, line_no: 1, ingredient_id: 8, sub_recipe_id: null, qty_g: 7.5, unit: "g", note: "ค่าจากระบบเดิม" }],
    ingredients: [{ id: 8, name: "น้ำปลา", unit: "กก." }],
    sop_steps: [{ id: 20, recipe_id: 1, version: 1, status: "draft", steps_freeform: "ผัดจนหอม" }],
  },
};

const audit = {
  legacyMethodCandidates: [{ recipeCode: "RCP-001" }],
  manualMethodComparisons: [],
  v6OnlyMethods: [],
  missingMethodsBoth: ["RCP-002"],
};

const structuredOrigin = {
  recipes: [
    {
      recipeCode: "RCP-001",
      sourceRecords: [
        {
          recordId: "owner-docx:section:1:RCP-001",
          sourceClass: "owner_docx",
          sourceRole: "current_candidate",
          identityDecisionId: "owner-decision:1",
          selectedAsLatestCompiledBaseline: false,
          quantities: [{ evidenceId: "owner-qty:1", rawText: "น้ำปลา 1 ช้อนโต๊ะ" }],
          methodSteps: [{ evidenceId: "owner-method:1", rawText: "คนให้เข้ากัน" }],
          yieldEvidence: null,
        },
        {
          recordId: "compiled:page:1:RCP-001",
          sourceClass: "compiled_reference",
          selectedAsLatestCompiledBaseline: true,
          quantities: [{ evidenceId: "origin-qty:1", rawText: "น้ำปลา 1 ช้อนโต๊ะ" }],
          methodSteps: [{ evidenceId: "origin-method:1", rawText: "ผัดจนหอม" }],
          yieldEvidence: { evidenceId: "origin-yield:1", rawText: "batch 10 portion" },
        },
      ],
      amendments: [{ evidenceId: "amendment:1", rawText: "แก้น้ำปลา" }],
    },
    { recipeCode: "RCP-002", sourceRecords: [], amendments: [] },
  ],
  sourcesWithTranscripts: [{
    sourceId: "scan-with-transcript",
    transcriptSourceId: "transcript",
    reviewState: "needs_review",
    reviewRequirement: "page_level",
  }],
  needsTranscription: [{ sourceId: "scan-without-transcript" }],
};

const quantityComparison = {
  recipes: [
    { recipeCode: "RCP-001", comparisons: [{ matchState: "matched_line_number", valueComparison: "unit_conversion_required" }], unmatchedLegacyRows: [] },
    { recipeCode: "RCP-002", comparisons: [], unmatchedLegacyRows: [] },
  ],
  summary: { compiledQuantityCandidates: 1 },
};

test("builds an origin-first queue while preserving all raw web evidence", () => {
  const report = buildCookbookReconciliation({ catalog, coverage, extraction, structuredOrigin, quantityComparison, legacy, audit });

  assert.equal(report.recipes.length, 2);
  const first = report.recipes[0];
  assert.deepEqual(first.originEvidence, [{
    sourceId: "origin-a",
    sourceLocator: "page:2",
    authorityRank: 2,
    matchType: "explicit_code",
    rawText: "RCP-001 สูตรหนึ่ง\nน้ำปลา 1 ช้อนโต๊ะ",
  }]);
  assert.equal(first.originFieldParsingState, "structured_candidates_ready_for_review");
  assert.equal(first.latestCompiledOrigin.recordId, "compiled:page:1:RCP-001");
  assert.deepEqual(first.originOwnerDocxRecords, [structuredOrigin.recipes[0].sourceRecords[0]]);
  assert.deepEqual(first.originQuantityCandidates, [
    { evidenceId: "owner-qty:1", rawText: "น้ำปลา 1 ช้อนโต๊ะ" },
    { evidenceId: "origin-qty:1", rawText: "น้ำปลา 1 ช้อนโต๊ะ" },
  ]);
  assert.deepEqual(first.originMethodCandidates, [
    { evidenceId: "owner-method:1", rawText: "คนให้เข้ากัน" },
    { evidenceId: "origin-method:1", rawText: "ผัดจนหอม" },
  ]);
  assert.deepEqual(first.originAmendments, [{ evidenceId: "amendment:1", rawText: "แก้น้ำปลา" }]);
  assert.deepEqual(first.compiledLegacyQuantityComparison.comparisons, [
    { matchState: "matched_line_number", valueComparison: "unit_conversion_required" },
  ]);
  assert.deepEqual(first.legacyRecipe, legacy.tables.recipes[0]);
  assert.deepEqual(first.legacyQuantities[0], {
    evidenceId: "legacy-bom:11",
    sourceId: "legacy-cookbook-db",
    sourceLocator: "cookingbook.bom_items:id=11",
    state: "legacy_derived_untraced",
    selectedAsKitchenQuantity: false,
    rawRow: legacy.tables.bom_items[0],
    ingredient: legacy.tables.ingredients[0],
  });
  assert.equal(first.methodReconciliation.classification, "web_baseline");
  assert.equal(first.methodReconciliation.ownerReviewState, "required");
  assert.equal(first.sopAuditCategory, "legacy_method_candidate");

  assert.deepEqual(report.webInventory.map(({ recipeCode, renderedClassification }) => [recipeCode, renderedClassification]), [
    ["PKG-001", "packaging_excluded"],
    ["RCP-001", "rendered"],
    ["RCP-099", "inactive_or_deprecated"],
  ]);
  assert.deepEqual(report.webOnlyRecipes.map(({ rcp_code }) => rcp_code), ["PKG-001", "RCP-099"]);
  assert.equal(JSON.stringify(report).includes('"state":"recovered_origin"'), false);
  assert.equal(report.summary.originSourcesWithTranscripts, 1);
  assert.equal(report.summary.originSourcesNeedingTranscription, 1);
  assert.equal(report.summary.ownerDocxSourceRecords, 1);
  assert.equal(report.summary.ownerDocxQuantityCandidates, 1);
  assert.equal(report.summary.ownerDocxMethodCandidates, 1);
  assert.deepEqual(report.originSourcesWithTranscripts, structuredOrigin.sourcesWithTranscripts);
  assert.deepEqual(report.originSourcesNeedingTranscription, structuredOrigin.needsTranscription);
});

test("produces deterministic ordering without a capture timestamp", () => {
  const first = buildCookbookReconciliation({ catalog: [...catalog].reverse(), coverage, extraction, structuredOrigin, quantityComparison, legacy, audit });
  const second = buildCookbookReconciliation({ catalog, coverage, extraction, structuredOrigin, quantityComparison, legacy, audit });
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(Object.hasOwn(first, "capturedAt"), false);
});
