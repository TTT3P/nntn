import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function buildUnresolvedDryRun({ v6Document, v6SourceSha256, reconciliation }) {
  const unresolved = [];
  for (const recipe of reconciliation.recipes) {
    if (recipe.originFieldParsingState === "pending_structured_field_extraction") {
      unresolved.push({
        recipeCode: recipe.recipeCode,
        field: "origin_fields",
        reason: "STRUCTURED_ORIGIN_FIELD_REVIEW_REQUIRED",
        evidence: recipe.originEvidence,
      });
    } else if (recipe.originFieldParsingState === "origin_not_found") {
      unresolved.push({
        recipeCode: recipe.recipeCode,
        field: "origin_fields",
        reason: "ORIGIN_RECIPE_NOT_FOUND",
        evidence: recipe.originEvidence,
      });
    } else if (recipe.originFieldParsingState === "structured_candidates_ready_for_review") {
      if (recipe.originQuantityCandidates.length > 0) {
        unresolved.push({
          recipeCode: recipe.recipeCode,
          field: "origin_quantity_candidates",
          reason: "ORIGIN_QUANTITY_LINE_IDENTITY_REVIEW_REQUIRED",
          evidence: recipe.originQuantityCandidates,
        });
      }
      if (recipe.originMethodCandidates.length > 0) {
        unresolved.push({
          recipeCode: recipe.recipeCode,
          field: "origin_method_candidates",
          reason: "ORIGIN_METHOD_AND_STAGE_REVIEW_REQUIRED",
          evidence: recipe.originMethodCandidates,
        });
      }
      if (recipe.originYieldCandidate !== null) {
        unresolved.push({
          recipeCode: recipe.recipeCode,
          field: "origin_yield_candidate",
          reason: "ORIGIN_YIELD_REVIEW_REQUIRED",
          evidence: [recipe.originYieldCandidate],
        });
      }
      if (recipe.originAmendments.length > 0) {
        unresolved.push({
          recipeCode: recipe.recipeCode,
          field: "origin_amendments",
          reason: "HANDWRITING_AMENDMENT_REVIEW_REQUIRED",
          evidence: recipe.originAmendments,
        });
      }
    }
    for (const quantity of recipe.legacyQuantities) {
      unresolved.push({
        recipeCode: recipe.recipeCode,
        field: "kitchen_quantity",
        reason: "ORIGIN_QUANTITY_APPROVAL_REQUIRED",
        evidence: [quantity],
      });
    }
    if (recipe.methodReconciliation.classification === "web_baseline") {
      unresolved.push({
        recipeCode: recipe.recipeCode,
        field: "method",
        reason: "ORIGIN_METHOD_AND_STAGE_APPROVAL_REQUIRED",
        evidence: [recipe.methodReconciliation],
      });
    }
    if (recipe.yieldReconciliation.classification === "web_baseline") {
      unresolved.push({
        recipeCode: recipe.recipeCode,
        field: "yield",
        reason: "ORIGIN_YIELD_APPROVAL_REQUIRED",
        evidence: [recipe.yieldReconciliation],
      });
    }
    for (const component of recipe.componentRelationships) {
      unresolved.push({
        recipeCode: recipe.recipeCode,
        field: "component",
        reason: "COMPONENT_IDENTITY_APPROVAL_REQUIRED",
        evidence: [component],
      });
    }
  }
  for (const source of reconciliation.unassignedOriginSources ?? []) {
    unresolved.push({
      recipeCode: null,
      field: "unassigned_origin_source",
      reason: "OWNER_RECIPE_IDENTITY_DECISION_REQUIRED",
      evidence: [source],
    });
  }
  for (const amendment of reconciliation.unassignedOriginAmendments ?? []) {
    unresolved.push({
      recipeCode: null,
      field: "unassigned_origin_amendment",
      reason: "OWNER_RECIPE_OR_SPECIFICATION_DECISION_REQUIRED",
      evidence: [amendment],
    });
  }
  for (const source of reconciliation.originSourcesWithTranscripts ?? []) {
    unresolved.push({
      recipeCode: null,
      field: "origin_transcript_review",
      reason: "SOURCE_TRANSCRIPT_PAGE_REVIEW_REQUIRED",
      evidence: [source],
    });
  }
  for (const source of reconciliation.originSourcesNeedingTranscription ?? []) {
    unresolved.push({
      recipeCode: null,
      field: "origin_transcription",
      reason: "SOURCE_TRANSCRIPTION_AND_REVIEW_REQUIRED",
      evidence: [source],
    });
  }
  return {
    schemaVersion: "cookbook-origin-v6-unresolved-dry-run-v1",
    writeOperation: "none",
    beforeSha256: v6SourceSha256,
    afterSha256: v6SourceSha256,
    v6BytesChanged: false,
    proposedDocument: structuredClone(v6Document),
    appliedChanges: [],
    unresolved,
  };
}

function parseArgs(argv) {
  const options = {};
  const allowed = new Set(["--v6", "--reconciliation", "--output"]);
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["v6", "reconciliation", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [v6Bytes, reconciliationBytes] = await Promise.all([
    readFile(options.v6),
    readFile(options.reconciliation),
  ]);
  const report = {
    ...buildUnresolvedDryRun({
      v6Document: JSON.parse(v6Bytes.toString("utf8")),
      v6SourceSha256: sha256(v6Bytes),
      reconciliation: JSON.parse(reconciliationBytes.toString("utf8")),
    }),
    inputHashes: {
      v6Sha256: sha256(v6Bytes),
      reconciliationSha256: sha256(reconciliationBytes),
    },
  };
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify({ applied: 0, unresolved: report.unresolved.length, v6BytesChanged: false })}\n${options.output}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
