import { describe, expect, test, vi } from "vitest";
import type { SotReadResponse, SotSaveResponse } from "../../domain/sot/kitchenSotTransport.ts";
import { KitchenSotGatewayError } from "../../domain/sot/KitchenSotGateway.ts";
import {
  KITCHEN_REFRESH_COOKIE_NAME,
  type KitchenDeviceSession,
} from "../access.ts";
import {
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
} from "../VercelBlobCurrentDocumentStore.ts";
import {
  createKitchenAccessHandler,
  createManagedCurrentOwnerHandler,
  createOwnerCookbookHandler,
  type ManagedCurrentOwnerGateway,
  type OwnerCookbookGateway,
} from "../vercelCookbookHandler.ts";
import { INGREDIENT_MASTER_ENDPOINT } from "../../data/ingredients/IngredientMasterClient.ts";
import { RECIPE_REVISION_ENDPOINT } from "../../data/revisions/HttpRecipeRevisionStore.ts";
import { V6_ENDPOINT } from "../../domain/cookbookV6/cookbookV6Transport.ts";
import { parseCookbookV6 } from "../../domain/cookbookV6/parseCookbookV6.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";

const SHA = "a".repeat(64);

function readResponse(origin: SotReadResponse["origin"]): SotReadResponse {
  return {
    document: {} as SotReadResponse["document"],
    sourcePath: "source.json",
    sourceSha256: SHA,
    base_sha256: SHA,
    origin,
  };
}

function ownerGateway(): OwnerCookbookGateway & {
  readSource: ReturnType<typeof vi.fn<OwnerCookbookGateway["readSource"]>>;
  readCurrentDraft: ReturnType<typeof vi.fn<OwnerCookbookGateway["readCurrentDraft"]>>;
  saveDraft: ReturnType<typeof vi.fn<OwnerCookbookGateway["saveDraft"]>>;
} {
  return {
    readSource: vi.fn(async () => readResponse("v4")),
    readCurrentDraft: vi.fn(async () => readResponse("v5-draft")),
    saveDraft: vi.fn(async (): Promise<SotSaveResponse> => ({
      document: {} as SotSaveResponse["document"],
      sha256: SHA,
      base_sha256: SHA,
      generatedAt: "2026-08-14T00:00:00.000Z",
      path: "draft.json",
    })),
  };
}

describe("owner Cookbook Function surface", () => {
  test("requires the exact configured owner identity before datastore access", async () => {
    const gateway = ownerGateway();
    const handler = createOwnerCookbookHandler({
      gateway,
      expectedOwnerEmail: "tine@example.com",
      verifyIdentity: vi.fn(async () => ({ email: "someone@example.com" })),
    });

    const response = await handler(new Request("https://owner.example/__cookbook/v4"));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ code: "FORBIDDEN" });
    expect(gateway.readSource).not.toHaveBeenCalled();
  });

  test("serves owner GET and PUT through the fixed gateway contract", async () => {
    const gateway = ownerGateway();
    const handler = createOwnerCookbookHandler({
      gateway,
      expectedOwnerEmail: "tine@example.com",
      verifyIdentity: vi.fn(async () => ({ email: "tine@example.com" })),
    });

    expect((await handler(new Request("https://owner.example/__cookbook/v4"))).status).toBe(200);
    expect((await handler(new Request("https://owner.example/__cookbook/v5-draft"))).status).toBe(200);
    const save = await handler(new Request("https://owner.example/__cookbook/v5-draft", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": `"${SHA}"` },
      body: JSON.stringify({ base_sha256: SHA, document: {} }),
    }));

    expect(save.status).toBe(200);
    expect(gateway.readSource).toHaveBeenCalledOnce();
    expect(gateway.readCurrentDraft).toHaveBeenCalledOnce();
    expect(gateway.saveDraft).toHaveBeenCalledWith({
      ifMatchSha256: SHA,
      bodyBaseSha256: SHA,
      document: {},
    });
  });

  test("rejects unknown routes and methods without identity or datastore access", async () => {
    const gateway = ownerGateway();
    const verifyIdentity = vi.fn(async () => ({ email: "tine@example.com" }));
    const handler = createOwnerCookbookHandler({
      gateway,
      expectedOwnerEmail: "tine@example.com",
      verifyIdentity,
    });

    expect((await handler(new Request("https://owner.example/unknown"))).status).toBe(404);
    expect((await handler(new Request("https://owner.example/__cookbook/v4", { method: "PUT" }))).status).toBe(405);
    expect((await handler(new Request("https://owner.example/__cookbook/v5-draft", { method: "DELETE" }))).status).toBe(405);
    expect(verifyIdentity).not.toHaveBeenCalled();
    expect(gateway.readSource).not.toHaveBeenCalled();
    expect(gateway.readCurrentDraft).not.toHaveBeenCalled();
    expect(gateway.saveDraft).not.toHaveBeenCalled();
  });

  test("maps gateway errors without leaking recipe bodies", async () => {
    const gateway = ownerGateway();
    gateway.readCurrentDraft.mockRejectedValueOnce(new KitchenSotGatewayError("DRAFT_NOT_FOUND"));
    const handler = createOwnerCookbookHandler({
      gateway,
      expectedOwnerEmail: "tine@example.com",
      verifyIdentity: vi.fn(async () => ({ email: "tine@example.com" })),
    });

    const response = await handler(new Request("https://owner.example/__cookbook/v5-draft"));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ code: "DRAFT_NOT_FOUND" });
  });
});

