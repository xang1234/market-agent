// Synthetic dossier reads for the unit tests: one company's rows as the loaders return them.
import { stableUuid } from "../src/chat-ids.ts";
import type { CompanyRead, FactRow, SectionStatus } from "../src/dossier.ts";

export const ISSUER = stableUuid("dossier-test:issuer");
export const SOURCE = stableUuid("dossier-test:source");
export const PRICE_SOURCE = stableUuid("dossier-test:price-source");
export const LISTING = stableUuid("dossier-test:listing");
export const AS_OF = "2026-09-01T00:00:00.000Z";

export function fact(metric: string, kind: FactRow["period_kind"], end: string, value: string, extra: Partial<FactRow> = {}): FactRow {
  return {
    fact_id: stableUuid(`dossier-test:fact:${metric}:${kind}:${end}`),
    source_id: SOURCE,
    metric_key: metric,
    period_kind: kind,
    period_start: null,
    period_end: end,
    fiscal_year: null,
    fiscal_period: null,
    value,
    unit: metric === "eps_diluted" ? "currency_per_share" : metric.includes("shares") ? "shares" : "currency",
    currency: metric.includes("shares") ? null : "USD",
    as_of: "2026-03-01T00:00:00.000Z",
    reported_at: "2026-02-25T00:00:00.000Z",
    ...extra,
  };
}

// A 13-week fiscal quarter ending `end` (91 days), labelled as given.
export function quarter(end: string, fiscalYear: number, fiscalPeriod: string, values: Record<string, string>): FactRow[] {
  const start = new Date(Date.parse(`${end}T00:00:00Z`) - 90 * 86_400_000).toISOString().slice(0, 10);
  return Object.entries(values).map(([metric, value]) => fact(metric, "fiscal_q", end, value, { period_start: start, fiscal_year: fiscalYear, fiscal_period: fiscalPeriod }));
}

export function year(end: string, fiscalYear: number, values: Record<string, string>): FactRow[] {
  const start = new Date(Date.parse(`${end}T00:00:00Z`) - 363 * 86_400_000).toISOString().slice(0, 10);
  return Object.entries(values).map(([metric, value]) => fact(metric, "fiscal_y", end, value, { period_start: start, fiscal_year: fiscalYear, fiscal_period: "FY" }));
}

const NOT_ON_FILE = { status: "not_on_file" } as const;

export function companyRead(facts: ReadonlyArray<FactRow>, overrides: Partial<CompanyRead> = {}): CompanyRead {
  return {
    issuer_id: ISSUER,
    company: "ACME",
    profile: { status: "ok", data: { ticker: "ACME", legal_name: "Acme Corp", cik: "12345", sector: "Technology", industry: "Semiconductors", listing_id: LISTING, exchange: "XNAS", listing_timezone: "America/New_York" } },
    facts: facts.length === 0 ? NOT_ON_FILE : { status: "ok", data: facts },
    segments: NOT_ON_FILE,
    price: NOT_ON_FILE,
    splits: null,
    perf: NOT_ON_FILE,
    guidance: NOT_ON_FILE,
    non_gaap: NOT_ON_FILE,
    insiders: NOT_ON_FILE,
    holders: NOT_ON_FILE,
    events: NOT_ON_FILE,
    filing_claims: NOT_ON_FILE,
    consensus: NOT_ON_FILE,
    ...overrides,
  };
}

// Five quarters on a 52/53-week calendar.
export const QUARTERS: FactRow[] = [
  ...quarter("2026-07-26", 2027, "Q2", { revenue: "62100000000", gross_profit: "46200000000", operating_income: "40300000000", net_income: "35400000000", net_income_consolidated: "35400000000", operating_cash_flow: "30000000000", capex: "1500000000", stock_based_compensation: "1200000000", eps_diluted: "1.43" }),
  ...quarter("2026-04-26", 2027, "Q1", { revenue: "57006000000", gross_profit: "41849000000", operating_income: "36010000000", net_income: "31910000000" }),
  ...quarter("2026-01-25", 2026, "Q4", { revenue: "46743000000", gross_profit: "33853000000", operating_income: "28440000000", net_income: "26422000000" }),
  // A label trap: Q2 FY2026 by label, though it ends three quarters before the latest.
  ...quarter("2025-10-26", 2026, "Q2", { revenue: "44062000000", gross_profit: "26668000000", operating_income: "21638000000", net_income: "18775000000" }),
  // The quarter a year before the latest, by its end date, though its label (a moved fiscal calendar) says Q1 FY2026.
  ...quarter("2025-07-27", 2026, "Q1", { revenue: "46000000000", gross_profit: "33000000000", operating_income: "28000000000", net_income: "26000000000" }),
];

export const YEARS: FactRow[] = [
  ...year("2026-01-25", 2026, { revenue: "200000000000", gross_profit: "140000000000", operating_income: "120000000000", net_income: "100000000000", net_income_consolidated: "100000000000", operating_cash_flow: "90000000000", capex: "10000000000", stock_based_compensation: "4000000000", eps_diluted: "4.00", weighted_average_diluted_shares: "25000000000" }),
  ...year("2025-01-26", 2025, { revenue: "130000000000", gross_profit: "97000000000", operating_income: "81000000000", net_income: "72000000000" }),
  fact("cash_and_equivalents", "point", "2026-01-25", "40000000000", { fiscal_year: 2026, fiscal_period: "FY" }),
  fact("long_term_debt_noncurrent", "point", "2026-01-25", "8000000000", { fiscal_year: 2026, fiscal_period: "FY" }),
  fact("shares_outstanding", "point", "2026-05-20", "24300000000", { fiscal_year: 2027, fiscal_period: "Q1", reported_at: "2026-05-25T00:00:00.000Z" }),
];

export function ok<T>(data: T): SectionStatus<T> {
  return { status: "ok", data };
}

export type YtdSpec = Readonly<{ series_ref: string; baseline_date: string; end_date: string; adjustment_basis: string }>;

export function ytdChart(specs: ReadonlyArray<YtdSpec>): Record<string, unknown> {
  const id = stableUuid(`dossier-test:chart:${specs.map((spec) => spec.series_ref).join(",")}`);
  return {
    id,
    kind: "perf_comparison",
    data_ref: { kind: "perf_comparison", id, params: { series_refs: specs.map((spec) => spec.series_ref) } },
    provenance_series_specs: specs.map(({ series_ref, baseline_date, end_date, adjustment_basis }) => ({ series_ref, adjustment_basis, window: { kind: "ytd", year: 2026, baseline_date, end_date } })),
  };
}

export function ytdCompany(name: string, seriesRef: string, percent: string, charts: ReadonlyArray<Record<string, unknown>>): CompanyRead {
  return companyRead([], {
    issuer_id: stableUuid(`dossier-test:${name}`),
    company: name,
    perf: ok({
      chart_blocks: charts,
      figures: [{ metric: "Price return", period: "the year to date", value: `${percent}%`, quantity: { kind: "fraction", value: Number(percent) / 100 }, series_ref: seriesRef, source_ids: [PRICE_SOURCE] }],
      gap: null,
      one_year: null,
    }),
  });
}
