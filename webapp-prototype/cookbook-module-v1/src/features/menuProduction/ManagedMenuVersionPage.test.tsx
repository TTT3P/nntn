import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { calculatePriceProposal, type PricingScenarioInput } from "../../domain/pricing/priceSet.ts";
import type { ManagedBranchCommercialSnapshot } from "../../data/commercial/SupabaseBranchCommercialClient.ts";
import type { ManagedMenuVersion, ManagedMenuVersionSnapshot } from "../../data/commercial/SupabaseMenuVersionClient.ts";
import type { ManagedPriceSet, ManagedSalesItemPrice } from "../../data/commercial/SupabasePricingClient.ts";
import type { MenuVersionItem } from "../../domain/menuProduction/menuVersion.ts";
import { ManagedBranchCommercialContext, type ManagedBranchCommercialContextValue } from "../branches/ManagedBranchCommercialContext.ts";
import { ManagedCommercialFoundationContext, type ManagedCommercialFoundationContextValue } from "../branches/ManagedCommercialFoundationContext.ts";
import { ManagedPricingContext, type ManagedPricingContextValue } from "../pricing/ManagedPricingContext.ts";
import { ManagedSalesCatalogContext, type ManagedSalesCatalogContextValue } from "../salesCatalog/ManagedSalesCatalogContext.ts";
import { ManagedMenuVersionContext, type ManagedMenuVersionContextValue } from "./ManagedMenuVersionContext.ts";
import { ManagedMenuVersionPage } from "./ManagedMenuVersionPage.tsx";

const branchId = "018f3f98-1111-7222-8333-123456789abc";
const channelId = "018f3f98-2222-7333-8444-123456789abc";
const salesItemId = "018f3f98-3333-7444-8555-123456789abc";
const priceSetId = "018f3f98-4444-7555-8666-123456789abc";
const salesItemPriceId = "018f3f98-5555-7666-8777-123456789abc";
const assignmentId = "018f3f98-6666-7777-8888-123456789abc";
const configurationId = "018f3f98-7777-7888-8999-123456789abc";
const menuVersionId = "018f3f98-8888-7999-8aaa-123456789abc";
const actorId = "018f3f98-9999-7aaa-8bbb-123456789abc";
const createdAt = "2026-08-19T01:00:00.000Z";
const roundingPolicy = { kind: "chosen_ending", endingDigit: "9" } as const;

const scenario: PricingScenarioInput = {
  recipeCostThbText: "72",
  adjustments: [],
  targets: {
    targetFoodCostPercentText: "30",
    minimumContributionThbText: null,
    minimumLoadedMarginPercentText: null,
  },
};

const priceSet: ManagedPriceSet = {
  priceSetId,
  code: "MAIN-DINEIN",
  name: "หน้าร้าน สาขาหลัก",
  branchId,
  channelId,
  currency: "THB",
  roundingPolicy,
  state: "active",
  revision: 2,
  createdAt,
  updatedAt: "2026-08-19T01:00:00.001Z",
  auditTrail: [],
};

const itemPrice: ManagedSalesItemPrice = {
  salesItemPriceId,
  priceSetId,
  salesItemId,
  recipeRevisionRef: "RCP-001@7",
  costSnapshotRef: "COST-001",
  state: "approved",
  scenario,
  roundingPolicy,
  calculation: calculatePriceProposal(scenario, roundingPolicy),
  manualOverride: null,
  approvedPriceText: "249",
  revision: 3,
  createdAt,
  updatedAt: "2026-08-19T01:00:00.002Z",
  auditTrail: [],
};

