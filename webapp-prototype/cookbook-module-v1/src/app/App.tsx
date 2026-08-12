import type { ReactNode } from "react";
import type { CookbookRepository } from "../data/CookbookRepository";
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
import { AppRouter } from "./router";
import "./styles.css";

const fixtureRepository = new FixtureCookbookRepository();
const defaultDocumentClient = new HttpCookbookDocumentClient();
const defaultIngredientMasterClient = new HttpIngredientMasterClient();
const defaultRecipeRevisionStore = new HttpRecipeRevisionStore();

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
  ingredientMasterClient = defaultIngredientMasterClient,
  recipeRevisionStore = defaultRecipeRevisionStore,
}: {
  repository?: CookbookRepository;
  documentClient?: CookbookDocumentClient | null;
  ingredientMasterClient?: IngredientMasterClient;
  recipeRevisionStore?: RecipeRevisionStore;
}) {
  const activeDocumentClient = documentClient === undefined
    ? (repository === fixtureRepository ? defaultDocumentClient : undefined)
    : (documentClient ?? undefined);
  const routes = <AppRouter />;

  return (
    <PrototypeProvider repository={repository}>
      <IngredientMasterProvider client={ingredientMasterClient}>
        <RecipeRevisionProvider store={recipeRevisionStore}>
          {activeDocumentClient === undefined ? routes : (
            <CookbookDocumentBoundary client={activeDocumentClient}>
              {routes}
            </CookbookDocumentBoundary>
          )}
        </RecipeRevisionProvider>
      </IngredientMasterProvider>
    </PrototypeProvider>
  );
}
