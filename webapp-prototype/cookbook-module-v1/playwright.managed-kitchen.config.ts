import { defineConfig } from "@playwright/test";
import defaultConfig from "./playwright.config";

const host = "127.0.0.1";
const port = 4191;
const appBase = "/nntn-cookbook/";

export default defineConfig({
  ...defaultConfig,
  testMatch: ["cookbook-managed-kitchen.spec.ts"],
  testIgnore: [],
  outputDir: "node_modules/.cache/playwright-managed-kitchen-results",
  webServer: {
    command: `node scripts/prepare-cookbook-v6-test-vault.mjs && ./node_modules/.bin/tsc -b && VITE_COOKBOOK_RUNTIME=managed-kitchen VITE_COOKBOOK_KITCHEN_ACCESS_ORIGIN=http://${host}:${String(port)} ./node_modules/.bin/vite build && COOKBOOK_MANAGED_KITCHEN_TEST=1 NNTN_VAULT_ROOT=node_modules/.cache/cookbook-v6-e2e-vault ./node_modules/.bin/vite preview --host ${host} --port ${String(port)} --strictPort`,
    url: `http://${host}:${String(port)}${appBase}`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
  use: {
    ...defaultConfig.use,
    baseURL: `http://${host}:${String(port)}${appBase}`,
  },
});
