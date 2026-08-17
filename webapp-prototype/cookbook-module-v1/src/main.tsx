import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./app/App";
import { resolveCookbookRuntime } from "./config/cookbookRuntime";
import { createManagedKitchenClientsFromOrigin } from "./data/managedKitchen/ManagedKitchenClients.ts";

const runtime = resolveCookbookRuntime(import.meta.env.VITE_COOKBOOK_RUNTIME);
const managedKitchenClients = runtime.mode === "managed-kitchen"
  ? createManagedKitchenClientsFromOrigin(import.meta.env.VITE_COOKBOOK_KITCHEN_ACCESS_ORIGIN)
  : null;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App
      runtime={runtime}
      {...(managedKitchenClients === null ? {} : {
        documentClient: managedKitchenClients.documentClient,
        ingredientMasterClient: managedKitchenClients.ingredientMasterClient,
        recipeRevisionStore: managedKitchenClients.recipeRevisionStore,
      })}
    />
  </StrictMode>,
);
