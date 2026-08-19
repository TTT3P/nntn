import { compareExact, parseExactNumber } from "../foodCost/exactNumber.ts";

export type MenuVersionState = "draft" | "review" | "approved" | "scheduled" | "published" | "retired";

export type EvidenceReviewState = "approved" | "not_applicable" | "missing";
export type CustomerContentState = "ready" | "not_applicable" | "missing";

export interface MenuItemPublicationReadiness {
  readonly recipeRevision: "approved" | "missing";
  readonly foodCostCoverage: "complete" | "explicitly_bounded" | "missing";
  readonly salesConfiguration: "approved" | "missing";
  readonly price: "approved" | "missing";
  readonly kitchenSop: "complete" | "missing";
  readonly allergenReview: EvidenceReviewState;
  readonly storageReview: EvidenceReviewState;
  readonly shelfLifeReview: EvidenceReviewState;
  readonly customerCopy: CustomerContentState;
  readonly customerImage: CustomerContentState;
}

export interface MenuVersionItem {
  readonly salesItemId: string;
  readonly recipeRevisionId: string;
  readonly priceSetId: string;
  readonly salesItemPriceId: string;
  readonly categoryId: string;
  readonly displayOrder: number;
  readonly customerName: string;
  readonly customerDescription: string | null;
  readonly imageAssetId: string | null;
  readonly customerPriceText: string;
  readonly readiness: MenuItemPublicationReadiness;
}

export type MenuVersionAuditAction =
  | "created"
  | "draft_content_replaced"
  | "submitted_for_review"
  | "review_withdrawn"
  | "approved"
  | "scheduled"
  | "published"
  | "retired";

export interface MenuVersionAuditEvent {
  readonly action: MenuVersionAuditAction;
  readonly actorId: string;
  readonly occurredAt: string;
}

export interface MenuVersion {
  readonly menuVersionId: string;
  readonly versionNumber: number;
  readonly state: MenuVersionState;
  readonly title: string;
  readonly layoutTemplateId: string;
  readonly items: readonly MenuVersionItem[];
  readonly effectiveAt: string | null;
  readonly publishedAt: string | null;
  readonly retiredAt: string | null;
  readonly auditTrail: readonly MenuVersionAuditEvent[];
}

export type MenuApprovalIssueCode =
  | "EMPTY_MENU"
  | "MISSING_SALES_ITEM_ID"
  | "DUPLICATE_SALES_ITEM"
  | "MISSING_CUSTOMER_NAME"
  | "MISSING_CATEGORY"
  | "INVALID_DISPLAY_ORDER"
  | "INVALID_CUSTOMER_PRICE"
  | "MISSING_RECIPE_REVISION_ID"
  | "MISSING_PRICE_SET_ID"
  | "MISSING_SALES_ITEM_PRICE_ID"
  | "RECIPE_REVISION_NOT_APPROVED"
  | "FOOD_COST_COVERAGE_MISSING"
  | "SALES_CONFIGURATION_NOT_APPROVED"
  | "PRICE_NOT_APPROVED"
  | "KITCHEN_SOP_INCOMPLETE"
  | "ALLERGEN_REVIEW_INCOMPLETE"
  | "STORAGE_REVIEW_INCOMPLETE"
  | "SHELF_LIFE_REVIEW_INCOMPLETE"
  | "CUSTOMER_COPY_MISSING"
  | "CUSTOMER_IMAGE_MISSING";

export interface MenuApprovalIssue {
  readonly code: MenuApprovalIssueCode;
  readonly salesItemId: string | null;
}

export interface MenuApprovalReadiness {
  readonly ready: boolean;
  readonly issues: readonly MenuApprovalIssue[];
}

export interface PublishedMenuItemSnapshot {
  readonly salesItemId: string;
  readonly recipeRevisionId: string;
  readonly priceSetId: string;
  readonly salesItemPriceId: string;
  readonly categoryId: string;
  readonly displayOrder: number;
  readonly customerName: string;
  readonly customerDescription: string | null;
  readonly imageAssetId: string | null;
  readonly customerPriceText: string;
}

export interface PublishedMenuSnapshot {
  readonly menuVersionId: string;
  readonly versionNumber: number;
  readonly state: "published";
  readonly title: string;
  readonly layoutTemplateId: string;
  readonly effectiveAt: string;
  readonly publishedAt: string;
  readonly items: readonly PublishedMenuItemSnapshot[];
}

export interface CustomerMenuItem {
  readonly salesItemId: string;
  readonly customerName: string;
  readonly customerDescription: string | null;
  readonly imageAssetId: string | null;
  readonly customerPriceText: string;
}

