import type {
  OriginCoverageEntry,
} from "./mapOriginRecipeIdentity.ts";
import type {
  ExtractedOriginBlock,
  OriginArtifact,
  OriginArtifactExtraction,
} from "./types.ts";

export interface StructuredOriginQuantityCandidate {
  readonly evidenceId: string;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly authorityRank: number;
  readonly reviewState: "needs_review";
  readonly rawText: string;
  readonly lineNumberText: string | null;
  readonly ingredientText: string;
  readonly amountText: string;
  readonly unitToken: string;
}

export interface StructuredOriginMethodCandidate {
  readonly evidenceId: string;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly authorityRank: number;
  readonly reviewState: "needs_review";
  readonly rawText: string;
  readonly sequence: number | null;
}

export interface StructuredOriginYieldCandidate {
  readonly evidenceId: string;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly authorityRank: number;
  readonly reviewState: "needs_review";
  readonly rawText: string;
  readonly amountText: string;
  readonly unitToken: string;
}

export interface CompiledRecipePageRecord {
  readonly recordId: string;
  readonly recipeCode: string;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly authorityRank: number;
  readonly sourceClass: "compiled_reference";
  readonly compiledRevision: {
    readonly versionNumber: number;
    readonly date: string;
    readonly sourceReference: string;
  } | null;
  readonly selectedAsLatestCompiledBaseline: boolean;
  readonly rawText: string;
  readonly quantities: readonly StructuredOriginQuantityCandidate[];
  readonly methodSteps: readonly StructuredOriginMethodCandidate[];
  readonly methodStageState: "unassigned";
  readonly yieldEvidence: StructuredOriginYieldCandidate | null;
}

export interface OwnerSourceIdentityDecision {
  readonly decisionId: string;
  readonly sourceId: string;
  readonly sourceSha256: string;
  readonly recipeCode: string;
  readonly startSourceLocator: string;
  readonly endSourceLocatorExclusive: string | null;
  readonly decidedAt: string;
  readonly identityReviewState: "verified";
  readonly sourceRole: "current_candidate" | "lineage_only" | "supplemental";
}

export interface OwnerDocxSectionRecord {
  readonly recordId: string;
  readonly recipeCode: string;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly authorityRank: number;
  readonly sourceClass: "owner_docx";
  readonly compiledRevision: null;
  readonly selectedAsLatestCompiledBaseline: false;
  readonly identityDecisionId: string;
  readonly identityReviewState: "verified";
  readonly identityDecidedAt: string;
  readonly sourceRole: OwnerSourceIdentityDecision["sourceRole"];
  readonly rawText: string;
  readonly quantities: readonly StructuredOriginQuantityCandidate[];
  readonly methodSteps: readonly StructuredOriginMethodCandidate[];
  readonly methodStageState: "unassigned";
  readonly yieldEvidence: null;
}

export type StructuredOriginSourceRecord = CompiledRecipePageRecord | OwnerDocxSectionRecord;

export interface OriginAmendmentCandidate {
  readonly evidenceId: string;
  readonly recipeCode: string;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly authorityRank: number;
  readonly reviewState: "needs_review";
  readonly sectionHeading: string;
  readonly amendmentKind:
    | "remove_ingredient"
    | "add_ingredient"
    | "change_quantity"
    | "replace_ingredient"
    | "full_recipe"
    | "unit_annotation"
    | "method_addition"
    | "ambiguity"
    | "other";
  readonly rawCells: readonly string[];
  readonly rawText: string;
}

export interface UnassignedOriginAmendmentCandidate extends Omit<OriginAmendmentCandidate, "recipeCode"> {
  readonly assignmentState: "owner_review_required";
}

export interface UnassignedOriginSourceRecord {
  readonly sourceId: string;
  readonly relativePath: string;
  readonly authorityRank: number;
  readonly assignmentState: "owner_review_required";
  readonly candidateRecipeCodes: readonly string[];
  readonly rawBlocks: readonly { readonly sourceLocator: string; readonly rawText: string }[];
  readonly quantityCandidates: readonly StructuredOriginQuantityCandidate[];
  readonly methodCandidates: readonly StructuredOriginMethodCandidate[];
}

export interface StructuredOriginRecipeRecord {
  readonly recipeCode: string;
  readonly recipeName: string;
  readonly sourceRecords: readonly StructuredOriginSourceRecord[];
  readonly amendments: readonly OriginAmendmentCandidate[];
}

export interface OriginTranscriptionRelationship {
  readonly relationshipId: string;
  readonly type: "transcription_of";
  readonly transcriptSourceId: string;
  readonly artifactSourceId: string;
  readonly reviewState: "needs_review";
  readonly reviewRequirement: "page_level";
}

