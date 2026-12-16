import { describe, expect, test, vi } from "vitest";
import type { SalesItemRecipeEvidence } from "../../domain/sales/salesCatalog.ts";
import {
  SupabaseSalesCatalogClient,
  type SalesCatalogGateway,
} from "./SupabaseSalesCatalogClient.ts";
import type { SupabaseCommercialTransport } from "./SupabaseCommercialFoundationClient.ts";

const itemId = "018f3f98-4444-7555-8666-123456789abc";
const createdAtWire = "2026-08-18T01:00:00.123000+00:00";
const approvedAtWire = "2026-08-18T01:00:00.124000+00:00";
const ownerId = "018f3f98-1111-7222-8333-123456789abc";

const evidence: SalesItemRecipeEvidence = {
  recipeMasterRef: "RCP-001",
  masterResolved: true,
  configurationRequired: true,
  recipeConfigurationRef: "portion-200g",
  configurationResolved: true,
};

function successfulTransport(): SupabaseCommercialTransport {
  return {
    select: vi.fn(async (table) => ({
      data: table === "sales_item" ? [{
        id: itemId,
        code: "STEW-RICE",
        customer_name: "ข้าวหน้าเนื้อตุ๋น",
        description: null,
        recipe_master_ref: "RCP-001",
        recipe_configuration_ref: "portion-200g",
        state: "approved",
        revision: 2,
        created_at: createdAtWire,
        updated_at: approvedAtWire,
      }] : [{
        id: 1,
        sales_item_id: itemId,
        action: "created",
        actor: ownerId,
        at: createdAtWire,
        revision: 1,
        detail: {
          customer_name: "ข้าวหน้าเนื้อตุ๋น",
          description: null,
          recipe_master_ref: "RCP-001",
          recipe_configuration_ref: "portion-200g",
          state: "draft",
        },
      }, {
        id: 2,
        sales_item_id: itemId,
        action: "approved",
        actor: ownerId,
        at: approvedAtWire,
        revision: 2,
        detail: {
          customer_name: "ข้าวหน้าเนื้อตุ๋น",
          description: null,
          recipe_master_ref: "RCP-001",
          recipe_configuration_ref: "portion-200g",
          state: "approved",
          evidence,
        },
      }],
      error: null,
    })),
    rpc: vi.fn(async () => ({ data: itemId, error: null })),
  };
}

