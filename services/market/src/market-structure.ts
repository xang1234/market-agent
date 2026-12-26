// Market-structure analytics over a listing's daily bars: liquidity, realized
// volatility, beta to a benchmark, and a catalyst move split into its market
// and idiosyncratic parts. Pure and deterministic: bars are keyed by their
// exchange-local session date (never the UTC date) and read in session order,
// whatever order they arrive in. A metric the bars cannot support is declined
// with a named reason, never reported as zero.

import type { NormalizedBar } from "./bar.ts";
import { dailyBarSessionDate } from "./ytd-window.ts";

export type DailyBar = Pick<NormalizedBar, "ts" | "high" | "low" | "close" | "volume">;
// `currency` is the listing's trading currency, the unit of its closes and so of its ADV.
export type DailySeries = Readonly<{ timeZone: string; currency: string; bars: ReadonlyArray<DailyBar> }>;

export type Declined<Reason extends string> = Readonly<{ ok: false; reason: Reason; detail: string }>;
export type Metric<Reason extends string> = Readonly<{ ok: true; value: number }> | Declined<Reason>;

type SeriesReason = "invalid_price" | "duplicate_session";

export type LiquidityResult =
  | Readonly<{
      ok: true;
      as_of_date: string;
      // ADV is in `currency`, the listing's own; days to exit a dollar position needs USD.
      currency: string;
      adv_20d: number;
      adv_60d: Metric<"insufficient_bars" | "zero_or_missing_volume">;
      avg_share_volume_20d: number;
      days_to_exit_50m_at_10pct: Metric<"non_usd_listing">;
    }>
  | Declined<SeriesReason | "insufficient_bars" | "zero_or_missing_volume">;

export type Range52Week = Readonly<{
  ok: true;
  high_52w: number;
  low_52w: number;
  drawdown_from_52w_high: number;
}>;

export type RealizedVolatilityResult =
  | Readonly<{
      ok: true;
      as_of_date: string;
      vol_20d: number;
      vol_60d: Metric<"insufficient_bars">;
      vol_252d: Metric<"insufficient_bars">;
      range_52w: Range52Week | Declined<"insufficient_bars">;
    }>
  | Declined<SeriesReason | "insufficient_bars">;

export type BenchmarkBetaResult =
  | Readonly<{
      ok: true;
      window_start_date: string;
      window_end_date: string;
      return_pairs: number;
      beta: number;
      correlation: number;
      r_squared: number;
      target_cumulative_return: number;
      benchmark_cumulative_return: number;
      beta_adjusted_excess_return: number;
    }>
  | Declined<SeriesReason | "invalid_window" | "insufficient_overlapping_returns" | "zero_benchmark_variance" | "zero_target_variance">;

export type IdiosyncraticMoveResult =
  | Readonly<{ ok: true; raw_move: number; market_implied_move: number; idiosyncratic_move: number }>
  | Declined<"invalid_input">;

export type MarketStructureInput = Readonly<{
  target: DailySeries;
  benchmark?: DailySeries & Readonly<{ symbol: string }>;
  betaWindowDays?: number;
  catalyst?: Readonly<{ eventDate: string; targetReturn: number; benchmarkReturn: number }>;
}>;

export type MarketStructureSummary = Readonly<{
  liquidity: LiquidityResult;
  volatility: RealizedVolatilityResult;
  benchmark: Readonly<{ symbol: string; beta: BenchmarkBetaResult }> | null;
  catalyst: Readonly<{
    event_date: string;
    move: IdiosyncraticMoveResult | Declined<"beta_unavailable">;
  }> | null;
}>;

const TRADING_DAYS_PER_YEAR = 252;
const POD_POSITION_USD = 50_000_000;
const POD_PARTICIPATION = 0.1;
const MIN_BETA_RETURN_PAIRS = 30;

type SessionBar = DailyBar & { date: string };

const declined = <Reason extends string>(reason: Reason, detail: string): Declined<Reason> => ({ ok: false, reason, detail });

function sessionBars(series: DailySeries): { ok: true; bars: SessionBar[] } | Declined<SeriesReason> {
  const bars = series.bars.map((bar) => ({ ...bar, date: dailyBarSessionDate(bar.ts, series.timeZone) }));
  // Sorted first, so the bar named is the earliest bad session whatever order the bars arrived in.
  bars.sort((a, b) => a.date.localeCompare(b.date));
  const invalid = bars.find((bar) =>
    ![bar.close, bar.high, bar.low].every((price) => Number.isFinite(price) && price > 0) || !(bar.high >= bar.close && bar.close >= bar.low));
  if (invalid !== undefined) return declined("invalid_price", `the ${invalid.date} bar has no positive close, high and low with high ≥ close ≥ low`);
  const repeat = bars.find((bar, n) => n > 0 && bar.date === bars[n - 1]!.date);
  if (repeat !== undefined) return declined("duplicate_session", `two bars fall on the ${repeat.date} session`);
  return { ok: true, bars };
}

