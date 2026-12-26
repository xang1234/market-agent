// Stored daily bars for the market structure tests: weekdays stamped at New York midnight, as Polygon's daily bars are.
import { stableUuid } from "../src/chat-ids.ts";
import type { MarketBarsRead, StoredDailyBars } from "../src/market-structure-section.ts";

export const TARGET_SOURCE = stableUuid("market-structure-test:target");
export const SPY_SOURCE = stableUuid("market-structure-test:spy");

/** Every weekday from `from` to `to`, inclusive. */
export function weekdays(from: string, to: string): string[] {
  const days: string[] = [];
  for (let at = Date.parse(`${from}T00:00:00Z`); at <= Date.parse(`${to}T00:00:00Z`); at += 86_400_000) {
    const day = new Date(at);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) days.push(day.toISOString().slice(0, 10));
  }
  return days;
}

export function stored(sourceId: string, dates: ReadonlyArray<string>, close: (n: number) => number, volume = 1_000_000): StoredDailyBars {
  return {
    source_id: sourceId,
    timezone: "America/New_York",
    currency: "USD",
    bars: dates.map((date, n) => {
      const price = close(n).toFixed(6);
      return { ts: `${date}T04:00:00.000Z`, date, high: price, low: price, close: price, volume: String(volume) };
    }),
  };
}

// SPY moves 1% × sin(n) a session; the target moves exactly twice that, so its beta to SPY is 2.
export const spyReturn = (n: number) => 0.01 * Math.sin(n);
export function compounded(start: number, step: (n: number) => number): (n: number) => number {
  const closes = [start];
  return (n) => {
    while (closes.length <= n) closes.push(closes.at(-1)! * (1 + step(closes.length)));
    return closes[n]!;
  };
}

export function marketBars(dates: ReadonlyArray<string>, spyDates: ReadonlyArray<string> | null): MarketBarsRead {
  const spyClose = compounded(400, spyReturn);
  const byDate = new Map(dates.map((date, n) => [date, n]));
  return {
    target: stored(TARGET_SOURCE, dates, compounded(100, (n) => 2 * spyReturn(n))),
    benchmark: spyDates === null
      ? { ok: false, reason: "benchmark_not_on_file", detail: "no SPY listing is on file" }
      : stored(SPY_SOURCE, spyDates, (n) => spyClose(byDate.get(spyDates[n]!) ?? n)),
  };
}
