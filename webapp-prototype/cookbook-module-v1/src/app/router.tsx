import type { ComponentType, ReactElement, ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { resolveCookbookRuntime, type CookbookRuntime } from "../config/cookbookRuntime";
import {
  isCookbookCapabilityAvailable,
  resolveCookbookCapabilities,
  type CookbookCapabilityId,
} from "../config/cookbookCapabilities.ts";
import { RecipeLibraryPage } from "../features/library/RecipeLibraryPage";
import { RecipeDetailPage } from "../features/recipe/RecipeDetailPage";
import { RecipeEditor } from "../features/recipe/RecipeEditor";
import { PrintCenterPage } from "../features/print/PrintCenterPage";
import { WorkStagePage } from "../features/work/WorkStagePage";
import { CookbookHomePage } from "../features/home/CookbookHomePage";
import { CookbookSettingsPage, MeasurementKnowledgePage } from "../features/modules/CookbookModulePages";
import { IngredientCreateUnavailablePage } from "../features/ingredients/IngredientCreateUnavailablePage";
import { IngredientReplacementPage } from "../features/ingredients/IngredientReplacementPage";
import { FoodCostPage } from "../features/foodCost/FoodCostPage";
import { LocalMenuVersionProvider } from "../features/menuProduction/LocalMenuVersionProvider.tsx";
import {
  MenuProductionPage,
  MenuProductionUnavailablePage,
} from "../features/menuProduction/MenuProductionPage.tsx";
import { LocalPricingProvider } from "../features/pricing/LocalPricingProvider.tsx";
import { PricingPage, PricingUnavailablePage } from "../features/pricing/PricingPage.tsx";
import { LocalMenuDevelopmentProvider } from "../features/menuDevelopment/LocalMenuDevelopmentProvider.tsx";
import {
  MenuDevelopmentPage,
  MenuDevelopmentUnavailablePage,
} from "../features/menuDevelopment/MenuDevelopmentPage.tsx";
import { LocalBranchCommercialProvider } from "../features/branches/LocalBranchCommercialProvider.tsx";
import {
  BranchCommercialPage,
  BranchCommercialUnavailablePage,
} from "../features/branches/BranchCommercialPage.tsx";
import { AppShell } from "./AppShell";

interface ProductRouteBinding {
  readonly entryPath: string;
  readonly element: ReactElement;
}

interface MenuProductionRouteBinding extends ProductRouteBinding {
  readonly printElement: ReactElement;
}

export interface CookbookProductIntegration {
  readonly Provider: ComponentType<{ children: ReactNode }>;
  readonly routes: {
    readonly salesCatalog?: ProductRouteBinding;
    readonly menuDevelopment?: ProductRouteBinding;
    readonly pricing?: ProductRouteBinding;
    readonly menuProduction?: MenuProductionRouteBinding;
    readonly branchCommercial?: ProductRouteBinding;
  };
}

function LocalProductProvider({ children }: { children: ReactNode }) {
  return <LocalMenuDevelopmentProvider><LocalPricingProvider><LocalMenuVersionProvider>
    <LocalBranchCommercialProvider>{children}</LocalBranchCommercialProvider>
  </LocalMenuVersionProvider></LocalPricingProvider></LocalMenuDevelopmentProvider>;
}

const LOCAL_PRODUCT_INTEGRATION: CookbookProductIntegration = {
  Provider: LocalProductProvider,
  routes: {
    menuDevelopment: {
      entryPath: "/menu-development/menu-development-local-evaluation",
      element: <MenuDevelopmentPage />,
    },
    pricing: {
      entryPath: "/pricing/price-set-local-evaluation",
      element: <PricingPage />,
    },
    menuProduction: {
      entryPath: "/menus/local-evaluation-menu",
      element: <MenuProductionPage />,
      printElement: <MenuProductionPage print />,
    },
    branchCommercial: {
      entryPath: "/branches",
      element: <BranchCommercialPage />,
    },
  },
};

function validEntryPath(capabilityId: CookbookCapabilityId, entryPath: string): boolean {
  const patterns: Partial<Record<CookbookCapabilityId, RegExp>> = {
    "sales-catalog": /^\/sales-items$/u,
    "menu-development": /^\/menu-development\/[^/?#]+$/u,
    pricing: /^\/pricing\/[^/?#]+$/u,
    "menu-production": /^\/menus\/[^/?#]+$/u,
    "branch-commercial": /^\/branches$/u,
  };
  return patterns[capabilityId]?.test(entryPath) ?? false;
}

function normalizeProductIntegration(
  integration: CookbookProductIntegration | null,
): CookbookProductIntegration | null {
  if (integration === null) return null;
  const routes: CookbookProductIntegration["routes"] = {
    ...(integration.routes.salesCatalog !== undefined && validEntryPath(
      "sales-catalog",
      integration.routes.salesCatalog.entryPath,
    ) ? { salesCatalog: integration.routes.salesCatalog } : {}),
    ...(integration.routes.menuDevelopment !== undefined && validEntryPath(
      "menu-development",
      integration.routes.menuDevelopment.entryPath,
    ) ? { menuDevelopment: integration.routes.menuDevelopment } : {}),
    ...(integration.routes.pricing !== undefined && validEntryPath(
      "pricing",
      integration.routes.pricing.entryPath,
    ) ? { pricing: integration.routes.pricing } : {}),
    ...(integration.routes.menuProduction !== undefined && validEntryPath(
      "menu-production",
      integration.routes.menuProduction.entryPath,
    ) ? { menuProduction: integration.routes.menuProduction } : {}),
    ...(integration.routes.branchCommercial !== undefined && validEntryPath(
      "branch-commercial",
      integration.routes.branchCommercial.entryPath,
    ) ? { branchCommercial: integration.routes.branchCommercial } : {}),
  };
  return Object.keys(routes).length === 0 ? null : { Provider: integration.Provider, routes };
}

function activeProductIntegration(
  runtime: CookbookRuntime,
  managedIntegration: CookbookProductIntegration | undefined,
): CookbookProductIntegration | null {
  if (runtime.mode === "local-filesystem") return normalizeProductIntegration(LOCAL_PRODUCT_INTEGRATION);
  if (runtime.mode === "managed-owner") return normalizeProductIntegration(managedIntegration ?? null);
  return null;
}

function integrationCapabilities(
  integration: CookbookProductIntegration | null,
): readonly CookbookCapabilityId[] {
  if (integration === null) return [];
  const capabilities: CookbookCapabilityId[] = [];
  if (integration.routes.salesCatalog !== undefined) capabilities.push("sales-catalog");
  if (integration.routes.menuDevelopment !== undefined) capabilities.push("menu-development");
  if (integration.routes.pricing !== undefined) capabilities.push("pricing");
  if (integration.routes.menuProduction !== undefined) capabilities.push("menu-production");
  if (integration.routes.branchCommercial !== undefined) capabilities.push("branch-commercial");
  return capabilities;
}

function integrationEntryPaths(
  integration: CookbookProductIntegration | null,
): Partial<Record<CookbookCapabilityId, string>> {
  if (integration === null) return {};
  return {
    ...(integration.routes.salesCatalog === undefined ? {} : {
      "sales-catalog": integration.routes.salesCatalog.entryPath,
    }),
    ...(integration.routes.menuDevelopment === undefined ? {} : {
      "menu-development": integration.routes.menuDevelopment.entryPath,
    }),
    ...(integration.routes.pricing === undefined ? {} : {
      pricing: integration.routes.pricing.entryPath,
    }),
    ...(integration.routes.menuProduction === undefined ? {} : {
      "menu-production": integration.routes.menuProduction.entryPath,
    }),
    ...(integration.routes.branchCommercial === undefined ? {} : {
      "branch-commercial": integration.routes.branchCommercial.entryPath,
    }),
  };
}

function RoutePlaceholder({ title }: { title: string }) {
  return (
    <section className="route-placeholder" aria-label={title}>
      <h2>{title}</h2>
      <p>ตรวจสอบที่อยู่แล้วลองอีกครั้ง</p>
    </section>
  );
}

function KitchenRecipeLibraryRoute() {
  const location = useLocation();
  if (new URLSearchParams(location.search).get("mode") === "manage") {
    return <Navigate to="/recipes" replace />;
  }
  return <RecipeLibraryPage />;
}

function OwnerRecipeLibraryRoute({ writable }: { writable: boolean }) {
  const location = useLocation();
  if (!writable && new URLSearchParams(location.search).get("mode") === "manage") {
    return <Navigate to="/recipes" replace />;
  }
  return <RecipeLibraryPage />;
}

function KitchenRoutes() {
  return <Routes>
    <Route path="/" element={<Navigate to="/recipes" replace />} />
    <Route path="/recipes" element={<KitchenRecipeLibraryRoute />} />
    <Route path="/recipes/:recipeId" element={<RecipeDetailPage writable={false} />} />
    <Route path="/work/:recipeId" element={<WorkStagePage />} />
    <Route path="/print" element={<PrintCenterPage />} />
    <Route path="/home" element={<Navigate to="/recipes" replace />} />
    <Route path="/recipes/:recipeId/edit" element={<Navigate to="/recipes" replace />} />
    <Route path="/ingredients/new" element={<Navigate to="/recipes" replace />} />
    <Route path="/ingredients/replace" element={<Navigate to="/recipes" replace />} />
    <Route path="/food-cost" element={<Navigate to="/recipes" replace />} />
    <Route path="/food-cost/:recipeId" element={<Navigate to="/recipes" replace />} />
    <Route path="/pricing/:priceSetId" element={<Navigate to="/recipes" replace />} />
    <Route path="/menu-development/:projectId" element={<Navigate to="/recipes" replace />} />
    <Route path="/menus/:menuVersionId" element={<Navigate to="/recipes" replace />} />
    <Route path="/menus/:menuVersionId/print" element={<Navigate to="/recipes" replace />} />
    <Route path="/branches" element={<Navigate to="/recipes" replace />} />
    <Route path="/knowledge" element={<Navigate to="/recipes" replace />} />
    <Route path="/settings" element={<Navigate to="/recipes" replace />} />
    <Route path="/source-review" element={<Navigate to="/recipes" replace />} />
    <Route path="*" element={<RoutePlaceholder title="ไม่พบหน้าที่ต้องการ" />} />
  </Routes>;
}

function OwnerRoutes({
  runtime,
  productIntegration,
  capabilities,
}: {
  runtime: CookbookRuntime;
  productIntegration: CookbookProductIntegration | null;
  capabilities: ReturnType<typeof resolveCookbookCapabilities>;
}) {
  const writeRoute = (element: ReactNode) => isCookbookCapabilityAvailable(capabilities, "recipe-management")
    ? element
    : <Navigate to="/recipes" replace />;
  const foodCostRoute = (element: ReactNode) => isCookbookCapabilityAvailable(capabilities, "food-cost")
    ? element
    : <Navigate to="/recipes" replace />;

  const menuProductionRoute = productIntegration?.routes.menuProduction?.element
    ?? <MenuProductionUnavailablePage />;
  const menuPrintRoute = productIntegration?.routes.menuProduction?.printElement
    ?? <MenuProductionUnavailablePage />;
  const pricingRoute = productIntegration?.routes.pricing?.element ?? <PricingUnavailablePage />;
  const menuDevelopmentRoute = productIntegration?.routes.menuDevelopment?.element
    ?? <MenuDevelopmentUnavailablePage />;
  const branchCommercialRoute = productIntegration?.routes.branchCommercial?.element
    ?? <BranchCommercialUnavailablePage />;
  const salesCatalogRoute = productIntegration?.routes.salesCatalog?.element
    ?? <RoutePlaceholder title="ยังไม่เชื่อมรายการขายกลาง" />;

  const routes = <Routes>
    <Route path="/" element={<Navigate to="/home" replace />} />
    <Route path="/home" element={(
      <CookbookHomePage
        writable={isCookbookCapabilityAvailable(capabilities, "recipe-management")}
        foodCostAvailable={isCookbookCapabilityAvailable(capabilities, "food-cost")}
      />
    )} />
    <Route path="/recipes" element={<OwnerRecipeLibraryRoute writable={runtime.writable} />} />
    <Route path="/recipes/:recipeId" element={<RecipeDetailPage writable={runtime.writable} />} />
    <Route path="/recipes/:recipeId/edit" element={writeRoute(<RecipeEditor />)} />
    <Route path="/work/:recipeId" element={<WorkStagePage />} />
    <Route path="/print" element={<PrintCenterPage />} />
    <Route path="/ingredients/new" element={writeRoute(<IngredientCreateUnavailablePage />)} />
    <Route path="/ingredients/replace" element={writeRoute(<IngredientReplacementPage />)} />
    <Route path="/food-cost" element={foodCostRoute(<FoodCostPage />)} />
    <Route path="/food-cost/:recipeId" element={foodCostRoute(<FoodCostPage />)} />
    <Route path="/sales-items" element={salesCatalogRoute} />
    <Route path="/pricing/:priceSetId" element={pricingRoute} />
    <Route path="/menu-development/:projectId" element={menuDevelopmentRoute} />
    <Route path="/menus/:menuVersionId" element={menuProductionRoute} />
    <Route path="/menus/:menuVersionId/print" element={menuPrintRoute} />
    <Route path="/branches" element={branchCommercialRoute} />
    <Route path="/knowledge" element={<MeasurementKnowledgePage />} />
    <Route path="/settings" element={<CookbookSettingsPage runtime={runtime} capabilities={capabilities} />} />
    <Route path="*" element={<RoutePlaceholder title="ไม่พบหน้าที่ต้องการ" />} />
  </Routes>;
  if (productIntegration === null) return routes;
  const ProductProvider = productIntegration.Provider;
  return <ProductProvider>{routes}</ProductProvider>;
}

export function AppRoutes({
  runtime = resolveCookbookRuntime("local-filesystem"),
  productIntegration: managedProductIntegration,
}: {
  runtime?: CookbookRuntime;
  productIntegration?: CookbookProductIntegration;
}) {
  const productIntegration = activeProductIntegration(runtime, managedProductIntegration);
  const capabilities = resolveCookbookCapabilities(
    runtime,
    integrationCapabilities(productIntegration),
  );
  return (
    <AppShell
      runtime={runtime}
      capabilities={capabilities}
      productEntryPaths={integrationEntryPaths(productIntegration)}
    >
      {runtime.surface === "kitchen" ? <KitchenRoutes /> : (
        <OwnerRoutes
          runtime={runtime}
          productIntegration={productIntegration}
          capabilities={capabilities}
        />
      )}
    </AppShell>
  );
}

export function AppRouter({
  runtime = resolveCookbookRuntime("local-filesystem"),
  productIntegration,
}: {
  runtime?: CookbookRuntime;
  productIntegration?: CookbookProductIntegration;
}) {
  return (
    <HashRouter>
      <AppRoutes runtime={runtime} productIntegration={productIntegration} />
    </HashRouter>
  );
}
