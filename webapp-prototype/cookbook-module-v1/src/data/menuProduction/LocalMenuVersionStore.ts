import type {
  MenuItemPublicationReadiness,
  MenuVersion,
  MenuVersionAuditAction,
  MenuVersionAuditEvent,
  MenuVersionItem,
  MenuVersionState,
  PublishedMenuItemSnapshot,
  PublishedMenuSnapshot,
} from "../../domain/menuProduction/menuVersion.ts";
import { evaluateMenuApprovalReadiness } from "../../domain/menuProduction/menuVersion.ts";

export const LOCAL_MENU_VERSION_STORAGE_KEY = "nntn-cookbook:menu-production:v2";

export interface LocalMenuVersionDocument {
  readonly schemaVersion: "2.0.0";
  readonly menuVersion: MenuVersion;
  readonly publishedSnapshot: PublishedMenuSnapshot | null;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class LocalMenuVersionDocumentError extends Error {
  readonly code = "INVALID_LOCAL_MENU_VERSION_DOCUMENT";

  constructor() {
    super("INVALID_LOCAL_MENU_VERSION_DOCUMENT");
    this.name = "LocalMenuVersionDocumentError";
  }
}

function invalid(): never {
  throw new LocalMenuVersionDocumentError();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(record: Record<string, unknown>, keys: readonly string[]): void {
  const actual = Object.keys(record).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) invalid();
}

function stringValue(value: unknown, allowEmpty = true): string {
  if (typeof value !== "string" || (!allowEmpty && value.trim() === "")) invalid();
  return value;
}

function nullableString(value: unknown): string | null {
  return value === null ? null : stringValue(value);
}

function canonicalTimestamp(value: unknown): string {
  const timestamp = stringValue(value, false);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(timestamp)) invalid();
  try {
    if (new Date(timestamp).toISOString() !== timestamp) invalid();
  } catch {
    invalid();
  }
  return timestamp;
}

function nullableTimestamp(value: unknown): string | null {
  return value === null ? null : canonicalTimestamp(value);
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) invalid();
  return value as T;
}

const VERSION_STATES = ["draft", "review", "approved", "scheduled", "published", "retired"] as const;
const AUDIT_ACTIONS = ["created", "draft_content_replaced", "submitted_for_review", "review_withdrawn", "approved", "scheduled", "published", "retired"] as const;

function parseReadiness(value: unknown): MenuItemPublicationReadiness {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["recipeRevision", "foodCostCoverage", "salesConfiguration", "price", "kitchenSop", "allergenReview", "storageReview", "shelfLifeReview", "customerCopy", "customerImage"]);
  return {
    recipeRevision: enumValue(value.recipeRevision, ["approved", "missing"]),
    foodCostCoverage: enumValue(value.foodCostCoverage, ["complete", "explicitly_bounded", "missing"]),
    salesConfiguration: enumValue(value.salesConfiguration, ["approved", "missing"]),
    price: enumValue(value.price, ["approved", "missing"]),
    kitchenSop: enumValue(value.kitchenSop, ["complete", "missing"]),
    allergenReview: enumValue(value.allergenReview, ["approved", "not_applicable", "missing"]),
    storageReview: enumValue(value.storageReview, ["approved", "not_applicable", "missing"]),
    shelfLifeReview: enumValue(value.shelfLifeReview, ["approved", "not_applicable", "missing"]),
    customerCopy: enumValue(value.customerCopy, ["ready", "not_applicable", "missing"]),
    customerImage: enumValue(value.customerImage, ["ready", "not_applicable", "missing"]),
  };
}

function parseItem(value: unknown): MenuVersionItem {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["salesItemId", "recipeRevisionId", "priceSetId", "salesItemPriceId", "categoryId", "displayOrder", "customerName", "customerDescription", "imageAssetId", "customerPriceText", "readiness"]);
  if (!Number.isSafeInteger(value.displayOrder)) invalid();
  return {
    salesItemId: stringValue(value.salesItemId),
    recipeRevisionId: stringValue(value.recipeRevisionId),
    priceSetId: stringValue(value.priceSetId),
    salesItemPriceId: stringValue(value.salesItemPriceId),
    categoryId: stringValue(value.categoryId),
    displayOrder: value.displayOrder as number,
    customerName: stringValue(value.customerName),
    customerDescription: nullableString(value.customerDescription),
    imageAssetId: nullableString(value.imageAssetId),
    customerPriceText: stringValue(value.customerPriceText),
    readiness: parseReadiness(value.readiness),
  };
}

