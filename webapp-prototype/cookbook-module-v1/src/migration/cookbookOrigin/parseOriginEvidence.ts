import type {
  LegacyDerivedQuantityEvidence,
  OriginArtifact,
  OriginConflict,
  OriginEvidenceDocument,
  OriginEvidenceField,
  OriginMethodEvidence,
  OriginQuantityEvidence,
  OriginRecipeRecord,
  OriginReviewState,
  OriginSourceClass,
} from "./types.ts";

function invalid(): never {
  throw new Error("INVALID_ORIGIN_EVIDENCE");
}

function recordValue(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function exactKeys(record: Record<string, unknown>, expected: readonly string[]): void {
  const keys = Reflect.ownKeys(record);
  if (keys.length !== expected.length || keys.some((key) =>
    typeof key !== "string" || !expected.includes(key))) invalid();
}

function arrayValue<T>(value: unknown, parse: (entry: unknown) => T): T[] {
  if (!Array.isArray(value)) invalid();
  return value.map(parse);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : invalid();
}

function meaningfulRawText(value: unknown): string {
  const text = stringValue(value);
  return text.trim().length > 0 ? text : invalid();
}

function identity(value: unknown): string {
  const text = stringValue(value);
  const hasControlCharacter = [...text].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || (code >= 127 && code <= 159);
  });
  return text.length > 0 && text === text.trim() && !hasControlCharacter
    ? text
    : invalid();
}

function nullableRawText(value: unknown): string | null {
  return value === null ? null : meaningfulRawText(value);
}

function authorityRank(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5
    ? value
    : invalid();
}

function nonNegativeInteger(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : invalid();
}

function positiveInteger(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : invalid();
}

function reviewState(value: unknown): OriginReviewState {
  return value === "unreviewed" || value === "needs_review" ||
    value === "verified" || value === "rejected"
    ? value
    : invalid();
}

function sourceClass(value: unknown): OriginSourceClass {
  return value === "owner_docx" || value === "kitchen_scan" ||
    value === "handwriting_transcript" || value === "compiled_reference" ||
    value === "revision_ledger" || value === "derived_baseline"
    ? value
    : invalid();
}

function parseArtifact(value: unknown): OriginArtifact {
  const record = recordValue(value);
  exactKeys(record, [
    "sourceId", "relativePath", "mediaType", "byteLength", "sha256", "sourceClass", "authorityRank",
  ]);
  const hash = stringValue(record.sha256);
  if (!/^[a-f0-9]{64}$/u.test(hash)) invalid();
  return {
    sourceId: identity(record.sourceId),
    relativePath: identity(record.relativePath),
    mediaType: identity(record.mediaType),
    byteLength: nonNegativeInteger(record.byteLength),
    sha256: hash,
    sourceClass: sourceClass(record.sourceClass),
    authorityRank: authorityRank(record.authorityRank),
  };
}

function parseEvidenceBase(record: Record<string, unknown>): OriginEvidenceField {
  return {
    evidenceId: identity(record.evidenceId),
    sourceId: identity(record.sourceId),
    sourceLocator: identity(record.sourceLocator),
    rawText: meaningfulRawText(record.rawText),
    exactTranscription: nullableRawText(record.exactTranscription),
    authorityRank: authorityRank(record.authorityRank),
    reviewState: reviewState(record.reviewState),
  };
}

function parseQuantity(value: unknown): OriginQuantityEvidence {
  const record = recordValue(value);
  exactKeys(record, [
    "evidenceId", "evidenceKind", "sourceId", "sourceLocator", "rawText", "exactTranscription",
    "authorityRank", "reviewState", "amountText", "unitToken",
  ]);
  if (record.evidenceKind !== "origin_quantity") invalid();
  return {
    ...parseEvidenceBase(record),
    evidenceKind: "origin_quantity",
    amountText: meaningfulRawText(record.amountText),
    unitToken: meaningfulRawText(record.unitToken),
  };
}

function parseMethod(value: unknown): OriginMethodEvidence {
  const record = recordValue(value);
  exactKeys(record, [
    "evidenceId", "evidenceKind", "sourceId", "sourceLocator", "rawText", "exactTranscription",
    "authorityRank", "reviewState", "sequence",
  ]);
  if (record.evidenceKind !== "origin_method") invalid();
  return {
    ...parseEvidenceBase(record),
    evidenceKind: "origin_method",
    sequence: positiveInteger(record.sequence),
  };
}

