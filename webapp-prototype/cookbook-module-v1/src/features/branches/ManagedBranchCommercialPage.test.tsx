import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type {
  ManagedBranchCommercialConfiguration,
  ManagedBranchMenuAssignment,
} from "../../data/commercial/SupabaseBranchCommercialClient.ts";
import {
  ManagedSalesCatalogContext,
  type ManagedSalesCatalogContextValue,
} from "../salesCatalog/ManagedSalesCatalogContext.ts";
import {
  ManagedBranchCommercialContext,
  type ManagedBranchCommercialContextValue,
} from "./ManagedBranchCommercialContext.ts";
import {
  ManagedCommercialFoundationContext,
  type ManagedCommercialFoundationContextValue,
} from "./ManagedCommercialFoundationContext.ts";
import { ManagedBranchCommercialPage } from "./ManagedBranchCommercialPage.tsx";

const branchId = "018f3f98-1111-7222-8333-123456789abc";
const channelId = "018f3f98-2222-7333-8444-123456789abc";
const salesItemId = "018f3f98-3333-7444-8555-123456789abc";
const assignmentId = "018f3f98-4444-7555-8666-123456789abc";
const configurationId = "018f3f98-5555-7666-8777-123456789abc";
const actorId = "018f3f98-6666-7777-8888-123456789abc";
const createdAt = "2026-08-19T01:00:00.000Z";

const assignment: ManagedBranchMenuAssignment = {
  assignmentId,
  branchId,
  state: "draft",
  effectiveFrom: "2026-09-01T00:00:00.000Z",
  salesItemIds: [salesItemId],
  revision: 1,
  auditTrail: [{
    action: "created",
    actorId,
    authority: "owner",
    occurredAt: createdAt,
    revision: 1,
  }],
  createdAt,
  updatedAt: createdAt,
};

const configuration: ManagedBranchCommercialConfiguration = {
  configurationId,
  assignmentId,
  branchId,
  channelId,
  state: "draft",
  effectiveFrom: "2026-09-01T00:00:00.000Z",
  channelAdjustments: [{
    adjustmentId: "channel-fee",
    label: "ค่าช่องทาง",
    kind: "percent_of_sales",
    valueText: "25",
  }],
  overheadScenario: { kind: "percent_of_sales", percentText: "5" },
  revision: 1,
  auditTrail: [{
    action: "created",
    actorId,
    authority: "owner",
    occurredAt: createdAt,
    revision: 1,
  }],
  createdAt,
  updatedAt: createdAt,
};

afterEach(cleanup);

function commercialContext(
  overrides: Partial<ManagedBranchCommercialContextValue> = {},
): ManagedBranchCommercialContextValue {
  return {
    phase: "ready",
    operation: "idle",
    snapshot: { assignments: [], configurations: [] },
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
    items: [{
      salesItemId,
      code: "STEW-RICE",
      customerName: "ข้าวหน้าเนื้อตุ๋น",
      description: null,
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: null,
      state: "approved",
      revision: 2,
      createdAt,
      updatedAt: "2026-08-19T01:00:00.001Z",
      auditTrail: [],
    }],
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
  commercial = commercialContext(),
  catalog = catalogContext(),
  foundation = foundationContext(),
}: {
  readonly commercial?: ManagedBranchCommercialContextValue;
  readonly catalog?: ManagedSalesCatalogContextValue;
  readonly foundation?: ManagedCommercialFoundationContextValue;
} = {}) {
  return render(
    <ManagedCommercialFoundationContext.Provider value={foundation}>
      <ManagedSalesCatalogContext.Provider value={catalog}>
        <ManagedBranchCommercialContext.Provider value={commercial}>
          <ManagedBranchCommercialPage />
        </ManagedBranchCommercialContext.Provider>
      </ManagedSalesCatalogContext.Provider>
    </ManagedCommercialFoundationContext.Provider>,
  );
}

test("creates a branch assignment from approved central Sales Items", async () => {
  const commercial = commercialContext();
  renderPage({ commercial });
  const section = screen.getByRole("heading", { name: "สร้างชุดเมนูของสาขา" }).closest("section")!;

  fireEvent.change(within(section).getByLabelText("สาขา"), { target: { value: branchId } });
  fireEvent.change(within(section).getByLabelText("มีผลตั้งแต่"), { target: { value: "2026-09-01" } });
  fireEvent.click(within(section).getByLabelText(/ข้าวหน้าเนื้อตุ๋น/u));
  fireEvent.click(within(section).getByRole("button", { name: "สร้างชุดเมนูแบบร่าง" }));

  await waitFor(() => expect(commercial.execute).toHaveBeenCalledWith({
    kind: "create_assignment",
    branchId,
    effectiveFrom: "2026-09-01T00:00:00.000Z",
    salesItemIds: [salesItemId],
  }));
});

