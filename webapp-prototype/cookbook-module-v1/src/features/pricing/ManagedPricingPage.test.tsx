import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { calculatePriceProposal, type PricingScenarioInput } from "../../domain/pricing/priceSet.ts";
import type { ManagedPriceSet, ManagedSalesItemPrice } from "../../data/commercial/SupabasePricingClient.ts";
import {
  ManagedCommercialFoundationContext,
  type ManagedCommercialFoundationContextValue,
} from "../branches/ManagedCommercialFoundationContext.ts";
import {
  ManagedSalesCatalogContext,
  type ManagedSalesCatalogContextValue,
} from "../salesCatalog/ManagedSalesCatalogContext.ts";
import {
  ManagedPricingContext,
  type ManagedPricingContextValue,
} from "./ManagedPricingContext.ts";
import { ManagedPricingPage } from "./ManagedPricingPage.tsx";

const branchId = "018f3f98-1111-7222-8333-123456789abc";
const channelId = "018f3f98-2222-7333-8444-123456789abc";
const priceSetId = "018f3f98-3333-7444-8555-123456789abc";
const salesItemId = "018f3f98-4444-7555-8666-123456789abc";
const salesItemPriceId = "018f3f98-5555-7666-8777-123456789abc";
const actorId = "018f3f98-6666-7777-8888-123456789abc";
const createdAt = "2026-08-18T01:00:00.000Z";
const roundingPolicy = { kind: "chosen_ending", endingDigit: "9" } as const;

const scenario: PricingScenarioInput = {
  recipeCostThbText: "72",
  adjustments: [{
    adjustmentId: "channel-fee",
    label: "ค่าช่องทาง",
    layer: "channel",
    kind: "percent_of_sales",
    valueText: "20",
  }],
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
  state: "draft",
  revision: 1,
  createdAt,
  updatedAt: createdAt,
  auditTrail: [{ action: "created", actorId, authority: "owner", occurredAt: createdAt }],
};

const salesItemPrice: ManagedSalesItemPrice = {
  salesItemPriceId,
  priceSetId,
  salesItemId,
  recipeRevisionRef: "RCP-001@7",
  costSnapshotRef: "COST-001",
  state: "draft",
  scenario,
  roundingPolicy,
  calculation: calculatePriceProposal(scenario, roundingPolicy),
  manualOverride: null,
  approvedPriceText: null,
  revision: 1,
  createdAt,
  updatedAt: createdAt,
  auditTrail: [{ action: "created", actorId, authority: "owner", occurredAt: createdAt }],
};

afterEach(cleanup);

function pricingContext(
  overrides: Partial<ManagedPricingContextValue> = {},
): ManagedPricingContextValue {
  return {
    phase: "ready",
    operation: "idle",
    snapshot: { priceSets: [], salesItemPrices: [] },
    errorCode: null,
    refresh: vi.fn(async () => undefined),
    execute: vi.fn(async () => undefined),
    ...overrides,
  };
}

function catalogContext(
  overrides: Partial<ManagedSalesCatalogContextValue> = {},
): ManagedSalesCatalogContextValue {
  return {
    phase: "ready",
    operation: "idle",
    items: [],
    errorCode: null,
    refresh: vi.fn(async () => undefined),
    create: vi.fn(async () => undefined),
    replaceDraft: vi.fn(async () => undefined),
    approve: vi.fn(async () => undefined),
    reopen: vi.fn(async () => undefined),
    retire: vi.fn(async () => undefined),
    ...overrides,
  };
}

function foundationContext(
  overrides: Partial<ManagedCommercialFoundationContextValue> = {},
): ManagedCommercialFoundationContextValue {
  return {
    phase: "ready",
    operation: "idle",
    snapshot: {
      schemaVersion: "1.0.0",
      members: [{ authUserId: actorId, role: "owner", createdAt }],
      branches: [{
        branchId,
        branchCode: "MAIN",
        displayName: "สาขาหลัก",
        revision: 1,
        createdAt,
        updatedAt: createdAt,
      }],
      channels: [{
        channelId,
        channelCode: "DINEIN",
        displayName: "หน้าร้าน",
        revision: 1,
        createdAt,
        updatedAt: createdAt,
      }],
    },
    readiness: { ready: true, issues: [] },
    errorCode: null,
    refresh: vi.fn(async () => undefined),
    upsertBranch: vi.fn(async () => undefined),
    upsertChannel: vi.fn(async () => undefined),
    ...overrides,
  };
}

