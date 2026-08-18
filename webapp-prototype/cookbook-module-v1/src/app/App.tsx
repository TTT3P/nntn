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
  runtime = resolveCookbookRuntime("local-filesystem"),
}: {
  repository?: CookbookRepository;
  documentClient?: CookbookDocumentClient | null;
  ingredientMasterClient?: IngredientMasterClient;
  recipeRevisionStore?: RecipeRevisionStore;
  productIntegration?: CookbookProductIntegration;
  commercialFoundationGateway?: CommercialFoundationGateway;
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
  const routesWithCommercialFoundation = runtime.mode === "managed-owner"
    && commercialFoundationGateway !== undefined
    ? <ManagedCommercialFoundationProvider gateway={commercialFoundationGateway}>
      {routes}
    </ManagedCommercialFoundationProvider>
    : routes;

  return (
    <PrototypeProvider repository={repository}>
      <IngredientMasterProvider client={activeIngredientMasterClient}>
        <RecipeRevisionProvider store={activeRecipeRevisionStore}>
          {activeDocumentClient === undefined ? routesWithCommercialFoundation : (
            <CookbookDocumentBoundary client={activeDocumentClient}>
              {routesWithCommercialFoundation}
            </CookbookDocumentBoundary>
          )}
        </RecipeRevisionProvider>
      </IngredientMasterProvider>
    </PrototypeProvider>
  );
}
