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

interface SupabaseSchemaResult {
  readonly data: unknown;
  readonly error: unknown;
}

interface SupabaseSelectBuilder {
  select(columns: string): PromiseLike<SupabaseSchemaResult>;
}

export interface SupabaseCommercialSchemaApi {
  from(table: "membership" | "branch" | "channel"): SupabaseSelectBuilder;
  rpc(
    functionName: "rpc_branch_upsert" | "rpc_channel_upsert",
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
  const config = parseSupabaseCommercialConfig(input);
  const supabase = createClient(config.url, config.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  const schemaApi = supabase.schema("cookbook_commercial") as unknown as SupabaseCommercialSchemaApi;
  return new SupabaseCommercialFoundationClient(createSupabaseCommercialTransport(schemaApi));
}
