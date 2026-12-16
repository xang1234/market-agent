// Floor math (#929), after Gregory Blotnick's test of a long: how far the price stands above a floor multiple. A stated table of
// floor P/Es gives the EPS the price requires at each: 10x, his nightmare multiple, and the stock's own lowest trailing P/E over two
// to five years of stored closes to the price, each close on the EPS filed before its session. The nightmare case is 10x the lower
// of TTM diluted EPS and flattened EPS (the median fiscal-year net margin of multiple-flags.ts's mid-cycle EPS, on trailing revenue),
// with its move from the price. Arithmetic at stated multiples, never a forecast or a probability (ADR 0005, ADR 0006).

import type { IsoDate } from "../../financial-core/src/contracts.ts";
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { localDateOf } from "../../financial-core/src/public-time.ts";
import { dayNumber, endsQuartersApart } from "../../financial-core/src/periods.ts";
import { compareRationals, divideRationals, multiplyRationals, rationalFromDecimal, rationalSign, roundRational, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { fixed } from "../../financial-core/src/value-text.ts";
import { rational, type Book, type Company, type DossierUnit, type FactRow, type Period, type PriceSectionStatus, type SectionStatus, type SplitBasis } from "./dossier.ts";
import { midCycleInputs } from "./multiple-flags.ts";
import { priceOnBasis, TTM_RULE, ttmAt, ttmTables, yearsBefore, type Ttm } from "./price-move.ts";

/** A stored split-adjusted daily close, dated by its exchange-local session, and the date its split basis is as of (loadDailyCloses). */
export type DailyClose = Readonly<{ date: IsoDate; close: string; source_id: string; as_filed_on: IsoDate }>;

type Declined = Readonly<{ kind: "declined"; reason_code: string; text: string }>;

// Entry ids. A floor read from history has its multiple as an entry; the fixed 10x has none.
export type FloorReading = Readonly<{ label: string }> & (Readonly<{ kind: "value"; multiple: string | null; eps: string }> | Declined);
export type Nightmare = Readonly<{
  kind: "value";
  // Which EPS the case puts 10x on: flattened EPS when it is below TTM diluted EPS, else TTM diluted EPS.
  on: "flattened" | "trailing";
  flattened: string;
  price: string;
  move: string;
  milder_than_bear_floor: boolean;
}>;
export type FloorMath = Declined | Readonly<{
  kind: "value";
  price_date: IsoDate;
  ttm_end: IsoDate;
  // "TTM diluted EPS", or the scope it is filed under.
  ttm_label: string;
  ttm_eps: string;
  floors: ReadonlyArray<FloorReading>;
  nightmare: Nightmare | Declined;
}>;

export type FloorInput = Readonly<{
  company: Company;
  book: Book;
  price: PriceSectionStatus;
  closes: SectionStatus<ReadonlyArray<DailyClose>> | undefined;
  rows: ReadonlyArray<FactRow>;
  // Fiscal years and quarters, newest first, one per end date.
  years: ReadonlyArray<Period>;
  quarters: ReadonlyArray<Period>;
  asOf: string;
  basis: SplitBasis;
}>;

const integer = (value: bigint) => rationalFromDecimal({ coefficient: value, scale: 0 })!;
const NIGHTMARE_MULTIPLE = integer(10n);
// The own low reads at most this many years of closes (the loader's window), and needs at least OWN_LOW_MIN_YEARS of them.
export const OWN_LOW_YEARS = 5;
const OWN_LOW_MIN_YEARS = 2;
// Blotnick: "If your bear case is anything less than down 20%, it's probably wrong."
const BEAR_FLOOR_PERCENT = integer(-20n);
// The most calendar days between stored closes that still cover the days between: a long weekend beside a market closure.
const MAX_CLOSE_GAP_DAYS = 7;
const ONE = integer(1n);
const HUNDRED = integer(100n);

const declined = (reason_code: string, text: string): Declined => ({ kind: "declined", reason_code, text });
const div = (a: ExactRational, b: ExactRational) => divideRationals(a, b)!;
const perShare = (value: ExactRational) => `${fixed(roundRational(value, 2), 2)} a share`;

type Context = Readonly<{
  input: FloorInput;
  price: ExactRational;
  currency: string;
  date: IsoDate;
  source: string;
  ttm: Ttm;
  entry: (entry: Readonly<{ label: string; period: string; value: ExactRational; unit: DossierUnit; formula: string; operands: ReadonlyArray<FactRow>; sources: ReadonlyArray<string> }>) => string;
  // The EPS the price requires at a floor multiple, as an entry.
  required: (multiple: ExactRational, at: string, formula: string, operands: ReadonlyArray<FactRow>, sources: ReadonlyArray<string>) => string;
}>;

// The floor multiples, in the order shown.
const FLOORS: ReadonlyArray<(context: Context) => FloorReading> = [
  (context) => ({ label: "10x", kind: "value", multiple: null, eps: context.required(NIGHTMARE_MULTIPLE, "10x", "price / 10", [], []) }),
  ownLowFloor,
];

// The date a diluted EPS figure was filed, in restateFact's order: the filing its split basis is as of, else the date reported,
// else the date read.
const filedOn = (row: FactRow, zone: string): IsoDate => row.as_filed_on ?? (row.reported_at === null ? localDateOf(Date.parse(row.as_of), zone) : row.reported_at.slice(0, 10));

// The lowest of price / TTM EPS over the longest run of stored closes to the price with no gap over a week, at most five years and at
// least two: each close on the cutoff's split basis over TTM diluted EPS to the latest fiscal period end among the figures filed
// before its session (a filing is dated, not timed, so one dated the session may follow its close). EPS may leave no quarter out.
function ownLowFloor(context: Context): FloorReading {
  const { closes, basis, rows } = context.input;
  const { date } = context;
  const earliest = yearsBefore(date, OWN_LOW_YEARS);
  const least = yearsBefore(date, OWN_LOW_MIN_YEARS);
  const noRun = (reason_code: string, text: string): FloorReading => ({ label: `the lowest trailing P/E, up to ${OWN_LOW_YEARS} years to ${date}`, ...declined(reason_code, text) });
  if (closes?.status === "read_failed") return noRun("read_failed", `The stored closes could not be read: ${closes.reason}.`);
  const window = (closes?.status === "ok" ? closes.data : [])
    .filter((close) => close.date >= earliest && close.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date));
  // Back from the price to the first gap over a week.
  let from = window.length;
  while (from > 0 && dayNumber(window[from]?.date ?? date) - dayNumber(window[from - 1]!.date) <= MAX_CLOSE_GAP_DAYS) from -= 1;
  const run = window.slice(from);
  const first = run[0]?.date ?? date;
  if (dayNumber(first) - dayNumber(least) > MAX_CLOSE_GAP_DAYS) {
    return noRun("missing_input", `No stored daily close falls between ${window[from - 1]?.date ?? earliest} and ${first}, and the floor needs ${OWN_LOW_MIN_YEARS} years of closes, back to ${least}.`);
  }
  const span = `${first} to ${date}`;
  const not = (reason_code: string, text: string): FloorReading => ({ label: `the lowest trailing P/E, ${span}`, ...declined(reason_code, text) });

  const eps = rows.filter((row) => row.metric_key === "eps_diluted").map((row) => ({ row, filed: filedOn(row, basis.zone) }));
  const filings = [...new Set(eps.map((figure) => figure.filed))].sort((a, b) => a.localeCompare(b));
  // One TTM for each latest filing date before a close: the figures filed by then decide it.
  const ttms = new Map<IsoDate, Ttm>();
  let low: Readonly<{ close: DailyClose; ttm: Ttm; pe: ExactRational }> | null = null;
  for (const close of run) {
    const known = filings.filter((day) => day < close.date).at(-1) ?? "";
    let ttm = ttms.get(known);
    if (ttm === undefined) {
      const tables = ttmTables(eps.filter((figure) => figure.filed <= known).map((figure) => figure.row), "eps_diluted");
      const end = tables.ends[0];
      if (end === undefined) return not("missing_input", `No diluted EPS on file was filed before the ${close.date} close.`);
      const read = ttmAt(tables, end, basis, context.currency);
      if (read.kind === "declined") return not(read.reason_code, `Of the diluted EPS filed before the ${close.date} close: ${read.text}`);
      if (read.scope !== context.ttm.scope) return not("incompatible_definition", `TTM diluted EPS to ${end} and to ${context.ttm.end} are filed under different scopes (continuing operations and total).`);
      if (rationalSign(read.value) <= 0) return not("non_positive_denominator", `TTM diluted EPS to ${end} is ${perShare(read.value)}, so the trailing P/E is undefined on part of ${span}.`);
      ttm = read;
      ttms.set(known, ttm);
    }
    const restated = basis.restate(rational(close.close)!, "price", close.as_filed_on);
    if (restated === null) return not("incompatible_basis", `The ${close.date} close cannot be put on the cutoff's split basis.`);
    const pe = div(restated, ttm.value);
    if (low === null || compareRationals(pe, low.pe) < 0) low = { close, ttm, pe };
  }
  const used = [...new Set([...ttms.values()].map((read) => read.end))].sort((a, b) => b.localeCompare(a));
  for (let i = 1; i < used.length; i += 1) {
    if (!endsQuartersApart(used[i - 1]!, used[i]!, 1)) return not("missing_input", `No diluted EPS period on file ends between ${used[i]} and ${used[i - 1]}.`);
  }
  // A run that reaches two years back holds closes, so a low is set.
  const { close, ttm, pe } = low!;
  // The minimum cites what establishes it: every EPS figure the run's TTMs read and every bar range its closes come from.
  const operands = [...new Map([...ttms.values()].flatMap((read) => read.rows).map((row) => [row.fact_id, row])).values()];
  const sources = [...new Set(run.map((each) => each.source_id))].sort((a, b) => a.localeCompare(b));
  const multiple = context.entry({
    label: `Lowest trailing P/E, ${span}`, period: `${close.date} close / TTM diluted EPS to ${ttm.end}`, value: pe, unit: "multiple",
    formula: `the lowest, over every stored session from ${first} to ${date} (the longest run of closes to the price with no gap over a week, ${OWN_LOW_MIN_YEARS} to ${OWN_LOW_YEARS} years), of the split-adjusted close / TTM diluted EPS to the latest fiscal period end among the figures filed before that session; ${TTM_RULE}`,
    operands, sources,
  });
  return {
    label: `the lowest trailing P/E, ${span} (the ${close.date} close on TTM EPS to ${ttm.end})`, kind: "value", multiple,
    eps: context.required(pe, `the lowest trailing P/E, ${span}`, "price / the lowest trailing P/E", operands, sources),
  };
}

