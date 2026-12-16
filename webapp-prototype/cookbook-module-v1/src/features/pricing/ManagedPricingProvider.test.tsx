import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import {
  SupabasePricingError,
  type ManagedPricingSnapshot,
  type PricingGateway,
} from "../../data/commercial/SupabasePricingClient.ts";
import { useManagedPricing } from "./ManagedPricingContext.ts";
import { ManagedPricingProvider } from "./ManagedPricingProvider.tsx";

const initialSnapshot: ManagedPricingSnapshot = {
  priceSets: [],
  salesItemPrices: [],
};
const refreshedSnapshot: ManagedPricingSnapshot = {
  priceSets: [],
  salesItemPrices: [],
};

function gateway(): PricingGateway {
  return {
    load: vi.fn().mockResolvedValueOnce(initialSnapshot).mockResolvedValue(refreshedSnapshot),
    execute: vi.fn(async () => "018f3f98-2222-7333-8444-123456789abc"),
  };
}

function wrapper(value: PricingGateway) {
  return function Provider({ children }: { readonly children: ReactNode }) {
    return <ManagedPricingProvider gateway={value}>{children}</ManagedPricingProvider>;
  };
}

describe("ManagedPricingProvider", () => {
  test("loads a managed snapshot without opening a product workflow", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedPricing, { wrapper: wrapper(value) });

    expect(result.current.phase).toBe("loading");
    await waitFor(() => expect(result.current.phase).toBe("ready"));
    expect(result.current.snapshot).toBe(initialSnapshot);
    expect(result.current.operation).toBe("idle");
  });

  test("executes one command then refreshes the server snapshot", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedPricing, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    await act(async () => {
      await result.current.execute({
        kind: "activate_price_set",
        priceSetId: "018f3f98-1111-7222-8333-123456789abc",
        expectedRevision: 1,
      });
    });

    expect(value.execute).toHaveBeenCalledOnce();
    expect(value.load).toHaveBeenCalledTimes(2);
    expect(result.current.snapshot).toBe(refreshedSnapshot);
  });

  test("retains the last good snapshot after a conflict and supports refresh", async () => {
    const value = gateway();
    vi.mocked(value.execute).mockRejectedValue(new SupabasePricingError("PRICING_REVISION_CONFLICT"));
    const { result } = renderHook(useManagedPricing, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    await act(async () => {
      await expect(result.current.execute({
        kind: "retire_price_set",
        priceSetId: "018f3f98-1111-7222-8333-123456789abc",
        expectedRevision: 1,
      })).rejects.toMatchObject({ code: "PRICING_REVISION_CONFLICT" });
    });

    expect(result.current.snapshot).toBe(initialSnapshot);
    expect(result.current.errorCode).toBe("PRICING_REVISION_CONFLICT");
    await act(async () => result.current.refresh());
    expect(result.current.snapshot).toBe(refreshedSnapshot);
    expect(result.current.errorCode).toBeNull();
  });

  test("rejects overlapping commands before a second RPC can run", async () => {
    const value = gateway();
    let finish: ((id: string) => void) | undefined;
    vi.mocked(value.execute).mockImplementation(async () => new Promise<string>((resolve) => {
      finish = resolve;
    }));
    const { result } = renderHook(useManagedPricing, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    let pending: Promise<void> | undefined;
    await act(async () => {
      pending = result.current.execute({
        kind: "activate_price_set",
        priceSetId: "018f3f98-1111-7222-8333-123456789abc",
        expectedRevision: 1,
      });
      await Promise.resolve();
    });
    expect(result.current.operation).toBe("saving");

    await expect(result.current.execute({
      kind: "retire_price_set",
      priceSetId: "018f3f98-1111-7222-8333-123456789abc",
      expectedRevision: 1,
    })).rejects.toMatchObject({ code: "PRICING_OPERATION_IN_PROGRESS" });
    expect(value.execute).toHaveBeenCalledOnce();

    await act(async () => {
      finish?.("018f3f98-2222-7333-8444-123456789abc");
      await pending;
    });
    expect(result.current.operation).toBe("idle");
  });

  test("does not let refresh reset the overlap guard while a command is pending", async () => {
    const value = gateway();
    let finish: ((id: string) => void) | undefined;
    vi.mocked(value.execute).mockImplementation(async () => new Promise<string>((resolve) => {
      finish = resolve;
    }));
    const { result } = renderHook(useManagedPricing, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    let pending: Promise<void> | undefined;
    await act(async () => {
      pending = result.current.execute({
        kind: "activate_price_set",
        priceSetId: "018f3f98-1111-7222-8333-123456789abc",
        expectedRevision: 1,
      });
      await Promise.resolve();
    });

    await expect(result.current.refresh())
      .rejects.toMatchObject({ code: "PRICING_OPERATION_IN_PROGRESS" });
    expect(result.current.operation).toBe("saving");
    expect(value.load).toHaveBeenCalledOnce();
    await expect(result.current.execute({
      kind: "retire_price_set",
      priceSetId: "018f3f98-1111-7222-8333-123456789abc",
      expectedRevision: 1,
    })).rejects.toMatchObject({ code: "PRICING_OPERATION_IN_PROGRESS" });

    await act(async () => {
      finish?.("018f3f98-2222-7333-8444-123456789abc");
      await pending;
    });
    expect(result.current.operation).toBe("idle");
    expect(value.load).toHaveBeenCalledTimes(2);
  });

  test("sanitizes unknown initial-load failures and fails closed", async () => {
    const value = gateway();
    vi.mocked(value.load).mockReset().mockRejectedValue(new Error("private response body"));
    const { result } = renderHook(useManagedPricing, { wrapper: wrapper(value) });

    await waitFor(() => expect(result.current.phase).toBe("error"));
    expect(result.current.snapshot).toBeNull();
    expect(result.current.errorCode).toBe("PRICING_UNKNOWN_ERROR");
    expect(JSON.stringify(result.current)).not.toContain("private response body");
  });
});
