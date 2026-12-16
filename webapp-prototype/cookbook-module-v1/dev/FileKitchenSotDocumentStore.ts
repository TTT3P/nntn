import { createHash, randomUUID } from "node:crypto";
import {
  link,
  lstat,
  mkdir,
  open,
  readFile,
  realpath,
  rename,
  unlink,
  type FileHandle,
} from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import {
  KitchenSotDocumentStoreError,
  type CompareAndSwapResult,
  type KitchenSotDocumentStore,
  type StoredKitchenSotArtifact,
} from "../src/domain/sot/KitchenSotDocumentStore.ts";

const V4_DIRECTORY_PATH = "Operations/CookBook/sot/v4-2026-08-05";
const V4_SOURCE_DIRECTORY_PATH = `${V4_DIRECTORY_PATH}/source`;
const V4_SOURCE_PATH = `${V4_SOURCE_DIRECTORY_PATH}/kitchen-sot-first-set-v2.json`;
const V4_MANIFEST_PATH = `${V4_DIRECTORY_PATH}/SHA256SUMS.txt`;
const V5_DIRECTORY_PATH = "Operations/CookBook/sot/v5-draft";
const V5_FILENAME = "kitchen-sot-first-set-v5-draft.json";
const LOCK_RETRY_MS = 10;

export interface FileKitchenSotDocumentStoreOptions {
  vaultRoot: string;
  afterLockOwnershipVerified?: (lockPath: string) => Promise<void>;
  beforeLockPublication?: () => Promise<void>;
  openFile?: typeof open;
  renameFile?: typeof rename;
  unlinkFile?: typeof unlink;
}

interface LockOwner {
  pid: number;
  token: string;
}

interface WriteLock {
  release(): Promise<void>;
}

export class FileKitchenSotDocumentStore implements KitchenSotDocumentStore {
  private readonly options: FileKitchenSotDocumentStoreOptions;

  constructor(options: FileKitchenSotDocumentStoreOptions) {
    this.options = options;
  }

  async readFrozenSource(): Promise<StoredKitchenSotArtifact> {
    try {
      const vaultRoot = await realpath(this.options.vaultRoot);
      await requireExactPath(vaultRoot, V4_DIRECTORY_PATH);
      const sourceDirectory = await requireExactPath(vaultRoot, V4_SOURCE_DIRECTORY_PATH);
      const sourcePath = await requireExactPath(vaultRoot, V4_SOURCE_PATH);
      const manifestPath = await requireExactPath(vaultRoot, V4_MANIFEST_PATH);
      if (!isWithin(sourceDirectory, sourcePath)) {
        throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
      }
      const [bytes, manifest] = await Promise.all([
        readFile(sourcePath),
        readFile(manifestPath, "utf8"),
      ]);
      const actualSha256 = sha256(bytes);
      const expectedSha256 = checksumFromManifest(manifest);
      if (expectedSha256 === null || actualSha256 !== expectedSha256) {
        throw new KitchenSotDocumentStoreError("SOURCE_CHECKSUM_MISMATCH");
      }
      return { bytes: new Uint8Array(bytes), sha256: actualSha256 };
    } catch (error) {
      if (error instanceof KitchenSotDocumentStoreError) throw error;
      throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
    }
  }

  async readCurrentDraft(): Promise<StoredKitchenSotArtifact | null> {
    try {
      const directory = await resolveDraftDirectory(this.options.vaultRoot, false);
      const expectedPath = join(directory, V5_FILENAME);
      const draftPath = await realpath(expectedPath);
      if (draftPath !== expectedPath) throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
      const bytes = await readFile(draftPath);
      return { bytes: new Uint8Array(bytes), sha256: sha256(bytes) };
    } catch (error) {
      if (isMissingFile(error)) return null;
      if (error instanceof KitchenSotDocumentStoreError) throw error;
      throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
    }
  }

