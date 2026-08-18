import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { CookbookDocumentClient } from "../data/CookbookDocumentClient";
import { resolveCookbookRuntime, type CookbookRuntime } from "../config/cookbookRuntime";
import type { CookbookV6Document } from "../domain/cookbookV6/types";
import { CookbookDocumentProvider } from "../features/cookbook/CookbookDocumentProvider";
import { IngredientMasterProvider } from "../features/ingredients/IngredientMasterProvider";
import { RecipeRevisionProvider } from "../features/revisions/RecipeRevisionProvider";
import { InMemoryRecipeRevisionStore } from "../data/revisions/InMemoryRecipeRevisionStore";
import { PrototypeProvider } from "../prototype/PrototypeProvider";
import { makeRecipe, makeSnapshot } from "../test/builders";
import { makeIngredientMasterSnapshot } from "../test/ingredientBuilders";
import { AppRoutes, type CookbookProductIntegration } from "./router";

afterEach(cleanup);

function productDocument(): CookbookV6Document {
  return {
    schemaVersion: "6.0.0",
    generatedAt: "2026-08-10T00:00:00.000Z",
    derivedFrom: { v5Path: "draft.json", v5Sha256: "a".repeat(64), catalogSha256: "b".repeat(64) },
    recipes: [{
      recipeId: "RCP-011", code: "RCP-011", name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น", kind: "sellable_menu", category: "เมนูข้าว",
      active: true, reviewState: "", sourceLocators: [], yieldText: "", operationalNotes: [], methodDecisionNote: "",
      ingredients: [], methodSteps: [], blockers: [], workDocuments: {}, parentRecipeIds: [], lineage: { source: "catalog", sourceRecipeId: null },
    }],
  };
}

function renderProductRoute(
  path: string,
  runtime?: CookbookRuntime,
  productIntegration?: CookbookProductIntegration,
) {
  const document = productDocument();
  const client: CookbookDocumentClient = {
    load: vi.fn(async () => ({ document, baseSha256: "c".repeat(64), origin: "synthesized" as const, path: "draft.json" })),
    save: vi.fn(),
  };
  return render(
    <PrototypeProvider initialSnapshot={makeSnapshot({ recipes: [] })}>
      <IngredientMasterProvider client={{ load: vi.fn(async () => ({ snapshot: makeIngredientMasterSnapshot(), revision: "d".repeat(64) })) }}>
        <CookbookDocumentProvider client={client} mediaSnapshot={makeSnapshot({ recipes: [], media: [], stepMedia: [] })}>
          <RecipeRevisionProvider store={new InMemoryRecipeRevisionStore()}>
            <MemoryRouter initialEntries={[path]}>
              <AppRoutes runtime={runtime} productIntegration={productIntegration} />
            </MemoryRouter>
          </RecipeRevisionProvider>
        </CookbookDocumentProvider>
      </IngredientMasterProvider>
    </PrototypeProvider>,
  );
}

