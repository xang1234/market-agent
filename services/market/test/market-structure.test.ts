import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMarketStructureSummary,
  computeBenchmarkBeta,
  computeIdiosyncraticMove,
  computeLiquidity,
  computeRealizedVolatility,
  daysToExit,
  type DailyBar,
  type DailySeries,
} from "../src/market-structure.ts";

const NY = "America/New_York";

function weekdays(count: number, start = "2025-01-02"): string[] {
  const dates: string[] = [];
  for (let at = Date.parse(`${start}T00:00:00Z`); dates.length < count; at += 86_400_000) {
    const day = new Date(at).getUTCDay();
    if (day !== 0 && day !== 6) dates.push(new Date(at).toISOString().slice(0, 10));
  }
  return dates;
}

type Row = { date: string; close: number; volume?: number; high?: number; low?: number };

// New York daily bars stamped at the session's local midnight, as providers do.
function nySeries(rows: ReadonlyArray<Row>, currency = "USD"): DailySeries {
  return {
    timeZone: NY,
    currency,
    bars: rows.map(({ date, close, volume = 1_000_000, high = close, low = close }) =>
      ({ ts: `${date}T05:00:00.000Z`, close, high, low, volume })),
  };
}

// Closes compounding the given returns from `start`.
function compound(start: number, returns: ReadonlyArray<number>): number[] {
  const closes = [start];
  for (const r of returns) closes.push(closes.at(-1)! * (1 + r));
  return closes;
}

