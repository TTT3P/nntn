import { describe, expect, test } from "vitest";
import {
  activatePriceSet,
  approveSalesItemPrice,
  calculatePriceProposal,
  createPriceSetDraft,
  createSalesItemPriceDraft,
  PricingError,
  projectApprovedSalesItemPrice,
  replaceSalesItemPriceDraftPricing,
  retirePriceSet,
  retireSalesItemPrice,
  setManualPriceOverride,
  submitSalesItemPriceForReview,
  withdrawSalesItemPriceReview,
  type PricingScenarioInput,
  type RoundingPolicy,
} from "./priceSet.ts";

const OWNER = { actorId: "owner-tine", authority: "owner" as const };
const AUTOMATION = { actorId: "pricing-assistant", authority: "automation" as const };

function scenario(overrides: Partial<PricingScenarioInput> = {}): PricingScenarioInput {
  return {
    recipeCostThbText: "72",
    adjustments: [
      { adjustmentId: "pack", label: "บรรจุภัณฑ์", layer: "variable", kind: "fixed_thb", valueText: "8" },
      { adjustmentId: "channel", label: "ค่าช่องทาง (ตัวอย่าง)", layer: "channel", kind: "percent_of_sales", valueText: "20" },
      { adjustmentId: "overhead", label: "Overhead scenario", layer: "overhead", kind: "percent_of_sales", valueText: "5" },
    ],
    targets: {
      targetFoodCostPercentText: "30",
      minimumContributionThbText: "20",
      minimumLoadedMarginPercentText: "15",
    },
    ...overrides,
  };
}

function priceSetDraft(roundingPolicy: RoundingPolicy = { kind: "currency_precision" }) {
  return createPriceSetDraft({
    priceSetId: "price-set-local-evaluation",
    code: "FRONT-COUNTER-MAIN",
    name: "หน้าร้าน สาขาหลัก",
    branchId: "branch-main",
    channelId: "front-counter",
    currency: "THB",
    roundingPolicy,
    actor: AUTOMATION,
    occurredAt: "2026-08-17T00:30:00.000Z",
  });
}

function draft(roundingPolicy: RoundingPolicy = { kind: "round_up", incrementThb: "10" }) {
  return createSalesItemPriceDraft({
    salesItemPriceId: "sales-item-price-local-evaluation",
    priceSetId: "price-set-local-evaluation",
    salesItemId: "sales-item-local-evaluation",
    recipeRevisionRef: "recipe-revision-local-evaluation",
    costSnapshotRef: "cost-snapshot-local-evaluation",
    scenario: scenario(),
    roundingPolicy,
    actor: AUTOMATION,
    occurredAt: "2026-08-17T01:00:00.000Z",
  });
}

