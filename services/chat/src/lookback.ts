// The long lookback (#931). Gross, operating and FCF margin and ROIC over every fiscal year on file,
// each series' low, median and high with their years, so a case can be held to the company's own
// range. And how the stock moved on each earnings release within the stored daily bars, beside the
// quarter's diluted EPS and revenue growth, called a beat or miss only against a consensus captured
// before the release. Exact rationals, periods found by end date, every value an entry.
// dossier.ts builds both sections with its entry book; dossier-loaders.ts reads the releases, bars
// and captures (loadEarningsReactionInputs).
import type { NonGaapHistory, NonGaapQuarter } from "../../evidence/src/non-gaap-history.ts";
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { dayNumber, endsQuartersApart } from "../../financial-core/src/periods.ts";
import {
  addRationals,
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalFromDecimal,
  roundRational,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import { isSessionDate } from "../../financial-core/src/session-calendar.ts";
import { splitHistoryCovers } from "../../financial-core/src/split-adjustment.ts";
import { computeIdiosyncraticMove } from "../../market/src/market-structure.ts";
import { lastRegularSessionDate, shiftDate } from "../../market/src/ytd-window.ts";
import {
  consensusValue,
  decimalText,
  growthPercent,
  percentOf,
  rational,
  type Book,
  type Company,
  type CompanyRead,
  type ConsensusData,
  type ConsensusRow,
  type FactRow,
  type Period,
  type PeriodMetric,
  type PeriodRow,
  type SectionStatus,
} from "./dossier.ts";
import { BENCHMARK_SYMBOL, type ReactionMarket } from "./market-structure-section.ts";
import { roicHistory, type ReturnsOnCapital, type YearRoic } from "./returns-on-capital.ts";

type IsoDate = string;

// ---------------------------------------------------------------------------
// Margin and ROIC history

type Computed = Readonly<{ ok: true; value: ExactRational; formula: string; rows: ReadonlyArray<FactRow>; sources: ReadonlyArray<string> }>;
type Gap = Readonly<{ ok: false; why: string }>;
type YearFigure = Computed | Gap;

export type HistoryPoint = Readonly<{ id: string; year: string }>;
export type HistorySeries = Readonly<{
  name: string;
  // Years not computed, grouped by why, newest first.
  gaps: ReadonlyArray<Readonly<{ years: ReadonlyArray<string>; why: string }>>;
}> & (
  | Readonly<{
    kind: "range";
    years: number;
    // An odd count's median is a year's figure; an even count's is the mean of the middle two, both named.
    low: HistoryPoint; median: Readonly<{ id: string; years: ReadonlyArray<string> }>; high: HistoryPoint; latest: HistoryPoint;
  }>
  | Readonly<{ kind: "none" }>
);
export type MarginHistory = Readonly<{ first: string; last: string; years: number; series: ReadonlyArray<HistorySeries> }>;

const HUNDRED = rational("100")!;
const TWO = rational("2")!;
const listed = (names: ReadonlyArray<string>) => (names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const oneCurrency = (rows: ReadonlyArray<FactRow>) => new Set(rows.map((row) => row.currency?.trim().toUpperCase() ?? "")).size <= 1;

// A margin's numerator lines, each added or subtracted, over the year's revenue: the formula the annual table uses,
// and the table's column when it shows the margin.
type Line = readonly [name: string, metric: string, sign: 1 | -1];
const MARGINS: ReadonlyArray<Readonly<{ name: string; metric: string; formula: string; lines: ReadonlyArray<Line>; column?: PeriodMetric }>> = [
  { name: "Gross margin", metric: "gross_profit", formula: "gross profit / revenue", lines: [["gross profit", "gross_profit", 1]], column: "gross_margin" },
  { name: "Operating margin", metric: "operating_income", formula: "operating income / revenue", lines: [["operating income", "operating_income", 1]], column: "operating_margin" },
  { name: "FCF margin", metric: "free_cash_flow", formula: "(operating cash flow − capex) / revenue", lines: [["operating cash flow", "operating_cash_flow", 1], ["capex", "capex", -1]] },
];
const scopeOf = (rows: ReadonlyArray<FactRow | undefined>) => [...new Set(rows.flatMap((row) => row?.concept_scopes ?? []))].sort((a, b) => a.localeCompare(b));

function marginOf(year: Period, formula: string, lines: ReadonlyArray<Line>, scope: ReadonlyArray<string>): YearFigure {
  const all: ReadonlyArray<Line> = [...lines, ["revenue", "revenue", 1]];
  const missing = all.filter(([, metric]) => !year.facts.has(metric)).map(([name]) => name);
  if (missing.length > 0) return { ok: false, why: `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file` };
  const rows = all.map(([, metric]) => year.facts.get(metric)!);
  // Lines filed on a narrower scope (continuing operations, #875) compare only with lines on the same one.
  if (scopeOf(rows.slice(0, lines.length)).join() !== scope.join()) return { ok: false, why: `its ${listed(lines.map(([name]) => name))} ${lines.length === 1 ? "is" : "are"} filed on another scope than the newest year's` };
  if (!oneCurrency(rows)) return { ok: false, why: "its lines are not in one currency" };
  const numerator = lines.reduce((sum, [, metric, sign]) => {
    const value = rational(year.facts.get(metric)!.value)!;
    return (sign === 1 ? addRationals(sum, value) : subtractRationals(sum, value))!;
  }, rational("0")!);
  const value = percentOf(numerator, rational(year.facts.get("revenue")!.value)!);
  return value === null ? { ok: false, why: "revenue is not positive" } : { ok: true, value, formula, rows, sources: [] };
}

const fromRoic = (roic: YearRoic): YearFigure => (roic.ok ? { ok: true, value: roic.percent, formula: roic.formula, rows: roic.rows, sources: roic.sources } : { ok: false, why: roic.why });

// The entries the fiscal-year rows and the returns section already hold, by period end. A year computed here
// reads the same facts as theirs, so it is the same figure and keeps their entry; only the years they lack are new.
export type ShownEntries = Readonly<{ annual: SectionStatus<ReadonlyArray<PeriodRow>>; returns: SectionStatus<ReturnsOnCapital> }>;
type Held = ReadonlyMap<IsoDate, string>;

/** Each series over the company's fiscal years (newest first), its range from the years computed. */
export function marginHistory(read: CompanyRead, rows: ReadonlyArray<FactRow>, years: ReadonlyArray<Period>, company: Company, book: Book, shown: ShownEntries): SectionStatus<MarginHistory> {
  if (years.length === 0) return { status: "not_on_file" };
  const annual = shown.annual.status === "ok" ? shown.annual.data : [];
  const returns = shown.returns.status === "ok" && shown.returns.data.returns.kind === "value" ? shown.returns.data.returns : null;
  const figures: ReadonlyArray<readonly [string, ReadonlyArray<YearFigure>, Held]> = [
    ...MARGINS.map(({ name, metric, formula, lines, column }) => {
      // Every year on the newest year's scope, as the reverse DCF's FCF margin history reads it (reverse-dcf-checks.ts fcfMargins).
      // A scoped series' name says so; a year off that scope is not computed, so it never takes a row's figure on another scope.
      const scope = scopeOf(lines.map(([, key]) => years[0]!.facts.get(key)));
      const named = scope.length === 0 ? name : `${figureLabel(metric, scope) ?? name} margin`;
      const held = new Map(column === undefined ? [] : annual.flatMap((row) => (row.values[column] ? [[row.period_end, row.values[column]!] as const] : [])));
      return [named, years.map((year) => marginOf(year, formula, lines, scope)), held] as const;
    }),
    // The returns section's ROIC is the newest year's on the same capital basis (roicHistory).
    ["ROIC", roicHistory(read, rows, years).map(fromRoic), new Map(returns ? [[years[0]!.end, returns.roic]] : [])],
  ];
  return {
    status: "ok",
    data: { first: years.at(-1)!.label, last: years[0]!.label, years: years.length, series: figures.map(([name, perYear, held]) => seriesOf(name, years, perYear, held, company, book)) },
  };
}

function seriesOf(name: string, years: ReadonlyArray<Period>, perYear: ReadonlyArray<YearFigure>, held: Held, company: Company, book: Book): HistorySeries {
  const computed = years.flatMap((year, index) => {
    const figure = perYear[index]!;
    return figure.ok ? [{ year, figure }] : [];
  });
  // A reason naming the year's own balance date reads the same for every year it holds, so those years share one line.
  const gaps = new Map<string, string[]>();
  years.forEach((year, index) => {
    const figure = perYear[index]!;
    if (figure.ok) return;
    const why = figure.why.replaceAll(year.end, "the year's end");
    gaps.set(why, [...(gaps.get(why) ?? []), year.label]);
  });
  const gapList = [...gaps].map(([why, labels]) => ({ years: labels, why }));
  if (computed.length === 0) return { name, kind: "none", gaps: gapList };

  type Point = (typeof computed)[number];
  const ids = new Map<Point, string>();
  const idOf = (point: Point) => {
    const known = ids.get(point);
    if (known !== undefined) return known;
    const { year, figure } = point;
    const id = held.get(year.end) ?? book.derived({ company, label: name, period: year.label, period_end: year.end, value: figure.value, unit: "percent", formula: figure.formula, primary: figure.rows[0] ?? null, operands: figure.rows, sources: figure.sources });
    ids.set(point, id);
    return id;
  };
  const shown = (point: Point): HistoryPoint => ({ id: idOf(point), year: point.year.label });
  // Ties go to the newer year, so the same figures name the same year whatever order they came in.
  const newer = (a: Point, b: Point) => b.year.end.localeCompare(a.year.end);
  const ascending = [...computed].sort((a, b) => compareRationals(a.figure.value, b.figure.value) || newer(a, b));
  const low = shown(ascending[0]!);
  const middle = Math.floor((ascending.length - 1) / 2);
  const median = ascending.length % 2 === 1
    ? { id: idOf(ascending[middle]!), years: [ascending[middle]!.year.label] }
    : meanOfMiddle(name, ascending[middle]!, ascending[middle + 1]!, computed.length, company, book);
  const high = shown([...computed].sort((a, b) => compareRationals(b.figure.value, a.figure.value) || newer(a, b))[0]!);
  return { name, kind: "range", years: computed.length, low, median, high, latest: shown(computed[0]!), gaps: gapList };
}

function meanOfMiddle(name: string, a: Readonly<{ year: Period; figure: Computed }>, b: Readonly<{ year: Period; figure: Computed }>, count: number, company: Company, book: Book) {
  const [older, newer] = a.year.end < b.year.end ? [a, b] : [b, a];
  const operands = [...new Map([...older.figure.rows, ...newer.figure.rows].map((row) => [row.fact_id, row])).values()];
  const id = book.derived({
    company, label: `${name}, median of ${count} fiscal years`, period: `${older.year.label} and ${newer.year.label}`, period_end: newer.year.end,
    value: divideRationals(addRationals(older.figure.value, newer.figure.value)!, TWO)!, unit: "percent",
    formula: `(${name} ${older.year.label} + ${name} ${newer.year.label}) / 2, the middle two of ${count} fiscal years; each year is ${newer.figure.formula}`,
    primary: null, operands, sources: [...new Set([...older.figure.sources, ...newer.figure.sources])],
  });
  return { id, years: [older.year.label, newer.year.label] };
}

/** The section as the writer reads it: one line per series, each year not computed with its reason. */
export function marginHistoryMarkdown(data: MarginHistory, tagged: (id: string) => string | null): string[] {
  const gapText = (series: HistorySeries) => series.gaps.map(({ years, why }) => `${listed(years)} (${why})`).join("; ");
  const lines = data.series.map((series) => {
    const gaps = series.gaps.length > 0 ? `; not computed for ${gapText(series)}` : "";
    if (series.kind === "none") return `- ${series.name}: not computed for any fiscal year: ${gapText(series)}.`;
    if (series.years === 1) return `- ${series.name}: only ${series.latest.year} is computed, ${tagged(series.latest.id)}${gaps}.`;
    const median = series.median.years.length === 1 ? `${tagged(series.median.id)} ${series.median.years[0]}` : `${tagged(series.median.id)} (mean of ${listed(series.median.years)})`;
    return `- ${series.name}, ${series.years} years: low ${tagged(series.low.id)} ${series.low.year}, median ${median}, high ${tagged(series.high.id)} ${series.high.year}; latest ${tagged(series.latest.id)} ${series.latest.year}${gaps}.`;
  });
  return [`### Margin and ROIC history, every fiscal year on file (${data.first} to ${data.last}; ROIC as Returns on capital computes it)`, ...lines];
}

// ---------------------------------------------------------------------------
// Earnings-day reactions

/** An 8-K reporting Item 2.02 results, dated by its EDGAR filing date. */
export type ReleaseRow = Readonly<{ accession: string; filed_on: IsoDate; source_id: string }>;
/** A completed, split-adjusted daily close from one stored range, dated by its exchange session. */
export type BarRow = Readonly<{ range_id: string; fetched_at: string; source_id: string; date: IsoDate; close: string }>;
export type ReactionInputs = Readonly<{
  releases: ReadonlyArray<ReleaseRow>;
  bars: ReadonlyArray<BarRow>;
  // "EPS next Q" captures naming a fiscal quarter, retrieved by the cutoff.
  captures: ReadonlyArray<ConsensusRow>;
}>;

type Declined = Readonly<{ kind: "declined"; text: string }>;
export type CallBasis = "non_gaap_vs_street" | "gaap_vs_street";
export type ReactionCall =
  | Readonly<{ kind: "beat" | "miss" | "in_line"; consensus: string; basis: "non_gaap_vs_street"; reported_eps: string }>
  | Readonly<{ kind: "beat" | "in_line" | "gaap_below_consensus"; consensus: string; basis: "gaap_vs_street"; basis_note: string }>
  | Declined;
export type ReactionRow = Readonly<{
  filed_on: IsoDate;
  quarter: string | null;
  // The move, and when beta to SPY is computed its market-implied and idiosyncratic parts, or why not.
  move: Readonly<{ kind: "value"; id: string; from: IsoDate; to: IsoDate; split: Readonly<{ kind: "value"; implied: string; idiosyncratic: string }> | Declined | null }> | Declined;
  // The quarter's figures, declined as one when its quarter is not on file as a quarter.
  figures: Readonly<{ kind: "value"; eps: string | Declined; revenue_growth: string | Declined }> | Declined;
  // Null when no capture for the quarter predates the release, so nothing is called.
  call: ReactionCall | null;
}>;
export type EarningsReactions = Readonly<{
  rows: ReadonlyArray<ReactionRow>;
  // Releases filed before the stored bars begin, which no move is measured for.
  unmeasured: Readonly<{ count: number; first: IsoDate; last: IsoDate; bars_from: IsoDate | null }> | null;
  // Why no move is split into market and idiosyncratic parts; null when beta to SPY is computed.
  unadjusted: string | null;
}>;

// A fiscal quarter lasts at least 12 weeks, so a release filed within that of a quarter's end reports
// that quarter, never the one before; one filed later than that is left without a quarter.
const REPORT_LAG_DAYS = 84;
const declined = (text: string): Declined => ({ kind: "declined", text });
const daysAfter = (later: IsoDate, earlier: IsoDate) => dayNumber(later) - dayNumber(earlier);

function sessionBefore(date: IsoDate, zone: string): IsoDate {
  let day = shiftDate(date, -1);
  while (!isSessionDate(day, zone)) day = shiftDate(day, -1);
  return day;
}
function sessionAfter(date: IsoDate, zone: string): IsoDate {
  let day = shiftDate(date, 1);
  while (!isSessionDate(day, zone)) day = shiftDate(day, 1);
  return day;
}

type Range = Readonly<{ id: string; fetched_at: string; source_id: string; closes: ReadonlyMap<IsoDate, ExactRational | null> }>;

// One map of closes per stored range, newest fetch first; a session a range holds twice at different closes holds none.
function rangesOf(bars: ReadonlyArray<BarRow>): Range[] {
  const ranges = new Map<string, { id: string; fetched_at: string; source_id: string; closes: Map<IsoDate, ExactRational | null> }>();
  for (const bar of bars) {
    const range = ranges.get(bar.range_id) ?? { id: bar.range_id, fetched_at: bar.fetched_at, source_id: bar.source_id, closes: new Map() };
    const close = rational(bar.close);
    const seen = range.closes.get(bar.date);
    range.closes.set(bar.date, seen === undefined ? close : seen !== null && close !== null && compareRationals(seen, close) === 0 ? seen : null);
    ranges.set(bar.range_id, range);
  }
  return [...ranges.values()].sort((a, b) => b.fetched_at.localeCompare(a.fetched_at) || a.id.localeCompare(b.id));
}

export type ReactionContext = Readonly<{
  quarters: ReadonlyArray<Period>;
  years: ReadonlyArray<Period>;
  zone: string;
  asOf: string;
  splits: CompanyRead["splits"];
  company: Company;
  book: Book;
  // Reported non-GAAP reconciliations by quarter end when on file, so Street consensus compares against non-GAAP EPS first.
  non_gaap?: SectionStatus<NonGaapHistory>;
  // The quarterly rows' revenue growth and the consensus section's captures: the same figure keeps their entry.
  shown: Readonly<{ quarters: SectionStatus<ReadonlyArray<PeriodRow>>; consensus: SectionStatus<ConsensusData> }>;
  // Beta to SPY and SPY's closes (market-structure-section.ts); absent, no move is split.
  market?: ReactionMarket;
}>;

/** Each release's move and its quarter's figures, newest first, and where the stored bars stop. */
export function earningsReactions(inputs: SectionStatus<ReactionInputs> | undefined, context: ReactionContext): SectionStatus<EarningsReactions> {
  if (inputs === undefined || inputs.status !== "ok") return inputs ?? { status: "not_on_file" };
  const { releases, bars, captures } = inputs.data;
  if (releases.length === 0) return { status: "not_on_file" };
  const { quarters, years, zone } = context;
  const ends = [...new Set([...quarters, ...years].map((period) => period.end))].sort((a, b) => b.localeCompare(a));
  const quarterOf = (filed: IsoDate) => ends.find((end) => daysAfter(filed, end) > 0 && daysAfter(filed, end) <= REPORT_LAG_DAYS) ?? null;
  // The first release after a quarter's end is its release; a later Item 2.02 8-K for it is not.
  const seen = new Set<IsoDate>();
  const ordered = [...releases].sort((a, b) => a.filed_on.localeCompare(b.filed_on) || a.accession.localeCompare(b.accession));
  const reports = ordered.flatMap((release) => {
    const end = quarterOf(release.filed_on);
    if (end !== null && seen.has(end)) return [];
    if (end !== null) seen.add(end);
    return [{ release, end }];
  });
  const ranges = rangesOf(bars);
  const barsFrom = bars.length === 0 ? null : bars.map((bar) => bar.date).reduce((a, b) => (a < b ? a : b));
  const lastSession = lastRegularSessionDate(context.asOf, zone);
  const measured = reports.filter(({ release }) => barsFrom !== null && sessionBefore(release.filed_on, zone) >= barsFrom);
  const before = reports.filter((report) => !measured.includes(report));
  return {
    status: "ok",
    data: {
      rows: measured.map(({ release, end }) => reactionRow(release, end, ranges, lastSession, captures, context)).reverse(),
      unmeasured: before.length === 0 ? null : { count: before.length, first: before[0]!.release.filed_on, last: before.at(-1)!.release.filed_on, bars_from: barsFrom },
      unadjusted: context.market === undefined ? `beta to ${BENCHMARK_SYMBOL} is not read` : context.market.kind === "none" ? context.market.text : null,
    },
  };
}

function reactionRow(release: ReleaseRow, end: IsoDate | null, ranges: ReadonlyArray<Range>, lastSession: IsoDate, captures: ReadonlyArray<ConsensusRow>, context: ReactionContext): ReactionRow {
  const { company, book, zone } = context;
  const from = sessionBefore(release.filed_on, zone);
  const to = sessionAfter(release.filed_on, zone);
  const move = ((): ReactionRow["move"] => {
    if (to > lastSession) return declined(`the session after the filing, ${to}, has not closed by the cutoff`);
    const range = ranges.find((candidate) => candidate.closes.get(from) && candidate.closes.get(to));
    if (range === undefined) return declined(`no stored range holds closes for both ${from} and ${to}`);
    const value = multiplyRationals(subtractRationals(divideRationals(range.closes.get(to)!, range.closes.get(from)!)!, rational("1")!)!, HUNDRED)!;
    const period = `close ${from} to close ${to}`;
    return {
      kind: "value", from, to,
      id: book.derived({
        company, label: `Earnings-day move (Item 2.02 8-K filed ${release.filed_on})`, period, value, unit: "percent",
        formula: "close / prior close − 1, from one stored split-adjusted daily range; the closes bracket the filing date, since the release's time of day is not on file",
        primary: null, operands: [], sources: [range.source_id, release.source_id],
      }),
      split: marketSplit(value, from, to, period, release, range.source_id, context),
    };
  })();
  if (end === null) {
    return { filed_on: release.filed_on, quarter: null, move, figures: declined(`no fiscal quarter on file ends in the ${REPORT_LAG_DAYS} days before the filing`), call: null };
  }
  const quarter = context.quarters.find((period) => period.end === end);
  if (quarter === undefined) {
    return { filed_on: release.filed_on, quarter: `the period ended ${end}`, move, figures: declined(`the quarter ended ${end} is not on file as a quarter, only as a fiscal year`), call: null };
  }
  const eps = quarter.facts.get("eps_diluted");
  const prior = context.quarters.find((period) => endsQuartersApart(end, period.end, 4));
  const revenue = quarter.facts.get("revenue")!;
  const priorRevenue = prior?.facts.get("revenue");
  const growth = priorRevenue === undefined || !oneCurrency([revenue, priorRevenue]) ? null : growthPercent(rational(revenue.value)!, rational(priorRevenue.value)!);
  const shownGrowth = context.shown.quarters.status === "ok" ? context.shown.quarters.data.find((row) => row.period_end === end)?.values.revenue_growth_yoy : undefined;
  const revenueGrowth = growth === null
    ? declined(priorRevenue === undefined ? "no quarter ending a year earlier is on file" : "the quarter a year earlier is not comparable")
    : shownGrowth ?? book.derived({
      company, label: `Revenue growth vs ${prior!.label}`, period: quarter.label, period_end: end, value: growth, unit: "percent",
      formula: "(revenue − revenue a year earlier) / revenue a year earlier, matched by period end", primary: revenue, operands: [revenue, priorRevenue!],
    });
  return {
    filed_on: release.filed_on,
    quarter: `${quarter.label} (ended ${end})`,
    move,
    figures: { kind: "value", eps: eps === undefined ? declined("not on file") : book.fact(eps, company), revenue_growth: revenueGrowth },
    call: callOf(release, quarter, revenue, eps, captures, context),
  };
}

// The move's part beta to SPY explains and the rest, on SPY's closes for the same two sessions.
function marketSplit(movePercent: ExactRational, from: IsoDate, to: IsoDate, period: string, release: ReleaseRow, sourceId: string, context: ReactionContext): NonNullable<Extract<ReactionRow["move"], { kind: "value" }>["split"]> | null {
  const market = context.market;
  if (market === undefined || market.kind === "none") return null;
  const start = market.closes.get(from);
  const end = market.closes.get(to);
  if (start === undefined || end === undefined) return declined(`${BENCHMARK_SYMBOL} has no stored close for ${start === undefined ? from : to}, so no market adjustment was possible`);
  const split = computeIdiosyncraticMove({ targetReturn: Number(decimalText(movePercent)) / 100, benchmarkReturn: end / start - 1, beta: market.beta });
  if (!split.ok) return declined(`no market adjustment was possible: ${split.detail}`);
  // ponytail: today's beta splits every past reaction; a beta to each release's date is the upgrade if old ones mislead.
  const part = (label: string, fraction: number, formula: string) => context.book.derived({
    company: context.company, label: `${label} (Item 2.02 8-K filed ${release.filed_on})`, period, value: rational((fraction * 100).toFixed(10))!, unit: "percent",
    formula, primary: null, operands: [], sources: [...new Set([sourceId, market.target_source_id, market.source_id, release.source_id])],
  });
  return {
    kind: "value",
    implied: part("Market-implied earnings-day move", split.market_implied_move, `beta to ${BENCHMARK_SYMBOL} ${market.beta.toFixed(2)} (${market.window}) × ${BENCHMARK_SYMBOL}'s close-to-close return over the same sessions`),
    idiosyncratic: part("Idiosyncratic earnings-day move", split.idiosyncratic_move, "earnings-day move − market-implied move"),
  };
}

const GAAP_VS_STREET_NOTE = "GAAP EPS vs Street consensus; basis may differ from non-GAAP";

// A beat or a miss against the latest "EPS next Q" capture for the quarter made before the release.
// Compares reported non-GAAP diluted EPS when reconciled for the quarter; otherwise compares GAAP
// diluted EPS and labels the basis explicitly rather than calling GAAP < Street a miss.
// A capture names its quarter only by label (consensus-fiscal-period.ts reads it from the reported
// periods' labels), so the quarter found by end date is matched to it by that label.
function callOf(release: ReleaseRow, quarter: Period, revenue: FactRow, eps: FactRow | undefined, captures: ReadonlyArray<ConsensusRow>, context: ReactionContext): ReactionRow["call"] {
  if (revenue.fiscal_year === null || revenue.fiscal_period === null) return null;
  const label = `FY${revenue.fiscal_year} ${revenue.fiscal_period}`;
  const capture = captures
    .filter((row) => row.field_key === "eps_next_q" && row.fiscal_period === label && row.captured_on < release.filed_on && consensusValue(row) !== null)
    .sort((a, b) => b.captured_on.localeCompare(a.captured_on) || a.source_id.localeCompare(b.source_id) || a.capture_id.localeCompare(b.capture_id))[0];
  if (capture === undefined) return null;

  const splits = context.splits;
  const consensus = consensusValue(capture)!;
  const printed = capture.raw_value.replace(/[%,$\s]/gu, "").split(".")[1]?.length ?? 0;
  const consensusId = () => {
    const shown = context.shown.consensus.status === "ok" ? context.shown.consensus.data.ids[capture.capture_id] : undefined;
    return shown ?? context.book.derived({
      company: context.company, label: `Analyst consensus: ${capture.raw_label} (${capture.fiscal_period})`, period: `captured ${capture.captured_on}`,
      value: consensus, unit: "per_share", formula: "attributed consensus as captured (eps_next_q); Finviz does not state its EPS basis; never a model input",
      primary: null, operands: [], sources: [capture.source_id],
    });
  };

  // Prefer reported non-GAAP diluted EPS for the same quarter end when reconciled, by the release the move
  // answered: a later 8-K/A reconciles figures the market had not seen, so that quarter keeps to GAAP.
  const nonGaapQuarter: NonGaapQuarter | undefined = context.non_gaap?.status === "ok"
    ? context.non_gaap.data.quarters.find((row) => row.quarter_end === quarter.end && row.filed_on <= release.filed_on && row.reconciled && row.eps !== null)
    : undefined;
  if (nonGaapQuarter?.eps != null) {
    const nonGaapVal = rational(String(nonGaapQuarter.eps.non_gaap));
    if (nonGaapVal !== null) {
      const filedOn = nonGaapQuarter.filed_on;
      if (splits?.status !== "ok" || !splitHistoryCovers(splits.checked_at, filedOn, context.zone)) return declined(`the split history is not verified through ${filedOn}`);
      if (splits.splits.some((split) => split.execution_date >= capture.captured_on && split.execution_date <= filedOn)) return declined(`a stock split executed from ${capture.captured_on} to ${filedOn}`);
      const reportingCurrency = (eps?.currency ?? revenue.currency ?? "").trim().toUpperCase();
      if (reportingCurrency !== "USD") return declined("diluted EPS is not in dollars, the consensus's unit");
      const reported = rationalFromDecimal(roundRational(nonGaapVal, printed))!;
      const order = compareRationals(reported, consensus);
      const reportedEpsId = context.book.derived({
        company: context.company,
        label: "Non-GAAP diluted EPS",
        period: quarter.label,
        period_end: quarter.end,
        value: nonGaapVal,
        unit: "per_share",
        currency: "USD",
        formula: `non-GAAP diluted EPS as reported in earnings release filed ${filedOn}`,
        primary: null,
        operands: [],
        sources: [nonGaapQuarter.source_id],
      });
      return { kind: order > 0 ? "beat" : order < 0 ? "miss" : "in_line", consensus: consensusId(), basis: "non_gaap_vs_street", reported_eps: reportedEpsId };
    }
  }

  if (eps === undefined) return declined("diluted EPS is not on file");
  // The release reported the quarter's figure as first filed; a later filing restating it to another is not what the move answered (#941).
  if (eps.first_reported !== undefined) {
    const first = eps.first_reported === null ? null : rational(eps.first_reported);
    if (first === null) return declined("the diluted EPS first reported is not on file");
    if (compareRationals(first, rational(eps.value)!) !== 0) return declined("the diluted EPS on file restates the figure first reported");
  }
  // Each figure is on its own date's share count, so a split between the capture and the EPS filing makes them incomparable.
  if (eps.adjustment_basis != null && eps.adjustment_basis !== "as_filed") return declined("diluted EPS is not on its as-filed share basis");
  const filedOn = eps.as_filed_on ?? eps.reported_at?.slice(0, 10) ?? null;
  if (filedOn === null) return declined("the diluted EPS filing date is not on file");
  if (splits?.status !== "ok" || !splitHistoryCovers(splits.checked_at, filedOn, context.zone)) return declined(`the split history is not verified through ${filedOn}`);
  if (splits.splits.some((split) => split.execution_date >= capture.captured_on && split.execution_date <= filedOn)) return declined(`a stock split executed from ${capture.captured_on} to ${filedOn}`);
  if ((eps.currency ?? "").trim().toUpperCase() !== "USD") return declined("diluted EPS is not in dollars, the consensus's unit");
  // The reported figure at the capture's printed precision: equal there is in line.
  const reported = rationalFromDecimal(roundRational(rational(eps.value)!, printed))!;
  const order = compareRationals(reported, consensus);
  return {
    kind: order > 0 ? "beat" : order < 0 ? "gaap_below_consensus" : "in_line",
    consensus: consensusId(),
    basis: "gaap_vs_street",
    basis_note: GAAP_VS_STREET_NOTE,
  };
}

/** The section as the writer reads it: one line per release, newest first, then where the bars stop. */
export function earningsReactionsMarkdown(data: EarningsReactions, tagged: (id: string) => string | null): string[] {
  const part = (figure: string | Declined, name: string) => (typeof figure === "string" ? `${name} ${tagged(figure)}` : `${name}: ${figure.text}`);
  const formatCall = (call: ReactionRow["call"]): string => {
    if (call === null) return "";
    if (call.kind === "declined") return `; no beat or miss: ${call.text}`;
    if (call.basis === "non_gaap_vs_street") {
      return `; ${call.kind.replace("_", " ")} vs consensus ${tagged(call.consensus)} (non-GAAP diluted EPS ${tagged(call.reported_eps)})`;
    }
    const verdict = call.kind === "gaap_below_consensus" ? "GAAP EPS below consensus" : `${call.kind.replace("_", " ")} vs consensus`;
    return `; ${verdict} ${tagged(call.consensus)} (${call.basis_note})`;
  };
  const lines = data.rows.map((row) => {
    const split = row.move.kind !== "value" || row.move.split === null ? ""
      : row.move.split.kind === "value" ? `, market-implied ${tagged(row.move.split.implied)}, idiosyncratic ${tagged(row.move.split.idiosyncratic)}` : `, ${row.move.split.text}`;
    const move = row.move.kind === "value" ? `move ${tagged(row.move.id)} (close ${row.move.from} to close ${row.move.to})${split}` : `move not measured: ${row.move.text}`;
    const figures = row.figures.kind === "value" ? `${part(row.figures.eps, "diluted EPS")}; ${part(row.figures.revenue_growth, "revenue growth")}` : row.figures.text;
    return `- 8-K filed ${row.filed_on}${row.quarter ? `, ${row.quarter}` : ""}: ${move}; ${figures}${formatCall(row.call)}.`;
  });
  const stop = data.unmeasured;
  const stopLine = stop === null
    ? []
    : [`- Not measured: ${stop.count} ${stop.bars_from === null ? "" : "earlier "}release${stop.count === 1 ? "" : "s"} filed ${stop.first === stop.last ? stop.first : `${stop.first} to ${stop.last}`}, ${stop.bars_from === null ? "since no daily bars are stored" : `since stored daily bars start ${stop.bars_from}`}; this Polygon key serves at most the last two years.`];
  const called = data.rows.some((row) => row.call !== null && row.call.kind !== "declined");
  return [
    "### Earnings-day reactions (8-K Item 2.02 releases, newest first; each move runs from the close before the filing date to the close of the first session after it, as the release's time of day is not on file; a beat or miss only against a consensus captured before the release)",
    ...(called ? ["- Consensus is Finviz's \"EPS next Q\" (basis unstated, typically adjusted); compared against reported non-GAAP diluted EPS where reconciled, else GAAP diluted EPS with basis noted."] : []),
    ...lines,
    ...stopLine,
    ...(data.unadjusted !== null && data.rows.some((row) => row.move.kind === "value") ? [`- No move is split into market-implied and idiosyncratic parts: ${data.unadjusted}.`] : []),
  ];
}
