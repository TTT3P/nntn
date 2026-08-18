import { describe, expect, test } from "vitest";
import { calculatePriceProposal } from "../pricing/priceSet.ts";
import {
  approveBranchCommercialConfiguration,
  approveBranchMenuAssignment,
  BranchCommercialError,
  createBranchCommercialConfiguration,
  createBranchMenuAssignment,
  projectBranchPricingScenario,
  replaceBranchCommercialConfigurationDraft,
  replaceBranchMenuAssignmentDraft,
  selectEffectiveBranchCommercialConfiguration,
  selectEffectiveBranchMenuAssignment,
  type BranchCommercialConfiguration,
  type CommercialActor,
} from "./branchCommercialConfiguration.ts";

const OWNER: CommercialActor = { actorId: "owner-tine", authority: "owner" };
const AUTOMATION: CommercialActor = { actorId: "commercial-assistant", authority: "automation" };

function draftConfiguration(
  overrides: Partial<Parameters<typeof createBranchCommercialConfiguration>[0]> = {},
): BranchCommercialConfiguration {
  return createBranchCommercialConfiguration({
    configurationId: "commercial-glass-grab-v1",
    assignmentId: "assignment-glass-v1",
    branchId: "branch-glass",
    channelId: "grab",
    effectiveFrom: "2026-09-01T00:00:00.000Z",
    channelAdjustments: [{
      adjustmentId: "grab-fee",
      label: "ค่าธรรมเนียม Grab",
      kind: "percent_of_sales",
      valueText: "25",
    }],
    overheadScenario: { kind: "percent_of_sales", percentText: "5" },
    actor: AUTOMATION,
    occurredAt: "2026-08-17T01:00:00.000Z",
    ...overrides,
  });
}

function approvedConfiguration(
  overrides: Partial<Parameters<typeof createBranchCommercialConfiguration>[0]> = {},
): BranchCommercialConfiguration {
  return approveBranchCommercialConfiguration(
    draftConfiguration(overrides),
    OWNER,
    "2026-08-17T02:00:00.000Z",
  );
}