type ManagedCurrentOwnerGatewayMock = {
  [Key in keyof ManagedCurrentOwnerGateway]: ReturnType<typeof vi.fn<ManagedCurrentOwnerGateway[Key]>>;
};

function currentGateway(): ManagedCurrentOwnerGatewayMock {
  const cookbook = parseCookbookV6(makeCookbookV6Document());
  return {
    readCookbook: vi.fn<ManagedCurrentOwnerGateway["readCookbook"]>(async () => ({
      document: cookbook,
      base_sha256: SHA,
      origin: "v6-draft",
      path: "v6.json",
    })),
    saveCookbook: vi.fn<ManagedCurrentOwnerGateway["saveCookbook"]>(async () => ({
      document: cookbook,
      sha256: SHA,
      base_sha256: SHA,
      generatedAt: "2026-08-14T00:00:00.000Z",
      path: "v6.json",
    })),
    readIngredientMaster: vi.fn<ManagedCurrentOwnerGateway["readIngredientMaster"]>(
      async () => ({ snapshot: makeIngredientMasterSnapshot(), revision: SHA }),
    ),
    readRecipeRevisions: vi.fn<ManagedCurrentOwnerGateway["readRecipeRevisions"]>(async () => ({
      ledger: { schemaVersion: "1.0.0", generatedAt: "1970-01-01T00:00:00.000Z", records: [] },
      revision: null,
    })),
    saveRecipeRevisions: vi.fn<ManagedCurrentOwnerGateway["saveRecipeRevisions"]>(
      async () => ({ revision: SHA }),
    ),
  };
}

