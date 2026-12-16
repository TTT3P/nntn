import { describe, expect, test, vi } from "vitest";
import {
  createSupabaseCommercialFoundationGateway,
  createSupabaseCommercialGateways,
  createSupabaseCommercialTransport,
  type SupabaseCommercialSchemaApi,
} from "./SupabaseCommercialTransport.ts";

describe("Supabase Commercial transport", () => {
  test("delegates only allowlisted SELECT and RPC operations to the commercial schema API", async () => {
    const select = vi.fn(async () => ({ data: [], error: null }));
    const from = vi.fn(() => ({ select }));
    const rpc = vi.fn(async () => ({ data: "018f3f98-2222-7333-8444-123456789abc", error: null }));
    const transport = createSupabaseCommercialTransport({ from, rpc } satisfies SupabaseCommercialSchemaApi);

    await transport.select("branch", "id,code,name,revision,created_at,updated_at");
    await transport.rpc("rpc_branch_upsert", {
      p_id: null,
      p_code: "TESTBR",
      p_name: "Test Branch",
      p_expected_revision: null,
    });

    expect(from).toHaveBeenCalledWith("branch");
    expect(select).toHaveBeenCalledWith("id,code,name,revision,created_at,updated_at");
    expect(rpc).toHaveBeenCalledWith("rpc_branch_upsert", {
      p_id: null,
      p_code: "TESTBR",
      p_name: "Test Branch",
      p_expected_revision: null,
    });
  });

  test("builds a gateway only from validated browser-safe configuration", () => {
    expect(() => createSupabaseCommercialFoundationGateway({
      url: "https://example-project.supabase.co",
      publishableKey: "sb_secret_server-only-value",
    })).toThrow(expect.objectContaining({ code: "SUPABASE_PRIVILEGED_KEY_FORBIDDEN" }));

    expect(createSupabaseCommercialFoundationGateway({
      url: "https://example-project.supabase.co",
      publishableKey: "sb_publishable_12345678901234567890",
    })).toBeDefined();

    const gateways = createSupabaseCommercialGateways({
      url: "https://example-project.supabase.co",
      publishableKey: "sb_publishable_12345678901234567890",
    });
    expect(gateways.foundation).toBeDefined();
    expect(gateways.salesCatalog).toBeDefined();
    expect(gateways.pricing).toBeDefined();
    expect(gateways.branchCommercial).toBeDefined();
    expect(gateways.menuVersion).toBeDefined();
  });
});
