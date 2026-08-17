import { describe, expect, test } from "vitest";
import { calculateDirectIngredientCost } from "./directIngredientCost.ts";
import type {
  DirectIngredientCostInput,
  FoodCostConversionEvidence,
  FoodCostObservation,
  FoodCostYieldEvidence,
} from "./types.ts";

const SNAPSHOT_AT = "2026-08-13T00:00:00.000Z";

function observation(overrides: Partial<FoodCostObservation> = {}): FoodCostObservation {
  return {
    observationId: "obs-001",
    specificationId: "spec-001",
    priceText: "52",
    currency: "THB",
    purchasePack: {
      label: "1 แกลลอน",
      packCountText: "1",
      netContentQuantityText: "3.2",
      netContentUnit: "L",
    },
    effectiveAt: "2026-08-10T00:00:00.000Z",
    recordedAt: "2026-08-10T12:00:00.000Z",
    approvalState: "approved",
    ...overrides,
  };
}

function yieldEvidence(overrides: Partial<FoodCostYieldEvidence> = {}): FoodCostYieldEvidence {
  return {
    yieldEvidenceId: "yield-001",
    specificationId: "spec-001",
    factorText: "1",
    approvalState: "approved",
    ...overrides,
  };
}

function conversion(overrides: Partial<FoodCostConversionEvidence> = {}): FoodCostConversionEvidence {
  return {
    conversionId: "conversion-001",
    specificationId: "spec-001",
    fromUnit: "ช้อนชา",
    toUnit: "g",
    factorText: "5",
    approvalState: "approved",
    ...overrides,
  };
}

function calculate(overrides: Partial<DirectIngredientCostInput> = {}) {
  return calculateDirectIngredientCost({
    specificationId: "spec-001",
    quantityText: "160",
    unit: "ml",
    observations: [observation()],
    conversions: [],
    usableYield: yieldEvidence(),
    snapshotAt: SNAPSHOT_AT,
    ...overrides,
  });
}

