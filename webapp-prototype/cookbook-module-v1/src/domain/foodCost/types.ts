import type { SerializedExactNumber } from "./exactNumber.ts";

export type FoodCostApprovalState = "pending" | "approved" | "rejected";

export type FoodCostIncompleteReason =
  | "MISSING_SPECIFICATION"
  | "MISSING_COST_OBSERVATION"
  | "UNSUPPORTED_CURRENCY"
  | "INVALID_PURCHASE_PACK"
  | "INVALID_QUANTITY"
  | "MISSING_CONVERSION"
  | "MISSING_YIELD_EVIDENCE"
  | "INVALID_YIELD"
  | "MISSING_COMPONENT_RECIPE"
  | "MISSING_RECIPE_YIELD"
  | "COMPONENT_UNIT_MISMATCH"
  | "COMPONENT_INCOMPLETE"
  | "COMPONENT_CYCLE";

export type FoodCostWarningCode = "STALE_COST_OBSERVATION";

export interface FoodCostPurchasePack {
  label: string;
  packCountText: string;
  netContentQuantityText: string;
  netContentUnit: string;
}

export interface FoodCostObservation {
  observationId: string;
  specificationId: string;
  priceText: string;
  currency: string;
  purchasePack: FoodCostPurchasePack;
  effectiveAt: string;
  recordedAt: string;
  approvalState: FoodCostApprovalState;
}

export interface FoodCostConversionEvidence {
  conversionId: string;
  specificationId: string;
  fromUnit: string;
  toUnit: string;
  factorText: string;
  approvalState: FoodCostApprovalState;
}

export interface FoodCostYieldEvidence {
  yieldEvidenceId: string;
  specificationId: string;
  factorText: string;
  approvalState: FoodCostApprovalState;
}

export interface DirectIngredientCostInput {
  specificationId: string | null;
  quantityText: string;
  unit: string;
  observations: readonly FoodCostObservation[];
  conversions: readonly FoodCostConversionEvidence[];
  usableYield: FoodCostYieldEvidence | null;
  snapshotAt: string;
}

export interface ReadyDirectLineCostResult {
  state: "ready";
  exactCost: SerializedExactNumber;
  displayCostThb: string;
  warningCodes: FoodCostWarningCode[];
  evidenceIds: string[];
}

export interface IncompleteDirectLineCostResult {
  state: "incomplete";
  reasonCode: FoodCostIncompleteReason;
  warningCodes: FoodCostWarningCode[];
  evidenceIds: string[];
}

export type DirectLineCostResult = ReadyDirectLineCostResult | IncompleteDirectLineCostResult;

export interface FoodCostRecipeYield {
  quantityText: string;
  unit: string;
}

export type FoodCostRecipeLine =
  | {
    type: "ingredient";
    lineId: string;
    specificationId: string | null;
    quantityText: string;
    unit: string;
    active: boolean;
  }
  | {
    type: "component";
    lineId: string;
    componentRecipeId: string;
    quantityText: string;
    unit: string;
    active: boolean;
  };

export interface FoodCostRecipeInput {
  recipeId: string;
  revisionId: string;
  yield: FoodCostRecipeYield | null;
  sellingPriceText?: string;
  lines: readonly FoodCostRecipeLine[];
}

export interface CalculateRecipeFoodCostInput {
  recipeId: string;
  recipes: readonly FoodCostRecipeInput[];
  observations: readonly FoodCostObservation[];
  conversions: readonly FoodCostConversionEvidence[];
  usableYields: readonly FoodCostYieldEvidence[];
  snapshotAt: string;
}

export interface MoneyProjection {
  exact: SerializedExactNumber;
  displayThb: string;
}

export interface ReadyRecipeLineCost {
  state: "ready";
  lineId: string;
  exactCost: SerializedExactNumber;
  displayCostThb: string;
  warningCodes: FoodCostWarningCode[];
  evidenceIds: string[];
}

export interface IncompleteRecipeLineCost {
  state: "incomplete";
  lineId: string;
  reasonCode: FoodCostIncompleteReason;
  componentReasonCode?: FoodCostIncompleteReason;
  warningCodes: FoodCostWarningCode[];
  evidenceIds: string[];
}

export type RecipeLineCostResult = ReadyRecipeLineCost | IncompleteRecipeLineCost;

export interface RecipeFoodCostProjection {
  recipeId: string;
  revisionId: string;
  state: "complete" | "partial";
  lineResults: RecipeLineCostResult[];
  knownCostSubtotal: MoneyProjection;
  coverage: { readyLines: number; totalLines: number };
  completeBatchCost: MoneyProjection | null;
  portionCost: MoneyProjection | null;
  foodCostPercent: string | null;
  grossMarginPerPortion: MoneyProjection | null;
  warningCodes: FoodCostWarningCode[];
  evidenceIds: string[];
}
