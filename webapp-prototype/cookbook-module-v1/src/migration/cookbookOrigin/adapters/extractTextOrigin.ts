import type { OriginArtifact, OriginArtifactExtraction } from "../types.ts";
import { extractedBlock, verifyArtifactBytes } from "./artifactIntegrity.ts";

export async function extractTextOrigin({
  artifact,
  bytes,
  pdfText,
}: {
  artifact: OriginArtifact;
  bytes: Uint8Array;
  pdfText?: string;
}): Promise<OriginArtifactExtraction> {
  await verifyArtifactBytes(artifact, bytes);

  if (artifact.mediaType === "text/markdown" || artifact.mediaType === "text/plain") {
    const rawText = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return rawText.trim().length === 0
      ? { sourceId: artifact.sourceId, status: "needs_transcription", reason: "TEXT_SOURCE_IS_EMPTY", blocks: [] }
      : {
        sourceId: artifact.sourceId,
        status: "extracted",
        blocks: [extractedBlock(artifact, "text:1", rawText)],
      };
  }

  if (artifact.mediaType !== "application/pdf") throw new Error("UNSUPPORTED_TEXT_ORIGIN_MEDIA_TYPE");
  const pages = (pdfText ?? "").split("\f");
  const blocks = pages.flatMap((rawText, index) => rawText.trim().length === 0
    ? []
    : [extractedBlock(artifact, `page:${index + 1}`, rawText)]);
  return blocks.length === 0
    ? {
      sourceId: artifact.sourceId,
      status: "needs_transcription",
      reason: "PDF_HAS_NO_RELIABLE_TEXT_LAYER",
      blocks: [],
    }
    : { sourceId: artifact.sourceId, status: "extracted", blocks };
}
