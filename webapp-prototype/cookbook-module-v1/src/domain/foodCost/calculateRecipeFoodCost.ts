import { calculateDirectIngredientCost } from "./directIngredientCost.ts";
import {
  addExact,
  compareExact,
  divideExact,
  multiplyExact,
  parseExactNumber,
  roundHalfUp,
  serializeExact,
  type ExactNumber,
  type SerializedExactNumber,
} from "./exactNumber.ts";
import type {
  CalculateRecipeFoodCostInput,
  FoodCostIncompleteReason,
  FoodCostRecipeInput,
  FoodCostRecipeLine,
  FoodCostWarningCode,
  MoneyProjection,
  RecipeFoodCostProjection,
  RecipeLineCostResult,
} from "./types.ts";

const ZERO: ExactNumber = { numerator: 0n, denominator: 1n };

function deserialize(value: SerializedExactNumber): ExactNumber {
  return { numerator: BigInt(value.numerator), denominator: BigInt(value.denominator) };
}

function money(value: ExactNumber): MoneyProjection {
  return { exact: serializeExact(value), displayThb: roundHalfUp(value, 2) };
}

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}

function incompleteLine(
  lineId: string,
  reasonCode: FoodCostIncompleteReason,
  options: {
    componentReasonCode?: FoodCostIncompleteReason;
    warningCodes?: FoodCostWarningCode[];
    evidenceIds?: string[];
  } = {},
): RecipeLineCostResult {
  return {
    state: "incomplete",
    lineId,
    reasonCode,
    ...(options.componentReasonCode === undefined
      ? {} : { componentReasonCode: options.componentReasonCode }),
    warningCodes: options.warningCodes ?? [],
    evidenceIds: options.evidenceIds ?? [],
  };
}

function directLineResult(
  input: CalculateRecipeFoodCostInput,
  line: Extract<FoodCostRecipeLine, { type: "ingredient" }>,
): RecipeLineCostResult {
  const result = calculateDirectIngredientCost({
    specificationId: line.specificationId,
    quantityText: line.quantityText,
    unit: line.unit,
    observations: input.observations,
    conversions: input.conversions,
    usableYield: input.usableYields.find(({ specificationId }) =>
      specificationId === line.specificationId) ?? null,
    snapshotAt: input.snapshotAt,
  });
  return result.state === "ready"
    ? { ...result, lineId: line.lineId }
    : { ...result, lineId: line.lineId };
}

function localFailure(projection: RecipeFoodCostProjection): FoodCostIncompleteReason | null {
  const incomplete = projection.lineResults.find((line) => line.state === "incomplete");
  return incomplete?.state === "incomplete" ? incomplete.reasonCode : null;
}

