import { createHash } from "node:crypto";
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { createServer, request as httpRequest, type Server } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import { applyKitchenSotEdit, buildV5Draft } from "../src/domain/sot/kitchenSotEdits";
import { parseKitchenSotDocument, type KitchenSotDocument } from "../src/domain/sot/kitchenSotDocument";
import { serializeIngredientMaster } from "../src/domain/ingredients/ingredientMigrationReport.ts";
import { INGREDIENT_MASTER_ENDPOINT } from "../src/data/ingredients/IngredientMasterClient.ts";
import { RECIPE_REVISION_ENDPOINT } from "../src/data/revisions/HttpRecipeRevisionStore.ts";
import {
  appendRecipeRevisionBatch,
  materializeCurrentRevisionLedger,
  serializeRecipeRevisionLedger,
  type RecipeRevisionLedger,
  type RecipeRevisionRecord,
} from "../src/domain/ingredients/recipeRevisionLedger.ts";
import type { CookbookV6Document } from "../src/domain/cookbookV6/types.ts";
import { makeCookbookV6Document } from "../src/test/ingredientBuilders.ts";
import { makeIngredientMasterSnapshot } from "../src/test/ingredientBuilders.ts";
import { ownerConfirmedEggRecipe } from "../src/test/ownerConfirmedEggRecipe";
import { createCookbookSotRequestHandler } from "./cookbookSotPlugin";

const MODULE_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const V4_RELATIVE_PATH = "Operations/CookBook/sot/v4-2026-08-05/source/kitchen-sot-first-set-v2.json";
const V4_DIRECTORY_RELATIVE_PATH = "Operations/CookBook/sot/v4-2026-08-05";
const CHECKSUM_RELATIVE_PATH = "Operations/CookBook/sot/v4-2026-08-05/SHA256SUMS.txt";
const V5_RELATIVE_PATH = "Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json";
const V6_RELATIVE_PATH = "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json";
const INGREDIENT_MASTER_RELATIVE_PATH =
  "Operations/CookBook/ingredients/ingredient-master.json";
const RECIPE_REVISION_RELATIVE_PATH =
  "Operations/CookBook/revisions/cookbook-recipe-revisions.json";
const FIXTURE_TEXT = await readFile(join(MODULE_DIRECTORY, "../src/data/fixtures/first-set.json"), "utf8");

interface TemporaryVault {
  root: string;
  sha256: string;
}

interface MiddlewareServer {
  origin: string;
  close(): Promise<void>;
}

const temporaryRoots = new Set<string>();

afterEach(async () => {
  await Promise.all([...temporaryRoots].map((root) => rm(root, { recursive: true, force: true })));
  temporaryRoots.clear();
});

