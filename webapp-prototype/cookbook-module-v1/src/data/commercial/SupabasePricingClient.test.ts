import { describe, expect, test, vi } from "vitest";
import type { PricingScenarioInput } from "../../domain/pricing/priceSet.ts";
import type {
  CommercialTable,
  SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";
import {
  SupabasePricingClient,
  SupabasePricingError,
} from "./SupabasePricingClient.ts";

const priceSetId = "018f3f98-1111-7222-8333-123456789abc";
const salesItemPriceId = "018f3f98-2222-7333-8444-123456789abc";
const salesItemId = "018f3f98-3333-7444-8555-123456789abc";
const branchId = "018f3f98-4444-7555-8666-123456789abc";
const channelId = "018f3f98-5555-7666-8777-123456789abc";
const actorId = "018f3f98-6666-7777-8888-123456789abc";
const createdAt = "2026-08-18T10:00:00.000+00:00";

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
    minimumContributionThbText: "20",
    minimumLoadedMarginPercentText: "15",
  },
};

const roundingPolicy = { kind: "round_up", incrementThb: "10" } as const;

function priceSetDetail() {
  return {
    name: "หน้าร้าน สาขาหลัก",
    branch_id: branchId,
    channel_id: channelId,
    currency: "THB",
    rounding_policy: roundingPolicy,
    state: "draft",
  };
}

function salesItemPriceDetail() {
  return {
    price_set_id: priceSetId,
    sales_item_id: salesItemId,
    recipe_revision_ref: "recipe-revision-001",
    cost_snapshot_ref: "cost-snapshot-001",
    calculation_version: "pricing-v1",
    scenario,
    rounding_policy: roundingPolicy,
    manual_override: null,
    approved_price_text: null,
    state: "draft",
  };
}

function responseRows(): Record<CommercialTable, unknown> {
  return {
    membership: [], branch: [], channel: [], sales_item: [], sales_item_audit: [],
    price_set: [{
      id: priceSetId,
      code: "MAIN-FRONT",
      name: "หน้าร้าน สาขาหลัก",
      branch_id: branchId,
      channel_id: channelId,
      currency: "THB",
      rounding_policy: roundingPolicy,
      state: "draft",
      revision: 1,
      created_at: createdAt,
      updated_at: createdAt,
    }],
    price_set_audit: [{
      id: 1,
      price_set_id: priceSetId,
      action: "created",
      actor: actorId,
      authority: "automation",
      at: createdAt,
      revision: 1,
      detail: priceSetDetail(),
    }],
    sales_item_price: [{
      id: salesItemPriceId,
      price_set_id: priceSetId,
      sales_item_id: salesItemId,
      recipe_revision_ref: "recipe-revision-001",
      cost_snapshot_ref: "cost-snapshot-001",
      calculation_version: "pricing-v1",
      scenario,
      rounding_policy: roundingPolicy,
      manual_override: null,
      approved_price_text: null,
      state: "draft",
      revision: 1,
      created_at: createdAt,
      updated_at: createdAt,
    }],
    sales_item_price_audit: [{
      id: 1,
      sales_item_price_id: salesItemPriceId,
      action: "created",
      actor: actorId,
      authority: "automation",
      at: createdAt,
      revision: 1,
      detail: salesItemPriceDetail(),
    }],
  };
}

function transport(overrides: Partial<SupabaseCommercialTransport> = {}): SupabaseCommercialTransport {
  const data = responseRows();
  return {
    select: vi.fn(async (table: CommercialTable) => ({ data: data[table], error: null })),
    rpc: vi.fn(async () => ({ data: salesItemPriceId, error: null })),
    ...overrides,
  };
}