const commercialSnapshot: ManagedBranchCommercialSnapshot = {
  assignments: [{
    assignmentId,
    branchId,
    state: "approved",
    effectiveFrom: "2026-08-01T00:00:00.000Z",
    salesItemIds: [salesItemId],
    revision: 2,
    auditTrail: [],
    createdAt,
    updatedAt: "2026-08-19T01:00:00.001Z",
  }],
  configurations: [{
    configurationId,
    assignmentId,
    branchId,
    channelId,
    state: "approved",
    effectiveFrom: "2026-08-01T00:00:00.000Z",
    channelAdjustments: [{ adjustmentId: "fee", label: "ค่าช่องทาง", kind: "percent_of_sales", valueText: "5" }],
    overheadScenario: { kind: "percent_of_sales", percentText: "3" },
    revision: 2,
    auditTrail: [],
    createdAt,
    updatedAt: "2026-08-19T01:00:00.001Z",
  }],
};

const readyItem: MenuVersionItem = {
  salesItemId,
  recipeRevisionId: "RCP-001@7",
  priceSetId,
  salesItemPriceId,
  categoryId: "เมนูข้าว",
  displayOrder: 0,
  customerName: "ข้าวหน้าเนื้อตุ๋น",
  customerDescription: "สูตรครัวกลาง",
  imageAssetId: null,
  customerPriceText: "249",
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
    customerImage: "not_applicable",
  },
};

function version(state: ManagedMenuVersion["state"], item = readyItem): ManagedMenuVersion {
  return {
    menuVersionId,
    versionNumber: 1,
    state,
    title: "เมนูหน้าร้าน",
    layoutTemplateId: "menu-standard",
    items: [structuredClone(item)],
    effectiveAt: state === "scheduled" || state === "published" || state === "retired"
      ? "2020-01-01T00:00:00.000Z" : null,
    publishedAt: state === "published" || state === "retired" ? "2020-01-01T00:00:00.001Z" : null,
    retiredAt: state === "retired" ? "2020-01-01T00:00:00.002Z" : null,
    auditTrail: [{ action: "created", actorId, occurredAt: createdAt }],
    revision: state === "draft" ? 1 : 3,
    createdAt,
    updatedAt: "2026-08-19T01:00:00.003Z",
  };
}

function lifecycleVersions(): readonly ManagedMenuVersion[] {
  return (["draft", "review", "approved", "scheduled", "published"] as const).map((state, index) => ({
    ...version(state),
    menuVersionId: `018f3f98-8888-7999-8aaa-${String(index + 1).padStart(12, "0")}`,
    title: `เมนู ${state}`,
  }));
}

afterEach(cleanup);

function menuContext(overrides: Partial<ManagedMenuVersionContextValue> = {}): ManagedMenuVersionContextValue {
  return { phase: "ready", operation: "idle", snapshot: { versions: [], publications: [] }, errorCode: null, refresh: vi.fn(async () => undefined), execute: vi.fn(async () => undefined), ...overrides };
}

function pricingContext(overrides: Partial<ManagedPricingContextValue> = {}): ManagedPricingContextValue {
  return { phase: "ready", operation: "idle", snapshot: { priceSets: [priceSet], salesItemPrices: [itemPrice] }, errorCode: null, refresh: vi.fn(async () => undefined), execute: vi.fn(async () => undefined), ...overrides };
}

function catalogContext(overrides: Partial<ManagedSalesCatalogContextValue> = {}): ManagedSalesCatalogContextValue {
  return { phase: "ready", operation: "idle", items: [{ salesItemId, code: "STEW-RICE", customerName: "ข้าวหน้าเนื้อตุ๋น", description: "สูตรครัวกลาง", recipeMasterRef: "RCP-001", recipeConfigurationRef: null, state: "approved", revision: 2, createdAt, updatedAt: createdAt, auditTrail: [] }], errorCode: null, refresh: vi.fn(async () => undefined), create: vi.fn(async () => undefined), replaceDraft: vi.fn(async () => undefined), approve: vi.fn(async () => undefined), reopen: vi.fn(async () => undefined), retire: vi.fn(async () => undefined), ...overrides };
}

function commercialContext(overrides: Partial<ManagedBranchCommercialContextValue> = {}): ManagedBranchCommercialContextValue {
  return { phase: "ready", operation: "idle", snapshot: commercialSnapshot, errorCode: null, refresh: vi.fn(async () => undefined), execute: vi.fn(async () => undefined), ...overrides };
}

