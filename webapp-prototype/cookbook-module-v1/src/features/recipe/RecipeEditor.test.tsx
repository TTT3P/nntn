import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import type { CookbookDocumentClient } from "../../data/CookbookDocumentClient";
import type { IngredientMasterClient } from "../../data/ingredients/IngredientMasterClient";
import type { CookbookV6Document } from "../../domain/cookbookV6/types";
import { makeSnapshot } from "../../test/builders";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders";
import { CookbookDocumentProvider } from "../cookbook/CookbookDocumentProvider";
import { IngredientMasterProvider } from "../ingredients/IngredientMasterProvider";
import { RecipeEditor } from "./RecipeEditor";

declare const process: {
  getBuiltinModule(name: "node:fs"): { readFileSync(path: string, encoding: "utf8"): string };
};

const recipeEditorStyles = process.getBuiltinModule("node:fs")
  .readFileSync("src/features/recipe/recipe-editor.css", "utf8");

const v6Document: CookbookV6Document = {
  schemaVersion: "6.0.0",
  generatedAt: "2026-08-10T00:00:00.000Z",
  derivedFrom: { v5Path: "draft.json", v5Sha256: "a".repeat(64), catalogSha256: "b".repeat(64) },
  recipes: [{
    recipeId: "RCP-010",
    code: "RCP-010",
    name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น",
    kind: "sellable_menu",
    category: "หมวดเดิมจากระบบเก่า",
    active: true,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [],
    methodSteps: [],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  }, {
    recipeId: "RCP-011",
    code: "RCP-011",
    name: "ข้าวหน้าเนื้อ",
    kind: "sellable_menu",
    category: "เมนูข้าว",
    active: true,
    reviewState: "",
    sourceLocators: [],
    yieldText: "1 จาน",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [{
      lineId: "rice",
      name: "ข้าวสวย",
      kind: "ingredient",
      amountText: "1",
      unitText: "ถ้วย",
      sourceDisplayText: "1 ถ้วย",
      ingredientId: "ING-RICE",
      ingredientSpecificationId: null,
      componentRecipeId: null,
      servingNote: "",
      costBasisText: "",
      decisionStatus: "",
      selectedSource: null,
      active: true,
    }, {
      lineId: "beef",
      name: "เนื้อวัว",
      kind: "ingredient",
      amountText: "120",
      unitText: "กรัม",
      sourceDisplayText: "120 กรัม",
      ingredientId: "ING-BEEF",
      ingredientSpecificationId: null,
      componentRecipeId: null,
      servingNote: "",
      costBasisText: "",
      decisionStatus: "",
      selectedSource: null,
      active: true,
    }],
    methodSteps: [{
      stepId: "wash",
      stage: "prep",
      instruction: "ล้างข้าว",
      order: 1,
    }, {
      stepId: "stir",
      stage: "cook",
      instruction: "ผัดเนื้อ",
      order: 2,
    }],
    blockers: [],
    workDocuments: {
      prep: { stage: "prep", scalable: true, ingredientLineIds: ["rice"], stepIds: ["wash"] },
      cook: { stage: "cook", scalable: false, ingredientLineIds: ["rice", "beef"], stepIds: ["stir"] },
    },
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  }, {
    recipeId: "RCP-NO-STAGE",
    code: "RCP-NO-STAGE",
    name: "สูตรยังไม่มีใบงาน",
    kind: "sellable_menu",
    category: "เมนูอาหาร",
    active: true,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [{
      lineId: "unstaged-line",
      name: "วัตถุดิบเดิม",
      kind: "ingredient",
      amountText: "1",
      unitText: "ชิ้น",
      sourceDisplayText: "1 ชิ้น",
      ingredientId: "ING-UNSTAGED",
      ingredientSpecificationId: null,
      componentRecipeId: null,
      servingNote: "",
      costBasisText: "",
      decisionStatus: "",
      selectedSource: null,
      active: true,
    }],
    methodSteps: [],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  }, {
    recipeId: "RCP-PREP-ONLY",
    code: "RCP-PREP-ONLY",
    name: "สูตรใบงานเตรียม",
    kind: "prepared_recipe",
    category: "เตรียมเนื้อ",
    active: true,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [{
      lineId: "prep-line",
      name: "วัตถุดิบเตรียม",
      kind: "ingredient",
      amountText: "1",
      unitText: "ชิ้น",
      sourceDisplayText: "1 ชิ้น",
      ingredientId: "ING-PREP",
      ingredientSpecificationId: null,
      componentRecipeId: null,
      servingNote: "",
      costBasisText: "",
      decisionStatus: "",
      selectedSource: null,
      active: true,
    }],
    methodSteps: [],
    blockers: [],
    workDocuments: {
      prep: { stage: "prep", scalable: false, ingredientLineIds: ["prep-line"], stepIds: [] },
    },
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  }, {
    recipeId: "SRCP-014",
    code: "SRCP-014",
    name: "ซอสยากินิกุ",
    kind: "prepared_recipe",
    category: "ซอส",
    active: true,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [],
    methodSteps: [],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  }, {
    recipeId: "SRCP-099",
    code: "SRCP-099",
    name: "ซอสที่ปิดใช้งาน",
    kind: "prepared_recipe",
    category: "ซอส",
    active: false,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [],
    methodSteps: [],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  }, {
    recipeId: "RCP-012",
    code: "RCP-012",
    name: "เมนูที่ใช้ซอสยากินิกุ",
    kind: "sellable_menu",
    category: "เมนูข้าว",
    active: true,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [{
      lineId: "line-sauce",
      name: "ซอสยากินิกุ",
      kind: "prepared_recipe",
      amountText: "1",
      unitText: "ช้อนโต๊ะ",
      sourceDisplayText: "1 ช้อนโต๊ะ",
      ingredientId: null,
      ingredientSpecificationId: null,
      componentRecipeId: "SRCP-014",
      servingNote: "",
      costBasisText: "",
      decisionStatus: "",
      selectedSource: null,
      active: true,
    }],
    methodSteps: [],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  }],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("aligns ingredient form fields from the top when picker details grow", () => {
  const ingredientFieldsRule = recipeEditorStyles.match(/\.editor-row__fields\s*\{[^}]+\}/u)?.[0] ?? "";

  expect(ingredientFieldsRule).toContain("align-items: start");
  expect(ingredientFieldsRule).toContain("grid-template-columns: minmax(14rem, 2fr) minmax(7rem, .7fr) minmax(10rem, 1fr) minmax(10rem, 1fr)");
});

