import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import catalogJson from "../data/catalog/recipe-catalog-85.json";
import crosswalkJson from "../data/catalog/v5-recipe-crosswalk.json";
import type { CookbookDocumentClient } from "../data/CookbookDocumentClient";
import type { CookbookRepository } from "../data/CookbookRepository";
import { resolveCookbookRuntime } from "../config/cookbookRuntime";
import fixture from "../data/fixtures/first-set.json";
import { parseRecipeCatalog } from "../domain/catalog/recipeCatalog";
import { migrateV5ToV6 } from "../migration/cookbookV5/migrateV5ToV6";
import { parseKitchenSotDocument } from "../domain/sot/kitchenSotDocument";
import { makeSnapshot } from "../test/builders";
import { withOwnerConfirmedEggRecipe } from "../test/ownerConfirmedEggRecipe";
import { App } from "./App";
import type { CookbookProductIntegration } from "./router";
import type { CommercialFoundationGateway } from "../data/commercial/SupabaseCommercialFoundationClient.ts";
import type { SalesCatalogGateway } from "../data/commercial/SupabaseSalesCatalogClient.ts";
import type { PricingGateway } from "../data/commercial/SupabasePricingClient.ts";
import type { BranchCommercialGateway } from "../data/commercial/SupabaseBranchCommercialClient.ts";
import type { MenuVersionGateway } from "../data/commercial/SupabaseMenuVersionClient.ts";
import type { CommercialSessionGateway } from "../data/commercial/SupabaseCommercialSessionClient.ts";
import { PreviewCookbookDocumentClient } from "../data/PreviewCookbookDocumentClient.ts";
import type { CookbookV6Document } from "../domain/cookbookV6/types.ts";
import { encodeRecipeIdentity } from "../features/recipe/recipeRoute";

declare const process: {
  getBuiltinModule(name: "node:fs"): { readFileSync(path: string, encoding: "utf8"): string };
};

const productStyles = process.getBuiltinModule("node:fs").readFileSync("src/app/product.css", "utf8");

afterEach(() => {
  cleanup();
  window.location.hash = "";
  vi.restoreAllMocks();
});

function repository(): CookbookRepository {
  return {
    capabilities: { persistence: "session", mediaUpload: false, production: false },
    loadSnapshot: vi.fn(async () => makeSnapshot({ recipes: [], media: [], stepMedia: [] })),
    saveSessionSnapshot: vi.fn(async () => ({ persisted: false as const, scope: "session" as const })),
  };
}

function productClient(): CookbookDocumentClient {
  const v6 = migrateV5ToV6({
    catalog: parseRecipeCatalog(catalogJson),
    v5: withOwnerConfirmedEggRecipe(parseKitchenSotDocument(fixture)),
    crosswalk: crosswalkJson,
    v5Sha256: "9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7",
    catalogSha256: "9aa666169fc04774ba735894553d0a8f984f566f2004cbb2a315240cf0a00d66",
    generatedAt: "2026-08-10T00:00:00.000Z",
  });
  return {
    load: vi.fn(async () => ({ document: v6, baseSha256: "c".repeat(64), origin: "synthesized" as const, path: "draft.json" })),
    save: vi.fn(),
  };
}

test("opens as the complete read-first production recipe library", async () => {
  window.location.hash = "#/recipes";
  const client = productClient();
  render(<App repository={repository()} documentClient={client} />);

  expect(await screen.findByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  expect(screen.getByText("87 สูตร")).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "ค้นหาชื่อหรือรหัสสูตร" })).toBeVisible();
  expect(screen.queryByRole("group", { name: "รูปแบบการแสดงสูตร" })).not.toBeInTheDocument();
  expect(screen.queryByLabelText("สรุปสูตรอาหาร")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "NNTN Cookbook" })).toBeVisible();
  expect(client.load).toHaveBeenCalledTimes(1);
});

test("keeps internal implementation language off normal product screens", async () => {
  window.location.hash = "#/recipes";
  render(<App repository={repository()} documentClient={productClient()} />);
  const main = await screen.findByRole("main");
  expect(main).not.toHaveTextContent(/AI|Prototype|Mock|V[456]|schema|source review|blocker|provenance|candidate|Supabase|gateway|snapshot|local.session/i);
  expect(screen.queryByRole("button", { name: /export/i })).not.toBeInTheDocument();
});