function near(actual: number, expected: number, label: string, epsilon = 1e-10): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: ${actual} is not within ${epsilon} of ${expected}`);
}

test("daysToExit divides the position by the participated share of ADV and refuses inputs that cannot carry it", () => {
  assert.equal(daysToExit(50_000_000, 250_000_000), 2);
  assert.equal(daysToExit(50_000_000, 250_000_000, 0.2), 1);
  assert.equal(daysToExit(0, 250_000_000), 0);
  for (const [position, adv, participation] of [[50e6, 0, 0.1], [50e6, Number.NaN, 0.1], [-1, 250e6, 0.1], [50e6, 250e6, 0], [50e6, 250e6, 1.5]] as const) {
    assert.equal(daysToExit(position, adv, participation), null, `${position} ${adv} ${participation}`);
  }
});

test("computeLiquidity reads 20- and 60-day dollar ADV, 20-day share volume and $50M days to exit, whatever order bars arrive in", () => {
  const dates = weekdays(65);
  // 5 old sessions at $10 x 0.5M, 40 at $50 x 1M, the last 20 at $100 x 2M.
  const rows = dates.map((date, n) =>
    n >= 45 ? { date, close: 100, volume: 2_000_000 } : n >= 5 ? { date, close: 50, volume: 1_000_000 } : { date, close: 10, volume: 500_000 });
  const result = computeLiquidity(nySeries(rows));
  assert.deepEqual(result, {
    ok: true,
    as_of_date: dates[64],
    currency: "USD",
    adv_20d: 200_000_000,
    adv_60d: { ok: true, value: (40 * 50_000_000 + 20 * 200_000_000) / 60 },
    avg_share_volume_20d: 2_000_000,
    days_to_exit_50m_at_10pct: { ok: true, value: 2.5 },
  });
  const interleaved = rows.filter((_, n) => n % 2 === 1).concat(rows.filter((_, n) => n % 2 === 0));
  assert.deepEqual(computeLiquidity(nySeries([...rows].reverse())), result);
  assert.deepEqual(computeLiquidity(nySeries(interleaved)), result);
});

test("computeLiquidity declines with a named reason on too few sessions, a session without volume, or two bars on one session", () => {
  const dates = weekdays(25);
  const reason = (rows: Row[]) => {
    const result = computeLiquidity(nySeries(rows));
    return result.ok ? "ok" : result.reason;
  };
  assert.equal(reason(dates.slice(0, 19).map((date) => ({ date, close: 100 }))), "insufficient_bars");
  assert.equal(reason(dates.map((date, n) => ({ date, close: 100, volume: n === 20 ? 0 : 1e6 }))), "zero_or_missing_volume");
  assert.equal(reason(dates.map((date, n) => ({ date, close: 100, volume: n === 24 ? Number.NaN : 1e6 }))), "zero_or_missing_volume");
  assert.equal(reason(dates.map((date, n) => ({ date: n === 24 ? dates[23]! : date, close: 100 }))), "duplicate_session");
  assert.equal(reason(dates.map((date, n) => ({ date, close: n === 3 ? 0 : 100 }))), "invalid_price");
  assert.equal(reason(dates.map((date, n) => ({ date, close: 100, high: n === 3 ? Number.NaN : 100 }))), "invalid_price");

  const short = computeLiquidity(nySeries(dates.map((date) => ({ date, close: 250 }))));
  assert.ok(short.ok);
  assert.deepEqual(short.adv_60d, { ok: false, reason: "insufficient_bars", detail: "60-day ADV needs 60 sessions; got 25" });
  assert.deepEqual(short.days_to_exit_50m_at_10pct, { ok: true, value: 2 });

  // A halted session 30 sessions back declines the 60-day ADV but not the 20-day.
  const halted = computeLiquidity(nySeries(weekdays(60).map((date, n) => ({ date, close: 100, volume: n === 30 ? 0 : 1e6 }))));
  assert.ok(halted.ok);
  assert.equal(halted.adv_20d, 100_000_000);
  assert.equal(halted.adv_60d.ok ? "ok" : halted.adv_60d.reason, "zero_or_missing_volume");
});

test("computeLiquidity reads ADV in the listing's own currency and declines days to exit a dollar position when that is not USD", () => {
  // A Tokyo listing: 3,000 yen × 10M shares is 30B yen a session, about $200M, never $30B.
  const result = computeLiquidity(nySeries(weekdays(20).map((date) => ({ date, close: 3_000, volume: 10_000_000 })), "JPY"));
  assert.ok(result.ok);
  assert.equal(result.currency, "JPY");
  assert.equal(result.adv_20d, 30_000_000_000);
  assert.deepEqual(result.days_to_exit_50m_at_10pct, {
    ok: false,
    reason: "non_usd_listing",
    detail: "the listing trades in JPY and no JPY/USD rate is on file, so a $50M position cannot be sized against its ADV",
  });
});

test("daysToExit and the volume check refuse an infinite ADV or volume", () => {
  assert.equal(daysToExit(50_000_000, Number.POSITIVE_INFINITY), null);
  assert.equal(daysToExit(Number.POSITIVE_INFINITY, 250_000_000), null);
  const result = computeLiquidity(nySeries(weekdays(20).map((date, n) => ({ date, close: 100, volume: n === 7 ? Number.POSITIVE_INFINITY : 1e6 }))));
  assert.equal(result.ok ? "ok" : result.reason, "zero_or_missing_volume");
});

test("a bar whose high is below its low or whose close sits outside its range is an invalid price, named by the same session whatever the arrival order", () => {
  const dates = weekdays(25);
  const rows = dates.map((date, n): Row => (n === 4 ? { date, close: 100, high: 99, low: 98 } : n === 9 ? { date, close: 100, high: 101, low: 102 } : { date, close: 100 }));
  const detail = (series: Row[]) => {
    const result = computeLiquidity(nySeries(series));
    return result.ok ? "ok" : `${result.reason}: ${result.detail}`;
  };
  const forward = detail(rows);
  assert.equal(forward, `invalid_price: the ${dates[4]} bar has no positive close, high and low with high ≥ close ≥ low`);
  assert.equal(detail([...rows].reverse()), forward);
  assert.equal(detail(dates.map((date, n) => (n === 2 ? { date, close: 100, high: 101, low: 102 } : { date, close: 100 }))).split(":")[0], "invalid_price");
});

test("computeRealizedVolatility annualizes the sample standard deviation of simple daily returns, with the 52-week range and drawdown", () => {
  // 252 returns alternating +2% and -1%: over any even window of N returns the
  // mean is 0.5%, every deviation is 1.5%, so the sample variance is N * 0.015^2 / (N - 1).
  const dates = weekdays(253);
  const closes = compound(100, dates.slice(1).map((_, n) => (n % 2 === 0 ? 0.02 : -0.01)));
  const rows = dates.map((date, n) => ({ date, close: closes[n]!, high: closes[n]! * 1.01, low: closes[n]! * 0.99 }));
  const result = computeRealizedVolatility(nySeries(rows));
  assert.ok(result.ok);
  const expected = (n: number) => Math.sqrt(((n * 0.015 ** 2) / (n - 1)) * 252);
  near(result.vol_20d, expected(20), "vol_20d");
  assert.ok(result.vol_60d.ok && result.vol_252d.ok);
  near(result.vol_60d.value, expected(60), "vol_60d");
  near(result.vol_252d.value, expected(252), "vol_252d");

  const year = rows.slice(-252);
  const high = Math.max(...year.map((row) => row.high));
  assert.ok(result.range_52w.ok);
  assert.equal(result.range_52w.high_52w, high);
  assert.equal(result.range_52w.low_52w, Math.min(...year.map((row) => row.low)));
  near(result.range_52w.drawdown_from_52w_high, closes.at(-1)! / high - 1, "drawdown");
});

test("computeRealizedVolatility reads the 52-week range from intraday highs and lows, and declines each window the history cannot fill", () => {
  const dates = weekdays(252);
  const rows = dates.map((date, n) => ({ date, close: 100, high: n === 100 ? 200 : 110, low: n === 50 ? 80 : 95 }));
  const year = computeRealizedVolatility(nySeries(rows));
  assert.ok(year.ok);
  assert.equal(year.vol_20d, 0);
  assert.deepEqual(year.vol_60d, { ok: true, value: 0 });
  assert.deepEqual(year.vol_252d, { ok: false, reason: "insufficient_bars", detail: "252-day volatility needs 253 sessions; got 252" });
  assert.deepEqual(year.range_52w, { ok: true, high_52w: 200, low_52w: 80, drawdown_from_52w_high: -0.5 });

  const month = computeRealizedVolatility(nySeries(rows.slice(0, 30)));
  assert.ok(month.ok);
  assert.equal(month.vol_60d.ok, false);
  assert.equal(month.range_52w.ok, false);

  assert.deepEqual(computeRealizedVolatility(nySeries(rows.slice(0, 20))),
    { ok: false, reason: "insufficient_bars", detail: "20-day volatility needs 21 sessions; got 20" });
});

test("computeBenchmarkBeta aligns on shared sessions only, so dates either series lacks cannot bend the fit", () => {
  const dates = weekdays(80);
  const benchmarkReturn = (n: number) => ((n % 5) - 2) * 0.01 + (n % 3 === 0 ? 0.004 : -0.002);
  // The benchmark trades sessions 0-74 except 25; the target trades 10-79 except 40.
  const benchmarkDates = dates.slice(0, 75).filter((_, n) => n !== 25);
  const benchmarkCloses = compound(500, benchmarkDates.slice(1).map((date) => benchmarkReturn(dates.indexOf(date))));
  const benchmark = benchmarkDates.map((date, n) => ({ date, close: benchmarkCloses[n]! }));
  const shared = benchmark.filter(({ date }) => dates.indexOf(date) >= 10 && date !== dates[40]);
  // On every pair of consecutive shared sessions the target returns 0.05% + 1.4x the benchmark.
  const sharedReturns = shared.slice(1).map((row, n) => 0.0005 + 1.4 * (row.close / shared[n]!.close - 1));
  const targetCloses = compound(100, sharedReturns);
  const target = [
    { date: dates[25]!, close: 1234 },
    ...shared.map(({ date }, n) => ({ date, close: targetCloses[n]! })),
    { date: dates[75]!, close: 9999 },
    { date: dates[76]!, close: 1 },
  ];

  const result = computeBenchmarkBeta(nySeries(target), nySeries(benchmark));
  assert.ok(result.ok);
  assert.equal(result.return_pairs, shared.length - 1);
  assert.equal(result.window_start_date, shared[0]!.date);
  assert.equal(result.window_end_date, shared.at(-1)!.date);
  near(result.beta, 1.4, "beta");
  near(result.correlation, 1, "correlation");
  near(result.r_squared, 1, "r_squared");
  const targetCumulative = targetCloses.at(-1)! / 100 - 1;
  const benchmarkCumulative = shared.at(-1)!.close / shared[0]!.close - 1;
  near(result.target_cumulative_return, targetCumulative, "target cumulative");
  near(result.benchmark_cumulative_return, benchmarkCumulative, "benchmark cumulative");
  near(result.beta_adjusted_excess_return, targetCumulative - result.beta * benchmarkCumulative, "beta-adjusted excess");
});

test("computeBenchmarkBeta keys bars by exchange-local session, so a Tokyo bar stamped the prior UTC day meets its benchmark's session", () => {
  const dates = weekdays(41);
  const benchmarkCloses = compound(100, dates.slice(1).map((_, n) => (n % 2 === 0 ? 0.01 : -0.004) + n * 0.0001));
  const targetCloses = compound(100, benchmarkCloses.slice(1).map((close, n) => 2 * (close / benchmarkCloses[n]! - 1)));
  const dayBefore = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  // Tokyo midnight is 15:00 UTC the day before.
  const target: DailySeries = {
    timeZone: "Asia/Tokyo",
    currency: "JPY",
    bars: dates.map((date, n): DailyBar => ({ ts: `${dayBefore(date)}T15:00:00.000Z`, close: targetCloses[n]!, high: targetCloses[n]!, low: targetCloses[n]!, volume: 1 })),
  };
  const benchmark: DailySeries = {
    timeZone: "UTC",
    currency: "USD",
    bars: dates.map((date, n): DailyBar => ({ ts: `${date}T00:00:00.000Z`, close: benchmarkCloses[n]!, high: benchmarkCloses[n]!, low: benchmarkCloses[n]!, volume: 1 })),
  };
  const result = computeBenchmarkBeta(target, benchmark);
  assert.ok(result.ok);
  assert.equal(result.return_pairs, 40);
  assert.equal(result.window_start_date, dates[0]);
  near(result.beta, 2, "beta");
});

test("computeBenchmarkBeta declines under 30 shared return pairs, on a flat benchmark or target, or on a bad window, and trims to windowDays", () => {
  const reason = (target: Row[], benchmark: Row[], windowDays?: number) => {
    const result = computeBenchmarkBeta(nySeries(target), nySeries(benchmark), windowDays);
    return result.ok ? "ok" : result.reason;
  };
  const d30 = weekdays(30);
  assert.equal(reason(d30.map((date, n) => ({ date, close: 100 + n })), d30.map((date, n) => ({ date, close: 200 + n * n }))), "insufficient_overlapping_returns");
  const d31 = weekdays(31);
  assert.equal(reason(d31.map((date, n) => ({ date, close: 100 + n })), d31.map((date) => ({ date, close: 500 }))), "zero_benchmark_variance");
  // 31 sessions each, but they share only 15.
  assert.equal(reason(d31.map((date, n) => ({ date, close: 100 + n })), weekdays(31, "2025-01-24").map((date, n) => ({ date, close: 200 + n * n }))), "insufficient_overlapping_returns");
  assert.equal(reason(d31.map((date, n) => ({ date, close: 100 + n })), d31.map((date, n) => ({ date, close: 200 + n })), 20), "invalid_window");

  // A halted target's returns do not vary, so it has no correlation to report.
  assert.equal(reason(d31.map((date) => ({ date, close: 100 })), d31.map((date, n) => ({ date, close: n % 2 === 0 ? 505 : 497.5 }))), "zero_target_variance");

  const d100 = weekdays(100);
  const trimmed = computeBenchmarkBeta(
    nySeries(d100.map((date, n) => ({ date, close: 100 * 1.01 ** n + (n % 3) }))),
    nySeries(d100.map((date, n) => ({ date, close: 400 * 1.005 ** n + (n % 4) }))),
    40,
  );
  assert.ok(trimmed.ok);
  assert.equal(trimmed.return_pairs, 40);
  assert.equal(trimmed.window_start_date, d100[59]);
  assert.equal(trimmed.window_end_date, d100[99]);
});

test("a perfectly correlated pair reports correlation and R² of exactly 1, never a float above it", () => {
  const dates = weekdays(40);
  const benchmark = dates.map((_, n) => 100 + ((n * 6) % 7) + n * 0.3);
  const target = [100];
  for (let n = 1; n < benchmark.length; n++) target.push(target[n - 1]! * (1 + (1 + 6 / 997) * (benchmark[n]! / benchmark[n - 1]! - 1)));
  const result = computeBenchmarkBeta(nySeries(dates.map((date, n) => ({ date, close: target[n]! }))), nySeries(dates.map((date, n) => ({ date, close: benchmark[n]! }))));
  assert.ok(result.ok);
  assert.equal(result.correlation, 1);
  assert.equal(result.r_squared, 1);
});

test("computeIdiosyncraticMove splits a move into its market-implied and idiosyncratic parts", () => {
  const result = computeIdiosyncraticMove({ targetReturn: 0.065, benchmarkReturn: -0.02, beta: 1.5 });
  assert.ok(result.ok);
  assert.equal(result.raw_move, 0.065);
  near(result.market_implied_move, -0.03, "market implied");
  near(result.idiosyncratic_move, 0.095, "idiosyncratic");
  assert.equal(computeIdiosyncraticMove({ targetReturn: Number.NaN, benchmarkReturn: 0.01, beta: 1.2 }).ok, false);
});

test("buildMarketStructureSummary bundles liquidity, volatility, benchmark beta and the catalyst split by that beta", () => {
  const dates = weekdays(260);
  const spyReturns = dates.slice(1).map((_, n) => (n % 2 === 0 ? -0.005 : 0.008));
  const spy = compound(500, spyReturns);
  const stock = compound(100, spyReturns.map((r, n) => 0.0002 + 1.25 * r + (n % 3 === 2 ? 0.003 : -0.0015)));
  const summary = buildMarketStructureSummary({
    target: nySeries(dates.map((date, n) => ({ date, close: stock[n]!, volume: 3_000_000 }))),
    benchmark: { symbol: "SPY", ...nySeries(dates.map((date, n) => ({ date, close: spy[n]! }))) },
    catalyst: { eventDate: dates[259]!, targetReturn: 0.08, benchmarkReturn: 0.01 },
  });
  assert.ok(summary.liquidity.ok && summary.volatility.ok);
  assert.equal(summary.liquidity.as_of_date, dates[259]);
  assert.equal(summary.benchmark?.symbol, "SPY");
  assert.ok(summary.benchmark?.beta.ok);
  assert.ok(summary.catalyst?.move.ok);
  near(summary.catalyst.move.idiosyncratic_move, 0.08 - summary.benchmark.beta.beta * 0.01, "catalyst idiosyncratic");

  const alone = buildMarketStructureSummary({
    target: nySeries(dates.map((date, n) => ({ date, close: stock[n]! }))),
    catalyst: { eventDate: dates[259]!, targetReturn: 0.08, benchmarkReturn: 0.01 },
  });
  assert.equal(alone.benchmark, null);
  assert.deepEqual(alone.catalyst, { event_date: dates[259], move: { ok: false, reason: "beta_unavailable", detail: "no benchmark was given" } });
});
