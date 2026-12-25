// The dossier's market structure section: liquidity, realized volatility, the
// 52-week range and beta to SPY, computed by market-structure.ts over one stored
// split-adjusted daily range per listing (dossier-loaders.ts loadMarketBars), so
// a split inside the window is no return. Each figure is a derived entry on the
// bars' source, dated by their last session; each figure the bars cannot carry
// is its own sentence, never a zero. The earnings-day reactions (lookback.ts)
// read the same beta and SPY's closes to split a reaction into its market and
// idiosyncratic parts.

import {
  computeBenchmarkBeta,
  computeLiquidity,
  computeRealizedVolatility,
  type BenchmarkBetaResult,
  type DailySeries,
  type Declined,
  type LiquidityResult,
  type RealizedVolatilityResult,
} from "../../market/src/market-structure.ts";
import { rational, type Book, type Company, type DossierUnit, type SectionStatus } from "./dossier.ts";

type IsoDate = string;

export const BENCHMARK_SYMBOL = "SPY";

/** One stored split-adjusted daily range's completed bars by the cutoff, each dated by its exchange session. */
export type StoredDailyBars = Readonly<{
  source_id: string;
  timezone: string;
  currency: string;
  bars: ReadonlyArray<Readonly<{ ts: string; date: IsoDate; high: string; low: string; close: string; volume: string }>>;
}>;

export type BenchmarkNotOnFile = Declined<"benchmark_not_on_file">;
export type MarketBarsRead = Readonly<{ target: StoredDailyBars; benchmark: StoredDailyBars | BenchmarkNotOnFile }>;

export type MarketStructure = Readonly<{
  read: MarketBarsRead;
  liquidity: LiquidityResult;
  volatility: RealizedVolatilityResult;
  beta: BenchmarkBetaResult | BenchmarkNotOnFile;
}>;

const series = (stored: StoredDailyBars): DailySeries => ({
  timeZone: stored.timezone,
  currency: stored.currency,
  bars: stored.bars.map((bar) => ({ ts: bar.ts, high: Number(bar.high), low: Number(bar.low), close: Number(bar.close), volume: Number(bar.volume) })),
});

/** market-structure.ts over the bars read; no entries yet, so the earnings reactions can read its beta first. */
export function marketStructure(read: SectionStatus<MarketBarsRead> | undefined): SectionStatus<MarketStructure> {
  if (read === undefined || read.status !== "ok") return read ?? { status: "not_on_file" };
  const target = series(read.data.target);
  const { benchmark } = read.data;
  return {
    status: "ok",
    data: {
      read: read.data,
      liquidity: computeLiquidity(target),
      volatility: computeRealizedVolatility(target),
      beta: "ok" in benchmark ? benchmark : computeBenchmarkBeta(target, series(benchmark)),
    },
  };
}

const declinedText = (decline: Declined<string>) => `not computed (${decline.reason.replaceAll("_", " ")}): ${decline.detail}`;

/** What the earnings reactions adjust a move with: today's beta and SPY's closes by session, or why no move can be adjusted. */
export type ReactionMarket =
  // target_source_id: the listing's bars beta was fitted on; source_id: SPY's bars.
  | Readonly<{ kind: "beta"; beta: number; window: string; closes: ReadonlyMap<IsoDate, number>; target_source_id: string; source_id: string }>
  | Readonly<{ kind: "none"; text: string }>;

export function reactionMarket(structure: SectionStatus<MarketStructure>): ReactionMarket {
  if (structure.status !== "ok") return { kind: "none", text: `beta to ${BENCHMARK_SYMBOL} is not computed: no daily bars of this listing are read` };
  const { beta, read } = structure.data;
  if (!beta.ok) return { kind: "none", text: `beta to ${BENCHMARK_SYMBOL} is ${declinedText(beta)}` };
  // A computed beta read the benchmark's bars.
  const benchmark = read.benchmark as StoredDailyBars;
  return {
    kind: "beta",
    beta: beta.beta,
    window: `${beta.return_pairs} daily return pairs, ${beta.window_start_date} to ${beta.window_end_date}`,
    closes: new Map(benchmark.bars.map((bar) => [bar.date, Number(bar.close)])),
    target_source_id: read.target.source_id,
    source_id: benchmark.source_id,
  };
}

