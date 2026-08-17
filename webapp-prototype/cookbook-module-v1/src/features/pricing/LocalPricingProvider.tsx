import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  approvePriceSet,
  createPriceSetDraft,
  replacePriceSetDraftPricing,
  setManualPriceOverride,
  submitPriceSetForReview,
  type PriceSet,
  type PricingScenarioInput,
  type RoundingPolicy,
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

function createEvaluationDraft(occurredAt: string): PriceSet {
  return createPriceSetDraft({
    priceSetId: "price-set-local-evaluation",
    salesItemId: "sales-item-local-evaluation",
    scenario: evaluationScenario,
    roundingPolicy: { kind: "round_up", incrementThb: "10" },
    actor: AUTOMATION,
    occurredAt,
  });
}

interface LocalPricingContextValue {
  readonly priceSet: PriceSet;
  setRounding(policy: RoundingPolicy): void;
  updateScenario(scenario: PricingScenarioInput): void;
  setManualOverride(priceText: string, reason: string): void;
  submitForReview(): void;
  approve(): void;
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
  const [priceSet, setPriceSet] = useState(() => createEvaluationDraft(clock()));
  const value = useMemo<LocalPricingContextValue>(() => ({
    priceSet,
    setRounding(policy) {
      setPriceSet((current) => replacePriceSetDraftPricing(
        current, current.scenario, policy, OWNER, clock(),
      ));
    },
    updateScenario(scenario) {
      setPriceSet((current) => replacePriceSetDraftPricing(
        current, scenario, current.roundingPolicy, OWNER, clock(),
      ));
    },
    setManualOverride(priceText, reason) {
      setPriceSet((current) => setManualPriceOverride(current, priceText, reason, OWNER, clock()));
    },
    submitForReview() {
      setPriceSet((current) => submitPriceSetForReview(current, AUTOMATION, clock()));
    },
    approve() {
      setPriceSet((current) => approvePriceSet(current, OWNER, clock()));
    },
    reset() {
      setPriceSet(createEvaluationDraft(clock()));
    },
  }), [clock, priceSet]);
  return <LocalPricingContext.Provider value={value}>{children}</LocalPricingContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLocalPricing(): LocalPricingContextValue {
  const context = useContext(LocalPricingContext);
  if (context === null) throw new Error("LOCAL_PRICING_PROVIDER_REQUIRED");
  return context;
}
