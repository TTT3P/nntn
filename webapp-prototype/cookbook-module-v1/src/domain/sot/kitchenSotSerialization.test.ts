import { describe, expect, test } from "vitest";
import fixture from "../../data/fixtures/first-set.json";
import { InMemoryKitchenSotDocumentStore } from "../../test/InMemoryKitchenSotDocumentStore.ts";
import { parseKitchenSotDocument } from "./kitchenSotDocument.ts";
import { applyKitchenSotEdit } from "./kitchenSotEdits.ts";
import { serializeKitchenSotDocument, sha256Hex } from "./kitchenSotSerialization.ts";

describe("Kitchen SOT deterministic persistence", () => {
  test("serializes the exact canonical JSON bytes and hashes those bytes", async () => {
    const document = parseKitchenSotDocument(fixture);
    const expected = new TextEncoder().encode(`${JSON.stringify(document, null, 2)}\n`);

    const bytes = serializeKitchenSotDocument(document);

    expect(bytes).toEqual(expected);
    expect(await sha256Hex(bytes)).toMatch(/^[0-9a-f]{64}$/u);
    expect(await sha256Hex(bytes)).toBe(await sha256Hex(expected));
  });

  test("keeps optional item edit permutations byte-identical", () => {
    const base = parseKitchenSotDocument(fixture);
    const recipe = base.recipes[0]!;
    const lineKey = recipe.items[0]!.line_key;
    const servingFirst = applyKitchenSotEdit(applyKitchenSotEdit(base, {
      kind: "item-serving-note",
      recipeId: recipe.recipe_id,
      lineKey,
      value: "เสิร์ฟ 1 ถ้วย",
    }), {
      kind: "item-cost-basis",
      recipeId: recipe.recipe_id,
      lineKey,
      value: "ต้นทุน 50 กรัม",
    });
    const costFirst = applyKitchenSotEdit(applyKitchenSotEdit(base, {
      kind: "item-cost-basis",
      recipeId: recipe.recipe_id,
      lineKey,
      value: "ต้นทุน 50 กรัม",
    }), {
      kind: "item-serving-note",
      recipeId: recipe.recipe_id,
      lineKey,
      value: "เสิร์ฟ 1 ถ้วย",
    });

    expect(serializeKitchenSotDocument(servingFirst)).toEqual(serializeKitchenSotDocument(costFirst));
  });

  test("allows only one compare-and-swap write from the same base", async () => {
    const sourceBytes = serializeKitchenSotDocument(parseKitchenSotDocument(fixture));
    const sourceSha256 = await sha256Hex(sourceBytes);
    const store = new InMemoryKitchenSotDocumentStore({ bytes: sourceBytes, sha256: sourceSha256 });
    const firstBytes = new TextEncoder().encode("first\n");
    const secondBytes = new TextEncoder().encode("second\n");

    const first = await store.compareAndSwapDraft({
      expectedBaseSha256: sourceSha256,
      nextBytes: firstBytes,
      nextSha256: await sha256Hex(firstBytes),
    });
    const second = await store.compareAndSwapDraft({
      expectedBaseSha256: sourceSha256,
      nextBytes: secondBytes,
      nextSha256: await sha256Hex(secondBytes),
    });

    expect(first.kind).toBe("saved");
    expect(second).toEqual({ kind: "stale" });
    expect(await store.readCurrentDraft()).toEqual(first.kind === "saved" ? first.stored : null);
  });

  test("does not expose a frozen-source write operation", () => {
    const storePrototype = InMemoryKitchenSotDocumentStore.prototype as unknown as Record<string, unknown>;
    expect(storePrototype.writeFrozenSource).toBeUndefined();
  });
});
