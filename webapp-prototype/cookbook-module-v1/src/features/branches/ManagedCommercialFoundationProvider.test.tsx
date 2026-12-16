import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import type { CommercialFoundationSnapshot } from "../../domain/sales/commercialFoundation.ts";
import type { CommercialFoundationGateway } from "../../data/commercial/SupabaseCommercialFoundationClient.ts";
import { SupabaseCommercialFoundationError } from "../../data/commercial/SupabaseCommercialFoundationClient.ts";
import {
  useManagedCommercialFoundation,
} from "./ManagedCommercialFoundationContext.ts";
import { ManagedCommercialFoundationProvider } from "./ManagedCommercialFoundationProvider.tsx";

const firstSnapshot: CommercialFoundationSnapshot = {
  schemaVersion: "1.0.0",
  members: [{
    authUserId: "018f3f98-1111-7222-8333-123456789abc",
    role: "owner",
    createdAt: "2026-08-18T01:00:00.000Z",
  }],
  branches: [{
    branchId: "018f3f98-2222-7333-8444-123456789abc",
    branchCode: "MAIN",
    displayName: "สาขาหลัก",
    revision: 1,
    createdAt: "2026-08-18T01:00:00.000Z",
    updatedAt: "2026-08-18T01:00:00.000Z",
  }],
  channels: [],
};

const secondSnapshot: CommercialFoundationSnapshot = {
  ...firstSnapshot,
  channels: [{
    channelId: "018f3f98-3333-7444-8555-123456789abc",
    channelCode: "FRONT_COUNTER",
    displayName: "หน้าร้าน",
    revision: 1,
    createdAt: "2026-08-18T02:00:00.000Z",
    updatedAt: "2026-08-18T02:00:00.000Z",
  }],
};

function gateway(): CommercialFoundationGateway {
  return {
    load: vi.fn()
      .mockResolvedValueOnce(firstSnapshot)
      .mockResolvedValue(secondSnapshot),
    upsertBranch: vi.fn(async () => firstSnapshot.branches[0]!.branchId),
    upsertChannel: vi.fn(async () => secondSnapshot.channels[0]!.channelId),
  };
}

function wrapper(value: CommercialFoundationGateway) {
  return function Provider({ children }: { readonly children: ReactNode }) {
    return <ManagedCommercialFoundationProvider gateway={value}>{children}</ManagedCommercialFoundationProvider>;
  };
}

describe("ManagedCommercialFoundationProvider", () => {
  test("loads the managed foundation and reports exact readiness without inventing a Channel", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedCommercialFoundation, { wrapper: wrapper(value) });

    expect(result.current.phase).toBe("loading");
    await waitFor(() => expect(result.current.phase).toBe("ready"));
    expect(result.current.snapshot).toEqual(firstSnapshot);
    expect(result.current.readiness).toEqual({
      ready: false,
      issues: [{ code: "MISSING_ACTIVE_CHANNEL" }],
    });
    expect(result.current.operation).toBe("idle");
  });

  test("runs a revision-aware transition then refreshes from the server snapshot", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedCommercialFoundation, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    await act(async () => {
      await result.current.upsertChannel({
        channelId: null,
        channelCode: "FRONT_COUNTER",
        displayName: "หน้าร้าน",
        expectedRevision: null,
      });
    });

    expect(value.upsertChannel).toHaveBeenCalledWith({
      channelId: null,
      channelCode: "FRONT_COUNTER",
      displayName: "หน้าร้าน",
      expectedRevision: null,
    });
    expect(value.load).toHaveBeenCalledTimes(2);
    expect(result.current.snapshot).toEqual(secondSnapshot);
    expect(result.current.readiness).toEqual({ ready: true, issues: [] });
  });

  test("retains the last good snapshot and exposes retry after a failed transition", async () => {
    const value = gateway();
    vi.mocked(value.upsertBranch).mockRejectedValue(
      new SupabaseCommercialFoundationError("COMMERCIAL_FOUNDATION_REVISION_CONFLICT"),
    );
    const { result } = renderHook(useManagedCommercialFoundation, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    await act(async () => {
      await expect(result.current.upsertBranch({
        branchId: firstSnapshot.branches[0]!.branchId,
        branchCode: "MAIN",
        displayName: "สาขาหลัก",
        expectedRevision: 1,
      })).rejects.toMatchObject({ code: "COMMERCIAL_FOUNDATION_REVISION_CONFLICT" });
    });

    expect(result.current.phase).toBe("ready");
    expect(result.current.snapshot).toEqual(firstSnapshot);
    expect(result.current.errorCode).toBe("COMMERCIAL_FOUNDATION_REVISION_CONFLICT");
    expect(value.load).toHaveBeenCalledOnce();

    await act(async () => result.current.refresh());
    expect(result.current.snapshot).toEqual(secondSnapshot);
    expect(result.current.errorCode).toBeNull();
  });

  test("sanitizes an unknown initial-load failure and fails closed without a snapshot", async () => {
    const value = gateway();
    vi.mocked(value.load).mockReset().mockRejectedValue(new Error("private response body"));
    const { result } = renderHook(useManagedCommercialFoundation, { wrapper: wrapper(value) });

    await waitFor(() => expect(result.current.phase).toBe("error"));
    expect(result.current.snapshot).toBeNull();
    expect(result.current.errorCode).toBe("COMMERCIAL_FOUNDATION_UNKNOWN_ERROR");
    expect(JSON.stringify(result.current)).not.toContain("private response body");
  });
});
