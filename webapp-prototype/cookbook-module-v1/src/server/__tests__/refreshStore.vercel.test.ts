import { describe, expect, test } from "vitest";
import {
  type PrivateBlobClient,
  type PrivateBlobGetOptions,
  type PrivateBlobObject,
  type PrivateBlobPutOptions,
} from "../VercelBlobKitchenSotDocumentStore.ts";
import {
  BlobKitchenRefreshSessionStore,
  KITCHEN_REFRESH_BLOB_PATHNAME,
} from "../BlobKitchenRefreshSessionStore.ts";
import type { KitchenRefreshRecord } from "../access.ts";

class ConflictError extends Error {}

class FakeBlobClient implements PrivateBlobClient {
  object: PrivateBlobObject | null = null;
  putCalls: PrivateBlobPutOptions[] = [];
  private revision = 0;
  private readBarrier: { remaining: number; wait: Promise<void>; release: () => void } | null = null;

  holdNextReads(count: number): void {
    let release: () => void = () => {};
    const wait = new Promise<void>((resolve) => { release = resolve; });
    this.readBarrier = { remaining: count, wait, release };
  }

  async get(pathname: string, options: PrivateBlobGetOptions): Promise<PrivateBlobObject | null> {
    expect(pathname).toBe(KITCHEN_REFRESH_BLOB_PATHNAME);
    expect(options).toEqual({ access: "private", useCache: false });
    const result = this.object === null ? null : copy(this.object);
    const barrier = this.readBarrier;
    if (barrier !== null) {
      barrier.remaining -= 1;
      if (barrier.remaining === 0) {
        this.readBarrier = null;
        barrier.release();
      }
      await barrier.wait;
    }
    return result;
  }

  async put(
    pathname: string,
    bytes: Uint8Array,
    options: PrivateBlobPutOptions,
  ): Promise<void> {
    expect(pathname).toBe(KITCHEN_REFRESH_BLOB_PATHNAME);
    this.putCalls.push(options);
    if (!options.allowOverwrite && this.object !== null) throw new ConflictError();
    if (options.allowOverwrite && options.ifMatch !== this.object?.etag) throw new ConflictError();
    this.revision += 1;
    this.object = { bytes: new Uint8Array(bytes), etag: `etag-${this.revision}` };
  }

  isConflict(error: unknown): boolean {
    return error instanceof ConflictError;
  }
}

const RECORD: KitchenRefreshRecord = {
  deviceId: "kitchen-notebook-1",
  generation: 1,
  tokenSha256: "a".repeat(64),
  expiresAtMs: 1000,
  revokedAtMs: null,
};

describe("BlobKitchenRefreshSessionStore", () => {
  test("creates one fixed private record without storing a raw refresh token", async () => {
    const client = new FakeBlobClient();
    const store = new BlobKitchenRefreshSessionStore(client);

    await store.create(RECORD);

    expect(client.putCalls).toEqual([{
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
    }]);
    const text = new TextDecoder().decode(client.object!.bytes);
    expect(JSON.parse(text)).toEqual(RECORD);
    expect(text).not.toContain("raw-secret");
  });

  test("rotates with ETag CAS and lets only one replaying request succeed", async () => {
    const client = new FakeBlobClient();
    const store = new BlobKitchenRefreshSessionStore(client);
    await store.create(RECORD);
    client.holdNextReads(2);
    const command = {
      deviceId: RECORD.deviceId,
      expectedGeneration: 1,
      presentedTokenSha256: RECORD.tokenSha256,
      nextTokenSha256: "b".repeat(64),
      nowMs: 100,
    };

    const [first, second] = await Promise.all([store.rotate(command), store.rotate(command)]);

    expect([first === null, second === null].sort()).toEqual([false, true]);
    const saved = first ?? second;
    expect(saved).toMatchObject({ generation: 2, tokenSha256: "b".repeat(64) });
    const overwrites = client.putCalls.filter((options) => options.allowOverwrite);
    expect(overwrites).toHaveLength(2);
    expect(overwrites.every((options) => "ifMatch" in options)).toBe(true);
  });

  test("rejects expired, revoked, mismatched-device and mismatched-token rotation before write", async () => {
    for (const record of [
      { ...RECORD, expiresAtMs: 99 },
      { ...RECORD, revokedAtMs: 50 },
    ]) {
      const client = new FakeBlobClient();
      const store = new BlobKitchenRefreshSessionStore(client);
      await store.create(record);
      const before = client.putCalls.length;
      await expect(store.rotate({
        deviceId: RECORD.deviceId,
        expectedGeneration: 1,
        presentedTokenSha256: RECORD.tokenSha256,
        nextTokenSha256: "b".repeat(64),
        nowMs: 100,
      })).resolves.toBeNull();
      expect(client.putCalls).toHaveLength(before);
    }

    const client = new FakeBlobClient();
    const store = new BlobKitchenRefreshSessionStore(client);
    await store.create(RECORD);
    await expect(store.rotate({
      deviceId: "other-notebook",
      expectedGeneration: 1,
      presentedTokenSha256: RECORD.tokenSha256,
      nextTokenSha256: "b".repeat(64),
      nowMs: 100,
    })).resolves.toBeNull();
    await expect(store.rotate({
      deviceId: RECORD.deviceId,
      expectedGeneration: 1,
      presentedTokenSha256: "c".repeat(64),
      nextTokenSha256: "b".repeat(64),
      nowMs: 100,
    })).resolves.toBeNull();
    expect(client.putCalls).toHaveLength(1);
  });

  test("revokes the fixed notebook record with ETag CAS", async () => {
    const client = new FakeBlobClient();
    const store = new BlobKitchenRefreshSessionStore(client);
    await store.create(RECORD);

    await store.revoke(RECORD.deviceId, 500);

    expect(JSON.parse(new TextDecoder().decode(client.object!.bytes))).toEqual({
      ...RECORD,
      revokedAtMs: 500,
    });
    expect(client.putCalls.at(-1)).toMatchObject({ allowOverwrite: true, ifMatch: "etag-1" });
  });
});

function copy(object: PrivateBlobObject): PrivateBlobObject {
  return { bytes: new Uint8Array(object.bytes), etag: object.etag };
}
