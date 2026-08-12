import { describe, expect, test } from "vitest";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { materializeCurrentRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";
import { InMemoryRecipeRevisionStore } from "./InMemoryRecipeRevisionStore.ts";

function ledger(generatedAt: string) {
  const document = structuredClone(makeCookbookV6Document()) as CookbookV6Document;
  document.recipes[0]!.ingredients[0]!.ingredientSpecificationId = "spec-oyster-sauce-standard";
  return materializeCurrentRevisionLedger(
    document,
    makeIngredientMasterSnapshot(),
    "a".repeat(64),
    generatedAt,
  );
}

describe("InMemoryRecipeRevisionStore", () => {
  test("uses monotonic opaque revisions and clone-on-read values", async () => {
    const store = new InMemoryRecipeRevisionStore();
    expect(await store.read()).toBeNull();

    const first = await store.compareAndSwap({ expectedRevision: null, nextLedger: ledger("2026-08-12T12:00:00.000Z") });
    const readerOne = await store.read();
    const readerTwo = await store.read();
    readerOne!.ledger.records[0]!.snapshot.name = "caller mutation";
    const secondLedger = ledger("2026-08-12T12:05:00.000Z");
    const second = await store.compareAndSwap({ expectedRevision: readerTwo!.revision, nextLedger: secondLedger });

    expect(first.revision).toBe("rev-1");
    expect(second.revision).toBe("rev-2");
    expect((await store.read())!.ledger.records[0]!.snapshot.name).not.toBe("caller mutation");
  });

  test("rejects a stale writer without mutating authoritative state or caller input", async () => {
    const store = new InMemoryRecipeRevisionStore(ledger("2026-08-12T12:00:00.000Z"));
    const readerOne = await store.read();
    const readerTwo = await store.read();
    const firstLedger = ledger("2026-08-12T12:05:00.000Z");
    await store.compareAndSwap({ expectedRevision: readerOne!.revision, nextLedger: firstLedger });
    const staleLedger = ledger("2026-08-12T12:10:00.000Z");
    const staleBefore = JSON.stringify(staleLedger);
    const authoritativeBefore = await store.read();

    await expect(store.compareAndSwap({
      expectedRevision: readerTwo!.revision,
      nextLedger: staleLedger,
    })).rejects.toThrow("STALE_RECIPE_REVISION_LEDGER");

    expect(await store.read()).toEqual(authoritativeBefore);
    expect(JSON.stringify(staleLedger)).toBe(staleBefore);
  });
});
