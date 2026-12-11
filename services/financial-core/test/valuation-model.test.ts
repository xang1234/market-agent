// ADR 0006's valuation model and its reverse solve, checked against the ADR's
// own synthetic example and against each named outcome this module owns.

import assert from "node:assert/strict";
import test from "node:test";
import { parseFinancialDecimal } from "../src/exact-decimal.ts";
import { addRationals, compareRationals, multiplyRationals, rationalFromDecimal, type ExactRational } from "../src/rational.ts";
import { requiredGrowth, todaysMultiple, valuePerShare, type ValuationAssumptions, type ValuationInputs } from "../src/valuation-model.ts";

function q(text: string): ExactRational {
  const parsed = parseFinancialDecimal(text);
  assert.ok(parsed.ok, text);
  return rationalFromDecimal(parsed.value)!;
}

// F0 = 100, S0 = 10, N = 50, r = 10%, d = 0, X = 15 (USD m and m shares).
const SYNTHETIC: ValuationInputs = {
  call_date: "2026-11-10",
  listing_timezone: "America/New_York",
  period_end: "2026-09-26",
  price_date: "2026-11-09",
  currency: { reporting: "USD", price: "USD" },
  free_cash_flow: q("100"),
  shares: q("10"),
  net_cash: q("50"),
  price: q("200"),
  required_return: q("0.1"),
};
const ASSUMED: ValuationAssumptions = { share_change: q("0"), exit_multiple: q("15") };

const at = (overrides: Partial<ValuationInputs>): ValuationInputs => ({ ...SYNTHETIC, ...overrides });
const text = (result: { kind: string; text: string }) => [result.kind, result.text];

test("V(g) reproduces ADR 0006's worked example, and V(10%) is exactly 205", () => {
  assert.deepEqual(
    ["-0.5", "0", "0.05", "0.1", "1"].map((g) => text(valuePerShare(SYNTHETIC, ASSUMED, q(g)))),
    [["value", "16.08"], ["value", "136.05"], ["value", "167.45"], ["value", "205.00"], ["value", "3,404.74"]],
  );
  const exact = valuePerShare(SYNTHETIC, ASSUMED, q("0.1"));
  assert.ok(exact.kind === "value");
  assert.deepEqual(exact.value, q("205"));
  // Growth and share change enter only as (1 + g) / (1 + d): 10% growth diluted 10% a year is V(0%) undiluted.
  assert.deepEqual(text(valuePerShare(SYNTHETIC, { ...ASSUMED, share_change: q("0.1") }, q("0.1"))), ["value", "136.05"]);
});

test("V(g)'s three terms sum to V(g) exactly: at 10% growth they are 50 of cash flows, 150 of exit value and 5 of net cash", () => {
  const sum = (parts: { cash_flows: ExactRational; exit: ExactRational; net_cash: ExactRational }) => addRationals(addRationals(parts.cash_flows, parts.exit)!, parts.net_cash)!;
  // At g = r and d = 0, k = 1: five years of F0/S0 = 10, the exit 15 × 10, and N/S0 = 50 / 10.
  const exact = valuePerShare(SYNTHETIC, ASSUMED, q("0.1"));
  assert.ok(exact.kind === "value");
  assert.deepEqual(exact.parts, { cash_flows: q("50"), exit: q("150"), net_cash: q("5") });
  // Under net debt and at a solved growth whose fifth power has a long denominator, the parts still sum to V exactly.
  for (const [inputs, g] of [[SYNTHETIC, q("-0.5")], [at({ net_cash: q("-300") }), q("0.093856811523437500")], [SYNTHETIC, q("1")]] as const) {
    const result = valuePerShare(inputs, ASSUMED, g);
    assert.ok(result.kind === "value");
    assert.deepEqual(sum(result.parts), result.value);
  }
});

test("required growth falls as the exit multiple rises: at 0.75x, 1x and 1.25x of 15 it is 14.6%, 9.4% and 5.3%", () => {
  const solved = ["0.75", "1", "1.25"].map((scale) => {
    const result = requiredGrowth(SYNTHETIC, { ...ASSUMED, exit_multiple: multiplyRationals(q("15"), q(scale))! });
    assert.ok(result.kind === "value");
    return result;
  });
  assert.deepEqual(solved.map((result) => result.text), ["14.6%", "9.4%", "5.3%"]);
  assert.deepEqual([compareRationals(solved[0]!.growth, solved[1]!.growth), compareRationals(solved[1]!.growth, solved[2]!.growth)], [1, 1]);
});

