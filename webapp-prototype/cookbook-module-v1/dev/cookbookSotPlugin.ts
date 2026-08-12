import { createHash, randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readFile, realpath, rename, unlink, type FileHandle } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { Plugin } from "vite";
import { parseRecipeCatalog } from "../src/domain/catalog/recipeCatalog.ts";
import { migrateV5ToV6 } from "../src/domain/cookbookV6/migrateV5ToV6.ts";
import { parseCookbookV6 } from "../src/domain/cookbookV6/parseCookbookV6.ts";
import { INGREDIENT_MASTER_ENDPOINT } from "../src/data/ingredients/IngredientMasterClient.ts";
import { RECIPE_REVISION_ENDPOINT } from "../src/data/revisions/HttpRecipeRevisionStore.ts";
import { serializeIngredientMaster } from "../src/domain/ingredients/ingredientMigrationReport.ts";
import { parseIngredientMaster } from "../src/domain/ingredients/parseIngredientMaster.ts";
import {
  parseRecipeRevisionLedger,
  RecipeRevisionLedgerTransitionError,
  serializeRecipeRevisionLedger,
  type RecipeRevisionLedger,
  validateRecipeRevisionLedgerTransition,
} from "../src/domain/ingredients/recipeRevisionLedger.ts";
import {
  V6_ENDPOINT,
  type CookbookV6ReadResponse,
  type CookbookV6SaveRequest,
  type CookbookV6SaveResponse,
} from "../src/domain/cookbookV6/cookbookV6Transport.ts";
import type { CookbookV6Document } from "../src/domain/cookbookV6/types.ts";
import { parseKitchenSotDocument } from "../src/domain/sot/kitchenSotDocument.ts";
import { validateKitchenSotTransition } from "../src/domain/sot/kitchenSotValidation.ts";
import {
  V4_ENDPOINT,
  V5_ENDPOINT,
  type SotReadResponse,
  type SotSaveRequest,
  type SotSaveResponse,
} from "../src/domain/sot/kitchenSotTransport.ts";

const V4_RELATIVE_PATH = "Operations/CookBook/sot/v4-2026-08-05/source/kitchen-sot-first-set-v2.json";
const V4_DIRECTORY_RELATIVE_PATH = "Operations/CookBook/sot/v4-2026-08-05";
const V4_SOURCE_DIRECTORY_RELATIVE_PATH = `${V4_DIRECTORY_RELATIVE_PATH}/source`;
const CHECKSUM_RELATIVE_PATH = "Operations/CookBook/sot/v4-2026-08-05/SHA256SUMS.txt";
const V5_DIRECTORY_RELATIVE_PATH = "Operations/CookBook/sot/v5-draft";
const V5_FILENAME = "kitchen-sot-first-set-v5-draft.json";
const V5_RELATIVE_PATH = `${V5_DIRECTORY_RELATIVE_PATH}/${V5_FILENAME}`;
const V5_LOCK_FILENAME = `.${V5_FILENAME}.lock`;
const V6_DIRECTORY_RELATIVE_PATH = "Operations/CookBook/sot/v6-draft";
const V6_FILENAME = "kitchen-cookbook-v6-draft.json";
const V6_RELATIVE_PATH = `${V6_DIRECTORY_RELATIVE_PATH}/${V6_FILENAME}`;
const INGREDIENT_MASTER_DIRECTORY_RELATIVE_PATH = "Operations/CookBook/ingredients";
const INGREDIENT_MASTER_RELATIVE_PATH =
  `${INGREDIENT_MASTER_DIRECTORY_RELATIVE_PATH}/ingredient-master.json`;
const RECIPE_REVISION_DIRECTORY_RELATIVE_PATH = "Operations/CookBook/revisions";
const RECIPE_REVISION_FILENAME = "cookbook-recipe-revisions.json";
const CATALOG_PATH = resolve(process.cwd(), "src/data/catalog/recipe-catalog-85.json");
const CROSSWALK_PATH = resolve(process.cwd(), "src/data/catalog/v5-recipe-crosswalk.json");
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const LOCK_RETRY_MS = 10;

interface CookbookSotPluginOptions {
  vaultRoot: string;
  afterLockOwnershipVerified?: (lockPath: string) => Promise<void>;
  beforeLockPublication?: () => Promise<void>;
  openFile?: typeof open;
  renameFile?: typeof rename;
  unlinkFile?: typeof unlink;
}

type NextFunction = () => void;

export type CookbookSotRequestHandler = (
  request: IncomingMessage,
  response: ServerResponse,
  next: NextFunction,
) => Promise<void>;