describe("calculateDirectIngredientCost", () => {
  test("derives cost without rewriting the kitchen quantity or its evidence", () => {
    const input: DirectIngredientCostInput = {
      specificationId: "spec-001",
      quantityText: "1/2",
      unit: "ช้อนชา",
      observations: [observation({
        priceText: "100",
        purchasePack: {
          label: "1 ถุง",
          packCountText: "1",
          netContentQuantityText: "1",
          netContentUnit: "kg",
        },
      })],
      conversions: [conversion()],
      usableYield: yieldEvidence(),
      snapshotAt: SNAPSHOT_AT,
    };
    const before = structuredClone(input);

    expect(calculateDirectIngredientCost(input)).toMatchObject({ state: "ready" });
    expect(input).toEqual(before);
    expect(input).toMatchObject({ quantityText: "1/2", unit: "ช้อนชา" });
  });

  test("costs 160 ml from a 3.2 L pack priced at 52 THB", () => {
    expect(calculate()).toEqual({
      state: "ready",
      exactCost: { numerator: "13", denominator: "5" },
      displayCostThb: "2.60",
      warningCodes: [],
      evidenceIds: ["obs-001", "yield-001"],
    });
  });

  test("costs two eggs from a tray of thirty without converting to grams", () => {
    expect(calculate({
      quantityText: "2",
      unit: "ฟอง",
      observations: [observation({
        priceText: "120",
        purchasePack: {
          label: "1 แผง",
          packCountText: "1",
          netContentQuantityText: "30",
          netContentUnit: "ฟอง",
        },
      })],
    })).toMatchObject({
      state: "ready",
      exactCost: { numerator: "8", denominator: "1" },
      displayCostThb: "8.00",
    });
  });

  test("keeps a spoon quantity incomplete until specification evidence converts it", () => {
    expect(calculate({
      quantityText: "1/2",
      unit: "ช้อนชา",
      observations: [observation({
        priceText: "100",
        purchasePack: {
          label: "1 ถุง",
          packCountText: "1",
          netContentQuantityText: "1",
          netContentUnit: "kg",
        },
      })],
    })).toEqual({
      state: "incomplete",
      reasonCode: "MISSING_CONVERSION",
      warningCodes: [],
      evidenceIds: ["obs-001", "yield-001"],
    });

    expect(calculate({
      quantityText: "1/2",
      unit: "ช้อนชา",
      observations: [observation({
        priceText: "100",
        purchasePack: {
          label: "1 ถุง",
          packCountText: "1",
          netContentQuantityText: "1",
          netContentUnit: "kg",
        },
      })],
      conversions: [conversion()],
    })).toMatchObject({
      state: "ready",
      exactCost: { numerator: "1", denominator: "4" },
      displayCostThb: "0.25",
      evidenceIds: ["obs-001", "yield-001", "conversion-001"],
    });
  });

  test("uses the mathematical inverse of approved pack-to-recipe conversion evidence", () => {
    expect(calculate({
      quantityText: "70",
      unit: "g",
      observations: [observation({
        priceText: "65",
        purchasePack: { label: "1 ขวด", packCountText: "1", netContentQuantityText: "1", netContentUnit: "bottle" },
      })],
      conversions: [conversion({ fromUnit: "bottle", toUnit: "g", factorText: "700" })],
    })).toMatchObject({
      state: "ready",
      exactCost: { numerator: "13", denominator: "2" },
      displayCostThb: "6.50",
      evidenceIds: ["obs-001", "yield-001", "conversion-001"],
    });
  });

  test("divides by usable yield instead of assuming all purchased weight is usable", () => {
    expect(calculate({
      quantityText: "180",
      unit: "g",
      observations: [observation({
        priceText: "300",
        purchasePack: {
          label: "1 กิโลกรัม",
          packCountText: "1",
          netContentQuantityText: "1",
          netContentUnit: "kg",
        },
      })],
      usableYield: yieldEvidence({ factorText: "0.8" }),
    })).toMatchObject({
      state: "ready",
      exactCost: { numerator: "135", denominator: "2" },
      displayCostThb: "67.50",
    });
  });

  test.each([
    ["2026-07-14T00:00:00.000Z", []],
    ["2026-07-13T00:00:00.000Z", ["STALE_COST_OBSERVATION"]],
  ])("uses price from %s while applying the 30-day stale boundary", (effectiveAt, warningCodes) => {
    expect(calculate({ observations: [observation({ effectiveAt })] })).toMatchObject({
      state: "ready",
      displayCostThb: "2.60",
      warningCodes,
    });
  });

  test.each([
    [{ specificationId: null }, "MISSING_SPECIFICATION"],
    [{ observations: [] }, "MISSING_COST_OBSERVATION"],
    [{ quantityText: "0" }, "INVALID_QUANTITY"],
    [{ usableYield: null }, "MISSING_YIELD_EVIDENCE"],
    [{ usableYield: yieldEvidence({ factorText: "0" }) }, "INVALID_YIELD"],
    [{ observations: [observation({ currency: "USD" })] }, "UNSUPPORTED_CURRENCY"],
    [{ observations: [observation({ priceText: "0" })] }, "INVALID_PURCHASE_PACK"],
    [{ observations: [observation({ purchasePack: { label: "bad", packCountText: "0", netContentQuantityText: "3.2", netContentUnit: "L" } })] }, "INVALID_PURCHASE_PACK"],
  ] as const)("returns local incomplete reason %s", (overrides, reasonCode) => {
    expect(calculate(overrides)).toMatchObject({ state: "incomplete", reasonCode });
  });

  test("selects the latest eligible observation deterministically", () => {
    expect(calculate({
      observations: [
        observation({ observationId: "obs-older", priceText: "40", effectiveAt: "2026-08-01T00:00:00.000Z" }),
        observation({ observationId: "obs-future", priceText: "999", effectiveAt: "2026-08-14T00:00:00.000Z" }),
        observation({ observationId: "obs-pending", priceText: "999", approvalState: "pending" }),
        observation({ observationId: "obs-latest" }),
      ],
    })).toMatchObject({
      state: "ready",
      displayCostThb: "2.60",
      evidenceIds: ["obs-latest", "yield-001"],
    });
  });
});
