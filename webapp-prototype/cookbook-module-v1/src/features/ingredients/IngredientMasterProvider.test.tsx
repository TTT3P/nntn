import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, test, vi } from "vitest";
import type { IngredientMasterClient } from "../../data/ingredients/IngredientMasterClient";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders";
import { IngredientMasterProvider, useIngredientMaster } from "./IngredientMasterProvider";

function Probe() {
  const master = useIngredientMaster();
  return <output aria-label="สถานะทะเบียน">{master.state}:{master.revision ?? "-"}:{master.snapshot?.specifications.length ?? 0}</output>;
}

test("loads the Ingredient Master exactly once and exposes its revision", async () => {
  const client: IngredientMasterClient = {
    load: vi.fn(async () => ({ snapshot: makeIngredientMasterSnapshot(), revision: "a".repeat(64) })),
  };
  render(<IngredientMasterProvider client={client}><Probe /></IngredientMasterProvider>);

  expect(screen.getByLabelText("สถานะทะเบียน")).toHaveTextContent("loading:-:0");
  expect(await screen.findByText(`ready:${"a".repeat(64)}:1`)).toBeVisible();
  expect(client.load).toHaveBeenCalledTimes(1);
});

test("deduplicates the page request under React Strict Mode", async () => {
  const client: IngredientMasterClient = {
    load: vi.fn(async () => ({ snapshot: makeIngredientMasterSnapshot(), revision: "b".repeat(64) })),
  };
  render(<StrictMode><IngredientMasterProvider client={client}><Probe /></IngredientMasterProvider></StrictMode>);

  expect(await screen.findByText(`ready:${"b".repeat(64)}:1`)).toBeVisible();
  expect(client.load).toHaveBeenCalledTimes(1);
});

test("fails closed when the Ingredient Master cannot load", async () => {
  const client: IngredientMasterClient = { load: vi.fn(async () => { throw new Error("offline"); }) };
  render(<IngredientMasterProvider client={client}><Probe /></IngredientMasterProvider>);

  expect(await screen.findByText("error:-:0")).toBeVisible();
  expect(client.load).toHaveBeenCalledTimes(1);
});