// 10x the lower of TTM diluted EPS and flattened EPS, and its move from the price.
function nightmare(context: Context): Nightmare | Declined {
  const { years, quarters, basis } = context.input;
  const mid = midCycleInputs({
    years, quarters, currency: context.currency,
    restate_shares: (row) => {
      const restated = basis.restateFact(row, "share_count_average");
      return restated.status === "ok" ? restated.value : null;
    },
  });
  if ("declined" in mid) return declined(mid.reason_code, `Flattened EPS needs the mid-cycle net margin: ${mid.text}`);
  if ("why" in mid.eps) return declined(mid.eps.reason_code, `Flattened EPS is not computed: ${mid.eps.why}.`);

  const flat = mid.eps.value;
  const history = `${mid.history.at(-1)!.label} to ${mid.history[0]!.label}`;
  const flatOperands = [...mid.rows.history, ...mid.rows.quarters, mid.eps.shares];
  const flatPeriod = `net margins ${history}; revenue for the four quarters to ${mid.quarters[0]!.label}`;
  const flattened = context.entry({
    label: "Flattened EPS (mid-cycle net margin on trailing revenue)", period: flatPeriod,
    value: flat, unit: "per_share",
    formula: `median fiscal-year net margin of the ${mid.history.length} fiscal years ${history} × the trailing four quarters' revenue / the latest fiscal year's diluted shares, split-restated`,
    operands: flatOperands, sources: [],
  });
  const on = compareRationals(flat, context.ttm.value) < 0 ? "flattened" : "trailing";
  const eps = on === "flattened" ? flat : context.ttm.value;
  const operands = on === "flattened" ? flatOperands : context.ttm.rows;
  const named = on === "flattened" ? "flattened EPS" : "TTM diluted EPS";
  const value = multiplyRationals(NIGHTMARE_MULTIPLE, eps)!;
  const move = multiplyRationals(subtractRationals(div(value, context.price), ONE)!, HUNDRED)!;
  return {
    kind: "value", on, flattened,
    price: context.entry({
      label: `Nightmare case: 10x ${named}`, period: on === "flattened" ? flatPeriod : `TTM to ${context.ttm.end}`,
      value, unit: "per_share", formula: `10 × ${named}, the lower of TTM diluted EPS and flattened EPS`, operands, sources: [],
    }),
    move: context.entry({
      label: `Nightmare case's move from the ${context.date} price`, period: `at the ${context.date} price`, value: move, unit: "percent",
      formula: `10 × ${named} / price − 1`, operands, sources: [context.source],
    }),
    milder_than_bear_floor: compareRationals(move, BEAR_FLOOR_PERCENT) > 0,
  };
}

