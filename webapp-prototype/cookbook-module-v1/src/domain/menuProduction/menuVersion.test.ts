import { describe, expect, test } from "vitest";
import {
  approveMenuVersion,
  createMenuVersionDraft,
  evaluateMenuApprovalReadiness,
  MenuVersionTransitionError,
  projectCustomerMenu,
  publishMenuVersion,
  replaceMenuVersionDraftContent,
  scheduleMenuVersion,
  submitMenuVersionForReview,
  withdrawMenuVersionReview,
  type MenuVersionItem,
} from "./menuVersion.ts";

const CREATED_AT = "2026-08-17T01:00:00.000Z";

function readyItem(overrides: Partial<MenuVersionItem> = {}): MenuVersionItem {
  return {
    salesItemId: "sales-item-001",
    recipeRevisionId: "recipe-revision-001",
    priceSetId: "price-set-front-counter",
    salesItemPriceId: "sales-item-price-front-counter-001",
    categoryId: "rice-dishes",
    displayOrder: 1,
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    customerDescription: "เนื้อตุ๋น เสิร์ฟพร้อมผักชีและน้ำจิ้มซีฟู้ด",
    imageAssetId: "image-001",
    customerPriceText: "189",
    readiness: {
      recipeRevision: "approved",
      foodCostCoverage: "complete",
      salesConfiguration: "approved",
      price: "approved",
      kitchenSop: "complete",
      allergenReview: "approved",
      storageReview: "approved",
      shelfLifeReview: "approved",
      customerCopy: "ready",
      customerImage: "ready",
    },
    ...overrides,
  };
}

function draft(items: readonly MenuVersionItem[] = [readyItem()]) {
  return createMenuVersionDraft({
    menuVersionId: "menu-version-001",
    versionNumber: 1,
    title: "เมนูหน้าร้านครัวกลาง",
    layoutTemplateId: "customer-a4-v1",
    items,
    actorId: "owner-tine",
    occurredAt: CREATED_AT,
  });
}

function approvedVersion() {
  const review = submitMenuVersionForReview(draft(), "owner-tine", "2026-08-17T02:00:00.000Z");
  return approveMenuVersion(review, "owner-tine", "2026-08-17T03:00:00.000Z");
}

