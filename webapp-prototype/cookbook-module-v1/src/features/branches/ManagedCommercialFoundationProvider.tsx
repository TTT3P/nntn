import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  evaluateCommercialFoundationReadiness,
  type CommercialFoundationReadiness,
  type CommercialFoundationSnapshot,
} from "../../domain/sales/commercialFoundation.ts";
import {
  SupabaseCommercialFoundationError,
  type BranchUpsertInput,
  type ChannelUpsertInput,
  type CommercialFoundationDataErrorCode,
  type CommercialFoundationGateway,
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

interface ManagedCommercialFoundationContextValue extends ManagedCommercialFoundationState {
  refresh(): Promise<void>;
  upsertBranch(input: BranchUpsertInput): Promise<void>;
  upsertChannel(input: ChannelUpsertInput): Promise<void>;
}

const INITIAL_STATE: ManagedCommercialFoundationState = {
  phase: "loading",
  operation: "idle",
  snapshot: null,
  readiness: null,
  errorCode: null,
};

const ManagedCommercialFoundationContext = createContext<ManagedCommercialFoundationContextValue | null>(null);

function sanitizedError(error: unknown): ManagedCommercialFoundationError {
  return error instanceof SupabaseCommercialFoundationError
    ? new ManagedCommercialFoundationError(error.code)
    : error instanceof ManagedCommercialFoundationError
      ? error
      : new ManagedCommercialFoundationError("COMMERCIAL_FOUNDATION_UNKNOWN_ERROR");
}

function readyState(
  snapshot: CommercialFoundationSnapshot,
  errorCode: ManagedCommercialFoundationErrorCode | null = null,
): ManagedCommercialFoundationState {
  return {
    phase: "ready",
    operation: "idle",
    snapshot,
    readiness: evaluateCommercialFoundationReadiness(snapshot),
    errorCode,
  };
}

export function ManagedCommercialFoundationProvider({
  children,
  gateway,
}: {
  readonly children: ReactNode;
  readonly gateway: CommercialFoundationGateway;
}) {
  const [state, setState] = useState<ManagedCommercialFoundationState>(INITIAL_STATE);
  const stateRef = useRef<ManagedCommercialFoundationState>(INITIAL_STATE);
  const mountedRef = useRef(true);

  const commit = useCallback((next: ManagedCommercialFoundationState): void => {
    stateRef.current = next;
    if (mountedRef.current) setState(next);
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    const previousSnapshot = stateRef.current.snapshot;
    if (previousSnapshot === null) commit(INITIAL_STATE);
    try {
      commit(readyState(await gateway.load()));
    } catch (error) {
      const sanitized = sanitizedError(error);
      commit(previousSnapshot === null ? {
        phase: "error",
        operation: "idle",
        snapshot: null,
        readiness: null,
        errorCode: sanitized.code,
      } : readyState(previousSnapshot, sanitized.code));
    }
  }, [commit, gateway]);

  const transition = useCallback(async (action: () => Promise<string>): Promise<void> => {
    const current = stateRef.current;
    if (current.operation !== "idle") {
      throw new ManagedCommercialFoundationError("COMMERCIAL_FOUNDATION_OPERATION_IN_PROGRESS");
    }
    if (current.snapshot === null) {
      throw new ManagedCommercialFoundationError("COMMERCIAL_FOUNDATION_NOT_READY");
    }
    commit({ ...current, operation: "saving", errorCode: null });
    try {
      await action();
      commit(readyState(await gateway.load()));
    } catch (error) {
      const sanitized = sanitizedError(error);
      commit(readyState(current.snapshot, sanitized.code));
      throw sanitized;
    }
  }, [commit, gateway]);

  const upsertBranch = useCallback(async (input: BranchUpsertInput): Promise<void> => {
    await transition(() => gateway.upsertBranch(input));
  }, [gateway, transition]);

  const upsertChannel = useCallback(async (input: ChannelUpsertInput): Promise<void> => {
    await transition(() => gateway.upsertChannel(input));
  }, [gateway, transition]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  const value = useMemo<ManagedCommercialFoundationContextValue>(() => ({
    ...state,
    refresh,
    upsertBranch,
    upsertChannel,
  }), [refresh, state, upsertBranch, upsertChannel]);

  return <ManagedCommercialFoundationContext.Provider value={value}>
    {children}
  </ManagedCommercialFoundationContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useManagedCommercialFoundation(): ManagedCommercialFoundationContextValue {
  const context = useContext(ManagedCommercialFoundationContext);
  if (context === null) throw new Error("MANAGED_COMMERCIAL_FOUNDATION_PROVIDER_REQUIRED");
  return context;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalManagedCommercialFoundation(): ManagedCommercialFoundationContextValue | null {
  return useContext(ManagedCommercialFoundationContext);
}