export interface StructuredOriginEvidenceReport {
  readonly recipes: readonly StructuredOriginRecipeRecord[];
  readonly unassignedSourceRecords: readonly UnassignedOriginSourceRecord[];
  readonly unassignedAmendments: readonly UnassignedOriginAmendmentCandidate[];
  readonly sourcesWithTranscripts: readonly {
    sourceId: string;
    relativePath: string;
    authorityRank: number;
    transcriptSourceId: string;
    relationshipId: string;
    reviewState: "needs_review";
    reviewRequirement: "page_level";
  }[];
  readonly needsTranscription: readonly {
    sourceId: string;
    relativePath: string;
    authorityRank: number;
    reason: "DOCX_HAS_NO_TEXT" | "PDF_HAS_NO_RELIABLE_TEXT_LAYER" | "TEXT_SOURCE_IS_EMPTY";
  }[];
  readonly summary: {
    recipeRecords: number;
    recipesWithStructuredRecords: number;
    quantityCandidates: number;
    methodCandidates: number;
    latestCompiledQuantityCandidates: number;
    latestCompiledMethodCandidates: number;
    amendmentCandidates: number;
    unassignedAmendmentCandidates: number;
    unassignedSources: number;
    unassignedQuantityCandidates: number;
    unassignedMethodCandidates: number;
    ownerAssignedSections: number;
    ownerAssignedSources: number;
    ownerAssignedQuantityCandidates: number;
    ownerAssignedMethodCandidates: number;
    sourcesWithTranscripts: number;
    needsTranscription: number;
  };
}

function compareText(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

function compiledRevision(relativePath: string): CompiledRecipePageRecord["compiledRevision"] {
  const match = /(?:^|\/)[^/]*-v(\d+)-(\d{4}-\d{2}-\d{2})\.pdf$/u.exec(relativePath);
  if (match === null) return null;
  return {
    versionNumber: Number(match[1]),
    date: match[2],
    sourceReference: relativePath,
  };
}

function parseQuantityLine({
  line,
  sourceId,
  sourceLocator,
  authorityRank,
  ordinal,
  lineNumberRequired,
}: {
  line: string;
  sourceId: string;
  sourceLocator: string;
  authorityRank: number;
  ordinal: number;
  lineNumberRequired: boolean;
}): StructuredOriginQuantityCandidate | null {
  const trimmed = line.trim();
  const amount = "(?:[0-9]+(?:\\.[0-9]+)?(?:/[0-9]+)?|[½¼¾]|ครึ่ง|ปลาย)";
  const unit = "[^\\s\\d][^\\s()]*";
  const pattern = lineNumberRequired
    ? new RegExp(`^(\\d+)\\s+(.+?)\\s{2,}(${amount})\\s*(${unit})\\s*$`, "u")
    : new RegExp(`^(?:(\\d+)\\s+)?(.+?)\\s{2,}(${amount})\\s*(${unit})\\s*$`, "u");
  let match = pattern.exec(trimmed);
  if (match === null && !lineNumberRequired) {
    match = new RegExp(
      `^(?:(\\d+)\\s+)?(.+?)\\s+(${amount})\\s*(${unit})(?:\\s*\\(.*\\))?\\s*$`,
      "u",
    ).exec(trimmed);
  }
  if (match === null) return null;
  const [, lineNumberText, ingredientText, amountText, unitToken] = match;
  if (ingredientText === undefined || amountText === undefined || unitToken === undefined ||
    ingredientText === "วัตถุดิบ" || ingredientText === "รายการ") return null;
  return {
    evidenceId: `${sourceId}:${sourceLocator}:quantity:${ordinal}`,
    sourceId,
    sourceLocator,
    authorityRank,
    reviewState: "needs_review",
    rawText: line,
    lineNumberText: lineNumberText ?? null,
    ingredientText: ingredientText.replace(/^[-•]\s*/u, ""),
    amountText,
    unitToken,
  };
}

export function parseCompiledRecipePage({
  recipeCode,
  artifact,
  sourceLocator,
  rawText,
}: {
  recipeCode: string;
  artifact: OriginArtifact;
  sourceLocator: string;
  rawText: string;
}): CompiledRecipePageRecord | null {
  if (artifact.sourceClass !== "compiled_reference") return null;
  const lines = rawText.split("\n");
  const hasStandaloneHeader = lines.some((line) => line.trim() === recipeCode) ||
    rawText.includes(`${recipeCode} · สูตรที่`);
  const bomStart = lines.findIndex((line) => line.includes("ส่วนผสม (BOM)"));
  const methodStart = lines.findIndex((line) => line.includes("ขั้นตอนการทำ"));
  if (!hasStandaloneHeader || bomStart < 0 || methodStart <= bomStart) return null;

  const quantities = lines.slice(bomStart + 1, methodStart)
    .map((line, index) => parseQuantityLine({
      line,
      sourceId: artifact.sourceId,
      sourceLocator,
      authorityRank: artifact.authorityRank,
      ordinal: index + 1,
      lineNumberRequired: true,
    }))
    .filter((candidate): candidate is StructuredOriginQuantityCandidate => candidate !== null);

  const approvalStart = lines.findIndex((line, index) => index > methodStart && line.includes("อนุมัติโดย"));
  const methodEnd = approvalStart < 0 ? lines.length : approvalStart;
  const methodSteps = lines.slice(methodStart + 1, methodEnd)
    .filter((line) => line.trim().length > 0 && !line.includes("ยังไม่ได้กรอกขั้นตอน"))
    .map((line, index): StructuredOriginMethodCandidate => ({
      evidenceId: `${artifact.sourceId}:${sourceLocator}:method:${index + 1}`,
      sourceId: artifact.sourceId,
      sourceLocator,
      authorityRank: artifact.authorityRank,
      reviewState: "needs_review",
      rawText: line,
      sequence: Number(/^\s*(\d+)[.)]/u.exec(line)?.[1] ?? NaN) || null,
    }));

  const batch = /\bbatch\s+([0-9]+(?:\.[0-9]+)?)\s+([^\s]+)/u.exec(rawText);
  const yieldEvidence = batch === null ? null : {
    evidenceId: `${artifact.sourceId}:${sourceLocator}:yield`,
    sourceId: artifact.sourceId,
    sourceLocator,
    authorityRank: artifact.authorityRank,
    reviewState: "needs_review" as const,
    rawText: batch[0],
    amountText: batch[1],
    unitToken: batch[2],
  };
  return {
    recordId: `${artifact.sourceId}:${sourceLocator}:${recipeCode}`,
    recipeCode,
    sourceId: artifact.sourceId,
    sourceLocator,
    authorityRank: artifact.authorityRank,
    sourceClass: "compiled_reference",
    compiledRevision: compiledRevision(artifact.relativePath),
    selectedAsLatestCompiledBaseline: false,
    rawText,
    quantities,
    methodSteps,
    methodStageState: "unassigned",
    yieldEvidence,
  };
}

