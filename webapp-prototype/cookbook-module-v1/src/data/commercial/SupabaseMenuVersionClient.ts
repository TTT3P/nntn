import {
  approveMenuVersion,
  createMenuVersionDraft,
  publishMenuVersion,
  replaceMenuVersionDraftContent,
  retireMenuVersion,
  scheduleMenuVersion,
  submitMenuVersionForReview,
  withdrawMenuVersionReview,
  type MenuItemPublicationReadiness,
  type MenuVersion,
  type MenuVersionAuditAction,
  type MenuVersionItem,
  type MenuVersionState,
  type PublishedMenuSnapshot,
} from "../../domain/menuProduction/menuVersion.ts";
import type {
  CommercialRpc,
  SupabaseCommercialResult,
  SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";

export type MenuVersionDataErrorCode =
  | "MENU_VERSION_INVALID_INPUT"
  | "MENU_VERSION_INVALID_RESPONSE"
  | "MENU_VERSION_NETWORK_ERROR"
  | "MENU_VERSION_REQUEST_FAILED"
  | "MENU_VERSION_FORBIDDEN"
  | "MENU_VERSION_REVISION_CONFLICT"
  | "MENU_VERSION_DRAFT_REQUIRED"
  | "MENU_VERSION_TRANSITION_FORBIDDEN"
  | "MENU_VERSION_NOT_READY"
  | "MENU_VERSION_EFFECTIVE_AT_INVALID";

export class SupabaseMenuVersionError extends Error {
  readonly code: MenuVersionDataErrorCode;

  constructor(code: MenuVersionDataErrorCode) {
    super(code);
    this.name = "SupabaseMenuVersionError";
    this.code = code;
  }
}

export interface ManagedMenuVersion extends MenuVersion {
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ManagedMenuVersionSnapshot {
  readonly versions: readonly ManagedMenuVersion[];
  readonly publications: readonly PublishedMenuSnapshot[];
}

export type MenuVersionCommand =
  | {
    readonly kind: "create";
    readonly title: string;
    readonly layoutTemplateId: string;
    readonly items: readonly MenuVersionItem[];
  }
  | {
    readonly kind: "replace_draft";
    readonly menuVersionId: string;
    readonly expectedRevision: number;
    readonly title: string;
    readonly layoutTemplateId: string;
    readonly items: readonly MenuVersionItem[];
  }
  | {
    readonly kind: "submit_review" | "withdraw_review" | "approve" | "publish" | "retire";
    readonly menuVersionId: string;
    readonly expectedRevision: number;
  }
  | {
    readonly kind: "schedule";
    readonly menuVersionId: string;
    readonly expectedRevision: number;
    readonly effectiveAt: string;
  };

export interface MenuVersionGateway {
  load(): Promise<ManagedMenuVersionSnapshot>;
  execute(command: MenuVersionCommand): Promise<string>;
}

const VERSION_COLUMNS = [
  "id", "version_number", "state", "title", "layout_template_id", "effective_at",
  "published_at", "retired_at", "revision", "created_at", "updated_at",
].join(",");
const ITEM_COLUMNS = [
  "menu_version_id", "sales_item_id", "recipe_revision_ref", "price_set_id",
  "sales_item_price_id", "category_id", "display_order", "customer_name",
  "customer_description", "image_asset_ref", "customer_price_text", "readiness",
].join(",");
const AUDIT_COLUMNS = "id,menu_version_id,action,actor,authority,at,revision,detail";
const PUBLICATION_COLUMNS = "menu_version_id,snapshot,published_at";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/u;
const PRICE_TEXT_PATTERN = /^(0|[1-9]\d*)(?:\.\d{1,2})?$/u;
const VERSION_STATES = new Set<MenuVersionState>([
  "draft", "review", "approved", "scheduled", "published", "retired",
]);
const ACTIONS = new Set<MenuVersionAuditAction>([
  "created", "draft_content_replaced", "submitted_for_review", "review_withdrawn", "approved", "scheduled",
  "published", "retired",
]);
const OWNER_ACTIONS = new Set<MenuVersionAuditAction>(["approved", "scheduled", "published", "retired"]);
const READINESS_KEYS = [
  "recipeRevision", "foodCostCoverage", "salesConfiguration", "price", "kitchenSop",
  "allergenReview", "storageReview", "shelfLifeReview", "customerCopy", "customerImage",
] as const;
const ITEM_DETAIL_KEYS = [
  "sales_item_id", "recipe_revision_ref", "price_set_id", "sales_item_price_id", "category_id",
  "display_order", "customer_name", "customer_description", "image_asset_ref",
  "customer_price_text", "readiness",
] as const;
const DETAIL_KEYS = [
  "state", "title", "layout_template_id", "effective_at", "published_at", "retired_at", "items",
] as const;

function fail(code: MenuVersionDataErrorCode): never {
  throw new SupabaseMenuVersionError(code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): void {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    fail("MENU_VERSION_INVALID_RESPONSE");
  }
}

function rows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) {
    fail("MENU_VERSION_INVALID_RESPONSE");
  }
  return value as readonly Record<string, unknown>[];
}

