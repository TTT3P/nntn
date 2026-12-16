import {
  calculatePriceProposal,
  type ManualPriceOverride,
  type PriceSet,
  type PriceSetAuditAction,
  type PriceSetAuditEvent,
  type PricingActorAuthority,
  type PricingScenarioInput,
  type RoundingPolicy,
  type SalesItemPrice,
  type SalesItemPriceAuditAction,
  type SalesItemPriceAuditEvent,
} from "../../domain/pricing/priceSet.ts";
import type {
  CommercialRpc,
  SupabaseCommercialResult,
  SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";

export type PricingDataErrorCode =
  | "PRICING_INVALID_INPUT"
  | "PRICING_INVALID_RESPONSE"
  | "PRICING_NETWORK_ERROR"
  | "PRICING_REQUEST_FAILED"
  | "PRICING_FORBIDDEN"
  | "PRICING_REVISION_CONFLICT"
  | "PRICING_STATE_REQUIRED"
  | "PRICING_TRANSITION_FORBIDDEN"
  | "PRICING_DUPLICATE_CODE"
  | "PRICING_DUPLICATE_SALES_ITEM_PRICE"
  | "PRICING_NOT_READY";

export class SupabasePricingError extends Error {
  readonly code: PricingDataErrorCode;

  constructor(code: PricingDataErrorCode) {
    super(code);
    this.name = "SupabasePricingError";
    this.code = code;
  }
}

export interface ManagedPriceSet extends PriceSet {
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ManagedSalesItemPrice extends SalesItemPrice {
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ManagedPricingSnapshot {
  readonly priceSets: readonly ManagedPriceSet[];
  readonly salesItemPrices: readonly ManagedSalesItemPrice[];
}

export interface PricingCalculationEvidence {
  readonly calculationVersion: "pricing-v1";
  readonly recipeRevisionRef: string;
  readonly costSnapshotRef: string;
  readonly scenario: PricingScenarioInput;
  readonly roundingPolicy: RoundingPolicy;
  readonly roundingProposalText: string;
  readonly manualOverride: ManualPriceOverride | null;
  readonly approvedPriceText: string;
}

export type PricingCommand =
  | {
    readonly kind: "create_price_set";
    readonly code: string;
    readonly name: string;
    readonly branchId: string;
    readonly channelId: string;
    readonly currency: "THB";
    readonly roundingPolicy: RoundingPolicy;
  }
  | {
    readonly kind: "replace_price_set_draft";
    readonly priceSetId: string;
    readonly expectedRevision: number;
    readonly name: string;
    readonly roundingPolicy: RoundingPolicy;
  }
  | {
    readonly kind: "activate_price_set" | "retire_price_set";
    readonly priceSetId: string;
    readonly expectedRevision: number;
  }
  | {
    readonly kind: "create_sales_item_price";
    readonly priceSetId: string;
    readonly salesItemId: string;
    readonly recipeRevisionRef: string;
    readonly costSnapshotRef: string;
    readonly scenario: PricingScenarioInput;
  }
  | {
    readonly kind: "replace_sales_item_price_draft";
    readonly salesItemPriceId: string;
    readonly expectedRevision: number;
    readonly recipeRevisionRef: string;
    readonly costSnapshotRef: string;
    readonly scenario: PricingScenarioInput;
  }
  | {
    readonly kind: "set_sales_item_price_override";
    readonly salesItemPriceId: string;
    readonly expectedRevision: number;
    readonly priceText: string;
    readonly reason: string;
  }
  | {
    readonly kind: "retire_sales_item_price";
    readonly salesItemPriceId: string;
    readonly expectedRevision: number;
  }
  | {
    readonly kind: "withdraw_sales_item_price_review";
    readonly salesItemPriceId: string;
    readonly expectedRevision: number;
  }
  | {
    readonly kind: "submit_sales_item_price_review" | "approve_sales_item_price";
    readonly salesItemPriceId: string;
    readonly expectedRevision: number;
    readonly evidence: PricingCalculationEvidence;
  };

export interface PricingGateway {
  load(): Promise<ManagedPricingSnapshot>;
  execute(command: PricingCommand): Promise<string>;
}

const PRICE_SET_COLUMNS = [
  "id", "code", "name", "branch_id", "channel_id", "currency", "rounding_policy",
  "state", "revision", "created_at", "updated_at",
].join(",");
const PRICE_SET_AUDIT_COLUMNS = [
  "id", "price_set_id", "action", "actor", "authority", "at", "revision", "detail",
].join(",");
const SALES_ITEM_PRICE_COLUMNS = [
  "id", "price_set_id", "sales_item_id", "recipe_revision_ref", "cost_snapshot_ref",
  "calculation_version", "scenario", "rounding_policy", "manual_override",
  "approved_price_text", "state", "revision", "created_at", "updated_at",
].join(",");
const SALES_ITEM_PRICE_AUDIT_COLUMNS = [
  "id", "sales_item_price_id", "action", "actor", "authority", "at", "revision", "detail",
].join(",");

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/u;
const PRICE_TEXT_PATTERN = /^(0|[1-9]\d*)(?:\.\d{1,2})?$/u;
const TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/u;
const PRICE_SET_ACTIONS = new Set<PriceSetAuditAction>([
  "created", "draft_renamed", "draft_reconfigured", "activated", "retired",
]);
const SALES_ITEM_PRICE_ACTIONS = new Set<SalesItemPriceAuditAction>([
  "created", "draft_repriced", "manual_override_set", "submitted_for_review", "review_withdrawn", "approved", "retired",
]);

function fail(code: PricingDataErrorCode): never {
  throw new SupabasePricingError(code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): void {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    fail("PRICING_INVALID_RESPONSE");
  }
}

function rows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) fail("PRICING_INVALID_RESPONSE");
  return value as readonly Record<string, unknown>[];
}

function uuid(value: unknown, code: PricingDataErrorCode): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)
    || value === "00000000-0000-0000-0000-000000000000") fail(code);
  return value;
}

