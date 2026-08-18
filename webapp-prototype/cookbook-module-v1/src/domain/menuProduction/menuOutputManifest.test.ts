import { describe, expect, test } from "vitest";
import { buildMenuOutputManifest } from "./menuOutputManifest.ts";
import type { PublishedMenuSnapshot } from "./menuVersion.ts";

function publishedSnapshot(): PublishedMenuSnapshot {
  return {
    menuVersionId: "menu-version-001",
    versionNumber: 1,
    state: "published",
    title: "เมนูลูกค้า",
    layoutTemplateId: "customer-a4-v1",
    effectiveAt: "2026-08-17T04:00:00.000Z",
    publishedAt: "2026-08-17T04:00:00.000Z",
    items: [{
      salesItemId: "sales-item-001",
      recipeRevisionId: "recipe-revision-001",
      priceSetId: "price-set-001",
      salesItemPriceId: "sales-item-price-001",
      categoryId: "rice",
      displayOrder: 1,
      customerName: "ข้าวหน้าเนื้อตุ๋น",
      customerDescription: null,
      imageAssetId: null,
      customerPriceText: "189",
    }],
  };
}

describe("buildMenuOutputManifest", () => {
  test("names every customer-output lane without exposing internal commercial facts", () => {
    const manifest = buildMenuOutputManifest(publishedSnapshot(), {
      publicMenuUrl: null,
      shareImageTemplateId: null,
      frontCounterTargetId: null,
      channelTargets: [],
    });

    expect(manifest.entries.map(({ kind }) => kind)).toEqual([
      "customer_web",
      "customer_print",
      "pdf_export",
      "share_image",
      "qr_web",
      "front_counter",
      "manual_channel_rollout",
    ]);
    expect(manifest.entries.find(({ kind }) => kind === "customer_web")?.state).toBe("ready_to_generate");
    expect(manifest.entries.find(({ kind }) => kind === "qr_web")?.issues).toEqual([
      "MISSING_PUBLIC_MENU_URL",
    ]);
    expect(JSON.stringify(manifest)).not.toMatch(/food.?cost|fee|overhead|margin|priceSet|recipeRevision/i);
  });

  test("keeps configured physical and channel outputs as explicit manual actions", () => {
    const manifest = buildMenuOutputManifest(publishedSnapshot(), {
      publicMenuUrl: "https://menu.example.test/v1",
      shareImageTemplateId: "share-square-v1",
      frontCounterTargetId: "counter-main",
      channelTargets: [{ targetId: "delivery-a", label: "Delivery A" }],
    });

    expect(manifest.entries.find(({ kind }) => kind === "share_image")).toMatchObject({
      state: "ready_to_generate",
      issues: [],
    });
    expect(manifest.entries.find(({ kind }) => kind === "front_counter")?.state).toBe("manual_action");
    expect(manifest.entries.find(({ kind }) => kind === "manual_channel_rollout")?.targets).toEqual([
      { targetId: "delivery-a", label: "Delivery A" },
    ]);
  });
});
