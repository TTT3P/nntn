import { createContext, useContext } from "react";
import type {
  CommercialFoundationReadiness,
  CommercialFoundationSnapshot,
} from "../../domain/sales/commercialFoundation.ts";
import type {
  BranchUpsertInput,
  ChannelUpsertInput,
  CommercialFoundationDataErrorCode,
} from "../../data/commercial/SupabaseCommercialFoundationClient.ts";

export type ManagedCommercialFoundationErrorCode =
  | CommercialFoundationDataErrorCode
  | "COMMERCIAL_FOUNDATION_NOT_READY"
  | "COMMERCIAL_FOUNDATION_OPERATION_IN_PROGRESS"
  | "COMMERCIAL_FOUNDATION_UNKNOWN_ERROR";

export class ManagedCommercialFoundationError extends Error {
  readonly code: ManagedCommercialFoundationErrorCode;

  constructor(code: ManagedCommercialFoundationErrorCode) {
    super(code);
    this.name = "ManagedCommercialFoundationError";
    this.code = code;
  }
}

export interface ManagedCommercialFoundationState {
  readonly phase: "loading" | "ready" | "error";
  readonly operation: "idle" | "saving";
  readonly snapshot: CommercialFoundationSnapshot | null;
  readonly readiness: CommercialFoundationReadiness | null;
  readonly errorCode: ManagedCommercialFoundationErrorCode | null;
}

export interface ManagedCommercialFoundationContextValue extends ManagedCommercialFoundationState {
  refresh(): Promise<void>;
  upsertBranch(input: BranchUpsertInput): Promise<void>;
  upsertChannel(input: ChannelUpsertInput): Promise<void>;
}

export const INITIAL_MANAGED_COMMERCIAL_FOUNDATION_STATE: ManagedCommercialFoundationState = {
  phase: "loading",
  operation: "idle",
  snapshot: null,
  readiness: null,
  errorCode: null,
};

export const ManagedCommercialFoundationContext = createContext<ManagedCommercialFoundationContextValue | null>(null);

export function useManagedCommercialFoundation(): ManagedCommercialFoundationContextValue {
  const context = useContext(ManagedCommercialFoundationContext);
  if (context === null) throw new Error("MANAGED_COMMERCIAL_FOUNDATION_PROVIDER_REQUIRED");
  return context;
}

export function useOptionalManagedCommercialFoundation(): ManagedCommercialFoundationContextValue | null {
  return useContext(ManagedCommercialFoundationContext);
}
