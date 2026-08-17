import { describe, expect, test } from "vitest";
import { serializeIngredientMaster } from "../../domain/ingredients/ingredientMigrationReport.ts";
import { parseCookbookV6 } from "../../domain/cookbookV6/parseCookbookV6.ts";
import {
  type RecipeRevisionLedger,
} from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { ManagedCurrentDocumentStore } from "../VercelBlobCurrentDocumentStore.ts";
import {
  ManagedCurrentGateway,
  ManagedCurrentGatewayError,
  serializeCookbookV6,
} from "../ManagedCurrentGateway.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { sha256Hex } from "../../domain/sot/kitchenSotSerialization.ts";

const V5_PATH = "Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json";

class InMemoryCurrentStore implements ManagedCurrentDocumentStore {
  private bytes: Uint8Array | null;

  constructor(bytes: Uint8Array | null) {
    this.bytes = bytes === null ? null : new Uint8Array(bytes);
  }

  async read() {
    if (this.bytes === null) return null;
    return { bytes: new Uint8Array(this.bytes), revision: await sha256Hex(this.bytes) };
  }

  async compareAndSwap(command: {
    expectedRevision: string | null;
    nextBytes: Uint8Array;
    nextRevision: string;
  }) {
    const currentRevision = this.bytes === null ? null : await sha256Hex(this.bytes);
    if (currentRevision !== command.expectedRevision) return { kind: "stale" as const };
    this.bytes = new Uint8Array(command.nextBytes);
    return {
      kind: "saved" as const,
      stored: { bytes: new Uint8Array(this.bytes), revision: command.nextRevision },
    };
  }
}

async function fixtureGateway(options?: { missingCookbook?: boolean; missingIngredient?: boolean }) {
  const cookbook = parseCookbookV6(makeCookbookV6Document());
  const expectedLineage = cookbook.derivedFrom;
  const cookbookBytes = serializeCookbookV6(cookbook);
  const ingredientBytes = new TextEncoder().encode(serializeIngredientMaster(makeIngredientMasterSnapshot()));
  const emptyLedger: RecipeRevisionLedger = {
    schemaVersion: "1.0.0",
    generatedAt: "1970-01-01T00:00:00.000Z",
    records: [],
  };
  const stores = {
    cookbook: new InMemoryCurrentStore(options?.missingCookbook ? null : cookbookBytes),
    ingredientMaster: new InMemoryCurrentStore(options?.missingIngredient ? null : ingredientBytes),
    recipeRevisions: new InMemoryCurrentStore(null),
  };
  return {
    cookbook,
    emptyLedger,
    stores,
    gateway: new ManagedCurrentGateway({ stores, expectedLineage }),
  };
}

describe("ManagedCurrentGateway", () => {
  test("reads canonical current V6 and Ingredient Master and treats a missing ledger as empty", async () => {
    const { cookbook, emptyLedger, gateway } = await fixtureGateway();

    await expect(gateway.readCookbook()).resolves.toMatchObject({
      document: cookbook,
      origin: "v6-draft",
      path: "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json",
    });
    await expect(gateway.readIngredientMaster()).resolves.toMatchObject({
      snapshot: makeIngredientMasterSnapshot(),
    });
    await expect(gateway.readRecipeRevisions()).resolves.toEqual({
      ledger: emptyLedger,
      revision: null,
    });
  });

  test("fails closed when a required current document is missing", async () => {
    const cookbookMissing = await fixtureGateway({ missingCookbook: true });
    const ingredientMissing = await fixtureGateway({ missingIngredient: true });

    await expect(cookbookMissing.gateway.readCookbook()).rejects.toSatisfy(
      (error: unknown) => expectCode(error, "COOKBOOK_NOT_FOUND"),
    );
    await expect(ingredientMissing.gateway.readIngredientMaster()).rejects.toSatisfy(
      (error: unknown) => expectCode(error, "INGREDIENT_MASTER_NOT_FOUND"),
    );
  });

  test("saves canonical V6 only with matching header/body/current revision and accepted lineage", async () => {
    const { cookbook, gateway } = await fixtureGateway();
    const loaded = await gateway.readCookbook();
    const next = structuredClone(cookbook);
    next.generatedAt = "2026-08-14T04:00:00.000Z";

    const saved = await gateway.saveCookbook({
      ifMatchRevision: loaded.base_sha256,
      bodyBaseRevision: loaded.base_sha256,
      document: next,
    });

    expect(saved.document).toEqual(next);
    expect(saved.sha256).toBe(await sha256Hex(serializeCookbookV6(next)));
    await expect(gateway.saveCookbook({
      ifMatchRevision: loaded.base_sha256,
      bodyBaseRevision: loaded.base_sha256,
      document: next,
    })).rejects.toSatisfy((error: unknown) => expectCode(error, "STALE_DRAFT"));

    const wrongLineage = structuredClone(next);
    wrongLineage.derivedFrom = { ...wrongLineage.derivedFrom, v5Path: V5_PATH.replace("v5-draft", "wrong") };
    await expect(gateway.saveCookbook({
      ifMatchRevision: saved.sha256,
      bodyBaseRevision: saved.sha256,
      document: wrongLineage,
    })).rejects.toSatisfy((error: unknown) => expectCode(error, "INVALID_COOKBOOK_DOCUMENT"));
  });

  test("appends revision records with null-first CAS and rejects stale or destructive transitions", async () => {
    const { cookbook, gateway } = await fixtureGateway();
    const recipe = cookbook.recipes[0]!;
    const first: RecipeRevisionLedger = {
      schemaVersion: "1.0.0",
      generatedAt: "2026-08-14T04:05:00.000Z",
      records: [{
        revisionId: `current:${"a".repeat(64)}:${encodeURIComponent(recipe.recipeId)}`,
        recipeId: recipe.recipeId,
        revisionNumber: 1,
        status: "draft",
        createdAt: "2026-08-14T04:05:00.000Z",
        reason: "current-v6-baseline",
        parentRevisionId: null,
        snapshot: recipe,
      }],
    };

    const saved = await gateway.saveRecipeRevisions({
      ifMatchRevision: null,
      bodyExpectedRevision: null,
      ledger: first,
    });
    expect(saved.revision).toMatch(/^[a-f0-9]{64}$/u);
    await expect(gateway.saveRecipeRevisions({
      ifMatchRevision: null,
      bodyExpectedRevision: null,
      ledger: first,
    })).rejects.toSatisfy((error: unknown) => expectCode(error, "STALE_RECIPE_REVISION_LEDGER"));
    await expect(gateway.saveRecipeRevisions({
      ifMatchRevision: saved.revision,
      bodyExpectedRevision: saved.revision,
      ledger: { ...first, generatedAt: "2026-08-14T04:06:00.000Z", records: [] },
    })).rejects.toSatisfy((error: unknown) => expectCode(error, "INVALID_RECIPE_REVISION_LEDGER_TRANSITION"));
  });
});

function expectCode(error: unknown, code: ManagedCurrentGatewayError["code"]): boolean {
  expect(error).toBeInstanceOf(ManagedCurrentGatewayError);
  expect((error as ManagedCurrentGatewayError).code).toBe(code);
  return true;
}