function positiveInteger(value: unknown, code: PricingDataErrorCode): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) fail(code);
  return value;
}

function hasForbiddenControl(value: string): boolean {
  return Array.from(value).some((character) => {
    const point = character.codePointAt(0) ?? 0;
    return point === 127 || (point < 32 && point !== 9 && point !== 10 && point !== 13);
  });
}

function text(
  value: unknown,
  maximumLength: number,
  allowEmpty: boolean,
  nullable: boolean,
  code: PricingDataErrorCode,
): string | null {
  if (value === null && nullable) return null;
  if (typeof value !== "string" || value.length > maximumLength || hasForbiddenControl(value)) fail(code);
  const canonical = value.trim();
  if ((!allowEmpty && canonical === "") || canonical !== value) fail(code);
  return canonical;
}

function timestamp(value: unknown): string {
  if (typeof value !== "string") fail("PRICING_INVALID_RESPONSE");
  const match = TIMESTAMP_PATTERN.exec(value);
  const fractional = match?.[2] ?? "";
  if (match === null || fractional.slice(3).replaceAll("0", "") !== "") {
    fail("PRICING_INVALID_RESPONSE");
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) fail("PRICING_INVALID_RESPONSE");
  return parsed.toISOString();
}

function authority(value: unknown): PricingActorAuthority {
  if (value !== "owner" && value !== "automation") fail("PRICING_INVALID_RESPONSE");
  return value;
}

function roundingPolicy(value: unknown, code: PricingDataErrorCode): RoundingPolicy {
  if (!isRecord(value) || typeof value.kind !== "string") fail(code);
  if (value.kind === "currency_precision") {
    if (Object.keys(value).length !== 1) fail(code);
    return { kind: "currency_precision" };
  }
  if (value.kind === "round_up") {
    exactKeys(value, ["kind", "incrementThb"]);
    if (value.incrementThb !== "1" && value.incrementThb !== "5" && value.incrementThb !== "10") fail(code);
    return { kind: "round_up", incrementThb: value.incrementThb };
  }
  if (value.kind === "chosen_ending") {
    exactKeys(value, ["kind", "endingDigit"]);
    if (value.endingDigit !== "0" && value.endingDigit !== "5" && value.endingDigit !== "9") fail(code);
    return { kind: "chosen_ending", endingDigit: value.endingDigit };
  }
  return fail(code);
}

function scenario(value: unknown, code: PricingDataErrorCode): PricingScenarioInput {
  if (!isRecord(value)) fail(code);
  exactKeys(value, ["recipeCostThbText", "adjustments", "targets"]);
  if (!Array.isArray(value.adjustments) || !isRecord(value.targets)) fail(code);
  exactKeys(value.targets, [
    "targetFoodCostPercentText", "minimumContributionThbText", "minimumLoadedMarginPercentText",
  ]);
  const optionalNumberText = (candidate: unknown): string | null => text(candidate, 64, true, true, code);
  const adjustments = value.adjustments.map((candidate) => {
    if (!isRecord(candidate)) fail(code);
    exactKeys(candidate, ["adjustmentId", "label", "layer", "kind", "valueText"]);
    if (candidate.layer !== "variable" && candidate.layer !== "channel" && candidate.layer !== "overhead") fail(code);
    if (candidate.kind !== "fixed_thb" && candidate.kind !== "percent_of_sales") fail(code);
    if (candidate.layer === "variable" && candidate.kind !== "fixed_thb") fail(code);
    return {
      adjustmentId: text(candidate.adjustmentId, 128, false, false, code) as string,
      label: text(candidate.label, 200, false, false, code) as string,
      layer: candidate.layer,
      kind: candidate.kind,
      valueText: text(candidate.valueText, 64, true, false, code) as string,
    } as PricingScenarioInput["adjustments"][number];
  });
  return {
    recipeCostThbText: text(value.recipeCostThbText, 64, true, false, code) as string,
    adjustments,
    targets: {
      targetFoodCostPercentText: optionalNumberText(value.targets.targetFoodCostPercentText),
      minimumContributionThbText: optionalNumberText(value.targets.minimumContributionThbText),
      minimumLoadedMarginPercentText: optionalNumberText(value.targets.minimumLoadedMarginPercentText),
    },
  };
}

