import type { ReactNode } from "react";
import type { CookbookRepository } from "../data/CookbookRepository";
import { resolveCookbookRuntime, type CookbookRuntime } from "../config/cookbookRuntime";
import {
  HttpCookbookDocumentClient,
  type CookbookDocumentClient,
} from "../data/CookbookDocumentClient";
import { FixtureCookbookRepository } from "../data/FixtureCookbookRepository";
import { CookbookDocumentProvider } from "../features/cookbook/CookbookDocumentProvider";
import { HttpIngredientMasterClient } from "../data/ingredients/HttpIngredientMasterClient";
import type { IngredientMasterClient } from "../data/ingredients/IngredientMasterClient";
import { IngredientMasterProvider, useIngredientMaster } from "../features/ingredients/IngredientMasterProvider";
import { HttpRecipeRevisionStore } from "../data/revisions/HttpRecipeRevisionStore";
import type { RecipeRevisionStore } from "../data/revisions/RecipeRevisionStore";
import { RecipeRevisionProvider } from "../features/revisions/RecipeRevisionProvider";
import { PrototypeProvider, usePrototype } from "../prototype/PrototypeProvider";
import { AppRouter, type CookbookProductIntegration } from "./router";
import type { CommercialFoundationGateway } from "../data/commercial/SupabaseCommercialFoundationClient.ts";
import { ManagedCommercialFoundationProvider } from "../features/branches/ManagedCommercialFoundationProvider.tsx";
import type { SalesCatalogGateway } from "../data/commercial/SupabaseSalesCatalogClient.ts";
import { ManagedSalesCatalogProvider } from "../features/salesCatalog/ManagedSalesCatalogProvider.tsx";
import type { PricingGateway } from "../data/commercial/SupabasePricingClient.ts";
import { ManagedPricingProvider } from "../features/pricing/ManagedPricingProvider.tsx";
import type { BranchCommercialGateway } from "../data/commercial/SupabaseBranchCommercialClient.ts";
import { ManagedBranchCommercialProvider } from "../features/branches/ManagedBranchCommercialProvider.tsx";
import type { MenuVersionGateway } from "../data/commercial/SupabaseMenuVersionClient.ts";
import { ManagedMenuVersionProvider } from "../features/menuProduction/ManagedMenuVersionProvider.tsx";
import type { CommercialSessionGateway } from "../data/commercial/SupabaseCommercialSessionClient.ts";
import { ManagedOwnerSessionProvider } from "../features/auth/ManagedOwnerSessionProvider.tsx";
import { ManagedOwnerAuthBoundary } from "../features/auth/ManagedOwnerAuthBoundary.tsx";
import "./styles.css";

const fixtureRepository = new FixtureCookbookRepository();
const defaultDocumentClient = new HttpCookbookDocumentClient();
const defaultIngredientMasterClient = new HttpIngredientMasterClient();
const defaultRecipeRevisionStore = new HttpRecipeRevisionStore();
const fixtureIngredientMasterClient: IngredientMasterClient = {
  async load() {
    throw new Error("INGREDIENT_MASTER_UNAVAILABLE_IN_FIXTURE_DEMO");
  },
};
const fixtureRecipeRevisionStore: RecipeRevisionStore = {
  async read() {
    return null;
  },
  async compareAndSwap() {
    throw new Error("RECIPE_REVISION_WRITE_DISABLED_IN_FIXTURE_DEMO");
  },
};

function CookbookDocumentBoundary({
  children,
  client,
}: {
  children: ReactNode;
  client: CookbookDocumentClient;
}) {
  const { snapshot } = usePrototype();
  const ingredientMaster = useIngredientMaster();
  return (
    <CookbookDocumentProvider
      client={client}
      mediaSnapshot={snapshot}
      ingredientMaster={ingredientMaster.state === "ready" ? ingredientMaster.snapshot : null}
    >
      {children}
    </CookbookDocumentProvider>
  );
}