function foundationContext(overrides: Partial<ManagedCommercialFoundationContextValue> = {}): ManagedCommercialFoundationContextValue {
  return { phase: "ready", operation: "idle", snapshot: { schemaVersion: "1.0.0", members: [{ authUserId: actorId, role: "owner", createdAt }], branches: [{ branchId, branchCode: "MAIN", displayName: "สาขาหลัก", revision: 1, createdAt, updatedAt: createdAt }], channels: [{ channelId, channelCode: "DINEIN", displayName: "หน้าร้าน", revision: 1, createdAt, updatedAt: createdAt }] }, readiness: { ready: true, issues: [] }, errorCode: null, refresh: vi.fn(async () => undefined), upsertBranch: vi.fn(async () => undefined), upsertChannel: vi.fn(async () => undefined), ...overrides };
}

type RenderPageOptions = {
  readonly menu?: ManagedMenuVersionContextValue;
  readonly pricing?: ManagedPricingContextValue;
  readonly catalog?: ManagedSalesCatalogContextValue;
  readonly commercial?: ManagedBranchCommercialContextValue;
  readonly foundation?: ManagedCommercialFoundationContextValue;
  readonly print?: boolean;
};

function menuPage({
  menu = menuContext(), pricing = pricingContext(), catalog = catalogContext(),
  commercial = commercialContext(), foundation = foundationContext(), print = false,
}: RenderPageOptions = {}) {
  const page = <ManagedCommercialFoundationContext.Provider value={foundation}><ManagedSalesCatalogContext.Provider value={catalog}><ManagedPricingContext.Provider value={pricing}><ManagedBranchCommercialContext.Provider value={commercial}><ManagedMenuVersionContext.Provider value={menu}><ManagedMenuVersionPage print={print} /></ManagedMenuVersionContext.Provider></ManagedBranchCommercialContext.Provider></ManagedPricingContext.Provider></ManagedSalesCatalogContext.Provider></ManagedCommercialFoundationContext.Provider>;
  return <MemoryRouter initialEntries={[print ? `/menus/${menuVersionId}/print` : "/menus/managed"]}><Routes><Route path={print ? "/menus/:menuVersionId/print" : "/menus/:menuVersionId"} element={page} /></Routes></MemoryRouter>;
}

function renderPage(options: RenderPageOptions = {}) {
  return render(menuPage(options));
}

function primeMutationForms(): void {
  const creation = screen.getByRole("heading", { name: "สร้าง Menu Version" }).closest("section")!;
  fireEvent.change(within(creation).getByLabelText("ชื่อเวอร์ชัน"), { target: { value: "เมนูทดสอบ" } });
  fireEvent.change(within(creation).getByLabelText("ชุดเมนูสาขา"), { target: { value: assignmentId } });
  fireEvent.change(within(creation).getByLabelText("Price Set"), { target: { value: priceSetId } });
  fireEvent.click(within(creation).getByLabelText(/ข้าวหน้าเนื้อตุ๋น/u));
  fireEvent.change(screen.getByDisplayValue("เมนู draft"), { target: { value: "เมนู draft แก้ไข" } });
  fireEvent.change(screen.getByLabelText("เวลาเริ่มเผยแพร่"), { target: { value: "2099-01-01T00:00" } });
  expect(screen.getByRole("button", { name: "สร้างแบบร่าง" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "บันทึกแบบร่าง" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "ตั้งเวลา" })).toBeEnabled();
}

