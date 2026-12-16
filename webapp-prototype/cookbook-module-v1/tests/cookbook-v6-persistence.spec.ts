import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const v6Path = resolve(
  "node_modules/.cache/cookbook-v6-e2e-vault",
  "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json",
);

test("persists the first editor save and rejects a stale second page without losing its form", async ({ browser }) => {
  const context = await browser.newContext();
  const pageA = await context.newPage();
  const pageB = await context.newPage();
  await Promise.all([
    pageA.goto("./#/recipes/RCP-011/edit"),
    pageB.goto("./#/recipes/RCP-011/edit"),
  ]);
  await Promise.all([
    expect(pageA.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible(),
    expect(pageB.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible(),
  ]);

  await pageA.getByRole("button", { name: "เพิ่มวัตถุดิบ" }).click();
  const pageARow = pageA.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
  const pageAPicker = pageARow.getByRole("combobox", { name: "วัตถุดิบ รายการ 1", exact: true });
  await pageAPicker.fill("ซอสหอย");
  await pageARow.getByRole("option", { name: /^ซอสหอยนางรม แม่ครัว/u }).click();
  await pageA.getByLabel("ปริมาณ รายการ 1").fill("2");
  await pageA.getByLabel("หน่วย รายการ 1").selectOption("ช้อนโต๊ะ");
  await pageA.getByRole("button", { name: "บันทึกสูตร" }).click();
  await expect(pageA.getByRole("status")).toHaveText("บันทึกสูตรแล้ว");

  await pageA.reload();
  await expect(pageA.getByRole("combobox", { name: "วัตถุดิบ รายการ 1", exact: true }))
    .toHaveValue("ซอสหอยนางรม แม่ครัว");
  await expect(pageA.getByLabel("ปริมาณ รายการ 1")).toHaveValue("2");
  await expect(pageA.getByLabel("หน่วย รายการ 1")).toHaveValue("ช้อนโต๊ะ");

  await pageB.getByRole("button", { name: "เพิ่มวัตถุดิบ" }).click();
  const pageBRow = pageB.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
  const pageBPicker = pageBRow.getByRole("combobox", { name: "วัตถุดิบ รายการ 1", exact: true });
  await pageBPicker.fill("น้ำเปล่า");
  await pageBRow.getByRole("option", { name: /^น้ำเปล่า/u }).click();
  await pageB.getByRole("button", { name: "บันทึกสูตร" }).click();
  await expect(pageB.getByRole("alert")).toContainText("มีการบันทึกจากหน้าต่างอื่น");
  await expect(pageBPicker).toHaveValue("น้ำเปล่า");

  const saved = JSON.parse(await readFile(v6Path, "utf8")) as {
    recipes: Array<{ recipeId: string; ingredients: Array<{ name: string }> }>;
  };
  expect(saved.recipes.find(({ recipeId }) => recipeId === "RCP-011")?.ingredients[0]?.name)
    .toBe("ซอสหอยนางรม แม่ครัว");
  await context.close();
});

test("uses one primary work sheet in the editor while preserving Work, Print, and component ownership", async ({ page }) => {
  const ingredientName = "เนื้อแดดเดียว";
  const cookStep = "ก่อนแพ็ค ตัดเนื้อให้เป็นชิ้นพอดีคำ ความยาวประมาณ 1.5 นิ้ว";
  const before = await page.request.get("/__cookbook/v6-draft");
  const beforeDocument = (await before.json()) as { document: { recipes: Array<{ recipeId: string }> } };
  const componentBefore = structuredClone(beforeDocument.document.recipes.find(({ recipeId }) => recipeId === "RCP-009"));

  await page.goto("./#/recipes/RCP-021/edit");
  await expect(page.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();

  const primary = page.getByRole("radiogroup", { name: "ใบงานหลักของสูตร" });
  await expect(primary.getByRole("radio", { name: "เตรียมล่วงหน้า" })).not.toBeChecked();
  await expect(primary.getByRole("radio", { name: "ปรุงหน้าเตา" })).not.toBeChecked();
  await expect(primary.getByRole("radio", { name: "จัดเสิร์ฟ" })).not.toBeChecked();
  await expect(page.getByText("ยังไม่ได้เลือกใบงานหลัก · รายการเดิมจะไม่ถูกย้าย")).toBeVisible();
  await primary.getByRole("radio", { name: "จัดเสิร์ฟ" }).check();
  await expect(page.getByText("แยกไปใบปรุงหน้าเตา และ จัดเสิร์ฟ").first()).toBeVisible();

  await page.getByText(/แยกบางรายการไปใบงานอื่น/u).click();
  const ingredientStages = page.getByRole("group", {
    name: "กำหนดใบงานของวัตถุดิบ รายการ 1",
  });
  await expect(ingredientStages.getByRole("checkbox", { name: "ปรุงหน้าเตา" })).toBeChecked();
  await expect(ingredientStages.getByRole("checkbox", { name: "จัดเสิร์ฟ" })).toBeChecked();
  await expect(ingredientStages.getByRole("checkbox", { name: "เตรียมล่วงหน้า" })).not.toBeChecked();
  await expect(page.getByLabel("ใบงานของขั้นตอน ขั้นตอน 1")).toHaveValue("cook");

  await page.getByRole("button", { name: "บันทึกสูตร" }).click();
  await expect(page.getByRole("status")).toHaveText("บันทึกสูตรแล้ว");

  await page.reload();
  await expect(primary.getByRole("radio", { name: "จัดเสิร์ฟ" })).toBeChecked();
  await page.getByText(/แยกบางรายการไปใบงานอื่น/u).click();
  await expect(ingredientStages.getByRole("checkbox", { name: "เตรียมล่วงหน้า" })).not.toBeChecked();
  await expect(ingredientStages.getByRole("checkbox", { name: "ปรุงหน้าเตา" })).toBeChecked();
  await expect(ingredientStages.getByRole("checkbox", { name: "จัดเสิร์ฟ" })).toBeChecked();
  await expect(page.getByLabel("ใบงานของขั้นตอน ขั้นตอน 1")).toHaveValue("cook");

  const after = await page.request.get("/__cookbook/v6-draft");
  const afterDocument = (await after.json()) as { document: { recipes: Array<{ recipeId: string }> } };
  expect(afterDocument.document.recipes.find(({ recipeId }) => recipeId === "RCP-009")).toEqual(componentBefore);

  await page.goto("./#/work/RCP-021?stage=prep");
  await expect(page.getByRole("article", { name: "เนื้อแดด (ข้าวขยำ)", exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "ข้าวขยำเนื้อแดดเดียว", exact: true })).toHaveCount(0);

  await page.goto("./#/work/RCP-021?stage=cook");
  const cookWork = page.getByRole("article", { name: "ข้าวขยำเนื้อแดดเดียว", exact: true });
  await expect(cookWork.getByText(ingredientName, { exact: true })).toBeVisible();
  await expect(cookWork.getByText(cookStep, { exact: true })).toBeVisible();

  await page.goto("./#/work/RCP-021?stage=service");
  const serviceWork = page.getByRole("article", { name: "ข้าวขยำเนื้อแดดเดียว", exact: true });
  await expect(serviceWork.getByText(ingredientName, { exact: true })).toBeVisible();
  await expect(serviceWork.getByText(cookStep, { exact: true })).toHaveCount(0);

  await page.goto("./#/print");
  await page.getByRole("searchbox", { name: "ค้นหาสูตร" }).fill("RCP-021");
  await page.getByRole("checkbox", { name: "ข้าวขยำเนื้อแดดเดียว · RCP-021" }).check();
  await page.locator("details.print-advanced > summary").click();
  const printStage = page.getByRole("combobox", { name: "เลือกใบงานที่จะพิมพ์" });

  await printStage.selectOption("cook");
  const cookPrint = page.getByRole("article", { name: /ข้าวขยำเนื้อแดดเดียว · ปรุงหน้าเตา/u });
  await expect(cookPrint.getByRole("rowheader", { name: new RegExp(`^${ingredientName}`, "u") })).toBeVisible();
  await expect(cookPrint.getByText(cookStep, { exact: true })).toBeVisible();

  await printStage.selectOption("service");
  const servicePrint = page.getByRole("article", { name: /ข้าวขยำเนื้อแดดเดียว · จัดเสิร์ฟ/u });
  await expect(servicePrint.getByRole("rowheader", { name: new RegExp(`^${ingredientName}`, "u") })).toBeVisible();
  await expect(servicePrint.getByText(cookStep, { exact: true })).toHaveCount(0);
});
