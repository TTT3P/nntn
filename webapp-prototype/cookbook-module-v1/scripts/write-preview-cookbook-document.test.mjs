import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { writePreviewCookbookDocument } from "./write-preview-cookbook-document.mjs";

function candidate() {
  return Buffer.from(JSON.stringify({
    schemaVersion: "6.0.0",
    recipes: [{ recipeId: "RCP-001" }],
  }));
}

test("writes a preview wrapper only when the candidate matches the locked SHA", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-preview-document-"));
  try {
    const input = join(root, "candidate.json");
    const output = join(root, "dist", "current-v6.json");
    const bytes = candidate();
    const expectedSha256 = createHash("sha256").update(bytes).digest("hex");
    await writeFile(input, bytes);

    const result = await writePreviewCookbookDocument({ input, output, expectedSha256 });
    const wrapper = JSON.parse(await readFile(output, "utf8"));

    assert.deepEqual(result, { baseSha256: expectedSha256, recipes: 1 });
    assert.equal(wrapper.base_sha256, expectedSha256);
    assert.deepEqual(wrapper.document, JSON.parse(bytes.toString("utf8")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects a changed candidate before writing the preview wrapper", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-preview-sha-"));
  try {
    const input = join(root, "candidate.json");
    const output = join(root, "current-v6.json");
    await writeFile(input, candidate());

    await assert.rejects(
      writePreviewCookbookDocument({ input, output, expectedSha256: "0".repeat(64) }),
      /PREVIEW_SOURCE_SHA_MISMATCH/u,
    );
    await assert.rejects(readFile(output), /ENOENT/u);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
