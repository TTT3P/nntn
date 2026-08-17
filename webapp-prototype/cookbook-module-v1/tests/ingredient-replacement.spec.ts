import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type {
  CookbookV6Document,
  CookbookV6IngredientLine,
  CookbookV6Recipe,
} from "../src/domain/cookbookV6/types";
import {
  materializeCurrentRevisionLedger,
  type RecipeRevisionLedger,
} from "../src/domain/ingredients/recipeRevisionLedger";
import type { IngredientMasterSnapshot } from "../src/domain/ingredients/types";

const isolatedVaultRoot = resolve("node_modules/.cache/cookbook-v6-e2e-vault");
const ingredientMasterPath = resolve(
  isolatedVaultRoot,
  "Operations/CookBook/ingredients/ingredient-master.json",
);
const v6Path = resolve(
  isolatedVaultRoot,
  "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json",
);
const revisionLedgerPath = resolve(
  isolatedVaultRoot,
  "Operations/CookBook/revisions/cookbook-recipe-revisions.json",
);
const v6Endpoint = "/__cookbook/v6-draft";
const revisionEndpoint = "/__cookbook/recipe-revisions";
const oldSpecificationId = "spec-oyster-mae-krua";
const newSpecificationId = "spec-oyster-gold-label";
const oldLabel = "ซอสหอยนางรม แม่ครัว";
const newLabel = "ซอสหอยนางรม ตราฉลากทอง";
let pristineMasterBytes = "";

type LoadedV6 = {
  document: CookbookV6Document;
  base_sha256: string;
};

type LoadedLedger = {
  ledger: RecipeRevisionLedger;
  revision: string | null;
};

test.beforeAll(async () => {
  pristineMasterBytes = await readFile(ingredientMasterPath, "utf8");
});

test.afterEach(async () => {
  if (pristineMasterBytes !== "") {
    await writeFile(ingredientMasterPath, pristineMasterBytes, "utf8");
  }
  await rm(revisionLedgerPath, { force: true });
  await rm(v6Path, { force: true });
});

