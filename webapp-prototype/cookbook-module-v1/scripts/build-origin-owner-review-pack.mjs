import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function countBy(values, select) {
  const counts = new Map();
  for (const value of values) {
    const key = select(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Object.fromEntries([...counts.entries()].sort(([left], [right]) =>
    left.localeCompare(right, "en")));
}

function quantitySignals(recipe) {
  const comparison = recipe.compiledLegacyQuantityComparison ?? {
    comparisons: [],
    unmatchedLegacyRows: [],
  };
  return {
    exactSameValue: comparison.comparisons.filter(({ valueComparison }) =>
      valueComparison === "exact_same_value").length,
    storedValueDifference: comparison.comparisons.filter(({ valueComparison }) =>
      valueComparison === "stored_value_difference").length,
    unmatchedCompiledLines: comparison.comparisons.filter(({ matchState }) =>
      matchState === "unmatched_line_number").length,
    unmatchedLegacyRows: comparison.unmatchedLegacyRows.length,
  };
}

function assertNoWriteDryRun(dryRun) {
  if (
    dryRun.writeOperation !== "none"
    || dryRun.v6BytesChanged !== false
    || !Array.isArray(dryRun.appliedChanges)
    || dryRun.appliedChanges.length !== 0
  ) {
    throw new Error("OWNER_REVIEW_PACK_REQUIRES_NO_WRITE_DRY_RUN");
  }
}

export function buildOriginOwnerReviewPack({ reconciliation, dryRun, ocrCandidates }) {
  assertNoWriteDryRun(dryRun);
  const structuredOriginSha256 = reconciliation.inputHashes?.["structured-originSha256"];
  const ocrStructuredOriginSha256 = ocrCandidates.inputHashes?.structuredOriginSha256;
  if (structuredOriginSha256 !== ocrStructuredOriginSha256) {
    const manifestSha256 = reconciliation.inputHashes?.["origin-manifestSha256"];
    if (!manifestSha256 || manifestSha256 !== ocrCandidates.inputHashes?.manifestSha256) {
      throw new Error("OWNER_REVIEW_OCR_INPUT_HASH_MISMATCH");
    }
  }
  const recipeCodes = reconciliation.recipes.map(({ recipeCode }) => recipeCode);
  if (new Set(recipeCodes).size !== recipeCodes.length) {
    throw new Error("DUPLICATE_RECONCILIATION_RECIPE_CODE");
  }

  const indexedEntries = dryRun.unresolved.map((entry, index) => ({
    entryNumber: index + 1,
    ...entry,
  }));
  const knownRecipeCodes = new Set(recipeCodes);
  for (const entry of indexedEntries) {
    if (entry.recipeCode !== null && !knownRecipeCodes.has(entry.recipeCode)) {
      throw new Error(`UNKNOWN_RECIPE_CODE:${entry.recipeCode}`);
    }
  }
  const ocrBySourceId = new Map(ocrCandidates.sources.map((source) => [source.sourceId, source]));
  if (ocrBySourceId.size !== ocrCandidates.sources.length) {
    throw new Error("DUPLICATE_OCR_SOURCE_ID");
  }
  const transcriptionSourceIds = indexedEntries
    .filter(({ field }) => field === "origin_transcription")
    .map(({ evidence }) => evidence[0]?.sourceId);
  if (transcriptionSourceIds.some((sourceId) => sourceId === undefined) ||
    new Set(transcriptionSourceIds).size !== ocrBySourceId.size ||
    transcriptionSourceIds.some((sourceId) => !ocrBySourceId.has(sourceId))) {
    throw new Error("OCR_CANDIDATE_SOURCE_COVERAGE_MISMATCH");
  }
  for (const entry of indexedEntries.filter(({ field }) => field === "origin_transcription")) {
    const expectedSource = entry.evidence[0];
    const ocrSource = ocrBySourceId.get(expectedSource.sourceId);
    if (ocrSource.relativePath !== expectedSource.relativePath) {
      throw new Error(`OCR_CANDIDATE_SOURCE_IDENTITY_MISMATCH:${expectedSource.sourceId}`);
    }
    if (!/^[a-f0-9]{64}$/u.test(ocrSource.sourceSha256 ?? "")) {
      throw new Error(`OCR_CANDIDATE_SOURCE_HASH_REQUIRED:${expectedSource.sourceId}`);
    }
  }

  const recipeDecisionCards = [...reconciliation.recipes]
    .sort((left, right) => left.recipeCode.localeCompare(right.recipeCode, "en"))
    .map((recipe) => {
      const unresolvedEntries = indexedEntries.filter(({ recipeCode }) =>
        recipeCode === recipe.recipeCode);
      return {
        reviewCardId: `recipe:${recipe.recipeCode}`,
        recipeCode: recipe.recipeCode,
        recipeName: recipe.catalogRecipe?.name ?? null,
        decisionState: "pending_owner_review",
        originCoverageState: recipe.originCoverageState,
        unresolvedEntries,
        signals: {
          originNotFound: recipe.originCoverageState === "not_found",
          originHistoryRecords: recipe.originHistoryRecords?.length ?? 0,
          amendments: recipe.originAmendments?.length ?? 0,
          ...quantitySignals(recipe),
        },
      };
    });

  const globalDecisionCards = indexedEntries
    .filter(({ recipeCode }) => recipeCode === null)
    .sort((left, right) =>
      left.field.localeCompare(right.field, "en")
      || left.reason.localeCompare(right.reason, "en")
      || left.entryNumber - right.entryNumber)
    .map((entry, index) => {
      const sourceId = entry.evidence[0]?.sourceId;
      const ocrCandidate = entry.field === "origin_transcription" && sourceId !== undefined
        ? ocrBySourceId.get(sourceId)
        : undefined;
      return {
        reviewCardId: `global:${entry.field}:${String(index + 1).padStart(3, "0")}`,
        decisionState: "pending_owner_review",
        entryNumber: entry.entryNumber,
        field: entry.field,
        reason: entry.reason,
        evidence: entry.evidence,
        ...(ocrCandidate === undefined ? {} : { ocrCandidate }),
      };
    });

  const groupedEntryReferences = recipeDecisionCards.reduce((total, card) =>
    total + card.unresolvedEntries.length, 0) + globalDecisionCards.length;
  if (groupedEntryReferences !== indexedEntries.length) {
    throw new Error("UNRESOLVED_ENTRY_GROUPING_MISMATCH");
  }

  const allQuantitySignals = recipeDecisionCards.reduce((totals, card) => ({
    exactSameValue: totals.exactSameValue + card.signals.exactSameValue,
    storedValueDifference: totals.storedValueDifference + card.signals.storedValueDifference,
    unmatchedCompiledLines: totals.unmatchedCompiledLines + card.signals.unmatchedCompiledLines,
    unmatchedLegacyRows: totals.unmatchedLegacyRows + card.signals.unmatchedLegacyRows,
  }), {
    exactSameValue: 0,
    storedValueDifference: 0,
    unmatchedCompiledLines: 0,
    unmatchedLegacyRows: 0,
  });

  return {
    schemaVersion: "cookbook-origin-owner-review-pack-v1",
    policy: {
      automaticApproval: "forbidden",
      v6Mutation: "forbidden",
      rawOriginValues: "retained_without_unit_conversion",
      ingredientIdentity: "must_not_be_inferred_from_display_name",
      legacyDatabaseRole: "derived_untraced_comparison_evidence_only",
      ocrCandidates: "page_level_review_required_never_automatic",
    },
    summary: {
      rawUnresolvedEntries: indexedEntries.length,
      recipeDecisionCards: recipeDecisionCards.length,
      globalDecisionCards: globalDecisionCards.length,
      totalDecisionCards: recipeDecisionCards.length + globalDecisionCards.length,
      groupedEntryReferences,
      unresolvedFields: countBy(indexedEntries, ({ field }) => field),
      unresolvedReasons: countBy(indexedEntries, ({ reason }) => reason),
      quantityComparison: allQuantitySignals,
      ocrCandidates: ocrCandidates.summary,
    },
    recipeDecisionCards,
    globalDecisionCards,
  };
}

function parseArgs(argv) {
  const options = {};
  const allowed = new Set(["--reconciliation", "--dry-run", "--ocr-candidates", "--output"]);
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) {
      throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    }
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["reconciliation", "dry-run", "ocr-candidates", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [reconciliationBytes, dryRunBytes, ocrBytes] = await Promise.all([
    readFile(options.reconciliation),
    readFile(options["dry-run"]),
    readFile(options["ocr-candidates"]),
  ]);
  const reconciliation = JSON.parse(reconciliationBytes.toString("utf8"));
  const ocrCandidates = JSON.parse(ocrBytes.toString("utf8"));
  const pack = {
    ...buildOriginOwnerReviewPack({
      reconciliation,
      dryRun: JSON.parse(dryRunBytes.toString("utf8")),
      ocrCandidates,
    }),
    inputHashes: {
      reconciliationSha256: sha256(reconciliationBytes),
      dryRunSha256: sha256(dryRunBytes),
      ocrCandidatesSha256: sha256(ocrBytes),
    },
  };
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, `${JSON.stringify(pack, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(pack.summary)}\n${options.output}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