function parseAuditEvent(value: unknown): MenuVersionAuditEvent {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["action", "actorId", "occurredAt"]);
  return {
    action: enumValue(value.action, AUDIT_ACTIONS),
    actorId: stringValue(value.actorId, false),
    occurredAt: canonicalTimestamp(value.occurredAt),
  };
}

function validateAuditTrail(state: MenuVersionState, events: readonly MenuVersionAuditEvent[]): void {
  if (events.length === 0 || events[0]?.action !== "created") invalid();
  const nextActions: Readonly<Record<MenuVersionAuditAction, readonly MenuVersionAuditAction[]>> = {
    created: ["draft_content_replaced", "submitted_for_review"],
    draft_content_replaced: ["draft_content_replaced", "submitted_for_review"],
    submitted_for_review: ["review_withdrawn", "approved"],
    review_withdrawn: ["draft_content_replaced", "submitted_for_review"],
    approved: ["scheduled"],
    scheduled: ["published"],
    published: ["retired"],
    retired: [],
  };
  for (let index = 1; index < events.length; index += 1) {
    const previous = events[index - 1]!;
    const current = events[index]!;
    if (!nextActions[previous.action].includes(current.action) || current.occurredAt <= previous.occurredAt) invalid();
  }
  const expectedLast: Readonly<Record<MenuVersionState, readonly MenuVersionAuditAction[]>> = {
    draft: ["created", "draft_content_replaced", "review_withdrawn"],
    review: ["submitted_for_review"],
    approved: ["approved"],
    scheduled: ["scheduled"],
    published: ["published"],
    retired: ["retired"],
  };
  if (!expectedLast[state].includes(events.at(-1)!.action)) invalid();
}

function parseMenuVersion(value: unknown): MenuVersion {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["menuVersionId", "versionNumber", "state", "title", "layoutTemplateId", "items", "effectiveAt", "publishedAt", "retiredAt", "auditTrail"]);
  if (!Number.isSafeInteger(value.versionNumber) || (value.versionNumber as number) < 1 || !Array.isArray(value.items) || !Array.isArray(value.auditTrail)) invalid();
  const state = enumValue(value.state, VERSION_STATES);
  const auditTrail = value.auditTrail.map(parseAuditEvent);
  validateAuditTrail(state, auditTrail);
  const effectiveAt = nullableTimestamp(value.effectiveAt);
  const publishedAt = nullableTimestamp(value.publishedAt);
  const retiredAt = nullableTimestamp(value.retiredAt);
  if ((state === "draft" || state === "review" || state === "approved") && (effectiveAt !== null || publishedAt !== null || retiredAt !== null)) invalid();
  if (state === "scheduled" && (effectiveAt === null || publishedAt !== null || retiredAt !== null)) invalid();
  if (state === "published" && (effectiveAt === null || publishedAt === null || retiredAt !== null)) invalid();
  if (state === "retired" && (effectiveAt === null || publishedAt === null || retiredAt === null)) invalid();
  return {
    menuVersionId: stringValue(value.menuVersionId, false),
    versionNumber: value.versionNumber as number,
    state,
    title: stringValue(value.title),
    layoutTemplateId: stringValue(value.layoutTemplateId),
    items: value.items.map(parseItem),
    effectiveAt,
    publishedAt,
    retiredAt,
    auditTrail,
  };
}