function renderPage({
  pricing = pricingContext(),
  catalog = catalogContext(),
  foundation = foundationContext(),
}: {
  readonly pricing?: ManagedPricingContextValue;
  readonly catalog?: ManagedSalesCatalogContextValue;
  readonly foundation?: ManagedCommercialFoundationContextValue;
} = {}) {
  return render(
    <ManagedCommercialFoundationContext.Provider value={foundation}>
      <ManagedSalesCatalogContext.Provider value={catalog}>
        <ManagedPricingContext.Provider value={pricing}>
          <ManagedPricingPage />
        </ManagedPricingContext.Provider>
      </ManagedSalesCatalogContext.Provider>
    </ManagedCommercialFoundationContext.Provider>,
  );
}

test("creates a branch and channel scoped Price Set with the selected rounding policy", async () => {
  const pricing = pricingContext();
  renderPage({ pricing });

  fireEvent.change(screen.getByLabelText("รหัส"), { target: { value: "MAIN-DINEIN" } });
  fireEvent.change(screen.getByLabelText("ชื่อชุดราคา"), { target: { value: "หน้าร้าน สาขาหลัก" } });
  fireEvent.change(screen.getByLabelText("สาขา"), { target: { value: branchId } });
  fireEvent.change(screen.getByLabelText("ช่องทาง"), { target: { value: channelId } });
  fireEvent.change(screen.getByLabelText("วิธีปัดราคา"), { target: { value: "6" } });
  fireEvent.click(screen.getByRole("button", { name: "สร้าง Price Set" }));

  await waitFor(() => expect(pricing.execute).toHaveBeenCalledWith({
    kind: "create_price_set",
    code: "MAIN-DINEIN",
    name: "หน้าร้าน สาขาหลัก",
    branchId,
    channelId,
    currency: "THB",
    roundingPolicy: { kind: "chosen_ending", endingDigit: "9" },
  }));
  expect(await screen.findByText("สร้าง Price Set แบบร่างแล้ว")).toBeVisible();
});

test("creates a Sales Item Price without mixing Recipe Cost into channel adjustments", async () => {
  const pricing = pricingContext({ snapshot: { priceSets: [priceSet], salesItemPrices: [] } });
  const catalog = catalogContext({ items: [{
    salesItemId,
    code: "STEW-RICE",
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    description: null,
    recipeMasterRef: "RCP-001",
    recipeConfigurationRef: null,
    state: "approved",
    revision: 2,
    createdAt,
    updatedAt: createdAt,
    auditTrail: [
      { action: "created", actorId, occurredAt: createdAt, revision: 1 },
      { action: "approved", actorId, occurredAt: "2026-08-18T01:00:00.001Z", revision: 2 },
    ],
  }] });
  renderPage({ pricing, catalog });

  fireEvent.change(screen.getByLabelText("Price Set"), { target: { value: priceSetId } });
  fireEvent.change(screen.getByLabelText("Sales Item"), { target: { value: salesItemId } });
  fireEvent.change(screen.getByLabelText("Recipe Revision Ref"), { target: { value: "RCP-001@7" } });
  fireEvent.change(screen.getByLabelText("Cost Snapshot Ref"), { target: { value: "COST-001" } });
  fireEvent.change(screen.getByLabelText("Recipe Cost จาก Cost Snapshot (บาท)"), { target: { value: "72" } });
  fireEvent.change(screen.getByLabelText("ค่าช่องทาง (% ยอดขาย)"), { target: { value: "20" } });
  fireEvent.change(screen.getByLabelText("เป้าหมาย Food Cost (%)"), { target: { value: "30" } });
  fireEvent.click(screen.getByRole("button", { name: "คำนวณและสร้างราคา" }));

  await waitFor(() => expect(pricing.execute).toHaveBeenCalledWith({
    kind: "create_sales_item_price",
    priceSetId,
    salesItemId,
    recipeRevisionRef: "RCP-001@7",
    costSnapshotRef: "COST-001",
    scenario,
  }));
});

test("submits deterministic calculation evidence for an item price review", async () => {
  const pricing = pricingContext({
    snapshot: { priceSets: [priceSet], salesItemPrices: [salesItemPrice] },
  });
  const catalog = catalogContext({ items: [{
    salesItemId,
    code: "STEW-RICE",
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    description: null,
    recipeMasterRef: "RCP-001",
    recipeConfigurationRef: null,
    state: "approved",
    revision: 2,
    createdAt,
    updatedAt: createdAt,
    auditTrail: [],
  }] });
  renderPage({ pricing, catalog });

  fireEvent.click(screen.getByRole("button", { name: "ส่งตรวจราคา" }));

  await waitFor(() => expect(pricing.execute).toHaveBeenCalledWith(expect.objectContaining({
    kind: "submit_sales_item_price_review",
    salesItemPriceId,
    expectedRevision: 1,
    evidence: expect.objectContaining({
      calculationVersion: "pricing-v1",
      recipeRevisionRef: "RCP-001@7",
      costSnapshotRef: "COST-001",
      roundingProposalText: "249",
      approvedPriceText: "249",
    }),
  })));
});

