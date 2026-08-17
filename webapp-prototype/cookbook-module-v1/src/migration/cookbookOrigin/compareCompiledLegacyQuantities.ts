import {
  compareExact,
  parseExactNumber,
  type ExactNumber,
} from "../../domain/foodCost/exactNumber.ts";
import type { StructuredOriginQuantityCandidate } from "./structureOriginRecipeEvidence.ts";
import { proposeUnitLabel } from "./unitNormalizationProposal.ts";

export interface LegacyCookbookBomRow {
  readonly id: number;
  readonly line_no: number;
  readonly ingredient_id: number | null;
  readonly sub_recipe_id: number | null;
  readonly qty_g: number | null;
  readonly unit: string | null;
  readonly [field: string]: unknown;
}

export interface CompiledLegacyQuantityComparison {
  readonly recipeCode: string;
  readonly compiled: StructuredOriginQuantityCandidate;
  readonly legacyRawRow: LegacyCookbookBomRow | null;
  readonly matchState: "matched_line_number" | "unmatched_line_number" | "ambiguous_legacy_line_number" | "invalid_compiled_line_number";
  readonly ingredientIdentityState: "not_approved";
  readonly valueComparison:
    | "exact_same_value"
    | "label_difference_only"
    | "stored_value_difference"
    | "unit_conversion_required"
    | "unrecognized_unit"
    | "invalid_quantity"
    | "not_compared";
  readonly lineageState: "legacy_derived_untraced";
  readonly calculatedOriginQuantity: null;
}

export interface CompiledLegacyQuantityComparisonReport {
  readonly recipeCode: string;
  readonly comparisons: readonly CompiledLegacyQuantityComparison[];
  readonly unmatchedLegacyRows: readonly LegacyCookbookBomRow[];
}

function exactAmount(text: string): ExactNumber | null {
  const glyph = new Map([["½", "1/2"], ["¼", "1/4"], ["¾", "3/4"]]).get(text.trim());
  return parseExactNumber(glyph ?? text);
}

function canonicalUnit(unitToken: string | null): string | null {
  if (unitToken === null) return null;
  return proposeUnitLabel({
    rawAmountText: "",
    rawUnitToken: unitToken,
    rawDisplayText: unitToken,
  }).proposedCanonicalUnit;
}

function compareValues(
  compiled: StructuredOriginQuantityCandidate,
  legacy: LegacyCookbookBomRow,
): CompiledLegacyQuantityComparison["valueComparison"] {
  const compiledUnit = canonicalUnit(compiled.unitToken);
  const legacyUnit = canonicalUnit(legacy.unit);
  if (compiledUnit === null || legacyUnit === null) return "unrecognized_unit";
  if (compiledUnit !== legacyUnit) return "unit_conversion_required";
  const compiledAmount = exactAmount(compiled.amountText);
  const legacyAmount = legacy.qty_g === null ? null : exactAmount(String(legacy.qty_g));
  if (compiledAmount === null || legacyAmount === null) return "invalid_quantity";
  if (compareExact(compiledAmount, legacyAmount) !== 0) return "stored_value_difference";
  return compiled.unitToken === legacy.unit ? "exact_same_value" : "label_difference_only";
}

export function compareCompiledLegacyQuantities({
  recipeCode,
  compiledQuantities,
  legacyLines,
}: {
  readonly recipeCode: string;
  readonly compiledQuantities: readonly StructuredOriginQuantityCandidate[];
  readonly legacyLines: readonly LegacyCookbookBomRow[];
}): CompiledLegacyQuantityComparisonReport {
  const legacyByLineNumber = new Map<number, LegacyCookbookBomRow[]>();
  for (const line of legacyLines) {
    const rows = legacyByLineNumber.get(line.line_no) ?? [];
    rows.push(line);
    legacyByLineNumber.set(line.line_no, rows);
  }
  const matchedLegacyIds = new Set<number>();
  const comparisons = compiledQuantities.map((compiled): CompiledLegacyQuantityComparison => {
    const lineNumber = Number(compiled.lineNumberText);
    const matches = Number.isInteger(lineNumber) && lineNumber > 0
      ? legacyByLineNumber.get(lineNumber) ?? []
      : [];
    const matchState = !Number.isInteger(lineNumber) || lineNumber <= 0
      ? "invalid_compiled_line_number"
      : matches.length === 0
        ? "unmatched_line_number"
        : matches.length > 1
          ? "ambiguous_legacy_line_number"
          : "matched_line_number";
    const legacyRawRow = matchState === "matched_line_number" ? matches[0] : null;
    if (legacyRawRow !== null) matchedLegacyIds.add(legacyRawRow.id);
    return {
      recipeCode,
      compiled,
      legacyRawRow,
      matchState,
      ingredientIdentityState: "not_approved",
      valueComparison: legacyRawRow === null ? "not_compared" : compareValues(compiled, legacyRawRow),
      lineageState: "legacy_derived_untraced",
      calculatedOriginQuantity: null,
    };
  });
  return {
    recipeCode,
    comparisons,
    unmatchedLegacyRows: legacyLines.filter(({ id }) => !matchedLegacyIds.has(id)),
  };
}
