import {
  addExact,
  compareExact,
  divideExact,
  parseExactNumber,
  roundHalfUp,
  serializeExact,
  type ExactNumber,
  type SerializedExactNumber,
} from "../foodCost/exactNumber.ts";

const ZERO: ExactNumber = { numerator: 0n, denominator: 1n };
const ONE: ExactNumber = { numerator: 1n, denominator: 1n };
const ONE_HUNDRED = parseExactNumber("100")!;

export type PricingAdjustment =
  | {
    readonly adjustmentId: string;
    readonly label: string;
    readonly layer: "variable";
    readonly kind: "fixed_thb";
    readonly valueText: string;
  }
  | {
    readonly adjustmentId: string;
    readonly label: string;
    readonly layer: "channel" | "overhead";
    readonly kind: "fixed_thb" | "percent_of_sales";
    readonly valueText: string;
  };

export interface PricingTargets {
  readonly targetFoodCostPercentText: string | null;
  readonly minimumContributionThbText: string | null;
  readonly minimumLoadedMarginPercentText: string | null;
}

export interface PricingScenarioInput {
  readonly recipeCostThbText: string;
  readonly adjustments: readonly PricingAdjustment[];
  readonly targets: PricingTargets;
}

export type RoundingPolicy =
  | { readonly kind: "currency_precision" }
  | { readonly kind: "round_up"; readonly incrementThb: "1" | "5" | "10" }
  | { readonly kind: "chosen_ending"; readonly endingDigit: "0" | "5" | "9" };

export type PricingIssueCode =
  | "INVALID_RECIPE_COST"
  | "DUPLICATE_ADJUSTMENT_ID"
  | "INVALID_ADJUSTMENT"
  | "INVALID_TARGET_FOOD_COST_PERCENT"
  | "INVALID_MINIMUM_CONTRIBUTION"
  | "INVALID_MINIMUM_MARGIN_PERCENT"
  | "UNSATISFIABLE_PERCENTAGE_RATE";

export interface PricingIssue {
  readonly code: PricingIssueCode;
  readonly adjustmentId: string | null;
}

export type PriceConstraintKind =
  | "cost_recovery"
  | "target_food_cost"
  | "minimum_contribution"
  | "minimum_loaded_margin";

export interface PriceConstraint {
  readonly kind: PriceConstraintKind;
  readonly minimumPrice: SerializedExactNumber;
  readonly displayThb: string;
}

export interface ReadyPriceCalculation {
  readonly state: "ready";
  readonly recipeCost: SerializedExactNumber;
  readonly fixedCostSubtotal: SerializedExactNumber;
  readonly salesRate: SerializedExactNumber;
  readonly constraints: readonly PriceConstraint[];
  readonly calculatedMinimum: SerializedExactNumber;
  readonly calculatedMinimumDisplayThb: string;
  readonly roundingPolicy: RoundingPolicy;
  readonly roundingProposal: SerializedExactNumber;
  readonly roundingProposalText: string;
}

export interface IncompletePriceCalculation {
  readonly state: "incomplete";
  readonly issues: readonly PricingIssue[];
}

export type PriceCalculation = ReadyPriceCalculation | IncompletePriceCalculation;

function negative(value: ExactNumber): ExactNumber {
  return { numerator: -value.numerator, denominator: value.denominator };
}

function subtractExact(left: ExactNumber, right: ExactNumber): ExactNumber {
  return addExact(left, negative(right));
}

function deserialize(value: SerializedExactNumber): ExactNumber {
  return { numerator: BigInt(value.numerator), denominator: BigInt(value.denominator) };
}

function positive(value: ExactNumber): boolean {
  return compareExact(value, ZERO) === 1;
}

function nonNegative(value: ExactNumber): boolean {
  return compareExact(value, ZERO) >= 0;
}

function parsePositivePercent(value: string): ExactNumber | null {
  const parsed = parseExactNumber(value);
  if (parsed === null || !positive(parsed) || compareExact(parsed, ONE_HUNDRED) >= 0) return null;
  return divideExact(parsed, ONE_HUNDRED);
}

function parseNonNegativePercent(value: string): ExactNumber | null {
  const parsed = parseExactNumber(value);
  if (parsed === null || !nonNegative(parsed) || compareExact(parsed, ONE_HUNDRED) >= 0) return null;
  return divideExact(parsed, ONE_HUNDRED);
}

function priceText(value: ExactNumber): string {
  return roundHalfUp(value, 2).replace(/\.00$/u, "").replace(/(\.\d)0$/u, "$1");
}

function ceilingDivide(numerator: bigint, denominator: bigint): bigint {
  return numerator / denominator + (numerator % denominator === 0n ? 0n : 1n);
}

