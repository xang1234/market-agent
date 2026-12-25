// Finviz says "this Y", "next Y" and "next Q" and never names the fiscal period.
// The period follows from the issuer's latest reported periods while the next
// period is either still under way (within 52 weeks for a year or 12 weeks for
// a quarter) or within its normal SEC filing-lag window (up to 455 days after
// the prior fiscal year end for 10-K, or 135 days after the prior quarter end
// for 10-Q) before the following period's reporting window can open. Outside
// those bounds, or when a quarterly filer is more than one quarter overdue, the
// label stays unnamed rather than guessed.

import type { FiscalPeriod } from "./statement.ts";

export type ConsensusPeriod = "next_q" | "this_y" | "next_y";

export type ReportedPeriod = { fiscal_year: number; fiscal_period: FiscalPeriod; period_end: string };

export type ReportedPeriods = {
  annual: ReportedPeriod | null;
  quarter: ReportedPeriod | null;
};

export type ConsensusFiscalPeriod = { fiscal_period: string; fiscal_period_basis: string };

const SHORTEST_YEAR_DAYS = 364;
const MAX_YEAR_REPORT_DAYS = 455;
const SHORTEST_QUARTER_DAYS = 84;
const MAX_QUARTER_REPORT_DAYS = 135;
const QUARTERS: ReadonlyArray<FiscalPeriod> = ["Q1", "Q2", "Q3", "Q4"];

export function consensusFiscalPeriod(
  period: ConsensusPeriod,
  reported: ReportedPeriods,
  capturedOn: string,
): ConsensusFiscalPeriod | null {
  return period === "next_q" ? nextQuarter(reported, capturedOn) : fiscalYear(period, reported, capturedOn);
}

function fiscalYear(period: "this_y" | "next_y", { annual, quarter }: ReportedPeriods, capturedOn: string): ConsensusFiscalPeriod | null {
  if (!annual) return null;
  if (quarter && quarter.period_end > annual.period_end) {
    if (quarter.fiscal_year !== annual.fiscal_year + 1) return null;
    if (quarter.fiscal_period === "Q4") return null;
  }
  const days = daysBetween(annual.period_end, capturedOn);
  if (days <= 0 || days > MAX_YEAR_REPORT_DAYS) return null;
  if (
    days > SHORTEST_YEAR_DAYS &&
    quarter !== null &&
    (quarter.period_end <= annual.period_end || quarter.fiscal_period !== "Q3")
  ) {
    return null;
  }
  const nextAnnualYear = annual.fiscal_year + 1;
  const year = annual.fiscal_year + (period === "this_y" ? 1 : 2);
  const which = period === "this_y" ? '"this Y" read as the fiscal year' : '"next Y" read as the second fiscal year';
  const windowReason =
    days <= SHORTEST_YEAR_DAYS
      ? `Captured ${days} days after it ended, so FY${nextAnnualYear} is still under way: a fiscal year lasts at least 52 weeks.`
      : `Captured ${days} days after it ended, within the ${MAX_YEAR_REPORT_DAYS}-day annual reporting window before FY${nextAnnualYear} is reported.`;
  return {
    fiscal_period: `FY${year}`,
    fiscal_period_basis:
      `Finviz ${which} after FY${annual.fiscal_year}, the latest annual period on file (ended ${annual.period_end}). ${windowReason}`,
  };
}

function nextQuarter(reported: ReportedPeriods, capturedOn: string): ConsensusFiscalPeriod | null {
  const closedByAnnual = reported.annual !== null && (reported.quarter === null || reported.annual.period_end >= reported.quarter.period_end);
  const latest: ReportedPeriod | null = closedByAnnual ? { ...reported.annual!, fiscal_period: "Q4" } : reported.quarter;
  if (!latest) return null;
  const days = daysBetween(latest.period_end, capturedOn);
  if (days <= 0 || days > MAX_QUARTER_REPORT_DAYS) return null;
  const index = QUARTERS.indexOf(latest.fiscal_period);
  const next = index === 3 ? `FY${latest.fiscal_year + 1} Q1` : `FY${latest.fiscal_year} ${QUARTERS[index + 1]}`;
  const closing = closedByAnnual ? `, closing the FY${latest.fiscal_year} annual period` : "";
  const windowReason =
    days <= SHORTEST_QUARTER_DAYS
      ? `Captured ${days} days after it ended, so ${next} is still under way: a fiscal quarter lasts at least 12 weeks.`
      : `Captured ${days} days after it ended, within the ${MAX_QUARTER_REPORT_DAYS}-day quarterly reporting window before ${next} is reported.`;
  return {
    fiscal_period: next,
    fiscal_period_basis:
      `Finviz "next Q" read as the quarter after FY${latest.fiscal_year} ${latest.fiscal_period}, the latest quarter on file (ended ${latest.period_end}${closing}). ${windowReason}`,
  };
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
