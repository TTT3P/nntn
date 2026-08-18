import {
  parseSalesCatalogSnapshot,
  type SalesItem,
  type SalesItemAuditAction,
  type SalesItemRecipeEvidence,
  type SalesItemState,
} from "../../domain/sales/salesCatalog.ts";
import type {
  CommercialRpc,
  SupabaseCommercialResult,
  SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";

export type SalesCatalogDataErrorCode =
  | "SALES_CATALOG_INVALID_INPUT"
  | "SALES_CATALOG_INVALID_RESPONSE"
  | "SALES_CATALOG_NETWORK_ERROR"
  | "SALES_CATALOG_REQUEST_FAILED"
  | "SALES_CATALOG_FORBIDDEN"
  | "SALES_CATALOG_REVISION_CONFLICT"
  | "SALES_CATALOG_DRAFT_REQUIRED"
  | "SALES_CATALOG_TRANSITION_FORBIDDEN"
  | "SALES_CATALOG_DUPLICATE_CODE"
  | "SALES_CATALOG_NOT_READY";

export class SupabaseSalesCatalogError extends Error {
  readonly code: SalesCatalogDataErrorCode;

  constructor(code: SalesCatalogDataErrorCode) {
    super(code);
    this.name = "SupabaseSalesCatalogError";
    this.code = code;
  }
}

export interface CreateSalesItemInput {
  readonly code: string;
  readonly customerName: string;
  readonly description: string | null;
  readonly recipeMasterRef: string;
  readonly recipeConfigurationRef: string | null;
}

export interface ReplaceSalesItemDraftInput {
  readonly salesItemId: string;
  readonly expectedRevision: number;
  readonly customerName: string;
  readonly description: string | null;
  readonly recipeMasterRef: string;
  readonly recipeConfigurationRef: string | null;
}

export interface ApproveSalesItemInput {
  readonly salesItemId: string;
  readonly expectedRevision: number;
  readonly evidence: SalesItemRecipeEvidence;
}

export interface TransitionSalesItemInput {
  readonly salesItemId: string;
  readonly expectedRevision: number;
}

export interface SalesCatalogGateway {
  load(): Promise<readonly SalesItem[]>;
  create(input: CreateSalesItemInput): Promise<string>;
  replaceDraft(input: ReplaceSalesItemDraftInput): Promise<string>;
  approve(input: ApproveSalesItemInput): Promise<string>;
  reopen(input: TransitionSalesItemInput): Promise<string>;
  retire(input: TransitionSalesItemInput): Promise<string>;
}

const SALES_ITEM_COLUMNS = [
  "id",
  "code",
  "customer_name",
  "description",
  "recipe_master_ref",
  "recipe_configuration_ref",
  "state",
  "revision",
  "created_at",
  "updated_at",
].join(",");
const SALES_ITEM_AUDIT_COLUMNS = [
  "id",
  "sales_item_id",
  "action",
  "actor",
  "at",
  "revision",
  "detail",
].join(",");
const SALES_ITEM_ROW_KEYS = SALES_ITEM_COLUMNS.split(",");
const SALES_ITEM_AUDIT_ROW_KEYS = SALES_ITEM_AUDIT_COLUMNS.split(",");
const DETAIL_KEYS = [
  "customer_name",
  "description",
  "recipe_master_ref",
  "recipe_configuration_ref",
  "state",
] as const;
const EVIDENCE_KEYS = [
  "recipeMasterRef",
  "masterResolved",
  "configurationRequired",
  "recipeConfigurationRef",
  "configurationResolved",
] as const;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const SALES_ITEM_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/u;
const POSTGRES_TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/u;
const SALES_ITEM_STATES = new Set<SalesItemState>(["draft", "approved", "retired"]);
const SALES_ITEM_AUDIT_ACTIONS = new Set<SalesItemAuditAction>([
  "created",
  "draft_replaced",
  "approved",
  "reopened",
  "retired",
]);

function dataError(code: SalesCatalogDataErrorCode): never {
  throw new SupabaseSalesCatalogError(code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(
  record: Record<string, unknown>,
  expectedKeys: readonly string[],
  errorCode: SalesCatalogDataErrorCode = "SALES_CATALOG_INVALID_RESPONSE",
): void {
  const actual = Object.keys(record).sort();
  const expected = [...expectedKeys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    dataError(errorCode);
  }
}

function requireRows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) {
    dataError("SALES_CATALOG_INVALID_RESPONSE");
  }
  return value as readonly Record<string, unknown>[];
}

function validUuid(value: string): boolean {
  return UUID_PATTERN.test(value) && value !== "00000000-0000-0000-0000-000000000000";
}

function parseUuid(value: unknown, errorCode: SalesCatalogDataErrorCode): string {
  if (typeof value !== "string" || !validUuid(value)) dataError(errorCode);
  return value;
}

function positiveInteger(value: unknown, errorCode: SalesCatalogDataErrorCode): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) dataError(errorCode);
  return value;
}