interface VerifiedSource {
  bytes: Buffer;
  document: ReturnType<typeof parseKitchenSotDocument>;
  sha256: string;
}

type LoadedDraft = Awaited<ReturnType<typeof loadDraft>>;

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isWithin(parent: string, child: string): boolean {
  const pathFromParent = relative(parent, child);
  return pathFromParent === "" || (!pathFromParent.startsWith("..") && !isAbsolute(pathFromParent));
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(body));
}

function checksumFromManifest(manifest: string): string | null {
  const expectedName = "source/kitchen-sot-first-set-v2.json";
  for (const line of manifest.split(/\r?\n/u)) {
    const match = /^([a-fA-F0-9]{64}) [ *](.+)$/u.exec(line);
    if (match?.[2] === expectedName) return match[1]!.toLowerCase();
  }
  return null;
}

async function requireExactPath(realVaultRoot: string, relativePath: string): Promise<string> {
  const expectedPath = join(realVaultRoot, relativePath);
  const actualPath = await realpath(expectedPath);
  if (!isWithin(realVaultRoot, actualPath) || actualPath !== expectedPath) {
    throw new InvalidDraftError();
  }
  return actualPath;
}

async function loadVerifiedSource(vaultRoot: string): Promise<VerifiedSource> {
  const realVaultRoot = await realpath(vaultRoot);
  await requireExactPath(realVaultRoot, V4_DIRECTORY_RELATIVE_PATH);
  const sourceDirectory = await requireExactPath(realVaultRoot, V4_SOURCE_DIRECTORY_RELATIVE_PATH);
  const realSourcePath = await requireExactPath(realVaultRoot, V4_RELATIVE_PATH);
  const realManifestPath = await requireExactPath(realVaultRoot, CHECKSUM_RELATIVE_PATH);
  if (!isWithin(sourceDirectory, realSourcePath)) throw new InvalidDraftError();

  const [bytes, manifest] = await Promise.all([
    readFile(realSourcePath),
    readFile(realManifestPath, "utf8"),
  ]);
  const actualSha256 = sha256(bytes);
  const expectedSha256 = checksumFromManifest(manifest);
  if (expectedSha256 === null || expectedSha256 !== actualSha256) {
    throw new SourceChecksumMismatchError();
  }
  return {
    bytes,
    document: parseKitchenSotDocument(JSON.parse(bytes.toString("utf8")) as unknown),
    sha256: actualSha256,
  };
}

class SourceChecksumMismatchError extends Error {}
class DraftNotFoundError extends Error {}
class InvalidDraftError extends Error {}
class PayloadTooLargeError extends Error {}
class PreconditionRequiredError extends Error {}
class StaleDraftError extends Error {}
class WriteFailedError extends Error {}
class IngredientMasterNotFoundError extends Error {}
class InvalidIngredientMasterError extends Error {}
class StaleRecipeRevisionLedgerError extends Error {}

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

function isExistingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "EEXIST";
}

async function requireExactDirectory(path: string): Promise<void> {
  const metadata = await lstat(path);
  if (!metadata.isDirectory() || metadata.isSymbolicLink() || await realpath(path) !== path) {
    throw new InvalidDraftError();
  }
}

async function loadIngredientMaster(vaultRoot: string) {
  try {
    const realVaultRoot = await realpath(vaultRoot);
    await requireExactPath(realVaultRoot, "Operations");
    await requireExactPath(realVaultRoot, "Operations/CookBook");
    await requireExactPath(realVaultRoot, INGREDIENT_MASTER_DIRECTORY_RELATIVE_PATH);
    const target = await requireExactPath(realVaultRoot, INGREDIENT_MASTER_RELATIVE_PATH);
    const bytes = await readFile(target);
    const snapshot = parseIngredientMaster(JSON.parse(bytes.toString("utf8")) as unknown);
    const canonicalBytes = Buffer.from(serializeIngredientMaster(snapshot), "utf8");
    if (!bytes.equals(canonicalBytes)) throw new InvalidIngredientMasterError();
    return { snapshot, revision: sha256(canonicalBytes) };
  } catch (error) {
    if (isMissingFile(error)) throw new IngredientMasterNotFoundError();
    if (error instanceof IngredientMasterNotFoundError ||
      error instanceof InvalidIngredientMasterError) throw error;
    throw new InvalidIngredientMasterError();
  }
}

