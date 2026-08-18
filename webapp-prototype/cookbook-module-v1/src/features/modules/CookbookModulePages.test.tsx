import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import { resolveCookbookRuntime } from "../../config/cookbookRuntime.ts";
import type { CommercialFoundationGateway } from "../../data/commercial/SupabaseCommercialFoundationClient.ts";
import { ManagedCommercialFoundationProvider } from "../branches/ManagedCommercialFoundationProvider.tsx";
import type { SalesCatalogGateway } from "../../data/commercial/SupabaseSalesCatalogClient.ts";
import { ManagedSalesCatalogProvider } from "../salesCatalog/ManagedSalesCatalogProvider.tsx";
import { CookbookSettingsPage } from "./CookbookModulePages.tsx";

const gateway: CommercialFoundationGateway = {
  load: vi.fn(async () => ({
    schemaVersion: "1.0.0" as const,
    members: [{
      authUserId: "018f3f98-1111-7222-8333-123456789abc",
      role: "owner" as const,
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
  })),
  upsertBranch: vi.fn(),
  upsertChannel: vi.fn(),
};

const salesCatalogGateway: SalesCatalogGateway = {
  load: vi.fn(async () => []),
  create: vi.fn(),
  replaceDraft: vi.fn(),
  approve: vi.fn(),
  reopen: vi.fn(),
  retire: vi.fn(),
};

afterEach(cleanup);

describe("Cookbook Settings", () => {
  test("shows honest managed foundation facts without claiming the blocked workflows are connected", async () => {
    render(
      <MemoryRouter>
        <ManagedCommercialFoundationProvider gateway={gateway}>
          <CookbookSettingsPage runtime={resolveCookbookRuntime("managed-owner")} />
        </ManagedCommercialFoundationProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("1 สาขา · 0 ช่องทาง")).toBeVisible();
    expect(screen.getByText("ต้องเพิ่มช่องทาง")).toBeVisible();
    expect(screen.getAllByText("รอเชื่อมระบบจริง")).toHaveLength(4);
    expect(screen.queryByText(/Supabase|schema|RPC|adapter/iu)).not.toBeInTheDocument();
  });

  test("does not render a fake foundation status when no managed provider is bound", () => {
    render(
      <MemoryRouter>
        <CookbookSettingsPage runtime={resolveCookbookRuntime("managed-owner")} />
      </MemoryRouter>,
    );

    expect(screen.queryByText("ข้อมูลสาขาและช่องทาง")).not.toBeInTheDocument();
  });

  test("shows an honest empty Sales Catalog status only when its managed provider is bound", async () => {
    render(
      <MemoryRouter>
        <ManagedSalesCatalogProvider gateway={salesCatalogGateway}>
          <CookbookSettingsPage runtime={resolveCookbookRuntime("managed-owner")} />
        </ManagedSalesCatalogProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("0 รายการขายกลาง · อนุมัติแล้ว 0")).toBeVisible();
    expect(screen.getByText("ยังไม่มีรายการขายกลาง")).toBeVisible();
    expect(screen.queryByText(/schema|RPC|Supabase/iu)).not.toBeInTheDocument();
  });

  test("shows a retryable sanitized error when the managed foundation cannot load", async () => {
    const failingGateway: CommercialFoundationGateway = {
      load: vi.fn(async () => { throw new Error("private network response"); }),
      upsertBranch: vi.fn(),
      upsertChannel: vi.fn(),
    };
    render(
      <MemoryRouter>
        <ManagedCommercialFoundationProvider gateway={failingGateway}>
          <CookbookSettingsPage runtime={resolveCookbookRuntime("managed-owner")} />
        </ManagedCommercialFoundationProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("กำลังตรวจข้อมูลสาขาและช่องทาง");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "เปิดข้อมูลสาขาและช่องทางไม่ได้ ตรวจการเข้าสู่ระบบแล้วลองใหม่",
    );
    expect(screen.getByRole("button", { name: "ลองใหม่" })).toBeEnabled();
    expect(document.body).not.toHaveTextContent("private network response");
  });
});
