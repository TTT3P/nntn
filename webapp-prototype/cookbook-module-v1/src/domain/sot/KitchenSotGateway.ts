import {
  KitchenSotDocumentStoreError,
  type KitchenSotDocumentStore,
  type StoredKitchenSotArtifact,
} from "./KitchenSotDocumentStore.ts";
import { parseKitchenSotDocument, type KitchenSotDocument } from "./kitchenSotDocument.ts";
import { serializeKitchenSotDocument, sha256Hex } from "./kitchenSotSerialization.ts";
import type { SotReadResponse, SotSaveResponse } from "./kitchenSotTransport.ts";
import { validateKitchenSotTransition } from "./kitchenSotValidation.ts";

const V4_RELATIVE_PATH =
  "Operations/CookBook/sot/v4-2026-08-05/source/kitchen-sot-first-set-v2.json";
const V5_RELATIVE_PATH =
  "Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json";

export type KitchenSotGatewayErrorCode =
  | "DRAFT_NOT_FOUND"
  | "SOURCE_CHECKSUM_MISMATCH"
  | "STALE_DRAFT"
  | "INVALID_DRAFT"
  | "PRECONDITION_REQUIRED"
  | "WRITE_FAILED";

export class KitchenSotGatewayError extends Error {
  readonly code: KitchenSotGatewayErrorCode;

  constructor(code: KitchenSotGatewayErrorCode) {
    super(code);
    this.name = "KitchenSotGatewayError";
    this.code = code;
  }
}

export interface SaveDraftIntent {
  ifMatchSha256: string | null;
  bodyBaseSha256: string | null;
  document: unknown;
}

interface VerifiedArtifact {
  document: KitchenSotDocument;
  bytes: Uint8Array;
  sha256: string;
}

export class KitchenSotGateway {
  private readonly store: KitchenSotDocumentStore;
  private readonly frozenSourceSha256: string;

  constructor(
    store: KitchenSotDocumentStore,
    frozenSourceSha256: string,
  ) {
    this.store = store;
    this.frozenSourceSha256 = frozenSourceSha256;
  }

  async readSource(): Promise<SotReadResponse> {
    const source = await this.readVerifiedSource();
    return sourceResponse(source);
  }

  async readCurrentDraft(): Promise<SotReadResponse> {
    const source = await this.readVerifiedSource();
    const draft = await this.readVerifiedDraft(source);
    if (draft === null) throw new KitchenSotGatewayError("DRAFT_NOT_FOUND");
    return draftResponse(source, draft);
  }

  async saveDraft(intent: SaveDraftIntent): Promise<SotSaveResponse> {
    const source = await this.readVerifiedSource();
    const previousDraft = await this.readVerifiedDraft(source);
    const currentSha256 = previousDraft?.sha256 ?? source.sha256;
    requireMatchingPreconditions(intent, currentSha256);

    const document = parseSubmittedDocument(intent.document);
    try {
      validateKitchenSotTransition(
        source.document,
        previousDraft?.document ?? null,
        document,
        { path: V4_RELATIVE_PATH, sha256: source.sha256 },
      );
    } catch {
      throw new KitchenSotGatewayError("INVALID_DRAFT");
    }

    const nextBytes = serializeKitchenSotDocument(document);
    const nextSha256 = await sha256Hex(nextBytes);
    let result;
    try {
      result = await this.store.compareAndSwapDraft({
        expectedBaseSha256: currentSha256,
        nextBytes,
        nextSha256,
      });
    } catch (error) {
      throw mapStoreError(error, "WRITE_FAILED");
    }
    if (result.kind === "stale") throw new KitchenSotGatewayError("STALE_DRAFT");

    const persistedSha256 = await sha256Hex(result.stored.bytes);
    if (
      persistedSha256 !== result.stored.sha256 ||
      persistedSha256 !== nextSha256 ||
      !equalBytes(result.stored.bytes, nextBytes)
    ) {
      throw new KitchenSotGatewayError("WRITE_FAILED");
    }
    return {
      document,
      sha256: persistedSha256,
      base_sha256: persistedSha256,
      generatedAt: document.generated_at,
      path: V5_RELATIVE_PATH,
    };
  }

