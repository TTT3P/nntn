import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  SupabaseSalesCatalogError,
  type ApproveSalesItemInput,
  type CreateSalesItemInput,
  type ReplaceSalesItemDraftInput,
  type SalesCatalogGateway,
  type TransitionSalesItemInput,
} from "../../data/commercial/SupabaseSalesCatalogClient.ts";
import type { SalesItem } from "../../domain/sales/salesCatalog.ts";
import {
  INITIAL_MANAGED_SALES_CATALOG_STATE,
  ManagedSalesCatalogContext,
  ManagedSalesCatalogError,
  type ManagedSalesCatalogContextValue,
  type ManagedSalesCatalogErrorCode,
  type ManagedSalesCatalogState,
} from "./ManagedSalesCatalogContext.ts";

function sanitizedError(error: unknown): ManagedSalesCatalogError {
  return error instanceof SupabaseSalesCatalogError
    ? new ManagedSalesCatalogError(error.code)
    : error instanceof ManagedSalesCatalogError
      ? error
      : new ManagedSalesCatalogError("SALES_CATALOG_UNKNOWN_ERROR");
}

function readyState(
  items: readonly SalesItem[],
  errorCode: ManagedSalesCatalogErrorCode | null = null,
): ManagedSalesCatalogState {
  return { phase: "ready", operation: "idle", items, errorCode };
}

export function ManagedSalesCatalogProvider({
  children,
  gateway,
}: {
  readonly children: ReactNode;
  readonly gateway: SalesCatalogGateway;
}) {
  const [state, setState] = useState<ManagedSalesCatalogState>(INITIAL_MANAGED_SALES_CATALOG_STATE);
  const stateRef = useRef<ManagedSalesCatalogState>(INITIAL_MANAGED_SALES_CATALOG_STATE);
  const mountedRef = useRef(true);

  const commit = useCallback((next: ManagedSalesCatalogState): void => {
    stateRef.current = next;
    if (mountedRef.current) setState(next);
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    const previousItems = stateRef.current.items;
    if (previousItems === null) commit(INITIAL_MANAGED_SALES_CATALOG_STATE);
    try {
      commit(readyState(await gateway.load()));
    } catch (error) {
      const sanitized = sanitizedError(error);
      commit(previousItems === null ? {
        phase: "error",
        operation: "idle",
        items: null,
        errorCode: sanitized.code,
      } : readyState(previousItems, sanitized.code));
    }
  }, [commit, gateway]);

  const transition = useCallback(async (action: () => Promise<string>): Promise<void> => {
    const current = stateRef.current;
    if (current.operation !== "idle") {
      throw new ManagedSalesCatalogError("SALES_CATALOG_OPERATION_IN_PROGRESS");
    }
    if (current.items === null) {
      throw new ManagedSalesCatalogError("SALES_CATALOG_NOT_LOADED");
    }
    commit({ ...current, operation: "saving", errorCode: null });
    try {
      await action();
      commit(readyState(await gateway.load()));
    } catch (error) {
      const sanitized = sanitizedError(error);
      commit(readyState(current.items, sanitized.code));
      throw sanitized;
    }
  }, [commit, gateway]);

  const create = useCallback(async (input: CreateSalesItemInput): Promise<void> => {
    await transition(() => gateway.create(input));
  }, [gateway, transition]);

  const replaceDraft = useCallback(async (input: ReplaceSalesItemDraftInput): Promise<void> => {
    await transition(() => gateway.replaceDraft(input));
  }, [gateway, transition]);

  const approve = useCallback(async (input: ApproveSalesItemInput): Promise<void> => {
    await transition(() => gateway.approve(input));
  }, [gateway, transition]);

  const reopen = useCallback(async (input: TransitionSalesItemInput): Promise<void> => {
    await transition(() => gateway.reopen(input));
  }, [gateway, transition]);

  const retire = useCallback(async (input: TransitionSalesItemInput): Promise<void> => {
    await transition(() => gateway.retire(input));
  }, [gateway, transition]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  const value = useMemo<ManagedSalesCatalogContextValue>(() => ({
    ...state,
    refresh,
    create,
    replaceDraft,
    approve,
    reopen,
    retire,
  }), [approve, create, refresh, reopen, replaceDraft, retire, state]);

  return <ManagedSalesCatalogContext.Provider value={value}>
    {children}
  </ManagedSalesCatalogContext.Provider>;
}
