export type SupabaseCommercialConfigErrorCode =
  | "SUPABASE_URL_REQUIRED"
  | "SUPABASE_URL_INVALID"
  | "SUPABASE_PUBLISHABLE_KEY_REQUIRED"
  | "SUPABASE_PUBLISHABLE_KEY_INVALID"
  | "SUPABASE_PRIVILEGED_KEY_FORBIDDEN";

export interface SupabaseCommercialConfig {
  readonly url: string;
  readonly publishableKey: string;
}

export class SupabaseCommercialConfigError extends Error {
  readonly code: SupabaseCommercialConfigErrorCode;

  constructor(code: SupabaseCommercialConfigErrorCode) {
    super(code);
    this.name = "SupabaseCommercialConfigError";
    this.code = code;
  }
}

function configError(code: SupabaseCommercialConfigErrorCode): never {
  throw new SupabaseCommercialConfigError(code);
}

function parseProjectUrl(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return configError("SUPABASE_URL_REQUIRED");
  }
  if (typeof value !== "string" || value.trim() !== value) {
    return configError("SUPABASE_URL_INVALID");
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return configError("SUPABASE_URL_INVALID");
  }
  if (
    url.protocol !== "https:"
    || !/^[a-z0-9-]+\.supabase\.co$/u.test(url.hostname)
    || url.username !== ""
    || url.password !== ""
    || (url.pathname !== "/" && url.pathname !== "")
    || url.search !== ""
    || url.hash !== ""
  ) return configError("SUPABASE_URL_INVALID");
  return url.origin;
}

function decodeJwtRole(key: string): unknown {
  const segments = key.split(".");
  if (segments.length !== 3) return null;
  try {
    const base64 = segments[1]!
      .replaceAll("-", "+")
      .replaceAll("_", "/")
      .padEnd(Math.ceil(segments[1]!.length / 4) * 4, "=");
    const value = JSON.parse(globalThis.atob(base64)) as unknown;
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>).role
      : null;
  } catch {
    return null;
  }
}

function parsePublishableKey(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return configError("SUPABASE_PUBLISHABLE_KEY_REQUIRED");
  }
  if (typeof value !== "string" || value.trim() !== value) {
    return configError("SUPABASE_PUBLISHABLE_KEY_INVALID");
  }
  if (value.startsWith("sb_secret_")) {
    return configError("SUPABASE_PRIVILEGED_KEY_FORBIDDEN");
  }
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/u.test(value)) return value;

  const role = decodeJwtRole(value);
  if (role === "anon") return value;
  if (typeof role === "string") return configError("SUPABASE_PRIVILEGED_KEY_FORBIDDEN");
  return configError("SUPABASE_PUBLISHABLE_KEY_INVALID");
}

export function parseSupabaseCommercialConfig(input: {
  readonly url?: unknown;
  readonly publishableKey?: unknown;
}): SupabaseCommercialConfig {
  return {
    url: parseProjectUrl(input.url),
    publishableKey: parsePublishableKey(input.publishableKey),
  };
}