function uuid(value: unknown, code: MenuVersionDataErrorCode): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)
    || value === "00000000-0000-0000-0000-000000000000") fail(code);
  return value;
}

function positiveInteger(value: unknown, code: MenuVersionDataErrorCode): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) fail(code);
  return value;
}

function nonNegativeInteger(value: unknown, code: MenuVersionDataErrorCode): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) fail(code);
  return value;
}

function timestamp(value: unknown, code: MenuVersionDataErrorCode): string {
  if (typeof value !== "string") fail(code);
  const match = TIMESTAMP_PATTERN.exec(value);
  const fractional = match?.[2] ?? "";
  if (match === null || fractional.slice(3).replaceAll("0", "") !== "") fail(code);
  const [datePart, timePart] = match[1].split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute, second] = timePart.split(":").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth
    || hour > 23 || minute > 59 || second > 59) fail(code);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) fail(code);
  return parsed.toISOString();
}

function nullableTimestamp(value: unknown, code: MenuVersionDataErrorCode): string | null {
  return value === null ? null : timestamp(value, code);
}

function canonicalText(
  value: unknown,
  maximumLength: number,
  code: MenuVersionDataErrorCode,
  nullable = false,
): string | null {
  if (value === null && nullable) return null;
  if (typeof value !== "string" || value.length === 0 || value.length > maximumLength
    || value.trim() !== value) fail(code);
  const forbidden = Array.from(value).some((character) => {
    const point = character.codePointAt(0) ?? 0;
    return point === 127 || (point < 32 && point !== 9 && point !== 10 && point !== 13);
  });
  if (forbidden) fail(code);
  return value;
}

function optionalCanonicalText(
  value: unknown,
  maximumLength: number,
  code: MenuVersionDataErrorCode,
): string | null {
  return canonicalText(value, maximumLength, code, true);
}

function positivePriceText(value: unknown, code: MenuVersionDataErrorCode): string {
  const priceText = canonicalText(value, 64, code)!;
  const price = Number(priceText);
  if (!PRICE_TEXT_PATTERN.test(priceText) || !Number.isFinite(price) || price <= 0) fail(code);
  return priceText;
}

function enumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  code: MenuVersionDataErrorCode = "MENU_VERSION_INVALID_RESPONSE",
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    fail(code);
  }
  return value as T;
}

