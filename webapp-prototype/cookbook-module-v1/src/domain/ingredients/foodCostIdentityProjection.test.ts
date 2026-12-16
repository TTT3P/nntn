import { describe, expect, test } from "vitest";
import type { CookbookV6IngredientLine } from "../cookbookV6/types.ts";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { projectRecipeLineCostIdentity } from "./foodCostIdentityProjection.ts";

const SNAPSHOT_AT = "2026-08-12T00:00:00.000Z";

function line(ingredientSpecificationId: string | null): CookbookV6IngredientLine {
  return {
    lineId: "line-oyster-sauce",
    name: "ซอสหอยนางรม แม่ครัว",
    kind: "ingredient",
    amountText: "10",
    unitText: "gram",
    sourceDisplayText: "10 กรัม",
    ingredientId: "legacy-oyster-sauce",
    ingredientSpecificationId,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: "",
    decisionStatus: "confirmed",
    selectedSource: "owner_confirmation",
    active: true,
  };
}

function master() {
  const snapshot = makeIngredientMasterSnapshot();
  snapshot.specifications = [
    "spec-oyster-mae-krua",
    "spec-no-price",
    "spec-no-conversion",
    "spec-no-yield",
  ].map((specificationId) => ({
    specificationId,
    ingredientId: "ing-oyster-sauce",
    label: specificationId,
    attributes: {},
    status: "active" as const,
    approvalState: "approved" as const,
  }));
  snapshot.costObservations = [
    {
      observationId: "cost-mae-krua-2026-07",
      specificationId: "spec-oyster-mae-krua",
      stockItemId: "stock-mae-krua",
      price: 60,
      currency: "THB",
      purchaseQuantity: 1,
      purchaseUnit: "bottle",
      effectiveAt: "2026-07-01T00:00:00.000Z",
      recordedAt: "2026-07-01T00:00:00.000Z",
      sourceReference: "invoice-july",
      approvalState: "approved",
    },
    {
      observationId: "cost-mae-krua-2026-08",
      specificationId: "spec-oyster-mae-krua",
      stockItemId: "stock-mae-krua",
      price: 65,
      currency: "THB",
      purchaseQuantity: 1,
      purchaseUnit: "bottle",
      effectiveAt: "2026-08-01T00:00:00.000Z",
      recordedAt: "2026-08-01T00:00:00.000Z",
      sourceReference: "invoice-august",
      approvalState: "approved",
    },
    {
      observationId: "cost-mae-krua-future",
      specificationId: "spec-oyster-mae-krua",
      stockItemId: "stock-mae-krua",
      price: 70,
      currency: "THB",
      purchaseQuantity: 1,
      purchaseUnit: "bottle",
      effectiveAt: "2026-09-01T00:00:00.000Z",
      recordedAt: "2026-08-01T00:00:00.000Z",
      sourceReference: "future-price-list",
      approvalState: "approved",
    },
    ...["spec-no-conversion", "spec-no-yield"].map((specificationId) => ({
      observationId: `cost-${specificationId}`,
      specificationId,
      stockItemId: null,
      price: 50,
      currency: "THB",
      purchaseQuantity: 1,
      purchaseUnit: "bottle",
      effectiveAt: "2026-08-01T00:00:00.000Z",
      recordedAt: "2026-08-01T00:00:00.000Z",
      sourceReference: "price-list",
      approvalState: "approved" as const,
    })),
  ];
  snapshot.unitConversions = [
    "spec-oyster-mae-krua",
    "spec-no-yield",
  ].map((specificationId) => ({
    conversionId: `conversion-${specificationId}`,
    specificationId,
    fromUnit: "gram",
    toUnit: "bottle",
    factor: 1 / 700,
    sourceReference: "supplier-label",
    approvalState: "approved" as const,
  }));
  snapshot.usableYields = ["spec-oyster-mae-krua", "spec-no-conversion"].map(
    (specificationId) => ({
      yieldEvidenceId: `yield-${specificationId}`,
      specificationId,
      mode: "no_adjustment" as const,
      factor: 1,
      sourceReference: "sealed-product",
      approvalState: "approved" as const,
    }),
  );
  return snapshot;
}

describe("projectRecipeLineCostIdentity", () => {
  test("uses the recipe-selected specification and latest eligible approved observation", () => {
    expect(projectRecipeLineCostIdentity(line("spec-oyster-mae-krua"), master(), SNAPSHOT_AT))
      .toEqual({
        state: "ready",
        specificationId: "spec-oyster-mae-krua",
        observationId: "cost-mae-krua-2026-08",
        conversionId: "conversion-spec-oyster-mae-krua",
        yieldEvidenceId: "yield-spec-oyster-mae-krua",
      });
  });

  test.each([
    [null, "missing-specification"],
    ["spec-no-price", "missing-cost-observation"],
    ["spec-no-conversion", "missing-conversion"],
    ["spec-no-yield", "missing-yield-evidence"],
  ] as const)("fails closed for %s", (specificationId, state) => {
    expect(projectRecipeLineCostIdentity(line(specificationId), master(), SNAPSHOT_AT).state)
      .toBe(state);
  });

  test("does not infer an identity from the kitchen label or legacy ingredient id", () => {
    const legacyLine = line(null);
    legacyLine.name = "spec-oyster-mae-krua";
    legacyLine.ingredientId = "spec-oyster-mae-krua";

    expect(projectRecipeLineCostIdentity(legacyLine, master(), SNAPSHOT_AT))
      .toEqual({ state: "missing-specification", specificationId: null });
  });

  test.each([
    ["inactive", (snapshot: ReturnType<typeof master>) => {
      snapshot.ingredients[0]!.status = "inactive";
    }],
    ["missing", (snapshot: ReturnType<typeof master>) => {
      snapshot.ingredients = [];
    }],
  ] as const)("rejects a specification whose owning ingredient is %s", (_, arrange) => {
    const snapshot = master();
    arrange(snapshot);

    expect(projectRecipeLineCostIdentity(line("spec-oyster-mae-krua"), snapshot, SNAPSHOT_AT))
      .toEqual({
        state: "missing-specification",
        specificationId: "spec-oyster-mae-krua",
      });
  });

  test("treats pending cost evidence as unavailable", () => {
    const snapshot = master();
    snapshot.costObservations.push({
      ...snapshot.costObservations[0]!,
      observationId: "pending-cost",
      specificationId: "spec-no-price",
      approvalState: "pending",
    });

    expect(projectRecipeLineCostIdentity(line("spec-no-price"), snapshot, SNAPSHOT_AT))
      .toEqual({
        state: "missing-cost-observation",
        specificationId: "spec-no-price",
      });
  });
});