describe("calculatePriceProposal", () => {
  test("solves fixed and percentage-of-sales costs algebraically and picks the highest named constraint", () => {
    const result = calculatePriceProposal(scenario(), { kind: "round_up", incrementThb: "10" });

    expect(result).toMatchObject({
      state: "ready",
      calculatedMinimumDisplayThb: "240",
      roundingProposalText: "240",
      constraints: [
        { kind: "cost_recovery" },
        { kind: "target_food_cost", displayThb: "240" },
        { kind: "minimum_contribution" },
        { kind: "minimum_loaded_margin" },
      ],
    });
  });

  test.each([
    [{ kind: "currency_precision" as const }, "181", "181.01"],
    [{ kind: "round_up" as const, incrementThb: "1" as const }, "181", "182"],
    [{ kind: "round_up" as const, incrementThb: "5" as const }, "181", "185"],
    [{ kind: "round_up" as const, incrementThb: "10" as const }, "181", "190"],
    [{ kind: "chosen_ending" as const, endingDigit: "0" as const }, "181", "190"],
    [{ kind: "chosen_ending" as const, endingDigit: "5" as const }, "181", "185"],
    [{ kind: "chosen_ending" as const, endingDigit: "5" as const }, "186", "195"],
    [{ kind: "chosen_ending" as const, endingDigit: "9" as const }, "181", "189"],
  ])("applies deterministic upward rounding %#", (policy, minimumContributionThbText, expected) => {
    const result = calculatePriceProposal({
      recipeCostThbText: "0.01",
      adjustments: [],
      targets: { targetFoodCostPercentText: null, minimumContributionThbText, minimumLoadedMarginPercentText: null },
    }, policy);
    expect(result).toMatchObject({ state: "ready", roundingProposalText: expected });
    if (result.state === "ready") {
      const minimum = BigInt(result.calculatedMinimum.numerator) * BigInt(result.roundingProposal.denominator);
      const proposal = BigInt(result.roundingProposal.numerator) * BigInt(result.calculatedMinimum.denominator);
      expect(proposal).toBeGreaterThanOrEqual(minimum);
    }
  });

  test("fails closed for invalid facts and unsatisfiable rates", () => {
    const result = calculatePriceProposal(scenario({
      recipeCostThbText: "",
      adjustments: [
        { adjustmentId: "fee-a", label: "Fee A", layer: "channel", kind: "percent_of_sales", valueText: "80" },
        { adjustmentId: "fee-b", label: "Fee B", layer: "overhead", kind: "percent_of_sales", valueText: "20" },
      ],
      targets: { targetFoodCostPercentText: "0", minimumContributionThbText: "bad", minimumLoadedMarginPercentText: "10" },
    }), { kind: "currency_precision" });

    expect(result).toEqual({
      state: "incomplete",
      issues: [
        { code: "INVALID_RECIPE_COST", adjustmentId: null },
        { code: "INVALID_TARGET_FOOD_COST_PERCENT", adjustmentId: null },
        { code: "INVALID_MINIMUM_CONTRIBUTION", adjustmentId: null },
        { code: "UNSATISFIABLE_PERCENTAGE_RATE", adjustmentId: null },
      ],
    });
  });

  test("uses null for an inactive target and rejects an explicit zero target", () => {
    const noTargets = calculatePriceProposal({
      recipeCostThbText: "100",
      adjustments: [],
      targets: { targetFoodCostPercentText: null, minimumContributionThbText: null, minimumLoadedMarginPercentText: null },
    }, { kind: "currency_precision" });
    expect(noTargets).toMatchObject({ state: "ready", calculatedMinimumDisplayThb: "100" });

    const zeroTargets = calculatePriceProposal({
      recipeCostThbText: "100",
      adjustments: [],
      targets: { targetFoodCostPercentText: null, minimumContributionThbText: "0", minimumLoadedMarginPercentText: "0" },
    }, { kind: "currency_precision" });
    expect(zeroTargets).toEqual({
      state: "incomplete",
      issues: [
        { code: "INVALID_MINIMUM_CONTRIBUTION", adjustmentId: null },
        { code: "INVALID_MINIMUM_MARGIN_PERCENT", adjustmentId: null },
      ],
    });
  });
});