// A figure the section shows: an entry id, or why it is not computed.
export type Figure = Readonly<{ kind: "value"; id: string }> | Readonly<{ kind: "declined"; text: string }>;
export type MarketStructureSection = Readonly<{
  as_of_date: IsoDate | null;
  liquidity: Readonly<{ adv_20d: Figure; adv_60d: Figure; days_to_exit: Figure }>;
  volatility: Readonly<{ vol_20d: Figure; vol_60d: Figure; vol_252d: Figure }>;
  range_52w: Readonly<{ high: Figure; low: Figure; drawdown: Figure }>;
  beta: Readonly<{ window: string | null; beta: Figure; correlation: Figure; r_squared: Figure; excess_return: Figure }>;
}>;

// ponytail: market-structure.ts computes in floating point; ten places is far below any figure shown.
const exact = (value: number) => rational(value.toFixed(10))!;

/** The section's entries, issued after every other section's so no id they hold moves. */
export function marketStructureSection(structure: SectionStatus<MarketStructure>, company: Company, book: Book): SectionStatus<MarketStructureSection> {
  if (structure.status !== "ok") return structure;
  const { read, liquidity, volatility, beta } = structure.data;
  const { target } = read;
  const asOf = liquidity.ok ? liquidity.as_of_date : volatility.ok ? volatility.as_of_date : target.bars.map((bar) => bar.date).reduce<IsoDate | null>((a, b) => (a === null || b > a ? b : a), null);
  const entry = (input: { label: string; period: string; end: IsoDate | null; value: number; unit: DossierUnit; formula: string; sources: ReadonlyArray<string> }): Figure => ({
    kind: "value",
    id: book.derived({
      company, label: input.label, period: input.period, ...(input.end ? { period_end: input.end } : {}),
      value: exact(input.value), unit: input.unit, currency: target.currency, formula: input.formula, primary: null, operands: [], sources: input.sources,
    }),
  });
  const sources = [target.source_id];
  const metric = <R extends string>(result: Readonly<{ ok: true; value: number }> | Declined<R>, figure: (value: number) => Figure): Figure =>
    result.ok ? figure(result.value) : { kind: "declined", text: declinedText(result) };
  const all = (decline: Declined<string>) => ({ kind: "declined", text: declinedText(decline) }) as const;

  const liquidityFigures = liquidity.ok
    ? {
      // Traded value in the listing's own currency (the entry's currency), not dollars.
      adv_20d: entry({ label: "20-day average daily traded value", period: `20 sessions to ${liquidity.as_of_date}`, end: liquidity.as_of_date, value: liquidity.adv_20d, unit: "currency", formula: "mean of close × volume over the last 20 sessions of split-adjusted daily bars", sources }),
      adv_60d: metric(liquidity.adv_60d, (value) => entry({ label: "60-day average daily traded value", period: `60 sessions to ${liquidity.as_of_date}`, end: liquidity.as_of_date, value, unit: "currency", formula: "mean of close × volume over the last 60 sessions of split-adjusted daily bars", sources })),
      days_to_exit: metric(liquidity.days_to_exit_50m_at_10pct, (value) => entry({ label: "Sessions to exit $50M trading 10% of 20-day ADV", period: `20-day ADV to ${liquidity.as_of_date}`, end: liquidity.as_of_date, value, unit: "number", formula: "$50,000,000 / (20-day average daily traded value in USD × 10%)", sources })),
    }
    : { adv_20d: all(liquidity), adv_60d: all(liquidity), days_to_exit: all(liquidity) };

  const vol = (days: number, end: IsoDate) => (value: number) => entry({
    label: `${days}-day realized volatility (annualized)`, period: `${days} daily returns to ${end}`, end, value: value * 100, unit: "percent",
    formula: "sample standard deviation of daily close-to-close returns of split-adjusted bars × √252", sources,
  });
  const volatilityFigures = volatility.ok
    ? { vol_20d: vol(20, volatility.as_of_date)(volatility.vol_20d), vol_60d: metric(volatility.vol_60d, vol(60, volatility.as_of_date)), vol_252d: metric(volatility.vol_252d, vol(252, volatility.as_of_date)) }
    : { vol_20d: all(volatility), vol_60d: all(volatility), vol_252d: all(volatility) };

  const range = volatility.ok ? volatility.range_52w : volatility;
  const rangePeriod = `252 sessions to ${asOf}`;
  const rangeFigures = range.ok
    ? {
      high: entry({ label: "52-week high", period: rangePeriod, end: asOf, value: range.high_52w, unit: "per_share", formula: "highest intraday high of the last 252 split-adjusted daily bars", sources }),
      low: entry({ label: "52-week low", period: rangePeriod, end: asOf, value: range.low_52w, unit: "per_share", formula: "lowest intraday low of the last 252 split-adjusted daily bars", sources }),
      drawdown: entry({ label: "Last close vs 52-week high", period: rangePeriod, end: asOf, value: range.drawdown_from_52w_high * 100, unit: "percent", formula: "last close / 52-week high − 1", sources }),
    }
    : { high: all(range), low: all(range), drawdown: all(range) };

  const betaFigures = beta.ok
    ? (() => {
      const window = `${beta.return_pairs} daily return pairs, ${beta.window_start_date} to ${beta.window_end_date}`;
      const both = [target.source_id, (read.benchmark as StoredDailyBars).source_id];
      const of = (label: string, value: number, unit: DossierUnit, formula: string) => entry({ label, period: window, end: beta.window_end_date, value, unit, formula, sources: both });
      return {
        window,
        beta: of(`Beta to ${BENCHMARK_SYMBOL}`, beta.beta, "number", `OLS slope of daily split-adjusted returns on ${BENCHMARK_SYMBOL}'s, over sessions both traded`),
        correlation: of(`Correlation with ${BENCHMARK_SYMBOL}`, beta.correlation, "number", `correlation of daily split-adjusted returns with ${BENCHMARK_SYMBOL}'s, over sessions both traded`),
        r_squared: of(`R² against ${BENCHMARK_SYMBOL}`, beta.r_squared, "number", "correlation squared: the share of daily return variance beta explains"),
        excess_return: of(`Beta-adjusted return vs ${BENCHMARK_SYMBOL}`, beta.beta_adjusted_excess_return * 100, "percent", `return over the window − beta × ${BENCHMARK_SYMBOL}'s return over the window`),
      };
    })()
    : { window: null, beta: all(beta), correlation: all(beta), r_squared: all(beta), excess_return: all(beta) };

  return { status: "ok", data: { as_of_date: asOf, liquidity: liquidityFigures, volatility: volatilityFigures, range_52w: rangeFigures, beta: betaFigures } };
}

