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

export type PricingActorAuthority = "owner" | "automation";

export interface PricingActor {
  readonly actorId: string;
  readonly authority: PricingActorAuthority;
}

export type PriceSetState = "draft" | "active" | "retired";
export type PriceSetAuditAction = "created" | "draft_renamed" | "draft_reconfigured" | "activated" | "retired";

export interface PriceSetAuditEvent {
  readonly action: PriceSetAuditAction;
  readonly actorId: string;
  readonly authority: PricingActorAuthority;
  readonly occurredAt: string;
}

export interface PriceSet {
  readonly priceSetId: string;
  readonly code: string;
  readonly name: string;
  readonly branchId: string;
  readonly channelId: string;
  readonly currency: "THB";
  readonly roundingPolicy: RoundingPolicy;
  readonly state: PriceSetState;
  readonly auditTrail: readonly PriceSetAuditEvent[];
}

export type SalesItemPriceState = "draft" | "review" | "approved" | "retired";
export type SalesItemPriceAuditAction =
  | "created"
  | "draft_repriced"
  | "manual_override_set"
  | "submitted_for_review"
  | "review_withdrawn"
  | "approved"
  | "retired";

export interface SalesItemPriceAuditEvent {
  readonly action: SalesItemPriceAuditAction;
  readonly actorId: string;
  readonly authority: PricingActorAuthority;
  readonly occurredAt: string;
}

export interface ManualPriceOverride {
  readonly priceText: string;
  readonly reason: string;
  readonly actorId: string;
  readonly occurredAt: string;
}

export interface SalesItemPrice {
  readonly salesItemPriceId: string;
  readonly priceSetId: string;
  readonly salesItemId: string;
  readonly recipeRevisionRef: string;
  readonly costSnapshotRef: string;
  readonly state: SalesItemPriceState;
  readonly scenario: PricingScenarioInput;
  readonly roundingPolicy: RoundingPolicy;
  readonly calculation: PriceCalculation;
  readonly manualOverride: ManualPriceOverride | null;
  readonly approvedPriceText: string | null;
  readonly auditTrail: readonly SalesItemPriceAuditEvent[];
}

export type PricingErrorCode =
  | "INVALID_PRICING_INPUT"
  | "INVALID_PRICING_TIMESTAMP"
  | "INVALID_PRICE_SET_TRANSITION"
  | "PRICE_SET_NOT_READY"
  | "PRICE_SET_ENTRY_MISMATCH"
  | "DUPLICATE_SALES_ITEM_PRICE"
  | "INVALID_SALES_ITEM_PRICE_TRANSITION"
  | "SALES_ITEM_PRICE_NOT_READY"
  | "OWNER_AUTHORITY_REQUIRED"
  | "MANUAL_OVERRIDE_REASON_REQUIRED";

export class PricingError extends Error {
  readonly code: PricingErrorCode;

  constructor(code: PricingErrorCode) {
    super(code);
    this.name = "PricingError";
    this.code = code;
  }
}

function pricingInvalid(code: PricingErrorCode): never {
  throw new PricingError(code);
}

function canonicalTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)) return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
}

function assertActor(actor: PricingActor): void {
  if (
    actor.actorId.trim() === ""
    || actor.authority !== "owner" && actor.authority !== "automation"
  ) {
    pricingInvalid("INVALID_PRICING_INPUT");
  }
}

function assertCreationMetadata(actor: PricingActor, occurredAt: string): void {
  assertActor(actor);
  if (!canonicalTimestamp(occurredAt)) pricingInvalid("INVALID_PRICING_TIMESTAMP");
}

function assertTransitionMetadata(
  auditTrail: readonly { readonly occurredAt: string }[],
  actor: PricingActor,
  occurredAt: string,
): void {
  assertCreationMetadata(actor, occurredAt);
  if ((auditTrail.at(-1)?.occurredAt ?? "") >= occurredAt) {
    pricingInvalid("INVALID_PRICING_TIMESTAMP");
  }
}

function priceSetAudit(
  action: PriceSetAuditAction,
  actor: PricingActor,
  occurredAt: string,
): PriceSetAuditEvent {
  return { action, actorId: actor.actorId, authority: actor.authority, occurredAt };
}

