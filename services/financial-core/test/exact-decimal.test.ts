import assert from "node:assert/strict";
import test from "node:test";
import { canonicalDecimalString, parseFinancialDecimal, type ExactDecimal } from "../src/exact-decimal.ts";

// ---------------------------------------------------------------------------
// Financial decimals: source tokens preserved exactly.

function parsed(token: string): ExactDecimal {
  const result = parseFinancialDecimal(token);
  assert.equal(result.ok, true, `${token} should parse: ${JSON.stringify(!result.ok && result.reason)}`);
  return (result as { value: ExactDecimal }).value;
}

function canonical(token: string): string {
  return canonicalDecimalString(parsed(token));
}

test("source tokens survive parsing without passing through Number", () => {
  assert.equal(canonical("9007199254740993"), "9007199254740993");
  assert.equal(canonical("-9007199254740993"), "-9007199254740993");
  assert.equal(canonical("0.1000000000000000000001"), "0.1000000000000000000001");
  assert.equal(canonical("1.234567890123456789e+6"), "1234567.890123456789");
  assert.equal(canonical("1.234567890123456789E-3"), "0.001234567890123456789");
  assert.equal(canonical("383285000000"), "383285000000");
  assert.equal(canonical("1.50"), "1.5");
  assert.equal(canonical("100.000"), "100");
});

test("negative zero and zero exponents normalize to 0", () => {
  for (const token of ["-0", "-0.000", "0e10", "0.0e-5", "-0E+3"]) {
    assert.equal(canonical(token), "0", token);
    assert.deepEqual(parsed(token), { coefficient: 0n, scale: 0 });
  }
});

test("malformed tokens fail deterministically", () => {
  for (const token of ["", " 1", "1 ", "1..2", "abc", "Infinity", "NaN", "0x10", "1e", "e5", ".5", "5.", "+", "--1", "01", "1_000", "١٢"]) {
    assert.deepEqual(parseFinancialDecimal(token), { ok: false, reason: "malformed_decimal" }, JSON.stringify(token));
  }
});

test("versioned numeric limits fail before expansion", () => {
  assert.equal(canonical("1e1000").length, 1001);
  assert.equal(canonical("1e-1000"), `0.${"0".repeat(999)}1`);
  for (const token of ["1e1001", "1e-1001", "1e99999999999999999999", "1e-99999999999999999999", "9".repeat(257)]) {
    assert.deepEqual(parseFinancialDecimal(token), { ok: false, reason: "numeric_limit_exceeded" }, token.slice(0, 30));
  }
  assert.equal(canonical("9".repeat(256)), "9".repeat(256));
});