function manualOverride(value: unknown, code: PricingDataErrorCode): ManualPriceOverride | null {
  if (value === null) return null;
  if (!isRecord(value)) fail(code);
  exactKeys(value, ["priceText", "reason", "actorId", "occurredAt"]);
  const priceText = text(value.priceText, 64, false, false, code) as string;
  const parsedPrice = Number(priceText);
  if (!PRICE_TEXT_PATTERN.test(priceText) || !Number.isFinite(parsedPrice) || parsedPrice <= 0) fail(code);
  return {
    priceText,
    reason: text(value.reason, 1_000, false, false, code) as string,
    actorId: uuid(value.actorId, code),
    occurredAt: timestamp(value.occurredAt),
  };
}

function positivePriceText(value: unknown, code: PricingDataErrorCode): string {
  const parsed = text(value, 64, false, false, code) as string;
  const number = Number(parsed);
  if (!PRICE_TEXT_PATTERN.test(parsed) || !Number.isFinite(number) || number <= 0) fail(code);
  return parsed;
}

function calculationEvidence(
  value: unknown,
  structuralCode: PricingDataErrorCode,
  mismatchCode: PricingDataErrorCode,
): PricingCalculationEvidence {
  if (!isRecord(value)) fail(structuralCode);
  exactKeys(value, [
    "calculationVersion", "recipeRevisionRef", "costSnapshotRef", "scenario",
    "roundingPolicy", "roundingProposalText", "manualOverride", "approvedPriceText",
  ]);
  if (value.calculationVersion !== "pricing-v1") fail(structuralCode);
  const parsedScenario = scenario(value.scenario, structuralCode);
  const policy = roundingPolicy(value.roundingPolicy, structuralCode);
  const proposalText = positivePriceText(value.roundingProposalText, structuralCode);
  const override = manualOverride(value.manualOverride, structuralCode);
  const approvedPriceText = positivePriceText(value.approvedPriceText, structuralCode);
  const calculation = calculatePriceProposal(parsedScenario, policy);
  const expectedApprovedPriceText = override?.priceText ?? proposalText;
  if (
    calculation.state !== "ready"
    || calculation.roundingProposalText !== proposalText
    || approvedPriceText !== expectedApprovedPriceText
  ) fail(mismatchCode);
  return {
    calculationVersion: "pricing-v1",
    recipeRevisionRef: text(value.recipeRevisionRef, 128, false, false, structuralCode) as string,
    costSnapshotRef: text(value.costSnapshotRef, 128, false, false, structuralCode) as string,
    scenario: parsedScenario,
    roundingPolicy: policy,
    roundingProposalText: proposalText,
    manualOverride: override,
    approvedPriceText,
  };
}

