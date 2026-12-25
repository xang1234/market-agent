// Warnings beside the dossier's multiples (#907): the cases where a P/E, an EV/FCF or the reverse DCF's
// today's multiple is printed and still misleads, after Gregory Blotnick's "Lazy Thinking in Equity
// Valuation" (parts 2 and 3). One table of rules, each read from certified facts with exact arithmetic.
// A rule is present or absent with the entries it read, or declined with its reason, so a missing input
// never reads as no warning.

import type { ReasonCode } from "../../financial-core/src/contracts.ts";
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { parseDerivedDecimalText } from "../../financial-core/src/exact-decimal.ts";
import { endsQuartersApart, endsStepsApart } from "../../financial-core/src/periods.ts";
import {
  addRationals,
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalFromDecimal,
  rationalSign,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import type { Book, Company, FactRow, Period } from "./dossier.ts";

export type MultipleFlagRule = "non_positive_fcf" | "earnings_fcf_divergence" | "small_denominator" | "peak_margin";

export type MultipleFlag = Readonly<{ rule: MultipleFlagRule; applies_to: string } & (
  | { status: "present" | "absent"; text: string; refs: ReadonlyArray<string> }
  | { status: "declined"; reason_code: string; text: string }
)>;

export type FlagInput = Readonly<{
  company: Company;
  book: Book;
  // Fiscal years and fiscal quarters on file, newest first, one per end date.
  years: ReadonlyArray<Period>;
  quarters: ReadonlyArray<Period>;
  price: Readonly<{ value: ExactRational; currency: string; period: string; source_ids: ReadonlyArray<string> }>;
  // The P/E shown and the split-restated diluted EPS it divides by, or null when none is shown.
  pe: Readonly<{ id: string; eps: ExactRational; row: FactRow; period: string }> | null;
  ev_to_fcf: string | undefined;
  // A share count restated to the price's split basis, or null when its basis is not verified.
  restate_shares: (row: FactRow) => ExactRational | null;
}>;

// The thresholds, fixed once from #907 and never tuned to a result:
// - earnings_fcf_divergence: three fiscal years' free cash flow under half their consolidated net income.
// - small_denominator: a $0.10 fall in diluted EPS multiplies the P/E by EPS / (EPS − 0.10), which is more
//   than 2 exactly when EPS < $0.20; at or under $0.10 the fall leaves no positive EPS at all.
// - peak_margin: trailing four-quarter operating margin above the nearest-rank 80th percentile (the
//   ⌈0.8·n⌉-th lowest) of at least five fiscal years before those quarters: the second-highest year for five
//   to nine years, the third-highest for the ten or eleven the loader's window can give (dossier-loaders.ts
//   loadIssuerFacts).
const CASH_CONVERSION_FLOOR = amountOf("0.5");
const EPS_MOVE = amountOf("0.10");
const SMALL_EPS = multiplyRationals(EPS_MOVE, amountOf("2"))!;
const MIN_HISTORY_YEARS = 5;
const HUNDRED = amountOf("100");

type Declined = Readonly<{ declined: true; reason_code: string; text: string }>;
const decline = (reason_code: string, text: string): Declined => ({ declined: true, reason_code, text });
const isDeclined = (value: object): value is Declined => "declined" in value;

type Multiple = "pe" | "ev_to_fcf";
// The reverse DCF's today's multiple is EV/FCF, shown with it.
const MULTIPLE_NAMES: Readonly<Record<Multiple, string>> = { pe: "P/E", ev_to_fcf: "EV/FCF" };

type Rule<T extends object> = Readonly<{
  rule: MultipleFlagRule;
  // The multiples it warns about; with none of them shown it is not checked.
  applies_to: ReadonlyArray<Multiple>;
  inputs: (input: FlagInput) => T | Declined;
  predicate: (value: T) => boolean;
  text: (value: T, present: boolean) => string;
  // The entries the reading rests on, added to the dossier only when the rule reads.
  refs: (value: T, cite: Cite) => ReadonlyArray<string>;
}>;

function rule<T extends object>(row: Rule<T>) {
  const names = row.applies_to.map((multiple) => MULTIPLE_NAMES[multiple]);
  const applies_to = row.applies_to.includes("ev_to_fcf") ? `${names.join(", ")} and the reverse DCF` : names.join(" and ");
  return (input: FlagInput, cite: Cite): MultipleFlag => {
    const shown = row.applies_to.some((multiple) => (multiple === "pe" ? input.pe !== null : input.ev_to_fcf !== undefined));
    const value = shown ? row.inputs(input) : decline("no_multiple", `No ${names.join(" or ")} is shown.`);
    if (isDeclined(value)) return { rule: row.rule, applies_to, status: "declined", reason_code: value.reason_code, text: value.text };
    const present = row.predicate(value);
    return { rule: row.rule, applies_to, status: present ? "present" : "absent", text: row.text(value, present), refs: row.refs(value, cite) };
  };
}

// ---------------------------------------------------------------------------
// Inputs

function amountOf(text: string): ExactRational {
  const parsed = parseDerivedDecimalText(text);
  if (!parsed.ok) throw new Error(`not a decimal: ${text}`);
  return rationalFromDecimal(parsed.value)!;
}
const amount = (row: FactRow) => amountOf(row.value);
const sum = (values: ReadonlyArray<ExactRational>) => values.reduce((total, value) => addRationals(total, value)!);
const ratio = (numerator: ExactRational, denominator: ExactRational) => divideRationals(numerator, denominator)!;
const percent = (value: ExactRational) => multiplyRationals(value, HUNDRED)!;
const byValue = (a: Readonly<{ value: ExactRational; end: string }>, b: Readonly<{ value: ExactRational; end: string }>) =>
  compareRationals(a.value, b.value) || a.end.localeCompare(b.end);

/** The one currency every row is in, or null. */
function currencyOf(rows: ReadonlyArray<FactRow>): string | null {
  const codes = new Set(rows.map((row) => row.currency?.trim().toUpperCase() ?? ""));
  const [code] = codes;
  return codes.size === 1 && code ? code : null;
}

type YearFcf = Readonly<{ year: Period; ocf: FactRow; capex: FactRow; value: ExactRational }>;

function yearFcf(year: Period): YearFcf | Declined {
  const ocf = year.facts.get("operating_cash_flow");
  const capex = year.facts.get("capex");
  if (!ocf || !capex) return decline("missing_input", `${year.label} operating cash flow and capex are not both on file.`);
  if (currencyOf([ocf, capex]) === null) return decline("incompatible_currency", `${year.label} operating cash flow and capex are in different currencies.`);
  // Capex is a nonnegative outflow (definitions.ts), so free cash flow is OCF less it, as the fiscal years show it.
  return { year, ocf, capex, value: subtractRationals(amount(ocf), amount(capex))! };
}

type Cite = ReturnType<typeof citer>;

// Adds the entries flags cite. One fiscal year's free cash flow is one entry, whichever rules cite it.
function citer(input: FlagInput) {
  const fcfIds = new Map<string, string>();
  const derived = (entry: Omit<Parameters<Book["derived"]>[0], "company">) => input.book.derived({ company: input.company, ...entry });
  return {
    price: input.price,
    derived,
    fact: (row: FactRow, label?: string) => input.book.fact(row, input.company, label),
    fcf: (fcf: YearFcf) => {
      const known = fcfIds.get(fcf.year.end);
      if (known !== undefined) return known;
      const scopes = [...new Set([...(fcf.ocf.concept_scopes ?? []), ...(fcf.capex.concept_scopes ?? [])])];
      const id = derived({
        label: scopes.length > 0 ? figureLabel("free_cash_flow", scopes)! : "Free cash flow", period: fcf.year.label, period_end: fcf.year.end,
        value: fcf.value, unit: "currency", ...(fcf.ocf.currency ? { currency: fcf.ocf.currency } : {}), formula: "operating cash flow − capex", primary: fcf.ocf, operands: [fcf.ocf, fcf.capex],
      });
      fcfIds.set(fcf.year.end, id);
      return id;
    },
  };
}

// ---------------------------------------------------------------------------
// The rules

type Divergence = Readonly<{
  // Newest first: the latest fiscal year and the two before it by end date.
  span: ReadonlyArray<Period>;
  income: ReadonlyArray<FactRow>;
  fcf: ReadonlyArray<YearFcf>;
  grew_while_fell: boolean;
  conversion: ExactRational;
}>;

function divergenceInputs({ years }: FlagInput): Divergence | Declined {
  const latest = years[0];
  if (!latest) return decline("missing_input", "No fiscal year is on file.");
  const earlier = [12, 24].map((months) => years.find((year) => endsStepsApart(latest.end, year.end, months)));
  if (earlier.some((year) => year === undefined)) return decline("missing_input", `${latest.label} and the two fiscal years before it, matched by end date, are not all on file.`);
  const span = [latest, ...(earlier as Period[])];
  const fcf: YearFcf[] = [];
  const income: FactRow[] = [];
  for (const year of span) {
    const cash = yearFcf(year);
    if (isDeclined(cash)) return cash;
    // Consolidated, as the dossier's FCF conversion divides by: free cash flow includes noncontrolling interests.
    const net = year.facts.get("net_income_consolidated");
    if (!net) return decline("missing_input", `${year.label} consolidated net income is not on file.`);
    fcf.push(cash);
    income.push(net);
  }
  const cashRows = fcf.flatMap((cash) => [cash.ocf, cash.capex]);
  // As the dossier's FCF conversion does, a scoped free cash flow is not held against net income.
  const scopes = [...new Set(cashRows.flatMap((row) => row.concept_scopes ?? []))];
  if (scopes.length > 0) {
    return decline("incompatible_scope", `${figureLabel("free_cash_flow", scopes)} is a scoped figure, and the dossier holds no scoped free cash flow against net income, as its FCF conversion does not.`);
  }
  if (currencyOf([...income, ...cashRows]) === null) return decline("incompatible_currency", "Net income and free cash flow are not all in one currency.");
  const totalIncome = sum(income.map(amount));
  if (rationalSign(totalIncome) <= 0) {
    return decline("non_positive_earnings", `Consolidated net income from ${span[2]!.label} to ${latest.label} sums to zero or less, so there are no earnings to hold cash against.`);
  }
  return {
    span, income, fcf,
    grew_while_fell: compareRationals(amount(income[0]!), amount(income[2]!)) > 0 && compareRationals(fcf[0]!.value, fcf[2]!.value) < 0,
    conversion: ratio(sum(fcf.map((cash) => cash.value)), totalIncome),
  };
}

const yearMargin = (year: Period, metric: "operating_income" | "net_income") => ({ end: year.end, value: ratio(amount(year.facts.get(metric)!), amount(year.facts.get("revenue")!)) });

export type MidCycle = Readonly<{
  // Newest first: the trailing four quarters, and the run of fiscal years before them.
  quarters: ReadonlyArray<Period>;
  history: ReadonlyArray<Period>;
  revenue: ExactRational;
  median_net_margin: ExactRational;
  // The four quarters' revenue, and each fiscal year's revenue and net income.
  rows: Readonly<{ quarters: ReadonlyArray<FactRow>; history: ReadonlyArray<FactRow> }>;
  // The price over the mid-cycle EPS is the mid-cycle P/E.
  eps: Readonly<{ value: ExactRational; shares: FactRow; shares_basis: "latest_quarter" | "latest_fiscal_year"; shares_period: string }> | Readonly<{ reason_code: ReasonCode; why: string }>;
}>;

const NET_MARGIN_METRICS = ["revenue", "net_income"] as const;

/** Mid-cycle EPS: the median net margin of the fiscal years before the trailing four quarters, on those quarters' revenue, over the latest quarter's diluted shares (falling back to the latest fiscal year's). */
export function midCycleInputs({ years, quarters, currency, restate_shares }: Pick<FlagInput, "years" | "quarters" | "restate_shares"> & Readonly<{ currency: string }>): MidCycle | Declined {
  const latest = quarters[0];
  if (!latest) return decline("missing_input", "No fiscal quarter with revenue is on file.");
  const earlier = [1, 2, 3].map((steps) => quarters.find((quarter) => endsQuartersApart(latest.end, quarter.end, steps)));
  if (earlier.some((quarter) => quarter === undefined)) return decline("missing_input", `The four quarters to ${latest.label}, matched by end date, are not all on file.`);
  const four = [latest, ...(earlier as Period[])];
  // A period is on file only with its revenue (dossier.ts periodsOf).
  const revenueRows = four.map((quarter) => quarter.facts.get("revenue")!);
  if (currencyOf(revenueRows) === null) return decline("incompatible_currency", `Revenue for the four quarters to ${latest.label} is not all in one currency.`);
  const newestYear = years[0];
  if (newestYear && latest.end < newestYear.end) {
    return decline("stale_input", `The newest quarter on file, ${latest.label}, ends before the newest fiscal year, ${newestYear.label}, so the trailing four quarters are not current.`);
  }
  const ttmRevenue = sum(revenueRows.map(amount));
  if (rationalSign(ttmRevenue) <= 0) return decline("non_positive_revenue", `Revenue for the four quarters to ${latest.label} is zero or less, so there is no margin.`);

  // The run of fiscal years a year apart by end date, newest first, that end before the trailing quarters'
  // first one ends; a year not on file or missing a line ends the run, so the span it names has no gap.
  const history: Period[] = [];
  for (const year of years.filter((candidate) => candidate.end < four[3]!.end)) {
    const previous = history.at(-1);
    if (previous && !endsStepsApart(previous.end, year.end, 12)) break;
    const rows = NET_MARGIN_METRICS.map((metric) => year.facts.get(metric));
    if (rows.some((row) => row === undefined) || currencyOf(rows as FactRow[]) === null || rationalSign(amount(rows[0]!)) <= 0) break;
    history.push(year);
  }
  if (history.length < MIN_HISTORY_YEARS) {
    return decline("missing_input", `${history.length} consecutive fiscal years before the four quarters to ${latest.label} are on file with revenue and net income; ${MIN_HISTORY_YEARS} are needed.`);
  }
  const netMargins = history.map((year) => yearMargin(year, "net_income")).sort(byValue);
  const n = history.length;
  const median = n % 2 === 1
    ? netMargins[(n - 1) / 2]!.value
    : ratio(addRationals(netMargins[n / 2 - 1]!.value, netMargins[n / 2]!.value)!, amountOf("2"));

  // Match the trailing revenue window with the latest quarter's diluted shares when on file,
  // falling back to the latest fiscal year's diluted shares with explicit disclosure.
  const quarterShareRow = latest.facts.get("weighted_average_diluted_shares");
  const fromQuarter = quarterShareRow !== undefined;
  const shareRow = quarterShareRow ?? newestYear?.facts.get("weighted_average_diluted_shares");
  const shareSource = fromQuarter ? "the latest quarter's" : "the latest fiscal year's";
  const sharesPeriod = fromQuarter ? latest.label : newestYear?.label ?? "latest fiscal year";
  const shares = shareRow && (shareRow.coverage_level === undefined || shareRow.coverage_level === "full") ? restate_shares(shareRow) : null;
  const eps = shareRow === undefined || shares === null
    ? { reason_code: "ineligible_input" as const, why: `${shareSource} diluted share count is not on file, covers only some share classes, or is not on the price's split basis` }
    : rationalSign(shares) <= 0
      ? { reason_code: "non_positive_denominator" as const, why: `${shareSource} diluted share count is zero or less` }
    : currencyOf(revenueRows) !== currency
      ? { reason_code: "incompatible_currency" as const, why: `revenue is not in ${currency}, the price's currency` }
      : rationalSign(median) <= 0
        ? { reason_code: "non_positive_base" as const, why: "the median net margin is zero or negative" }
        : {
          value: ratio(multiplyRationals(median, ttmRevenue)!, shares),
          shares: shareRow,
          shares_basis: fromQuarter ? ("latest_quarter" as const) : ("latest_fiscal_year" as const),
          shares_period: sharesPeriod,
        };

  return {
    quarters: four, history, revenue: ttmRevenue, median_net_margin: median,
    rows: { quarters: revenueRows, history: history.flatMap((year) => NET_MARGIN_METRICS.map((metric) => year.facts.get(metric)!)) },
    eps,
  };
}

type Peak = Readonly<{
  mid: MidCycle;
  // Newest first: the mid-cycle's fiscal years up to the first without operating income in revenue's currency.
  history: ReadonlyArray<Period>;
  margin: ExactRational;
  threshold: ExactRational;
  rank: number;
  // The four quarters' revenue and operating income.
  quarter_rows: ReadonlyArray<FactRow>;
}>;

/** The trailing four quarters' operating margin against the fiscal years before them, beside the mid-cycle EPS. */
function peakInputs(input: FlagInput): Peak | Declined {
  const mid = midCycleInputs({ ...input, currency: input.price.currency });
  if (isDeclined(mid)) return mid;
  const latest = mid.quarters[0]!;
  const operating = mid.quarters.map((quarter) => quarter.facts.get("operating_income"));
  if (operating.some((row) => row === undefined)) return decline("missing_input", `Operating income for the four quarters to ${latest.label} is not all on file.`);
  const quarter_rows = [...mid.rows.quarters, ...(operating as FactRow[])];
  if (currencyOf(quarter_rows) === null) return decline("incompatible_currency", `Revenue and operating income for the four quarters to ${latest.label} are not all in one currency.`);
  const stop = mid.history.findIndex((year) => {
    const row = year.facts.get("operating_income");
    return row === undefined || currencyOf([row, year.facts.get("revenue")!]) === null;
  });
  const history = stop === -1 ? mid.history : mid.history.slice(0, stop);
  if (history.length < MIN_HISTORY_YEARS) {
    return decline("missing_input", `${history.length} consecutive fiscal years before the four quarters to ${latest.label} are on file with revenue, operating income and net income; the test needs ${MIN_HISTORY_YEARS}.`);
  }
  const operatingMargins = history.map((year) => yearMargin(year, "operating_income")).sort(byValue);
  // ⌈0.8·n⌉ in integers.
  const rank = Math.floor((4 * history.length + 4) / 5);
  return {
    mid, history, quarter_rows, rank,
    margin: ratio(sum(operating.map((row) => amount(row!))), mid.revenue),
    threshold: operatingMargins[rank - 1]!.value,
  };
}

const RULES = [
  rule<YearFcf>({
    rule: "non_positive_fcf",
    applies_to: ["pe"],
    inputs: ({ years }) => (years[0] ? yearFcf(years[0]) : decline("missing_input", "No fiscal year is on file.")),
    predicate: (fcf) => rationalSign(fcf.value) <= 0,
    text: (fcf, present) => present
      ? `${fcf.year.label} free cash flow (operating cash flow less capex) is zero or negative: the earnings the P/E prices did not arrive as cash, and EV/FCF and the reverse DCF have no positive free cash flow to rest on.`
      : `${fcf.year.label} free cash flow is positive.`,
    refs: (fcf, cite) => [cite.fcf(fcf)],
  }),
  rule<Divergence>({
    rule: "earnings_fcf_divergence",
    applies_to: ["pe"],
    inputs: divergenceInputs,
    predicate: (d) => d.grew_while_fell || compareRationals(d.conversion, CASH_CONVERSION_FLOOR) < 0,
    text: (d, present) => {
      const span = `${d.span[2]!.label} to ${d.span[0]!.label}`;
      if (!present) return `From ${span}, free cash flow did not fall while consolidated net income rose, and the three years' free cash flow was at least half their net income.`;
      const legs = [
        d.grew_while_fell ? `consolidated net income rose from ${d.span[2]!.label} to ${d.span[0]!.label} while free cash flow fell` : null,
        compareRationals(d.conversion, CASH_CONVERSION_FLOOR) < 0 ? `the three years' free cash flow from ${span} was under half their net income` : null,
      ].filter((leg) => leg !== null);
      const sentence = legs.join(", and ");
      return `${sentence[0]!.toUpperCase()}${sentence.slice(1)}: the P/E prices earnings that are not arriving as cash.`;
    },
    refs: (d, cite) => [
      cite.fact(d.income[0]!, "Consolidated net income"), cite.fact(d.income[2]!, "Consolidated net income"), cite.fcf(d.fcf[0]!), cite.fcf(d.fcf[2]!),
      cite.derived({
        label: "Free cash flow / consolidated net income, three fiscal years", period: `${d.span[2]!.label} to ${d.span[0]!.label}`, period_end: d.span[0]!.end,
        value: percent(d.conversion), unit: "percent", formula: "sum of free cash flow / sum of consolidated net income over the three fiscal years", primary: null,
        operands: [...d.income, ...d.fcf.flatMap((cash) => [cash.ocf, cash.capex])],
      }),
    ],
  }),
  rule<NonNullable<FlagInput["pe"]>>({
    rule: "small_denominator",
    applies_to: ["pe"],
    inputs: ({ pe, price }) => (pe === null
      ? decline("no_multiple", "No P/E is shown.")
      : price.currency !== "USD" ? decline("incompatible_currency", `The $0.10 test is in US dollars and the price is in ${price.currency}.`) : pe),
    predicate: (pe) => compareRationals(pe.eps, SMALL_EPS) < 0,
    text: (pe, present) => !present
      ? "Diluted EPS is $0.20 or more, so a $0.10 fall in it at most doubles the P/E."
      : compareRationals(pe.eps, EPS_MOVE) <= 0
        ? "Diluted EPS is $0.10 or less, so a $0.10 fall in it would leave no positive earnings and no P/E: the multiple is noise."
        : "Diluted EPS is under $0.20, so a $0.10 fall in it would more than double the P/E: the multiple is noise.",
    // The EPS the P/E divides by: the filed fact, or the fact restated to the price's split basis.
    refs: (pe, cite) => [
      compareRationals(pe.eps, amount(pe.row)) === 0
        ? cite.fact(pe.row)
        : cite.derived({ label: "Diluted EPS (split-restated)", period: pe.period, value: pe.eps, unit: "per_share", ...(pe.row.currency ? { currency: pe.row.currency } : {}), formula: "diluted EPS restated to the price's split basis", primary: pe.row, operands: [pe.row] }),
      pe.id,
    ],
  }),
  rule<Peak>({
    rule: "peak_margin",
    applies_to: ["pe", "ev_to_fcf"],
    inputs: peakInputs,
    predicate: (peak) => compareRationals(peak.margin, peak.threshold) > 0,
    text: (peak, present) => {
      const span = `the ${peak.history.length} fiscal years from ${peak.history.at(-1)!.label} to ${peak.history[0]!.label}`;
      const reading = present
        ? `Operating margin over the four quarters to ${peak.mid.quarters[0]!.label} is above the 80th percentile of ${span}: the multiples may rest on peak-cycle earnings.`
        : `Operating margin over the four quarters to ${peak.mid.quarters[0]!.label} is at or below the 80th percentile of ${span}.`;
      return "why" in peak.mid.eps ? `${reading} The mid-cycle P/E is not computed: ${peak.mid.eps.why}.` : reading;
    },
    refs: (peak, cite) => {
      const { mid } = peak;
      const quarters = `${mid.quarters[3]!.label} to ${mid.quarters[0]!.label}`;
      const span = (history: ReadonlyArray<Period>) => `${history.at(-1)!.label} to ${history[0]!.label}`;
      const n = peak.history.length;
      const ids = [
        cite.derived({ label: "Operating margin, trailing four quarters", period: quarters, period_end: mid.quarters[0]!.end, value: percent(peak.margin), unit: "percent", formula: "sum of the four quarters' operating income / sum of their revenue", primary: null, operands: peak.quarter_rows }),
        cite.derived({ label: `80th-percentile fiscal-year operating margin (nearest rank, ${n} years)`, period: span(peak.history), period_end: peak.history[0]!.end, value: percent(peak.threshold), unit: "percent", formula: `the ${peak.rank}th lowest of ${n} fiscal-year operating margins (operating income / revenue)`, primary: null, operands: peak.history.flatMap((year) => [year.facts.get("revenue")!, year.facts.get("operating_income")!]) }),
        cite.derived({ label: `Median fiscal-year net margin (${mid.history.length} years)`, period: span(mid.history), period_end: mid.history[0]!.end, value: percent(mid.median_net_margin), unit: "percent", formula: "median of fiscal-year net income / revenue", primary: null, operands: mid.rows.history }),
      ];
      if ("value" in mid.eps) {
        const sharesDesc = mid.eps.shares_basis === "latest_quarter"
          ? `${mid.eps.shares_period} diluted shares, split-restated`
          : `${mid.eps.shares_period} diluted shares, split-restated${mid.quarters[0]!.end > (mid.eps.shares.period_end ?? "") ? `; fallback because ${mid.quarters[0]!.label} diluted shares are not on file` : ""}`;
        ids.push(cite.derived({
          label: "Mid-cycle P/E", period: cite.price.period, value: ratio(cite.price.value, mid.eps.value), unit: "multiple", currency: cite.price.currency,
          formula: `price / (median fiscal-year net margin × trailing four quarters' revenue / ${sharesDesc})`, primary: null,
          operands: [...mid.rows.history, ...mid.rows.quarters, mid.eps.shares], sources: cite.price.source_ids,
        }));
      }
      return ids;
    },
  }),
];

/** Every rule's reading of one company's multiples, in the table's order. */
export function multipleFlags(input: FlagInput): MultipleFlag[] {
  const cite = citer(input);
  return RULES.map((evaluate) => evaluate(input, cite));
}

const HEADS: Readonly<Record<MultipleFlag["status"], string>> = { present: "Warning on", absent: "No warning on", declined: "Not checked for" };

/** The flags as the writer reads them, each reading's entries tagged. */
export function flagLines(flags: ReadonlyArray<MultipleFlag>, named: (id: string) => string): string[] {
  return flags.map((flag) => `- ${HEADS[flag.status]} the ${flag.applies_to} (${flag.rule}): ${flag.text}${flag.status === "declined" ? "" : ` ${flag.refs.map(named).join("; ")}.`}`);
}
