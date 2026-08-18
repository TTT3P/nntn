import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function parseArgs(argv) {
  const options = {};
  const optionNames = new Map([
    ["--input", "input"],
    ["--output", "output"],
    ["--expected-sha256", "expectedSha256"],
  ]);
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    const optionName = optionNames.get(flag);
    if (optionName === undefined || value === undefined || value.startsWith("--")) {
      throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    }
    if (options[optionName] !== undefined) throw new Error(`DUPLICATE_ARGUMENT:${flag}`);
    options[optionName] = optionName === "expectedSha256" ? value : resolve(value);
  }
  if (options.input === undefined) throw new Error("MISSING_ARGUMENT:--input");
  if (options.output === undefined) throw new Error("MISSING_ARGUMENT:--output");
  if (options.expectedSha256 === undefined) throw new Error("MISSING_ARGUMENT:--expected-sha256");
  if (!/^[a-f0-9]{64}$/u.test(options.expectedSha256)) throw new Error("INVALID_ARGUMENT:--expected-sha256");
  return options;
}

function parseCandidate(bytes) {
  const value = JSON.parse(bytes.toString("utf8"));
  if (value === null || typeof value !== "object" || Array.isArray(value) ||
    value.schemaVersion !== "6.0.0" || !Array.isArray(value.recipes)) {
    throw new Error("INVALID_PREVIEW_COOKBOOK_DOCUMENT");
  }
  return value;
}

export async function writePreviewCookbookDocument(options) {
  const inputBytes = await readFile(options.input);
  const baseSha256 = createHash("sha256").update(inputBytes).digest("hex");
  if (baseSha256 !== options.expectedSha256) {
    throw new Error(`PREVIEW_SOURCE_SHA_MISMATCH:${baseSha256}`);
  }
  const document = parseCandidate(inputBytes);
  const output = {
    document,
    base_sha256: baseSha256,
    origin: "v6-draft",
    path: "preview/current-v6.json",
  };
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, `${JSON.stringify(output)}\n`, "utf8");
  return { baseSha256, recipes: document.recipes.length };
}

export async function runPreviewCookbookDocumentCli(argv) {
  return writePreviewCookbookDocument(parseArgs(argv));
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? "")).href) {
  runPreviewCookbookDocumentCli(process.argv.slice(2)).then((result) => {
    process.stdout.write(`${JSON.stringify(result)}\n`);
  }).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
