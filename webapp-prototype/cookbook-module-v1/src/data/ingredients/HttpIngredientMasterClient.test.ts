import { describe, expect, test, vi } from "vitest";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import {
  HttpIngredientMasterClient,
  IngredientMasterHttpError,
} from "./HttpIngredientMasterClient.ts";
import { INGREDIENT_MASTER_ENDPOINT } from "./IngredientMasterClient.ts";

const revision = "d".repeat(64);

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("HttpIngredientMasterClient", () => {
  test("loads canonical Ingredient Master data through the GET-only local endpoint", async () => {
    const snapshot = makeIngredientMasterSnapshot();
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(200, { snapshot, revision }));

    await expect(new HttpIngredientMasterClient(fetcher).load()).resolves.toEqual({
      snapshot,
      revision,
    });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(INGREDIENT_MASTER_ENDPOINT, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  });

  test("preserves the missing-artifact response", async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(404, {
      code: "INGREDIENT_MASTER_NOT_FOUND",
    }));

    await expect(new HttpIngredientMasterClient(fetcher).load()).rejects.toMatchObject({
      name: "IngredientMasterHttpError",
      status: 404,
      code: "INGREDIENT_MASTER_NOT_FOUND",
    });
  });

  test("rejects malformed JSON without exposing response contents", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(
      "<html>/Users/operator/private-vault/ingredient-master.json</html>",
      { status: 200, headers: { "Content-Type": "text/html" } },
    ));

    const error = await new HttpIngredientMasterClient(fetcher).load()
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({
      name: "IngredientMasterHttpError",
      status: 200,
      code: "INVALID_RESPONSE",
    });
    expect(String(error)).not.toContain("private-vault");
  });

  test("rejects a response whose snapshot fails the canonical parser", async () => {
    const invalidSnapshot = structuredClone(makeIngredientMasterSnapshot()) as unknown as Record<string, unknown>;
    invalidSnapshot.schemaVersion = "unexpected";
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(200, {
      snapshot: invalidSnapshot,
      revision,
    }));

    await expect(new HttpIngredientMasterClient(fetcher).load()).rejects.toMatchObject({
      name: "IngredientMasterHttpError",
      status: 200,
      code: "INVALID_RESPONSE",
    });
  });

  test.each([
    ["missing revision", { snapshot: makeIngredientMasterSnapshot() }],
    ["invalid revision", { snapshot: makeIngredientMasterSnapshot(), revision: "not-a-sha" }],
  ])("rejects a successful response with %s", async (_case, body) => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse(200, body));

    await expect(new HttpIngredientMasterClient(fetcher).load()).rejects.toMatchObject({
      name: "IngredientMasterHttpError",
      status: 200,
      code: "INVALID_RESPONSE",
    });
  });

  test("turns network failure into a named sanitized error", async () => {
    const fetcher = vi.fn().mockRejectedValue(
      new Error("connect ECONNREFUSED /Users/operator/private-vault/ingredient-master.json"),
    );

    const error = await new HttpIngredientMasterClient(fetcher).load()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(IngredientMasterHttpError);
    expect(error).toMatchObject({
      name: "IngredientMasterHttpError",
      status: 0,
      code: "NETWORK_ERROR",
    });
    expect(String(error)).not.toContain("private-vault");
  });
});
