import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { CommercialFoundationSnapshot } from "../../domain/sales/commercialFoundation.ts";
import {
  ManagedCommercialFoundationContext,
  type ManagedCommercialFoundationContextValue,
} from "./ManagedCommercialFoundationContext.ts";
import { ManagedCommercialFoundationEditor } from "./ManagedCommercialFoundationEditor.tsx";

const snapshot: CommercialFoundationSnapshot = {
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
    revision: 2,
    createdAt: "2026-08-18T01:00:00.000Z",
    updatedAt: "2026-08-18T02:00:00.000Z",
  }],
  channels: [{
    channelId: "018f3f98-3333-7444-8555-123456789abc",
    channelCode: "DINEIN",
    displayName: "หน้าร้าน",
    revision: 3,
    createdAt: "2026-08-18T01:00:00.000Z",
    updatedAt: "2026-08-18T03:00:00.000Z",
  }],
};

function foundation(
  overrides: Partial<ManagedCommercialFoundationContextValue> = {},
): ManagedCommercialFoundationContextValue {
  return {
    phase: "ready",
    operation: "idle",
    snapshot,
    readiness: { ready: true, issues: [] },
    errorCode: null,
    refresh: vi.fn(async () => undefined),
    upsertBranch: vi.fn(async () => undefined),
    upsertChannel: vi.fn(async () => undefined),
    ...overrides,
  };
}

function renderEditor(value: ManagedCommercialFoundationContextValue) {
  return render(
    <ManagedCommercialFoundationContext.Provider value={value}>
      <ManagedCommercialFoundationEditor />
    </ManagedCommercialFoundationContext.Provider>,
  );
}

afterEach(cleanup);

describe("ManagedCommercialFoundationEditor", () => {
  test("creates canonical Branch and Channel records with trimmed owner input", async () => {
    const value = foundation();
    renderEditor(value);

    fireEvent.change(screen.getByLabelText("รหัสสาขาใหม่"), { target: { value: "BANGNA" } });
    fireEvent.change(screen.getByLabelText("ชื่อสาขาใหม่"), { target: { value: " Glass บางนา " } });
    fireEvent.click(screen.getByRole("button", { name: "เพิ่มสาขา" }));
    await waitFor(() => expect(value.upsertBranch).toHaveBeenCalledWith({
      branchId: null,
      branchCode: "BANGNA",
      displayName: "Glass บางนา",
      expectedRevision: null,
    }));

    fireEvent.change(screen.getByLabelText("รหัสช่องทางใหม่"), { target: { value: "DELIVERY" } });
    fireEvent.change(screen.getByLabelText("ชื่อช่องทางใหม่"), { target: { value: " เดลิเวอรี " } });
    fireEvent.click(screen.getByRole("button", { name: "เพิ่มช่องทาง" }));
    await waitFor(() => expect(value.upsertChannel).toHaveBeenCalledWith({
      channelId: null,
      channelCode: "DELIVERY",
      displayName: "เดลิเวอรี",
      expectedRevision: null,
    }));
  });

  test("locks canonical codes and updates display names with the current revision", async () => {
    const value = foundation();
    renderEditor(value);
    const branch = screen.getByRole("article", { name: "สาขา MAIN" });

    expect(within(branch).getByText("MAIN")).toBeVisible();
    expect(within(branch).queryByRole("textbox", { name: /รหัส/ })).not.toBeInTheDocument();
    fireEvent.change(within(branch).getByLabelText("ชื่อแสดงผลสาขา MAIN"), {
      target: { value: "ครัวกลาง" },
    });
    fireEvent.click(within(branch).getByRole("button", { name: "บันทึกชื่อสาขา MAIN" }));

    await waitFor(() => expect(value.upsertBranch).toHaveBeenCalledWith({
      branchId: snapshot.branches[0]!.branchId,
      branchCode: "MAIN",
      displayName: "ครัวกลาง",
      expectedRevision: 2,
    }));
  });

  test("fails closed for retained stale data and refreshes instead of mutating", async () => {
    const value = foundation({ errorCode: "COMMERCIAL_FOUNDATION_NETWORK_ERROR" });
    renderEditor(value);

    expect(screen.getByRole("alert")).toHaveTextContent("ข้อมูลอาจไม่เป็นปัจจุบัน");
    expect(screen.getByRole("button", { name: "เพิ่มสาขา" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "เพิ่มช่องทาง" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "บันทึกชื่อสาขา MAIN" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "โหลดข้อมูลใหม่" }));
    await waitFor(() => expect(value.refresh).toHaveBeenCalledOnce());
    expect(value.upsertBranch).not.toHaveBeenCalled();
    expect(value.upsertChannel).not.toHaveBeenCalled();
  });

  test("keeps entered identity data when a sanitized managed mutation fails", async () => {
    const value = foundation({
      upsertBranch: vi.fn(async () => { throw new Error("private response"); }),
    });
    renderEditor(value);
    fireEvent.change(screen.getByLabelText("รหัสสาขาใหม่"), { target: { value: "CENTRAL" } });
    fireEvent.change(screen.getByLabelText("ชื่อสาขาใหม่"), { target: { value: "Central" } });
    fireEvent.click(screen.getByRole("button", { name: "เพิ่มสาขา" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("บันทึกไม่ได้");
    expect(screen.getByLabelText("รหัสสาขาใหม่")).toHaveValue("CENTRAL");
    expect(screen.getByLabelText("ชื่อสาขาใหม่")).toHaveValue("Central");
    expect(document.body).not.toHaveTextContent("private response");
  });

  test("disables every mutation while one foundation command is saving", () => {
    renderEditor(foundation({ operation: "saving" }));
    expect(screen.getByRole("region", { name: "จัดการสาขาและช่องทางกลาง" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "เพิ่มสาขา" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "เพิ่มช่องทาง" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "บันทึกชื่อสาขา MAIN" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "บันทึกชื่อช่องทาง DINEIN" })).toBeDisabled();
  });

  test("renders nothing without a loaded managed snapshot", () => {
    const value = foundation({ phase: "loading", snapshot: null, readiness: null });
    const { container } = renderEditor(value);
    expect(container).toBeEmptyDOMElement();
  });
});
