import type { CookbookV6Recipe } from "../../domain/cookbookV6/types.ts";
import type {
  FoodCostIncompleteReason,
  RecipeFoodCostProjection,
  RecipeLineCostResult,
} from "../../domain/foodCost/types.ts";

export const FOOD_COST_REASON_TEXT: Record<FoodCostIncompleteReason, string> = {
  MISSING_SPECIFICATION: "เลือกวัตถุดิบให้ตรงรายการก่อน",
  MISSING_COST_OBSERVATION: "ยังไม่มีราคาซื้อที่อนุมัติ",
  UNSUPPORTED_CURRENCY: "ราคาซื้อรายการนี้ยังไม่ใช่เงินบาท",
  INVALID_PURCHASE_PACK: "ข้อมูลขนาดบรรจุหรือราคาซื้อยังไม่ครบ",
  INVALID_QUANTITY: "ปริมาณที่ใช้ในสูตรยังไม่พร้อมคำนวณ",
  MISSING_CONVERSION: "ยังไม่มีวิธีแปลงหน่วยนี้สำหรับวัตถุดิบ",
  MISSING_YIELD_EVIDENCE: "ยังไม่มีสัดส่วนที่ใช้ได้หลังเตรียม",
  INVALID_YIELD: "สัดส่วนที่ใช้ได้หลังเตรียมยังไม่ถูกต้อง",
  MISSING_COMPONENT_RECIPE: "ไม่พบสูตรเตรียมที่อ้างถึง",
  MISSING_RECIPE_YIELD: "สูตรเตรียมยังไม่มีผลผลิต",
  COMPONENT_UNIT_MISMATCH: "หน่วยที่ใช้ไม่ตรงกับผลผลิตของสูตรเตรียม",
  COMPONENT_INCOMPLETE: "สูตรเตรียมนี้ยังคำนวณต้นทุนไม่ครบ",
  COMPONENT_CYCLE: "สูตรเตรียมอ้างกลับมาหากัน จึงยังคำนวณไม่ได้",
};

export interface FoodCostLineView {
  lineId: string;
  name: string;
  quantityLabel: string;
  state: RecipeLineCostResult["state"];
  costThb: string | null;
  explanation: string | null;
  hasStalePrice: boolean;
}

export interface FoodCostRecipeView {
  recipeId: string;
  code: string | null;
  name: string;
  category: string;
  state: RecipeFoodCostProjection["state"];
  statusLabel: "ครบแล้ว" | "ข้อมูลไม่ครบ" | "ยังไม่มีวัตถุดิบ";
  knownCostSubtotalThb: string | null;
  coverageLabel: string;
  hasStalePrice: boolean;
  warningLabel: string | null;
  completeBatchCostThb: string | null;
  portionCostThb: string | null;
  foodCostPercent: string | null;
  grossMarginPerPortionThb: string | null;
  lines: FoodCostLineView[];
}

function lineView(recipe: CookbookV6Recipe, result: RecipeLineCostResult): FoodCostLineView {
  const source = recipe.ingredients.find(({ lineId }) => lineId === result.lineId);
  const name = source?.name ?? "รายการในสูตร";
  const quantityLabel = [source?.amountText, source?.unitText].filter(Boolean).join(" ");
  return result.state === "ready" ? {
    lineId: result.lineId,
    name,
    quantityLabel,
    state: result.state,
    costThb: result.displayCostThb,
    explanation: null,
    hasStalePrice: result.warningCodes.includes("STALE_COST_OBSERVATION"),
  } : {
    lineId: result.lineId,
    name,
    quantityLabel,
    state: result.state,
    costThb: null,
    explanation: FOOD_COST_REASON_TEXT[result.reasonCode],
    hasStalePrice: false,
  };
}

export function buildFoodCostRecipeViews(
  recipes: readonly CookbookV6Recipe[],
  projections: readonly RecipeFoodCostProjection[],
): FoodCostRecipeView[] {
  const recipeById = new Map(recipes.map((recipe) => [recipe.recipeId, recipe]));
  return projections.flatMap((projection): FoodCostRecipeView[] => {
    const recipe = recipeById.get(projection.recipeId);
    if (recipe === undefined) return [];
    const empty = projection.coverage.totalLines === 0;
    const hasStalePrice = projection.warningCodes.includes("STALE_COST_OBSERVATION");
    return [{
      recipeId: recipe.recipeId,
      code: recipe.code,
      name: recipe.name,
      category: recipe.category,
      state: empty ? "partial" : projection.state,
      statusLabel: empty
        ? "ยังไม่มีวัตถุดิบ"
        : projection.state === "complete" ? "ครบแล้ว" : "ข้อมูลไม่ครบ",
      knownCostSubtotalThb: empty ? null : projection.knownCostSubtotal.displayThb,
      coverageLabel: empty
        ? "0 รายการ"
        : `คำนวณได้ ${String(projection.coverage.readyLines)} จาก ${String(projection.coverage.totalLines)} รายการ`,
      hasStalePrice,
      warningLabel: hasStalePrice ? "มีราคาที่เก่ากว่า 30 วัน แต่ยังใช้คำนวณอยู่" : null,
      completeBatchCostThb: empty ? null : projection.completeBatchCost?.displayThb ?? null,
      portionCostThb: empty ? null : projection.portionCost?.displayThb ?? null,
      foodCostPercent: empty ? null : projection.foodCostPercent,
      grossMarginPerPortionThb: empty ? null : projection.grossMarginPerPortion?.displayThb ?? null,
      lines: projection.lineResults.map((result) => lineView(recipe, result)),
    }];
  });
}