describe("AppRoutes", () => {
  test("redirects the product root to the Cookbook role center", async () => {
    renderProductRoute("/");
    expect(await screen.findByRole("heading", { name: "ภาพรวม Cookbook" })).toBeVisible();
    expect(screen.getByRole("navigation", { name: "เมนูหลัก" })).toBeVisible();
    expect(screen.getByLabelText("1 สูตรทั้งหมด")).toBeVisible();
    expect(screen.getByLabelText("1 สูตรข้อมูลยังไม่ครบ")).toBeVisible();
  });

  test.each([
    ["/recipes", "สูตรอาหาร"],
    ["/recipes/RCP-011", "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น"],
    ["/recipes/RCP-011/edit", "แก้ไขสูตร"],
  ])("renders the product route %s", async (path, heading) => {
    renderProductRoute(path);
    expect(await screen.findByRole("heading", { name: heading })).toBeVisible();
  });

  test("renders the unavailable Ingredient Master create boundary", () => {
    render(<MemoryRouter initialEntries={["/ingredients/new?returnTo=%2Frecipes%2FRCP-011%2Fedit&lineId=line-1"]}><AppRoutes /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "การเพิ่มทะเบียนวัตถุดิบยังไม่เปิดใช้" })).toBeVisible();
    expect(screen.getByRole("link", { name: "กลับไปแก้สูตร" })).toHaveAttribute("href", "/recipes/RCP-011/edit");
  });

  test("renders ingredient replacement from the management navigation only", async () => {
    renderProductRoute("/ingredients/replace");
    expect(await screen.findByRole("heading", { name: "เปลี่ยนวัตถุดิบในสูตร" })).toBeVisible();
    expect(screen.getByRole("link", { name: "เปลี่ยนวัตถุดิบในสูตร" })).toHaveAttribute("href", "/ingredients/replace");
    expect(screen.getByRole("region", { name: "จัดการระบบ" })).toContainElement(
      screen.getByRole("link", { name: "เปลี่ยนวัตถุดิบในสูตร" }),
    );
    expect(screen.getByRole("region", { name: "งานครัว" })).not.toContainElement(
      screen.getByRole("link", { name: "เปลี่ยนวัตถุดิบในสูตร" }),
    );
  });

  test("renders the Food Cost workflow from current product providers", async () => {
    renderProductRoute("/food-cost");
    expect(await screen.findByRole("heading", { name: "ต้นทุนสูตร" })).toBeVisible();
    expect(screen.getByRole("link", { name: "ต้นทุนสูตร" })).toHaveAttribute("href", "/food-cost");
    expect(screen.getByRole("region", { name: "จัดการระบบ" })).toContainElement(
      screen.getByRole("link", { name: "ต้นทุนสูตร" }),
    );
    expect(screen.getByRole("region", { name: "งานครัว" })).not.toContainElement(
      screen.getByRole("link", { name: "ต้นทุนสูตร" }),
    );
  });

  test("renders a Food Cost recipe deep link", async () => {
    renderProductRoute("/food-cost/RCP-011");
    expect(await screen.findByRole("region", { name: "รายละเอียดต้นทุน ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น" })).toBeVisible();
  });

  test("renders the local Menu Production tracer from the management navigation", async () => {
    renderProductRoute("/menus/local-evaluation-menu");
    expect(await screen.findByRole("heading", { name: "ผลิตเมนูขาย" })).toBeVisible();
    expect(screen.getByRole("link", { name: "ผลิตเมนูขาย" })).toHaveAttribute(
      "href",
      "/menus/local-evaluation-menu",
    );
    expect(screen.getByText("พื้นที่ทดสอบ local เท่านั้น")).toBeVisible();
  });

  test("renders the local Pricing bridge from the management navigation", async () => {
    renderProductRoute("/pricing/price-set-local-evaluation");
    expect(await screen.findByRole("heading", { name: "ตั้งราคาขาย" })).toBeVisible();
    expect(screen.getByRole("link", { name: "ตั้งราคาขาย" })).toHaveAttribute(
      "href",
      "/pricing/price-set-local-evaluation",
    );
    expect(screen.getByText("ข้อมูลประเมิน local เท่านั้น")).toBeVisible();
  });

  test("renders the local Menu R&D and Pilot tracer from the management navigation", async () => {
    renderProductRoute("/menu-development/menu-development-local-evaluation");
    expect(await screen.findByRole("heading", { name: "พัฒนาเมนู" })).toBeVisible();
    expect(screen.getByRole("link", { name: "พัฒนาเมนู" })).toHaveAttribute(
      "href",
      "/menu-development/menu-development-local-evaluation",
    );
    expect(screen.getByText("Prototype · ข้อมูลจำลอง/เฉพาะเครื่อง")).toBeVisible();
  });

  test("renders the local Branch Commercial tracer from the management navigation", async () => {
    renderProductRoute("/branches");
    expect(await screen.findByRole("heading", { name: "สาขาและเมนู" })).toBeVisible();
    expect(screen.getByRole("link", { name: "สาขาและเมนู" })).toHaveAttribute("href", "/branches");
    expect(screen.getByText("ข้อมูลประเมิน local เท่านั้น")).toBeVisible();
  });

  test("keeps the operational Work page available", () => {
    render(
      <PrototypeProvider initialSnapshot={makeSnapshot({ recipes: [makeRecipe({ recipeId: 159, name: "ข้าวหน้าเนื้อยากินิกุ" })] })}>
        <MemoryRouter initialEntries={["/work/159?stage=all"]}><AppRoutes /></MemoryRouter>
      </PrototypeProvider>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "ข้าวหน้าเนื้อยากินิกุ" })).toBeVisible();
  });

  test("keeps the Print Center available", () => {
    render(<PrototypeProvider initialSnapshot={makeSnapshot()}><MemoryRouter initialEntries={["/print"]}><AppRoutes /></MemoryRouter></PrototypeProvider>);
    expect(screen.getByRole("heading", { name: "ศูนย์การพิมพ์" })).toBeVisible();
  });

  test.each([
    ["/knowledge", "Measurement Knowledge"],
    ["/settings", "ตั้งค่า Cookbook"],
  ])("renders the ERP module route %s without fake records", async (path, heading) => {
    renderProductRoute(path);
    expect(await screen.findByRole("heading", { name: heading })).toBeVisible();
    expect(document.body).not.toHaveTextContent(/ยอดขายวันนี้|สาขาสยาม|อัปเดตเมื่อ 5 นาที|฿\d/u);
  });

  test.each(["/source-review", "/not-a-product-route"])("renders a clean not-found page for %s", (path) => {
    render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "ไม่พบหน้าที่ต้องการ" })).toBeVisible();
    expect(screen.getByText("ตรวจสอบที่อยู่แล้วลองอีกครั้ง")).toBeVisible();
    expect(document.body).not.toHaveTextContent(/ชั่วคราว|source.review|Prototype/i);
  });

  test.each([
    ["/recipes", "สูตรอาหาร"],
    ["/recipes/RCP-011", "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น"],
    ["/work/RCP-011?stage=all", "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น"],
    ["/print", "ศูนย์การพิมพ์"],
  ])("keeps the managed kitchen route %s available", async (path, heading) => {
    renderProductRoute(path, resolveCookbookRuntime("managed-kitchen"));
    expect(await screen.findByRole("heading", { name: heading })).toBeVisible();
  });

  test.each([
    "/home",
    "/recipes?mode=manage",
    "/recipes/RCP-011/edit",
    "/ingredients/new",
    "/ingredients/replace",
    "/food-cost",
    "/pricing/price-set-local-evaluation",
    "/menu-development/menu-development-local-evaluation",
    "/menus/local-evaluation-menu",
    "/menus/local-evaluation-menu/print",
    "/branches",
    "/knowledge",
    "/settings",
    "/source-review",
  ])("redirects the managed kitchen route %s to the read-only recipe library", async (path) => {
    renderProductRoute(path, resolveCookbookRuntime("managed-kitchen"));
    expect(await screen.findByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "แก้ไขสูตร" })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("จัดการสูตร");
  });

  test("hides the edit action from managed kitchen recipe detail", async () => {
    renderProductRoute("/recipes/RCP-011", resolveCookbookRuntime("managed-kitchen"));
    expect(await screen.findByRole("heading", { name: "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "แก้ไขสูตร" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "เปิดใบงาน" })).toBeVisible();
    expect(screen.getByRole("link", { name: "พิมพ์" })).toBeVisible();
  });

  test.each([
    "/recipes?mode=manage",
    "/recipes/RCP-011/edit",
    "/ingredients/replace",
    "/food-cost",
  ])("redirects fixture-demo write or managed-data route %s to the read-only recipe library", async (path) => {
    renderProductRoute(path, resolveCookbookRuntime("fixture-demo"));
    expect(await screen.findByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "แก้ไขสูตร" })).not.toBeInTheDocument();
  });

  test("keeps the fixture-demo home page free of write and managed-data calls to action", async () => {
    renderProductRoute("/home", resolveCookbookRuntime("fixture-demo"));
    expect(await screen.findByRole("heading", { name: "ภาพรวม Cookbook" })).toBeVisible();
    expect(screen.getByRole("link", { name: "เปิดสูตรอาหาร" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "จัดการสูตร" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "ต้นทุนสูตร" })).not.toBeInTheDocument();
  });

  test.each(["fixture-demo", "managed-owner"] as const)(
    "fails closed for the Branch Commercial tracer in %s runtime",
    async (runtimeName) => {
      renderProductRoute("/branches", resolveCookbookRuntime(runtimeName));
      expect(await screen.findByRole("heading", { name: "ยังไม่เชื่อมข้อมูลสาขาและช่องทาง" })).toBeVisible();
      expect(screen.queryByRole("link", { name: "สาขาและเมนู" })).not.toBeInTheDocument();
    },
  );

  test.each([
    ["/pricing/price-set-local-evaluation", "ยังไม่เชื่อมข้อมูลตั้งราคา"],
    ["/menus/local-evaluation-menu", "ยังไม่เชื่อมข้อมูลผลิตเมนู"],
  ] as const)("keeps the managed-owner route %s unavailable until its provider is bound", async (path, heading) => {
    renderProductRoute(path, resolveCookbookRuntime("managed-owner"));
    expect(await screen.findByRole("heading", { name: heading })).toBeVisible();
  });

  test("opens only an injected managed workflow and derives navigation from the same binding", async () => {
    const productIntegration: CookbookProductIntegration = {
      Provider({ children }) {
        return <section data-testid="managed-product-provider">{children}</section>;
      },
      routes: {
        pricing: {
          entryPath: "/pricing/price-set-live",
          element: <section><h1>ตั้งราคาจาก provider จริง</h1></section>,
        },
      },
    };

    renderProductRoute(
      "/pricing/price-set-live",
      resolveCookbookRuntime("managed-owner"),
      productIntegration,
    );

    expect(await screen.findByRole("heading", { name: "ตั้งราคาจาก provider จริง" })).toBeVisible();
    expect(screen.getByTestId("managed-product-provider")).toBeVisible();
    expect(screen.getByRole("link", { name: "ตั้งราคาขาย" })).toHaveAttribute(
      "href",
      "/pricing/price-set-live",
    );
    expect(screen.queryByRole("link", { name: "ผลิตเมนูขาย" })).not.toBeInTheDocument();
    expect(screen.queryByText("ข้อมูลประเมิน local เท่านั้น")).not.toBeInTheDocument();
  });

  test("opens the managed Sales Catalog only when its real page binding is present", async () => {
    const productIntegration: CookbookProductIntegration = {
      Provider({ children }) {
        return <section data-testid="managed-catalog-provider">{children}</section>;
      },
      routes: {
        salesCatalog: {
          entryPath: "/sales-items",
          element: <section><h1>Sales Catalog จริง</h1></section>,
        },
      },
    };

    renderProductRoute("/sales-items", resolveCookbookRuntime("managed-owner"), productIntegration);

    expect(await screen.findByRole("heading", { name: "Sales Catalog จริง" })).toBeVisible();
    expect(screen.getByTestId("managed-catalog-provider")).toBeVisible();
    expect(screen.getByRole("link", { name: "รายการขายกลาง" })).toHaveAttribute("href", "/sales-items");
    expect(screen.queryByRole("link", { name: "ตั้งราคาขาย" })).not.toBeInTheDocument();
  });

  test("opens managed Branch Commercial navigation only with its real route binding", async () => {
    const productIntegration: CookbookProductIntegration = {
      Provider({ children }) {
        return <section data-testid="managed-branch-provider">{children}</section>;
      },
      routes: {
        branchCommercial: {
          entryPath: "/branches",
          element: <section><h1>สาขาและเมนูจริง</h1></section>,
        },
      },
    };

    renderProductRoute("/branches", resolveCookbookRuntime("managed-owner"), productIntegration);

    expect(await screen.findByRole("heading", { name: "สาขาและเมนูจริง" })).toBeVisible();
    expect(screen.getByTestId("managed-branch-provider")).toBeVisible();
    expect(screen.getByRole("link", { name: "สาขาและเมนู" })).toHaveAttribute("href", "/branches");
    expect(screen.queryByText("ข้อมูลประเมิน local เท่านั้น")).not.toBeInTheDocument();
  });

  test("opens managed Menu Production and its print route only from one real binding", async () => {
    const productIntegration: CookbookProductIntegration = {
      Provider({ children }) {
        return <section data-testid="managed-menu-provider">{children}</section>;
      },
      routes: {
        menuProduction: {
          entryPath: "/menus/managed",
          element: <section><h1>ผลิตเมนูจริง</h1></section>,
          printElement: <section><h1>พิมพ์เมนูจริง</h1></section>,
        },
      },
    };

    const first = renderProductRoute(
      "/menus/managed",
      resolveCookbookRuntime("managed-owner"),
      productIntegration,
    );
    expect(await screen.findByRole("heading", { name: "ผลิตเมนูจริง" })).toBeVisible();
    expect(screen.getByTestId("managed-menu-provider")).toBeVisible();
    expect(screen.getByRole("link", { name: "ผลิตเมนูขาย" })).toHaveAttribute("href", "/menus/managed");

    first.unmount();
    renderProductRoute(
      "/menus/018f3f98-1111-7222-8333-123456789abc/print",
      resolveCookbookRuntime("managed-owner"),
      productIntegration,
    );
    expect(await screen.findByRole("heading", { name: "พิมพ์เมนูจริง" })).toBeVisible();
  });

  test("rejects a managed route binding with an invalid entry path", async () => {
    const productIntegration: CookbookProductIntegration = {
      Provider({ children }) {
        return <section data-testid="invalid-product-provider">{children}</section>;
      },
      routes: {
        pricing: {
          entryPath: "",
          element: <section><h1>ไม่ควรเปิด</h1></section>,
        },
      },
    };

    renderProductRoute(
      "/pricing/price-set-live",
      resolveCookbookRuntime("managed-owner"),
      productIntegration,
    );

    expect(await screen.findByRole("heading", { name: "ยังไม่เชื่อมข้อมูลตั้งราคา" })).toBeVisible();
    expect(screen.queryByTestId("invalid-product-provider")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "ตั้งราคาขาย" })).not.toBeInTheDocument();
  });

  test("shows the managed-owner integration queue without claiming production readiness", async () => {
    renderProductRoute("/settings", resolveCookbookRuntime("managed-owner"));

    expect(await screen.findByRole("heading", { name: "ตั้งค่า Cookbook" })).toBeVisible();
    expect(screen.getByText("Managed Owner")).toBeVisible();
    expect(screen.getAllByText("พร้อมในโหมดนี้")).toHaveLength(2);
    expect(screen.getAllByText("รอเชื่อมระบบจริง")).toHaveLength(5);
    expect(document.body).not.toHaveTextContent("พร้อมขึ้น production");
  });
});
