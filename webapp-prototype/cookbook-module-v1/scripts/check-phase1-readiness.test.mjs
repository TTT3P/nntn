import assert from "node:assert/strict";
import test from "node:test";
import { checkPhase1Readiness } from "./check-phase1-readiness.mjs";

function recipe(recipeId, overrides = {}) {
  return { recipeId, code: recipeId, name: recipeId, kind: "prepared_recipe", category: "", active: true,
    reviewState: "ready", sourceLocators: [], yieldText: "1 batch", operationalNotes: [], methodDecisionNote: "confirmed",
    recordRole: "recipe_master", configKind: null, portionSpec: null, variantAxis: null, variantValue: "", components: [],
    ingredients: [{ lineId: `${recipeId}:1`, name: "น้ำ", kind: "ingredient", amountText: "1", unitText: "กรัม", sourceDisplayText: "1 กรัม", ingredientId: null, ingredientSpecificationId: null, componentRecipeId: null, servingNote: "", costBasisText: "", decisionStatus: "confirmed", selectedSource: "owner", active: true }],
    methodSteps: [{ stepId: `${recipeId}:step`, stage: "prep", instruction: "ผสม", order: 1 }], blockers: [], workDocuments: {}, parentRecipeIds: [], lineage: { source: "catalog", sourceRecipeId: null }, ...overrides };
}
function fixture() {
  const recipes = [recipe("A"), recipe("B", { yieldText: "", methodSteps: [], active: true }), recipe("C", { active: false })];
  const document = { schemaVersion: "6.0.0", generatedAt: "2026-08-17", derivedFrom: { v5Path: "v5", v5Sha256: "1".repeat(64), catalogSha256: "2".repeat(64) }, recipes };
  const entries = [{ recipeId: "A", name: "A", active: true, ingredientCount: 1, acceptanceState: "accepted_candidate" }, { recipeId: "B", name: "B", active: true, ingredientCount: 1, acceptanceState: "explicitly_deferred" }, { recipeId: "C", name: "C", active: false, ingredientCount: 1, acceptanceState: "retired_lineage" }];
  return { document, manifest: { schemaVersion: "cookbook-v6-owner-acceptance-v1", counts: { recipes: 3, active: 2, ingredients: 3 }, entries } };
}

test("accepts complete manifest-selected recipes while retaining explicit deferral", () => {
  const input = fixture(); const result = checkPhase1Readiness(input);
  assert.equal(result.ready, true); assert.equal(result.counts.acceptedRecipes, 1); assert.equal(result.counts.deferredRecipes, 1);
  assert.deepEqual(result.issues, {
    unresolvedDecisionLines: [], missingProvenanceLines: [], unresolvedBlockers: [],
    canonicalDraftRecipeIds: [], missingMethodRecipeIds: [], missingYieldRecipeIds: [],
    configurationIssues: [], notReadyRecipeIds: [],
  });
});

test("fails closed when an accepted legacy record has no typed role", () => {
  const input = fixture();
  delete input.document.recipes[0].recordRole;
  delete input.document.recipes[0].configKind;
  delete input.document.recipes[0].portionSpec;
  delete input.document.recipes[0].variantAxis;
  delete input.document.recipes[0].variantValue;
  delete input.document.recipes[0].components;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, false);
  assert.deepEqual(result.issues.configurationIssues, [
    { recipeId: "A", code: "record_role_required" },
  ]);
});

test("fails with named counts for unresolved decisions, provenance, blockers, draft, method, and yield", () => {
  const input = fixture(); input.manifest.entries[1].acceptanceState = "accepted_candidate";
  input.document.recipes[1].reviewState = "DRAFT"; input.document.recipes[1].ingredients[0].decisionStatus = "conflict"; input.document.recipes[1].ingredients[0].selectedSource = null;
  input.document.recipes[1].blockers = [{ code: "source", message: "รอ", resolved: false, resolvedNote: "", resolvedAt: "" }];
  const result = checkPhase1Readiness(input);
  assert.equal(result.ready, false); assert.deepEqual({ decisions: result.counts.unresolvedDecisions, provenance: result.counts.missingProvenance, blockers: result.counts.unresolvedBlockers, draft: result.counts.canonicalDraftRecipes, method: result.counts.missingMethods, yield: result.counts.missingYields }, { decisions: 1, provenance: 1, blockers: 1, draft: 1, method: 1, yield: 1 });
  assert.deepEqual(result.issues, {
    unresolvedDecisionLines: [{ recipeId: "B", lineId: "B:1", decisionStatus: "conflict" }],
    missingProvenanceLines: [{ recipeId: "B", lineId: "B:1" }],
    unresolvedBlockers: [{ recipeId: "B", code: "source", message: "รอ" }],
    canonicalDraftRecipeIds: ["B"],
    missingMethodRecipeIds: ["B"],
    missingYieldRecipeIds: ["B"],
    configurationIssues: [],
    notReadyRecipeIds: ["B"],
  });
});

