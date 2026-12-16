import { describe, expect, test } from "vitest";
import type { CookbookV6Document } from "../cookbookV6/types.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import {
  appendRecipeRevisionBatch,
  materializeCurrentRevisionLedger,
  parseRecipeRevisionLedger,
  serializeRecipeRevisionLedger,
  type RecipeRevisionRecord,
} from "./recipeRevisionLedger.ts";

function approvedDocument(): CookbookV6Document {
  const document = structuredClone(makeCookbookV6Document()) as CookbookV6Document;
  document.recipes[0]!.ingredients[0]!.ingredientSpecificationId = "spec-oyster-sauce-standard";
  document.recipes[0]!.ingredients[0]!.name = "Standard bottle";
  return document;
}

describe("recipe revision ledger", () => {
  test("materializes deterministic immutable current records and marks only confirmed approvable recipes approved", () => {
    const document = approvedDocument();
    document.recipes[1]!.reviewState = "unconfirmed";
    const before = JSON.stringify(document);

    const ledger = materializeCurrentRevisionLedger(
      document,
      makeIngredientMasterSnapshot(),
      "d".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );

    expect(ledger).toMatchObject({
      schemaVersion: "1.0.0",
      generatedAt: "2026-08-12T12:00:00.000Z",
      records: [{
        revisionId: `current:${"d".repeat(64)}:recipe%3A%E0%B9%81%E0%B8%81%E0%B8%87%E0%B9%80%E0%B8%99%E0%B8%B7%E0%B9%89%E0%B8%AD`,
        recipeId: "recipe:แกงเนื้อ",
        revisionNumber: 1,
        status: "approved",
        reason: "current-v6-baseline",
        parentRevisionId: null,
      }, {
        recipeId: "recipe:น้ำซุป",
        revisionNumber: 1,
        status: "draft",
      }],
    });
    expect(JSON.stringify(document)).toBe(before);
    ledger.records[0]!.snapshot.name = "mutated ledger clone";
    expect(document.recipes[0]!.name).toBe("แกงเนื้อ");
  });

  test("does not approve arbitrary future states that merely start with confirmed", () => {
    const document = approvedDocument();
    document.recipes[0]!.reviewState = "confirmed_by_future_system";

    const ledger = materializeCurrentRevisionLedger(
      document,
      makeIngredientMasterSnapshot(),
      "d".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );

    expect(ledger.records[0]!.status).toBe("draft");
  });

  test("round-trips canonical bytes and rejects a replacement parent from another recipe", () => {
    const ledger = materializeCurrentRevisionLedger(
      approvedDocument(),
      makeIngredientMasterSnapshot(),
      "e".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const bytes = serializeRecipeRevisionLedger(ledger);
    expect(serializeRecipeRevisionLedger(JSON.parse(bytes))).toBe(bytes);

    const invalid = structuredClone(ledger);
    invalid.records.push({
      revisionId: "rev-recipe%3A%E0%B8%99%E0%B9%89%E0%B8%B3%E0%B8%8B%E0%B8%B8%E0%B8%9B-2",
      recipeId: "recipe:น้ำซุป",
      revisionNumber: 2,
      status: "draft",
      createdAt: "2026-08-12T12:01:00.000Z",
      reason: "ingredient-specification-replacement",
      parentRevisionId: ledger.records[0]!.revisionId,
      snapshot: structuredClone(ledger.records[1]!.snapshot),
    });
    expect(() => parseRecipeRevisionLedger(invalid)).toThrow("INVALID_RECIPE_REVISION_LEDGER");
  });

  test("appends missing baselines and drafts as one immutable batch while keeping existing baselines", () => {
    const allBaselines = materializeCurrentRevisionLedger(
      approvedDocument(),
      makeIngredientMasterSnapshot(),
      "f".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const existing = { ...allBaselines, records: [structuredClone(allBaselines.records[0]!)] };
    const existingBefore = JSON.stringify(existing);
    const draft: RecipeRevisionRecord = {
      revisionId: `rev-${encodeURIComponent(allBaselines.records[1]!.recipeId)}-2`,
      recipeId: allBaselines.records[1]!.recipeId,
      revisionNumber: 2,
      status: "draft",
      createdAt: "2026-08-12T12:05:00.000Z",
      reason: "ingredient-specification-replacement",
      parentRevisionId: allBaselines.records[1]!.revisionId,
      snapshot: structuredClone(allBaselines.records[1]!.snapshot),
    };

    const next = appendRecipeRevisionBatch(
      existing,
      allBaselines.records,
      [draft],
      "2026-08-12T12:05:00.000Z",
    );

    expect(next.records.map(({ revisionId }) => revisionId)).toEqual([
      allBaselines.records[0]!.revisionId,
      allBaselines.records[1]!.revisionId,
      draft.revisionId,
    ]);
    expect(JSON.stringify(existing)).toBe(existingBefore);
  });

  test("rejects publishing missing baselines without the requested draft batch", () => {
    const baselines = materializeCurrentRevisionLedger(
      approvedDocument(),
      makeIngredientMasterSnapshot(),
      "a".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const empty = { schemaVersion: "1.0.0" as const, generatedAt: "2026-08-12T12:00:00.000Z", records: [] };

    expect(() => appendRecipeRevisionBatch(
      empty,
      baselines.records,
      [],
      "2026-08-12T12:05:00.000Z",
    )).toThrow("EMPTY_REPLACEMENT_DRAFT_BATCH");
  });

  test.each(["approved", "superseded"] as const)(
    "rejects replacement input with %s status instead of draft",
    (status) => {
      const baselines = materializeCurrentRevisionLedger(
        approvedDocument(),
        makeIngredientMasterSnapshot(),
        "a".repeat(64),
        "2026-08-12T12:00:00.000Z",
      );
      const source = baselines.records[0]!;
      const replacement: RecipeRevisionRecord = {
        revisionId: `rev-${encodeURIComponent(source.recipeId)}-2`,
        recipeId: source.recipeId,
        revisionNumber: 2,
        status,
        createdAt: "2026-08-12T12:05:00.000Z",
        reason: "ingredient-specification-replacement",
        parentRevisionId: source.revisionId,
        snapshot: structuredClone(source.snapshot),
      };

      expect(() => appendRecipeRevisionBatch(
        baselines,
        baselines.records,
        [replacement],
        "2026-08-12T12:05:00.000Z",
      )).toThrow("INVALID_REPLACEMENT_DRAFT_TRANSITION");
    },
  );

  test("rejects a replacement draft whose parent revision is not approved", () => {
    const baselines = materializeCurrentRevisionLedger(
      approvedDocument(),
      makeIngredientMasterSnapshot(),
      "a".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const source = baselines.records[0]!;
    source.status = "draft";
    const replacement: RecipeRevisionRecord = {
      revisionId: `rev-${encodeURIComponent(source.recipeId)}-2`,
      recipeId: source.recipeId,
      revisionNumber: 2,
      status: "draft",
      createdAt: "2026-08-12T12:05:00.000Z",
      reason: "ingredient-specification-replacement",
      parentRevisionId: source.revisionId,
      snapshot: structuredClone(source.snapshot),
    };

    expect(() => appendRecipeRevisionBatch(
      baselines,
      baselines.records,
      [replacement],
      "2026-08-12T12:05:00.000Z",
    )).toThrow("INVALID_REPLACEMENT_DRAFT_TRANSITION");
  });
});
