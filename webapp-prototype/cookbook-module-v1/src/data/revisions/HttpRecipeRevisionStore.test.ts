import { describe, expect, test, vi } from "vitest";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { materializeCurrentRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import {
  HttpRecipeRevisionStore,
  RecipeRevisionHttpError,
  RECIPE_REVISION_ENDPOINT,
} from "./HttpRecipeRevisionStore.ts";

function ledger() {
  return materializeCurrentRevisionLedger(
    makeCookbookV6Document() as CookbookV6Document,
    makeIngredientMasterSnapshot(),
    "c".repeat(64),
    "2026-08-12T12:00:00.000Z",
  );
}

describe("HttpRecipeRevisionStore", () => {
  test("reads and writes the whole canonical ledger with matching CAS preconditions", async () => {
    const current = ledger();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ledger: current, revision: "a".repeat(64) }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ revision: "b".repeat(64) }), { status: 200 }));
    const store = new HttpRecipeRevisionStore(fetcher);

    expect(await store.read()).toEqual({ ledger: current, revision: "a".repeat(64) });
    expect(await store.compareAndSwap({ expectedRevision: "a".repeat(64), nextLedger: current }))
      .toEqual({ revision: "b".repeat(64) });

    expect(fetcher).toHaveBeenNthCalledWith(1, RECIPE_REVISION_ENDPOINT, expect.objectContaining({
      method: "GET",
      cache: "no-store",
    }));
    const put = fetcher.mock.calls[1] as [string, RequestInit];
    expect(put[0]).toBe(RECIPE_REVISION_ENDPOINT);
    expect(put[1]).toMatchObject({ method: "PUT", cache: "no-store" });
    expect(put[1].headers).toMatchObject({ "If-Match": `"${"a".repeat(64)}"` });
    expect(JSON.parse(String(put[1].body))).toEqual({
      expected_revision: "a".repeat(64),
      ledger: current,
    });
  });

  test("maps the canonical missing ledger response to the Task 7 empty-store contract", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      ledger: { schemaVersion: "1.0.0", generatedAt: "1970-01-01T00:00:00.000Z", records: [] },
      revision: null,
    }), { status: 200 }));

    expect(await new HttpRecipeRevisionStore(fetcher).read()).toBeNull();
  });

  test("fails closed on stale, malformed and network responses", async () => {
    const current = ledger();
    const stale = new HttpRecipeRevisionStore(vi.fn(async () => new Response(
      JSON.stringify({ code: "STALE_RECIPE_REVISION_LEDGER" }),
      { status: 409 },
    )));
    await expect(stale.compareAndSwap({ expectedRevision: null, nextLedger: current }))
      .rejects.toMatchObject({ status: 409, code: "STALE_RECIPE_REVISION_LEDGER" } satisfies Partial<RecipeRevisionHttpError>);

    const malformed = new HttpRecipeRevisionStore(vi.fn(async () => new Response(
      JSON.stringify({ ledger: current, revision: "not-a-sha" }),
      { status: 200 },
    )));
    await expect(malformed.read()).rejects.toMatchObject({ code: "INVALID_RESPONSE" } satisfies Partial<RecipeRevisionHttpError>);

    const offline = new HttpRecipeRevisionStore(vi.fn(async () => { throw new Error("offline"); }));
    await expect(offline.read()).rejects.toMatchObject({ code: "NETWORK_ERROR" } satisfies Partial<RecipeRevisionHttpError>);
  });
});
