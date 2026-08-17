import {
  compareExact,
  divideExact,
  multiplyExact,
  parseExactNumber,
  roundHalfUp,
  serializeExact,
  type ExactNumber,
} from "./exactNumber.ts";
import type {
  DirectIngredientCostInput,
  DirectLineCostResult,
  FoodCostConversionEvidence,
  FoodCostIncompleteReason,
  FoodCostObservation,
  FoodCostWarningCode,
} from "./types.ts";

const ZERO: ExactNumber = { numerator: 0n, denominator: 1n };
const ONE: ExactNumber = { numerator: 1n, denominator: 1n };
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

function incomplete(
  reasonCode: FoodCostIncompleteReason,
  evidenceIds: string[] = [],
  warningCodes: FoodCostWarningCode[] = [],
): DirectLineCostResult {
  return { state: "incomplete", reasonCode, warningCodes, evidenceIds };
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function selectObservation(
  observations: readonly FoodCostObservation[],
  specificationId: string,
  snapshotAt: string,
): FoodCostObservation | null {
  const snapshotTime = Date.parse(snapshotAt);
  if (!Number.isFinite(snapshotTime)) return null;

  const eligible = observations
    .filter((candidate) => {
      const effectiveTime = Date.parse(candidate.effectiveAt);
      const recordedTime = Date.parse(candidate.recordedAt);
      return candidate.specificationId === specificationId &&
        candidate.approvalState === "approved" &&
        Number.isFinite(effectiveTime) && effectiveTime <= snapshotTime &&
        Number.isFinite(recordedTime) && recordedTime <= snapshotTime;
    })
    .toSorted((left, right) =>
      Date.parse(right.effectiveAt) - Date.parse(left.effectiveAt) ||
      Date.parse(right.recordedAt) - Date.parse(left.recordedAt) ||
      compareText(right.observationId, left.observationId));
  return eligible[0] ?? null;
}

function exactMetricFactor(fromUnit: string, toUnit: string): ExactNumber | null {
  if (fromUnit === toUnit) return ONE;
  if ((fromUnit === "kg" && toUnit === "g") || (fromUnit === "L" && toUnit === "ml")) {
    return parseExactNumber("1000");
  }
  if ((fromUnit === "g" && toUnit === "kg") || (fromUnit === "ml" && toUnit === "L")) {
    return parseExactNumber("0.001");
  }
  return null;
}

function approvedConversion(
  evidence: readonly FoodCostConversionEvidence[],
  specificationId: string,
  fromUnit: string,
  toUnit: string,
): { factor: ExactNumber; conversionId: string } | null {
  for (const candidate of evidence) {
    if (candidate.specificationId !== specificationId ||
      candidate.approvalState !== "approved") continue;
    const explicitFactor = parseExactNumber(candidate.factorText);
    if (explicitFactor === null || compareExact(explicitFactor, ZERO) <= 0) continue;
    if (candidate.fromUnit === fromUnit) {
      const metricFactor = exactMetricFactor(candidate.toUnit, toUnit);
      if (metricFactor === null) continue;
      return {
        factor: multiplyExact(explicitFactor, metricFactor),
        conversionId: candidate.conversionId,
      };
    }
    if (candidate.toUnit === fromUnit) {
      const metricFactor = exactMetricFactor(candidate.fromUnit, toUnit);
      if (metricFactor === null) continue;
      const inverseFactor = divideExact(metricFactor, explicitFactor);
      if (inverseFactor !== null) {
        return { factor: inverseFactor, conversionId: candidate.conversionId };
      }
    }
  }
  return null;
}

export function calculateDirectIngredientCost(
  input: DirectIngredientCostInput,
): DirectLineCostResult {
  const specificationId = input.specificationId?.trim() ?? "";
  if (specificationId.length === 0) return incomplete("MISSING_SPECIFICATION");

  const snapshotAt = input.snapshotAt ?? "";
  const observation = selectObservation(input.observations ?? [], specificationId, snapshotAt);
  if (observation === null) return incomplete("MISSING_COST_OBSERVATION");
  const observationEvidence = [observation.observationId];
  if (observation.currency !== "THB") {
    return incomplete("UNSUPPORTED_CURRENCY", observationEvidence);
  }

  const quantity = parseExactNumber(input.quantityText ?? "");
  if (quantity === null || compareExact(quantity, ZERO) <= 0 || (input.unit ?? "").trim() === "") {
    return incomplete("INVALID_QUANTITY", observationEvidence);
  }

  const packCount = parseExactNumber(observation.purchasePack.packCountText);
  const netContent = parseExactNumber(observation.purchasePack.netContentQuantityText);
  const price = parseExactNumber(observation.priceText);
  if (packCount === null || netContent === null || price === null ||
    compareExact(packCount, ZERO) <= 0 || compareExact(netContent, ZERO) <= 0 ||
    compareExact(price, ZERO) <= 0 || observation.purchasePack.netContentUnit.trim() === "") {
    return incomplete("INVALID_PURCHASE_PACK", observationEvidence);
  }

  const usableYield = input.usableYield;
  if (usableYield === null || usableYield === undefined ||
    usableYield.specificationId !== specificationId || usableYield.approvalState !== "approved") {
    return incomplete("MISSING_YIELD_EVIDENCE", observationEvidence);
  }
  const yieldFactor = parseExactNumber(usableYield.factorText);
  if (yieldFactor === null || compareExact(yieldFactor, ZERO) <= 0 || compareExact(yieldFactor, ONE) > 0) {
    return incomplete("INVALID_YIELD", [...observationEvidence, usableYield.yieldEvidenceId]);
  }
  const evidenceIds = [...observationEvidence, usableYield.yieldEvidenceId];

  const fromUnit = input.unit ?? "";
  const toUnit = observation.purchasePack.netContentUnit;
  let conversionFactor = exactMetricFactor(fromUnit, toUnit);
  if (conversionFactor === null) {
    const conversion = approvedConversion(
      input.conversions ?? [], specificationId, fromUnit, toUnit,
    );
    if (conversion === null) return incomplete("MISSING_CONVERSION", evidenceIds);
    conversionFactor = conversion.factor;
    evidenceIds.push(conversion.conversionId);
  }

  const purchasedQuantity = divideExact(multiplyExact(quantity, conversionFactor), yieldFactor);
  const totalPackContent = multiplyExact(packCount, netContent);
  const packFraction = purchasedQuantity === null
    ? null
    : divideExact(purchasedQuantity, totalPackContent);
  if (packFraction === null) return incomplete("INVALID_PURCHASE_PACK", evidenceIds);
  const exactCost = multiplyExact(price, packFraction);

  const warningCodes: FoodCostWarningCode[] = [];
  const age = Date.parse(snapshotAt) - Date.parse(observation.effectiveAt);
  if (Number.isFinite(age) && age > 30 * DAY_IN_MILLISECONDS) {
    warningCodes.push("STALE_COST_OBSERVATION");
  }

  return {
    state: "ready",
    exactCost: serializeExact(exactCost),
    displayCostThb: roundHalfUp(exactCost, 2),
    warningCodes,
    evidenceIds,
  };
}
