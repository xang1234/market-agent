import assert from "node:assert/strict";
import test from "node:test";
import { consensusFiscalPeriod, type ReportedPeriods } from "../src/consensus-fiscal-period.ts";

// Apple: fiscal year ends the last Saturday of September; FY2026 reported 2026-10-30.
const APPLE: ReportedPeriods = {
  annual: { fiscal_year: 2026, fiscal_period: "FY", period_end: "2026-09-26" },
  quarter: { fiscal_year: 2026, fiscal_period: "Q3", period_end: "2026-06-27" },
};
// A calendar-year filer two weeks after its third-quarter 10-Q.
const CALENDAR: ReportedPeriods = {
  annual: { fiscal_year: 2025, fiscal_period: "FY", period_end: "2025-12-31" },
  quarter: { fiscal_year: 2026, fiscal_period: "Q3", period_end: "2026-09-30" },
};

test("a September fiscal year: this Y and next Y follow FY2026, and next Q follows the quarter FY2026 closes", () => {
  assert.deepEqual(consensusFiscalPeriod("this_y", APPLE, "2026-11-09"), {
    fiscal_period: "FY2027",
    fiscal_period_basis:
      'Finviz "this Y" read as the fiscal year after FY2026, the latest annual period on file (ended 2026-09-26). Captured 44 days after it ended, so FY2027 is still under way: a fiscal year lasts at least 52 weeks.',
  });
  assert.deepEqual(consensusFiscalPeriod("next_y", APPLE, "2026-11-09"), {
    fiscal_period: "FY2028",
    fiscal_period_basis:
      'Finviz "next Y" read as the second fiscal year after FY2026, the latest annual period on file (ended 2026-09-26). Captured 44 days after it ended, so FY2027 is still under way: a fiscal year lasts at least 52 weeks.',
  });
  assert.deepEqual(consensusFiscalPeriod("next_q", APPLE, "2026-11-09"), {
    fiscal_period: "FY2027 Q1",
    fiscal_period_basis:
      'Finviz "next Q" read as the quarter after FY2026 Q4, the latest quarter on file (ended 2026-09-26, closing the FY2026 annual period). Captured 44 days after it ended, so FY2027 Q1 is still under way: a fiscal quarter lasts at least 12 weeks.',
  });
});

test("a calendar fiscal year: this Y is the year under way and next Q the fourth quarter", () => {
  assert.equal(consensusFiscalPeriod("this_y", CALENDAR, "2026-10-14")?.fiscal_period, "FY2026");
  assert.equal(consensusFiscalPeriod("next_y", CALENDAR, "2026-10-14")?.fiscal_period, "FY2027");
  assert.deepEqual(consensusFiscalPeriod("next_q", CALENDAR, "2026-10-14"), {
    fiscal_period: "FY2026 Q4",
    fiscal_period_basis:
      'Finviz "next Q" read as the quarter after FY2026 Q3, the latest quarter on file (ended 2026-09-30). Captured 14 days after it ended, so FY2026 Q4 is still under way: a fiscal quarter lasts at least 12 weeks.',
  });
});

test("no annual period on file names no year, and a quarter alone still names next Q", () => {
  const quarterOnly: ReportedPeriods = { annual: null, quarter: CALENDAR.quarter };
  assert.equal(consensusFiscalPeriod("this_y", quarterOnly, "2026-10-14"), null);
  assert.equal(consensusFiscalPeriod("next_y", quarterOnly, "2026-10-14"), null);
  assert.equal(consensusFiscalPeriod("next_q", quarterOnly, "2026-10-14")?.fiscal_period, "FY2026 Q4");
  assert.equal(consensusFiscalPeriod("next_q", { annual: null, quarter: null }, "2026-10-14"), null);
});

