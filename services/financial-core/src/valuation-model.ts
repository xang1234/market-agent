// The valuation model of ADR 0006 (#603): per-share free cash flow over five
// years plus a year-5 exit multiple, discounted at the owner's required return,
// plus net cash per share; and the reverse solve for the growth a price
// requires. Chat's valuation tool calls it with inputs it has already read
// from filings and stored prices.

import type { IsoDate, ReasonCode } from "./contracts.ts";
import { fixed } from "./value-text.ts";
import { addRationals, compareRationals, divideRationals, multiplyRationals, rationalSign, roundRational, subtractRationals, type ExactRational } from "./rational.ts";
import { isSessionDate } from "./session-calendar.ts";

/** Every reason the model shows no number, with the reason code ADR 0006 names for it, and what is said instead. */
export const VALUATION_OUTCOMES = {
  incompatible_currency: { reason_code: "incompatible_currency", text: "The reporting or price currency is not USD; nothing is converted." },
  non_positive_free_cash_flow: { reason_code: "non_positive_base", text: "The model needs positive free cash flow." },
  stale_filing: { reason_code: "stale_input", text: "The latest 10-K period ended more than 15 months before the Call date." },
  shares_missing: { reason_code: "missing_input", text: "No shares outstanding, so there is no value per share." },
  price_missing: { reason_code: "missing_input", text: "No price on or before the Call date." },
  stale_price: { reason_code: "stale_input", text: "No price within 5 trading days of the Call date." },
  required_return_out_of_range: { reason_code: null, text: "The required return must be above 0." },
  exit_multiple_out_of_range: { reason_code: null, text: "The exit multiple must be above 0." },
  share_change_out_of_range: { reason_code: null, text: "The annual share change must be above -100%." },
  growth_out_of_range: { reason_code: null, text: "Annual growth must be above -100%." },
  no_multiple_today: { reason_code: "non_positive_base", text: "Net cash is at least the market cap, so there is no positive multiple today and required growth at today's multiple is not computed." },
  below_domain: { reason_code: null, text: "The price requires free cash flow per share to shrink faster than 50% a year." },
  above_domain: { reason_code: null, text: "The price requires free cash flow per share to grow faster than 100% a year." },
  numeric_limit_exceeded: { reason_code: "numeric_limit_exceeded", text: "The calculation exceeds the exact-arithmetic limits, so no number is shown." },
} as const satisfies Record<string, Readonly<{ reason_code: ReasonCode | null; text: string }>>;

export type ValuationOutcome = keyof typeof VALUATION_OUTCOMES;
export type ValuationOutcomeResult = Readonly<{ kind: "outcome"; outcome: ValuationOutcome; reason_code: ReasonCode | null; text: string }>;
export type ValuationValue = Readonly<{ kind: "value"; value: ExactRational; text: string }>;
/** V(g)'s three terms per share: the five years' discounted free cash flow, the discounted year-5 exit value, and net cash. They sum to V(g) exactly. */
export type ValueParts = Readonly<{ cash_flows: ExactRational; exit: ExactRational; net_cash: ExactRational }>;
export type RequiredGrowth = Readonly<{ kind: "value"; growth: ExactRational; steps: number; text: string }>;

/** A Call's reported inputs and the owner's required return, each already certified upstream (ADR 0006's input table). */
export type ValuationInputs = Readonly<{
  call_date: IsoDate;
  /** The listing's time zone: the Call and price dates are its calendar dates, and its exchange's sessions age the price. */
  listing_timezone: string;
  /** F0: FY free cash flow, USD, from the latest 10-K filed by the Call date. */
  free_cash_flow: ExactRational;
  /** The fiscal year end of F0's 10-K. */
  period_end: IsoDate;
  /** S0: shares outstanding. */
  shares: ExactRational;
  /** N: net cash, USD, from the same 10-K. */
  net_cash: ExactRational;
  /** P: the close on or before the Call date, USD per share. */
  price: ExactRational;
  price_date: IsoDate;
  currency: Readonly<{ reporting: string; price: string }>;
  /** r: the owner's required return, annual. */
  required_return: ExactRational;
}>;

