// Year-to-date window semantics for daily closes (#192), shared server-side;
// a week or month to date is measured the same way from its own start (#678).
//
// A YTD return is measured from the final completed close before January 1 of
// the cutoff's year (exchange-local), not from the first January close, to the
// latest completed session every company has. Every company uses the same
// baseline and end session, or there is no window: a named gap is returned
// instead of a shortened window called YTD. Prices are never invented; a
// session that not every company traded is skipped and counted.
//
// Daily bars are normally stamped at the start of their exchange-local session
// date, though Polygon occasionally stamps an overnight-session open (20:00-23:59
// exchange-local) that belongs to the following session; dailyBarSessionDate
// normalizes both to the exchange-local session date.
//
// ponytail: a session counts as completed from 16:00 exchange-local time (US
// regular close); add per-exchange close times when non-US listings chart.
// ponytail: "the last week of December" (from Dec 24) stands in for an
// exchange calendar when finding the baseline; a longer year-end closure
// reads as a missing baseline.

import { isSessionDate } from "../../financial-core/src/session-calendar.ts";
import { zonedDateStartUtcIso } from "./range-canonicalization.ts";

export type DailyClose = { ts: string; close: number };

export type YtdSeriesInput = {
  label: string;
  timeZone: string;
  bars: ReadonlyArray<DailyClose>;
};

export type YtdWindow = {
  ok: true;
  year: number;
  // The period's first exchange-local date: January 1 for YTD.
  start: string;
  baselineDate: string;
  endDate: string;
  // Baseline first, then every session in the year that all companies traded.
  dates: ReadonlyArray<string>;
  // Per input series, the bars on `dates` (same order), baseline first.
  bars: ReadonlyArray<ReadonlyArray<DailyClose>>;
  // Sessions some companies traded and others did not, left out of `dates`.
  skippedSessions: number;
};

export type YtdGap = { ok: false; gap: string };

const SESSION_CLOSE_MINUTES = 16 * 60;

