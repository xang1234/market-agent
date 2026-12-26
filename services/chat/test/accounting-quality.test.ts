import assert from "node:assert/strict";
import test from "node:test";

import {
  accountingQualityMarkdown,
  computeAccountingQuality,
  type AccountingQualityInput,
  type QualityFigure,
} from "../src/accounting-quality.ts";
import { stableUuid } from "../src/chat-ids.ts";
import { resolveDossierCitations } from "../src/citation-resolver.ts";
import { buildTurnDossier, type BalanceFaceRead, type FactRow } from "../src/dossier.ts";
import { AS_OF, companyRead, fact, LISTING, ok, PRICE_SOURCE, quarter, year } from "./dossier-fixtures.ts";

const M = (millions: number) => `${millions}000000`;

function baseRows(): FactRow[] {
  return [
    ...year("2025-12-31", 2025, {
      revenue: M(1000),
      cost_of_revenue: M(400),
      gross_profit: M(600),
      research_and_development: M(150),
      sga_expense: M(180),
      operating_income: M(250),
      interest_expense: M(25),
      net_income: M(200),
      net_income_consolidated: M(200),
      operating_cash_flow: M(100),
      capex: M(20),
      depreciation_and_amortization: M(50),
      stock_based_compensation: M(30),
    }),
    ...year("2024-12-31", 2024, {
      revenue: M(800),
      cost_of_revenue: M(320),
      gross_profit: M(480),
      research_and_development: M(120),
      sga_expense: M(160),
      operating_income: M(200),
      interest_expense: M(20),
      net_income: M(160),
      net_income_consolidated: M(160),
      operating_cash_flow: M(180),
      capex: M(20),
      depreciation_and_amortization: M(40),
      stock_based_compensation: M(24),
    }),
    // 2025-12-31 balances
    fact("accounts_receivable", "point", "2025-12-31", M(100)),
    fact("inventory", "point", "2025-12-31", M(80)),
    fact("accounts_payable", "point", "2025-12-31", M(50)),
    fact("deferred_revenue", "point", "2025-12-31", M(260)),
    fact("total_assets", "point", "2025-12-31", M(1800)),
    fact("cash_and_equivalents", "point", "2025-12-31", M(400)),
    fact("long_term_debt_noncurrent", "point", "2025-12-31", M(1000)),
    fact("preferred_stock", "point", "2025-12-31", M(150)),
    fact("noncontrolling_interest", "point", "2025-12-31", M(50)),
    // 2024-12-31 balances
    fact("accounts_receivable", "point", "2024-12-31", M(60)),
    fact("inventory", "point", "2024-12-31", M(40)),
    fact("accounts_payable", "point", "2024-12-31", M(40)),
    fact("deferred_revenue", "point", "2024-12-31", M(200)),
    fact("total_assets", "point", "2024-12-31", M(1400)),
    fact("cash_and_equivalents", "point", "2024-12-31", M(350)),
    fact("long_term_debt_noncurrent", "point", "2024-12-31", M(900)),
  ];
}

const without = (rows: ReadonlyArray<FactRow>, metric: string, end?: string) =>
  rows.filter((row) => !(row.metric_key === metric && (end === undefined || row.period_end === end)));

const replaced = (rows: ReadonlyArray<FactRow>, metric: string, end: string, value: string, extra: Partial<FactRow> = {}) =>
  rows.map((row) => (row.metric_key === metric && row.period_end === end ? { ...row, value, ...extra } : row));

const expectValue = (figure: QualityFigure) => {
  assert.equal(figure.kind, "value", figure.kind === "declined" ? `expected value, got declined: ${figure.text}` : undefined);
  return figure;
};

const expectDeclined = (figure: QualityFigure, reasonCode: string) => {
  assert.equal(figure.kind, "declined", figure.kind === "value" ? `expected declined, got value: ${figure.display}` : undefined);
  assert.equal(figure.reason_code, reasonCode);
  return figure;
};