async function resolveRevisionDirectory(vaultRoot: string, create: boolean): Promise<string> {
  const realVaultRoot = await realpath(vaultRoot);
  await requireExactPath(realVaultRoot, "Operations");
  const cookbookDirectory = await requireExactPath(realVaultRoot, "Operations/CookBook");
  const directory = join(realVaultRoot, RECIPE_REVISION_DIRECTORY_RELATIVE_PATH);
  if (!isWithin(cookbookDirectory, directory)) throw new InvalidDraftError();
  if (create) {
    try {
      await mkdir(directory);
    } catch (error) {
      if (!isExistingFile(error)) throw error;
    }
  }
  await requireExactDirectory(directory);
  return directory;
}

async function loadRecipeRevisionLedger(
  vaultRoot: string,
): Promise<{ ledger: RecipeRevisionLedger; bytes: Buffer; revision: string } | null> {
  try {
    const directory = await resolveRevisionDirectory(vaultRoot, false);
    const expectedTarget = join(directory, RECIPE_REVISION_FILENAME);
    const target = await realpath(expectedTarget);
    if (target !== expectedTarget) throw new InvalidDraftError();
    const bytes = await readFile(target);
    const ledger = parseRecipeRevisionLedger(JSON.parse(bytes.toString("utf8")) as unknown);
    const canonical = Buffer.from(serializeRecipeRevisionLedger(ledger), "utf8");
    if (!bytes.equals(canonical)) throw new InvalidDraftError();
    return { ledger, bytes, revision: sha256(bytes) };
  } catch (error) {
    if (isMissingFile(error)) return null;
    if (error instanceof InvalidDraftError) throw error;
    throw new InvalidDraftError();
  }
}

function emptyRecipeRevisionLedger(): RecipeRevisionLedger {
  return { schemaVersion: "1.0.0", generatedAt: "1970-01-01T00:00:00.000Z", records: [] };
}

async function resolveNamedDraftDirectory(vaultRoot: string, directoryName: "v5-draft" | "v6-draft", create: boolean): Promise<string> {
  const realVaultRoot = await realpath(vaultRoot);
  let currentDirectory = realVaultRoot;
  for (const component of ["Operations", "CookBook", "sot"]) {
    currentDirectory = join(currentDirectory, component);
    await requireExactDirectory(currentDirectory);
  }

  const draftDirectory = join(currentDirectory, directoryName);
  if (create) {
    try {
      await mkdir(draftDirectory);
    } catch (error) {
      if (!isExistingFile(error)) throw error;
    }
  }
  await requireExactDirectory(draftDirectory);
  if (!isWithin(realVaultRoot, draftDirectory)) throw new InvalidDraftError();
  return draftDirectory;
}

async function resolveDraftDirectory(vaultRoot: string, create: boolean): Promise<string> {
  return resolveNamedDraftDirectory(vaultRoot, "v5-draft", create);
}

async function loadDraft(vaultRoot: string): Promise<{ bytes: Buffer; document: VerifiedSource["document"] }> {
  try {
    const realDraftDirectory = await resolveDraftDirectory(vaultRoot, false);
    const expectedTarget = join(realDraftDirectory, V5_FILENAME);
    const realTarget = await realpath(expectedTarget);
    if (realTarget !== expectedTarget) throw new InvalidDraftError();
    const bytes = await readFile(realTarget);
    return {
      bytes,
      document: parseKitchenSotDocument(JSON.parse(bytes.toString("utf8")) as unknown),
    };
  } catch (error) {
    if (isMissingFile(error)) throw new DraftNotFoundError();
    if (error instanceof InvalidDraftError) throw error;
    throw new InvalidDraftError();
  }
}

function validateExistingDraft(source: VerifiedSource, draft: LoadedDraft): void {
  validateKitchenSotTransition(
    source.document,
    null,
    draft.document,
    { path: V4_RELATIVE_PATH, sha256: source.sha256 },
  );
}

async function readBoundedBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let byteCount = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    byteCount += bytes.byteLength;
    if (byteCount > MAX_BODY_BYTES) throw new PayloadTooLargeError();
    chunks.push(bytes);
  }
  return Buffer.concat(chunks);
}

function parseSaveRequest(bytes: Buffer): SotSaveRequest {
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    throw new InvalidDraftError();
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new InvalidDraftError();
  const body = value as Record<string, unknown>;
  const document = parseKitchenSotDocument(body.document);
  return {
    base_sha256: typeof body.base_sha256 === "string" ? body.base_sha256 : "",
    document,
  };
}

