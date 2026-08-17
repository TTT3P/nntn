import { sha256Hex } from "../domain/sot/kitchenSotSerialization.ts";
import type { PrivateBlobClient } from "./VercelBlobKitchenSotDocumentStore.ts";

export const CURRENT_COOKBOOK_V6_BLOB_PATHNAME = "cookbook/current/v6.json";
export const CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME = "cookbook/current/ingredient-master.json";
export const CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME = "cookbook/current/recipe-revisions.json";

export type ManagedCurrentBlobPathname =
  | typeof CURRENT_COOKBOOK_V6_BLOB_PATHNAME
  | typeof CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME
  | typeof CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME;

export interface ManagedCurrentArtifact {
  bytes: Uint8Array;
  revision: string;
}

export type ManagedCurrentCompareAndSwapResult =
  | { kind: "saved"; stored: ManagedCurrentArtifact }
  | { kind: "stale" };

export interface ManagedCurrentDocumentStore {
  read(): Promise<ManagedCurrentArtifact | null>;
  compareAndSwap(command: {
    expectedRevision: string | null;
    nextBytes: Uint8Array;
    nextRevision: string;
  }): Promise<ManagedCurrentCompareAndSwapResult>;
}

export class ManagedCurrentDocumentStoreError extends Error {
  readonly code = "WRITE_FAILED";

  constructor(options?: ErrorOptions) {
    super("WRITE_FAILED", options);
    this.name = "ManagedCurrentDocumentStoreError";
  }
}

interface BlobArtifact extends ManagedCurrentArtifact {
  etag: string;
}

export class VercelBlobCurrentDocumentStore implements ManagedCurrentDocumentStore {
  private readonly client: PrivateBlobClient;
  private readonly pathname: ManagedCurrentBlobPathname;

  constructor(client: PrivateBlobClient, pathname: ManagedCurrentBlobPathname) {
    this.client = client;
    this.pathname = pathname;
  }

  async read(): Promise<ManagedCurrentArtifact | null> {
    const artifact = await this.readBlob();
    return artifact === null ? null : stripEtag(artifact);
  }

  async compareAndSwap(command: {
    expectedRevision: string | null;
    nextBytes: Uint8Array;
    nextRevision: string;
  }): Promise<ManagedCurrentCompareAndSwapResult> {
    if (
      !/^[a-f0-9]{64}$/u.test(command.nextRevision) ||
      await sha256Hex(command.nextBytes) !== command.nextRevision
    ) throw new ManagedCurrentDocumentStoreError();

    const current = await this.readBlob();
    if ((current?.revision ?? null) !== command.expectedRevision) return { kind: "stale" };
    try {
      await this.client.put(
        this.pathname,
        command.nextBytes,
        current === null
          ? { access: "private", addRandomSuffix: false, allowOverwrite: false }
          : {
              access: "private",
              addRandomSuffix: false,
              allowOverwrite: true,
              ifMatch: current.etag,
            },
      );
    } catch (error) {
      if (this.client.isConflict(error)) return { kind: "stale" };
      throw new ManagedCurrentDocumentStoreError({ cause: error });
    }

    const persisted = await this.readBlob();
    if (
      persisted === null ||
      persisted.revision !== command.nextRevision ||
      !equalBytes(persisted.bytes, command.nextBytes)
    ) throw new ManagedCurrentDocumentStoreError();
    return { kind: "saved", stored: stripEtag(persisted) };
  }

  private async readBlob(): Promise<BlobArtifact | null> {
    let object;
    try {
      object = await this.client.get(this.pathname, { access: "private", useCache: false });
    } catch (error) {
      throw new ManagedCurrentDocumentStoreError({ cause: error });
    }
    if (object === null) return null;
    if (object.etag.length === 0) throw new ManagedCurrentDocumentStoreError();
    return {
      bytes: new Uint8Array(object.bytes),
      revision: await sha256Hex(object.bytes),
      etag: object.etag,
    };
  }
}

function stripEtag(artifact: BlobArtifact): ManagedCurrentArtifact {
  return { bytes: new Uint8Array(artifact.bytes), revision: artifact.revision };
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && left.every((byte, index) => byte === right[index]);
}