function containsForbiddenControlCharacter(value: string): boolean {
  return Array.from(value).some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint === 127
      || (codePoint < 32 && codePoint !== 9 && codePoint !== 10 && codePoint !== 13);
  });
}

function canonicalText(
  value: unknown,
  maximumLength: number,
  nullable: boolean,
  errorCode: SalesCatalogDataErrorCode,
): string | null {
  if (value === null && nullable) return null;
  if (typeof value !== "string") dataError(errorCode);
  const canonical = value.trim();
  if (
    canonical === ""
    || canonical.length > maximumLength
    || containsForbiddenControlCharacter(canonical)
    || (errorCode === "SALES_CATALOG_INVALID_RESPONSE" && canonical !== value)
  ) {
    dataError(errorCode);
  }
  return canonical;
}

function canonicalCode(value: unknown, errorCode: SalesCatalogDataErrorCode): string {
  const code = canonicalText(value, 64, false, errorCode);
  if (code === null || !SALES_ITEM_CODE_PATTERN.test(code)) dataError(errorCode);
  return code;
}

function normalizePostgresMillisecondTimestamp(value: unknown): string {
  if (typeof value !== "string") dataError("SALES_CATALOG_INVALID_RESPONSE");
  const match = POSTGRES_TIMESTAMP_PATTERN.exec(value);
  const fractional = match?.[2] ?? "";
  if (match === null || fractional.slice(3).replaceAll("0", "") !== "") {
    dataError("SALES_CATALOG_INVALID_RESPONSE");
  }
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) dataError("SALES_CATALOG_INVALID_RESPONSE");
  return timestamp.toISOString();
}

function parseSalesItemState(value: unknown): SalesItemState {
  if (typeof value !== "string" || !SALES_ITEM_STATES.has(value as SalesItemState)) {
    dataError("SALES_CATALOG_INVALID_RESPONSE");
  }
  return value as SalesItemState;
}

function parseAuditAction(value: unknown): SalesItemAuditAction {
  if (typeof value !== "string" || !SALES_ITEM_AUDIT_ACTIONS.has(value as SalesItemAuditAction)) {
    dataError("SALES_CATALOG_INVALID_RESPONSE");
  }
  return value as SalesItemAuditAction;
}

function parseEvidence(value: unknown, errorCode: SalesCatalogDataErrorCode): SalesItemRecipeEvidence {
  if (!isRecord(value)) dataError(errorCode);
  exactKeys(value, EVIDENCE_KEYS, errorCode);
  if (
    typeof value.masterResolved !== "boolean"
    || typeof value.configurationRequired !== "boolean"
    || typeof value.configurationResolved !== "boolean"
  ) dataError(errorCode);
  return {
    recipeMasterRef: canonicalText(value.recipeMasterRef, 128, false, errorCode) as string,
    masterResolved: value.masterResolved,
    configurationRequired: value.configurationRequired,
    recipeConfigurationRef: canonicalText(value.recipeConfigurationRef, 128, true, errorCode),
    configurationResolved: value.configurationResolved,
  };
}

