import { describe, expect, test } from "vitest";
import {
  KITCHEN_ACCESS_TTL_MS,
  KITCHEN_REFRESH_TTL_MS,
  KITCHEN_RENEW_BEFORE_MS,
  KitchenDeviceAccessError,
  KitchenDeviceAccessService,
  serializeKitchenRefreshCookie,
  shouldRenewKitchenAccess,
  type KitchenReadCapabilityIssuer,
  type KitchenRefreshRecord,
  type KitchenRefreshSessionStore,
} from "../access.ts";
import {
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
} from "../VercelBlobCurrentDocumentStore.ts";

const NOW_MS = Date.parse("2026-08-14T00:00:00.000Z");

class InMemoryRefreshStore implements KitchenRefreshSessionStore {
  private readonly records = new Map<string, KitchenRefreshRecord>();

  async create(record: KitchenRefreshRecord): Promise<void> {
    if (this.records.has(record.deviceId)) throw new Error("DEVICE_ALREADY_PROVISIONED");
    this.records.set(record.deviceId, { ...record });
  }

  async rotate(command: {
    deviceId: string;
    expectedGeneration: number;
    presentedTokenSha256: string;
    nextTokenSha256: string;
    nowMs: number;
  }): Promise<KitchenRefreshRecord | null> {
    const current = this.records.get(command.deviceId);
    if (
      current === undefined ||
      current.revokedAtMs !== null ||
      current.expiresAtMs <= command.nowMs ||
      current.generation !== command.expectedGeneration ||
      current.tokenSha256 !== command.presentedTokenSha256
    ) return null;
    const next = {
      ...current,
      generation: current.generation + 1,
      tokenSha256: command.nextTokenSha256,
    };
    this.records.set(command.deviceId, next);
    return { ...next };
  }

  async revoke(deviceId: string, nowMs: number): Promise<void> {
    const current = this.records.get(deviceId);
    if (current !== undefined) this.records.set(deviceId, { ...current, revokedAtMs: nowMs });
  }
}

class RecordingCapabilityIssuer implements KitchenReadCapabilityIssuer {
  readonly calls: Array<{ pathname: string; expiresAtMs: number; operation: "get" }> = [];

  async issueGet(pathname: string, expiresAtMs: number): Promise<string> {
    this.calls.push({ pathname, expiresAtMs, operation: "get" });
    return `https://blob.example/${encodeURIComponent(pathname)}?expires=${expiresAtMs}`;
  }
}

function deterministicTokens(...tokens: string[]): () => string {
  let index = 0;
  return () => tokens[index++] ?? `unused-${index}`;
}

describe("KitchenDeviceAccessService", () => {
  test("provisions only the three current-truth GET capabilities for seven days and one 90-day refresh", async () => {
    const store = new InMemoryRefreshStore();
    const issuer = new RecordingCapabilityIssuer();
    const service = new KitchenDeviceAccessService({
      refreshStore: store,
      capabilityIssuer: issuer,
      tokenSource: deterministicTokens("first-secret"),
    });

    const session = await service.provision("kitchen-notebook-1", NOW_MS);

    expect(session.accessExpiresAtMs).toBe(NOW_MS + KITCHEN_ACCESS_TTL_MS);
    expect(session.refreshExpiresAtMs).toBe(NOW_MS + KITCHEN_REFRESH_TTL_MS);
    expect(session.capabilities.map((capability) => capability.pathname)).toEqual([
      CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
      CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
      CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
    ]);
    expect(issuer.calls).toEqual([
      { pathname: CURRENT_COOKBOOK_V6_BLOB_PATHNAME, expiresAtMs: NOW_MS + KITCHEN_ACCESS_TTL_MS, operation: "get" },
      { pathname: CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME, expiresAtMs: NOW_MS + KITCHEN_ACCESS_TTL_MS, operation: "get" },
      { pathname: CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME, expiresAtMs: NOW_MS + KITCHEN_ACCESS_TTL_MS, operation: "get" },
    ]);
    expect(session.refreshToken).toMatch(/^v1\.kitchen-notebook-1\.1\./u);
  });

  test("renews at the 24-hour boundary, rotates once and rejects replay", async () => {
    const store = new InMemoryRefreshStore();
    const issuer = new RecordingCapabilityIssuer();
    const service = new KitchenDeviceAccessService({
      refreshStore: store,
      capabilityIssuer: issuer,
      tokenSource: deterministicTokens("first-secret", "second-secret", "third-secret"),
    });
    const provisioned = await service.provision("kitchen-notebook-1", NOW_MS);
    const renewalTime = provisioned.accessExpiresAtMs - KITCHEN_RENEW_BEFORE_MS;

    expect(shouldRenewKitchenAccess(provisioned.accessExpiresAtMs, renewalTime - 1)).toBe(false);
    expect(shouldRenewKitchenAccess(provisioned.accessExpiresAtMs, renewalTime)).toBe(true);

    const renewed = await service.renew(provisioned.refreshToken, renewalTime);
    expect(renewed.refreshToken).toMatch(/^v1\.kitchen-notebook-1\.2\./u);
    expect(renewed.refreshExpiresAtMs).toBe(provisioned.refreshExpiresAtMs);
    await expect(service.renew(provisioned.refreshToken, renewalTime + 1)).rejects.toSatisfy(
      (error: unknown) => expectAccessCode(error, "INVALID_REFRESH_CAPABILITY"),
    );
  });

  test("rejects renewal after revocation or the fixed 90-day maximum", async () => {
    const store = new InMemoryRefreshStore();
    const issuer = new RecordingCapabilityIssuer();
    const service = new KitchenDeviceAccessService({
      refreshStore: store,
      capabilityIssuer: issuer,
      tokenSource: deterministicTokens("first-secret", "second-secret"),
    });
    const provisioned = await service.provision("kitchen-notebook-1", NOW_MS);

    await service.revoke("kitchen-notebook-1", NOW_MS + 1);
    await expect(service.renew(provisioned.refreshToken, NOW_MS + 2)).rejects.toSatisfy(
      (error: unknown) => expectAccessCode(error, "INVALID_REFRESH_CAPABILITY"),
    );

    const secondService = new KitchenDeviceAccessService({
      refreshStore: new InMemoryRefreshStore(),
      capabilityIssuer: new RecordingCapabilityIssuer(),
      tokenSource: deterministicTokens("another-secret", "unused"),
    });
    const second = await secondService.provision("kitchen-notebook-2", NOW_MS);
    await expect(secondService.renew(second.refreshToken, second.refreshExpiresAtMs)).rejects.toSatisfy(
      (error: unknown) => expectAccessCode(error, "INVALID_REFRESH_CAPABILITY"),
    );
  });

  test("serializes the refresh capability as a secure, strict, HttpOnly cookie", () => {
    const cookie = serializeKitchenRefreshCookie("secret", NOW_MS + KITCHEN_REFRESH_TTL_MS, NOW_MS);

    expect(cookie).toContain("__Host-cookbook-kitchen-refresh=secret");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain(`Max-Age=${KITCHEN_REFRESH_TTL_MS / 1000}`);
  });
});

function expectAccessCode(error: unknown, code: KitchenDeviceAccessError["code"]): boolean {
  expect(error).toBeInstanceOf(KitchenDeviceAccessError);
  expect((error as KitchenDeviceAccessError).code).toBe(code);
  return true;
}
