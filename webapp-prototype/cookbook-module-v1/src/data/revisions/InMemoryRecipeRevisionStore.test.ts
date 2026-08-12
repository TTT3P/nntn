import { describe, expect, test } from "vitest";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import {
  appendRecipeRevisionBatch,
  materializeCurrentRevisionLedger,
  type RecipeRevisionLedger,
  type RecipeRevisionRecord,
} from "../../domain/ingredients/recipeRevisionLedger.ts";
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

function appendDraft(
  current: RecipeRevisionLedger,
  generatedAt: string,
  name = "replacement draft",
): RecipeRevisionLedger {
  const parent = current.records[0]!;
  const draft: RecipeRevisionRecord = {
    revisionId: `rev-${encodeURIComponent(parent.recipeId)}-2`,
    recipeId: parent.recipeId,
    revisionNumber: 2,
    status: "draft",
    createdAt: generatedAt,
    reason: "ingredient-specification-replacement",
    parentRevisionId: parent.revisionId,
    snapshot: { ...structuredClone(parent.snapshot), name },
  };
  return appendRecipeRevisionBatch(current, [], [draft], generatedAt);
}

describe("InMemoryRecipeRevisionStore", () => {
  test("uses monotonic opaque revisions and clone-on-read values", async () => {
    const store = new InMemoryRecipeRevisionStore();
    expect(await store.read()).toBeNull();

    const first = await store.compareAndSwap({ expectedRevision: null, nextLedger: ledger("2026-08-12T12:00:00.000Z") });
    const readerOne = await store.read();
    const readerTwo = await store.read();
    readerOne!.ledger.records[0]!.snapshot.name = "caller mutation";
    const secondLedger = appendDraft(readerTwo!.ledger, "2026-08-12T12:05:00.000Z");
    const second = await store.compareAndSwap({ expectedRevision: readerTwo!.revision, nextLedger: secondLedger });

    expect(first.revision).toBe("rev-1");
    expect(second.revision).toBe("rev-2");
    expect((await store.read())!.ledger.records[0]!.snapshot.name).not.toBe("caller mutation");
  });

  test("rejects a stale writer without mutating authoritative state or caller input", async () => {
    const store = new InMemoryRecipeRevisionStore(ledger("2026-08-12T12:00:00.000Z"));
    const readerOne = await store.read();
    const readerTwo = await store.read();
    const firstLedger = appendDraft(readerOne!.ledger, "2026-08-12T12:05:00.000Z", "first writer");
    await store.compareAndSwap({ expectedRevision: readerOne!.revision, nextLedger: firstLedger });
    const staleLedger = appendDraft(readerTwo!.ledger, "2026-08-12T12:10:00.000Z", "stale writer");
    const staleBefore = JSON.stringify(staleLedger);
    const authoritativeBefore = await store.read();

    await expect(store.compareAndSwap({
      expectedRevision: readerTwo!.revision,
      nextLedger: staleLedger,
    })).rejects.toThrow("STALE_RECIPE_REVISION_LEDGER");

    expect(await store.read()).toEqual(authoritativeBefore);
    expect(JSON.stringify(staleLedger)).toBe(staleBefore);
  });

  test("rejects deletion of an existing append-only record without mutation", async () => {
    const store = new InMemoryRecipeRevisionStore(ledger("2026-08-12T12:00:00.000Z"));
    const before = await store.read();
    const next = structuredClone(before!.ledger);
    next.generatedAt = "2026-08-12T12:05:00.000Z";
    next.records.shift();

    await expect(store.compareAndSwap({
      expectedRevision: before!.revision,
      nextLedger: next,
    })).rejects.toThrow("INVALID_RECIPE_REVISION_LEDGER_TRANSITION");
    expect(await store.read()).toEqual(before);
  });

  test("rejects rewriting an approved snapshot without mutation", async () => {
    const store = new InMemoryRecipeRevisionStore(ledger("2026-08-12T12:00:00.000Z"));
    const before = await store.read();
    const next = structuredClone(before!.ledger);
    next.generatedAt = "2026-08-12T12:05:00.000Z";
    next.records[0]!.snapshot.name = "mutated approved snapshot";

    await expect(store.compareAndSwap({
      expectedRevision: before!.revision,
      nextLedger: next,
    })).rejects.toThrow("INVALID_RECIPE_REVISION_LEDGER_TRANSITION");
    expect(await store.read()).toEqual(before);
  });
});
