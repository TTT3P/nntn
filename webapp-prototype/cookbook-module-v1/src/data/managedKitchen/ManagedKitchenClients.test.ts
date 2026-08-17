import { describe, expect, test, vi } from "vitest";
import { serializeIngredientMaster } from "../../domain/ingredients/ingredientMigrationReport.ts";
import { serializeRecipeRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";
import { serializeCookbookV6 } from "../../server/ManagedCurrentGateway.ts";
import {
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
} from "../../server/VercelBlobCurrentDocumentStore.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import {
  KitchenCapabilityClient,
  createManagedKitchenClients,
} from "./ManagedKitchenClients.ts";

const NOW = Date.parse("2026-08-14T00:00:00.000Z");
const ACCESS_ORIGIN = "https://access.example.com";

function sessionResponse(accessExpiresAtMs = NOW + 7 * 24 * 60 * 60 * 1000): Response {
  return Response.json({
    accessExpiresAtMs,
    refreshExpiresAtMs: NOW + 90 * 24 * 60 * 60 * 1000,
    capabilities: [
      { pathname: CURRENT_COOKBOOK_V6_BLOB_PATHNAME, url: "https://blob.example/v6" },
      { pathname: CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME, url: "https://blob.example/ingredients" },
      { pathname: CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME, url: "https://blob.example/revisions" },
    ],
  });
}

