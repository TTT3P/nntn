import {
  compareExact,
  multiplyExact,
  parseExactNumber,
  roundHalfUp,
  type ExactNumber,
} from "../../domain/foodCost/exactNumber.ts";
import type { UnitConversionEvidence } from "../../domain/ingredients/types.ts";

export interface RawKitchenQuantity {
  readonly amountText: string;
  readonly unitToken: string;
  readonly rawDisplayText: string;
}

export interface UnitLabelProposal {
  readonly rawAmountText: string;
  readonly rawUnitToken: string;
  readonly rawDisplayText: string;
  readonly proposedCanonicalUnit:
    | "tbsp"
    | "tsp"
    | "g"
    | "kg"
    | "ml"
    | "L"
    | "packet"
    | "portion"
    | "egg"
    | "leaf"
    | "set"
    | "bunch"
    | "bottle"
    | "serving"
    | null;
  readonly proposedDisplayLabel: string | null;
  readonly proposalKind: "spelling_only" | "unrecognized";
  readonly physicalQuantityChanged: false;
}

export interface DerivedQuantityLineage {
  readonly specificationId: string;
  readonly origin: RawKitchenQuantity;
  readonly legacy: RawKitchenQuantity;
  readonly conversionEvidenceId: string | null;
  readonly calculatedLegacyQuantity: { readonly amountText: string; readonly unit: string } | null;
  readonly roundingDelta: { readonly amountText: string; readonly unit: string } | null;
  readonly state: "traceable" | "approximate" | "conflict" | "untraced";
}

const UNIT_LABELS = new Map<string, {
  canonical: UnitLabelProposal["proposedCanonicalUnit"];
  display: string;
}>([
  ["ชต.", { canonical: "tbsp", display: "ช้อนโต๊ะ" }],
  ["ช้อนโต๊ะ", { canonical: "tbsp", display: "ช้อนโต๊ะ" }],
  ["tbsp", { canonical: "tbsp", display: "ช้อนโต๊ะ" }],
  ["ชช.", { canonical: "tsp", display: "ช้อนชา" }],
  ["ช้อนชา", { canonical: "tsp", display: "ช้อนชา" }],
  ["tsp", { canonical: "tsp", display: "ช้อนชา" }],
  ["กรัม", { canonical: "g", display: "กรัม" }],
  ["g", { canonical: "g", display: "กรัม" }],
  ["กก.", { canonical: "kg", display: "กิโลกรัม" }],
  ["กิโลกรัม", { canonical: "kg", display: "กิโลกรัม" }],
  ["kg", { canonical: "kg", display: "กิโลกรัม" }],
  ["มล.", { canonical: "ml", display: "มิลลิลิตร" }],
  ["มิลลิลิตร", { canonical: "ml", display: "มิลลิลิตร" }],
  ["ml", { canonical: "ml", display: "มิลลิลิตร" }],
  ["ลิตร", { canonical: "L", display: "ลิตร" }],
  ["L", { canonical: "L", display: "ลิตร" }],
  ["ซอง", { canonical: "packet", display: "ซอง" }],
  ["portion", { canonical: "portion", display: "ส่วน" }],
  ["ฟอง", { canonical: "egg", display: "ฟอง" }],
  ["ใบ", { canonical: "leaf", display: "ใบ" }],
  ["ชุด", { canonical: "set", display: "ชุด" }],
  ["มัด", { canonical: "bunch", display: "มัด" }],
  ["ขวด", { canonical: "bottle", display: "ขวด" }],
  ["เสิร์ฟ", { canonical: "serving", display: "เสิร์ฟ" }],
]);

function unitLabel(unitToken: string) {
  return UNIT_LABELS.get(unitToken.trim());
}

export function proposeUnitLabel(quantity: {
  readonly rawAmountText: string;
  readonly rawUnitToken: string;
  readonly rawDisplayText: string;
}): UnitLabelProposal {
  const label = unitLabel(quantity.rawUnitToken);
  return {
    ...quantity,
    proposedCanonicalUnit: label?.canonical ?? null,
    proposedDisplayLabel: label?.display ?? null,
    proposalKind: label === undefined ? "unrecognized" : "spelling_only",
    physicalQuantityChanged: false,
  };
}