  async compareAndSwapDraft(command: {
    expectedBaseSha256: string;
    nextBytes: Uint8Array;
    nextSha256: string;
  }): Promise<CompareAndSwapResult> {
    if (sha256(command.nextBytes) !== command.nextSha256) {
      throw new KitchenSotDocumentStoreError("WRITE_FAILED");
    }
    let directory: string;
    try {
      directory = await resolveDraftDirectory(this.options.vaultRoot, true);
    } catch (error) {
      if (error instanceof KitchenSotDocumentStoreError) throw error;
      throw new KitchenSotDocumentStoreError("WRITE_FAILED");
    }
    const lock = await acquireWriteLock(directory, this.options);
    let result: CompareAndSwapResult;
    try {
      const current = await this.readCurrentDraft();
      const currentSha256 = current?.sha256 ?? (await this.readFrozenSource()).sha256;
      result = currentSha256 !== command.expectedBaseSha256
        ? { kind: "stale" }
        : {
            kind: "saved",
            stored: await writeDraft(directory, command.nextBytes, this.options),
          };
    } catch (error) {
      try {
        await lock.release();
      } catch {
        throw new KitchenSotDocumentStoreError("WRITE_FAILED");
      }
      throw error;
    }
    try {
      await lock.release();
    } catch {
      throw new KitchenSotDocumentStoreError("WRITE_FAILED");
    }
    return result;
  }
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function checksumFromManifest(manifest: string): string | null {
  for (const line of manifest.split(/\r?\n/u)) {
    const match = /^([a-fA-F0-9]{64}) [ *](.+)$/u.exec(line);
    if (match?.[2] === "source/kitchen-sot-first-set-v2.json") {
      return match[1]!.toLowerCase();
    }
  }
  return null;
}

function isWithin(parent: string, child: string): boolean {
  const pathFromParent = relative(parent, child);
  return pathFromParent === "" || (!pathFromParent.startsWith("..") && !isAbsolute(pathFromParent));
}

async function requireExactPath(vaultRoot: string, relativePath: string): Promise<string> {
  const expectedPath = join(vaultRoot, relativePath);
  const actualPath = await realpath(expectedPath);
  if (!isWithin(vaultRoot, actualPath) || actualPath !== expectedPath) {
    throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
  }
  return actualPath;
}

async function requireExactDirectory(path: string): Promise<void> {
  const metadata = await lstat(path);
  if (!metadata.isDirectory() || metadata.isSymbolicLink() || await realpath(path) !== path) {
    throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
  }
}

async function resolveDraftDirectory(vaultRoot: string, create: boolean): Promise<string> {
  const canonicalRoot = await realpath(vaultRoot);
  let current = canonicalRoot;
  for (const component of ["Operations", "CookBook", "sot"]) {
    current = join(current, component);
    await requireExactDirectory(current);
  }
  const draftDirectory = join(canonicalRoot, V5_DIRECTORY_PATH);
  if (create) {
    try {
      await mkdir(draftDirectory);
    } catch (error) {
      if (!isExistingFile(error)) throw error;
    }
  }
  await requireExactDirectory(draftDirectory);
  if (!isWithin(canonicalRoot, draftDirectory)) {
    throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
  }
  return draftDirectory;
}

async function writeDraft(
  directory: string,
  nextBytes: Uint8Array,
  options: FileKitchenSotDocumentStoreOptions,
): Promise<StoredKitchenSotArtifact> {
  const targetPath = join(directory, V5_FILENAME);
  try {
    const existingPath = await realpath(targetPath);
    if (existingPath !== targetPath) throw new KitchenSotDocumentStoreError("INVALID_DRAFT");
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  const temporaryPath = join(directory, `.${V5_FILENAME}.${randomUUID()}.tmp`);
  let handle: FileHandle | undefined;
  try {
    handle = await (options.openFile ?? open)(temporaryPath, "wx");
    await handle.writeFile(nextBytes);
    await handle.sync();
    await handle.close();
    await (options.renameFile ?? rename)(temporaryPath, targetPath);
    return { bytes: new Uint8Array(nextBytes), sha256: sha256(nextBytes) };
  } catch (error) {
    await handle?.close().catch(() => undefined);
    if (handle !== undefined) await (options.unlinkFile ?? unlink)(temporaryPath).catch(() => undefined);
    if (error instanceof KitchenSotDocumentStoreError) throw error;
    throw new KitchenSotDocumentStoreError("WRITE_FAILED");
  }
}

async function acquireWriteLock(
  directory: string,
  options: FileKitchenSotDocumentStoreOptions,
): Promise<WriteLock> {
  const lockPath = join(directory, `.${V5_FILENAME}.lock`);
  const owner: LockOwner = { pid: process.pid, token: randomUUID() };
  const ownerPath = join(directory, `.${V5_FILENAME}.lock-owner-${owner.token}`);
  let ownerHandle: FileHandle | undefined;
  try {
    ownerHandle = await open(ownerPath, "wx");
    await ownerHandle.writeFile(`${JSON.stringify(owner)}\n`, "utf8");
    await ownerHandle.sync();
    await options.beforeLockPublication?.();
  } catch {
    await ownerHandle?.close().catch(() => undefined);
    if (ownerHandle !== undefined) await unlink(ownerPath).catch(() => undefined);
    throw new KitchenSotDocumentStoreError("WRITE_FAILED");
  }
  const ownedHandle = ownerHandle;
  try {
    for (;;) {
      try {
        await link(ownerPath, lockPath);
        break;
      } catch (error) {
        if (!isExistingFile(error)) throw error;
        const currentOwner = await readLockOwner(lockPath);
        if (currentOwner !== null && !isLiveProcess(currentOwner.pid)) {
          throw new KitchenSotDocumentStoreError("WRITE_FAILED");
        }
        await new Promise<void>((resolve) => setTimeout(resolve, LOCK_RETRY_MS));
      }
    }
  } catch {
    await ownedHandle.close().catch(() => undefined);
    await unlink(ownerPath).catch(() => undefined);
    throw new KitchenSotDocumentStoreError("WRITE_FAILED");
  }
  const ownerIdentity = await ownedHandle.stat();

  async function cleanupOwner(): Promise<void> {
    await ownedHandle.close().catch(() => undefined);
    const currentOwner = await lstat(ownerPath);
    if (currentOwner.dev !== ownerIdentity.dev || currentOwner.ino !== ownerIdentity.ino) {
      throw new KitchenSotDocumentStoreError("WRITE_FAILED");
    }
    await unlink(ownerPath);
  }

  return {
    async release() {
      const quarantinedPath = join(directory, `.${V5_FILENAME}.lock-quarantine-${owner.token}`);
      try {
        await rename(lockPath, quarantinedPath);
        const quarantinedIdentity = await lstat(quarantinedPath);
        const ownsQuarantine = quarantinedIdentity.dev === ownerIdentity.dev &&
          quarantinedIdentity.ino === ownerIdentity.ino;
        if (!ownsQuarantine) {
          try {
            if (quarantinedIdentity.isDirectory()) {
              await rename(quarantinedPath, lockPath);
            } else {
              await link(quarantinedPath, lockPath);
              const restoredIdentity = await lstat(lockPath);
              if (
                restoredIdentity.dev !== quarantinedIdentity.dev ||
                restoredIdentity.ino !== quarantinedIdentity.ino
              ) {
                throw new KitchenSotDocumentStoreError("WRITE_FAILED");
              }
              await unlink(quarantinedPath);
            }
          } finally {
            await cleanupOwner();
          }
          throw new KitchenSotDocumentStoreError("WRITE_FAILED");
        }
        await options.afterLockOwnershipVerified?.(lockPath);
        await unlink(quarantinedPath);
        await cleanupOwner();
      } catch (error) {
        if (error instanceof KitchenSotDocumentStoreError) throw error;
        throw new KitchenSotDocumentStoreError("WRITE_FAILED");
      }
    },
  };
}

async function readLockOwner(lockPath: string): Promise<LockOwner | null> {
  try {
    const value = JSON.parse(await readFile(lockPath, "utf8")) as unknown;
    if (
      typeof value !== "object" || value === null || Array.isArray(value) ||
      typeof (value as Record<string, unknown>).pid !== "number" ||
      typeof (value as Record<string, unknown>).token !== "string"
    ) {
      throw new Error("Invalid lock owner");
    }
    return value as LockOwner;
  } catch (error) {
    if (isMissingFile(error)) return null;
    throw new KitchenSotDocumentStoreError("WRITE_FAILED");
  }
}

function isLiveProcess(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

function isExistingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "EEXIST";
}
