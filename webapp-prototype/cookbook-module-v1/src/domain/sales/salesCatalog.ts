export type SalesItemState = "draft" | "approved" | "retired";
export type SalesAuthority = "owner" | "automation";

export interface SalesActor {
  readonly actorId: string;
  readonly authority: SalesAuthority;
}

export type SalesItemAuditAction =
  | "created"
  | "draft_replaced"
  | "approved"
  | "reopened"
  | "retired";

export interface SalesItemAuditEvent {
  readonly action: SalesItemAuditAction;
  readonly actorId: string;
  readonly occurredAt: string;
  readonly revision: number;
}

export interface SalesItem {
  readonly salesItemId: string;
  readonly code: string;
  readonly customerName: string;
  readonly description: string | null;
  readonly recipeMasterRef: string;
  readonly recipeConfigurationRef: string | null;
  readonly state: SalesItemState;
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly auditTrail: readonly SalesItemAuditEvent[];
}

export interface SalesItemRecipeEvidence {
  readonly recipeMasterRef: string;
  readonly masterResolved: boolean;
  readonly configurationRequired: boolean;
  readonly recipeConfigurationRef: string | null;
  readonly configurationResolved: boolean;
}

export type SalesItemApprovalIssue =
  | "RECIPE_MASTER_REFERENCE_MISMATCH"
  | "RECIPE_MASTER_UNRESOLVED"
  | "RECIPE_CONFIGURATION_REQUIRED"
  | "RECIPE_CONFIGURATION_REFERENCE_MISMATCH"
  | "RECIPE_CONFIGURATION_UNRESOLVED";

export interface SalesItemApprovalReadiness {
  readonly ready: boolean;
  readonly issues: readonly SalesItemApprovalIssue[];
}

export type SalesCatalogErrorCode =
  | "SALES_CATALOG_INVALID_INPUT"
  | "SALES_CATALOG_INVALID_TIMESTAMP"
  | "SALES_CATALOG_INVALID_SNAPSHOT"
  | "SALES_CATALOG_DUPLICATE_ID"
  | "SALES_CATALOG_DUPLICATE_CODE"
  | "SALES_CATALOG_DRAFT_REQUIRED"
  | "SALES_CATALOG_APPROVAL_FORBIDDEN"
  | "SALES_CATALOG_TRANSITION_FORBIDDEN"
  | "SALES_CATALOG_NOT_READY_FOR_APPROVAL";

export class SalesCatalogError extends Error {
  readonly code: SalesCatalogErrorCode;

  constructor(code: SalesCatalogErrorCode) {
    super(code);
    this.name = "SalesCatalogError";
    this.code = code;
  }
}

export interface SalesItemContent {
  readonly customerName: string;
  readonly description: string | null;
  readonly recipeMasterRef: string;
  readonly recipeConfigurationRef: string | null;
}

const ITEM_KEYS = [
  "salesItemId",
  "code",
  "customerName",
  "description",
  "recipeMasterRef",
  "recipeConfigurationRef",
  "state",
  "revision",
  "createdAt",
  "updatedAt",
  "auditTrail",
] as const;
const AUDIT_KEYS = ["action", "actorId", "occurredAt", "revision"] as const;
const ITEM_STATES = new Set<SalesItemState>(["draft", "approved", "retired"]);
const AUDIT_ACTIONS = new Set<SalesItemAuditAction>([
  "created",
  "draft_replaced",
  "approved",
  "reopened",
  "retired",
]);

function fail(code: SalesCatalogErrorCode): never {
  throw new SalesCatalogError(code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length
    && actual.every((key, index) => key === expected[index]);
}

function canonicalTimestamp(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)) {
    fail("SALES_CATALOG_INVALID_TIMESTAMP");
  }
  try {
    if (new Date(value).toISOString() !== value) fail("SALES_CATALOG_INVALID_TIMESTAMP");
  } catch {
    fail("SALES_CATALOG_INVALID_TIMESTAMP");
  }
  return value;
}

function containsForbiddenControlCharacter(value: string): boolean {
  return Array.from(value).some((character) => {
    const codePoint = character.codePointAt(0)!;
    return codePoint === 127
      || (codePoint < 32 && codePoint !== 9 && codePoint !== 10 && codePoint !== 13);
  });
}

function requiredText(value: unknown, maximumLength: number): string {
  if (typeof value !== "string") fail("SALES_CATALOG_INVALID_INPUT");
  const normalized = value.trim();
  if (normalized === "" || normalized.length > maximumLength || containsForbiddenControlCharacter(normalized)) {
    fail("SALES_CATALOG_INVALID_INPUT");
  }
  return normalized;
}

function optionalText(value: unknown, maximumLength: number): string | null {
  if (value === null) return null;
  return requiredText(value, maximumLength);
}

function positiveInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    fail("SALES_CATALOG_INVALID_SNAPSHOT");
  }
  return value;
}

function validatedActor(actor: SalesActor): SalesActor {
  const actorId = requiredText(actor.actorId, 128);
  if (actor.authority !== "owner" && actor.authority !== "automation") {
    fail("SALES_CATALOG_INVALID_INPUT");
  }
  return { actorId, authority: actor.authority };
}