export function createPricingCalculationEvidence(
  salesItemPrice: SalesItemPrice,
): PricingCalculationEvidence {
  if (salesItemPrice.state !== "draft" && salesItemPrice.state !== "review") {
    fail("PRICING_STATE_REQUIRED");
  }
  return calculationEvidence({
    calculationVersion: "pricing-v1",
    recipeRevisionRef: salesItemPrice.recipeRevisionRef,
    costSnapshotRef: salesItemPrice.costSnapshotRef,
    scenario: salesItemPrice.scenario,
    roundingPolicy: salesItemPrice.roundingPolicy,
    roundingProposalText: salesItemPrice.calculation.state === "ready"
      ? salesItemPrice.calculation.roundingProposalText
      : "",
    manualOverride: salesItemPrice.manualOverride,
    approvedPriceText: salesItemPrice.manualOverride?.priceText
      ?? (salesItemPrice.calculation.state === "ready"
        ? salesItemPrice.calculation.roundingProposalText
        : ""),
  }, "PRICING_INVALID_INPUT", "PRICING_NOT_READY");
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

interface ParsedAudit {
  readonly action: string;
  readonly actorId: string;
  readonly authority: PricingActorAuthority;
  readonly occurredAt: string;
  readonly revision: number;
  readonly detail: Record<string, unknown>;
}

function auditRows(
  input: readonly Record<string, unknown>[],
  foreignKey: "price_set_id" | "sales_item_price_id",
  actions: ReadonlySet<string>,
): ReadonlyMap<string, readonly ParsedAudit[]> {
  const byId = new Map<string, ParsedAudit[]>();
  const expectedKeys = ["id", foreignKey, "action", "actor", "authority", "at", "revision", "detail"];
  for (const row of input) {
    exactKeys(row, expectedKeys);
    positiveInteger(row.id, "PRICING_INVALID_RESPONSE");
    if (typeof row.action !== "string" || !actions.has(row.action) || !isRecord(row.detail)) fail("PRICING_INVALID_RESPONSE");
    const id = uuid(row[foreignKey], "PRICING_INVALID_RESPONSE");
    const parsed: ParsedAudit = {
      action: row.action,
      actorId: uuid(row.actor, "PRICING_INVALID_RESPONSE"),
      authority: authority(row.authority),
      occurredAt: timestamp(row.at),
      revision: positiveInteger(row.revision, "PRICING_INVALID_RESPONSE"),
      detail: row.detail,
    };
    byId.set(id, [...(byId.get(id) ?? []), parsed]);
  }
  for (const values of byId.values()) values.sort((left, right) => left.revision - right.revision);
  return byId;
}

function assertAuditSequence(
  audits: readonly ParsedAudit[],
  revision: number,
  createdAt: string,
  updatedAt: string,
): void {
  if (audits.length !== revision || audits[0]?.occurredAt !== createdAt || audits.at(-1)?.occurredAt !== updatedAt) {
    fail("PRICING_INVALID_RESPONSE");
  }
  audits.forEach((audit, index) => {
    if (audit.revision !== index + 1 || (index > 0 && audit.occurredAt <= audits[index - 1]!.occurredAt)) {
      fail("PRICING_INVALID_RESPONSE");
    }
  });
}

function priceSetState(value: unknown): PriceSet["state"] {
  if (value !== "draft" && value !== "active" && value !== "retired") fail("PRICING_INVALID_RESPONSE");
  return value;
}

function salesItemPriceState(value: unknown): SalesItemPrice["state"] {
  if (value !== "draft" && value !== "review" && value !== "approved" && value !== "retired") {
    fail("PRICING_INVALID_RESPONSE");
  }
  return value;
}

function isValidPriceSetAuditTransition(
  previous: PriceSet["state"] | null,
  action: string,
  current: PriceSet["state"],
): boolean {
  if (previous === null) return action === "created" && current === "draft";
  if (previous === "draft") {
    return ((action === "draft_renamed" || action === "draft_reconfigured") && current === "draft")
      || (action === "activated" && current === "active");
  }
  return previous === "active" && action === "retired" && current === "retired";
}

function isValidSalesItemPriceAuditTransition(
  previous: SalesItemPrice["state"] | null,
  action: string,
  current: SalesItemPrice["state"],
): boolean {
  if (previous === null) return action === "created" && current === "draft";
  if (previous === "draft") {
    return ((action === "draft_repriced" || action === "manual_override_set") && current === "draft")
      || (action === "submitted_for_review" && current === "review");
  }
  if (previous === "review") {
    return (action === "approved" && current === "approved")
      || (action === "review_withdrawn" && current === "draft");
  }
  return previous === "approved" && action === "retired" && current === "retired";
}

function unchangedExcept(
  previous: Record<string, unknown>,
  current: Record<string, unknown>,
  mutableKeys: ReadonlySet<string>,
): boolean {
  return Object.keys(previous).every((key) => (
    mutableKeys.has(key) || stable(previous[key]) === stable(current[key])
  ));
}

const PRICE_SET_MUTABLE_FIELDS_BY_ACTION: Readonly<Record<string, ReadonlySet<string>>> = {
  draft_renamed: new Set(["name"]),
  draft_reconfigured: new Set(["rounding_policy"]),
  activated: new Set(["state"]),
  retired: new Set(["state"]),
};

const SALES_ITEM_PRICE_MUTABLE_FIELDS_BY_ACTION: Readonly<Record<string, ReadonlySet<string>>> = {
  draft_repriced: new Set([
    "recipe_revision_ref", "cost_snapshot_ref", "scenario", "rounding_policy", "manual_override",
  ]),
  manual_override_set: new Set(["manual_override"]),
  submitted_for_review: new Set(["state"]),
  review_withdrawn: new Set(["state"]),
  approved: new Set(["approved_price_text", "state"]),
  retired: new Set(["state"]),
};

function validatePriceSetAudit(audits: readonly ParsedAudit[]): void {
  let previous: PriceSet["state"] | null = null;
  let previousDetail: Record<string, unknown> | null = null;
  for (const audit of audits) {
    exactKeys(audit.detail, ["name", "branch_id", "channel_id", "currency", "rounding_policy", "state"]);
    text(audit.detail.name, 200, false, false, "PRICING_INVALID_RESPONSE");
    uuid(audit.detail.branch_id, "PRICING_INVALID_RESPONSE");
    uuid(audit.detail.channel_id, "PRICING_INVALID_RESPONSE");
    if (audit.detail.currency !== "THB") fail("PRICING_INVALID_RESPONSE");
    roundingPolicy(audit.detail.rounding_policy, "PRICING_INVALID_RESPONSE");
    const current = priceSetState(audit.detail.state);
    const valid = isValidPriceSetAuditTransition(previous, audit.action, current);
    const mutableFields = PRICE_SET_MUTABLE_FIELDS_BY_ACTION[audit.action];
    const contentIsValid = previousDetail === null
      ? audit.action === "created"
      : mutableFields !== undefined && unchangedExcept(previousDetail, audit.detail, mutableFields);
    if (!valid || ((audit.action === "activated" || audit.action === "retired") && audit.authority !== "owner")) {
      fail("PRICING_INVALID_RESPONSE");
    }
    if (!contentIsValid) fail("PRICING_INVALID_RESPONSE");
    previous = current;
    previousDetail = audit.detail;
  }
}

function validateSalesItemPriceAudit(audits: readonly ParsedAudit[]): void {
  let previous: SalesItemPrice["state"] | null = null;
  let previousDetail: Record<string, unknown> | null = null;
  for (const audit of audits) {
    const baseKeys = [
      "price_set_id", "sales_item_id", "recipe_revision_ref", "cost_snapshot_ref",
      "calculation_version", "scenario", "rounding_policy", "manual_override",
      "approved_price_text", "state",
    ];
    const carriesCalculationEvidence = audit.action === "submitted_for_review"
      || audit.action === "approved";
    exactKeys(audit.detail, carriesCalculationEvidence
      ? [...baseKeys, "calculation_evidence"]
      : baseKeys);
    uuid(audit.detail.price_set_id, "PRICING_INVALID_RESPONSE");
    uuid(audit.detail.sales_item_id, "PRICING_INVALID_RESPONSE");
    text(audit.detail.recipe_revision_ref, 128, false, false, "PRICING_INVALID_RESPONSE");
    text(audit.detail.cost_snapshot_ref, 128, false, false, "PRICING_INVALID_RESPONSE");
    if (audit.detail.calculation_version !== "pricing-v1") fail("PRICING_INVALID_RESPONSE");
    scenario(audit.detail.scenario, "PRICING_INVALID_RESPONSE");
    roundingPolicy(audit.detail.rounding_policy, "PRICING_INVALID_RESPONSE");
    const parsedOverride = manualOverride(audit.detail.manual_override, "PRICING_INVALID_RESPONSE");
    text(audit.detail.approved_price_text, 64, false, true, "PRICING_INVALID_RESPONSE");
    const current = salesItemPriceState(audit.detail.state);
    const valid = isValidSalesItemPriceAuditTransition(previous, audit.action, current);
    const mutableFields = SALES_ITEM_PRICE_MUTABLE_FIELDS_BY_ACTION[audit.action];
    const contentIsValid = previousDetail === null
      ? audit.action === "created"
      : mutableFields !== undefined && unchangedExcept(previousDetail, audit.detail, mutableFields);
    if (!valid || (
      (audit.action === "manual_override_set" || audit.action === "approved" || audit.action === "retired")
      && audit.authority !== "owner"
    )) fail("PRICING_INVALID_RESPONSE");
    if (!contentIsValid) fail("PRICING_INVALID_RESPONSE");
    if (audit.action === "draft_repriced" && parsedOverride !== null) fail("PRICING_INVALID_RESPONSE");
    if (audit.action === "manual_override_set" && (
      parsedOverride === null
      || parsedOverride.actorId !== audit.actorId
      || parsedOverride.occurredAt !== audit.occurredAt
    )) fail("PRICING_INVALID_RESPONSE");
    if (carriesCalculationEvidence) {
      const evidence = calculationEvidence(
        audit.detail.calculation_evidence,
        "PRICING_INVALID_RESPONSE",
        "PRICING_INVALID_RESPONSE",
      );
      if (
        evidence.recipeRevisionRef !== audit.detail.recipe_revision_ref
        || evidence.costSnapshotRef !== audit.detail.cost_snapshot_ref
        || stable(evidence.scenario) !== stable(audit.detail.scenario)
        || stable(evidence.roundingPolicy) !== stable(audit.detail.rounding_policy)
        || stable(evidence.manualOverride) !== stable(audit.detail.manual_override)
        || (audit.action === "approved"
          && evidence.approvedPriceText !== audit.detail.approved_price_text)
      ) fail("PRICING_INVALID_RESPONSE");
    }
    previous = current;
    previousDetail = { ...audit.detail };
    delete previousDetail.calculation_evidence;
  }
}

function composePriceSets(
  input: readonly Record<string, unknown>[],
  auditsById: ReadonlyMap<string, readonly ParsedAudit[]>,
): readonly ManagedPriceSet[] {
  return input.map((row) => {
    exactKeys(row, PRICE_SET_COLUMNS.split(","));
    const priceSetId = uuid(row.id, "PRICING_INVALID_RESPONSE");
    const policy = roundingPolicy(row.rounding_policy, "PRICING_INVALID_RESPONSE");
    const state = priceSetState(row.state);
    const revision = positiveInteger(row.revision, "PRICING_INVALID_RESPONSE");
    const createdAt = timestamp(row.created_at);
    const updatedAt = timestamp(row.updated_at);
    const audits = auditsById.get(priceSetId) ?? [];
    assertAuditSequence(audits, revision, createdAt, updatedAt);
    validatePriceSetAudit(audits);
    const expectedDetail = {
      name: row.name,
      branch_id: row.branch_id,
      channel_id: row.channel_id,
      currency: row.currency,
      rounding_policy: row.rounding_policy,
      state: row.state,
    };
    if (stable(audits.at(-1)?.detail) !== stable(expectedDetail)) fail("PRICING_INVALID_RESPONSE");
    const auditTrail: PriceSetAuditEvent[] = audits.map((audit) => ({
      action: audit.action as PriceSetAuditAction,
      actorId: audit.actorId,
      authority: audit.authority,
      occurredAt: audit.occurredAt,
    }));
    const code = text(row.code, 64, false, false, "PRICING_INVALID_RESPONSE") as string;
    if (!CODE_PATTERN.test(code)) fail("PRICING_INVALID_RESPONSE");
    return {
      priceSetId,
      code,
      name: text(row.name, 200, false, false, "PRICING_INVALID_RESPONSE") as string,
      branchId: uuid(row.branch_id, "PRICING_INVALID_RESPONSE"),
      channelId: uuid(row.channel_id, "PRICING_INVALID_RESPONSE"),
      currency: row.currency === "THB" ? "THB" : fail("PRICING_INVALID_RESPONSE"),
      roundingPolicy: policy,
      state,
      auditTrail,
      revision,
      createdAt,
      updatedAt,
    };
  });
}

function composeSalesItemPrices(
  input: readonly Record<string, unknown>[],
  auditsById: ReadonlyMap<string, readonly ParsedAudit[]>,
): readonly ManagedSalesItemPrice[] {
  return input.map((row) => {
    exactKeys(row, SALES_ITEM_PRICE_COLUMNS.split(","));
    if (row.calculation_version !== "pricing-v1") fail("PRICING_INVALID_RESPONSE");
    const salesItemPriceId = uuid(row.id, "PRICING_INVALID_RESPONSE");
    const parsedScenario = scenario(row.scenario, "PRICING_INVALID_RESPONSE");
    const policy = roundingPolicy(row.rounding_policy, "PRICING_INVALID_RESPONSE");
    const calculation = calculatePriceProposal(parsedScenario, policy);
    const override = manualOverride(row.manual_override, "PRICING_INVALID_RESPONSE");
    const state = salesItemPriceState(row.state);
    const approvedPriceText = text(row.approved_price_text, 64, false, true, "PRICING_INVALID_RESPONSE");
    if ((state === "draft" || state === "review") && approvedPriceText !== null) fail("PRICING_INVALID_RESPONSE");
    if (state === "approved" || state === "retired") {
      const expected = override?.priceText ?? (calculation.state === "ready" ? calculation.roundingProposalText : null);
      if (approvedPriceText === null || approvedPriceText !== expected) fail("PRICING_INVALID_RESPONSE");
    }
    const revision = positiveInteger(row.revision, "PRICING_INVALID_RESPONSE");
    const createdAt = timestamp(row.created_at);
    const updatedAt = timestamp(row.updated_at);
    const audits = auditsById.get(salesItemPriceId) ?? [];
    assertAuditSequence(audits, revision, createdAt, updatedAt);
    validateSalesItemPriceAudit(audits);
    const expectedDetail = {
      price_set_id: row.price_set_id,
      sales_item_id: row.sales_item_id,
      recipe_revision_ref: row.recipe_revision_ref,
      cost_snapshot_ref: row.cost_snapshot_ref,
      calculation_version: row.calculation_version,
      scenario: row.scenario,
      rounding_policy: row.rounding_policy,
      manual_override: row.manual_override,
      approved_price_text: row.approved_price_text,
      state: row.state,
    };
    const latestDetail = { ...(audits.at(-1)?.detail ?? {}) };
    delete latestDetail.calculation_evidence;
    if (stable(latestDetail) !== stable(expectedDetail)) fail("PRICING_INVALID_RESPONSE");
    const auditTrail: SalesItemPriceAuditEvent[] = audits.map((audit) => ({
      action: audit.action as SalesItemPriceAuditAction,
      actorId: audit.actorId,
      authority: audit.authority,
      occurredAt: audit.occurredAt,
    }));
    return {
      salesItemPriceId,
      priceSetId: uuid(row.price_set_id, "PRICING_INVALID_RESPONSE"),
      salesItemId: uuid(row.sales_item_id, "PRICING_INVALID_RESPONSE"),
      recipeRevisionRef: text(row.recipe_revision_ref, 128, false, false, "PRICING_INVALID_RESPONSE") as string,
      costSnapshotRef: text(row.cost_snapshot_ref, 128, false, false, "PRICING_INVALID_RESPONSE") as string,
      state,
      scenario: parsedScenario,
      roundingPolicy: policy,
      calculation,
      manualOverride: override,
      approvedPriceText,
      auditTrail,
      revision,
      createdAt,
      updatedAt,
    };
  });
}

function composeSnapshot(
  priceSetRows: readonly Record<string, unknown>[],
  priceSetAuditRows: readonly Record<string, unknown>[],
  salesItemPriceRows: readonly Record<string, unknown>[],
  salesItemPriceAuditRows: readonly Record<string, unknown>[],
): ManagedPricingSnapshot {
  const priceSetAudits = auditRows(priceSetAuditRows, "price_set_id", PRICE_SET_ACTIONS);
  const salesItemPriceAudits = auditRows(
    salesItemPriceAuditRows,
    "sales_item_price_id",
    SALES_ITEM_PRICE_ACTIONS,
  );
  const priceSets = composePriceSets(priceSetRows, priceSetAudits);
  const salesItemPrices = composeSalesItemPrices(salesItemPriceRows, salesItemPriceAudits);
  const priceSetIds = new Set(priceSets.map((item) => item.priceSetId));
  if ([...priceSetAudits.keys()].some((id) => !priceSetIds.has(id))) fail("PRICING_INVALID_RESPONSE");
  const priceIds = new Set(salesItemPrices.map((item) => item.salesItemPriceId));
  if ([...salesItemPriceAudits.keys()].some((id) => !priceIds.has(id))) fail("PRICING_INVALID_RESPONSE");
  const pairs = new Set<string>();
  for (const price of salesItemPrices) {
    if (!priceSetIds.has(price.priceSetId)) fail("PRICING_INVALID_RESPONSE");
    const pair = `${price.priceSetId}\0${price.salesItemId}`;
    if (price.state !== "retired" && pairs.has(pair)) fail("PRICING_DUPLICATE_SALES_ITEM_PRICE");
    if (price.state !== "retired") pairs.add(pair);
  }
  return structuredClone({ priceSets, salesItemPrices });
}

const REQUEST_ERRORS: Readonly<Record<string, PricingDataErrorCode>> = {
  "cookbook_commercial: not owner": "PRICING_FORBIDDEN",
  "cookbook_commercial: not a member": "PRICING_FORBIDDEN",
  "cookbook_commercial: pricing revision conflict or missing": "PRICING_REVISION_CONFLICT",
  "cookbook_commercial: pricing state required": "PRICING_STATE_REQUIRED",
  "cookbook_commercial: pricing transition forbidden": "PRICING_TRANSITION_FORBIDDEN",
  "cookbook_commercial: price set code exists": "PRICING_DUPLICATE_CODE",
  "cookbook_commercial: sales item price exists": "PRICING_DUPLICATE_SALES_ITEM_PRICE",
  "cookbook_commercial: pricing not ready": "PRICING_NOT_READY",
  "cookbook_commercial: pricing invalid input": "PRICING_INVALID_INPUT",
  "cookbook_commercial: pricing immutable field": "PRICING_INVALID_RESPONSE",
  "cookbook_commercial: pricing revision step": "PRICING_INVALID_RESPONSE",
  "cookbook_commercial: pricing audit invariant": "PRICING_INVALID_RESPONSE",
};

function requestError(error: unknown): never {
  if (!isRecord(error) || error.code !== "P0001" || typeof error.message !== "string") {
    fail("PRICING_REQUEST_FAILED");
  }
  return fail(REQUEST_ERRORS[error.message] ?? "PRICING_REQUEST_FAILED");
}

function transitionIdentity(id: string, expectedRevision: number): Readonly<Record<string, unknown>> {
  return {
    p_id: uuid(id, "PRICING_INVALID_INPUT"),
    p_expected_revision: positiveInteger(expectedRevision, "PRICING_INVALID_INPUT"),
  };
}

function commandRpc(command: PricingCommand): {
  readonly name: CommercialRpc;
  readonly arguments_: Readonly<Record<string, unknown>>;
} {
  if (command.kind === "create_price_set") {
    const code = text(command.code, 64, false, false, "PRICING_INVALID_INPUT") as string;
    if (!CODE_PATTERN.test(code) || command.currency !== "THB") fail("PRICING_INVALID_INPUT");
    return { name: "rpc_price_set_create", arguments_: {
      p_code: code,
      p_name: text(command.name, 200, false, false, "PRICING_INVALID_INPUT"),
      p_branch_id: uuid(command.branchId, "PRICING_INVALID_INPUT"),
      p_channel_id: uuid(command.channelId, "PRICING_INVALID_INPUT"),
      p_currency: command.currency,
      p_rounding_policy: roundingPolicy(command.roundingPolicy, "PRICING_INVALID_INPUT"),
    } };
  }
  if (command.kind === "replace_price_set_draft") {
    return { name: "rpc_price_set_replace_draft", arguments_: {
      ...transitionIdentity(command.priceSetId, command.expectedRevision),
      p_name: text(command.name, 200, false, false, "PRICING_INVALID_INPUT"),
      p_rounding_policy: roundingPolicy(command.roundingPolicy, "PRICING_INVALID_INPUT"),
    } };
  }
  if (command.kind === "activate_price_set" || command.kind === "retire_price_set") {
    return {
      name: command.kind === "activate_price_set" ? "rpc_price_set_activate" : "rpc_price_set_retire",
      arguments_: transitionIdentity(command.priceSetId, command.expectedRevision),
    };
  }
  if (command.kind === "create_sales_item_price") {
    return { name: "rpc_sales_item_price_create", arguments_: {
      p_price_set_id: uuid(command.priceSetId, "PRICING_INVALID_INPUT"),
      p_sales_item_id: uuid(command.salesItemId, "PRICING_INVALID_INPUT"),
      p_recipe_revision_ref: text(command.recipeRevisionRef, 128, false, false, "PRICING_INVALID_INPUT"),
      p_cost_snapshot_ref: text(command.costSnapshotRef, 128, false, false, "PRICING_INVALID_INPUT"),
      p_calculation_version: "pricing-v1",
      p_scenario: scenario(command.scenario, "PRICING_INVALID_INPUT"),
    } };
  }
  if (command.kind === "replace_sales_item_price_draft") {
    return { name: "rpc_sales_item_price_replace_draft", arguments_: {
      ...transitionIdentity(command.salesItemPriceId, command.expectedRevision),
      p_recipe_revision_ref: text(command.recipeRevisionRef, 128, false, false, "PRICING_INVALID_INPUT"),
      p_cost_snapshot_ref: text(command.costSnapshotRef, 128, false, false, "PRICING_INVALID_INPUT"),
      p_calculation_version: "pricing-v1",
      p_scenario: scenario(command.scenario, "PRICING_INVALID_INPUT"),
    } };
  }
  if (command.kind === "set_sales_item_price_override") {
    const priceText = text(command.priceText, 64, false, false, "PRICING_INVALID_INPUT") as string;
    const parsedPrice = Number(priceText);
    if (!PRICE_TEXT_PATTERN.test(priceText) || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      fail("PRICING_INVALID_INPUT");
    }
    return { name: "rpc_sales_item_price_set_override", arguments_: {
      ...transitionIdentity(command.salesItemPriceId, command.expectedRevision),
      p_price_text: priceText,
      p_reason: text(command.reason, 1_000, false, false, "PRICING_INVALID_INPUT"),
    } };
  }
  if (
    command.kind === "submit_sales_item_price_review"
    || command.kind === "approve_sales_item_price"
  ) {
    return {
      name: command.kind === "submit_sales_item_price_review"
        ? "rpc_sales_item_price_submit_review"
        : "rpc_sales_item_price_approve",
      arguments_: {
        ...transitionIdentity(command.salesItemPriceId, command.expectedRevision),
        p_evidence: calculationEvidence(
          command.evidence,
          "PRICING_INVALID_INPUT",
          "PRICING_NOT_READY",
        ),
      },
    };
  }
  if (command.kind === "retire_sales_item_price") {
    return {
      name: "rpc_sales_item_price_retire",
      arguments_: transitionIdentity(command.salesItemPriceId, command.expectedRevision),
    };
  }
  if (command.kind === "withdraw_sales_item_price_review") {
    return {
      name: "rpc_sales_item_price_withdraw_review",
      arguments_: transitionIdentity(command.salesItemPriceId, command.expectedRevision),
    };
  }
  return fail("PRICING_INVALID_INPUT");
}

export class SupabasePricingClient implements PricingGateway {
  private readonly transport: SupabaseCommercialTransport;

  constructor(transport: SupabaseCommercialTransport) {
    this.transport = transport;
  }

  async load(): Promise<ManagedPricingSnapshot> {
    let results: readonly SupabaseCommercialResult[];
    try {
      results = await Promise.all([
        this.transport.select("price_set", PRICE_SET_COLUMNS),
        this.transport.select("price_set_audit", PRICE_SET_AUDIT_COLUMNS),
        this.transport.select("sales_item_price", SALES_ITEM_PRICE_COLUMNS),
        this.transport.select("sales_item_price_audit", SALES_ITEM_PRICE_AUDIT_COLUMNS),
      ]);
    } catch {
      return fail("PRICING_NETWORK_ERROR");
    }
    for (const result of results) if (result.error !== null) requestError(result.error);
    try {
      return composeSnapshot(...results.map((result) => rows(result.data)) as [
        readonly Record<string, unknown>[], readonly Record<string, unknown>[],
        readonly Record<string, unknown>[], readonly Record<string, unknown>[],
      ]);
    } catch (error) {
      if (error instanceof SupabasePricingError) throw error;
      return fail("PRICING_INVALID_RESPONSE");
    }
  }

  async execute(command: PricingCommand): Promise<string> {
    const rpc = commandRpc(command);
    let result: SupabaseCommercialResult;
    try {
      result = await this.transport.rpc(rpc.name, rpc.arguments_);
    } catch {
      return fail("PRICING_NETWORK_ERROR");
    }
    if (result.error !== null) requestError(result.error);
    return uuid(result.data, "PRICING_INVALID_RESPONSE");
  }
}
