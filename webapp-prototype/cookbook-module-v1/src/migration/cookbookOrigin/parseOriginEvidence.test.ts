import { describe, expect, test } from "vitest";
import { parseOriginEvidence } from "./parseOriginEvidence.ts";

function artifact() {
  return {
    sourceId: "source-owner-001",
    relativePath: "true-originals/_inbox/สูตรจริง.docx",
    mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    byteLength: 128,
    sha256: "a".repeat(64),
    sourceClass: "owner_docx" as const,
    authorityRank: 3,
  };
}

function quantity() {
  return {
    evidenceId: "quantity-001",
    evidenceKind: "origin_quantity" as const,
    sourceId: "source-owner-001",
    sourceLocator: "table:1/row:2/cell:3",
    rawText: "  1 1/2 ช้อนโต๊ะ  ",
    exactTranscription: "1 1/2 ช้อนโต๊ะ",
    authorityRank: 3,
    reviewState: "verified" as const,
    amountText: "1 1/2",
    unitToken: "ช้อนโต๊ะ",
  };
}

function recipe(recordId = "origin-recipe-001") {
  return {
    recordId,
    explicitRecipeCode: "RCP-001",
    sourceId: "source-owner-001",
    sourceLocator: "table:1",
    rawText: "หัวสูตร\n  วัตถุดิบ  ",
    exactTranscription: null,
    authorityRank: 3,
    reviewState: "unreviewed" as const,
    quantities: [quantity()],
    methodSteps: [{
      evidenceId: "method-001",
      evidenceKind: "origin_method" as const,
      sourceId: "source-owner-001",
      sourceLocator: "paragraph:7",
      rawText: "  ผัดจนหอม\nแล้วพักไว้  ",
      exactTranscription: null,
      authorityRank: 3,
      reviewState: "needs_review" as const,
      sequence: 1,
    }],
  };
}

function bundle() {
  return {
    schemaVersion: "1.0.0" as const,
    artifacts: [artifact()],
    recipes: [recipe()],
    legacyDerivedQuantities: [{
      evidenceId: "legacy-quantity-001",
      evidenceKind: "legacy_derived_quantity" as const,
      sourceId: "source-owner-001",
      sourceLocator: "legacy-web:bom_items/17",
      rawText: "7.5 g",
      exactTranscription: null,
      authorityRank: 5,
      reviewState: "unreviewed" as const,
      amountText: "7.5",
      unitToken: "g",
      lineageState: "legacy_derived_untraced" as const,
    }],
    conflicts: [],
  };
}

describe("parseOriginEvidence", () => {
  test("rejects an artifact without a content hash", () => {
    const value = bundle();
    value.artifacts[0]!.sha256 = "";
    expect(() => parseOriginEvidence(value)).toThrow("INVALID_ORIGIN_EVIDENCE");
  });

  test("rejects extracted evidence without a source locator", () => {
    const value = bundle();
    value.recipes[0]!.quantities[0]!.sourceLocator = "";
    expect(() => parseOriginEvidence(value)).toThrow("INVALID_ORIGIN_EVIDENCE");
  });

  test("rejects duplicate source-record identity", () => {
    const value = bundle();
    value.recipes.push(recipe());
    expect(() => parseOriginEvidence(value)).toThrow("INVALID_ORIGIN_EVIDENCE");
  });

  test("rejects empty raw evidence and unknown review states", () => {
    const empty = bundle();
    empty.recipes[0]!.rawText = "   \n";
    expect(() => parseOriginEvidence(empty)).toThrow("INVALID_ORIGIN_EVIDENCE");

    const unknown = bundle() as unknown as { recipes: Array<{ reviewState: string }> };
    unknown.recipes[0]!.reviewState = "auto_approved";
    expect(() => parseOriginEvidence(unknown)).toThrow("INVALID_ORIGIN_EVIDENCE");
  });

  test("round-trips Thai text, whitespace, line order, fractions and unit tokens exactly", () => {
    const parsed = parseOriginEvidence(bundle());
    const roundTrip = parseOriginEvidence(JSON.parse(JSON.stringify(parsed)));

    expect(roundTrip).toEqual(parsed);
    expect(roundTrip.recipes[0]!.rawText).toBe("หัวสูตร\n  วัตถุดิบ  ");
    expect(roundTrip.recipes[0]!.quantities[0]).toMatchObject({
      rawText: "  1 1/2 ช้อนโต๊ะ  ",
      amountText: "1 1/2",
      unitToken: "ช้อนโต๊ะ",
    });
    expect(roundTrip.recipes[0]!.methodSteps[0]!.rawText)
      .toBe("  ผัดจนหอม\nแล้วพักไว้  ");
  });

  test("keeps normalization fields outside raw origin evidence", () => {
    const value = bundle();
    const withNormalization = {
      ...value.recipes[0]!.quantities[0]!,
      normalizedAmount: 22.5,
    };
    value.recipes[0]!.quantities[0] = withNormalization as typeof value.recipes[0]["quantities"][0];

    expect(() => parseOriginEvidence(value)).toThrow("INVALID_ORIGIN_EVIDENCE");
  });

  test("requires web quantities without lineage to remain legacy-derived evidence", () => {
    const value = bundle() as unknown as {
      legacyDerivedQuantities: Array<{ lineageState: string }>;
    };
    value.legacyDerivedQuantities[0]!.lineageState = "recovered_origin";

    expect(() => parseOriginEvidence(value)).toThrow("INVALID_ORIGIN_EVIDENCE");
  });
});
