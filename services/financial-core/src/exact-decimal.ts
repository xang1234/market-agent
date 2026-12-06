// Exact finite decimals: lossless source-token parsing and canonical rendering
// (numeric-policy.v1 limits). BigInt stays internal; JSON and APIs carry
// decimal strings. Financial arithmetic is exact rational arithmetic in
// rational.ts; this module only converts between text and values and compares.
//
// This module must stay dependency-free: the web build type-checks it.

/** A local-only canonical decimal. BigInt never crosses a JSON or API boundary. */
export type ExactDecimal = Readonly<{ coefficient: bigint; scale: number }>;

export function compareExactDecimals(left: ExactDecimal, right: ExactDecimal): -1 | 0 | 1 {
  if (left.scale === right.scale) return compareBigInts(left.coefficient, right.coefficient);
  if (left.scale > right.scale) return compareBigInts(left.coefficient, right.coefficient * powerOfTen(left.scale - right.scale));
  return compareBigInts(left.coefficient * powerOfTen(right.scale - left.scale), right.coefficient);
}

function unsignedDigits(value: bigint): string { return (value < 0n ? -value : value).toString(); }
function powerOfTen(power: number): bigint { return 10n ** BigInt(power); }
function compareBigInts(left: bigint, right: bigint): -1 | 0 | 1 { return left < right ? -1 : left > right ? 1 : 0; }

// ---------------------------------------------------------------------------
// Financial decimals (numeric-policy.v1 limits)

export const FINANCIAL_DECIMAL_LIMITS = Object.freeze({
  max_source_token_length: 256,
  max_abs_exponent: 1000,
  max_coefficient_digits: 4096,
});

export type FinancialDecimalFailure = "malformed_decimal" | "numeric_limit_exceeded";
export type FinancialDecimalResult = { ok: true; value: ExactDecimal } | { ok: false; reason: FinancialDecimalFailure };

// JSON number grammar only: no leading "+", leading zeros, bare dots, or
// non-ASCII digits. Exponent digits are length-checked before conversion.
const FINANCIAL_TOKEN = /^(-?)(0|[1-9][0-9]*)(?:\.([0-9]+))?(?:[eE]([+-]?)([0-9]+))?$/u;
const MAX_EXPONENT_TOKEN_DIGITS = 5;
const ZERO: ExactDecimal = Object.freeze({ coefficient: 0n, scale: 0 });

/** Parses a source numeric token exactly. Never passes through Number. */
export function parseFinancialDecimal(token: string): FinancialDecimalResult {
  if (typeof token !== "string") return { ok: false, reason: "malformed_decimal" };
  if (token.length > FINANCIAL_DECIMAL_LIMITS.max_source_token_length) return limitExceeded();
  return parseDecimalText(token);
}

/** Renders plain canonical decimal text: no exponent, no trailing fractional zeros, no "-0". */
export function canonicalDecimalString(value: ExactDecimal): string {
  assertFinancialBounds(value);
  if (value.coefficient === 0n) return "0";
  const negative = value.coefficient < 0n;
  const digits = unsignedDigits(value.coefficient);
  let text: string;
  if (value.scale <= 0) {
    text = `${digits}${"0".repeat(-value.scale)}`;
  } else if (digits.length > value.scale) {
    text = `${digits.slice(0, digits.length - value.scale)}.${digits.slice(digits.length - value.scale)}`;
  } else {
    text = `0.${"0".repeat(value.scale - digits.length)}${digits}`;
  }
  if (text.includes(".")) text = text.replace(/0+$/u, "").replace(/\.$/u, "");
  return negative ? `-${text}` : text;
}

/**
 * Parses plain or exponent decimal text under the exponent/coefficient limits
 * without the source-token length limit. For derived values (e.g. rounded
 * quotients) produced inside the core; source tokens use parseFinancialDecimal.
 */
export function parseDerivedDecimalText(text: string): FinancialDecimalResult {
  if (typeof text !== "string") return { ok: false, reason: "malformed_decimal" };
  if (text.length > FINANCIAL_DECIMAL_LIMITS.max_coefficient_digits + FINANCIAL_DECIMAL_LIMITS.max_abs_exponent + 16) {
    return limitExceeded();
  }
  return parseDecimalText(text);
}

export function withinFinancialBounds(value: ExactDecimal): boolean {
  return (
    Number.isSafeInteger(value.scale) &&
    Math.abs(value.scale) <= FINANCIAL_DECIMAL_LIMITS.max_abs_exponent &&
    unsignedDigits(value.coefficient).length <= FINANCIAL_DECIMAL_LIMITS.max_coefficient_digits
  );
}

function parseDecimalText(text: string): FinancialDecimalResult {
  const match = FINANCIAL_TOKEN.exec(text);
  if (match === null) return { ok: false, reason: "malformed_decimal" };
  const [, sign, integer = "", fraction = "", exponentSign, exponentDigits] = match;
  let exponent = 0;
  if (exponentDigits !== undefined) {
    const trimmed = exponentDigits.replace(/^0+/u, "");
    if (trimmed.length > MAX_EXPONENT_TOKEN_DIGITS) return limitExceeded();
    exponent = Number(trimmed || "0") * (exponentSign === "-" ? -1 : 1);
  }
  const digits = `${integer}${fraction}`.replace(/^0+/u, "");
  if (digits.length === 0) return { ok: true, value: ZERO };
  if (digits.length > FINANCIAL_DECIMAL_LIMITS.max_coefficient_digits) return limitExceeded();
  const significant = digits.replace(/0+$/u, "");
  const scale = fraction.length - exponent - (digits.length - significant.length);
  if (Math.abs(scale) > FINANCIAL_DECIMAL_LIMITS.max_abs_exponent) return limitExceeded();
  const coefficient = BigInt(`${sign === "-" ? "-" : ""}${significant}`);
  return { ok: true, value: Object.freeze({ coefficient, scale }) };
}

function assertFinancialBounds(value: ExactDecimal): void {
  if (!withinFinancialBounds(value)) throw new RangeError("numeric_limit_exceeded");
}

function limitExceeded(): FinancialDecimalResult {
  return { ok: false, reason: "numeric_limit_exceeded" };
}
