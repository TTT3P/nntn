import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createDirectoryArtifactStore,
  exportCookbookArtifacts,
  writeArtifactReceipt,
} from "./cookbook-artifact-tools.mjs";

const scriptPath = fileURLToPath(import.meta.url);

export function parseExportArguments(argv) {
  const values = parseFlags(argv);
  return {
    targetEnvironment: required(values, "target-environment"),
    storeRoot: required(values, "store-root"),
    outputRoot: required(values, "output-root"),
    receiptOutput: required(values, "receipt-output"),
    productionConfirmation: values.get("production-confirmation"),
  };
}

export async function runExportCli(argv) {
  const options = parseExportArguments(argv);
  const store = await createDirectoryArtifactStore(options.storeRoot);
  const receipt = await exportCookbookArtifacts({ ...options, store });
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
    const receipt = await runExportCli(process.argv.slice(2));
    console.log(JSON.stringify({
      targetEnvironment: receipt.targetEnvironment,
      setSha256: receipt.setSha256,
      artifacts: receipt.artifacts,
    }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
