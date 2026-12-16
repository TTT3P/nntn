import { createHash } from "node:crypto";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function canonicalBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

export async function rehearseOwnerV6Candidate({ baseBytes, candidateBytes }) {
  const base = JSON.parse(baseBytes.toString("utf8"));
  if (base.beforeSha256 !== base.afterSha256 || base.v6BytesChanged !== false ||
    typeof base.proposedDocument !== "object" || base.proposedDocument === null) {
    throw new Error("CLEAN_V6_DRY_RUN_BASE_REQUIRED");
  }
  const canonicalBaseBytes = canonicalBytes(base.proposedDocument);
  if (sha256(canonicalBaseBytes) !== base.beforeSha256) throw new Error("BASE_V6_HASH_MISMATCH");
  const candidateDocument = JSON.parse(candidateBytes.toString("utf8"));
  const canonicalCandidateBytes = canonicalBytes(candidateDocument);
  if (!candidateBytes.equals(canonicalCandidateBytes)) throw new Error("NON_CANONICAL_V6_CANDIDATE");

  const root = await mkdtemp(join(tmpdir(), "nntn-v6-rehearsal-"));
  const currentPath = join(root, "current-v6.json");
  const importPath = join(root, "candidate-v6.importing.json");
  const rollbackPath = join(root, "base-v6.rollback.json");
  try {
    await writeFile(currentPath, canonicalBaseBytes);
    const beforeImportBytes = await readFile(currentPath);
    await writeFile(importPath, candidateBytes, { flag: "wx" });
    await rename(importPath, currentPath);
    const exportedCandidateBytes = await readFile(currentPath);
    if (!exportedCandidateBytes.equals(candidateBytes)) throw new Error("CANDIDATE_EXPORT_BYTES_MISMATCH");

    await writeFile(rollbackPath, beforeImportBytes, { flag: "wx" });
    await rename(rollbackPath, currentPath);
    const afterRollbackBytes = await readFile(currentPath);
    if (!afterRollbackBytes.equals(canonicalBaseBytes)) throw new Error("ROLLBACK_BYTES_MISMATCH");

    return {
      schemaVersion: "cookbook-v6-candidate-rehearsal-v1",
      store: "isolated-temporary-filesystem",
      import: {
        beforeSha256: sha256(beforeImportBytes),
        candidateSha256: sha256(candidateBytes),
        exportedSha256: sha256(exportedCandidateBytes),
        byteIdentical: true,
      },
      rollback: {
        restoredSha256: sha256(afterRollbackBytes),
        matchesBase: true,
      },
      safety: {
        temporaryStoreRemoved: true,
        realV6SourceChanged: false,
        databaseWrite: false,
        publication: false,
        deployment: false,
      },
    };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const allowed = new Set(["--base-dry-run", "--candidate", "--output"]);
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) throw new Error(`INVALID_ARGUMENT:${flag}`);
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["base-dry-run", "candidate", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [baseBytes, candidateBytes] = await Promise.all([
    readFile(options["base-dry-run"]),
    readFile(options.candidate),
  ]);
  const receipt = await rehearseOwnerV6Candidate({ baseBytes, candidateBytes });
  const outputBytes = canonicalBytes(receipt);
  await writeFile(options.output, outputBytes);
  process.stdout.write(`${JSON.stringify({
    candidateSha256: receipt.import.candidateSha256,
    exportedSha256: receipt.import.exportedSha256,
    restoredSha256: receipt.rollback.restoredSha256,
    byteIdentical: receipt.import.byteIdentical,
    rollbackMatchesBase: receipt.rollback.matchesBase,
    outputSha256: sha256(outputBytes),
  })}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