function validatedCode(value: unknown): string {
  const code = requiredText(value, 64);
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(code)) fail("SALES_CATALOG_INVALID_INPUT");
  return code;
}

function validatedContent(content: SalesItemContent): SalesItemContent {
  return {
    customerName: requiredText(content.customerName, 200),
    description: optionalText(content.description, 1_000),
    recipeMasterRef: requiredText(content.recipeMasterRef, 128),
    recipeConfigurationRef: optionalText(content.recipeConfigurationRef, 128),
  };
}

function validatedTransition(
  item: SalesItem,
  actor: SalesActor,
  occurredAt: string,
): { readonly actor: SalesActor; readonly occurredAt: string } {
  const validated = validatedActor(actor);
  const timestamp = canonicalTimestamp(occurredAt);
  if (timestamp <= item.updatedAt) fail("SALES_CATALOG_INVALID_TIMESTAMP");
  return { actor: validated, occurredAt: timestamp };
}

function nextAuditEvent(
  item: SalesItem,
  action: Exclude<SalesItemAuditAction, "created">,
  actor: SalesActor,
  occurredAt: string,
): SalesItemAuditEvent {
  return {
    action,
    actorId: actor.actorId,
    occurredAt,
    revision: item.revision + 1,
  };
}

function transitionedItem(
  item: SalesItem,
  state: SalesItemState,
  action: Exclude<SalesItemAuditAction, "created" | "draft_replaced">,
  actor: SalesActor,
  occurredAt: string,
): SalesItem {
  const transition = validatedTransition(item, actor, occurredAt);
  const revision = item.revision + 1;
  return {
    ...structuredClone(item),
    state,
    revision,
    updatedAt: transition.occurredAt,
    auditTrail: [
      ...structuredClone(item.auditTrail),
      nextAuditEvent(item, action, transition.actor, transition.occurredAt),
    ],
  };
}

export function createSalesItem(input: {
  readonly salesItemId: string;
  readonly code: string;
  readonly customerName: string;
  readonly description: string | null;
  readonly recipeMasterRef: string;
  readonly recipeConfigurationRef: string | null;
  readonly actor: SalesActor;
  readonly occurredAt: string;
}): SalesItem {
  const actor = validatedActor(input.actor);
  const occurredAt = canonicalTimestamp(input.occurredAt);
  const content = validatedContent(input);
  return {
    salesItemId: requiredText(input.salesItemId, 128),
    code: validatedCode(input.code),
    ...content,
    state: "draft",
    revision: 1,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    auditTrail: [{ action: "created", actorId: actor.actorId, occurredAt, revision: 1 }],
  };
}

export function replaceSalesItemDraft(
  item: SalesItem,
  content: SalesItemContent,
  actor: SalesActor,
  occurredAt: string,
): SalesItem {
  if (item.state !== "draft") fail("SALES_CATALOG_DRAFT_REQUIRED");
  const transition = validatedTransition(item, actor, occurredAt);
  const revision = item.revision + 1;
  return {
    ...structuredClone(item),
    ...validatedContent(content),
    revision,
    updatedAt: transition.occurredAt,
    auditTrail: [
      ...structuredClone(item.auditTrail),
      nextAuditEvent(item, "draft_replaced", transition.actor, transition.occurredAt),
    ],
  };
}

export function evaluateSalesItemApprovalReadiness(
  item: SalesItem,
  evidence: SalesItemRecipeEvidence,
): SalesItemApprovalReadiness {
  const issues: SalesItemApprovalIssue[] = [];
  if (evidence.recipeMasterRef !== item.recipeMasterRef) {
    issues.push("RECIPE_MASTER_REFERENCE_MISMATCH");
  } else if (!evidence.masterResolved) {
    issues.push("RECIPE_MASTER_UNRESOLVED");
  }

  if (evidence.configurationRequired) {
    if (item.recipeConfigurationRef === null) {
      issues.push("RECIPE_CONFIGURATION_REQUIRED");
    } else if (evidence.recipeConfigurationRef !== item.recipeConfigurationRef) {
      issues.push("RECIPE_CONFIGURATION_REFERENCE_MISMATCH");
    } else if (!evidence.configurationResolved) {
      issues.push("RECIPE_CONFIGURATION_UNRESOLVED");
    }
  } else if (item.recipeConfigurationRef !== null || evidence.recipeConfigurationRef !== null) {
    issues.push("RECIPE_CONFIGURATION_REFERENCE_MISMATCH");
  }

  return { ready: issues.length === 0, issues };
}

export function approveSalesItem(
  item: SalesItem,
  evidence: SalesItemRecipeEvidence,
  actor: SalesActor,
  occurredAt: string,
): SalesItem {
  if (item.state !== "draft") fail("SALES_CATALOG_DRAFT_REQUIRED");
  if (actor.authority !== "owner") fail("SALES_CATALOG_APPROVAL_FORBIDDEN");
  if (!evaluateSalesItemApprovalReadiness(item, evidence).ready) {
    fail("SALES_CATALOG_NOT_READY_FOR_APPROVAL");
  }
  return transitionedItem(item, "approved", "approved", actor, occurredAt);
}

