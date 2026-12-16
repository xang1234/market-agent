// How the stock got here (#906): over 1, 3 and 5 years to the dossier's price,
// the price change splits into the change in TTM diluted EPS and the change in
// trailing P/E. With P/E = price / EPS at both ends, the price ratio is the EPS
// ratio times the P/E ratio, exactly, in rationals. Logs turn that product into
// a sum, ln(P1/P0) = ln(EPS1/EPS0) + ln(PE1/PE0), so each part is also shown as
// its share of the log move. Exact rationals have no log: a share is ln over ln
// in double precision, rounded to 0.01 point, and the P/E share is 100 less the
// EPS share, so the shown shares sum to exactly 100.

import type { ReasonCode } from "../../financial-core/src/contracts.ts";
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { canonicalDecimalString, parseDerivedDecimalText } from "../../financial-core/src/exact-decimal.ts";
import { classifyDuration, endsQuartersApart } from "../../financial-core/src/periods.ts";
import {
  addRationals,
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalFromDecimal,
  rationalSign,
  roundRational,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import { fixed } from "../../financial-core/src/value-text.ts";
import { lastRegularSessionDate } from "../../market/src/ytd-window.ts";
import type { FactRow, PriceRead, PriceSectionStatus, SectionStatus, SplitBasis } from "./dossier.ts";

type IsoDate = string;

export const PRICE_MOVE_YEARS = [1, 3, 5] as const;
export type PriceMoveYears = (typeof PRICE_MOVE_YEARS)[number];

/** A window's start: a stored split-adjusted close (loadWindowCloses) and the date its split basis is as of. */
export type WindowClose = Readonly<{ years: PriceMoveYears; date: IsoDate; close: string; source_id: string; as_filed_on: IsoDate }>;

export type Declined = Readonly<{ kind: "declined"; reason_code: ReasonCode | "split_history_unverified"; text: string }>;

/** One window's entry ids, or why it is not split. A share is null when the price did not move. */
export type PriceMoveWindow = Readonly<{ years: PriceMoveYears }> & (
  | Readonly<{ kind: "value"; start_date: IsoDate; ttm_start: IsoDate; price: string; eps: string; pe: string; eps_share: string | null; pe_share: string | null }>
  | Declined
);

export type PriceMoveSection = Declined | Readonly<{ kind: "windows"; price_date: IsoDate; ttm_end: IsoDate; windows: ReadonlyArray<PriceMoveWindow> }>;

/** Makes a percent entry and returns its id (dossier.ts binds it to the company). */
export type Derive = (entry: Readonly<{
  label: string;
  period: string;
  value: ExactRational;
  unit: "percent";
  formula: string;
  operands: ReadonlyArray<FactRow>;
  sources: ReadonlyArray<string>;
}>) => string;

const ratio = (text: string): ExactRational | null => {
  const parsed = parseDerivedDecimalText(text);
  return parsed.ok ? rationalFromDecimal(parsed.value) : null;
};
const ZERO = ratio("0")!;
const ONE = ratio("1")!;
const HUNDRED = ratio("100")!;

export type MoveSplit = Readonly<{
  // Each is end over start, and price = eps × pe exactly.
  price: ExactRational;
  eps: ExactRational;
  pe: ExactRational;
  // Percent of ln(price) that ln(eps) and ln(pe) are; null when the price did not move.
  eps_share: ExactRational | null;
  pe_share: ExactRational | null;
}>;

type Ends = Readonly<{ price: ExactRational; eps: ExactRational }>;

/** The split of a move between two ends whose prices and EPS are positive and on one share basis. */
export function splitMove(start: Ends, end: Ends): MoveSplit {
  const price = divideRationals(end.price, start.price)!;
  const eps = divideRationals(end.eps, start.eps)!;
  const pe = divideRationals(price, eps)!;
  if (compareRationals(price, ONE) === 0) return { price, eps, pe, eps_share: null, pe_share: null };
  const ln = (value: ExactRational) => Math.log(Number(canonicalDecimalString(roundRational(value, 15))));
  const share = ratio((Math.round((10_000 * ln(eps)) / ln(price)) / 100).toFixed(2))!;
  return { price, eps, pe, eps_share: share, pe_share: subtractRationals(HUNDRED, share)! };
}

/** The same month and day `years` earlier; Feb 29 falls back to Feb 28. */
export function yearsBefore(date: IsoDate, years: number): IsoDate {
  const [year, month, day] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year! - years, month!, 0)).getUTCDate();
  return `${year! - years}-${date.slice(5, 7)}-${String(Math.min(day!, lastDay)).padStart(2, "0")}`;
}

