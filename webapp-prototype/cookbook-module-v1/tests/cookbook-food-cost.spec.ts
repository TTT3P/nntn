import { expect, test } from "./browser-guards";

test("opens Food Cost from real isolated providers without blocking kitchen routes", async ({
  page,
  strictBrowserBoundary,
}) => {
  await page.goto("./#/food-cost");
  await expect(page.getByRole("heading", { name: "ต้นทุนสูตร" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ต้นทุนสูตร" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".food-cost-recipes button").first()).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/MISSING_|COMPONENT_|STALE_|schema|adapter|Supabase/iu);

  const search = page.getByRole("searchbox", { name: "ค้นหาสูตร" });
  await search.fill("RCP-011");
  await expect(page.locator(".food-cost-recipes button")).toHaveCount(1);
  await expect(page.locator(".food-cost-recipes button")).toContainText("RCP-011");
  await search.fill("");
  await page.getByLabel("สถานะต้นทุน").selectOption("partial");
  await expect(page.getByText(/ข้อมูลไม่ครบ|ยังไม่มีวัตถุดิบ/u).first()).toBeVisible();
  const recipeLink = page.getByRole("link", { name: /^เปิดสูตร/u }).first();
  await expect(recipeLink).toBeVisible();

  await page.goto("./#/recipes");
  await expect(page.getByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  await page.goto("./#/work/RCP-071?stage=all");
  await expect(page.getByRole("heading", { name: "ข้าวหน้าเนื้อตุ๋น", level: 2 })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/ยอดต้นทุนที่รู้|Food Cost|กำไรขั้นต้น|ราคาเก่ากว่า/iu);
  await strictBrowserBoundary.drain();
});

test("keeps the Food Cost workflow usable at the notebook and mobile widths", async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 393, height: 852 }]) {
    await page.setViewportSize(viewport);
    await page.goto("./#/food-cost");
    await expect(page.getByRole("heading", { name: "ต้นทุนสูตร" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test("keeps Food Cost recipe selection in the URL across reload and browser history", async ({ page }) => {
  await page.goto("./#/food-cost/RCP-011");
  await expect(page).toHaveURL(/#\/food-cost\/RCP-011$/u);
  await expect(page.getByRole("region", { name: /รายละเอียดต้นทุน ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น/u })).toBeVisible();

  await page.getByRole("button", { name: /RCP-017A/u }).click();
  await expect(page).toHaveURL(/#\/food-cost\/RCP-017A$/u);
  await page.reload();
  await expect(page.getByRole("region", { name: /รายละเอียดต้นทุน กะเพราเนื้อบด/u })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/#\/food-cost\/RCP-011$/u);
  await expect(page.getByRole("region", { name: /รายละเอียดต้นทุน ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น/u })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/#\/food-cost\/RCP-017A$/u);
});