test("shows a dedicated owner approval queue and supports approval or withdrawal", async () => {
  const execute = vi.fn(async () => undefined);
  const reviewPrice: ManagedSalesItemPrice = {
    ...salesItemPrice,
    state: "review",
    revision: 2,
    auditTrail: [
      ...salesItemPrice.auditTrail,
      {
        action: "submitted_for_review",
        actorId,
        authority: "automation",
        occurredAt: "2026-08-18T01:00:00.001Z",
      },
    ],
  };
  const pricing = pricingContext({
    execute,
    snapshot: { priceSets: [priceSet], salesItemPrices: [reviewPrice] },
  });
  renderPage({ pricing });

  expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติ" })).toBeVisible();
  expect(screen.getByText("1 รายการรอตรวจ")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "เจ้าของอนุมัติราคา" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith(expect.objectContaining({
    kind: "approve_sales_item_price",
    salesItemPriceId,
    expectedRevision: 2,
  })));

  fireEvent.click(screen.getByRole("button", { name: "ถอนส่งตรวจ" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith({
    kind: "withdraw_sales_item_price_review",
    salesItemPriceId,
    expectedRevision: 2,
  }));
});

test("shows an explicit empty approval inbox when no price is waiting", () => {
  renderPage();

  expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติ" })).toBeVisible();
  expect(screen.getByText("ไม่มีราคาที่รอเจ้าของตรวจ")).toBeVisible();
});

test("activates a Price Set only after every non-retired linked item price is approved", async () => {
  const approvedPrice: ManagedSalesItemPrice = {
    ...salesItemPrice,
    state: "approved",
    approvedPriceText: "249",
    revision: 3,
  };
  const pricing = pricingContext({
    snapshot: {
      priceSets: [priceSet],
      salesItemPrices: [approvedPrice, {
        ...salesItemPrice,
        salesItemPriceId: "018f3f98-7777-7888-8999-123456789abc",
        salesItemId: "018f3f98-8888-7999-8aaa-123456789abc",
        state: "retired",
        roundingPolicy: { kind: "round_up", incrementThb: "10" },
        approvedPriceText: "240",
        revision: 4,
      }],
    },
  });
  renderPage({ pricing });

  fireEvent.click(screen.getByRole("button", { name: "เปิดใช้ Price Set" }));

  await waitFor(() => expect(pricing.execute).toHaveBeenCalledWith({
    kind: "activate_price_set",
    priceSetId,
    expectedRevision: 1,
  }));
});

test("keeps Price Set activation disabled when an approved price uses another rounding policy", () => {
  const pricing = pricingContext({
    snapshot: {
      priceSets: [priceSet],
      salesItemPrices: [{
        ...salesItemPrice,
        state: "approved",
        approvedPriceText: "240",
        roundingPolicy: { kind: "round_up", incrementThb: "10" },
        revision: 3,
      }],
    },
  });
  renderPage({ pricing });

  expect(screen.getByRole("button", { name: "เปิดใช้ Price Set" })).toBeDisabled();
  expect(screen.getByText(/ใช้วิธีปัดเดียวกับ Price Set/u)).toBeVisible();
});

test("shows a fail-closed load error and retries every required managed source", async () => {
  const pricing = pricingContext({ phase: "error", snapshot: null });
  const catalog = catalogContext({ phase: "error", items: null });
  const foundation = foundationContext({ phase: "error", snapshot: null });
  renderPage({ pricing, catalog, foundation });

  expect(screen.getByRole("alert")).toHaveTextContent("เปิดข้อมูลตั้งราคาไม่ได้");
  fireEvent.click(screen.getByRole("button", { name: "ลองใหม่" }));

  await waitFor(() => {
    expect(pricing.refresh).toHaveBeenCalledOnce();
    expect(catalog.refresh).toHaveBeenCalledOnce();
    expect(foundation.refresh).toHaveBeenCalledOnce();
  });
});

test("blocks mutations while a last-good managed snapshot is stale and reloads every source", async () => {
  const pricing = pricingContext({ errorCode: "PRICING_REQUEST_FAILED" });
  const catalog = catalogContext({ errorCode: "SALES_CATALOG_REQUEST_FAILED" });
  const foundation = foundationContext({ errorCode: "COMMERCIAL_FOUNDATION_REQUEST_FAILED" });
  renderPage({ pricing, catalog, foundation });

  expect(screen.getByRole("alert")).toHaveTextContent("บางส่วนอาจเปลี่ยนแล้ว");
  expect(screen.getByRole("button", { name: "สร้าง Price Set" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "โหลดข้อมูลใหม่" }));

  await waitFor(() => {
    expect(pricing.refresh).toHaveBeenCalledOnce();
    expect(catalog.refresh).toHaveBeenCalledOnce();
    expect(foundation.refresh).toHaveBeenCalledOnce();
  });
});