test("V strictly increases in g across the domain", () => {
  const values = ["-0.5", "-0.25", "-0.01", "0", "0.01", "0.3", "0.99", "1"].map((g) => {
    const result = valuePerShare(SYNTHETIC, ASSUMED, q(g));
    assert.ok(result.kind === "value");
    return result.value;
  });
  assert.deepEqual(values.slice(1).map((value, index) => compareRationals(value, values[index]!)), [1, 1, 1, 1, 1, 1, 1]);
});

test("required growth is 9.4% at P = 200 and -7.2% at P = 100, each in 14 bisection steps", () => {
  const solved = ["200", "100"].map((price) => {
    const result = requiredGrowth(at({ price: q(price) }), ASSUMED);
    assert.ok(result.kind === "value");
    return [result.text, result.steps, result.growth];
  });
  // The midpoint of the final bracket: [1537/16384, 3077/32768] and [-1181/16384, -2359/32768].
  assert.deepEqual(solved, [["9.4%", 14, q("0.093856811523437500")], ["-7.2%", 14, q("-0.0720367431640625")]]);
});

test("a price below V(-50%) is below the domain, and one above V(100%) is above it", () => {
  assert.deepEqual(
    [requiredGrowth(at({ price: q("10") }), ASSUMED), requiredGrowth(at({ price: q("3404.75") }), ASSUMED)].map((result) => [result.kind, "outcome" in result ? result.outcome : null, result.text]),
    [
      ["outcome", "below_domain", "The price requires free cash flow per share to shrink faster than 50% a year."],
      ["outcome", "above_domain", "The price requires free cash flow per share to grow faster than 100% a year."],
    ],
  );
});

test("today's multiple is (P·S0 - N) / F0, and none forms when net cash is at least the market cap", () => {
  assert.deepEqual(text(todaysMultiple(SYNTHETIC)), ["value", "19.50x"]);
  const none = todaysMultiple(at({ price: q("5") }));
  assert.deepEqual(
    [none.kind, "reason_code" in none ? none.reason_code : null, none.text],
    ["outcome", "non_positive_base", "Net cash is at least the market cap, so there is no positive multiple today and required growth at today's multiple is not computed."],
  );
});

test("each input outcome declines V, today's multiple and required growth alike, with its reason code", () => {
  const cases: ReadonlyArray<[Partial<ValuationInputs>, string, string | null]> = [
    [{ currency: { reporting: "EUR", price: "USD" } }, "incompatible_currency", "incompatible_currency"],
    [{ currency: { reporting: "USD", price: "CAD" } }, "incompatible_currency", "incompatible_currency"],
    [{ free_cash_flow: q("0") }, "non_positive_free_cash_flow", "non_positive_base"],
    [{ free_cash_flow: q("-1") }, "non_positive_free_cash_flow", "non_positive_base"],
    // 2025-08-10 + 15 months is 2026-11-10: the Call date itself is still in time, the day after is not.
    [{ period_end: "2025-08-09" }, "stale_filing", "stale_input"],
    [{ shares: q("0") }, "shares_missing", "missing_input"],
    [{ price_date: "2026-11-11" }, "price_missing", "missing_input"],
    // Tue 2026-11-10 is six sessions after Mon 2026-11-02.
    [{ price_date: "2026-11-02" }, "stale_price", "stale_input"],
    [{ required_return: q("0") }, "required_return_out_of_range", null],
  ];
  for (const [overrides, outcome, reasonCode] of cases) {
    const inputs = at(overrides);
    const results = [valuePerShare(inputs, ASSUMED, q("0.1")), todaysMultiple(inputs), requiredGrowth(inputs, ASSUMED)];
    assert.deepEqual(
      results.map((result) => [result.kind, "outcome" in result ? result.outcome : null, "reason_code" in result ? result.reason_code : undefined]),
      [["outcome", outcome, reasonCode], ["outcome", outcome, reasonCode], ["outcome", outcome, reasonCode]],
      outcome,
    );
  }
});

