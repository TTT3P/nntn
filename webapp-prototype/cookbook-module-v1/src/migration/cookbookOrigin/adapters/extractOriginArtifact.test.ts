import { describe, expect, test } from "vitest";
import type { OriginArtifact } from "../types.ts";
import { extractDocxOrigin } from "./extractDocxOrigin.ts";
import { extractTextOrigin } from "./extractTextOrigin.ts";

function uint16(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff];
}

function uint32(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
}

function storedZip(fileName: string, content: string): Uint8Array {
  const name = new TextEncoder().encode(fileName);
  const body = new TextEncoder().encode(content);
  const local = new Uint8Array([
    ...uint32(0x04034b50), ...uint16(20), ...uint16(0), ...uint16(0),
    ...uint16(0), ...uint16(0), ...uint32(0), ...uint32(body.length), ...uint32(body.length),
    ...uint16(name.length), ...uint16(0), ...name, ...body,
  ]);
  const central = new Uint8Array([
    ...uint32(0x02014b50), ...uint16(20), ...uint16(20), ...uint16(0), ...uint16(0),
    ...uint16(0), ...uint16(0), ...uint32(0), ...uint32(body.length), ...uint32(body.length),
    ...uint16(name.length), ...uint16(0), ...uint16(0), ...uint16(0), ...uint16(0),
    ...uint32(0), ...uint32(0), ...name,
  ]);
  const end = new Uint8Array([
    ...uint32(0x06054b50), ...uint16(0), ...uint16(0), ...uint16(1), ...uint16(1),
    ...uint32(central.length), ...uint32(local.length), ...uint16(0),
  ]);
  const archive = new Uint8Array(local.length + central.length + end.length);
  archive.set(local, 0);
  archive.set(central, local.length);
  archive.set(end, local.length + central.length);
  return archive;
}

async function artifact(
  bytes: Uint8Array,
  overrides: Partial<OriginArtifact> = {},
): Promise<OriginArtifact> {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const hash = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
  return {
    sourceId: "source-test-001",
    relativePath: "true-originals/_inbox/สูตรจริง.docx",
    mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    byteLength: bytes.byteLength,
    sha256: hash,
    sourceClass: "owner_docx",
    authorityRank: 3,
    ...overrides,
  };
}

describe("origin artifact adapters", () => {
  test("extracts DOCX paragraphs and table cells in document order without rewriting text", async () => {
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<w:document xmlns:w="urn:test"><w:body>',
      '<w:p><w:r><w:t xml:space="preserve">หัวสูตร  </w:t></w:r></w:p>',
      '<w:tbl><w:tr>',
      '<w:tc><w:p><w:r><w:t>น้ำปลา</w:t></w:r></w:p></w:tc>',
      '<w:tc><w:p><w:r><w:t>1 1/2</w:t></w:r></w:p><w:p><w:r><w:t>ช้อนโต๊ะ</w:t></w:r></w:p></w:tc>',
      '</w:tr></w:tbl>',
      '<w:p><w:r><w:t>ผัดจนหอม&amp;พักไว้</w:t></w:r></w:p>',
      '</w:body></w:document>',
    ].join("");
    const bytes = storedZip("word/document.xml", xml);

    const result = await extractDocxOrigin({ artifact: await artifact(bytes), bytes });

    expect(result.status).toBe("extracted");
    if (result.status !== "extracted") return;
    expect(result.blocks.map(({ sourceLocator, rawText }) => ({ sourceLocator, rawText }))).toEqual([
      { sourceLocator: "paragraph:1", rawText: "หัวสูตร  " },
      { sourceLocator: "table:1/row:1/cell:1", rawText: "น้ำปลา" },
      { sourceLocator: "table:1/row:1/cell:2", rawText: "1 1/2\nช้อนโต๊ะ" },
      { sourceLocator: "paragraph:2", rawText: "ผัดจนหอม&พักไว้" },
    ]);
  });

  test("preserves Markdown bytes, Thai fractions and ambiguous unit spelling exactly", async () => {
    const rawText = "สูตรทดลอง\n  น้ำปลา 1/2 ชต.  \n";
    const bytes = new TextEncoder().encode(rawText);
    const result = await extractTextOrigin({
      artifact: await artifact(bytes, { relativePath: "original-scan/ถอดลายมือ.md", mediaType: "text/markdown" }),
      bytes,
    });

    expect(result).toMatchObject({
      status: "extracted",
      blocks: [{ sourceLocator: "text:1", rawText }],
    });
  });

  test("keeps digital PDF page order from its text layer", async () => {
    const bytes = new TextEncoder().encode("%PDF-fixture");
    const result = await extractTextOrigin({
      artifact: await artifact(bytes, { relativePath: "ตำราครัว.pdf", mediaType: "application/pdf", authorityRank: 4 }),
      bytes,
      pdfText: "หน้าแรก\n\fหน้าสอง  \n\f",
    });

    expect(result).toMatchObject({
      status: "extracted",
      blocks: [
        { sourceLocator: "page:1", rawText: "หน้าแรก\n" },
        { sourceLocator: "page:2", rawText: "หน้าสอง  \n" },
      ],
    });
  });

  test("marks a scan-only PDF as needs_transcription instead of empty evidence", async () => {
    const bytes = new TextEncoder().encode("%PDF-scan-fixture");
    const result = await extractTextOrigin({
      artifact: await artifact(bytes, { relativePath: "original-scan/ลายมือ.pdf", mediaType: "application/pdf", sourceClass: "kitchen_scan", authorityRank: 2 }),
      bytes,
      pdfText: "\f\f\f",
    });

    expect(result).toEqual({
      sourceId: "source-test-001",
      status: "needs_transcription",
      reason: "PDF_HAS_NO_RELIABLE_TEXT_LAYER",
      blocks: [],
    });
  });
});
