import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import {
  ManagedSalesCatalogContext,
  type ManagedSalesCatalogContextValue,
} from "./ManagedSalesCatalogContext.ts";
import { ManagedSalesCatalogPage } from "./ManagedSalesCatalogPage.tsx";

const cookbookState = vi.hoisted(() => ({ recipes: [] as Array<Record<string, unknown>> }));
vi.mock("../cookbook/CookbookDocumentProvider.tsx", () => ({
  useOptionalCookbookDocument: () => ({ document: { recipes: cookbookState.recipes } }),
}));

afterEach(() => {
  cleanup();
  cookbookState.recipes = [];
});

function context(
  overrides: Partial<ManagedSalesCatalogContextValue> = {},
): ManagedSalesCatalogContextValue {
  return {
    phase: "ready",
    operation: "idle",
    items: [],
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

function renderPage(value: ManagedSalesCatalogContextValue) {
  return render(<ManagedSalesCatalogContext.Provider value={value}>
    <ManagedSalesCatalogPage />
  </ManagedSalesCatalogContext.Provider>);
}

test("creates a branch-agnostic Sales Item draft from explicit recipe references", async () => {
  const value = context();
  renderPage(value);

  fireEvent.change(screen.getByLabelText("รหัสคงที่"), { target: { value: "STEW-RICE" } });
  fireEvent.change(screen.getByLabelText("ชื่อที่ลูกค้าเห็น"), { target: { value: "ข้าวหน้าเนื้อตุ๋น" } });
  fireEvent.change(screen.getByLabelText("Recipe Master ID"), { target: { value: "RCP-001" } });
  fireEvent.click(screen.getByRole("button", { name: "สร้างแบบร่าง" }));

  await waitFor(() => expect(value.create).toHaveBeenCalledWith({
    code: "STEW-RICE",
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    description: null,
    recipeMasterRef: "RCP-001",
    recipeConfigurationRef: null,
  }));
  expect(await screen.findByText("สร้าง Sales Item แบบร่างแล้ว")).toBeVisible();
  expect(document.body).not.toHaveTextContent(/branchId|channelId|Recipe Cost/iu);
});

test("marks a failed draft creation as an error instead of a success status", async () => {
  const value = context({ create: vi.fn(async () => { throw new Error("private response"); }) });
  renderPage(value);

  fireEvent.change(screen.getByLabelText("รหัสคงที่"), { target: { value: "STEW-RICE" } });
  fireEvent.change(screen.getByLabelText("ชื่อที่ลูกค้าเห็น"), { target: { value: "ข้าวหน้าเนื้อตุ๋น" } });
  fireEvent.change(screen.getByLabelText("Recipe Master ID"), { target: { value: "RCP-001" } });
  fireEvent.click(screen.getByRole("button", { name: "สร้างแบบร่าง" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("สร้าง Sales Item ไม่สำเร็จ");
  expect(document.body).not.toHaveTextContent("private response");
});

test("fails closed when a draft points to a Recipe Master that is not loaded", () => {
  const value = context({
    items: [{
      salesItemId: "018f3f98-4444-7555-8666-123456789abc",
      code: "STEW-RICE",
      customerName: "ข้าวหน้าเนื้อตุ๋น",
      description: null,
      recipeMasterRef: "RCP-MISSING",
      recipeConfigurationRef: null,
      state: "draft",
      revision: 1,
      createdAt: "2026-08-18T01:00:00.000Z",
      updatedAt: "2026-08-18T01:00:00.000Z",
      auditTrail: [{
        action: "created",
        actorId: "018f3f98-1111-7222-8333-123456789abc",
        occurredAt: "2026-08-18T01:00:00.000Z",
        revision: 1,
      }],
    }],
  });
  renderPage(value);

  expect(screen.getByText("ยังอนุมัติไม่ได้: ไม่พบ Recipe Master")).toBeVisible();
  expect(screen.getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
});

test("requires an explicit configuration when the Recipe Master has managed variants", async () => {
  cookbookState.recipes = [{
    recipeId: "RCP-MASTER",
    active: true,
    recordRole: "recipe_master",
    parentRecipeIds: [],
  }, {
    recipeId: "RCP-CONFIG-L",
    active: true,
    recordRole: "menu_config",
    parentRecipeIds: ["RCP-MASTER"],
  }];
  const baseItem = {
    salesItemId: "018f3f98-4444-7555-8666-123456789abc",
    code: "STEW-RICE",
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    description: null,
    recipeMasterRef: "RCP-MASTER",
    state: "draft" as const,
    revision: 1,
    createdAt: "2026-08-18T01:00:00.000Z",
    updatedAt: "2026-08-18T01:00:00.000Z",
    auditTrail: [{
      action: "created" as const,
      actorId: "018f3f98-1111-7222-8333-123456789abc",
      occurredAt: "2026-08-18T01:00:00.000Z",
      revision: 1,
    }],
  };
  const unresolved = context({ items: [{ ...baseItem, recipeConfigurationRef: null }] });
  const { unmount } = renderPage(unresolved);
  expect(screen.getByText("ยังอนุมัติไม่ได้: ไม่พบ Recipe Configuration")).toBeVisible();
  expect(screen.getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
  unmount();

  const resolved = context({ items: [{ ...baseItem, recipeConfigurationRef: "RCP-CONFIG-L" }] });
  renderPage(resolved);
  fireEvent.click(screen.getByRole("button", { name: "เจ้าของอนุมัติ" }));
  await waitFor(() => expect(resolved.approve).toHaveBeenCalledWith({
    salesItemId: baseItem.salesItemId,
    expectedRevision: 1,
    evidence: {
      recipeMasterRef: "RCP-MASTER",
      masterResolved: true,
      configurationRequired: true,
      recipeConfigurationRef: "RCP-CONFIG-L",
      configurationResolved: true,
    },
  }));
});

test.each([
  { name: "retained stale data", operation: "idle" as const, errorCode: "SALES_CATALOG_REQUEST_FAILED" as const },
  { name: "an in-flight write", operation: "saving" as const, errorCode: null },
])("disables every visible mutation during $name", async ({ operation, errorCode }) => {
  cookbookState.recipes = [{
    recipeId: "RCP-MASTER",
    active: true,
    recordRole: "recipe_master",
    parentRecipeIds: [],
  }];
  const draft = {
    salesItemId: "018f3f98-4444-7555-8666-123456789abc",
    code: "STEW-RICE",
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    description: null,
    recipeMasterRef: "RCP-MASTER",
    recipeConfigurationRef: null,
    state: "draft" as const,
    revision: 1,
    createdAt: "2026-08-18T01:00:00.000Z",
    updatedAt: "2026-08-18T01:00:00.000Z",
    auditTrail: [{
      action: "created" as const,
      actorId: "018f3f98-1111-7222-8333-123456789abc",
      occurredAt: "2026-08-18T01:00:00.000Z",
      revision: 1,
    }],
  };
  const retired = {
    ...draft,
    salesItemId: "018f3f98-5555-7666-8777-123456789abc",
    code: "STEW-RICE-OLD",
    state: "retired" as const,
    revision: 2,
  };
  const value = context({ operation, errorCode, items: [draft, retired] });
  renderPage(value);

  expect(screen.getByRole("button", { name: "สร้างแบบร่าง" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "เจ้าของอนุมัติ" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "เปิดเป็นแบบร่าง" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "เลิกใช้" })).toBeDisabled();
  if (errorCode !== null) {
    expect(screen.getByRole("alert")).toHaveTextContent("ข้อมูลอาจไม่เป็นปัจจุบัน");
    fireEvent.click(screen.getByRole("button", { name: "โหลดข้อมูลใหม่" }));
    await waitFor(() => expect(value.refresh).toHaveBeenCalledOnce());
  }
});