test("assigns the upcoming unreported period during the SEC filing-lag window (up to 135d for quarters and 455d for years)", () => {
  // FY2026 ended 2026-09-26, 10-K reports 2026-10-30: on 2026-10-15 (pre-earnings),
  // Q3 is 110 days back (<= 135) and FY2025 is 383 days back (<= 455, with FY2026 Q3 on file).
  const beforeTenK: ReportedPeriods = {
    annual: { fiscal_year: 2025, fiscal_period: "FY", period_end: "2025-09-27" },
    quarter: { fiscal_year: 2026, fiscal_period: "Q3", period_end: "2026-06-27" },
  };
  assert.deepEqual(consensusFiscalPeriod("this_y", beforeTenK, "2026-10-15"), {
    fiscal_period: "FY2026",
    fiscal_period_basis:
      'Finviz "this Y" read as the fiscal year after FY2025, the latest annual period on file (ended 2025-09-27). Captured 383 days after it ended, within the 455-day annual reporting window before FY2026 is reported.',
  });
  assert.equal(consensusFiscalPeriod("next_y", beforeTenK, "2026-10-15")?.fiscal_period, "FY2027");
  assert.deepEqual(consensusFiscalPeriod("next_q", beforeTenK, "2026-10-15"), {
    fiscal_period: "FY2026 Q4",
    fiscal_period_basis:
      'Finviz "next Q" read as the quarter after FY2026 Q3, the latest quarter on file (ended 2026-06-27). Captured 110 days after it ended, within the 135-day quarterly reporting window before FY2026 Q4 is reported.',
  });

  // Exact quarterly filing-lag boundary for CALENDAR (Q3 ended 2026-09-30):
  // Day 85 (2026-12-24) through Day 135 (2027-02-12) assigns FY2026 Q4; Day 136 (2027-02-13) returns null
  // before FY2027 Q1 (>= 168 days for two 12-week quarters) can end.
  assert.equal(consensusFiscalPeriod("next_q", CALENDAR, "2026-12-24")?.fiscal_period, "FY2026 Q4");
  assert.equal(consensusFiscalPeriod("next_q", CALENDAR, "2027-02-12")?.fiscal_period, "FY2026 Q4");
  assert.equal(consensusFiscalPeriod("next_q", CALENDAR, "2027-02-13"), null);

  // Exact annual filing-lag boundary for CALENDAR (FY2025 ended 2025-12-31, FY2026 Q3 on file):
  // Day 365 (2026-12-31) through Day 455 (2027-03-31) assigns FY2026; Day 456 (2027-04-01) returns null.
  assert.equal(consensusFiscalPeriod("this_y", CALENDAR, "2026-12-31")?.fiscal_period, "FY2026");
  assert.equal(consensusFiscalPeriod("this_y", CALENDAR, "2027-03-31")?.fiscal_period, "FY2026");
  assert.equal(consensusFiscalPeriod("this_y", CALENDAR, "2027-04-01"), null);
  assert.equal(consensusFiscalPeriod("this_y", CALENDAR, "2025-12-31"), null);
});

test("rejects stale filers whose quarterly filings are >1 quarter overdue or whose year has already reported Q4", () => {
  const overdueQuarterFiler: ReportedPeriods = {
    annual: { fiscal_year: 2025, fiscal_period: "FY", period_end: "2025-12-31" },
    quarter: { fiscal_year: 2026, fiscal_period: "Q2", period_end: "2026-06-30" },
  };
  assert.equal(consensusFiscalPeriod("next_q", overdueQuarterFiler, "2027-01-15"), null);
  assert.equal(consensusFiscalPeriod("this_y", overdueQuarterFiler, "2027-01-15"), null);

  const missingAllQuartersAfterYear: ReportedPeriods = {
    annual: { fiscal_year: 2025, fiscal_period: "FY", period_end: "2025-12-31" },
    quarter: { fiscal_year: 2025, fiscal_period: "Q3", period_end: "2025-09-30" },
  };
  assert.equal(consensusFiscalPeriod("this_y", missingAllQuartersAfterYear, "2027-01-15"), null);

  const q4AlreadyReportedWithoutAnnualRow: ReportedPeriods = {
    annual: { fiscal_year: 2025, fiscal_period: "FY", period_end: "2025-12-31" },
    quarter: { fiscal_year: 2026, fiscal_period: "Q4", period_end: "2026-12-31" },
  };
  assert.equal(consensusFiscalPeriod("this_y", q4AlreadyReportedWithoutAnnualRow, "2027-02-01"), null);
  assert.equal(consensusFiscalPeriod("next_q", q4AlreadyReportedWithoutAnnualRow, "2027-02-01")?.fiscal_period, "FY2027 Q1");
});

test("a quarter on file past the year after the latest annual leaves the years unnamed", () => {
  // A shortened transition year: FY2026 was never filed as an annual period, FY2027 Q1 was.
  const transition: ReportedPeriods = {
    annual: { fiscal_year: 2025, fiscal_period: "FY", period_end: "2025-12-31" },
    quarter: { fiscal_year: 2027, fiscal_period: "Q1", period_end: "2026-09-30" },
  };
  assert.equal(consensusFiscalPeriod("this_y", transition, "2026-11-09"), null);
  assert.equal(consensusFiscalPeriod("next_y", transition, "2026-11-09"), null);
  assert.equal(consensusFiscalPeriod("next_q", transition, "2026-11-09")?.fiscal_period, "FY2027 Q2");
});
