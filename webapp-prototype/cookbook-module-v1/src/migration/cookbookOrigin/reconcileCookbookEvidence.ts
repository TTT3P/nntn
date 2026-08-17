import type { OriginReviewState } from "./types.ts";

export type CookbookReconciliationField = "kitchen_quantity" | "method" | "yield" | "component";
export type CookbookEvidenceKind = "origin" | "web_baseline";

export interface CookbookEvidenceCandidate {
  readonly evidenceId: string;
  readonly sourceId: string;
  readonly evidenceKind: CookbookEvidenceKind;
  readonly authorityRank: number;
  readonly reviewState: OriginReviewState;
  readonly completeness: "complete" | "partial";
  readonly identityState?: "resolved" | "ambiguous";
  readonly value: unknown;
}

export type CookbookAlternativeDisposition =
  | "selected"
  | "corroborates_selected"
  | "conflicting_equal_authority"
  | "rejected_lower_authority"
  | "rejected_by_review"
  | "reference_only";

export interface CookbookReconciliationAlternative extends CookbookEvidenceCandidate {
  readonly disposition: CookbookAlternativeDisposition;
}

export interface CookbookFieldReconciliation {
  readonly field: CookbookReconciliationField;
  readonly state: "proposed" | "partial" | "evidence_only" | "conflict" | "missing";
  readonly classification: "origin" | "web_baseline" | "legacy_derived_untraced" | "none";
  readonly selectedSourceId: string | null;
  readonly selectedEvidenceId: string | null;
  readonly selectedValue: unknown | null;
  readonly conflictReason: "EQUAL_AUTHORITY_VALUES_DISAGREE" | "AMBIGUOUS_COMPONENT_IDENTITY" | null;
  readonly ownerReviewState: "approved" | "required";
  readonly alternatives: readonly CookbookReconciliationAlternative[];
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}

function byAuthorityThenIdentity(left: CookbookEvidenceCandidate, right: CookbookEvidenceCandidate): number {
  return left.authorityRank - right.authorityRank ||
    left.evidenceId.localeCompare(right.evidenceId, "en");
}

function missing(field: CookbookReconciliationField): CookbookFieldReconciliation {
  return {
    field,
    state: "missing",
    classification: "none",
    selectedSourceId: null,
    selectedEvidenceId: null,
    selectedValue: null,
    conflictReason: null,
    ownerReviewState: "required",
    alternatives: [],
  };
}

export function reconcileCookbookField({
  field,
  candidates,
}: {
  readonly field: CookbookReconciliationField;
  readonly candidates: readonly CookbookEvidenceCandidate[];
}): CookbookFieldReconciliation {
  if (candidates.length === 0) return missing(field);

  const ordered = [...candidates].sort(byAuthorityThenIdentity);
  const eligible = ordered.filter(({ reviewState }) => reviewState !== "rejected");
  if (eligible.length === 0) {
    return {
      ...missing(field),
      alternatives: ordered.map((candidate) => ({ ...candidate, disposition: "rejected_by_review" })),
    };
  }

  if (field === "component" && eligible.some(({ identityState }) => identityState === "ambiguous")) {
    return {
      field,
      state: "conflict",
      classification: "none",
      selectedSourceId: null,
      selectedEvidenceId: null,
      selectedValue: null,
      conflictReason: "AMBIGUOUS_COMPONENT_IDENTITY",
      ownerReviewState: "required",
      alternatives: ordered.map((candidate) => ({
        ...candidate,
        disposition: candidate.reviewState === "rejected" ? "rejected_by_review" : "conflicting_equal_authority",
      })),
    };
  }

  const originCandidates = eligible.filter(({ evidenceKind }) => evidenceKind === "origin");
  if (field === "kitchen_quantity" && originCandidates.length === 0) {
    return {
      field,
      state: "evidence_only",
      classification: "legacy_derived_untraced",
      selectedSourceId: null,
      selectedEvidenceId: null,
      selectedValue: null,
      conflictReason: null,
      ownerReviewState: "required",
      alternatives: ordered.map((candidate) => ({
        ...candidate,
        disposition: candidate.reviewState === "rejected" ? "rejected_by_review" : "reference_only",
      })),
    };
  }

  const bestRank = eligible[0].authorityRank;
  const best = eligible.filter(({ authorityRank }) => authorityRank === bestRank);
  const distinctBestValues = new Set(best.map(({ value }) => canonical(value)));
  if (distinctBestValues.size > 1) {
    const bestIds = new Set(best.map(({ evidenceId }) => evidenceId));
    return {
      field,
      state: "conflict",
      classification: "none",
      selectedSourceId: null,
      selectedEvidenceId: null,
      selectedValue: null,
      conflictReason: "EQUAL_AUTHORITY_VALUES_DISAGREE",
      ownerReviewState: "required",
      alternatives: ordered.map((candidate) => ({
        ...candidate,
        disposition: candidate.reviewState === "rejected"
          ? "rejected_by_review"
          : bestIds.has(candidate.evidenceId)
            ? "conflicting_equal_authority"
            : "rejected_lower_authority",
      })),
    };
  }

  const selected = best[0];
  const bestIds = new Set(best.map(({ evidenceId }) => evidenceId));
  const selectedIsPartial = selected.completeness === "partial";
  return {
    field,
    state: selectedIsPartial ? "partial" : "proposed",
    classification: selected.evidenceKind,
    selectedSourceId: selected.sourceId,
    selectedEvidenceId: selected.evidenceId,
    selectedValue: selected.value,
    conflictReason: null,
    ownerReviewState: selected.evidenceKind === "origin" && selected.reviewState === "verified" && !selectedIsPartial
      ? "approved"
      : "required",
    alternatives: ordered.map((candidate) => ({
      ...candidate,
      disposition: candidate.reviewState === "rejected"
        ? "rejected_by_review"
        : candidate.evidenceId === selected.evidenceId
          ? "selected"
          : bestIds.has(candidate.evidenceId)
            ? "corroborates_selected"
            : "rejected_lower_authority",
    })),
  };
}
