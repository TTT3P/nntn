import { expect, test, vi } from "vitest";
import type { CookbookV6Document } from "../domain/cookbookV6/types";
import { CookbookDocumentHttpError } from "./CookbookDocumentClient";
import { PreviewCookbookDocumentClient } from "./PreviewCookbookDocumentClient";

const document: CookbookV6Document = {
  schemaVersion: "6.0.0",
  generatedAt: "2026-08-18T00:00:00.000Z",
  derivedFrom: {
    v5Path: "Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json",
    v5Sha256: "a".repeat(64),
    catalogSha256: "b".repeat(64),
  },
  recipes: [],
};

test("loads the explicit same-origin preview document without enabling writes", async () => {
  const fetcher = vi.fn(async () => new Response(JSON.stringify({
    document,
    base_sha256: "c".repeat(64),
    origin: "v6-draft",
    path: "preview/current-v6.json",
  })));
  const client = new PreviewCookbookDocumentClient(
    "/nntn-cookbook/current-v6.json",
    fetcher,
  );

  await expect(client.load()).resolves.toMatchObject({ document, origin: "v6-draft" });
  expect(fetcher).toHaveBeenCalledWith("/nntn-cookbook/current-v6.json", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  await expect(client.save(document, "c".repeat(64))).rejects.toMatchObject({
    name: "CookbookDocumentHttpError",
    status: 405,
    code: "READ_ONLY_PREVIEW",
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test.each([
  "https://example.com/current-v6.json",
  "//example.com/current-v6.json",
  "/outside/current-v6.json",
  "/nntn-cookbook/other.json",
  "/nntn-cookbook/current-v6.txt",
  "/nntn-cookbook/current-v6.json?draft=1",
])("rejects preview document locations outside the static Cookbook boundary: %s", (url) => {
  expect(() => new PreviewCookbookDocumentClient(url, vi.fn())).toThrow(CookbookDocumentHttpError);
});
