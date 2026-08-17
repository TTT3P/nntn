import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  ARTIFACT_DEFINITIONS,
  artifactSetSha256,
  createDirectoryArtifactStore,
  exportCookbookArtifacts,
  importCookbookArtifacts,
  sha256,
} from "./cookbook-artifact-tools.mjs";
import { parseExportArguments, runExportCli } from "./export-cookbook-artifacts.mjs";
import { parseImportArguments, runImportCli } from "./import-cookbook-artifacts.mjs";

const encoder = new TextEncoder();

function canonical(value) {
  return encoder.encode(`${JSON.stringify(value, null, 2)}\n`);
}

function fixtureBytes(label) {
  return {
    "frozen-v4": canonical({ schemaVersion: "4.0.0", label }),
    "accepted-v5": canonical({ schemaVersion: "5.0.0", label }),
    "current-v6": canonical({
      schemaVersion: "6.0.0",
      generatedAt: "2026-08-17T00:00:00.000Z",
      derivedFrom: {
        v5Path: "Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json",
        v5Sha256: "1".repeat(64),
        catalogSha256: "2".repeat(64),
      },
      recipes: [{ recipeId: `RCP-${label}` }],
    }),
    "ingredient-master": canonical({
      schemaVersion: "1.0.0",
      generatedAt: "2026-08-17T00:00:00.000Z",
      ingredients: [{ ingredientId: `ING-${label}` }],
      specifications: [],
      legacySourceRecords: [],
      aliases: [],
      redirects: [],
      mappings: [],
      unitConversions: [],
      usableYields: [],
      costObservations: [],
      reconciliationDecisions: [],
      recipeLineLinks: [],
    }),
    "recipe-revisions": canonical({
      schemaVersion: "1.0.0",
      generatedAt: "2026-08-17T00:00:00.000Z",
      records: [{ revisionId: `REV-${label}` }],
    }),
  };
}

async function writeSources(root, bytesById, shaOverrides = {}) {
  await mkdir(root, { recursive: true });
  const sources = [];
  for (const definition of ARTIFACT_DEFINITIONS) {
    const path = join(root, `${definition.id}.json`);
    const bytes = bytesById[definition.id];
    await writeFile(path, bytes);
    sources.push({
      id: definition.id,
      path,
      expectedSha256: shaOverrides[definition.id] ?? sha256(bytes),
    });
  }
  return sources;
}

function importArguments({ targetEnvironment = "staging", storeRoot, receiptOutput, mode, sources, restoreConfirmation }) {
  const argumentsList = [
    "--target-environment", targetEnvironment,
    "--store-root", storeRoot,
    "--receipt-output", receiptOutput,
    "--mode", mode,
  ];
  if (restoreConfirmation !== undefined) {
    argumentsList.push("--restore-confirmation", restoreConfirmation);
  }
  for (const source of sources) {
    argumentsList.push(`--${source.id}-path`, source.path, `--${source.id}-sha256`, source.expectedSha256);
  }
  return argumentsList;
}

class MemoryArtifactStore {
  constructor(initial = {}, staleOnId = null) {
    this.values = new Map(Object.entries(initial).map(([id, bytes]) => [id, new Uint8Array(bytes)]));
    this.staleOnId = staleOnId;
    this.writeCount = 0;
  }

  async read(id) {
    const bytes = this.values.get(id);
    return bytes === undefined ? null : { bytes: new Uint8Array(bytes), revision: sha256(bytes) };
  }

  async compareAndSwap(id, command) {
    const current = await this.read(id);
    if (this.staleOnId === id) {
      this.staleOnId = null;
      this.values.set(id, canonical({ schemaVersion: "1.0.0", records: [{ revisionId: "CONCURRENT" }] }));
      return { kind: "stale" };
    }
    if ((current?.revision ?? null) !== command.expectedRevision) return { kind: "stale" };
    this.writeCount += 1;
    this.values.set(id, new Uint8Array(command.nextBytes));
    return { kind: "saved", stored: await this.read(id) };
  }

