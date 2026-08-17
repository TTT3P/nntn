import { describe, expect, test } from "vitest";
import { parseMenuLayoutUrlState, serializeMenuLayoutUrlState } from "./menuLayoutUrlState.ts";

describe("menu layout URL state", () => {
  test("uses one explicit default only when no layout query exists", () => {
    const result = parseMenuLayoutUrlState(new URLSearchParams());
    expect(result).toMatchObject({
      state: "ready",
      template: {
        paperSize: "A4",
        orientation: "portrait",
        columnCount: 2,
        panelsPerSheet: 1,
        density: "comfortable",
      },
    });
  });

  test("round-trips a supported layout into a shareable query", () => {
    const serialized = serializeMenuLayoutUrlState({
      templateId: "menu-A3-landscape-c4-p1-compact",
      revision: 1,
      paperSize: "A3",
      orientation: "landscape",
      columnCount: 4,
      panelsPerSheet: 1,
      density: "compact",
    });
    expect(serialized.toString()).toBe(
      "paper=A3&orientation=landscape&columns=4&panels=1&density=compact",
    );
    expect(parseMenuLayoutUrlState(serialized)).toMatchObject({
      state: "ready",
      template: { paperSize: "A3", orientation: "landscape", columnCount: 4 },
    });
  });

  test.each([
    "paper=A4",
    "paper=A5&orientation=portrait&columns=1&panels=1&density=comfortable",
    "paper=A4&orientation=portrait&columns=3&panels=1&density=comfortable",
    "paper=A4&orientation=portrait&columns=one&panels=1&density=comfortable",
    "paper=A4&orientation=portrait&columns=1&panels=1&density=tiny",
  ])("fails closed for an incomplete or unsupported query: %s", (query) => {
    expect(parseMenuLayoutUrlState(new URLSearchParams(query))).toEqual({ state: "invalid" });
  });
});
