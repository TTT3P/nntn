import { createClient } from "@supabase/supabase-js";
import { SupabaseCommercialSessionClient, type CommercialSessionGateway } from "./SupabaseCommercialSessionClient.ts";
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
import {
  SupabasePricingClient,
  type PricingGateway,
} from "./SupabasePricingClient.ts";
import {
  SupabaseBranchCommercialClient,
  type BranchCommercialGateway,
} from "./SupabaseBranchCommercialClient.ts";
import {
  SupabaseMenuVersionClient,
  type MenuVersionGateway,
} from "./SupabaseMenuVersionClient.ts";

interface SupabaseSchemaResult {
  readonly data: unknown;
  readonly error: unknown;
}

interface SupabaseSelectBuilder {
  select(columns: string): PromiseLike<SupabaseSchemaResult>;
}

export interface SupabaseCommercialSchemaApi {
  from(
    table:
      | "membership"
      | "branch"
      | "channel"
      | "sales_item"
      | "sales_item_audit"
      | "price_set"
      | "price_set_audit"
      | "sales_item_price"
      | "sales_item_price_audit"
      | "branch_menu_assignment"
      | "branch_menu_assignment_item"
      | "branch_menu_assignment_audit"
      | "branch_commercial_configuration"
      | "branch_commercial_configuration_audit"
      | "menu_version"
      | "menu_version_item"
      | "menu_version_audit"
      | "menu_publication",
  ): SupabaseSelectBuilder;
  rpc(
    functionName:
      | "rpc_branch_upsert"
      | "rpc_channel_upsert"
      | "rpc_sales_item_create"
      | "rpc_sales_item_replace_draft"
      | "rpc_sales_item_approve"
      | "rpc_sales_item_reopen"
      | "rpc_sales_item_retire"
      | "rpc_price_set_create"
      | "rpc_price_set_replace_draft"
      | "rpc_price_set_activate"
      | "rpc_price_set_retire"
      | "rpc_sales_item_price_create"
      | "rpc_sales_item_price_replace_draft"
      | "rpc_sales_item_price_set_override"
      | "rpc_sales_item_price_submit_review"
      | "rpc_sales_item_price_approve"
      | "rpc_sales_item_price_retire"
      | "rpc_branch_menu_assignment_create"
      | "rpc_branch_menu_assignment_replace_draft"
      | "rpc_branch_menu_assignment_approve"
      | "rpc_branch_commercial_configuration_create"
      | "rpc_branch_commercial_configuration_replace_draft"
      | "rpc_branch_commercial_configuration_approve"
      | "rpc_menu_version_create"
      | "rpc_menu_version_replace_draft"
      | "rpc_menu_version_submit_review"
      | "rpc_menu_version_approve"
      | "rpc_menu_version_schedule"
      | "rpc_menu_version_publish"
      | "rpc_menu_version_retire",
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
  readonly session: CommercialSessionGateway;
  readonly foundation: CommercialFoundationGateway;
  readonly salesCatalog: SalesCatalogGateway;
  readonly pricing: PricingGateway;
  readonly branchCommercial: BranchCommercialGateway;
  readonly menuVersion: MenuVersionGateway;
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
    session: new SupabaseCommercialSessionClient(supabase),
    foundation: new SupabaseCommercialFoundationClient(transport),
    salesCatalog: new SupabaseSalesCatalogClient(transport),
    pricing: new SupabasePricingClient(transport),
    branchCommercial: new SupabaseBranchCommercialClient(transport),
    menuVersion: new SupabaseMenuVersionClient(transport),
  };
}