function recipeCodesFromTranscriptLine(line: string): string[] {
  const codes = new Set<string>();
  const fullPattern = /\b((?:S?RCP)-(\d+[A-Z]?(?:-[A-Z]+)?))((?:\/[0-9]+[A-Z]?(?:-[A-Z]+)?)*)/gu;
  for (const match of line.matchAll(fullPattern)) {
    const fullCode = match[1];
    const prefix = fullCode.slice(0, fullCode.indexOf("-") + 1);
    codes.add(fullCode);
    for (const suffix of (match[3] ?? "").split("/").filter(Boolean)) codes.add(`${prefix}${suffix}`);
  }
  return [...codes];
}

function amendmentKind(sectionHeading: string): OriginAmendmentCandidate["amendmentKind"] {
  return sectionHeading.startsWith("A1.")
    ? "remove_ingredient"
    : sectionHeading.startsWith("A2.")
      ? "add_ingredient"
      : sectionHeading.startsWith("A3.")
        ? "change_quantity"
        : sectionHeading.startsWith("A4.")
          ? "replace_ingredient"
          : sectionHeading.startsWith("A5.")
            ? "full_recipe"
            : sectionHeading.startsWith("B.")
              ? "unit_annotation"
              : sectionHeading.startsWith("C.")
                ? "method_addition"
                : sectionHeading.startsWith("D")
                  ? "ambiguity"
                  : "other";
}

function markdownCells(line: string): string[] {
  return line.startsWith("|")
    ? line.slice(1, line.endsWith("|") ? -1 : undefined).split("|").map((cell) => cell.trim())
    : [];
}

