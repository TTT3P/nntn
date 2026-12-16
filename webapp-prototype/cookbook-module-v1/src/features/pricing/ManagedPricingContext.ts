import { createContext, useContext } from "react";
import type {
  ManagedPricingSnapshot,
  PricingCommand,
  PricingDataErrorCode,
} from "../../data/commercial/SupabasePricingClient.ts";

export type ManagedPricingErrorCode =
  | PricingDataErrorCode
  | "PRICING_NOT_LOADED"
  | "PRICING_OPERATION_IN_PROGRESS"
  | "PRICING_UNKNOWN_ERROR";

export class ManagedPricingError extends Error {
  readonly code: ManagedPricingErrorCode;

  constructor(code: ManagedPricingErrorCode) {
    super(code);
    this.name = "ManagedPricingError";
    this.code = code;
  }
}

export interface ManagedPricingState {
  readonly phase: "loading" | "ready" | "error";
  readonly operation: "idle" | "saving";
  readonly snapshot: ManagedPricingSnapshot | null;
  readonly errorCode: ManagedPricingErrorCode | null;
}

export interface ManagedPricingContextValue extends ManagedPricingState {
  refresh(): Promise<void>;
  execute(command: PricingCommand): Promise<void>;
}

export const INITIAL_MANAGED_PRICING_STATE: ManagedPricingState = {
  phase: "loading",
  operation: "idle",
  snapshot: null,
  errorCode: null,
};

export const ManagedPricingContext = createContext<ManagedPricingContextValue | null>(null);

export function useManagedPricing(): ManagedPricingContextValue {
  const context = useContext(ManagedPricingContext);
  if (context === null) throw new Error("MANAGED_PRICING_PROVIDER_REQUIRED");
  return context;
}

export function useOptionalManagedPricing(): ManagedPricingContextValue | null {
  return useContext(ManagedPricingContext);
}
