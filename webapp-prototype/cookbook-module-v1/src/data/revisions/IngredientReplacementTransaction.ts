import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import {
  analyzeIngredientReplacement,
  createReplacementDrafts,
  materializeHistoricalReplacementRevisionLedger,
} from "../../domain/ingredients/ingredientReplacement.ts";
import {
  appendRecipeRevisionBatch,
  parseRecipeRevisionLedger,
  type RecipeRevisionLedger,
} from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { IngredientMasterSnapshot } from "../../domain/ingredients/types.ts";
import type { RecipeRevisionStore } from "./RecipeRevisionStore.ts";
import { isStaleRecipeRevisionError } from "./HttpRecipeRevisionStore.ts";

export interface IngredientReplacementTransactionStores {
  cookbook: { read(): Promise<{ document: CookbookV6Document; revision: string }> };
  ingredientMaster: { read(): Promise<{ snapshot: IngredientMasterSnapshot; revision: string }> };
  recipeRevisions: RecipeRevisionStore;
}

export interface IngredientReplacementTransactionInput {
  oldSpecificationId: string;
  newSpecificationId: string;
  selectedRecipeIds: readonly string[];
  cookbookBaseSha256: string;
  ingredientMasterRevision: string;
  revisionLedgerRevision: string | null;
  createdAt: string;
}

export interface ReplacementReceipt {
  oldSpecificationId: string;
  newSpecificationId: string;
  createdRevisionIds: string[];
  untouchedRecipeIds: string[];
  ledgerRevision: string;
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function stale(): never {
  throw new Error("STALE_REPLACEMENT_TRANSACTION");
}

export class RecipeRevisionReconciliationRequiredError extends Error {
  readonly code = "RECIPE_REVISION_RECONCILIATION_REQUIRED";

  constructor() {
    super("RECIPE_REVISION_RECONCILIATION_REQUIRED");
    this.name = "RecipeRevisionReconciliationRequiredError";
  }
}

function requireBaselineCompatibility(
  persisted: RecipeRevisionLedger,
  baseline: RecipeRevisionLedger,
): void {
  const nextBaselineByRecipe = new Map(
    baseline.records
      .filter(({ reason }) => reason === "current-v6-baseline")
      .map((record) => [record.recipeId, record]),
  );
  for (const existing of persisted.records) {
    if (existing.reason !== "current-v6-baseline") continue;
    const next = nextBaselineByRecipe.get(existing.recipeId);
    if (next === undefined || next.revisionId !== existing.revisionId) {
      throw new RecipeRevisionReconciliationRequiredError();
    }
  }
}

export async function executeIngredientReplacement(
  input: IngredientReplacementTransactionInput,
  stores: IngredientReplacementTransactionStores,
): Promise<ReplacementReceipt> {
  const [cookbook, ingredientMaster, storedLedger] = await Promise.all([
    stores.cookbook.read(),
    stores.ingredientMaster.read(),
    stores.recipeRevisions.read(),
  ]);
  const currentLedgerRevision = storedLedger?.revision ?? null;
  if (
    cookbook.revision !== input.cookbookBaseSha256 ||
    ingredientMaster.revision !== input.ingredientMasterRevision ||
    currentLedgerRevision !== input.revisionLedgerRevision
  ) stale();

  const impact = analyzeIngredientReplacement(
    cookbook.document,
    ingredientMaster.snapshot,
    input.oldSpecificationId,
    input.newSpecificationId,
  );
  const selected = new Set(input.selectedRecipeIds);
  if (selected.size === 0 || selected.size !== input.selectedRecipeIds.length) {
    throw new Error("INVALID_REPLACEMENT_SELECTION");
  }
  if (impact.lines.some(({ recipeId, compatibility }) =>
    selected.has(recipeId) && compatibility === "missing-conversion-evidence")) {
    throw new Error("REPLACEMENT_CONVERSION_EVIDENCE_REQUIRED");
  }

  const baseline = materializeHistoricalReplacementRevisionLedger(
    cookbook.document,
    ingredientMaster.snapshot,
    input.oldSpecificationId,
    cookbook.revision,
    input.createdAt,
  );
  const persisted = storedLedger?.ledger ?? baseline;
  if (storedLedger !== null) requireBaselineCompatibility(persisted, baseline);
  const existingIds = new Set(persisted.records.map(({ revisionId }) => revisionId));
  const missingBaselines = baseline.records.filter(({ revisionId }) => !existingIds.has(revisionId));
  const draftSource = parseRecipeRevisionLedger({
    ...persisted,
    records: [...persisted.records, ...missingBaselines],
  });
  const drafts = createReplacementDrafts(
    draftSource,
    impact,
    input.selectedRecipeIds,
    input.createdAt,
  );
  const nextLedger = appendRecipeRevisionBatch(
    persisted,
    missingBaselines,
    drafts,
    input.createdAt,
  );

  let saved: { revision: string };
  try {
    saved = await stores.recipeRevisions.compareAndSwap({
      expectedRevision: input.revisionLedgerRevision,
      nextLedger,
    });
  } catch (error) {
    if (isStaleRecipeRevisionError(error)) stale();
    throw error;
  }

  const impactedRecipeIds = [...new Set(impact.lines.map(({ recipeId }) => recipeId))].sort(compareText);
  return {
    oldSpecificationId: input.oldSpecificationId,
    newSpecificationId: input.newSpecificationId,
    createdRevisionIds: drafts.map(({ revisionId }) => revisionId),
    untouchedRecipeIds: impactedRecipeIds.filter((recipeId) => !selected.has(recipeId)),
    ledgerRevision: saved.revision,
  };
}
