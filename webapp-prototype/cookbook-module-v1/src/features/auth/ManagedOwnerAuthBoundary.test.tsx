import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  CommercialSessionError,
  type CommercialSessionGateway,
  type CommercialSessionIdentity,
} from "../../data/commercial/SupabaseCommercialSessionClient.ts";
import { ManagedOwnerAuthBoundary } from "./ManagedOwnerAuthBoundary.tsx";
import { ManagedOwnerSessionProvider } from "./ManagedOwnerSessionProvider.tsx";

const OWNER: CommercialSessionIdentity = {
  authUserId: "018f3f98-1111-7222-8333-123456789abc",
  email: "owner@nntn.test",
};

afterEach(cleanup);

function gateway(initial: CommercialSessionIdentity | null): CommercialSessionGateway {
  return {
    read: vi.fn(async () => initial),
    subscribe: vi.fn(() => () => undefined),
    signIn: vi.fn(async () => OWNER),
    signOut: vi.fn(async () => undefined),
  };
}

function renderBoundary(value: CommercialSessionGateway) {
  return render(
    <ManagedOwnerSessionProvider gateway={value}>
      <ManagedOwnerAuthBoundary><p>ข้อมูลเจ้าของ</p></ManagedOwnerAuthBoundary>
    </ManagedOwnerSessionProvider>,
  );
}

describe("ManagedOwnerAuthBoundary", () => {
  test("does not mount managed content before an authenticated session exists", async () => {
    const value = gateway(null);
    renderBoundary(value);

    expect(screen.getByText("กำลังเชื่อมบัญชีเจ้าของกับ Cookbook…")).toBeVisible();
    expect(screen.queryByText("ข้อมูลเจ้าของ")).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "เข้าสู่ระบบเจ้าของ" })).toBeVisible();
    expect(screen.queryByText("ข้อมูลเจ้าของ")).not.toBeInTheDocument();
  });

  test("signs in with owner credentials and then reveals managed content", async () => {
    const value = gateway(null);
    renderBoundary(value);
    await screen.findByRole("heading", { name: "เข้าสู่ระบบเจ้าของ" });

    fireEvent.change(screen.getByLabelText("อีเมล"), { target: { value: " owner@nntn.test " } });
    fireEvent.change(screen.getByLabelText("รหัสผ่าน"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "เข้าสู่ระบบ" }));

    expect(await screen.findByText("ข้อมูลเจ้าของ")).toBeVisible();
    expect(value.signIn).toHaveBeenCalledWith("owner@nntn.test", "secret");
    expect(screen.getByText("owner@nntn.test")).toBeVisible();
  });

  test("keeps managed content closed after invalid credentials", async () => {
    const value = gateway(null);
    vi.mocked(value.signIn).mockRejectedValue(new CommercialSessionError("AUTH_INVALID_CREDENTIALS"));
    renderBoundary(value);
    await screen.findByRole("heading", { name: "เข้าสู่ระบบเจ้าของ" });

    fireEvent.change(screen.getByLabelText("อีเมล"), { target: { value: "owner@nntn.test" } });
    fireEvent.change(screen.getByLabelText("รหัสผ่าน"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "เข้าสู่ระบบ" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
    expect(screen.queryByText("ข้อมูลเจ้าของ")).not.toBeInTheDocument();
  });

  test("restores an existing session and signs out without exposing stale content", async () => {
    const value = gateway(OWNER);
    renderBoundary(value);
    expect(await screen.findByText("ข้อมูลเจ้าของ")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "ออกจากระบบ" }));

    await waitFor(() => expect(value.signOut).toHaveBeenCalledOnce());
    expect(await screen.findByRole("heading", { name: "เข้าสู่ระบบเจ้าของ" })).toBeVisible();
    expect(screen.queryByText("ข้อมูลเจ้าของ")).not.toBeInTheDocument();
  });
});
