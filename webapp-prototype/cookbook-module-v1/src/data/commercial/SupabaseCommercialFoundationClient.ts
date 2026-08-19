import {
  parseCommercialFoundationSnapshot,
  type CommercialFoundationReader,
  type CommercialFoundationSnapshot,
} from "../../domain/sales/commercialFoundation.ts";

export type CommercialFoundationDataErrorCode =
  | "COMMERCIAL_FOUNDATION_INVALID_INPUT"
  | "COMMERCIAL_FOUNDATION_INVALID_RESPONSE"
  | "COMMERCIAL_FOUNDATION_NETWORK_ERROR"
  | "COMMERCIAL_FOUNDATION_REQUEST_FAILED"
  | "COMMERCIAL_FOUNDATION_FORBIDDEN"
  | "COMMERCIAL_FOUNDATION_REVISION_CONFLICT";

export class SupabaseCommercialFoundationError extends Error {
  readonly code: CommercialFoundationDataErrorCode;

  constructor(code: CommercialFoundationDataErrorCode) {
    super(code);
    this.name = "SupabaseCommercialFoundationError";
    this.code = code;
  }
}

export type CommercialTable =
  | "membership"
  | "branch"
  | "channel"
  | "sales_item"
  | "sales_item_audit"
  | "price_set"
  | "price_set_audit"
  | "sales_item_price"
  | "sales_item_price_audit"
  | "branch_menu_assignment"
  | "branch_menu_assignment_item"
  | "branch_menu_assignment_audit"
  | "branch_commercial_configuration"
  | "branch_commercial_configuration_audit"
  | "menu_version"
  | "menu_version_item"
  | "menu_version_audit"
  | "menu_publication";

export type CommercialRpc =
  | "rpc_branch_upsert"
  | "rpc_channel_upsert"
  | "rpc_sales_item_create"
  | "rpc_sales_item_replace_draft"
  | "rpc_sales_item_approve"
  | "rpc_sales_item_reopen"
  | "rpc_sales_item_retire"
  | "rpc_price_set_create"
  | "rpc_price_set_replace_draft"
  | "rpc_price_set_activate"
  | "rpc_price_set_retire"
  | "rpc_sales_item_price_create"
  | "rpc_sales_item_price_replace_draft"
  | "rpc_sales_item_price_set_override"
  | "rpc_sales_item_price_submit_review"
  | "rpc_sales_item_price_withdraw_review"
  | "rpc_sales_item_price_approve"
  | "rpc_sales_item_price_retire"
  | "rpc_branch_menu_assignment_create"
  | "rpc_branch_menu_assignment_replace_draft"
  | "rpc_branch_menu_assignment_approve"
  | "rpc_branch_commercial_configuration_create"
  | "rpc_branch_commercial_configuration_replace_draft"
  | "rpc_branch_commercial_configuration_approve"
  | "rpc_menu_version_create"
  | "rpc_menu_version_replace_draft"
  | "rpc_menu_version_submit_review"
  | "rpc_menu_version_withdraw_review"
  | "rpc_menu_version_approve"
  | "rpc_menu_version_schedule"
  | "rpc_menu_version_publish"
  | "rpc_menu_version_retire";

export interface SupabaseCommercialResult {
  readonly data: unknown;
  readonly error: unknown;
}

export interface SupabaseCommercialTransport {
  select(table: CommercialTable, columns: string): Promise<SupabaseCommercialResult>;
  rpc(functionName: CommercialRpc, arguments_: Readonly<Record<string, unknown>>): Promise<SupabaseCommercialResult>;
}

export interface BranchUpsertInput {
  readonly branchId: string | null;
  readonly branchCode: string;
  readonly displayName: string;
  readonly expectedRevision: number | null;
}

export interface ChannelUpsertInput {
  readonly channelId: string | null;
  readonly channelCode: string;
  readonly displayName: string;
  readonly expectedRevision: number | null;
}

export interface CommercialFoundationGateway extends CommercialFoundationReader {
  upsertBranch(input: BranchUpsertInput): Promise<string>;
  upsertChannel(input: ChannelUpsertInput): Promise<string>;
}

const MEMBERSHIP_COLUMNS = "user_id,role,created_at";
const IDENTITY_COLUMNS = "id,code,name,revision,created_at,updated_at";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const COMMERCIAL_CODE_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9_-]*[A-Za-z0-9])?$/u;
const POSTGRES_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/u;

function dataError(code: CommercialFoundationDataErrorCode): never {
  throw new SupabaseCommercialFoundationError(code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(record: Record<string, unknown>, expectedKeys: readonly string[]): void {
  const actual = Object.keys(record).sort();
  const expected = [...expectedKeys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    dataError("COMMERCIAL_FOUNDATION_INVALID_RESPONSE");
  }
}

function requireRows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) {
    dataError("COMMERCIAL_FOUNDATION_INVALID_RESPONSE");
  }
  return value as readonly Record<string, unknown>[];
}

function normalizePostgresTimestamp(value: unknown): string {
  if (typeof value !== "string" || !POSTGRES_TIMESTAMP_PATTERN.test(value)) {
    dataError("COMMERCIAL_FOUNDATION_INVALID_RESPONSE");
  }
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) {
    dataError("COMMERCIAL_FOUNDATION_INVALID_RESPONSE");
  }
  return timestamp.toISOString();
}