test("computes exact-rational working capital, accrual quality, full EV bridge, credit metrics, and red flags", () => {
  const input: AccountingQualityInput = {
    rows: baseRows(),
    market_cap: { value: M(5000), currency: "USD", price_date: "2026-05-15" },
  };
  const result = computeAccountingQuality(input);
  assert.equal(result.status, "ok");

  // Working capital & CCC (FY2025 vs FY2024):
  // DSO = 100/1000 * 365 = 36.5; prior = 60/800 * 365 = 27.375 -> delta = +9.125 days
  // DIO = 80/400 * 365 = 73; prior = 40/320 * 365 = 45.625 -> delta = +27.375 days (> 10 red flag!)
  // DPO = 50/400 * 365 = 45.625; prior = 40/320 * 365 = 45.625 -> delta = 0 days
  // CCC = 36.5 + 73 - 45.625 = 63.875; prior = 27.375 -> delta = +36.5 days
  assert.equal(expectValue(result.data.working_capital.dso).numeric_value, "36.5");
  assert.equal(expectValue(result.data.working_capital.dio).numeric_value, "73");
  assert.equal(expectValue(result.data.working_capital.dpo).numeric_value, "45.625");
  assert.equal(expectValue(result.data.working_capital.ccc).numeric_value, "63.875");
  assert.equal(expectValue(result.data.working_capital.dso_yoy_days).numeric_value, "9.125");
  assert.equal(expectValue(result.data.working_capital.dio_yoy_days).numeric_value, "27.375");
  assert.equal(expectValue(result.data.working_capital.dpo_yoy_days).numeric_value, "0");
  assert.equal(expectValue(result.data.working_capital.ccc_yoy_days).numeric_value, "36.5");

  // Earnings & accrual quality:
  // Sloan accruals = (200 - 100) / ((1400 + 1800) / 2) = 100 / 1600 = 6.25% (> +5% red flag!)
  assert.equal(expectValue(result.data.earnings_quality.sloan_accruals).numeric_value, "6.25");
  // FCF - SBC = (100 - 20) - 30 = 50M; yield = 50 / 5000 = 1%
  assert.equal(expectValue(result.data.earnings_quality.fcf_less_sbc).numeric_value, "50000000");
  assert.equal(expectValue(result.data.earnings_quality.fcf_less_sbc_yield).numeric_value, "1");
  // Incremental operating margin = (250 - 200) / (1000 - 800) = 50 / 200 = 25%
  assert.equal(expectValue(result.data.earnings_quality.incremental_operating_margin).numeric_value, "25");
  // Rule of 40 = Rev growth (25%) + FCF margin (80 / 1000 = 8%) = 33%
  assert.equal(expectValue(result.data.earnings_quality.rule_of_40).numeric_value, "33");
  // Deferred rev YoY growth = (260 - 200) / 200 = 30%; Rev growth = 25% -> spread = +5 pp
  assert.equal(expectValue(result.data.earnings_quality.deferred_rev_vs_rev_spread).numeric_value, "5");
  assert.equal(expectValue(result.data.earnings_quality.deferred_rev_vs_rev_spread).unit, "percentage_points");
  // R&D % Rev = 150 / 1000 = 15%; SG&A % Rev = 180 / 1000 = 18%
  assert.equal(expectValue(result.data.earnings_quality.rd_pct_revenue).numeric_value, "15");
  assert.equal(expectValue(result.data.earnings_quality.sga_pct_revenue).numeric_value, "18");

  // Credit & Full EV Bridge:
  // EV = 5000 + 1000 - 400 + 150 + 50 = 5800M
  assert.equal(result.data.credit_and_ev.full_ev_bridge.kind, "value");
  assert.equal(result.data.credit_and_ev.full_ev_bridge.enterprise_value.numeric_value, "5800000000");
  // The balance sheet is at the fiscal year's end, the market cap at the price's date: the bridge names both.
  assert.equal(result.data.credit_and_ev.full_ev_bridge.enterprise_value.period, "balance sheet at 2025-12-31, market cap at 2026-05-15");
  assert.equal(result.data.credit_and_ev.full_ev_bridge.market_cap.period, "at 2026-05-15");
  assert.match(expectValue(result.data.earnings_quality.fcf_less_sbc_yield).period, /, market cap at 2026-05-15$/);
  assert.equal(result.data.credit_and_ev.full_ev_bridge.preferred_stock?.numeric_value, "150000000");
  assert.equal(result.data.credit_and_ev.full_ev_bridge.noncontrolling_interest?.numeric_value, "50000000");
  assert.deepEqual(result.data.credit_and_ev.full_ev_bridge.unverified_lines, []);
  // Net Debt / EBITDA = (1000 - 400) / (250 + 50) = 600 / 300 = 2x
  assert.equal(expectValue(result.data.credit_and_ev.net_debt_to_ebitda).numeric_value, "2");
  // Interest Coverage = 250 / 25 = 10x
  assert.equal(expectValue(result.data.credit_and_ev.interest_coverage).numeric_value, "10");

  // Warnings: DIO jumped +27.38 days (> 10), Sloan accruals 6.25% (> 5%); DSO jumped +9.13 days (not flagged)
  assert.deepEqual(
    result.data.warnings.map((w) => w.code).sort((a, b) => a.localeCompare(b)),
    ["dio_jump", "high_sloan_accruals"],
  );

  // Markdown output contains every section and red-flag callout
  const md = accountingQualityMarkdown(result.data).join("\n");
  assert.match(md, /Working capital & cash conversion cycle/u);
  assert.match(md, /DSO.*36\.50 days/u);
  assert.match(md, /CCC.*63\.88 days/u);
  assert.match(md, /Sloan accruals.*6\.25%/u);
  assert.match(md, /Full enterprise value bridge.*\$5\.80B/u);
  assert.match(md, /Net debt \/ EBITDA.*2\.00x/u);
  assert.match(md, /Interest coverage.*10\.00x/u);
  assert.match(md, /RED FLAG/u);
});

