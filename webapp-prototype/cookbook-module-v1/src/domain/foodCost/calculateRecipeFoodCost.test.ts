import { describe, expect, test } from "vitest";
import { calculateRecipeFoodCost } from "./calculateRecipeFoodCost.ts";
import type {
  FoodCostObservation,
  FoodCostRecipeInput,
  FoodCostYieldEvidence,
} from "./types.ts";

const SNAPSHOT_AT = "2026-08-13T00:00:00.000Z";

function observation(
  specificationId: string,
  priceText: string,
  netContentQuantityText: string,
  netContentUnit: string,
): FoodCostObservation {
  return {
    observationId: `obs-${specificationId}`,
    specificationId,
    priceText,
    currency: "THB",
    purchasePack: {
      label: "test pack",
      packCountText: "1",
      netContentQuantityText,
      netContentUnit,
    },
    effectiveAt: "2026-08-10T00:00:00.000Z",
    recordedAt: "2026-08-10T00:00:00.000Z",
    approvalState: "approved",
  };
}

function yieldEvidence(specificationId: string): FoodCostYieldEvidence {
  return {
    yieldEvidenceId: `yield-${specificationId}`,
    specificationId,
    factorText: "1",
    approvalState: "approved",
  };
}

function directLine(
  lineId: string,
  specificationId: string,
  quantityText: string,
  unit: string,
): FoodCostRecipeInput["lines"][number] {
  return { type: "ingredient", lineId, specificationId, quantityText, unit, active: true };
}

function componentLine(
  lineId: string,
  componentRecipeId: string,
  quantityText: string,
  unit: string,
): FoodCostRecipeInput["lines"][number] {
  return { type: "component", lineId, componentRecipeId, quantityText, unit, active: true };
}

function calculate(
  recipeId: string,
  recipes: readonly FoodCostRecipeInput[],
  observations: readonly FoodCostObservation[],
) {
  return calculateRecipeFoodCost({
    recipeId,
    recipes,
    observations,
    conversions: [],
    usableYields: observations.map(({ specificationId }) => yieldEvidence(specificationId)),
    snapshotAt: SNAPSHOT_AT,
  });
}