export interface CustomerMenuCategory {
  readonly categoryId: string;
  readonly items: readonly CustomerMenuItem[];
}

export interface CustomerMenu {
  readonly menuVersionId: string;
  readonly title: string;
  readonly categories: readonly CustomerMenuCategory[];
}

type MenuVersionTransitionErrorCode =
  | "INVALID_MENU_VERSION_INPUT"
  | "INVALID_MENU_VERSION_TRANSITION"
  | "INVALID_MENU_VERSION_TIMESTAMP"
  | "INVALID_MENU_VERSION_EFFECTIVE_AT"
  | "MENU_VERSION_NOT_READY_FOR_REVIEW"
  | "MENU_VERSION_NOT_READY_FOR_APPROVAL";

export class MenuVersionTransitionError extends Error {
  readonly code: MenuVersionTransitionErrorCode;

  constructor(code: MenuVersionTransitionErrorCode) {
    super(code);
    this.name = "MenuVersionTransitionError";
    this.code = code;
  }
}

const STRUCTURAL_ISSUES = new Set<MenuApprovalIssueCode>([
  "EMPTY_MENU",
  "MISSING_SALES_ITEM_ID",
  "DUPLICATE_SALES_ITEM",
  "MISSING_CUSTOMER_NAME",
  "MISSING_CATEGORY",
  "INVALID_DISPLAY_ORDER",
  "INVALID_CUSTOMER_PRICE",
  "MISSING_RECIPE_REVISION_ID",
  "MISSING_PRICE_SET_ID",
]);

function invalid(code: MenuVersionTransitionErrorCode): never {
  throw new MenuVersionTransitionError(code);
}

function isCanonicalTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)) return false;
  try {
    return new Date(value).toISOString() === value;
  } catch {
    return false;
  }
}

function assertIdentity(value: string): void {
  if (value.trim() === "") invalid("INVALID_MENU_VERSION_INPUT");
}

function assertTransitionMetadata(version: MenuVersion, actorId: string, occurredAt: string): void {
  assertIdentity(actorId);
  if (!isCanonicalTimestamp(occurredAt)) invalid("INVALID_MENU_VERSION_TIMESTAMP");
  const previous = version.auditTrail.at(-1);
  if (previous !== undefined && occurredAt <= previous.occurredAt) {
    invalid("INVALID_MENU_VERSION_TIMESTAMP");
  }
}

function cloneItems(items: readonly MenuVersionItem[]): MenuVersionItem[] {
  return items.map((item) => structuredClone(item));
}

function transition(
  version: MenuVersion,
  state: MenuVersionState,
  action: MenuVersionAuditAction,
  actorId: string,
  occurredAt: string,
  changes: Partial<Pick<MenuVersion, "title" | "layoutTemplateId" | "items" | "effectiveAt" | "publishedAt" | "retiredAt">> = {},
): MenuVersion {
  assertTransitionMetadata(version, actorId, occurredAt);
  return {
    ...structuredClone(version),
    ...structuredClone(changes),
    state,
    auditTrail: [...structuredClone(version.auditTrail), { action, actorId, occurredAt }],
  };
}

function addIssue(issues: MenuApprovalIssue[], code: MenuApprovalIssueCode, salesItemId: string | null): void {
  issues.push({ code, salesItemId });
}

function hasApprovedReview(state: EvidenceReviewState): boolean {
  return state === "approved" || state === "not_applicable";
}

function hasCustomerContent(state: CustomerContentState): boolean {
  return state === "ready" || state === "not_applicable";
}

function hasPositivePrice(priceText: string): boolean {
  const price = parseExactNumber(priceText);
  const zero = parseExactNumber("0");
  return price !== null && zero !== null && compareExact(price, zero) === 1;
}

