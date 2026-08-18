import { createClient } from "@supabase/supabase-js";
import {
  SupabaseCommercialFoundationClient,
  type CommercialFoundationGateway,
  type SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";
import {
  parseSupabaseCommercialConfig,
  type SupabaseCommercialConfig,
} from "./SupabaseCommercialConfig.ts";
import {
  SupabaseSalesCatalogClient,
  type SalesCatalogGateway,
} from "./SupabaseSalesCatalogClient.ts";

interface SupabaseSchemaResult {
  readonly data: unknown;
  readonly error: unknown;
}

interface SupabaseSelectBuilder {
  select(columns: string): PromiseLike<SupabaseSchemaResult>;
}

export interface SupabaseCommercialSchemaApi {
  from(
    table: "membership" | "branch" | "channel" | "sales_item" | "sales_item_audit",
  ): SupabaseSelectBuilder;
  rpc(
    functionName:
      | "rpc_branch_upsert"
      | "rpc_channel_upsert"
      | "rpc_sales_item_create"
      | "rpc_sales_item_replace_draft"
      | "rpc_sales_item_approve"
      | "rpc_sales_item_reopen"
      | "rpc_sales_item_retire",
    arguments_: Readonly<Record<string, unknown>>,
  ): PromiseLike<SupabaseSchemaResult>;
}

export function createSupabaseCommercialTransport(
  schemaApi: SupabaseCommercialSchemaApi,
): SupabaseCommercialTransport {
  return {
    async select(table, columns) {
      return await schemaApi.from(table).select(columns);
    },
    async rpc(functionName, arguments_) {
      return await schemaApi.rpc(functionName, arguments_);
    },
  };
}

export function createSupabaseCommercialFoundationGateway(
  input: SupabaseCommercialConfig,
): CommercialFoundationGateway {
  return createSupabaseCommercialGateways(input).foundation;
}

export interface SupabaseCommercialGateways {
  readonly foundation: CommercialFoundationGateway;
  readonly salesCatalog: SalesCatalogGateway;
}

export function createSupabaseCommercialGateways(
  input: SupabaseCommercialConfig,
): SupabaseCommercialGateways {
  const config = parseSupabaseCommercialConfig(input);
  const supabase = createClient(config.url, config.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  const schemaApi = supabase.schema("cookbook_commercial") as unknown as SupabaseCommercialSchemaApi;
  const transport = createSupabaseCommercialTransport(schemaApi);
  return {
    foundation: new SupabaseCommercialFoundationClient(transport),
    salesCatalog: new SupabaseSalesCatalogClient(transport),
  };
}