async function makeTemporaryVault(): Promise<TemporaryVault> {
  const root = await mkdtemp(join(tmpdir(), "cookbook-sot-plugin-"));
  temporaryRoots.add(root);
  const sourcePath = join(root, V4_RELATIVE_PATH);
  const fixturePath = join(MODULE_DIRECTORY, "../src/data/fixtures/first-set.json");
  await mkdir(dirname(sourcePath), { recursive: true });
  await copyFile(fixturePath, sourcePath);
  const bytes = await readFile(sourcePath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  await writeFile(join(root, CHECKSUM_RELATIVE_PATH), `${sha256}  source/kitchen-sot-first-set-v2.json\n`, "utf8");
  return { root, sha256 };
}

async function writeIngredientMasterFixture(vault: TemporaryVault): Promise<Buffer> {
  const bytes = Buffer.from(serializeIngredientMaster(makeIngredientMasterSnapshot()), "utf8");
  const target = join(vault.root, INGREDIENT_MASTER_RELATIVE_PATH);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return bytes;
}

function emptyRevisionLedger(generatedAt = "2026-08-12T12:00:00.000Z"): RecipeRevisionLedger {
  return { schemaVersion: "1.0.0" as const, generatedAt, records: [] };
}

function populatedRevisionLedger(generatedAt = "2026-08-12T12:00:00.000Z") {
  const document = structuredClone(makeCookbookV6Document()) as CookbookV6Document;
  document.recipes[0]!.ingredients[0]!.ingredientSpecificationId = "spec-oyster-sauce-standard";
  return materializeCurrentRevisionLedger(
    document,
    makeIngredientMasterSnapshot(),
    "c".repeat(64),
    generatedAt,
  );
}

function appendedRevisionLedger(generatedAt = "2026-08-12T13:00:00.000Z") {
  const current = populatedRevisionLedger();
  const parent = current.records[0]!;
  const draft: RecipeRevisionRecord = {
    revisionId: `rev-${encodeURIComponent(parent.recipeId)}-2`,
    recipeId: parent.recipeId,
    revisionNumber: 2,
    status: "draft",
    createdAt: generatedAt,
    reason: "ingredient-specification-replacement",
    parentRevisionId: parent.revisionId,
    snapshot: { ...structuredClone(parent.snapshot), name: "replacement draft" },
  };
  return appendRecipeRevisionBatch(current, [], [draft], generatedAt);
}

async function putRevisionLedger(
  server: MiddlewareServer,
  expectedRevision: string | null,
  ledger: RecipeRevisionLedger = emptyRevisionLedger(),
): Promise<Response> {
  return fetch(`${server.origin}${RECIPE_REVISION_ENDPOINT}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "If-Match": expectedRevision === null ? '"null"' : `"${expectedRevision}"`,
    },
    body: JSON.stringify({ expected_revision: expectedRevision, ledger }),
  });
}

async function startMiddlewareServer(
  handler: ReturnType<typeof createCookbookSotRequestHandler>,
): Promise<MiddlewareServer> {
  const server: Server = createServer((request, response) => {
    void handler(request, response, () => {
      response.statusCode = 404;
      response.end("fallthrough");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Expected TCP server address");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

function makeValidDraft(vault: TemporaryVault, generatedAt = "2026-08-07T04:00:00.000Z"): KitchenSotDocument {
  const fixture = JSON.parse(FIXTURE_TEXT) as unknown;
  return buildV5Draft(parseKitchenSotDocument(fixture), generatedAt, {
    path: V4_RELATIVE_PATH,
    sha256: vault.sha256,
  });
}

const invalidExistingDraftCases: Array<{
  name: string;
  mutate(document: KitchenSotDocument): void;
}> = [
  {
    name: "schema metadata",
    mutate(document) {
      document.schema_version = "2.1.0-parseable-but-invalid";
    },
  },
  {
    name: "recipe order",
    mutate(document) {
      [document.recipes[0], document.recipes[1]] = [document.recipes[1]!, document.recipes[0]!];
    },
  },
  {
    name: "recipe identity",
    mutate(document) {
      document.recipes[0]!.recipe_id = "changed-identity";
    },
  },
  {
    name: "review state",
    mutate(document) {
      document.recipes[0]!.review_state = "approved";
    },
  },
  {
    name: "immutable blocker evidence",
    mutate(document) {
      document.recipes.find(({ blockers }) => blockers.length > 0)!.blockers[0]!.message =
        "parseable rewritten evidence";
    },
  },
];

async function writeDraftFixture(vault: TemporaryVault, document: KitchenSotDocument): Promise<Buffer> {
  const bytes = Buffer.from(`${JSON.stringify(document, null, 2)}\n`, "utf8");
  const target = join(vault.root, V5_RELATIVE_PATH);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return bytes;
}

async function putDraft(
  server: MiddlewareServer,
  baseSha256: string | undefined,
  document: KitchenSotDocument,
  bodyBaseSha256 = baseSha256,
): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (baseSha256 !== undefined) headers["If-Match"] = `"${baseSha256}"`;
  return fetch(`${server.origin}/__cookbook/v5-draft`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ base_sha256: bodyBaseSha256, document }),
  });
}

async function putV6Draft(
  server: MiddlewareServer,
  baseSha256: string,
  document: unknown,
): Promise<Response> {
  return fetch(`${server.origin}/__cookbook/v6-draft`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "If-Match": `"${baseSha256}"`,
    },
    body: JSON.stringify({ base_sha256: baseSha256, document }),
  });
}

async function writePopulatedV5(vault: TemporaryVault): Promise<void> {
  const draft = makeValidDraft(vault, "2026-08-10T00:00:00.000Z");
  draft.schema_version = "2.2.0-prototype-draft";
  draft.recipes.push(ownerConfirmedEggRecipe());
  await writeDraftFixture(vault, draft);
}

test("serves synthesized V6 without creating a real draft file", async () => {
  const vault = await makeTemporaryVault();
  await writePopulatedV5(vault);
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${server.origin}/__cookbook/v6-draft`);
    expect(response.status).toBe(200);
    const body = await response.json() as { document: { recipes: unknown[] }; origin: string; base_sha256: string };
    expect(body.origin).toBe("synthesized");
    expect(body.document.recipes).toHaveLength(87);
    expect(body.base_sha256).toMatch(/^[a-f0-9]{64}$/u);
    await expect(readFile(join(vault.root, V6_RELATIVE_PATH))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("prepares a repeatable canonical Ingredient Master fixture in the isolated V6 vault", async () => {
  const vault = await makeTemporaryVault();
  const canonicalRoot = await realpath(vault.root);
  const sourceV5Path = join(canonicalRoot, V5_RELATIVE_PATH);
  await mkdir(dirname(sourceV5Path), { recursive: true });
  await writeFile(sourceV5Path, '{"source":"v5"}\n', "utf8");
  await mkdir(join(canonicalRoot, "node_modules"));
  const { prepareCookbookV6TestVault } = await import(
    // @ts-expect-error The production preparer is an ESM JavaScript module without declarations.
    "../scripts/prepare-cookbook-v6-test-vault.mjs"
  );

  const first = await prepareCookbookV6TestVault({
    moduleRoot: canonicalRoot,
    sourceVaultRoot: canonicalRoot,
  });
  const fixturePath = join(first.vaultRoot, INGREDIENT_MASTER_RELATIVE_PATH);
  const firstBytes = await readFile(fixturePath, "utf8");
  const fixture = JSON.parse(firstBytes) as {
    ingredients: Array<Record<string, unknown>>;
    specifications: Array<Record<string, unknown>>;
    mappings: Array<Record<string, unknown>>;
    costObservations: Array<Record<string, unknown>>;
  };

  expect(fixture.ingredients).toEqual(expect.arrayContaining([
    expect.objectContaining({
      ingredientId: "ing-water",
      primaryName: "น้ำ",
      status: "active",
    }),
    expect.objectContaining({
      ingredientId: "ing-oyster-sauce",
      primaryName: "ซอสหอยนางรม",
      status: "active",
    }),
  ]));
  expect(fixture.specifications).toEqual(expect.arrayContaining([
    expect.objectContaining({
      specificationId: "spec-water-generic",
      ingredientId: "ing-water",
      label: "น้ำเปล่า",
      status: "active",
      approvalState: "approved",
    }),
    expect.objectContaining({
      specificationId: "spec-oyster-mae-krua",
      ingredientId: "ing-oyster-sauce",
      label: "ซอสหอยนางรม แม่ครัว",
      attributes: {
        alternative: "ทางเลือกห้ามแสดง TASK6",
        brand: "แม่ครัว",
        package: "แพ็กเกจลับ TASK6 3.2 ลิตร",
        sku: "SKU-PRIVATE-TASK6",
        supplier: "บริษัทซัพพลายเออร์ลับ TASK6",
      },
      status: "active",
      approvalState: "approved",
    }),
    expect.objectContaining({
      specificationId: "spec-oyster-gold-label",
      ingredientId: "ing-oyster-sauce",
      label: "ซอสหอยนางรม ตราฉลากทอง",
      status: "active",
      approvalState: "approved",
    }),
  ]));
  expect(fixture.mappings).toContainEqual(expect.objectContaining({
    mappingId: "MAPPING-PRIVATE-TASK6",
    specificationId: "spec-oyster-mae-krua",
    stockItemId: "SKU-PRIVATE-TASK6",
    approvalState: "approved",
  }));
  expect(fixture.costObservations).toContainEqual(expect.objectContaining({
    specificationId: "spec-oyster-mae-krua",
    stockItemId: "SKU-PRIVATE-TASK6",
    price: 987654.32,
    sourceReference: "PRICE-SOURCE-PRIVATE-TASK6",
    approvalState: "approved",
  }));

  await prepareCookbookV6TestVault({
    moduleRoot: canonicalRoot,
    sourceVaultRoot: canonicalRoot,
  });
  expect(await readFile(fixturePath, "utf8")).toBe(firstBytes);
});

test("serves the canonical Ingredient Master with a revision derived from its bytes", async () => {
  const vault = await makeTemporaryVault();
  const bytes = await writeIngredientMasterFixture(vault);
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${server.origin}${INGREDIENT_MASTER_ENDPOINT}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      snapshot: makeIngredientMasterSnapshot(),
      revision: createHash("sha256").update(bytes).digest("hex"),
    });
  } finally {
    await server.close();
  }
});

