import { Fragment, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./app/App";
import { resolveCookbookRuntime } from "./config/cookbookRuntime";
import { createSupabaseCommercialGateways } from "./data/commercial/SupabaseCommercialTransport.ts";
import { createManagedKitchenClientsFromOrigin } from "./data/managedKitchen/ManagedKitchenClients.ts";
import { PreviewCookbookDocumentClient } from "./data/PreviewCookbookDocumentClient.ts";
import type { CookbookProductIntegration } from "./app/router.tsx";
import { ManagedSalesCatalogPage } from "./features/salesCatalog/ManagedSalesCatalogPage.tsx";
import { ManagedPricingPage } from "./features/pricing/ManagedPricingPage.tsx";
import { ManagedBranchCommercialPage } from "./features/branches/ManagedBranchCommercialPage.tsx";
import { ManagedMenuVersionPage } from "./features/menuProduction/ManagedMenuVersionPage.tsx";

const runtime = resolveCookbookRuntime(import.meta.env.VITE_COOKBOOK_RUNTIME);
const managedKitchenClients = runtime.mode === "managed-kitchen"
  ? createManagedKitchenClientsFromOrigin(import.meta.env.VITE_COOKBOOK_KITCHEN_ACCESS_ORIGIN)
  : null;
const previewDocumentClient = runtime.mode === "fixture-demo"
  && import.meta.env.VITE_COOKBOOK_PREVIEW_DOCUMENT_URL !== undefined
  ? new PreviewCookbookDocumentClient(import.meta.env.VITE_COOKBOOK_PREVIEW_DOCUMENT_URL)
  : undefined;
const commercialGateways = runtime.mode === "managed-owner"
  && import.meta.env.VITE_SUPABASE_URL !== undefined
  && import.meta.env.VITE_SUPABASE_ANON_KEY !== undefined
  ? createSupabaseCommercialGateways({
    url: import.meta.env.VITE_SUPABASE_URL,
    publishableKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  })
  : null;
const managedProductIntegration: CookbookProductIntegration | undefined = commercialGateways === null
  ? undefined
  : {
    Provider: Fragment,
    routes: {
      salesCatalog: {
        entryPath: "/sales-items",
        element: <ManagedSalesCatalogPage />,
      },
      pricing: {
        entryPath: "/pricing/managed",
        element: <ManagedPricingPage />,
      },
      branchCommercial: {
        entryPath: "/branches",
        element: <ManagedBranchCommercialPage />,
      },
      menuProduction: {
        entryPath: "/menus/managed",
        element: <ManagedMenuVersionPage />,
        printElement: <ManagedMenuVersionPage print />,
      },
    },
  };

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App
      runtime={runtime}
      productIntegration={managedProductIntegration}
      {...(commercialGateways === null ? {} : {
        commercialSessionGateway: commercialGateways.session,
        commercialFoundationGateway: commercialGateways.foundation,
        salesCatalogGateway: commercialGateways.salesCatalog,
        pricingGateway: commercialGateways.pricing,
        branchCommercialGateway: commercialGateways.branchCommercial,
        menuVersionGateway: commercialGateways.menuVersion,
      })}
      {...(previewDocumentClient === undefined ? {} : { documentClient: previewDocumentClient })}
      {...(managedKitchenClients === null ? {} : {
        documentClient: managedKitchenClients.documentClient,
        ingredientMasterClient: managedKitchenClients.ingredientMasterClient,
        recipeRevisionStore: managedKitchenClients.recipeRevisionStore,
      })}
    />
  </StrictMode>,
);
