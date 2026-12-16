export type CookbookRuntimeMode =
  | "fixture-demo"
  | "local-filesystem"
  | "managed-owner"
  | "managed-kitchen";

export type CookbookRuntime = {
  mode: CookbookRuntimeMode;
  source: "fixture" | "local-filesystem" | "managed";
  surface: "owner" | "kitchen";
  writable: boolean;
};

const RUNTIMES: Record<CookbookRuntimeMode, CookbookRuntime> = {
  "fixture-demo": { mode: "fixture-demo", source: "fixture", surface: "owner", writable: false },
  "local-filesystem": { mode: "local-filesystem", source: "local-filesystem", surface: "owner", writable: true },
  "managed-owner": { mode: "managed-owner", source: "managed", surface: "owner", writable: true },
  "managed-kitchen": { mode: "managed-kitchen", source: "managed", surface: "kitchen", writable: false },
};

export function resolveCookbookRuntime(value: string | undefined): CookbookRuntime {
  if (value === undefined || !(value in RUNTIMES)) {
    throw new Error("COOKBOOK_RUNTIME_REQUIRED");
  }
  return RUNTIMES[value as CookbookRuntimeMode];
}
