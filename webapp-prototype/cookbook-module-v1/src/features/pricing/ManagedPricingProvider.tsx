import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  SupabasePricingError,
  type ManagedPricingSnapshot,
  type PricingCommand,
  type PricingGateway,
} from "../../data/commercial/SupabasePricingClient.ts";
import {
  INITIAL_MANAGED_PRICING_STATE,
  ManagedPricingContext,
  ManagedPricingError,
  type ManagedPricingContextValue,
  type ManagedPricingErrorCode,
  type ManagedPricingState,
} from "./ManagedPricingContext.ts";

function sanitizedError(error: unknown): ManagedPricingError {
  return error instanceof SupabasePricingError
    ? new ManagedPricingError(error.code)
    : error instanceof ManagedPricingError
      ? error
      : new ManagedPricingError("PRICING_UNKNOWN_ERROR");
}

function readyState(
  snapshot: ManagedPricingSnapshot,
  errorCode: ManagedPricingErrorCode | null = null,
): ManagedPricingState {
  return { phase: "ready", operation: "idle", snapshot, errorCode };
}

export function ManagedPricingProvider({
  children,
  gateway,
}: {
  readonly children: ReactNode;
  readonly gateway: PricingGateway;
}) {
  const [state, setState] = useState<ManagedPricingState>(INITIAL_MANAGED_PRICING_STATE);
  const stateRef = useRef<ManagedPricingState>(INITIAL_MANAGED_PRICING_STATE);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  const commit = useCallback((next: ManagedPricingState): void => {
    stateRef.current = next;
    if (mountedRef.current) setState(next);
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    if (inFlightRef.current) {
      if (stateRef.current.operation === "saving") {
        throw new ManagedPricingError("PRICING_OPERATION_IN_PROGRESS");
      }
      return;
    }
    inFlightRef.current = true;
    const previousSnapshot = stateRef.current.snapshot;
    if (previousSnapshot === null) commit(INITIAL_MANAGED_PRICING_STATE);
    try {
      commit(readyState(await gateway.load()));
    } catch (error) {
      const sanitized = sanitizedError(error);
      commit(previousSnapshot === null ? {
        phase: "error",
        operation: "idle",
        snapshot: null,
        errorCode: sanitized.code,
      } : readyState(previousSnapshot, sanitized.code));
    } finally {
      inFlightRef.current = false;
    }
  }, [commit, gateway]);

  const execute = useCallback(async (command: PricingCommand): Promise<void> => {
    const current = stateRef.current;
    if (inFlightRef.current || current.operation !== "idle") {
      throw new ManagedPricingError("PRICING_OPERATION_IN_PROGRESS");
    }
    if (current.snapshot === null) {
      throw new ManagedPricingError("PRICING_NOT_LOADED");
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
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  const value = useMemo<ManagedPricingContextValue>(() => ({
    ...state,
    refresh,
    execute,
  }), [execute, refresh, state]);

  return <ManagedPricingContext.Provider value={value}>
    {children}
  </ManagedPricingContext.Provider>;
}
