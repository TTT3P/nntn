import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { KitchenSotDocumentStoreError } from "../src/domain/sot/KitchenSotDocumentStore.ts";
import { FileKitchenSotDocumentStore } from "./FileKitchenSotDocumentStore.ts";

const MODULE_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const V4_PATH = "Operations/CookBook/sot/v4-2026-08-05/source/kitchen-sot-first-set-v2.json";
const MANIFEST_PATH = "Operations/CookBook/sot/v4-2026-08-05/SHA256SUMS.txt";
const V5_DIRECTORY = "Operations/CookBook/sot/v5-draft";
const V5_PATH = `${V5_DIRECTORY}/kitchen-sot-first-set-v5-draft.json`;
const temporaryRoots = new Set<string>();

afterEach(async () => {
  await Promise.all([...temporaryRoots].map((root) => rm(root, { recursive: true, force: true })));
  temporaryRoots.clear();
});

async function makeVault() {
  const root = await mkdtemp(join(tmpdir(), "file-kitchen-sot-store-"));
  temporaryRoots.add(root);
  const sourcePath = join(root, V4_PATH);
  await mkdir(dirname(sourcePath), { recursive: true });
  await copyFile(join(MODULE_DIRECTORY, "../src/data/fixtures/first-set.json"), sourcePath);
  const bytes = await readFile(sourcePath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  await writeFile(join(root, MANIFEST_PATH), `${sha256}  source/kitchen-sot-first-set-v2.json\n`);
  return { root, bytes, sha256 };
}

describe("FileKitchenSotDocumentStore", () => {
  test("reads exact frozen bytes and reports a missing draft", async () => {
    const vault = await makeVault();
    const store = new FileKitchenSotDocumentStore({ vaultRoot: vault.root });

    await expect(store.readFrozenSource()).resolves.toEqual({
      bytes: new Uint8Array(vault.bytes),
      sha256: vault.sha256,
    });
    await expect(store.readCurrentDraft()).resolves.toBeNull();
  });

  test("writes exact bytes atomically and rejects a stale second baseline", async () => {
    const vault = await makeVault();
    const store = new FileKitchenSotDocumentStore({ vaultRoot: vault.root });
    const nextBytes = new TextEncoder().encode("{\"draft\":1}\n");
    const nextSha256 = createHash("sha256").update(nextBytes).digest("hex");

    await expect(store.compareAndSwapDraft({
      expectedBaseSha256: vault.sha256,
      nextBytes,
      nextSha256,
    })).resolves.toMatchObject({ kind: "saved", stored: { sha256: nextSha256 } });
    await expect(readFile(join(vault.root, V5_PATH))).resolves.toEqual(Buffer.from(nextBytes));
    const staleBytes = new TextEncoder().encode("{\"draft\":2}\n");
    await expect(store.compareAndSwapDraft({
      expectedBaseSha256: vault.sha256,
      nextBytes: staleBytes,
      nextSha256: createHash("sha256").update(staleBytes).digest("hex"),
    })).resolves.toEqual({ kind: "stale" });
  });

  test("rejects a source checksum mismatch", async () => {
    const vault = await makeVault();
    await writeFile(join(vault.root, V4_PATH), Buffer.concat([vault.bytes, Buffer.from(" ")]));
    const store = new FileKitchenSotDocumentStore({ vaultRoot: vault.root });

    await expect(store.readFrozenSource()).rejects.toMatchObject({
      code: "SOURCE_CHECKSUM_MISMATCH",
    } satisfies Partial<KitchenSotDocumentStoreError>);
  });

  test("rejects a symlinked draft directory outside the vault", async () => {
    const vault = await makeVault();
    const outside = await mkdtemp(join(tmpdir(), "file-kitchen-sot-outside-"));
    temporaryRoots.add(outside);
    await mkdir(dirname(join(vault.root, V5_DIRECTORY)), { recursive: true });
    await symlink(outside, join(vault.root, V5_DIRECTORY));
    const store = new FileKitchenSotDocumentStore({ vaultRoot: vault.root });

    await expect(store.compareAndSwapDraft({
      expectedBaseSha256: vault.sha256,
      nextBytes: new TextEncoder().encode("{}\n"),
      nextSha256: createHash("sha256").update("{}\n").digest("hex"),
    })).rejects.toMatchObject({ code: "INVALID_DRAFT" });
    await expect(readFile(join(outside, "kitchen-sot-first-set-v5-draft.json")))
      .rejects.toMatchObject({ code: "ENOENT" });
  });
});
