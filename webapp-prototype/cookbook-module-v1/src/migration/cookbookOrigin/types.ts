export type OriginSourceClass =
  | "owner_docx"
  | "kitchen_scan"
  | "handwriting_transcript"
  | "compiled_reference"
  | "revision_ledger"
  | "derived_baseline";

export type OriginReviewState = "unreviewed" | "needs_review" | "verified" | "rejected";

export interface OriginArtifact {
  readonly sourceId: string;
  readonly relativePath: string;
  readonly mediaType: string;
  readonly byteLength: number;
  readonly sha256: string;
  readonly sourceClass: OriginSourceClass;
  readonly authorityRank: number;
}

export interface OriginEvidenceField {
  readonly evidenceId: string;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly rawText: string;
  readonly exactTranscription: string | null;
  readonly authorityRank: number;
  readonly reviewState: OriginReviewState;
}

export interface OriginQuantityEvidence extends OriginEvidenceField {
  readonly evidenceKind: "origin_quantity";
  readonly amountText: string;
  readonly unitToken: string;
}

export interface OriginMethodEvidence extends OriginEvidenceField {
  readonly evidenceKind: "origin_method";
  readonly sequence: number;
}

export interface LegacyDerivedQuantityEvidence extends OriginEvidenceField {
  readonly evidenceKind: "legacy_derived_quantity";
  readonly amountText: string;
  readonly unitToken: string;
  readonly lineageState: "legacy_derived_untraced";
}

export interface OriginRecipeRecord {
  readonly recordId: string;
  readonly explicitRecipeCode: string | null;
  readonly sourceId: string;
  readonly sourceLocator: string;
  readonly rawText: string;
  readonly exactTranscription: string | null;
  readonly authorityRank: number;
  readonly reviewState: OriginReviewState;
  readonly quantities: readonly OriginQuantityEvidence[];
  readonly methodSteps: readonly OriginMethodEvidence[];
}

export interface OriginConflict {
  readonly conflictId: string;
  readonly field: "identity" | "quantity" | "method" | "component";
  readonly evidenceIds: readonly string[];
  readonly reason: string;
  readonly reviewState: OriginReviewState;
}

export interface OriginEvidenceDocument {
  readonly schemaVersion: "1.0.0";
  readonly artifacts: readonly OriginArtifact[];
  readonly recipes: readonly OriginRecipeRecord[];
  readonly legacyDerivedQuantities: readonly LegacyDerivedQuantityEvidence[];
  readonly conflicts: readonly OriginConflict[];
}

export interface ExtractedOriginBlock extends OriginEvidenceField {
  readonly evidenceKind: "extracted_block";
}

export type OriginArtifactExtraction =
  | {
    readonly sourceId: string;
    readonly status: "extracted";
    readonly blocks: readonly ExtractedOriginBlock[];
  }
  | {
    readonly sourceId: string;
    readonly status: "needs_transcription";
    readonly reason: "DOCX_HAS_NO_TEXT" | "PDF_HAS_NO_RELIABLE_TEXT_LAYER" | "TEXT_SOURCE_IS_EMPTY";
    readonly blocks: readonly [];
  };