function salesItemPriceAudit(
  action: SalesItemPriceAuditAction,
  actor: PricingActor,
  occurredAt: string,
): SalesItemPriceAuditEvent {
  return { action, actorId: actor.actorId, authority: actor.authority, occurredAt };
}

function requiredIdentity(value: string): string {
  const canonical = value.trim();
  if (canonical === "") pricingInvalid("INVALID_PRICING_INPUT");
  return canonical;
}

export function areRoundingPoliciesEqual(left: RoundingPolicy, right: RoundingPolicy): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === "currency_precision") return true;
  if (left.kind === "round_up") {
    return right.kind === "round_up" && left.incrementThb === right.incrementThb;
  }
  return right.kind === "chosen_ending" && left.endingDigit === right.endingDigit;
}

export function createPriceSetDraft(input: {
  readonly priceSetId: string;
  readonly code: string;
  readonly name: string;
  readonly branchId: string;
  readonly channelId: string;
  readonly currency: "THB";
  readonly roundingPolicy: RoundingPolicy;
  readonly actor: PricingActor;
  readonly occurredAt: string;
}): PriceSet {
  assertCreationMetadata(input.actor, input.occurredAt);
  const code = requiredIdentity(input.code);
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(code) || input.currency !== "THB") {
    pricingInvalid("INVALID_PRICING_INPUT");
  }
  return {
    priceSetId: requiredIdentity(input.priceSetId),
    code,
    name: requiredIdentity(input.name),
    branchId: requiredIdentity(input.branchId),
    channelId: requiredIdentity(input.channelId),
    currency: input.currency,
    roundingPolicy: structuredClone(input.roundingPolicy),
    state: "draft",
    auditTrail: [priceSetAudit("created", input.actor, input.occurredAt)],
  };
}

export function replacePriceSetDraftRoundingPolicy(
  priceSet: PriceSet,
  roundingPolicy: RoundingPolicy,
  actor: PricingActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "draft") pricingInvalid("INVALID_PRICE_SET_TRANSITION");
  assertTransitionMetadata(priceSet.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(priceSet),
    roundingPolicy: structuredClone(roundingPolicy),
    auditTrail: [
      ...structuredClone(priceSet.auditTrail),
      priceSetAudit("draft_reconfigured", actor, occurredAt),
    ],
  };
}

export function renamePriceSetDraft(
  priceSet: PriceSet,
  name: string,
  actor: PricingActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "draft") pricingInvalid("INVALID_PRICE_SET_TRANSITION");
  assertTransitionMetadata(priceSet.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(priceSet),
    name: requiredIdentity(name),
    auditTrail: [
      ...structuredClone(priceSet.auditTrail),
      priceSetAudit("draft_renamed", actor, occurredAt),
    ],
  };
}

function assertActivatablePrices(
  priceSet: PriceSet,
  prices: readonly SalesItemPrice[],
): void {
  if (prices.length === 0) pricingInvalid("PRICE_SET_NOT_READY");
  const salesItemIds = new Set<string>();
  for (const price of prices) {
    if (price.priceSetId !== priceSet.priceSetId) {
      pricingInvalid("PRICE_SET_ENTRY_MISMATCH");
    }
    if (!areRoundingPoliciesEqual(price.roundingPolicy, priceSet.roundingPolicy)) {
      pricingInvalid("PRICE_SET_ENTRY_MISMATCH");
    }
    if (price.state !== "approved" || price.approvedPriceText === null) {
      pricingInvalid("PRICE_SET_NOT_READY");
    }
    if (salesItemIds.has(price.salesItemId)) {
      pricingInvalid("DUPLICATE_SALES_ITEM_PRICE");
    }
    salesItemIds.add(price.salesItemId);
  }
}

export function activatePriceSet(
  priceSet: PriceSet,
  prices: readonly SalesItemPrice[],
  actor: PricingActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "draft") pricingInvalid("INVALID_PRICE_SET_TRANSITION");
  if (actor.authority !== "owner") pricingInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(priceSet.auditTrail, actor, occurredAt);
  assertActivatablePrices(priceSet, prices);
  return {
    ...structuredClone(priceSet),
    state: "active",
    auditTrail: [
      ...structuredClone(priceSet.auditTrail),
      priceSetAudit("activated", actor, occurredAt),
    ],
  };
}

