import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { IngredientMasterClient } from "../../data/ingredients/IngredientMasterClient";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders";
import { IngredientMasterProvider, useIngredientMaster } from "./IngredientMasterProvider";

afterEach(cleanup);

function Probe() {
  const master = useIngredientMaster();
  return <output aria-label="สถานะทะเบียน">{master.state}:{master.revision ?? "-"}:{master.snapshot?.specifications.length ?? 0}</output>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => { resolve = next; });
  return { promise, resolve };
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

test("loads each client once and ignores a stale response after client changes", async () => {
  const first = deferred<Awaited<ReturnType<IngredientMasterClient["load"]>>>();
  const second = deferred<Awaited<ReturnType<IngredientMasterClient["load"]>>>();
  const firstClient: IngredientMasterClient = { load: vi.fn(() => first.promise) };
  const secondClient: IngredientMasterClient = { load: vi.fn(() => second.promise) };
  const view = render(<IngredientMasterProvider client={firstClient}><Probe /></IngredientMasterProvider>);

  expect(view.getByLabelText("สถานะทะเบียน")).toHaveTextContent("loading:-:0");
  view.rerender(<IngredientMasterProvider client={secondClient}><Probe /></IngredientMasterProvider>);
  expect(view.getByLabelText("สถานะทะเบียน")).toHaveTextContent("loading:-:0");
  view.rerender(<IngredientMasterProvider client={firstClient}><Probe /></IngredientMasterProvider>);

  expect(firstClient.load).toHaveBeenCalledTimes(1);
  expect(secondClient.load).toHaveBeenCalledTimes(1);
  await act(async () => {
    second.resolve({ snapshot: makeIngredientMasterSnapshot(), revision: "b".repeat(64) });
    await second.promise;
  });
  expect(view.getByLabelText("สถานะทะเบียน")).toHaveTextContent("loading:-:0");

  await act(async () => {
    first.resolve({ snapshot: makeIngredientMasterSnapshot(), revision: "a".repeat(64) });
    await first.promise;
  });
  expect(view.getByLabelText("สถานะทะเบียน")).toHaveTextContent(`ready:${"a".repeat(64)}:1`);
});

test("hides a ready snapshot immediately when the client changes", async () => {
  const next = deferred<Awaited<ReturnType<IngredientMasterClient["load"]>>>();
  const firstClient: IngredientMasterClient = {
    load: vi.fn(async () => ({ snapshot: makeIngredientMasterSnapshot(), revision: "a".repeat(64) })),
  };
  const nextClient: IngredientMasterClient = { load: vi.fn(() => next.promise) };
  const view = render(<IngredientMasterProvider client={firstClient}><Probe /></IngredientMasterProvider>);

  expect(await screen.findByText(`ready:${"a".repeat(64)}:1`)).toBeVisible();
  view.rerender(<IngredientMasterProvider client={nextClient}><Probe /></IngredientMasterProvider>);

  expect(view.getByLabelText("สถานะทะเบียน")).toHaveTextContent("loading:-:0");
  expect(nextClient.load).toHaveBeenCalledTimes(1);
});
