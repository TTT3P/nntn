import { describe, expect, test } from "vitest";
import type { CookbookV6Recipe } from "./types";
import {
  ingredientStagesAfterPrimaryChange,
  inferPrimaryWorkStage,
  ingredientWorkStages,
  isInheritedIngredientRouting,
  methodStageAfterPrimaryChange,
} from "./recipeWorkSheets";

function recipe(workDocuments: CookbookV6Recipe["workDocuments"]): CookbookV6Recipe {
  return {
    recipeId: "RCP-TEST",
    code: "RCP-TEST",
    name: "สูตรทดสอบ",
    kind: "prepared_recipe",
    category: "ซอสและน้ำจิ้ม",
    active: true,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [{
      lineId: "oil",
      name: "น้ำมันหอย",
      kind: "ingredient",
      amountText: "500",
      unitText: "กรัม",
      sourceDisplayText: "500 กรัม",
      ingredientId: null,
      ingredientSpecificationId: null,
      componentRecipeId: null,
      servingNote: "",
      costBasisText: "",
      decisionStatus: "",
      selectedSource: null,
      active: true,
    }],
    methodSteps: [],
    blockers: [],
    workDocuments,
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  };
}

describe("recipe work-sheet policy", () => {
  test("prefers an explicit primary work sheet over legacy document shape", () => {
    const source = recipe({
      prep: { stage: "prep", scalable: false, ingredientLineIds: ["oil"], stepIds: [] },
    });
    source.primaryWorkStage = "service";

    expect(inferPrimaryWorkStage(source)).toBe("service");
  });

  test("infers exactly one legacy work sheet without mutating the recipe", () => {
    const source = recipe({
      prep: { stage: "prep", scalable: false, ingredientLineIds: ["oil"], stepIds: [] },
    });
    const before = structuredClone(source);

    expect(inferPrimaryWorkStage(source)).toBe("prep");
    expect(source).toEqual(before);
    expect(source).not.toHaveProperty("primaryWorkStage");
  });

  test("does not guess zero-stage or mixed-stage legacy recipes", () => {
    expect(inferPrimaryWorkStage(recipe({}))).toBeNull();
    expect(inferPrimaryWorkStage(recipe({
      cook: { stage: "cook", scalable: false, ingredientLineIds: ["oil"], stepIds: [] },
      service: { stage: "service", scalable: false, ingredientLineIds: ["oil"], stepIds: [] },
    }))).toBeNull();
  });

  test("reports ingredient routing and whether it inherits the primary work sheet", () => {
    const source = recipe({
      prep: { stage: "prep", scalable: false, ingredientLineIds: ["oil"], stepIds: [] },
      service: { stage: "service", scalable: false, ingredientLineIds: [], stepIds: [] },
    });

    expect(ingredientWorkStages(source, "oil")).toEqual(["prep"]);
    expect(isInheritedIngredientRouting(source, "oil", "prep")).toBe(true);
    source.workDocuments.service?.ingredientLineIds.push("oil");
    expect(ingredientWorkStages(source, "oil")).toEqual(["prep", "service"]);
    expect(isInheritedIngredientRouting(source, "oil", "prep")).toBe(false);
  });

  test("derives effective routing for first selection, primary changes and preserved exceptions", () => {
    expect(ingredientStagesAfterPrimaryChange([], null, "prep", false)).toEqual(["prep"]);
    expect(ingredientStagesAfterPrimaryChange(["cook", "service"], null, "service", true)).toEqual(["cook", "service"]);
    expect(ingredientStagesAfterPrimaryChange(["prep"], "prep", "cook", true)).toEqual(["cook"]);
    expect(ingredientStagesAfterPrimaryChange(["prep", "service"], "prep", "cook", true)).toEqual(["prep", "service"]);
    expect(methodStageAfterPrimaryChange("prep", "prep", "cook", true)).toBe("cook");
    expect(methodStageAfterPrimaryChange("service", "prep", "cook", true)).toBe("service");
    expect(methodStageAfterPrimaryChange("cook", null, "prep", false)).toBe("prep");
    expect(methodStageAfterPrimaryChange("cook", null, "prep", true)).toBe("cook");
  });
});
