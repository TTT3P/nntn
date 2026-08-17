import { describe, expect, test } from "vitest";
import { parsePrintUrlState, serializePrintUrlState } from "./printUrlState.ts";

describe("printUrlState", () => {
  test("round-trips a manual print set without losing mixed recipe identities", () => {
    const state = parsePrintUrlState(new URLSearchParams(
      "recipe=RCP-021&recipe=s~0031&set=manual&output=master&stage=prep&template=two-up&multiplier=3&status=approved&dependencies=reference",
    ), []);

    expect(state).toEqual({
      selectedRecipeIds: ["RCP-021", "1"],
      printSetMode: { kind: "manual", dependencyPolicy: "reference" },
      outputIntent: "master",
      stage: "prep",
      template: "two-up",
      multiplierText: "3",
      previewMode: "approved",
    });
    expect(serializePrintUrlState(state).toString()).toBe(
      "recipe=RCP-021&recipe=s%7E0031&output=master&stage=prep&template=two-up&multiplier=3&status=approved&dependencies=reference",
    );
  });

  test("uses allowlisted safe defaults for invalid URL state", () => {
    expect(parsePrintUrlState(new URLSearchParams(
      "recipe=bad&id=secret&set=collection&collection=wrong&output=print-now&stage=hack&template=huge&multiplier=-2&status=hidden&dependencies=all",
    ), [165])).toEqual({
      selectedRecipeIds: [],
      printSetMode: { kind: "manual", dependencyPolicy: "include" },
      outputIntent: "station",
      stage: "all",
      template: "auto",
      multiplierText: "1",
      previewMode: "draft",
    });
  });

  test("restores collection and daily print-set identities", () => {
    expect(parsePrintUrlState(new URLSearchParams("set=collection&collection=sauce&output=booklet"), [])).toMatchObject({
      printSetMode: { kind: "collection", collectionKey: "sauce" },
      outputIntent: "booklet",
    });
    expect(parsePrintUrlState(new URLSearchParams("set=daily"), [])).toMatchObject({
      printSetMode: { kind: "daily" },
    });
  });

  test("preserves an explicitly empty selection instead of restoring fallback recipes", () => {
    const empty = parsePrintUrlState(new URLSearchParams("selection=none"), [165]);
    expect(empty.selectedRecipeIds).toEqual([]);
    expect(serializePrintUrlState(empty).get("selection")).toBe("none");
  });
});
