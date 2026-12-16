import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import {
  SupabaseBranchCommercialError,
  type BranchCommercialGateway,
  type ManagedBranchCommercialSnapshot,
} from "../../data/commercial/SupabaseBranchCommercialClient.ts";
import { useManagedBranchCommercial } from "./ManagedBranchCommercialContext.ts";
import { ManagedBranchCommercialProvider } from "./ManagedBranchCommercialProvider.tsx";

const initial: ManagedBranchCommercialSnapshot = { assignments: [], configurations: [] };
const refreshed: ManagedBranchCommercialSnapshot = { assignments: [], configurations: [] };

function gateway(): BranchCommercialGateway {
  return {
    load: vi.fn().mockResolvedValueOnce(initial).mockResolvedValue(refreshed),
    execute: vi.fn(async () => "018f3f98-1111-7222-8333-123456789abc"),
  };
}

function wrapper(value: BranchCommercialGateway) {
  return function Provider({ children }: { readonly children: ReactNode }) {
    return <ManagedBranchCommercialProvider gateway={value}>{children}</ManagedBranchCommercialProvider>;
  };
}

describe("ManagedBranchCommercialProvider", () => {
  test("loads without opening the managed product route", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedBranchCommercial, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));
    expect(result.current.snapshot).toBe(initial);
  });

  test("runs one transition then refreshes", async () => {
    const value = gateway();
    const { result } = renderHook(useManagedBranchCommercial, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));
    await act(async () => result.current.execute({
      kind: "approve_assignment",
      assignmentId: "018f3f98-1111-7222-8333-123456789abc",
      expectedRevision: 1,
    }));
    expect(value.execute).toHaveBeenCalledOnce();
    expect(value.load).toHaveBeenCalledTimes(2);
    expect(result.current.snapshot).toBe(refreshed);
  });

  test("retains last good data and sanitizes a conflict", async () => {
    const value = gateway();
    vi.mocked(value.execute).mockRejectedValue(
      new SupabaseBranchCommercialError("BRANCH_COMMERCIAL_REVISION_CONFLICT"),
    );
    const { result } = renderHook(useManagedBranchCommercial, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));
    await act(async () => {
      await expect(result.current.execute({
        kind: "approve_assignment",
        assignmentId: "018f3f98-1111-7222-8333-123456789abc",
        expectedRevision: 1,
      })).rejects.toMatchObject({ code: "BRANCH_COMMERCIAL_REVISION_CONFLICT" });
    });
    expect(result.current.snapshot).toBe(initial);
    expect(result.current.errorCode).toBe("BRANCH_COMMERCIAL_REVISION_CONFLICT");
  });

  test("rejects overlapping commands before a second RPC starts", async () => {
    const value = gateway();
    let finish: ((id: string) => void) | undefined;
    vi.mocked(value.execute).mockImplementation(async () => new Promise<string>((resolve) => {
      finish = resolve;
    }));
    const { result } = renderHook(useManagedBranchCommercial, { wrapper: wrapper(value) });
    await waitFor(() => expect(result.current.phase).toBe("ready"));

    let pending: Promise<void> | undefined;
    await act(async () => {
      pending = result.current.execute({
        kind: "approve_assignment",
        assignmentId: "018f3f98-1111-7222-8333-123456789abc",
        expectedRevision: 1,
      });
      await Promise.resolve();
    });
    await expect(result.current.execute({
      kind: "approve_assignment",
      assignmentId: "018f3f98-1111-7222-8333-123456789abc",
      expectedRevision: 1,
    })).rejects.toMatchObject({ code: "BRANCH_COMMERCIAL_OPERATION_IN_PROGRESS" });
    expect(value.execute).toHaveBeenCalledOnce();

    await act(async () => {
      finish?.("018f3f98-1111-7222-8333-123456789abc");
      await pending;
    });
  });
});