function parseLegacyQuantity(value: unknown): LegacyDerivedQuantityEvidence {
  const record = recordValue(value);
  exactKeys(record, [
    "evidenceId", "evidenceKind", "sourceId", "sourceLocator", "rawText", "exactTranscription",
    "authorityRank", "reviewState", "amountText", "unitToken", "lineageState",
  ]);
  if (record.evidenceKind !== "legacy_derived_quantity" ||
    record.lineageState !== "legacy_derived_untraced") invalid();
  return {
    ...parseEvidenceBase(record),
    evidenceKind: "legacy_derived_quantity",
    amountText: meaningfulRawText(record.amountText),
    unitToken: meaningfulRawText(record.unitToken),
    lineageState: "legacy_derived_untraced",
  };
}

function parseRecipe(value: unknown): OriginRecipeRecord {
  const record = recordValue(value);
  exactKeys(record, [
    "recordId", "explicitRecipeCode", "sourceId", "sourceLocator", "rawText", "exactTranscription",
    "authorityRank", "reviewState", "quantities", "methodSteps",
  ]);
  return {
    recordId: identity(record.recordId),
    explicitRecipeCode: record.explicitRecipeCode === null ? null : identity(record.explicitRecipeCode),
    sourceId: identity(record.sourceId),
    sourceLocator: identity(record.sourceLocator),
    rawText: meaningfulRawText(record.rawText),
    exactTranscription: nullableRawText(record.exactTranscription),
    authorityRank: authorityRank(record.authorityRank),
    reviewState: reviewState(record.reviewState),
    quantities: arrayValue(record.quantities, parseQuantity),
    methodSteps: arrayValue(record.methodSteps, parseMethod),
  };
}

function parseConflict(value: unknown): OriginConflict {
  const record = recordValue(value);
  exactKeys(record, ["conflictId", "field", "evidenceIds", "reason", "reviewState"]);
  const field = record.field;
  if (field !== "identity" && field !== "quantity" && field !== "method" && field !== "component") {
    invalid();
  }
  return {
    conflictId: identity(record.conflictId),
    field,
    evidenceIds: arrayValue(record.evidenceIds, identity),
    reason: meaningfulRawText(record.reason),
    reviewState: reviewState(record.reviewState),
  };
}

function assertUnique(values: readonly string[]): void {
  if (new Set(values).size !== values.length) invalid();
}

export function parseOriginEvidence(value: unknown): OriginEvidenceDocument {
  const record = recordValue(value);
  exactKeys(record, ["schemaVersion", "artifacts", "recipes", "legacyDerivedQuantities", "conflicts"]);
  if (record.schemaVersion !== "1.0.0") invalid();

  const artifacts = arrayValue(record.artifacts, parseArtifact);
  const recipes = arrayValue(record.recipes, parseRecipe);
  const legacyDerivedQuantities = arrayValue(record.legacyDerivedQuantities, parseLegacyQuantity);
  const conflicts = arrayValue(record.conflicts, parseConflict);

  assertUnique(artifacts.map(({ sourceId }) => sourceId));
  assertUnique(recipes.map(({ recordId }) => recordId));
  assertUnique(conflicts.map(({ conflictId }) => conflictId));

  const evidence = [
    ...recipes.flatMap(({ quantities, methodSteps }) => [...quantities, ...methodSteps]),
    ...legacyDerivedQuantities,
  ];
  assertUnique(evidence.map(({ evidenceId }) => evidenceId));

  const sourceIds = new Set(artifacts.map(({ sourceId }) => sourceId));
  if (recipes.some(({ sourceId }) => !sourceIds.has(sourceId)) ||
    evidence.some(({ sourceId }) => !sourceIds.has(sourceId))) invalid();

  const evidenceIds = new Set(evidence.map(({ evidenceId }) => evidenceId));
  if (conflicts.some(({ evidenceIds: references }) =>
    references.length < 2 || references.some((evidenceId) => !evidenceIds.has(evidenceId)))) invalid();

  return {
    schemaVersion: "1.0.0",
    artifacts,
    recipes,
    legacyDerivedQuantities,
    conflicts,
  };
}