function requireMatchingPreconditions(
  request: IncomingMessage,
  bodyBaseSha256: string,
  currentBaseSha256: string,
): void {
  const ifMatch = request.headers["if-match"];
  if (ifMatch === undefined || bodyBaseSha256 === "") throw new PreconditionRequiredError();
  const header = Array.isArray(ifMatch) ? ifMatch.join(",") : ifMatch;
  const match = /^"([a-fA-F0-9]{64})"$/u.exec(header);
  if (
    match === null ||
    match[1]!.toLowerCase() !== bodyBaseSha256.toLowerCase() ||
    bodyBaseSha256.toLowerCase() !== currentBaseSha256
  ) {
    throw new StaleDraftError();
  }
}

async function writeDraft(
  realDraftDirectory: string,
  document: VerifiedSource["document"],
  openFile: typeof open,
  renameFile: typeof rename,
  unlinkFile: typeof unlink,
): Promise<{ bytes: Buffer; sha256: string }> {
  const targetPath = join(realDraftDirectory, V5_FILENAME);
  try {
    const existingTarget = await realpath(targetPath);
    if (existingTarget !== targetPath) throw new InvalidDraftError();
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }

  const bytes = Buffer.from(`${JSON.stringify(document, null, 2)}\n`, "utf8");
  const temporaryPath = join(realDraftDirectory, `.${V5_FILENAME}.${randomUUID()}.tmp`);
  let handle: FileHandle | undefined;
  try {
    handle = await openFile(temporaryPath, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    await renameFile(temporaryPath, targetPath);
  } catch {
    await handle?.close().catch(() => undefined);
    if (handle !== undefined) await unlinkFile(temporaryPath).catch(() => undefined);
    throw new WriteFailedError();
  }
  return { bytes, sha256: sha256(bytes) };
}

interface V6Synthesis {
  document: CookbookV6Document;
  bytes: Buffer;
  v5Sha256: string;
  catalogSha256: string;
}

async function loadV6Synthesis(vaultRoot: string): Promise<V6Synthesis> {
  const source = await loadVerifiedSource(vaultRoot);
  const draft = await loadDraft(vaultRoot);
  validateExistingDraft(source, draft);
  const [catalogBytes, crosswalkBytes] = await Promise.all([
    readFile(CATALOG_PATH),
    readFile(CROSSWALK_PATH),
  ]);
  let catalogValue: unknown;
  let crosswalkValue: unknown;
  try {
    catalogValue = JSON.parse(catalogBytes.toString("utf8")) as unknown;
    crosswalkValue = JSON.parse(crosswalkBytes.toString("utf8")) as unknown;
  } catch {
    throw new InvalidDraftError();
  }
  const v5Sha256 = sha256(draft.bytes);
  const catalogSha256 = sha256(catalogBytes);
  let document: CookbookV6Document;
  try {
    document = migrateV5ToV6({
      catalog: parseRecipeCatalog(catalogValue),
      v5: draft.document,
      crosswalk: crosswalkValue,
      v5Sha256,
      catalogSha256,
      generatedAt: draft.document.generated_at,
    });
  } catch {
    throw new InvalidDraftError();
  }
  return {
    document,
    bytes: Buffer.from(`${JSON.stringify(document, null, 2)}\n`, "utf8"),
    v5Sha256,
    catalogSha256,
  };
}

function validateV6Lineage(document: CookbookV6Document, synthesis: V6Synthesis): void {
  if (
    document.derivedFrom.v5Path !== V5_RELATIVE_PATH ||
    document.derivedFrom.v5Sha256 !== synthesis.v5Sha256 ||
    document.derivedFrom.catalogSha256 !== synthesis.catalogSha256
  ) {
    throw new InvalidDraftError();
  }
}

async function loadV6Draft(vaultRoot: string, synthesis: V6Synthesis): Promise<{ bytes: Buffer; document: CookbookV6Document }> {
  try {
    const directory = await resolveNamedDraftDirectory(vaultRoot, "v6-draft", false);
    const expectedTarget = join(directory, V6_FILENAME);
    const realTarget = await realpath(expectedTarget);
    if (realTarget !== expectedTarget) throw new InvalidDraftError();
    const bytes = await readFile(realTarget);
    const document = parseCookbookV6(JSON.parse(bytes.toString("utf8")) as unknown);
    validateV6Lineage(document, synthesis);
    return { bytes, document };
  } catch (error) {
    if (isMissingFile(error)) throw new DraftNotFoundError();
    if (error instanceof InvalidDraftError || error instanceof DraftNotFoundError) throw error;
    throw new InvalidDraftError();
  }
}

function parseV6SaveRequest(bytes: Buffer): CookbookV6SaveRequest {
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    throw new InvalidDraftError();
  }
  if (!isRecord(value)) throw new InvalidDraftError();
  try {
    return {
      base_sha256: typeof value.base_sha256 === "string" ? value.base_sha256 : "",
      document: parseCookbookV6(value.document),
    };
  } catch {
    throw new InvalidDraftError();
  }
}

