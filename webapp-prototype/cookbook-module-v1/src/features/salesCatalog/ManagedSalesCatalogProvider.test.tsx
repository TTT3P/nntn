import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import type { SalesItem } from "../../domain/sales/salesCatalog.ts";
import {
  SupabaseSalesCatalogError,
  type SalesCatalogGateway,
} from "../../data/commercial/SupabaseSalesCatalogClient.ts";
import { useManagedSalesCatalog } from "./ManagedSalesCatalogContext.ts";
import { ManagedSalesCatalogProvider } from "./ManagedSalesCatalogProvider.tsx";

const salesItemId = "018f3f98-4444-7555-8666-123456789abc";
const ownerId = "018f3f98-1111-7222-8333-123456789abc";

const draft: SalesItem = {
  salesItemId,
  code: "STEW-RICE",
  customerName: "ข้าวหน้าเนื้อตุ๋น",
  description: null,
  recipeMasterRef: "RCP-001",
  recipeConfigurationRef: null,
  state: "draft",
  revision: 1,
  createdAt: "2026-08-18T01:00:00.000Z",
  updatedAt: "2026-08-18T01:00:00.000Z",
  auditTrail: [{
    action: "created",
    actorId: ownerId,
    occurredAt: "2026-08-18T01:00:00.000Z",
    revision: 1,
  }],
};

const approved: SalesItem = {
  ...draft,
  state: "approved",
  revision: 2,
  updatedAt: "2026-08-18T01:00:00.001Z",
  auditTrail: [...draft.auditTrail, {
    action: "approved",
    actorId: ownerId,
    occurredAt: "2026-08-18T01:00:00.001Z",
    revision: 2,
  }],
};

function gateway(): SalesCatalogGateway {
  return {
    load: vi.fn().mockResolvedValueOnce([draft]).mockResolvedValue([approved]),
    create: vi.fn(async () => salesItemId),
    replaceDraft: vi.fn(async () => salesItemId),
    approve: vi.fn(async () => salesItemId),
    reopen: vi.fn(async () => salesItemId),
    retire: vi.fn(async () => salesItemId),
  };
}

function wrapper(value: SalesCatalogGateway) {
  return function Provider({ children }: { readonly children: ReactNode }) {
    return <ManagedSalesCatalogProvider gateway={value}>{children}</ManagedSalesCatalogProvider>;
  };
}

describe("ManagedSalesCatalogProvider", () => {
  test("loads the managed Sales Catalog without opening a product workflow", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedSalesCatalog, { wrapper: wrapper(value) });

    expect(result.current.phase).toBe("loading");
    await waitFor(() => expect(result.current.phase).toBe("ready"));
    expect(result.current.items).toEqual([draft]);
    expect(result.current.operation).toBe("idle");
  });

  test("runs an owner transition then refreshes from the server snapshot", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedSalesCatalog, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    await act(async () => {
      await result.current.approve({
        salesItemId,
        expectedRevision: 1,
        evidence: {
          recipeMasterRef: "RCP-001",
          masterResolved: true,
          configurationRequired: false,
          recipeConfigurationRef: null,
          configurationResolved: false,
        },
      });
    });

    expect(value.approve).toHaveBeenCalledOnce();
    expect(value.load).toHaveBeenCalledTimes(2);
    expect(result.current.items).toEqual([approved]);
  });

  test("retains the last good list after a revision conflict and supports retry", async () => {
    const value = gateway();
    vi.mocked(value.replaceDraft).mockRejectedValue(
      new SupabaseSalesCatalogError("SALES_CATALOG_REVISION_CONFLICT"),
    );
    const { result } = renderHook(useManagedSalesCatalog, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    await act(async () => {
      await expect(result.current.replaceDraft({
        salesItemId,
        expectedRevision: 1,
        customerName: "ข้าวหน้าเนื้อตุ๋นพิเศษ",
        description: null,
        recipeMasterRef: "RCP-001",
        recipeConfigurationRef: null,
      })).rejects.toMatchObject({ code: "SALES_CATALOG_REVISION_CONFLICT" });
    });

    expect(result.current.items).toEqual([draft]);
    expect(result.current.errorCode).toBe("SALES_CATALOG_REVISION_CONFLICT");
    await act(async () => result.current.refresh());
    expect(result.current.items).toEqual([approved]);
    expect(result.current.errorCode).toBeNull();
  });

  test("rejects overlapping mutations before a second RPC can run", async () => {
    const value = gateway();
    let finishCreate: ((id: string) => void) | undefined;
    vi.mocked(value.create).mockImplementation(async () => new Promise<string>((resolve) => {
      finishCreate = resolve;
    }));
    const { result } = renderHook(useManagedSalesCatalog, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    let pendingCreate: Promise<void> | undefined;
    await act(async () => {
      pendingCreate = result.current.create({
        code: "STEW-RICE-XL",
        customerName: "ข้าวหน้าเนื้อตุ๋นพิเศษ",
        description: null,
        recipeMasterRef: "RCP-001",
        recipeConfigurationRef: null,
      });
      await Promise.resolve();
    });
    expect(result.current.operation).toBe("saving");

    await expect(result.current.retire({ salesItemId, expectedRevision: 1 }))
      .rejects.toMatchObject({ code: "SALES_CATALOG_OPERATION_IN_PROGRESS" });
    expect(value.retire).not.toHaveBeenCalled();

    await act(async () => {
      finishCreate?.(salesItemId);
      await pendingCreate;
    });
    expect(result.current.operation).toBe("idle");
  });

  test("sanitizes an unknown initial-load failure and fails closed", async () => {
    const value = gateway();
    vi.mocked(value.load).mockReset().mockRejectedValue(new Error("private response body"));
    const { result } = renderHook(useManagedSalesCatalog, { wrapper: wrapper(value) });

    await waitFor(() => expect(result.current.phase).toBe("error"));
    expect(result.current.items).toBeNull();
    expect(result.current.errorCode).toBe("SALES_CATALOG_UNKNOWN_ERROR");
    expect(JSON.stringify(result.current)).not.toContain("private response body");
  });
});
