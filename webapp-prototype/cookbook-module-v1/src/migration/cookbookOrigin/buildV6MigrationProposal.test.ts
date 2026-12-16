import { describe, expect, it } from "vitest";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import { buildV6MigrationProposal } from "./buildV6MigrationProposal.ts";

function document(): CookbookV6Document {
  return {
    schemaVersion: "6.0.0",
    generatedAt: "2026-08-10T00:00:00.000Z",
    derivedFrom: { v5Path: "v5.json", v5Sha256: "a".repeat(64), catalogSha256: "b".repeat(64) },
    recipes: [{
      recipeId: "RCP-001",
      code: "RCP-001",
      name: "สูตรเดิม",
      kind: "prepared_recipe",
      category: "ทดสอบ",
      active: true,
      reviewState: "waiting_for_owner",
      sourceLocators: [],
      yieldText: "",
      operationalNotes: [],
      methodDecisionNote: "",
      ingredients: [{
        lineId: "line-1",
        name: "น้ำปลา",
        kind: "ingredient",
        amountText: "15",
        unitText: "g",
        sourceDisplayText: "15 g",
        ingredientId: null,
        ingredientSpecificationId: "spec-fish-sauce",
        componentRecipeId: null,
        servingNote: "",
        costBasisText: "legacy web",
        decisionStatus: "pending",
        selectedSource: "legacy_web",
        active: true,
      }],
      methodSteps: [],
      blockers: [],
      workDocuments: {},
      parentRecipeIds: [],
      lineage: { source: "catalog", sourceRecipeId: null },
    }],
  };
}

describe("buildV6MigrationProposal", () => {
  it("applies only approved evidence-bound changes and leaves the input untouched", async () => {
    const current = document();
    const before = JSON.stringify(current);
    const proposal = await buildV6MigrationProposal({
      document: current,
      requests: [{
        proposalId: "proposal-1",
        decisionId: "decision-1",
        approvalState: "approved",
        evidenceIds: ["origin-quantity-1"],
        sourceKind: "origin_quantity",
        stageDecisionId: null,
        edit: {
          type: "ingredient-update",
          recipeId: "RCP-001",
          lineId: "line-1",
          patch: { amountText: "1", unitText: "ช้อนโต๊ะ" },
        },
        unresolvedReason: null,
      }],
    });

    expect(proposal.appliedChanges).toHaveLength(1);
    expect(proposal.unresolved).toEqual([]);
    expect(proposal.proposedDocument.recipes[0]?.ingredients[0]).toMatchObject({
      amountText: "1",
      unitText: "ช้อนโต๊ะ",
      sourceDisplayText: "1 ช้อนโต๊ะ",
    });
    expect(JSON.stringify(current)).toBe(before);
    expect(proposal.beforeSha256).not.toBe(proposal.afterSha256);
  });

  it("keeps pending and conflicting fields unchanged and reports them", async () => {
    const current = document();
    const proposal = await buildV6MigrationProposal({
      document: current,
      requests: [
        {
          proposalId: "pending",
          decisionId: null,
          approvalState: "pending",
          evidenceIds: ["web-qty-1"],
          sourceKind: "legacy_derived_quantity",
          stageDecisionId: null,
          edit: null,
          unresolvedReason: "ORIGIN_QUANTITY_NOT_FOUND",
        },
        {
          proposalId: "conflict",
          decisionId: null,
          approvalState: "conflict",
          evidenceIds: ["origin-a", "origin-b"],
          sourceKind: "origin_quantity",
          stageDecisionId: null,
          edit: null,
          unresolvedReason: "EQUAL_AUTHORITY_VALUES_DISAGREE",
        },
      ],
    });

    expect(proposal.appliedChanges).toEqual([]);
    expect(proposal.unresolved.map(({ proposalId }) => proposalId)).toEqual(["pending", "conflict"]);
    expect(proposal.proposedDocument).toEqual(current);
    expect(proposal.beforeSha256).toBe(proposal.afterSha256);
  });

  it("rejects approved changes without immutable evidence references", async () => {
    await expect(buildV6MigrationProposal({
      document: document(),
      requests: [{
        proposalId: "bad",
        decisionId: "decision",
        approvalState: "approved",
        evidenceIds: [],
        sourceKind: "origin_quantity",
        stageDecisionId: null,
        edit: { type: "recipe-update", recipeId: "RCP-001", patch: { yieldText: "10 ที่" } },
        unresolvedReason: null,
      }],
    })).rejects.toThrow("APPROVED_CHANGE_REQUIRES_EVIDENCE");
  });

  it("rejects freeform web SOP conversion without an explicit work-stage decision", async () => {
    await expect(buildV6MigrationProposal({
      document: document(),
      requests: [{
        proposalId: "web-method",
        decisionId: "decision-method",
        approvalState: "approved",
        evidenceIds: ["legacy-sop:1"],
        sourceKind: "web_freeform_method",
        stageDecisionId: null,
        edit: {
          type: "method-add",
          recipeId: "RCP-001",
          step: { stepId: "step-1", stage: "cook", instruction: "ผัดจนหอม", order: 1 },
        },
        unresolvedReason: null,
      }],
    })).rejects.toThrow("WEB_METHOD_REQUIRES_STAGE_DECISION");
  });

  it("accepts a freeform web method only with a separate stage decision", async () => {
    const proposal = await buildV6MigrationProposal({
      document: document(),
      requests: [{
        proposalId: "web-method",
        decisionId: "decision-method",
        approvalState: "approved",
        evidenceIds: ["legacy-sop:1"],
        sourceKind: "web_freeform_method",
        stageDecisionId: "decision-stage-1",
        edit: {
          type: "method-add",
          recipeId: "RCP-001",
          step: { stepId: "step-1", stage: "cook", instruction: "ผัดจนหอม", order: 1 },
        },
        unresolvedReason: null,
      }],
    });
    expect(proposal.proposedDocument.recipes[0]?.methodSteps[0]?.stage).toBe("cook");
  });
});
