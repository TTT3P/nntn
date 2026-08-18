import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./app/App";
import { resolveCookbookRuntime } from "./config/cookbookRuntime";
import { createSupabaseCommercialFoundationGateway } from "./data/commercial/SupabaseCommercialTransport.ts";
import { createManagedKitchenClientsFromOrigin } from "./data/managedKitchen/ManagedKitchenClients.ts";
import { PreviewCookbookDocumentClient } from "./data/PreviewCookbookDocumentClient.ts";

const runtime = resolveCookbookRuntime(import.meta.env.VITE_COOKBOOK_RUNTIME);
const managedKitchenClients = runtime.mode === "managed-kitchen"
  ? createManagedKitchenClientsFromOrigin(import.meta.env.VITE_COOKBOOK_KITCHEN_ACCESS_ORIGIN)
  : null;
const previewDocumentClient = runtime.mode === "fixture-demo"
  && import.meta.env.VITE_COOKBOOK_PREVIEW_DOCUMENT_URL !== undefined
  ? new PreviewCookbookDocumentClient(import.meta.env.VITE_COOKBOOK_PREVIEW_DOCUMENT_URL)
  : undefined;
const commercialFoundationGateway = runtime.mode === "managed-owner"
  && import.meta.env.VITE_SUPABASE_URL !== undefined
  && import.meta.env.VITE_SUPABASE_ANON_KEY !== undefined
  ? createSupabaseCommercialFoundationGateway({
    url: import.meta.env.VITE_SUPABASE_URL,
    publishableKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  })
  : undefined;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App
      runtime={runtime}
      commercialFoundationGateway={commercialFoundationGateway}
      {...(previewDocumentClient === undefined ? {} : { documentClient: previewDocumentClient })}
      {...(managedKitchenClients === null ? {} : {
        documentClient: managedKitchenClients.documentClient,
        ingredientMasterClient: managedKitchenClients.ingredientMasterClient,
        recipeRevisionStore: managedKitchenClients.recipeRevisionStore,
      })}
    />
  </StrictMode>,
);
