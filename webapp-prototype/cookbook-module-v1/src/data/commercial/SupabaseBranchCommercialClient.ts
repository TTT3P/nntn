import {
  approveBranchCommercialConfiguration,
  approveBranchMenuAssignment,
  createBranchCommercialConfiguration,
  createBranchMenuAssignment,
  replaceBranchCommercialConfigurationDraft,
  replaceBranchMenuAssignmentDraft,
  type BranchCommercialConfiguration,
  type BranchMenuAssignment,
  type CommercialActor,
  type CommercialAdjustment,
  type OverheadScenario,
} from "../../domain/sales/branchCommercialConfiguration.ts";
import type {
  CommercialRpc,
  SupabaseCommercialResult,
  SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";

export type BranchCommercialDataErrorCode =
  | "BRANCH_COMMERCIAL_INVALID_INPUT"
  | "BRANCH_COMMERCIAL_INVALID_RESPONSE"
  | "BRANCH_COMMERCIAL_NETWORK_ERROR"
  | "BRANCH_COMMERCIAL_REQUEST_FAILED"
  | "BRANCH_COMMERCIAL_FORBIDDEN"
  | "BRANCH_COMMERCIAL_REVISION_CONFLICT"
  | "BRANCH_COMMERCIAL_DRAFT_REQUIRED"
  | "BRANCH_COMMERCIAL_NOT_READY";

export class SupabaseBranchCommercialError extends Error {
  readonly code: BranchCommercialDataErrorCode;

  constructor(code: BranchCommercialDataErrorCode) {
    super(code);
    this.name = "SupabaseBranchCommercialError";
    this.code = code;
  }
}

export interface ManagedBranchMenuAssignment extends BranchMenuAssignment {
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ManagedBranchCommercialConfiguration extends BranchCommercialConfiguration {
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ManagedBranchCommercialSnapshot {
  readonly assignments: readonly ManagedBranchMenuAssignment[];
  readonly configurations: readonly ManagedBranchCommercialConfiguration[];
}

export type BranchCommercialCommand =
  | {
    readonly kind: "create_assignment";
    readonly branchId: string;
    readonly effectiveFrom: string;
    readonly salesItemIds: readonly string[];
  }
  | {
    readonly kind: "replace_assignment_draft";
    readonly assignmentId: string;
    readonly expectedRevision: number;
    readonly salesItemIds: readonly string[];
  }
  | {
    readonly kind: "approve_assignment";
    readonly assignmentId: string;
    readonly expectedRevision: number;
  }
  | {
    readonly kind: "create_configuration";
    readonly assignmentId: string;
    readonly branchId: string;
    readonly channelId: string;
    readonly effectiveFrom: string;
    readonly channelAdjustments: readonly CommercialAdjustment[];
    readonly overheadScenario: OverheadScenario;
  }
  | {
    readonly kind: "replace_configuration_draft";
    readonly configurationId: string;
    readonly expectedRevision: number;
    readonly effectiveFrom: string;
    readonly channelAdjustments: readonly CommercialAdjustment[];
    readonly overheadScenario: OverheadScenario;
  }
  | {
    readonly kind: "approve_configuration";
    readonly configurationId: string;
    readonly expectedRevision: number;
  };

export interface BranchCommercialGateway {
  load(): Promise<ManagedBranchCommercialSnapshot>;
  execute(command: BranchCommercialCommand): Promise<string>;
}

const ASSIGNMENT_COLUMNS = "id,branch_id,effective_from,state,revision,created_at,updated_at";
const ASSIGNMENT_ITEM_COLUMNS = "assignment_id,sales_item_id";
const ASSIGNMENT_AUDIT_COLUMNS = "id,assignment_id,action,actor,authority,at,revision,detail";
const CONFIGURATION_COLUMNS = [
  "id", "assignment_id", "branch_id", "channel_id", "effective_from",
  "channel_adjustments", "overhead_scenario", "state", "revision", "created_at", "updated_at",
].join(",");
const CONFIGURATION_AUDIT_COLUMNS = "id,configuration_id,action,actor,authority,at,revision,detail";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/u;
const ACTIONS = new Set(["created", "draft_replaced", "approved"]);

function fail(code: BranchCommercialDataErrorCode): never {
  throw new SupabaseBranchCommercialError(code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): void {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
}

function rows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) {
    fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
  return value as readonly Record<string, unknown>[];
}

function uuid(value: unknown, code: BranchCommercialDataErrorCode): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)
    || value === "00000000-0000-0000-0000-000000000000") fail(code);
  return value;
}