function ingredientMasterClient(): IngredientMasterClient {
  const snapshot = makeIngredientMasterSnapshot();
  snapshot.ingredients[0]!.primaryName = "ซอสหอยนางรม";
  const names = ["วัตถุดิบใหม่", "ไม่กำหนดใบงาน", "เพิ่มหลังบันทึก", "น้ำมันรำข้าว", "ไข่ไก่", "รายการแรก", "รายการสอง", "น้ำปลา"];
  snapshot.ingredients.push(...names.map((name, index) => ({
    ingredientId: `ing-test-${index}`,
    primaryName: name,
    category: "ทดสอบ",
    status: "active" as const,
    costingState: "requires_specification" as const,
  })));
  snapshot.specifications = [{
    specificationId: "spec-oyster-mae-krua",
    ingredientId: snapshot.ingredients[0]!.ingredientId,
    label: "ซอสหอยนางรม แม่ครัว",
    attributes: { brand: "แม่ครัว" },
    status: "active",
    approvalState: "approved",
  }, {
    specificationId: "spec-oyster-gold-label",
    ingredientId: snapshot.ingredients[0]!.ingredientId,
    label: "ซอสหอยนางรม ฉลากทอง",
    attributes: { brand: "ฉลากทอง" },
    status: "active",
    approvalState: "approved",
  }, ...names.map((name, index) => ({
    specificationId: `spec-test-${index}`,
    ingredientId: `ing-test-${index}`,
    label: name,
    attributes: {},
    status: "active" as const,
    approvalState: "approved" as const,
  }))];
  return { load: vi.fn(async () => ({ snapshot, revision: "e".repeat(64) })) };
}