/** One case's assumptions besides growth: base, bear and bull each set their own (ADR 0006). */
export type ValuationAssumptions = Readonly<{
  /** d: annual share change. */
  share_change: ExactRational;
  /** X: the exit multiple of year-5 free cash flow; today's multiple for the checkable row. */
  exit_multiple: ExactRational;
}>;

const ZERO = ratio(0n);
const ONE = ratio(1n);
const MINUS_ONE = ratio(-1n);
const DOMAIN_LOW = ratio(-1n, 2n);
const DOMAIN_HIGH = ONE;
const BRACKET = ratio(1n, 10_000n);
const MAX_STEPS = 100;
const DAY_MS = 86_400_000;

// Ordered as ADR 0006's outcome table lists them: the first that fails is the one shown.
const INPUT_RULES: ReadonlyArray<readonly [ValuationOutcome, (inputs: ValuationInputs) => boolean]> = [
  ["non_positive_free_cash_flow", (i) => rationalSign(i.free_cash_flow) <= 0],
  ["stale_filing", (i) => i.call_date > monthsAfter(i.period_end, 15)],
  ["shares_missing", (i) => rationalSign(i.shares) <= 0],
  ["price_missing", (i) => i.price_date > i.call_date],
  ["stale_price", (i) => sessionsAfter(i.price_date, i.call_date, i.listing_timezone) > 5],
  ["incompatible_currency", (i) => i.currency.reporting !== "USD" || i.currency.price !== "USD"],
  ["required_return_out_of_range", (i) => rationalSign(i.required_return) <= 0],
];

const ASSUMPTION_RULES: ReadonlyArray<readonly [ValuationOutcome, (assumptions: ValuationAssumptions) => boolean]> = [
  ["exit_multiple_out_of_range", (a) => rationalSign(a.exit_multiple) <= 0],
  ["share_change_out_of_range", (a) => compareRationals(a.share_change, MINUS_ONE) <= 0],
];

/** V(g): value per share at the Call date for annual growth `g`, with its three terms. */
export function valuePerShare(inputs: ValuationInputs, assumptions: ValuationAssumptions, g: ExactRational): (ValuationValue & Readonly<{ parts: ValueParts }>) | ValuationOutcomeResult {
  const declined = check(inputs, assumptions);
  if (declined !== null) return declined;
  if (compareRationals(g, MINUS_ONE) <= 0) return outcome("growth_out_of_range");
  const parts = model(inputs, assumptions, g);
  const value = total(parts);
  return parts === null || value === null ? outcome("numeric_limit_exceeded") : { kind: "value", value, text: fixed(roundRational(value, 2), 2), parts };
}

/** Today's multiple, (P·S0 − N) / F0. */
export function todaysMultiple(inputs: ValuationInputs): ValuationValue | ValuationOutcomeResult {
  const declined = check(inputs, null);
  if (declined !== null) return declined;
  const enterprise = sub(mul(inputs.price, inputs.shares), inputs.net_cash);
  if (enterprise !== null && rationalSign(enterprise) <= 0) return outcome("no_multiple_today");
  const multiple = div(enterprise, inputs.free_cash_flow);
  return multiple === null ? outcome("numeric_limit_exceeded") : { kind: "value", value: multiple, text: `${fixed(roundRational(multiple, 2), 2)}x` };
}

/**
 * The g in [−50%, +100%] with V(g) = P, by bisection to a bracket under
 * 0.0001. For the row at today's multiple, pass todaysMultiple's value as the
 * exit multiple.
 */