describe("Sales Item Price lifecycle", () => {
  test("separates proposal, owner approval and the customer-safe approved projection", () => {
    const review = submitSalesItemPriceForReview(draft(), AUTOMATION, "2026-08-17T02:00:00.000Z");
    const approved = approveSalesItemPrice(review, OWNER, "2026-08-17T03:00:00.000Z");

    expect(approved.state).toBe("approved");
    expect(approved.approvedPriceText).toBe("240");
    expect(() => projectApprovedSalesItemPrice(priceSetDraft(), approved))
      .toThrowError(new PricingError("PRICE_SET_NOT_READY"));
    const activePriceSet = activatePriceSet(
      priceSetDraft({ kind: "round_up", incrementThb: "10" }),
      [approved],
      OWNER,
      "2026-08-17T04:00:00.000Z",
    );

    expect(projectApprovedSalesItemPrice(activePriceSet, approved)).toEqual({
      priceSetId: "price-set-local-evaluation",
      salesItemPriceId: "sales-item-price-local-evaluation",
      salesItemId: "sales-item-local-evaluation",
      recipeRevisionRef: "recipe-revision-local-evaluation",
      customerPriceText: "240",
    });
    expect(JSON.stringify(projectApprovedSalesItemPrice(activePriceSet, approved)))
      .not.toMatch(/costSnapshot|recipeCost|adjustment|margin|fee|overhead/i);
  });

  test("does not let automation approve or retire a Sales Item Price", () => {
    const review = submitSalesItemPriceForReview(draft(), AUTOMATION, "2026-08-17T02:00:00.000Z");
    expect(() => approveSalesItemPrice(review, AUTOMATION, "2026-08-17T03:00:00.000Z"))
      .toThrowError(new PricingError("OWNER_AUTHORITY_REQUIRED"));
    const approved = approveSalesItemPrice(review, OWNER, "2026-08-17T03:00:00.000Z");
    expect(() => retireSalesItemPrice(approved, AUTOMATION, "2026-08-17T04:00:00.000Z"))
      .toThrowError(new PricingError("OWNER_AUTHORITY_REQUIRED"));
  });

  test("lets a member withdraw a review back to an editable draft without mutating the review", () => {
    const review = submitSalesItemPriceForReview(draft(), AUTOMATION, "2026-08-17T02:00:00.000Z");
    const withdrawn = withdrawSalesItemPriceReview(
      review,
      AUTOMATION,
      "2026-08-17T03:00:00.000Z",
    );

    expect(review.state).toBe("review");
    expect(withdrawn).toMatchObject({
      state: "draft",
      approvedPriceText: null,
      auditTrail: [
        { action: "created" },
        { action: "submitted_for_review" },
        { action: "review_withdrawn", authority: "automation" },
      ],
    });
  });

  test("rejects review withdrawal outside the review state", () => {
    expect(() => withdrawSalesItemPriceReview(
      draft(),
      AUTOMATION,
      "2026-08-17T02:00:00.000Z",
    )).toThrowError(new PricingError("INVALID_SALES_ITEM_PRICE_TRANSITION"));
  });

  test("requires every audit transition timestamp to increase strictly", () => {
    expect(() => submitSalesItemPriceForReview(
      draft(),
      AUTOMATION,
      "2026-08-17T01:00:00.000Z",
    )).toThrowError(new PricingError("INVALID_PRICING_TIMESTAMP"));
  });

  test("allows an explicit below-minimum owner override but retains its reason and actor", () => {
    const overridden = setManualPriceOverride(
      draft(), "199", "ทดลองราคาเปิดตัวโดยเจ้าของ", OWNER, "2026-08-17T01:30:00.000Z",
    );
    const review = submitSalesItemPriceForReview(overridden, OWNER, "2026-08-17T02:00:00.000Z");
    const approved = approveSalesItemPrice(review, OWNER, "2026-08-17T03:00:00.000Z");

    expect(approved).toMatchObject({
      approvedPriceText: "199",
      manualOverride: {
        priceText: "199",
        reason: "ทดลองราคาเปิดตัวโดยเจ้าของ",
        actorId: "owner-tine",
      },
    });
  });

  test("requires a reason for a manual override and full evidence before review", () => {
    expect(() => setManualPriceOverride(draft(), "199", " ", OWNER, "2026-08-17T01:30:00.000Z"))
      .toThrowError(new PricingError("MANUAL_OVERRIDE_REASON_REQUIRED"));
    expect(() => setManualPriceOverride(draft(), "199.999", "มีเหตุผล", OWNER, "2026-08-17T01:30:00.000Z"))
      .toThrowError(new PricingError("INVALID_PRICING_INPUT"));
    const incomplete = createSalesItemPriceDraft({
      salesItemPriceId: "price-bad", priceSetId: "price-set-bad", salesItemId: "sales-bad",
      recipeRevisionRef: "", costSnapshotRef: "",
      scenario: scenario({ recipeCostThbText: "" }), roundingPolicy: { kind: "currency_precision" },
      actor: AUTOMATION, occurredAt: "2026-08-17T01:00:00.000Z",
    });
    expect(() => submitSalesItemPriceForReview(incomplete, AUTOMATION, "2026-08-17T02:00:00.000Z"))
      .toThrowError(new PricingError("SALES_ITEM_PRICE_NOT_READY"));
  });

  test("recalculates a draft when the owner changes rounding without mutating the prior draft", () => {
    const original = draft();
    const repriced = replaceSalesItemPriceDraftPricing(
      original, original.scenario, { kind: "chosen_ending", endingDigit: "9" }, OWNER, "2026-08-17T01:30:00.000Z",
    );

    expect(original.roundingPolicy).toEqual({ kind: "round_up", incrementThb: "10" });
    expect(repriced.roundingPolicy).toEqual({ kind: "chosen_ending", endingDigit: "9" });
    expect(repriced.auditTrail.at(-1)?.action).toBe("draft_repriced");
  });
});

