import { describe, expect, test } from "vitest";
import { resolveCookbookRuntime } from "./cookbookRuntime.ts";
import {
  isCookbookCapabilityAvailable,
  resolveCookbookCapabilities,
} from "./cookbookCapabilities.ts";

describe("resolveCookbookCapabilities", () => {
  test("enables every owner workflow only in the local evaluation runtime", () => {
    const capabilities = resolveCookbookCapabilities(resolveCookbookRuntime("local-filesystem"));

    expect(capabilities.map(({ status }) => status)).toEqual([
      "available",
      "available",
      "available",
      "available",
      "available",
      "available",
    ]);
  });

  test("keeps managed owner data workflows while failing closed for unbound product providers", () => {
    const runtime = resolveCookbookRuntime("managed-owner");
    const capabilities = resolveCookbookCapabilities(runtime);

    expect(isCookbookCapabilityAvailable(capabilities, "recipe-management")).toBe(true);
    expect(isCookbookCapabilityAvailable(capabilities, "food-cost")).toBe(true);
    expect(isCookbookCapabilityAvailable(capabilities, "menu-development")).toBe(false);
    expect(isCookbookCapabilityAvailable(capabilities, "pricing")).toBe(false);
    expect(isCookbookCapabilityAvailable(capabilities, "menu-production")).toBe(false);
    expect(isCookbookCapabilityAvailable(capabilities, "branch-commercial")).toBe(false);
    expect(capabilities.filter(({ status }) => status === "requires-integration").map(({ capabilityId }) => capabilityId)).toEqual([
      "menu-development",
      "pricing",
      "menu-production",
      "branch-commercial",
    ]);
  });

  test("keeps fixture and kitchen surfaces free of owner-only workflows", () => {
    for (const mode of ["fixture-demo", "managed-kitchen"] as const) {
      const capabilities = resolveCookbookCapabilities(resolveCookbookRuntime(mode));
      expect(capabilities.every(({ status }) => status === "unavailable")).toBe(true);
    }
  });
});