interface ParsedAuditDetail {
  readonly customerName: string;
  readonly description: string | null;
  readonly recipeMasterRef: string;
  readonly recipeConfigurationRef: string | null;
  readonly state: SalesItemState;
}

function parseAuditDetail(
  value: unknown,
  action: SalesItemAuditAction,
): ParsedAuditDetail {
  if (!isRecord(value)) dataError("SALES_CATALOG_INVALID_RESPONSE");
  const expectedKeys = action === "approved" ? [...DETAIL_KEYS, "evidence"] : DETAIL_KEYS;
  exactKeys(value, expectedKeys);
  if (action === "approved") parseEvidence(value.evidence, "SALES_CATALOG_INVALID_RESPONSE");
  return {
    customerName: canonicalText(value.customer_name, 200, false, "SALES_CATALOG_INVALID_RESPONSE") as string,
    description: canonicalText(value.description, 1_000, true, "SALES_CATALOG_INVALID_RESPONSE"),
    recipeMasterRef: canonicalText(value.recipe_master_ref, 128, false, "SALES_CATALOG_INVALID_RESPONSE") as string,
    recipeConfigurationRef: canonicalText(
      value.recipe_configuration_ref,
      128,
      true,
      "SALES_CATALOG_INVALID_RESPONSE",
    ),
    state: parseSalesItemState(value.state),
  };
}

interface ParsedAuditRow {
  readonly salesItemId: string;
  readonly action: SalesItemAuditAction;
  readonly actorId: string;
  readonly occurredAt: string;
  readonly revision: number;
  readonly detail: ParsedAuditDetail;
}

function parseAuditRow(row: Record<string, unknown>): ParsedAuditRow {
  exactKeys(row, SALES_ITEM_AUDIT_ROW_KEYS);
  positiveInteger(row.id, "SALES_CATALOG_INVALID_RESPONSE");
  const action = parseAuditAction(row.action);
  return {
    salesItemId: parseUuid(row.sales_item_id, "SALES_CATALOG_INVALID_RESPONSE"),
    action,
    actorId: parseUuid(row.actor, "SALES_CATALOG_INVALID_RESPONSE"),
    occurredAt: normalizePostgresMillisecondTimestamp(row.at),
    revision: positiveInteger(row.revision, "SALES_CATALOG_INVALID_RESPONSE"),
    detail: parseAuditDetail(row.detail, action),
  };
}

interface ParsedItemRow {
  readonly item: Omit<SalesItem, "auditTrail">;
}

function parseItemRow(row: Record<string, unknown>): ParsedItemRow {
  exactKeys(row, SALES_ITEM_ROW_KEYS);
  const updatedAt = normalizePostgresMillisecondTimestamp(row.updated_at);
  return {
    item: {
      salesItemId: parseUuid(row.id, "SALES_CATALOG_INVALID_RESPONSE"),
      code: canonicalCode(row.code, "SALES_CATALOG_INVALID_RESPONSE"),
      customerName: canonicalText(row.customer_name, 200, false, "SALES_CATALOG_INVALID_RESPONSE") as string,
      description: canonicalText(row.description, 1_000, true, "SALES_CATALOG_INVALID_RESPONSE"),
      recipeMasterRef: canonicalText(row.recipe_master_ref, 128, false, "SALES_CATALOG_INVALID_RESPONSE") as string,
      recipeConfigurationRef: canonicalText(
        row.recipe_configuration_ref,
        128,
        true,
        "SALES_CATALOG_INVALID_RESPONSE",
      ),
      state: parseSalesItemState(row.state),
      revision: positiveInteger(row.revision, "SALES_CATALOG_INVALID_RESPONSE"),
      createdAt: normalizePostgresMillisecondTimestamp(row.created_at),
      updatedAt,
    },
  };
}

