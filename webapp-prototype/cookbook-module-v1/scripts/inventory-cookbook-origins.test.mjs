import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  inventoryCookbookOrigins,
  parseInventoryArgs,
  serializeOriginManifest,
} from "./inventory-cookbook-origins.mjs";

async function fixture() {
  const sandbox = await mkdtemp(join(tmpdir(), "cookbook-origin-inventory-"));
  const root = join(sandbox, "CookBook");
  const catalogPath = join(sandbox, "recipe-catalog.json");
  await mkdir(join(root, "true-originals", "_inbox"), { recursive: true });
  await mkdir(join(root, "original-scan"), { recursive: true });
  await mkdir(join(root, "sot", "v6-draft"), { recursive: true });
  await writeFile(catalogPath, `${JSON.stringify([{ code: "RCP-001" }])}\n`);
  return { root, catalogPath };
}

test("requires explicit root, catalog and output arguments", () => {
  assert.throws(() => parseInventoryArgs([]), /--root, --catalog and --output are required/u);
  assert.throws(
    () => parseInventoryArgs(["--root", "/vault", "--catalog", "/catalog.json"]),
    /--root, --catalog and --output are required/u,
  );
});

test("orders entries deterministically, binds bytes, and ignores OS/temp files", async () => {
  const { root, catalogPath } = await fixture();
  await writeFile(join(root, "true-originals", "_inbox", "ข.docx"), "owner-b");
  await writeFile(join(root, "true-originals", "_inbox", "ก.docx"), "owner-a");
  await writeFile(join(root, "true-originals", "_inbox", ".DS_Store"), "ignored");
  await writeFile(join(root, "true-originals", "_inbox", "~$draft.docx"), "ignored");

  const first = await inventoryCookbookOrigins({ root, catalogPath });
  const second = await inventoryCookbookOrigins({ root, catalogPath });

  assert.equal(serializeOriginManifest(first), serializeOriginManifest(second));
  assert.deepEqual(
    first.entries.map(({ relativePath }) => relativePath),
    [
      "true-originals/_inbox/ก.docx",
      "true-originals/_inbox/ข.docx",
    ],
  );
  assert.deepEqual(first.entries.map(({ byteLength }) => byteLength), [7, 7]);
  assert.match(first.entries[0].sha256, /^[a-f0-9]{64}$/u);
  assert.notEqual(first.entries[0].sha256, first.entries[1].sha256);
  assert.equal(first.counts.trueOriginCandidates, 2);
});

test("reports duplicate bytes without merging source identities", async () => {
  const { root, catalogPath } = await fixture();
  await writeFile(join(root, "original-scan", "scan-a.pdf"), "same-bytes");
  await writeFile(join(root, "original-scan", "scan-b.pdf"), "same-bytes");

  const manifest = await inventoryCookbookOrigins({ root, catalogPath });

  assert.equal(manifest.entries.length, 2);
  assert.notEqual(manifest.entries[0].sourceId, manifest.entries[1].sourceId);
  assert.deepEqual(manifest.duplicateShaGroups, [{
    sha256: manifest.entries[0].sha256,
    relativePaths: ["original-scan/scan-a.pdf", "original-scan/scan-b.pdf"],
  }]);
});

test("classifies source evidence separately from references and frozen baselines", async () => {
  const { root, catalogPath } = await fixture();
  await writeFile(join(root, "original-scan", "2026-08-02_ลายมือครัว.pdf"), "scan");
  await writeFile(join(root, "original-scan", "2026-08-02_ถอดลายมือ.md"), "transcript");
  await writeFile(join(root, "ตำราครัว.pdf"), "compiled");
  await writeFile(join(root, "REVISION.md"), "ledger");
  await writeFile(join(root, "sot", "v6-draft", "cookbook.json"), "{}\n");

  const manifest = await inventoryCookbookOrigins({ root, catalogPath });

  assert.deepEqual(
    Object.fromEntries(manifest.entries.map(({ relativePath, sourceClass }) => [relativePath, sourceClass])),
    {
      "original-scan/2026-08-02_ถอดลายมือ.md": "handwriting_transcript",
      "original-scan/2026-08-02_ลายมือครัว.pdf": "kitchen_scan",
      "REVISION.md": "revision_ledger",
      "sot/v6-draft/cookbook.json": "derived_baseline",
      "ตำราครัว.pdf": "compiled_reference",
    },
  );
  assert.deepEqual(manifest.counts, {
    totalFiles: 5,
    trueOriginCandidates: 2,
    referenceDocuments: 2,
    frozenBaselines: 1,
  });
});