async function selectIngredient(user: ReturnType<typeof userEvent.setup>, number: number, name: string) {
  const picker = screen.getByRole("combobox", { name: `วัตถุดิบ รายการ ${number}` });
  await user.clear(picker);
  await user.type(picker, name);
  await user.click(screen.getByRole("option", { name: new RegExp(`^${name}`, "u") }));
}

function renderEditor(save = vi.fn<CookbookDocumentClient["save"]>(async (submitted) => ({
  document: submitted,
  sha256: "d".repeat(64),
  base_sha256: "d".repeat(64),
  generatedAt: submitted.generatedAt,
  path: "draft.json",
})), recipeId = "RCP-010", masterClient = ingredientMasterClient()) {
  const client: CookbookDocumentClient = {
    load: vi.fn(async () => ({ document: v6Document, baseSha256: "c".repeat(64), origin: "synthesized" as const, path: "draft.json" })),
    save,
  };
  render(
    <IngredientMasterProvider client={masterClient}>
      <CookbookDocumentProvider client={client} mediaSnapshot={makeSnapshot({ recipes: [], media: [], stepMedia: [] })}>
        <MemoryRouter initialEntries={[`/recipes/${recipeId}/edit`]}>
          <Link to="/print">ศูนย์พิมพ์ทดสอบ</Link>
          <Routes>
            <Route path="/recipes/:recipeId/edit" element={<RecipeEditor />} />
            <Route path="/recipes/:recipeId" element={<h1>หน้ารายละเอียดสูตร</h1>} />
            <Route path="/print" element={<h1>หน้าศูนย์พิมพ์</h1>} />
          </Routes>
        </MemoryRouter>
      </CookbookDocumentProvider>
    </IngredientMasterProvider>,
  );
  return { save };
}

test("selects one approved ingredient specification and saves its culinary identity", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-011");

  const ingredient = await screen.findByRole("combobox", { name: "วัตถุดิบ รายการ 1" });
  await user.clear(ingredient);
  await user.type(ingredient, "ซอสหอย");
  await user.click(screen.getByRole("option", { name: /ซอสหอยนางรม แม่ครัว/u }));
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const savedLine = vi.mocked(save).mock.calls[0]![0].recipes
    .find(({ recipeId }) => recipeId === "RCP-011")?.ingredients[0];
  expect(savedLine).toMatchObject({
    name: "ซอสหอยนางรม แม่ครัว",
    ingredientId: null,
    ingredientSpecificationId: "spec-oyster-mae-krua",
    componentRecipeId: null,
  });
  expect(screen.queryByText(/เชื่อม.*ต้นทุน|cost/iu)).not.toBeInTheDocument();
});

