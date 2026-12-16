import { describe, expect, it } from "vitest";
import {
  reconcileCookbookField,
  type CookbookEvidenceCandidate,
} from "./reconcileCookbookEvidence.ts";

function candidate(
  overrides: Partial<CookbookEvidenceCandidate> & Pick<CookbookEvidenceCandidate, "evidenceId" | "sourceId" | "value">,
): CookbookEvidenceCandidate {
  return {
    evidenceKind: "origin",
    authorityRank: 3,
    reviewState: "unreviewed",
    completeness: "complete",
    ...overrides,
  };
}

describe("reconcileCookbookField", () => {
  it("proposes the higher-authority origin and retains the conflicting web value", () => {
    const decision = reconcileCookbookField({
      field: "method",
      candidates: [
        candidate({ evidenceId: "web-1", sourceId: "legacy-web", evidenceKind: "web_baseline", authorityRank: 5, value: "ต้ม 10 นาที" }),
        candidate({ evidenceId: "origin-1", sourceId: "owner-doc", authorityRank: 2, value: "ต้ม 8 นาที" }),
      ],
    });

    expect(decision.state).toBe("proposed");
    expect(decision.selectedSourceId).toBe("owner-doc");
    expect(decision.selectedValue).toBe("ต้ม 8 นาที");
    expect(decision.alternatives).toEqual([
      expect.objectContaining({ evidenceId: "origin-1", disposition: "selected" }),
      expect.objectContaining({ evidenceId: "web-1", disposition: "rejected_lower_authority", value: "ต้ม 10 นาที" }),
    ]);
  });

  it("uses a web-only method only as an owner-reviewable web baseline", () => {
    const decision = reconcileCookbookField({
      field: "method",
      candidates: [candidate({
        evidenceId: "web-method",
        sourceId: "legacy-web",
        evidenceKind: "web_baseline",
        authorityRank: 5,
        value: "ผัดจนหอม",
      })],
    });

    expect(decision).toMatchObject({
      state: "proposed",
      classification: "web_baseline",
      selectedSourceId: "legacy-web",
      ownerReviewState: "required",
    });
  });

  it("never recovers a kitchen quantity from a web-only gram value", () => {
    const decision = reconcileCookbookField({
      field: "kitchen_quantity",
      candidates: [candidate({
        evidenceId: "web-qty",
        sourceId: "legacy-web",
        evidenceKind: "web_baseline",
        authorityRank: 5,
        value: { amountText: "7.5", unitToken: "g" },
      })],
    });

    expect(decision).toMatchObject({
      state: "evidence_only",
      classification: "legacy_derived_untraced",
      selectedSourceId: null,
      selectedValue: null,
      ownerReviewState: "required",
    });
    expect(decision.alternatives[0]).toMatchObject({
      evidenceId: "web-qty",
      disposition: "reference_only",
      value: { amountText: "7.5", unitToken: "g" },
    });
  });

  it("emits an equal-rank conflict and preserves every source value", () => {
    const decision = reconcileCookbookField({
      field: "yield",
      candidates: [
        candidate({ evidenceId: "a", sourceId: "doc-a", authorityRank: 2, value: "10 ที่" }),
        candidate({ evidenceId: "b", sourceId: "doc-b", authorityRank: 2, value: "12 ที่" }),
        candidate({ evidenceId: "web", sourceId: "legacy-web", evidenceKind: "web_baseline", authorityRank: 5, value: "11 ที่" }),
      ],
    });

    expect(decision).toMatchObject({
      state: "conflict",
      selectedSourceId: null,
      conflictReason: "EQUAL_AUTHORITY_VALUES_DISAGREE",
      ownerReviewState: "required",
    });
    expect(decision.alternatives.map(({ value }) => value)).toEqual(["10 ที่", "12 ที่", "11 ที่"]);
  });

  it("keeps a partial origin ahead of web but marks the proposal incomplete", () => {
    const decision = reconcileCookbookField({
      field: "method",
      candidates: [
        candidate({ evidenceId: "origin", sourceId: "scan", authorityRank: 2, completeness: "partial", value: ["ตั้งกระทะ"] }),
        candidate({ evidenceId: "web", sourceId: "legacy-web", evidenceKind: "web_baseline", authorityRank: 5, value: ["ตั้งกระทะ", "ผัด"] }),
      ],
    });

    expect(decision).toMatchObject({
      state: "partial",
      classification: "origin",
      selectedSourceId: "scan",
      ownerReviewState: "required",
    });
    expect(decision.alternatives).toHaveLength(2);
  });

  it("reports a missing method or yield without manufacturing a value", () => {
    expect(reconcileCookbookField({ field: "method", candidates: [] })).toMatchObject({
      state: "missing",
      selectedValue: null,
      alternatives: [],
    });
    expect(reconcileCookbookField({ field: "yield", candidates: [] }).selectedValue).toBeNull();
  });

  it("stops on an explicitly ambiguous component identity", () => {
    const decision = reconcileCookbookField({
      field: "component",
      candidates: [candidate({
        evidenceId: "origin-component",
        sourceId: "owner-doc",
        value: { rawText: "น้ำซอส", candidateRecipeCodes: ["SRCP-001", "SRCP-002"] },
        identityState: "ambiguous",
      })],
    });

    expect(decision).toMatchObject({
      state: "conflict",
      conflictReason: "AMBIGUOUS_COMPONENT_IDENTITY",
      selectedSourceId: null,
      ownerReviewState: "required",
    });
  });

  it("can be owner-approved only from verified origin evidence", () => {
    const decision = reconcileCookbookField({
      field: "method",
      candidates: [candidate({
        evidenceId: "verified",
        sourceId: "owner-confirmation",
        authorityRank: 1,
        reviewState: "verified",
        value: "เสิร์ฟทันที",
      })],
    });

    expect(decision.ownerReviewState).toBe("approved");
  });
});
