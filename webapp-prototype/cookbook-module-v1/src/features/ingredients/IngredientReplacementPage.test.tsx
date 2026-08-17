import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { CookbookDocumentClient } from "../../data/CookbookDocumentClient.ts";
import type { IngredientMasterClient } from "../../data/ingredients/IngredientMasterClient.ts";
import { InMemoryRecipeRevisionStore } from "../../data/revisions/InMemoryRecipeRevisionStore.ts";
import type { CookbookV6Document, CookbookV6IngredientLine } from "../../domain/cookbookV6/types.ts";
import { makeSnapshot } from "../../test/builders.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { CookbookDocumentProvider } from "../cookbook/CookbookDocumentProvider.tsx";
import { RecipeRevisionProvider } from "../revisions/RecipeRevisionProvider.tsx";
import { IngredientMasterProvider } from "./IngredientMasterProvider.tsx";
import { IngredientReplacementPage } from "./IngredientReplacementPage.tsx";

const OLD_SPEC = "spec-oyster-sauce-standard";
const NEW_SPEC = "spec-oyster-gold-label";
const COOKBOOK_REVISION = "c".repeat(64);
const MASTER_REVISION = "d".repeat(64);

afterEach(cleanup);

function directLine(lineId: string, unitText: string): CookbookV6IngredientLine {
  return {
    lineId,
    name: "ซอสหอยนางรม แม่ครัว",
    kind: "ingredient",
    amountText: "30",
    unitText,
    sourceDisplayText: `30 ${unitText}`,
    ingredientId: null,
    ingredientSpecificationId: OLD_SPEC,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: "",
    decisionStatus: "confirmed_by_owner",
    selectedSource: "owner_confirmation",
    active: true,
  };
}

function replacementFixture() {
  const document = structuredClone(makeCookbookV6Document()) as CookbookV6Document;
  const menu = document.recipes[0]!;
  menu.recipeId = "RCP-101";
  menu.name = "ข้าวหน้าเนื้อ";
  menu.kind = "sellable_menu";
  menu.reviewState = "confirmed_by_owner";
  menu.ingredients = [directLine("sauce", "g")];
  menu.parentRecipeIds = [];
  const component = structuredClone(menu);
  component.recipeId = "SRCP-014";
  component.name = "ซอสผัด";
  component.kind = "sub_recipe";
  component.ingredients = [directLine("sauce", "ml")];
  document.recipes = [menu, component];

  const master = makeIngredientMasterSnapshot();
  master.specifications[0]!.label = "ซอสหอยนางรม แม่ครัว";
  master.unitConversions[0]!.toUnit = "g";
  master.specifications.push({
    specificationId: NEW_SPEC,
    ingredientId: "ing-oyster-sauce",
    label: "ซอสหอยนางรม ตราฉลากทอง",
    attributes: { brand: "ฉลากทอง" },
    status: "active",
    approvalState: "approved",
  });
  master.unitConversions.push({
    conversionId: "conversion-gold-bottle-gram",
    specificationId: NEW_SPEC,
    fromUnit: "bottle",
    toUnit: "g",
    factor: 700,
    sourceReference: "owner-measurement",
    approvalState: "approved",
  });
  return { document, master };
}

function renderPage({
  store = new InMemoryRecipeRevisionStore(),
  cookbookLoads,
  masterLoads,
  route = "/ingredients/replace",
}: {
  store?: InMemoryRecipeRevisionStore;
  cookbookLoads?: ReturnType<typeof replacementFixture>[];
  masterLoads?: ReturnType<typeof replacementFixture>[];
  route?: string;
} = {}) {
  const { document, master } = replacementFixture();
  const cookbookClient: CookbookDocumentClient = {
    load: vi.fn()
      .mockResolvedValueOnce({ document, baseSha256: COOKBOOK_REVISION, origin: "v6-draft" as const, path: "draft.json" })
      .mockResolvedValue({
        document: cookbookLoads?.[0]?.document ?? document,
        baseSha256: cookbookLoads === undefined ? COOKBOOK_REVISION : "e".repeat(64),
        origin: "v6-draft" as const,
        path: "draft.json",
      }),
    save: vi.fn(),
  };
  const masterClient: IngredientMasterClient = {
    load: vi.fn()
      .mockResolvedValueOnce({ snapshot: master, revision: MASTER_REVISION })
      .mockResolvedValue({
        snapshot: masterLoads?.[0]?.master ?? master,
        revision: masterLoads === undefined ? MASTER_REVISION : "f".repeat(64),
      }),
  };
  render(
    <IngredientMasterProvider client={masterClient}>
      <MemoryRouter initialEntries={[route]}>
        <CookbookDocumentProvider client={cookbookClient} mediaSnapshot={makeSnapshot({ recipes: [], media: [], stepMedia: [] })} ingredientMaster={master}>
          <RecipeRevisionProvider store={store}>
            <IngredientReplacementPage />
          </RecipeRevisionProvider>
        </CookbookDocumentProvider>
      </MemoryRouter>
    </IngredientMasterProvider>,
  );
  return { store, document, master, cookbookClient, masterClient };
}

