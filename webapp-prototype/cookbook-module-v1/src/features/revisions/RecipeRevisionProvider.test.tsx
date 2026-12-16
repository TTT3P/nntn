import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { InMemoryRecipeRevisionStore } from "../../data/revisions/InMemoryRecipeRevisionStore.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { materializeCurrentRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import { RecipeRevisionProvider, useRecipeRevisions } from "./RecipeRevisionProvider.tsx";

afterEach(cleanup);

function Probe() {
  const revisions = useRecipeRevisions();
  return (
    <>
      <output aria-label="สถานะร่างสูตร">{revisions.state}</output>
      <output aria-label="จำนวนร่างสูตร">{revisions.ledger.records.length}</output>
      <output aria-label="revision ledger">{revisions.revision ?? "-"}</output>
      <button type="button" onClick={() => { void revisions.reload(); }}>โหลดใหม่</button>
    </>
  );
}

test("loads an empty revision ledger and exposes a reloadable store boundary", async () => {
  const store = new InMemoryRecipeRevisionStore();
  render(<RecipeRevisionProvider store={store}><Probe /></RecipeRevisionProvider>);

  expect(screen.getByLabelText("สถานะร่างสูตร")).toHaveTextContent("loading");
  expect(await screen.findByText("ready")).toBeVisible();
  expect(screen.getByLabelText("จำนวนร่างสูตร")).toHaveTextContent("0");
  expect(screen.getByLabelText("revision ledger")).toHaveTextContent("-");
});

test("reloads the committed ledger and fails closed when loading fails", async () => {
  const ledger = materializeCurrentRevisionLedger(
    makeCookbookV6Document() as CookbookV6Document,
    makeIngredientMasterSnapshot(),
    "c".repeat(64),
    "2026-08-12T12:00:00.000Z",
  );
  const store = new InMemoryRecipeRevisionStore();
  const view = render(<RecipeRevisionProvider store={store}><Probe /></RecipeRevisionProvider>);
  expect(await screen.findByText("ready")).toBeVisible();
  await store.compareAndSwap({ expectedRevision: null, nextLedger: ledger });
  screen.getByRole("button", { name: "โหลดใหม่" }).click();
  expect(await screen.findByText("rev-1")).toBeVisible();
  expect(screen.getByLabelText("จำนวนร่างสูตร")).toHaveTextContent(String(ledger.records.length));

  const failing = { read: vi.fn(async () => { throw new Error("offline"); }), compareAndSwap: vi.fn() };
  view.rerender(<RecipeRevisionProvider store={failing}><Probe /></RecipeRevisionProvider>);
  expect(await screen.findByText("error")).toBeVisible();
  expect(screen.getByLabelText("จำนวนร่างสูตร")).toHaveTextContent("0");
});
