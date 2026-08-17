import { describe, expect, test } from "vitest";
import {
  addExact,
  compareExact,
  divideExact,
  multiplyExact,
  parseExactNumber,
  roundHalfUp,
  serializeExact,
} from "./exactNumber.ts";

function parse(value: string) {
  const parsed = parseExactNumber(value);
  if (parsed === null) throw new Error(`invalid test number: ${value}`);
  return parsed;
}

describe("parseExactNumber", () => {
  test.each([
    ["2", { numerator: "2", denominator: "1" }],
    ["2.50", { numerator: "5", denominator: "2" }],
    ["1/2", { numerator: "1", denominator: "2" }],
    [" 0.01625 ", { numerator: "13", denominator: "800" }],
  ])("normalizes %s without binary floating point", (input, expected) => {
    expect(serializeExact(parse(input))).toEqual(expected);
  });

  test.each(["", "-1", "1,000", "1/0", "1/2/3", ".5", "NaN"])(
    "rejects unsupported numeric input %s",
    (input) => {
      expect(parseExactNumber(input)).toBeNull();
    },
  );
});

describe("exact arithmetic", () => {
  test("keeps addition, multiplication and division exact", () => {
    expect(serializeExact(addExact(parse("0.1"), parse("0.2"))))
      .toEqual({ numerator: "3", denominator: "10" });
    expect(serializeExact(multiplyExact(parse("52"), parse("0.16"))))
      .toEqual({ numerator: "208", denominator: "25" });
    expect(serializeExact(divideExact(parse("8.32"), parse("3.2"))!))
      .toEqual({ numerator: "13", denominator: "5" });
    expect(divideExact(parse("1"), parse("0"))).toBeNull();
    expect(compareExact(parse("0.30"), parse("3/10"))).toBe(0);
  });

  test.each([
    ["2.604", 2, "2.60"],
    ["2.605", 2, "2.61"],
    ["1/3", 2, "0.33"],
    ["0", 2, "0.00"],
  ])("rounds %s half-up to %i decimals", (input, places, expected) => {
    expect(roundHalfUp(parse(input), places)).toBe(expected);
  });

  test("rounds a negative result away from zero at the half boundary", () => {
    const negative = addExact(parse("1"), {
      numerator: -2005n,
      denominator: 1000n,
    });
    expect(roundHalfUp(negative, 2)).toBe("-1.01");
  });
});
