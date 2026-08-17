import assert from "node:assert/strict";
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createHash } from "node:crypto";
import { captureScanOcrCandidates } from "./ocr-cookbook-scans.mjs";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("captures deterministic page-level OCR candidates without assigning a recipe", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "cookbook-ocr-test-"));
  try {
    const root = join(workspace, "root");
    const tessdata = join(workspace, "tessdata");
    await mkdir(join(root, "scan"), { recursive: true });
    await mkdir(tessdata, { recursive: true });
    const pdfBytes = Buffer.from("immutable-pdf");
    await writeFile(join(root, "scan", "สูตร.pdf"), pdfBytes);
    await writeFile(join(tessdata, "tha.traineddata"), "thai-model");
    await writeFile(join(tessdata, "eng.traineddata"), "english-model");

    const pdftoppm = join(workspace, "pdftoppm");
    await writeFile(pdftoppm, `#!/bin/sh
for last; do :; done
printf page-one > "${"$last"}-1.png"
printf page-two > "${"$last"}-2.png"
`);
    await chmod(pdftoppm, 0o755);
    const tesseract = join(workspace, "tesseract");
    await writeFile(tesseract, `#!/bin/sh
if [ "$1" = "--version" ]; then printf 'tesseract 5.test\\n'; exit 0; fi
case "$1" in
  *-1.png) printf 'หน้า หนึ่ง\\n' ;;
  *-2.png) printf 'หน้า สอง\\n' ;;
esac
`);
    await chmod(tesseract, 0o755);

    const input = {
      root,
      manifest: {
        entries: [{
          sourceId: "scan-1",
          relativePath: "scan/สูตร.pdf",
          sourceClass: "kitchen_scan",
          authorityRank: 2,
          sha256: sha256(pdfBytes),
        }],
      },
      structuredOrigin: {
        needsTranscription: [{ sourceId: "scan-1", relativePath: "scan/สูตร.pdf" }],
      },
      pdftoppmPath: pdftoppm,
      tesseractPath: tesseract,
      tessdataPath: tessdata,
    };
    const first = await captureScanOcrCandidates(input);
    const second = await captureScanOcrCandidates(input);

    assert.equal(JSON.stringify(first), JSON.stringify(second));
    assert.deepEqual(first.summary, { sources: 1, pages: 2, nonEmptyPages: 2 });
    assert.equal(first.policy.automaticApproval, "forbidden");
    assert.equal(first.sources[0].recipeCode, undefined);
    assert.deepEqual(first.sources[0].pages.map(({ pageNumber, rawOcrText, reviewState }) => ({
      pageNumber,
      rawOcrText,
      reviewState,
    })), [
      { pageNumber: 1, rawOcrText: "หน้า หนึ่ง", reviewState: "needs_review" },
      { pageNumber: 2, rawOcrText: "หน้า สอง", reviewState: "needs_review" },
    ]);
    assert.equal((await readFile(join(root, "scan", "สูตร.pdf"))).equals(pdfBytes), true);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test("fails closed when the scan bytes do not match the manifest", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "cookbook-ocr-hash-test-"));
  try {
    await mkdir(join(workspace, "scan"));
    await writeFile(join(workspace, "scan", "a.pdf"), "changed");
    await assert.rejects(() => captureScanOcrCandidates({
      root: workspace,
      manifest: { entries: [{
        sourceId: "scan-1",
        relativePath: "scan/a.pdf",
        sourceClass: "kitchen_scan",
        authorityRank: 2,
        sha256: "0".repeat(64),
      }] },
      structuredOrigin: { needsTranscription: [{ sourceId: "scan-1" }] },
      pdftoppmPath: "/missing",
      tesseractPath: "/missing",
      tessdataPath: "/missing",
    }), /SCAN_SOURCE_HASH_MISMATCH:scan-1/);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});
