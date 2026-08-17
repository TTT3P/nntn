import {
  KitchenSotDocumentStoreError,
  type CompareAndSwapResult,
  type KitchenSotDocumentStore,
  type StoredKitchenSotArtifact,
} from "../domain/sot/KitchenSotDocumentStore.ts";
import { sha256Hex } from "../domain/sot/kitchenSotSerialization.ts";

export const V4_BLOB_PATHNAME = "cookbook/v4-source.json";
export const V5_BLOB_PATHNAME = "cookbook/v5-current.json";

export interface PrivateBlobObject {
  bytes: Uint8Array;
  etag: string;
}

export interface PrivateBlobGetOptions {
  access: "private";
  useCache: false;
}

export type PrivateBlobPutOptions =
  | {
      access: "private";
      addRandomSuffix: false;
      allowOverwrite: false;
    }
  | {
      access: "private";
      addRandomSuffix: false;
      allowOverwrite: true;
      ifMatch: string;
    };

export interface PrivateBlobClient {
  get(pathname: string, options: PrivateBlobGetOptions): Promise<PrivateBlobObject | null>;
  put(
    pathname: string,
    bytes: Uint8Array,
    options: PrivateBlobPutOptions,
  ): Promise<void>;
  isConflict(error: unknown): boolean;
}

interface VerifiedBlobArtifact extends StoredKitchenSotArtifact {
  etag: string;
}

export class VercelBlobKitchenSotDocumentStore implements KitchenSotDocumentStore {
  private readonly client: PrivateBlobClient;
  private readonly frozenSourceSha256: string;

  constructor(client: PrivateBlobClient, frozenSourceSha256: string) {
    this.client = client;
    this.frozenSourceSha256 = frozenSourceSha256;
  }

  async readFrozenSource(): Promise<StoredKitchenSotArtifact> {
    const object = await this.readObject(V4_BLOB_PATHNAME, "SOURCE_CHECKSUM_MISMATCH");
    if (object === null || object.sha256 !== this.frozenSourceSha256) {
      throw new KitchenSotDocumentStoreError("SOURCE_CHECKSUM_MISMATCH");
    }
    return stripEtag(object);
  }

  async readCurrentDraft(): Promise<StoredKitchenSotArtifact | null> {
    const object = await this.readObject(V5_BLOB_PATHNAME, "INVALID_DRAFT");
    return object === null ? null : stripEtag(object);
  }

  async compareAndSwapDraft(command: {
    expectedBaseSha256: string;
    nextBytes: Uint8Array;
    nextSha256: string;
  }): Promise<CompareAndSwapResult> {
    if (await sha256Hex(command.nextBytes) !== command.nextSha256) {
      throw new KitchenSotDocumentStoreError("WRITE_FAILED");
    }

    const current = await this.readObject(V5_BLOB_PATHNAME, "INVALID_DRAFT");
    const currentSha256 = current?.sha256 ?? this.frozenSourceSha256;
    if (currentSha256 !== command.expectedBaseSha256) return { kind: "stale" };

    try {
      await this.client.put(
        V5_BLOB_PATHNAME,
        command.nextBytes,
        current === null
          ? {
              access: "private",
              addRandomSuffix: false,
              allowOverwrite: false,
            }
          : {
              access: "private",
              addRandomSuffix: false,
              allowOverwrite: true,
              ifMatch: current.etag,
            },
      );
    } catch (error) {
      if (this.client.isConflict(error)) return { kind: "stale" };
      throw new KitchenSotDocumentStoreError("WRITE_FAILED");
    }

    const persisted = await this.readObject(V5_BLOB_PATHNAME, "WRITE_FAILED");
    if (
      persisted === null ||
      persisted.sha256 !== command.nextSha256 ||
      !equalBytes(persisted.bytes, command.nextBytes)
    ) {
      throw new KitchenSotDocumentStoreError("WRITE_FAILED");
    }
    return { kind: "saved", stored: stripEtag(persisted) };
  }

  private async readObject(
    pathname: string,
    errorCode: "SOURCE_CHECKSUM_MISMATCH" | "INVALID_DRAFT" | "WRITE_FAILED",
  ): Promise<VerifiedBlobArtifact | null> {
    let object: PrivateBlobObject | null;
    try {
      object = await this.client.get(pathname, { access: "private", useCache: false });
    } catch {
      throw new KitchenSotDocumentStoreError(errorCode);
    }
    if (object === null) return null;
    if (object.etag.length === 0) throw new KitchenSotDocumentStoreError(errorCode);
    return {
      bytes: new Uint8Array(object.bytes),
      sha256: await sha256Hex(object.bytes),
      etag: object.etag,
    };
  }
}

function stripEtag(artifact: VerifiedBlobArtifact): StoredKitchenSotArtifact {
  return { bytes: new Uint8Array(artifact.bytes), sha256: artifact.sha256 };
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && left.every((byte, index) => byte === right[index]);
}
