import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";
import { SupabaseCommercialSessionClient } from "./SupabaseCommercialSessionClient.ts";

function client(auth: Record<string, unknown>): SupabaseClient {
  return { auth } as unknown as SupabaseClient;
}

const session = {
  user: { id: "018f3f98-1111-7222-8333-123456789abc", email: "owner@nntn.test" },
};

describe("SupabaseCommercialSessionClient", () => {
  test("projects only the stable auth identity from a current session", async () => {
    const gateway = new SupabaseCommercialSessionClient(client({
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
    }));

    await expect(gateway.read()).resolves.toEqual({
      authUserId: "018f3f98-1111-7222-8333-123456789abc",
      email: "owner@nntn.test",
    });
  });

  test("maps invalid credentials to a stable error without exposing the server message", async () => {
    const gateway = new SupabaseCommercialSessionClient(client({
      signInWithPassword: vi.fn(async () => ({
        data: { session: null },
        error: { message: "Invalid login credentials" },
      })),
    }));

    await expect(gateway.signIn("owner@nntn.test", "wrong")).rejects.toMatchObject({
      code: "AUTH_INVALID_CREDENTIALS",
      message: "AUTH_INVALID_CREDENTIALS",
    });
  });

  test("unsubscribes the Supabase listener at the composition boundary", () => {
    const unsubscribe = vi.fn();
    const onAuthStateChange = vi.fn(() => ({ data: { subscription: { unsubscribe } } }));
    const gateway = new SupabaseCommercialSessionClient(client({ onAuthStateChange }));

    const dispose = gateway.subscribe(vi.fn());
    dispose();

    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
