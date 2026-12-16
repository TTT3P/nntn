import { describe, expect, it } from "vitest";
import { calculateDirectIngredientCost } from "../../domain/foodCost/directIngredientCost.ts";
import type { UnitConversionEvidence } from "../../domain/ingredients/types.ts";
import {
  buildDerivedQuantityLineage,
  proposeUnitLabel,
} from "./unitNormalizationProposal.ts";

const approvedTablespoonToGram: UnitConversionEvidence = {
  conversionId: "conv-fish-sauce-tbsp-g",
  specificationId: "spec-fish-sauce",
  fromUnit: "tbsp",
  toUnit: "g",
  factor: 15,
  sourceReference: "owner-measurement:2026-08-14",
  approvalState: "approved",
};

describe("unit normalization proposals", () => {
  it("normalizes only the label and preserves the original kitchen display", () => {
    const proposal = proposeUnitLabel({
      rawAmountText: "1",
      rawUnitToken: "ชต.",
      rawDisplayText: "น้ำปลา 1 ชต.",
    });

    expect(proposal).toEqual({
      rawAmountText: "1",
      rawUnitToken: "ชต.",
      rawDisplayText: "น้ำปลา 1 ชต.",
      proposedCanonicalUnit: "tbsp",
      proposedDisplayLabel: "ช้อนโต๊ะ",
      proposalKind: "spelling_only",
      physicalQuantityChanged: false,
    });
  });

  it("does not treat tablespoon volume identities as permission to infer grams", () => {
    const lineage = buildDerivedQuantityLineage({
      specificationId: "spec-fish-sauce",
      origin: { amountText: "1", unitToken: "ช้อนโต๊ะ", rawDisplayText: "น้ำปลา 1 ช้อนโต๊ะ" },
      legacy: { amountText: "15", unitToken: "g", rawDisplayText: "qty_g=15 unit=g" },
      conversionEvidence: [],
    });

    expect(lineage).toMatchObject({
      state: "untraced",
      conversionEvidenceId: null,
      calculatedLegacyQuantity: null,
      origin: { rawDisplayText: "น้ำปลา 1 ช้อนโต๊ะ" },
      legacy: { rawDisplayText: "qty_g=15 unit=g" },
    });
  });

  it("requires approved evidence for a spoon conversion and retains both exact values", () => {
    const lineage = buildDerivedQuantityLineage({
      specificationId: "spec-fish-sauce",
      origin: { amountText: "1", unitToken: "ช้อนโต๊ะ", rawDisplayText: "น้ำปลา 1 ช้อนโต๊ะ" },
      legacy: { amountText: "15", unitToken: "g", rawDisplayText: "qty_g=15 unit=g" },
      conversionEvidence: [approvedTablespoonToGram],
    });

    expect(lineage).toMatchObject({
      state: "traceable",
      conversionEvidenceId: "conv-fish-sauce-tbsp-g",
      calculatedLegacyQuantity: { amountText: "15.000000", unit: "g" },
      roundingDelta: { amountText: "0.000000", unit: "g" },
      origin: { amountText: "1", unitToken: "ช้อนโต๊ะ" },
      legacy: { amountText: "15", unitToken: "g" },
    });
  });

  it("rejects evidence belonging to another ingredient specification", () => {
    const lineage = buildDerivedQuantityLineage({
      specificationId: "spec-oil",
      origin: { amountText: "1", unitToken: "ช้อนโต๊ะ", rawDisplayText: "น้ำมัน 1 ช้อนโต๊ะ" },
      legacy: { amountText: "15", unitToken: "g", rawDisplayText: "qty_g=15 unit=g" },
      conversionEvidence: [approvedTablespoonToGram],
    });
    expect(lineage.state).toBe("untraced");
  });

  it("marks an evidence-backed rounding delta approximate and a larger delta conflict", () => {
    const base = {
      specificationId: "spec-fish-sauce",
      origin: { amountText: "1", unitToken: "ช้อนโต๊ะ", rawDisplayText: "น้ำปลา 1 ช้อนโต๊ะ" },
      conversionEvidence: [approvedTablespoonToGram],
      roundingToleranceText: "0.1",
    } as const;
    expect(buildDerivedQuantityLineage({
      ...base,
      legacy: { amountText: "15.05", unitToken: "g", rawDisplayText: "qty_g=15.05 unit=g" },
    }).state).toBe("approximate");
    expect(buildDerivedQuantityLineage({
      ...base,
      legacy: { amountText: "16", unitToken: "g", rawDisplayText: "qty_g=16 unit=g" },
    }).state).toBe("conflict");
  });

  it("permits exact metric identities without manufacturing a physical conversion", () => {
    const lineage = buildDerivedQuantityLineage({
      specificationId: "spec-water",
      origin: { amountText: "1", unitToken: "กก.", rawDisplayText: "น้ำ 1 กก." },
      legacy: { amountText: "1000", unitToken: "g", rawDisplayText: "qty_g=1000 unit=g" },
      conversionEvidence: [],
    });
    expect(lineage).toMatchObject({ state: "traceable", conversionEvidenceId: "exact_metric_identity:kg->g" });
  });

  it("recognizes opaque kitchen units only for same-unit identity, never for conversion", () => {
    const sameUnit = buildDerivedQuantityLineage({
      specificationId: "spec-egg",
      origin: { amountText: "1", unitToken: "ฟอง", rawDisplayText: "ไข่ 1 ฟอง" },
      legacy: { amountText: "1", unitToken: "ฟอง", rawDisplayText: "qty=1 unit=ฟอง" },
      conversionEvidence: [],
    });
    expect(sameUnit.state).toBe("traceable");

    const toMass = buildDerivedQuantityLineage({
      specificationId: "spec-egg",
      origin: { amountText: "1", unitToken: "ฟอง", rawDisplayText: "ไข่ 1 ฟอง" },
      legacy: { amountText: "55", unitToken: "g", rawDisplayText: "qty_g=55 unit=g" },
      conversionEvidence: [],
    });
    expect(toMass.state).toBe("untraced");
  });

  it("feeds approved conversion to Food Cost without changing Recipe kitchen display", () => {
    const origin = { amountText: "1", unitToken: "ช้อนโต๊ะ", rawDisplayText: "น้ำปลา 1 ช้อนโต๊ะ" } as const;
    const before = JSON.stringify(origin);
    const cost = calculateDirectIngredientCost({
      specificationId: "spec-fish-sauce",
      quantityText: "1",
      unit: "tbsp",
      observations: [{
        observationId: "cost-1",
        specificationId: "spec-fish-sauce",
        priceText: "30",
        currency: "THB",
        purchasePack: { label: "ขวด", packCountText: "1", netContentQuantityText: "300", netContentUnit: "g" },
        effectiveAt: "2026-08-01T00:00:00.000Z",
        recordedAt: "2026-08-01T00:00:00.000Z",
        approvalState: "approved",
      }],
      conversions: [{
        conversionId: approvedTablespoonToGram.conversionId,
        specificationId: approvedTablespoonToGram.specificationId,
        fromUnit: approvedTablespoonToGram.fromUnit,
        toUnit: approvedTablespoonToGram.toUnit,
        factorText: String(approvedTablespoonToGram.factor),
        approvalState: "approved",
      }],
      usableYield: {
        yieldEvidenceId: "yield-1",
        specificationId: "spec-fish-sauce",
        factorText: "1",
        approvalState: "approved",
      },
      snapshotAt: "2026-08-14T00:00:00.000Z",
    });

    expect(cost).toMatchObject({ state: "ready", displayCostThb: "1.50" });
    expect(JSON.stringify(origin)).toBe(before);
    expect(origin.rawDisplayText).toBe("น้ำปลา 1 ช้อนโต๊ะ");
  });
});
