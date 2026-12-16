import { createHash } from "node:crypto";
import { copyFile, lstat, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const scriptPath = fileURLToPath(import.meta.url);
const defaultModuleRoot = resolve(dirname(scriptPath), "..");
const vaultDirectoryName = "cookbook-v6-e2e-vault";
const v4RelativePath = "Operations/CookBook/sot/v4-2026-08-05/source/kitchen-sot-first-set-v2.json";
const manifestRelativePath = "Operations/CookBook/sot/v4-2026-08-05/SHA256SUMS.txt";
const v5RelativePath = "Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json";
const v6RelativePath = "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json";
const ingredientMasterRelativePath = "Operations/CookBook/ingredients/ingredient-master.json";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function isMissing(error) {
  return typeof error === "object" && error !== null && error.code === "ENOENT";
}

async function fileShaOrNull(path) {
  try {
    return sha256(await readFile(path));
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function requireCanonicalDirectory(path, label) {
  const metadata = await lstat(path);
  if (metadata.isSymbolicLink() || !metadata.isDirectory() || await realpath(path) !== path) {
    throw new Error(`Refusing noncanonical ${label}: ${path}`);
  }
}

async function requireCanonicalExistingVault(vaultRoot, cacheRoot) {
  let metadata;
  try {
    metadata = await lstat(vaultRoot);
  } catch (error) {
    if (isMissing(error)) return;
    throw error;
  }
  if (metadata.isSymbolicLink() || !metadata.isDirectory()) {
    throw new Error(`Refusing noncanonical existing Cookbook V6 test vault: ${vaultRoot}`);
  }
  const canonicalVaultRoot = await realpath(vaultRoot);
  if (canonicalVaultRoot !== vaultRoot || dirname(canonicalVaultRoot) !== cacheRoot) {
    throw new Error(`Refusing noncanonical existing Cookbook V6 test vault: ${vaultRoot}`);
  }
}

function expectedV4Sha(manifest) {
  for (const line of manifest.split(/\r?\n/u)) {
    const match = /^([a-fA-F0-9]{64}) [ *](.+)$/u.exec(line);
    if (match?.[2] === "source/kitchen-sot-first-set-v2.json") return match[1].toLowerCase();
  }
  throw new Error("V4 checksum entry is missing");
}

async function canonicalIngredientMasterFixture() {
  const loader = await createServer({
    root: defaultModuleRoot,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  try {
    const [{ makeIngredientMasterSnapshot }, { serializeIngredientMaster }] = await Promise.all([
      loader.ssrLoadModule("/src/test/ingredientBuilders.ts"),
      loader.ssrLoadModule("/src/domain/ingredients/ingredientMigrationReport.ts"),
    ]);
    const snapshot = makeIngredientMasterSnapshot();
    snapshot.ingredients = [
      {
        ingredientId: "ing-water",
        primaryName: "น้ำ",
        category: "water",
        status: "active",
        costingState: "requires_specification",
      },
      {
        ingredientId: "ing-oyster-sauce",
        primaryName: "ซอสหอยนางรม",
        category: "seasoning",
        status: "active",
        costingState: "requires_specification",
      },
    ];
    snapshot.specifications = [
      {
        specificationId: "spec-water-generic",
        ingredientId: "ing-water",
        label: "น้ำเปล่า",
        attributes: {},
        status: "active",
        approvalState: "approved",
      },
      {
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
      },
      {
        specificationId: "spec-oyster-gold-label",
        ingredientId: "ing-oyster-sauce",
        label: "ซอสหอยนางรม ตราฉลากทอง",
        attributes: { brand: "ตราฉลากทอง" },
        status: "active",
        approvalState: "approved",
      },
    ];
    snapshot.legacySourceRecords = [];
    snapshot.aliases = [];
    snapshot.redirects = [];
    snapshot.mappings = [{
      mappingId: "MAPPING-PRIVATE-TASK6",
      specificationId: "spec-oyster-mae-krua",
      stockItemId: "SKU-PRIVATE-TASK6",
      approvalState: "approved",
    }];
    snapshot.unitConversions = [];
    snapshot.usableYields = [];
    snapshot.costObservations = [{
      observationId: "COST-PRIVATE-TASK6",
      specificationId: "spec-oyster-mae-krua",
      stockItemId: "SKU-PRIVATE-TASK6",
      price: 987654.32,
      currency: "THB",
      purchaseQuantity: 1,
      purchaseUnit: "แพ็กเกจลับ TASK6 3.2 ลิตร",
      effectiveAt: "2026-08-01T00:00:00.000Z",
      recordedAt: "2026-08-11T00:00:00.000Z",
      sourceReference: "PRICE-SOURCE-PRIVATE-TASK6",
      approvalState: "approved",
    }];
    snapshot.reconciliationDecisions = [];
    snapshot.recipeLineLinks = [];
    return serializeIngredientMaster(snapshot);
  } finally {
    await loader.close();
  }
}

export async function prepareCookbookV6TestVault(options = {}) {
  const moduleRoot = resolve(options.moduleRoot ?? defaultModuleRoot);
  const sourceVaultRoot = resolve(options.sourceVaultRoot ?? resolve(moduleRoot, "../../../../../..", "vault/nntn"));
  const nodeModulesRoot = resolve(moduleRoot, "node_modules");
  const cacheRoot = resolve(nodeModulesRoot, ".cache");
  const vaultRoot = resolve(cacheRoot, vaultDirectoryName);
  await requireCanonicalDirectory(moduleRoot, "Cookbook module root");
  await requireCanonicalDirectory(nodeModulesRoot, "Cookbook node_modules directory");
  await requireCanonicalDirectory(sourceVaultRoot, "source vault");
  if (cacheRoot !== resolve(moduleRoot, "node_modules/.cache")) {
    throw new Error("Refusing a Cookbook cache path outside the canonical module root");
  }
  try {
    await requireCanonicalDirectory(cacheRoot, "Cookbook cache directory");
  } catch (error) {
    if (!isMissing(error)) throw error;
    await mkdir(cacheRoot);
    await requireCanonicalDirectory(cacheRoot, "Cookbook cache directory");
  }
  if (relative(cacheRoot, vaultRoot) !== vaultDirectoryName) {
    throw new Error("Refusing a Cookbook V6 test vault outside node_modules/.cache");
  }
  await requireCanonicalExistingVault(vaultRoot, cacheRoot);

  const realV4Path = resolve(sourceVaultRoot, v4RelativePath);
  const realManifestPath = resolve(sourceVaultRoot, manifestRelativePath);
  const realV5Path = resolve(sourceVaultRoot, v5RelativePath);
  const realV6Path = resolve(sourceVaultRoot, v6RelativePath);
  const [v4Bytes, manifest, v5Bytes, realV6Before] = await Promise.all([
    readFile(realV4Path),
    readFile(realManifestPath, "utf8"),
    readFile(realV5Path),
    fileShaOrNull(realV6Path),
  ]);
  const v4Sha256 = sha256(v4Bytes);
  if (v4Sha256 !== expectedV4Sha(manifest)) throw new Error("V4 checksum mismatch");

  await rm(vaultRoot, { recursive: true, force: true });
  await mkdir(vaultRoot);
  await requireCanonicalDirectory(vaultRoot, "Cookbook V6 test vault");
  for (const relativePath of [v4RelativePath, manifestRelativePath, v5RelativePath]) {
    const target = resolve(vaultRoot, relativePath);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(resolve(sourceVaultRoot, relativePath), target);
  }
  const ingredientMasterPath = resolve(vaultRoot, ingredientMasterRelativePath);
  await mkdir(dirname(ingredientMasterPath), { recursive: true });
  await writeFile(ingredientMasterPath, await canonicalIngredientMasterFixture(), "utf8");
  const isolatedV6Path = resolve(vaultRoot, v6RelativePath);
  if (await fileShaOrNull(isolatedV6Path) !== null) throw new Error("Isolated V6 must start absent");
  const realV6After = await fileShaOrNull(realV6Path);
  if (realV6After !== realV6Before) throw new Error("Real V6 changed while preparing isolated vault");

  return {
    moduleRoot,
    vaultRoot,
    v4Sha256,
    v5Sha256: sha256(v5Bytes),
    realV6Sha256: realV6After,
  };
}

async function isDirectExecution() {
  if (process.argv[1] === undefined) return false;
  try {
    return await realpath(resolve(process.argv[1])) === await realpath(scriptPath);
  } catch {
    return false;
  }
}

if (await isDirectExecution()) {
  const result = await prepareCookbookV6TestVault();
  console.log(`Prepared isolated Cookbook V6 test vault at ${relative(result.moduleRoot, result.vaultRoot)}`);
  console.log(`V4 SHA-256 ${result.v4Sha256}`);
  console.log(`V5 SHA-256 ${result.v5Sha256}`);
  console.log(result.realV6Sha256 === null ? "Real V6 remains absent" : `Real V6 unchanged ${result.realV6Sha256}`);
}
