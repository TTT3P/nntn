import { describe, expect, it } from "vitest";
import type { OriginArtifact, OriginArtifactExtraction } from "./types.ts";
import {
  parseCompiledRecipePage,
  structureOriginRecipeEvidence,
} from "./structureOriginRecipeEvidence.ts";

const compiledArtifact: OriginArtifact = {
  sourceId: "compiled-v2",
  relativePath: "ตำราครัว-v2.pdf",
  mediaType: "application/pdf",
  byteLength: 10,
  sha256: "a".repeat(64),
  sourceClass: "compiled_reference",
  authorityRank: 4,
};

describe("parseCompiledRecipePage", () => {
  it("rejects a table-of-contents hit instead of treating it as recipe evidence", () => {
    expect(parseCompiledRecipePage({
      recipeCode: "RCP-011",
      artifact: compiledArtifact,
      sourceLocator: "page:2",
      rawText: "สารบัญ\n#1 ข้าวเนื้อสับ RCP-011  #2 กิวด้ง RCP-019",
    })).toBeNull();
  });

  it("preserves raw BOM units, method order and batch text from a real recipe page", () => {
    const record = parseCompiledRecipePage({
      recipeCode: "RCP-011",
      artifact: compiledArtifact,
      sourceLocator: "page:4",
      rawText: `🍽️ ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น
RCP-011

ประเภท: menu · batch 96 g

ส่วนผสม (BOM)

  #          วัตถุดิบ                         ปริมาณ
  1          เนื้อบด                            75 g
  2          ไข่ข้น (RCP-026)                   1 portion

ขั้นตอนการทำ

  1. ตั้งกระทะไฟแรง
  2. ผัดจนหอม

อนุมัติโดย —`,
    });

    expect(record).not.toBeNull();
    expect(record?.yieldEvidence).toMatchObject({ rawText: "batch 96 g", amountText: "96", unitToken: "g" });
    expect(record?.quantities).toEqual([
      expect.objectContaining({ lineNumberText: "1", ingredientText: "เนื้อบด", amountText: "75", unitToken: "g" }),
      expect.objectContaining({ lineNumberText: "2", ingredientText: "ไข่ข้น (RCP-026)", amountText: "1", unitToken: "portion" }),
    ]);
    expect(record?.quantities[0]?.rawText).toContain("เนื้อบด");
    expect(record?.methodSteps.map(({ rawText }) => rawText.trim())).toEqual([
      "1. ตั้งกระทะไฟแรง",
      "2. ผัดจนหอม",
    ]);
    expect(record?.methodStageState).toBe("unassigned");
  });
});