function roundUpToIncrement(value: ExactNumber, increment: bigint): ExactNumber {
  const units = ceilingDivide(value.numerator, value.denominator * increment);
  return { numerator: units * increment, denominator: 1n };
}

function roundUpToCurrencyPrecision(value: ExactNumber): ExactNumber {
  const cents = ceilingDivide(value.numerator * 100n, value.denominator);
  return { numerator: cents, denominator: 100n };
}

function roundUpToChosenEnding(
  value: ExactNumber,
  endingDigit: "0" | "5" | "9",
): ExactNumber {
  const whole = ceilingDivide(value.numerator, value.denominator);
  const remainder = ((whole % 10n) + 10n) % 10n;
  const target = BigInt(endingDigit);
  const distance = (target - remainder + 10n) % 10n;
  const result = whole + distance;
  return { numerator: result, denominator: 1n };
}

function applyRounding(value: ExactNumber, policy: RoundingPolicy): ExactNumber {
  if (policy.kind === "currency_precision") return roundUpToCurrencyPrecision(value);
  if (policy.kind === "chosen_ending") {
    return roundUpToChosenEnding(value, policy.endingDigit);
  }
  return roundUpToIncrement(value, BigInt(policy.incrementThb));
}

function constraint(kind: PriceConstraintKind, value: ExactNumber): PriceConstraint {
  return { kind, minimumPrice: serializeExact(value), displayThb: priceText(value) };
}

function maximumConstraint(constraints: readonly PriceConstraint[]): ExactNumber {
  return constraints.map(({ minimumPrice }) => deserialize(minimumPrice))
    .reduce((highest, current) => compareExact(current, highest) === 1 ? current : highest, ZERO);
}

export function calculatePriceProposal(
  scenario: PricingScenarioInput,
  roundingPolicy: RoundingPolicy,
): PriceCalculation {
  const issues: PricingIssue[] = [];
  const recipeCost = parseExactNumber(scenario.recipeCostThbText);
  if (recipeCost === null || !positive(recipeCost)) {
    issues.push({ code: "INVALID_RECIPE_COST", adjustmentId: null });
  }

  let fixedAdjustments = ZERO;
  let salesRate = ZERO;
  const seenAdjustmentIds = new Set<string>();
  for (const adjustment of scenario.adjustments) {
    const adjustmentId = adjustment.adjustmentId.trim();
    if (adjustmentId === "" || seenAdjustmentIds.has(adjustmentId)) {
      issues.push({
        code: adjustmentId !== "" && seenAdjustmentIds.has(adjustmentId)
          ? "DUPLICATE_ADJUSTMENT_ID"
          : "INVALID_ADJUSTMENT",
        adjustmentId: adjustmentId === "" ? null : adjustmentId,
      });
      continue;
    }
    seenAdjustmentIds.add(adjustmentId);
    const parsed = parseExactNumber(adjustment.valueText);
    if (adjustment.label.trim() === "" || parsed === null || !nonNegative(parsed)) {
      issues.push({ code: "INVALID_ADJUSTMENT", adjustmentId });
      continue;
    }
    if (adjustment.kind === "fixed_thb") {
      fixedAdjustments = addExact(fixedAdjustments, parsed);
    } else {
      const rate = parseNonNegativePercent(adjustment.valueText);
      if (rate === null) issues.push({ code: "INVALID_ADJUSTMENT", adjustmentId });
      else salesRate = addExact(salesRate, rate);
    }
  }

  const targetFoodCost = scenario.targets.targetFoodCostPercentText === null
    ? null
    : parsePositivePercent(scenario.targets.targetFoodCostPercentText);
  if (scenario.targets.targetFoodCostPercentText !== null && targetFoodCost === null) {
    issues.push({ code: "INVALID_TARGET_FOOD_COST_PERCENT", adjustmentId: null });
  }
  const minimumContribution = scenario.targets.minimumContributionThbText === null
    ? null
    : parseExactNumber(scenario.targets.minimumContributionThbText);
  if (scenario.targets.minimumContributionThbText !== null && (minimumContribution === null || !positive(minimumContribution))) {
    issues.push({ code: "INVALID_MINIMUM_CONTRIBUTION", adjustmentId: null });
  }
  const minimumMargin = scenario.targets.minimumLoadedMarginPercentText === null
    ? null
    : parsePositivePercent(scenario.targets.minimumLoadedMarginPercentText);
  if (scenario.targets.minimumLoadedMarginPercentText !== null && minimumMargin === null) {
    issues.push({ code: "INVALID_MINIMUM_MARGIN_PERCENT", adjustmentId: null });
  }

  const recoveryDenominator = subtractExact(ONE, salesRate);
  const marginDenominator = minimumMargin === null
    ? null
    : subtractExact(recoveryDenominator, minimumMargin);
  if (!positive(recoveryDenominator) || (marginDenominator !== null && !positive(marginDenominator))) {
    issues.push({ code: "UNSATISFIABLE_PERCENTAGE_RATE", adjustmentId: null });
  }
  if (issues.length > 0 || recipeCost === null || minimumContribution === null && scenario.targets.minimumContributionThbText !== null) {
    return { state: "incomplete", issues };
  }

  const fixedCostSubtotal = addExact(recipeCost, fixedAdjustments);
  const recovery = divideExact(fixedCostSubtotal, recoveryDenominator)!;
  const constraints: PriceConstraint[] = [constraint("cost_recovery", recovery)];
  if (targetFoodCost !== null) constraints.push(constraint("target_food_cost", divideExact(recipeCost, targetFoodCost)!));
  if (minimumContribution !== null) {
    constraints.push(constraint(
      "minimum_contribution",
      divideExact(addExact(fixedCostSubtotal, minimumContribution), recoveryDenominator)!,
    ));
  }
  if (minimumMargin !== null && marginDenominator !== null) {
    constraints.push(constraint("minimum_loaded_margin", divideExact(fixedCostSubtotal, marginDenominator)!));
  }
  const calculatedMinimum = maximumConstraint(constraints);
  const proposal = applyRounding(calculatedMinimum, roundingPolicy);
  return {
    state: "ready",
    recipeCost: serializeExact(recipeCost),
    fixedCostSubtotal: serializeExact(fixedCostSubtotal),
    salesRate: serializeExact(salesRate),
    constraints,
    calculatedMinimum: serializeExact(calculatedMinimum),
    calculatedMinimumDisplayThb: priceText(calculatedMinimum),
    roundingPolicy: structuredClone(roundingPolicy),
    roundingProposal: serializeExact(proposal),
    roundingProposalText: priceText(proposal),
  };
}

