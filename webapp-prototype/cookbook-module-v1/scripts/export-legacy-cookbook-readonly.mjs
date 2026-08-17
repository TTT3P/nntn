import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TABLES = ["recipes", "bom_items", "ingredients", "sop_steps"];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function validateEndpoint(baseUrl) {
  const url = new URL(baseUrl);
  const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
    throw new Error("SUPABASE_URL_MUST_USE_HTTPS");
  }
  return url.toString().replace(/\/$/u, "");
}

async function readTable({ baseUrl, apiKey, accessToken, table, pageSize, fetchImpl }) {
  const rows = [];
  const requests = [];
  for (let offset = 0; ; offset += pageSize) {
    const url = new URL(`${baseUrl}/rest/v1/${table}`);
    url.searchParams.set("select", "*");
    url.searchParams.set("order", "id.asc");
    url.searchParams.set("limit", String(pageSize));
    url.searchParams.set("offset", String(offset));
    const response = await fetchImpl(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Accept-Profile": "cookingbook",
        apikey: apiKey,
        Authorization: `Bearer ${accessToken ?? apiKey}`,
      },
    });
    const responseBytes = new Uint8Array(await response.arrayBuffer());
    if (!response.ok) throw new Error(`LEGACY_EXPORT_HTTP_${response.status}:${table}`);
    const responseBody = new TextDecoder("utf-8", { fatal: true }).decode(responseBytes);
    const page = JSON.parse(responseBody);
    if (!Array.isArray(page)) throw new Error(`INVALID_LEGACY_EXPORT_PAGE:${table}`);
    rows.push(...page);
    requests.push({
      table,
      method: "GET",
      requestPath: `${url.pathname}${url.search}`,
      offset,
      limit: pageSize,
      status: response.status,
      contentRange: response.headers.get("content-range"),
      responseByteLength: responseBytes.byteLength,
      responseSha256: sha256(responseBytes),
      responseBody,
    });
    if (page.length < pageSize) break;
  }
  return { rows, requests };
}

export async function exportLegacyCookbook({
  baseUrl,
  apiKey,
  accessToken,
  pageSize = 1000,
  fetchImpl = fetch,
}) {
  const endpoint = validateEndpoint(baseUrl);
  if (typeof apiKey !== "string" || apiKey.length === 0) throw new Error("SUPABASE_KEY_REQUIRED");
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000) {
    throw new Error("INVALID_PAGE_SIZE");
  }

  const tables = {};
  const requests = [];
  for (const table of TABLES) {
    const result = await readTable({
      baseUrl: endpoint,
      apiKey,
      accessToken,
      table,
      pageSize,
      fetchImpl,
    });
    tables[table] = result.rows;
    requests.push(...result.requests);
  }
  return {
    schemaVersion: 1,
    profile: "cookingbook",
    counts: Object.fromEntries(TABLES.map((table) => [table, tables[table].length])),
    tableSha256: Object.fromEntries(TABLES.map((table) => [
      table,
      sha256(Buffer.from(JSON.stringify(tables[table]), "utf8")),
    ])),
    tables,
    requests,
  };
}

function parseArgs(args) {
  if (args.length !== 2 || args[0] !== "--output" || !args[1]) {
    throw new Error("Usage: export-legacy-cookbook-readonly.mjs --output <path>");
  }
  return resolve(args[1]);
}

async function main() {
  const outputPath = parseArgs(process.argv.slice(2));
  const baseUrl = process.env.SUPABASE_URL;
  const apiKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY;
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
  if (!baseUrl || !apiKey) throw new Error("SUPABASE_URL_AND_KEY_REQUIRED");
  const result = await exportLegacyCookbook({ baseUrl, apiKey, accessToken });
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) await main();
