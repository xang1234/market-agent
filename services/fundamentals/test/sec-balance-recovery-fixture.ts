// Downloads for #807's balance recovery: NVDA's own (FY2025 and FY2026 10-Ks,
// FY2026 10-Qs and its FY2027 Q1 and Q2 10-Qs, from SEC's companyfacts bulk
// file of 2026-11-24, cut to the concepts read here), and two synthetic
// issuers, one whose 10-K/A first reports a balance and one whose 10-Q alone
// reports one.

import { readFile } from "node:fs/promises";
import type { SecCompanyFacts, SecConceptValue, SecEdgarFetcher } from "../src/sec-edgar.ts";
import { secFetched } from "./fakes.ts";

const ALL_METALINKS = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks.json", import.meta.url), "utf8")) as { NVDA: unknown; MSFT: unknown };
export const NVDA_FACTS = JSON.parse(await readFile(new URL("./nvda-fy2026.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
export const NVDA_METALINKS = ALL_METALINKS.NVDA;
export const MSFT_METALINKS = ALL_METALINKS.MSFT;
// ADI's FY2026 10-K balance sheet, which presents its commercial paper beside its current and noncurrent long-term debt (#890).
export const ADI_METALINKS = (JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-890.json", import.meta.url), "utf8")) as { ADI: { metaLinks: unknown } }).ADI.metaLinks;
export const NVDA_K26 = "0001045810-26-000021";
export const NVDA_Q1_FY27 = "0001045810-26-000052";
export const NVDA_Q2_FY27 = "0001045810-26-000075";

/** The download as SEC served it on `date`: only the filings filed by then. */
export function filedBy(facts: SecCompanyFacts, date: string): SecCompanyFacts {
  const usGaap = Object.fromEntries(Object.entries(facts.facts["us-gaap"] ?? {}).map(([name, concept]) =>
    [name, { ...concept, units: Object.fromEntries(Object.entries(concept.units).map(([unit, values]) => [unit, values.filter((value) => value.filed <= date)])) }]));
  return { ...facts, facts: { ...facts.facts, "us-gaap": usGaap } };
}

/** A copy in which one filing states another figure for a concept's instant. */
export function restatedIn(facts: SecCompanyFacts, concept: string, accn: string, end: string, token: string): SecCompanyFacts {
  const copy = structuredClone(facts);
  const units = copy.facts["us-gaap"]![concept]!.units;
  units.USD = units.USD!.map((value) => (value.accn === accn && value.end === end && value.start === undefined ? { ...value, val: Number(token), val_token: token } : value));
  return copy;
}

/** A fake SEC: the download, a configurable balance sheet index (defaults to NVDA's), and no submissions. */
export function balanceRecoveryFetcher(facts: SecCompanyFacts, completed_at: string, metaLinks: unknown = NVDA_METALINKS): SecEdgarFetcher {
  return async (path) => {
    if (path.startsWith("/api/xbrl/companyfacts/")) return secFetched(facts, { url: `https://data.sec.gov${path}`, completed_at });
    if (path.endsWith("/MetaLinks.json")) return secFetched(metaLinks, { url: path, completed_at });
    return secFetched({ filings: { recent: { accessionNumber: [], acceptanceDateTime: [] } } }, { url: `https://data.sec.gov${path}`, completed_at });
  };
}

type Filing = Pick<SecConceptValue, "accn" | "fy" | "fp" | "form" | "filed">;
const value = (filing: Filing, start: string | null, end: string, token: string) =>
  ({ ...(start === null ? {} : { start }), end, val: Number(token), val_token: token, ...filing });
const concept = (values: ReadonlyArray<ReturnType<typeof value>>) => ({ label: "", description: "", units: { USD: values } });

export const AMENDED_K25A = "0000807001-26-000030";

/**
 * A December filer's FY2024 and FY2025 10-Ks and a Q1 FY2025 10-Q. The FY2025
 * 10-K leaves out the commercial paper the FY2024 one reported, and a 10-K/A
 * for FY2025, filed 2026-04-15, first states it. Without `amendment`, the Q1
 * 10-Q alone reports short-term borrowings, at its own quarter.
 */
export function amendedFacts(cik: number, options: { amendment: boolean }): SecCompanyFacts {
  const k24 = { accn: "0000807001-25-000010", fy: 2024, fp: "FY", form: "10-K", filed: "2025-02-20" };
  const q1 = { accn: "0000807001-25-000020", fy: 2025, fp: "Q1", form: "10-Q", filed: "2025-05-05" };
  const k25 = { accn: "0000807001-26-000010", fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-20" };
  const k25a = { accn: AMENDED_K25A, fy: 2025, fp: "FY", form: "10-K/A", filed: "2026-04-15" };
  const flow = (y24: string, q: string, y25: string) => concept([
    value(k24, "2024-01-01", "2024-12-31", y24), value(q1, "2025-01-01", "2025-03-31", q),
    value(k25, "2024-01-01", "2024-12-31", y24), value(k25, "2025-01-01", "2025-12-31", y25),
  ]);
  const balance = (y24: string, q: string, y25: string) => concept([
    value(k24, null, "2024-12-31", y24), value(q1, null, "2024-12-31", y24), value(q1, null, "2025-03-31", q),
    value(k25, null, "2024-12-31", y24), value(k25, null, "2025-12-31", y25),
  ]);
  return {
    cik,
    entityName: "Amended Corp",
    facts: {
      "us-gaap": {
        Revenues: flow("400", "110", "480"),
        NetIncomeLoss: flow("40", "12", "52"),
        Assets: balance("600", "620", "700"),
        CashAndCashEquivalentsAtCarryingValue: balance("90", "95", "120"),
        LongTermDebtNoncurrent: balance("200", "200", "180"),
        ...(options.amendment
          ? { CommercialPaper: concept([value(k24, null, "2024-12-31", "30"), value(k25a, null, "2025-12-31", "25")]) }
          : { ShortTermBorrowings: concept([value(q1, null, "2025-03-31", "50")]) }),
      },
    },
  };
}

/**
 * Genuine Parts recast pattern (#807 review blocker #1): FY2024 10-K reports
 * LongTermDebtCurrent = 541,705,000 and LongTermDebtNoncurrent = 3,742,640,000
 * (total debt 4,284,345,000). Q1 2025 10-Q moves 41,705,000 out of current LTD
 * (541,705,000 -> 500,000,000) into ShortTermBorrowings (41,705,000) for the
 * comparative 2024-12-31 date.
 */
export function recastFacts(cik: number): SecCompanyFacts {
  const k24 = { accn: "0000807003-25-000010", fy: 2024, fp: "FY", form: "10-K", filed: "2025-02-20" };
  const q1 = { accn: "0000807003-25-000020", fy: 2025, fp: "Q1", form: "10-Q", filed: "2025-04-22" };
  return {
    cik,
    entityName: "Recast Corp",
    facts: {
      "us-gaap": {
        Revenues: concept([value(k24, "2024-01-01", "2024-12-31", "23500000000"), value(q1, "2025-01-01", "2025-03-31", "5900000000")]),
        NetIncomeLoss: concept([value(k24, "2024-01-01", "2024-12-31", "904000000"), value(q1, "2025-01-01", "2025-03-31", "210000000")]),
        Assets: concept([value(k24, null, "2024-12-31", "18000000000"), value(q1, null, "2024-12-31", "18000000000"), value(q1, null, "2025-03-31", "18200000000")]),
        CashAndCashEquivalentsAtCarryingValue: concept([value(k24, null, "2024-12-31", "480000000"), value(q1, null, "2024-12-31", "480000000"), value(q1, null, "2025-03-31", "500000000")]),
        LongTermDebtCurrent: concept([value(k24, null, "2024-12-31", "541705000"), value(q1, null, "2024-12-31", "500000000"), value(q1, null, "2025-03-31", "500000000")]),
        LongTermDebtNoncurrent: concept([value(k24, null, "2024-12-31", "3742640000"), value(q1, null, "2024-12-31", "3742640000"), value(q1, null, "2025-03-31", "3750000000")]),
        ShortTermBorrowings: concept([value(q1, null, "2024-12-31", "41705000"), value(q1, null, "2025-03-31", "45000000")]),
      },
    },
  };
}

/**
 * Analog Devices fully-read debt face pattern (#807 review blocker #2): FY2024
 * 10-K reports LongTermDebtCurrent (399,636,000), CommercialPaper (547,738,000),
 * and LongTermDebtNoncurrent (6,634,626,000) — total debt 7,582,000,000. FY2025
 * 10-K repeats those unchanged and also tags ShortTermBorrowings = 947,374,000
 * (their sum) for 2024-12-31.
 */
export function fullyReadTotalFacts(cik: number): SecCompanyFacts {
  const k24 = { accn: "0000807004-25-000010", fy: 2024, fp: "FY", form: "10-K", filed: "2025-02-20" };
  const k25 = { accn: "0000807004-26-000010", fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-20" };
  const flow = (y24: string, y25: string) => concept([
    value(k24, "2024-01-01", "2024-12-31", y24),
    value(k25, "2024-01-01", "2024-12-31", y24),
    value(k25, "2025-01-01", "2025-12-31", y25),
  ]);
  const balance = (y24: string, y25: string) => concept([
    value(k24, null, "2024-12-31", y24),
    value(k25, null, "2024-12-31", y24),
    value(k25, null, "2025-12-31", y25),
  ]);
  return {
    cik,
    entityName: "Total Overlap Corp",
    facts: {
      "us-gaap": {
        Revenues: flow("9427000000", "11000000000"),
        NetIncomeLoss: flow("1635000000", "2000000000"),
        Assets: balance("48000000000", "49000000000"),
        CashAndCashEquivalentsAtCarryingValue: balance("2363000000", "2500000000"),
        ShortTermInvestments: balance("0", "0"),
        LongTermDebtCurrent: balance("399636000", "400000000"),
        CommercialPaper: balance("547738000", "500000000"),
        LongTermDebtNoncurrent: balance("6634626000", "6500000000"),
        ShortTermBorrowings: concept([value(k25, null, "2024-12-31", "947374000"), value(k25, null, "2025-12-31", "900000000")]),
      },
    },
  };
}
