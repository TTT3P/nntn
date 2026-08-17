import type { CookbookV6Document, CookbookV6Recipe } from "../cookbookV6/types.ts";
import type { IngredientMasterSnapshot } from "../ingredients/types.ts";
import type {
  CalculateRecipeFoodCostInput,
  FoodCostRecipeInput,
  FoodCostRecipeYield,
} from "./types.ts";

export type CurrentFoodCostInputs = Omit<CalculateRecipeFoodCostInput, "recipeId">;

function text(value: number): string {
  return String(value);
}

function parseYield(value: string): FoodCostRecipeYield | null {
  const match = value.trim().match(/^(\d+(?:\.\d+)?|\d+\/\d+)\s+(\S+)$/u);
  if (match === null) return null;
  return { quantityText: match[1]!, unit: match[2]! };
}

function projectRecipe(recipe: CookbookV6Recipe, generatedAt: string): FoodCostRecipeInput {
  return {
    recipeId: recipe.recipeId,
    revisionId: `${recipe.recipeId}@${generatedAt}`,
    yield: parseYield(recipe.yieldText),
    lines: recipe.ingredients.map((line) => line.componentRecipeId === null
      ? {
        type: "ingredient" as const,
        lineId: line.lineId,
        specificationId: line.ingredientSpecificationId,
        quantityText: line.amountText,
        unit: line.unitText,
        active: line.active,
      }
      : {
        type: "component" as const,
        lineId: line.lineId,
        componentRecipeId: line.componentRecipeId,
        quantityText: line.amountText,
        unit: line.unitText,
        active: line.active,
      }),
  };
}

export function projectCurrentFoodCostInputs(
  document: CookbookV6Document,
  master: IngredientMasterSnapshot,
  snapshotAt: string,
): CurrentFoodCostInputs {
  return {
    recipes: document.recipes.filter(({ active }) => active)
      .map((recipe) => projectRecipe(recipe, document.generatedAt)),
    observations: master.costObservations
      .filter(({ approvalState }) => approvalState === "approved")
      .map((observation) => ({
        observationId: observation.observationId,
        specificationId: observation.specificationId,
        priceText: text(observation.price),
        currency: observation.currency,
        purchasePack: {
          label: `1 ${observation.purchaseUnit}`,
          packCountText: "1",
          netContentQuantityText: text(observation.purchaseQuantity),
          netContentUnit: observation.purchaseUnit,
        },
        effectiveAt: observation.effectiveAt,
        recordedAt: observation.recordedAt,
        approvalState: observation.approvalState,
      })),
    conversions: master.unitConversions
      .filter(({ approvalState }) => approvalState === "approved")
      .map((conversion) => ({
        conversionId: conversion.conversionId,
        specificationId: conversion.specificationId,
        fromUnit: conversion.fromUnit,
        toUnit: conversion.toUnit,
        factorText: text(conversion.factor),
        approvalState: conversion.approvalState,
      })),
    usableYields: master.usableYields
      .filter(({ approvalState }) => approvalState === "approved")
      .map((usableYield) => ({
        yieldEvidenceId: usableYield.yieldEvidenceId,
        specificationId: usableYield.specificationId,
        factorText: text(usableYield.factor),
        approvalState: usableYield.approvalState,
      })),
    snapshotAt,
  };
}