export function retirePriceSet(
  priceSet: PriceSet,
  actor: PricingActor,
  occurredAt: string,
): PriceSet {
  if (priceSet.state !== "active") pricingInvalid("INVALID_PRICE_SET_TRANSITION");
  if (actor.authority !== "owner") pricingInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(priceSet.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(priceSet),
    state: "retired",
    auditTrail: [
      ...structuredClone(priceSet.auditTrail),
      priceSetAudit("retired", actor, occurredAt),
    ],
  };
}

export function createSalesItemPriceDraft(input: {
  readonly salesItemPriceId: string;
  readonly priceSetId: string;
  readonly salesItemId: string;
  readonly recipeRevisionRef: string;
  readonly costSnapshotRef: string;
  readonly scenario: PricingScenarioInput;
  readonly roundingPolicy: RoundingPolicy;
  readonly actor: PricingActor;
  readonly occurredAt: string;
}): SalesItemPrice {
  assertCreationMetadata(input.actor, input.occurredAt);
  return {
    salesItemPriceId: requiredIdentity(input.salesItemPriceId),
    priceSetId: requiredIdentity(input.priceSetId),
    salesItemId: requiredIdentity(input.salesItemId),
    recipeRevisionRef: input.recipeRevisionRef.trim(),
    costSnapshotRef: input.costSnapshotRef.trim(),
    state: "draft",
    scenario: structuredClone(input.scenario),
    roundingPolicy: structuredClone(input.roundingPolicy),
    calculation: calculatePriceProposal(input.scenario, input.roundingPolicy),
    manualOverride: null,
    approvedPriceText: null,
    auditTrail: [salesItemPriceAudit("created", input.actor, input.occurredAt)],
  };
}

export function setManualPriceOverride(
  salesItemPrice: SalesItemPrice,
  priceTextValue: string,
  reason: string,
  actor: PricingActor,
  occurredAt: string,
): SalesItemPrice {
  if (salesItemPrice.state !== "draft") pricingInvalid("INVALID_SALES_ITEM_PRICE_TRANSITION");
  if (actor.authority !== "owner") pricingInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(salesItemPrice.auditTrail, actor, occurredAt);
  if (!/^(0|[1-9]\d*)(?:\.\d{1,2})?$/u.test(priceTextValue.trim())) {
    pricingInvalid("INVALID_PRICING_INPUT");
  }
  const value = parseExactNumber(priceTextValue);
  if (value === null || !positive(value)) pricingInvalid("INVALID_PRICING_INPUT");
  if (reason.trim() === "") pricingInvalid("MANUAL_OVERRIDE_REASON_REQUIRED");
  return {
    ...structuredClone(salesItemPrice),
    manualOverride: { priceText: priceText(value), reason: reason.trim(), actorId: actor.actorId, occurredAt },
    auditTrail: [
      ...structuredClone(salesItemPrice.auditTrail),
      salesItemPriceAudit("manual_override_set", actor, occurredAt),
    ],
  };
}

export function replaceSalesItemPriceDraftPricing(
  salesItemPrice: SalesItemPrice,
  scenario: PricingScenarioInput,
  roundingPolicy: RoundingPolicy,
  actor: PricingActor,
  occurredAt: string,
): SalesItemPrice {
  if (salesItemPrice.state !== "draft") pricingInvalid("INVALID_SALES_ITEM_PRICE_TRANSITION");
  assertTransitionMetadata(salesItemPrice.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(salesItemPrice),
    scenario: structuredClone(scenario),
    roundingPolicy: structuredClone(roundingPolicy),
    calculation: calculatePriceProposal(scenario, roundingPolicy),
    manualOverride: null,
    auditTrail: [
      ...structuredClone(salesItemPrice.auditTrail),
      salesItemPriceAudit("draft_repriced", actor, occurredAt),
    ],
  };
}