export function requiredGrowth(inputs: ValuationInputs, assumptions: ValuationAssumptions): RequiredGrowth | ValuationOutcomeResult {
  const declined = check(inputs, assumptions);
  if (declined !== null) return declined;
  const lowest = total(model(inputs, assumptions, DOMAIN_LOW));
  const highest = total(model(inputs, assumptions, DOMAIN_HIGH));
  if (lowest === null || highest === null) return outcome("numeric_limit_exceeded");
  if (compareRationals(lowest, inputs.price) > 0) return outcome("below_domain");
  if (compareRationals(highest, inputs.price) < 0) return outcome("above_domain");

  // Midpoints stay exact: even after 100 halvings, a midpoint's denominator is 2^101, about 150 digits in its fifth power, against the 4096-digit limit.
  let low = DOMAIN_LOW;
  let high = DOMAIN_HIGH;
  for (let steps = 1; steps <= MAX_STEPS; steps += 1) {
    const middle = half(add(low, high));
    const value = total(model(inputs, assumptions, middle));
    if (middle === null || value === null) return outcome("numeric_limit_exceeded");
    if (compareRationals(value, inputs.price) <= 0) low = middle;
    else high = middle;
    const width = sub(high, low);
    if (width === null) return outcome("numeric_limit_exceeded");
    if (compareRationals(width, BRACKET) < 0) {
      const growth = half(add(low, high));
      const percent = mul(growth, ratio(100n));
      if (growth === null || percent === null) return outcome("numeric_limit_exceeded");
      return { kind: "value", growth, steps, text: `${fixed(roundRational(percent, 1), 1)}%` };
    }
  }
  return outcome("numeric_limit_exceeded");
}

function check(inputs: ValuationInputs, assumptions: ValuationAssumptions | null): ValuationOutcomeResult | null {
  const failed = INPUT_RULES.find(([, fails]) => fails(inputs)) ?? (assumptions === null ? undefined : ASSUMPTION_RULES.find(([, fails]) => fails(assumptions)));
  return failed === undefined ? null : outcome(failed[0]);
}

function outcome(name: ValuationOutcome): ValuationOutcomeResult {
  return { kind: "outcome", outcome: name, ...VALUATION_OUTCOMES[name] };
}

// V(g) = Σ_{t=1..5} (F0/S0)·k^t + X·(F0/S0)·k^5 + N/S0, with k = (1+g) / ((1+d)(1+r)), as its three terms. Null past the numeric limits.
function model(inputs: ValuationInputs, assumptions: ValuationAssumptions, g: ExactRational | null): ValueParts | null {
  const perShare = div(inputs.free_cash_flow, inputs.shares);
  const yearly = div(add(ONE, g), mul(add(ONE, assumptions.share_change), add(ONE, inputs.required_return)));
  let factor: ExactRational | null = ONE;
  let sum: ExactRational | null = ZERO;
  for (let year = 1; year <= 5; year += 1) {
    factor = mul(factor, yearly);
    sum = add(sum, mul(perShare, factor));
  }
  const exit = mul(mul(assumptions.exit_multiple, perShare), factor);
  const netCash = div(inputs.net_cash, inputs.shares);
  return sum === null || exit === null || netCash === null ? null : { cash_flows: sum, exit, net_cash: netCash };
}

const total = (parts: ValueParts | null): Nullable => (parts === null ? null : add(add(parts.cash_flows, parts.exit), parts.net_cash));

type Nullable = ExactRational | null;
const lift = (operation: (left: ExactRational, right: ExactRational) => Nullable) => (left: Nullable, right: Nullable): Nullable =>
  left === null || right === null ? null : operation(left, right);
const add = lift(addRationals);
const sub = lift(subtractRationals);
const mul = lift(multiplyRationals);
const div = lift(divideRationals);
const half = (value: Nullable) => div(value, ratio(2n));

function ratio(numerator: bigint, denominator = 1n): ExactRational {
  return divideRationals(integer(numerator), integer(denominator))!;
}

function integer(value: bigint): ExactRational {
  return { numerator: { coefficient: value, scale: 0 }, denominator: { coefficient: 1n, scale: 0 } };
}

// The same day `months` later, clamped to the end of a shorter month.
function monthsAfter(date: IsoDate, months: number): IsoDate {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const index = month - 1 + months;
  const lastDay = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, index, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** The sessions of the listing's exchange after `from` and on or before `to`, counted only up to 6. */
export function sessionsAfter(from: IsoDate, to: IsoDate, timeZone: string): number {
  let count = 0;
  for (let day = Date.parse(`${from}T00:00:00Z`) + DAY_MS; day <= Date.parse(`${to}T00:00:00Z`) && count <= 5; day += DAY_MS) {
    if (isSessionDate(new Date(day).toISOString().slice(0, 10), timeZone)) count += 1;
  }
  return count;
}