test("restores the replacement pair from URL but keeps affected recipes unchecked", async () => {
  renderPage({ route: `/ingredients/replace?from=${OLD_SPEC}&to=${NEW_SPEC}` });

  expect(await screen.findByLabelText("วัตถุดิบเดิม")).toHaveValue(OLD_SPEC);
  expect(screen.getByLabelText("วัตถุดิบใหม่")).toHaveValue(NEW_SPEC);
  expect(screen.getByText("2 สูตรได้รับผลกระทบ")).toBeVisible();
  expect(screen.getByRole("checkbox", { name: /RCP-101/ })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: /SRCP-014/ })).not.toBeChecked();
  expect(screen.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" })).toBeDisabled();
});

test("shows explicit impact and keeps every affected recipe unchecked by default", async () => {
  const user = userEvent.setup();
  renderPage();
  await user.selectOptions(await screen.findByLabelText("วัตถุดิบเดิม"), OLD_SPEC);
  await user.selectOptions(screen.getByLabelText("วัตถุดิบใหม่"), NEW_SPEC);

  expect(screen.getByText("2 สูตรได้รับผลกระทบ")).toBeVisible();
  expect(screen.getByText(/RCP-101 · สูตรเมนู/)).toBeVisible();
  expect(screen.getByText(/SRCP-014 · สูตรประกอบ/)).toBeVisible();
  expect(screen.getByText("30 g")).toBeVisible();
  expect(screen.getByText("30 ml")).toBeVisible();
  expect(screen.getByText("ยังไม่มีหลักฐานแปลงหน่วยสำหรับวัตถุดิบใหม่")).toBeVisible();
  expect(screen.getByRole("checkbox", { name: /RCP-101/ })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: /SRCP-014/ })).not.toBeChecked();
  expect(screen.getByText("ยังไม่ได้เลือกสูตร — ระบบจะไม่แก้สูตรใด")).toBeVisible();
  expect(screen.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" })).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: /SRCP-014/ }));
  expect(screen.getByText("เลือกแล้ว 1 สูตร")).toBeVisible();
  expect(screen.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("ยังขาดหลักฐานแปลงหน่วย");
  expect(screen.queryByText(/แทนอัตโนมัติ|ถูกที่สุด|มีสต็อก/)).not.toBeInTheDocument();
});

test("creates drafts only for owner-selected compatible recipes and keeps approved recipes unchanged", async () => {
  const user = userEvent.setup();
  const { store } = renderPage();
  await user.selectOptions(await screen.findByLabelText("วัตถุดิบเดิม"), OLD_SPEC);
  await user.selectOptions(screen.getByLabelText("วัตถุดิบใหม่"), NEW_SPEC);
  await user.click(screen.getByRole("checkbox", { name: /RCP-101/ }));

  expect(screen.getByText("เลือกแล้ว 1 สูตร")).toBeVisible();
  expect(screen.getByText("สูตรที่เลือกจะได้รับร่างฉบับใหม่ สูตรที่อนุมัติแล้วจะไม่ถูกแก้ไข")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" }));

  expect(await screen.findByRole("status")).toHaveTextContent("สร้างร่างสูตร 1 รายการแล้ว");
  const stored = await store.read();
  expect(stored?.ledger.records.filter(({ reason }) => reason === "ingredient-specification-replacement"))
    .toEqual([expect.objectContaining({ recipeId: "RCP-101", status: "draft" })]);
  expect(stored?.ledger.records.find(({ recipeId, revisionNumber }) => recipeId === "RCP-101" && revisionNumber === 1))
    .toMatchObject({ status: "approved", snapshot: { ingredients: [expect.objectContaining({ ingredientSpecificationId: OLD_SPEC })] } });
});

test("re-reads persisted Cookbook and Ingredient Master and publishes nothing when either revision changed", async () => {
  const user = userEvent.setup();
  const store = new InMemoryRecipeRevisionStore();
  const compareAndSwap = vi.spyOn(store, "compareAndSwap");
  const changed = replacementFixture();
  changed.document.recipes[0]!.name = "สูตรถูกแก้จากอีกหน้าต่าง";
  const { cookbookClient, masterClient } = renderPage({
    store,
    cookbookLoads: [changed],
    masterLoads: [changed],
  });
  await user.selectOptions(await screen.findByLabelText("วัตถุดิบเดิม"), OLD_SPEC);
  await user.selectOptions(screen.getByLabelText("วัตถุดิบใหม่"), NEW_SPEC);
  await user.click(screen.getByRole("checkbox", { name: /RCP-101/ }));
  await user.click(screen.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("ข้อมูลอาจมีการเปลี่ยนแปลง");
  expect(cookbookClient.load).toHaveBeenCalledTimes(2);
  expect(masterClient.load).toHaveBeenCalledTimes(2);
  expect(compareAndSwap).not.toHaveBeenCalled();
  expect(await store.read()).toBeNull();
});

test("shows a fail-closed alert when a selected specification becomes unselectable", async () => {
  const user = userEvent.setup();
  const { master } = renderPage();
  await screen.findByLabelText("วัตถุดิบเดิม");
  master.specifications.find(({ specificationId }) => specificationId === NEW_SPEC)!.status = "inactive";
  await user.selectOptions(screen.getByLabelText("วัตถุดิบเดิม"), OLD_SPEC);
  await user.selectOptions(screen.getByLabelText("วัตถุดิบใหม่"), NEW_SPEC);

  expect(screen.getByRole("alert")).toHaveTextContent("ตรวจสอบผลกระทบไม่ได้");
  expect(screen.queryByText(/สูตรได้รับผลกระทบ/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "สร้างร่างสูตรที่เลือก" })).not.toBeInTheDocument();
});
