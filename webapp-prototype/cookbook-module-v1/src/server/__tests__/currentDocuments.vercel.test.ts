import { describe, expect, test } from "vitest";
import { sha256Hex } from "../../domain/sot/kitchenSotSerialization.ts";
import {
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
  VercelBlobCurrentDocumentStore,
  type ManagedCurrentBlobPathname,
} from "../VercelBlobCurrentDocumentStore.ts";
import type {
  PrivateBlobClient,
  PrivateBlobGetOptions,
  PrivateBlobObject,
  PrivateBlobPutOptions,
} from "../VercelBlobKitchenSotDocumentStore.ts";

class ConflictError extends Error {}

class FakeBlobClient implements PrivateBlobClient {
  private readonly objects = new Map<string, PrivateBlobObject>();
  private revision = 0;
  private barrier: { remaining: number; wait: Promise<void>; release: () => void } | null = null;
  readonly puts: Array<{ pathname: string; options: PrivateBlobPutOptions }> = [];

  seed(pathname: ManagedCurrentBlobPathname, bytes: Uint8Array): void {
    this.objects.set(pathname, { bytes: new Uint8Array(bytes), etag: this.nextEtag() });
  }

  holdNextReads(count: number): void {
    let release: () => void = () => {};
    const wait = new Promise<void>((resolve) => { release = resolve; });
    this.barrier = { remaining: count, wait, release };
  }

  async get(pathname: string, options: PrivateBlobGetOptions): Promise<PrivateBlobObject | null> {
    expect(options).toEqual({ access: "private", useCache: false });
    const object = this.objects.get(pathname);
    const result = object === undefined ? null : copy(object);
    const barrier = this.barrier;
    if (barrier !== null) {
      barrier.remaining -= 1;
      if (barrier.remaining === 0) {
        this.barrier = null;
        barrier.release();
      }
      await barrier.wait;
    }
    return result;
  }

  async put(pathname: string, bytes: Uint8Array, options: PrivateBlobPutOptions): Promise<void> {
    this.puts.push({ pathname, options });
    const current = this.objects.get(pathname);
    if (!options.allowOverwrite && current !== undefined) throw new ConflictError();
    if (options.allowOverwrite && options.ifMatch !== current?.etag) throw new ConflictError();
    this.objects.set(pathname, { bytes: new Uint8Array(bytes), etag: this.nextEtag() });
  }

  isConflict(error: unknown): boolean {
    return error instanceof ConflictError;
  }

  private nextEtag(): string {
    this.revision += 1;
    return `etag-${this.revision}`;
  }
}

describe("VercelBlobCurrentDocumentStore", () => {
  test.each([
    CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
    CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
    CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
  ] as const)("round-trips exact private bytes for fixed key %s", async (pathname) => {
    const client = new FakeBlobClient();
    const bytes = new TextEncoder().encode(`{"pathname":${JSON.stringify(pathname)}}\n`);
    client.seed(pathname, bytes);
    const store = new VercelBlobCurrentDocumentStore(client, pathname);

    const read = await store.read();

    expect(Array.from(read!.bytes)).toEqual(Array.from(bytes));
    expect(read!.revision).toBe(await sha256Hex(bytes));
  });

  test("creates a missing fixed document atomically", async () => {
    const client = new FakeBlobClient();
    const bytes = new TextEncoder().encode("first\n");
    const revision = await sha256Hex(bytes);
    const store = new VercelBlobCurrentDocumentStore(client, CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME);

    const result = await store.compareAndSwap({ expectedRevision: null, nextBytes: bytes, nextRevision: revision });

    expect(result.kind).toBe("saved");
    expect(client.puts).toEqual([{
      pathname: CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
      options: { access: "private", addRandomSuffix: false, allowOverwrite: false },
    }]);
  });

  test("uses ETag CAS so one of two same-base updates becomes stale", async () => {
    const client = new FakeBlobClient();
    const current = new TextEncoder().encode("current\n");
    const base = await sha256Hex(current);
    client.seed(CURRENT_COOKBOOK_V6_BLOB_PATHNAME, current);
    client.holdNextReads(2);
    const store = new VercelBlobCurrentDocumentStore(client, CURRENT_COOKBOOK_V6_BLOB_PATHNAME);
    const first = new TextEncoder().encode("first\n");
    const second = new TextEncoder().encode("second\n");

    const [left, right] = await Promise.all([
      store.compareAndSwap({ expectedRevision: base, nextBytes: first, nextRevision: await sha256Hex(first) }),
      store.compareAndSwap({ expectedRevision: base, nextBytes: second, nextRevision: await sha256Hex(second) }),
    ]);

    expect([left.kind, right.kind].sort()).toEqual(["saved", "stale"]);
    expect(client.puts).toHaveLength(2);
    expect(client.puts.every(({ pathname, options }) =>
      pathname === CURRENT_COOKBOOK_V6_BLOB_PATHNAME &&
      options.allowOverwrite && "ifMatch" in options)).toBe(true);
  });

  test("rejects mismatched next bytes without writing", async () => {
    const client = new FakeBlobClient();
    const store = new VercelBlobCurrentDocumentStore(client, CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME);

    await expect(store.compareAndSwap({
      expectedRevision: null,
      nextBytes: new TextEncoder().encode("bytes"),
      nextRevision: "0".repeat(64),
    })).rejects.toThrow("WRITE_FAILED");
    expect(client.puts).toEqual([]);
  });
});

function copy(object: PrivateBlobObject): PrivateBlobObject {
  return { bytes: new Uint8Array(object.bytes), etag: object.etag };
}
