import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  activatePriceSet,
  approveSalesItemPrice,
  createPriceSetDraft,
  createSalesItemPriceDraft,
  replaceSalesItemPriceDraftPricing,
  replacePriceSetDraftRoundingPolicy,
  setManualPriceOverride,
  submitSalesItemPriceForReview,
  withdrawSalesItemPriceReview,
  type PriceSet,
  type PricingScenarioInput,
  type RoundingPolicy,
  type SalesItemPrice,
} from "../../domain/pricing/priceSet.ts";

const OWNER = { actorId: "owner-local-evaluation", authority: "owner" as const };
const AUTOMATION = { actorId: "pricing-local-evaluation", authority: "automation" as const };

const evaluationScenario: PricingScenarioInput = {
  recipeCostThbText: "72",
  adjustments: [
    { adjustmentId: "packaging", label: "บรรจุภัณฑ์ (ตัวอย่าง)", layer: "variable", kind: "fixed_thb", valueText: "8" },
    { adjustmentId: "channel-fee", label: "ค่าช่องทาง (ตัวอย่าง)", layer: "channel", kind: "percent_of_sales", valueText: "20" },
    { adjustmentId: "overhead", label: "Overhead scenario (ตัวอย่าง)", layer: "overhead", kind: "percent_of_sales", valueText: "5" },
  ],
  targets: {
    targetFoodCostPercentText: "30",
    minimumContributionThbText: "20",
    minimumLoadedMarginPercentText: "15",
  },
};

function createEvaluationPriceSet(occurredAt: string): PriceSet {
  return createPriceSetDraft({
    priceSetId: "price-set-local-evaluation",
    code: "FRONT-COUNTER-MAIN",
    name: "หน้าร้าน สาขาหลัก",
    branchId: "branch-local-evaluation",
    channelId: "front-counter-local-evaluation",
    currency: "THB",
    roundingPolicy: { kind: "round_up", incrementThb: "10" },
    actor: AUTOMATION,
    occurredAt,
  });
}

function createEvaluationSalesItemPrice(occurredAt: string): SalesItemPrice {
  return createSalesItemPriceDraft({
    salesItemPriceId: "sales-item-price-local-evaluation",
    priceSetId: "price-set-local-evaluation",
    salesItemId: "sales-item-local-evaluation",
    recipeRevisionRef: "local-evaluation-revision-001",
    costSnapshotRef: "local-evaluation-cost-snapshot-001",
    scenario: evaluationScenario,
    roundingPolicy: { kind: "round_up", incrementThb: "10" },
    actor: AUTOMATION,
    occurredAt,
  });
}

interface LocalPricingContextValue {
  readonly priceSet: PriceSet;
  readonly salesItemPrice: SalesItemPrice;
  setRounding(policy: RoundingPolicy): void;
  updateScenario(scenario: PricingScenarioInput): void;
  setManualOverride(priceText: string, reason: string): void;
  submitForReview(): void;
  withdrawReview(): void;
  approve(): void;
  activate(): void;
  reset(): void;
}

const LocalPricingContext = createContext<LocalPricingContextValue | null>(null);

export function LocalPricingProvider({
  children,
  clock = () => new Date().toISOString(),
}: {
  children: ReactNode;
  clock?: () => string;
}) {
  const [priceSet, setPriceSet] = useState(() => createEvaluationPriceSet(clock()));
  const [salesItemPrice, setSalesItemPrice] = useState(() => createEvaluationSalesItemPrice(clock()));
  const value = useMemo<LocalPricingContextValue>(() => ({
    priceSet,
    salesItemPrice,
    setRounding(policy) {
      const occurredAt = clock();
      setPriceSet((current) => replacePriceSetDraftRoundingPolicy(
        current, policy, OWNER, occurredAt,
      ));
      setSalesItemPrice((current) => replaceSalesItemPriceDraftPricing(
        current, current.scenario, policy, OWNER, occurredAt,
      ));
    },
    updateScenario(scenario) {
      setSalesItemPrice((current) => replaceSalesItemPriceDraftPricing(
        current, scenario, current.roundingPolicy, OWNER, clock(),
      ));
    },
    setManualOverride(priceText, reason) {
      setSalesItemPrice((current) => setManualPriceOverride(current, priceText, reason, OWNER, clock()));
    },
    submitForReview() {
      setSalesItemPrice((current) => submitSalesItemPriceForReview(current, AUTOMATION, clock()));
    },
    withdrawReview() {
      setSalesItemPrice((current) => withdrawSalesItemPriceReview(current, OWNER, clock()));
    },
    approve() {
      setSalesItemPrice((current) => approveSalesItemPrice(current, OWNER, clock()));
    },
    activate() {
      setPriceSet((current) => activatePriceSet(current, [salesItemPrice], OWNER, clock()));
    },
    reset() {
      const occurredAt = clock();
      setPriceSet(createEvaluationPriceSet(occurredAt));
      setSalesItemPrice(createEvaluationSalesItemPrice(occurredAt));
    },
  }), [clock, priceSet, salesItemPrice]);
  return <LocalPricingContext.Provider value={value}>{children}</LocalPricingContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLocalPricing(): LocalPricingContextValue {
  const context = useContext(LocalPricingContext);
  if (context === null) throw new Error("LOCAL_PRICING_PROVIDER_REQUIRED");
  return context;
}
