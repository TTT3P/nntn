import type { ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { resolveCookbookRuntime, type CookbookRuntime } from "../config/cookbookRuntime";
import {
  isCookbookCapabilityAvailable,
  resolveCookbookCapabilities,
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

function OwnerRoutes({ runtime }: { runtime: CookbookRuntime }) {
  const capabilities = resolveCookbookCapabilities(runtime);
  const writeRoute = (element: ReactNode) => isCookbookCapabilityAvailable(capabilities, "recipe-management")
    ? element
    : <Navigate to="/recipes" replace />;
  const foodCostRoute = (element: ReactNode) => isCookbookCapabilityAvailable(capabilities, "food-cost")
    ? element
    : <Navigate to="/recipes" replace />;

  const menuProductionRoute = isCookbookCapabilityAvailable(capabilities, "menu-production")
    ? <MenuProductionPage />
    : <MenuProductionUnavailablePage />;
  const menuPrintRoute = isCookbookCapabilityAvailable(capabilities, "menu-production")
    ? <MenuProductionPage print />
    : <MenuProductionUnavailablePage />;
  const pricingRoute = isCookbookCapabilityAvailable(capabilities, "pricing")
    ? <PricingPage />
    : <PricingUnavailablePage />;
  const menuDevelopmentRoute = isCookbookCapabilityAvailable(capabilities, "menu-development")
    ? <MenuDevelopmentPage />
    : <MenuDevelopmentUnavailablePage />;
  const branchCommercialRoute = isCookbookCapabilityAvailable(capabilities, "branch-commercial")
    ? <LocalBranchCommercialProvider><BranchCommercialPage /></LocalBranchCommercialProvider>
    : <BranchCommercialUnavailablePage />;

  return <LocalMenuDevelopmentProvider><LocalPricingProvider><LocalMenuVersionProvider><Routes>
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
    <Route path="/pricing/:priceSetId" element={pricingRoute} />
    <Route path="/menu-development/:projectId" element={menuDevelopmentRoute} />
    <Route path="/menus/:menuVersionId" element={menuProductionRoute} />
    <Route path="/menus/:menuVersionId/print" element={menuPrintRoute} />
    <Route path="/branches" element={branchCommercialRoute} />
    <Route path="/knowledge" element={<MeasurementKnowledgePage />} />
    <Route path="/settings" element={<CookbookSettingsPage runtime={runtime} />} />
    <Route path="*" element={<RoutePlaceholder title="ไม่พบหน้าที่ต้องการ" />} />
  </Routes></LocalMenuVersionProvider></LocalPricingProvider></LocalMenuDevelopmentProvider>;
}

export function AppRoutes({
  runtime = resolveCookbookRuntime("local-filesystem"),
}: {
  runtime?: CookbookRuntime;
}) {
  return (
    <AppShell runtime={runtime}>
      {runtime.surface === "kitchen" ? <KitchenRoutes /> : <OwnerRoutes runtime={runtime} />}
    </AppShell>
  );
}

export function AppRouter({
  runtime = resolveCookbookRuntime("local-filesystem"),
}: {
  runtime?: CookbookRuntime;
}) {
  return (
    <HashRouter>
      <AppRoutes runtime={runtime} />
    </HashRouter>
  );
}
