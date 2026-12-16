import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  SupabaseBranchCommercialError,
  type BranchCommercialCommand,
  type BranchCommercialGateway,
  type ManagedBranchCommercialSnapshot,
} from "../../data/commercial/SupabaseBranchCommercialClient.ts";
import {
  INITIAL_MANAGED_BRANCH_COMMERCIAL_STATE,
  ManagedBranchCommercialContext,
  ManagedBranchCommercialError,
  type ManagedBranchCommercialContextValue,
  type ManagedBranchCommercialErrorCode,
  type ManagedBranchCommercialState,
} from "./ManagedBranchCommercialContext.ts";

function sanitizedError(error: unknown): ManagedBranchCommercialError {
  return error instanceof SupabaseBranchCommercialError
    ? new ManagedBranchCommercialError(error.code)
    : error instanceof ManagedBranchCommercialError
      ? error
      : new ManagedBranchCommercialError("BRANCH_COMMERCIAL_UNKNOWN_ERROR");
}

function readyState(
  snapshot: ManagedBranchCommercialSnapshot,
  errorCode: ManagedBranchCommercialErrorCode | null = null,
): ManagedBranchCommercialState {
  return { phase: "ready", operation: "idle", snapshot, errorCode };
}

export function ManagedBranchCommercialProvider({
  children,
  gateway,
}: {
  readonly children: ReactNode;
  readonly gateway: BranchCommercialGateway;
}) {
  const [state, setState] = useState<ManagedBranchCommercialState>(
    INITIAL_MANAGED_BRANCH_COMMERCIAL_STATE,
  );
  const stateRef = useRef<ManagedBranchCommercialState>(INITIAL_MANAGED_BRANCH_COMMERCIAL_STATE);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  const commit = useCallback((next: ManagedBranchCommercialState): void => {
    stateRef.current = next;
    if (mountedRef.current) setState(next);
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    if (inFlightRef.current) {
      if (stateRef.current.operation === "saving") {
        throw new ManagedBranchCommercialError("BRANCH_COMMERCIAL_OPERATION_IN_PROGRESS");
      }
      return;
    }
    inFlightRef.current = true;
    const previous = stateRef.current.snapshot;
    if (previous === null) commit(INITIAL_MANAGED_BRANCH_COMMERCIAL_STATE);
    try {
      commit(readyState(await gateway.load()));
    } catch (error) {
      const sanitized = sanitizedError(error);
      commit(previous === null ? {
        phase: "error",
        operation: "idle",
        snapshot: null,
        errorCode: sanitized.code,
      } : readyState(previous, sanitized.code));
    } finally {
      inFlightRef.current = false;
    }
  }, [commit, gateway]);

  const execute = useCallback(async (command: BranchCommercialCommand): Promise<void> => {
    const current = stateRef.current;
    if (inFlightRef.current || current.operation !== "idle") {
      throw new ManagedBranchCommercialError("BRANCH_COMMERCIAL_OPERATION_IN_PROGRESS");
    }
    if (current.snapshot === null) {
      throw new ManagedBranchCommercialError("BRANCH_COMMERCIAL_NOT_LOADED");
    }
    inFlightRef.current = true;
    commit({ ...current, operation: "saving", errorCode: null });
    try {
      await gateway.execute(command);
      commit(readyState(await gateway.load()));
    } catch (error) {
      const sanitized = sanitizedError(error);
      commit(readyState(current.snapshot, sanitized.code));
      throw sanitized;
    } finally {
      inFlightRef.current = false;
    }
  }, [commit, gateway]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => { mountedRef.current = false; };
  }, [refresh]);

  const value = useMemo<ManagedBranchCommercialContextValue>(() => ({
    ...state,
    refresh,
    execute,
  }), [execute, refresh, state]);

  return <ManagedBranchCommercialContext.Provider value={value}>
    {children}
  </ManagedBranchCommercialContext.Provider>;
}