test("approves a clean assignment with its current optimistic revision", async () => {
  const commercial = commercialContext({
    snapshot: { assignments: [assignment], configurations: [] },
  });
  renderPage({ commercial });

  fireEvent.click(screen.getByRole("button", { name: "เจ้าของอนุมัติ" }));

  await waitFor(() => expect(commercial.execute).toHaveBeenCalledWith({
    kind: "approve_assignment",
    assignmentId,
    expectedRevision: 1,
  }));
});

test.each([
  ["missing", []],
  ["not approved", [{ ...catalogContext().items![0]!, state: "draft" as const }]],
])("blocks assignment approval when a selected Sales Item is %s", (_case, items) => {
  renderPage({
    commercial: commercialContext({
      snapshot: { assignments: [assignment], configurations: [] },
    }),
    catalog: catalogContext({ items }),
  });

  expect(screen.getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
  expect(screen.getByText("ต้องใช้ Sales Item ที่อนุมัติแล้วครบทุกตัวก่อนอนุมัติชุดเมนู"))
    .toBeVisible();
});

test("replaces a draft assignment before allowing approval of changed item facts", async () => {
  const secondSalesItemId = "018f3f98-7777-7888-8999-123456789abc";
  const commercial = commercialContext({
    snapshot: { assignments: [assignment], configurations: [] },
  });
  const catalog = catalogContext({
    items: [
      ...catalogContext().items!,
      {
        ...catalogContext().items![0]!,
        salesItemId: secondSalesItemId,
        code: "BASIL-RICE",
        customerName: "ข้าวกะเพราเนื้อตุ๋น",
      },
    ],
  });
  renderPage({ commercial, catalog });
  const card = screen.getByText("มีผล 2026-09-01 · revision 1").closest("article")!;

  fireEvent.click(within(card).getByLabelText(/ข้าวกะเพราเนื้อตุ๋น/u));
  expect(within(card).getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
  fireEvent.click(within(card).getByRole("button", { name: "บันทึกรายการ" }));

  await waitFor(() => expect(commercial.execute).toHaveBeenCalledWith({
    kind: "replace_assignment_draft",
    assignmentId,
    expectedRevision: 1,
    salesItemIds: [salesItemId, secondSalesItemId],
  }));
});

test("creates a channel configuration only from an approved assignment", async () => {
  const approvedAssignment = { ...assignment, state: "approved" as const, revision: 2 };
  const commercial = commercialContext({
    snapshot: { assignments: [approvedAssignment], configurations: [] },
  });
  renderPage({ commercial });
  const section = screen.getByRole("heading", { name: "สร้างคอนฟิกสาขา × ช่องทาง" }).closest("section")!;

  fireEvent.change(within(section).getByLabelText("ชุดเมนูที่อนุมัติแล้ว"), { target: { value: assignmentId } });
  fireEvent.change(within(section).getByLabelText("ช่องทาง"), { target: { value: channelId } });
  fireEvent.change(within(section).getByLabelText("มีผลตั้งแต่"), { target: { value: "2026-09-02" } });
  fireEvent.change(within(section).getByLabelText("ค่าช่องทาง"), { target: { value: "25" } });
  fireEvent.change(within(section).getByLabelText("ค่า Overhead"), { target: { value: "5" } });
  fireEvent.click(within(section).getByRole("button", { name: "สร้างคอนฟิกแบบร่าง" }));

  await waitFor(() => expect(commercial.execute).toHaveBeenCalledWith({
    kind: "create_configuration",
    assignmentId,
    branchId,
    channelId,
    effectiveFrom: "2026-09-02T00:00:00.000Z",
    channelAdjustments: [{
      adjustmentId: "channel-fee",
      label: "ค่าช่องทาง",
      kind: "percent_of_sales",
      valueText: "25",
    }],
    overheadScenario: { kind: "percent_of_sales", percentText: "5" },
  }));
  expect(JSON.stringify(vi.mocked(commercial.execute).mock.calls[0])).not.toMatch(/actor|authority|occurred/i);
});

test("requires saving edited configuration facts before owner approval", async () => {
  const commercial = commercialContext({
    snapshot: {
      assignments: [{ ...assignment, state: "approved" }],
      configurations: [configuration],
    },
  });
  renderPage({ commercial });
  const card = screen.getByText("สาขาหลัก × หน้าร้าน").closest("article")!;
  const approve = within(card).getByRole("button", { name: "เจ้าของอนุมัติ" });

  expect(approve).toBeEnabled();
  fireEvent.change(within(card).getByLabelText("ค่าช่องทาง"), { target: { value: "30" } });

  expect(approve).toBeDisabled();
  expect(within(card).getByText("บันทึกค่าที่แก้ก่อนอนุมัติ เพื่อให้อนุมัติข้อมูล revision ปัจจุบัน")).toBeVisible();
  fireEvent.click(within(card).getByRole("button", { name: "บันทึกคอนฟิก" }));

  await waitFor(() => expect(commercial.execute).toHaveBeenCalledWith({
    kind: "replace_configuration_draft",
    configurationId,
    expectedRevision: 1,
    effectiveFrom: "2026-09-01T00:00:00.000Z",
    channelAdjustments: [{
      adjustmentId: "channel-fee",
      label: "ค่าช่องทาง",
      kind: "percent_of_sales",
      valueText: "30",
    }],
    overheadScenario: { kind: "percent_of_sales", percentText: "5" },
  }));
});

test("approves a clean configuration with its current optimistic revision", async () => {
  const commercial = commercialContext({
    snapshot: {
      assignments: [{ ...assignment, state: "approved" }],
      configurations: [configuration],
    },
  });
  renderPage({ commercial });
  const card = screen.getByText("สาขาหลัก × หน้าร้าน").closest("article")!;

  fireEvent.click(within(card).getByRole("button", { name: "เจ้าของอนุมัติ" }));

  await waitFor(() => expect(commercial.execute).toHaveBeenCalledWith({
    kind: "approve_configuration",
    configurationId,
    expectedRevision: 1,
  }));
});

test.each([
  ["assignment is still draft", assignment],
  ["assignment starts after configuration", {
    ...assignment,
    state: "approved" as const,
    effectiveFrom: "2026-09-02T00:00:00.000Z",
  }],
])("blocks configuration approval when %s", (_case, dependency) => {
  renderPage({
    commercial: commercialContext({
      snapshot: { assignments: [dependency], configurations: [configuration] },
    }),
  });
  const card = screen.getByText("สาขาหลัก × หน้าร้าน").closest("article")!;

  expect(within(card).getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
  expect(within(card).getByText("ต้องมีชุดเมนูสาขาที่อนุมัติแล้วและมีผลไม่ช้ากว่าคอนฟิกนี้"))
    .toBeVisible();
});

test("retains last-good records but disables mutations until every dependency refreshes", () => {
  const commercial = commercialContext({
    snapshot: { assignments: [assignment], configurations: [configuration] },
    errorCode: "BRANCH_COMMERCIAL_NETWORK_ERROR",
  });
  const catalog = catalogContext();
  const foundation = foundationContext();
  renderPage({ commercial, catalog, foundation });

  expect(screen.getByRole("alert")).toHaveTextContent("กำลังแสดงข้อมูลล่าสุดที่เคยโหลดได้");
  const mutationButtons = screen.getAllByRole("button").filter((button) => (
    button.textContent !== "โหลดข้อมูลใหม่"
  ));
  expect(mutationButtons.length).toBeGreaterThan(4);
  for (const button of mutationButtons) expect(button).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "โหลดข้อมูลใหม่" }));

  expect(commercial.refresh).toHaveBeenCalledOnce();
  expect(catalog.refresh).toHaveBeenCalledOnce();
  expect(foundation.refresh).toHaveBeenCalledOnce();
});