test("an exit multiple or share change outside its range declines V and required growth, but not today's multiple", () => {
  const cases: ReadonlyArray<[Partial<ValuationAssumptions>, string, string]> = [
    [{ exit_multiple: q("0") }, "exit_multiple_out_of_range", "The exit multiple must be above 0."],
    [{ exit_multiple: q("-15") }, "exit_multiple_out_of_range", "The exit multiple must be above 0."],
    [{ share_change: q("-1") }, "share_change_out_of_range", "The annual share change must be above -100%."],
  ];
  for (const [overrides, outcome, said] of cases) {
    const assumed = { ...ASSUMED, ...overrides };
    assert.deepEqual(
      [valuePerShare(SYNTHETIC, assumed, q("0.1")), requiredGrowth(SYNTHETIC, assumed)].map((result) => [result.kind, "outcome" in result ? result.outcome : null, result.text]),
      [["outcome", outcome, said], ["outcome", outcome, said]],
    );
  }
  assert.deepEqual(text(todaysMultiple(SYNTHETIC)), ["value", "19.50x"]);
  // Just inside: d = -99.99% still values.
  assert.equal(valuePerShare(SYNTHETIC, { ...ASSUMED, share_change: q("-0.9999") }, q("0.1")).kind, "value");
});

test("the staleness limits hold at their edges: 15 months to the day, 5 sessions", () => {
  assert.equal(valuePerShare(at({ period_end: "2025-08-10" }), ASSUMED, q("0.1")).kind, "value");
  // A month-end start clamps: 2025-08-31 + 15 months is 2026-11-30.
  assert.equal(valuePerShare(at({ period_end: "2025-08-31", call_date: "2026-11-30", price_date: "2026-11-30" }), ASSUMED, q("0.1")).kind, "value");
  assert.equal(valuePerShare(at({ period_end: "2025-08-31", call_date: "2026-12-01", price_date: "2026-12-01" }), ASSUMED, q("0.1")).kind, "outcome");
  // Fri 2026-11-06 to Fri 2026-11-13 is five sessions; the weekend between is not counted.
  assert.equal(valuePerShare(at({ price_date: "2026-11-06", call_date: "2026-11-13" }), ASSUMED, q("0.1")).kind, "value");
  assert.equal(valuePerShare(at({ price_date: "2026-11-06", call_date: "2026-11-16" }), ASSUMED, q("0.1")).kind, "outcome");
});

test("a market holiday is not a trading day: Christmas and New Year's Day leave 2026-12-24 five sessions before 2027-01-04 (#611)", () => {
  const priced = (price_date: string) => valuePerShare(at({ price_date, call_date: "2027-01-04" }), ASSUMED, q("0.1"));
  assert.deepEqual(["2026-12-24", "2026-12-23"].map((date) => {
    const result = priced(date);
    return "outcome" in result ? result.outcome : result.kind;
  }), ["value", "stale_price"]);
});

test("a value past the exact-arithmetic limits is numeric_limit_exceeded, never a throw", () => {
  // (1 + 10^-1000)^5 needs a denominator of 10^5000, past the 4096-digit limit.
  const tiny = { coefficient: 1n, scale: 1000 };
  const assumed = { ...ASSUMED, share_change: rationalFromDecimal(tiny)! };
  assert.deepEqual(
    [valuePerShare(SYNTHETIC, assumed, q("0.1")), requiredGrowth(SYNTHETIC, assumed)].map((result) => [result.kind, "outcome" in result ? result.outcome : null, result.text]),
    [
      ["outcome", "numeric_limit_exceeded", "The calculation exceeds the exact-arithmetic limits, so no number is shown."],
      ["outcome", "numeric_limit_exceeded", "The calculation exceeds the exact-arithmetic limits, so no number is shown."],
    ],
  );
});

test("growth at or below -100% declines V instead of valuing a negative cash flow", () => {
  assert.deepEqual(
    ["-1", "-2"].map((g) => {
      const result = valuePerShare(SYNTHETIC, ASSUMED, q(g));
      return [result.kind, "outcome" in result ? result.outcome : null, result.text];
    }),
    [
      ["outcome", "growth_out_of_range", "Annual growth must be above -100%."],
      ["outcome", "growth_out_of_range", "Annual growth must be above -100%."],
    ],
  );
});

test("when several inputs fail, the first in ADR 0006's table is the one shown", () => {
  const result = valuePerShare(at({ shares: q("0"), free_cash_flow: q("0"), currency: { reporting: "EUR", price: "USD" } }), ASSUMED, q("0.1"));
  assert.deepEqual([result.kind, "outcome" in result ? result.outcome : null], ["outcome", "non_positive_free_cash_flow"]);
});
