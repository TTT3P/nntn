import { expect, test } from "vitest";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import type { CookbookV6Recipe } from "./types.ts";
import { evaluateRecipeApproval } from "./recipeApproval.ts";

function makeIngredientMaster() {
  const snapshot = makeIngredientMasterSnapshot();
  const approved = snapshot.specifications[0]!;
  snapshot.specifications.push(
    {
      ...structuredClone(approved),
      specificationId: "spec-pending",
      approvalState: "pending",
    },
    {
      ...structuredClone(approved),
      specificationId: "spec-inactive",
      status: "inactive",
    },
  );
  return snapshot;
}

function makeRecipeWithDirectLine(
  ingredientSpecificationId: string | null,
  lineId = "line-1",
): CookbookV6Recipe {
  return {
    recipeId: "recipe-1",
    code: "RCP-001",
    name: "สูตรทดสอบ",
    kind: "prepared_recipe",
    category: "ซอสและน้ำจิ้ม",
    active: true,
    reviewState: "confirmed",
    sourceLocators: [],
    yieldText: "1 หม้อ",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [{
      lineId,
      name: "ซอสหอยนางรม",
      kind: "ingredient",
      amountText: "10",
      unitText: "กรัม",
      sourceDisplayText: "10 กรัม",
      ingredientId: null,
      ingredientSpecificationId,
      componentRecipeId: null,
      servingNote: "",
      costBasisText: "",
      decisionStatus: "confirmed",
      selectedSource: "owner_confirmation",
      active: true,
    }],
    methodSteps: [{
      stepId: "step-1",
      stage: "prep",
      instruction: "ผสมให้เข้ากัน",
      order: 0,
    }],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  };
}

test.each([
  [null, "MISSING_INGREDIENT_SPECIFICATION"],
  ["spec-missing", "UNKNOWN_INGREDIENT_SPECIFICATION"],
  ["spec-pending", "UNAPPROVED_INGREDIENT_SPECIFICATION"],
  ["spec-inactive", "INACTIVE_INGREDIENT_SPECIFICATION"],
] as const)("fails closed for %s", (specificationId, code) => {
  const recipe = makeRecipeWithDirectLine(specificationId);

  expect(evaluateRecipeApproval(recipe, makeIngredientMaster())).toEqual({
    approvable: false,
    issues: [expect.objectContaining({ code, recipeId: recipe.recipeId, lineId: "line-1" })],
  });
});

test("does not require a specification on component lines", () => {
  const recipe = makeRecipeWithDirectLine(null);
  recipe.ingredients[0]!.kind = "prepared_recipe";
  recipe.ingredients[0]!.componentRecipeId = "component-1";

  expect(evaluateRecipeApproval(recipe, makeIngredientMaster()))
    .toEqual({ approvable: true, issues: [] });
});

test("rejects a component line without a component recipe identity", () => {
  const recipe = makeRecipeWithDirectLine(null);
  recipe.ingredients[0]!.kind = "prepared_recipe";

  expect(evaluateRecipeApproval(recipe, makeIngredientMaster())).toEqual({
    approvable: false,
    issues: [{
      code: "INVALID_INGREDIENT_IDENTITY_STATE",
      recipeId: "recipe-1",
      lineId: "line-1",
    }],
  });
});

test("ignores inactive direct lines", () => {
  const recipe = makeRecipeWithDirectLine(null);
  recipe.ingredients[0]!.active = false;

  expect(evaluateRecipeApproval(recipe, makeIngredientMaster()))
    .toEqual({ approvable: true, issues: [] });
});

test("rejects mixed direct and component identity states", () => {
  const direct = makeRecipeWithDirectLine("spec-oyster-sauce-standard");
  direct.ingredients[0]!.componentRecipeId = "component-1";
  const component = makeRecipeWithDirectLine("spec-oyster-sauce-standard", "line-2");
  component.ingredients[0]!.kind = "prepared_recipe";
  component.ingredients[0]!.componentRecipeId = "component-1";

  expect(evaluateRecipeApproval({
    ...direct,
    ingredients: [direct.ingredients[0]!, component.ingredients[0]!],
  }, makeIngredientMaster())).toEqual({
    approvable: false,
    issues: [
      { code: "INVALID_INGREDIENT_IDENTITY_STATE", recipeId: "recipe-1", lineId: "line-1" },
      { code: "INVALID_INGREDIENT_IDENTITY_STATE", recipeId: "recipe-1", lineId: "line-2" },
    ],
  });
});

test("sorts approval issues by recipe, line and code", () => {
  const recipe = makeRecipeWithDirectLine(null, "line-z");
  recipe.ingredients.push(makeRecipeWithDirectLine("spec-missing", "line-a").ingredients[0]!);

  expect(evaluateRecipeApproval(recipe, makeIngredientMaster()).issues).toEqual([
    { code: "UNKNOWN_INGREDIENT_SPECIFICATION", recipeId: "recipe-1", lineId: "line-a" },
    { code: "MISSING_INGREDIENT_SPECIFICATION", recipeId: "recipe-1", lineId: "line-z" },
  ]);
});

test("does not let pending cost evidence block culinary approval", () => {
  const ingredientMaster = makeIngredientMaster();
  ingredientMaster.costObservations[0]!.approvalState = "pending";

  expect(evaluateRecipeApproval(
    makeRecipeWithDirectLine("spec-oyster-sauce-standard"),
    ingredientMaster,
  )).toEqual({ approvable: true, issues: [] });
});