const mean = (values: ReadonlyArray<number>) => values.reduce((sum, value) => sum + value, 0) / values.length;

function simpleReturns(bars: ReadonlyArray<SessionBar>): number[] {
  return bars.slice(1).map((bar, n) => bar.close / bars[n]!.close - 1);
}

// Sessions needed to exit `positionUsd` trading `participation` of an average
// day's dollar volume; null when the volume or participation cannot carry it.
export function daysToExit(positionUsd: number, advUsd: number, participation = POD_PARTICIPATION): number | null {
  if (!(Number.isFinite(positionUsd) && positionUsd >= 0) || !(Number.isFinite(advUsd) && advUsd > 0) || !(participation > 0 && participation <= 1)) return null;
  return positionUsd / (advUsd * participation);
}

// Average daily traded value (mean of close x volume, in the listing's
// currency) over the last 20 and 60 sessions, average share volume over 20, and
// days to exit a $50M position at 10% of 20-day ADV, declined off a USD listing
// since no FX rate is on file. A session without volume in the last 20 declines
// it all; one in the 60-session window declines only the 60-day ADV.
export function computeLiquidity(series: DailySeries): LiquidityResult {
  const prepared = sessionBars(series);
  if (!prepared.ok) return prepared;
  const { bars } = prepared;
  if (bars.length < 20) return declined("insufficient_bars", `20-day ADV needs 20 sessions; got ${bars.length}`);
  const noVolume = (window: ReadonlyArray<SessionBar>) => window.find((bar) => !(Number.isFinite(bar.volume) && bar.volume > 0));
  const last20 = bars.slice(-20);
  const silent = noVolume(last20);
  if (silent !== undefined) return declined("zero_or_missing_volume", `the ${silent.date} session has no volume`);

  const adv = (window: ReadonlyArray<SessionBar>) => mean(window.map((bar) => bar.close * bar.volume));
  const adv20 = adv(last20);
  const last60 = bars.slice(-60);
  const silent60 = noVolume(last60);
  const adv60: Metric<"insufficient_bars" | "zero_or_missing_volume"> =
    bars.length < 60 ? declined("insufficient_bars", `60-day ADV needs 60 sessions; got ${bars.length}`)
    : silent60 !== undefined ? declined("zero_or_missing_volume", `the ${silent60.date} session has no volume`)
    : { ok: true, value: adv(last60) };
  return {
    ok: true,
    as_of_date: bars.at(-1)!.date,
    currency: series.currency,
    adv_20d: adv20,
    adv_60d: adv60,
    avg_share_volume_20d: mean(last20.map((bar) => bar.volume)),
    days_to_exit_50m_at_10pct: series.currency === "USD"
      ? { ok: true, value: daysToExit(POD_POSITION_USD, adv20)! }
      : declined("non_usd_listing", `the listing trades in ${series.currency} and no ${series.currency}/USD rate is on file, so a $50M position cannot be sized against its ADV`),
  };
}

// Annualized realized volatility of simple close-to-close returns
// r = close_t / close_(t-1) - 1: their sample standard deviation (divided by
// N - 1) times sqrt(252).
function annualizedVolatility(returns: ReadonlyArray<number>): number {
  const average = mean(returns);
  const variance = returns.reduce((sum, r) => sum + (r - average) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance * TRADING_DAYS_PER_YEAR);
}

// N sessions of returns take N + 1 bars.
function trailingVolatility(returns: ReadonlyArray<number>, sessions: number): Metric<"insufficient_bars"> {
  if (returns.length < sessions) {
    return declined("insufficient_bars", `${sessions}-day volatility needs ${sessions + 1} sessions; got ${returns.length + 1}`);
  }
  return { ok: true, value: annualizedVolatility(returns.slice(-sessions)) };
}

function range52Week(bars: ReadonlyArray<SessionBar>): Range52Week | Declined<"insufficient_bars"> {
  if (bars.length < TRADING_DAYS_PER_YEAR) {
    return declined("insufficient_bars", `a 52-week range needs ${TRADING_DAYS_PER_YEAR} sessions; got ${bars.length}`);
  }
  const year = bars.slice(-TRADING_DAYS_PER_YEAR);
  const high = Math.max(...year.map((bar) => bar.high));
  const low = Math.min(...year.map((bar) => bar.low));
  return { ok: true, high_52w: high, low_52w: low, drawdown_from_52w_high: year.at(-1)!.close / high - 1 };
}

// 20-, 60- and 252-day realized volatility (see annualizedVolatility), and the
// last 252 sessions' intraday high and low with the latest close's drawdown
// from that high.
export function computeRealizedVolatility(series: DailySeries): RealizedVolatilityResult {
  const prepared = sessionBars(series);
  if (!prepared.ok) return prepared;
  const { bars } = prepared;
  if (bars.length < 21) return declined("insufficient_bars", `20-day volatility needs 21 sessions; got ${bars.length}`);
  const returns = simpleReturns(bars);
  return {
    ok: true,
    as_of_date: bars.at(-1)!.date,
    vol_20d: annualizedVolatility(returns.slice(-20)),
    vol_60d: trailingVolatility(returns, 60),
    vol_252d: trailingVolatility(returns, TRADING_DAYS_PER_YEAR),
    range_52w: range52Week(bars),
  };
}