function parseSnapshotItem(value: unknown): PublishedMenuItemSnapshot {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["salesItemId", "recipeRevisionId", "priceSetId", "salesItemPriceId", "categoryId", "displayOrder", "customerName", "customerDescription", "imageAssetId", "customerPriceText"]);
  if (!Number.isSafeInteger(value.displayOrder)) invalid();
  return {
    salesItemId: stringValue(value.salesItemId),
    recipeRevisionId: stringValue(value.recipeRevisionId),
    priceSetId: stringValue(value.priceSetId),
    salesItemPriceId: stringValue(value.salesItemPriceId),
    categoryId: stringValue(value.categoryId),
    displayOrder: value.displayOrder as number,
    customerName: stringValue(value.customerName),
    customerDescription: nullableString(value.customerDescription),
    imageAssetId: nullableString(value.imageAssetId),
    customerPriceText: stringValue(value.customerPriceText),
  };
}

function parseSnapshot(value: unknown): PublishedMenuSnapshot {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["menuVersionId", "versionNumber", "state", "title", "layoutTemplateId", "effectiveAt", "publishedAt", "items"]);
  if (value.state !== "published" || !Number.isSafeInteger(value.versionNumber) || (value.versionNumber as number) < 1 || !Array.isArray(value.items)) invalid();
  return {
    menuVersionId: stringValue(value.menuVersionId, false),
    versionNumber: value.versionNumber as number,
    state: "published",
    title: stringValue(value.title),
    layoutTemplateId: stringValue(value.layoutTemplateId),
    effectiveAt: canonicalTimestamp(value.effectiveAt),
    publishedAt: canonicalTimestamp(value.publishedAt),
    items: value.items.map(parseSnapshotItem),
  };
}

function expectedSnapshot(version: MenuVersion): PublishedMenuSnapshot {
  if (version.effectiveAt === null || version.publishedAt === null) invalid();
  return {
    menuVersionId: version.menuVersionId,
    versionNumber: version.versionNumber,
    state: "published",
    title: version.title,
    layoutTemplateId: version.layoutTemplateId,
    effectiveAt: version.effectiveAt,
    publishedAt: version.publishedAt,
    items: version.items.map((item) => ({
      salesItemId: item.salesItemId,
      recipeRevisionId: item.recipeRevisionId,
      priceSetId: item.priceSetId,
      salesItemPriceId: item.salesItemPriceId,
      categoryId: item.categoryId,
      displayOrder: item.displayOrder,
      customerName: item.customerName,
      customerDescription: item.customerDescription,
      imageAssetId: item.imageAssetId,
      customerPriceText: item.customerPriceText,
    })),
  };
}

export function parseLocalMenuVersionDocument(value: unknown): LocalMenuVersionDocument {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["schemaVersion", "menuVersion", "publishedSnapshot"]);
  if (value.schemaVersion !== "2.0.0") invalid();
  const menuVersion = parseMenuVersion(value.menuVersion);
  const publishedSnapshot = value.publishedSnapshot === null ? null : parseSnapshot(value.publishedSnapshot);
  if (
    (menuVersion.state === "approved" || menuVersion.state === "scheduled" || menuVersion.state === "published" || menuVersion.state === "retired")
    && !evaluateMenuApprovalReadiness(menuVersion).ready
  ) invalid();
  const needsSnapshot = menuVersion.state === "published" || menuVersion.state === "retired";
  if (needsSnapshot !== (publishedSnapshot !== null)) invalid();
  if (publishedSnapshot !== null && JSON.stringify(publishedSnapshot) !== JSON.stringify(expectedSnapshot(menuVersion))) invalid();
  return structuredClone({ schemaVersion: "2.0.0", menuVersion, publishedSnapshot });
}

export class LocalMenuVersionStore {
  private readonly storage: KeyValueStorage;
  private readonly key: string;

  constructor(
    storage: KeyValueStorage,
    key = LOCAL_MENU_VERSION_STORAGE_KEY,
  ) {
    this.storage = storage;
    this.key = key;
  }

  load(): LocalMenuVersionDocument | null {
    const raw = this.storage.getItem(this.key);
    if (raw === null) return null;
    try {
      return parseLocalMenuVersionDocument(JSON.parse(raw));
    } catch {
      invalid();
    }
  }

  save(document: LocalMenuVersionDocument): void {
    const validated = parseLocalMenuVersionDocument(document);
    this.storage.setItem(this.key, JSON.stringify(validated));
  }

  clear(): void {
    this.storage.removeItem(this.key);
  }
}