async function writeV6Draft(
  directory: string,
  document: CookbookV6Document,
  openFile: typeof open,
  renameFile: typeof rename,
  unlinkFile: typeof unlink,
): Promise<{ bytes: Buffer; sha256: string }> {
  const targetPath = join(directory, V6_FILENAME);
  try {
    const existingTarget = await realpath(targetPath);
    if (existingTarget !== targetPath) throw new InvalidDraftError();
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  const bytes = Buffer.from(`${JSON.stringify(document, null, 2)}\n`, "utf8");
  const temporaryPath = join(directory, `.${V6_FILENAME}.${randomUUID()}.tmp`);
  let handle: FileHandle | undefined;
  try {
    handle = await openFile(temporaryPath, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    await renameFile(temporaryPath, targetPath);
  } catch {
    await handle?.close().catch(() => undefined);
    if (handle !== undefined) await unlinkFile(temporaryPath).catch(() => undefined);
    throw new WriteFailedError();
  }
  return { bytes, sha256: sha256(bytes) };
}

function parseRecipeRevisionSaveRequest(bytes: Buffer): {
  expectedRevision: string | null;
  ledger: RecipeRevisionLedger;
} {
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    throw new InvalidDraftError();
  }
  if (!isRecord(value)) throw new InvalidDraftError();
  const expected = value.expected_revision;
  if (expected === undefined) throw new PreconditionRequiredError();
  if (expected !== null && (typeof expected !== "string" || !/^[a-f0-9]{64}$/iu.test(expected))) {
    throw new InvalidDraftError();
  }
  try {
    return {
      expectedRevision: typeof expected === "string" ? expected.toLowerCase() : null,
      ledger: parseRecipeRevisionLedger(value.ledger),
    };
  } catch {
    throw new InvalidDraftError();
  }
}

function requireRecipeRevisionPrecondition(
  request: IncomingMessage,
  expectedRevision: string | null,
  currentRevision: string | null,
): void {
  const ifMatch = request.headers["if-match"];
  if (ifMatch === undefined) throw new PreconditionRequiredError();
  const header = Array.isArray(ifMatch) ? ifMatch.join(",") : ifMatch;
  const headerRevision = header === '"null"'
    ? null
    : /^"([a-fA-F0-9]{64})"$/u.exec(header)?.[1]?.toLowerCase();
  if (headerRevision === undefined || headerRevision !== expectedRevision || expectedRevision !== currentRevision) {
    throw new StaleRecipeRevisionLedgerError();
  }
}

async function writeRecipeRevisionLedger(
  directory: string,
  ledger: RecipeRevisionLedger,
  openFile: typeof open,
  renameFile: typeof rename,
  unlinkFile: typeof unlink,
): Promise<{ bytes: Buffer; revision: string }> {
  const targetPath = join(directory, RECIPE_REVISION_FILENAME);
  try {
    const existingTarget = await realpath(targetPath);
    if (existingTarget !== targetPath) throw new InvalidDraftError();
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  const bytes = Buffer.from(serializeRecipeRevisionLedger(ledger), "utf8");
  const temporaryPath = join(directory, `.${RECIPE_REVISION_FILENAME}.${randomUUID()}.tmp`);
  let handle: FileHandle | undefined;
  try {
    handle = await openFile(temporaryPath, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    await renameFile(temporaryPath, targetPath);
  } catch {
    await handle?.close().catch(() => undefined);
    if (handle !== undefined) await unlinkFile(temporaryPath).catch(() => undefined);
    throw new WriteFailedError();
  }
  return { bytes, revision: sha256(bytes) };
}

interface WriteLock {
  release(): Promise<void>;
}

interface LockOwner {
  pid: number;
  token: string;
}

function parseLockOwner(value: unknown): LockOwner {
  if (
    typeof value !== "object" || value === null || Array.isArray(value) ||
    typeof (value as Record<string, unknown>).pid !== "number" ||
    typeof (value as Record<string, unknown>).token !== "string"
  ) {
    throw new WriteFailedError();
  }
  return value as LockOwner;
}

async function readLockOwner(lockPath: string): Promise<LockOwner | null> {
  try {
    const text = await readFile(lockPath, "utf8");
    return parseLockOwner(JSON.parse(text) as unknown);
  } catch (error) {
    if (isMissingFile(error)) return null;
    if (error instanceof WriteFailedError) throw error;
    throw new WriteFailedError();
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

async function acquireWriteLock(
  realDraftDirectory: string,
  afterOwnershipVerified: ((lockPath: string) => Promise<void>) | undefined,
  beforePublication: (() => Promise<void>) | undefined,
  draftFilename = V5_FILENAME,
): Promise<WriteLock> {
  const lockPath = join(realDraftDirectory, draftFilename === V5_FILENAME ? V5_LOCK_FILENAME : `.${draftFilename}.lock`);
  const owner: LockOwner = { pid: process.pid, token: randomUUID() };
  const ownerPath = join(realDraftDirectory, `.${draftFilename}.lock-owner-${owner.token}`);
  let ownerHandle: FileHandle | undefined;
  try {
    ownerHandle = await open(ownerPath, "wx");
    await ownerHandle.writeFile(`${JSON.stringify(owner)}\n`, "utf8");
    await ownerHandle.sync();
    await beforePublication?.();
  } catch {
    await ownerHandle?.close().catch(() => undefined);
    if (ownerHandle !== undefined) await unlink(ownerPath).catch(() => undefined);
    throw new WriteFailedError();
  }
  const finalOwnerHandle = ownerHandle;

  let acquired = false;
  try {
    while (!acquired) {
      try {
        await link(ownerPath, lockPath);
        acquired = true;
      } catch (error) {
        if (!isExistingFile(error)) throw new WriteFailedError();
        const currentOwner = await readLockOwner(lockPath);
        if (currentOwner !== null && !isLiveProcess(currentOwner.pid)) throw new WriteFailedError();
        await new Promise<void>((resolve) => setTimeout(resolve, LOCK_RETRY_MS));
      }
    }
  } catch {
    await finalOwnerHandle.close().catch(() => undefined);
    await unlink(ownerPath).catch(() => undefined);
    throw new WriteFailedError();
  }

  const ownerIdentity = await finalOwnerHandle.stat();

  async function cleanupOwner(): Promise<void> {
    await finalOwnerHandle.close().catch(() => undefined);
    const currentOwner = await lstat(ownerPath);
    if (currentOwner.dev !== ownerIdentity.dev || currentOwner.ino !== ownerIdentity.ino) {
      throw new WriteFailedError();
    }
    await unlink(ownerPath);
  }

  return {
    async release() {
      const quarantinedPath = join(realDraftDirectory, `.${draftFilename}.lock-quarantine-${owner.token}`);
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
                throw new WriteFailedError();
              }
              await unlink(quarantinedPath);
            }
          } finally {
            await cleanupOwner();
          }
          throw new WriteFailedError();
        }
        await afterOwnershipVerified?.(lockPath);
        await unlink(quarantinedPath);
        await cleanupOwner();
      } catch {
        throw new WriteFailedError();
      }
    },
  };
}

