import { readFile, writeFile } from "node:fs/promises";

const SOURCE_SECTIONS = new Map([
  ["## เมนู (menu)", "sellable_menu"],
  ["## เตรียม (prep)", "prepared_recipe"],
  ["## สูตรย่อย (sub)", "sub_recipe"],
]);

function sectionKind(line) {
  for (const [prefix, kind] of SOURCE_SECTIONS) {
    if (line.startsWith(prefix)) return kind;
  }
  return null;
}

function parseBomLineCount(text) {
  if (text === "❌ ไม่มี") return null;
  const match = /^(\d+) แถว$/u.exec(text);
  if (match === null) throw new Error(`Unsupported BOM count: ${text}`);
  return Number.parseInt(match[1], 10);
}

export function buildRecipeCatalog(markdown) {
  const entries = [];
  let kind = null;
  for (const line of markdown.split(/\r?\n/u)) {
    if (line.startsWith("## ไม่นับ")) break;
    const nextKind = sectionKind(line);
    if (nextKind !== null) {
      kind = nextKind;
      continue;
    }
    if (kind === null || !line.startsWith("| ⬜ |")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length !== 5) throw new Error(`Unsupported catalog row: ${line}`);
    const [, code, name, bom, method] = cells;
    entries.push({
      code,
      name,
      kind,
      legacyBomLineCount: parseBomLineCount(bom),
      legacyMethodAvailable: method !== "❌ ไม่มี",
    });
  }

  const kindCounts = Object.groupBy(entries, (entry) => entry.kind);
  if (
    entries.length !== 85 ||
    kindCounts.sellable_menu?.length !== 51 ||
    kindCounts.prepared_recipe?.length !== 33 ||
    kindCounts.sub_recipe?.length !== 1 ||
    new Set(entries.map(({ code }) => code)).size !== entries.length
  ) {
    throw new Error("Catalog totals do not match the approved 85-recipe index");
  }
  return entries;
}

async function main() {
  const [sourcePath, outputPath] = process.argv.slice(2);
  if (!sourcePath || !outputPath) {
    throw new Error("Usage: build-recipe-catalog.mjs <source-index.md> <output.json>");
  }
  const markdown = await readFile(sourcePath, "utf8");
  const entries = buildRecipeCatalog(markdown);
  await writeFile(outputPath, `${JSON.stringify(entries, null, 2)}\n`, "utf8");
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  await main();
}