export function evaluateMenuApprovalReadiness(version: MenuVersion): MenuApprovalReadiness {
  const issues: MenuApprovalIssue[] = [];
  if (version.items.length === 0) addIssue(issues, "EMPTY_MENU", null);

  const seenSalesItems = new Set<string>();
  for (const item of version.items) {
    const salesItemId = item.salesItemId.trim() === "" ? null : item.salesItemId;
    if (salesItemId === null) {
      addIssue(issues, "MISSING_SALES_ITEM_ID", null);
    } else if (seenSalesItems.has(salesItemId)) {
      addIssue(issues, "DUPLICATE_SALES_ITEM", salesItemId);
    } else {
      seenSalesItems.add(salesItemId);
    }
    if (item.customerName.trim() === "") addIssue(issues, "MISSING_CUSTOMER_NAME", salesItemId);
    if (item.categoryId.trim() === "") addIssue(issues, "MISSING_CATEGORY", salesItemId);
    if (!Number.isSafeInteger(item.displayOrder) || item.displayOrder < 0) {
      addIssue(issues, "INVALID_DISPLAY_ORDER", salesItemId);
    }
    if (!hasPositivePrice(item.customerPriceText)) addIssue(issues, "INVALID_CUSTOMER_PRICE", salesItemId);
    if (item.recipeRevisionId.trim() === "") addIssue(issues, "MISSING_RECIPE_REVISION_ID", salesItemId);
    if (item.priceSetId.trim() === "") addIssue(issues, "MISSING_PRICE_SET_ID", salesItemId);
    if (item.salesItemPriceId.trim() === "") {
      addIssue(issues, "MISSING_SALES_ITEM_PRICE_ID", salesItemId);
    }
    if (item.readiness.recipeRevision !== "approved") {
      addIssue(issues, "RECIPE_REVISION_NOT_APPROVED", salesItemId);
    }
    if (item.readiness.foodCostCoverage === "missing") {
      addIssue(issues, "FOOD_COST_COVERAGE_MISSING", salesItemId);
    }
    if (item.readiness.salesConfiguration !== "approved") {
      addIssue(issues, "SALES_CONFIGURATION_NOT_APPROVED", salesItemId);
    }
    if (item.readiness.price !== "approved") addIssue(issues, "PRICE_NOT_APPROVED", salesItemId);
    if (item.readiness.kitchenSop !== "complete") addIssue(issues, "KITCHEN_SOP_INCOMPLETE", salesItemId);
    if (!hasApprovedReview(item.readiness.allergenReview)) {
      addIssue(issues, "ALLERGEN_REVIEW_INCOMPLETE", salesItemId);
    }
    if (!hasApprovedReview(item.readiness.storageReview)) {
      addIssue(issues, "STORAGE_REVIEW_INCOMPLETE", salesItemId);
    }
    if (!hasApprovedReview(item.readiness.shelfLifeReview)) {
      addIssue(issues, "SHELF_LIFE_REVIEW_INCOMPLETE", salesItemId);
    }
    if (!hasCustomerContent(item.readiness.customerCopy)) {
      addIssue(issues, "CUSTOMER_COPY_MISSING", salesItemId);
    }
    if (!hasCustomerContent(item.readiness.customerImage)) {
      addIssue(issues, "CUSTOMER_IMAGE_MISSING", salesItemId);
    }
  }

  return { ready: issues.length === 0, issues };
}

export function createMenuVersionDraft(input: {
  menuVersionId: string;
  versionNumber: number;
  title: string;
  layoutTemplateId: string;
  items: readonly MenuVersionItem[];
  actorId: string;
  occurredAt: string;
}): MenuVersion {
  assertIdentity(input.menuVersionId);
  assertIdentity(input.actorId);
  if (!Number.isSafeInteger(input.versionNumber) || input.versionNumber < 1) {
    invalid("INVALID_MENU_VERSION_INPUT");
  }
  if (!isCanonicalTimestamp(input.occurredAt)) invalid("INVALID_MENU_VERSION_TIMESTAMP");
  return {
    menuVersionId: input.menuVersionId,
    versionNumber: input.versionNumber,
    state: "draft",
    title: input.title,
    layoutTemplateId: input.layoutTemplateId,
    items: cloneItems(input.items),
    effectiveAt: null,
    publishedAt: null,
    retiredAt: null,
    auditTrail: [{ action: "created", actorId: input.actorId, occurredAt: input.occurredAt }],
  };
}

export function replaceMenuVersionDraftContent(
  version: MenuVersion,
  content: Pick<MenuVersion, "title" | "layoutTemplateId" | "items">,
  actorId: string,
  occurredAt: string,
): MenuVersion {
  if (version.state !== "draft") invalid("INVALID_MENU_VERSION_TRANSITION");
  return transition(version, "draft", "draft_content_replaced", actorId, occurredAt, {
    title: content.title,
    layoutTemplateId: content.layoutTemplateId,
    items: cloneItems(content.items),
  });
}

