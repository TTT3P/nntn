import { describe, expect, test } from "vitest";
import {
  parseSupabaseCommercialConfig,
  SupabaseCommercialConfigError,
} from "./SupabaseCommercialConfig.ts";

const projectUrl = "https://example-project.supabase.co";
const publishableKey = "sb_publishable_12345678901234567890";

function legacyJwt(role: string): string {
  const encode = (value: unknown) => btoa(JSON.stringify(value))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role })}.signature`;
}

describe("Supabase Commercial configuration", () => {
  test("accepts and normalizes a browser-safe Supabase project configuration", () => {
    expect(parseSupabaseCommercialConfig({
      url: `${projectUrl}/`,
      publishableKey,
    })).toEqual({ url: projectUrl, publishableKey });
  });

  test("accepts a legacy anon JWT but rejects privileged or opaque credentials", () => {
    expect(parseSupabaseCommercialConfig({
      url: projectUrl,
      publishableKey: legacyJwt("anon"),
    }).publishableKey).toBe(legacyJwt("anon"));

    for (const forbiddenKey of [
      "sb_secret_server-only-value",
      legacyJwt("service_role"),
      legacyJwt("authenticated"),
    ]) {
      expect(() => parseSupabaseCommercialConfig({
        url: projectUrl,
        publishableKey: forbiddenKey,
      })).toThrow(expect.objectContaining({
        code: "SUPABASE_PRIVILEGED_KEY_FORBIDDEN",
      }));
    }
  });

  test.each([
    ["missing URL", { url: undefined, publishableKey }],
    ["HTTP URL", { url: "http://example-project.supabase.co", publishableKey }],
    ["non-Supabase host", { url: "https://example.com", publishableKey }],
    ["URL credentials", { url: "https://user:pass@example-project.supabase.co", publishableKey }],
    ["URL path", { url: `${projectUrl}/rest/v1`, publishableKey }],
    ["missing key", { url: projectUrl, publishableKey: undefined }],
    ["whitespace key", { url: projectUrl, publishableKey: ` ${publishableKey}` }],
    ["opaque key", { url: projectUrl, publishableKey: "not-a-publishable-key" }],
    ["malformed JWT", { url: projectUrl, publishableKey: "one.two.three" }],
  ])("fails closed for %s", (_label, input) => {
    expect(() => parseSupabaseCommercialConfig(input)).toThrow(SupabaseCommercialConfigError);
  });
});