test("interest coverage names a narrower interest concept in its label and formula", () => {
  for (const [scope, name] of [["debt_interest_expense", /interest on debt only/u], ["nonoperating_interest_expense", /nonoperating/u]] as const) {
    const rows = replaced(baseRows(), "interest_expense", "2025-12-31", M(25), { concept_scopes: [scope] });
    const result = computeAccountingQuality({ rows });
    assert.equal(result.status, "ok");
    if (result.status !== "ok") return;
    const coverage = expectValue(result.data.credit_and_ev.interest_coverage);
    assert.equal(coverage.kind === "value" ? coverage.numeric_value : null, "10");
    assert.match(coverage.kind === "value" ? coverage.formula : "", name, scope);
    assert.match(coverage.kind === "value" ? coverage.label ?? "" : "", name, scope);
    assert.match(accountingQualityMarkdown(result.data).join("\n"), new RegExp(`- Interest coverage \\(operating income / [^)]*${name.source}`, "u"), scope);
  }
  const plain = computeAccountingQuality({ rows: baseRows() });
  assert.match(plain.status === "ok" ? accountingQualityMarkdown(plain.data).join("\n") : "", /- Interest coverage \(operating income \/ interest expense\) \(FY2025\): 10\.00x/u);
});

test("red-flag thresholds are strict (> 10 days for DSO/DIO and > +5% for Sloan accruals)", () => {
  // Construct exact boundary: DSO delta = exactly +10 days, DIO delta = 0, Sloan accruals = exactly +5%.
  // Rev = 365M -> 1M AR = 1 day DSO. 2024 AR = 20M (20d), 2025 AR = 30M (30d) -> delta = +10d (no flag).
  // Avg assets = 1000M, NI = 150M, OCF = 100M -> Sloan = 50/1000 = 5.00% (no flag).
  const boundary: FactRow[] = [
    ...year("2025-12-31", 2025, { revenue: M(365), cost_of_revenue: M(365), net_income: M(150), operating_cash_flow: M(100) }),
    ...year("2024-12-31", 2024, { revenue: M(365), cost_of_revenue: M(365) }),
    fact("accounts_receivable", "point", "2025-12-31", M(30)),
    fact("accounts_receivable", "point", "2024-12-31", M(20)),
    fact("inventory", "point", "2025-12-31", M(20)),
    fact("inventory", "point", "2024-12-31", M(20)),
    fact("total_assets", "point", "2025-12-31", M(1000)),
    fact("total_assets", "point", "2024-12-31", M(1000)),
  ];
  const atEdge = computeAccountingQuality({ rows: boundary });
  assert.equal(atEdge.status, "ok");
  assert.equal(expectValue(atEdge.data.working_capital.dso_yoy_days).numeric_value, "10");
  assert.equal(expectValue(atEdge.data.earnings_quality.sloan_accruals).numeric_value, "5");
  assert.deepEqual(atEdge.data.warnings, []);

  // Push DSO to 30.01M (+10.01d) and NI to 150.1M (5.01%) -> both flags trigger!
  const overEdge = computeAccountingQuality({
    rows: replaced(replaced(boundary, "accounts_receivable", "2025-12-31", "30010000"), "net_income", "2025-12-31", "150100000"),
  });
  assert.equal(overEdge.status, "ok");
  assert.deepEqual(
    overEdge.data.warnings.map((w) => w.code).sort((a, b) => a.localeCompare(b)),
    ["dso_jump", "high_sloan_accruals"],
  );
});

