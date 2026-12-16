import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { rehearseOwnerV6Candidate } from "./rehearse-owner-v6-candidate.mjs";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const canonicalBytes = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

test("imports, exports, and rolls back canonical V6 bytes in an isolated temporary store", async () => {
  const baseDocument = { schemaVersion: "6.0.0", recipes: [{ recipeId: "RCP-001" }] };
  const baseDocumentBytes = canonicalBytes(baseDocument);
  const baseSha256 = sha256(baseDocumentBytes);
  const baseBytes = canonicalBytes({
    beforeSha256: baseSha256,
    afterSha256: baseSha256,
    v6BytesChanged: false,
    proposedDocument: baseDocument,
  });
  const candidateBytes = canonicalBytes({
    schemaVersion: "6.0.0",
    recipes: [{ recipeId: "RCP-001", name: "สูตรปัจจุบัน" }],
  });

  const receipt = await rehearseOwnerV6Candidate({ baseBytes, candidateBytes });

  assert.equal(receipt.import.beforeSha256, baseSha256);
  assert.equal(receipt.import.candidateSha256, sha256(candidateBytes));
  assert.equal(receipt.import.exportedSha256, sha256(candidateBytes));
  assert.equal(receipt.import.byteIdentical, true);
  assert.equal(receipt.rollback.restoredSha256, baseSha256);
  assert.equal(receipt.rollback.matchesBase, true);
  assert.equal(receipt.safety.temporaryStoreRemoved, true);
});

test("rejects non-canonical candidate bytes before touching the isolated store", async () => {
  const baseDocument = { schemaVersion: "6.0.0", recipes: [] };
  const baseSha256 = sha256(canonicalBytes(baseDocument));
  const baseBytes = canonicalBytes({
    beforeSha256: baseSha256,
    afterSha256: baseSha256,
    v6BytesChanged: false,
    proposedDocument: baseDocument,
  });
  const candidateBytes = Buffer.from('{"schemaVersion":"6.0.0","recipes":[]}');

  await assert.rejects(
    rehearseOwnerV6Candidate({ baseBytes, candidateBytes }),
    /NON_CANONICAL_V6_CANDIDATE/u,
  );
});
