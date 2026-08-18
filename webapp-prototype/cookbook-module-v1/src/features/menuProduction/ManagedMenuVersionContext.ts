import { createContext, useContext } from "react";
import type {
  ManagedMenuVersionSnapshot,
  MenuVersionCommand,
  MenuVersionDataErrorCode,
} from "../../data/commercial/SupabaseMenuVersionClient.ts";

export type ManagedMenuVersionErrorCode =
  | MenuVersionDataErrorCode
  | "MENU_VERSION_NOT_LOADED"
  | "MENU_VERSION_OPERATION_IN_PROGRESS"
  | "MENU_VERSION_UNKNOWN_ERROR";

export class ManagedMenuVersionError extends Error {
  readonly code: ManagedMenuVersionErrorCode;

  constructor(code: ManagedMenuVersionErrorCode) {
    super(code);
    this.name = "ManagedMenuVersionError";
    this.code = code;
  }
}

export interface ManagedMenuVersionState {
  readonly phase: "loading" | "ready" | "error";
  readonly operation: "idle" | "saving";
  readonly snapshot: ManagedMenuVersionSnapshot | null;
  readonly errorCode: ManagedMenuVersionErrorCode | null;
}

export interface ManagedMenuVersionContextValue extends ManagedMenuVersionState {
  refresh(): Promise<void>;
  execute(command: MenuVersionCommand): Promise<void>;
}

export const INITIAL_MANAGED_MENU_VERSION_STATE: ManagedMenuVersionState = {
  phase: "loading",
  operation: "idle",
  snapshot: null,
  errorCode: null,
};

export const ManagedMenuVersionContext = createContext<ManagedMenuVersionContextValue | null>(null);

export function useManagedMenuVersion(): ManagedMenuVersionContextValue {
  const context = useContext(ManagedMenuVersionContext);
  if (context === null) throw new Error("MANAGED_MENU_VERSION_PROVIDER_REQUIRED");
  return context;
}

export function useOptionalManagedMenuVersion(): ManagedMenuVersionContextValue | null {
  return useContext(ManagedMenuVersionContext);
}
