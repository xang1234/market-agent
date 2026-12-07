// Period identity: exact dates, instant/duration, fiscal labels, and calendar
// version. A fiscal label alone never establishes equality. Pure date
// arithmetic on ISO dates (UTC day numbers); no wall-clock access.

import type { FiscalPeriod, IsoDate, VersionTag } from "./contracts.ts";

/** A share price has a trade date and no fiscal period: its fiscal fields are null. */
export type PeriodIdentity = {
  kind: "duration" | "instant";
  start: IsoDate | null;
  end: IsoDate;
  fiscal_year: number | null;
  fiscal_period: FiscalPeriod | "TTM" | null;
  calendar_version: VersionTag | null;
};

// 12-week (84 day) through 17-week (119 day, plus slack up to 125 day, matching
// sec-edgar.ts) fiscal quarters and 89–92 day calendar quarters; 52-week (364)
// and 53-week (371) fiscal years and 365/366 calendar years. Anything else
// (e.g. 6-month year-to-date, at least 168 days) is not a quarter or a year.
const QUARTER_DAYS = { min: 84, max: 125 };
const ANNUAL_DAYS = { min: 364, max: 371 };
const DAY_MS = 86_400_000;

export function periodDays(period: PeriodIdentity): number | null {
  if (period.kind === "instant" || period.start === null) return null;
  return dayNumber(period.end) - dayNumber(period.start) + 1;
}

// A 52/53-week year ends on one weekday in a 7-day window, so its end sits at
// most 6 days off the same date a year earlier; a 14-week quarter sits 7 days
// off three calendar months. A moved fiscal year end shifts it by a month or more.
const STEP_TOLERANCE_DAYS = 14;

// A fiscal quarter runs 12 to 17 weeks, so Costco's and Kroger's 16- and
// 17-week quarters end up to about 30 days off three calendar months, and a
// run of quarters no further, as a year's quarters sum to a year. One quarter
// more or less moves the end at least 12 weeks, so half that tells them apart.
const QUARTER_STEP_TOLERANCE_DAYS = 42;

/** `olderEnd` falls `months` calendar months before `newerEnd`, give or take STEP_TOLERANCE_DAYS. */
export function endsStepsApart(newerEnd: IsoDate, olderEnd: IsoDate, months: number): boolean {
  return endsMonthsApart(newerEnd, olderEnd, months, STEP_TOLERANCE_DAYS);
}

/** `olderEnd` ends `quarters` fiscal quarters before `newerEnd`, three calendar months a quarter give or take QUARTER_STEP_TOLERANCE_DAYS. */
export function endsQuartersApart(newerEnd: IsoDate, olderEnd: IsoDate, quarters: number): boolean {
  if (!Number.isInteger(quarters)) return false;
  return endsMonthsApart(newerEnd, olderEnd, 3 * quarters, QUARTER_STEP_TOLERANCE_DAYS);
}

function endsMonthsApart(newerEnd: IsoDate, olderEnd: IsoDate, months: number, toleranceDays: number): boolean {
  if (!Number.isInteger(months) || months <= 0) return false;
  const [year, month, day] = newerEnd.split("-").map(Number);
  // A month-end date steps to that month's end: May 31 three months back is
  // Feb 28, not Mar 3, and Feb 28, 2025 a year back is Feb 29, 2024.
  const lastDay = new Date(Date.UTC(year!, month! - months, 0)).getUTCDate();
  const monthEnd = day === new Date(Date.UTC(year!, month!, 0)).getUTCDate();
  const target = Date.UTC(year!, month! - 1 - months, monthEnd ? lastDay : Math.min(day!, lastDay)) / DAY_MS;
  return Math.abs(dayNumber(olderEnd) - target) <= toleranceDays;
}

export function classifyDuration(period: PeriodIdentity): "instant" | "quarter" | "annual" | "other" {
  const days = periodDays(period);
  if (days === null) return "instant";
  if (days >= QUARTER_DAYS.min && days <= QUARTER_DAYS.max) return "quarter";
  if (days >= ANNUAL_DAYS.min && days <= ANNUAL_DAYS.max) return "annual";
  return "other";
}

export function dayNumber(date: IsoDate): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year!, month! - 1, day!) / DAY_MS;
}