describe("SupabasePricingClient", () => {
  test("loads a strict managed Pricing snapshot and derives the calculation locally", async () => {
    const gateway = transport();
    const snapshot = await new SupabasePricingClient(gateway).load();

    expect(snapshot.priceSets).toEqual([expect.objectContaining({
      priceSetId,
      code: "MAIN-FRONT",
      branchId,
      channelId,
      revision: 1,
      createdAt: "2026-08-18T10:00:00.000Z",
      state: "draft",
    })]);
    expect(snapshot.salesItemPrices).toEqual([expect.objectContaining({
      salesItemPriceId,
      priceSetId,
      salesItemId,
      revision: 1,
      calculation: expect.objectContaining({ state: "ready", roundingProposalText: "240" }),
    })]);
    expect(gateway.select).toHaveBeenCalledTimes(4);
  });

  test("maps a create command to one fixed RPC without client actor or timestamp", async () => {
    const gateway = transport();
    const id = await new SupabasePricingClient(gateway).execute({
      kind: "create_sales_item_price",
      priceSetId,
      salesItemId,
      recipeRevisionRef: "recipe-revision-001",
      costSnapshotRef: "cost-snapshot-001",
      scenario,
    });

    expect(id).toBe(salesItemPriceId);
    expect(gateway.rpc).toHaveBeenCalledWith("rpc_sales_item_price_create", {
      p_price_set_id: priceSetId,
      p_sales_item_id: salesItemId,
      p_recipe_revision_ref: "recipe-revision-001",
      p_cost_snapshot_ref: "cost-snapshot-001",
      p_calculation_version: "pricing-v1",
      p_scenario: scenario,
    });
    expect(JSON.stringify(vi.mocked(gateway.rpc).mock.calls[0])).not.toMatch(/actor|occurred|authority/i);
  });

  test("maps owner transitions and optimistic revision exactly", async () => {
    const gateway = transport();
    await new SupabasePricingClient(gateway).execute({
      kind: "approve_sales_item_price",
      salesItemPriceId,
      expectedRevision: 3,
    });
    expect(gateway.rpc).toHaveBeenCalledWith("rpc_sales_item_price_approve", {
      p_id: salesItemPriceId,
      p_expected_revision: 3,
    });
  });

  test("fails closed for sub-millisecond timestamps and mismatched latest audit detail", async () => {
    const subMillisecond = responseRows();
    (subMillisecond.price_set as Record<string, unknown>[])[0]!.created_at = "2026-08-18T10:00:00.000123+00:00";
    await expect(new SupabasePricingClient(transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: subMillisecond[table], error: null })),
    })).load()).rejects.toEqual(new SupabasePricingError("PRICING_INVALID_RESPONSE"));

    const mismatch = responseRows();
    ((mismatch.price_set_audit as Record<string, unknown>[])[0]!.detail as Record<string, unknown>).name = "ชื่อเก่า";
    await expect(new SupabasePricingClient(transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: mismatch[table], error: null })),
    })).load()).rejects.toEqual(new SupabasePricingError("PRICING_INVALID_RESPONSE"));
  });

  test("rejects duplicate live prices for the same Price Set and Sales Item", async () => {
    const duplicate = responseRows();
    const secondId = "018f3f98-7777-7888-8999-123456789abc";
    (duplicate.sales_item_price as Record<string, unknown>[]).push({
      ...(duplicate.sales_item_price as Record<string, unknown>[])[0], id: secondId,
    });
    (duplicate.sales_item_price_audit as Record<string, unknown>[]).push({
      ...(duplicate.sales_item_price_audit as Record<string, unknown>[])[0],
      id: 2,
      sales_item_price_id: secondId,
    });
    await expect(new SupabasePricingClient(transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: duplicate[table], error: null })),
    })).load()).rejects.toEqual(new SupabasePricingError("PRICING_DUPLICATE_SALES_ITEM_PRICE"));
  });

  test("rejects immutable Price Set fields changed during a rename audit", async () => {
    const changed = responseRows();
    const nextAt = "2026-08-18T10:00:00.001+00:00";
    const otherBranchId = "018f3f98-7777-7888-8999-123456789abc";
    const priceSet = (changed.price_set as Record<string, unknown>[])[0]!;
    priceSet.name = "ชื่อใหม่";
    priceSet.branch_id = otherBranchId;
    priceSet.revision = 2;
    priceSet.updated_at = nextAt;
    (changed.price_set_audit as Record<string, unknown>[]).push({
      id: 2,
      price_set_id: priceSetId,
      action: "draft_renamed",
      actor: actorId,
      authority: "automation",
      at: nextAt,
      revision: 2,
      detail: { ...priceSetDetail(), name: "ชื่อใหม่", branch_id: otherBranchId },
    });

    await expect(new SupabasePricingClient(transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: changed[table], error: null })),
    })).load()).rejects.toEqual(new SupabasePricingError("PRICING_INVALID_RESPONSE"));
  });

  test("rejects Recipe pins changed during a review-only transition", async () => {
    const changed = responseRows();
    const nextAt = "2026-08-18T10:00:00.001+00:00";
    const price = (changed.sales_item_price as Record<string, unknown>[])[0]!;
    price.recipe_revision_ref = "recipe-revision-tampered";
    price.state = "review";
    price.revision = 2;
    price.updated_at = nextAt;
    (changed.sales_item_price_audit as Record<string, unknown>[]).push({
      id: 2,
      sales_item_price_id: salesItemPriceId,
      action: "submitted_for_review",
      actor: actorId,
      authority: "automation",
      at: nextAt,
      revision: 2,
      detail: {
        ...salesItemPriceDetail(),
        recipe_revision_ref: "recipe-revision-tampered",
        state: "review",
      },
    });

    await expect(new SupabasePricingClient(transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: changed[table], error: null })),
    })).load()).rejects.toEqual(new SupabasePricingError("PRICING_INVALID_RESPONSE"));
  });

  test("rejects manual-override evidence that does not match its audit actor", async () => {
    const changed = responseRows();
    const nextAt = "2026-08-18T10:00:00.001+00:00";
    const mismatchedActor = "018f3f98-8888-7999-8aaa-123456789abc";
    const override = {
      priceText: "250",
      reason: "เจ้าของกำหนดราคา",
      actorId: mismatchedActor,
      occurredAt: "2026-08-18T10:00:00.001Z",
    };
    const price = (changed.sales_item_price as Record<string, unknown>[])[0]!;
    price.manual_override = override;
    price.revision = 2;
    price.updated_at = nextAt;
    (changed.sales_item_price_audit as Record<string, unknown>[]).push({
      id: 2,
      sales_item_price_id: salesItemPriceId,
      action: "manual_override_set",
      actor: actorId,
      authority: "owner",
      at: nextAt,
      revision: 2,
      detail: { ...salesItemPriceDetail(), manual_override: override },
    });

    await expect(new SupabasePricingClient(transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: changed[table], error: null })),
    })).load()).rejects.toEqual(new SupabasePricingError("PRICING_INVALID_RESPONSE"));
  });

  test("sanitizes network and P0001 failures into stable codes", async () => {
    await expect(new SupabasePricingClient(transport({
      rpc: vi.fn(async () => ({ data: null, error: {
        code: "P0001",
        message: "cookbook_commercial: pricing revision conflict or missing",
      } })),
    })).execute({
      kind: "retire_price_set", priceSetId, expectedRevision: 2,
    })).rejects.toEqual(new SupabasePricingError("PRICING_REVISION_CONFLICT"));

    await expect(new SupabasePricingClient(transport({
      select: vi.fn(async () => { throw new Error("private network detail"); }),
    })).load()).rejects.toEqual(new SupabasePricingError("PRICING_NETWORK_ERROR"));
  });
});
