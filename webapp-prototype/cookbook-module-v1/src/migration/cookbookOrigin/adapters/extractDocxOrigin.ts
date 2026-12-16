import type { ExtractedOriginBlock, OriginArtifact, OriginArtifactExtraction } from "../types.ts";
import { extractedBlock, verifyArtifactBytes } from "./artifactIntegrity.ts";

const LOCAL_FILE_HEADER = 0x04034b50;
const CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;

function dataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const view = dataView(bytes);
  const minimum = Math.max(0, bytes.byteLength - 65_557);
  for (let offset = bytes.byteLength - 22; offset >= minimum; offset -= 1) {
    if (view.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY) return offset;
  }
  throw new Error("INVALID_DOCX_ARCHIVE");
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readZipEntry(archive: Uint8Array, wantedName: string): Promise<Uint8Array> {
  const view = dataView(archive);
  const endOffset = findEndOfCentralDirectory(archive);
  const entryCount = view.getUint16(endOffset + 10, true);
  let offset = view.getUint32(endOffset + 16, true);
  const decoder = new TextDecoder("utf-8", { fatal: true });

  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(offset, true) !== CENTRAL_DIRECTORY_HEADER) {
      throw new Error("INVALID_DOCX_ARCHIVE");
    }
    const compression = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const fileNameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(archive.subarray(offset + 46, offset + 46 + fileNameLength));

    if (name === wantedName) {
      if (view.getUint32(localOffset, true) !== LOCAL_FILE_HEADER) {
        throw new Error("INVALID_DOCX_ARCHIVE");
      }
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = archive.subarray(dataOffset, dataOffset + compressedSize);
      const result = compression === 0
        ? compressed.slice()
        : compression === 8
          ? await inflateRaw(compressed)
          : (() => { throw new Error("UNSUPPORTED_DOCX_COMPRESSION"); })();
      if (result.byteLength !== uncompressedSize) throw new Error("INVALID_DOCX_ARCHIVE");
      return result;
    }
    offset += 46 + fileNameLength + extraLength + commentLength;
  }
  throw new Error("DOCX_DOCUMENT_XML_MISSING");
}

function decodeXmlText(text: string): string {
  return text.replace(/&(?:#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/gu, (entity) => {
    if (entity === "&amp;") return "&";
    if (entity === "&lt;") return "<";
    if (entity === "&gt;") return ">";
    if (entity === "&quot;") return '"';
    if (entity === "&apos;") return "'";
    const numeric = entity.startsWith("&#x")
      ? Number.parseInt(entity.slice(3, -1), 16)
      : Number.parseInt(entity.slice(2, -1), 10);
    return String.fromCodePoint(numeric);
  });
}

function paragraphText(xml: string): string {
  const chunks: string[] = [];
  const tokenPattern = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:(?:br|cr)\b[^>]*\/>/gu;
  for (const match of xml.matchAll(tokenPattern)) {
    if (match[1] !== undefined) chunks.push(decodeXmlText(match[1]));
    else if (match[0].startsWith("<w:tab")) chunks.push("\t");
    else chunks.push("\n");
  }
  return chunks.join("");
}

function extractDocumentBlocks(artifact: OriginArtifact, xml: string): ExtractedOriginBlock[] {
  const body = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/u.exec(xml)?.[1];
  if (body === undefined) throw new Error("INVALID_DOCX_DOCUMENT_XML");

  const blocks: ExtractedOriginBlock[] = [];
  let paragraphNumber = 0;
  let tableNumber = 0;
  const topLevelPattern = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/gu;
  for (const match of body.matchAll(topLevelPattern)) {
    const node = match[0];
    if (node.startsWith("<w:p")) {
      paragraphNumber += 1;
      const rawText = paragraphText(node);
      if (rawText.trim().length > 0) {
        blocks.push(extractedBlock(artifact, `paragraph:${paragraphNumber}`, rawText));
      }
      continue;
    }

    tableNumber += 1;
    let rowNumber = 0;
    for (const rowMatch of node.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/gu)) {
      rowNumber += 1;
      let cellNumber = 0;
      for (const cellMatch of rowMatch[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/gu)) {
        cellNumber += 1;
        const paragraphs = [...cellMatch[0].matchAll(/<w:p\b[\s\S]*?<\/w:p>/gu)]
          .map((paragraph) => paragraphText(paragraph[0]));
        const rawText = paragraphs.join("\n");
        if (rawText.trim().length > 0) {
          blocks.push(extractedBlock(
            artifact,
            `table:${tableNumber}/row:${rowNumber}/cell:${cellNumber}`,
            rawText,
          ));
        }
      }
    }
  }
  return blocks;
}

export async function extractDocxOrigin({
  artifact,
  bytes,
}: {
  artifact: OriginArtifact;
  bytes: Uint8Array;
}): Promise<OriginArtifactExtraction> {
  await verifyArtifactBytes(artifact, bytes);
  const documentXml = new TextDecoder("utf-8", { fatal: true })
    .decode(await readZipEntry(bytes, "word/document.xml"));
  const blocks = extractDocumentBlocks(artifact, documentXml);
  return blocks.length === 0
    ? { sourceId: artifact.sourceId, status: "needs_transcription", reason: "DOCX_HAS_NO_TEXT", blocks: [] }
    : { sourceId: artifact.sourceId, status: "extracted", blocks };
}
