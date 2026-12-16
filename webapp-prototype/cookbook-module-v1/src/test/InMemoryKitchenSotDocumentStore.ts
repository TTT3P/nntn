import type {
  CompareAndSwapResult,
  KitchenSotDocumentStore,
  StoredKitchenSotArtifact,
} from "../domain/sot/KitchenSotDocumentStore.ts";

export class InMemoryKitchenSotDocumentStore implements KitchenSotDocumentStore {
  private readonly source: StoredKitchenSotArtifact;
  private draft: StoredKitchenSotArtifact | null = null;

  constructor(source: StoredKitchenSotArtifact) {
    this.source = copyArtifact(source);
  }

  async readFrozenSource(): Promise<StoredKitchenSotArtifact> {
    return copyArtifact(this.source);
  }

  async readCurrentDraft(): Promise<StoredKitchenSotArtifact | null> {
    return this.draft === null ? null : copyArtifact(this.draft);
  }

  async compareAndSwapDraft(command: {
    expectedBaseSha256: string;
    nextBytes: Uint8Array;
    nextSha256: string;
  }): Promise<CompareAndSwapResult> {
    const currentSha256 = this.draft?.sha256 ?? this.source.sha256;
    if (currentSha256 !== command.expectedBaseSha256) return { kind: "stale" };
    this.draft = {
      bytes: new Uint8Array(command.nextBytes),
      sha256: command.nextSha256,
    };
    return { kind: "saved", stored: copyArtifact(this.draft) };
  }
}

function copyArtifact(artifact: StoredKitchenSotArtifact): StoredKitchenSotArtifact {
  return { bytes: new Uint8Array(artifact.bytes), sha256: artifact.sha256 };
}
