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
  readonly authority: CommercialAuthority;
  readonly occurredAt: string;
  readonly revision: number;
}

export interface BranchMenuAssignment {
  readonly assignmentId: string;
  readonly branchId: string;
  readonly state: CommercialRecordState;
  readonly effectiveFrom: string;
  readonly salesItemIds: readonly string[];
  readonly revision: number;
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
  readonly revision: number;
  readonly auditTrail: readonly CommercialAuditEvent[];
}

export type BranchCommercialErrorCode =
  | "INVALID_COMMERCIAL_IDENTITY"
  | "INVALID_COMMERCIAL_ACTOR"
  | "INVALID_COMMERCIAL_TIMESTAMP"
  | "INVALID_BRANCH_ASSIGNMENT"
  | "DUPLICATE_SALES_ITEM"
  | "AMBIGUOUS_BRANCH_ASSIGNMENT"
  | "AMBIGUOUS_COMMERCIAL_CONFIGURATION"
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const sortedExpected = [...expected].sort();
  return actual.length === sortedExpected.length
    && actual.every((key, index) => key === sortedExpected[index]);
}

function canonicalText(value: unknown, maximumLength: number): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > maximumLength
    || value.trim() !== value) return null;
  const hasForbiddenControl = Array.from(value).some((character) => {
    const point = character.codePointAt(0) ?? 0;
    return point === 127 || (point < 32 && point !== 9 && point !== 10 && point !== 13);
  });
  return hasForbiddenControl ? null : value;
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
  revision: number,
): CommercialAuditEvent {
  return { action, actorId: actor.actorId, authority: actor.authority, occurredAt, revision };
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
  readonly effectiveFrom: string;
  readonly salesItemIds: readonly string[];
  readonly actor: CommercialActor;
  readonly occurredAt: string;
}): BranchMenuAssignment {
  assertIdentity(input.assignmentId);
  assertIdentity(input.branchId);
  assertCreationMetadata(input.actor, input.occurredAt);
  if (!isCanonicalTimestamp(input.effectiveFrom)) fail("INVALID_COMMERCIAL_TIMESTAMP");
  return {
    assignmentId: input.assignmentId.trim(),
    branchId: input.branchId.trim(),
    state: "draft",
    effectiveFrom: input.effectiveFrom,
    salesItemIds: validatedSalesItemIds(input.salesItemIds),
    revision: 1,
    auditTrail: [auditEvent("created", input.actor, input.occurredAt, 1)],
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
    revision: assignment.revision + 1,
    auditTrail: [
      ...structuredClone(assignment.auditTrail),
      auditEvent("draft_replaced", actor, occurredAt, assignment.revision + 1),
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
    revision: assignment.revision + 1,
    auditTrail: [
      ...structuredClone(assignment.auditTrail),
      auditEvent("approved", actor, occurredAt, assignment.revision + 1),
    ],
  };
}

function parseNonNegative(text: string): ExactNumber | null {
  if (canonicalText(text, 64) === null) return null;
  const value = parseExactNumber(text);
  return value !== null && compareExact(value, ZERO) >= 0 ? value : null;
}

function parsePositive(text: string): ExactNumber | null {
  if (canonicalText(text, 64) === null) return null;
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
  for (const value of adjustments as readonly unknown[]) {
    if (!isRecord(value)
      || !hasExactKeys(value, ["adjustmentId", "label", "kind", "valueText"])) {
      fail("INVALID_COMMERCIAL_ADJUSTMENT");
    }
    const adjustmentId = canonicalText(value.adjustmentId, 128);
    const label = canonicalText(value.label, 200);
    const valueText = canonicalText(value.valueText, 64);
    if (adjustmentId === null || label === null || valueText === null
      || (value.kind !== "fixed_thb" && value.kind !== "percent_of_sales")) {
      fail("INVALID_COMMERCIAL_ADJUSTMENT");
    }
    if (seen.has(adjustmentId)) fail("DUPLICATE_COMMERCIAL_ADJUSTMENT");
    const validValue = value.kind === "fixed_thb"
      ? parseNonNegative(valueText) !== null
      : validPercent(valueText);
    if (!validValue) fail("INVALID_COMMERCIAL_ADJUSTMENT");
    seen.add(adjustmentId);
    result.push({ adjustmentId, label, kind: value.kind, valueText });
  }
  return result;
}

function validatedOverheadScenario(scenario: OverheadScenario): OverheadScenario {
  const value: unknown = scenario;
  if (!isRecord(value)) fail("INVALID_OVERHEAD_SCENARIO");
  if (value.kind === "fixed_per_item") {
    if (!hasExactKeys(value, ["kind", "amountThbText"])
      || typeof value.amountThbText !== "string"
      || parseNonNegative(value.amountThbText) === null) fail("INVALID_OVERHEAD_SCENARIO");
    return { kind: value.kind, amountThbText: value.amountThbText };
  }
  if (value.kind === "percent_of_sales") {
    if (!hasExactKeys(value, ["kind", "percentText"])
      || typeof value.percentText !== "string"
      || !validPercent(value.percentText)) fail("INVALID_OVERHEAD_SCENARIO");
    return { kind: value.kind, percentText: value.percentText };
  }
  if (value.kind === "monthly_pool") {
    if (!hasExactKeys(value, ["kind", "poolThbText", "forecastUnitCountText"])
      || typeof value.poolThbText !== "string"
      || typeof value.forecastUnitCountText !== "string"
      || parsePositive(value.poolThbText) === null
      || parsePositive(value.forecastUnitCountText) === null) {
      fail("INVALID_OVERHEAD_SCENARIO");
    }
    return {
      kind: value.kind,
      poolThbText: value.poolThbText,
      forecastUnitCountText: value.forecastUnitCountText,
    };
  }
  return fail("INVALID_OVERHEAD_SCENARIO");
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
    revision: 1,
    auditTrail: [auditEvent("created", input.actor, input.occurredAt, 1)],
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
    revision: configuration.revision + 1,
    auditTrail: [
      ...structuredClone(configuration.auditTrail),
      auditEvent("draft_replaced", actor, occurredAt, configuration.revision + 1),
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
    revision: configuration.revision + 1,
    auditTrail: [
      ...structuredClone(configuration.auditTrail),
      auditEvent("approved", actor, occurredAt, configuration.revision + 1),
    ],
  };
}

function effectiveRecord<T extends { readonly effectiveFrom: string }>(
  records: readonly T[],
  effectiveAt: string,
  ambiguityCode: "AMBIGUOUS_BRANCH_ASSIGNMENT" | "AMBIGUOUS_COMMERCIAL_CONFIGURATION",
): T | null {
  if (!isCanonicalTimestamp(effectiveAt)) fail("INVALID_COMMERCIAL_TIMESTAMP");
  const eligible = records
    .filter((record) => record.effectiveFrom <= effectiveAt)
    .sort((left, right) => right.effectiveFrom.localeCompare(left.effectiveFrom));
  if (eligible.length > 1 && eligible[0]!.effectiveFrom === eligible[1]!.effectiveFrom) {
    fail(ambiguityCode);
  }
  return eligible[0] ?? null;
}

export function selectEffectiveBranchMenuAssignment(
  assignments: readonly BranchMenuAssignment[],
  branchId: string,
  effectiveAt: string,
): BranchMenuAssignment | null {
  assertIdentity(branchId);
  return effectiveRecord(
    assignments.filter((assignment) => (
      assignment.state === "approved" && assignment.branchId === branchId.trim()
    )),
    effectiveAt,
    "AMBIGUOUS_BRANCH_ASSIGNMENT",
  );
}

export function selectEffectiveBranchCommercialConfiguration(
  configurations: readonly BranchCommercialConfiguration[],
  branchId: string,
  channelId: string,
  effectiveAt: string,
): BranchCommercialConfiguration | null {
  assertIdentity(branchId);
  assertIdentity(channelId);
  return effectiveRecord(
    configurations.filter((configuration) => (
      configuration.state === "approved"
      && configuration.branchId === branchId.trim()
      && configuration.channelId === channelId.trim()
    )),
    effectiveAt,
    "AMBIGUOUS_COMMERCIAL_CONFIGURATION",
  );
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