function transcriptAmendments({
  artifact,
  extraction,
  catalogCodes,
}: {
  artifact: OriginArtifact;
  extraction: Extract<OriginArtifactExtraction, { status: "extracted" }>;
  catalogCodes: ReadonlySet<string>;
}): { assigned: OriginAmendmentCandidate[]; unassigned: UnassignedOriginAmendmentCandidate[] } {
  const assigned: OriginAmendmentCandidate[] = [];
  const unassigned: UnassignedOriginAmendmentCandidate[] = [];
  for (const block of extraction.blocks) {
    let sectionHeading = "unclassified";
    let contextCodes: string[] = [];
    for (const [lineIndex, line] of block.rawText.split("\n").entries()) {
      const heading = /^#{2,4}\s+(.+)$/u.exec(line);
      if (heading !== null) {
        sectionHeading = heading[1].trim();
        contextCodes = recipeCodesFromTranscriptLine(sectionHeading).filter((recipeCode) =>
          catalogCodes.has(recipeCode));
        continue;
      }
      if (/^---+$/u.test(line.trim())) {
        contextCodes = [];
        continue;
      }
      if (line.trim().length === 0 || line.trim() === "```") continue;
      const explicitCodes = recipeCodesFromTranscriptLine(line).filter((recipeCode) =>
        catalogCodes.has(recipeCode));
      const mayCarryContext = !line.trim().startsWith("|") &&
        (sectionHeading.startsWith("A5.") || sectionHeading.startsWith("C.") || /^\*\*หน้า/u.test(line.trim()));
      if (explicitCodes.length > 0 && mayCarryContext) contextCodes = explicitCodes;
      const targetCodes = explicitCodes.length > 0 ? explicitCodes : contextCodes;
      for (const recipeCode of targetCodes) {
        if (!catalogCodes.has(recipeCode)) continue;
        assigned.push({
          evidenceId: `${artifact.sourceId}:${block.sourceLocator}:amendment:${lineIndex + 1}:${recipeCode}`,
          recipeCode,
          sourceId: artifact.sourceId,
          sourceLocator: `${block.sourceLocator}:line:${lineIndex + 1}`,
          authorityRank: artifact.authorityRank,
          reviewState: "needs_review",
          sectionHeading,
          amendmentKind: amendmentKind(sectionHeading),
          rawCells: markdownCells(line),
          rawText: line,
        });
      }
      const cells = markdownCells(line);
      const isTableDivider = cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/u.test(cell));
      const isTableHeader = cells.some((cell) => ["หน้า", "รายการ", "สูตร", "เดิม", "ใหม่"].includes(cell));
      if (targetCodes.length === 0 && sectionHeading.startsWith("B.") && cells.length > 0 &&
        !isTableDivider && !isTableHeader) {
        unassigned.push({
          evidenceId: `${artifact.sourceId}:${block.sourceLocator}:unassigned-amendment:${lineIndex + 1}`,
          sourceId: artifact.sourceId,
          sourceLocator: `${block.sourceLocator}:line:${lineIndex + 1}`,
          authorityRank: artifact.authorityRank,
          reviewState: "needs_review",
          sectionHeading,
          amendmentKind: "unit_annotation",
          rawCells: cells,
          rawText: line,
          assignmentState: "owner_review_required",
        });
      }
    }
  }
  return { assigned, unassigned };
}

function unassignedDocxRecord({
  artifact,
  extraction,
  blocks = extraction.blocks,
  candidateRecipeCodes,
}: {
  artifact: OriginArtifact;
  extraction: Extract<OriginArtifactExtraction, { status: "extracted" }>;
  blocks?: readonly ExtractedOriginBlock[];
  candidateRecipeCodes: readonly string[];
}): UnassignedOriginSourceRecord {
  const quantityCandidates = blocks
    .map((block, index) => parseQuantityLine({
      line: block.rawText,
      sourceId: artifact.sourceId,
      sourceLocator: block.sourceLocator,
      authorityRank: artifact.authorityRank,
      ordinal: index + 1,
      lineNumberRequired: false,
    }))
    .filter((candidate): candidate is StructuredOriginQuantityCandidate => candidate !== null);
  const methodCandidates: StructuredOriginMethodCandidate[] = [];
  let inMethodSection = false;
  for (const block of blocks) {
    const text = block.rawText.trim();
    if (/^(?:วัตถุดิบ|ส่วนผสม|เครื่องปรุง)/u.test(text) || /^SOP:/u.test(text)) {
      inMethodSection = false;
      continue;
    }
    if (/^(?:วิธีทำ|วิธีการทำ|ขั้นตอน|การจัดเสิร์ฟ)/u.test(text) ||
      /ขั้นตอนการทำ/u.test(text)) {
      inMethodSection = true;
      continue;
    }
    if (!inMethodSection || text.length === 0) continue;
    methodCandidates.push({
      evidenceId: `${artifact.sourceId}:${block.sourceLocator}:method`,
      sourceId: artifact.sourceId,
      sourceLocator: block.sourceLocator,
      authorityRank: artifact.authorityRank,
      reviewState: "needs_review",
      rawText: block.rawText,
      sequence: Number(/^(\d+)[.)]/u.exec(text)?.[1] ?? NaN) || null,
    });
  }
  return {
    sourceId: artifact.sourceId,
    relativePath: artifact.relativePath,
    authorityRank: artifact.authorityRank,
    assignmentState: "owner_review_required",
    candidateRecipeCodes: [...candidateRecipeCodes].sort(compareText),
    rawBlocks: blocks.map(({ sourceLocator, rawText }) => ({ sourceLocator, rawText })),
    quantityCandidates,
    methodCandidates,
  };
}

