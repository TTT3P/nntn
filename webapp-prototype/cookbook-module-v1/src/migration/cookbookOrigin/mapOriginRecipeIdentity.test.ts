import { describe, expect, test } from "vitest";
import type { ExtractedOriginBlock, OriginArtifact, OriginArtifactExtraction } from "./types.ts";
import { mapOriginRecipeIdentity } from "./mapOriginRecipeIdentity.ts";

function artifact(
  sourceId: string,
  relativePath: string,
  sourceClass: OriginArtifact["sourceClass"] = "owner_docx",
): OriginArtifact {
  return {
    sourceId,
    relativePath,
    mediaType: relativePath.endsWith(".pdf") ? "application/pdf" : "text/markdown",
    byteLength: 1,
    sha256: sourceId.padEnd(64, "a").slice(0, 64),
    sourceClass,
    authorityRank: sourceClass === "kitchen_scan" ? 2 : sourceClass === "derived_baseline" ? 5 : 3,
  };
}

function block(sourceId: string, sourceLocator: string, rawText: string): ExtractedOriginBlock {
  return {
    evidenceId: `${sourceId}:${sourceLocator}`,
    evidenceKind: "extracted_block",
    sourceId,
    sourceLocator,
    rawText,
    exactTranscription: null,
    authorityRank: 3,
    reviewState: "unreviewed",
  };
}

function extracted(sourceId: string, blocks: ExtractedOriginBlock[]): OriginArtifactExtraction {
  return { sourceId, status: "extracted", blocks };
}

const catalog = [
  { code: "RCP-001", name: "สูตรหนึ่ง", kind: "sellable_menu" as const, legacyBomLineCount: null, legacyMethodAvailable: false },
  { code: "RCP-002", name: "สูตรสอง", kind: "prepared_recipe" as const, legacyBomLineCount: null, legacyMethodAvailable: false },
  { code: "SRCP-001", name: "ซอสหนึ่ง", kind: "sub_recipe" as const, legacyBomLineCount: null, legacyMethodAvailable: false },
];

describe("mapOriginRecipeIdentity", () => {
  test("approves an explicit recipe code but never promotes a name-only filename", () => {
    const artifacts = [
      artifact("source-code", "true-originals/_inbox/source-code.md"),
      artifact("source-name", "true-originals/_inbox/สูตรสอง.docx"),
    ];
    const report = mapOriginRecipeIdentity({
      catalog,
      v6Recipes: [],
      artifacts,
      extractions: [extracted("source-code", [block("source-code", "text:1", "RCP-001\nสูตรจริง")])],
    });

    expect(report.catalogEntries.find(({ recipeCode }) => recipeCode === "RCP-001")).toMatchObject({
      state: "found",
      evidence: [{ sourceId: "source-code", sourceLocator: "text:1", matchType: "explicit_code" }],
    });
    expect(report.catalogEntries.find(({ recipeCode }) => recipeCode === "RCP-002")).toMatchObject({
      state: "partial",
      evidence: [],
      suggestions: [{ sourceId: "source-name", suggestionType: "filename_name_match" }],
    });
  });

  test("marks multiple name-only candidates ambiguous and excludes derived baselines", () => {
    const artifacts = [
      artifact("source-name-a", "original-scan/สูตรสอง.pdf", "kitchen_scan"),
      artifact("source-name-b", "true-originals/_inbox/สูตรสอง.docx"),
      artifact("source-derived", "true-originals/skeletons/SRCP-001.md", "derived_baseline"),
    ];
    const report = mapOriginRecipeIdentity({
      catalog,
      v6Recipes: [],
      artifacts,
      extractions: [extracted("source-derived", [block("source-derived", "text:1", "SRCP-001")])],
    });

    expect(report.catalogEntries.find(({ recipeCode }) => recipeCode === "RCP-002")?.state)
      .toBe("ambiguous");
    expect(report.catalogEntries.find(({ recipeCode }) => recipeCode === "SRCP-001")?.state)
      .toBe("not_found");
  });

  test("reports multi-recipe documents, scan variants and V6-only identities separately", () => {
    const artifacts = [artifact(
      "source-multi",
      "original-scan/สูตรรวม (หลายแบบ).pdf",
      "kitchen_scan",
    )];
    const report = mapOriginRecipeIdentity({
      catalog,
      v6Recipes: [
        { recipeId: "RCP-001", code: "RCP-001", name: "สูตรหนึ่ง" },
        { recipeId: "candidate:rice", code: null, name: "ข้าวหุงสุก" },
      ],
      artifacts,
      extractions: [extracted("source-multi", [
        block("source-multi", "page:1", "RCP-001 และ RCP-002"),
      ])],
    });

    expect(report.unassignedSuggestions).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceId: "source-multi", suggestionType: "multi_recipe_document" }),
      expect.objectContaining({ sourceId: "source-multi", suggestionType: "scan_variant_requires_review" }),
    ]));
    expect(report.v6OnlyEntries).toEqual([{ recipeId: "candidate:rice", code: null, name: "ข้าวหุงสุก" }]);
    expect(report.counts).toEqual({ found: 2, partial: 0, ambiguous: 0, conflict: 0, not_found: 1 });
    expect(Object.values(report.counts).reduce((sum, value) => sum + value, 0)).toBe(3);
  });
});