describe("Menu Version", () => {
  test("moves through the explicit owner-controlled lifecycle", () => {
    const review = submitMenuVersionForReview(draft(), "owner-tine", "2026-08-17T02:00:00.000Z");
    const approved = approveMenuVersion(review, "owner-tine", "2026-08-17T03:00:00.000Z");
    const scheduled = scheduleMenuVersion(
      approved,
      "owner-tine",
      "2026-08-17T04:00:00.000Z",
      "2026-08-18T00:00:00.000Z",
    );
    const published = publishMenuVersion(scheduled, "owner-tine", "2026-08-18T00:00:00.000Z");

    expect(published.menuVersion.state).toBe("published");
    expect(published.menuVersion.auditTrail.map(({ action }) => action)).toEqual([
      "created",
      "submitted_for_review",
      "approved",
      "scheduled",
      "published",
    ]);
    expect(published.snapshot).toMatchObject({
      menuVersionId: "menu-version-001",
      state: "published",
      publishedAt: "2026-08-18T00:00:00.000Z",
      items: [{ customerName: "ข้าวหน้าเนื้อตุ๋น", customerPriceText: "189" }],
    });
  });

  test("requires strictly increasing audit timestamps", () => {
    expect(() => submitMenuVersionForReview(draft(), "owner-tine", CREATED_AT))
      .toThrowError("INVALID_MENU_VERSION_TIMESTAMP");
  });

  test("reports exact readiness issues instead of inventing missing evidence", () => {
    const item = readyItem({
      readiness: {
        ...readyItem().readiness,
        recipeRevision: "missing",
        foodCostCoverage: "missing",
        allergenReview: "missing",
        customerImage: "missing",
      },
    });

    expect(evaluateMenuApprovalReadiness(draft([item]))).toEqual({
      ready: false,
      issues: [
        { code: "RECIPE_REVISION_NOT_APPROVED", salesItemId: "sales-item-001" },
        { code: "FOOD_COST_COVERAGE_MISSING", salesItemId: "sales-item-001" },
        { code: "ALLERGEN_REVIEW_INCOMPLETE", salesItemId: "sales-item-001" },
        { code: "CUSTOMER_IMAGE_MISSING", salesItemId: "sales-item-001" },
      ],
    });
  });

  test("accepts explicitly bounded cost and reviews that do not apply", () => {
    const item = readyItem({
      customerDescription: null,
      imageAssetId: null,
      readiness: {
        ...readyItem().readiness,
        foodCostCoverage: "explicitly_bounded",
        customerCopy: "not_applicable",
        customerImage: "not_applicable",
      },
    });

    expect(evaluateMenuApprovalReadiness(draft([item]))).toEqual({ ready: true, issues: [] });
  });

  test.each([
    [[readyItem(), readyItem()], "DUPLICATE_SALES_ITEM"],
    [[readyItem({ salesItemId: " " })], "MISSING_SALES_ITEM_ID"],
    [[readyItem({ customerName: " " })], "MISSING_CUSTOMER_NAME"],
    [[readyItem({ customerPriceText: "0" })], "INVALID_CUSTOMER_PRICE"],
    [[readyItem({ customerPriceText: "189 THB" })], "INVALID_CUSTOMER_PRICE"],
    [[readyItem({ displayOrder: -1 })], "INVALID_DISPLAY_ORDER"],
  ] as const)("blocks structurally invalid menu content", (items, issueCode) => {
    const candidate = draft(items);
    expect(evaluateMenuApprovalReadiness(candidate).issues).toContainEqual({
      code: issueCode,
      salesItemId: issueCode === "MISSING_SALES_ITEM_ID" ? null : "sales-item-001",
    });
    expect(() => submitMenuVersionForReview(candidate, "owner-tine", "2026-08-17T02:00:00.000Z"))
      .toThrow(MenuVersionTransitionError);
  });

  test("allows review to expose evidence blockers but prevents owner approval", () => {
    const candidate = draft([readyItem({
      readiness: { ...readyItem().readiness, kitchenSop: "missing" },
    })]);
    const review = submitMenuVersionForReview(candidate, "owner-tine", "2026-08-17T02:00:00.000Z");

    expect(review.state).toBe("review");
    expect(() => approveMenuVersion(review, "owner-tine", "2026-08-17T03:00:00.000Z"))
      .toThrowError("MENU_VERSION_NOT_READY_FOR_APPROVAL");
  });

  test("withdraws a submitted review to an editable draft without mutating the review", () => {
    const review = submitMenuVersionForReview(draft(), "automation-pricing", "2026-08-17T02:00:00.000Z");
    const withdrawn = withdrawMenuVersionReview(
      review,
      "automation-pricing",
      "2026-08-17T03:00:00.000Z",
    );

    expect(review.state).toBe("review");
    expect(withdrawn).toMatchObject({
      state: "draft",
      title: review.title,
      items: review.items,
    });
    expect(withdrawn.auditTrail.map(({ action }) => action)).toEqual([
      "created",
      "submitted_for_review",
      "review_withdrawn",
    ]);
  });

  test("rejects invalid lifecycle jumps and timestamps", () => {
    expect(() => approveMenuVersion(draft(), "owner-tine", "2026-08-17T03:00:00.000Z"))
      .toThrowError("INVALID_MENU_VERSION_TRANSITION");
    expect(() => scheduleMenuVersion(
      approvedVersion(),
      "owner-tine",
      "2026-08-17T04:00:00.000Z",
      "2026-08-17T03:59:59.000Z",
    )).toThrowError("INVALID_MENU_VERSION_EFFECTIVE_AT");
  });

  test("keeps published content immutable and does not mutate transition inputs", () => {
    const scheduled = scheduleMenuVersion(
      approvedVersion(),
      "owner-tine",
      "2026-08-17T04:00:00.000Z",
      "2026-08-18T00:00:00.000Z",
    );
    const before = structuredClone(scheduled);
    const published = publishMenuVersion(scheduled, "owner-tine", "2026-08-18T00:00:00.000Z");

    expect(scheduled).toEqual(before);
    expect(() => replaceMenuVersionDraftContent(
      published.menuVersion,
      { title: "ชื่อใหม่", layoutTemplateId: "new-template", items: [readyItem()] },
      "owner-tine",
      "2026-08-18T01:00:00.000Z",
    )).toThrowError("INVALID_MENU_VERSION_TRANSITION");
  });

  test("projects only customer-facing facts in deterministic category and item order", () => {
    const items = [
      readyItem({ salesItemId: "sales-item-002", categoryId: "sides", displayOrder: 2, customerName: "เกี๊ยวทอด", customerPriceText: "89" }),
      readyItem({ salesItemId: "sales-item-003", categoryId: "rice-dishes", displayOrder: 2, customerName: "ข้าวกะเพรา", customerPriceText: "169" }),
      readyItem({ displayOrder: 1 }),
    ];
    const review = submitMenuVersionForReview(draft(items), "owner-tine", "2026-08-17T02:00:00.000Z");
    const approved = approveMenuVersion(review, "owner-tine", "2026-08-17T03:00:00.000Z");
    const scheduled = scheduleMenuVersion(approved, "owner-tine", "2026-08-17T04:00:00.000Z", "2026-08-18T00:00:00.000Z");
    const { snapshot } = publishMenuVersion(scheduled, "owner-tine", "2026-08-18T00:00:00.000Z");

    expect(projectCustomerMenu(snapshot)).toEqual({
      menuVersionId: "menu-version-001",
      title: "เมนูหน้าร้านครัวกลาง",
      categories: [
        {
          categoryId: "rice-dishes",
          items: [
            expect.objectContaining({ customerName: "ข้าวหน้าเนื้อตุ๋น", customerPriceText: "189" }),
            expect.objectContaining({ customerName: "ข้าวกะเพรา", customerPriceText: "169" }),
          ],
        },
        {
          categoryId: "sides",
          items: [expect.objectContaining({ customerName: "เกี๊ยวทอด", customerPriceText: "89" })],
        },
      ],
    });
    expect(JSON.stringify(projectCustomerMenu(snapshot))).not.toMatch(/recipeRevision|priceSet|readiness|foodCost|overhead|margin/u);
  });
});
