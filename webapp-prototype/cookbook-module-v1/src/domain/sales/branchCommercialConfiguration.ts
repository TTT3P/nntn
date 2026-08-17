import {
  compareExact,
  divideExact,
  parseExactNumber,
  serializeExact,
  type ExactNumber,
} from "../foodCost/exactNumber.ts";
import type {
  PricingAdjustment,
  PricingScenarioInput,
  PricingTargets,
} from "../pricing/priceSet.ts";

const ZERO: ExactNumber = { numerator: 0n, denominator: 1n };
const ONE_HUNDRED = parseExactNumber("100")!;

export type CommercialAuthority = "owner" | "automation";
export type CommercialRecordState = "draft" | "approved";

export interface CommercialActor {
  readonly actorId: string;
  readonly authority: CommercialAuthority;
}

export interface CommercialAuditEvent {
  readonly action: "created" | "draft_replaced" | "approved";
  readonly actorId: string;
  readonly occurredAt: string;
}

export interface BranchMenuAssignment {
  readonly assignmentId: string;
  readonly branchId: string;
  readonly state: CommercialRecordState;
  readonly salesItemIds: readonly string[];
  readonly auditTrail: readonly CommercialAuditEvent[];
}

export interface CommercialAdjustment {
  readonly adjustmentId: string;
  readonly label: string;
  readonly kind: "fixed_thb" | "percent_of_sales";
  readonly valueText: string;
}

export type OverheadScenario =
  | { readonly kind: "fixed_per_item"; readonly amountThbText: string }
  | { readonly kind: "percent_of_sales"; readonly percentText: string }
  | {
    readonly kind: "monthly_pool";
    readonly poolThbText: string;
    readonly forecastUnitCountText: string;
  };

export interface BranchCommercialConfiguration {
  readonly configurationId: string;
  readonly assignmentId: string;
  readonly branchId: string;
  readonly channelId: string;
  readonly state: CommercialRecordState;
  readonly effectiveFrom: string;
  readonly channelAdjustments: readonly CommercialAdjustment[];
  readonly overheadScenario: OverheadScenario;
  readonly auditTrail: readonly CommercialAuditEvent[];
}

export type BranchCommercialErrorCode =
  | "INVALID_COMMERCIAL_IDENTITY"
  | "INVALID_COMMERCIAL_ACTOR"
  | "INVALID_COMMERCIAL_TIMESTAMP"
  | "INVALID_BRANCH_ASSIGNMENT"
  | "DUPLICATE_SALES_ITEM"
  | "BRANCH_ASSIGNMENT_IMMUTABLE"
  | "COMMERCIAL_APPROVAL_FORBIDDEN"
  | "COMMERCIAL_CONFIGURATION_IMMUTABLE"
  | "MISSING_CHANNEL_ADJUSTMENT"
  | "INVALID_COMMERCIAL_ADJUSTMENT"
  | "DUPLICATE_COMMERCIAL_ADJUSTMENT"
  | "INVALID_OVERHEAD_SCENARIO"
  | "COMMERCIAL_CONFIGURATION_NOT_APPROVED";

export class BranchCommercialError extends Error {
  readonly code: BranchCommercialErrorCode;

  constructor(code: BranchCommercialErrorCode) {
    super(code);
    this.name = "BranchCommercialError";
    this.code = code;
  }
}

function fail(code: BranchCommercialErrorCode): never {
  throw new BranchCommercialError(code);
}

function assertIdentity(value: string): void {
  if (value.trim() === "") fail("INVALID_COMMERCIAL_IDENTITY");
}

function isCanonicalTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)) return false;
  try {
    return new Date(value).toISOString() === value;
  } catch {
    return false;
  }
}

function assertActor(actor: CommercialActor): void {
  if (actor.actorId.trim() === "") fail("INVALID_COMMERCIAL_ACTOR");
}

function auditEvent(
  action: CommercialAuditEvent["action"],
  actor: CommercialActor,
  occurredAt: string,
): CommercialAuditEvent {
  return { action, actorId: actor.actorId, occurredAt };
}

function assertCreationMetadata(actor: CommercialActor, occurredAt: string): void {
  assertActor(actor);
  if (!isCanonicalTimestamp(occurredAt)) fail("INVALID_COMMERCIAL_TIMESTAMP");
}

function assertTransitionMetadata(
  auditTrail: readonly CommercialAuditEvent[],
  actor: CommercialActor,
  occurredAt: string,
): void {
  assertCreationMetadata(actor, occurredAt);
  const previousTimestamp = auditTrail.at(-1)?.occurredAt;
  if (previousTimestamp === undefined || occurredAt <= previousTimestamp) {
    fail("INVALID_COMMERCIAL_TIMESTAMP");
  }
}

