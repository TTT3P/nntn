import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const IGNORED_NAMES = new Set([".DS_Store"]);

const AUTHORITY_RANK = {
  kitchen_scan: 2,
  handwriting_transcript: 2,
  owner_docx: 3,
  compiled_reference: 4,
  revision_ledger: 4,
  derived_baseline: 5,
};

function compareText(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function toPosix(path) {
  return path.split(sep).join("/");
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function shouldIgnore(name) {
  return IGNORED_NAMES.has(name) || name.startsWith("~$");
}

function mediaTypeFor(path) {
  switch (extname(path).toLowerCase()) {
    case ".docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case ".xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case ".pdf":
      return "application/pdf";
    case ".md":
      return "text/markdown";
    case ".json":
      return "application/json";
    case ".txt":
      return "text/plain";
    default:
      return "application/octet-stream";
  }
}

function sourceClassFor(relativePath) {
  const extension = extname(relativePath).toLowerCase();
  if (relativePath.startsWith("true-originals/_inbox/")) {
    if (extension === ".docx") return "owner_docx";
    if (extension === ".pdf") return "kitchen_scan";
    return "revision_ledger";
  }
  if (relativePath.startsWith("original-scan/")) {
    if (extension === ".pdf") return "kitchen_scan";
    if (extension === ".md" && basename(relativePath).includes("ถอดลายมือ")) {
      return "handwriting_transcript";
    }
    return "compiled_reference";
  }
  if (relativePath.startsWith("true-originals/skeletons/") ||
    /^sot\/v[456](?:-|\/)/u.test(relativePath)) {
    return "derived_baseline";
  }
  if (!relativePath.includes("/") && extension === ".pdf") return "compiled_reference";
  return "revision_ledger";
}

async function listFiles(root) {
  const paths = [];
  async function visit(directory) {
    const directoryEntries = await readdir(directory, { withFileTypes: true });
    directoryEntries.sort((left, right) => compareText(left.name, right.name));
    for (const entry of directoryEntries) {
      if (shouldIgnore(entry.name)) continue;
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) paths.push(path);
    }
  }
  await visit(root);
  return paths;
}

function countEntries(entries) {
  const trueOriginClasses = new Set(["owner_docx", "kitchen_scan", "handwriting_transcript"]);
  const referenceClasses = new Set(["compiled_reference", "revision_ledger"]);
  return {
    totalFiles: entries.length,
    trueOriginCandidates: entries.filter(({ sourceClass }) => trueOriginClasses.has(sourceClass)).length,
    referenceDocuments: entries.filter(({ sourceClass }) => referenceClasses.has(sourceClass)).length,
    frozenBaselines: entries.filter(({ sourceClass }) => sourceClass === "derived_baseline").length,
  };
}

function duplicateGroups(entries) {
  const pathsBySha = new Map();
  for (const entry of entries) {
    const paths = pathsBySha.get(entry.sha256) ?? [];
    paths.push(entry.relativePath);
    pathsBySha.set(entry.sha256, paths);
  }
  return [...pathsBySha]
    .filter(([, paths]) => paths.length > 1)
    .map(([hash, paths]) => ({ sha256: hash, relativePaths: paths.toSorted(compareText) }))
    .toSorted((left, right) => compareText(left.sha256, right.sha256));
}

async function catalogBinding(catalogPath) {
  const bytes = await readFile(catalogPath);
  let catalog;
  try {
    catalog = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Error("INVALID_CATALOG_JSON");
  }
  if (!Array.isArray(catalog)) throw new Error("INVALID_CATALOG_JSON");
  return {
    fileName: basename(catalogPath),
    byteLength: bytes.byteLength,
    sha256: sha256(bytes),
    recipeCount: catalog.length,
  };
}

export async function inventoryCookbookOrigins({ root, catalogPath }) {
  const resolvedRoot = resolve(root);
  const resolvedCatalogPath = resolve(catalogPath);
  if (!(await stat(resolvedRoot)).isDirectory()) throw new Error("ORIGIN_ROOT_NOT_DIRECTORY");

  const paths = await listFiles(resolvedRoot);
  const entries = [];
  for (const path of paths) {
    const relativePath = toPosix(relative(resolvedRoot, path));
    const bytes = await readFile(path);
    const sourceClass = sourceClassFor(relativePath);
    entries.push({
      sourceId: `source-${sha256(Buffer.from(relativePath, "utf8")).slice(0, 20)}`,
      relativePath,
      mediaType: mediaTypeFor(relativePath),
      byteLength: bytes.byteLength,
      sha256: sha256(bytes),
      sourceClass,
      authorityRank: AUTHORITY_RANK[sourceClass],
    });
  }
  entries.sort((left, right) => compareText(left.relativePath, right.relativePath));

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const bytes = await readFile(resolve(resolvedRoot, entry.relativePath));
    if (bytes.byteLength !== entry.byteLength || sha256(bytes) !== entry.sha256) {
      throw new Error(`SOURCE_CHANGED_DURING_INVENTORY: ${entry.relativePath}`);
    }
  }

  return {
    schemaVersion: 1,
    catalog: await catalogBinding(resolvedCatalogPath),
    counts: countEntries(entries),
    duplicateShaGroups: duplicateGroups(entries),
    entries,
  };
}

export function serializeOriginManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function parseInventoryArgs(args) {
  const values = {};
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!["--root", "--catalog", "--output"].includes(flag) || !value) {
      throw new Error("Usage: --root <path> --catalog <path> --output <path>");
    }
    if (values[flag] !== undefined) throw new Error(`Duplicate argument: ${flag}`);
    values[flag] = value;
  }
  if (!values["--root"] || !values["--catalog"] || !values["--output"]) {
    throw new Error("--root, --catalog and --output are required");
  }
  return {
    root: values["--root"],
    catalogPath: values["--catalog"],
    outputPath: values["--output"],
  };
}

async function main() {
  const { root, catalogPath, outputPath } = parseInventoryArgs(process.argv.slice(2));
  const manifest = await inventoryCookbookOrigins({ root, catalogPath });
  await mkdir(dirname(resolve(outputPath)), { recursive: true });
  await writeFile(resolve(outputPath), serializeOriginManifest(manifest), "utf8");
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) await main();
