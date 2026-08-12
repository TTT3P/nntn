import { parseCookbookV6 } from "../cookbookV6/parseCookbookV6.ts";
import { evaluateRecipeApproval } from "../cookbookV6/recipeApproval.ts";
import type {
  CookbookV6Document,
  CookbookV6Recipe,
} from "../cookbookV6/types.ts";
import type { IngredientMasterSnapshot } from "./types.ts";

export interface RecipeRevisionRecord {
  revisionId: string;
  recipeId: string;
  revisionNumber: number;
  status: "approved" | "draft" | "superseded";
  createdAt: string;
  reason: "current-v6-baseline" | "ingredient-specification-replacement";
  parentRevisionId: string | null;
  snapshot: CookbookV6Recipe;
}

export interface RecipeRevisionLedger {
  schemaVersion: "1.0.0";
  generatedAt: string;
  records: RecipeRevisionRecord[];
}

export function isConfirmedRecipeReviewState(reviewState: string): boolean {
  return reviewState === "confirmed" || reviewState === "confirmed_by_owner";
}

function invalid(message = "INVALID_RECIPE_REVISION_LEDGER"): never {
  throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" && value.length > 0 ? value : invalid();
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function recipePlaceholder(recipeId: string): CookbookV6Recipe {
  return {
    recipeId,
    code: null,
    name: recipeId,
    kind: "prepared_recipe",
    category: "",
    active: false,
    reviewState: "",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients: [],
    methodSteps: [],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  };
}

function parseRecipeSnapshot(value: unknown): CookbookV6Recipe {
  if (!isRecord(value)) invalid();
  const recipeId = text(value.recipeId);
  const referenceIds = new Set<string>();
  if (Array.isArray(value.ingredients)) {
    for (const line of value.ingredients) {
      if (isRecord(line) && typeof line.componentRecipeId === "string") {
        referenceIds.add(line.componentRecipeId);
      }
    }
  }
  if (Array.isArray(value.parentRecipeIds)) {
    for (const parentRecipeId of value.parentRecipeIds) {
      if (typeof parentRecipeId === "string") referenceIds.add(parentRecipeId);
    }
  }
  referenceIds.delete(recipeId);

  try {
    const document = parseCookbookV6({
      schemaVersion: "6.0.0",
      generatedAt: "1970-01-01T00:00:00.000Z",
      derivedFrom: {
        v5Path: "recipe-revision-ledger",
        v5Sha256: "0".repeat(64),
        catalogSha256: "0".repeat(64),
      },
      recipes: [value, ...[...referenceIds].map(recipePlaceholder)],
    });
    return document.recipes[0]!;
  } catch {
    return invalid();
  }
}

function parseRevisionRecord(value: unknown): RecipeRevisionRecord {
  if (!isRecord(value)) invalid();
  const revisionId = text(value.revisionId);
  const recipeId = text(value.recipeId);
  const revisionNumber = value.revisionNumber;
  if (typeof revisionNumber !== "number" || !Number.isSafeInteger(revisionNumber) || revisionNumber < 1) invalid();
  const status = value.status;
  if (status !== "approved" && status !== "draft" && status !== "superseded") invalid();
  const reason = value.reason;
  if (reason !== "current-v6-baseline" && reason !== "ingredient-specification-replacement") invalid();
  const parentRevisionId = value.parentRevisionId === null ? null : text(value.parentRevisionId);
  const snapshot = parseRecipeSnapshot(value.snapshot);
  if (snapshot.recipeId !== recipeId) invalid();

  if (reason === "current-v6-baseline") {
    if (
      revisionNumber !== 1 ||
      parentRevisionId !== null ||
      !new RegExp(`^current:[0-9a-f]{64}:${escapeRegExp(encodeURIComponent(recipeId))}$`, "u")
        .test(revisionId)
    ) invalid();
  } else if (parentRevisionId === null || revisionNumber < 2) {
    invalid();
  }

  return {
    revisionId,
    recipeId,
    revisionNumber,
    status,
    createdAt: text(value.createdAt),
    reason,
    parentRevisionId,
    snapshot,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

export function parseRecipeRevisionLedger(value: unknown): RecipeRevisionLedger {
  if (!isRecord(value) || value.schemaVersion !== "1.0.0" || !Array.isArray(value.records)) invalid();
  const records = value.records.map(parseRevisionRecord);
  const byId = new Map<string, RecipeRevisionRecord>();
  const recipeNumbers = new Set<string>();
  for (const record of records) {
    if (byId.has(record.revisionId)) invalid();
    byId.set(record.revisionId, record);
    const numberKey = JSON.stringify([record.recipeId, record.revisionNumber]);
    if (recipeNumbers.has(numberKey)) invalid();
    recipeNumbers.add(numberKey);
  }
  for (const record of records) {
    if (record.parentRevisionId === null) continue;
    const parent = byId.get(record.parentRevisionId);
    if (
      parent === undefined ||
      parent.recipeId !== record.recipeId ||
      parent.revisionNumber >= record.revisionNumber
    ) invalid();
  }
  return {
    schemaVersion: "1.0.0",
    generatedAt: text(value.generatedAt),
    records,
  };
}

export function serializeRecipeRevisionLedger(value: unknown): string {
  return `${JSON.stringify(parseRecipeRevisionLedger(value), null, 2)}\n`;
}

export function materializeCurrentRevisionLedger(
  document: CookbookV6Document,
  ingredientMaster: IngredientMasterSnapshot,
  cookbookBaseSha256: string,
  createdAt: string,
): RecipeRevisionLedger {
  if (!/^[0-9a-f]{64}$/u.test(cookbookBaseSha256) || createdAt.length === 0) invalid();
  const records = document.recipes.map((recipe): RecipeRevisionRecord => ({
    revisionId: `current:${cookbookBaseSha256}:${encodeURIComponent(recipe.recipeId)}`,
    recipeId: recipe.recipeId,
    revisionNumber: 1,
    status: isConfirmedRecipeReviewState(recipe.reviewState) &&
        evaluateRecipeApproval(recipe, ingredientMaster).approvable
      ? "approved"
      : "draft",
    createdAt,
    reason: "current-v6-baseline",
    parentRevisionId: null,
    snapshot: structuredClone(recipe),
  }));
  return parseRecipeRevisionLedger({ schemaVersion: "1.0.0", generatedAt: createdAt, records });
}

export function appendRecipeRevisionBatch(
  ledger: RecipeRevisionLedger,
  baselineRecords: readonly RecipeRevisionRecord[],
  draftRecords: readonly RecipeRevisionRecord[],
  generatedAt: string,
): RecipeRevisionLedger {
  if (draftRecords.length === 0) invalid("EMPTY_REPLACEMENT_DRAFT_BATCH");
  const current = parseRecipeRevisionLedger(ledger);
  const records = structuredClone(current.records);
  const existingById = new Map(records.map((record) => [record.revisionId, record]));

  const sortedBaselines = [...baselineRecords].sort((left, right) =>
    compareText(left.recipeId, right.recipeId) || compareText(left.revisionId, right.revisionId));
  for (const supplied of sortedBaselines) {
    const baseline = parseRevisionRecord(supplied);
    if (baseline.reason !== "current-v6-baseline") invalid();
    const existing = existingById.get(baseline.revisionId);
    if (existing !== undefined) {
      if (JSON.stringify(existing) !== JSON.stringify(baseline)) invalid();
      continue;
    }
    records.push(baseline);
    existingById.set(baseline.revisionId, baseline);
  }
  const sortedDrafts = [...draftRecords].sort((left, right) =>
    compareText(left.recipeId, right.recipeId) ||
    left.revisionNumber - right.revisionNumber ||
    compareText(left.revisionId, right.revisionId));
  for (const supplied of sortedDrafts) {
    const draft = parseRevisionRecord(supplied);
    const parent = draft.parentRevisionId === null ? undefined : existingById.get(draft.parentRevisionId);
    if (
      draft.reason !== "ingredient-specification-replacement" ||
      draft.status !== "draft" ||
      existingById.has(draft.revisionId) ||
      parent === undefined ||
      parent.recipeId !== draft.recipeId ||
      parent.status !== "approved"
    ) invalid("INVALID_REPLACEMENT_DRAFT_TRANSITION");
    records.push(draft);
    existingById.set(draft.revisionId, draft);
  }

  return parseRecipeRevisionLedger({
    schemaVersion: "1.0.0",
    generatedAt,
    records,
  });
}