function canonicalJson(value: unknown): string {
  function sortKeys(entry: unknown): unknown {
    if (Array.isArray(entry)) return entry.map(sortKeys);
    if (entry === null || typeof entry !== "object") return entry;
    return Object.fromEntries(Object.keys(entry).sort().map((key) =>
      [key, sortKeys((entry as Record<string, unknown>)[key])]));
  }
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

function ingredientLine(recipeId: string): CookbookV6IngredientLine {
  return {
    lineId: `${recipeId}:oyster-sauce`,
    name: oldLabel,
    kind: "ingredient",
    amountText: "30",
    unitText: "กรัม",
    sourceDisplayText: "30 กรัม",
    ingredientId: "legacy-oyster-mae-krua",
    ingredientSpecificationId: oldSpecificationId,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: "COST-BASIS-PRIVATE-TASK9",
    decisionStatus: "confirmed_by_owner",
    selectedSource: "owner_confirmation",
    active: true,
  };
}

function affectedRecipe(
  template: CookbookV6Recipe,
  recipeId: string,
  name: string,
  kind: CookbookV6Recipe["kind"],
): CookbookV6Recipe {
  const line = ingredientLine(recipeId);
  return {
    ...structuredClone(template),
    recipeId,
    code: recipeId,
    name,
    kind,
    active: true,
    reviewState: "confirmed_by_owner",
    ingredients: [line],
    blockers: [],
    parentRecipeIds: [],
    workDocuments: {
      prep: {
        stage: "prep",
        scalable: false,
        ingredientLineIds: [line.lineId],
        stepIds: [],
      },
    },
  };
}

async function seedReplacementFixture(request: APIRequestContext): Promise<{
  approvedCookbookBytes: string;
  approvedMasterBytes: string;
  sourceRecipes: Record<"RCP-101" | "SRCP-014", CookbookV6Recipe>;
}> {
  await rm(v6Path, { force: true });
  await rm(revisionLedgerPath, { force: true });
  await writeFile(ingredientMasterPath, pristineMasterBytes, "utf8");
  const response = await request.get(v6Endpoint);
  expect(response.ok()).toBe(true);
  const loaded = await response.json() as LoadedV6;
  const template = loaded.document.recipes[0];
  expect(template).toBeDefined();
  if (template === undefined) throw new Error("Missing isolated Cookbook recipe template");
  loaded.document.recipes = [
    affectedRecipe(template, "RCP-101", "ข้าวหน้าเนื้อทดสอบ", "sellable_menu"),
    affectedRecipe(template, "SRCP-014", "ซอสผัดทดสอบ", "sub_recipe"),
  ];
  loaded.document.generatedAt = "2026-08-12T00:00:00.000Z";
  const saved = await request.put(v6Endpoint, {
    headers: {
      "Content-Type": "application/json",
      "If-Match": `"${loaded.base_sha256}"`,
    },
    data: { base_sha256: loaded.base_sha256, document: loaded.document },
  });
  expect(saved.ok()).toBe(true);

  const currentCookbookResponse = await request.get(v6Endpoint);
  expect(currentCookbookResponse.ok()).toBe(true);
  const currentCookbook = await currentCookbookResponse.json() as LoadedV6;
  const sourceRecipes = {
    "RCP-101": structuredClone(currentCookbook.document.recipes.find(({ recipeId }) =>
      recipeId === "RCP-101")!),
    "SRCP-014": structuredClone(currentCookbook.document.recipes.find(({ recipeId }) =>
      recipeId === "SRCP-014")!),
  };
  const activeMaster = JSON.parse(pristineMasterBytes) as IngredientMasterSnapshot;
  const historicalLedger = materializeCurrentRevisionLedger(
    currentCookbook.document,
    activeMaster,
    currentCookbook.base_sha256,
    "2026-08-11T09:00:00.000Z",
  );
  const seededLedger = await request.put(revisionEndpoint, {
    headers: {
      "Content-Type": "application/json",
      "If-Match": '"null"',
    },
    data: { expected_revision: null, ledger: historicalLedger },
  });
  expect(seededLedger.ok()).toBe(true);

  const master = structuredClone(activeMaster);
  const oldSpecification = master.specifications.find(({ specificationId }) =>
    specificationId === oldSpecificationId);
  expect(oldSpecification).toBeDefined();
  oldSpecification!.status = "inactive";
  master.specifications.push({
    specificationId: "spec-oyster-pending-task9",
    ingredientId: "ing-oyster-sauce",
    label: "ซอสหอยนางรม รออนุมัติ TASK9",
    attributes: {},
    status: "active",
    approvalState: "pending",
  }, {
    specificationId: "spec-oyster-inactive-task9",
    ingredientId: "ing-oyster-sauce",
    label: "ซอสหอยนางรม เลิกใช้ TASK9",
    attributes: {},
    status: "inactive",
    approvalState: "approved",
  });
  master.unitConversions.push({
    conversionId: "conversion-mae-krua-task9",
    specificationId: oldSpecificationId,
    fromUnit: "ขวด",
    toUnit: "กรัม",
    factor: 700,
    sourceReference: "owner-measurement-task9",
    approvalState: "approved",
  }, {
    conversionId: "conversion-gold-label-task9",
    specificationId: newSpecificationId,
    fromUnit: "ขวด",
    toUnit: "กรัม",
    factor: 700,
    sourceReference: "owner-measurement-task9",
    approvalState: "approved",
  });
  await writeFile(ingredientMasterPath, canonicalJson(master), "utf8");

  for (const endpoint of [v6Endpoint, "/__cookbook/ingredient-master", revisionEndpoint]) {
    const boundary = await request.get(endpoint);
    expect(boundary.ok(), `${endpoint}: ${await boundary.text()}`).toBe(true);
  }

  return {
    approvedCookbookBytes: await readFile(v6Path, "utf8"),
    approvedMasterBytes: await readFile(ingredientMasterPath, "utf8"),
    sourceRecipes,
  };
}

async function selectReplacement(page: Page): Promise<void> {
  await page.getByRole("combobox", { name: "วัตถุดิบเดิม" }).selectOption({ label: oldLabel });
  await page.getByRole("combobox", { name: "วัตถุดิบใหม่" }).selectOption({ label: newLabel });
}

async function loadRevisionLedger(request: APIRequestContext): Promise<LoadedLedger> {
  const response = await request.get(revisionEndpoint);
  expect(response.ok()).toBe(true);
  return await response.json() as LoadedLedger;
}

test("creates drafts only for owner-selected affected recipes", async ({ page }) => {
  const { approvedCookbookBytes, approvedMasterBytes, sourceRecipes } =
    await seedReplacementFixture(page.request);
  const browserRequests: Array<{ method: string; url: string }> = [];
  page.on("request", (request) =>
    browserRequests.push({ method: request.method(), url: request.url() }));
  await page.goto("./#/ingredients/replace");
  await expect(page.getByRole("combobox", { name: "วัตถุดิบเดิม" }).locator("option", {
    hasText: oldLabel,
  })).toHaveCount(1);
  await selectReplacement(page);
  await expect(page.getByRole("checkbox", { name: /RCP-101/u })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /SRCP-014/u })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "วัตถุดิบใหม่" }).locator("option", {
    hasText: "ซอสหอยนางรม รออนุมัติ TASK9",
  })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "วัตถุดิบใหม่" }).locator("option", {
    hasText: "ซอสหอยนางรม เลิกใช้ TASK9",
  })).toHaveCount(0);

  await page.getByRole("checkbox", { name: /RCP-101/u }).check();
  await page.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" }).click();
  await expect(page.getByRole("status")).toHaveText(/สร้างร่างสูตร 1 รายการ/u);

  const { ledger } = await loadRevisionLedger(page.request);
  const approved = ledger.records.find(({ recipeId, status }) =>
    recipeId === "RCP-101" && status === "approved");
  const draft = ledger.records.find(({ recipeId, status }) =>
    recipeId === "RCP-101" && status === "draft");
  expect(approved?.snapshot).toEqual(sourceRecipes["RCP-101"]);
  expect(draft).toMatchObject({
    recipeId: "RCP-101",
    status: "draft",
    reason: "ingredient-specification-replacement",
  });
  expect(draft?.snapshot).toEqual({
    ...sourceRecipes["RCP-101"],
    ingredients: sourceRecipes["RCP-101"].ingredients.map((line) =>
      line.lineId === "RCP-101:oyster-sauce" ? {
        ...line,
        name: newLabel,
        ingredientId: null,
        ingredientSpecificationId: newSpecificationId,
        componentRecipeId: null,
      } : line),
  });
  expect(ledger.records.filter(({ recipeId, status }) =>
    recipeId === "SRCP-014" && status === "draft")).toHaveLength(0);

  expect(await readFile(v6Path, "utf8")).toBe(approvedCookbookBytes);
  expect(await readFile(ingredientMasterPath, "utf8")).toBe(approvedMasterBytes);
  expect(browserRequests.filter(({ method, url }) => {
    const parsed = new URL(url);
    const loopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
    if (!loopback) return true;
    if (method === "GET" || method === "HEAD") return false;
    return method !== "PUT" || parsed.pathname !== revisionEndpoint;
  })).toEqual([]);
});

