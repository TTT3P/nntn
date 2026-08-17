import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { FoodCostPage, FoodCostWorkspace } from "./FoodCostPage.tsx";

const providerState = vi.hoisted(() => ({ ingredientState: "ready" as "loading" | "ready" | "error" | "missing" }));

vi.mock("../cookbook/CookbookDocumentProvider", () => ({
  useCookbookDocument: () => ({ document: makeDocument() }),
}));
vi.mock("../ingredients/IngredientMasterProvider", () => ({
  useIngredientMaster: () => ({
    state: providerState.ingredientState,
    snapshot: providerState.ingredientState === "ready" ? makeIngredientMasterSnapshot() : null,
    revision: null,
    readLatest: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  providerState.ingredientState = "ready";
});

function makeDocument(): CookbookV6Document {
  const line = (lineId: string, name: string, specificationId: string | null, amountText: string, unitText: string) => ({
    lineId, name, kind: "ingredient" as const, amountText, unitText, sourceDisplayText: `${amountText} ${unitText}`,
    ingredientId: specificationId === null ? null : `ingredient-${lineId}`, ingredientSpecificationId: specificationId,
    componentRecipeId: null, servingNote: "", costBasisText: "", decisionStatus: "confirmed", selectedSource: null, active: true,
  });
  return {
    schemaVersion: "6.0.0", generatedAt: "2026-08-13T00:00:00.000Z",
    derivedFrom: { v5Path: "v5.json", v5Sha256: "a".repeat(64), catalogSha256: "b".repeat(64) },
    recipes: [{
      recipeId: "RCP-COMPLETE", code: "RCP-COMPLETE", name: "ไข่ข้น", kind: "sellable_menu", category: "เมนูอาหาร",
      active: true, reviewState: "", sourceLocators: [], yieldText: "1 ที่", operationalNotes: [], methodDecisionNote: "",
      ingredients: [line("line-complete", "ซอสหอยนางรม", "spec-oyster-sauce-standard", "70", "gram")],
      methodSteps: [], blockers: [], workDocuments: {}, parentRecipeIds: [], lineage: { source: "catalog", sourceRecipeId: null },
    }, {
      recipeId: "RCP-PARTIAL", code: "RCP-PARTIAL", name: "ข้าวตัวอย่าง", kind: "sellable_menu", category: "เมนูอาหาร",
      active: true, reviewState: "", sourceLocators: [], yieldText: "1 ที่", operationalNotes: [], methodDecisionNote: "",
      ingredients: [
        line("line-ready", "ซอสหอยนางรม", "spec-oyster-sauce-standard", "70", "gram"),
        line("line-missing", "ผงปรุง", null, "1/2", "ช้อนชา"),
      ], methodSteps: [], blockers: [], workDocuments: {}, parentRecipeIds: [], lineage: { source: "catalog", sourceRecipeId: null },
    }, {
      recipeId: "RCP-EMPTY", code: "RCP-EMPTY", name: "สูตรรอกรอก", kind: "prepared_recipe", category: "ยังไม่จัดหมวด",
      active: true, reviewState: "", sourceLocators: [], yieldText: "", operationalNotes: [], methodDecisionNote: "",
      ingredients: [], methodSteps: [], blockers: [], workDocuments: {}, parentRecipeIds: [], lineage: { source: "catalog", sourceRecipeId: null },
    }],
  };
}

function LocationProbe() {
  const location = useLocation();
  return <output aria-label="current route">{location.pathname}{location.search}</output>;
}

function renderWorkspace(path = "/food-cost", ingredientMaster = makeIngredientMasterSnapshot()) {
  return render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/food-cost" element={<><FoodCostWorkspace document={makeDocument()} ingredientMaster={ingredientMaster} snapshotAt="2026-08-13T00:00:00.000Z" /><LocationProbe /></>} />
      <Route path="/food-cost/:recipeId" element={<><FoodCostWorkspace document={makeDocument()} ingredientMaster={ingredientMaster} snapshotAt="2026-08-13T00:00:00.000Z" /><LocationProbe /></>} />
    </Routes>
  </MemoryRouter>);
}

describe("FoodCostWorkspace", () => {
  test("shows complete, partial and empty recipes without blocking navigation", async () => {
    renderWorkspace();
    expect(screen.getByRole("heading", { name: "ต้นทุนสูตร" })).toBeVisible();
    expect(screen.getByRole("link", { name: "เปิดสูตรไข่ข้น" })).toHaveAttribute("href", "/recipes/RCP-COMPLETE");
    expect(screen.getByRole("button", { name: /ไข่ข้น/ })).toHaveTextContent("ครบแล้ว");
    expect(screen.getByRole("button", { name: /ข้าวตัวอย่าง/ })).toHaveTextContent("ข้อมูลไม่ครบ");
    expect(screen.getByRole("button", { name: /สูตรรอกรอก/ })).toHaveTextContent("ยังไม่มีวัตถุดิบ");
    expect(screen.getByRole("button", { name: /สูตรรอกรอก/ })).toHaveTextContent("0 รายการ");
    expect(screen.getByRole("button", { name: /สูตรรอกรอก/ })).not.toHaveTextContent("ยังไม่มีรายการสำหรับคำนวณ");

    await userEvent.click(screen.getByRole("button", { name: /ข้าวตัวอย่าง/ }));
    const detail = screen.getByRole("region", { name: "รายละเอียดต้นทุน ข้าวตัวอย่าง" });
    expect(detail).toHaveTextContent("ยอดต้นทุนที่รู้แล้ว");
    expect(detail).toHaveTextContent("฿6.50");
    expect(detail).toHaveTextContent("คำนวณได้ 1 จาก 2 รายการ");
    expect(detail).toHaveTextContent("เลือกวัตถุดิบให้ตรงรายการก่อน");
    expect(detail).not.toHaveTextContent(/MISSING_|COMPONENT_|STALE_/u);
    expect(within(detail).getByRole("link", { name: "แก้ไขสูตร" })).toHaveAttribute("href", "/recipes/RCP-PARTIAL/edit");
  });

  test("uses the recipe URL as the selected Food Cost detail", async () => {
    renderWorkspace("/food-cost/RCP-PARTIAL");
    expect(screen.getByRole("region", { name: "รายละเอียดต้นทุน ข้าวตัวอย่าง" })).toBeVisible();
    expect(screen.getByRole("button", { name: /ข้าวตัวอย่าง/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("current route")).toHaveTextContent("/food-cost/RCP-PARTIAL");

    await userEvent.click(screen.getByRole("button", { name: /ไข่ข้น/ }));
    expect(screen.getByRole("region", { name: "รายละเอียดต้นทุน ไข่ข้น" })).toBeVisible();
    expect(screen.getByLabelText("current route")).toHaveTextContent("/food-cost/RCP-COMPLETE");
  });

  test("canonicalizes the base route and fails closed for an unknown recipe ID", async () => {
    const first = renderWorkspace();
    expect(await screen.findByLabelText("current route")).toHaveTextContent("/food-cost/RCP-COMPLETE");
    first.unmount();

    renderWorkspace("/food-cost/RCP-NOT-FOUND");
    expect(screen.getByRole("heading", { name: "ไม่พบสูตรต้นทุนนี้" })).toBeVisible();
    expect(screen.queryByRole("region", { name: /รายละเอียดต้นทุน/u })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "กลับไปต้นทุนสูตร" })).toHaveAttribute("href", "/food-cost");
  });

  test("searches and filters the real recipe views", async () => {
    renderWorkspace();
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: "ค้นหาสูตร" }), "ไข่ข้น");
    expect(screen.getByRole("button", { name: /ไข่ข้น/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /ข้าวตัวอย่าง/ })).not.toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox", { name: "ค้นหาสูตร" }));
    await user.selectOptions(screen.getByLabelText("สถานะต้นทุน"), "partial");
    expect(screen.queryByRole("button", { name: /ไข่ข้น/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /ข้าวตัวอย่าง/ })).toBeVisible();
    expect(screen.getByRole("button", { name: /สูตรรอกรอก/ })).toBeVisible();
    expect(screen.getByRole("region", { name: "รายละเอียดต้นทุน ข้าวตัวอย่าง" })).toBeVisible();

    await user.clear(screen.getByRole("searchbox", { name: "ค้นหาสูตร" }));
    await user.type(screen.getByRole("searchbox", { name: "ค้นหาสูตร" }), "ไม่มีสูตรนี้");
    expect(screen.getByText("ไม่พบสูตรที่ค้นหา")).toBeVisible();
    expect(screen.queryByRole("region", { name: /รายละเอียดต้นทุน/u })).not.toBeInTheDocument();
  });

  test("keeps Food Cost search and status in the shareable URL", async () => {
    renderWorkspace("/food-cost/RCP-COMPLETE?q=%E0%B9%84%E0%B8%82%E0%B9%88&status=complete");
    expect(screen.getByRole("searchbox", { name: "ค้นหาสูตร" })).toHaveValue("ไข่");
    expect(screen.getByLabelText("สถานะต้นทุน")).toHaveValue("complete");

    const user = userEvent.setup();
    await user.clear(screen.getByRole("searchbox", { name: "ค้นหาสูตร" }));
    expect(screen.getByLabelText("current route")).toHaveTextContent("/food-cost/RCP-COMPLETE?status=complete");
    await user.selectOptions(screen.getByLabelText("สถานะต้นทุน"), "partial");
    expect(screen.getByLabelText("current route")).toHaveTextContent("/food-cost/RCP-PARTIAL?status=partial");
  });

  test("keeps stale evidence calculable and labels it in Thai", () => {
    const master = makeIngredientMasterSnapshot();
    master.costObservations[0]!.effectiveAt = "2026-07-01T00:00:00.000Z";
    renderWorkspace("/food-cost/RCP-COMPLETE", master);
    expect(screen.getByRole("button", { name: /ไข่ข้น/ })).toHaveTextContent("ครบแล้ว");
    expect(screen.getByText("มีราคาที่เก่ากว่า 30 วัน แต่ยังใช้คำนวณอยู่")).toBeVisible();
  });
});

describe("FoodCostPage", () => {
  test.each([
    ["loading", "กำลังเปิดข้อมูลต้นทุน…"],
    ["error", "เปิดหลักฐานต้นทุนไม่ได้"],
    ["missing", "ยังไม่มีหลักฐานต้นทุน"],
  ] as const)("renders the %s Ingredient Master state without system language", (state, copy) => {
    providerState.ingredientState = state;
    render(<MemoryRouter><FoodCostPage /></MemoryRouter>);
    expect(screen.getByText(copy)).toBeVisible();
    expect(document.body).not.toHaveTextContent(/schema|adapter|MISSING_|Supabase|V[456]/iu);
  });
});
