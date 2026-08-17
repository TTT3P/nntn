import { createHash } from "node:crypto";
import {
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";

const encoder = new TextEncoder();

export const ARTIFACT_DEFINITIONS = Object.freeze([
  Object.freeze({ id: "frozen-v4", role: "frozen", storageName: "frozen/v4.json", exportName: "frozen-v4.json" }),
  Object.freeze({ id: "accepted-v5", role: "frozen", storageName: "frozen/v5.json", exportName: "accepted-v5.json" }),
  Object.freeze({ id: "current-v6", role: "current", storageName: "current/v6.json", exportName: "current-v6.json" }),
  Object.freeze({ id: "ingredient-master", role: "current", storageName: "current/ingredient-master.json", exportName: "ingredient-master.json" }),
  Object.freeze({ id: "recipe-revisions", role: "current", storageName: "current/recipe-revisions.json", exportName: "recipe-revisions.json" }),
]);

const definitionById = new Map(ARTIFACT_DEFINITIONS.map((definition) => [definition.id, definition]));

export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function artifactSetSha256(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry.sha256]));
  const ordered = ARTIFACT_DEFINITIONS.map(({ id }) => {
    const value = byId.get(id);
    if (!isSha256(value)) throw new Error(`INVALID_ARTIFACT_SET:${id}`);
    return { id, sha256: value };
  });
  if (byId.size !== ordered.length) throw new Error("INVALID_ARTIFACT_SET:unexpected");
  return sha256(encoder.encode(`${JSON.stringify(ordered, null, 2)}\n`));
}