test("keeps the recipe readable but blocks selection and save while the Ingredient Master is unavailable", async () => {
  const user = userEvent.setup();
  const unavailable: IngredientMasterClient = { load: vi.fn(async () => { throw new Error("offline"); }) };
  const { save } = renderEditor(undefined, "RCP-011", unavailable);

  expect(await screen.findByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();
  expect(await screen.findByText("ทะเบียนวัตถุดิบยังไม่พร้อม")).toBeVisible();
  expect(screen.getByRole("combobox", { name: "วัตถุดิบ รายการ 1" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "บันทึกสูตร" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  expect(save).not.toHaveBeenCalled();
});

test("keeps an unresolved legacy direct line as a draft with no manufactured specification", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-011");

  const amount = await screen.findByLabelText("ปริมาณ รายการ 1");
  await user.clear(amount);
  await user.type(amount, "2");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const savedLine = vi.mocked(save).mock.calls[0]![0].recipes
    .find(({ recipeId }) => recipeId === "RCP-011")?.ingredients[0];
  expect(savedLine).toMatchObject({
    name: "ข้าวสวย",
    ingredientSpecificationId: null,
    componentRecipeId: null,
  });
});

test("uses one human primary work-sheet choice and keeps routing controls collapsed", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-PREP-ONLY");

  expect(await screen.findByRole("combobox", { name: "ชุดสูตร" })).toHaveValue("เตรียมเนื้อ");
  expect(screen.getByText("ใช้รวมสูตรประเภทเดียวกันในคลังและศูนย์พิมพ์")).toBeVisible();
  const primary = screen.getByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  expect(within(primary).getByRole("radio", { name: "เตรียมล่วงหน้า" })).toBeChecked();
  expect(screen.getByText("ทำเป็นหม้อหรือเป็นชุดก่อนเปิดขาย")).toBeVisible();
  expect(screen.getByText("อยู่ในใบเตรียมล่วงหน้าตามสูตร")).toBeVisible();
  expect(screen.queryByRole("group", { name: "กำหนดใบงานของวัตถุดิบ รายการ 1" })).not.toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();

  await user.click(screen.getByText(/แยกบางรายการไปใบงานอื่น/u));
  expect(screen.getByRole("group", { name: "กำหนดใบงานของวัตถุดิบ รายการ 1" })).toBeVisible();
});

test("does not guess a primary work sheet for a mixed legacy recipe", async () => {
  renderEditor(undefined, "RCP-011");

  const primary = await screen.findByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  for (const radio of within(primary).getAllByRole("radio")) expect(radio).not.toBeChecked();
  expect(screen.getByText("ยังไม่ได้เลือกใบงานหลัก · รายการเดิมจะไม่ถูกย้าย")).toBeVisible();
});

test("selects the first primary work sheet and saves active recipe content there", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-NO-STAGE");

  const primary = await screen.findByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  await user.click(within(primary).getByRole("radio", { name: "เตรียมล่วงหน้า" }));
  expect(screen.getByText("อยู่ในใบเตรียมล่วงหน้าตามสูตร")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const savedRecipe = vi.mocked(save).mock.calls[0]![0].recipes.find(({ recipeId }) => recipeId === "RCP-NO-STAGE");
  expect(savedRecipe?.primaryWorkStage).toBe("prep");
  expect(savedRecipe?.workDocuments.prep?.ingredientLineIds).toEqual(["unstaged-line"]);
});

test("preserves a legacy category until a standard print collection is selected", async () => {
  const user = userEvent.setup();
  renderEditor();

  const category = await screen.findByRole("combobox", { name: "ชุดสูตร" });
  expect(category).toHaveValue("หมวดเดิมจากระบบเก่า");
  expect(within(category).getByRole("option", { name: "หมวดเดิมจากระบบเก่า" })).toBeVisible();

  await user.selectOptions(category, "ซอสและน้ำจิ้ม");

  expect(category).toHaveValue("ซอสและน้ำจิ้ม");
});

test("keeps ingredient routing available behind the advanced work-sheet section", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-011");

  expect(await screen.findByText("แยกไปใบเตรียมล่วงหน้า และ ปรุงหน้าเตา")).toBeVisible();
  await user.click(screen.getByText(/แยกบางรายการไปใบงานอื่น/u));

  const riceStages = screen.getByRole("group", { name: "กำหนดใบงานของวัตถุดิบ รายการ 1" });
  const prep = within(riceStages).getByRole("checkbox", { name: "เตรียมล่วงหน้า" });
  const cook = within(riceStages).getByRole("checkbox", { name: "ปรุงหน้าเตา" });
  const service = within(riceStages).getByRole("checkbox", { name: "จัดเสิร์ฟ" });
  expect(prep).toBeChecked();
  expect(cook).toBeChecked();
  expect(service).not.toBeChecked();

  await user.click(prep);
  await user.click(cook);
  expect(within(riceStages).getByText("ยังไม่อยู่ในใบงาน — รายการนี้จะไม่ถูกพิมพ์")).toBeVisible();
  await user.click(service);
  expect(screen.getByText("แยกไปใบจัดเสิร์ฟ")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const savedRecipe = vi.mocked(save).mock.calls[0]![0].recipes.find(({ recipeId }) => recipeId === "RCP-011");
  expect(savedRecipe?.workDocuments.prep?.ingredientLineIds).not.toContain("rice");
  expect(savedRecipe?.workDocuments.cook?.ingredientLineIds).not.toContain("rice");
  expect(savedRecipe?.workDocuments.service?.ingredientLineIds).toEqual(["rice"]);
});

test("requires an explicit work sheet for a new method step without a primary", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-011");

  await screen.findByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  await user.click(screen.getByText(/แยกบางรายการไปใบงานอื่น/u));
  const firstStage = screen.getByLabelText("ใบงานของขั้นตอน ขั้นตอน 1");
  expect(firstStage).toHaveValue("prep");
  expect(firstStage.closest(".recipe-editor__method-stage")).toHaveTextContent("แยกไปใบเตรียมล่วงหน้า");

  await user.click(screen.getByRole("button", { name: "เพิ่มขั้นตอน" }));
  await user.type(screen.getByLabelText("วิธีทำ ขั้นตอน 3"), "จัดใส่จาน");
  const newStage = screen.getByLabelText("ใบงานของขั้นตอน ขั้นตอน 3");
  expect(newStage).toHaveValue("");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  expect(screen.getByRole("alert")).toHaveTextContent("เลือกใบงานของขั้นตอนที่ 3");
  expect(save).not.toHaveBeenCalled();

  await user.selectOptions(newStage, "service");
  expect(newStage.closest(".recipe-editor__method-stage")).toHaveTextContent("แยกไปใบจัดเสิร์ฟ");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const savedRecipe = vi.mocked(save).mock.calls[0]![0].recipes.find(({ recipeId }) => recipeId === "RCP-011");
  expect(savedRecipe?.methodSteps[2]).toMatchObject({ instruction: "จัดใส่จาน", stage: "service" });
});

test("defaults a new ingredient from the selected primary work sheet", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-NO-STAGE");

  const primary = await screen.findByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  await user.click(within(primary).getByRole("radio", { name: "เตรียมล่วงหน้า" }));
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));

  expect(screen.getAllByText("อยู่ในใบเตรียมล่วงหน้าตามสูตร")).toHaveLength(2);
  await selectIngredient(user, 2, "วัตถุดิบใหม่");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const savedRecipe = vi.mocked(save).mock.calls[0]![0].recipes.find(({ recipeId }) => recipeId === "RCP-NO-STAGE");
  const newLineId = savedRecipe?.ingredients.find(({ name }) => name === "วัตถุดิบใหม่")?.lineId;
  expect(savedRecipe?.workDocuments.prep?.ingredientLineIds).toContain(newLineId);
});