async function handlePut(
  request: IncomingMessage,
  response: ServerResponse,
  options: CookbookSotPluginOptions,
): Promise<void> {
  await loadVerifiedSource(options.vaultRoot);
  const saveRequest = parseSaveRequest(await readBoundedBody(request));
  let realDraftDirectory: string;
  try {
    realDraftDirectory = await resolveDraftDirectory(options.vaultRoot, true);
  } catch (error) {
    if (error instanceof InvalidDraftError) throw error;
    throw new WriteFailedError();
  }
  const lock = await acquireWriteLock(
    realDraftDirectory,
    options.afterLockOwnershipVerified,
    options.beforeLockPublication,
  );
  let saved: Awaited<ReturnType<typeof writeDraft>>;
  try {
    const source = await loadVerifiedSource(options.vaultRoot);
    let previousDraft: Awaited<ReturnType<typeof loadDraft>> | null;
    try {
      previousDraft = await loadDraft(options.vaultRoot);
      validateExistingDraft(source, previousDraft);
    } catch (error) {
      if (error instanceof DraftNotFoundError) previousDraft = null;
      else throw error;
    }
    const currentBaseSha256 = previousDraft === null ? source.sha256 : sha256(previousDraft.bytes);
    requireMatchingPreconditions(request, saveRequest.base_sha256, currentBaseSha256);
    validateKitchenSotTransition(
      source.document,
      previousDraft?.document ?? null,
      saveRequest.document,
      { path: V4_RELATIVE_PATH, sha256: source.sha256 },
    );
    saved = await writeDraft(
      realDraftDirectory,
      saveRequest.document,
      options.openFile ?? open,
      options.renameFile ?? rename,
      options.unlinkFile ?? unlink,
    );
  } catch (error) {
    try {
      await lock.release();
    } catch {
      throw new WriteFailedError();
    }
    throw error;
  }
  await lock.release();
  const body: SotSaveResponse = {
    document: saveRequest.document,
    sha256: saved.sha256,
    base_sha256: saved.sha256,
    generatedAt: saveRequest.document.generated_at,
    path: V5_RELATIVE_PATH,
  };
  sendJson(response, 200, body);
}

