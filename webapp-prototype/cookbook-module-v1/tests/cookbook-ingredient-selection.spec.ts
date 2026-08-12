import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const isolatedVaultRoot = resolve("node_modules/.cache/cookbook-v6-e2e-vault");
const ingredientMasterPath = resolve(
  isolatedVaultRoot,
  "Operations/CookBook/ingredients/ingredient-master.json",
);
const v6Path = resolve(
  isolatedVaultRoot,
  "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json",
);
const selectedLabel = "ซอสหอยนางรม แม่ครัว";
const privateCostBasis = "ฐานต้นทุนลับห้ามขึ้นหน้าครัว";

const pdfPointsPerMillimeter = 72 / 25.4;

function expectA5Pages(pdf: Buffer, expectedPageCount: number): void {
  const mediaBoxes = [...pdf.toString("latin1").matchAll(
    /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g,
  )].map((match) => ({ width: Number(match[1]), height: Number(match[2]) }));
  expect(mediaBoxes).toHaveLength(expectedPageCount);
  for (const mediaBox of mediaBoxes) {
    expect(Math.abs(mediaBox.width - 210 * pdfPointsPerMillimeter)).toBeLessThanOrEqual(1);
    expect(Math.abs(mediaBox.height - 148 * pdfPointsPerMillimeter)).toBeLessThanOrEqual(1);
  }
}

test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await rm(v6Path, { force: true });
});

test("selects one culinary specification and persists it through Work and A5 print", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await page.goto("./#/recipes/RCP-011/edit");
  await expect(page.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();
  await page.getByRole("radiogroup", { name: "ใบงานหลักของสูตร" })
    .getByRole("radio", { name: "จัดเสิร์ฟ" }).check();
  await page.getByRole("button", { name: "เพิ่มวัตถุดิบ" }).click();

  const row = page.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
  await row.getByRole("textbox", { name: "ปริมาณ รายการ 1" }).fill("15");
  await row.getByRole("combobox", { name: "หน่วย รายการ 1" }).selectOption("มิลลิลิตร");
  const picker = row.getByRole("combobox", { name: "วัตถุดิบ รายการ 1" });
  await picker.fill("ซอสหอย");
  await row.getByRole("option", { name: /ซอสหอยนางรม แม่ครัว/u }).click();
  await expect(picker).toHaveValue(selectedLabel);
  await expect(page.getByText(/เชื่อม.*ต้นทุน|cost/iu)).toHaveCount(0);

  await page.getByRole("button", { name: "บันทึกสูตร" }).click();
  await expect(page.getByRole("status")).toHaveText("บันทึกสูตรแล้ว");
  await page.reload();

  const reloadedRow = page.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
  await expect(reloadedRow.getByRole("combobox", { name: "วัตถุดิบ รายการ 1" }))
    .toHaveValue(selectedLabel);
  await expect(reloadedRow.getByRole("textbox", { name: "ปริมาณ รายการ 1" })).toHaveValue("15");
  await expect(reloadedRow.getByRole("combobox", { name: "หน่วย รายการ 1" })).toHaveValue("มิลลิลิตร");

  const persisted = JSON.parse(await readFile(v6Path, "utf8")) as {
    recipes: Array<{ recipeId: string; ingredients: Array<Record<string, unknown>> }>;
  };
  const persistedLine = persisted.recipes.find(({ recipeId }) => recipeId === "RCP-011")?.ingredients[0];
  expect(persistedLine).toMatchObject({
    name: selectedLabel,
    amountText: "15",
    unitText: "มิลลิลิตร",
    sourceDisplayText: "15 มิลลิลิตร",
    ingredientId: null,
    ingredientSpecificationId: "spec-oyster-mae-krua",
    componentRecipeId: null,
    costBasisText: "",
  });

  await page.goto("./#/work/RCP-011?stage=service");
  const work = page.getByRole("article", { name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น", exact: true });
  const workLine = work.getByRole("row", { name: `${selectedLabel} 15 มิลลิลิตร` });
  await expect(workLine).toBeVisible();
  await expect(work).not.toContainText(/supplier|package|ราคา|mapping|alternative/iu);
  await expect(work).not.toContainText(privateCostBasis);

  await page.goto("./#/print");
  await page.getByRole("searchbox", { name: "ค้นหาสูตร" }).fill("RCP-011");
  await page.getByRole("checkbox", { name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น · RCP-011" }).check();
  await page.getByRole("button", { name: /^A5 ใบงาน/u }).click();
  await page.locator("details.print-advanced > summary").click();
  await page.getByRole("combobox", { name: "เลือกใบงานที่จะพิมพ์" }).selectOption("service");

  const sheets = page.locator(".workstation-sheet");
  await expect(sheets).toHaveCount(1);
  await expect(sheets.getByRole("row", { name: `${selectedLabel} 15 มิลลิลิตร` })).toBeVisible();
  await expect(sheets).not.toContainText(/supplier|package|ราคา|mapping|alternative/iu);
  await expect(sheets).not.toContainText(privateCostBasis);
  const geometry = await sheets.evaluateAll((elements) => elements.map((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  })));
  expect(geometry).toHaveLength(1);
  expect(geometry[0]?.scrollWidth).toBe(geometry[0]?.clientWidth);
  expect(geometry[0]?.scrollHeight).toBe(geometry[0]?.clientHeight);

  await page.emulateMedia({ media: "print" });
  expectA5Pages(await page.pdf({ preferCSSPageSize: true, printBackground: true }), 1);

  expect(requests.filter((url) => new URL(url).pathname === "/__cookbook/ingredient-master"))
    .toHaveLength(2);
  expect(requests.some((url) => /supabase|postgrest|(?:^|[./-])stock(?:[./-]|$)/iu.test(url)))
    .toBe(false);
});

test("keeps the saved culinary identity when Ingredient Master is missing", async ({ page }) => {
  const ingredientMasterBytes = await readFile(ingredientMasterPath);
  await rm(ingredientMasterPath);
  try {
    const v6Before = await readFile(v6Path, "utf8");
    let v6Writes = 0;
    page.on("request", (request) => {
      if (request.method() === "PUT" && new URL(request.url()).pathname === "/__cookbook/v6-draft") {
        v6Writes += 1;
      }
    });

    await page.goto("./#/recipes/RCP-011/edit");
    await expect(page.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("ทะเบียนวัตถุดิบยังไม่พร้อม");
    const row = page.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
    await expect(row.getByRole("combobox", { name: "วัตถุดิบ รายการ 1" }))
      .toHaveValue(selectedLabel);
    await expect(row.getByRole("combobox", { name: "วัตถุดิบ รายการ 1" })).toBeDisabled();

    await page.getByRole("button", { name: "บันทึกสูตร" }).click();
    await expect(page.getByRole("alert")).toHaveText("ทะเบียนวัตถุดิบยังไม่พร้อม");
    expect(v6Writes).toBe(0);
    expect(await readFile(v6Path, "utf8")).toBe(v6Before);

    await page.goto("./#/recipes/RCP-011");
    await expect(page.getByRole("heading", { name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น" })).toBeVisible();
  } finally {
    await writeFile(ingredientMasterPath, ingredientMasterBytes);
  }
});