test("does not default a new ingredient when a mixed legacy recipe has no primary", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-011");

  await screen.findByText("ยังไม่ได้เลือกใบงานหลัก · รายการเดิมจะไม่ถูกย้าย");
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await user.click(screen.getByText(/แยกบางรายการไปใบงานอื่น/u));

  const newStages = screen.getByRole("group", { name: "กำหนดใบงานของวัตถุดิบ รายการ 3" });
  expect(within(newStages).getByRole("checkbox", { name: "เตรียมล่วงหน้า" })).not.toBeChecked();
  expect(within(newStages).getByRole("checkbox", { name: "ปรุงหน้าเตา" })).not.toBeChecked();
  expect(within(newStages).getByRole("checkbox", { name: "จัดเสิร์ฟ" })).not.toBeChecked();
  await selectIngredient(user, 3, "ไม่กำหนดใบงาน");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const savedRecipe = vi.mocked(save).mock.calls[0]![0].recipes.find(({ recipeId }) => recipeId === "RCP-011");
  const newLineId = savedRecipe?.ingredients.find(({ name }) => name === "ไม่กำหนดใบงาน")?.lineId;
  expect(savedRecipe?.workDocuments.prep?.ingredientLineIds).not.toContain(newLineId);
  expect(savedRecipe?.workDocuments.cook?.ingredientLineIds).not.toContain(newLineId);
});

