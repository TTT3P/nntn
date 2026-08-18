import { createContext, useContext } from "react";
import type {
  BranchCommercialCommand,
  BranchCommercialDataErrorCode,
  ManagedBranchCommercialSnapshot,
} from "../../data/commercial/SupabaseBranchCommercialClient.ts";

export type ManagedBranchCommercialErrorCode =
  | BranchCommercialDataErrorCode
  | "BRANCH_COMMERCIAL_NOT_LOADED"
  | "BRANCH_COMMERCIAL_OPERATION_IN_PROGRESS"
  | "BRANCH_COMMERCIAL_UNKNOWN_ERROR";

export class ManagedBranchCommercialError extends Error {
  readonly code: ManagedBranchCommercialErrorCode;

  constructor(code: ManagedBranchCommercialErrorCode) {
    super(code);
    this.name = "ManagedBranchCommercialError";
    this.code = code;
  }
}

export interface ManagedBranchCommercialState {
  readonly phase: "loading" | "ready" | "error";
  readonly operation: "idle" | "saving";
  readonly snapshot: ManagedBranchCommercialSnapshot | null;
  readonly errorCode: ManagedBranchCommercialErrorCode | null;
}

export interface ManagedBranchCommercialContextValue extends ManagedBranchCommercialState {
  refresh(): Promise<void>;
  execute(command: BranchCommercialCommand): Promise<void>;
}

export const INITIAL_MANAGED_BRANCH_COMMERCIAL_STATE: ManagedBranchCommercialState = {
  phase: "loading",
  operation: "idle",
  snapshot: null,
  errorCode: null,
};

export const ManagedBranchCommercialContext =
  createContext<ManagedBranchCommercialContextValue | null>(null);

export function useManagedBranchCommercial(): ManagedBranchCommercialContextValue {
  const context = useContext(ManagedBranchCommercialContext);
  if (context === null) throw new Error("MANAGED_BRANCH_COMMERCIAL_PROVIDER_REQUIRED");
  return context;
}

export function useOptionalManagedBranchCommercial(): ManagedBranchCommercialContextValue | null {
  return useContext(ManagedBranchCommercialContext);
}