export type PriceSetState = "draft" | "review" | "approved" | "retired";
export type PriceSetActorAuthority = "owner" | "automation";

export interface PriceSetActor {
  readonly actorId: string;
  readonly authority: PriceSetActorAuthority;
}

export type PriceSetAuditAction = "created" | "draft_repriced" | "manual_override_set" | "submitted_for_review" | "approved" | "retired";

export interface PriceSetAuditEvent {
  readonly action: PriceSetAuditAction;
  readonly actorId: string;
  readonly authority: PriceSetActorAuthority;
  readonly occurredAt: string;
}

export interface ManualPriceOverride {
  readonly priceText: string;
  readonly reason: string;
  readonly actorId: string;
  readonly occurredAt: string;
}

export interface PriceSet {
  readonly priceSetId: string;
  readonly salesItemId: string;
  readonly state: PriceSetState;
  readonly scenario: PricingScenarioInput;
  readonly roundingPolicy: RoundingPolicy;
  readonly calculation: PriceCalculation;
  readonly manualOverride: ManualPriceOverride | null;
  readonly approvedPriceText: string | null;
  readonly auditTrail: readonly PriceSetAuditEvent[];
}

export type PriceSetErrorCode =
  | "INVALID_PRICE_SET_INPUT"
  | "INVALID_PRICE_SET_TIMESTAMP"
  | "INVALID_PRICE_SET_TRANSITION"
  | "PRICE_SET_NOT_READY"
  | "OWNER_AUTHORITY_REQUIRED"
  | "MANUAL_OVERRIDE_REASON_REQUIRED";

export class PriceSetError extends Error {
  readonly code: PriceSetErrorCode;

  constructor(code: PriceSetErrorCode) {
    super(code);
    this.name = "PriceSetError";
    this.code = code;
  }
}

function priceSetInvalid(code: PriceSetErrorCode): never {
  throw new PriceSetError(code);
}

function canonicalTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)) return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
}

function assertActor(actor: PriceSetActor): void {
  if (actor.actorId.trim() === "") priceSetInvalid("INVALID_PRICE_SET_INPUT");
}

function assertTransitionMetadata(priceSet: PriceSet, actor: PriceSetActor, occurredAt: string): void {
  assertActor(actor);
  if (!canonicalTimestamp(occurredAt) || (priceSet.auditTrail.at(-1)?.occurredAt ?? "") >= occurredAt) {
    priceSetInvalid("INVALID_PRICE_SET_TIMESTAMP");
  }
}

function audit(action: PriceSetAuditAction, actor: PriceSetActor, occurredAt: string): PriceSetAuditEvent {
  return { action, actorId: actor.actorId, authority: actor.authority, occurredAt };
}

