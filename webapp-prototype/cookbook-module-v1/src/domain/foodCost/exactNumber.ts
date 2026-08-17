export interface ExactNumber {
  numerator: bigint;
  denominator: bigint;
}

export interface SerializedExactNumber {
  numerator: string;
  denominator: string;
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  let a = absolute(left);
  let b = absolute(right);
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a === 0n ? 1n : a;
}

function normalize(numerator: bigint, denominator: bigint): ExactNumber {
  const sign = denominator < 0n ? -1n : 1n;
  const divisor = greatestCommonDivisor(numerator, denominator);
  return {
    numerator: numerator * sign / divisor,
    denominator: denominator * sign / divisor,
  };
}

export function parseExactNumber(text: string): ExactNumber | null {
  const value = text.trim();
  const fraction = /^(0|[1-9]\d*)\/([1-9]\d*)$/.exec(value);
  if (fraction !== null) {
    return normalize(BigInt(fraction[1]), BigInt(fraction[2]));
  }

  const decimal = /^(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value);
  if (decimal === null) return null;
  const fractionalDigits = decimal[2] ?? "";
  const denominator = 10n ** BigInt(fractionalDigits.length);
  const numerator = BigInt(`${decimal[1]}${fractionalDigits}`);
  return normalize(numerator, denominator);
}

export function addExact(left: ExactNumber, right: ExactNumber): ExactNumber {
  return normalize(
    left.numerator * right.denominator + right.numerator * left.denominator,
    left.denominator * right.denominator,
  );
}

export function multiplyExact(left: ExactNumber, right: ExactNumber): ExactNumber {
  return normalize(left.numerator * right.numerator, left.denominator * right.denominator);
}

export function divideExact(left: ExactNumber, right: ExactNumber): ExactNumber | null {
  if (right.numerator === 0n) return null;
  return normalize(left.numerator * right.denominator, left.denominator * right.numerator);
}

export function compareExact(left: ExactNumber, right: ExactNumber): -1 | 0 | 1 {
  const difference = left.numerator * right.denominator - right.numerator * left.denominator;
  if (difference === 0n) return 0;
  return difference < 0n ? -1 : 1;
}

export function roundHalfUp(value: ExactNumber, places: number): string {
  if (!Number.isSafeInteger(places) || places < 0) {
    throw new RangeError("places must be a non-negative safe integer");
  }

  const scale = 10n ** BigInt(places);
  const sign = value.numerator < 0n ? -1n : 1n;
  const scaledNumerator = absolute(value.numerator) * scale;
  const whole = scaledNumerator / value.denominator;
  const remainder = scaledNumerator % value.denominator;
  const roundedMagnitude = whole + (remainder * 2n >= value.denominator ? 1n : 0n);
  const digits = roundedMagnitude.toString().padStart(places + 1, "0");
  const prefix = sign < 0n && roundedMagnitude !== 0n ? "-" : "";
  if (places === 0) return `${prefix}${digits}`;
  return `${prefix}${digits.slice(0, -places)}.${digits.slice(-places)}`;
}

export function serializeExact(value: ExactNumber): SerializedExactNumber {
  const normalized = normalize(value.numerator, value.denominator);
  return {
    numerator: normalized.numerator.toString(),
    denominator: normalized.denominator.toString(),
  };
}
