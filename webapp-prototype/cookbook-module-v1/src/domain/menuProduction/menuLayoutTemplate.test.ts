import { describe, expect, test } from "vitest";
import type { PublishedMenuSnapshot } from "./menuVersion.ts";
import {
  createMenuLayoutTemplate,
  MenuLayoutTemplateError,
  planCustomerMenuLayout,
  supportedMenuColumnCounts,
} from "./menuLayoutTemplate.ts";

function snapshot(itemCount = 3): PublishedMenuSnapshot {
  return {
    menuVersionId: "menu-version-001",
    versionNumber: 4,
    state: "published",
    title: "เมนูลูกค้า",
    layoutTemplateId: "legacy-layout-reference",
    effectiveAt: "2026-08-17T04:00:00.000Z",
    publishedAt: "2026-08-17T04:00:00.000Z",
    items: Array.from({ length: itemCount }, (_, index) => ({
      salesItemId: `sales-${index + 1}`,
      recipeRevisionId: `recipe-revision-${index + 1}`,
      priceSetId: `price-set-${index + 1}`,
      salesItemPriceId: `sales-item-price-${index + 1}`,
      categoryId: index < 6 ? "เมนูข้าว" : "ของทานเล่น",
      displayOrder: index + 1,
      customerName: `เมนูทดสอบ ${index + 1}`,
      customerDescription: index % 2 === 0 ? "คำอธิบายเมนูภาษาไทยแบบยาวสำหรับตรวจการจัดหน้า" : null,
      imageAssetId: null,
      customerPriceText: `${120 + index * 10}`,
    })),
  };
}

describe("Menu Layout Template", () => {
  test.each([
    ["A4", "portrait", 2, 1],
    ["A4", "landscape", 3, 1],
    ["A3", "portrait", 3, 1],
    ["A3", "landscape", 4, 1],
    ["A4", "portrait", 1, 2],
    ["A3", "landscape", 2, 2],
  ] as const)("accepts a bounded %s %s layout with %i columns and %i panels", (
    paperSize,
    orientation,
    columnCount,
    panelsPerSheet,
  ) => {
    const template = createMenuLayoutTemplate({
      templateId: `menu-${paperSize}-${orientation}-${columnCount}-${panelsPerSheet}`,
      revision: 1,
      paperSize,
      orientation,
      columnCount,
      panelsPerSheet,
      density: "comfortable",
    });

    expect(template).toMatchObject({ paperSize, orientation, columnCount, panelsPerSheet });
  });

  test.each([
    ["A4", "portrait", 3, 1],
    ["A4", "portrait", 2, 2],
    ["A4", "landscape", 4, 1],
    ["A3", "portrait", 4, 1],
    ["A3", "landscape", 3, 2],
    ["A4", "portrait", 0, 1],
    ["A4", "portrait", 1, 3],
  ] as const)("rejects unsupported %s %s layout with %i columns and %i panels", (
    paperSize,
    orientation,
    columnCount,
    panelsPerSheet,
  ) => {
    expect(() => createMenuLayoutTemplate({
      templateId: "invalid-layout",
      revision: 1,
      paperSize,
      orientation,
      columnCount,
      panelsPerSheet,
      density: "compact",
    })).toThrowError(MenuLayoutTemplateError);
  });

  test("rejects missing identity and invalid revision instead of applying defaults", () => {
    expect(() => createMenuLayoutTemplate({
      templateId: "",
      revision: 1,
      paperSize: "A4",
      orientation: "portrait",
      columnCount: 1,
      panelsPerSheet: 1,
      density: "comfortable",
    })).toThrowError("INVALID_MENU_LAYOUT_IDENTITY");
    expect(() => createMenuLayoutTemplate({
      templateId: "menu-a4",
      revision: 0,
      paperSize: "A4",
      orientation: "portrait",
      columnCount: 1,
      panelsPerSheet: 1,
      density: "comfortable",
    })).toThrowError("INVALID_MENU_LAYOUT_REVISION");
  });

  test.each([
    { paperSize: "A5" },
    { orientation: "diagonal" },
    { density: "tiny" },
  ])("rejects an unsupported runtime configuration instead of trusting TypeScript: $paperSize$orientation$density", (
    invalidFact,
  ) => {
    expect(() => createMenuLayoutTemplate({
      templateId: "forged-layout",
      revision: 1,
      paperSize: "A4",
      orientation: "portrait",
      columnCount: 1,
      panelsPerSheet: 1,
      density: "comfortable",
      ...invalidFact,
    } as never)).toThrowError("INVALID_MENU_LAYOUT_CONFIGURATION");
  });

  test("revalidates a forged template at the customer projection boundary", () => {
    expect(() => planCustomerMenuLayout(snapshot(), {
      templateId: "forged-layout",
      revision: 1,
      paperSize: "A5",
      orientation: "portrait",
      columnCount: 1,
      panelsPerSheet: 1,
      density: "comfortable",
    } as never)).toThrowError("INVALID_MENU_LAYOUT_CONFIGURATION");
  });

  test("rejects forged facts at the supported-column query boundary", () => {
    expect(() => supportedMenuColumnCounts({
      paperSize: "A5",
      orientation: "portrait",
      panelsPerSheet: 1,
    } as never)).toThrowError("INVALID_MENU_LAYOUT_CONFIGURATION");
  });

  test("renders repeated panels from customer-safe facts without mutating the frozen snapshot", () => {
    const source = snapshot(10);
    const before = structuredClone(source);
    const template = createMenuLayoutTemplate({
      templateId: "menu-a3-landscape-cut-two",
      revision: 2,
      paperSize: "A3",
      orientation: "landscape",
      columnCount: 2,
      panelsPerSheet: 2,
      density: "compact",
    });
    const plan = planCustomerMenuLayout(source, template);

    expect(plan).toMatchObject({
      menuVersionId: "menu-version-001",
      menuVersionNumber: 4,
      templateId: "menu-a3-landscape-cut-two",
      templateRevision: 2,
      requiresVisualOverflowCheck: true,
    });
    expect(plan.panels).toHaveLength(2);
    expect(plan.panels[0]).toEqual(plan.panels[1]);
    expect(plan.panels[0]).not.toBe(plan.panels[1]);
    expect(plan.panels[0]?.categories.flatMap(({ items }) => items).map(({ salesItemId }) => salesItemId))
      .toEqual(Array.from({ length: 10 }, (_, index) => `sales-${index + 1}`));
    expect(JSON.stringify(plan)).not.toMatch(/recipeRevision|priceSet|foodCost|overhead/ui);
    expect(source).toEqual(before);
  });

  test("keeps approved customer prices byte-equivalent across layout changes", () => {
    const source = snapshot(2);
    const portrait = planCustomerMenuLayout(source, createMenuLayoutTemplate({
      templateId: "portrait",
      revision: 1,
      paperSize: "A4",
      orientation: "portrait",
      columnCount: 1,
      panelsPerSheet: 1,
      density: "comfortable",
    }));
    const landscape = planCustomerMenuLayout(source, createMenuLayoutTemplate({
      templateId: "landscape",
      revision: 1,
      paperSize: "A3",
      orientation: "landscape",
      columnCount: 4,
      panelsPerSheet: 1,
      density: "compact",
    }));

    expect(portrait.panels[0]?.categories[0]?.items.map(({ customerPriceText }) => customerPriceText))
      .toEqual(landscape.panels[0]?.categories[0]?.items.map(({ customerPriceText }) => customerPriceText));
  });
});