test("rejects a stale replacement transaction without a partial draft", async ({ page }) => {
  const { approvedCookbookBytes, approvedMasterBytes } =
    await seedReplacementFixture(page.request);
  await page.goto("./#/ingredients/replace");
  await selectReplacement(page);
  await page.getByRole("checkbox", { name: /RCP-101/u }).check();
  await page.getByRole("checkbox", { name: /SRCP-014/u }).check();

  const beforeCompetingWrite = await loadRevisionLedger(page.request);
  expect(beforeCompetingWrite.revision).not.toBeNull();
  const source = beforeCompetingWrite.ledger.records[0];
  expect(source).toBeDefined();
  if (source === undefined) throw new Error("Missing source revision for competing append");
  const competingRecipeId = "RCP-COMPETING";
  const competingSnapshot = structuredClone(source.snapshot);
  competingSnapshot.recipeId = competingRecipeId;
  competingSnapshot.code = competingRecipeId;
  competingSnapshot.name = "สูตรทดสอบการเขียนพร้อมกัน";
  const competingWrite = await page.request.put(revisionEndpoint, {
    headers: {
      "Content-Type": "application/json",
      "If-Match": `"${beforeCompetingWrite.revision!}"`,
    },
    data: {
      expected_revision: beforeCompetingWrite.revision,
      ledger: {
        ...beforeCompetingWrite.ledger,
        generatedAt: "2026-08-12T00:00:01.000Z",
        records: [
          ...beforeCompetingWrite.ledger.records,
          {
            revisionId: `current:${"e".repeat(64)}:${encodeURIComponent(competingRecipeId)}`,
            recipeId: competingRecipeId,
            revisionNumber: 1,
            status: "draft",
            createdAt: "2026-08-12T00:00:01.000Z",
            reason: "current-v6-baseline",
            parentRevisionId: null,
            snapshot: competingSnapshot,
          },
        ],
      },
    },
  });
  expect(competingWrite.ok()).toBe(true);
  const ledgerBefore = await readFile(revisionLedgerPath, "utf8");

  await page.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" }).click();
  await expect(page.getByRole("alert")).toHaveText(/ข้อมูลอาจมีการเปลี่ยนแปลง/u);
  expect(await readFile(revisionLedgerPath, "utf8")).toBe(ledgerBefore);
  const ledgerAfter = (await loadRevisionLedger(page.request)).ledger;
  expect(ledgerAfter.records.filter(({ recipeId, status }) =>
    (recipeId === "RCP-101" || recipeId === "SRCP-014") && status === "draft"))
    .toHaveLength(0);
  expect(await readFile(v6Path, "utf8")).toBe(approvedCookbookBytes);
  expect(await readFile(ingredientMasterPath, "utf8")).toBe(approvedMasterBytes);
});