/** The floor math at the dossier's price: TTM diluted EPS, the EPS the price requires at each floor multiple, and the nightmare case. */
export function floorMath(input: FloorInput): SectionStatus<FloorMath> {
  const { price: read, basis, book, company } = input;
  if (read.status === "not_on_file" || read.status === "read_failed") return read;
  const ok = (data: FloorMath): SectionStatus<FloorMath> => ({ status: "ok", data });
  const not = (reason_code: string, text: string) => ok(declined(reason_code, `Floor math is not computed: ${text}`));
  if (read.status === "declined") return ok(declined(read.reason_code, read.text));
  const end = read.data;
  const price = priceOnBasis(end, input.asOf, basis);
  if (price === "stale_input") return not("stale_input", "the latest stored price is older than the last completed trading session.");
  if (price === "split_history_unverified") return not("split_history_unverified", "the split history is not verified through the cutoff, so the price and EPS cannot be put on one share basis.");
  const currency = end.currency.trim().toUpperCase();
  const eps = ttmTables(input.rows, "eps_diluted");
  if (eps.ends.length === 0) return not("missing_input", "no diluted EPS is on file.");
  const ttm = ttmAt(eps, eps.ends[0]!, basis, currency);
  if (ttm.kind === "declined") return not(ttm.reason_code, ttm.text);
  if (rationalSign(ttm.value) <= 0) return not("non_positive_denominator", `TTM diluted EPS to ${ttm.end} is ${perShare(ttm.value)}, so there are no earnings to hold a floor multiple against.`);

  const entry: Context["entry"] = (row) => book.derived({ company, primary: null, currency, ...row });
  const context: Context = {
    input, price, currency, date: end.trade_date, source: end.source_id, ttm, entry,
    required: (multiple, at, formula, operands, sources) => entry({
      label: `EPS the price requires at ${at}`, period: `at the ${end.trade_date} price`, value: div(price, multiple), unit: "per_share", formula, operands, sources: [end.source_id, ...sources],
    }),
  };
  const ttmLabel = `TTM ${ttm.scope === "" ? "diluted EPS" : figureLabel("eps_diluted", ttm.scope.split(","))}`;
  const ttmId = entry({
    label: ttmLabel, period: `TTM to ${ttm.end}`, value: ttm.value, unit: "per_share",
    formula: TTM_RULE, operands: ttm.rows, sources: [],
  });
  return ok({ kind: "value", price_date: end.trade_date, ttm_end: ttm.end, ttm_label: ttmLabel, ttm_eps: ttmId, floors: FLOORS.map((floor) => floor(context)), nightmare: nightmare(context) });
}

