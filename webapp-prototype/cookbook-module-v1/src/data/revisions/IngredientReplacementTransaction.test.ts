import { describe, expect, test, vi } from "vitest";
import type { CookbookV6Document, CookbookV6IngredientLine } from "../../domain/cookbookV6/types.ts";
import { materializeCurrentRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { IngredientMasterSnapshot } from "../../domain/ingredients/types.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { InMemoryRecipeRevisionStore } from "./InMemoryRecipeRevisionStore.ts";
import { HttpRecipeRevisionStore } from "./HttpRecipeRevisionStore.ts";
import type { RecipeRevisionStore } from "./RecipeRevisionStore.ts";
import { executeIngredientReplacement } from "./IngredientReplacementTransaction.ts";

const OLD_SPEC = "spec-oyster-sauce-standard";
const NEW_SPEC = "spec-oyster-gold-label";
const COOKBOOK_REVISION = "c".repeat(64);
const MASTER_REVISION = "m".repeat(64);
const CREATED_AT = "2026-08-12T12:15:00.000Z";

function directLine(lineId: string, unitText = "g"): CookbookV6IngredientLine {
  return {
    lineId,
    name: "ซอสหอยนางรม แม่ครัว",
    kind: "ingredient",
    amountText: "30",
    unitText,
    sourceDisplayText: `30 ${unitText}`,
    ingredientId: null,
    ingredientSpecificationId: OLD_SPEC,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: "",
    decisionStatus: "confirmed_by_owner",
    selectedSource: "owner_confirmation",
    active: true,
  };
}

function fixture(): { document: CookbookV6Document; master: IngredientMasterSnapshot } {
  const document = structuredClone(makeCookbookV6Document()) as CookbookV6Document;
  const first = document.recipes[0]!;
  first.recipeId = "RCP-101";
  first.name = "ข้าวหน้าเนื้อ";
  first.kind = "sellable_menu";
  first.reviewState = "confirmed_by_owner";
  first.ingredients = [directLine("sauce")];
  first.parentRecipeIds = [];
  const second = structuredClone(first);
  second.recipeId = "SRCP-014";
  second.name = "ซอสผัด";
  second.kind = "sub_recipe";
  second.ingredients = [directLine("sauce")];
  document.recipes = [first, second];

  const master = makeIngredientMasterSnapshot();
  master.specifications[0]!.label = "ซอสหอยนางรม แม่ครัว";
  master.unitConversions[0]!.toUnit = "g";
  master.specifications.push({
    specificationId: NEW_SPEC,
    ingredientId: "ing-oyster-sauce",
    label: "ซอสหอยนางรม ตราฉลากทอง",
    attributes: { brand: "ฉลากทอง" },
    status: "active",
    approvalState: "approved",
  });
  master.unitConversions.push({
    conversionId: "conversion-gold-bottle-gram",
    specificationId: NEW_SPEC,
    fromUnit: "bottle",
    toUnit: "g",
    factor: 700,
    sourceReference: "owner-measurement",
    approvalState: "approved",
  });
  return { document, master };
}

function stores(
  document: CookbookV6Document,
  master: IngredientMasterSnapshot,
  recipeRevisions: RecipeRevisionStore,
) {
  return {
    cookbook: { read: async () => ({ document: structuredClone(document), revision: COOKBOOK_REVISION }) },
    ingredientMaster: { read: async () => ({ snapshot: structuredClone(master), revision: MASTER_REVISION }) },
    recipeRevisions,
  };
}

describe("executeIngredientReplacement", () => {
  test("publishes no partial draft batch when the revision CAS is stale", async () => {
    const { document, master } = fixture();
    const initial = materializeCurrentRevisionLedger(document, master, COOKBOOK_REVISION, CREATED_AT);
    const revisionStore = new InMemoryRecipeRevisionStore(initial);
    const before = await revisionStore.read();

    await expect(executeIngredientReplacement({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      selectedRecipeIds: ["RCP-101", "SRCP-014"],
      cookbookBaseSha256: COOKBOOK_REVISION,
      ingredientMasterRevision: MASTER_REVISION,
      revisionLedgerRevision: "stale",
      createdAt: CREATED_AT,
    }, stores(document, master, revisionStore))).rejects.toThrow("STALE_REPLACEMENT_TRANSACTION");

    expect(await revisionStore.read()).toEqual(before);
  });

  test("publishes the selected draft batch in one CAS and leaves unselected recipes untouched", async () => {
    const { document, master } = fixture();
    const revisionStore = new InMemoryRecipeRevisionStore();

    const receipt = await executeIngredientReplacement({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      selectedRecipeIds: ["RCP-101"],
      cookbookBaseSha256: COOKBOOK_REVISION,
      ingredientMasterRevision: MASTER_REVISION,
      revisionLedgerRevision: null,
      createdAt: CREATED_AT,
    }, stores(document, master, revisionStore));

    expect(receipt).toEqual({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      createdRevisionIds: ["rev-RCP-101-2"],
      untouchedRecipeIds: ["SRCP-014"],
      ledgerRevision: "rev-1",
    });
    const stored = await revisionStore.read();
    expect(stored?.ledger.records.filter(({ reason }) => reason === "ingredient-specification-replacement"))
      .toEqual([expect.objectContaining({ recipeId: "RCP-101", status: "draft" })]);
    expect(document.recipes[0]!.ingredients[0]!.ingredientSpecificationId).toBe(OLD_SPEC);
    expect(master.specifications.find(({ specificationId }) => specificationId === NEW_SPEC)?.label)
      .toBe("ซอสหอยนางรม ตราฉลากทอง");
  });

  test("creates a replacement draft from an approved historical revision after the old specification becomes inactive", async () => {
    const { document, master } = fixture();
    const historicalLedger = materializeCurrentRevisionLedger(
      document,
      master,
      COOKBOOK_REVISION,
      "2026-08-11T09:00:00.000Z",
    );
    master.specifications.find(({ specificationId }) => specificationId === OLD_SPEC)!.status = "inactive";
    const revisionStore = new InMemoryRecipeRevisionStore(historicalLedger);
    const before = await revisionStore.read();
    expect(before).not.toBeNull();

    const receipt = await executeIngredientReplacement({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      selectedRecipeIds: ["RCP-101"],
      cookbookBaseSha256: COOKBOOK_REVISION,
      ingredientMasterRevision: MASTER_REVISION,
      revisionLedgerRevision: before!.revision,
      createdAt: CREATED_AT,
    }, stores(document, master, revisionStore));

    expect(receipt.createdRevisionIds).toEqual(["rev-RCP-101-2"]);
    const stored = await revisionStore.read();
    const source = historicalLedger.records.find(({ recipeId }) => recipeId === "RCP-101")!;
    const draft = stored?.ledger.records.find(({ revisionId }) => revisionId === "rev-RCP-101-2");
    expect(stored?.ledger.records.find(({ revisionId }) => revisionId === source.revisionId))
      .toEqual(source);
    expect(draft?.snapshot).toEqual({
      ...source.snapshot,
      ingredients: source.snapshot.ingredients.map((line) => line.lineId === "sauce" ? {
        ...line,
        name: "ซอสหอยนางรม ตราฉลากทอง",
        ingredientId: null,
        ingredientSpecificationId: NEW_SPEC,
        componentRecipeId: null,
      } : line),
    });
  });

  test("fails closed when Cookbook or Ingredient Master changed after the impact screen loaded", async () => {
    const { document, master } = fixture();
    const revisionStore = new InMemoryRecipeRevisionStore();
    const transactionStores = stores(document, master, revisionStore);

    await expect(executeIngredientReplacement({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      selectedRecipeIds: ["RCP-101"],
      cookbookBaseSha256: "x".repeat(64),
      ingredientMasterRevision: MASTER_REVISION,
      revisionLedgerRevision: null,
      createdAt: CREATED_AT,
    }, transactionStores)).rejects.toThrow("STALE_REPLACEMENT_TRANSACTION");

    await expect(executeIngredientReplacement({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      selectedRecipeIds: ["RCP-101"],
      cookbookBaseSha256: COOKBOOK_REVISION,
      ingredientMasterRevision: "x".repeat(64),
      revisionLedgerRevision: null,
      createdAt: CREATED_AT,
    }, transactionStores)).rejects.toThrow("STALE_REPLACEMENT_TRANSACTION");
    expect(await revisionStore.read()).toBeNull();
  });

  test("normalizes a typed HTTP 409 ledger conflict to the transaction stale contract", async () => {
    const { document, master } = fixture();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ledger: { schemaVersion: "1.0.0", generatedAt: "1970-01-01T00:00:00.000Z", records: [] },
        revision: null,
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        code: "STALE_RECIPE_REVISION_LEDGER",
      }), { status: 409 }));
    const revisionStore = new HttpRecipeRevisionStore(fetcher);

    await expect(executeIngredientReplacement({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      selectedRecipeIds: ["RCP-101"],
      cookbookBaseSha256: COOKBOOK_REVISION,
      ingredientMasterRevision: MASTER_REVISION,
      revisionLedgerRevision: null,
      createdAt: CREATED_AT,
    }, stores(document, master, revisionStore))).rejects.toThrow("STALE_REPLACEMENT_TRANSACTION");

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({ method: "PUT" });
  });

  test("requires explicit reconciliation before appending a second V6 baseline for a changed Cookbook SHA", async () => {
    const { document, master } = fixture();
    const historicalLedger = materializeCurrentRevisionLedger(
      document,
      master,
      COOKBOOK_REVISION,
      "2026-08-11T09:00:00.000Z",
    );
    const revisionStore = new InMemoryRecipeRevisionStore(historicalLedger);
    const before = await revisionStore.read();
    const changedDocument = structuredClone(document);
    changedDocument.recipes[0]!.operationalNotes.push("changed after baseline publication");
    const changedCookbookRevision = "d".repeat(64);

    await expect(executeIngredientReplacement({
      oldSpecificationId: OLD_SPEC,
      newSpecificationId: NEW_SPEC,
      selectedRecipeIds: ["RCP-101"],
      cookbookBaseSha256: changedCookbookRevision,
      ingredientMasterRevision: MASTER_REVISION,
      revisionLedgerRevision: before!.revision,
      createdAt: CREATED_AT,
    }, {
      cookbook: { read: async () => ({ document: changedDocument, revision: changedCookbookRevision }) },
      ingredientMaster: { read: async () => ({ snapshot: master, revision: MASTER_REVISION }) },
      recipeRevisions: revisionStore,
    })).rejects.toMatchObject({ code: "RECIPE_REVISION_RECONCILIATION_REQUIRED" });

    expect(await revisionStore.read()).toEqual(before);
  });
});