function assertLatestAuditMatchesItem(item: Omit<SalesItem, "auditTrail">, row: ParsedAuditRow): void {
  const detail = row.detail;
  if (
    row.revision !== item.revision
    || row.occurredAt !== item.updatedAt
    || detail.customerName !== item.customerName
    || detail.description !== item.description
    || detail.recipeMasterRef !== item.recipeMasterRef
    || detail.recipeConfigurationRef !== item.recipeConfigurationRef
    || detail.state !== item.state
  ) dataError("SALES_CATALOG_INVALID_RESPONSE");
}

function composeSnapshot(
  itemRows: readonly Record<string, unknown>[],
  auditRows: readonly Record<string, unknown>[],
): readonly SalesItem[] {
  const auditsByItem = new Map<string, ParsedAuditRow[]>();
  for (const row of auditRows.map(parseAuditRow)) {
    const rows = auditsByItem.get(row.salesItemId) ?? [];
    rows.push(row);
    auditsByItem.set(row.salesItemId, rows);
  }
  const items = itemRows.map((row) => {
    const { item } = parseItemRow(row);
    const auditRowsForItem = (auditsByItem.get(item.salesItemId) ?? [])
      .toSorted((left, right) => left.revision - right.revision);
    const latest = auditRowsForItem.at(-1);
    if (latest === undefined) dataError("SALES_CATALOG_INVALID_RESPONSE");
    assertLatestAuditMatchesItem(item, latest);
    return {
      ...item,
      auditTrail: auditRowsForItem.map(({ action, actorId, occurredAt, revision }) => ({
        action,
        actorId,
        occurredAt,
        revision,
      })),
    };
  });
  const knownIds = new Set(items.map((item) => item.salesItemId));
  if ([...auditsByItem.keys()].some((id) => !knownIds.has(id))) {
    dataError("SALES_CATALOG_INVALID_RESPONSE");
  }
  return parseSalesCatalogSnapshot(items);
}

function requestError(error: unknown): never {
  if (!isRecord(error) || error.code !== "P0001" || typeof error.message !== "string") {
    dataError("SALES_CATALOG_REQUEST_FAILED");
  }
  const mapped = REQUEST_ERROR_CODES[error.message];
  return dataError(mapped ?? "SALES_CATALOG_REQUEST_FAILED");
}

const REQUEST_ERROR_CODES: Readonly<Record<string, SalesCatalogDataErrorCode>> = {
  "cookbook_commercial: not owner": "SALES_CATALOG_FORBIDDEN",
  "cookbook_commercial: not a member": "SALES_CATALOG_FORBIDDEN",
  "cookbook_commercial: sales item revision conflict or missing": "SALES_CATALOG_REVISION_CONFLICT",
  "cookbook_commercial: sales item draft required": "SALES_CATALOG_DRAFT_REQUIRED",
  "cookbook_commercial: sales item transition forbidden": "SALES_CATALOG_TRANSITION_FORBIDDEN",
  "cookbook_commercial: sales item code exists": "SALES_CATALOG_DUPLICATE_CODE",
  "cookbook_commercial: sales item evidence invalid": "SALES_CATALOG_NOT_READY",
  "cookbook_commercial: sales item evidence mismatch": "SALES_CATALOG_NOT_READY",
  "cookbook_commercial: sales item invalid input": "SALES_CATALOG_INVALID_INPUT",
  "cookbook_commercial: sales item immutable field": "SALES_CATALOG_INVALID_RESPONSE",
  "cookbook_commercial: sales item revision step": "SALES_CATALOG_INVALID_RESPONSE",
  "cookbook_commercial: sales item audit invariant": "SALES_CATALOG_INVALID_RESPONSE",
};

type SalesItemWritableContent = Omit<CreateSalesItemInput, "code">;

function canonicalWritableContent(input: SalesItemWritableContent): SalesItemWritableContent {
  return {
    customerName: canonicalText(input.customerName, 200, false, "SALES_CATALOG_INVALID_INPUT") as string,
    description: canonicalText(input.description, 1_000, true, "SALES_CATALOG_INVALID_INPUT"),
    recipeMasterRef: canonicalText(input.recipeMasterRef, 128, false, "SALES_CATALOG_INVALID_INPUT") as string,
    recipeConfigurationRef: canonicalText(
      input.recipeConfigurationRef,
      128,
      true,
      "SALES_CATALOG_INVALID_INPUT",
    ),
  };
}