function parseReadiness(value: unknown, code: MenuVersionDataErrorCode): MenuItemPublicationReadiness {
  if (!isRecord(value)) fail(code);
  exactKeys(value, READINESS_KEYS);
  return {
    recipeRevision: enumValue(value.recipeRevision, ["approved", "missing"], code),
    foodCostCoverage: enumValue(value.foodCostCoverage, ["complete", "explicitly_bounded", "missing"], code),
    salesConfiguration: enumValue(value.salesConfiguration, ["approved", "missing"], code),
    price: enumValue(value.price, ["approved", "missing"], code),
    kitchenSop: enumValue(value.kitchenSop, ["complete", "missing"], code),
    allergenReview: enumValue(value.allergenReview, ["approved", "not_applicable", "missing"], code),
    storageReview: enumValue(value.storageReview, ["approved", "not_applicable", "missing"], code),
    shelfLifeReview: enumValue(value.shelfLifeReview, ["approved", "not_applicable", "missing"], code),
    customerCopy: enumValue(value.customerCopy, ["ready", "not_applicable", "missing"], code),
    customerImage: enumValue(value.customerImage, ["ready", "not_applicable", "missing"], code),
  };
}

function parseItemDetail(value: unknown, code: MenuVersionDataErrorCode): MenuVersionItem {
  if (!isRecord(value)) fail(code);
  exactKeys(value, ITEM_DETAIL_KEYS);
  return {
    salesItemId: uuid(value.sales_item_id, code),
    recipeRevisionId: canonicalText(value.recipe_revision_ref, 128, code)!,
    priceSetId: uuid(value.price_set_id, code),
    salesItemPriceId: uuid(value.sales_item_price_id, code),
    categoryId: canonicalText(value.category_id, 128, code)!,
    displayOrder: nonNegativeInteger(value.display_order, code),
    customerName: canonicalText(value.customer_name, 200, code)!,
    customerDescription: optionalCanonicalText(value.customer_description, 1000, code),
    imageAssetId: optionalCanonicalText(value.image_asset_ref, 256, code),
    customerPriceText: positivePriceText(value.customer_price_text, code),
    readiness: parseReadiness(value.readiness, code),
  };
}

function validatedItemCollection<T extends { readonly salesItemId: string }>(
  values: readonly T[],
  code: MenuVersionDataErrorCode,
): readonly T[] {
  const salesItemIds = new Set<string>();
  for (const item of values) {
    if (salesItemIds.has(item.salesItemId)) fail(code);
    salesItemIds.add(item.salesItemId);
  }
  return values;
}