test.each(["commercial", "catalog", "foundation"] as const)(
  "disables every mutation while %s is saving without mislabeling data as stale",
  (savingDependency) => {
    renderPage({
      commercial: commercialContext({
        operation: savingDependency === "commercial" ? "saving" : "idle",
        snapshot: { assignments: [assignment], configurations: [configuration] },
      }),
      catalog: catalogContext({
        operation: savingDependency === "catalog" ? "saving" : "idle",
      }),
      foundation: foundationContext({
        operation: savingDependency === "foundation" ? "saving" : "idle",
      }),
    });

    const mutationButtons = screen.getAllByRole("button");
    expect(mutationButtons.length).toBeGreaterThan(5);
    for (const button of mutationButtons) expect(button).toBeDisabled();
    expect(screen.queryByText("กำลังแสดงข้อมูลล่าสุดที่เคยโหลดได้", { exact: false }))
      .not.toBeInTheDocument();
  },
);

test("fails closed while any required managed source is unavailable", () => {
  renderPage({ commercial: commercialContext({ phase: "error", snapshot: null }) });
  expect(screen.getByRole("heading", { name: "สาขาและเมนู" })).toBeVisible();
  expect(screen.getByRole("alert")).toHaveTextContent("เปิดข้อมูลสาขาและเมนูไม่ได้");
  expect(screen.queryByRole("button", { name: "สร้างชุดเมนูแบบร่าง" })).not.toBeInTheDocument();
});