describe("managed-current owner Function surface", () => {
  test("routes the three accepted current documents after exact owner verification", async () => {
    const gateway = currentGateway();
    const handler = createManagedCurrentOwnerHandler({
      gateway,
      expectedOwnerEmail: "tine@example.com",
      verifyIdentity: vi.fn(async () => ({ email: "tine@example.com" })),
    });

    expect((await handler(new Request(`https://owner.example${V6_ENDPOINT}`))).status).toBe(200);
    expect((await handler(new Request(`https://owner.example${INGREDIENT_MASTER_ENDPOINT}`))).status).toBe(200);
    expect((await handler(new Request(`https://owner.example${RECIPE_REVISION_ENDPOINT}`))).status).toBe(200);
    expect((await handler(new Request(`https://owner.example${V6_ENDPOINT}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": `"${SHA}"` },
      body: JSON.stringify({ base_sha256: SHA, document: {} }),
    }))).status).toBe(200);
    expect((await handler(new Request(`https://owner.example${RECIPE_REVISION_ENDPOINT}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": '"null"' },
      body: JSON.stringify({
        expected_revision: null,
        ledger: { schemaVersion: "1.0.0", generatedAt: "2026-08-14T00:00:00.000Z", records: [] },
      }),
    }))).status).toBe(200);

    expect(gateway.readCookbook).toHaveBeenCalledOnce();
    expect(gateway.readIngredientMaster).toHaveBeenCalledOnce();
    expect(gateway.readRecipeRevisions).toHaveBeenCalledOnce();
    expect(gateway.saveCookbook).toHaveBeenCalledWith({
      ifMatchRevision: SHA,
      bodyBaseRevision: SHA,
      document: {},
    });
    expect(gateway.saveRecipeRevisions).toHaveBeenCalledWith({
      ifMatchRevision: null,
      bodyExpectedRevision: null,
      ledger: { schemaVersion: "1.0.0", generatedAt: "2026-08-14T00:00:00.000Z", records: [] },
    });
  });

  test("does not expose current Ingredient writes or frozen V4/V5 routes", async () => {
    const gateway = currentGateway();
    const verifyIdentity = vi.fn(async () => ({ email: "tine@example.com" }));
    const handler = createManagedCurrentOwnerHandler({
      gateway,
      expectedOwnerEmail: "tine@example.com",
      verifyIdentity,
    });

    expect((await handler(new Request(`https://owner.example${INGREDIENT_MASTER_ENDPOINT}`, { method: "PUT" }))).status).toBe(405);
    expect((await handler(new Request("https://owner.example/__cookbook/v4"))).status).toBe(404);
    expect((await handler(new Request("https://owner.example/__cookbook/v5-draft"))).status).toBe(404);
    expect(verifyIdentity).not.toHaveBeenCalled();
    expect(gateway.readCookbook).not.toHaveBeenCalled();
  });

  test("rejects a wrong owner before reading any current document", async () => {
    const gateway = currentGateway();
    const handler = createManagedCurrentOwnerHandler({
      gateway,
      expectedOwnerEmail: "tine@example.com",
      verifyIdentity: vi.fn(async () => ({ email: "wrong@example.com" })),
    });

    expect((await handler(new Request(`https://owner.example${V6_ENDPOINT}`))).status).toBe(403);
    expect(gateway.readCookbook).not.toHaveBeenCalled();
    expect(gateway.readIngredientMaster).not.toHaveBeenCalled();
    expect(gateway.readRecipeRevisions).not.toHaveBeenCalled();
  });
});

describe("kitchen capability issuer surface", () => {
  test("renews only from the exact configured origin and HttpOnly refresh cookie", async () => {
    const session: KitchenDeviceSession = {
      accessExpiresAtMs: 100,
      refreshExpiresAtMs: 200,
      refreshToken: "rotated-secret",
      capabilities: [
        { pathname: CURRENT_COOKBOOK_V6_BLOB_PATHNAME, url: "https://blob.example/v6" },
        { pathname: CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME, url: "https://blob.example/ingredients" },
        { pathname: CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME, url: "https://blob.example/revisions" },
      ],
    };
    const renew = vi.fn(async () => session);
    const handler = createKitchenAccessHandler({
      allowedOrigin: "https://kitchen.example.com",
      renew,
      now: () => 50,
    });
    const request = new Request("https://access.example.com/api/cookbook-session", {
      method: "POST",
      headers: {
        Origin: "https://kitchen.example.com",
        Cookie: `${KITCHEN_REFRESH_COOKIE_NAME}=current-secret`,
      },
    });

    const response = await handler(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://kitchen.example.com");
    expect(response.headers.get("Access-Control-Allow-Credentials")).toBe("true");
    expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(response.headers.get("Set-Cookie")).toContain("SameSite=Strict");
    expect(renew).toHaveBeenCalledWith("current-secret", 50);
    await expect(response.json()).resolves.toEqual({
      accessExpiresAtMs: 100,
      refreshExpiresAtMs: 200,
      capabilities: session.capabilities,
    });
  });

  test("rejects wrong origin, missing cookie and all data routes before renewal", async () => {
    const renew = vi.fn();
    const handler = createKitchenAccessHandler({
      allowedOrigin: "https://kitchen.example.com",
      renew,
    });

    expect((await handler(new Request("https://access.example.com/api/cookbook-session", {
      method: "POST",
      headers: { Origin: "https://attacker.example" },
    }))).status).toBe(403);
    expect((await handler(new Request("https://access.example.com/api/cookbook-session", {
      method: "POST",
      headers: { Origin: "https://kitchen.example.com" },
    }))).status).toBe(401);
    expect((await handler(new Request("https://access.example.com/__cookbook/v5-draft", {
      headers: { Origin: "https://kitchen.example.com" },
    }))).status).toBe(404);
    expect(renew).not.toHaveBeenCalled();
  });
});