export function App({
  repository = fixtureRepository,
  documentClient,
  ingredientMasterClient,
  recipeRevisionStore,
  productIntegration,
  commercialFoundationGateway,
  salesCatalogGateway,
  pricingGateway,
  branchCommercialGateway,
  menuVersionGateway,
  commercialSessionGateway,
  runtime = resolveCookbookRuntime("local-filesystem"),
}: {
  repository?: CookbookRepository;
  documentClient?: CookbookDocumentClient | null;
  ingredientMasterClient?: IngredientMasterClient;
  recipeRevisionStore?: RecipeRevisionStore;
  productIntegration?: CookbookProductIntegration;
  commercialFoundationGateway?: CommercialFoundationGateway;
  salesCatalogGateway?: SalesCatalogGateway;
  pricingGateway?: PricingGateway;
  branchCommercialGateway?: BranchCommercialGateway;
  menuVersionGateway?: MenuVersionGateway;
  commercialSessionGateway?: CommercialSessionGateway;
  runtime?: CookbookRuntime;
}) {
  const activeDocumentClient = documentClient === undefined
    ? (runtime.source !== "fixture" && repository === fixtureRepository ? defaultDocumentClient : undefined)
    : (documentClient ?? undefined);
  const activeIngredientMasterClient = ingredientMasterClient ?? (
    runtime.source === "fixture" ? fixtureIngredientMasterClient : defaultIngredientMasterClient
  );
  const activeRecipeRevisionStore = recipeRevisionStore ?? (
    runtime.source === "fixture" ? fixtureRecipeRevisionStore : defaultRecipeRevisionStore
  );
  const routes = <AppRouter runtime={runtime} productIntegration={productIntegration} />;
  const routesWithMenuVersion = runtime.mode === "managed-owner" && menuVersionGateway !== undefined
    ? <ManagedMenuVersionProvider gateway={menuVersionGateway}>
      {routes}
    </ManagedMenuVersionProvider>
    : routes;
  const routesWithBranchCommercial = runtime.mode === "managed-owner"
    && branchCommercialGateway !== undefined
    ? <ManagedBranchCommercialProvider gateway={branchCommercialGateway}>
      {routesWithMenuVersion}
    </ManagedBranchCommercialProvider>
    : routesWithMenuVersion;
  const routesWithPricing = runtime.mode === "managed-owner" && pricingGateway !== undefined
    ? <ManagedPricingProvider gateway={pricingGateway}>
      {routesWithBranchCommercial}
    </ManagedPricingProvider>
    : routesWithBranchCommercial;
  const routesWithSalesCatalog = runtime.mode === "managed-owner" && salesCatalogGateway !== undefined
    ? <ManagedSalesCatalogProvider gateway={salesCatalogGateway}>
      {routesWithPricing}
    </ManagedSalesCatalogProvider>
    : routesWithPricing;
  const routesWithManagedCommercialData = runtime.mode === "managed-owner"
    && commercialFoundationGateway !== undefined
    ? <ManagedCommercialFoundationProvider gateway={commercialFoundationGateway}>
      {routesWithSalesCatalog}
    </ManagedCommercialFoundationProvider>
    : routesWithSalesCatalog;
  const documentRoutes = activeDocumentClient === undefined ? routesWithManagedCommercialData : (
    <CookbookDocumentBoundary client={activeDocumentClient}>
      {routesWithManagedCommercialData}
    </CookbookDocumentBoundary>
  );
  const appContent = (
    <PrototypeProvider repository={repository}>
      <IngredientMasterProvider client={activeIngredientMasterClient}>
        <RecipeRevisionProvider store={activeRecipeRevisionStore}>
          {documentRoutes}
        </RecipeRevisionProvider>
      </IngredientMasterProvider>
    </PrototypeProvider>
  );
  return runtime.mode === "managed-owner" && commercialSessionGateway !== undefined
    ? <ManagedOwnerSessionProvider gateway={commercialSessionGateway}>
      <ManagedOwnerAuthBoundary>{appContent}</ManagedOwnerAuthBoundary>
    </ManagedOwnerSessionProvider>
    : appContent;
}
