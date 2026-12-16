import { describe, expect, it } from "vitest";
import type { StructuredOriginQuantityCandidate } from "./structureOriginRecipeEvidence.ts";
import { compareCompiledLegacyQuantities } from "./compareCompiledLegacyQuantities.ts";

function origin(
  lineNumberText: string,
  ingredientText: string,
  amountText: string,
  unitToken: string,
): StructuredOriginQuantityCandidate {
  return {
    evidenceId: `origin:${lineNumberText}`,
    sourceId: "compiled-v3",
    sourceLocator: "page:4",
    authorityRank: 4,
    reviewState: "needs_review",
    rawText: `${lineNumberText} ${ingredientText} ${amountText} ${unitToken}`,
    lineNumberText,
    ingredientText,
    amountText,
    unitToken,
  };
}

describe("compareCompiledLegacyQuantities", () => {
  it("matches only by explicit recipe line number and never approves ingredient identity", () => {
    const result = compareCompiledLegacyQuantities({
      recipeCode: "RCP-001",
      compiledQuantities: [
        origin("1", "น้ำปลา", "1", "ช้อนโต๊ะ"),
        origin("2", "น้ำตาล", "5", "กรัม"),
      ],
      legacyLines: [
        { id: 10, line_no: 1, ingredient_id: 20, sub_recipe_id: null, qty_g: 15, unit: "g" },
        { id: 11, line_no: 2, ingredient_id: 21, sub_recipe_id: null, qty_g: 5, unit: "g" },
      ],
    });

    expect(result.comparisons[0]).toMatchObject({
      matchState: "matched_line_number",
      ingredientIdentityState: "not_approved",
      valueComparison: "unit_conversion_required",
      lineageState: "legacy_derived_untraced",
      compiled: { amountText: "1", unitToken: "ช้อนโต๊ะ" },
      legacyRawRow: { qty_g: 15, unit: "g" },
    });
    expect(result.comparisons[1]).toMatchObject({
      valueComparison: "label_difference_only",
      ingredientIdentityState: "not_approved",
    });
  });

  it("reports changed stored values without reverse-converting them", () => {
    const result = compareCompiledLegacyQuantities({
      recipeCode: "RCP-001",
      compiledQuantities: [origin("1", "น้ำปลา", "5", "g")],
      legacyLines: [{ id: 10, line_no: 1, ingredient_id: 20, sub_recipe_id: null, qty_g: 7.5, unit: "g" }],
    });
    expect(result.comparisons[0]).toMatchObject({
      valueComparison: "stored_value_difference",
      lineageState: "legacy_derived_untraced",
      calculatedOriginQuantity: null,
    });
  });

  it("fails the line match closed when the legacy line number is duplicated or absent", () => {
    const ambiguous = compareCompiledLegacyQuantities({
      recipeCode: "RCP-001",
      compiledQuantities: [origin("1", "น้ำปลา", "5", "g")],
      legacyLines: [
        { id: 10, line_no: 1, ingredient_id: 20, sub_recipe_id: null, qty_g: 5, unit: "g" },
        { id: 11, line_no: 1, ingredient_id: 21, sub_recipe_id: null, qty_g: 5, unit: "g" },
      ],
    });
    expect(ambiguous.comparisons[0]?.matchState).toBe("ambiguous_legacy_line_number");

    const absent = compareCompiledLegacyQuantities({
      recipeCode: "RCP-001",
      compiledQuantities: [origin("9", "น้ำปลา", "5", "g")],
      legacyLines: [],
    });
    expect(absent.comparisons[0]?.matchState).toBe("unmatched_line_number");
  });
});