export function createPriceSetDraft(input: {
  priceSetId: string;
  salesItemId: string;
  scenario: PricingScenarioInput;
  roundingPolicy: RoundingPolicy;
  actor: PriceSetActor;
  occurredAt: string;
}): PriceSet {
  assertActor(input.actor);
  if (input.priceSetId.trim() === "" || input.salesItemId.trim() === "") priceSetInvalid("INVALID_PRICE_SET_INPUT");
  if (!canonicalTimestamp(input.occurredAt)) priceSetInvalid("INVALID_PRICE_SET_TIMESTAMP");
  return {
    priceSetId: input.priceSetId,
    salesItemId: input.salesItemId,
    state: "draft",
    scenario: structuredClone(input.scenario),
    roundingPolicy: structuredClone(input.roundingPolicy),
    calculation: calculatePriceProposal(input.scenario, input.roundingPolicy),
    manualOverride: null,
    approvedPriceText: null,
    auditTrail: [audit("created", input.actor, input.occurredAt)],
  };
}

export function setManualPriceOverride(
  priceSet: PriceSet,
  priceTextValue: string,
  reason: string,
  actor: PriceSetActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "draft") priceSetInvalid("INVALID_PRICE_SET_TRANSITION");
  if (actor.authority !== "owner") priceSetInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(priceSet, actor, occurredAt);
  if (!/^(0|[1-9]\d*)(?:\.\d{1,2})?$/u.test(priceTextValue.trim())) {
    priceSetInvalid("INVALID_PRICE_SET_INPUT");
  }
  const value = parseExactNumber(priceTextValue);
  if (value === null || !positive(value)) priceSetInvalid("INVALID_PRICE_SET_INPUT");
  if (reason.trim() === "") priceSetInvalid("MANUAL_OVERRIDE_REASON_REQUIRED");
  return {
    ...structuredClone(priceSet),
    manualOverride: { priceText: priceText(value), reason: reason.trim(), actorId: actor.actorId, occurredAt },
    auditTrail: [...structuredClone(priceSet.auditTrail), audit("manual_override_set", actor, occurredAt)],
  };
}

export function replacePriceSetDraftPricing(
  priceSet: PriceSet,
  scenario: PricingScenarioInput,
  roundingPolicy: RoundingPolicy,
  actor: PriceSetActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "draft") priceSetInvalid("INVALID_PRICE_SET_TRANSITION");
  assertTransitionMetadata(priceSet, actor, occurredAt);
  return {
    ...structuredClone(priceSet),
    scenario: structuredClone(scenario),
    roundingPolicy: structuredClone(roundingPolicy),
    calculation: calculatePriceProposal(scenario, roundingPolicy),
    manualOverride: null,
    auditTrail: [...structuredClone(priceSet.auditTrail), audit("draft_repriced", actor, occurredAt)],
  };
}

export function submitPriceSetForReview(
  priceSet: PriceSet,
  actor: PriceSetActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "draft") priceSetInvalid("INVALID_PRICE_SET_TRANSITION");
  assertTransitionMetadata(priceSet, actor, occurredAt);
  if (priceSet.calculation.state !== "ready") priceSetInvalid("PRICE_SET_NOT_READY");
  return {
    ...structuredClone(priceSet),
    state: "review",
    auditTrail: [...structuredClone(priceSet.auditTrail), audit("submitted_for_review", actor, occurredAt)],
  };
}

export function approvePriceSet(
  priceSet: PriceSet,
  actor: PriceSetActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "review") priceSetInvalid("INVALID_PRICE_SET_TRANSITION");
  if (actor.authority !== "owner") priceSetInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(priceSet, actor, occurredAt);
  if (priceSet.calculation.state !== "ready") priceSetInvalid("PRICE_SET_NOT_READY");
  const approvedPriceText = priceSet.manualOverride?.priceText ?? priceSet.calculation.roundingProposalText;
  return {
    ...structuredClone(priceSet),
    state: "approved",
    approvedPriceText,
    auditTrail: [...structuredClone(priceSet.auditTrail), audit("approved", actor, occurredAt)],
  };
}

export function retirePriceSet(
  priceSet: PriceSet,
  actor: PriceSetActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "approved") priceSetInvalid("INVALID_PRICE_SET_TRANSITION");
  if (actor.authority !== "owner") priceSetInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(priceSet, actor, occurredAt);
  return {
    ...structuredClone(priceSet),
    state: "retired",
    auditTrail: [...structuredClone(priceSet.auditTrail), audit("retired", actor, occurredAt)],
  };
}

export interface ApprovedPriceProjection {
  readonly priceSetId: string;
  readonly salesItemId: string;
  readonly customerPriceText: string;
}

export function projectApprovedPrice(priceSet: PriceSet): ApprovedPriceProjection {
  if (priceSet.state !== "approved" || priceSet.approvedPriceText === null) {
    priceSetInvalid("PRICE_SET_NOT_READY");
  }
  return {
    priceSetId: priceSet.priceSetId,
    salesItemId: priceSet.salesItemId,
    customerPriceText: priceSet.approvedPriceText,
  };
}
