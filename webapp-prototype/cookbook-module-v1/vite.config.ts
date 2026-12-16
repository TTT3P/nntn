import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cookbookSotPlugin } from "./dev/cookbookSotPlugin.ts";

const moduleDirectory = dirname(fileURLToPath(import.meta.url));
const defaultVaultRoot = resolve(moduleDirectory, "../../../../../..", "vault/nntn");
const managedKitchenTestAccess = process.env.COOKBOOK_MANAGED_KITCHEN_TEST === "1";
const localFilesystemAdapterEnabled =
  process.env.VITE_COOKBOOK_RUNTIME === "local-filesystem" || managedKitchenTestAccess;

export default defineConfig({
  base: "/nntn-cookbook/",
  plugins: [
    react(),
    ...(localFilesystemAdapterEnabled ? [cookbookSotPlugin({
      vaultRoot: process.env.NNTN_VAULT_ROOT ?? defaultVaultRoot,
      managedKitchenTestAccess,
    })] : []),
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.{test,spec}.{ts,tsx}", "dev/**/*.{test,spec}.ts"],
    setupFiles: "./src/test/setup.ts",
  },
});
