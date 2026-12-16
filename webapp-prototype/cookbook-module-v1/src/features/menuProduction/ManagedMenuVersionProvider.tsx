import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  SupabaseMenuVersionError,
  type ManagedMenuVersionSnapshot,
  type MenuVersionCommand,
  type MenuVersionGateway,
} from "../../data/commercial/SupabaseMenuVersionClient.ts";
import {
  INITIAL_MANAGED_MENU_VERSION_STATE,
  ManagedMenuVersionContext,
  ManagedMenuVersionError,
  type ManagedMenuVersionContextValue,
  type ManagedMenuVersionErrorCode,
  type ManagedMenuVersionState,
} from "./ManagedMenuVersionContext.ts";

function sanitizedError(error: unknown): ManagedMenuVersionError {
  return error instanceof SupabaseMenuVersionError
    ? new ManagedMenuVersionError(error.code)
    : error instanceof ManagedMenuVersionError
      ? error
      : new ManagedMenuVersionError("MENU_VERSION_UNKNOWN_ERROR");
}

function readyState(
  snapshot: ManagedMenuVersionSnapshot,
  errorCode: ManagedMenuVersionErrorCode | null = null,
): ManagedMenuVersionState {
  return { phase: "ready", operation: "idle", snapshot, errorCode };
}

export function ManagedMenuVersionProvider({
  children,
  gateway,
}: {
  readonly children: ReactNode;
  readonly gateway: MenuVersionGateway;
}) {
  const [state, setState] = useState<ManagedMenuVersionState>(INITIAL_MANAGED_MENU_VERSION_STATE);
  const stateRef = useRef<ManagedMenuVersionState>(INITIAL_MANAGED_MENU_VERSION_STATE);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  const commit = useCallback((next: ManagedMenuVersionState): void => {
    stateRef.current = next;
    if (mountedRef.current) setState(next);
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    if (inFlightRef.current) {
      if (stateRef.current.operation === "saving") {
        throw new ManagedMenuVersionError("MENU_VERSION_OPERATION_IN_PROGRESS");
      }
      return;
    }
    inFlightRef.current = true;
    const previous = stateRef.current.snapshot;
    if (previous === null) commit(INITIAL_MANAGED_MENU_VERSION_STATE);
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

  const execute = useCallback(async (command: MenuVersionCommand): Promise<void> => {
    const current = stateRef.current;
    if (inFlightRef.current || current.operation !== "idle") {
      throw new ManagedMenuVersionError("MENU_VERSION_OPERATION_IN_PROGRESS");
    }
    if (current.snapshot === null) throw new ManagedMenuVersionError("MENU_VERSION_NOT_LOADED");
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

  const value = useMemo<ManagedMenuVersionContextValue>(() => ({
    ...state,
    refresh,
    execute,
  }), [execute, refresh, state]);

  return <ManagedMenuVersionContext.Provider value={value}>
    {children}
  </ManagedMenuVersionContext.Provider>;
}