function memberRow(row: Record<string, unknown>) {
  exactKeys(row, ["user_id", "role", "created_at"]);
  return {
    authUserId: row.user_id,
    role: row.role,
    createdAt: normalizePostgresTimestamp(row.created_at),
  };
}

function identityRow(row: Record<string, unknown>, kind: "branch" | "channel") {
  exactKeys(row, ["id", "code", "name", "revision", "created_at", "updated_at"]);
  return {
    [`${kind}Id`]: row.id,
    [`${kind}Code`]: row.code,
    displayName: row.name,
    revision: row.revision,
    createdAt: normalizePostgresTimestamp(row.created_at),
    updatedAt: normalizePostgresTimestamp(row.updated_at),
  };
}

function requestError(error: unknown): never {
  if (isRecord(error) && error.code === "P0001") {
    if (error.message === "cookbook_commercial: not owner") {
      return dataError("COMMERCIAL_FOUNDATION_FORBIDDEN");
    }
    if (
      error.message === "cookbook_commercial: revision conflict or missing branch"
      || error.message === "cookbook_commercial: revision conflict or missing channel"
    ) return dataError("COMMERCIAL_FOUNDATION_REVISION_CONFLICT");
  }
  return dataError("COMMERCIAL_FOUNDATION_REQUEST_FAILED");
}

function validUuid(value: string): boolean {
  return UUID_PATTERN.test(value) && value !== "00000000-0000-0000-0000-000000000000";
}

function containsControlCharacter(value: string): boolean {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1f || codePoint === 0x7f;
  });
}

function assertUpsertInput(input: {
  readonly id: string | null;
  readonly code: string;
  readonly displayName: string;
  readonly expectedRevision: number | null;
}): void {
  const creates = input.id === null;
  if (
    (!creates && !validUuid(input.id))
    || input.code.length > 64
    || !COMMERCIAL_CODE_PATTERN.test(input.code)
    || input.displayName.length === 0
    || input.displayName.length > 160
    || input.displayName.trim() !== input.displayName
    || containsControlCharacter(input.displayName)
    || (creates ? input.expectedRevision !== null : (
      !Number.isSafeInteger(input.expectedRevision) || (input.expectedRevision ?? 0) < 1
    ))
  ) dataError("COMMERCIAL_FOUNDATION_INVALID_INPUT");
}

function parseUuid(value: unknown): string {
  if (typeof value !== "string" || !validUuid(value)) {
    dataError("COMMERCIAL_FOUNDATION_INVALID_RESPONSE");
  }
  return value;
}

export class SupabaseCommercialFoundationClient implements CommercialFoundationGateway {
  private readonly transport: SupabaseCommercialTransport;

  constructor(transport: SupabaseCommercialTransport) {
    this.transport = transport;
  }

  async load(): Promise<CommercialFoundationSnapshot> {
    let membership: SupabaseCommercialResult;
    let branches: SupabaseCommercialResult;
    let channels: SupabaseCommercialResult;
    try {
      [membership, branches, channels] = await Promise.all([
        this.transport.select("membership", MEMBERSHIP_COLUMNS),
        this.transport.select("branch", IDENTITY_COLUMNS),
        this.transport.select("channel", IDENTITY_COLUMNS),
      ]);
    } catch {
      return dataError("COMMERCIAL_FOUNDATION_NETWORK_ERROR");
    }
    if (membership.error !== null) requestError(membership.error);
    if (branches.error !== null) requestError(branches.error);
    if (channels.error !== null) requestError(channels.error);

    try {
      return parseCommercialFoundationSnapshot({
        schemaVersion: "1.0.0",
        members: requireRows(membership.data).map(memberRow),
        branches: requireRows(branches.data).map((row) => identityRow(row, "branch")),
        channels: requireRows(channels.data).map((row) => identityRow(row, "channel")),
      });
    } catch (error) {
      if (error instanceof SupabaseCommercialFoundationError) throw error;
      return dataError("COMMERCIAL_FOUNDATION_INVALID_RESPONSE");
    }
  }

  async upsertBranch(input: BranchUpsertInput): Promise<string> {
    return this.upsert("rpc_branch_upsert", {
      id: input.branchId,
      code: input.branchCode,
      displayName: input.displayName,
      expectedRevision: input.expectedRevision,
    });
  }

  async upsertChannel(input: ChannelUpsertInput): Promise<string> {
    return this.upsert("rpc_channel_upsert", {
      id: input.channelId,
      code: input.channelCode,
      displayName: input.displayName,
      expectedRevision: input.expectedRevision,
    });
  }

  private async upsert(
    functionName: CommercialRpc,
    input: {
      readonly id: string | null;
      readonly code: string;
      readonly displayName: string;
      readonly expectedRevision: number | null;
    },
  ): Promise<string> {
    assertUpsertInput(input);
    let result: SupabaseCommercialResult;
    try {
      result = await this.transport.rpc(functionName, {
        p_id: input.id,
        p_code: input.code,
        p_name: input.displayName,
        p_expected_revision: input.expectedRevision,
      });
    } catch {
      return dataError("COMMERCIAL_FOUNDATION_NETWORK_ERROR");
    }
    if (result.error !== null) requestError(result.error);
    return parseUuid(result.data);
  }
}
