import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { exportLegacyCookbook } from "./export-legacy-cookbook-readonly.mjs";

const FIXTURES = {
  recipes: [
    { id: 1, rcp_code: "RCP-001", is_active: true },
    { id: 2, rcp_code: "PKG-001", is_active: false },
    { id: 3, rcp_code: "RCP-003", category: "เซ็ต/ดีล" },
  ],
  bom_items: [{ id: 10, recipe_id: 1, qty_g: 7.5, unit: "g" }],
  ingredients: [{ id: 20, name: "น้ำปลา", is_active: false }],
  sop_steps: [{ id: 30, recipe_id: 1, version: 2, steps_freeform: "ขั้นตอนเดิม" }],
};

async function fixtureServer() {
  const requests = [];
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const url = new URL(request.url, "http://127.0.0.1");
      const table = url.pathname.split("/").at(-1);
      const offset = Number(url.searchParams.get("offset"));
      const limit = Number(url.searchParams.get("limit"));
      const rows = FIXTURES[table].slice(offset, offset + limit);
      requests.push({
        method: request.method,
        headers: request.headers,
        body: Buffer.concat(chunks).toString("utf8"),
        table,
        offset,
        limit,
        select: url.searchParams.get("select"),
        order: url.searchParams.get("order"),
      });
      response.writeHead(200, {
        "content-type": "application/json",
        "content-range": `${offset}-${offset + Math.max(0, rows.length - 1)}/${FIXTURES[table].length}`,
      });
      response.end(JSON.stringify(rows));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    close: () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  };
}

test("exports every raw row through GET-only cookingbook-profile pagination", async () => {
  const fixture = await fixtureServer();
  try {
    const result = await exportLegacyCookbook({
      baseUrl: fixture.baseUrl,
      apiKey: "fixture-secret-key",
      accessToken: "fixture-user-jwt",
      pageSize: 2,
    });

    assert.deepEqual(result.tables, FIXTURES);
    assert.deepEqual(result.counts, { recipes: 3, bom_items: 1, ingredients: 1, sop_steps: 1 });
    assert.deepEqual(
      fixture.requests.filter(({ table }) => table === "recipes").map(({ offset }) => offset),
      [0, 2],
    );
    assert.equal(fixture.requests.every(({ method }) => method === "GET"), true);
    assert.equal(fixture.requests.every(({ body }) => body === ""), true);
    assert.equal(fixture.requests.every(({ headers }) => headers["accept-profile"] === "cookingbook"), true);
    assert.equal(fixture.requests.every(({ headers }) => headers.apikey === "fixture-secret-key"), true);
    assert.equal(fixture.requests.every(({ headers }) => headers.authorization === "Bearer fixture-user-jwt"), true);
    assert.equal(fixture.requests.every(({ select, order }) => select === "*" && order === "id.asc"), true);
    assert.equal(result.requests.every(({ responseBody, responseSha256 }) =>
      typeof responseBody === "string" && /^[a-f0-9]{64}$/u.test(responseSha256)), true);
    assert.equal(JSON.stringify(result).includes("fixture-secret-key"), false);
    assert.equal(JSON.stringify(result).includes("fixture-user-jwt"), false);
  } finally {
    await fixture.close();
  }
});

test("rejects a non-loopback insecure endpoint", async () => {
  await assert.rejects(
    () => exportLegacyCookbook({ baseUrl: "http://example.com", apiKey: "secret" }),
    /SUPABASE_URL_MUST_USE_HTTPS/u,
  );
});
