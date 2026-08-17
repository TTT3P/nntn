import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { buildSopMigrationAudit } from "./audit-legacy-sop-migration.mjs";

const execFileAsync = promisify(execFile);

function legacyRecipe(overrides = {}) {
  return {
    recipeCode: "RCP-001",
    name: "สูตรเดิม",
    status: "approved",
    version: "v2.0",
    methodText: "ผสมให้เข้ากัน",
    ...overrides,
  };
}

function v6Recipe(overrides = {}) {
  return {
    recipeId: "RCP-001",
    code: "RCP-001",
    name: "สูตรใหม่",
    methodSteps: [],
    ...overrides,
  };
}

test("matches only by exact recipe code and preserves a legacy method candidate", () => {
  const audit = buildSopMigrationAudit({
    legacySnapshot: { recipes: [legacyRecipe()] },
    v6Document: { recipes: [v6Recipe()] },
  });

  assert.equal(audit.summary.matchedRecipes, 1);
  assert.equal(audit.summary.legacyMethodCandidates, 1);
  assert.deepEqual(audit.legacyMethodCandidates, [{
    recipeCode: "RCP-001",
    legacyName: "สูตรเดิม",
    v6Name: "สูตรใหม่",
    legacyStatus: "approved",
    legacyVersion: "v2.0",
    legacyMethodText: "ผสมให้เข้ากัน",
  }]);
});

test("does not guess a match from equal names", () => {
  const audit = buildSopMigrationAudit({
    legacySnapshot: { recipes: [legacyRecipe({ recipeCode: "OLD-001", name: "ชื่อเดียวกัน" })] },
    v6Document: { recipes: [v6Recipe({ recipeId: "NEW-001", code: "NEW-001", name: "ชื่อเดียวกัน" })] },
  });

  assert.deepEqual(audit.legacyOnlyRecipeCodes, ["OLD-001"]);
  assert.deepEqual(audit.v6OnlyRecipeCodes, ["NEW-001"]);
  assert.equal(audit.summary.matchedRecipes, 0);
});

test("requires review instead of overwriting when both sources have methods", () => {
  const audit = buildSopMigrationAudit({
    legacySnapshot: { recipes: [legacyRecipe()] },
    v6Document: { recipes: [v6Recipe({ methodSteps: [{ instruction: "คนให้เข้ากัน" }] })] },
  });

  assert.equal(audit.summary.manualMethodComparisons, 1);
  assert.deepEqual(audit.manualMethodComparisons, [{
    recipeCode: "RCP-001",
    legacyMethodText: "ผสมให้เข้ากัน",
    v6MethodSteps: ["คนให้เข้ากัน"],
  }]);
  assert.equal(audit.summary.legacyMethodCandidates, 0);
});

test("projects the lossless raw database export and selects the latest SOP version", () => {
  const audit = buildSopMigrationAudit({
    legacySnapshot: {
      tables: {
        recipes: [{ id: 7, rcp_code: "RCP-001", name: "สูตรจากฐานข้อมูล" }],
        sop_steps: [
          { id: 10, recipe_id: 7, version: 1, status: "approved", steps_freeform: "วิธีเก่า" },
          { id: 11, recipe_id: 7, version: 2, status: "draft", steps_freeform: "วิธีล่าสุด" },
        ],
      },
    },
    v6Document: { recipes: [v6Recipe()] },
  });

  assert.deepEqual(audit.legacyMethodCandidates, [{
    recipeCode: "RCP-001",
    legacyName: "สูตรจากฐานข้อมูล",
    v6Name: "สูตรใหม่",
    legacyStatus: "draft",
    legacyVersion: "2",
    legacyMethodText: "วิธีล่าสุด",
  }]);
});

test("fails closed on duplicate recipe codes", () => {
  assert.throws(() => buildSopMigrationAudit({
    legacySnapshot: { recipes: [legacyRecipe(), legacyRecipe()] },
    v6Document: { recipes: [v6Recipe()] },
  }), /DUPLICATE_LEGACY_RECIPE_CODE:RCP-001/);

  assert.throws(() => buildSopMigrationAudit({
    legacySnapshot: { recipes: [legacyRecipe()] },
    v6Document: { recipes: [v6Recipe(), v6Recipe()] },
  }), /DUPLICATE_V6_RECIPE_CODE:RCP-001/);
});

test("CLI writes a hash-bound audit report", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sop-audit-"));
  const legacyPath = join(directory, "legacy.json");
  const v6Path = join(directory, "v6.json");
  const outputPath = join(directory, "audit.json");
  await writeFile(legacyPath, JSON.stringify({ recipes: [legacyRecipe()] }));
  await writeFile(v6Path, JSON.stringify({ recipes: [v6Recipe()] }));

  const { stdout } = await execFileAsync(process.execPath, [
    new URL("./audit-legacy-sop-migration.mjs", import.meta.url).pathname,
    "--legacy", legacyPath,
    "--v6", v6Path,
    "--out", outputPath,
  ]);
  const report = JSON.parse(await readFile(outputPath, "utf8"));

  assert.match(stdout, /"matchedRecipes":1/);
  assert.equal(report.summary.legacyMethodCandidates, 1);
  assert.match(report.inputs.legacySha256, /^[a-f0-9]{64}$/);
  assert.match(report.inputs.v6Sha256, /^[a-f0-9]{64}$/);
});