test("working capital uses LTM flows when a newer quarter has balance-sheet lines and four quarters of flows", () => {
  const rows: FactRow[] = [
    // FY2025 ended 2025-12-31; Q1 2026 ended 2026-03-31 -> LTM = FY2025 + Q1 2026 - Q1 2025
    ...year("2025-12-31", 2025, { revenue: M(1000), cost_of_revenue: M(500) }),
    ...quarter("2025-03-31", 2025, "Q1", { revenue: M(200), cost_of_revenue: M(100) }),
    ...quarter("2026-03-31", 2026, "Q1", { revenue: M(295), cost_of_revenue: "147500000" }),
    // LTM rev = 1095M (3M/day), LTM COGS = 547.5M (1.5M/day)
    fact("accounts_receivable", "point", "2026-03-31", M(90)),
    fact("inventory", "point", "2026-03-31", M(60)),
    fact("accounts_payable", "point", "2026-03-31", M(45)),
  ];
  const result = computeAccountingQuality({ rows });
  assert.equal(result.status, "ok");
  assert.equal(result.data.working_capital.period_end, "2026-03-31");
  assert.equal(result.data.working_capital.flow_basis, "LTM");
  // DSO = 90 / 1095 * 365 = 30; DIO = 60 / 547.5 * 365 = 40; DPO = 45 / 547.5 * 365 = 30; CCC = 40
  assert.equal(expectValue(result.data.working_capital.dso).numeric_value, "30");
  assert.equal(expectValue(result.data.working_capital.dio).numeric_value, "40");
  assert.equal(expectValue(result.data.working_capital.dpo).numeric_value, "30");
  assert.equal(expectValue(result.data.working_capital.ccc).numeric_value, "40");
});

test("missing balance-sheet lines are never treated as zero: CCC declines on missing inventory, and the EV bridge's own label names the preferred and NCI lines it leaves out", () => {
  const noInvOrMinority = without(without(without(baseRows(), "inventory", "2025-12-31"), "preferred_stock"), "noncontrolling_interest");
  const result = computeAccountingQuality({
    rows: noInvOrMinority,
    market_cap: { value: M(5000), currency: "USD", price_date: "2026-05-15" },
  });
  assert.equal(result.status, "ok");
  expectDeclined(result.data.working_capital.dio, "missing_input");
  const cccDecline = expectDeclined(result.data.working_capital.ccc, "missing_input");
  assert.match(cccDecline.text, /DIO/u);

  // No balance-sheet read proves preferred stock or NCI absent, so neither counts as zero: the figure is the EV without
  // them (5,000 + 1,000 - 400), and its own label, formula and markdown line say which lines it leaves out.
  const bridge = result.data.credit_and_ev.full_ev_bridge;
  assert.equal(bridge.kind, "value");
  if (bridge.kind !== "value") return;
  assert.deepEqual(bridge.unverified_lines, ["preferred_stock", "noncontrolling_interest"]);
  assert.equal(bridge.preferred_stock, null);
  assert.equal(bridge.noncontrolling_interest, null);
  assert.equal(bridge.enterprise_value.numeric_value, "5600000000");
  assert.equal(bridge.enterprise_value.label, "Enterprise value excluding preferred stock and noncontrolling interest (not on file)");
  assert.match(bridge.enterprise_value.formula, /leaves out preferred stock and noncontrolling interest, not on file$/u);
  const md = accountingQualityMarkdown(result.data).join("\n");
  assert.doesNotMatch(md, /Full enterprise value bridge/u);
  assert.match(md, /- Enterprise value excluding preferred stock and noncontrolling interest \(not on file\) \(balance sheet at 2025-12-31, market cap at 2026-05-15\): \$5\.60B/u);
  assert.match(md, /Preferred stock at 2025-12-31 is not on file.*not assumed zero/u);

  // One line on file: the label names only the other.
  const nciOnly = computeAccountingQuality({ rows: without(baseRows(), "preferred_stock"), market_cap: { value: M(5000), currency: "USD", price_date: "2026-05-15" } });
  const nciBridge = nciOnly.status === "ok" ? nciOnly.data.credit_and_ev.full_ev_bridge : null;
  assert.equal(nciBridge?.kind === "value" ? nciBridge.enterprise_value.label : null, "Enterprise value excluding preferred stock (not on file)");
  assert.equal(nciBridge?.kind === "value" ? nciBridge.enterprise_value.numeric_value : null, "5650000000");

  // Explicit zero inventory computes DIO = 0 and CCC = DSO - DPO cleanly.
  const zeroInv = replaced(baseRows(), "inventory", "2025-12-31", "0");
  const zeroRes = computeAccountingQuality({ rows: zeroInv });
  assert.equal(zeroRes.status, "ok");
  assert.equal(expectValue(zeroRes.data.working_capital.dio).numeric_value, "0");
  assert.equal(expectValue(zeroRes.data.working_capital.ccc).numeric_value, "-9.125");
});