test("does not treat a supplied-method resolution as method not applicable", () => {
  const input = fixture();
  input.document.recipes[0].methodSteps = [];
  input.document.recipes[0].blockers = [{
    code: "missing_method",
    message: "ยังไม่มีวิธีทำ",
    resolved: true,
    resolvedNote: "เจ้าของยืนยันวิธีทำแล้ว",
    resolvedAt: "2026-08-17T00:00:00.000Z",
    resolutionKind: "evidence_supplied",
  }];

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, false);
  assert.equal(result.counts.missingMethods, 1);
  assert.deepEqual(result.issues.missingMethodRecipeIds, ["A"]);
});

test("accepts an explicit not-applicable method resolution without method steps", () => {
  const input = fixture();
  input.document.recipes[0].methodSteps = [];
  input.document.recipes[0].blockers = [{
    code: "missing_method",
    message: "ยังไม่มีวิธีทำ",
    resolved: true,
    resolvedNote: "รายการนี้เป็น configuration ไม่ใช่ Recipe Master",
    resolvedAt: "2026-08-17T00:00:00.000Z",
    resolutionKind: "not_applicable",
  }];

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, true);
  assert.equal(result.counts.missingMethods, 0);
  assert.deepEqual(result.issues.missingMethodRecipeIds, []);
});

test("does not require a typed size configuration to duplicate its parent's method or yield", () => {
  const input = fixture();
  input.document.recipes[0].recordRole = "recipe_master";
  input.document.recipes[0].configKind = null;
  input.document.recipes[0].portionSpec = null;
  input.document.recipes[0].variantAxis = null;
  input.document.recipes[0].variantValue = "";
  input.document.recipes[0].components = [];
  input.document.recipes[1] = recipe("B", {
    kind: "sellable_menu",
    recordRole: "menu_config",
    configKind: "size",
    portionSpec: { amountText: "3", unitText: "ชิ้น" },
    variantAxis: null,
    variantValue: "",
    components: [],
    ingredients: [],
    methodSteps: [],
    yieldText: "",
    parentRecipeIds: ["A"],
  });
  input.manifest.entries[1] = {
    recipeId: "B", name: "B", active: true, ingredientCount: 0, acceptanceState: "accepted_candidate",
  };
  input.manifest.counts.ingredients = 2;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, true);
  assert.deepEqual(result.issues.missingMethodRecipeIds, []);
  assert.deepEqual(result.issues.missingYieldRecipeIds, []);
  assert.deepEqual(result.issues.configurationIssues, []);
});

test("fails a typed menu configuration when its dependency is not ready", () => {
  const input = fixture();
  input.document.recipes[0].recordRole = "recipe_master";
  input.document.recipes[0].configKind = null;
  input.document.recipes[0].portionSpec = null;
  input.document.recipes[0].variantAxis = null;
  input.document.recipes[0].variantValue = "";
  input.document.recipes[0].components = [];
  input.document.recipes[0].methodSteps = [];
  input.document.recipes[1] = recipe("B", {
    kind: "sellable_menu",
    recordRole: "menu_config",
    configKind: "portion",
    portionSpec: { amountText: "200", unitText: "กรัม" },
    variantAxis: null,
    variantValue: "",
    components: [],
    ingredients: [],
    methodSteps: [],
    yieldText: "",
    parentRecipeIds: ["A"],
  });
  input.manifest.entries[1] = {
    recipeId: "B", name: "B", active: true, ingredientCount: 0, acceptanceState: "accepted_candidate",
  };
  input.manifest.counts.ingredients = 2;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, false);
  assert.deepEqual(result.issues.configurationIssues, [{
    recipeId: "B", code: "dependency_not_ready", dependencyRecipeId: "A",
  }]);
  assert.deepEqual(result.issues.notReadyRecipeIds, ["A", "B"]);
});