function parseKitchenAmount(text: string): ExactNumber | null {
  const glyphs = new Map([["½", "1/2"], ["¼", "1/4"], ["¾", "3/4"]]);
  const trimmed = text.trim();
  const direct = parseExactNumber(glyphs.get(trimmed) ?? trimmed);
  if (direct !== null) return direct;
  const mixed = /^(\d+)\s+([½¼¾])$/u.exec(trimmed);
  if (mixed === null) return null;
  const whole = parseExactNumber(mixed[1]);
  const fraction = parseExactNumber(glyphs.get(mixed[2]) ?? "");
  if (whole === null || fraction === null) return null;
  return {
    numerator: whole.numerator * fraction.denominator + fraction.numerator,
    denominator: fraction.denominator,
  };
}

function exactMetricFactor(fromUnit: string, toUnit: string): ExactNumber | null {
  if (fromUnit === toUnit) return { numerator: 1n, denominator: 1n };
  if ((fromUnit === "kg" && toUnit === "g") || (fromUnit === "L" && toUnit === "ml")) {
    return { numerator: 1000n, denominator: 1n };
  }
  if ((fromUnit === "g" && toUnit === "kg") || (fromUnit === "ml" && toUnit === "L")) {
    return { numerator: 1n, denominator: 1000n };
  }
  return null;
}

function absoluteDifference(left: ExactNumber, right: ExactNumber): ExactNumber {
  const numerator = left.numerator * right.denominator - right.numerator * left.denominator;
  return {
    numerator: numerator < 0n ? -numerator : numerator,
    denominator: left.denominator * right.denominator,
  };
}

function approvedFactor(
  evidence: readonly UnitConversionEvidence[],
  specificationId: string,
  fromUnit: string,
  toUnit: string,
): { factor: ExactNumber; conversionId: string } | null {
  for (const candidate of evidence) {
    if (candidate.specificationId !== specificationId || candidate.approvalState !== "approved" ||
      candidate.fromUnit !== fromUnit || candidate.toUnit !== toUnit ||
      !Number.isFinite(candidate.factor) || candidate.factor <= 0) continue;
    const factor = parseExactNumber(String(candidate.factor));
    if (factor !== null) return { factor, conversionId: candidate.conversionId };
  }
  return null;
}

export function buildDerivedQuantityLineage({
  specificationId,
  origin,
  legacy,
  conversionEvidence,
  roundingToleranceText = "0",
}: {
  readonly specificationId: string;
  readonly origin: RawKitchenQuantity;
  readonly legacy: RawKitchenQuantity;
  readonly conversionEvidence: readonly UnitConversionEvidence[];
  readonly roundingToleranceText?: string;
}): DerivedQuantityLineage {
  const originUnit = unitLabel(origin.unitToken)?.canonical ?? null;
  const legacyUnit = unitLabel(legacy.unitToken)?.canonical ?? null;
  const originAmount = parseKitchenAmount(origin.amountText);
  const legacyAmount = parseKitchenAmount(legacy.amountText);
  const untraced = (): DerivedQuantityLineage => ({
    specificationId,
    origin,
    legacy,
    conversionEvidenceId: null,
    calculatedLegacyQuantity: null,
    roundingDelta: null,
    state: "untraced",
  });
  if (originUnit === null || legacyUnit === null || originAmount === null || legacyAmount === null) {
    return untraced();
  }

  const metricFactor = exactMetricFactor(originUnit, legacyUnit);
  const explicit = metricFactor === null
    ? approvedFactor(conversionEvidence, specificationId, originUnit, legacyUnit)
    : null;
  const factor = metricFactor ?? explicit?.factor ?? null;
  if (factor === null) return untraced();

  const calculated = multiplyExact(originAmount, factor);
  const delta = absoluteDifference(calculated, legacyAmount);
  const tolerance = parseExactNumber(roundingToleranceText);
  const state = compareExact(delta, { numerator: 0n, denominator: 1n }) === 0
    ? "traceable"
    : tolerance !== null && compareExact(delta, tolerance) <= 0
      ? "approximate"
      : "conflict";
  return {
    specificationId,
    origin,
    legacy,
    conversionEvidenceId: explicit?.conversionId ?? `exact_metric_identity:${originUnit}->${legacyUnit}`,
    calculatedLegacyQuantity: { amountText: roundHalfUp(calculated, 6), unit: legacyUnit },
    roundingDelta: { amountText: roundHalfUp(delta, 6), unit: legacyUnit },
    state,
  };
}