function tableCell(sourceLocator: string): {
  table: number;
  row: number;
  cell: number;
} | null {
  const match = /^table:(\d+)\/row:(\d+)\/cell:(\d+)$/u.exec(sourceLocator);
  return match === null ? null : {
    table: Number(match[1]),
    row: Number(match[2]),
    cell: Number(match[3]),
  };
}

function ownerDocxQuantities({
  artifact,
  blocks,
}: {
  artifact: OriginArtifact;
  blocks: readonly ExtractedOriginBlock[];
}): StructuredOriginQuantityCandidate[] {
  const candidates: StructuredOriginQuantityCandidate[] = [];
  const tableRows = new Map<string, Map<number, ExtractedOriginBlock>>();
  for (const block of blocks) {
    const cell = tableCell(block.sourceLocator);
    if (cell === null) continue;
    const row = tableRows.get(`${cell.table}:${cell.row}`) ?? new Map<number, ExtractedOriginBlock>();
    row.set(cell.cell, block);
    tableRows.set(`${cell.table}:${cell.row}`, row);
  }

  let ordinal = 0;
  for (const [rowKey, cells] of tableRows) {
    const ingredient = cells.get(1)?.rawText.trim();
    const quantity = cells.get(2)?.rawText.trim();
    if (ingredient === undefined || quantity === undefined) continue;
    const candidate = parseQuantityLine({
      line: `${ingredient}  ${quantity}`,
      sourceId: artifact.sourceId,
      sourceLocator: `table:${rowKey.replace(":", "/row:")}`,
      authorityRank: artifact.authorityRank,
      ordinal: ordinal + 1,
      lineNumberRequired: false,
    });
    if (candidate === null) continue;
    ordinal += 1;
    candidates.push(candidate);
  }

  for (const block of blocks) {
    if (tableCell(block.sourceLocator) !== null) continue;
    const candidate = parseQuantityLine({
      line: block.rawText,
      sourceId: artifact.sourceId,
      sourceLocator: block.sourceLocator,
      authorityRank: artifact.authorityRank,
      ordinal: ordinal + 1,
      lineNumberRequired: false,
    });
    if (candidate === null) continue;
    ordinal += 1;
    candidates.push(candidate);
  }
  return candidates;
}

function ownerDocxMethods({
  artifact,
  blocks,
}: {
  artifact: OriginArtifact;
  blocks: readonly ExtractedOriginBlock[];
}): StructuredOriginMethodCandidate[] {
  const methods: StructuredOriginMethodCandidate[] = [];
  let inMethodSection = false;
  for (const block of blocks) {
    if (tableCell(block.sourceLocator) !== null) continue;
    const text = block.rawText.trim();
    if (/^(?:วัตถุดิบ|ส่วนผสม|เครื่องปรุง)/u.test(text) || /^SOP:/u.test(text)) {
      inMethodSection = false;
      continue;
    }
    if (/^(?:วิธีทำ|วิธีการทำ|ขั้นตอน|การจัดเสิร์ฟ|การเตรียม)/u.test(text) ||
      /ขั้นตอนการทำ/u.test(text)) {
      inMethodSection = true;
      continue;
    }
    if (/^\*{0,2}\d+\.\s*เมนู/u.test(text)) {
      inMethodSection = true;
      continue;
    }
    if (!inMethodSection || text.length === 0) continue;
    methods.push({
      evidenceId: `${artifact.sourceId}:${block.sourceLocator}:method`,
      sourceId: artifact.sourceId,
      sourceLocator: block.sourceLocator,
      authorityRank: artifact.authorityRank,
      reviewState: "needs_review",
      rawText: block.rawText,
      sequence: Number(/^(\d+)[.)]/u.exec(text)?.[1] ?? NaN) || null,
    });
  }
  return methods;
}

