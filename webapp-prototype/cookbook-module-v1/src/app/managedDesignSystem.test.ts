// @ts-expect-error -- Vitest runs in Node, while the browser tsconfig intentionally excludes Node types.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const MANAGED_STYLESHEETS = [
  "src/features/auth/managed-owner-auth.css",
  "src/features/branches/managed-branch-commercial.css",
  "src/features/branches/managed-commercial-foundation.css",
  "src/features/menuProduction/managed-menu-version.css",
  "src/features/pricing/managed-pricing.css",
  "src/features/salesCatalog/managed-sales-catalog.css",
] as const;

const RAW_COLOR_FUNCTION = /\b(?:color-mix|hsl|hsla|hwb|lab|lch|oklab|oklch|rgb|rgba)\(/iu;
const COLOR_BEARING_PROPERTY = /(?:^|-)color$|^background(?:-color)?$|^border(?:-(?:bottom|left|right|top))?$|^outline$|^(?:box|text)-shadow$|^(?:fill|stroke)$/u;
const NON_PALETTE_VALUE = /^(?:0|currentcolor|inherit|initial|none|transparent|unset)$/iu;

function managedStyleViolations(stylesheet: string): readonly string[] {
  const violations: string[] = [];
  if (/#[\da-f]{3,8}\b/iu.test(stylesheet)) violations.push("raw hex color");
  if (RAW_COLOR_FUNCTION.test(stylesheet)) violations.push("raw color function");
  for (const match of stylesheet.matchAll(/var\(\s*--([\w-]+)/gu)) {
    if (!match[1]?.startsWith("cb-")) violations.push(`non-cookbook token: --${match[1]}`);
  }
  for (const match of stylesheet.matchAll(/([\w-]+)\s*:\s*([^;{}]+);/gu)) {
    const [, property = "", rawValue = ""] = match;
    if (!COLOR_BEARING_PROPERTY.test(property)) continue;
    const value = rawValue.trim();
    if (!value.includes("var(--cb-") && !NON_PALETTE_VALUE.test(value)) {
      violations.push(`non-token ${property}: ${value}`);
    }
  }
  return violations;
}

describe("managed product design system", () => {
  test.each(MANAGED_STYLESHEETS)("uses repository tokens in %s", (path) => {
    const stylesheet = readFileSync(path, "utf8");

    expect(managedStyleViolations(stylesheet)).toEqual([]);
    expect(stylesheet).toContain("min-height: 2.75rem");
    expect(stylesheet).toContain("@media (max-width: 48rem)");
  });

  test.each([
    ["hex", "color: #fff;"],
    ["color function", "background: rgb(255 255 255 / 80%);"],
    ["named color", "border: 1px solid red;"],
    ["foreign token", "color: var(--legacy-ink);"],
    ["foreign token with fallback", "padding: var(--legacy-space, 1rem);"],
  ])("rejects %s outside the repository palette", (_case, stylesheet) => {
    expect(managedStyleViolations(stylesheet)).not.toEqual([]);
  });
});