describe("structureOriginRecipeEvidence", () => {
  it("selects the explicit highest compiled version only as the comparison baseline", () => {
    const page = (sourceId: string): OriginArtifactExtraction => ({
      sourceId,
      status: "extracted",
      blocks: [{
        evidenceId: `${sourceId}:page:4`,
        evidenceKind: "extracted_block",
        sourceId,
        sourceLocator: "page:4",
        rawText: "สูตรหนึ่ง\nRCP-001\nส่วนผสม (BOM)\n1  น้ำปลา  1 g\nขั้นตอนการทำ\n(ยังไม่ได้กรอกขั้นตอน)\nอนุมัติโดย",
        exactTranscription: null,
        authorityRank: 4,
        reviewState: "unreviewed",
      }],
    });
    const v1 = { ...compiledArtifact, sourceId: "v1", relativePath: "ตำราครัว-NNTN-v1-2026-08-01.pdf" };
    const v3 = { ...compiledArtifact, sourceId: "v3", relativePath: "ตำราครัว-NNTN-v3-2026-08-02.pdf" };
    const report = structureOriginRecipeEvidence({
      artifacts: [v1, v3],
      extractions: [page("v1"), page("v3")],
      coverageEntries: [{
        recipeCode: "RCP-001",
        recipeName: "สูตรหนึ่ง",
        state: "found",
        evidence: [
          { sourceId: "v1", sourceLocator: "page:4", authorityRank: 4, matchType: "explicit_code" },
          { sourceId: "v3", sourceLocator: "page:4", authorityRank: 4, matchType: "explicit_code" },
        ],
        suggestions: [],
      }],
    });

    expect(report.recipes[0]?.sourceRecords.map(({ sourceId, selectedAsLatestCompiledBaseline }) =>
      [sourceId, selectedAsLatestCompiledBaseline])).toEqual([
      ["v3", true],
      ["v1", false],
    ]);
  });

  it("keeps transcript amendments above compiled pages and expands explicit slash shorthand", () => {
    const transcriptArtifact: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "transcript",
      relativePath: "original-scan/ถอดลายมือ.md",
      mediaType: "text/markdown",
      sourceClass: "handwriting_transcript",
      authorityRank: 2,
    };
    const extractions: OriginArtifactExtraction[] = [
      {
        sourceId: "transcript",
        status: "extracted",
        blocks: [{
          evidenceId: "transcript:text:1",
          evidenceKind: "extracted_block",
          sourceId: "transcript",
          sourceLocator: "text:1",
          rawText: "### A3. แก้ปริมาณ\n| 4,5 | RCP-017D/017E/052 | น้ำมันพืช | 15 ml | **5 ml** |",
          exactTranscription: null,
          authorityRank: 2,
          reviewState: "unreviewed",
        }],
      },
    ];
    const report = structureOriginRecipeEvidence({
      artifacts: [transcriptArtifact],
      extractions,
      coverageEntries: [
        { recipeCode: "RCP-017D", recipeName: "D", state: "found", evidence: [], suggestions: [] },
        { recipeCode: "RCP-017E", recipeName: "E", state: "found", evidence: [], suggestions: [] },
        { recipeCode: "RCP-052", recipeName: "52", state: "found", evidence: [], suggestions: [] },
      ],
    });

    for (const recipe of report.recipes) {
      expect(recipe.amendments).toHaveLength(1);
      expect(recipe.amendments[0]).toMatchObject({
        authorityRank: 2,
        sectionHeading: "A3. แก้ปริมาณ",
        amendmentKind: "change_quantity",
        rawCells: ["4,5", "RCP-017D/017E/052", "น้ำมันพืช", "15 ml", "**5 ml**"],
        rawText: "| 4,5 | RCP-017D/017E/052 | น้ำมันพืช | 15 ml | **5 ml** |",
      });
    }
  });

  it("carries an explicit method anchor to its following steps and keeps unassigned unit rows", () => {
    const transcriptArtifact: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "transcript-detail",
      relativePath: "original-scan/ถอดลายมือ.md",
      mediaType: "text/markdown",
      sourceClass: "handwriting_transcript",
      authorityRank: 2,
    };
    const report = structureOriginRecipeEvidence({
      artifacts: [transcriptArtifact],
      extractions: [{
        sourceId: "transcript-detail",
        status: "extracted",
        blocks: [{
          evidenceId: "transcript-detail:text:1",
          evidenceKind: "extracted_block",
          sourceId: "transcript-detail",
          sourceLocator: "text:1",
          rawText: "### B. กำกับหน่วยช้อน\n| หน้า | รายการ | กรัม/ml | ช้อน |\n|---|---|---|---|\n| 13 | ผงลาบ | 3 g | 1 ts |\n### C. ขั้นตอนการทำที่เขียนเพิ่ม\n**หน้า 10 · RCP-055 สเต๊ก**\n1. ตั้งกระทะไฟแรง\n2. พักเนื้อ",
          exactTranscription: null,
          authorityRank: 2,
          reviewState: "unreviewed",
        }],
      }],
      coverageEntries: [{
        recipeCode: "RCP-055",
        recipeName: "สเต๊ก",
        state: "found",
        evidence: [],
        suggestions: [],
      }],
    });

    expect(report.recipes[0]?.amendments.map(({ rawText }) => rawText)).toEqual([
      "**หน้า 10 · RCP-055 สเต๊ก**",
      "1. ตั้งกระทะไฟแรง",
      "2. พักเนื้อ",
    ]);
    expect(report.unassignedAmendments).toEqual([
      expect.objectContaining({
        amendmentKind: "unit_annotation",
        rawCells: ["13", "ผงลาบ", "3 g", "1 ts"],
      }),
    ]);
  });

  it("never assigns a name-only DOCX automatically and keeps scan transcription gaps", () => {
    const docx: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "owner-docx",
      relativePath: "true-originals/_inbox/สูตรหนึ่ง.docx",
      mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      sourceClass: "owner_docx",
      authorityRank: 3,
    };
    const scan: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "scan",
      relativePath: "true-originals/_inbox/สูตรหนึ่ง.pdf",
      sourceClass: "kitchen_scan",
      authorityRank: 2,
    };
    const report = structureOriginRecipeEvidence({
      artifacts: [docx, scan],
      extractions: [
        {
          sourceId: "owner-docx",
          status: "extracted",
          blocks: [
            {
              evidenceId: "owner-docx:p1",
              evidenceKind: "extracted_block",
              sourceId: "owner-docx",
              sourceLocator: "paragraph:1",
              rawText: "สูตรหนึ่ง",
              exactTranscription: null,
              authorityRank: 3,
              reviewState: "unreviewed",
            },
            {
              evidenceId: "owner-docx:p2",
              evidenceKind: "extracted_block",
              sourceId: "owner-docx",
              sourceLocator: "paragraph:2",
              rawText: "น้ำปลา 1 ช้อนโต๊ะ",
              exactTranscription: null,
              authorityRank: 3,
              reviewState: "unreviewed",
            },
          ],
        },
        { sourceId: "scan", status: "needs_transcription", reason: "PDF_HAS_NO_RELIABLE_TEXT_LAYER", blocks: [] },
      ],
      coverageEntries: [{
        recipeCode: "RCP-001",
        recipeName: "สูตรหนึ่ง",
        state: "ambiguous",
        evidence: [],
        suggestions: [{
          sourceId: "owner-docx",
          suggestionType: "filename_name_match",
          candidateRecipeCodes: ["RCP-001"],
          note: "review",
        }],
      }],
    });

    expect(report.recipes[0]?.sourceRecords).toEqual([]);
    expect(report.unassignedSourceRecords).toEqual([
      expect.objectContaining({
        sourceId: "owner-docx",
        candidateRecipeCodes: ["RCP-001"],
        assignmentState: "owner_review_required",
      }),
    ]);
    expect(report.needsTranscription).toEqual([
      expect.objectContaining({ sourceId: "scan", reason: "PDF_HAS_NO_RELIABLE_TEXT_LAYER" }),
    ]);
  });

  it("assigns only owner-confirmed DOCX section boundaries and preserves the remainder", () => {
    const docx: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "owner-docx-confirmed",
      relativePath: "true-originals/_inbox/สูตรรวม.docx",
      mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      sourceClass: "owner_docx",
      authorityRank: 3,
    };
    const blocks: Extract<OriginArtifactExtraction, { status: "extracted" }>["blocks"] = [
      {
        evidenceId: "owner-docx-confirmed:p1",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:1",
        rawText: "สูตรหนึ่ง",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:t1-r1-c1",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "table:1/row:1/cell:1",
        rawText: "รายการ",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:t1-r1-c2",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "table:1/row:1/cell:2",
        rawText: "ปริมาณ",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:t1-r2-c1",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "table:1/row:2/cell:1",
        rawText: "น้ำปลา",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:t1-r2-c2",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "table:1/row:2/cell:2",
        rawText: "1 ช้อนโต๊ะ",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:p-unitless",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:1b",
        rawText: "อบเชย 20",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:p2-unit-no-space",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:1c",
        rawText: "น้ำมัน 2ช้อนโต๊ะ",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:p2",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:2",
        rawText: "วิธีทำ",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:p3",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:3",
        rawText: "1. คนให้เข้ากัน",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:p4",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:4",
        rawText: "สูตรสอง",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
      {
        evidenceId: "owner-docx-confirmed:p5",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:5",
        rawText: "น้ำตาล 2 กรัม",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      },
    ];
    const report = structureOriginRecipeEvidence({
      artifacts: [docx],
      extractions: [{ sourceId: docx.sourceId, status: "extracted", blocks }],
      coverageEntries: [
        { recipeCode: "RCP-001", recipeName: "สูตรหนึ่ง", state: "not_found", evidence: [], suggestions: [] },
        { recipeCode: "RCP-002", recipeName: "สูตรสอง", state: "not_found", evidence: [], suggestions: [] },
      ],
      ownerSourceIdentityDecisions: [{
        decisionId: "owner-source-identity-001",
        sourceId: docx.sourceId,
        sourceSha256: docx.sha256,
        recipeCode: "RCP-001",
        startSourceLocator: "paragraph:1",
        endSourceLocatorExclusive: "paragraph:4",
        decidedAt: "2026-08-14",
        identityReviewState: "verified",
        sourceRole: "current_candidate",
      }],
    });

    expect(report.recipes.find(({ recipeCode }) => recipeCode === "RCP-001")?.sourceRecords).toEqual([
      expect.objectContaining({
        sourceClass: "owner_docx",
        identityDecisionId: "owner-source-identity-001",
        identityReviewState: "verified",
        sourceRole: "current_candidate",
        quantities: [
          expect.objectContaining({
            ingredientText: "น้ำปลา",
            amountText: "1",
            unitToken: "ช้อนโต๊ะ",
          }),
          expect.objectContaining({
            ingredientText: "น้ำมัน",
            amountText: "2",
            unitToken: "ช้อนโต๊ะ",
          }),
        ],
        methodSteps: [expect.objectContaining({ rawText: "1. คนให้เข้ากัน", sequence: 1 })],
      }),
    ]);
    expect(report.recipes.find(({ recipeCode }) => recipeCode === "RCP-002")?.sourceRecords).toEqual([]);
    expect(report.unassignedSourceRecords).toEqual([
      expect.objectContaining({
        sourceId: docx.sourceId,
        rawBlocks: [
          { sourceLocator: "paragraph:4", rawText: "สูตรสอง" },
          { sourceLocator: "paragraph:5", rawText: "น้ำตาล 2 กรัม" },
        ],
      }),
    ]);
    expect(report.summary.ownerAssignedSections).toBe(1);
    expect(report.summary.ownerAssignedQuantityCandidates).toBe(2);
    expect(report.summary.ownerAssignedMethodCandidates).toBe(1);
  });

  it("fails owner-confirmed DOCX assignments closed on source hash or boundary drift", () => {
    const docx: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "owner-docx-drift",
      relativePath: "true-originals/_inbox/สูตรหนึ่ง.docx",
      sourceClass: "owner_docx",
      authorityRank: 3,
    };
    const extraction: OriginArtifactExtraction = {
      sourceId: docx.sourceId,
      status: "extracted",
      blocks: [{
        evidenceId: "owner-docx-drift:p1",
        evidenceKind: "extracted_block",
        sourceId: docx.sourceId,
        sourceLocator: "paragraph:1",
        rawText: "สูตรหนึ่ง",
        exactTranscription: null,
        authorityRank: 3,
        reviewState: "unreviewed",
      }],
    };
    const coverageEntries = [{
      recipeCode: "RCP-001",
      recipeName: "สูตรหนึ่ง",
      state: "not_found" as const,
      evidence: [],
      suggestions: [],
    }];
    const baseDecision = {
      decisionId: "owner-source-identity-drift",
      sourceId: docx.sourceId,
      sourceSha256: docx.sha256,
      recipeCode: "RCP-001",
      startSourceLocator: "paragraph:1",
      endSourceLocatorExclusive: null,
      decidedAt: "2026-08-14",
      identityReviewState: "verified" as const,
      sourceRole: "current_candidate" as const,
    };

    expect(() => structureOriginRecipeEvidence({
      artifacts: [docx],
      extractions: [extraction],
      coverageEntries,
      ownerSourceIdentityDecisions: [{ ...baseDecision, sourceSha256: "b".repeat(64) }],
    })).toThrow(/OWNER_SOURCE_DECISION_HASH_MISMATCH/);
    expect(() => structureOriginRecipeEvidence({
      artifacts: [docx],
      extractions: [extraction],
      coverageEntries,
      ownerSourceIdentityDecisions: [{ ...baseDecision, startSourceLocator: "paragraph:404" }],
    })).toThrow(/OWNER_SOURCE_DECISION_BOUNDARY_NOT_FOUND/);
  });

  it("carries an explicit transcript relationship instead of reporting the scan as untranscribed", () => {
    const transcript: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "transcript",
      relativePath: "original-scan/ถอดลายมือ.md",
      mediaType: "text/markdown",
      sourceClass: "handwriting_transcript",
      authorityRank: 2,
    };
    const scan: OriginArtifact = {
      ...compiledArtifact,
      sourceId: "scan",
      relativePath: "original-scan/ลายมือ-23หน้า.pdf",
      sourceClass: "kitchen_scan",
      authorityRank: 2,
    };
    const report = structureOriginRecipeEvidence({
      artifacts: [transcript, scan],
      extractions: [
        {
          sourceId: "transcript",
          status: "extracted",
          blocks: [{
            evidenceId: "transcript:text:1",
            evidenceKind: "extracted_block",
            sourceId: "transcript",
            sourceLocator: "text:1",
            rawText: "# ถอดลายมือ 23 หน้า",
            exactTranscription: null,
            authorityRank: 2,
            reviewState: "unreviewed",
          }],
        },
        {
          sourceId: "scan",
          status: "needs_transcription",
          reason: "PDF_HAS_NO_RELIABLE_TEXT_LAYER",
          blocks: [],
        },
      ],
      relationships: [{
        relationshipId: "transcript-to-scan",
        type: "transcription_of",
        transcriptSourceId: "transcript",
        artifactSourceId: "scan",
        reviewState: "needs_review",
        reviewRequirement: "page_level",
      }],
      coverageEntries: [],
    });

    expect(report.sourcesWithTranscripts).toEqual([{
      sourceId: "scan",
      relativePath: "original-scan/ลายมือ-23หน้า.pdf",
      authorityRank: 2,
      transcriptSourceId: "transcript",
      relationshipId: "transcript-to-scan",
      reviewState: "needs_review",
      reviewRequirement: "page_level",
    }]);
    expect(report.needsTranscription).toEqual([]);
    expect(report.summary.sourcesWithTranscripts).toBe(1);
    expect(report.summary.needsTranscription).toBe(0);
  });
});