export async function createDirectoryArtifactStore(root) {
  const canonicalRoot = resolve(root);
  await mkdir(canonicalRoot, { recursive: true });
  const pathFor = (id) => {
    const definition = requireDefinition(id);
    const path = resolve(canonicalRoot, definition.storageName);
    const relativePath = relative(canonicalRoot, path);
    if (relativePath === "" || relativePath.startsWith("..") || isAbsolute(relativePath)) {
      throw new Error(`UNSAFE_ARTIFACT_PATH:${id}`);
    }
    return path;
  };

  return {
    async read(id) {
      const path = pathFor(id);
      try {
        const bytes = new Uint8Array(await readFile(path));
        return { bytes, revision: sha256(bytes) };
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },

    async compareAndSwap(id, command) {
      requireShaMatches(command.nextBytes, command.nextRevision, `INVALID_NEXT_SHA:${id}`);
      const current = await this.read(id);
      if ((current?.revision ?? null) !== command.expectedRevision) return { kind: "stale" };
      const path = pathFor(id);
      await writeAtomic(path, command.nextBytes);
      const stored = await this.read(id);
      if (stored === null || stored.revision !== command.nextRevision || !equalBytes(stored.bytes, command.nextBytes)) {
        throw new Error(`WRITE_VERIFICATION_FAILED:${id}`);
      }
      return { kind: "saved", stored };
    },

    async deleteIfRevision(id, expectedRevision) {
      const current = await this.read(id);
      if (current?.revision !== expectedRevision) return { kind: "stale" };
      await rm(pathFor(id));
      return { kind: "deleted" };
    },
  };
}

export async function importCookbookArtifacts({
  targetEnvironment,
  productionConfirmation,
  mode,
  restoreConfirmation,
  sources,
  store,
}) {
  requireTargetConfirmation(targetEnvironment, productionConfirmation);
  if (mode !== "seed" && mode !== "restore") throw new Error("INVALID_IMPORT_MODE");

  const prepared = await prepareSources(sources);
  const setSha256 = artifactSetSha256(prepared.map(({ id, sha256: value }) => ({ id, sha256: value })));
  if (mode === "restore" && restoreConfirmation !== `RESTORE:${targetEnvironment}:${setSha256}`) {
    throw new Error("RESTORE_CONFIRMATION_REQUIRED");
  }

  const initial = new Map();
  for (const artifact of prepared) {
    const current = await store.read(artifact.id);
    if (current !== null) {
      requireShaMatches(current.bytes, current.revision, `STORE_SHA_MISMATCH:${artifact.id}`);
      if (artifact.role === "current") validateCurrentArtifact(artifact.id, current.bytes);
    }
    initial.set(artifact.id, current);
  }

  for (const artifact of prepared) {
    const current = initial.get(artifact.id);
    if (current === null || current.revision === artifact.sha256) continue;
    if (artifact.role === "frozen") throw new Error(`FROZEN_BASELINE_EXISTS:${artifact.id}`);
    if (mode === "seed") throw new Error(`CURRENT_DOCUMENT_EXISTS:${artifact.id}`);
  }

  const actions = [];
  const saved = [];
  try {
    for (const artifact of prepared) {
      const current = initial.get(artifact.id);
      if (current?.revision === artifact.sha256) {
        actions.push({ id: artifact.id, action: "unchanged", sha256: artifact.sha256 });
        continue;
      }
      const result = await store.compareAndSwap(artifact.id, {
        expectedRevision: current?.revision ?? null,
        nextBytes: artifact.bytes,
        nextRevision: artifact.sha256,
      });
      if (result.kind === "stale") {
        throw new Error(`${mode === "restore" ? "STALE_RESTORE" : "STALE_IMPORT"}:${artifact.id}`);
      }
      if (result.stored.revision !== artifact.sha256 || !equalBytes(result.stored.bytes, artifact.bytes)) {
        throw new Error(`WRITE_VERIFICATION_FAILED:${artifact.id}`);
      }
      saved.push({ artifact, previous: current });
      actions.push({
        id: artifact.id,
        action: current === null ? "created" : "restored",
        sha256: artifact.sha256,
      });
    }
  } catch (error) {
    await compensate(store, saved);
    throw error;
  }

  return {
    schemaVersion: "cookbook-artifact-import-receipt-v1",
    targetEnvironment,
    mode,
    setSha256,
    actions,
  };
}

export async function exportCookbookArtifacts({
  targetEnvironment,
  productionConfirmation,
  outputRoot,
  store,
}) {
  requireTargetConfirmation(targetEnvironment, productionConfirmation);
  const artifacts = [];
  for (const definition of ARTIFACT_DEFINITIONS) {
    const stored = await store.read(definition.id);
    if (stored === null) throw new Error(`ARTIFACT_NOT_FOUND:${definition.id}`);
    requireShaMatches(stored.bytes, stored.revision, `STORE_SHA_MISMATCH:${definition.id}`);
    if (definition.role === "current") validateCurrentArtifact(definition.id, stored.bytes);
    artifacts.push({ ...definition, bytes: stored.bytes, sha256: stored.revision });
  }

  const canonicalOutputRoot = resolve(outputRoot);
  await mkdir(canonicalOutputRoot, { recursive: true });
  for (const artifact of artifacts) {
    const outputPath = resolve(canonicalOutputRoot, artifact.exportName);
    if (dirname(outputPath) !== canonicalOutputRoot) throw new Error(`UNSAFE_EXPORT_PATH:${artifact.id}`);
    await writeAtomic(outputPath, artifact.bytes);
    const exported = new Uint8Array(await readFile(outputPath));
    if (sha256(exported) !== artifact.sha256 || !equalBytes(exported, artifact.bytes)) {
      throw new Error(`EXPORT_VERIFICATION_FAILED:${artifact.id}`);
    }
  }

  const setSha256 = artifactSetSha256(artifacts.map(({ id, sha256: value }) => ({ id, sha256: value })));
  return {
    schemaVersion: "cookbook-artifact-export-receipt-v1",
    targetEnvironment,
    setSha256,
    artifacts: artifacts.map(({ id, role, exportName, sha256: value, bytes }) => ({
      id,
      role,
      file: exportName,
      sha256: value,
      byteLength: bytes.byteLength,
    })),
  };
}

export async function writeArtifactReceipt(path, receipt) {
  if (typeof path !== "string" || path.length === 0) throw new Error("RECEIPT_OUTPUT_REQUIRED");
  await writeAtomic(resolve(path), encoder.encode(`${JSON.stringify(receipt, null, 2)}\n`));
}

async function prepareSources(sources) {
  if (!Array.isArray(sources)) throw new Error("INVALID_SOURCES");
  const byId = new Map();
  for (const source of sources) {
    const definition = requireDefinition(source.id);
    if (byId.has(source.id)) throw new Error(`DUPLICATE_SOURCE:${source.id}`);
    if (typeof source.path !== "string" || source.path.length === 0 || !isSha256(source.expectedSha256)) {
      throw new Error(`INVALID_SOURCE:${source.id}`);
    }
    const bytes = new Uint8Array(await readFile(resolve(source.path)));
    const actualSha256 = sha256(bytes);
    if (actualSha256 !== source.expectedSha256) throw new Error(`SOURCE_SHA_MISMATCH:${source.id}`);
    if (definition.role === "current") validateCurrentArtifact(source.id, bytes);
    byId.set(source.id, { ...definition, path: resolve(source.path), bytes, sha256: actualSha256 });
  }
  if (byId.size !== ARTIFACT_DEFINITIONS.length) throw new Error("INCOMPLETE_SOURCE_SET");
  return ARTIFACT_DEFINITIONS.map(({ id }) => byId.get(id));
}

function validateCurrentArtifact(id, bytes) {
  let value;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    value = JSON.parse(text);
    const canonical = encoder.encode(`${JSON.stringify(value, null, 2)}\n`);
    if (!equalBytes(canonical, bytes)) throw new Error("NON_CANONICAL_JSON");
  } catch (error) {
    throw new Error(`INVALID_CURRENT_DOCUMENT:${id}`, { cause: error });
  }
  if (!isRecord(value)) throw new Error(`INVALID_CURRENT_DOCUMENT:${id}`);
  if (id === "current-v6") {
    if (value.schemaVersion !== "6.0.0" || !Array.isArray(value.recipes) || !isRecord(value.derivedFrom)) {
      throw new Error(`INVALID_CURRENT_DOCUMENT:${id}`);
    }
    return;
  }
  if (id === "ingredient-master") {
    if (value.schemaVersion !== "1.0.0" || !Array.isArray(value.ingredients) || !Array.isArray(value.specifications)) {
      throw new Error(`INVALID_CURRENT_DOCUMENT:${id}`);
    }
    return;
  }
  if (id === "recipe-revisions" && (value.schemaVersion !== "1.0.0" || !Array.isArray(value.records))) {
    throw new Error(`INVALID_CURRENT_DOCUMENT:${id}`);
  }
}