test("fails closed with a plain message when recipe data cannot load", async () => {
  window.location.hash = "#/recipes";
  const client: CookbookDocumentClient = {
    load: vi.fn(async () => { throw new Error("network detail must stay private"); }),
    save: vi.fn(),
  };
  render(<App repository={repository()} documentClient={client} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("เปิดข้อมูลสูตรอาหารไม่ได้ กรุณาลองใหม่อีกครั้ง");
  expect(document.body).not.toHaveTextContent("network detail must stay private");
});

test("applies the managed kitchen surface at the App boundary", async () => {
  window.location.hash = "#/recipes/RCP-011/edit";
  const client = productClient();
  render(
    <App
      repository={repository()}
      documentClient={client}
      runtime={resolveCookbookRuntime("managed-kitchen")}
    />,
  );

  expect(await screen.findByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "จัดการสูตร" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "แก้ไขสูตร" })).not.toBeInTheDocument();
  expect(client.save).not.toHaveBeenCalled();
});

test("forwards a concrete managed product integration from the App composition root", async () => {
  window.location.hash = "#/pricing/price-set-live";
  const productIntegration: CookbookProductIntegration = {
    Provider({ children }) {
      return <>{children}</>;
    },
    routes: {
      pricing: {
        entryPath: "/pricing/price-set-live",
        element: <section><h1>Managed Pricing</h1></section>,
      },
    },
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("managed-owner")}
      productIntegration={productIntegration}
    />,
  );

  expect(await screen.findByRole("heading", { name: "Managed Pricing" })).toBeVisible();
  expect(screen.getByRole("link", { name: "ตั้งราคาขาย" })).toHaveAttribute(
    "href",
    "#/pricing/price-set-live",
  );
});

test("binds the managed commercial foundation without opening blocked product workflows", async () => {
  window.location.hash = "#/settings";
  const commercialFoundationGateway: CommercialFoundationGateway = {
    load: vi.fn(async () => ({
      schemaVersion: "1.0.0" as const,
      members: [{
        authUserId: "018f3f98-1111-7222-8333-123456789abc",
        role: "owner" as const,
        createdAt: "2026-08-18T01:00:00.000Z",
      }],
      branches: [{
        branchId: "018f3f98-2222-7333-8444-123456789abc",
        branchCode: "MAIN",
        displayName: "สาขาหลัก",
        revision: 1,
        createdAt: "2026-08-18T01:00:00.000Z",
        updatedAt: "2026-08-18T01:00:00.000Z",
      }],
      channels: [],
    })),
    upsertBranch: vi.fn(),
    upsertChannel: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("managed-owner")}
      commercialFoundationGateway={commercialFoundationGateway}
    />,
  );

  expect(await screen.findByText("1 สาขา · 0 ช่องทาง")).toBeVisible();
  expect(commercialFoundationGateway.load).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("link", { name: "พัฒนาเมนู" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ตั้งราคาขาย" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ผลิตเมนูขาย" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "สาขาและเมนู" })).not.toBeInTheDocument();
});