function itemDetail(item: MenuVersionItem): Record<string, unknown> {
  return {
    sales_item_id: item.salesItemId,
    recipe_revision_ref: item.recipeRevisionId,
    price_set_id: item.priceSetId,
    sales_item_price_id: item.salesItemPriceId,
    category_id: item.categoryId,
    display_order: item.displayOrder,
    customer_name: item.customerName,
    customer_description: item.customerDescription,
    image_asset_ref: item.imageAssetId,
    customer_price_text: item.customerPriceText,
    readiness: item.readiness,
  };
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function menuFacts(version: MenuVersion): Record<string, unknown> {
  return {
    state: version.state,
    title: version.title,
    layout_template_id: version.layoutTemplateId,
    effective_at: version.effectiveAt,
    published_at: version.publishedAt,
    retired_at: version.retiredAt,
    items: version.items.map(itemDetail),
  };
}

interface ParsedAudit {
  readonly action: MenuVersionAuditAction;
  readonly actorId: string;
  readonly authority: "owner" | "automation";
  readonly occurredAt: string;
  readonly revision: number;
  readonly detail: Record<string, unknown>;
}

function auditMap(values: readonly Record<string, unknown>[]): ReadonlyMap<string, readonly ParsedAudit[]> {
  const result = new Map<string, ParsedAudit[]>();
  for (const row of values) {
    exactKeys(row, ["id", "menu_version_id", "action", "actor", "authority", "at", "revision", "detail"]);
    positiveInteger(row.id, "MENU_VERSION_INVALID_RESPONSE");
    if (typeof row.action !== "string" || !ACTIONS.has(row.action as MenuVersionAuditAction)
      || !isRecord(row.detail)) fail("MENU_VERSION_INVALID_RESPONSE");
    const action = row.action as MenuVersionAuditAction;
    const authority = enumValue(row.authority, ["owner", "automation"]);
    if (OWNER_ACTIONS.has(action) && authority !== "owner") fail("MENU_VERSION_INVALID_RESPONSE");
    const id = uuid(row.menu_version_id, "MENU_VERSION_INVALID_RESPONSE");
    result.set(id, [...(result.get(id) ?? []), {
      action,
      actorId: uuid(row.actor, "MENU_VERSION_INVALID_RESPONSE"),
      authority,
      occurredAt: timestamp(row.at, "MENU_VERSION_INVALID_RESPONSE"),
      revision: positiveInteger(row.revision, "MENU_VERSION_INVALID_RESPONSE"),
      detail: row.detail,
    }]);
  }
  for (const audits of result.values()) audits.sort((left, right) => left.revision - right.revision);
  return result;
}

function detailFacts(detail: Record<string, unknown>): {
  readonly state: MenuVersionState;
  readonly title: string;
  readonly layoutTemplateId: string;
  readonly effectiveAt: string | null;
  readonly publishedAt: string | null;
  readonly retiredAt: string | null;
  readonly items: readonly MenuVersionItem[];
} {
  exactKeys(detail, DETAIL_KEYS);
  if (!Array.isArray(detail.items)) fail("MENU_VERSION_INVALID_RESPONSE");
  const stateValue = detail.state;
  if (typeof stateValue !== "string" || !VERSION_STATES.has(stateValue as MenuVersionState)) {
    fail("MENU_VERSION_INVALID_RESPONSE");
  }
  return {
    state: stateValue as MenuVersionState,
    title: canonicalText(detail.title, 200, "MENU_VERSION_INVALID_RESPONSE")!,
    layoutTemplateId: canonicalText(detail.layout_template_id, 128, "MENU_VERSION_INVALID_RESPONSE")!,
    effectiveAt: nullableTimestamp(detail.effective_at, "MENU_VERSION_INVALID_RESPONSE"),
    publishedAt: nullableTimestamp(detail.published_at, "MENU_VERSION_INVALID_RESPONSE"),
    retiredAt: nullableTimestamp(detail.retired_at, "MENU_VERSION_INVALID_RESPONSE"),
    items: validatedItemCollection(
      detail.items.map((item) => parseItemDetail(item, "MENU_VERSION_INVALID_RESPONSE")),
      "MENU_VERSION_INVALID_RESPONSE",
    ),
  };
}

function replayVersion(
  id: string,
  versionNumber: number,
  audits: readonly ParsedAudit[],
): { readonly version: MenuVersion; readonly publication: PublishedMenuSnapshot | null } {
  let current: MenuVersion | null = null;
  let publication: PublishedMenuSnapshot | null = null;
  for (let index = 0; index < audits.length; index += 1) {
    const audit = audits[index]!;
    if (audit.revision !== index + 1) fail("MENU_VERSION_INVALID_RESPONSE");
    const facts = detailFacts(audit.detail);
    try {
      if (current === null) {
        if (audit.action !== "created" || facts.state !== "draft" || audit.revision !== 1) {
          fail("MENU_VERSION_INVALID_RESPONSE");
        }
        current = createMenuVersionDraft({
          menuVersionId: id,
          versionNumber,
          title: facts.title,
          layoutTemplateId: facts.layoutTemplateId,
          items: facts.items,
          actorId: audit.actorId,
          occurredAt: audit.occurredAt,
        });
      } else if (audit.action === "draft_content_replaced" && facts.state === "draft") {
        current = replaceMenuVersionDraftContent(current, facts, audit.actorId, audit.occurredAt);
      } else if (audit.action === "submitted_for_review" && facts.state === "review") {
        current = submitMenuVersionForReview(current, audit.actorId, audit.occurredAt);
      } else if (audit.action === "review_withdrawn" && facts.state === "draft") {
        current = withdrawMenuVersionReview(current, audit.actorId, audit.occurredAt);
      } else if (audit.action === "approved" && facts.state === "approved") {
        current = approveMenuVersion(current, audit.actorId, audit.occurredAt);
      } else if (audit.action === "scheduled" && facts.state === "scheduled" && facts.effectiveAt !== null) {
        current = scheduleMenuVersion(current, audit.actorId, audit.occurredAt, facts.effectiveAt);
      } else if (audit.action === "published" && facts.state === "published") {
        const result = publishMenuVersion(current, audit.actorId, audit.occurredAt);
        current = result.menuVersion;
        publication = result.snapshot;
      } else if (audit.action === "retired" && facts.state === "retired") {
        current = retireMenuVersion(current, audit.actorId, audit.occurredAt);
      } else fail("MENU_VERSION_INVALID_RESPONSE");
    } catch {
      fail("MENU_VERSION_INVALID_RESPONSE");
    }
    const normalizedDetail = {
      state: facts.state,
      title: facts.title,
      layout_template_id: facts.layoutTemplateId,
      effective_at: facts.effectiveAt,
      published_at: facts.publishedAt,
      retired_at: facts.retiredAt,
      items: facts.items.map(itemDetail),
    };
    if (stable(menuFacts(current)) !== stable(normalizedDetail)) {
      fail("MENU_VERSION_INVALID_RESPONSE");
    }
  }
  return { version: current ?? fail("MENU_VERSION_INVALID_RESPONSE"), publication };
}

function publicationSnapshot(value: unknown): PublishedMenuSnapshot {
  if (!isRecord(value)) fail("MENU_VERSION_INVALID_RESPONSE");
  exactKeys(value, [
    "menuVersionId", "versionNumber", "state", "title", "layoutTemplateId", "effectiveAt",
    "publishedAt", "items",
  ]);
  if (value.state !== "published" || !Array.isArray(value.items)) fail("MENU_VERSION_INVALID_RESPONSE");
  return {
    menuVersionId: uuid(value.menuVersionId, "MENU_VERSION_INVALID_RESPONSE"),
    versionNumber: positiveInteger(value.versionNumber, "MENU_VERSION_INVALID_RESPONSE"),
    state: "published",
    title: canonicalText(value.title, 200, "MENU_VERSION_INVALID_RESPONSE")!,
    layoutTemplateId: canonicalText(value.layoutTemplateId, 128, "MENU_VERSION_INVALID_RESPONSE")!,
    effectiveAt: timestamp(value.effectiveAt, "MENU_VERSION_INVALID_RESPONSE"),
    publishedAt: timestamp(value.publishedAt, "MENU_VERSION_INVALID_RESPONSE"),
    items: validatedItemCollection(value.items.map((item) => {
      if (!isRecord(item)) fail("MENU_VERSION_INVALID_RESPONSE");
      exactKeys(item, [
        "salesItemId", "recipeRevisionId", "priceSetId", "salesItemPriceId", "categoryId",
        "displayOrder", "customerName", "customerDescription", "imageAssetId", "customerPriceText",
      ]);
      return {
        salesItemId: uuid(item.salesItemId, "MENU_VERSION_INVALID_RESPONSE"),
        recipeRevisionId: canonicalText(item.recipeRevisionId, 128, "MENU_VERSION_INVALID_RESPONSE")!,
        priceSetId: uuid(item.priceSetId, "MENU_VERSION_INVALID_RESPONSE"),
        salesItemPriceId: uuid(item.salesItemPriceId, "MENU_VERSION_INVALID_RESPONSE"),
        categoryId: canonicalText(item.categoryId, 128, "MENU_VERSION_INVALID_RESPONSE")!,
        displayOrder: nonNegativeInteger(item.displayOrder, "MENU_VERSION_INVALID_RESPONSE"),
        customerName: canonicalText(item.customerName, 200, "MENU_VERSION_INVALID_RESPONSE")!,
        customerDescription: optionalCanonicalText(item.customerDescription, 1000, "MENU_VERSION_INVALID_RESPONSE"),
        imageAssetId: optionalCanonicalText(item.imageAssetId, 256, "MENU_VERSION_INVALID_RESPONSE"),
        customerPriceText: positivePriceText(item.customerPriceText, "MENU_VERSION_INVALID_RESPONSE"),
      };
    }), "MENU_VERSION_INVALID_RESPONSE"),
  };
}

function composeSnapshot(results: readonly (readonly Record<string, unknown>[])[]): ManagedMenuVersionSnapshot {
  const [versionRows, itemRows, auditRows, publicationRows] = results;
  const itemsByVersion = new Map<string, MenuVersionItem[]>();
  for (const row of itemRows ?? []) {
    exactKeys(row, [
      "menu_version_id", "sales_item_id", "recipe_revision_ref", "price_set_id",
      "sales_item_price_id", "category_id", "display_order", "customer_name",
      "customer_description", "image_asset_ref", "customer_price_text", "readiness",
    ]);
    const id = uuid(row.menu_version_id, "MENU_VERSION_INVALID_RESPONSE");
    itemsByVersion.set(id, [...(itemsByVersion.get(id) ?? []), parseItemDetail({
      sales_item_id: row.sales_item_id,
      recipe_revision_ref: row.recipe_revision_ref,
      price_set_id: row.price_set_id,
      sales_item_price_id: row.sales_item_price_id,
      category_id: row.category_id,
      display_order: row.display_order,
      customer_name: row.customer_name,
      customer_description: row.customer_description,
      image_asset_ref: row.image_asset_ref,
      customer_price_text: row.customer_price_text,
      readiness: row.readiness,
    }, "MENU_VERSION_INVALID_RESPONSE")]);
  }
  for (const items of itemsByVersion.values()) {
    validatedItemCollection(items, "MENU_VERSION_INVALID_RESPONSE");
  }
  const audits = auditMap(auditRows ?? []);
  const expectedPublications = new Map<string, PublishedMenuSnapshot>();
  const versions = (versionRows ?? []).map((row): ManagedMenuVersion => {
    exactKeys(row, [
      "id", "version_number", "state", "title", "layout_template_id", "effective_at",
      "published_at", "retired_at", "revision", "created_at", "updated_at",
    ]);
    const id = uuid(row.id, "MENU_VERSION_INVALID_RESPONSE");
    const versionNumber = positiveInteger(row.version_number, "MENU_VERSION_INVALID_RESPONSE");
    const replayed = replayVersion(id, versionNumber, audits.get(id) ?? []);
    const currentItems = [...(itemsByVersion.get(id) ?? [])].sort((left, right) =>
      left.displayOrder - right.displayOrder || left.salesItemId.localeCompare(right.salesItemId));
    const replayedItems = [...replayed.version.items].sort((left, right) =>
      left.displayOrder - right.displayOrder || left.salesItemId.localeCompare(right.salesItemId));
    const createdAt = timestamp(row.created_at, "MENU_VERSION_INVALID_RESPONSE");
    const updatedAt = timestamp(row.updated_at, "MENU_VERSION_INVALID_RESPONSE");
    if (replayed.version.state !== row.state
      || replayed.version.title !== row.title
      || replayed.version.layoutTemplateId !== row.layout_template_id
      || replayed.version.effectiveAt !== nullableTimestamp(row.effective_at, "MENU_VERSION_INVALID_RESPONSE")
      || replayed.version.publishedAt !== nullableTimestamp(row.published_at, "MENU_VERSION_INVALID_RESPONSE")
      || replayed.version.retiredAt !== nullableTimestamp(row.retired_at, "MENU_VERSION_INVALID_RESPONSE")
      || replayed.version.auditTrail.length !== positiveInteger(row.revision, "MENU_VERSION_INVALID_RESPONSE")
      || stable(replayedItems) !== stable(currentItems)
      || replayed.version.auditTrail[0]?.occurredAt !== createdAt
      || replayed.version.auditTrail.at(-1)?.occurredAt !== updatedAt) {
      fail("MENU_VERSION_INVALID_RESPONSE");
    }
    if (replayed.publication !== null) expectedPublications.set(id, replayed.publication);
    return {
      ...replayed.version,
      items: currentItems,
      revision: replayed.version.auditTrail.length,
      createdAt,
      updatedAt,
    };
  });
  const versionIds = new Set(versions.map(({ menuVersionId }) => menuVersionId));
  if (versionIds.size !== versions.length
    || [...audits.keys(), ...itemsByVersion.keys()].some((id) => !versionIds.has(id))) {
    fail("MENU_VERSION_INVALID_RESPONSE");
  }
  const publications = (publicationRows ?? []).map((row) => {
    exactKeys(row, ["menu_version_id", "snapshot", "published_at"]);
    const id = uuid(row.menu_version_id, "MENU_VERSION_INVALID_RESPONSE");
    const parsed = publicationSnapshot(row.snapshot);
    const expected = expectedPublications.get(id);
    if (expected === undefined || parsed.menuVersionId !== id
      || parsed.publishedAt !== timestamp(row.published_at, "MENU_VERSION_INVALID_RESPONSE")
      || stable(parsed) !== stable(expected)) fail("MENU_VERSION_INVALID_RESPONSE");
    expectedPublications.delete(id);
    return parsed;
  });
  if (expectedPublications.size !== 0 || publications.length !== new Set(
    publications.map(({ menuVersionId }) => menuVersionId),
  ).size) fail("MENU_VERSION_INVALID_RESPONSE");
  return structuredClone({ versions, publications });
}

const REQUEST_ERRORS: Readonly<Record<string, MenuVersionDataErrorCode>> = {
  "cookbook_commercial: not owner": "MENU_VERSION_FORBIDDEN",
  "cookbook_commercial: not a member": "MENU_VERSION_FORBIDDEN",
  "cookbook_commercial: menu version revision conflict or missing": "MENU_VERSION_REVISION_CONFLICT",
  "cookbook_commercial: menu version draft required": "MENU_VERSION_DRAFT_REQUIRED",
  "cookbook_commercial: menu version transition forbidden": "MENU_VERSION_TRANSITION_FORBIDDEN",
  "cookbook_commercial: menu version not ready": "MENU_VERSION_NOT_READY",
  "cookbook_commercial: menu version effective_at invalid": "MENU_VERSION_EFFECTIVE_AT_INVALID",
  "cookbook_commercial: menu version invalid input": "MENU_VERSION_INVALID_INPUT",
  "cookbook_commercial: menu version immutable field": "MENU_VERSION_INVALID_RESPONSE",
  "cookbook_commercial: menu version revision step": "MENU_VERSION_INVALID_RESPONSE",
  "cookbook_commercial: menu version audit invariant": "MENU_VERSION_INVALID_RESPONSE",
  "cookbook_commercial: menu publication invariant": "MENU_VERSION_INVALID_RESPONSE",
};

function requestError(error: unknown): never {
  if (isRecord(error) && error.code === "P0001" && typeof error.message === "string") {
    const mapped = REQUEST_ERRORS[error.message];
    if (mapped !== undefined) fail(mapped);
  }
  fail("MENU_VERSION_REQUEST_FAILED");
}

function assertItems(items: readonly MenuVersionItem[]): void {
  if (!Array.isArray(items)) fail("MENU_VERSION_INVALID_INPUT");
  const parsed = items.map((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      fail("MENU_VERSION_INVALID_INPUT");
    }
    return parseItemDetail(itemDetail(item), "MENU_VERSION_INVALID_INPUT");
  });
  if (new Set(parsed.map(({ salesItemId }) => salesItemId)).size !== parsed.length) {
    fail("MENU_VERSION_INVALID_INPUT");
  }
}

