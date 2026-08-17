import { describe, expect, test } from "vitest";
import { sha256Hex } from "../../domain/sot/kitchenSotSerialization.ts";
import {
  V4_BLOB_PATHNAME,
  V5_BLOB_PATHNAME,
  VercelBlobKitchenSotDocumentStore,
  type PrivateBlobClient,
  type PrivateBlobGetOptions,
  type PrivateBlobObject,
  type PrivateBlobPutOptions,
} from "../VercelBlobKitchenSotDocumentStore.ts";

class BlobConflictError extends Error {}

class FakePrivateBlobClient implements PrivateBlobClient {
  readonly calls: Array<{
    operation: "get" | "put";
    pathname: string;
    options: PrivateBlobGetOptions | PrivateBlobPutOptions;
  }> = [];
  private readonly objects = new Map<string, PrivateBlobObject>();
  private revision = 0;
  private draftReadBarrier: {
    remaining: number;
    wait: Promise<void>;
    release: () => void;
  } | null = null;

  seed(pathname: string, bytes: Uint8Array): void {
    this.objects.set(pathname, { bytes: new Uint8Array(bytes), etag: this.nextEtag() });
  }

  holdNextDraftReads(count: number): void {
    let release: () => void = () => {};
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.draftReadBarrier = { remaining: count, wait, release };
  }

  async get(pathname: string, options: PrivateBlobGetOptions): Promise<PrivateBlobObject | null> {
    this.calls.push({ operation: "get", pathname, options });
    const object = this.objects.get(pathname);
    const result = object === undefined ? null : copyObject(object);
    const barrier = pathname === V5_BLOB_PATHNAME ? this.draftReadBarrier : null;
    if (barrier !== null) {
      barrier.remaining -= 1;
      if (barrier.remaining === 0) {
        this.draftReadBarrier = null;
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
    this.calls.push({ operation: "put", pathname, options });
    const current = this.objects.get(pathname);
    if (!options.allowOverwrite && current !== undefined) throw new BlobConflictError();
    if (options.allowOverwrite && options.ifMatch !== current?.etag) throw new BlobConflictError();
    const stored = { bytes: new Uint8Array(bytes), etag: this.nextEtag() };
    this.objects.set(pathname, stored);
  }

  isConflict(error: unknown): boolean {
    return error instanceof BlobConflictError;
  }

  private nextEtag(): string {
    this.revision += 1;
    return `etag-${this.revision}`;
  }
}

function copyObject(object: PrivateBlobObject): PrivateBlobObject {
  return { bytes: new Uint8Array(object.bytes), etag: object.etag };
}

describe("VercelBlobKitchenSotDocumentStore", () => {
  test("round-trips exact private bytes with consistent reads and fixed pathnames", async () => {
    const sourceBytes = new TextEncoder().encode("{\"source\":\"ต้นฉบับ\"}\n");
    const draftBytes = new TextEncoder().encode("{\"draft\":\"ฉบับร่าง\"}\n");
    const sourceSha256 = await sha256Hex(sourceBytes);
    const client = new FakePrivateBlobClient();
    client.seed(V4_BLOB_PATHNAME, sourceBytes);
    client.seed(V5_BLOB_PATHNAME, draftBytes);
    const store = new VercelBlobKitchenSotDocumentStore(client, sourceSha256);

    const source = await store.readFrozenSource();
    const draft = await store.readCurrentDraft();
    expect(Array.from(source.bytes)).toEqual(Array.from(sourceBytes));
    expect(source.sha256).toBe(sourceSha256);
    expect(Array.from(draft!.bytes)).toEqual(Array.from(draftBytes));
    expect(draft!.sha256).toBe(await sha256Hex(draftBytes));
    expect(client.calls.filter((call) => call.operation === "get")).toEqual([
      { operation: "get", pathname: V4_BLOB_PATHNAME, options: { access: "private", useCache: false } },
      { operation: "get", pathname: V5_BLOB_PATHNAME, options: { access: "private", useCache: false } },
    ]);
  });

  test("creates V5 atomically only from the frozen-source base", async () => {
    const sourceBytes = new TextEncoder().encode("source");
    const draftBytes = new TextEncoder().encode("first draft");
    const sourceSha256 = await sha256Hex(sourceBytes);
    const draftSha256 = await sha256Hex(draftBytes);
    const client = new FakePrivateBlobClient();
    client.seed(V4_BLOB_PATHNAME, sourceBytes);
    const store = new VercelBlobKitchenSotDocumentStore(client, sourceSha256);

    await expect(store.compareAndSwapDraft({
      expectedBaseSha256: "0".repeat(64),
      nextBytes: draftBytes,
      nextSha256: draftSha256,
    })).resolves.toEqual({ kind: "stale" });
    const saved = await store.compareAndSwapDraft({
      expectedBaseSha256: sourceSha256,
      nextBytes: draftBytes,
      nextSha256: draftSha256,
    });
    expect(saved.kind).toBe("saved");
    if (saved.kind === "saved") {
      expect(Array.from(saved.stored.bytes)).toEqual(Array.from(draftBytes));
      expect(saved.stored.sha256).toBe(draftSha256);
    }

    const create = client.calls.find((call) => call.operation === "put");
    expect(create).toEqual({
      operation: "put",
      pathname: V5_BLOB_PATHNAME,
      options: {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
      },
    });
  });

  test("uses ETag preconditions and lets only one same-base concurrent write win", async () => {
    const sourceBytes = new TextEncoder().encode("source");
    const currentBytes = new TextEncoder().encode("current");
    const firstBytes = new TextEncoder().encode("first");
    const secondBytes = new TextEncoder().encode("second");
    const sourceSha256 = await sha256Hex(sourceBytes);
    const currentSha256 = await sha256Hex(currentBytes);
    const client = new FakePrivateBlobClient();
    client.seed(V4_BLOB_PATHNAME, sourceBytes);
    client.seed(V5_BLOB_PATHNAME, currentBytes);
    client.holdNextDraftReads(2);
    const store = new VercelBlobKitchenSotDocumentStore(client, sourceSha256);

    const [first, second] = await Promise.all([
      store.compareAndSwapDraft({
        expectedBaseSha256: currentSha256,
        nextBytes: firstBytes,
        nextSha256: await sha256Hex(firstBytes),
      }),
      store.compareAndSwapDraft({
        expectedBaseSha256: currentSha256,
        nextBytes: secondBytes,
        nextSha256: await sha256Hex(secondBytes),
      }),
    ]);

    expect([first.kind, second.kind].sort()).toEqual(["saved", "stale"]);
    const overwriteCalls = client.calls.filter((call) =>
      call.operation === "put" && call.pathname === V5_BLOB_PATHNAME);
    expect(overwriteCalls).toHaveLength(2);
    expect(overwriteCalls.every((call) =>
      "allowOverwrite" in call.options &&
      call.options.allowOverwrite === true &&
      "ifMatch" in call.options)).toBe(true);
  });

  test("does not expose a V4 write or delete operation", async () => {
    const sourceBytes = new TextEncoder().encode("source");
    const client = new FakePrivateBlobClient();
    const store = new VercelBlobKitchenSotDocumentStore(
      client,
      await sha256Hex(sourceBytes),
    );
    const prototype = Object.getPrototypeOf(store) as Record<string, unknown>;

    expect(prototype.writeFrozenSource).toBeUndefined();
    expect(prototype.deleteFrozenSource).toBeUndefined();
  });
});