async function handleV6Put(
  request: IncomingMessage,
  response: ServerResponse,
  options: CookbookSotPluginOptions,
): Promise<void> {
  const initialSynthesis = await loadV6Synthesis(options.vaultRoot);
  const saveRequest = parseV6SaveRequest(await readBoundedBody(request));
  validateV6Lineage(saveRequest.document, initialSynthesis);
  let directory: string;
  try {
    directory = await resolveNamedDraftDirectory(options.vaultRoot, "v6-draft", true);
  } catch (error) {
    if (error instanceof InvalidDraftError) throw error;
    throw new WriteFailedError();
  }
  const lock = await acquireWriteLock(
    directory,
    options.afterLockOwnershipVerified,
    options.beforeLockPublication,
    V6_FILENAME,
  );
  let saved: Awaited<ReturnType<typeof writeV6Draft>>;
  try {
    const synthesis = await loadV6Synthesis(options.vaultRoot);
    validateV6Lineage(saveRequest.document, synthesis);
    let previous: Awaited<ReturnType<typeof loadV6Draft>> | null;
    try {
      previous = await loadV6Draft(options.vaultRoot, synthesis);
    } catch (error) {
      if (error instanceof DraftNotFoundError) previous = null;
      else throw error;
    }
    const currentBaseSha256 = previous === null ? sha256(synthesis.bytes) : sha256(previous.bytes);
    requireMatchingPreconditions(request, saveRequest.base_sha256, currentBaseSha256);
    saved = await writeV6Draft(
      directory,
      saveRequest.document,
      options.openFile ?? open,
      options.renameFile ?? rename,
      options.unlinkFile ?? unlink,
    );
  } catch (error) {
    try {
      await lock.release();
    } catch {
      throw new WriteFailedError();
    }
    throw error;
  }
  await lock.release();
  const body: CookbookV6SaveResponse = {
    document: saveRequest.document,
    sha256: saved.sha256,
    base_sha256: saved.sha256,
    generatedAt: saveRequest.document.generatedAt,
    path: V6_RELATIVE_PATH,
  };
  sendJson(response, 200, body);
}

async function handleRecipeRevisionPut(
  request: IncomingMessage,
  response: ServerResponse,
  options: CookbookSotPluginOptions,
): Promise<void> {
  const saveRequest = parseRecipeRevisionSaveRequest(await readBoundedBody(request));
  let directory: string;
  try {
    directory = await resolveRevisionDirectory(options.vaultRoot, true);
  } catch (error) {
    if (error instanceof InvalidDraftError) throw error;
    throw new WriteFailedError();
  }
  const lock = await acquireWriteLock(
    directory,
    options.afterLockOwnershipVerified,
    options.beforeLockPublication,
    RECIPE_REVISION_FILENAME,
  );
  let saved: Awaited<ReturnType<typeof writeRecipeRevisionLedger>>;
  try {
    const current = await loadRecipeRevisionLedger(options.vaultRoot);
    requireRecipeRevisionPrecondition(
      request,
      saveRequest.expectedRevision,
      current?.revision ?? null,
    );
    const nextLedger = validateRecipeRevisionLedgerTransition(
      current?.ledger ?? null,
      saveRequest.ledger,
    );
    saved = await writeRecipeRevisionLedger(
      directory,
      nextLedger,
      options.openFile ?? open,
      options.renameFile ?? rename,
      options.unlinkFile ?? unlink,
    );
  } catch (error) {
    try {
      await lock.release();
    } catch {
      throw new WriteFailedError();
    }
    throw error;
  }
  await lock.release();
  sendJson(response, 200, { revision: saved.revision });
}