function validatedSalesItemIds(salesItemIds: readonly string[]): readonly string[] {
  if (salesItemIds.length === 0) fail("INVALID_BRANCH_ASSIGNMENT");
  const result: string[] = [];
  const seen = new Set<string>();
  for (const rawSalesItemId of salesItemIds) {
    const salesItemId = rawSalesItemId.trim();
    if (salesItemId === "") fail("INVALID_BRANCH_ASSIGNMENT");
    if (seen.has(salesItemId)) fail("DUPLICATE_SALES_ITEM");
    seen.add(salesItemId);
    result.push(salesItemId);
  }
  return result;
}

export function createBranchMenuAssignment(input: {
  readonly assignmentId: string;
  readonly branchId: string;
  readonly salesItemIds: readonly string[];
  readonly actor: CommercialActor;
  readonly occurredAt: string;
}): BranchMenuAssignment {
  assertIdentity(input.assignmentId);
  assertIdentity(input.branchId);
  assertCreationMetadata(input.actor, input.occurredAt);
  return {
    assignmentId: input.assignmentId.trim(),
    branchId: input.branchId.trim(),
    state: "draft",
    salesItemIds: validatedSalesItemIds(input.salesItemIds),
    auditTrail: [auditEvent("created", input.actor, input.occurredAt)],
  };
}

export function replaceBranchMenuAssignmentDraft(
  assignment: BranchMenuAssignment,
  salesItemIds: readonly string[],
  actor: CommercialActor,
  occurredAt: string,
): BranchMenuAssignment {
  if (assignment.state !== "draft") fail("BRANCH_ASSIGNMENT_IMMUTABLE");
  assertTransitionMetadata(assignment.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(assignment),
    salesItemIds: validatedSalesItemIds(salesItemIds),
    auditTrail: [
      ...structuredClone(assignment.auditTrail),
      auditEvent("draft_replaced", actor, occurredAt),
    ],
  };
}

export function approveBranchMenuAssignment(
  assignment: BranchMenuAssignment,
  actor: CommercialActor,
  occurredAt: string,
): BranchMenuAssignment {
  if (assignment.state !== "draft") fail("BRANCH_ASSIGNMENT_IMMUTABLE");
  if (actor.authority !== "owner") fail("COMMERCIAL_APPROVAL_FORBIDDEN");
  assertTransitionMetadata(assignment.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(assignment),
    state: "approved",
    auditTrail: [
      ...structuredClone(assignment.auditTrail),
      auditEvent("approved", actor, occurredAt),
    ],
  };
}

function parseNonNegative(text: string): ExactNumber | null {
  const value = parseExactNumber(text);
  return value !== null && compareExact(value, ZERO) >= 0 ? value : null;
}

function parsePositive(text: string): ExactNumber | null {
  const value = parseExactNumber(text);
  return value !== null && compareExact(value, ZERO) === 1 ? value : null;
}

function validPercent(text: string): boolean {
  const value = parseNonNegative(text);
  return value !== null && compareExact(value, ONE_HUNDRED) === -1;
}

function validatedAdjustments(
  adjustments: readonly CommercialAdjustment[],
): readonly CommercialAdjustment[] {
  if (adjustments.length === 0) fail("MISSING_CHANNEL_ADJUSTMENT");
  const result: CommercialAdjustment[] = [];
  const seen = new Set<string>();
  for (const adjustment of adjustments) {
    const adjustmentId = adjustment.adjustmentId.trim();
    if (adjustmentId === "" || adjustment.label.trim() === "") {
      fail("INVALID_COMMERCIAL_ADJUSTMENT");
    }
    if (seen.has(adjustmentId)) fail("DUPLICATE_COMMERCIAL_ADJUSTMENT");
    const validValue = adjustment.kind === "fixed_thb"
      ? parseNonNegative(adjustment.valueText) !== null
      : validPercent(adjustment.valueText);
    if (!validValue) fail("INVALID_COMMERCIAL_ADJUSTMENT");
    seen.add(adjustmentId);
    result.push({ ...adjustment, adjustmentId, label: adjustment.label.trim() });
  }
  return result;
}

function validatedOverheadScenario(scenario: OverheadScenario): OverheadScenario {
  if (scenario.kind === "fixed_per_item") {
    if (parseNonNegative(scenario.amountThbText) === null) fail("INVALID_OVERHEAD_SCENARIO");
  } else if (scenario.kind === "percent_of_sales") {
    if (!validPercent(scenario.percentText)) fail("INVALID_OVERHEAD_SCENARIO");
  } else if (
    parsePositive(scenario.poolThbText) === null
    || parsePositive(scenario.forecastUnitCountText) === null
  ) {
    fail("INVALID_OVERHEAD_SCENARIO");
  }
  return structuredClone(scenario);
}

