import { createContext, useContext } from "react";
import type { SalesItem } from "../../domain/sales/salesCatalog.ts";
import type {
  ApproveSalesItemInput,
  CreateSalesItemInput,
  ReplaceSalesItemDraftInput,
  SalesCatalogDataErrorCode,
  TransitionSalesItemInput,
} from "../../data/commercial/SupabaseSalesCatalogClient.ts";

export type ManagedSalesCatalogErrorCode =
  | SalesCatalogDataErrorCode
  | "SALES_CATALOG_NOT_LOADED"
  | "SALES_CATALOG_OPERATION_IN_PROGRESS"
  | "SALES_CATALOG_UNKNOWN_ERROR";

export class ManagedSalesCatalogError extends Error {
  readonly code: ManagedSalesCatalogErrorCode;

  constructor(code: ManagedSalesCatalogErrorCode) {
    super(code);
    this.name = "ManagedSalesCatalogError";
    this.code = code;
  }
}

export interface ManagedSalesCatalogState {
  readonly phase: "loading" | "ready" | "error";
  readonly operation: "idle" | "saving";
  readonly items: readonly SalesItem[] | null;
  readonly errorCode: ManagedSalesCatalogErrorCode | null;
}

export interface ManagedSalesCatalogContextValue extends ManagedSalesCatalogState {
  refresh(): Promise<void>;
  create(input: CreateSalesItemInput): Promise<void>;
  replaceDraft(input: ReplaceSalesItemDraftInput): Promise<void>;
  approve(input: ApproveSalesItemInput): Promise<void>;
  reopen(input: TransitionSalesItemInput): Promise<void>;
  retire(input: TransitionSalesItemInput): Promise<void>;
}

export const INITIAL_MANAGED_SALES_CATALOG_STATE: ManagedSalesCatalogState = {
  phase: "loading",
  operation: "idle",
  items: null,
  errorCode: null,
};

export const ManagedSalesCatalogContext = createContext<ManagedSalesCatalogContextValue | null>(null);

export function useManagedSalesCatalog(): ManagedSalesCatalogContextValue {
  const context = useContext(ManagedSalesCatalogContext);
  if (context === null) throw new Error("MANAGED_SALES_CATALOG_PROVIDER_REQUIRED");
  return context;
}

export function useOptionalManagedSalesCatalog(): ManagedSalesCatalogContextValue | null {
  return useContext(ManagedSalesCatalogContext);
}