export function submitMenuVersionForReview(
  version: MenuVersion,
  actorId: string,
  occurredAt: string,
): MenuVersion {
  if (version.state !== "draft") invalid("INVALID_MENU_VERSION_TRANSITION");
  const structuralIssues = evaluateMenuApprovalReadiness(version).issues
    .filter(({ code }) => STRUCTURAL_ISSUES.has(code));
  if (structuralIssues.length > 0) invalid("MENU_VERSION_NOT_READY_FOR_REVIEW");
  if (version.title.trim() === "" || version.layoutTemplateId.trim() === "") {
    invalid("MENU_VERSION_NOT_READY_FOR_REVIEW");
  }
  return transition(version, "review", "submitted_for_review", actorId, occurredAt);
}

export function approveMenuVersion(
  version: MenuVersion,
  actorId: string,
  occurredAt: string,
): MenuVersion {
  if (version.state !== "review") invalid("INVALID_MENU_VERSION_TRANSITION");
  if (!evaluateMenuApprovalReadiness(version).ready) invalid("MENU_VERSION_NOT_READY_FOR_APPROVAL");
  return transition(version, "approved", "approved", actorId, occurredAt);
}

export function withdrawMenuVersionReview(
  version: MenuVersion,
  actorId: string,
  occurredAt: string,
): MenuVersion {
  if (version.state !== "review") invalid("INVALID_MENU_VERSION_TRANSITION");
  return transition(version, "draft", "review_withdrawn", actorId, occurredAt);
}

export function scheduleMenuVersion(
  version: MenuVersion,
  actorId: string,
  occurredAt: string,
  effectiveAt: string,
): MenuVersion {
  if (version.state !== "approved") invalid("INVALID_MENU_VERSION_TRANSITION");
  if (!isCanonicalTimestamp(effectiveAt) || effectiveAt < occurredAt) {
    invalid("INVALID_MENU_VERSION_EFFECTIVE_AT");
  }
  return transition(version, "scheduled", "scheduled", actorId, occurredAt, { effectiveAt });
}

function publishedItem(item: MenuVersionItem): PublishedMenuItemSnapshot {
  return {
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
  };
}

export function publishMenuVersion(
  version: MenuVersion,
  actorId: string,
  occurredAt: string,
): { menuVersion: MenuVersion; snapshot: PublishedMenuSnapshot } {
  if (version.state !== "scheduled") invalid("INVALID_MENU_VERSION_TRANSITION");
  if (version.effectiveAt === null || occurredAt < version.effectiveAt) {
    invalid("INVALID_MENU_VERSION_EFFECTIVE_AT");
  }
  const menuVersion = transition(version, "published", "published", actorId, occurredAt, {
    publishedAt: occurredAt,
  });
  const snapshot: PublishedMenuSnapshot = {
    menuVersionId: menuVersion.menuVersionId,
    versionNumber: menuVersion.versionNumber,
    state: "published",
    title: menuVersion.title,
    layoutTemplateId: menuVersion.layoutTemplateId,
    effectiveAt: menuVersion.effectiveAt!,
    publishedAt: occurredAt,
    items: menuVersion.items.map(publishedItem),
  };
  return { menuVersion, snapshot };
}

export function retireMenuVersion(
  version: MenuVersion,
  actorId: string,
  occurredAt: string,
): MenuVersion {
  if (version.state !== "published") invalid("INVALID_MENU_VERSION_TRANSITION");
  return transition(version, "retired", "retired", actorId, occurredAt, { retiredAt: occurredAt });
}

export function projectCustomerMenu(snapshot: PublishedMenuSnapshot): CustomerMenu {
  const groups = new Map<string, PublishedMenuItemSnapshot[]>();
  for (const item of snapshot.items) {
    const group = groups.get(item.categoryId) ?? [];
    group.push(item);
    groups.set(item.categoryId, group);
  }
  const categories = [...groups.entries()]
    .map(([categoryId, items]) => ({
      categoryId,
      firstOrder: Math.min(...items.map(({ displayOrder }) => displayOrder)),
      items: [...items].sort((left, right) =>
        left.displayOrder - right.displayOrder || left.salesItemId.localeCompare(right.salesItemId)),
    }))
    .sort((left, right) => left.firstOrder - right.firstOrder || left.categoryId.localeCompare(right.categoryId))
    .map(({ categoryId, items }): CustomerMenuCategory => ({
      categoryId,
      items: items.map((item): CustomerMenuItem => ({
        salesItemId: item.salesItemId,
        customerName: item.customerName,
        customerDescription: item.customerDescription,
        imageAssetId: item.imageAssetId,
        customerPriceText: item.customerPriceText,
      })),
    }));
  return { menuVersionId: snapshot.menuVersionId, title: snapshot.title, categories };
}
