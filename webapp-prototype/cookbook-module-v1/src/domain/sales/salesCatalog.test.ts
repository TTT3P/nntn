import { describe, expect, it } from "vitest";
import {
  approveSalesItem,
  createSalesItem,
  evaluateSalesItemApprovalReadiness,
  parseSalesCatalogSnapshot,
  reopenSalesItemDraft,
  replaceSalesItemDraft,
  retireSalesItem,
  SalesCatalogError,
  type SalesActor,
  type SalesItem,
  type SalesItemRecipeEvidence,
} from "./salesCatalog.ts";

const owner: SalesActor = { actorId: "owner-1", authority: "owner" };
const automation: SalesActor = { actorId: "automation-1", authority: "automation" };

function resolvedEvidence(overrides: Partial<SalesItemRecipeEvidence> = {}): SalesItemRecipeEvidence {
  return {
    recipeMasterRef: "RCP-001",
    masterResolved: true,
    configurationRequired: false,
    recipeConfigurationRef: null,
    configurationResolved: true,
    ...overrides,
  };
}

function draft(overrides: Partial<Parameters<typeof createSalesItem>[0]> = {}): SalesItem {
  return createSalesItem({
    salesItemId: "sales-item-1",
    code: "STEW-RICE",
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    description: null,
    recipeMasterRef: "RCP-001",
    recipeConfigurationRef: null,
    actor: owner,
    occurredAt: "2026-08-18T01:00:00.000Z",
    ...overrides,
  });
}