function ownerDocxSectionRecord({
  artifact,
  decision,
  blocks,
}: {
  artifact: OriginArtifact;
  decision: OwnerSourceIdentityDecision;
  blocks: readonly ExtractedOriginBlock[];
}): OwnerDocxSectionRecord {
  return {
    recordId: `${artifact.sourceId}:${decision.decisionId}:${decision.recipeCode}`,
    recipeCode: decision.recipeCode,
    sourceId: artifact.sourceId,
    sourceLocator: decision.endSourceLocatorExclusive === null
      ? `${decision.startSourceLocator}..end`
      : `${decision.startSourceLocator}..${decision.endSourceLocatorExclusive}`,
    authorityRank: artifact.authorityRank,
    sourceClass: "owner_docx",
    compiledRevision: null,
    selectedAsLatestCompiledBaseline: false,
    identityDecisionId: decision.decisionId,
    identityReviewState: decision.identityReviewState,
    identityDecidedAt: decision.decidedAt,
    sourceRole: decision.sourceRole,
    rawText: blocks.map(({ rawText }) => rawText).join("\n"),
    quantities: ownerDocxQuantities({ artifact, blocks }),
    methodSteps: ownerDocxMethods({ artifact, blocks }),
    methodStageState: "unassigned",
    yieldEvidence: null,
  };
}

function ownerDocxAssignments({
  artifacts,
  extractions,
  catalogCodes,
  decisions,
}: {
  artifacts: readonly OriginArtifact[];
  extractions: readonly OriginArtifactExtraction[];
  catalogCodes: ReadonlySet<string>;
  decisions: readonly OwnerSourceIdentityDecision[];
}): {
  records: OwnerDocxSectionRecord[];
  assignedBlockIndexesBySource: Map<string, Set<number>>;
} {
  if (new Set(decisions.map(({ decisionId }) => decisionId)).size !== decisions.length) {
    throw new Error("DUPLICATE_OWNER_SOURCE_DECISION_ID");
  }
  const artifactById = new Map(artifacts.map((artifact) => [artifact.sourceId, artifact]));
  const extractionById = new Map(extractions.map((extraction) => [extraction.sourceId, extraction]));
  const records: OwnerDocxSectionRecord[] = [];
  const assignedBlockIndexesBySource = new Map<string, Set<number>>();

  for (const decision of decisions) {
    const artifact = artifactById.get(decision.sourceId);
    const extraction = extractionById.get(decision.sourceId);
    if (artifact?.sourceClass !== "owner_docx" || extraction?.status !== "extracted" ||
      !catalogCodes.has(decision.recipeCode) || decision.identityReviewState !== "verified") {
      throw new Error(`INVALID_OWNER_SOURCE_DECISION:${decision.decisionId}`);
    }
    if (artifact.sha256 !== decision.sourceSha256) {
      throw new Error(`OWNER_SOURCE_DECISION_HASH_MISMATCH:${decision.decisionId}`);
    }
    const start = extraction.blocks.findIndex(({ sourceLocator }) =>
      sourceLocator === decision.startSourceLocator);
    const end = decision.endSourceLocatorExclusive === null
      ? extraction.blocks.length
      : extraction.blocks.findIndex(({ sourceLocator }) =>
        sourceLocator === decision.endSourceLocatorExclusive);
    if (start < 0 || end < 0 || end <= start) {
      throw new Error(`OWNER_SOURCE_DECISION_BOUNDARY_NOT_FOUND:${decision.decisionId}`);
    }
    const blocks = extraction.blocks.slice(start, end);
    records.push(ownerDocxSectionRecord({ artifact, decision, blocks }));
    const assigned = assignedBlockIndexesBySource.get(decision.sourceId) ?? new Set<number>();
    for (let index = start; index < end; index += 1) assigned.add(index);
    assignedBlockIndexesBySource.set(decision.sourceId, assigned);
  }

  return {
    records: records.sort((left, right) =>
      compareText(left.recipeCode, right.recipeCode) ||
      left.authorityRank - right.authorityRank ||
      compareText(left.identityDecisionId, right.identityDecisionId)),
    assignedBlockIndexesBySource,
  };
}

