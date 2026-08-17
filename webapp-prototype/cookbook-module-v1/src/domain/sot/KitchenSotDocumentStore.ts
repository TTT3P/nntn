export interface StoredKitchenSotArtifact {
  bytes: Uint8Array;
  sha256: string;
}

export type CompareAndSwapResult =
  | { kind: "saved"; stored: StoredKitchenSotArtifact }
  | { kind: "stale" };

export type KitchenSotDocumentStoreErrorCode =
  | "SOURCE_CHECKSUM_MISMATCH"
  | "INVALID_DRAFT"
  | "WRITE_FAILED";

export class KitchenSotDocumentStoreError extends Error {
  readonly code: KitchenSotDocumentStoreErrorCode;

  constructor(code: KitchenSotDocumentStoreErrorCode) {
    super(code);
    this.name = "KitchenSotDocumentStoreError";
    this.code = code;
  }
}

export interface KitchenSotDocumentStore {
  readFrozenSource(): Promise<StoredKitchenSotArtifact>;
  readCurrentDraft(): Promise<StoredKitchenSotArtifact | null>;
  compareAndSwapDraft(command: {
    expectedBaseSha256: string;
    nextBytes: Uint8Array;
    nextSha256: string;
  }): Promise<CompareAndSwapResult>;
}