describe("KitchenCapabilityClient", () => {
  test("renews through the configured issuer with credentials and reads only an issued fixed URL", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(new Response("exact bytes", { status: 200 }));
    const client = new KitchenCapabilityClient({ accessOrigin: ACCESS_ORIGIN, fetcher, now: () => NOW });

    const response = await client.read(CURRENT_COOKBOOK_V6_BLOB_PATHNAME);

    expect(await response.text()).toBe("exact bytes");
    expect(fetcher).toHaveBeenNthCalledWith(1, `${ACCESS_ORIGIN}/api/cookbook-session`, {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    expect(fetcher).toHaveBeenNthCalledWith(2, "https://blob.example/v6", {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
    });
  });

  test("reuses a valid grant and renews when 24 hours remain", async () => {
    let now = NOW;
    const fetcher = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(new Response("first", { status: 200 }))
      .mockResolvedValueOnce(new Response("second", { status: 200 }))
      .mockResolvedValueOnce(sessionResponse(NOW + 13 * 24 * 60 * 60 * 1000))
      .mockResolvedValueOnce(new Response("third", { status: 200 }));
    const client = new KitchenCapabilityClient({ accessOrigin: ACCESS_ORIGIN, fetcher, now: () => now });

    await client.read(CURRENT_COOKBOOK_V6_BLOB_PATHNAME);
    await client.read(CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME);
    expect(fetcher.mock.calls.filter(([url]) => String(url).includes("cookbook-session"))).toHaveLength(1);
    now = NOW + 6 * 24 * 60 * 60 * 1000;
    await client.read(CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME);
    expect(fetcher.mock.calls.filter(([url]) => String(url).includes("cookbook-session"))).toHaveLength(2);
  });

  test("validates grant lifetime from response receipt instead of request start", async () => {
    let now = NOW;
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/cookbook-session")) {
        now += 1_000;
        return sessionResponse(now + 7 * 24 * 60 * 60 * 1000);
      }
      return new Response("exact bytes", { status: 200 });
    });
    const client = new KitchenCapabilityClient({ accessOrigin: ACCESS_ORIGIN, fetcher, now: () => now });

    await expect(client.read(CURRENT_COOKBOOK_V6_BLOB_PATHNAME)).resolves.toBeInstanceOf(Response);
  });

  test("binds the browser fetch receiver when no fetcher is injected", async () => {
    const browserFetch = vi.fn(function (this: unknown, input: RequestInfo | URL) {
      if (this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(String(input).endsWith("/api/cookbook-session")
        ? sessionResponse()
        : new Response("exact bytes", { status: 200 }));
    });
    vi.stubGlobal("fetch", browserFetch);
    try {
      const client = new KitchenCapabilityClient({ accessOrigin: ACCESS_ORIGIN, now: () => NOW });

      await expect(client.read(CURRENT_COOKBOOK_V6_BLOB_PATHNAME)).resolves.toBeInstanceOf(Response);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("rejects incomplete, duplicated or wrong-path capability sets", async () => {
    const invalidBodies = [
      { accessExpiresAtMs: NOW + 1, refreshExpiresAtMs: NOW + 2, capabilities: [] },
      {
        accessExpiresAtMs: NOW + 1,
        refreshExpiresAtMs: NOW + 2,
        capabilities: [
          { pathname: CURRENT_COOKBOOK_V6_BLOB_PATHNAME, url: "https://blob.example/a" },
          { pathname: CURRENT_COOKBOOK_V6_BLOB_PATHNAME, url: "https://blob.example/b" },
          { pathname: CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME, url: "https://blob.example/c" },
        ],
      },
      {
        accessExpiresAtMs: NOW + 1,
        refreshExpiresAtMs: NOW + 2,
        capabilities: [
          { pathname: "cookbook/baseline/v5-import.json", url: "https://blob.example/a" },
          { pathname: CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME, url: "https://blob.example/b" },
          { pathname: CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME, url: "https://blob.example/c" },
        ],
      },
    ];

    for (const body of invalidBodies) {
      const client = new KitchenCapabilityClient({
        accessOrigin: ACCESS_ORIGIN,
        fetcher: vi.fn(async () => Response.json(body)),
        now: () => NOW,
      });
      await expect(client.read(CURRENT_COOKBOOK_V6_BLOB_PATHNAME)).rejects.toThrow(
        "INVALID_KITCHEN_CAPABILITY_RESPONSE",
      );
    }
  });
});

describe("managed kitchen document clients", () => {
  test("loads exact V6, Ingredient Master and optional Revision Ledger without write methods", async () => {
    const cookbook = makeCookbookV6Document();
    const ingredientMaster = makeIngredientMasterSnapshot();
    const ledger = { schemaVersion: "1.0.0" as const, generatedAt: "1970-01-01T00:00:00.000Z", records: [] };
    const access = {
      read: vi.fn(async (pathname: string) => {
        if (pathname === CURRENT_COOKBOOK_V6_BLOB_PATHNAME) {
          return new Response(new TextDecoder().decode(serializeCookbookV6(cookbook)), { status: 200 });
        }
        if (pathname === CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME) {
          return new Response(serializeIngredientMaster(ingredientMaster), { status: 200 });
        }
        return new Response(serializeRecipeRevisionLedger(ledger), { status: 200 });
      }),
    };
    const clients = createManagedKitchenClients(access);

    await expect(clients.documentClient.load()).resolves.toMatchObject({
      origin: "v6-draft",
      document: cookbook,
    });
    await expect(clients.ingredientMasterClient.load()).resolves.toMatchObject({ snapshot: ingredientMaster });
    await expect(clients.recipeRevisionStore.read()).resolves.toMatchObject({ ledger });
    await expect(clients.documentClient.save(cookbook as never, "a".repeat(64))).rejects.toMatchObject({
      status: 405,
      code: "METHOD_NOT_ALLOWED",
    });
    await expect(clients.recipeRevisionStore.compareAndSwap({
      expectedRevision: null,
      nextLedger: ledger,
    })).rejects.toMatchObject({ status: 405, code: "METHOD_NOT_ALLOWED" });
  });

  test("treats a missing revision blob as an empty ledger but fails closed on required documents", async () => {
    const missing = createManagedKitchenClients({ read: vi.fn(async () => new Response("missing", { status: 404 })) });

    await expect(missing.recipeRevisionStore.read()).resolves.toBeNull();
    await expect(missing.documentClient.load()).rejects.toThrow();
    await expect(missing.ingredientMasterClient.load()).rejects.toThrow();
  });
});