test("reports a missing Ingredient Master without creating its directory", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${server.origin}${INGREDIENT_MASTER_ENDPOINT}`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: "INGREDIENT_MASTER_NOT_FOUND" });
    await expect(readFile(join(vault.root, INGREDIENT_MASTER_RELATIVE_PATH)))
      .rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("rejects non-GET Ingredient Master methods without changing canonical bytes", async () => {
  const vault = await makeTemporaryVault();
  const bytes = await writeIngredientMasterFixture(vault);
  const target = join(vault.root, INGREDIENT_MASTER_RELATIVE_PATH);
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${server.origin}${INGREDIENT_MASTER_ENDPOINT}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ snapshot: makeIngredientMasterSnapshot() }),
    });
    expect(response.status).toBe(405);
    expect(await response.json()).toEqual({ code: "METHOD_NOT_ALLOWED" });
    expect(await readFile(target)).toEqual(bytes);
  } finally {
    await server.close();
  }
});

test("fails closed for malformed and symlinked Ingredient Master artifacts", async () => {
  const vault = await makeTemporaryVault();
  const target = join(vault.root, INGREDIENT_MASTER_RELATIVE_PATH);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, "{not-json", "utf8");
  const malformedServer = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${malformedServer.origin}${INGREDIENT_MASTER_ENDPOINT}`);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ code: "INVALID_INGREDIENT_MASTER" });
  } finally {
    await malformedServer.close();
  }

  const outside = await mkdtemp(join(tmpdir(), "cookbook-ingredient-master-outside-"));
  temporaryRoots.add(outside);
  const outsideTarget = join(outside, "ingredient-master.json");
  await writeFile(outsideTarget, serializeIngredientMaster(makeIngredientMasterSnapshot()), "utf8");
  await rm(target);
  await symlink(outsideTarget, target);
  const symlinkServer = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${symlinkServer.origin}${INGREDIENT_MASTER_ENDPOINT}`);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ code: "INVALID_INGREDIENT_MASTER" });
  } finally {
    await symlinkServer.close();
  }
});

test("V6 first writer wins and a stale writer cannot change authoritative bytes", async () => {
  const vault = await makeTemporaryVault();
  await writePopulatedV5(vault);
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const loaded = await fetch(`${server.origin}/__cookbook/v6-draft`);
    const initial = await loaded.json() as { document: { recipes: Array<{ recipeId: string; name: string }> }; base_sha256: string };
    const firstDocument = structuredClone(initial.document);
    firstDocument.recipes.find(({ recipeId }) => recipeId === "RCP-026")!.name = "ไข่ข้นหน้าครัว";
    const secondDocument = structuredClone(initial.document);
    secondDocument.recipes.find(({ recipeId }) => recipeId === "RCP-026")!.name = "ชื่อจากแท็บเก่า";

    const first = await putV6Draft(server, initial.base_sha256, firstDocument);
    expect(first.status).toBe(200);
    const authoritativeBytes = await readFile(join(vault.root, V6_RELATIVE_PATH), "utf8");
    const second = await putV6Draft(server, initial.base_sha256, secondDocument);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ code: "STALE_DRAFT" });
    expect(await readFile(join(vault.root, V6_RELATIVE_PATH), "utf8")).toBe(authoritativeBytes);
  } finally {
    await server.close();
  }
});

async function rawRequest(origin: string, path: string): Promise<{ status: number; body: string }> {
  const url = new URL(origin);
  return new Promise((resolve, reject) => {
    const request = httpRequest({
      host: url.hostname,
      port: url.port,
      method: "GET",
      path,
    }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode ?? 0,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
    });
    request.on("error", reject);
    request.end();
  });
}

test("serves verified V4 and reports V5 missing without falling through", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const v5 = await fetch(`${server.origin}/__cookbook/v5-draft`);
    expect(v5.status).toBe(404);
    expect(await v5.json()).toEqual({ code: "DRAFT_NOT_FOUND" });

    const v4 = await fetch(`${server.origin}/__cookbook/v4`);
    expect(v4.status).toBe(200);
    expect(await v4.json()).toMatchObject({
      sourceSha256: vault.sha256,
      base_sha256: vault.sha256,
      origin: "v4",
    });
  } finally {
    await server.close();
  }
});

test("persists an append-only owner recipe and preserves it through later V5 edits", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const first = makeValidDraft(vault, "2026-08-09T10:00:00.000Z");
    first.schema_version = "2.2.0-prototype-draft";
    first.recipes.push(ownerConfirmedEggRecipe());

    const created = await putDraft(server, vault.sha256, first);
    expect(created.status).toBe(200);
    const createdReceipt = await created.json() as { base_sha256: string };

    const loaded = await fetch(`${server.origin}/__cookbook/v5-draft`);
    expect(loaded.status).toBe(200);
    const loadedBody = await loaded.json() as { document: KitchenSotDocument };
    expect(loadedBody.document.schema_version).toBe("2.2.0-prototype-draft");
    expect(loadedBody.document.recipes).toHaveLength(19);
    expect(loadedBody.document.recipes.at(-1)).toMatchObject({
      recipe_id: 18,
      recipe_name: "ไข่ข้น",
    });

    const edited = buildV5Draft(
      applyKitchenSotEdit(loadedBody.document, {
        kind: "yield",
        recipeId: 18,
        value: "1 ที่",
      }),
      "2026-08-09T10:05:00.000Z",
      { path: V4_RELATIVE_PATH, sha256: vault.sha256 },
    );
    const updated = await putDraft(server, createdReceipt.base_sha256, edited);
    expect(updated.status).toBe(200);
    expect(edited.schema_version).toBe("2.2.0-prototype-draft");
    expect(edited.recipes).toHaveLength(19);
  } finally {
    await server.close();
  }
});

test("rejects unsupported exact-route methods", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const [post, remove] = await Promise.all([
      fetch(`${server.origin}/__cookbook/v4`, { method: "POST" }),
      fetch(`${server.origin}/__cookbook/v5-draft`, { method: "DELETE" }),
    ]);
    expect(post.status).toBe(405);
    expect(await post.json()).toEqual({ code: "METHOD_NOT_ALLOWED" });
    expect(remove.status).toBe(405);
    expect(await remove.json()).toEqual({ code: "METHOD_NOT_ALLOWED" });
  } finally {
    await server.close();
  }
});

test("hostile non-exact paths fall through before filesystem access", async () => {
  const nonexistentVault = join(tmpdir(), `does-not-exist-${crypto.randomUUID()}`);
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: nonexistentVault }));
  try {
    await expect(rawRequest(server.origin, "/__cookbook/v5-draft/../other")).resolves.toEqual({
      status: 404,
      body: "fallthrough",
    });
    await expect(rawRequest(server.origin, "/__cookbook/v5-draft/%2e%2e/other")).resolves.toEqual({
      status: 404,
      body: "fallthrough",
    });
  } finally {
    await server.close();
  }
});

test("rejects a symlinked draft directory that escapes the temporary vault", async () => {
  const vault = await makeTemporaryVault();
  const outside = await mkdtemp(join(tmpdir(), "cookbook-sot-outside-"));
  temporaryRoots.add(outside);
  const draftDirectory = join(vault.root, dirname(V5_RELATIVE_PATH));
  await mkdir(dirname(draftDirectory), { recursive: true });
  await symlink(outside, draftDirectory);
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await putDraft(server, vault.sha256, makeValidDraft(vault));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ code: "INVALID_DRAFT" });
    expect(await readdir(outside)).toEqual([]);
  } finally {
    await server.close();
  }
});

test("rejects a matching V4 document and manifest reached through an external version-directory symlink", async () => {
  const vault = await makeTemporaryVault();
  const outside = await mkdtemp(join(tmpdir(), "cookbook-sot-external-v4-"));
  temporaryRoots.add(outside);
  const vaultV4Directory = join(vault.root, V4_DIRECTORY_RELATIVE_PATH);
  const externalV4Directory = join(outside, "v4-2026-08-05");
  await cp(vaultV4Directory, externalV4Directory, { recursive: true });
  await rm(vaultV4Directory, { recursive: true });
  await symlink(externalV4Directory, vaultV4Directory);

  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const getResponse = await fetch(`${server.origin}/__cookbook/v4`);
    expect(getResponse.status).toBe(422);
    expect(await getResponse.json()).toEqual({ code: "INVALID_DRAFT" });

    const putResponse = await putDraft(server, vault.sha256, makeValidDraft(vault));
    expect(putResponse.status).toBe(422);
    expect(await putResponse.json()).toEqual({ code: "INVALID_DRAFT" });
    await expect(readFile(join(vault.root, V5_RELATIVE_PATH))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("rejects a symlinked sot ancestor without creating the draft directory outside the vault", async () => {
  const vault = await makeTemporaryVault();
  const outside = await mkdtemp(join(tmpdir(), "cookbook-sot-external-ancestor-"));
  temporaryRoots.add(outside);
  const vaultSotDirectory = join(vault.root, "Operations/CookBook/sot");
  const externalSotDirectory = join(outside, "sot");
  await cp(vaultSotDirectory, externalSotDirectory, { recursive: true });
  await rm(vaultSotDirectory, { recursive: true });
  await symlink(externalSotDirectory, vaultSotDirectory);
  const externalEntriesBefore = await readdir(externalSotDirectory);

  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await putDraft(server, vault.sha256, makeValidDraft(vault));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ code: "INVALID_DRAFT" });
    expect(await readdir(externalSotDirectory)).toEqual(externalEntriesBefore);
    await expect(readFile(join(externalSotDirectory, "v5-draft", "kitchen-sot-first-set-v5-draft.json")))
      .rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("a mutated V4 fails the checksum gate for GET V4 and PUT V5", async () => {
  const vault = await makeTemporaryVault();
  await writeFile(join(vault.root, V4_RELATIVE_PATH), " ", { flag: "a" });
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const getResponse = await fetch(`${server.origin}/__cookbook/v4`);
    expect(getResponse.status).toBe(409);
    expect(await getResponse.json()).toEqual({ code: "SOURCE_CHECKSUM_MISMATCH" });
    const putResponse = await putDraft(server, vault.sha256, makeValidDraft(vault));
    expect(putResponse.status).toBe(409);
    expect(await putResponse.json()).toEqual({ code: "SOURCE_CHECKSUM_MISMATCH" });
  } finally {
    await server.close();
  }
});

test("oversized and malformed payloads leave V5 absent", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const oversized = await fetch(`${server.origin}/__cookbook/v5-draft`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": `"${vault.sha256}"` },
      body: "x".repeat(5 * 1024 * 1024 + 1),
    });
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toEqual({ code: "PAYLOAD_TOO_LARGE" });

    const malformed = await fetch(`${server.origin}/__cookbook/v5-draft`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": `"${vault.sha256}"` },
      body: "{",
    });
    expect(malformed.status).toBe(422);
    expect(await malformed.json()).toEqual({ code: "INVALID_DRAFT" });
    await expect(readFile(join(vault.root, V5_RELATIVE_PATH))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("missing and disagreeing preconditions leave V5 absent", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const missing = await putDraft(server, undefined, makeValidDraft(vault));
    expect(missing.status).toBe(428);
    expect(await missing.json()).toEqual({ code: "PRECONDITION_REQUIRED" });

    const disagreeing = await putDraft(server, vault.sha256, makeValidDraft(vault), "0".repeat(64));
    expect(disagreeing.status).toBe(409);
    expect(await disagreeing.json()).toEqual({ code: "STALE_DRAFT" });
    await expect(readFile(join(vault.root, V5_RELATIVE_PATH))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("invalid transition data is rejected before creating V5", async () => {
  const vault = await makeTemporaryVault();
  const invalid = makeValidDraft(vault);
  invalid.recipes[0]!.recipe_name = "rewritten immutable name";
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await putDraft(server, vault.sha256, invalid);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ code: "INVALID_DRAFT" });
    await expect(readFile(join(vault.root, V5_RELATIVE_PATH))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test.each(invalidExistingDraftCases)(
  "GET rejects an existing parseable V5 with invalid $name",
  async ({ mutate }) => {
    const vault = await makeTemporaryVault();
    const invalid = makeValidDraft(vault);
    mutate(invalid);
    await writeDraftFixture(vault, invalid);
    const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
    try {
      const response = await fetch(`${server.origin}/__cookbook/v5-draft`);
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ code: "INVALID_DRAFT" });
    } finally {
      await server.close();
    }
  },
);

test.each([
  ["item-serving-note", "item-cost-basis"],
  ["item-cost-basis", "item-serving-note"],
] as const)("GET and PUT reopen cumulative optional edits in %s then %s order", async (firstKind, secondKind) => {
  const vault = await makeTemporaryVault();
  const source = parseKitchenSotDocument(JSON.parse(FIXTURE_TEXT) as unknown);
  const recipe = source.recipes[0]!;
  const item = recipe.items[0]!;
  const edit = (document: KitchenSotDocument, kind: typeof firstKind, value: string) =>
    applyKitchenSotEdit(document, {
      kind,
      recipeId: recipe.recipe_id,
      lineKey: item.line_key,
      value,
    });
  const derivedFrom = { path: V4_RELATIVE_PATH, sha256: vault.sha256 } as const;
  const first = buildV5Draft(edit(source, firstKind, "first value"), "2026-08-07T06:00:00.000Z", derivedFrom);
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const firstPut = await putDraft(server, vault.sha256, first);
    expect(firstPut.status).toBe(200);
    const firstBody = await firstPut.json() as { base_sha256: string; document: KitchenSotDocument };
    const firstGet = await fetch(`${server.origin}/__cookbook/v5-draft`);
    expect(firstGet.status).toBe(200);

    const second = buildV5Draft(
      edit(firstBody.document, secondKind, "second value"),
      "2026-08-07T06:01:00.000Z",
      derivedFrom,
    );
    const secondPut = await putDraft(server, firstBody.base_sha256, second);
    expect(secondPut.status).toBe(200);
    const secondGet = await fetch(`${server.origin}/__cookbook/v5-draft`);
    expect(secondGet.status).toBe(200);
    const reopened = await secondGet.json() as { document: KitchenSotDocument };
    expect(Object.keys(reopened.document.recipes[0]!.items[0]!)).toEqual([
      "line_key", "item_name", "item_kind", "component_recipe_id", "source_values",
      "candidate_text", "selected_source", "decision_status", "decision_note",
      "serving_note", "cost_basis_text",
    ]);
  } finally {
    await server.close();
  }
});

test.each(invalidExistingDraftCases)(
  "PUT rejects an existing parseable V5 with invalid $name as its previous draft",
  async ({ mutate }) => {
    const vault = await makeTemporaryVault();
    const invalid = makeValidDraft(vault);
    mutate(invalid);
    const before = await writeDraftFixture(vault, invalid);
    const baseSha256 = createHash("sha256").update(before).digest("hex");
    const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
    try {
      const response = await putDraft(
        server,
        baseSha256,
        makeValidDraft(vault, "2026-08-07T05:00:00.000Z"),
      );
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ code: "INVALID_DRAFT" });
      expect(await readFile(join(vault.root, V5_RELATIVE_PATH))).toEqual(before);
    } finally {
      await server.close();
    }
  },
);

test("failed exclusive open never deletes a temporary path the request did not own", async () => {
  const vault = await makeTemporaryVault();
  const unlinkedPaths: string[] = [];
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    openFile: async () => { throw new Error("injected open failure"); },
    unlinkFile: async (path) => { unlinkedPaths.push(path.toString()); },
  }));
  try {
    const response = await putDraft(server, vault.sha256, makeValidDraft(vault));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ code: "WRITE_FAILED" });
    expect(unlinkedPaths).toEqual([]);
  } finally {
    await server.close();
  }
});

test("two writes from one base reject the stale second write and preserve the first bytes", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const first = await putDraft(server, vault.sha256, makeValidDraft(vault));
    expect(first.status).toBe(200);
    const firstBody = await first.json() as { base_sha256: string; sha256: string };
    expect(firstBody.base_sha256).toBe(firstBody.sha256);
    const firstBytes = await readFile(join(vault.root, V5_RELATIVE_PATH));

    const second = await putDraft(server, vault.sha256, makeValidDraft(vault, "2026-08-07T05:00:00.000Z"));
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ code: "STALE_DRAFT" });
    expect(await readFile(join(vault.root, V5_RELATIVE_PATH))).toEqual(firstBytes);
  } finally {
    await server.close();
  }
});

test("overlapping writes from one base serialize so only the first can commit", async () => {
  const vault = await makeTemporaryVault();
  let releaseFirstRename!: () => void;
  const firstRenameMayFinish = new Promise<void>((resolve) => { releaseFirstRename = resolve; });
  let reportFirstRename!: () => void;
  const firstRenameStarted = new Promise<void>((resolve) => { reportFirstRename = resolve; });
  let renameCount = 0;
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async (from, to) => {
      renameCount += 1;
      if (renameCount === 1) {
        reportFirstRename();
        await firstRenameMayFinish;
      }
      await rename(from, to);
    },
  }));
  try {
    const firstPromise = putDraft(server, vault.sha256, makeValidDraft(vault));
    await firstRenameStarted;
    const secondPromise = putDraft(server, vault.sha256, makeValidDraft(vault, "2026-08-07T05:00:00.000Z"));
    for (let turn = 0; turn < 20 && renameCount < 2; turn += 1) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    releaseFirstRename();
    const [first, second] = await Promise.all([firstPromise, secondPromise]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ code: "STALE_DRAFT" });
    expect(renameCount).toBe(1);
  } finally {
    releaseFirstRename();
    await server.close();
  }
});

test("independent handlers use one filesystem lock for the same canonical draft target", async () => {
  const vault = await makeTemporaryVault();
  let releaseFirstRename!: () => void;
  const firstRenameMayFinish = new Promise<void>((resolve) => { releaseFirstRename = resolve; });
  let reportFirstRename!: () => void;
  const firstRenameStarted = new Promise<void>((resolve) => { reportFirstRename = resolve; });
  const firstServer = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async (from, to) => {
      reportFirstRename();
      await firstRenameMayFinish;
      await rename(from, to);
    },
  }));
  let reportSecondRename!: () => void;
  const secondRenameStarted = new Promise<void>((resolve) => { reportSecondRename = resolve; });
  let secondRenameCount = 0;
  const secondServer = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async (from, to) => {
      secondRenameCount += 1;
      reportSecondRename();
      await rename(from, to);
    },
  }));
  try {
    const firstPromise = putDraft(firstServer, vault.sha256, makeValidDraft(vault));
    await firstRenameStarted;
    const secondPromise = putDraft(
      secondServer,
      vault.sha256,
      makeValidDraft(vault, "2026-08-07T05:00:00.000Z"),
    );
    await Promise.race([
      secondRenameStarted,
      new Promise<void>((resolve) => setTimeout(resolve, 200)),
    ]);
    releaseFirstRename();
    const [first, second] = await Promise.all([firstPromise, secondPromise]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ code: "STALE_DRAFT" });
    expect(secondRenameCount).toBe(0);
  } finally {
    releaseFirstRename();
    await Promise.all([firstServer.close(), secondServer.close()]);
  }
});

test("lock cleanup fails closed without deleting a replacement file", async () => {
  const vault = await makeTemporaryVault();
  let releaseRename!: () => void;
  const renameMayFinish = new Promise<void>((resolve) => { releaseRename = resolve; });
  let reportRename!: () => void;
  const renameStarted = new Promise<void>((resolve) => { reportRename = resolve; });
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async (from, to) => {
      reportRename();
      await renameMayFinish;
      await rename(from, to);
    },
  }));
  try {
    const responsePromise = putDraft(server, vault.sha256, makeValidDraft(vault));
    await renameStarted;
    const draftDirectory = join(vault.root, dirname(V5_RELATIVE_PATH));
    const lockNames = (await readdir(draftDirectory)).filter((name) => name.endsWith(".lock"));
    const lockPath = lockNames.length === 1 ? join(draftDirectory, lockNames[0]!) : null;
    const replacementOwner = `${JSON.stringify({ pid: process.pid, token: "pre-release-file-replacement" })}\n`;
    if (lockPath !== null) {
      await rm(lockPath, { recursive: true });
      await writeFile(lockPath, replacementOwner, "utf8");
    }
    releaseRename();

    const response = await responsePromise;
    expect(lockNames).toHaveLength(1);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ code: "WRITE_FAILED" });
    expect(await readFile(lockPath!, "utf8")).toBe(replacementOwner);
    expect((await readdir(draftDirectory)).filter((name) =>
      name.includes(".lock-quarantine-") || name.includes(".lock-owner-")
    )).toEqual([]);
  } finally {
    releaseRename();
    await server.close();
  }
});

test("a live owner held beyond two seconds still makes the competing handler stale", async () => {
  const vault = await makeTemporaryVault();
  let reportFirstRename!: () => void;
  const firstRenameStarted = new Promise<void>((resolve) => { reportFirstRename = resolve; });
  let secondRenameCount = 0;
  const firstServer = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async (from, to) => {
      reportFirstRename();
      await new Promise<void>((resolve) => setTimeout(resolve, 2_200));
      await rename(from, to);
    },
  }));
  const secondServer = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async (from, to) => {
      secondRenameCount += 1;
      await rename(from, to);
    },
  }));
  try {
    const firstPromise = putDraft(firstServer, vault.sha256, makeValidDraft(vault));
    await firstRenameStarted;
    const secondPromise = putDraft(
      secondServer,
      vault.sha256,
      makeValidDraft(vault, "2026-08-07T05:00:00.000Z"),
    );
    const [first, second] = await Promise.all([firstPromise, secondPromise]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ code: "STALE_DRAFT" });
    expect(secondRenameCount).toBe(0);
    const draftEntries = await readdir(join(vault.root, dirname(V5_RELATIVE_PATH)));
    expect(draftEntries.filter((name) => name.includes(".lock"))).toEqual([]);
  } finally {
    await Promise.all([firstServer.close(), secondServer.close()]);
  }
}, 7_000);

test("fully initialized owner publication may pause beyond one second without a 500", async () => {
  const vault = await makeTemporaryVault();
  let reportOwnerPrepared!: () => void;
  const ownerPrepared = new Promise<void>((resolve) => { reportOwnerPrepared = resolve; });
  const delayedServer = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    beforeLockPublication: async () => {
      reportOwnerPrepared();
      await new Promise<void>((resolve) => setTimeout(resolve, 1_200));
    },
  }));
  const competingServer = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const delayedPromise = putDraft(delayedServer, vault.sha256, makeValidDraft(vault));
    const firstResult = await Promise.race([
      ownerPrepared.then(() => "prepared" as const),
      delayedPromise.then(() => "response" as const),
    ]);
    expect(firstResult).toBe("prepared");

    const competing = await putDraft(
      competingServer,
      vault.sha256,
      makeValidDraft(vault, "2026-08-07T05:00:00.000Z"),
    );
    const delayed = await delayedPromise;
    expect(competing.status).toBe(200);
    expect(delayed.status).toBe(409);
    expect(await delayed.json()).toEqual({ code: "STALE_DRAFT" });
  } finally {
    await Promise.all([delayedServer.close(), competingServer.close()]);
  }
}, 7_000);

test("pre-release valid lock-directory replacement remains canonical and unchanged", async () => {
  const vault = await makeTemporaryVault();
  let releaseRename!: () => void;
  const renameMayFinish = new Promise<void>((resolve) => { releaseRename = resolve; });
  let reportRename!: () => void;
  const renameStarted = new Promise<void>((resolve) => { reportRename = resolve; });
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async (from, to) => {
      reportRename();
      await renameMayFinish;
      await rename(from, to);
    },
  }));
  try {
    const responsePromise = putDraft(server, vault.sha256, makeValidDraft(vault));
    await renameStarted;
    const draftDirectory = join(vault.root, dirname(V5_RELATIVE_PATH));
    const lockName = (await readdir(draftDirectory)).find((name) => name.endsWith(".lock"));
    expect(lockName).toBeDefined();
    const lockPath = join(draftDirectory, lockName!);
    await rm(lockPath, { recursive: true });
    const replacementOwner = `${JSON.stringify({ pid: process.pid, token: "pre-release-replacement" })}\n`;
    await mkdir(lockPath);
    await writeFile(join(lockPath, "owner.json"), replacementOwner, "utf8");
    releaseRename();

    const response = await responsePromise;
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ code: "WRITE_FAILED" });
    expect(await readFile(join(lockPath, "owner.json"), "utf8")).toBe(replacementOwner);
    expect((await readdir(draftDirectory)).filter((name) =>
      name.includes(".lock-quarantine-") || name.includes(".lock-owner-")
    )).toEqual([]);
  } finally {
    releaseRename();
    await server.close();
  }
});

test("atomic lock removal cannot delete a replacement created before owner cleanup", async () => {
  const vault = await makeTemporaryVault();
  let continueCleanup!: () => void;
  const cleanupMayContinue = new Promise<void>((resolve) => { continueCleanup = resolve; });
  let reportOwnershipVerified!: (lockPath: string) => void;
  const ownershipVerified = new Promise<string>((resolve) => { reportOwnershipVerified = resolve; });
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    afterLockOwnershipVerified: async (lockPath) => {
      reportOwnershipVerified(lockPath);
      await cleanupMayContinue;
    },
  }));
  try {
    const responsePromise = putDraft(server, vault.sha256, makeValidDraft(vault));
    const firstResult = await Promise.race([
      ownershipVerified.then((lockPath) => ({ kind: "hook" as const, lockPath })),
      responsePromise.then(() => ({ kind: "response" as const })),
    ]);
    expect(firstResult.kind).toBe("hook");
    if (firstResult.kind !== "hook") return;
    const replacementOwner = `${JSON.stringify({ pid: process.pid, token: "valid-replacement" })}\n`;
    await mkdir(firstResult.lockPath);
    await writeFile(join(firstResult.lockPath, "owner.json"), replacementOwner, "utf8");
    continueCleanup();

    const response = await responsePromise;
    expect(response.status).toBe(200);
    expect(await readFile(join(firstResult.lockPath, "owner.json"), "utf8")).toBe(replacementOwner);
  } finally {
    continueCleanup();
    await server.close();
  }
});

test("rename failure preserves V5 byte-for-byte and removes only its temporary file", async () => {
  const vault = await makeTemporaryVault();
  const initialServer = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  const first = await putDraft(initialServer, vault.sha256, makeValidDraft(vault));
  expect(first.status).toBe(200);
  const firstResponse = await first.json() as { base_sha256: string };
  await initialServer.close();
  const draftPath = join(vault.root, V5_RELATIVE_PATH);
  const before = await readFile(draftPath);

  const failingServer = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async () => { throw new Error("injected rename failure"); },
  }));
  try {
    const existing = parseKitchenSotDocument(JSON.parse(before.toString("utf8")) as unknown);
    const next = buildV5Draft(existing, "2026-08-07T05:00:00.000Z", {
      path: V4_RELATIVE_PATH,
      sha256: vault.sha256,
    });
    const response = await putDraft(failingServer, firstResponse.base_sha256, next);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ code: "WRITE_FAILED" });
    expect(await readFile(draftPath)).toEqual(before);
    expect((await readdir(dirname(draftPath))).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  } finally {
    await failingServer.close();
  }
});

test("serves an empty canonical revision ledger without creating its directory", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${server.origin}${RECIPE_REVISION_ENDPOINT}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ledger: emptyRevisionLedger("1970-01-01T00:00:00.000Z"), revision: null });
    await expect(readFile(join(vault.root, RECIPE_REVISION_RELATIVE_PATH)))
      .rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("creates the exact revision ledger atomically and rejects a stale whole-ledger writer", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const first = await putRevisionLedger(server, null);
    expect(first.status).toBe(200);
    const firstBody = await first.json() as { revision: string };
    expect(firstBody.revision).toMatch(/^[a-f0-9]{64}$/u);
    const target = join(vault.root, RECIPE_REVISION_RELATIVE_PATH);
    const before = await readFile(target);
    expect(before.toString("utf8")).toBe(serializeRecipeRevisionLedger(emptyRevisionLedger()));

    const stale = await putRevisionLedger(server, null, emptyRevisionLedger("2026-08-12T13:00:00.000Z"));
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ code: "STALE_RECIPE_REVISION_LEDGER" });
    expect(await readFile(target)).toEqual(before);

    const loaded = await fetch(`${server.origin}${RECIPE_REVISION_ENDPOINT}`);
    expect(await loaded.json()).toEqual({ ledger: emptyRevisionLedger(), revision: firstBody.revision });
  } finally {
    await server.close();
  }
});

test.each([
  ["record deletion", (ledger: ReturnType<typeof populatedRevisionLedger>) => {
    ledger.records.shift();
  }],
  ["approved snapshot mutation", (ledger: ReturnType<typeof populatedRevisionLedger>) => {
    ledger.records[0]!.snapshot.name = "mutated approved snapshot";
  }],
] as const)("rejects revision ledger %s and preserves authoritative bytes", async (_label, mutate) => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const firstLedger = populatedRevisionLedger();
    const first = await putRevisionLedger(server, null, firstLedger);
    expect(first.status).toBe(200);
    const firstBody = await first.json() as { revision: string };
    const target = join(vault.root, RECIPE_REVISION_RELATIVE_PATH);
    const before = await readFile(target);
    const next = structuredClone(firstLedger);
    next.generatedAt = "2026-08-12T13:00:00.000Z";
    mutate(next);

    const rejected = await putRevisionLedger(server, firstBody.revision, next);
    expect(rejected.status).toBe(422);
    expect(await rejected.json()).toEqual({ code: "INVALID_RECIPE_REVISION_LEDGER_TRANSITION" });
    expect(await readFile(target)).toEqual(before);
  } finally {
    await server.close();
  }
});

test.each(["POST", "PATCH", "DELETE"])("rejects unsupported %s revision ledger requests", async (method) => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const response = await fetch(`${server.origin}${RECIPE_REVISION_ENDPOINT}`, { method });
    expect(response.status).toBe(405);
    expect(await response.json()).toEqual({ code: "METHOD_NOT_ALLOWED" });
    await expect(readFile(join(vault.root, RECIPE_REVISION_RELATIVE_PATH)))
      .rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("requires matching revision ledger preconditions before creating the target", async () => {
  const vault = await makeTemporaryVault();
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const missingHeader = await fetch(`${server.origin}${RECIPE_REVISION_ENDPOINT}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expected_revision: null, ledger: emptyRevisionLedger() }),
    });
    expect(missingHeader.status).toBe(428);
    expect(await missingHeader.json()).toEqual({ code: "PRECONDITION_REQUIRED" });

    const missingBody = await fetch(`${server.origin}${RECIPE_REVISION_ENDPOINT}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": '"null"' },
      body: JSON.stringify({ ledger: emptyRevisionLedger() }),
    });
    expect(missingBody.status).toBe(428);
    expect(await missingBody.json()).toEqual({ code: "PRECONDITION_REQUIRED" });
    await expect(readFile(join(vault.root, RECIPE_REVISION_RELATIVE_PATH)))
      .rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("rejects a symlinked revision directory without reading or writing outside the vault", async () => {
  const vault = await makeTemporaryVault();
  const outside = await mkdtemp(join(tmpdir(), "cookbook-revision-outside-"));
  temporaryRoots.add(outside);
  const cookbookDirectory = join(vault.root, "Operations/CookBook");
  await symlink(outside, join(cookbookDirectory, "revisions"));
  const server = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  try {
    const read = await fetch(`${server.origin}${RECIPE_REVISION_ENDPOINT}`);
    expect(read.status).toBe(422);
    const write = await putRevisionLedger(server, null);
    expect(write.status).toBe(422);
    await expect(readFile(join(outside, "cookbook-recipe-revisions.json")))
      .rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await server.close();
  }
});

test("revision rename failure preserves bytes and removes only the temporary file", async () => {
  const vault = await makeTemporaryVault();
  const initialServer = await startMiddlewareServer(createCookbookSotRequestHandler({ vaultRoot: vault.root }));
  const first = await putRevisionLedger(initialServer, null, populatedRevisionLedger());
  expect(first.status).toBe(200);
  const firstBody = await first.json() as { revision: string };
  await initialServer.close();
  const target = join(vault.root, RECIPE_REVISION_RELATIVE_PATH);
  const before = await readFile(target);

  const failingServer = await startMiddlewareServer(createCookbookSotRequestHandler({
    vaultRoot: vault.root,
    renameFile: async () => { throw new Error("injected revision rename failure"); },
  }));
  try {
    const response = await putRevisionLedger(
      failingServer,
      firstBody.revision,
      appendedRevisionLedger(),
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ code: "WRITE_FAILED" });
    expect(await readFile(target)).toEqual(before);
    expect((await readdir(dirname(target))).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  } finally {
    await failingServer.close();
  }
});
