import { findSelectableSpecification } from "./ingredientSpecificationCatalog.ts";
import type { IngredientMasterSnapshot, UnitConversionEvidence } from "./types.ts";
import { evaluateRecipeApproval } from "../cookbookV6/recipeApproval.ts";
import type { CookbookV6Document, CookbookV6Recipe } from "../cookbookV6/types.ts";
import {
  isConfirmedRecipeReviewState,
  materializeCurrentRevisionLedger,
  parseRecipeRevisionLedger,
  type RecipeRevisionLedger,
  type RecipeRevisionRecord,
} from "./recipeRevisionLedger.ts";

export interface IngredientReplacementImpactLine {
  recipeId: string;
  recipeName: string;
  recipeKind: CookbookV6Recipe["kind"];
  lineId: string;
  amountText: string;
  unitText: string;
  oldSpecificationId: string;
  newSpecificationId: string;
  compatibility: "same-unit" | "conversion-evidence-present" | "missing-conversion-evidence";
}

export interface IngredientReplacementImpact {
  oldSpecificationId: string;
  newSpecificationId: string;
  newSpecificationLabel: string;
  lines: IngredientReplacementImpactLine[];
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function approvedConversions(
  master: IngredientMasterSnapshot,
  specificationId: string,
): UnitConversionEvidence[] {
  return master.unitConversions.filter((conversion) =>
    conversion.specificationId === specificationId &&
    conversion.approvalState === "approved" &&
    conversion.factor > 0 &&
    conversion.sourceReference.trim().length > 0);
}

function involvesUnit(conversion: UnitConversionEvidence, unit: string): boolean {
  return conversion.fromUnit === unit || conversion.toUnit === unit;
}

function compatibility(
  master: IngredientMasterSnapshot,
  oldSpecificationId: string,
  newSpecificationId: string,
  unitText: string,
): IngredientReplacementImpactLine["compatibility"] {
  const oldConversions = approvedConversions(master, oldSpecificationId);
  const newConversions = approvedConversions(master, newSpecificationId);
  if (newConversions.some((candidate) =>
    involvesUnit(candidate, unitText) && oldConversions.some((current) =>
      current.fromUnit === candidate.fromUnit &&
      current.toUnit === candidate.toUnit &&
      current.factor === candidate.factor))) {
    return "same-unit";
  }
  if (newConversions.some((conversion) => involvesUnit(conversion, unitText))) {
    return "conversion-evidence-present";
  }
  return "missing-conversion-evidence";
}

function isHistoricalOldSpecificationLine(
  line: CookbookV6Recipe["ingredients"][number],
  oldSpecificationId: string,
): boolean {
  return line.active &&
    line.kind === "ingredient" &&
    line.componentRecipeId === null &&
    line.ingredientSpecificationId === oldSpecificationId;
}

function evaluateHistoricalReplacementApproval(
  recipe: CookbookV6Recipe,
  master: IngredientMasterSnapshot,
  oldSpecificationId: string,
): boolean {
  const oldSpecification = master.specifications.find(({ specificationId }) =>
    specificationId === oldSpecificationId);
  if (oldSpecification === undefined) throw new Error("OLD_INGREDIENT_SPECIFICATION_NOT_FOUND");
  const historicalLines = recipe.ingredients.filter((line) =>
    isHistoricalOldSpecificationLine(line, oldSpecificationId));
  if (historicalLines.length > 0 && oldSpecification.approvalState !== "approved") return false;

  const approvalCandidate = structuredClone(recipe);
  for (const line of approvalCandidate.ingredients) {
    if (isHistoricalOldSpecificationLine(line, oldSpecificationId)) line.active = false;
  }
  return evaluateRecipeApproval(approvalCandidate, master).approvable;
}

export function materializeHistoricalReplacementRevisionLedger(
  document: CookbookV6Document,
  master: IngredientMasterSnapshot,
  oldSpecificationId: string,
  cookbookBaseSha256: string,
  createdAt: string,
): RecipeRevisionLedger {
  const evaluationDocument = structuredClone(document);
  for (const recipe of evaluationDocument.recipes) {
    for (const line of recipe.ingredients) {
      if (isHistoricalOldSpecificationLine(line, oldSpecificationId)) line.active = false;
    }
  }
  const ledger = materializeCurrentRevisionLedger(
    evaluationDocument,
    master,
    cookbookBaseSha256,
    createdAt,
  );
  const originals = new Map(document.recipes.map((recipe) => [recipe.recipeId, recipe]));
  for (const record of ledger.records) {
    const original = originals.get(record.recipeId);
    if (original === undefined) throw new Error("RECIPE_REVISION_BASELINE_MISMATCH");
    record.snapshot = structuredClone(original);
    record.status = isConfirmedRecipeReviewState(original.reviewState) &&
        evaluateHistoricalReplacementApproval(original, master, oldSpecificationId)
      ? "approved"
      : "draft";
  }
  return parseRecipeRevisionLedger(ledger);
}

export function analyzeIngredientReplacement(
  document: CookbookV6Document,
  master: IngredientMasterSnapshot,
  oldSpecificationId: string,
  newSpecificationId: string,
): IngredientReplacementImpact {
  if (oldSpecificationId === newSpecificationId) throw new Error("REPLACEMENT_SPECIFICATIONS_MUST_DIFFER");
  const newSpecification = findSelectableSpecification(master, newSpecificationId);
  if (newSpecification === null) throw new Error("NEW_INGREDIENT_SPECIFICATION_NOT_SELECTABLE");

  const lines = document.recipes.flatMap((recipe): IngredientReplacementImpactLine[] => {
    if (
      !recipe.active ||
      !isConfirmedRecipeReviewState(recipe.reviewState) ||
      !evaluateHistoricalReplacementApproval(recipe, master, oldSpecificationId)
    ) return [];
    return recipe.ingredients.flatMap((line): IngredientReplacementImpactLine[] => {
      if (
        !line.active ||
        line.kind !== "ingredient" ||
        line.componentRecipeId !== null ||
        line.ingredientSpecificationId !== oldSpecificationId
      ) return [];
      return [{
        recipeId: recipe.recipeId,
        recipeName: recipe.name,
        recipeKind: recipe.kind,
        lineId: line.lineId,
        amountText: line.amountText,
        unitText: line.unitText,
        oldSpecificationId,
        newSpecificationId,
        compatibility: compatibility(master, oldSpecificationId, newSpecificationId, line.unitText),
      }];
    });
  });
  lines.sort((left, right) =>
    compareText(left.recipeName, right.recipeName) ||
    compareText(left.recipeId, right.recipeId) ||
    compareText(left.lineId, right.lineId));
  return {
    oldSpecificationId,
    newSpecificationId,
    newSpecificationLabel: newSpecification.label,
    lines,
  };
}

export function createReplacementDrafts(
  ledger: RecipeRevisionLedger,
  impact: IngredientReplacementImpact,
  selectedRecipeIds: readonly string[],
  createdAt: string,
): RecipeRevisionRecord[] {
  const parsedLedger = parseRecipeRevisionLedger(ledger);
  const uniqueSelected = new Set(selectedRecipeIds);
  if (uniqueSelected.size !== selectedRecipeIds.length) throw new Error("INVALID_REPLACEMENT_SELECTION");
  const impactedRecipeIds = new Set(impact.lines.map(({ recipeId }) => recipeId));
  for (const recipeId of uniqueSelected) {
    if (!impactedRecipeIds.has(recipeId)) throw new Error("INVALID_REPLACEMENT_SELECTION");
  }

  return [...uniqueSelected].sort(compareText).map((recipeId): RecipeRevisionRecord => {
    const records = parsedLedger.records.filter((record) => record.recipeId === recipeId);
    const source = records.filter((record) => record.status === "approved")
      .sort((left, right) => right.revisionNumber - left.revisionNumber)[0];
    if (source === undefined) throw new Error("APPROVED_RECIPE_REVISION_REQUIRED");
    const impactLines = impact.lines.filter((line) => line.recipeId === recipeId);
    const affectedLineIds = new Set(impactLines.map(({ lineId }) => lineId));
    const authoritativeLineIds = source.snapshot.ingredients.filter((line) =>
      line.active &&
      line.kind === "ingredient" &&
      line.componentRecipeId === null &&
      line.ingredientSpecificationId === impact.oldSpecificationId)
      .map(({ lineId }) => lineId);
    if (
      affectedLineIds.size !== impactLines.length ||
      authoritativeLineIds.length !== affectedLineIds.size ||
      authoritativeLineIds.some((lineId) => !affectedLineIds.has(lineId)) ||
      impactLines.some((line) =>
        line.oldSpecificationId !== impact.oldSpecificationId ||
        line.newSpecificationId !== impact.newSpecificationId)
    ) throw new Error("REPLACEMENT_IMPACT_MISMATCH");
    const snapshot = structuredClone(source.snapshot);
    for (const line of snapshot.ingredients) {
      if (!affectedLineIds.has(line.lineId)) continue;
      if (line.ingredientSpecificationId !== impact.oldSpecificationId) {
        throw new Error("REPLACEMENT_SOURCE_REVISION_MISMATCH");
      }
      line.name = impact.newSpecificationLabel;
      line.ingredientId = null;
      line.ingredientSpecificationId = impact.newSpecificationId;
      line.componentRecipeId = null;
    }
    const revisionNumber = Math.max(...records.map(({ revisionNumber }) => revisionNumber)) + 1;
    return {
      revisionId: `rev-${encodeURIComponent(recipeId)}-${revisionNumber}`,
      recipeId,
      revisionNumber,
      status: "draft",
      createdAt,
      reason: "ingredient-specification-replacement",
      parentRevisionId: source.revisionId,
      snapshot,
    };
  });
}