describe("Sales Catalog", () => {
  it("creates a branch-agnostic draft with stable identity and defensive audit state", () => {
    const actor = { ...automation };
    const item = draft({ actor });
    actor.actorId = "mutated-outside";

    expect(item).toMatchObject({
      salesItemId: "sales-item-1",
      code: "STEW-RICE",
      state: "draft",
      revision: 1,
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: null,
      createdAt: "2026-08-18T01:00:00.000Z",
      updatedAt: "2026-08-18T01:00:00.000Z",
    });
    expect(item).not.toHaveProperty("branchId");
    expect(item).not.toHaveProperty("channelId");
    expect(item).not.toHaveProperty("customerPriceText");
    expect(item.auditTrail).toEqual([{
      action: "created",
      actorId: "automation-1",
      occurredAt: "2026-08-18T01:00:00.000Z",
      revision: 1,
    }]);
  });

  it("replaces draft content while preserving identity and immutable code", () => {
    const original = draft();
    const updated = replaceSalesItemDraft(original, {
      customerName: "ข้าวหน้าเนื้อตุ๋นพิเศษ",
      description: "เสิร์ฟพร้อมน้ำจิ้ม",
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: "portion-200g",
    }, automation, "2026-08-18T01:01:00.000Z");

    expect(updated).toMatchObject({
      salesItemId: original.salesItemId,
      code: original.code,
      customerName: "ข้าวหน้าเนื้อตุ๋นพิเศษ",
      recipeConfigurationRef: "portion-200g",
      state: "draft",
      revision: 2,
      updatedAt: "2026-08-18T01:01:00.000Z",
    });
    expect(original).toMatchObject({ revision: 1, customerName: "ข้าวหน้าเนื้อตุ๋น" });
  });

  it("evaluates exact Recipe reference evidence without pinning a Recipe Revision", () => {
    const item = draft({ recipeConfigurationRef: "portion-200g" });

    expect(evaluateSalesItemApprovalReadiness(item, resolvedEvidence({
      configurationRequired: true,
      recipeConfigurationRef: "portion-200g",
    }))).toEqual({ ready: true, issues: [] });
    expect(item).not.toHaveProperty("recipeRevisionRef");
  });

  it("fails closed when a required Recipe Configuration is missing", () => {
    const readiness = evaluateSalesItemApprovalReadiness(draft(), resolvedEvidence({
      configurationRequired: true,
      recipeConfigurationRef: null,
      configurationResolved: false,
    }));

    expect(readiness).toEqual({
      ready: false,
      issues: ["RECIPE_CONFIGURATION_REQUIRED"],
    });
  });

  it.each([
    [resolvedEvidence({ recipeMasterRef: "RCP-999" }), "RECIPE_MASTER_REFERENCE_MISMATCH"],
    [resolvedEvidence({ masterResolved: false }), "RECIPE_MASTER_UNRESOLVED"],
    [resolvedEvidence({ configurationRequired: true, recipeConfigurationRef: "portion-100g" }), "RECIPE_CONFIGURATION_REFERENCE_MISMATCH"],
    [resolvedEvidence({ configurationRequired: true, recipeConfigurationRef: "portion-200g", configurationResolved: false }), "RECIPE_CONFIGURATION_UNRESOLVED"],
  ] as const)("rejects stale or unresolved Recipe evidence", (evidence, issue) => {
    const item = draft({ recipeConfigurationRef: evidence.configurationRequired ? "portion-200g" : null });
    expect(evaluateSalesItemApprovalReadiness(item, evidence)).toEqual({
      ready: false,
      issues: [issue],
    });
  });

  it("requires owner authority for approval, reopening and retirement", () => {
    const item = draft();
    expect(() => approveSalesItem(item, resolvedEvidence(), automation, "2026-08-18T01:01:00.000Z"))
      .toThrowError(expect.objectContaining({ code: "SALES_CATALOG_APPROVAL_FORBIDDEN" }));

    const approved = approveSalesItem(item, resolvedEvidence(), owner, "2026-08-18T01:01:00.000Z");
    expect(() => reopenSalesItemDraft(approved, automation, "2026-08-18T01:02:00.000Z"))
      .toThrowError(expect.objectContaining({ code: "SALES_CATALOG_TRANSITION_FORBIDDEN" }));
    expect(() => retireSalesItem(approved, automation, "2026-08-18T01:02:00.000Z"))
      .toThrowError(expect.objectContaining({ code: "SALES_CATALOG_TRANSITION_FORBIDDEN" }));
  });

  it("requires reopening before editing an approved or retired item", () => {
    const approved = approveSalesItem(
      draft(),
      resolvedEvidence(),
      owner,
      "2026-08-18T01:01:00.000Z",
    );
    const replacement = {
      customerName: "ชื่อใหม่",
      description: null,
      recipeMasterRef: "RCP-002",
      recipeConfigurationRef: null,
    };

    expect(() => replaceSalesItemDraft(approved, replacement, owner, "2026-08-18T01:02:00.000Z"))
      .toThrowError(expect.objectContaining({ code: "SALES_CATALOG_DRAFT_REQUIRED" }));
    const retired = retireSalesItem(approved, owner, "2026-08-18T01:02:00.000Z");
    expect(() => replaceSalesItemDraft(retired, replacement, owner, "2026-08-18T01:03:00.000Z"))
      .toThrowError(expect.objectContaining({ code: "SALES_CATALOG_DRAFT_REQUIRED" }));

    const reopened = reopenSalesItemDraft(retired, owner, "2026-08-18T01:03:00.000Z");
    expect(replaceSalesItemDraft(reopened, replacement, owner, "2026-08-18T01:04:00.000Z"))
      .toMatchObject({ state: "draft", revision: 5, code: "STEW-RICE", customerName: "ชื่อใหม่" });
  });

  it("does not allow direct retired-to-approved transition", () => {
    const retired = retireSalesItem(draft(), owner, "2026-08-18T01:01:00.000Z");
    expect(() => approveSalesItem(retired, resolvedEvidence(), owner, "2026-08-18T01:02:00.000Z"))
      .toThrowError(expect.objectContaining({ code: "SALES_CATALOG_DRAFT_REQUIRED" }));
  });

  it("requires strictly increasing transition timestamps", () => {
    expect(() => approveSalesItem(
      draft(),
      resolvedEvidence(),
      owner,
      "2026-08-18T01:00:00.000Z",
    )).toThrowError(expect.objectContaining({ code: "SALES_CATALOG_INVALID_TIMESTAMP" }));
  });

  it.each([
    ["duplicate Sales Item IDs", (second: SalesItem) => ({ ...second, salesItemId: "sales-item-1", code: "SECOND" }), "SALES_CATALOG_DUPLICATE_ID"],
    ["duplicate immutable codes", (second: SalesItem) => ({ ...second, code: "STEW-RICE" }), "SALES_CATALOG_DUPLICATE_CODE"],
  ] as const)("rejects %s in a parsed catalog snapshot", (_label, mutate, code) => {
    const second = draft({
      salesItemId: "sales-item-2",
      code: "SECOND",
      occurredAt: "2026-08-18T01:00:01.000Z",
    });
    expect(() => parseSalesCatalogSnapshot([draft(), mutate(second)]))
      .toThrowError(expect.objectContaining({ code }));
  });

  it("rejects unknown fields and impossible lifecycle history when restoring", () => {
    expect(() => parseSalesCatalogSnapshot([{ ...draft(), branchId: "must-not-exist" }]))
      .toThrowError(SalesCatalogError);

    const impossible = { ...structuredClone(draft()), state: "approved" as const };
    expect(() => parseSalesCatalogSnapshot([impossible]))
      .toThrowError(expect.objectContaining({ code: "SALES_CATALOG_INVALID_SNAPSHOT" }));
  });
});