export function submitSalesItemPriceForReview(
  salesItemPrice: SalesItemPrice,
  actor: PricingActor,
  occurredAt: string,
): SalesItemPrice {
  if (salesItemPrice.state !== "draft") pricingInvalid("INVALID_SALES_ITEM_PRICE_TRANSITION");
  assertTransitionMetadata(salesItemPrice.auditTrail, actor, occurredAt);
  if (
    salesItemPrice.calculation.state !== "ready"
    || salesItemPrice.recipeRevisionRef === ""
    || salesItemPrice.costSnapshotRef === ""
  ) {
    pricingInvalid("SALES_ITEM_PRICE_NOT_READY");
  }
  return {
    ...structuredClone(salesItemPrice),
    state: "review",
    auditTrail: [
      ...structuredClone(salesItemPrice.auditTrail),
      salesItemPriceAudit("submitted_for_review", actor, occurredAt),
    ],
  };
}

export function approveSalesItemPrice(
  salesItemPrice: SalesItemPrice,
  actor: PricingActor,
  occurredAt: string,
): SalesItemPrice {
  if (salesItemPrice.state !== "review") pricingInvalid("INVALID_SALES_ITEM_PRICE_TRANSITION");
  if (actor.authority !== "owner") pricingInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(salesItemPrice.auditTrail, actor, occurredAt);
  if (
    salesItemPrice.calculation.state !== "ready"
    || salesItemPrice.recipeRevisionRef === ""
    || salesItemPrice.costSnapshotRef === ""
  ) {
    pricingInvalid("SALES_ITEM_PRICE_NOT_READY");
  }
  const approvedPriceText = salesItemPrice.manualOverride?.priceText
    ?? salesItemPrice.calculation.roundingProposalText;
  return {
    ...structuredClone(salesItemPrice),
    state: "approved",
    approvedPriceText,
    auditTrail: [
      ...structuredClone(salesItemPrice.auditTrail),
      salesItemPriceAudit("approved", actor, occurredAt),
    ],
  };
}

export function withdrawSalesItemPriceReview(
  salesItemPrice: SalesItemPrice,
  actor: PricingActor,
  occurredAt: string,
): SalesItemPrice {
  if (salesItemPrice.state !== "review") pricingInvalid("INVALID_SALES_ITEM_PRICE_TRANSITION");
  assertTransitionMetadata(salesItemPrice.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(salesItemPrice),
    state: "draft",
    auditTrail: [
      ...structuredClone(salesItemPrice.auditTrail),
      salesItemPriceAudit("review_withdrawn", actor, occurredAt),
    ],
  };
}

export function retireSalesItemPrice(
  salesItemPrice: SalesItemPrice,
  actor: PricingActor,
  occurredAt: string,
): SalesItemPrice {
  if (salesItemPrice.state !== "approved") pricingInvalid("INVALID_SALES_ITEM_PRICE_TRANSITION");
  if (actor.authority !== "owner") pricingInvalid("OWNER_AUTHORITY_REQUIRED");
  assertTransitionMetadata(salesItemPrice.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(salesItemPrice),
    state: "retired",
    auditTrail: [
      ...structuredClone(salesItemPrice.auditTrail),
      salesItemPriceAudit("retired", actor, occurredAt),
    ],
  };
}

export interface ApprovedSalesItemPriceProjection {
  readonly priceSetId: string;
  readonly salesItemPriceId: string;
  readonly salesItemId: string;
  readonly recipeRevisionRef: string;
  readonly customerPriceText: string;
}

export function projectApprovedSalesItemPrice(
  priceSet: PriceSet,
  salesItemPrice: SalesItemPrice,
): ApprovedSalesItemPriceProjection {
  if (priceSet.state !== "active") pricingInvalid("PRICE_SET_NOT_READY");
  if (
    salesItemPrice.priceSetId !== priceSet.priceSetId
    || !areRoundingPoliciesEqual(salesItemPrice.roundingPolicy, priceSet.roundingPolicy)
  ) {
    pricingInvalid("PRICE_SET_ENTRY_MISMATCH");
  }
  if (salesItemPrice.state !== "approved" || salesItemPrice.approvedPriceText === null) {
    pricingInvalid("SALES_ITEM_PRICE_NOT_READY");
  }
  return {
    priceSetId: salesItemPrice.priceSetId,
    salesItemPriceId: salesItemPrice.salesItemPriceId,
    salesItemId: salesItemPrice.salesItemId,
    recipeRevisionRef: salesItemPrice.recipeRevisionRef,
    customerPriceText: salesItemPrice.approvedPriceText,
  };
}