// Each figure a TTM sums, as text names it. Diluted EPS alone is per share, so it alone is put on the cutoff's split basis.
export const FLOW_NAMES = {
  revenue: "revenue", gross_profit: "gross profit", operating_income: "operating income", net_income: "net income",
  eps_diluted: "diluted EPS", operating_cash_flow: "operating cash flow", capex: "capex",
} as const;
export type Flow = keyof typeof FLOW_NAMES;

// Each end's one figure of a quarter's or a fiscal year's length; an end
// holding two different figures holds none (null).
type ByEnd = ReadonlyMap<IsoDate, FactRow | null>;
export type TtmTables = Readonly<{ metric: Flow; quarters: ByEnd; years: ByEnd; ends: ReadonlyArray<IsoDate> }>;

/** Each period end's figure of a quarter's and of a fiscal year's length for one metric, and every end on file, newest first. */
export function ttmTables(rows: ReadonlyArray<FactRow>, metric: Flow): TtmTables {
  const quarters = byEnd(rows, metric, "fiscal_q");
  const years = byEnd(rows, metric, "fiscal_y");
  return { metric, quarters, years, ends: [...new Set([...quarters.keys(), ...years.keys()])].sort((a, b) => b.localeCompare(a)) };
}

function byEnd(rows: ReadonlyArray<FactRow>, metric: Flow, kind: "fiscal_q" | "fiscal_y"): ByEnd {
  const length = kind === "fiscal_q" ? "quarter" : "annual";
  const found = new Map<IsoDate, FactRow | null>();
  for (const row of [...rows].sort((a, b) => a.fact_id.localeCompare(b.fact_id))) {
    if (row.metric_key !== metric || row.period_kind !== kind || row.period_end === null) continue;
    if (row.period_start !== null && classifyDuration({ kind: "duration", start: row.period_start, end: row.period_end, fiscal_year: null, fiscal_period: null, calendar_version: null }) !== length) continue;
    const seen = found.get(row.period_end);
    found.set(row.period_end, seen === undefined ? row : seen !== null && sameFigure(seen, row) ? seen : null);
  }
  return new Map([...found].sort(([a], [b]) => b.localeCompare(a)));
}

function sameFigure(left: FactRow, right: FactRow): boolean {
  const a = ratio(left.value);
  const b = ratio(right.value);
  return a !== null && b !== null && compareRationals(a, b) === 0 && currencyOf(left) === currencyOf(right);
}

const currencyOf = (row: FactRow) => (row.currency ?? "").trim().toUpperCase();
const scopeOf = (row: FactRow) => [...(row.concept_scopes ?? [])].sort((a, b) => a.localeCompare(b)).join(",");

// The row `steps` fiscal quarters before `end`, found by end date (none when absent or conflicting).
function before(table: ByEnd, end: IsoDate, steps: number): FactRow | null {
  for (const [date, row] of table) if (steps === 0 ? date === end : endsQuartersApart(end, date, steps)) return row;
  return null;
}

type Term = Readonly<{ row: FactRow; sign: 1 | -1 }>;

// The TTM ending `end`: the fiscal year ending then; else the fiscal
// year ending k quarters before (k = 1 to 3), plus the k quarters to `end`,
// less the k quarters a year before them. Null when a period is not on file.
function ttmTerms(tables: TtmTables, end: IsoDate): Term[] | null {
  const year = before(tables.years, end, 0);
  if (year !== null) return [{ row: year, sign: 1 }];
  for (const k of [1, 2, 3]) {
    const prior = before(tables.years, end, k);
    if (prior === null) continue;
    const now = Array.from({ length: k }, (_, step) => before(tables.quarters, end, step));
    const ago = now.map((quarter) => (quarter === null ? null : before(tables.quarters, quarter.period_end!, 4)));
    if ([...now, ...ago].some((row) => row === null)) return null;
    return [{ row: prior, sign: 1 }, ...now.map((row) => ({ row: row!, sign: 1 as const })), ...ago.map((row) => ({ row: row!, sign: -1 as const }))];
  }
  return null;
}