describe("calculateRecipeFoodCost", () => {
  test("costs a component from its exact child batch cost and yield", () => {
    const child: FoodCostRecipeInput = {
      recipeId: "sauce",
      revisionId: "sauce-v1",
      yield: { quantityText: "1000", unit: "ml" },
      lines: [directLine("sauce-line", "spec-sauce", "1000", "ml")],
    };
    const parent: FoodCostRecipeInput = {
      recipeId: "main",
      revisionId: "main-v1",
      yield: { quantityText: "1", unit: "portion" },
      lines: [componentLine("component-line", "sauce", "100", "ml")],
    };

    const result = calculate("main", [parent, child], [observation("spec-sauce", "20", "1000", "ml")]);
    expect(result).toMatchObject({
      state: "complete",
      knownCostSubtotal: { exact: { numerator: "2", denominator: "1" }, displayThb: "2.00" },
      coverage: { readyLines: 1, totalLines: 1 },
      completeBatchCost: { exact: { numerator: "2", denominator: "1" }, displayThb: "2.00" },
    });
    expect(result.lineResults[0]).toMatchObject({
      state: "ready",
      lineId: "component-line",
      exactCost: { numerator: "2", denominator: "1" },
    });
  });

  test("preserves the parent's known subtotal when a child is incomplete", () => {
    const child: FoodCostRecipeInput = {
      recipeId: "sauce",
      revisionId: "sauce-v1",
      yield: { quantityText: "1000", unit: "ml" },
      lines: [directLine("missing", "spec-missing", "10", "g")],
    };
    const parent: FoodCostRecipeInput = {
      recipeId: "main",
      revisionId: "main-v1",
      yield: { quantityText: "1", unit: "portion" },
      lines: [
        directLine("known", "spec-known", "1", "ชิ้น"),
        componentLine("component", "sauce", "100", "ml"),
      ],
    };

    const result = calculate("main", [parent, child], [observation("spec-known", "10", "1", "ชิ้น")]);
    expect(result).toMatchObject({
      state: "partial",
      knownCostSubtotal: { exact: { numerator: "10", denominator: "1" }, displayThb: "10.00" },
      coverage: { readyLines: 1, totalLines: 2 },
      completeBatchCost: null,
      portionCost: null,
      foodCostPercent: null,
      grossMarginPerPortion: null,
    });
    expect(result.lineResults[1]).toMatchObject({
      state: "incomplete",
      reasonCode: "COMPONENT_INCOMPLETE",
      componentReasonCode: "MISSING_COST_OBSERVATION",
    });
  });

  test("does not cost an empty component recipe as zero", () => {
    const child: FoodCostRecipeInput = {
      recipeId: "empty-sauce",
      revisionId: "empty-sauce-v1",
      yield: { quantityText: "1000", unit: "ml" },
      lines: [],
    };
    const parent: FoodCostRecipeInput = {
      recipeId: "main",
      revisionId: "main-v1",
      yield: { quantityText: "1", unit: "portion" },
      lines: [componentLine("component", "empty-sauce", "100", "ml")],
    };

    expect(calculate("main", [parent, child], []).lineResults[0]).toMatchObject({
      state: "incomplete",
      reasonCode: "COMPONENT_INCOMPLETE",
    });
  });

  test.each([
    [
      { recipeId: "child", revisionId: "v1", yield: null, lines: [] },
      componentLine("component", "child", "1", "ml"),
      "MISSING_RECIPE_YIELD",
    ],
    [
      { recipeId: "child", revisionId: "v1", yield: { quantityText: "1", unit: "kg" }, lines: [] },
      componentLine("component", "child", "1", "ml"),
      "COMPONENT_UNIT_MISMATCH",
    ],
  ] as const)("reports local component evidence failure %s", (child, line, reasonCode) => {
    const parent: FoodCostRecipeInput = {
      recipeId: "main",
      revisionId: "v1",
      yield: null,
      lines: [line],
    };
    expect(calculate("main", [parent, child], []).lineResults[0]).toMatchObject({
      state: "incomplete",
      reasonCode,
    });
  });

  test("reports a missing child and a component cycle without throwing", () => {
    const missing: FoodCostRecipeInput = {
      recipeId: "missing-parent",
      revisionId: "v1",
      yield: null,
      lines: [componentLine("missing-line", "not-found", "1", "g")],
    };
    expect(calculate("missing-parent", [missing], []).lineResults[0]).toMatchObject({
      state: "incomplete",
      reasonCode: "MISSING_COMPONENT_RECIPE",
    });

    const recipeA: FoodCostRecipeInput = {
      recipeId: "a",
      revisionId: "v1",
      yield: { quantityText: "1", unit: "g" },
      lines: [componentLine("a-to-b", "b", "1", "g")],
    };
    const recipeB: FoodCostRecipeInput = {
      recipeId: "b",
      revisionId: "v1",
      yield: { quantityText: "1", unit: "g" },
      lines: [componentLine("b-to-a", "a", "1", "g")],
    };
    expect(calculate("a", [recipeA, recipeB], []).lineResults[0]).toMatchObject({
      state: "incomplete",
      reasonCode: "COMPONENT_CYCLE",
    });
  });

  test("derives portion cost, food-cost percentage and gross margin only from a complete recipe", () => {
    const recipe: FoodCostRecipeInput = {
      recipeId: "complete",
      revisionId: "v1",
      yield: { quantityText: "10", unit: "portion" },
      sellingPriceText: "50",
      lines: [directLine("batch", "spec-batch", "1", "batch")],
    };
    const result = calculate("complete", [recipe], [observation("spec-batch", "100", "1", "batch")]);
    expect(result).toMatchObject({
      state: "complete",
      completeBatchCost: { displayThb: "100.00" },
      portionCost: { displayThb: "10.00" },
      foodCostPercent: "20.00",
      grossMarginPerPortion: { displayThb: "40.00" },
    });
  });

  test("rounds the exact batch sum instead of summing rounded line displays", () => {
    const recipe: FoodCostRecipeInput = {
      recipeId: "rounding",
      revisionId: "v1",
      yield: null,
      lines: [
        directLine("a", "spec-a", "1", "unit"),
        directLine("b", "spec-b", "1", "unit"),
      ],
    };
    const result = calculate("rounding", [recipe], [
      observation("spec-a", "0.004", "1", "unit"),
      observation("spec-b", "0.004", "1", "unit"),
    ]);
    expect(result.lineResults.map((line) => line.state === "ready" ? line.displayCostThb : null))
      .toEqual(["0.00", "0.00"]);
    expect(result.completeBatchCost?.displayThb).toBe("0.01");
  });

  test("serializes byte-identically and excludes inactive lines from coverage", () => {
    const recipe: FoodCostRecipeInput = {
      recipeId: "stable",
      revisionId: "v1",
      yield: null,
      lines: [
        { ...directLine("active", "spec-a", "1", "unit"), active: true },
        { ...directLine("removed", "spec-missing", "1", "unit"), active: false },
      ],
    };
    const first = calculate("stable", [recipe], [observation("spec-a", "5", "1", "unit")]);
    const second = calculate("stable", [recipe], [observation("spec-a", "5", "1", "unit")]);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.coverage).toEqual({ readyLines: 1, totalLines: 1 });
    expect(first.lineResults).toHaveLength(1);
  });
});
