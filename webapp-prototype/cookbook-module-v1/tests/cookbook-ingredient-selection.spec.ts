import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Request,
} from "@playwright/test";
import type { CookbookV6Document } from "../src/domain/cookbookV6/types";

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
const privateCostBasis = "COST-BASIS-PRIVATE-TASK6";
const privateMasterSentinels = [
  "บริษัทซัพพลายเออร์ลับ TASK6",
  "SKU-PRIVATE-TASK6",
  "แพ็กเกจลับ TASK6 3.2 ลิตร",
  "987654.32",
  "MAPPING-PRIVATE-TASK6",
  "ทางเลือกห้ามแสดง TASK6",
] as const;
const privateKitchenSentinels = [...privateMasterSentinels, privateCostBasis] as const;
const v6Endpoint = "/__cookbook/v6-draft";
const ingredientMasterEndpoint = "/__cookbook/ingredient-master";
const pdfPointsPerMillimeter = 72 / 25.4;

type ObservedRequest = { method: string; url: string };

function installWriteSliceNetworkGuard(page: Page) {
  const requests: ObservedRequest[] = [];
  const pending = new Set<Request>();
  page.on("request", (request) => {
    pending.add(request);
    requests.push({ method: request.method().toUpperCase(), url: request.url() });
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));

  return {
    requests,
    async drain(): Promise<void> {
      const deadline = Date.now() + 5_000;
      let stableSince = 0;
      while (Date.now() < deadline) {
        if (pending.size === 0) {
          if (stableSince === 0) stableSince = Date.now();
          if (Date.now() - stableSince >= 250) return;
        } else {
          stableSince = 0;
        }
        await page.waitForTimeout(25);
      }
      throw new Error(`Network guard timed out with ${String(pending.size)} request(s) pending`);
    },
    assertAllowed(): void {
      const violations = requests.filter(({ method, url: input }) => {
        const url = new URL(input);
        const loopback = url.protocol === "http:" &&
          (url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]") &&
          url.username === "" && url.password === "";
        if (!loopback) return true;
        if (method === "GET" || method === "HEAD") return false;
        return method !== "PUT" || url.pathname !== v6Endpoint;
      });
      expect(violations).toEqual([]);
    },
  };
}

function ingredientMasterGetCount(requests: readonly ObservedRequest[]): number {
  return requests.filter(({ method, url }) =>
    method === "GET" && new URL(url).pathname === ingredientMasterEndpoint).length;
}

function expectPrivateEvidenceAbsent(container: ReturnType<Page["locator"]>): Promise<void[]> {
  return Promise.all(privateKitchenSentinels.map(async (sentinel) => {
    await expect(container).not.toContainText(sentinel);
  }));
}

async function seedRcp011(
  request: APIRequestContext,
  selected: boolean,
): Promise<void> {
  await rm(v6Path, { force: true });
  const loadedResponse = await request.get(v6Endpoint);
  expect(loadedResponse.ok()).toBe(true);
  const loaded = await loadedResponse.json() as {
    document: CookbookV6Document;
    base_sha256: string;
  };
  const recipe = loaded.document.recipes.find(({ recipeId }) => recipeId === "RCP-011");
  expect(recipe).toBeDefined();
  if (recipe === undefined) throw new Error("Missing isolated RCP-011 fixture");
  recipe.primaryWorkStage = "service";
  recipe.ingredients = [{
    lineId: "RCP-011:TASK6-OYSTER",
    name: selected ? selectedLabel : "ซอสหอยนางรมเดิม",
    kind: "ingredient",
    amountText: "15",
    unitText: "มิลลิลิตร",
    sourceDisplayText: "15 มิลลิลิตร",
    ingredientId: selected ? null : "legacy-task6-oyster",
    ingredientSpecificationId: selected ? "spec-oyster-mae-krua" : null,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: privateCostBasis,
    decisionStatus: "confirmed_by_owner",
    selectedSource: "owner_confirmation",
    active: true,
  }];
  recipe.workDocuments = {
    service: {
      stage: "service",
      scalable: false,
      ingredientLineIds: ["RCP-011:TASK6-OYSTER"],
      stepIds: [],
    },
  };
  loaded.document.generatedAt = "2026-08-12T00:00:00.000Z";
  const savedResponse = await request.put(v6Endpoint, {
    headers: {
      "Content-Type": "application/json",
      "If-Match": `"${loaded.base_sha256}"`,
    },
    data: { base_sha256: loaded.base_sha256, document: loaded.document },
  });
  expect(savedResponse.ok()).toBe(true);
}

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