function revision(value: unknown, code: BranchCommercialDataErrorCode): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) fail(code);
  return value;
}

function timestamp(value: unknown, code: BranchCommercialDataErrorCode): string {
  if (typeof value !== "string") fail(code);
  const match = TIMESTAMP_PATTERN.exec(value);
  const fractional = match?.[2] ?? "";
  if (match === null || fractional.slice(3).replaceAll("0", "") !== "") fail(code);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) fail(code);
  return parsed.toISOString();
}

function state(value: unknown): "draft" | "approved" {
  if (value !== "draft" && value !== "approved") fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  return value;
}

function actor(row: Record<string, unknown>): CommercialActor {
  const authority = row.authority;
  if (authority !== "owner" && authority !== "automation") {
    fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
  return { actorId: uuid(row.actor, "BRANCH_COMMERCIAL_INVALID_RESPONSE"), authority };
}

interface ParsedAudit {
  readonly action: "created" | "draft_replaced" | "approved";
  readonly actor: CommercialActor;
  readonly occurredAt: string;
  readonly revision: number;
  readonly detail: Record<string, unknown>;
}

function auditMap(
  values: readonly Record<string, unknown>[],
  foreignKey: "assignment_id" | "configuration_id",
): ReadonlyMap<string, readonly ParsedAudit[]> {
  const result = new Map<string, ParsedAudit[]>();
  for (const row of values) {
    exactKeys(row, ["id", foreignKey, "action", "actor", "authority", "at", "revision", "detail"]);
    revision(row.id, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    if (typeof row.action !== "string" || !ACTIONS.has(row.action) || !isRecord(row.detail)) {
      fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    }
    const id = uuid(row[foreignKey], "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    result.set(id, [...(result.get(id) ?? []), {
      action: row.action as ParsedAudit["action"],
      actor: actor(row),
      occurredAt: timestamp(row.at, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
      revision: revision(row.revision, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
      detail: row.detail,
    }]);
  }
  for (const audits of result.values()) audits.sort((left, right) => left.revision - right.revision);
  return result;
}

function salesItemIds(value: unknown, code: BranchCommercialDataErrorCode): readonly string[] {
  if (!Array.isArray(value)) fail(code);
  const parsed = value.map((id) => uuid(id, code));
  if (parsed.length === 0 || new Set(parsed).size !== parsed.length) fail(code);
  return parsed;
}

function canonicalText(
  value: unknown,
  maximumLength: number,
  code: BranchCommercialDataErrorCode,
): string {
  if (typeof value !== "string" || value.length === 0 || value.length > maximumLength
    || value.trim() !== value) fail(code);
  const forbidden = Array.from(value).some((character) => {
    const point = character.codePointAt(0) ?? 0;
    return point === 127 || (point < 32 && point !== 9 && point !== 10 && point !== 13);
  });
  if (forbidden) fail(code);
  return value;
}

function adjustmentFacts(value: unknown): {
  readonly channelAdjustments: readonly CommercialAdjustment[];
  readonly overheadScenario: OverheadScenario;
} {
  if (!isRecord(value) || !Array.isArray(value.channelAdjustments)
    || !isRecord(value.overheadScenario)) fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  const adjustments = value.channelAdjustments.map((adjustment) => {
    if (!isRecord(adjustment)) fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    exactKeys(adjustment, ["adjustmentId", "label", "kind", "valueText"]);
    if (adjustment.kind !== "fixed_thb" && adjustment.kind !== "percent_of_sales") {
      fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    }
    return {
      adjustmentId: canonicalText(
        adjustment.adjustmentId,
        128,
        "BRANCH_COMMERCIAL_INVALID_RESPONSE",
      ),
      label: canonicalText(adjustment.label, 200, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
      kind: adjustment.kind,
      valueText: canonicalText(adjustment.valueText, 64, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
    } as CommercialAdjustment;
  });
  const overhead = value.overheadScenario;
  if (overhead.kind === "fixed_per_item") {
    exactKeys(overhead, ["kind", "amountThbText"]);
    canonicalText(overhead.amountThbText, 64, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
  } else if (overhead.kind === "percent_of_sales") {
    exactKeys(overhead, ["kind", "percentText"]);
    canonicalText(overhead.percentText, 64, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
  } else if (overhead.kind === "monthly_pool") {
    exactKeys(overhead, ["kind", "poolThbText", "forecastUnitCountText"]);
    canonicalText(overhead.poolThbText, 64, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    canonicalText(overhead.forecastUnitCountText, 64, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
  } else fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  const probe = createBranchCommercialConfiguration({
    configurationId: "00000000-0000-4000-8000-000000000001",
    assignmentId: "00000000-0000-4000-8000-000000000002",
    branchId: "00000000-0000-4000-8000-000000000003",
    channelId: "00000000-0000-4000-8000-000000000004",
    effectiveFrom: "2026-01-01T00:00:00.000Z",
    channelAdjustments: adjustments,
    overheadScenario: overhead as OverheadScenario,
    actor: { actorId: "00000000-0000-4000-8000-000000000005", authority: "automation" },
    occurredAt: "2025-01-01T00:00:00.000Z",
  });
  return {
    channelAdjustments: probe.channelAdjustments,
    overheadScenario: probe.overheadScenario,
  };
}

function replayAssignment(id: string, audits: readonly ParsedAudit[]): BranchMenuAssignment {
  let current: BranchMenuAssignment | null = null;
  for (const audit of audits) {
    exactKeys(audit.detail, ["branch_id", "effective_from", "sales_item_ids", "state"]);
    const detailState = state(audit.detail.state);
    if (current === null) {
      if (audit.action !== "created" || detailState !== "draft" || audit.revision !== 1) {
        fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
      }
      current = createBranchMenuAssignment({
        assignmentId: id,
        branchId: uuid(audit.detail.branch_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        effectiveFrom: timestamp(audit.detail.effective_from, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        salesItemIds: salesItemIds(audit.detail.sales_item_ids, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        actor: audit.actor,
        occurredAt: audit.occurredAt,
      });
    } else if (audit.action === "draft_replaced" && detailState === "draft") {
      current = replaceBranchMenuAssignmentDraft(
        current,
        salesItemIds(audit.detail.sales_item_ids, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        audit.actor,
        audit.occurredAt,
      );
    } else if (audit.action === "approved" && detailState === "approved") {
      current = approveBranchMenuAssignment(current, audit.actor, audit.occurredAt);
    } else fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    if (current.revision !== audit.revision
      || current.branchId !== audit.detail.branch_id
      || current.state !== detailState
      || current.effectiveFrom !== timestamp(
        audit.detail.effective_from,
        "BRANCH_COMMERCIAL_INVALID_RESPONSE",
      )
      || stable([...current.salesItemIds].sort()) !== stable(
        [...salesItemIds(audit.detail.sales_item_ids, "BRANCH_COMMERCIAL_INVALID_RESPONSE")].sort(),
      )) fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
  return current ?? fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
}

function replayConfiguration(id: string, audits: readonly ParsedAudit[]): BranchCommercialConfiguration {
  let current: BranchCommercialConfiguration | null = null;
  for (const audit of audits) {
    exactKeys(audit.detail, [
      "assignment_id", "branch_id", "channel_id", "effective_from",
      "channel_adjustments", "overhead_scenario", "state",
    ]);
    const detailState = state(audit.detail.state);
    const facts = adjustmentFacts({
      channelAdjustments: audit.detail.channel_adjustments,
      overheadScenario: audit.detail.overhead_scenario,
    });
    if (current === null) {
      if (audit.action !== "created" || detailState !== "draft" || audit.revision !== 1) {
        fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
      }
      current = createBranchCommercialConfiguration({
        configurationId: id,
        assignmentId: uuid(audit.detail.assignment_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        branchId: uuid(audit.detail.branch_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        channelId: uuid(audit.detail.channel_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        effectiveFrom: timestamp(audit.detail.effective_from, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        ...facts,
        actor: audit.actor,
        occurredAt: audit.occurredAt,
      });
    } else if (audit.action === "draft_replaced" && detailState === "draft") {
      current = replaceBranchCommercialConfigurationDraft(current, {
        effectiveFrom: timestamp(audit.detail.effective_from, "BRANCH_COMMERCIAL_INVALID_RESPONSE"),
        ...facts,
      }, audit.actor, audit.occurredAt);
    } else if (audit.action === "approved" && detailState === "approved") {
      current = approveBranchCommercialConfiguration(current, audit.actor, audit.occurredAt);
    } else fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    if (current.revision !== audit.revision
      || current.assignmentId !== audit.detail.assignment_id
      || current.branchId !== audit.detail.branch_id
      || current.channelId !== audit.detail.channel_id
      || current.state !== detailState
      || current.effectiveFrom !== timestamp(
        audit.detail.effective_from,
        "BRANCH_COMMERCIAL_INVALID_RESPONSE",
      )
      || stable(current.channelAdjustments) !== stable(facts.channelAdjustments)
      || stable(current.overheadScenario) !== stable(facts.overheadScenario)) {
      fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    }
  }
  return current ?? fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function composeSnapshot(results: readonly (readonly Record<string, unknown>[])[]): ManagedBranchCommercialSnapshot {
  const [assignmentRows, itemRows, assignmentAuditRows, configurationRows, configurationAuditRows] = results;
  const itemsByAssignment = new Map<string, string[]>();
  for (const row of itemRows ?? []) {
    exactKeys(row, ["assignment_id", "sales_item_id"]);
    const assignmentId = uuid(row.assignment_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    const itemId = uuid(row.sales_item_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    itemsByAssignment.set(assignmentId, [...(itemsByAssignment.get(assignmentId) ?? []), itemId]);
  }
  const assignmentAudits = auditMap(assignmentAuditRows ?? [], "assignment_id");
  const assignments = (assignmentRows ?? []).map((row): ManagedBranchMenuAssignment => {
    exactKeys(row, ["id", "branch_id", "effective_from", "state", "revision", "created_at", "updated_at"]);
    const id = uuid(row.id, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    const replayed = replayAssignment(id, assignmentAudits.get(id) ?? []);
    const itemIds = [...(itemsByAssignment.get(id) ?? [])].sort();
    const createdAt = timestamp(row.created_at, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    const updatedAt = timestamp(row.updated_at, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    if (replayed.branchId !== uuid(row.branch_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || replayed.effectiveFrom !== timestamp(row.effective_from, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || replayed.state !== state(row.state)
      || replayed.revision !== revision(row.revision, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || stable([...replayed.salesItemIds].sort()) !== stable(itemIds)
      || replayed.auditTrail[0]?.occurredAt !== createdAt
      || replayed.auditTrail.at(-1)?.occurredAt !== updatedAt) fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    return { ...replayed, salesItemIds: itemIds, createdAt, updatedAt };
  });
  const configurationAudits = auditMap(configurationAuditRows ?? [], "configuration_id");
  const configurations = (configurationRows ?? []).map((row): ManagedBranchCommercialConfiguration => {
    exactKeys(row, [
      "id", "assignment_id", "branch_id", "channel_id", "effective_from",
      "channel_adjustments", "overhead_scenario", "state", "revision", "created_at", "updated_at",
    ]);
    const id = uuid(row.id, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    const replayed = replayConfiguration(id, configurationAudits.get(id) ?? []);
    const createdAt = timestamp(row.created_at, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    const updatedAt = timestamp(row.updated_at, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
    if (replayed.assignmentId !== uuid(row.assignment_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || replayed.branchId !== uuid(row.branch_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || replayed.channelId !== uuid(row.channel_id, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || replayed.effectiveFrom !== timestamp(row.effective_from, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || replayed.state !== state(row.state)
      || replayed.revision !== revision(row.revision, "BRANCH_COMMERCIAL_INVALID_RESPONSE")
      || stable(replayed.channelAdjustments) !== stable(row.channel_adjustments)
      || stable(replayed.overheadScenario) !== stable(row.overhead_scenario)
      || replayed.auditTrail[0]?.occurredAt !== createdAt
      || replayed.auditTrail.at(-1)?.occurredAt !== updatedAt) fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    return { ...replayed, createdAt, updatedAt };
  });
  const assignmentIds = new Set(assignments.map((item) => item.assignmentId));
  if (assignmentIds.size !== assignments.length) fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  if ([...assignmentAudits.keys(), ...itemsByAssignment.keys()].some((id) => !assignmentIds.has(id))) {
    fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
  if (configurations.some((configuration) => !assignmentIds.has(configuration.assignmentId))) {
    fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
  const configurationIds = new Set(configurations.map((item) => item.configurationId));
  if (configurationIds.size !== configurations.length
    || [...configurationAudits.keys()].some((id) => !configurationIds.has(id))) {
    fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
  return structuredClone({ assignments, configurations });
}

const REQUEST_ERRORS: Readonly<Record<string, BranchCommercialDataErrorCode>> = {
  "cookbook_commercial: not owner": "BRANCH_COMMERCIAL_FORBIDDEN",
  "cookbook_commercial: not a member": "BRANCH_COMMERCIAL_FORBIDDEN",
  "cookbook_commercial: branch commercial revision conflict or missing": "BRANCH_COMMERCIAL_REVISION_CONFLICT",
  "cookbook_commercial: branch commercial draft required": "BRANCH_COMMERCIAL_DRAFT_REQUIRED",
  "cookbook_commercial: branch commercial not ready": "BRANCH_COMMERCIAL_NOT_READY",
  "cookbook_commercial: branch commercial invalid input": "BRANCH_COMMERCIAL_INVALID_INPUT",
  "cookbook_commercial: branch commercial audit invariant": "BRANCH_COMMERCIAL_INVALID_RESPONSE",
  "cookbook_commercial: branch commercial immutable field": "BRANCH_COMMERCIAL_INVALID_RESPONSE",
  "cookbook_commercial: branch commercial revision step": "BRANCH_COMMERCIAL_INVALID_RESPONSE",
};

function requestError(error: unknown): never {
  if (!isRecord(error) || error.code !== "P0001" || typeof error.message !== "string") {
    fail("BRANCH_COMMERCIAL_REQUEST_FAILED");
  }
  return fail(REQUEST_ERRORS[error.message] ?? "BRANCH_COMMERCIAL_REQUEST_FAILED");
}

function transition(id: string, expectedRevision: number): Readonly<Record<string, unknown>> {
  return {
    p_id: uuid(id, "BRANCH_COMMERCIAL_INVALID_INPUT"),
    p_expected_revision: revision(expectedRevision, "BRANCH_COMMERCIAL_INVALID_INPUT"),
  };
}

function validConfigurationFacts(command: Extract<BranchCommercialCommand, {
  kind: "create_configuration" | "replace_configuration_draft";
}>): { readonly channelAdjustments: readonly CommercialAdjustment[]; readonly overheadScenario: OverheadScenario } {
  try {
    const facts = adjustmentFacts({
      channelAdjustments: command.channelAdjustments,
      overheadScenario: command.overheadScenario,
    });
    return facts;
  } catch {
    return fail("BRANCH_COMMERCIAL_INVALID_INPUT");
  }
}

function commandRpc(command: BranchCommercialCommand): {
  readonly name: CommercialRpc;
  readonly arguments_: Readonly<Record<string, unknown>>;
} {
  if (command.kind === "create_assignment") return {
    name: "rpc_branch_menu_assignment_create",
    arguments_: {
      p_branch_id: uuid(command.branchId, "BRANCH_COMMERCIAL_INVALID_INPUT"),
      p_effective_from: timestamp(command.effectiveFrom, "BRANCH_COMMERCIAL_INVALID_INPUT"),
      p_sales_item_ids: salesItemIds(command.salesItemIds, "BRANCH_COMMERCIAL_INVALID_INPUT"),
    },
  };
  if (command.kind === "replace_assignment_draft") return {
    name: "rpc_branch_menu_assignment_replace_draft",
    arguments_: {
      ...transition(command.assignmentId, command.expectedRevision),
      p_sales_item_ids: salesItemIds(command.salesItemIds, "BRANCH_COMMERCIAL_INVALID_INPUT"),
    },
  };
  if (command.kind === "approve_assignment") return {
    name: "rpc_branch_menu_assignment_approve",
    arguments_: transition(command.assignmentId, command.expectedRevision),
  };
  if (command.kind === "create_configuration") {
    const facts = validConfigurationFacts(command);
    return { name: "rpc_branch_commercial_configuration_create", arguments_: {
      p_assignment_id: uuid(command.assignmentId, "BRANCH_COMMERCIAL_INVALID_INPUT"),
      p_branch_id: uuid(command.branchId, "BRANCH_COMMERCIAL_INVALID_INPUT"),
      p_channel_id: uuid(command.channelId, "BRANCH_COMMERCIAL_INVALID_INPUT"),
      p_effective_from: timestamp(command.effectiveFrom, "BRANCH_COMMERCIAL_INVALID_INPUT"),
      p_channel_adjustments: facts.channelAdjustments,
      p_overhead_scenario: facts.overheadScenario,
    } };
  }
  if (command.kind === "replace_configuration_draft") {
    const facts = validConfigurationFacts(command);
    return { name: "rpc_branch_commercial_configuration_replace_draft", arguments_: {
      ...transition(command.configurationId, command.expectedRevision),
      p_effective_from: timestamp(command.effectiveFrom, "BRANCH_COMMERCIAL_INVALID_INPUT"),
      p_channel_adjustments: facts.channelAdjustments,
      p_overhead_scenario: facts.overheadScenario,
    } };
  }
  if (command.kind === "approve_configuration") return {
    name: "rpc_branch_commercial_configuration_approve",
    arguments_: transition(command.configurationId, command.expectedRevision),
  };
  return fail("BRANCH_COMMERCIAL_INVALID_INPUT");
}

export class SupabaseBranchCommercialClient implements BranchCommercialGateway {
  private readonly transport: SupabaseCommercialTransport;

  constructor(transport: SupabaseCommercialTransport) {
    this.transport = transport;
  }

  async load(): Promise<ManagedBranchCommercialSnapshot> {
    let results: readonly SupabaseCommercialResult[];
    try {
      results = await Promise.all([
        this.transport.select("branch_menu_assignment", ASSIGNMENT_COLUMNS),
        this.transport.select("branch_menu_assignment_item", ASSIGNMENT_ITEM_COLUMNS),
        this.transport.select("branch_menu_assignment_audit", ASSIGNMENT_AUDIT_COLUMNS),
        this.transport.select("branch_commercial_configuration", CONFIGURATION_COLUMNS),
        this.transport.select("branch_commercial_configuration_audit", CONFIGURATION_AUDIT_COLUMNS),
      ]);
    } catch {
      return fail("BRANCH_COMMERCIAL_NETWORK_ERROR");
    }
    for (const result of results) if (result.error !== null) requestError(result.error);
    try {
      return composeSnapshot(results.map((result) => rows(result.data)));
    } catch (error) {
      if (error instanceof SupabaseBranchCommercialError) throw error;
      return fail("BRANCH_COMMERCIAL_INVALID_RESPONSE");
    }
  }

  async execute(command: BranchCommercialCommand): Promise<string> {
    const rpc = commandRpc(command);
    let result: SupabaseCommercialResult;
    try {
      result = await this.transport.rpc(rpc.name, rpc.arguments_);
    } catch {
      return fail("BRANCH_COMMERCIAL_NETWORK_ERROR");
    }
    if (result.error !== null) requestError(result.error);
    return uuid(result.data, "BRANCH_COMMERCIAL_INVALID_RESPONSE");
  }
}