export function structureOriginRecipeEvidence({
  artifacts,
  extractions,
  relationships = [],
  coverageEntries,
  ownerSourceIdentityDecisions = [],
}: {
  artifacts: readonly OriginArtifact[];
  extractions: readonly OriginArtifactExtraction[];
  relationships?: readonly OriginTranscriptionRelationship[];
  coverageEntries: readonly OriginCoverageEntry[];
  ownerSourceIdentityDecisions?: readonly OwnerSourceIdentityDecision[];
}): StructuredOriginEvidenceReport {
  const artifactById = new Map(artifacts.map((artifact) => [artifact.sourceId, artifact]));
  const extractionById = new Map(extractions.map((extraction) => [extraction.sourceId, extraction]));
  const catalogCodes = new Set(coverageEntries.map(({ recipeCode }) => recipeCode));
  const transcriptResults = artifacts
    .filter(({ sourceClass }) => sourceClass === "handwriting_transcript")
    .flatMap((artifact) => {
      const extraction = extractionById.get(artifact.sourceId);
      return extraction?.status === "extracted"
        ? [transcriptAmendments({ artifact, extraction, catalogCodes })]
        : [];
    });
  const amendments = transcriptResults.flatMap(({ assigned }) => assigned);
  const unassignedAmendments = transcriptResults.flatMap(({ unassigned }) => unassigned);
  const ownerAssignments = ownerDocxAssignments({
    artifacts,
    extractions,
    catalogCodes,
    decisions: ownerSourceIdentityDecisions,
  });
  const ownerRecordsByRecipe = new Map<string, OwnerDocxSectionRecord[]>();
  for (const record of ownerAssignments.records) {
    const records = ownerRecordsByRecipe.get(record.recipeCode) ?? [];
    records.push(record);
    ownerRecordsByRecipe.set(record.recipeCode, records);
  }

  const recipes = [...coverageEntries]
    .sort((left, right) => compareText(left.recipeCode, right.recipeCode))
    .map(({ recipeCode, recipeName, evidence }): StructuredOriginRecipeRecord => {
      const parsedSourceRecords = evidence.flatMap(({ sourceId, sourceLocator }) => {
        const artifact = artifactById.get(sourceId);
        const extraction = extractionById.get(sourceId);
        if (artifact === undefined || extraction?.status !== "extracted") return [];
        const block = extraction.blocks.find((candidate) => candidate.sourceLocator === sourceLocator);
        if (block === undefined) return [];
        const record = parseCompiledRecipePage({ recipeCode, artifact, sourceLocator, rawText: block.rawText });
        return record === null ? [] : [record];
      }).sort((left, right) =>
        (right.compiledRevision?.versionNumber ?? -1) - (left.compiledRevision?.versionNumber ?? -1) ||
        compareText(right.compiledRevision?.date ?? "", left.compiledRevision?.date ?? "") ||
        compareText(left.sourceId, right.sourceId) || compareText(left.sourceLocator, right.sourceLocator));
      const latestRecordId = parsedSourceRecords.find(({ compiledRevision: revision }) => revision !== null)?.recordId ?? null;
      const compiledSourceRecords = parsedSourceRecords.map((record) => ({
        ...record,
        selectedAsLatestCompiledBaseline: record.recordId === latestRecordId,
      }));
      const sourceRecords: StructuredOriginSourceRecord[] = [
        ...(ownerRecordsByRecipe.get(recipeCode) ?? []),
        ...compiledSourceRecords,
      ].sort((left, right) =>
        left.authorityRank - right.authorityRank ||
        (left.sourceClass === "owner_docx" && right.sourceClass === "owner_docx"
          ? compareText(left.identityDecisionId, right.identityDecisionId)
          : left.sourceClass === "compiled_reference" && right.sourceClass === "compiled_reference"
            ? (right.compiledRevision?.versionNumber ?? -1) - (left.compiledRevision?.versionNumber ?? -1) ||
              compareText(right.compiledRevision?.date ?? "", left.compiledRevision?.date ?? "")
            : compareText(left.sourceClass, right.sourceClass)) ||
        compareText(left.sourceId, right.sourceId));
      return {
        recipeCode,
        recipeName,
        sourceRecords,
        amendments: amendments
          .filter((amendment) => amendment.recipeCode === recipeCode)
          .sort((left, right) => left.authorityRank - right.authorityRank ||
            compareText(left.sourceLocator, right.sourceLocator)),
      };
    });

  const candidateCodesBySource = new Map<string, Set<string>>();
  for (const entry of coverageEntries) {
    for (const suggestion of entry.suggestions) {
      const codes = candidateCodesBySource.get(suggestion.sourceId) ?? new Set<string>();
      suggestion.candidateRecipeCodes.forEach((code) => codes.add(code));
      candidateCodesBySource.set(suggestion.sourceId, codes);
    }
  }
  const unassignedSourceRecords = artifacts
    .filter(({ sourceClass }) => sourceClass === "owner_docx")
    .flatMap((artifact) => {
      const extraction = extractionById.get(artifact.sourceId);
      if (extraction?.status !== "extracted") return [];
      const assignedIndexes = ownerAssignments.assignedBlockIndexesBySource.get(artifact.sourceId) ?? new Set<number>();
      const unassignedBlocks = extraction.blocks.filter((_, index) => !assignedIndexes.has(index));
      if (unassignedBlocks.length === 0) return [];
      return [unassignedDocxRecord({
        artifact,
        extraction,
        blocks: unassignedBlocks,
        candidateRecipeCodes: [...(candidateCodesBySource.get(artifact.sourceId) ?? [])],
      })];
    })
    .sort((left, right) => compareText(left.sourceId, right.sourceId));

  const relationshipsByArtifact = new Map<string, OriginTranscriptionRelationship[]>();
  for (const relationship of relationships) {
    const artifactRelationships = relationshipsByArtifact.get(relationship.artifactSourceId) ?? [];
    artifactRelationships.push(relationship);
    relationshipsByArtifact.set(relationship.artifactSourceId, artifactRelationships);
  }
  const sourcesWithTranscripts = artifacts.flatMap((artifact) => {
    const artifactRelationships = relationshipsByArtifact.get(artifact.sourceId) ?? [];
    if (artifact.sourceClass !== "kitchen_scan" || artifactRelationships.length !== 1) return [];
    const [relationship] = artifactRelationships;
    const transcript = artifactById.get(relationship.transcriptSourceId);
    const transcriptExtraction = extractionById.get(relationship.transcriptSourceId);
    if (transcript?.sourceClass !== "handwriting_transcript" || transcriptExtraction?.status !== "extracted") {
      return [];
    }
    return [{
      sourceId: artifact.sourceId,
      relativePath: artifact.relativePath,
      authorityRank: artifact.authorityRank,
      transcriptSourceId: relationship.transcriptSourceId,
      relationshipId: relationship.relationshipId,
      reviewState: relationship.reviewState,
      reviewRequirement: relationship.reviewRequirement,
    }];
  }).sort((left, right) => left.authorityRank - right.authorityRank || compareText(left.sourceId, right.sourceId));
  const sourceIdsWithTranscripts = new Set(sourcesWithTranscripts.map(({ sourceId }) => sourceId));

  const needsTranscription = extractions.flatMap((extraction) => {
    if (extraction.status !== "needs_transcription" || sourceIdsWithTranscripts.has(extraction.sourceId)) return [];
    const artifact = artifactById.get(extraction.sourceId);
    return artifact === undefined ? [] : [{
      sourceId: artifact.sourceId,
      relativePath: artifact.relativePath,
      authorityRank: artifact.authorityRank,
      reason: extraction.reason,
    }];
  }).sort((left, right) => left.authorityRank - right.authorityRank || compareText(left.sourceId, right.sourceId));

  const sourceRecords = recipes.flatMap((recipe) => recipe.sourceRecords);
  const latestCompiledRecords = sourceRecords.filter(({ selectedAsLatestCompiledBaseline }) =>
    selectedAsLatestCompiledBaseline);
  const ownerAssignedSources = new Set(ownerAssignments.records.map(({ sourceId }) => sourceId));
  return {
    recipes,
    unassignedSourceRecords,
    unassignedAmendments,
    sourcesWithTranscripts,
    needsTranscription,
    summary: {
      recipeRecords: sourceRecords.length,
      recipesWithStructuredRecords: recipes.filter((recipe) => recipe.sourceRecords.length > 0).length,
      quantityCandidates: sourceRecords.reduce((sum, record) => sum + record.quantities.length, 0),
      methodCandidates: sourceRecords.reduce((sum, record) => sum + record.methodSteps.length, 0),
      latestCompiledQuantityCandidates: latestCompiledRecords.reduce((sum, record) =>
        sum + record.quantities.length, 0),
      latestCompiledMethodCandidates: latestCompiledRecords.reduce((sum, record) =>
        sum + record.methodSteps.length, 0),
      amendmentCandidates: amendments.length,
      unassignedAmendmentCandidates: unassignedAmendments.length,
      unassignedSources: unassignedSourceRecords.length,
      unassignedQuantityCandidates: unassignedSourceRecords.reduce((sum, record) =>
        sum + record.quantityCandidates.length, 0),
      unassignedMethodCandidates: unassignedSourceRecords.reduce((sum, record) =>
        sum + record.methodCandidates.length, 0),
      ownerAssignedSections: ownerAssignments.records.length,
      ownerAssignedSources: ownerAssignedSources.size,
      ownerAssignedQuantityCandidates: ownerAssignments.records.reduce((sum, record) =>
        sum + record.quantities.length, 0),
      ownerAssignedMethodCandidates: ownerAssignments.records.reduce((sum, record) =>
        sum + record.methodSteps.length, 0),
      sourcesWithTranscripts: sourcesWithTranscripts.length,
      needsTranscription: needsTranscription.length,
    },
  };
}
