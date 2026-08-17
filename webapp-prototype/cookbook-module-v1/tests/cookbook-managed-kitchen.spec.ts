import { expect, test } from "./browser-guards";

test("keeps the managed kitchen surface read-only and limited to kitchen tasks", async ({
  page,
  strictBrowserBoundary,
}) => {
  strictBrowserBoundary.allowRequestMethod("POST", "/api/cookbook-session");
  const cookbookRequests: Array<{ method: string; path: string }> = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/__cookbook/")) {
      cookbookRequests.push({ method: request.method().toUpperCase(), path: url.pathname });
    }
  });

  await page.goto("./#/recipes");
  await expect(page.getByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  await expect(page.getByRole("region", { name: "งานครัว" })).toBeVisible();
  await expect(page.getByRole("region", { name: "จัดการระบบ" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ภาพรวม" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "จัดการสูตร" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "เครื่องมือข้อมูล" })).toHaveCount(0);

  await page.goto("./#/recipes/RCP-071");
  await expect(page.getByRole("heading", { name: "ข้าวหน้าเนื้อตุ๋น" })).toBeVisible();
  await expect(page.getByRole("link", { name: "แก้ไขสูตร" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "เปิดใบงาน" })).toBeVisible();
  await expect(page.getByRole("link", { name: "พิมพ์", exact: true })).toBeVisible();

  await page.goto("./#/work/RCP-071?stage=all");
  await expect(page.getByRole("heading", { name: "ข้าวหน้าเนื้อตุ๋น", level: 2 })).toBeVisible();
  await page.goto("./#/print");
  await expect(page.getByRole("heading", { name: "ศูนย์การพิมพ์" })).toBeVisible();

  for (const path of [
    "/home",
    "/recipes?mode=manage",
    "/recipes/RCP-071/edit",
    "/ingredients/new",
    "/ingredients/replace",
    "/food-cost/RCP-071",
    "/branches",
    "/knowledge",
    "/settings",
    "/source-review",
  ]) {
    await page.goto(`./#${path}`);
    await expect(page).toHaveURL(/#\/recipes$/u);
    await expect(page.getByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  }

  await strictBrowserBoundary.drain();
  expect(cookbookRequests.some(({ method }) => method !== "GET" && method !== "HEAD")).toBe(false);
  expect(cookbookRequests.some(({ method, path }) =>
    method === "GET" && path === "/__cookbook/test-private/v6")).toBe(true);
  expect(cookbookRequests.some(({ method, path }) =>
    method === "GET" && path === "/__cookbook/test-private/ingredient-master")).toBe(true);
  expect(cookbookRequests.some(({ path }) => path === "/__cookbook/v6-draft")).toBe(false);
});