test("deferred_rev_vs_rev_spread falls back to RPO when deferred_revenue is not on file", () => {
  const rows = [
    ...without(baseRows(), "deferred_revenue"),
    fact("remaining_performance_obligations", "point", "2025-12-31", M(1400)),
    fact("remaining_performance_obligations", "point", "2024-12-31", M(1000)),
  ];
  const result = computeAccountingQuality({ rows });
  assert.equal(result.status, "ok");
  // RPO growth = 40%, Rev growth = 25% -> spread = +15 pp
  const spread = expectValue(result.data.earnings_quality.deferred_rev_vs_rev_spread);
  assert.equal(spread.numeric_value, "15");
  assert.match(spread.formula, /remaining performance obligations/iu);
});

test("explicit decline reasons cover missing inputs, zero/nonpositive denominators, currency mismatches, and withheld debt", () => {
  // Flat revenue declines incremental operating margin with zero_denominator
  const flatRev = replaced(baseRows(), "revenue", "2025-12-31", M(800));
  const flatRes = computeAccountingQuality({ rows: flatRev });
  assert.equal(flatRes.status, "ok");
  expectDeclined(flatRes.data.earnings_quality.incremental_operating_margin, "zero_denominator");

  // Missing D&A declines Net Debt / EBITDA (never treats D&A as 0)
  const noDa = without(baseRows(), "depreciation_and_amortization", "2025-12-31");
  const noDaRes = computeAccountingQuality({ rows: noDa });
  assert.equal(noDaRes.status, "ok");
  expectDeclined(noDaRes.data.credit_and_ev.net_debt_to_ebitda, "missing_input");

  // Non-positive interest expense declines interest coverage
  const zeroInterest = replaced(baseRows(), "interest_expense", "2025-12-31", "0");
  const zeroIntRes = computeAccountingQuality({ rows: zeroInterest });
  assert.equal(zeroIntRes.status, "ok");
  expectDeclined(zeroIntRes.data.credit_and_ev.interest_coverage, "nonpositive_denominator");

  // Missing opening total_assets declines Sloan accruals
  const noOpeningAssets = without(baseRows(), "total_assets", "2024-12-31");
  const noOpenRes = computeAccountingQuality({ rows: noOpeningAssets });
  assert.equal(noOpenRes.status, "ok");
  expectDeclined(noOpenRes.data.earnings_quality.sloan_accruals, "missing_input");

  // Currency mismatch declines affected metric cleanly
  const euroAr = replaced(baseRows(), "accounts_receivable", "2025-12-31", M(100), { currency: "EUR" });
  const euroRes = computeAccountingQuality({ rows: euroAr });
  assert.equal(euroRes.status, "ok");
  expectDeclined(euroRes.data.working_capital.dso, "incompatible_currency");

  // Withheld debt from an unread balance-sheet face declines both Full EV Bridge and Net Debt / EBITDA
  const unreadFace: BalanceFaceRead = {
    period_end: "2025-12-31",
    source_id: stableUuid("aq-test:10-K"),
    evidence_ref: "https://www.sec.gov/Archives/edgar/data/1/000000000026000001/MetaLinks.json",
    evidence_hash: "a".repeat(64),
    statement_role: "http://acme.example/role/BalanceSheet",
    unread_debt_lines: ["NotesPayableCurrent"],
    off_face_debt_lines: [],
    finance_lease_lines: {},
    unread_debt_amounts: null,
    liabilities_ceiling: null,
    failure: null,
    reported_at: "2026-02-25T00:00:00.000Z",
    observed_at: "2026-02-26T00:00:00.000Z",
  };
  const withheld = computeAccountingQuality({
    rows: baseRows(),
    market_cap: { value: M(5000), currency: "USD", price_date: "2026-05-15" },
    balance_faces: ok([unreadFace]),
  });
  assert.equal(withheld.status, "ok");
  assert.equal(withheld.data.credit_and_ev.full_ev_bridge.kind, "declined");
  assert.equal(withheld.data.credit_and_ev.full_ev_bridge.reason_code, "absence_unverified");
  expectDeclined(withheld.data.credit_and_ev.net_debt_to_ebitda, "absence_unverified");
});