export function createBranchCommercialConfiguration(input: {
  readonly configurationId: string;
  readonly assignmentId: string;
  readonly branchId: string;
  readonly channelId: string;
  readonly effectiveFrom: string;
  readonly channelAdjustments: readonly CommercialAdjustment[];
  readonly overheadScenario: OverheadScenario;
  readonly actor: CommercialActor;
  readonly occurredAt: string;
}): BranchCommercialConfiguration {
  assertIdentity(input.configurationId);
  assertIdentity(input.assignmentId);
  assertIdentity(input.branchId);
  assertIdentity(input.channelId);
  assertCreationMetadata(input.actor, input.occurredAt);
  if (!isCanonicalTimestamp(input.effectiveFrom)) fail("INVALID_COMMERCIAL_TIMESTAMP");
  return {
    configurationId: input.configurationId.trim(),
    assignmentId: input.assignmentId.trim(),
    branchId: input.branchId.trim(),
    channelId: input.channelId.trim(),
    state: "draft",
    effectiveFrom: input.effectiveFrom,
    channelAdjustments: validatedAdjustments(input.channelAdjustments),
    overheadScenario: validatedOverheadScenario(input.overheadScenario),
    auditTrail: [auditEvent("created", input.actor, input.occurredAt)],
  };
}

export function replaceBranchCommercialConfigurationDraft(
  configuration: BranchCommercialConfiguration,
  replacement: {
    readonly effectiveFrom: string;
    readonly channelAdjustments: readonly CommercialAdjustment[];
    readonly overheadScenario: OverheadScenario;
  },
  actor: CommercialActor,
  occurredAt: string,
): BranchCommercialConfiguration {
  if (configuration.state !== "draft") fail("COMMERCIAL_CONFIGURATION_IMMUTABLE");
  assertTransitionMetadata(configuration.auditTrail, actor, occurredAt);
  if (!isCanonicalTimestamp(replacement.effectiveFrom)) fail("INVALID_COMMERCIAL_TIMESTAMP");
  return {
    ...structuredClone(configuration),
    effectiveFrom: replacement.effectiveFrom,
    channelAdjustments: validatedAdjustments(replacement.channelAdjustments),
    overheadScenario: validatedOverheadScenario(replacement.overheadScenario),
    auditTrail: [
      ...structuredClone(configuration.auditTrail),
      auditEvent("draft_replaced", actor, occurredAt),
    ],
  };
}

export function approveBranchCommercialConfiguration(
  configuration: BranchCommercialConfiguration,
  actor: CommercialActor,
  occurredAt: string,
): BranchCommercialConfiguration {
  if (configuration.state !== "draft") fail("COMMERCIAL_CONFIGURATION_IMMUTABLE");
  if (actor.authority !== "owner") fail("COMMERCIAL_APPROVAL_FORBIDDEN");
  assertTransitionMetadata(configuration.auditTrail, actor, occurredAt);
  return {
    ...structuredClone(configuration),
    state: "approved",
    auditTrail: [
      ...structuredClone(configuration.auditTrail),
      auditEvent("approved", actor, occurredAt),
    ],
  };
}

type VariableAdjustment = Extract<PricingAdjustment, { readonly layer: "variable" }>;

function exactNumberText(value: ExactNumber): string {
  const serialized = serializeExact(value);
  return serialized.denominator === "1"
    ? serialized.numerator
    : `${serialized.numerator}/${serialized.denominator}`;
}

function overheadAdjustment(configuration: BranchCommercialConfiguration): PricingAdjustment {
  const adjustmentId = `${configuration.configurationId}:overhead`;
  const scenario = configuration.overheadScenario;
  if (scenario.kind === "fixed_per_item") {
    return {
      adjustmentId,
      label: "Overhead ต่อรายการ",
      layer: "overhead",
      kind: "fixed_thb",
      valueText: scenario.amountThbText,
    };
  }
  if (scenario.kind === "percent_of_sales") {
    return {
      adjustmentId,
      label: "Overhead จากยอดขาย",
      layer: "overhead",
      kind: "percent_of_sales",
      valueText: scenario.percentText,
    };
  }
  const pool = parsePositive(scenario.poolThbText)!;
  const forecastUnits = parsePositive(scenario.forecastUnitCountText)!;
  return {
    adjustmentId,
    label: "Overhead ประมาณการจาก pool รายเดือน",
    layer: "overhead",
    kind: "fixed_thb",
    valueText: exactNumberText(divideExact(pool, forecastUnits)!),
  };
}

export function projectBranchPricingScenario(input: {
  readonly recipeCostThbText: string;
  readonly configuration: BranchCommercialConfiguration;
  readonly variableAdjustments: readonly VariableAdjustment[];
  readonly targets: PricingTargets;
}): PricingScenarioInput {
  if (input.configuration.state !== "approved") {
    fail("COMMERCIAL_CONFIGURATION_NOT_APPROVED");
  }
  const channelAdjustments: PricingAdjustment[] = input.configuration.channelAdjustments.map(
    (adjustment) => ({ ...adjustment, layer: "channel" }),
  );
  return {
    recipeCostThbText: input.recipeCostThbText,
    adjustments: [
      ...structuredClone(input.variableAdjustments),
      ...channelAdjustments,
      overheadAdjustment(input.configuration),
    ],
    targets: structuredClone(input.targets),
  };
}
