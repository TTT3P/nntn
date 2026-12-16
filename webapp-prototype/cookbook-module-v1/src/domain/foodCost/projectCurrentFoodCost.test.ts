import { describe, expect, test } from "vitest";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import type { CookbookV6Document } from "../cookbookV6/types.ts";
import { projectCurrentFoodCostInputs } from "./projectCurrentFoodCost.ts";

function document(): CookbookV6Document {
  return {
    schemaVersion: "6.0.0",
    generatedAt: "2026-08-13T00:00:00.000Z",
    derivedFrom: { v5Path: "v5.json", v5Sha256: "a".repeat(64), catalogSha256: "b".repeat(64) },
    recipes: [{
      recipeId: "RCP-MAIN", code: "RCP-MAIN", name: "ข้าวตัวอย่าง", kind: "sellable_menu",
      category: "เมนูอาหาร", active: true, reviewState: "", sourceLocators: [], yieldText: "10 ที่",
      operationalNotes: [], methodDecisionNote: "", methodSteps: [], blockers: [], workDocuments: {},
      parentRecipeIds: [], lineage: { source: "catalog", sourceRecipeId: null },
      ingredients: [
        {
          lineId: "line-direct", name: "ซอสหอยนางรม", kind: "ingredient", amountText: "10", unitText: "g",
          sourceDisplayText: "10 g", ingredientId: "ing-oyster-sauce", ingredientSpecificationId: "spec-oyster-sauce-standard",
          componentRecipeId: null, servingNote: "", costBasisText: "", decisionStatus: "confirmed", selectedSource: null, active: true,
        },
        {
          lineId: "line-component", name: "ซอสเตรียม", kind: "prepared_recipe", amountText: "100", unitText: "ml",
          sourceDisplayText: "100 ml", ingredientId: null, ingredientSpecificationId: null, componentRecipeId: "RCP-SAUCE",
          servingNote: "", costBasisText: "", decisionStatus: "confirmed", selectedSource: null, active: true,
        },
      ],
    }, {
      recipeId: "RCP-SAUCE", code: "RCP-SAUCE", name: "ซอสเตรียม", kind: "prepared_recipe",
      category: "ซอสและน้ำจิ้ม", active: true, reviewState: "", sourceLocators: [], yieldText: "1000 ml",
      operationalNotes: [], methodDecisionNote: "", ingredients: [], methodSteps: [], blockers: [], workDocuments: {},
      parentRecipeIds: ["RCP-MAIN"], lineage: { source: "catalog", sourceRecipeId: null },
    }],
  };
}

describe("projectCurrentFoodCostInputs", () => {
  test("projects current approved recipe and Ingredient Master evidence without mutation", () => {
    const cookbook = document();
    const master = makeIngredientMasterSnapshot();
    master.unitConversions.push({
      conversionId: "pending-conversion", specificationId: "spec-oyster-sauce-standard", fromUnit: "g", toUnit: "bottle",
      factor: 999, sourceReference: "unapproved", approvalState: "pending",
    });
    const before = JSON.stringify({ cookbook, master });

    const projected = projectCurrentFoodCostInputs(cookbook, master, "2026-08-13T00:00:00.000Z");

    expect(projected.recipes).toEqual([
      {
        recipeId: "RCP-MAIN", revisionId: "RCP-MAIN@2026-08-13T00:00:00.000Z", yield: { quantityText: "10", unit: "ที่" },
        lines: [
          { type: "ingredient", lineId: "line-direct", specificationId: "spec-oyster-sauce-standard", quantityText: "10", unit: "g", active: true },
          { type: "component", lineId: "line-component", componentRecipeId: "RCP-SAUCE", quantityText: "100", unit: "ml", active: true },
        ],
      },
      {
        recipeId: "RCP-SAUCE", revisionId: "RCP-SAUCE@2026-08-13T00:00:00.000Z", yield: { quantityText: "1000", unit: "ml" }, lines: [],
      },
    ]);
    expect(projected.observations[0]).toMatchObject({
      priceText: "65", purchasePack: { packCountText: "1", netContentQuantityText: "1", netContentUnit: "bottle" }, approvalState: "approved",
    });
    expect(projected.conversions).toEqual([{
      conversionId: "conversion-oyster-sauce-bottle-gram", specificationId: "spec-oyster-sauce-standard",
      fromUnit: "bottle", toUnit: "gram", factorText: "700", approvalState: "approved",
    }]);
    expect(projected.usableYields).toEqual([{
      yieldEvidenceId: "yield-oyster-sauce-no-adjustment", specificationId: "spec-oyster-sauce-standard",
      factorText: "1", approvalState: "approved",
    }]);
    expect(JSON.stringify(projectCurrentFoodCostInputs(cookbook, master, "2026-08-13T00:00:00.000Z"))).toBe(JSON.stringify(projected));
    expect(JSON.stringify({ cookbook, master })).toBe(before);
  });

  test.each(["", "หนึ่งหม้อ", "10", "10 ที่ โดยประมาณ"])("keeps ambiguous recipe yield %j out of costing", (yieldText) => {
    const cookbook = document();
    cookbook.recipes[0]!.yieldText = yieldText;
    expect(projectCurrentFoodCostInputs(cookbook, makeIngredientMasterSnapshot(), "2026-08-13T00:00:00.000Z").recipes[0]!.yield).toBeNull();
  });
});