test("the full EV bridge takes the balance sheet the valuation's LTM EV takes, and names it and the market cap's date", () => {
  // A December filer read after its first quarter: the valuation's LTM EV is on the 2026-03-31 balance sheet.
  const rows = [
    ...baseRows(),
    ...quarter("2026-03-31", 2026, "Q1", { revenue: M(300) }),
    ...quarter("2025-03-31", 2025, "Q1", { revenue: M(250) }),
    fact("cash_and_equivalents", "point", "2026-03-31", M(500), { fiscal_year: 2026, fiscal_period: "Q1" }),
    fact("long_term_debt_noncurrent", "point", "2026-03-31", M(900), { fiscal_year: 2026, fiscal_period: "Q1" }),
    fact("preferred_stock", "point", "2026-03-31", M(150), { fiscal_year: 2026, fiscal_period: "Q1" }),
    fact("noncontrolling_interest", "point", "2026-03-31", M(60), { fiscal_year: 2026, fiscal_period: "Q1" }),
    fact("shares_outstanding", "point", "2026-07-20", "100000000", { fiscal_year: 2026, fiscal_period: "Q2", reported_at: "2026-07-25T00:00:00.000Z" }),
  ];
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead(rows, {
      price: ok({ value: "50", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "price_observation", as_filed_on: null, currency: "USD" }),
      splits: { status: "ok", listing_id: LISTING, timezone: "America/New_York", checked_at: AS_OF, splits: [] },
    })],
  });
  const [company] = dossier.companies;
  assert.equal(company!.valuation.status, "ok");
  if (company!.valuation.status !== "ok") return;
  const evToLtmRevenue = dossier.entries.get(company!.valuation.data.values.ev_to_ltm_revenue!);
  assert.match(evToLtmRevenue && evToLtmRevenue.kind !== "claim" ? evToLtmRevenue.label : "", /to 2026-03-31; balance sheet 2026-03-31\)/u);
  assert.equal(company!.valuation.data.ltm_ev_balance_date, "2026-03-31");
  assert.equal(company!.accounting_quality.status, "ok");
  if (company!.accounting_quality.status !== "ok") return;
  const bridge = company!.accounting_quality.data.data.credit_and_ev.full_ev_bridge;
  assert.equal(bridge.kind, "value");
  if (bridge.kind !== "value") return;
  // 5,000M market cap + 900M debt - 500M cash + 150M preferred + 60M NCI, all at 2026-03-31.
  assert.equal(bridge.enterprise_value.numeric_value, "5610000000");
  assert.equal(bridge.enterprise_value.period, "balance sheet at 2026-03-31, market cap at 2026-08-31");
  assert.equal(bridge.total_debt.period, "at 2026-03-31");
});