const HEAD = "### Floor math (arithmetic at stated floor P/Es, not a forecast)";

/** The floor math as the writer reads it, each value tagged. */
export function floorMathLines(floor: FloorMath, tagged: (id: string) => string | null): string[] {
  if (floor.kind === "declined") return [HEAD, `- ${floor.text}`];
  const night = floor.nightmare;
  return [
    HEAD,
    `- ${floor.ttm_label} to ${floor.ttm_end}: ${tagged(floor.ttm_eps)}`,
    ...floor.floors.map((reading) => (reading.kind === "value"
      ? `- EPS the price requires at ${reading.label}${reading.multiple === null ? "" : `, ${tagged(reading.multiple)}`}: ${tagged(reading.eps)}`
      : `- EPS the price requires at ${reading.label}: not computed. ${reading.text}`)),
    night.kind === "declined"
      ? `- Nightmare case (10x the lower of TTM and flattened EPS): not computed. ${night.text}`
      : `- Nightmare case, 10x ${night.on === "flattened" ? "flattened EPS" : "TTM diluted EPS"}: ${tagged(night.price)}, ${tagged(night.move)} from the ${floor.price_date} price. Flattened EPS ${tagged(night.flattened)} is ${night.on === "flattened" ? "below" : "not below"} TTM diluted EPS.`,
    ...(night.kind === "value" && night.milder_than_bear_floor ? ["- The nightmare move is milder than -20%."] : []),
  ];
}