test("selects one culinary specification and persists it through Work and A5 print", async ({ page }) => {
  try {
    await seedRcp011(page.request, false);
    const network = installWriteSliceNetworkGuard(page);
    await page.goto("./#/recipes/RCP-011/edit");
    await expect(page.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();

    const row = page.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
    const picker = row.getByRole("combobox", { name: "วัตถุดิบ รายการ 1", exact: true });
    await picker.fill("ซอสหอย");
    await row.getByRole("option", { name: /ซอสหอยนางรม แม่ครัว/u }).click();
    await expect(picker).toHaveValue(selectedLabel);
    await expect(page.getByText(/เชื่อม.*ต้นทุน|cost/iu)).toHaveCount(0);

    const controlTops = await Promise.all([
      row.getByRole("textbox", { name: "ปริมาณ รายการ 1" }),
      row.getByRole("combobox", { name: "หน่วย รายการ 1" }),
      row.getByRole("combobox", { name: "ประเภทวัตถุดิบ รายการ 1" }),
      picker,
    ].map(async (control) => (await control.boundingBox())?.y ?? Number.NaN));
    expect(controlTops.every(Number.isFinite)).toBe(true);
    expect(Math.max(...controlTops) - Math.min(...controlTops)).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: "บันทึกสูตร" }).click();
    await expect(page.getByRole("status")).toHaveText("บันทึกสูตรแล้ว");
    await page.reload();

    const reloadedRow = page.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
    await expect(reloadedRow.getByRole("combobox", { name: "วัตถุดิบ รายการ 1", exact: true }))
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
      costBasisText: privateCostBasis,
    });

    await page.goto("./#/work/RCP-011?stage=service");
    const work = page.getByRole("article", { name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น", exact: true });
    await expect(work.getByRole("row", { name: `${selectedLabel} 15 มิลลิลิตร` })).toBeVisible();
    await expectPrivateEvidenceAbsent(work);

    await page.goto("./#/print");
    await page.getByRole("searchbox", { name: "ค้นหาสูตร" }).fill("RCP-011");
    await page.getByRole("checkbox", { name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น · RCP-011" }).check();
    await page.getByRole("button", { name: /^A5 ใบงาน/u }).click();
    await page.locator("details.print-advanced > summary").click();
    await page.getByRole("combobox", { name: "เลือกใบงานที่จะพิมพ์" }).selectOption("service");

    const sheets = page.locator(".workstation-sheet");
    await expect(sheets).toHaveCount(1);
    await expect(sheets.getByRole("row", { name: `${selectedLabel} 15 มิลลิลิตร` })).toBeVisible();
    await expectPrivateEvidenceAbsent(sheets);
    const geometry = await sheets.evaluateAll((elements) => elements.map((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    })));
    expect(geometry).toEqual([expect.objectContaining({
      clientWidth: geometry[0]?.scrollWidth,
      clientHeight: geometry[0]?.scrollHeight,
    })]);

    await page.emulateMedia({ media: "print" });
    expectA5Pages(await page.pdf({ preferCSSPageSize: true, printBackground: true }), 1);

    await network.drain();
    network.assertAllowed();
    expect(ingredientMasterGetCount(network.requests)).toBe(2);
  } finally {
    await rm(v6Path, { force: true });
  }
});

test("keeps an independently seeded culinary identity when Ingredient Master is missing", async ({ page }) => {
  const ingredientMasterBytes = await readFile(ingredientMasterPath);
  try {
    await seedRcp011(page.request, true);
    await rm(ingredientMasterPath);
    const v6Before = await readFile(v6Path, "utf8");
    const network = installWriteSliceNetworkGuard(page);

    await page.goto("./#/recipes/RCP-011/edit");
    await expect(page.getByRole("heading", { name: "แก้ไขสูตร" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("ทะเบียนวัตถุดิบยังไม่พร้อม");
    const row = page.getByRole("group", { name: "แถววัตถุดิบ รายการ 1" });
    await expect(row.getByRole("combobox", { name: "วัตถุดิบ รายการ 1", exact: true }))
      .toHaveValue(selectedLabel);
    await expect(row.getByRole("combobox", { name: "วัตถุดิบ รายการ 1", exact: true })).toBeDisabled();

    await expect(page.getByRole("button", { name: "บันทึกสูตร" })).toBeDisabled();
    expect(await readFile(v6Path, "utf8")).toBe(v6Before);

    await page.goto("./#/recipes/RCP-011");
    await expect(page.getByRole("heading", { name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น" })).toBeVisible();

    await network.drain();
    network.assertAllowed();
    expect(network.requests.filter(({ method, url }) =>
      method === "PUT" && new URL(url).pathname === v6Endpoint)).toHaveLength(0);
    expect(ingredientMasterGetCount(network.requests)).toBe(1);
  } finally {
    await writeFile(ingredientMasterPath, ingredientMasterBytes);
    await rm(v6Path, { force: true });
  }
});