test("accepts a typed variant that inherits one ready Recipe Master", () => {
  const input = fixture();
  Object.assign(input.document.recipes[0], {
    recordRole: "recipe_master", configKind: null, portionSpec: null,
    variantAxis: null, variantValue: "", components: [],
  });
  input.document.recipes[1] = recipe("B", {
    kind: "sellable_menu",
    recordRole: "menu_config",
    configKind: "variant",
    portionSpec: null,
    variantAxis: "doneness",
    variantValue: "ไข่แดงเยิ้ม",
    components: [],
    ingredients: [],
    methodSteps: [],
    yieldText: "",
    parentRecipeIds: ["A"],
  });
  input.manifest.entries[1] = {
    recipeId: "B", name: "B", active: true, ingredientCount: 0, acceptanceState: "accepted_candidate",
  };
  input.manifest.counts.ingredients = 2;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, true);
  assert.deepEqual(result.issues.configurationIssues, []);
  assert.deepEqual(result.issues.missingMethodRecipeIds, []);
  assert.deepEqual(result.issues.missingYieldRecipeIds, []);
});

test("excludes a typed costing aggregate from method and yield readiness", () => {
  const input = fixture();
  input.document.recipes[0] = recipe("A", {
    kind: "sellable_menu",
    recordRole: "menu_config",
    configKind: "costing_aggregate",
    portionSpec: null,
    variantAxis: null,
    variantValue: "",
    components: [],
    ingredients: [],
    methodSteps: [],
    yieldText: "",
    parentRecipeIds: [],
  });
  input.manifest.entries[0].ingredientCount = 0;
  input.manifest.counts.ingredients = 2;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, true);
  assert.deepEqual(result.issues.configurationIssues, []);
  assert.deepEqual(result.issues.missingMethodRecipeIds, []);
  assert.deepEqual(result.issues.missingYieldRecipeIds, []);
});

test("requires a typed menu config with null kind to remain explicitly deferred", () => {
  const input = fixture();
  input.document.recipes[0] = recipe("A", {
    kind: "sellable_menu",
    recordRole: "menu_config",
    configKind: null,
    portionSpec: null,
    variantAxis: null,
    variantValue: "",
    components: [],
    ingredients: [],
    methodSteps: [],
    yieldText: "",
    parentRecipeIds: [],
  });
  input.manifest.entries[0].ingredientCount = 0;
  input.manifest.counts.ingredients = 2;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, false);
  assert.deepEqual(result.issues.configurationIssues, [
    { recipeId: "A", code: "configuration_kind_required" },
  ]);
});

test("fails closed with named issues for incomplete variant evidence", () => {
  const input = fixture();
  input.document.recipes[0] = recipe("A", {
    kind: "sellable_menu",
    recordRole: "menu_config",
    configKind: "variant",
    portionSpec: null,
    variantAxis: null,
    variantValue: "",
    components: [],
    ingredients: [],
    methodSteps: [],
    yieldText: "",
    parentRecipeIds: [],
  });
  input.manifest.entries[0].ingredientCount = 0;
  input.manifest.counts.ingredients = 2;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, false);
  assert.deepEqual(result.issues.configurationIssues, [
    { recipeId: "A", code: "variant_parent_required" },
    { recipeId: "A", code: "variant_axis_required" },
    { recipeId: "A", code: "variant_value_required" },
  ]);
});

test("fails closed for incomplete set configuration evidence", () => {
  const input = fixture();
  input.document.recipes[0] = recipe("A", {
    kind: "sellable_menu",
    recordRole: "menu_config",
    configKind: "set",
    portionSpec: null,
    variantAxis: null,
    variantValue: "",
    components: [],
    ingredients: [],
    methodSteps: [],
    yieldText: "",
    parentRecipeIds: [],
  });
  input.manifest.entries[0].ingredientCount = 0;
  input.manifest.counts.ingredients = 2;

  const result = checkPhase1Readiness(input);

  assert.equal(result.ready, false);
  assert.deepEqual(result.issues.configurationIssues, [
    { recipeId: "A", code: "set_components_required" },
  ]);
  assert.deepEqual(result.issues.missingMethodRecipeIds, []);
  assert.deepEqual(result.issues.missingYieldRecipeIds, []);
});

test("fails closed when recipe or ingredient counts drift from the accepted manifest", () => {
  const input = fixture(); input.manifest.counts.ingredients = 99;
  const result = checkPhase1Readiness(input); assert.equal(result.ready, false); assert.equal(result.countMismatch, true);
});
