import { describe, expect, test } from "vitest";
import type { CookbookV6Recipe } from "../../domain/cookbookV6/types.ts";
import type { FoodCostIncompleteReason, RecipeFoodCostProjection } from "../../domain/foodCost/types.ts";
import { buildFoodCostRecipeViews, FOOD_COST_REASON_TEXT } from "./foodCostPresentation.ts";

const ALL_REASONS: FoodCostIncompleteReason[] = [
  "MISSING_SPECIFICATION", "MISSING_COST_OBSERVATION", "UNSUPPORTED_CURRENCY", "INVALID_PURCHASE_PACK",
  "INVALID_QUANTITY", "MISSING_CONVERSION", "MISSING_YIELD_EVIDENCE", "INVALID_YIELD",
  "MISSING_COMPONENT_RECIPE", "MISSING_RECIPE_YIELD", "COMPONENT_UNIT_MISMATCH", "COMPONENT_INCOMPLETE", "COMPONENT_CYCLE",
];

function recipe(): CookbookV6Recipe {
  return {
    recipeId: "RCP-001", code: "RCP-001", name: "เมนูตัวอย่าง", kind: "sellable_menu", category: "เมนูอาหาร",
    active: true, reviewState: "", sourceLocators: [], yieldText: "10 ที่", operationalNotes: [], methodDecisionNote: "",
    methodSteps: [], blockers: [], workDocuments: {}, parentRecipeIds: [], lineage: { source: "catalog", sourceRecipeId: null },
    ingredients: [
      { lineId: "line-ready", name: "ไข่ไก่", kind: "ingredient", amountText: "2", unitText: "ฟอง", sourceDisplayText: "2 ฟอง", ingredientId: "egg", ingredientSpecificationId: "spec-egg", componentRecipeId: null, servingNote: "", costBasisText: "", decisionStatus: "confirmed", selectedSource: null, active: true },
      { lineId: "line-missing", name: "ซอส", kind: "ingredient", amountText: "1", unitText: "ช้อนชา", sourceDisplayText: "1 ช้อนชา", ingredientId: "sauce", ingredientSpecificationId: "spec-sauce", componentRecipeId: null, servingNote: "", costBasisText: "", decisionStatus: "confirmed", selectedSource: null, active: true },
    ],
  };
}

function projection(overrides: Partial<RecipeFoodCostProjection> = {}): RecipeFoodCostProjection {
  return {
    recipeId: "RCP-001", revisionId: "revision-1", state: "partial",
    lineResults: [
      { state: "ready", lineId: "line-ready", exactCost: { numerator: "8", denominator: "1" }, displayCostThb: "8.00", warningCodes: ["STALE_COST_OBSERVATION"], evidenceIds: ["price-1"] },
      { state: "incomplete", lineId: "line-missing", reasonCode: "MISSING_CONVERSION", warningCodes: [], evidenceIds: [] },
    ],
    knownCostSubtotal: { exact: { numerator: "8", denominator: "1" }, displayThb: "8.00" },
    coverage: { readyLines: 1, totalLines: 2 }, completeBatchCost: null, portionCost: null,
    foodCostPercent: null, grossMarginPerPortion: null, warningCodes: ["STALE_COST_OBSERVATION"], evidenceIds: ["price-1"],
    ...overrides,
  };
}

describe("buildFoodCostRecipeViews", () => {
  test("presents partial subtotal, coverage, stale warning and actionable line copy", () => {
    expect(buildFoodCostRecipeViews([recipe()], [projection()])).toEqual([{
      recipeId: "RCP-001", code: "RCP-001", name: "เมนูตัวอย่าง", category: "เมนูอาหาร",
      state: "partial", statusLabel: "ข้อมูลไม่ครบ", knownCostSubtotalThb: "8.00",
      coverageLabel: "คำนวณได้ 1 จาก 2 รายการ", hasStalePrice: true,
      warningLabel: "มีราคาที่เก่ากว่า 30 วัน แต่ยังใช้คำนวณอยู่",
      completeBatchCostThb: null, portionCostThb: null, foodCostPercent: null, grossMarginPerPortionThb: null,
      lines: [
        { lineId: "line-ready", name: "ไข่ไก่", quantityLabel: "2 ฟอง", state: "ready", costThb: "8.00", explanation: null, hasStalePrice: true },
        { lineId: "line-missing", name: "ซอส", quantityLabel: "1 ช้อนชา", state: "incomplete", costThb: null, explanation: "ยังไม่มีวิธีแปลงหน่วยนี้สำหรับวัตถุดิบ", hasStalePrice: false },
      ],
    }]);
  });

  test("presents complete totals without inventing absent profitability", () => {
    const complete = projection({
      state: "complete", lineResults: projection().lineResults.slice(0, 1),
      coverage: { readyLines: 1, totalLines: 1 }, completeBatchCost: { exact: { numerator: "8", denominator: "1" }, displayThb: "8.00" },
      portionCost: { exact: { numerator: "4", denominator: "5" }, displayThb: "0.80" }, warningCodes: [],
    });
    const source = recipe();
    source.ingredients = source.ingredients.slice(0, 1);
    expect(buildFoodCostRecipeViews([source], [complete])[0]).toMatchObject({
      state: "complete", statusLabel: "ครบแล้ว", completeBatchCostThb: "8.00", portionCostThb: "0.80", hasStalePrice: false,
    });
  });

  test("does not present an empty recipe as a zero-cost complete recipe", () => {
    const source = recipe();
    source.ingredients = [];
    const empty = projection({
      state: "complete", lineResults: [], knownCostSubtotal: { exact: { numerator: "0", denominator: "1" }, displayThb: "0.00" },
      coverage: { readyLines: 0, totalLines: 0 }, completeBatchCost: { exact: { numerator: "0", denominator: "1" }, displayThb: "0.00" },
      warningCodes: [], evidenceIds: [],
    });

    expect(buildFoodCostRecipeViews([source], [empty])[0]).toMatchObject({
      state: "partial",
      statusLabel: "ยังไม่มีวัตถุดิบ",
      knownCostSubtotalThb: null,
      completeBatchCostThb: null,
      coverageLabel: "0 รายการ",
    });
  });

  test("maps every incomplete reason to human copy without leaking system codes", () => {
    expect(Object.keys(FOOD_COST_REASON_TEXT).sort()).toEqual([...ALL_REASONS].sort());
    for (const reasonCode of ALL_REASONS) {
      const current = projection({
        lineResults: [{ state: "incomplete", lineId: "line-missing", reasonCode, warningCodes: [], evidenceIds: [] }],
        knownCostSubtotal: { exact: { numerator: "0", denominator: "1" }, displayThb: "0.00" },
        coverage: { readyLines: 0, totalLines: 1 }, warningCodes: [], evidenceIds: [],
      });
      const source = recipe();
      source.ingredients = source.ingredients.slice(1);
      const serialized = JSON.stringify(buildFoodCostRecipeViews([source], [current]));
      expect(serialized).toContain(FOOD_COST_REASON_TEXT[reasonCode]);
      expect(serialized).not.toContain(reasonCode);
    }
  });
});
