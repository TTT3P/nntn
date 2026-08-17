import { describe, expect, test } from "vitest";
import fixture from "../../data/fixtures/first-set.json";
import { InMemoryKitchenSotDocumentStore } from "../../test/InMemoryKitchenSotDocumentStore.ts";
import { buildV5Draft } from "./kitchenSotEdits.ts";
import { parseKitchenSotDocument } from "./kitchenSotDocument.ts";
import { serializeKitchenSotDocument, sha256Hex } from "./kitchenSotSerialization.ts";
import { KitchenSotGateway, KitchenSotGatewayError } from "./KitchenSotGateway.ts";

const SOURCE_PATH = "Operations/CookBook/sot/v4-2026-08-05/source/kitchen-sot-first-set-v2.json";

async function createFixtureGateway() {
  const sourceDocument = parseKitchenSotDocument(fixture);
  const sourceBytes = serializeKitchenSotDocument(sourceDocument);
  const sourceSha256 = await sha256Hex(sourceBytes);
  const store = new InMemoryKitchenSotDocumentStore({ bytes: sourceBytes, sha256: sourceSha256 });
  const gateway = new KitchenSotGateway(store, sourceSha256);
  return { gateway, sourceDocument, sourceBytes, sourceSha256, store };
}

function expectGatewayCode(error: unknown, code: KitchenSotGatewayError["code"]): boolean {
  expect(error).toBeInstanceOf(KitchenSotGatewayError);
  expect((error as KitchenSotGatewayError).code).toBe(code);
  return true;
}

describe("KitchenSotGateway", () => {
  test("reads verified V4 and reports a missing draft", async () => {
    const { gateway, sourceDocument, sourceSha256 } = await createFixtureGateway();

    await expect(gateway.readSource()).resolves.toEqual({
      document: sourceDocument,
      sourcePath: SOURCE_PATH,
      sourceSha256,
      base_sha256: sourceSha256,
      origin: "v4",
    });
    await expect(gateway.readCurrentDraft()).rejects.toSatisfy((error: unknown) =>
      expectGatewayCode(error, "DRAFT_NOT_FOUND"));
  });

  test("rejects a frozen-source checksum mismatch", async () => {
    const { store } = await createFixtureGateway();
    const gateway = new KitchenSotGateway(store, "0".repeat(64));

    await expect(gateway.readSource()).rejects.toSatisfy((error: unknown) =>
      expectGatewayCode(error, "SOURCE_CHECKSUM_MISMATCH"));
  });

  test("rejects a parseable but invalid existing V5", async () => {
    const { gateway, sourceBytes, sourceSha256, store } = await createFixtureGateway();
    const invalidSha256 = await sha256Hex(sourceBytes);
    await store.compareAndSwapDraft({
      expectedBaseSha256: sourceSha256,
      nextBytes: sourceBytes,
      nextSha256: invalidSha256,
    });

    await expect(gateway.readCurrentDraft()).rejects.toSatisfy((error: unknown) =>
      expectGatewayCode(error, "INVALID_DRAFT"));
  });

  test("requires matching header and body preconditions", async () => {
    const { gateway, sourceDocument, sourceSha256 } = await createFixtureGateway();
    const document = buildV5Draft(sourceDocument, "2026-08-13T08:30:00.000Z", {
      path: SOURCE_PATH,
      sha256: sourceSha256,
    });

    await expect(gateway.saveDraft({
      ifMatchSha256: null,
      bodyBaseSha256: sourceSha256,
      document,
    })).rejects.toSatisfy((error: unknown) => expectGatewayCode(error, "PRECONDITION_REQUIRED"));
    await expect(gateway.saveDraft({
      ifMatchSha256: sourceSha256,
      bodyBaseSha256: "f".repeat(64),
      document,
    })).rejects.toSatisfy((error: unknown) => expectGatewayCode(error, "STALE_DRAFT"));
  });

  test("rejects an invalid transition without mutating current bytes", async () => {
    const { gateway, sourceDocument, sourceSha256, store } = await createFixtureGateway();
    const document = buildV5Draft(sourceDocument, "2026-08-13T08:31:00.000Z", {
      path: SOURCE_PATH,
      sha256: sourceSha256,
    });
    document.recipes[0]!.recipe_name = "ชื่อที่ห้ามแก้ผ่าน V5";

    await expect(gateway.saveDraft({
      ifMatchSha256: sourceSha256,
      bodyBaseSha256: sourceSha256,
      document,
    })).rejects.toSatisfy((error: unknown) => expectGatewayCode(error, "INVALID_DRAFT"));
    await expect(store.readCurrentDraft()).resolves.toBeNull();
  });

  test("allows one of two saves from the same base and makes the other stale", async () => {
    const { gateway, sourceDocument, sourceSha256, store } = await createFixtureGateway();
    const firstDocument = buildV5Draft(sourceDocument, "2026-08-13T08:32:00.000Z", {
      path: SOURCE_PATH,
      sha256: sourceSha256,
    });
    const secondDocument = buildV5Draft(sourceDocument, "2026-08-13T08:33:00.000Z", {
      path: SOURCE_PATH,
      sha256: sourceSha256,
    });
    const save = (document: unknown) => gateway.saveDraft({
      ifMatchSha256: sourceSha256,
      bodyBaseSha256: sourceSha256,
      document,
    });

    const [first, second] = await Promise.allSettled([save(firstDocument), save(secondDocument)]);

    expect([first.status, second.status].sort()).toEqual(["fulfilled", "rejected"]);
    const rejection = first.status === "rejected" ? first.reason : second.status === "rejected" ? second.reason : null;
    expectGatewayCode(rejection, "STALE_DRAFT");
    const stored = await store.readCurrentDraft();
    const success = first.status === "fulfilled" ? first.value : second.status === "fulfilled" ? second.value : null;
    expect(stored?.sha256).toBe(success?.sha256);
  });

  test("returns the SHA of exact persisted bytes", async () => {
    const { gateway, sourceDocument, sourceSha256, store } = await createFixtureGateway();
    const document = buildV5Draft(sourceDocument, "2026-08-13T08:34:00.000Z", {
      path: SOURCE_PATH,
      sha256: sourceSha256,
    });

    const response = await gateway.saveDraft({
      ifMatchSha256: sourceSha256,
      bodyBaseSha256: sourceSha256,
      document,
    });
    const stored = await store.readCurrentDraft();

    expect(response.sha256).toBe(await sha256Hex(stored!.bytes));
    expect(response.base_sha256).toBe(response.sha256);
    expect(response.document).toEqual(document);
  });

  test("does not expose a source write operation", async () => {
    const { gateway } = await createFixtureGateway();
    const gatewayPrototype = Object.getPrototypeOf(gateway) as Record<string, unknown>;
    expect(gatewayPrototype.writeSource).toBeUndefined();
  });
});
