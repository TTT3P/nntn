import { describe, expect, test } from "vitest";
import { resolveCookbookRuntime } from "./cookbookRuntime";

describe("resolveCookbookRuntime", () => {
  test.each([
    ["fixture-demo", { mode: "fixture-demo", source: "fixture", surface: "owner", writable: false }],
    ["local-filesystem", { mode: "local-filesystem", source: "local-filesystem", surface: "owner", writable: true }],
    ["managed-owner", { mode: "managed-owner", source: "managed", surface: "owner", writable: true }],
    ["managed-kitchen", { mode: "managed-kitchen", source: "managed", surface: "kitchen", writable: false }],
  ] as const)("resolves %s without inferring capabilities", (value, expected) => {
    expect(resolveCookbookRuntime(value)).toEqual(expected);
  });

  test.each([undefined, "", "owner", "kitchen", "production"])("rejects unconfigured or unknown runtime %s", (value) => {
    expect(() => resolveCookbookRuntime(value)).toThrow("COOKBOOK_RUNTIME_REQUIRED");
  });
});
