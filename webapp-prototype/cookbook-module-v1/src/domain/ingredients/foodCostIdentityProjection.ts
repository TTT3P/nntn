import type { CookbookV6IngredientLine } from "../cookbookV6/types.ts";
import {
  exactMetricFactor,
  selectEffectiveObservation,
  validateYieldEvidence,
} from "./ingredientPolicy.ts";
import type { IngredientMasterSnapshot } from "./types.ts";

export type RecipeLineCostIdentityResult =
  | { state: "missing-specification"; specificationId: string | null }
  | { state: "missing-cost-observation"; specificationId: string }
  | {
    state: "missing-conversion";
    specificationId: string;
    observationId: string;
  }
  | {
    state: "missing-yield-evidence";
    specificationId: string;
    observationId: string;
    conversionId: string | null;
  }
  | {
    state: "ready";
    specificationId: string;
    observationId: string;
    conversionId: string | null;
    yieldEvidenceId: string;
  };

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function projectRecipeLineCostIdentity(
  line: CookbookV6IngredientLine,
  master: IngredientMasterSnapshot,
  snapshotAt: string,
): RecipeLineCostIdentityResult {
  const specificationId = line.ingredientSpecificationId;
  const specification = specificationId === null
    ? undefined
    : master.specifications.find((candidate) =>
      candidate.specificationId === specificationId &&
      candidate.status === "active" &&
      candidate.approvalState === "approved");
  if (specificationId === null || specification === undefined) {
    return { state: "missing-specification", specificationId };
  }

  const observation = selectEffectiveObservation(
    master.costObservations.filter((candidate) =>
      candidate.specificationId === specificationId),
    snapshotAt,
  );
  if (observation === null) {
    return { state: "missing-cost-observation", specificationId };
  }

  let conversionId: string | null = null;
  if (
    line.unitText !== observation.purchaseUnit &&
    exactMetricFactor(line.unitText, observation.purchaseUnit) === null
  ) {
    const conversion = master.unitConversions
      .filter((candidate) =>
        candidate.specificationId === specificationId &&
        candidate.fromUnit === line.unitText &&
        candidate.toUnit === observation.purchaseUnit &&
        candidate.approvalState === "approved")
      .sort((left, right) => compareText(left.conversionId, right.conversionId))[0];
    if (conversion === undefined) {
      return {
        state: "missing-conversion",
        specificationId,
        observationId: observation.observationId,
      };
    }
    conversionId = conversion.conversionId;
  }

  const yieldEvidence = master.usableYields
    .filter((candidate) =>
      candidate.specificationId === specificationId &&
      validateYieldEvidence(candidate).length === 0)
    .sort((left, right) => compareText(left.yieldEvidenceId, right.yieldEvidenceId))[0];
  if (yieldEvidence === undefined) {
    return {
      state: "missing-yield-evidence",
      specificationId,
      observationId: observation.observationId,
      conversionId,
    };
  }

  return {
    state: "ready",
    specificationId,
    observationId: observation.observationId,
    conversionId,
    yieldEvidenceId: yieldEvidence.yieldEvidenceId,
  };
}