test("defaults a new ingredient from the current document after saving without remounting", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "RCP-NO-STAGE");

  const primary = await screen.findByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  await user.click(within(primary).getByRole("radio", { name: "เตรียมล่วงหน้า" }));
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));

  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  expect(screen.getAllByText("อยู่ในใบเตรียมล่วงหน้าตามสูตร")).toHaveLength(2);
  await selectIngredient(user, 2, "เพิ่มหลังบันทึก");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));

  const savedRecipe = vi.mocked(save).mock.calls[1]![0].recipes.find(({ recipeId }) => recipeId === "RCP-NO-STAGE");
  const newLineId = savedRecipe?.ingredients.find(({ name }) => name === "เพิ่มหลังบันทึก")?.lineId;
  expect(savedRecipe?.workDocuments.prep?.ingredientLineIds).toContain(newLineId);
});

test("fills a blank recipe with an ingredient, a standard unit and a method step", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor();
  expect(await screen.findByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();

  const primary = screen.getByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  await user.click(within(primary).getByRole("radio", { name: "เตรียมล่วงหน้า" }));
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await selectIngredient(user, 1, "น้ำมันรำข้าว");
  await user.type(screen.getByLabelText("ปริมาณ รายการ 1"), "2");
  await user.selectOptions(screen.getByLabelText("หน่วย รายการ 1"), "ช้อนโต๊ะ");
  await user.click(screen.getByRole("button", { name: "เพิ่มขั้นตอน" }));
  await user.type(screen.getByLabelText("วิธีทำ ขั้นตอน 1"), "ตั้งกระทะให้ร้อน");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  expect(save).toHaveBeenCalledTimes(1);
  const saved = vi.mocked(save).mock.calls[0]![0];
  expect(saved.recipes[0]?.ingredients[0]).toMatchObject({
    name: "น้ำมันรำข้าว",
    amountText: "2",
    unitText: "ช้อนโต๊ะ",
    sourceDisplayText: "2 ช้อนโต๊ะ",
  });
  expect(saved.recipes[0]?.methodSteps[0]).toMatchObject({ instruction: "ตั้งกระทะให้ร้อน" });
});

test("keeps blank optional fields and a custom kitchen unit verbatim", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor();
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await selectIngredient(user, 1, "ไข่ไก่");
  await user.type(screen.getByLabelText("ปริมาณ รายการ 1"), "2");
  await user.selectOptions(screen.getByLabelText("หน่วย รายการ 1"), "__custom__");
  await user.type(screen.getByLabelText("หน่วยอื่น รายการ 1"), "ฟองใหญ่");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const saved = vi.mocked(save).mock.calls[0]![0];
  expect(saved.recipes[0]?.ingredients[0]?.unitText).toBe("ฟองใหญ่");
  expect(saved.recipes[0]?.yieldText).toBe("");
});

test("reorders rows and allows a pending removal to be undone", async () => {
  const user = userEvent.setup();
  renderEditor();
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await selectIngredient(user, 1, "รายการแรก");
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await selectIngredient(user, 2, "รายการสอง");
  await user.click(screen.getByRole("button", { name: "ย้ายวัตถุดิบรายการ 2 ขึ้น" }));
  expect(screen.getByRole("combobox", { name: "วัตถุดิบ รายการ 1" })).toHaveValue("รายการสอง");

  await user.click(screen.getByRole("button", { name: "ลบวัตถุดิบรายการ 1" }));
  const removed = screen.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
  expect(within(removed).getByText("รอลบเมื่อบันทึก")).toBeVisible();
  await user.click(within(removed).getByRole("button", { name: "เลิกทำ" }));
  expect(within(removed).queryByText("รอลบเมื่อบันทึก")).not.toBeInTheDocument();
});

test("does not expose internal migration language", async () => {
  renderEditor();
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  expect(document.body).not.toHaveTextContent(/AI|Prototype|Mock|V[456]|schema|blocker|provenance|candidate|Supabase|snapshot/i);
});

