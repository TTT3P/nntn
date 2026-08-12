import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test } from "vitest";
import { IngredientCreateUnavailablePage } from "./IngredientCreateUnavailablePage";

afterEach(cleanup);

function renderPage(entry: string) {
  render(<MemoryRouter initialEntries={[entry]}><Routes>
    <Route path="/ingredients/new" element={<IngredientCreateUnavailablePage />} />
  </Routes></MemoryRouter>);
}

test("returns to a validated recipe edit route without creating a record", () => {
  renderPage("/ingredients/new?returnTo=%2Frecipes%2FRCP-019%2Fedit&lineId=line-1");

  expect(screen.getByRole("heading", { name: "การเพิ่มทะเบียนวัตถุดิบยังไม่เปิดใช้" })).toBeVisible();
  expect(screen.getByRole("link", { name: "กลับไปแก้สูตร" })).toHaveAttribute("href", "/recipes/RCP-019/edit");
});

test.each([
  "/ingredients/new?returnTo=https%3A%2F%2Fevil.test%2Frecipes%2F1%2Fedit",
  "/ingredients/new?returnTo=%2Fprint",
  "/ingredients/new",
])("falls back safely for invalid returnTo: %s", (entry) => {
  renderPage(entry);
  expect(screen.getByRole("link", { name: "กลับไปแก้สูตร" })).toHaveAttribute("href", "/recipes?mode=manage");
});