test("creates a fail-closed draft from an approved branch, configuration, Price Set, and price", async () => {
  const menu = menuContext();
  renderPage({ menu });
  const section = screen.getByRole("heading", { name: "สร้าง Menu Version" }).closest("section")!;
  fireEvent.change(within(section).getByLabelText("ชื่อเวอร์ชัน"), { target: { value: "เมนูหน้าร้าน กันยายน" } });
  fireEvent.change(within(section).getByLabelText("ชุดเมนูสาขา"), { target: { value: assignmentId } });
  fireEvent.change(within(section).getByLabelText("Price Set"), { target: { value: priceSetId } });
  fireEvent.click(within(section).getByLabelText(/ข้าวหน้าเนื้อตุ๋น/u));
  fireEvent.click(within(section).getByRole("button", { name: "สร้างแบบร่าง" }));
  await waitFor(() => expect(menu.execute).toHaveBeenCalledWith(expect.objectContaining({
    kind: "create",
    title: "เมนูหน้าร้าน กันยายน",
    layoutTemplateId: "menu-standard",
    items: [expect.objectContaining({
      salesItemId,
      priceSetId,
      salesItemPriceId,
      customerPriceText: "249",
      readiness: expect.objectContaining({ recipeRevision: "missing", foodCostCoverage: "missing", salesConfiguration: "approved", price: "approved", kitchenSop: "missing" }),
    })],
  })));
});

test("does not offer an active Price Set without an approved matching configuration", () => {
  renderPage({ commercial: commercialContext({ snapshot: { ...commercialSnapshot, configurations: [] } }) });
  fireEvent.change(screen.getByLabelText("ชุดเมนูสาขา"), { target: { value: assignmentId } });
  expect(screen.getByLabelText("Price Set")).toHaveValue("");
  expect(screen.queryByRole("option", { name: priceSet.name })).not.toBeInTheDocument();
});

test("saves explicit readiness attestations before review", async () => {
  const draft = version("draft", { ...readyItem, readiness: { ...readyItem.readiness, recipeRevision: "missing", kitchenSop: "missing" } });
  const menu = menuContext({ snapshot: { versions: [draft], publications: [] } });
  renderPage({ menu });
  const editor = screen.getByText("ข้าวหน้าเนื้อตุ๋น").closest("form")!;
  fireEvent.change(within(editor).getByLabelText("Recipe Revision"), { target: { value: "approved" } });
  fireEvent.change(within(editor).getByLabelText("SOP ครัว"), { target: { value: "complete" } });
  expect(within(editor).getByRole("button", { name: "ส่งตรวจ" })).toBeDisabled();
  fireEvent.click(within(editor).getByRole("button", { name: "บันทึกแบบร่าง" }));
  await waitFor(() => expect(menu.execute).toHaveBeenCalledWith(expect.objectContaining({
    kind: "replace_draft",
    menuVersionId,
    expectedRevision: 1,
    items: [expect.objectContaining({ readiness: expect.objectContaining({ recipeRevision: "approved", kitchenSop: "complete" }) })],
  })));
});

test("blocks approval while any owner attestation remains missing", () => {
  const review = version("review", { ...readyItem, readiness: { ...readyItem.readiness, allergenReview: "missing" } });
  renderPage({ menu: menuContext({ snapshot: { versions: [review], publications: [] } }) });
  expect(screen.getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
  expect(screen.getByText(/ยังอนุมัติไม่ได้/u)).toBeVisible();
});

test("shows an owner approval queue and can withdraw a review back to draft", async () => {
  const menu = menuContext({ snapshot: { versions: [version("review")], publications: [] } });
  renderPage({ menu });

  expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติเมนู" })).toBeVisible();
  expect(screen.getByText("1 เวอร์ชันรอตรวจ")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "ถอนส่งตรวจ" }));

  await waitFor(() => expect(menu.execute).toHaveBeenCalledWith({
    kind: "withdraw_review",
    menuVersionId,
    expectedRevision: 3,
  }));
});

test("shows an explicit empty menu approval queue", () => {
  renderPage();
  expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติเมนู" })).toBeVisible();
  expect(screen.getByText("ไม่มี Menu Version ที่รอตรวจ")).toBeVisible();
});