test("keeps save disabled until the recipe has a real unsaved change", async () => {
  const user = userEvent.setup();
  renderEditor();
  const saveButton = await screen.findByRole("button", { name: "บันทึกสูตร" });
  expect(saveButton).toBeDisabled();

  const name = screen.getByLabelText("ชื่อสูตร");
  await user.type(name, " เพิ่ม");
  expect(saveButton).toBeEnabled();
  await user.clear(name);
  await user.type(name, "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น");
  expect(saveButton).toBeDisabled();
});

test("selects a real prepared recipe dependency before saving an active prepared line", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor();
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await user.selectOptions(screen.getByLabelText("ประเภทวัตถุดิบ รายการ 1"), "prepared_recipe");
  expect(screen.getByLabelText("สูตรเตรียม รายการ 1")).toBeRequired();
  expect(screen.getByLabelText("สูตรเตรียม รายการ 1")).not.toHaveTextContent("ซอสที่ปิดใช้งาน");

  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  expect(screen.getByRole("alert")).toHaveTextContent("กรุณาเลือกสูตรเตรียม");
  expect(save).not.toHaveBeenCalled();

  await user.selectOptions(screen.getByLabelText("สูตรเตรียม รายการ 1"), "SRCP-014");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  const saved = vi.mocked(save).mock.calls[0]![0];
  expect(saved.recipes[0]?.ingredients[0]).toMatchObject({
    name: "ซอสยากินิกุ",
    kind: "prepared_recipe",
    componentRecipeId: "SRCP-014",
    active: true,
  });
});

test("does not deactivate a prepared recipe that an active recipe still uses", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor(undefined, "SRCP-014");
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  await user.click(screen.getByLabelText("เปิดใช้งานสูตร"));
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  expect(screen.getByRole("alert")).toHaveTextContent("สูตรนี้ยังถูกใช้งานในสูตรอื่น");
  expect(save).not.toHaveBeenCalled();
});

test("edits recipe code and recipe and ingredient active states", async () => {
  const user = userEvent.setup();
  const { save } = renderEditor();
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  await user.clear(screen.getByLabelText("รหัสสูตร"));
  await user.type(screen.getByLabelText("รหัสสูตร"), "RCP-011-NEW");
  await user.click(screen.getByLabelText("เปิดใช้งานสูตร"));
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await selectIngredient(user, 1, "น้ำปลา");
  await user.click(screen.getByLabelText("ใช้งานวัตถุดิบ รายการ 1"));
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));

  const saved = vi.mocked(save).mock.calls[0]![0];
  expect(saved.recipes[0]).toMatchObject({ code: "RCP-011-NEW", active: false });
  expect(saved.recipes[0]?.ingredients[0]).toMatchObject({ name: "น้ำปลา", active: false });
});

test("blocks cancel and other SPA links while changes are unsaved", async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  renderEditor();
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  await user.selectOptions(screen.getByLabelText("ชุดสูตร"), "ซอสและน้ำจิ้ม");

  await user.click(screen.getByRole("link", { name: "ยกเลิก" }));
  expect(screen.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();
  await user.click(screen.getByRole("link", { name: "ศูนย์พิมพ์ทดสอบ" }));
  expect(screen.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();
  expect(confirm).toHaveBeenCalledTimes(2);

  confirm.mockReturnValue(true);
  await user.click(screen.getByRole("link", { name: "ยกเลิก" }));
  expect(screen.getByRole("heading", { name: "หน้ารายละเอียดสูตร" })).toBeVisible();
});

test("restores HashRouter history when Back or Forward is rejected", async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const go = vi.spyOn(window.history, "go").mockImplementation(() => undefined);
  renderEditor();
  await screen.findByRole("heading", { name: "แก้ไขสูตร" });
  await user.selectOptions(screen.getByLabelText("ชุดสูตร"), "ซอสและน้ำจิ้ม");

  window.dispatchEvent(new PopStateEvent("popstate", { state: { idx: -1 } }));

  expect(confirm).toHaveBeenCalledTimes(1);
  expect(go).toHaveBeenCalledWith(1);
});