async function compensate(store, saved) {
  for (const { artifact, previous } of [...saved].reverse()) {
    let result;
    if (previous === null) {
      if (typeof store.deleteIfRevision !== "function") throw new Error(`ROLLBACK_UNSUPPORTED:${artifact.id}`);
      result = await store.deleteIfRevision(artifact.id, artifact.sha256);
    } else {
      result = await store.compareAndSwap(artifact.id, {
        expectedRevision: artifact.sha256,
        nextBytes: previous.bytes,
        nextRevision: previous.revision,
      });
    }
    if (result.kind === "stale") throw new Error(`ROLLBACK_FAILED:${artifact.id}`);
  }
}

function requireTargetConfirmation(targetEnvironment, confirmation) {
  if (typeof targetEnvironment !== "string" || targetEnvironment.length === 0) {
    throw new Error("TARGET_ENVIRONMENT_REQUIRED");
  }
  if (targetEnvironment.toLowerCase() === "production" && confirmation !== `PRODUCTION:${targetEnvironment}`) {
    throw new Error("PRODUCTION_CONFIRMATION_REQUIRED");
  }
}

function requireDefinition(id) {
  const definition = definitionById.get(id);
  if (definition === undefined) throw new Error(`UNKNOWN_ARTIFACT:${String(id)}`);
  return definition;
}

function requireShaMatches(bytes, expected, message) {
  if (!isSha256(expected) || sha256(bytes) !== expected) throw new Error(message);
}

function isSha256(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function equalBytes(left, right) {
  return left.byteLength === right.byteLength && left.every((byte, index) => byte === right[index]);
}

function isMissing(error) {
  return typeof error === "object" && error !== null && error.code === "ENOENT";
}

async function writeAtomic(path, bytes) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const handle = await open(temporary, "wx", 0o600);
  try {
    await handle.writeFile(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
  const metadata = await stat(path);
  if (!metadata.isFile() || metadata.size !== bytes.byteLength) throw new Error("ATOMIC_WRITE_VERIFICATION_FAILED");
}