describe("branch menu assignment", () => {
  test("lets branches select different subsets of central Sales Item identities without cloning them", () => {
    const glassSalesItemIds = ["sales-stew-rice"];
    const glass = createBranchMenuAssignment({
      assignmentId: "assignment-glass-v1",
      branchId: "branch-glass",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      salesItemIds: glassSalesItemIds,
      actor: AUTOMATION,
      occurredAt: "2026-08-17T01:00:00.000Z",
    });
    const central = createBranchMenuAssignment({
      assignmentId: "assignment-central-v1",
      branchId: "branch-central",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      salesItemIds: ["sales-stew-rice", "sales-fried-wonton"],
      actor: OWNER,
      occurredAt: "2026-08-17T01:00:00.000Z",
    });

    glassSalesItemIds[0] = "mutated-outside";

    expect(glass.salesItemIds).toEqual(["sales-stew-rice"]);
    expect(central.salesItemIds).toEqual(["sales-stew-rice", "sales-fried-wonton"]);
    expect(JSON.stringify([glass, central])).not.toMatch(/recipe|method|ingredient/ui);
  });

  test.each([
    { assignmentId: "", branchId: "branch", effectiveFrom: "2026-09-01T00:00:00.000Z", salesItemIds: ["sales-1"] },
    { assignmentId: "assignment", branchId: "", effectiveFrom: "2026-09-01T00:00:00.000Z", salesItemIds: ["sales-1"] },
    { assignmentId: "assignment", branchId: "branch", effectiveFrom: "2026-09-01T00:00:00.000Z", salesItemIds: [] },
    { assignmentId: "assignment", branchId: "branch", effectiveFrom: "2026-09-01T00:00:00.000Z", salesItemIds: [""] },
    { assignmentId: "assignment", branchId: "branch", effectiveFrom: "2026-09-01T00:00:00.000Z", salesItemIds: ["sales-1", "sales-1"] },
  ])("fails closed for incomplete or duplicate assignment facts %#", (invalid) => {
    expect(() => createBranchMenuAssignment({
      ...invalid,
      actor: OWNER,
      occurredAt: "2026-08-17T01:00:00.000Z",
    })).toThrowError(BranchCommercialError);
  });

  test("allows draft replacement but freezes an owner-approved assignment", () => {
    const draft = createBranchMenuAssignment({
      assignmentId: "assignment-glass-v1",
      branchId: "branch-glass",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      salesItemIds: ["sales-1"],
      actor: AUTOMATION,
      occurredAt: "2026-08-17T01:00:00.000Z",
    });
    const revised = replaceBranchMenuAssignmentDraft(
      draft,
      ["sales-1", "sales-2"],
      OWNER,
      "2026-08-17T02:00:00.000Z",
    );
    const approved = approveBranchMenuAssignment(
      revised,
      OWNER,
      "2026-08-17T03:00:00.000Z",
    );

    expect(draft.salesItemIds).toEqual(["sales-1"]);
    expect(approved).toMatchObject({ state: "approved", revision: 3, salesItemIds: ["sales-1", "sales-2"] });
    expect(() => replaceBranchMenuAssignmentDraft(
      approved,
      ["sales-3"],
      OWNER,
      "2026-08-17T04:00:00.000Z",
    )).toThrowError("BRANCH_ASSIGNMENT_IMMUTABLE");
  });

  test("selects the latest approved effective assignment and fails closed on a tie", () => {
    const first = approveBranchMenuAssignment(createBranchMenuAssignment({
      assignmentId: "assignment-glass-v1",
      branchId: "branch-glass",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      salesItemIds: ["sales-1"],
      actor: AUTOMATION,
      occurredAt: "2026-08-17T01:00:00.000Z",
    }), OWNER, "2026-08-17T02:00:00.000Z");
    const next = approveBranchMenuAssignment(createBranchMenuAssignment({
      assignmentId: "assignment-glass-v2",
      branchId: "branch-glass",
      effectiveFrom: "2026-10-01T00:00:00.000Z",
      salesItemIds: ["sales-2"],
      actor: AUTOMATION,
      occurredAt: "2026-08-18T01:00:00.000Z",
    }), OWNER, "2026-08-18T02:00:00.000Z");

    expect(selectEffectiveBranchMenuAssignment(
      [next, first], "branch-glass", "2026-09-15T00:00:00.000Z",
    )?.assignmentId).toBe("assignment-glass-v1");
    expect(selectEffectiveBranchMenuAssignment(
      [first, next], "branch-glass", "2026-10-15T00:00:00.000Z",
    )?.assignmentId).toBe("assignment-glass-v2");
    expect(() => selectEffectiveBranchMenuAssignment(
      [{ ...first, assignmentId: "assignment-glass-tie" }, first],
      "branch-glass",
      "2026-09-15T00:00:00.000Z",
    )).toThrowError("AMBIGUOUS_BRANCH_ASSIGNMENT");
  });
});