test("binds the managed Sales Catalog only as an internal dependency without opening product routes", async () => {
  window.location.hash = "#/settings";
  const salesCatalogGateway: SalesCatalogGateway = {
    load: vi.fn(async () => [{
      salesItemId: "018f3f98-4444-7555-8666-123456789abc",
      code: "STEW-RICE",
      customerName: "ข้าวหน้าเนื้อตุ๋น",
      description: null,
      recipeMasterRef: "RCP-001",
      recipeConfigurationRef: null,
      state: "approved" as const,
      revision: 2,
      createdAt: "2026-08-18T01:00:00.000Z",
      updatedAt: "2026-08-18T01:00:00.001Z",
      auditTrail: [{
        action: "created" as const,
        actorId: "018f3f98-1111-7222-8333-123456789abc",
        occurredAt: "2026-08-18T01:00:00.000Z",
        revision: 1,
      }, {
        action: "approved" as const,
        actorId: "018f3f98-1111-7222-8333-123456789abc",
        occurredAt: "2026-08-18T01:00:00.001Z",
        revision: 2,
      }],
    }]),
    create: vi.fn(),
    replaceDraft: vi.fn(),
    approve: vi.fn(),
    reopen: vi.fn(),
    retire: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("managed-owner")}
      salesCatalogGateway={salesCatalogGateway}
    />,
  );

  expect(await screen.findByText("1 รายการขายกลาง · อนุมัติแล้ว 1")).toBeVisible();
  expect(salesCatalogGateway.load).toHaveBeenCalledOnce();
  expect(screen.queryByRole("link", { name: "ตั้งราคาขาย" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ผลิตเมนูขาย" })).not.toBeInTheDocument();
});

test("does not mount document or commercial data providers before managed-owner authentication", async () => {
  const documentClient = productClient();
  const salesCatalogGateway: SalesCatalogGateway = {
    load: vi.fn(async () => []),
    create: vi.fn(),
    replaceDraft: vi.fn(),
    approve: vi.fn(),
    reopen: vi.fn(),
    retire: vi.fn(),
  };
  const sessionGateway: CommercialSessionGateway = {
    read: vi.fn(async () => null),
    subscribe: vi.fn(() => () => undefined),
    signIn: vi.fn(),
    signOut: vi.fn(),
  };

  render(<App
    repository={repository()}
    documentClient={documentClient}
    runtime={resolveCookbookRuntime("managed-owner")}
    commercialSessionGateway={sessionGateway}
    salesCatalogGateway={salesCatalogGateway}
  />);

  expect(await screen.findByRole("heading", { name: "เข้าสู่ระบบเจ้าของ" })).toBeVisible();
  expect(documentClient.load).not.toHaveBeenCalled();
  expect(salesCatalogGateway.load).not.toHaveBeenCalled();
});

test("does not mount the managed Sales Catalog gateway in local runtime", async () => {
  window.location.hash = "#/settings";
  const salesCatalogGateway: SalesCatalogGateway = {
    load: vi.fn(async () => []),
    create: vi.fn(),
    replaceDraft: vi.fn(),
    approve: vi.fn(),
    reopen: vi.fn(),
    retire: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("local-filesystem")}
      salesCatalogGateway={salesCatalogGateway}
    />,
  );

  expect(await screen.findByRole("heading", { name: "ตั้งค่า Cookbook" })).toBeVisible();
  expect(salesCatalogGateway.load).not.toHaveBeenCalled();
  expect(screen.queryByRole("heading", { name: "รายการขายกลาง" })).not.toBeInTheDocument();
});

test("binds managed Pricing as an internal dependency without opening its product route", async () => {
  window.location.hash = "#/settings";
  const pricingGateway: PricingGateway = {
    load: vi.fn(async () => ({ priceSets: [], salesItemPrices: [] })),
    execute: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("managed-owner")}
      pricingGateway={pricingGateway}
    />,
  );

  expect(await screen.findByRole("heading", { name: "ตั้งค่า Cookbook" })).toBeVisible();
  await waitFor(() => expect(pricingGateway.load).toHaveBeenCalledOnce());
  expect(screen.queryByRole("link", { name: "ตั้งราคาขาย" })).not.toBeInTheDocument();
});

test("binds managed branch commercial data without opening its product route", async () => {
  window.location.hash = "#/settings";
  const branchCommercialGateway: BranchCommercialGateway = {
    load: vi.fn(async () => ({ assignments: [], configurations: [] })),
    execute: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("managed-owner")}
      branchCommercialGateway={branchCommercialGateway}
    />,
  );

  expect(await screen.findByRole("heading", { name: "ตั้งค่า Cookbook" })).toBeVisible();
  await waitFor(() => expect(branchCommercialGateway.load).toHaveBeenCalledOnce());
  expect(screen.queryByRole("link", { name: "สาขาและเมนู" })).not.toBeInTheDocument();
});

test("binds managed Menu Version data without opening its product route", async () => {
  window.location.hash = "#/settings";
  const menuVersionGateway: MenuVersionGateway = {
    load: vi.fn(async () => ({ versions: [], publications: [] })),
    execute: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("managed-owner")}
      menuVersionGateway={menuVersionGateway}
    />,
  );

  expect(await screen.findByRole("heading", { name: "ตั้งค่า Cookbook" })).toBeVisible();
  await waitFor(() => expect(menuVersionGateway.load).toHaveBeenCalledOnce());
  expect(screen.queryByRole("link", { name: "ผลิตเมนูขาย" })).not.toBeInTheDocument();
});

test("does not mount the managed Menu Version gateway in local runtime", async () => {
  window.location.hash = "#/settings";
  const menuVersionGateway: MenuVersionGateway = {
    load: vi.fn(async () => ({ versions: [], publications: [] })),
    execute: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("local-filesystem")}
      menuVersionGateway={menuVersionGateway}
    />,
  );

  expect(await screen.findByRole("heading", { name: "ตั้งค่า Cookbook" })).toBeVisible();
  expect(menuVersionGateway.load).not.toHaveBeenCalled();
});