// OLS beta of the target's simple returns on the benchmark's over the last
// `windowDays` return pairs. Only sessions both series traded count, and each
// return runs between consecutive shared sessions, so a session one series
// skipped spans the same days in both.
export function computeBenchmarkBeta(
  target: DailySeries,
  benchmark: DailySeries,
  windowDays = TRADING_DAYS_PER_YEAR,
): BenchmarkBetaResult {
  if (!Number.isInteger(windowDays) || windowDays < MIN_BETA_RETURN_PAIRS) {
    return declined("invalid_window", `windowDays must be a whole number of at least ${MIN_BETA_RETURN_PAIRS}; got ${windowDays}`);
  }
  const targetBars = sessionBars(target);
  if (!targetBars.ok) return targetBars;
  const benchmarkBars = sessionBars(benchmark);
  if (!benchmarkBars.ok) return benchmarkBars;

  const benchmarkByDate = new Map(benchmarkBars.bars.map((bar) => [bar.date, bar]));
  const shared = targetBars.bars.filter((bar) => benchmarkByDate.has(bar.date)).slice(-(windowDays + 1));
  const pairs = Math.max(0, shared.length - 1);
  if (pairs < MIN_BETA_RETURN_PAIRS) {
    return declined("insufficient_overlapping_returns", `beta needs ${MIN_BETA_RETURN_PAIRS} return pairs on shared sessions; got ${pairs}`);
  }
  const benchmarkShared = shared.map((bar) => benchmarkByDate.get(bar.date)!);
  const rt = simpleReturns(shared);
  const rb = simpleReturns(benchmarkShared);
  const meanT = mean(rt);
  const meanB = mean(rb);
  let sbb = 0;
  let stt = 0;
  let stb = 0;
  for (const [n, t] of rt.entries()) {
    const dt = t - meanT;
    const db = rb[n]! - meanB;
    sbb += db * db;
    stt += dt * dt;
    stb += dt * db;
  }
  if (!(sbb > 0)) return declined("zero_benchmark_variance", "the benchmark's returns do not vary over the window");
  // A flat target (a halted listing) has no correlation to report.
  if (!(stt > 0)) return declined("zero_target_variance", "the target's returns do not vary over the window");

  const beta = stb / sbb;
  // Rounding can carry a perfect fit just past 1.
  const correlation = Math.min(1, Math.max(-1, stb / Math.sqrt(stt * sbb)));
  const targetCumulative = shared.at(-1)!.close / shared[0]!.close - 1;
  const benchmarkCumulative = benchmarkShared.at(-1)!.close / benchmarkShared[0]!.close - 1;
  return {
    ok: true,
    window_start_date: shared[0]!.date,
    window_end_date: shared.at(-1)!.date,
    return_pairs: pairs,
    beta,
    correlation,
    r_squared: correlation * correlation,
    target_cumulative_return: targetCumulative,
    benchmark_cumulative_return: benchmarkCumulative,
    beta_adjusted_excess_return: targetCumulative - beta * benchmarkCumulative,
  };
}

// A move split into the part beta to the benchmark explains and the rest.
export function computeIdiosyncraticMove(
  input: Readonly<{ targetReturn: number; benchmarkReturn: number; beta: number }>,
): IdiosyncraticMoveResult {
  const { targetReturn, benchmarkReturn, beta } = input;
  if (![targetReturn, benchmarkReturn, beta].every(Number.isFinite)) {
    return declined("invalid_input", "targetReturn, benchmarkReturn and beta must be finite");
  }
  const implied = beta * benchmarkReturn;
  return { ok: true, raw_move: targetReturn, market_implied_move: implied, idiosyncratic_move: targetReturn - implied };
}

export function buildMarketStructureSummary(input: MarketStructureInput): MarketStructureSummary {
  const beta = input.benchmark === undefined ? null : computeBenchmarkBeta(input.target, input.benchmark, input.betaWindowDays);
  const { catalyst } = input;
  return {
    liquidity: computeLiquidity(input.target),
    volatility: computeRealizedVolatility(input.target),
    benchmark: input.benchmark === undefined || beta === null ? null : { symbol: input.benchmark.symbol, beta },
    catalyst: catalyst === undefined ? null : {
      event_date: catalyst.eventDate,
      move: beta?.ok
        ? computeIdiosyncraticMove({ targetReturn: catalyst.targetReturn, benchmarkReturn: catalyst.benchmarkReturn, beta: beta.beta })
        : declined("beta_unavailable", beta === null ? "no benchmark was given" : `benchmark beta declined: ${beta.reason}`),
    },
  };
}
