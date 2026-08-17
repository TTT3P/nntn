import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseOwnerRecipeDecisionSet } from "../src/migration/cookbookOrigin/ownerRecipeDecisionSet.ts";
import { compileConfirmedOwnerDecisionRequests } from "../src/migration/cookbookOrigin/compileOwnerDecisionV6Requests.ts";
import { buildV6MigrationProposal } from "../src/migration/cookbookOrigin/buildV6MigrationProposal.ts";

function parseArgs(argv) {
  const options = {};
  const allowed = new Set(["--base-dry-run", "--owner-decisions", "--output"]);
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) {
      throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    }
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["base-dry-run", "owner-decisions", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const [baseBytes, decisionBytes] = await Promise.all([
    readFile(options["base-dry-run"]),
    readFile(options["owner-decisions"]),
  ]);
  const base = JSON.parse(baseBytes.toString("utf8"));
  if (base.beforeSha256 !== base.afterSha256 || base.v6BytesChanged !== false ||
    typeof base.proposedDocument !== "object" || base.proposedDocument === null) {
    throw new Error("CLEAN_V6_DRY_RUN_BASE_REQUIRED");
  }
  const decisionSet = parseOwnerRecipeDecisionSet(JSON.parse(decisionBytes.toString("utf8")));
  const requests = compileConfirmedOwnerDecisionRequests({ document: base.proposedDocument, decisionSet });
  const compiledRecipeIds = [...new Set(requests.flatMap(({ edit }) =>
    edit !== null && "recipeId" in edit ? [edit.recipeId] : []))].sort();
  const compiledDecisionIds = [...new Set(requests.map(({ decisionId }) => decisionId).filter(Boolean))].sort();
  const policyDecisionIds = decisionSet.decisions
    .filter(({ kind }) => kind === "policy")
    .map(({ decisionId }) => decisionId)
    .sort();
  const deferredDecisionIds = decisionSet.decisions
    .filter(({ kind, selectedValue }) => kind === "relationship" &&
      typeof selectedValue.integrationState === "string" &&
      selectedValue.integrationState.startsWith("deferred_") &&
      Array.isArray(selectedValue.deferredRecipeIds))
    .map(({ decisionId }) => decisionId)
    .sort();
  const coveredDecisionIds = new Set([
    ...compiledDecisionIds,
    ...policyDecisionIds,
    ...deferredDecisionIds,
  ]);
  const unmappedDecisionIds = decisionSet.decisions
    .map(({ decisionId }) => decisionId)
    .filter((decisionId) => !coveredDecisionIds.has(decisionId));
  if (unmappedDecisionIds.length > 0) {
    throw new Error(`UNMAPPED_OWNER_DECISIONS:${unmappedDecisionIds.join(",")}`);
  }
  const proposal = await buildV6MigrationProposal({ document: base.proposedDocument, requests });
  const output = {
    ...proposal,
    writeOperation: "none",
    v6SourceBytesChanged: false,
    inputHashes: {
      baseArtifactSha256: sha256(baseBytes),
      ownerDecisionSha256: sha256(decisionBytes),
    },
    scope: {
      compiledRecipeIds,
      compiledDecisionIds,
      policyDecisionIds,
      deferredDecisionIds,
      unmappedDecisionIds,
      databaseWrite: false,
      publication: false,
      deployment: false,
    },
  };
  const outputBytes = Buffer.from(`${JSON.stringify(output, null, 2)}\n`);
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, outputBytes);
  process.stdout.write(`${JSON.stringify({
    applied: proposal.appliedChanges.length,
    unresolved: proposal.unresolved.length,
    beforeSha256: proposal.beforeSha256,
    afterSha256: proposal.afterSha256,
    outputSha256: sha256(outputBytes),
    v6SourceBytesChanged: false,
  })}\n${options.output}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
