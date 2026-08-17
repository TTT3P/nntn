import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ARTIFACT_DEFINITIONS,
  createDirectoryArtifactStore,
  importCookbookArtifacts,
  writeArtifactReceipt,
} from "./cookbook-artifact-tools.mjs";

const scriptPath = fileURLToPath(import.meta.url);

export function parseImportArguments(argv) {
  const values = parseFlags(argv);
  const targetEnvironment = required(values, "target-environment");
  const storeRoot = required(values, "store-root");
  const receiptOutput = required(values, "receipt-output");
  const mode = required(values, "mode");
  if (mode !== "seed" && mode !== "restore") throw new Error("INVALID_IMPORT_MODE");
  return {
    targetEnvironment,
    storeRoot,
    receiptOutput,
    mode,
    productionConfirmation: values.get("production-confirmation"),
    restoreConfirmation: values.get("restore-confirmation"),
    sources: ARTIFACT_DEFINITIONS.map(({ id }) => ({
      id,
      path: required(values, `${id}-path`),
      expectedSha256: required(values, `${id}-sha256`),
    })),
  };
}

export async function runImportCli(argv) {
  const options = parseImportArguments(argv);
  const store = await createDirectoryArtifactStore(options.storeRoot);
  const receipt = await importCookbookArtifacts({ ...options, store });
  await writeArtifactReceipt(options.receiptOutput, receipt);
  return receipt;
}

async function isDirectExecution() {
  if (process.argv[1] === undefined) return false;
  try {
    return await realpath(resolve(process.argv[1])) === await realpath(scriptPath);
  } catch {
    return false;
  }
}

function parseFlags(argv) {
  const values = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (typeof flag !== "string" || !flag.startsWith("--") || value === undefined || value.startsWith("--")) {
      throw new Error(`INVALID_ARGUMENT:${String(flag)}`);
    }
    const key = flag.slice(2);
    if (values.has(key)) throw new Error(`DUPLICATE_ARGUMENT:${key}`);
    values.set(key, value);
  }
  return values;
}

function required(values, key) {
  const value = values.get(key);
  if (value === undefined || value.length === 0) throw new Error(`MISSING_ARGUMENT:${key}`);
  return value;
}

if (await isDirectExecution()) {
  try {
    const receipt = await runImportCli(process.argv.slice(2));
    console.log(JSON.stringify({
      targetEnvironment: receipt.targetEnvironment,
      mode: receipt.mode,
      setSha256: receipt.setSha256,
      actions: receipt.actions,
    }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
