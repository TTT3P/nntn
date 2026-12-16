import { describe, expect, test } from "vitest";

const domainSources = import.meta.glob("./**/*.ts", {
  eager: true,
  import: "default",
  query: "?raw",
}) as Record<string, string>;

const forbiddenDependencies = [
  { label: "migration adapter", pattern: /(?:^|\/)migration(?:\/|$)/u },
  { label: "application data", pattern: /(?:^|\/)data(?:\/|$)/u },
  { label: "Supabase client", pattern: /supabase/u },
  { label: "filesystem", pattern: /^(?:node:)?fs(?:\/promises)?$/u },
  { label: "DOCX parser", pattern: /docx/u },
  { label: "PDF parser", pattern: /pdf/u },
  { label: "browser UI", pattern: /^(?:react|react-dom|react-router-dom)$/u },
] as const;

function importedSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const importPattern = /(?:import|export)\s+(?:[^"']+?\s+from\s+)?["']([^"']+)["']/gu;
  for (const match of source.matchAll(importPattern)) specifiers.push(match[1]!);
  return specifiers;
}

describe("domain dependency boundary", () => {
  test("keeps source adapters and infrastructure outside the domain kernel", () => {
    const violations = Object.entries(domainSources)
      .filter(([path]) => !path.endsWith(".test.ts"))
      .flatMap(([path, source]) => importedSpecifiers(source).flatMap((specifier) =>
        forbiddenDependencies
          .filter(({ pattern }) => pattern.test(specifier))
          .map(({ label }) => `${path} imports ${label}: ${specifier}`),
      ));

    expect(violations).toEqual([]);
  });
});
