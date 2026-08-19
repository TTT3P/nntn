import { describe, expect, test } from "vitest";
import {
  approveMenuVersion,
  createMenuVersionDraft,
  publishMenuVersion,
  scheduleMenuVersion,
  submitMenuVersionForReview,
  withdrawMenuVersionReview,
  type MenuVersionItem,
} from "../../domain/menuProduction/menuVersion.ts";
import {
  LocalMenuVersionDocumentError,
  LocalMenuVersionStore,
  parseLocalMenuVersionDocument,
  type KeyValueStorage,
} from "./LocalMenuVersionStore.ts";

function item(): MenuVersionItem {
  return {
    salesItemId: "sales-1", recipeRevisionId: "revision-1", priceSetId: "price-set-1",
    salesItemPriceId: "sales-item-price-1",
    categoryId: "rice", displayOrder: 1, customerName: "ข้าวหน้าเนื้อ",
    customerDescription: null, imageAssetId: null, customerPriceText: "189",
    readiness: {
      recipeRevision: "approved", foodCostCoverage: "complete", salesConfiguration: "approved",
      price: "approved", kitchenSop: "complete", allergenReview: "approved",
      storageReview: "approved", shelfLifeReview: "approved", customerCopy: "ready",
      customerImage: "not_applicable",
    },
  };
}

function publishedDocument() {
  const draft = createMenuVersionDraft({
    menuVersionId: "menu-1", versionNumber: 1, title: "เมนู", layoutTemplateId: "a4-v1",
    items: [item()], actorId: "owner", occurredAt: "2026-08-17T01:00:00.000Z",
  });
  const review = submitMenuVersionForReview(draft, "owner", "2026-08-17T02:00:00.000Z");
  const approved = approveMenuVersion(review, "owner", "2026-08-17T03:00:00.000Z");
  const scheduled = scheduleMenuVersion(approved, "owner", "2026-08-17T04:00:00.000Z", "2026-08-17T04:00:00.000Z");
  const published = publishMenuVersion(scheduled, "owner", "2026-08-17T04:00:00.001Z");
  return { schemaVersion: "2.0.0" as const, menuVersion: published.menuVersion, publishedSnapshot: published.snapshot };
}

function memoryStorage(): KeyValueStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

describe("LocalMenuVersionStore", () => {
  test("round-trips a validated published document and its frozen snapshot", () => {
    const storage = memoryStorage();
    const store = new LocalMenuVersionStore(storage);
    const document = publishedDocument();

    store.save(document);

    expect(store.load()).toEqual(document);
    store.clear();
    expect(store.load()).toBeNull();
  });

  test("round-trips a review that was withdrawn to a new draft revision", () => {
    const storage = memoryStorage();
    const store = new LocalMenuVersionStore(storage);
    const draft = createMenuVersionDraft({
      menuVersionId: "menu-1", versionNumber: 1, title: "เมนู", layoutTemplateId: "a4-v1",
      items: [item()], actorId: "member", occurredAt: "2026-08-17T01:00:00.000Z",
    });
    const review = submitMenuVersionForReview(draft, "member", "2026-08-17T02:00:00.000Z");
    const withdrawn = withdrawMenuVersionReview(review, "member", "2026-08-17T03:00:00.000Z");
    const document = { schemaVersion: "2.0.0" as const, menuVersion: withdrawn, publishedSnapshot: null };

    store.save(document);

    expect(store.load()).toEqual(document);
  });

  test.each([
    { ...publishedDocument(), schemaVersion: "1.0.0" },
    { ...publishedDocument(), schemaVersion: "9.0.0" },
    { ...publishedDocument(), publishedSnapshot: null },
    {
      ...publishedDocument(),
      publishedSnapshot: { ...publishedDocument().publishedSnapshot, title: "tampered" },
    },
    {
      ...publishedDocument(),
      menuVersion: {
        ...publishedDocument().menuVersion,
        items: [{ ...item(), readiness: { ...item().readiness, price: "unknown" } }],
      },
    },
    {
      ...publishedDocument(),
      menuVersion: {
        ...publishedDocument().menuVersion,
        items: [{ ...item(), readiness: { ...item().readiness, price: "missing" } }],
      },
    },
    {
      ...publishedDocument(),
      menuVersion: {
        ...publishedDocument().menuVersion,
        auditTrail: publishedDocument().menuVersion.auditTrail.map((event, index, events) =>
          index === 1 ? { ...event, occurredAt: events[0]!.occurredAt } : event),
      },
    },
  ])("rejects invalid or internally inconsistent persisted data", (candidate) => {
    expect(() => parseLocalMenuVersionDocument(candidate)).toThrow(LocalMenuVersionDocumentError);
  });

  test("fails closed when stored JSON cannot be parsed", () => {
    const storage = memoryStorage();
    storage.values.set("nntn-cookbook:menu-production:v2", "{broken");
    expect(() => new LocalMenuVersionStore(storage).load()).toThrow(LocalMenuVersionDocumentError);
  });
});