describe("branch commercial configuration", () => {
  test.each([
    [
      { kind: "fixed_per_item" as const, amountThbText: "12" },
      { kind: "fixed_thb", valueText: "12" },
    ],
    [
      { kind: "percent_of_sales" as const, percentText: "5" },
      { kind: "percent_of_sales", valueText: "5" },
    ],
    [
      { kind: "monthly_pool" as const, poolThbText: "30000", forecastUnitCountText: "1500" },
      { kind: "fixed_thb", valueText: "20" },
    ],
  ])("projects %s overhead deterministically without changing Recipe Cost", (overheadScenario, expected) => {
    const configuration = approvedConfiguration({ overheadScenario });
    const scenario = projectBranchPricingScenario({
      recipeCostThbText: "72",
      configuration,
      variableAdjustments: [{
        adjustmentId: "packaging",
        label: "บรรจุภัณฑ์",
        layer: "variable",
        kind: "fixed_thb",
        valueText: "8",
      }],
      targets: {
        targetFoodCostPercentText: "30",
        minimumContributionThbText: "20",
        minimumLoadedMarginPercentText: "15",
      },
    });

    expect(scenario.recipeCostThbText).toBe("72");
    expect(scenario.adjustments.at(-1)).toMatchObject({
      adjustmentId: "commercial-glass-grab-v1:overhead",
      layer: "overhead",
      ...expected,
    });
    expect(configuration.overheadScenario).toEqual(overheadScenario);
  });

  test("retains an exact monthly-pool allocation when the quotient repeats", () => {
    const configuration = approvedConfiguration({
      overheadScenario: {
        kind: "monthly_pool",
        poolThbText: "100",
        forecastUnitCountText: "30",
      },
    });
    const scenario = projectBranchPricingScenario({
      recipeCostThbText: "72",
      configuration,
      variableAdjustments: [],
      targets: {
        targetFoodCostPercentText: null,
        minimumContributionThbText: null,
        minimumLoadedMarginPercentText: null,
      },
    });

    expect(scenario.adjustments.at(-1)).toMatchObject({ valueText: "10/3" });
    expect(calculatePriceProposal(scenario, { kind: "currency_precision" }).state).toBe("ready");
  });

  test.each([
    { kind: "monthly_pool" as const, poolThbText: "0", forecastUnitCountText: "100" },
    { kind: "monthly_pool" as const, poolThbText: "100", forecastUnitCountText: "0" },
    { kind: "monthly_pool" as const, poolThbText: "100", forecastUnitCountText: "" },
    { kind: "percent_of_sales" as const, percentText: "100" },
    { kind: "fixed_per_item" as const, amountThbText: "-1" },
  ])("rejects an invalid overhead scenario %#", (overheadScenario) => {
    expect(() => draftConfiguration({ overheadScenario })).toThrowError("INVALID_OVERHEAD_SCENARIO");
  });

  test("same central Recipe Cost can produce different branch proposals without mutation", () => {
    const recipeCostThbText = "72";
    const targets = {
      targetFoodCostPercentText: null,
      minimumContributionThbText: null,
      minimumLoadedMarginPercentText: null,
    };
    const glass = projectBranchPricingScenario({
      recipeCostThbText,
      configuration: approvedConfiguration(),
      variableAdjustments: [],
      targets,
    });
    const central = projectBranchPricingScenario({
      recipeCostThbText,
      configuration: approvedConfiguration({
        configurationId: "commercial-central-counter-v1",
        assignmentId: "assignment-central-v1",
        branchId: "branch-central",
        channelId: "front-counter",
        channelAdjustments: [{
          adjustmentId: "counter-fee",
          label: "ค่าช่องทางหน้าร้าน",
          kind: "fixed_thb",
          valueText: "0",
        }],
        overheadScenario: { kind: "fixed_per_item", amountThbText: "8" },
      }),
      variableAdjustments: [],
      targets,
    });

    const glassPrice = calculatePriceProposal(glass, { kind: "currency_precision" });
    const centralPrice = calculatePriceProposal(central, { kind: "currency_precision" });
    expect(glass.recipeCostThbText).toBe(recipeCostThbText);
    expect(central.recipeCostThbText).toBe(recipeCostThbText);
    expect(glassPrice).toMatchObject({ state: "ready", roundingProposalText: "102.86" });
    expect(centralPrice).toMatchObject({ state: "ready", roundingProposalText: "80" });
  });

  test("requires explicit branch/channel facts, adjustments and canonical dates", () => {
    expect(() => draftConfiguration({ channelId: "" })).toThrowError("INVALID_COMMERCIAL_IDENTITY");
    expect(() => draftConfiguration({ channelAdjustments: [] })).toThrowError("MISSING_CHANNEL_ADJUSTMENT");
    expect(() => draftConfiguration({ effectiveFrom: "tomorrow" })).toThrowError("INVALID_COMMERCIAL_TIMESTAMP");
    expect(() => draftConfiguration({
      channelAdjustments: [
        { adjustmentId: "fee", label: "Fee", kind: "fixed_thb", valueText: "1" },
        { adjustmentId: "fee", label: "Fee 2", kind: "fixed_thb", valueText: "2" },
      ],
    })).toThrowError("DUPLICATE_COMMERCIAL_ADJUSTMENT");
  });

  test("matches the managed SQL contract for exact keys and canonical numeric text", () => {
    expect(() => draftConfiguration({
      channelAdjustments: [{
        adjustmentId: "fee",
        label: "Fee",
        kind: "fixed_thb",
        valueText: " 1 ",
      }],
    })).toThrowError("INVALID_COMMERCIAL_ADJUSTMENT");
    expect(() => draftConfiguration({
      channelAdjustments: [{
        adjustmentId: "fee",
        label: "Fee",
        kind: "fixed_thb",
        valueText: "1".repeat(65),
      }],
    })).toThrowError("INVALID_COMMERCIAL_ADJUSTMENT");
    expect(() => draftConfiguration({
      channelAdjustments: [{
        adjustmentId: "fee",
        label: "Fee",
        kind: "fixed_thb",
        valueText: "1",
        unexpected: true,
      } as unknown as Parameters<typeof createBranchCommercialConfiguration>[0]["channelAdjustments"][number]],
    })).toThrowError("INVALID_COMMERCIAL_ADJUSTMENT");
    expect(() => draftConfiguration({
      overheadScenario: {
        kind: "percent_of_sales",
        percentText: "5",
        unexpected: true,
      } as unknown as Parameters<typeof createBranchCommercialConfiguration>[0]["overheadScenario"],
    })).toThrowError("INVALID_OVERHEAD_SCENARIO");
  });

  test("allows draft replacement, restricts approval to owner and freezes approved configuration", () => {
    const draft = draftConfiguration();
    expect(() => approveBranchCommercialConfiguration(
      draft,
      AUTOMATION,
      "2026-08-17T02:00:00.000Z",
    )).toThrowError("COMMERCIAL_APPROVAL_FORBIDDEN");

    const revised = replaceBranchCommercialConfigurationDraft(draft, {
      channelAdjustments: draft.channelAdjustments,
      overheadScenario: { kind: "fixed_per_item", amountThbText: "10" },
      effectiveFrom: "2026-09-15T00:00:00.000Z",
    }, OWNER, "2026-08-17T02:00:00.000Z");
    const approved = approveBranchCommercialConfiguration(
      revised,
      OWNER,
      "2026-08-17T03:00:00.000Z",
    );

    expect(draft.overheadScenario).toEqual({ kind: "percent_of_sales", percentText: "5" });
    expect(approved.auditTrail.at(-1)).toEqual({
      action: "approved",
      actorId: "owner-tine",
      authority: "owner",
      occurredAt: "2026-08-17T03:00:00.000Z",
      revision: 3,
    });
    expect(() => replaceBranchCommercialConfigurationDraft(approved, {
      channelAdjustments: approved.channelAdjustments,
      overheadScenario: approved.overheadScenario,
      effectiveFrom: approved.effectiveFrom,
    }, OWNER, "2026-08-17T04:00:00.000Z")).toThrowError("COMMERCIAL_CONFIGURATION_IMMUTABLE");
  });

  test("selects commercial facts by branch, channel and effective date", () => {
    const first = approvedConfiguration({
      configurationId: "commercial-glass-grab-v1",
      effectiveFrom: "2026-09-01T00:00:00.000Z",
    });
    const next = approvedConfiguration({
      configurationId: "commercial-glass-grab-v2",
      effectiveFrom: "2026-10-01T00:00:00.000Z",
    });
    expect(selectEffectiveBranchCommercialConfiguration(
      [next, first], "branch-glass", "grab", "2026-09-15T00:00:00.000Z",
    )?.configurationId).toBe("commercial-glass-grab-v1");
    expect(selectEffectiveBranchCommercialConfiguration(
      [first, next], "branch-glass", "grab", "2026-10-15T00:00:00.000Z",
    )?.configurationId).toBe("commercial-glass-grab-v2");
  });

  test("rejects projection from an unapproved configuration", () => {
    expect(() => projectBranchPricingScenario({
      recipeCostThbText: "72",
      configuration: draftConfiguration(),
      variableAdjustments: [],
      targets: {
        targetFoodCostPercentText: null,
        minimumContributionThbText: null,
        minimumLoadedMarginPercentText: null,
      },
    })).toThrowError("COMMERCIAL_CONFIGURATION_NOT_APPROVED");
  });
});