  private async readVerifiedSource(): Promise<VerifiedArtifact> {
    let artifact: StoredKitchenSotArtifact;
    try {
      artifact = await this.store.readFrozenSource();
    } catch (error) {
      throw mapStoreError(error, "SOURCE_CHECKSUM_MISMATCH");
    }
    const computedSha256 = await sha256Hex(artifact.bytes);
    if (
      computedSha256 !== artifact.sha256 ||
      computedSha256 !== this.frozenSourceSha256
    ) {
      throw new KitchenSotGatewayError("SOURCE_CHECKSUM_MISMATCH");
    }
    try {
      return {
        document: parseArtifactDocument(artifact),
        bytes: artifact.bytes,
        sha256: computedSha256,
      };
    } catch {
      throw new KitchenSotGatewayError("SOURCE_CHECKSUM_MISMATCH");
    }
  }

  private async readVerifiedDraft(source: VerifiedArtifact): Promise<VerifiedArtifact | null> {
    let artifact: StoredKitchenSotArtifact | null;
    try {
      artifact = await this.store.readCurrentDraft();
    } catch (error) {
      throw mapStoreError(error, "INVALID_DRAFT");
    }
    if (artifact === null) return null;
    try {
      const computedSha256 = await sha256Hex(artifact.bytes);
      if (computedSha256 !== artifact.sha256) throw new Error("Draft SHA metadata mismatch");
      const document = parseArtifactDocument(artifact);
      validateKitchenSotTransition(
        source.document,
        null,
        document,
        { path: V4_RELATIVE_PATH, sha256: source.sha256 },
      );
      return { document, bytes: artifact.bytes, sha256: computedSha256 };
    } catch {
      throw new KitchenSotGatewayError("INVALID_DRAFT");
    }
  }
}

function parseArtifactDocument(artifact: StoredKitchenSotArtifact): KitchenSotDocument {
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(artifact.bytes);
  return parseKitchenSotDocument(JSON.parse(decoded) as unknown);
}

function parseSubmittedDocument(value: unknown): KitchenSotDocument {
  try {
    return parseKitchenSotDocument(value);
  } catch {
    throw new KitchenSotGatewayError("INVALID_DRAFT");
  }
}

function requireMatchingPreconditions(intent: SaveDraftIntent, currentSha256: string): void {
  if (intent.ifMatchSha256 === null || intent.bodyBaseSha256 === null) {
    throw new KitchenSotGatewayError("PRECONDITION_REQUIRED");
  }
  const headerSha256 = intent.ifMatchSha256.toLowerCase();
  const bodySha256 = intent.bodyBaseSha256.toLowerCase();
  if (headerSha256 !== bodySha256 || bodySha256 !== currentSha256) {
    throw new KitchenSotGatewayError("STALE_DRAFT");
  }
}

function sourceResponse(source: VerifiedArtifact): SotReadResponse {
  return {
    document: source.document,
    sourcePath: V4_RELATIVE_PATH,
    sourceSha256: source.sha256,
    base_sha256: source.sha256,
    origin: "v4",
  };
}

function draftResponse(source: VerifiedArtifact, draft: VerifiedArtifact): SotReadResponse {
  return {
    document: draft.document,
    sourcePath: V4_RELATIVE_PATH,
    sourceSha256: source.sha256,
    base_sha256: draft.sha256,
    origin: "v5-draft",
  };
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && left.every((byte, index) => byte === right[index]);
}

function mapStoreError(
  error: unknown,
  fallback: KitchenSotGatewayErrorCode,
): KitchenSotGatewayError {
  if (error instanceof KitchenSotDocumentStoreError) {
    return new KitchenSotGatewayError(error.code);
  }
  return new KitchenSotGatewayError(fallback);
}