function assertTransitionInput(input: TransitionSalesItemInput): void {
  parseUuid(input.salesItemId, "SALES_CATALOG_INVALID_INPUT");
  positiveInteger(input.expectedRevision, "SALES_CATALOG_INVALID_INPUT");
}

export class SupabaseSalesCatalogClient implements SalesCatalogGateway {
  private readonly transport: SupabaseCommercialTransport;

  constructor(transport: SupabaseCommercialTransport) {
    this.transport = transport;
  }

  async load(): Promise<readonly SalesItem[]> {
    let itemResult: SupabaseCommercialResult;
    let auditResult: SupabaseCommercialResult;
    try {
      [itemResult, auditResult] = await Promise.all([
        this.transport.select("sales_item", SALES_ITEM_COLUMNS),
        this.transport.select("sales_item_audit", SALES_ITEM_AUDIT_COLUMNS),
      ]);
    } catch {
      return dataError("SALES_CATALOG_NETWORK_ERROR");
    }
    if (itemResult.error !== null) requestError(itemResult.error);
    if (auditResult.error !== null) requestError(auditResult.error);
    try {
      return composeSnapshot(requireRows(itemResult.data), requireRows(auditResult.data));
    } catch (error) {
      if (error instanceof SupabaseSalesCatalogError) throw error;
      return dataError("SALES_CATALOG_INVALID_RESPONSE");
    }
  }

  async create(input: CreateSalesItemInput): Promise<string> {
    const content = canonicalWritableContent(input);
    return this.mutate("rpc_sales_item_create", {
      p_code: canonicalCode(input.code, "SALES_CATALOG_INVALID_INPUT"),
      p_customer_name: content.customerName,
      p_description: content.description,
      p_recipe_master_ref: content.recipeMasterRef,
      p_recipe_configuration_ref: content.recipeConfigurationRef,
    });
  }

  async replaceDraft(input: ReplaceSalesItemDraftInput): Promise<string> {
    assertTransitionInput(input);
    const content = canonicalWritableContent(input);
    return this.mutate("rpc_sales_item_replace_draft", {
      p_id: input.salesItemId,
      p_expected_revision: input.expectedRevision,
      p_customer_name: content.customerName,
      p_description: content.description,
      p_recipe_master_ref: content.recipeMasterRef,
      p_recipe_configuration_ref: content.recipeConfigurationRef,
    });
  }

  async approve(input: ApproveSalesItemInput): Promise<string> {
    assertTransitionInput(input);
    const evidence = parseEvidence(input.evidence, "SALES_CATALOG_INVALID_INPUT");
    return this.mutate("rpc_sales_item_approve", {
      p_id: input.salesItemId,
      p_expected_revision: input.expectedRevision,
      p_evidence: evidence,
    });
  }

  async reopen(input: TransitionSalesItemInput): Promise<string> {
    return this.transition("rpc_sales_item_reopen", input);
  }

  async retire(input: TransitionSalesItemInput): Promise<string> {
    return this.transition("rpc_sales_item_retire", input);
  }

  private async transition(functionName: CommercialRpc, input: TransitionSalesItemInput): Promise<string> {
    assertTransitionInput(input);
    return this.mutate(functionName, {
      p_id: input.salesItemId,
      p_expected_revision: input.expectedRevision,
    });
  }

  private async mutate(
    functionName: CommercialRpc,
    arguments_: Readonly<Record<string, unknown>>,
  ): Promise<string> {
    let result: SupabaseCommercialResult;
    try {
      result = await this.transport.rpc(functionName, arguments_);
    } catch {
      return dataError("SALES_CATALOG_NETWORK_ERROR");
    }
    if (result.error !== null) requestError(result.error);
    return parseUuid(result.data, "SALES_CATALOG_INVALID_RESPONSE");
  }
}