test("keeps the customer-menu print destination visible before and after publication", () => {
  const view = renderPage();
  expect(screen.getByRole("heading", { name: "เมนูลูกค้าและงานพิมพ์" })).toBeVisible();
  expect(screen.getByText("ยังพิมพ์เมนูลูกค้าไม่ได้")).toBeVisible();

  const publication: ManagedMenuVersionSnapshot["publications"][number] = {
    menuVersionId,
    versionNumber: 1,
    state: "published",
    title: "เมนูหน้าร้าน",
    layoutTemplateId: "menu-standard",
    effectiveAt: "2020-01-01T00:00:00.000Z",
    publishedAt: "2020-01-01T00:00:00.001Z",
    items: [{ ...readyItem }],
  };
  view.rerender(menuPage({ menu: menuContext({ snapshot: { versions: [version("published")], publications: [publication] } }) }));
  expect(screen.getByRole("link", { name: "ดูและพิมพ์" })).toHaveAttribute(
    "href",
    `/menus/${menuVersionId}/print`,
  );
});

test.each([
  ["Price Set retired", pricingContext({ snapshot: { priceSets: [{ ...priceSet, state: "retired" }], salesItemPrices: [itemPrice] } }), commercialContext()],
  ["assignment missing", pricingContext(), commercialContext({ snapshot: { ...commercialSnapshot, assignments: [] } })],
  ["channel configuration missing", pricingContext(), commercialContext({ snapshot: { ...commercialSnapshot, configurations: [] } })],
] as const)("blocks approval when current dependency is %s", (_case, pricing, commercial) => {
  renderPage({
    menu: menuContext({ snapshot: { versions: [version("review")], publications: [] } }),
    pricing,
    commercial,
  });
  expect(screen.getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
  expect(screen.getByText(/dependency ก่อนดำเนินการต่อ/u)).toBeVisible();
});

test("executes owner lifecycle commands with current revisions", async () => {
  const cases = [
    ["review", "เจ้าของอนุมัติ", { kind: "approve", menuVersionId, expectedRevision: 3 }],
    ["published", "เลิกใช้เวอร์ชันนี้", { kind: "retire", menuVersionId, expectedRevision: 3 }],
  ] as const;
  for (const [state, buttonName, command] of cases) {
    cleanup();
    const menu = menuContext({ snapshot: { versions: [version(state)], publications: [] } });
    renderPage({ menu });
    fireEvent.click(screen.getByRole("button", { name: buttonName }));
    await waitFor(() => expect(menu.execute).toHaveBeenCalledWith(command));
  }
});

test("publishes only after the scheduled effective time", async () => {
  const menu = menuContext({ snapshot: { versions: [version("scheduled")], publications: [] } });
  renderPage({ menu });
  fireEvent.click(screen.getByRole("button", { name: "เผยแพร่" }));
  await waitFor(() => expect(menu.execute).toHaveBeenCalledWith({ kind: "publish", menuVersionId, expectedRevision: 3 }));
});

test("blocks scheduled publication when a current dependency is no longer approved", () => {
  const menu = menuContext({ snapshot: { versions: [version("scheduled")], publications: [] } });
  const pricing = pricingContext({ snapshot: { priceSets: [{ ...priceSet, state: "retired" }], salesItemPrices: [itemPrice] } });
  renderPage({ menu, pricing });
  expect(screen.getByRole("button", { name: "เผยแพร่" })).toBeDisabled();
  expect(screen.getByText(/dependency ก่อนดำเนินการต่อ/u)).toBeVisible();
  expect(menu.execute).not.toHaveBeenCalled();
});

test.each(["menu", "pricing", "catalog", "commercial", "foundation"] as const)("disables every mutation while %s data is in flight", (busyContext) => {
  const versions = lifecycleVersions();
  const view = renderPage({ menu: menuContext({ snapshot: { versions, publications: [] } }) });
  primeMutationForms();
  const values = {
    menu: menuContext({ operation: busyContext === "menu" ? "saving" : "idle", snapshot: { versions, publications: [] } }),
    pricing: pricingContext({ operation: busyContext === "pricing" ? "saving" : "idle" }),
    catalog: catalogContext({ operation: busyContext === "catalog" ? "saving" : "idle" }),
    commercial: commercialContext({ operation: busyContext === "commercial" ? "saving" : "idle" }),
    foundation: foundationContext({ operation: busyContext === "foundation" ? "saving" : "idle" }),
  };
  view.rerender(menuPage(values));
  for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
  expect(values.menu.execute).not.toHaveBeenCalled();
});

test.each(["menu", "pricing", "catalog", "commercial", "foundation"] as const)("retains visible data but disables every mutation while %s is stale", async (staleContext) => {
  const versions = lifecycleVersions();
  const view = renderPage({ menu: menuContext({ snapshot: { versions, publications: [] } }) });
  primeMutationForms();
  const values = {
    menu: menuContext({ errorCode: staleContext === "menu" ? "MENU_VERSION_UNKNOWN_ERROR" : null, snapshot: { versions, publications: [] } }),
    pricing: pricingContext({ errorCode: staleContext === "pricing" ? "PRICING_UNKNOWN_ERROR" : null }),
    catalog: catalogContext({ errorCode: staleContext === "catalog" ? "SALES_CATALOG_UNKNOWN_ERROR" : null }),
    commercial: commercialContext({ errorCode: staleContext === "commercial" ? "BRANCH_COMMERCIAL_UNKNOWN_ERROR" : null }),
    foundation: foundationContext({ errorCode: staleContext === "foundation" ? "COMMERCIAL_FOUNDATION_UNKNOWN_ERROR" : null }),
  };
  view.rerender(menuPage(values));
  expect(screen.getByRole("alert")).toHaveTextContent(/ข้อมูลล่าสุดที่เคยโหลดได้/u);
  const retry = screen.getByRole("button", { name: "โหลดข้อมูลใหม่" });
  for (const button of screen.getAllByRole("button")) {
    if (button !== retry) expect(button).toBeDisabled();
  }
  fireEvent.click(retry);
  await waitFor(() => expect(values.menu.refresh).toHaveBeenCalledOnce());
  expect(values.pricing.refresh).toHaveBeenCalledOnce();
  expect(values.catalog.refresh).toHaveBeenCalledOnce();
  expect(values.commercial.refresh).toHaveBeenCalledOnce();
  expect(values.foundation.refresh).toHaveBeenCalledOnce();
  expect(values.menu.execute).not.toHaveBeenCalled();
});

test("shows a retryable error instead of false loading when frozen publication initially fails", async () => {
  const menu = menuContext({ phase: "error", snapshot: null, errorCode: "MENU_VERSION_UNKNOWN_ERROR" });
  renderPage({ print: true, menu });
  expect(screen.getByRole("alert")).toHaveTextContent(/เปิด frozen publication ไม่สำเร็จ/u);
  fireEvent.click(screen.getByRole("button", { name: "ลองใหม่" }));
  await waitFor(() => expect(menu.refresh).toHaveBeenCalledOnce());
});

test("prints only frozen customer facts without commercial or readiness internals", () => {
  const publication: ManagedMenuVersionSnapshot["publications"][number] = {
    menuVersionId,
    versionNumber: 1,
    state: "published",
    title: "เมนูหน้าร้าน",
    layoutTemplateId: "menu-standard",
    effectiveAt: "2020-01-01T00:00:00.000Z",
    publishedAt: "2020-01-01T00:00:00.001Z",
    items: [{ ...readyItem }],
  };
  renderPage({ print: true, menu: menuContext({ snapshot: { versions: [version("published")], publications: [publication] } }) });
  expect(screen.getByRole("heading", { name: "เมนูหน้าร้าน" })).toBeVisible();
  expect(screen.getByText("ข้าวหน้าเนื้อตุ๋น")).toBeVisible();
  expect(screen.getByText("฿249")).toBeVisible();
  expect(screen.getByRole("link", { name: "กลับไปผลิตเมนู" })).toHaveClass("button-link");
  expect(screen.queryByText(/Recipe Cost|overhead|readiness|priceSetId|recipeRevision/u)).not.toBeInTheDocument();
});