test("the full EV bridge's entries are sealed on the bridge's balance sheet, so citing them at the fiscal year's end attaches nothing", () => {
  // A January filer read after its second quarter: the fiscal year ends 2026-01-25, the LTM EV's balance sheet is 2026-07-26.
  const ends: Record<string, string> = { "2025-12-31": "2026-01-25", "2024-12-31": "2025-01-26" };
  const fiscalYear = (rows: FactRow[]) => rows.map((row) => ({
    ...row,
    period_end: ends[row.period_end!]!,
    period_start: row.period_start === null ? null : new Date(Date.parse(`${ends[row.period_end!]!}T00:00:00Z`) - 363 * 86_400_000).toISOString().slice(0, 10),
    fiscal_year: row.fiscal_year === null ? null : row.fiscal_year + 1,
  }));
  const q2 = { fiscal_year: 2027, fiscal_period: "Q2" };
  const rows = [
    ...fiscalYear(baseRows()),
    ...quarter("2026-04-26", 2027, "Q1", { revenue: M(280) }),
    ...quarter("2026-07-26", 2027, "Q2", { revenue: M(300) }),
    ...quarter("2025-04-27", 2026, "Q1", { revenue: M(230) }),
    ...quarter("2025-07-27", 2026, "Q2", { revenue: M(250) }),
    fact("cash_and_equivalents", "point", "2026-07-26", M(500), q2),
    fact("long_term_debt_noncurrent", "point", "2026-07-26", M(900), q2),
    fact("preferred_stock", "point", "2026-07-26", M(150), q2),
    fact("noncontrolling_interest", "point", "2026-07-26", M(60), q2),
    fact("shares_outstanding", "point", "2026-08-20", "100000000", { ...q2, reported_at: "2026-08-26T00:00:00.000Z" }),
  ];
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead(rows, {
      price: ok({ value: "50", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "price_observation", as_filed_on: null, currency: "USD" }),
      splits: { status: "ok", listing_id: LISTING, timezone: "America/New_York", checked_at: AS_OF, splits: [] },
    })],
  });
  const [company] = dossier.companies;
  assert.ok(company!.valuation.status === "ok" && company!.accounting_quality.status === "ok");
  assert.equal(company!.valuation.data.ltm_ev_balance_date, "2026-07-26");
  const { data, ids } = company!.accounting_quality.data;
  assert.equal(data.period_end, "2026-01-25");
  const bridge = data.credit_and_ev.full_ev_bridge;
  assert.ok(bridge.kind === "value", bridge.kind === "declined" ? bridge.text : "");
  assert.equal(bridge.total_debt.period, "at 2026-07-26");
  assert.equal(ids["credit_and_ev.full_ev_bridge.market_cap"], company!.valuation.data.values.market_cap, "market cap is the valuation's, at its price date");
  for (const line of ["enterprise_value", "total_debt", "cash_and_investments", "preferred_stock", "noncontrolling_interest"]) {
    const tag = ids[`credit_and_ev.full_ev_bridge.${line}`]!;
    const entry = dossier.entries.get(tag);
    assert.equal(entry?.kind === "derived" ? entry.period_end : undefined, "2026-07-26", line);
    assert.deepEqual(resolveDossierCitations(`As of 2026-01-25 [${tag}].`, dossier).provenance_fact_refs, [], `${line} is not as of the fiscal year's end`);
    assert.notDeepEqual(resolveDossierCitations(`As of 2026-07-26 [${tag}].`, dossier).provenance_fact_refs, [], `${line} is as of the bridge's balance sheet`);
  }
});

test("matches prior periods by end date (not fiscal label) and is invariant to FactRow arrival order", () => {
  // Relabel 2024-12-31 as fiscal_year 2023 (moved fiscal calendar): must still match as prior year by end date!
  const relabeled = baseRows().map((row) =>
    row.period_end === "2024-12-31" && row.period_kind === "fiscal_y" ? { ...row, fiscal_year: 2023 } : row,
  );
  const relabeledRes = computeAccountingQuality({ rows: relabeled, market_cap: { value: M(5000), currency: "USD", price_date: "2026-05-15" } });
  assert.equal(relabeledRes.status, "ok");
  assert.equal(expectValue(relabeledRes.data.earnings_quality.incremental_operating_margin).numeric_value, "25");
  assert.equal(expectValue(relabeledRes.data.working_capital.dso_yoy_days).numeric_value, "9.125");

  // Arrival-order independence
  const original = baseRows();
  const baseline = accountingQualityMarkdown(
    (computeAccountingQuality({ rows: original, market_cap: { value: M(5000), currency: "USD", price_date: "2026-05-15" } }) as { status: "ok"; data: never }).data,
  );
  const orders = [
    [...original].reverse(),
    [...original].sort((a, b) => a.fact_id.localeCompare(b.fact_id)),
    [...original].sort((a, b) => b.metric_key.localeCompare(a.metric_key) || a.fact_id.localeCompare(b.fact_id)),
  ];
  for (const rows of orders) {
    const res = computeAccountingQuality({ rows, market_cap: { value: M(5000), currency: "USD", price_date: "2026-05-15" } });
    assert.equal(res.status, "ok");
    assert.deepEqual(accountingQualityMarkdown(res.data), baseline);
  }
});