export function createCookbookSotRequestHandler(
  options: CookbookSotPluginOptions,
): CookbookSotRequestHandler {
  return async (request, response, next) => {
    const path = request.url?.split("?", 1)[0];
    if (path !== V4_ENDPOINT && path !== V5_ENDPOINT && path !== V6_ENDPOINT &&
      path !== INGREDIENT_MASTER_ENDPOINT && path !== RECIPE_REVISION_ENDPOINT) {
      next();
      return;
    }

    const allowed = path === V4_ENDPOINT || path === INGREDIENT_MASTER_ENDPOINT
      ? request.method === "GET"
      : request.method === "GET" || request.method === "PUT";
    if (!allowed) {
      sendJson(response, 405, { code: "METHOD_NOT_ALLOWED" });
      return;
    }

    try {
      if (path === RECIPE_REVISION_ENDPOINT && request.method === "PUT") {
        await handleRecipeRevisionPut(request, response, options);
        return;
      }
      if (path === RECIPE_REVISION_ENDPOINT) {
        const loaded = await loadRecipeRevisionLedger(options.vaultRoot);
        sendJson(response, 200, loaded === null
          ? { ledger: emptyRecipeRevisionLedger(), revision: null }
          : { ledger: loaded.ledger, revision: loaded.revision });
        return;
      }
      if (path === INGREDIENT_MASTER_ENDPOINT) {
        sendJson(response, 200, await loadIngredientMaster(options.vaultRoot));
        return;
      }
      if (path === V6_ENDPOINT && request.method === "PUT") {
        await handleV6Put(request, response, options);
        return;
      }
      if (path === V6_ENDPOINT) {
        const synthesis = await loadV6Synthesis(options.vaultRoot);
        let document = synthesis.document;
        let bytes = synthesis.bytes;
        let origin: CookbookV6ReadResponse["origin"] = "synthesized";
        try {
          const draft = await loadV6Draft(options.vaultRoot, synthesis);
          document = draft.document;
          bytes = draft.bytes;
          origin = "v6-draft";
        } catch (error) {
          if (!(error instanceof DraftNotFoundError)) throw error;
        }
        const body: CookbookV6ReadResponse = {
          document,
          base_sha256: sha256(bytes),
          origin,
          path: V6_RELATIVE_PATH,
        };
        sendJson(response, 200, body);
        return;
      }
      if (path === V5_ENDPOINT && request.method === "PUT") {
        await handlePut(request, response, options);
        return;
      }
      const source = await loadVerifiedSource(options.vaultRoot);
      if (path === V4_ENDPOINT) {
        const body: SotReadResponse = {
          document: source.document,
          sourcePath: V4_RELATIVE_PATH,
          sourceSha256: source.sha256,
          base_sha256: source.sha256,
          origin: "v4",
        };
        sendJson(response, 200, body);
        return;
      }

      const draft = await loadDraft(options.vaultRoot);
      validateExistingDraft(source, draft);
      const body: SotReadResponse = {
        document: draft.document,
        sourcePath: V4_RELATIVE_PATH,
        sourceSha256: source.sha256,
        base_sha256: sha256(draft.bytes),
        origin: "v5-draft",
      };
      sendJson(response, 200, body);
    } catch (error) {
      if (error instanceof SourceChecksumMismatchError) {
        sendJson(response, 409, { code: "SOURCE_CHECKSUM_MISMATCH" });
      } else if (error instanceof DraftNotFoundError) {
        sendJson(response, 404, { code: "DRAFT_NOT_FOUND" });
      } else if (error instanceof PayloadTooLargeError) {
        sendJson(response, 413, { code: "PAYLOAD_TOO_LARGE" });
      } else if (error instanceof PreconditionRequiredError) {
        sendJson(response, 428, { code: "PRECONDITION_REQUIRED" });
      } else if (error instanceof StaleDraftError) {
        sendJson(response, 409, { code: "STALE_DRAFT" });
      } else if (error instanceof StaleRecipeRevisionLedgerError) {
        sendJson(response, 409, { code: "STALE_RECIPE_REVISION_LEDGER" });
      } else if (error instanceof RecipeRevisionLedgerTransitionError) {
        sendJson(response, 422, { code: error.code });
      } else if (error instanceof WriteFailedError) {
        sendJson(response, 500, { code: "WRITE_FAILED" });
      } else if (error instanceof IngredientMasterNotFoundError) {
        sendJson(response, 404, { code: "INGREDIENT_MASTER_NOT_FOUND" });
      } else if (error instanceof InvalidIngredientMasterError) {
        sendJson(response, 422, { code: "INVALID_INGREDIENT_MASTER" });
      } else {
        sendJson(response, 422, { code: "INVALID_DRAFT" });
      }
    }
  };
}

export function cookbookSotPlugin(options: CookbookSotPluginOptions): Plugin {
  return {
    name: "cookbook-sot",
    configureServer(server) {
      server.middlewares.use(createCookbookSotRequestHandler(options));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createCookbookSotRequestHandler(options));
    },
  };
}