function assertExpectedRevision(value: number): void {
  positiveInteger(value, "MENU_VERSION_INVALID_INPUT");
}

function rpcInput(command: MenuVersionCommand): {
  readonly functionName: CommercialRpc;
  readonly arguments_: Readonly<Record<string, unknown>>;
} {
  if (command.kind === "create") {
    canonicalText(command.title, 200, "MENU_VERSION_INVALID_INPUT");
    canonicalText(command.layoutTemplateId, 128, "MENU_VERSION_INVALID_INPUT");
    assertItems(command.items);
    return {
      functionName: "rpc_menu_version_create",
      arguments_: {
        p_title: command.title,
        p_layout_template_id: command.layoutTemplateId,
        p_items: command.items.map(itemDetail),
      },
    };
  }
  uuid(command.menuVersionId, "MENU_VERSION_INVALID_INPUT");
  assertExpectedRevision(command.expectedRevision);
  if (command.kind === "replace_draft") {
    canonicalText(command.title, 200, "MENU_VERSION_INVALID_INPUT");
    canonicalText(command.layoutTemplateId, 128, "MENU_VERSION_INVALID_INPUT");
    assertItems(command.items);
    return {
      functionName: "rpc_menu_version_replace_draft",
      arguments_: {
        p_id: command.menuVersionId,
        p_expected_revision: command.expectedRevision,
        p_title: command.title,
        p_layout_template_id: command.layoutTemplateId,
        p_items: command.items.map(itemDetail),
      },
    };
  }
  if (command.kind === "schedule") {
    const effectiveAt = timestamp(command.effectiveAt, "MENU_VERSION_INVALID_INPUT");
    return {
      functionName: "rpc_menu_version_schedule",
      arguments_: {
        p_id: command.menuVersionId,
        p_expected_revision: command.expectedRevision,
        p_effective_at: effectiveAt,
      },
    };
  }
  const functionNames: Readonly<Record<typeof command.kind, CommercialRpc>> = {
    submit_review: "rpc_menu_version_submit_review",
    withdraw_review: "rpc_menu_version_withdraw_review",
    approve: "rpc_menu_version_approve",
    publish: "rpc_menu_version_publish",
    retire: "rpc_menu_version_retire",
  };
  return {
    functionName: functionNames[command.kind],
    arguments_: { p_id: command.menuVersionId, p_expected_revision: command.expectedRevision },
  };
}