export type Ttm = Readonly<{ kind: "value"; end: IsoDate; value: ExactRational; rows: ReadonlyArray<FactRow>; scope: string }>;

const declined = (reason_code: Declined["reason_code"], text: string): Declined => ({ kind: "declined", reason_code, text });

// The one TTM rule, whatever the figure; TTM_RULE adds what a per-share figure needs.
export const TTM_SUM = "a TTM is the fiscal year ending then, or the prior fiscal year plus the year's quarters to date less the same quarters a year earlier";
export const TTM_RULE = `${TTM_SUM}, each figure on the cutoff's split basis`;

// The one TTM of a metric ending `end`, every figure in `currency` (the price's), or with none given in one currency.
export function ttmAt(tables: TtmTables, end: IsoDate, basis: SplitBasis, currency: string | null): Ttm | Declined {
  const name = FLOW_NAMES[tables.metric];
  const perShare = tables.metric === "eps_diluted";
  const terms = ttmTerms(tables, end);
  if (terms === null) return declined("incomplete_quarter_set", `TTM ${name} to ${end} cannot be formed: the fiscal year or quarters it sums are not all on file.`);
  const rows = terms.map((term) => term.row);
  const unit = currency ?? currencyOf(rows[0]!);
  if (rows.some((row) => currencyOf(row) !== unit)) return declined("incompatible_currency", `TTM ${name} to ${end} is not all in ${unit}${currency === null ? "" : ", the price's currency"}.`);
  const scopes = new Set(rows.map(scopeOf));
  if (scopes.size > 1) return declined("incompatible_definition", `TTM ${name} to ${end} mixes ${perShare ? "EPS" : "figures"} filed under different scopes (continuing operations and total).`);
  let value = ZERO;
  for (const term of terms) {
    const restated = perShare ? basis.restateFact(term.row, "per_share") : { status: "ok" as const, value: ratio(term.row.value)! };
    if (restated.status === "split_history_unverified") return declined("split_history_unverified", "The split history is not verified through the cutoff, so diluted EPS cannot be put on one share basis.");
    if (restated.status !== "ok") return declined("incompatible_basis", `A diluted EPS figure in the TTM to ${end} has no verifiable as-filed split basis.`);
    value = (term.sign === 1 ? addRationals(value, restated.value) : subtractRationals(value, restated.value))!;
  }
  return { kind: "value", end, value, rows, scope: [...scopes][0]! };
}

const nonPositive = (ttm: Ttm): Declined | null => (rationalSign(ttm.value) > 0
  ? null
  : declined("non_positive_denominator", `TTM diluted EPS to ${ttm.end} is ${fixed(roundRational(ttm.value, 2), 2)} a share, so the trailing P/E is undefined.`));

const percentChange = (value: ExactRational) => multiplyRationals(subtractRationals(value, ONE)!, HUNDRED)!;

/** The price on the cutoff's split basis, or why it has none: older than the last completed session, or a split history not verified through the cutoff. */
export function priceOnBasis(end: PriceRead, asOf: string, basis: SplitBasis): ExactRational | "stale_input" | "split_history_unverified" {
  if (!end.frozen && end.trade_date < lastRegularSessionDate(asOf, basis.zone)) return "stale_input";
  const value = basis.splits === null ? null : end.as_filed_on === null ? ratio(end.value) : basis.restate(ratio(end.value)!, "price", end.as_filed_on);
  return value ?? "split_history_unverified";
}

/**
 * Each window's split of the move from its start close to the dossier's price,
 * with TTM EPS at the latest period end on file and at the end 1, 3 or 5 years
 * of quarters before it, everything on the cutoff's split basis.
 */