export function reopenSalesItemDraft(
  item: SalesItem,
  actor: SalesActor,
  occurredAt: string,
): SalesItem {
  if (actor.authority !== "owner" || (item.state !== "approved" && item.state !== "retired")) {
    fail("SALES_CATALOG_TRANSITION_FORBIDDEN");
  }
  return transitionedItem(item, "draft", "reopened", actor, occurredAt);
}

export function retireSalesItem(
  item: SalesItem,
  actor: SalesActor,
  occurredAt: string,
): SalesItem {
  if (actor.authority !== "owner" || (item.state !== "draft" && item.state !== "approved")) {
    fail("SALES_CATALOG_TRANSITION_FORBIDDEN");
  }
  return transitionedItem(item, "retired", "retired", actor, occurredAt);
}

function parsedAuditTrail(value: unknown): readonly SalesItemAuditEvent[] {
  if (!Array.isArray(value) || value.length === 0) fail("SALES_CATALOG_INVALID_SNAPSHOT");
  return value.map((candidate) => {
    if (!isRecord(candidate) || !hasExactKeys(candidate, AUDIT_KEYS)) {
      fail("SALES_CATALOG_INVALID_SNAPSHOT");
    }
    if (typeof candidate.action !== "string" || !AUDIT_ACTIONS.has(candidate.action as SalesItemAuditAction)) {
      fail("SALES_CATALOG_INVALID_SNAPSHOT");
    }
    return {
      action: candidate.action as SalesItemAuditAction,
      actorId: requiredText(candidate.actorId, 128),
      occurredAt: canonicalTimestamp(candidate.occurredAt),
      revision: positiveInteger(candidate.revision),
    };
  });
}

function expectedStateAfterAction(
  currentState: SalesItemState | null,
  action: SalesItemAuditAction,
): SalesItemState {
  if (currentState === null && action === "created") return "draft";
  if (currentState === "draft" && action === "draft_replaced") return "draft";
  if (currentState === "draft" && action === "approved") return "approved";
  if ((currentState === "approved" || currentState === "retired") && action === "reopened") {
    return "draft";
  }
  if ((currentState === "draft" || currentState === "approved") && action === "retired") {
    return "retired";
  }
  fail("SALES_CATALOG_INVALID_SNAPSHOT");
}

function assertAuditLifecycle(item: SalesItem): void {
  let state: SalesItemState | null = null;
  let previousTimestamp: string | null = null;
  item.auditTrail.forEach((event, index) => {
    const expectedRevision = index + 1;
    if (event.revision !== expectedRevision) fail("SALES_CATALOG_INVALID_SNAPSHOT");
    if (previousTimestamp !== null && event.occurredAt <= previousTimestamp) {
      fail("SALES_CATALOG_INVALID_SNAPSHOT");
    }
    state = expectedStateAfterAction(state, event.action);
    previousTimestamp = event.occurredAt;
  });
  if (
    state !== item.state
    || item.revision !== item.auditTrail.length
    || item.createdAt !== item.auditTrail[0]?.occurredAt
    || item.updatedAt !== item.auditTrail.at(-1)?.occurredAt
  ) {
    fail("SALES_CATALOG_INVALID_SNAPSHOT");
  }
}

function parsedSalesItem(value: unknown): SalesItem {
  if (!isRecord(value) || !hasExactKeys(value, ITEM_KEYS)) fail("SALES_CATALOG_INVALID_SNAPSHOT");
  if (typeof value.state !== "string" || !ITEM_STATES.has(value.state as SalesItemState)) {
    fail("SALES_CATALOG_INVALID_SNAPSHOT");
  }
  const item: SalesItem = {
    salesItemId: requiredText(value.salesItemId, 128),
    code: validatedCode(value.code),
    customerName: requiredText(value.customerName, 200),
    description: optionalText(value.description, 1_000),
    recipeMasterRef: requiredText(value.recipeMasterRef, 128),
    recipeConfigurationRef: optionalText(value.recipeConfigurationRef, 128),
    state: value.state as SalesItemState,
    revision: positiveInteger(value.revision),
    createdAt: canonicalTimestamp(value.createdAt),
    updatedAt: canonicalTimestamp(value.updatedAt),
    auditTrail: parsedAuditTrail(value.auditTrail),
  };
  assertAuditLifecycle(item);
  return item;
}

export function parseSalesCatalogSnapshot(value: unknown): readonly SalesItem[] {
  if (!Array.isArray(value)) fail("SALES_CATALOG_INVALID_SNAPSHOT");
  const items = value.map(parsedSalesItem);
  const ids = new Set<string>();
  const codes = new Set<string>();
  for (const item of items) {
    if (ids.has(item.salesItemId)) fail("SALES_CATALOG_DUPLICATE_ID");
    if (codes.has(item.code)) fail("SALES_CATALOG_DUPLICATE_CODE");
    ids.add(item.salesItemId);
    codes.add(item.code);
  }
  return structuredClone(items);
}