export class SupabaseMenuVersionClient implements MenuVersionGateway {
  private readonly transport: SupabaseCommercialTransport;

  constructor(transport: SupabaseCommercialTransport) {
    this.transport = transport;
  }

  async load(): Promise<ManagedMenuVersionSnapshot> {
    let results: readonly SupabaseCommercialResult[];
    try {
      results = await Promise.all([
        this.transport.select("menu_version", VERSION_COLUMNS),
        this.transport.select("menu_version_item", ITEM_COLUMNS),
        this.transport.select("menu_version_audit", AUDIT_COLUMNS),
        this.transport.select("menu_publication", PUBLICATION_COLUMNS),
      ]);
    } catch {
      return fail("MENU_VERSION_NETWORK_ERROR");
    }
    for (const result of results) if (result.error !== null) requestError(result.error);
    try {
      return composeSnapshot(results.map(({ data }) => rows(data)));
    } catch (error) {
      if (error instanceof SupabaseMenuVersionError) throw error;
      return fail("MENU_VERSION_INVALID_RESPONSE");
    }
  }

  async execute(command: MenuVersionCommand): Promise<string> {
    const input = rpcInput(command);
    let result: SupabaseCommercialResult;
    try {
      result = await this.transport.rpc(input.functionName, input.arguments_);
    } catch {
      return fail("MENU_VERSION_NETWORK_ERROR");
    }
    if (result.error !== null) requestError(result.error);
    return uuid(result.data, "MENU_VERSION_INVALID_RESPONSE");
  }
}