export function priceMoveSection(input: Readonly<{
  price: PriceSectionStatus;
  closes: SectionStatus<ReadonlyArray<WindowClose>> | undefined;
  rows: ReadonlyArray<FactRow>;
  asOf: string;
  basis: SplitBasis;
  derive: Derive;
}>): SectionStatus<PriceMoveSection> {
  const { price, basis, derive } = input;
  if (price.status === "not_on_file" || price.status === "read_failed") return price;
  const ok = (data: PriceMoveSection): SectionStatus<PriceMoveSection> => ({ status: "ok", data });
  if (price.status === "declined") return ok(declined(price.reason_code as Declined["reason_code"], price.text));
  const closes = input.closes ?? { status: "not_on_file" };
  if (closes.status === "read_failed") return closes;
  const end = price.data;
  const endPrice = priceOnBasis(end, input.asOf, basis);
  if (endPrice === "stale_input") return ok(declined("stale_input", "The price move is not split: the latest stored price is older than the last completed trading session."));
  if (endPrice === "split_history_unverified") return ok(declined("split_history_unverified", "The price move is not split: the split history is not verified through the cutoff, so closes and EPS cannot be put on one share basis."));

  const eps = ttmTables(input.rows, "eps_diluted");
  const { ends } = eps;
  if (ends.length === 0) return ok(declined("missing_input", "The price move is not split: no diluted EPS is on file."));
  const currency = end.currency.trim().toUpperCase();
  const last = ttmAt(eps, ends[0]!, basis, currency);
  if (last.kind === "declined") return ok(last);
  const lastDecline = nonPositive(last);
  if (lastDecline) return ok(lastDecline);
  const epsLabel = `TTM ${last.scope === "" ? "diluted EPS" : figureLabel("eps_diluted", last.scope.split(","))}`;

  const windows = PRICE_MOVE_YEARS.map((years): PriceMoveWindow => {
    const span = years === 1 ? "1 year" : `${years} years`;
    const close = closes.status === "ok" ? closes.data.find((row) => row.years === years) : undefined;
    if (close === undefined) return { years, ...declined("missing_input", `No split-adjusted close is stored for the week to ${yearsBefore(end.trade_date, years)}.`) };
    const startPrice = basis.restate(ratio(close.close)!, "price", close.as_filed_on);
    if (startPrice === null) return { years, ...declined("incompatible_basis", `The ${close.date} close cannot be put on the cutoff's split basis.`) };
    const startEnd = ends.find((date) => endsQuartersApart(last.end, date, 4 * years));
    if (startEnd === undefined) return { years, ...declined("missing_input", `No diluted EPS period on file ends ${span} before ${last.end}.`) };
    const first = ttmAt(eps, startEnd, basis, currency);
    if (first.kind === "declined") return { years, ...first };
    if (first.scope !== last.scope) return { years, ...declined("incompatible_definition", `TTM diluted EPS to ${first.end} and to ${last.end} are filed under different scopes (continuing operations and total).`) };
    const firstDecline = nonPositive(first);
    if (firstDecline) return { years, ...firstDecline };

    const split = splitMove({ price: startPrice, eps: first.value }, { price: endPrice, eps: last.value });
    const operands = [...new Map([...first.rows, ...last.rows].map((row) => [row.fact_id, row])).values()];
    const sources = [...new Set([close.source_id, end.source_id])];
    const period = `${close.date} close to the ${end.trade_date} price`;
    const epsPeriod = `TTM to ${first.end} to TTM to ${last.end}`;
    const share = (label: string, value: ExactRational | null, formula: string) =>
      value === null ? null : derive({ label, period, value, unit: "percent", formula, operands, sources });
    return {
      years,
      kind: "value",
      start_date: close.date,
      ttm_start: first.end,
      price: derive({ label: `Price change over ${span} (split-adjusted)`, period, value: percentChange(split.price), unit: "percent", formula: "end price / start close − 1, both on the cutoff's split basis", operands: [], sources }),
      eps: derive({ label: `${epsLabel} change over ${span}`, period: epsPeriod, value: percentChange(split.eps), unit: "percent", formula: `TTM to ${last.end} / TTM to ${first.end} − 1; ${TTM_RULE}`, operands, sources: [] }),
      pe: derive({ label: `Trailing P/E change over ${span}`, period, value: percentChange(split.pe), unit: "percent", formula: `(end price / TTM EPS to ${last.end}) / (start close / TTM EPS to ${first.end}) − 1`, operands, sources }),
      eps_share: share(`EPS share of the ${span} log price move`, split.eps_share, "ln(EPS ratio) / ln(price ratio), rounded to 0.01 point"),
      pe_share: share(`P/E share of the ${span} log price move`, split.pe_share, "100 − EPS share, which is ln(P/E ratio) / ln(price ratio)"),
    };
  });
  return ok({ kind: "windows", price_date: end.trade_date, ttm_end: last.end, windows });
}