// The exclusive end of the sessions completed by `cutoff` on the exchange's
// calendar: today's session counts only once it has closed, so a fetch bounded
// by it never stores a forming bar as a close.
export function completedSessionsEnd(cutoff: string, timeZone: string): string {
  const now = localParts(cutoff, timeZone);
  if (now.minutes < SESSION_CLOSE_MINUTES) return zonedDateStartUtcIso(now.date, timeZone);
  const next = new Date(`${now.date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return zonedDateStartUtcIso(next.toISOString().slice(0, 10), timeZone);
}

// The date of the last regular session closed by `cutoff` on the exchange's
// calendar (session-calendar.ts): today's once it has closed, else the session
// before. A price from before it is stale (#444).
export function lastRegularSessionDate(cutoff: string, timeZone: string): string {
  const now = localParts(cutoff, timeZone);
  const date = new Date(`${now.date}T00:00:00.000Z`);
  if (now.minutes < SESSION_CLOSE_MINUTES) date.setUTCDate(date.getUTCDate() - 1);
  while (!isSessionDate(date.toISOString().slice(0, 10), timeZone)) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

// How far before the last completed session a window may end and still count
// as current: a week, which covers long weekends, closures like Tokyo's Golden
// Week, and a session the provider has not posted yet. ponytail: stands in for
// an exchange calendar; a longer closure reads as stale until one is added.
const CURRENT_WITHIN_DAYS = 7;

// Whether a window ending on `endDate` is current at `cutoff` (#232, #256):
// within `withinDays` of the last completed session, a week by default.
// Judged at the cutoff, never at today, so a historical cutoff keeps its window.
export function isCurrentEnd(endDate: string, cutoff: string, timeZone: string, withinDays = CURRENT_WITHIN_DAYS): boolean {
  // The last completed session's date (a weekend or holiday when none ran).
  const lastCompleted = sessionDate(new Date(Date.parse(completedSessionsEnd(cutoff, timeZone)) - 1).toISOString(), timeZone);
  const from = new Date(`${lastCompleted}T00:00:00.000Z`);
  from.setUTCDate(from.getUTCDate() - withinDays);
  return endDate >= from.toISOString().slice(0, 10);
}

// The first instant the `endDate` session has closed on every exchange (#236).
// Any cutoff that selected a window ending then was no earlier, and in the
// window's year, so this one selects the same window from the same bars.
export function windowClosedAt(endDate: string, timeZones: ReadonlyArray<string>): string {
  const closes = timeZones.map((timeZone) => Date.parse(zonedDateStartUtcIso(endDate, timeZone)) + SESSION_CLOSE_MINUTES * 60_000);
  return new Date(Math.max(...closes)).toISOString();
}

// The year a YTD window covers: the cutoff's year on the exchange's calendar.
export function ytdYear(cutoff: string, timeZone: string): number {
  return Number(localParts(cutoff, timeZone).date.slice(0, 4));
}

// The periods a price return is read over, each to date at a cutoff (#678).
export const PRICE_PERIODS = ["week", "month", "ytd"] as const;
export type PricePeriod = (typeof PRICE_PERIODS)[number];

// How each period reads: as a chart's range, a gap note's opening, a
// figure's period and a step label.
export const PERIOD_WORDS: Readonly<Record<PricePeriod, Readonly<{ range: string; gap: string; phrase: string; step: string }>>> = {
  week: { range: "Week to date", gap: "Week-to-date", phrase: "the week to date", step: "this week" },
  month: { range: "Month to date", gap: "Month-to-date", phrase: "the month to date", step: "this month" },
  ytd: { range: "YTD", gap: "Year-to-date", phrase: "the year to date", step: "year to date" },
};

export const isPricePeriod = (value: unknown): value is PricePeriod => (PRICE_PERIODS as ReadonlyArray<unknown>).includes(value);

// A period's first date on the exchange's calendar at the cutoff: its week's
// Monday, its month's first, or January 1.
export function periodStart(period: PricePeriod, cutoff: string, timeZone: string): string {
  const today = localParts(cutoff, timeZone).date;
  if (period === "ytd") return `${today.slice(0, 4)}-01-01`;
  if (period === "month") return `${today.slice(0, 8)}01`;
  return shiftDate(today, -((new Date(`${today}T00:00:00.000Z`).getUTCDay() + 6) % 7));
}

export function selectYtdWindow(series: ReadonlyArray<YtdSeriesInput>, cutoff: string): YtdWindow | YtdGap {
  const years = new Set(series.map((item) => ytdYear(cutoff, item.timeZone)));
  if (years.size !== 1) return { ok: false, gap: "the companies' exchanges are in different calendar years at the cutoff" };
  const [year] = years;
  return selectWindow(series, cutoff, `${year}-01-01`);
}

// A window as YTD's (#192), from the last close in the eight days before
// `start`, an exchange-local date, to the latest session since that every
// company has.
export function selectWindow(series: ReadonlyArray<YtdSeriesInput>, cutoff: string, start: string): YtdWindow | YtdGap {
  const year = Number(start.slice(0, 4));
  // A period that starts with the year names it as YTD does.
  const yearly = start.endsWith("-01-01");
  const before = yearly ? String(year) : start;
  const lookbackStart = shiftDate(start, -8);

  const dated = series.map((item) => {
    const byDate = new Map<string, DailyClose>();
    for (const bar of item.bars) {
      if (isCompletedSession(bar.ts, cutoff, item.timeZone)) byDate.set(dailyBarSessionDate(bar.ts, item.timeZone), bar);
    }
    return byDate;
  });

  const baselines: Array<{ date: string; bar: DailyClose }> = [];
  for (const [index, item] of series.entries()) {
    const dates = [...dated[index].keys()].sort();
    if (!dates.some((date) => date < start)) {
      return { ok: false, gap: `${item.label} has no prices from before ${before}` };
    }
    const date = dates.filter((candidate) => candidate >= lookbackStart && candidate < start).at(-1);
    if (date === undefined) return { ok: false, gap: `${item.label} has no close in the ${yearly ? `last week of ${year - 1}` : `week before ${start}`}` };
    const bar = dated[index].get(date)!;
    if (!(bar.close > 0)) return { ok: false, gap: `${item.label}'s ${date} close is not a usable baseline` };
    baselines.push({ date, bar });
  }
  const baselineDate = baselines[0].date;
  if (baselines.some((baseline) => baseline.date !== baselineDate)) {
    const each = series.map((item, index) => `${item.label} ${baselines[index].date}`).join(", ");
    return { ok: false, gap: `the companies' last closes before ${before} fall on different sessions (${each})` };
  }

  const inPeriod = dated.map((byDate) => [...byDate.keys()].filter((date) => date >= start));
  const endDate = inPeriod.flat().sort().at(-1);
  if (endDate === undefined) return { ok: false, gap: `no session ${yearly ? `in ${year}` : `since ${start}`} has closed yet` };
  const missingEnd = series.find((_, index) => !dated[index].has(endDate));
  if (missingEnd) return { ok: false, gap: `${missingEnd.label} has no close for ${endDate}` };

  const sessions = [...new Set(inPeriod.flat())].filter((date) => date <= endDate).sort();
  const shared = sessions.filter((date) => dated.every((byDate) => byDate.has(date)));
  const dates = [baselineDate, ...shared];
  return {
    ok: true,
    year,
    start,
    baselineDate,
    endDate,
    dates,
    bars: dated.map((byDate) => dates.map((date) => byDate.get(date)!)),
    skippedSessions: sessions.length - shared.length,
  };
}

// Percent return from the window's baseline close, (close / baseline - 1) * 100,
// written as a difference first so round figures stay exact (120 on 100 is 20).
export function ytdReturns(bars: ReadonlyArray<DailyClose>): number[] {
  const base = bars[0].close;
  return bars.map((bar) => ((bar.close - base) / base) * 100);
}

export function shiftDate(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

// Daily bars are normally stamped at 00:00 exchange-local (04:00Z EDT / 05:00Z EST)
// or at regular close (16:00-17:00). Polygon occasionally stamps a session's daily
// aggregate at the overnight-session open (20:00-23:59 exchange-local, e.g. 02:00Z
// Monday = 21:00 EST Sunday), which belongs to the next exchange-local calendar day.
const OVERNIGHT_SESSION_OPEN_MINUTES = 20 * 60;
const UTC_ZONES = new Set(["UTC", "Etc/UTC", "GMT", "Etc/GMT"]);

export function sessionDate(ts: string, timeZone: string): string {
  return localParts(ts, timeZone).date;
}

export function dailyBarSessionDate(ts: string, timeZone: string): string {
  const local = localParts(ts, timeZone);
  if (!UTC_ZONES.has(timeZone) && local.minutes >= OVERNIGHT_SESSION_OPEN_MINUTES) {
    return shiftDate(local.date, 1);
  }
  return local.date;
}

// A session's bar is final once the exchange has closed that day; a bar for
// today before the close is still forming.
export function isCompletedSession(ts: string, cutoff: string, timeZone: string): boolean {
  const session = dailyBarSessionDate(ts, timeZone);
  const now = localParts(cutoff, timeZone);
  return session < now.date || (session === now.date && now.minutes >= SESSION_CLOSE_MINUTES);
}

function localParts(iso: string, timeZone: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}