describe("Price Set lifecycle", () => {
  function approvedPrice(
    salesItemPriceId = "price-a",
    salesItemId = "sales-a",
    roundingPolicy: RoundingPolicy = { kind: "currency_precision" },
  ) {
    const review = submitSalesItemPriceForReview(createSalesItemPriceDraft({
      salesItemPriceId,
      priceSetId: "price-set-local-evaluation",
      salesItemId,
      recipeRevisionRef: `revision-${salesItemId}`,
      costSnapshotRef: `cost-${salesItemId}`,
      scenario: scenario(),
      roundingPolicy,
      actor: AUTOMATION,
      occurredAt: "2026-08-17T01:00:00.000Z",
    }), AUTOMATION, "2026-08-17T02:00:00.000Z");
    return approveSalesItemPrice(review, OWNER, "2026-08-17T03:00:00.000Z");
  }

  test("activates a named branch/channel set without absorbing Sales Item pricing fields", () => {
    const active = activatePriceSet(
      priceSetDraft(),
      [approvedPrice()],
      OWNER,
      "2026-08-17T04:00:00.000Z",
    );

    expect(active).toMatchObject({
      priceSetId: "price-set-local-evaluation",
      code: "FRONT-COUNTER-MAIN",
      name: "หน้าร้าน สาขาหลัก",
      branchId: "branch-main",
      channelId: "front-counter",
      currency: "THB",
      state: "active",
    });
    expect(JSON.stringify(active)).not.toMatch(/salesItemId|recipeRevision|costSnapshot|approvedPrice|scenario/i);
  });

  test("fails closed for empty, mismatched, duplicate or unapproved entries", () => {
    expect(() => activatePriceSet(priceSetDraft(), [], OWNER, "2026-08-17T04:00:00.000Z"))
      .toThrowError(new PricingError("PRICE_SET_NOT_READY"));

    const mismatched = { ...approvedPrice(), priceSetId: "another-set" };
    expect(() => activatePriceSet(priceSetDraft(), [mismatched], OWNER, "2026-08-17T04:00:00.000Z"))
      .toThrowError(new PricingError("PRICE_SET_ENTRY_MISMATCH"));

    const first = approvedPrice("price-a", "sales-a");
    const duplicate = approvedPrice("price-b", "sales-a");
    expect(() => activatePriceSet(priceSetDraft(), [first, duplicate], OWNER, "2026-08-17T04:00:00.000Z"))
      .toThrowError(new PricingError("DUPLICATE_SALES_ITEM_PRICE"));

    expect(() => activatePriceSet(
      priceSetDraft(),
      [draft({ kind: "currency_precision" })],
      OWNER,
      "2026-08-17T04:00:00.000Z",
    ))
      .toThrowError(new PricingError("PRICE_SET_NOT_READY"));
  });

  test("requires owner authority to activate and retire the set", () => {
    expect(() => activatePriceSet(priceSetDraft(), [approvedPrice()], AUTOMATION, "2026-08-17T04:00:00.000Z"))
      .toThrowError(new PricingError("OWNER_AUTHORITY_REQUIRED"));
    const active = activatePriceSet(priceSetDraft(), [approvedPrice()], OWNER, "2026-08-17T04:00:00.000Z");
    expect(() => retirePriceSet(active, AUTOMATION, "2026-08-17T05:00:00.000Z"))
      .toThrowError(new PricingError("OWNER_AUTHORITY_REQUIRED"));
    expect(retirePriceSet(active, OWNER, "2026-08-17T05:00:00.000Z").state).toBe("retired");
  });

  test("matches equivalent rounding policies without depending on object key order", () => {
    const priceSet = priceSetDraft({ incrementThb: "10", kind: "round_up" });
    const price = approvedPrice("price-a", "sales-a", { kind: "round_up", incrementThb: "10" });

    expect(activatePriceSet(priceSet, [price], OWNER, "2026-08-17T04:00:00.000Z").state)
      .toBe("active");
  });
});