describe("SupabaseSalesCatalogClient", () => {
  test("loads exact Sales Item and append-only audit rows without commercial leakage", async () => {
    const transport = successfulTransport();
    const client = new SupabaseSalesCatalogClient(transport);

    await expect(client.load()).resolves.toEqual([{
      salesItemId: itemId,
      code: "STEW-RICE",
      customerName: "ข้าวหน้าเนื้อตุ๋น",
      description: null,
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: "portion-200g",
      state: "approved",
      revision: 2,
      createdAt: "2026-08-18T01:00:00.123Z",
      updatedAt: "2026-08-18T01:00:00.124Z",
      auditTrail: [{
        action: "created",
        actorId: ownerId,
        occurredAt: "2026-08-18T01:00:00.123Z",
        revision: 1,
      }, {
        action: "approved",
        actorId: ownerId,
        occurredAt: "2026-08-18T01:00:00.124Z",
        revision: 2,
      }],
    }]);
    expect(transport.select).toHaveBeenNthCalledWith(
      1,
      "sales_item",
      "id,code,customer_name,description,recipe_master_ref,recipe_configuration_ref,state,revision,created_at,updated_at",
    );
    expect(transport.select).toHaveBeenNthCalledWith(
      2,
      "sales_item_audit",
      "id,sales_item_id,action,actor,at,revision,detail",
    );
    expect(JSON.stringify(await client.load())).not.toMatch(/branch|channel|price|external.*sku/iu);
  });

  test("calls only the exact server-authoritative RPC arguments", async () => {
    const transport = successfulTransport();
    const client: SalesCatalogGateway = new SupabaseSalesCatalogClient(transport);

    await client.create({
      code: "STEW-RICE",
      customerName: "ข้าวหน้าเนื้อตุ๋น",
      description: null,
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: "portion-200g",
    });
    await client.replaceDraft({
      salesItemId: itemId,
      expectedRevision: 1,
      customerName: "ข้าวหน้าเนื้อตุ๋นพิเศษ",
      description: "เสิร์ฟพร้อมน้ำจิ้ม",
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: "portion-200g",
    });
    await client.approve({ salesItemId: itemId, expectedRevision: 2, evidence });
    await client.reopen({ salesItemId: itemId, expectedRevision: 3 });
    await client.retire({ salesItemId: itemId, expectedRevision: 4 });

    expect(transport.rpc).toHaveBeenNthCalledWith(1, "rpc_sales_item_create", {
      p_code: "STEW-RICE",
      p_customer_name: "ข้าวหน้าเนื้อตุ๋น",
      p_description: null,
      p_recipe_master_ref: "RCP-001",
      p_recipe_configuration_ref: "portion-200g",
    });
    expect(transport.rpc).toHaveBeenNthCalledWith(2, "rpc_sales_item_replace_draft", {
      p_id: itemId,
      p_expected_revision: 1,
      p_customer_name: "ข้าวหน้าเนื้อตุ๋นพิเศษ",
      p_description: "เสิร์ฟพร้อมน้ำจิ้ม",
      p_recipe_master_ref: "RCP-001",
      p_recipe_configuration_ref: "portion-200g",
    });
    expect(transport.rpc).toHaveBeenNthCalledWith(3, "rpc_sales_item_approve", {
      p_id: itemId,
      p_expected_revision: 2,
      p_evidence: evidence,
    });
    expect(transport.rpc).toHaveBeenNthCalledWith(4, "rpc_sales_item_reopen", {
      p_id: itemId,
      p_expected_revision: 3,
    });
    expect(transport.rpc).toHaveBeenNthCalledWith(5, "rpc_sales_item_retire", {
      p_id: itemId,
      p_expected_revision: 4,
    });
    expect(JSON.stringify(vi.mocked(transport.rpc).mock.calls)).not.toMatch(/actor|occurredAt|timestamp/iu);
  });

  test.each([
    ["cookbook_commercial: not owner", "SALES_CATALOG_FORBIDDEN"],
    ["cookbook_commercial: not a member", "SALES_CATALOG_FORBIDDEN"],
    ["cookbook_commercial: sales item revision conflict or missing", "SALES_CATALOG_REVISION_CONFLICT"],
    ["cookbook_commercial: sales item draft required", "SALES_CATALOG_DRAFT_REQUIRED"],
    ["cookbook_commercial: sales item transition forbidden", "SALES_CATALOG_TRANSITION_FORBIDDEN"],
    ["cookbook_commercial: sales item code exists", "SALES_CATALOG_DUPLICATE_CODE"],
    ["cookbook_commercial: sales item evidence invalid", "SALES_CATALOG_NOT_READY"],
    ["cookbook_commercial: sales item evidence mismatch", "SALES_CATALOG_NOT_READY"],
    ["cookbook_commercial: sales item invalid input", "SALES_CATALOG_INVALID_INPUT"],
    ["cookbook_commercial: sales item immutable field", "SALES_CATALOG_INVALID_RESPONSE"],
    ["cookbook_commercial: sales item revision step", "SALES_CATALOG_INVALID_RESPONSE"],
    ["cookbook_commercial: sales item audit invariant", "SALES_CATALOG_INVALID_RESPONSE"],
  ] as const)("maps %s to a stable sanitized code without retry", async (message, code) => {
    const transport = successfulTransport();
    vi.mocked(transport.rpc).mockResolvedValue({ data: null, error: { code: "P0001", message } });

    const error = await new SupabaseSalesCatalogClient(transport).reopen({
      salesItemId: itemId,
      expectedRevision: 1,
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ name: "SupabaseSalesCatalogError", code });
    expect(String(error)).not.toContain("cookbook_commercial");
    expect(transport.rpc).toHaveBeenCalledOnce();
  });

  test("rejects non-canonical timestamp precision and impossible audit history", async () => {
    const precisionDrift = successfulTransport();
    vi.mocked(precisionDrift.select).mockResolvedValueOnce({
      data: [{
        id: itemId,
        code: "STEW-RICE",
        customer_name: "ข้าวหน้าเนื้อตุ๋น",
        description: null,
        recipe_master_ref: "RCP-001",
        recipe_configuration_ref: "portion-200g",
        state: "approved",
        revision: 2,
        created_at: "2026-08-18T01:00:00.123456+00:00",
        updated_at: approvedAtWire,
      }],
      error: null,
    });
    await expect(new SupabaseSalesCatalogClient(precisionDrift).load())
      .rejects.toMatchObject({ code: "SALES_CATALOG_INVALID_RESPONSE" });

    const missingAudit = successfulTransport();
    vi.mocked(missingAudit.select).mockResolvedValueOnce({
      data: [{
        id: itemId,
        code: "STEW-RICE",
        customer_name: "ข้าวหน้าเนื้อตุ๋น",
        description: null,
        recipe_master_ref: "RCP-001",
        recipe_configuration_ref: "portion-200g",
        state: "approved",
        revision: 2,
        created_at: createdAtWire,
        updated_at: approvedAtWire,
      }],
      error: null,
    });
    vi.mocked(missingAudit.select).mockResolvedValueOnce({ data: [], error: null });
    await expect(new SupabaseSalesCatalogClient(missingAudit).load())
      .rejects.toMatchObject({ code: "SALES_CATALOG_INVALID_RESPONSE" });
  });

  test("rejects non-canonical response text instead of silently trimming server data", async () => {
    const transport = successfulTransport();
    vi.mocked(transport.select).mockResolvedValueOnce({
      data: [{
        id: itemId,
        code: "STEW-RICE",
        customer_name: " ข้าวหน้าเนื้อตุ๋น ",
        description: null,
        recipe_master_ref: "RCP-001",
        recipe_configuration_ref: "portion-200g",
        state: "approved",
        revision: 2,
        created_at: createdAtWire,
        updated_at: approvedAtWire,
      }],
      error: null,
    });

    await expect(new SupabaseSalesCatalogClient(transport).load())
      .rejects.toMatchObject({ code: "SALES_CATALOG_INVALID_RESPONSE" });
  });

  test("fails before transport for invalid input and sanitizes network failures", async () => {
    const transport = successfulTransport();
    const client = new SupabaseSalesCatalogClient(transport);

    await expect(client.create({
      code: "bad code",
      customerName: "ข้าวหน้าเนื้อตุ๋น",
      description: null,
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: null,
    })).rejects.toMatchObject({ code: "SALES_CATALOG_INVALID_INPUT" });
    expect(transport.rpc).not.toHaveBeenCalled();

    vi.mocked(transport.select).mockRejectedValue(new Error("private network detail"));
    const error = await client.load().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "SALES_CATALOG_NETWORK_ERROR" });
    expect(String(error)).not.toContain("private network detail");
  });

  test("canonicalizes writable text and rejects malformed approval evidence before RPC", async () => {
    const transport = successfulTransport();
    const client = new SupabaseSalesCatalogClient(transport);

    await client.create({
      code: " STEW-RICE ",
      customerName: " ข้าวหน้าเนื้อตุ๋น ",
      description: " พร้อมน้ำจิ้ม ",
      recipeMasterRef: " RCP-001 ",
      recipeConfigurationRef: null,
    });
    expect(transport.rpc).toHaveBeenCalledWith("rpc_sales_item_create", {
      p_code: "STEW-RICE",
      p_customer_name: "ข้าวหน้าเนื้อตุ๋น",
      p_description: "พร้อมน้ำจิ้ม",
      p_recipe_master_ref: "RCP-001",
      p_recipe_configuration_ref: null,
    });

    vi.mocked(transport.rpc).mockClear();
    await expect(client.approve({
      salesItemId: itemId,
      expectedRevision: 1,
      evidence: { ...evidence, extra: true } as unknown as SalesItemRecipeEvidence,
    })).rejects.toMatchObject({ code: "SALES_CATALOG_INVALID_INPUT" });
    expect(transport.rpc).not.toHaveBeenCalled();
  });
});
