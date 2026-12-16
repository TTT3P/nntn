import type { ExtractedOriginBlock, OriginArtifact } from "../types.ts";

async function sha256(bytes: Uint8Array): Promise<string> {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyArtifactBytes(artifact: OriginArtifact, bytes: Uint8Array): Promise<void> {
  if (bytes.byteLength !== artifact.byteLength || await sha256(bytes) !== artifact.sha256) {
    throw new Error("SOURCE_ARTIFACT_MISMATCH");
  }
}

export function extractedBlock(
  artifact: OriginArtifact,
  sourceLocator: string,
  rawText: string,
): ExtractedOriginBlock {
  return {
    evidenceId: `${artifact.sourceId}:${sourceLocator}`,
    evidenceKind: "extracted_block",
    sourceId: artifact.sourceId,
    sourceLocator,
    rawText,
    exactTranscription: null,
    authorityRank: artifact.authorityRank,
    reviewState: "unreviewed",
  };
}