/** The section as the writer reads it: one line per measure, each figure tagged or its reason given. */
export function marketStructureMarkdown(data: MarketStructureSection, tagged: (id: string) => string | null): string[] {
  const shown = (name: string, figure: Figure) => (figure.kind === "value" ? `${name} ${tagged(figure.id)}` : `${name} ${figure.text}`);
  const { liquidity, volatility, range_52w: range, beta } = data;
  const sameDecline = (...figures: Figure[]) => figures.every((figure) => figure.kind === "declined" && figure.text === (figures[0] as Extract<Figure, { kind: "declined" }>).text);
  const line = (title: string, parts: ReadonlyArray<readonly [string, Figure]>) =>
    sameDecline(...parts.map(([, figure]) => figure))
      ? `- ${title}: ${(parts[0]![1] as Extract<Figure, { kind: "declined" }>).text}.`
      : `- ${title}: ${parts.map(([name, figure]) => shown(name, figure)).join("; ")}.`;
  return [
    `### Market structure (split-adjusted daily bars${data.as_of_date ? ` to ${data.as_of_date}` : ""}; beta against ${BENCHMARK_SYMBOL})`,
    line("Liquidity", [["20-day ADV", liquidity.adv_20d], ["60-day ADV", liquidity.adv_60d], ["sessions to exit $50M at 10% of 20-day ADV", liquidity.days_to_exit]]),
    line("Realized volatility, annualized", [["20-day", volatility.vol_20d], ["60-day", volatility.vol_60d], ["252-day", volatility.vol_252d]]),
    line("52-week range", [["high", range.high], ["low", range.low], ["last close vs high", range.drawdown]]),
    line(`Beta to ${BENCHMARK_SYMBOL}${beta.window ? ` (${beta.window})` : ""}`, [["beta", beta.beta], ["correlation", beta.correlation], ["R²", beta.r_squared], ["beta-adjusted return", beta.excess_return]]),
  ];
}
