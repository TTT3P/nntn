import type { IngredientLine, RecipeVersion } from "../cookbook/types";

export type RecipeMissingFieldCode =
  | "ingredients"
  | "ingredient_quantity"
  | "component_recipe"
  | "method"
  | "yield"
  | "review";

export interface RecipeMissingField {
  code: RecipeMissingFieldCode;
  label: string;
}

export interface RecipeCompleteness {
  complete: boolean;
  missingFields: RecipeMissingField[];
}

const FIELD_LABELS: Record<RecipeMissingFieldCode, string> = {
  ingredients: "รายการวัตถุดิบ",
  ingredient_quantity: "ปริมาณวัตถุดิบ",
  component_recipe: "สูตรประกอบ",
  method: "วิธีทำ",
  yield: "ผลผลิต",
  review: "ข้อมูลที่ต้องยืนยัน",
};

const INVISIBLE_CHARACTER = /[\p{White_Space}\p{Cc}\p{Cf}\p{Cs}\p{M}]/u;

function hasMeaningfulText(value: unknown): value is string {
  if (typeof value !== "string") return false;
  for (const character of value) {
    if (!INVISIBLE_CHARACTER.test(character)) return true;
  }
  return false;
}

function hasQuantity(line: IngredientLine): boolean {
  return hasMeaningfulText(line.sourceText) ||
    (typeof line.sourceValue === "number" && hasMeaningfulText(line.sourceUnit));
}

export function evaluateRecipeCompleteness(recipe: RecipeVersion): RecipeCompleteness {
  const missingCodes: RecipeMissingFieldCode[] = [];
  if (recipe.lines.length === 0) {
    missingCodes.push("ingredients");
  } else {
    if (recipe.lines.some((line) => !hasQuantity(line))) missingCodes.push("ingredient_quantity");
    if (recipe.lines.some((line) => line.itemKind === "prepared_recipe" && line.componentRecipeId === null)) {
      missingCodes.push("component_recipe");
    }
  }
  const hasMethod = hasMeaningfulText(recipe.methodText) || (recipe.methodTables?.length ?? 0) > 0;
  if (!hasMethod) missingCodes.push("method");
  if (!hasMeaningfulText(recipe.yieldText)) missingCodes.push("yield");
  if (recipe.reviewState === "blocked" || recipe.reviewState === "conflict" || recipe.blockers.length > 0) {
    missingCodes.push("review");
  }
  const missingFields = missingCodes.map((code) => ({ code, label: FIELD_LABELS[code] }));
  return { complete: missingFields.length === 0, missingFields };
}