export function calculateRecipeFoodCost(
  input: CalculateRecipeFoodCostInput,
): RecipeFoodCostProjection {
  const recipes = new Map(input.recipes.map((recipe) => [recipe.recipeId, recipe]));
  const memo = new Map<string, RecipeFoodCostProjection>();

  const calculate = (
    recipeId: string,
    recursionStack: readonly string[],
  ): RecipeFoodCostProjection | null => {
    const cached = memo.get(recipeId);
    if (cached !== undefined) return cached;
    const recipe = recipes.get(recipeId);
    if (recipe === undefined) return null;

    const lineResults = recipe.lines.filter(({ active }) => active).map((line): RecipeLineCostResult => {
      if (line.type === "ingredient") return directLineResult(input, line);
      if (recursionStack.includes(line.componentRecipeId)) {
        return incompleteLine(line.lineId, "COMPONENT_CYCLE");
      }
      const child = calculate(line.componentRecipeId, [...recursionStack, line.componentRecipeId]);
      if (child === null) return incompleteLine(line.lineId, "MISSING_COMPONENT_RECIPE");
      if (child.state === "partial" || child.completeBatchCost === null) {
        const childReason = localFailure(child) ?? "COMPONENT_INCOMPLETE";
        const reasonCode = childReason === "COMPONENT_CYCLE"
          ? "COMPONENT_CYCLE"
          : "COMPONENT_INCOMPLETE";
        return incompleteLine(line.lineId, reasonCode, {
          componentReasonCode: childReason,
          warningCodes: child.warningCodes,
          evidenceIds: child.evidenceIds,
        });
      }
      if (recipes.get(line.componentRecipeId)?.yield === null) {
        return incompleteLine(line.lineId, "MISSING_RECIPE_YIELD");
      }
      const childRecipe = recipes.get(line.componentRecipeId)!;
      const childYield = parseExactNumber(childRecipe.yield!.quantityText);
      const requiredQuantity = parseExactNumber(line.quantityText);
      if (childYield === null || requiredQuantity === null ||
        compareExact(childYield, ZERO) <= 0 || compareExact(requiredQuantity, ZERO) <= 0) {
        return incompleteLine(line.lineId, "MISSING_RECIPE_YIELD");
      }
      if (childRecipe.yield!.unit !== line.unit) {
        return incompleteLine(line.lineId, "COMPONENT_UNIT_MISMATCH");
      }
      if (child.coverage.totalLines === 0) {
        return incompleteLine(line.lineId, "COMPONENT_INCOMPLETE");
      }
      const exactCost = divideExact(
        multiplyExact(deserialize(child.completeBatchCost.exact), requiredQuantity),
        childYield,
      );
      if (exactCost === null) return incompleteLine(line.lineId, "MISSING_RECIPE_YIELD");
      return {
        state: "ready",
        lineId: line.lineId,
        exactCost: serializeExact(exactCost),
        displayCostThb: roundHalfUp(exactCost, 2),
        warningCodes: child.warningCodes,
        evidenceIds: child.evidenceIds,
      };
    });

    let exactSubtotal = ZERO;
    const readyLines = lineResults.filter((line) => line.state === "ready");
    for (const line of readyLines) {
      exactSubtotal = addExact(exactSubtotal, deserialize(line.exactCost));
    }
    const complete = readyLines.length === lineResults.length;
    const completeBatchCost = complete ? money(exactSubtotal) : null;
    const portionMetrics = completeBatchCost === null
      ? { portionCost: null, foodCostPercent: null, grossMarginPerPortion: null }
      : calculatePortionMetrics(recipe, exactSubtotal);

    const projection: RecipeFoodCostProjection = {
      recipeId: recipe.recipeId,
      revisionId: recipe.revisionId,
      state: complete ? "complete" : "partial",
      lineResults,
      knownCostSubtotal: money(exactSubtotal),
      coverage: { readyLines: readyLines.length, totalLines: lineResults.length },
      completeBatchCost,
      ...portionMetrics,
      warningCodes: uniqueSorted(lineResults.flatMap(({ warningCodes }) => warningCodes)) as FoodCostWarningCode[],
      evidenceIds: uniqueSorted(lineResults.flatMap(({ evidenceIds }) => evidenceIds)),
    };
    memo.set(recipeId, projection);
    return projection;
  };

  const projection = calculate(input.recipeId, [input.recipeId]);
  if (projection === null) throw new Error(`Unknown food-cost recipe: ${input.recipeId}`);
  return projection;
}

function calculatePortionMetrics(
  recipe: FoodCostRecipeInput,
  exactBatchCost: ExactNumber,
): Pick<RecipeFoodCostProjection, "portionCost" | "foodCostPercent" | "grossMarginPerPortion"> {
  const recipeYield = recipe.yield === null ? null : parseExactNumber(recipe.yield.quantityText);
  if (recipeYield === null || compareExact(recipeYield, ZERO) <= 0) {
    return { portionCost: null, foodCostPercent: null, grossMarginPerPortion: null };
  }
  const exactPortionCost = divideExact(exactBatchCost, recipeYield);
  if (exactPortionCost === null) {
    return { portionCost: null, foodCostPercent: null, grossMarginPerPortion: null };
  }
  const sellingPrice = parseExactNumber(recipe.sellingPriceText ?? "");
  if (sellingPrice === null || compareExact(sellingPrice, ZERO) <= 0) {
    return { portionCost: money(exactPortionCost), foodCostPercent: null, grossMarginPerPortion: null };
  }
  const percent = divideExact(multiplyExact(exactPortionCost, parseExactNumber("100")!), sellingPrice)!;
  const margin = addExact(sellingPrice, {
    numerator: -exactPortionCost.numerator,
    denominator: exactPortionCost.denominator,
  });
  return {
    portionCost: money(exactPortionCost),
    foodCostPercent: roundHalfUp(percent, 2),
    grossMarginPerPortion: money(margin),
  };
}