test("does not mount the managed Pricing gateway in local runtime", async () => {
  window.location.hash = "#/settings";
  const pricingGateway: PricingGateway = {
    load: vi.fn(async () => ({ priceSets: [], salesItemPrices: [] })),
    execute: vi.fn(),
  };

  render(
    <App
      repository={repository()}
      documentClient={productClient()}
      runtime={resolveCookbookRuntime("local-filesystem")}
      pricingGateway={pricingGateway}
    />,
  );

  expect(await screen.findByRole("heading", { name: "ตั้งค่า Cookbook" })).toBeVisible();
  expect(pricingGateway.load).not.toHaveBeenCalled();
});

test("renders the fixture demo without network access or write navigation", async () => {
  window.location.hash = "#/recipes";
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network must stay unused"));

  render(<App runtime={resolveCookbookRuntime("fixture-demo")} />);

  expect(await screen.findByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  expect(screen.getByText("18 สูตร")).toBeVisible();
  expect(screen.queryByRole("link", { name: "จัดการสูตร" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "เปลี่ยนวัตถุดิบในสูตร" })).not.toBeInTheDocument();
  expect(fetchSpy).not.toHaveBeenCalled();
});

test("loads an explicit current document in fixture preview while keeping recipe editing closed", async () => {
  window.location.hash = `#/recipes/${encodeRecipeIdentity("candidate:prepared:ข้าวญี่ปุ่นหุงสุก")}`;
  const currentDocument = JSON.parse(process.getBuiltinModule("node:fs").readFileSync(
    "node_modules/.cache/phase1-evidence/cookbook-v6-candidate.owner-run9.json",
    "utf8",
  )) as CookbookV6Document;
  const fetcher = vi.fn(async () => new Response(JSON.stringify({
    document: currentDocument,
    base_sha256: "7b0d79815ea9098bdec0adce2e5100879b0d317a94b553348551fe3eaf4c7f07",
    origin: "v6-draft",
    path: "preview/current-v6.json",
  })));
  const client = new PreviewCookbookDocumentClient("/nntn-cookbook/current-v6.json", fetcher);

  render(
    <App
      repository={repository()}
      documentClient={client}
      runtime={resolveCookbookRuntime("fixture-demo")}
    />,
  );

  expect(await screen.findByText("ข้าวญี่ปุ่นพันธุ์ซาซานิชิกิ")).toBeVisible();
  expect(screen.getByText("500 กรัม")).toBeVisible();
  expect(screen.getByText("700 กรัม")).toBeVisible();
  expect(screen.getByText("10 กรัม")).toBeVisible();
  expect(screen.getByText("นำข้าวมาซาวหรือล้างข้าว 6–8 รอบ")).toBeVisible();
  expect(screen.getByText(/พักทิ้งไว้ 10 นาทีก่อนนำไปหุง/u)).toBeVisible();
  expect(screen.getByText("เมื่อครบเวลาพัก นำข้าวไปหุง 35 นาที")).toBeVisible();
  expect(screen.getByText(/ใช้ไม้พายซุยข้าว/u)).toBeVisible();
  expect(screen.getByText("วิธีจัดเก็บ: เก็บในกล่องพลาสติกและแช่ตู้เย็นช่องธรรมดา")).toBeVisible();
  expect(screen.getByText("ยังไม่มีข้อมูลผลผลิต")).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("link", { name: "แก้ไขสูตร" })).not.toBeInTheDocument();
  await expect(client.save(currentDocument, "7b0d79815ea9098bdec0adce2e5100879b0d317a94b553348551fe3eaf4c7f07"))
    .rejects.toMatchObject({ code: "READ_ONLY_PREVIEW" });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("uses 48px controls and the approved responsive ERP layout", () => {
  expect(productStyles).toMatch(/\.recipe-toolbar input,[^{]+\{[^}]*min-height:\s*3rem;/u);
  expect(productStyles).toContain("@media (max-width: 56rem)");
  expect(productStyles).toContain("@media (max-width: 40rem)");
  expect(productStyles).toContain("--cb-canvas: #f2f5f2");
  expect(productStyles).toContain("--cb-sidebar-width: 16rem");
  expect(productStyles).not.toContain("font-family: Inter");
  expect(productStyles).not.toContain("backdrop-filter");
});