  async deleteIfRevision(id, expectedRevision) {
    const current = await this.read(id);
    if (current?.revision !== expectedRevision) return { kind: "stale" };
    this.values.delete(id);
    return { kind: "deleted" };
  }
}

test("wrong SHA aborts the complete import before the first write", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-artifact-sha-"));
  try {
    const sources = await writeSources(root, fixtureBytes("A"), { "ingredient-master": "0".repeat(64) });
    const store = new MemoryArtifactStore();

    await assert.rejects(
      importCookbookArtifacts({ targetEnvironment: "staging", mode: "seed", sources, store }),
      /SOURCE_SHA_MISMATCH:ingredient-master/u,
    );
    assert.equal(store.writeCount, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("seed is idempotent but refuses to overwrite either frozen baselines or current documents", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-artifact-seed-"));
  try {
    const a = fixtureBytes("A");
    const b = fixtureBytes("B");
    const sourcesA = await writeSources(join(root, "a"), a);
    const store = new MemoryArtifactStore();

    const first = await importCookbookArtifacts({ targetEnvironment: "staging", mode: "seed", sources: sourcesA, store });
    const second = await importCookbookArtifacts({ targetEnvironment: "staging", mode: "seed", sources: sourcesA, store });
    assert.equal(first.actions.filter((action) => action.action === "created").length, 5);
    assert.equal(second.actions.filter((action) => action.action === "unchanged").length, 5);

    const frozenB = await writeSources(join(root, "frozen-b"), { ...a, "frozen-v4": b["frozen-v4"] });
    await assert.rejects(
      importCookbookArtifacts({ targetEnvironment: "staging", mode: "seed", sources: frozenB, store }),
      /FROZEN_BASELINE_EXISTS:frozen-v4/u,
    );

    const currentB = await writeSources(join(root, "current-b"), { ...a, "current-v6": b["current-v6"] });
    await assert.rejects(
      importCookbookArtifacts({ targetEnvironment: "staging", mode: "seed", sources: currentB, store }),
      /CURRENT_DOCUMENT_EXISTS:current-v6/u,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("exports all artifacts byte-for-byte with a receipt", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-artifact-export-"));
  try {
    const bytes = fixtureBytes("A");
    const store = new MemoryArtifactStore(bytes);
    const outputRoot = join(root, "export");
    const receipt = await exportCookbookArtifacts({
      targetEnvironment: "staging",
      outputRoot,
      store,
    });

    assert.equal(receipt.artifacts.length, 5);
    for (const definition of ARTIFACT_DEFINITIONS) {
      const exported = await readFile(join(outputRoot, definition.exportName));
      assert.deepEqual(exported, Buffer.from(bytes[definition.id]));
      assert.equal(receipt.artifacts.find((artifact) => artifact.id === definition.id)?.sha256, sha256(exported));
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("authorized restore returns the selected set SHA and exact bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-artifact-restore-"));
  try {
    const a = fixtureBytes("A");
    const b = fixtureBytes("B");
    const sourcesA = await writeSources(root, a);
    const store = new MemoryArtifactStore({
      "frozen-v4": a["frozen-v4"],
      "accepted-v5": a["accepted-v5"],
      "current-v6": b["current-v6"],
      "ingredient-master": b["ingredient-master"],
      "recipe-revisions": b["recipe-revisions"],
    });
    const setSha256 = artifactSetSha256(sourcesA.map((source) => ({ id: source.id, sha256: source.expectedSha256 })));
    const receipt = await importCookbookArtifacts({
      targetEnvironment: "staging",
      mode: "restore",
      restoreConfirmation: `RESTORE:staging:${setSha256}`,
      sources: sourcesA,
      store,
    });

    assert.equal(receipt.setSha256, setSha256);
    assert.equal(receipt.actions.filter((action) => action.action === "restored").length, 3);
    for (const definition of ARTIFACT_DEFINITIONS.filter((item) => item.role === "current")) {
      assert.deepEqual((await store.read(definition.id))?.bytes, a[definition.id]);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("stale restore is rejected and compensates prior writes", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-artifact-stale-"));
  try {
    const a = fixtureBytes("A");
    const b = fixtureBytes("B");
    const sourcesA = await writeSources(root, a);
    const store = new MemoryArtifactStore({
      "frozen-v4": a["frozen-v4"],
      "accepted-v5": a["accepted-v5"],
      "current-v6": b["current-v6"],
      "ingredient-master": b["ingredient-master"],
      "recipe-revisions": b["recipe-revisions"],
    }, "ingredient-master");
    const setSha256 = artifactSetSha256(sourcesA.map((source) => ({ id: source.id, sha256: source.expectedSha256 })));

    await assert.rejects(
      importCookbookArtifacts({
        targetEnvironment: "staging",
        mode: "restore",
        restoreConfirmation: `RESTORE:staging:${setSha256}`,
        sources: sourcesA,
        store,
      }),
      /STALE_RESTORE:ingredient-master/u,
    );
    assert.deepEqual((await store.read("current-v6"))?.bytes, b["current-v6"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("production target requires an exact typed confirmation", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-artifact-production-"));
  try {
    const sources = await writeSources(root, fixtureBytes("A"));
    const store = await createDirectoryArtifactStore(join(root, "store"));
    await assert.rejects(
      importCookbookArtifacts({ targetEnvironment: "production", mode: "seed", sources, store }),
      /PRODUCTION_CONFIRMATION_REQUIRED/u,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("CLI parsers require explicit roots, receipts, and every artifact path and SHA", () => {
  assert.throws(() => parseImportArguments([
    "--target-environment", "staging",
    "--store-root", "/isolated/store",
    "--receipt-output", "/isolated/receipt.json",
    "--mode", "seed",
  ]), /MISSING_ARGUMENT:frozen-v4-path/u);
  assert.throws(() => parseExportArguments([
    "--target-environment", "staging",
    "--store-root", "/isolated/store",
    "--output-root", "/isolated/export",
  ]), /MISSING_ARGUMENT:receipt-output/u);
});

test("CLI seed, export, changed-current restore, and rollback restore preserve the selected exact set", async () => {
  const root = await mkdtemp(join(tmpdir(), "cookbook-artifact-cli-"));
  try {
    const a = fixtureBytes("A");
    const b = {
      ...a,
      "current-v6": fixtureBytes("B")["current-v6"],
      "ingredient-master": fixtureBytes("B")["ingredient-master"],
      "recipe-revisions": fixtureBytes("B")["recipe-revisions"],
    };
    const sourcesA = await writeSources(join(root, "source-a"), a);
    const sourcesB = await writeSources(join(root, "source-b"), b);
    const storeRoot = join(root, "store");
    const setA = artifactSetSha256(sourcesA.map(({ id, expectedSha256 }) => ({ id, sha256: expectedSha256 })));
    const setB = artifactSetSha256(sourcesB.map(({ id, expectedSha256 }) => ({ id, sha256: expectedSha256 })));

    await runImportCli(importArguments({
      storeRoot,
      receiptOutput: join(root, "seed-a.json"),
      mode: "seed",
      sources: sourcesA,
    }));
    await runImportCli(importArguments({
      storeRoot,
      receiptOutput: join(root, "restore-b.json"),
      mode: "restore",
      restoreConfirmation: `RESTORE:staging:${setB}`,
      sources: sourcesB,
    }));
    const rollback = await runImportCli(importArguments({
      storeRoot,
      receiptOutput: join(root, "restore-a.json"),
      mode: "restore",
      restoreConfirmation: `RESTORE:staging:${setA}`,
      sources: sourcesA,
    }));
    const exported = await runExportCli([
      "--target-environment", "staging",
      "--store-root", storeRoot,
      "--output-root", join(root, "export-a"),
      "--receipt-output", join(root, "export-a.json"),
    ]);

    assert.equal(rollback.setSha256, setA);
    assert.equal(exported.setSha256, setA);
    assert.notEqual(setA, setB);
    for (const definition of ARTIFACT_DEFINITIONS) {
      assert.deepEqual(
        await readFile(join(root, "export-a", definition.exportName)),
        Buffer.from(a[definition.id]),
      );
    }
    assert.equal(JSON.parse(await readFile(join(root, "export-a.json"), "utf8")).setSha256, setA);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
