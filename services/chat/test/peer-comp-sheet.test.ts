import assert from "node:assert/strict";
import test from "node:test";

import { stableUuid } from "../src/chat-ids.ts";
import { resolveDossierCitations } from "../src/citation-resolver.ts";
import { buildTurnDossier, type CompanyRead, type FactRow } from "../src/dossier.ts";
import { buildPeerCompSheet, renderPeerCompSheetMarkdown, tagPeerCompSheet } from "../src/peer-comp-sheet.ts";
import { auditAnswerProse, knownFigures } from "../src/prose-audit.ts";
import { AS_OF, companyRead, fact, ok, PRICE_SOURCE, QUARTERS, quarter, year, YEARS } from "./dossier-fixtures.ts";

function makeIssuer(
  ticker: string,
  opts: Readonly<{
    fyEnd: string;
    priorFyEnd: string;
    qEnd?: string;
    revenue: string;
    priorRevenue: string;
    grossProfit: string;
    operatingIncome: string;
    da?: string;
    netIncome: string;
    ocf: string;
    capex: string;
    eps: string;
    shares: string;
    cash: string;
    debt: string;
    equity: string;
    priorEquity: string;
    tax: string;
    pretax: string;
    price: string;
    extra?: ReadonlyArray<FactRow>;
  }>,
): CompanyRead {
  const issuerId = stableUuid(`peer-comp-test:${ticker}`);
  const sourceId = stableUuid(`peer-comp-test:source:${ticker}`);
  const listingId = stableUuid(`peer-comp-test:listing:${ticker}`);
  const withSrc = (rows: FactRow[]): FactRow[] => rows.map((row) => ({
    ...row,
    fact_id: stableUuid(`peer-comp-test:fact:${ticker}:${row.metric_key}:${row.period_kind}:${row.period_end}`),
    source_id: sourceId,
  }));

  const fyRows = withSrc([
    ...year(opts.fyEnd, 2026, {
      revenue: opts.revenue,
      gross_profit: opts.grossProfit,
      operating_income: opts.operatingIncome,
      ...(opts.da ? { depreciation_and_amortization: opts.da } : {}),
      net_income: opts.netIncome,
      net_income_consolidated: opts.netIncome,
      operating_cash_flow: opts.ocf,
      capex: opts.capex,
      eps_diluted: opts.eps,
      weighted_average_diluted_shares: opts.shares,
      income_tax_expense: opts.tax,
      pretax_income: opts.pretax,
    }),
    ...year(opts.priorFyEnd, 2025, {
      revenue: opts.priorRevenue,
      operating_income: opts.operatingIncome,
      income_tax_expense: opts.tax,
      pretax_income: opts.pretax,
    }),
    fact("cash_and_equivalents", "point", opts.fyEnd, opts.cash, { fiscal_year: 2026, fiscal_period: "FY" }),
    fact("total_debt", "point", opts.fyEnd, opts.debt, { fiscal_year: 2026, fiscal_period: "FY" }),
    fact("total_equity", "point", opts.fyEnd, opts.equity, { fiscal_year: 2026, fiscal_period: "FY" }),
    fact("cash_and_equivalents", "point", opts.priorFyEnd, opts.cash, { fiscal_year: 2025, fiscal_period: "FY" }),
    fact("total_debt", "point", opts.priorFyEnd, opts.debt, { fiscal_year: 2025, fiscal_period: "FY" }),
    fact("total_equity", "point", opts.priorFyEnd, opts.priorEquity, { fiscal_year: 2025, fiscal_period: "FY" }),
    fact("shares_outstanding", "point", "2026-07-01", opts.shares, { fiscal_year: 2026, fiscal_period: "Q2", reported_at: "2026-07-15T00:00:00.000Z" }),
    ...(opts.qEnd
      ? quarter(opts.qEnd, 2026, "Q4", {
          revenue: String(BigInt(opts.revenue) / 4n),
          gross_profit: String(BigInt(opts.grossProfit) / 4n),
          operating_income: String(BigInt(opts.operatingIncome) / 4n),
        })
      : []),
    ...(opts.extra ?? []),
  ]);

  return companyRead(fyRows, {
    issuer_id: issuerId,
    company: ticker,
    profile: ok({
      ticker,
      legal_name: `${ticker} Corp`,
      cik: "00001",
      sector: "Technology",
      industry: "Semiconductors",
      listing_id: listingId,
      exchange: "XNAS",
      listing_timezone: "America/New_York",
    }),
    price: ok({
      value: opts.price,
      trade_date: "2026-08-31",
      source_id: PRICE_SOURCE,
      kind: "price_observation",
      as_filed_on: null,
      currency: "USD",
    }),
    splits: { status: "ok", listing_id: listingId, timezone: "America/New_York", checked_at: AS_OF, splits: [] },
  });
}

type Ends = Readonly<Record<"ALPHA" | "BETA" | "GAMMA", readonly [fyEnd: string, priorFyEnd: string]>>;
// Fiscal years ending months apart, as filed when no quarter is on file.
const STAGGERED: Ends = { ALPHA: ["2026-06-30", "2025-06-30"], BETA: ["2026-01-25", "2025-01-26"], GAMMA: ["2025-12-31", "2024-12-31"] };
// Fiscal years ending within 45 days of ALPHA's.
const ALIGNED: Ends = { ALPHA: ["2026-06-30", "2025-06-30"], BETA: ["2026-07-26", "2025-07-27"], GAMMA: ["2026-06-30", "2025-06-30"] };

function buildThreePeerDossier(ends: Ends = ALIGNED, extra: Partial<Record<keyof Ends, ReadonlyArray<FactRow>>> = {}) {
  // Three companies with staggered fiscal calendars (>45 days apart!):
  // ALPHA: FY ends 2026-06-30 (subject)
  //   Rev=100B (prior 80B -> +25% YoY), GP=60B (60%), OI=40B (40%), D&A=10B -> EBITDA=50B,
  //   OCF=40B, CapEx=10B -> FCF=30B (FCF margin 30%), EPS=4.00, Shares=10B, Price=$100 -> MktCap=1000B,
  //   Cash=100B, Debt=0 -> NetCash=100B, EV=900B.
  //   EV/Rev=9x, EV/EBITDA=18x, EV/EBIT=22.5x, EV/FCF=30x, P/E=25x, FCF Yield=30/1000=3.00%.
  // BETA: FY ends 2026-07-26 aligned, 2026-01-25 staggered (~5 months offset from ALPHA)
  //   Rev=50B (prior 40B -> +25% YoY), GP=35B (70%), OI=25B (50%), D&A=5B -> EBITDA=30B,
  //   OCF=25B, CapEx=5B -> FCF=20B (FCF margin 40%), EPS=5.00, Shares=5B, Price=$100 -> MktCap=500B,
  //   Cash=50B, Debt=50B -> NetCash=0, EV=500B.
  //   EV/Rev=10x, EV/EBITDA=16.666...x, EV/EBIT=20x, EV/FCF=25x, P/E=20x, FCF Yield=20/500=4.00%.
  // GAMMA: FY ends 2026-06-30 aligned, 2025-12-31 staggered (~6 months offset from ALPHA), NO D&A (to test explicit missing EV/EBITDA)
  //   Rev=200B (prior 200B -> 0% YoY), GP=100B (50%), OI=40B (20%), no D&A,
  //   OCF=50B, CapEx=10B -> FCF=40B (FCF margin 20%), EPS=2.00, Shares=20B, Price=$30 -> MktCap=600B,
  //   Cash=0, Debt=200B -> NetCash=-200B, EV=800B.
  //   EV/Rev=4x, EV/EBITDA=missing, EV/EBIT=20x, EV/FCF=20x, P/E=15x, FCF Yield=40/600=6.67%.
  return buildTurnDossier({
    as_of: AS_OF,
    companies: [
      makeIssuer("ALPHA", {
        fyEnd: ends.ALPHA[0], priorFyEnd: ends.ALPHA[1], extra: extra.ALPHA,
        revenue: "100000000000", priorRevenue: "80000000000",
        grossProfit: "60000000000", operatingIncome: "40000000000", da: "10000000000",
        netIncome: "32000000000", ocf: "40000000000", capex: "10000000000",
        eps: "4.00", shares: "10000000000", cash: "100000000000", debt: "0",
        equity: "200000000000", priorEquity: "200000000000", tax: "8000000000", pretax: "40000000000", price: "100",
      }),
      makeIssuer("BETA", {
        fyEnd: ends.BETA[0], priorFyEnd: ends.BETA[1], extra: extra.BETA,
        revenue: "50000000000", priorRevenue: "40000000000",
        grossProfit: "35000000000", operatingIncome: "25000000000", da: "5000000000",
        netIncome: "20000000000", ocf: "25000000000", capex: "5000000000",
        eps: "5.00", shares: "5000000000", cash: "50000000000", debt: "50000000000",
        equity: "100000000000", priorEquity: "100000000000", tax: "5000000000", pretax: "25000000000", price: "100",
      }),
      makeIssuer("GAMMA", {
        fyEnd: ends.GAMMA[0], priorFyEnd: ends.GAMMA[1], extra: extra.GAMMA,
        revenue: "200000000000", priorRevenue: "200000000000",
        grossProfit: "100000000000", operatingIncome: "40000000000",
        netIncome: "30000000000", ocf: "50000000000", capex: "10000000000",
        eps: "2.00", shares: "20000000000", cash: "0", debt: "200000000000",
        equity: "200000000000", priorEquity: "200000000000", tax: "10000000000", pretax: "40000000000", price: "30",
      }),
    ],
  });
}

test("buildPeerCompSheet: discloses fiscal ends more than 45 days apart and leaves those figures out of every peer statistic", () => {
  const sheet = buildPeerCompSheet(buildThreePeerDossier(STAGGERED), { target: "ALPHA" });
  assert.equal(sheet.status, "ok");

  const meta = (name: string) => sheet.companies.find((c) => c.company === name)!;
  assert.equal(meta("ALPHA").ltm_end_date, "2026-06-30");
  assert.equal(meta("ALPHA").calendar_offset_months, 0);
  assert.equal(meta("BETA").ltm_end_date, "2026-01-25");
  assert.equal(meta("BETA").calendar_offset_months, -5);
  assert.equal(meta("GAMMA").ltm_end_date, "2025-12-31");
  assert.equal(meta("GAMMA").calendar_offset_months, -6);
  assert.match(sheet.calendar_disclosure!, /months apart/u);

  // BETA (156 days) and GAMMA (181 days) are more than 45 days from ALPHA's 2026-06-30: no peer statistic spans them.
  const opMargin = sheet.metrics.find((m) => m.key === "ltm_operating_margin")!;
  assert.equal(opMargin.cells.filter((c) => c.status === "ok").length, 3, "each company's own figure is still shown");
  assert.deepEqual(opMargin.cells.map((c) => c.status === "ok" ? [c.company, c.in_statistics, c.reference_end] : [c.company]), [
    ["ALPHA", true, "2026-06-30"], ["BETA", false, "2026-06-30"], ["GAMMA", false, "2026-06-30"],
  ], "each figure says whether the statistics count it, and the end it was compared with");
  assert.equal(opMargin.peer_median, null);
  assert.equal(opMargin.peer_mean, null);
  assert.equal(opMargin.subject_vs_peer_median, null);
  assert.equal(opMargin.subject_percentile_rank, null);
  assert.equal(opMargin.all_group_median?.numeric_value, "40", "only ALPHA's own figure is at the reference end");
  assert.match(opMargin.note ?? "", /2 of 3 figures left out .*more than 45 days from the reference end 2026-06-30 \(BETA 2026-01-25, GAMMA 2025-12-31\)/u);
});

test("buildPeerCompSheet: exact peer stats over fiscal ends within 45 days", () => {
  const dossier = buildThreePeerDossier(ALIGNED);
  const sheet = buildPeerCompSheet(dossier, { target: "ALPHA" });
  assert.equal(sheet.status, "ok");
  assert.equal(sheet.target, "ALPHA");
  assert.equal(sheet.companies.length, 3);
  assert.equal(sheet.calendar_disclosure, null);
  assert.ok(sheet.metrics.every((m) => m.note === undefined), "no figure is left out");

  // Check explicit null + reason for missing EV/LTM EBITDA on GAMMA
  const ebitdaRow = sheet.metrics.find((m) => m.key === "ev_to_ltm_ebitda")!;
  const gammaEbitda = ebitdaRow.cells.find((c) => c.company === "GAMMA")!;
  assert.equal(gammaEbitda.status, "missing");
  assert.equal(gammaEbitda.value, null);
  assert.ok(gammaEbitda.reason.length > 0);

  // Operating margin: ALPHA=40%, BETA=50%, GAMMA=20%
  // Peer median (BETA, GAMMA) = (50 + 20) / 2 = 35%
  // All-group median (20, 40, 50) = 40%
  // Subject vs peer median spread = 40 - 35 = +5.00 pp
  // Percentile rank of ALPHA (40 in [20, 40, 50]) = 50%
  const opMargin = sheet.metrics.find((m) => m.key === "ltm_operating_margin")!;
  assert.equal(opMargin.peer_median?.numeric_value, "35");
  assert.equal(opMargin.all_group_median?.numeric_value, "40");
  assert.equal(opMargin.peer_mean?.numeric_value, "35");
  assert.equal(opMargin.subject_vs_peer_median?.spread_pp?.numeric_value, "5");
  assert.equal(opMargin.subject_vs_peer_median?.spread_pp?.value_text, "5.00 pp");
  assert.equal(opMargin.subject_percentile_rank?.numeric_value, "50");

  // EV/LTM FCF: ALPHA=30x, BETA=25x, GAMMA=20x
  // Peer median (BETA, GAMMA) = 22.5x; All-group median = 25x
  // Subject spread = +7.50x turns; premium = (30 - 22.5) / 22.5 * 100 = 33.3333333333%
  // Percentile rank of ALPHA (highest of 3) = 100%
  const evFcf = sheet.metrics.find((m) => m.key === "ev_to_ltm_fcf")!;
  assert.equal(evFcf.peer_median?.numeric_value, "22.5");
  assert.equal(evFcf.all_group_median?.numeric_value, "25");
  assert.equal(evFcf.subject_vs_peer_median?.spread_turns?.numeric_value, "7.5");
  assert.equal(evFcf.subject_vs_peer_median?.premium_discount_pct?.value_text, "33.33%");
  assert.equal(evFcf.subject_percentile_rank?.numeric_value, "100");

  // FCF Yield: ALPHA=3%, BETA=4%, GAMMA=6.6667% -> ALPHA is lowest (0th percentile)
  const fcfYield = sheet.metrics.find((m) => m.key === "fcf_yield")!;
  assert.equal(fcfYield.cells.find((c) => c.company === "ALPHA")?.value?.numeric_value, "3");
  assert.equal(fcfYield.subject_percentile_rank?.numeric_value, "0");

  // LTM FCF Margin: ALPHA=30%, BETA=40%, GAMMA=20%
  const fcfMargin = sheet.metrics.find((m) => m.key === "ltm_fcf_margin")!;
  const alphaFcfMargin = fcfMargin.cells.find((c) => c.company === "ALPHA")!;
  assert.equal(alphaFcfMargin.value?.numeric_value, "30");
  assert.equal(alphaFcfMargin.status === "ok" ? alphaFcfMargin.period : null, "FY ended 2026-06-30", "both operands are FY: the label says so");
  assert.equal(fcfMargin.peer_median?.numeric_value, "30");

  // ROIC: ALPHA NOPAT = 32B, IC = 200B + 0 - 100B = 100B -> ROIC = 32%
  const roic = sheet.metrics.find((m) => m.key === "roic")!;
  assert.equal(roic.cells.find((c) => c.company === "ALPHA")?.value?.numeric_value, "32");
});

test("tagPeerCompSheet + renderPeerCompSheetMarkdown: tags every figure cleanly and passes citation-resolver & prose-audit", () => {
  const dossier = buildThreePeerDossier();
  const sheet = buildPeerCompSheet(dossier, { target: "ALPHA" });
  assert.equal(sheet.status, "ok");

  const tagged = tagPeerCompSheet(dossier, sheet);
  const markdown = renderPeerCompSheetMarkdown(tagged.sheet);
  assert.match(markdown, /\| Metric \| ALPHA \| BETA \| GAMMA \| Peer Median \| Peer Mean \| All-Group Median \|/u);
  assert.match(markdown, /\[D\d+\]/u);

  // Cite a subject figure, peer median, and spread in prose and verify citation-resolver + prose-audit seal with 0 failures!
  const evFcf = tagged.sheet.metrics.find((m) => m.key === "ev_to_ltm_fcf")!;
  const alphaCell = evFcf.cells.find((c) => c.company === "ALPHA")!;
  assert.equal(alphaCell.status, "ok");
  assert.ok(alphaCell.tag);
  assert.ok(evFcf.peer_median_tag);
  assert.ok(evFcf.subject_vs_peer_median_turns_tag);
  assert.ok(evFcf.subject_vs_peer_median_pct_tag);

  const prose = `ALPHA trades at ${alphaCell.value.value_text} [${alphaCell.tag}] EV/LTM FCF versus the peer median of ${evFcf.peer_median!.value_text} [${evFcf.peer_median_tag}], a spread of ${evFcf.subject_vs_peer_median!.spread_turns!.value_text} [${evFcf.subject_vs_peer_median_turns_tag}] (${evFcf.subject_vs_peer_median!.premium_discount_pct!.value_text} [${evFcf.subject_vs_peer_median_pct_tag}] premium).`;
  const resolved = resolveDossierCitations(prose, tagged.dossier);
  assert.deepEqual(resolved.warnings, []);
  assert.ok(resolved.provenance_fact_refs.length > 0, "seals underlying fact refs across the peer group");
  assert.ok(resolved.source_refs.includes(PRICE_SOURCE));

  const failures = auditAnswerProse({
    markdown: prose,
    dossier: tagged.dossier,
    resolved,
    known: knownFigures([markdown]),
  });
  assert.deepEqual(failures, [], `expected 0 prose-audit failures, got: ${JSON.stringify(failures)}`);
});

// ACME's fiscal year ends 2026-01-25; its quarters run to 2026-07-26.
function acmeSheet(extra: ReadonlyArray<FactRow>) {
  const sheet = buildPeerCompSheet(buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, ...extra])] }));
  assert.equal(sheet.status, "ok");
  const cell = (key: string) => sheet.metrics.find((m) => m.key === key)!.cells[0]!;
  return { sheet, cell };
}

test("buildPeerCompSheet: the LTM end date is the end the figures use, not a quarter whose LTM was not formed", () => {
  // Only the latest two quarters are on file, so no TTM to 2026-07-26 forms and every figure is the fiscal year's.
  const { sheet, cell } = acmeSheet([]);
  const revenue = cell("ltm_revenue");
  assert.equal(revenue.status === "ok" ? revenue.period : null, "FY2026");
  assert.equal(sheet.companies[0]!.ltm_end_date, "2026-01-25");
  const margin = cell("ltm_fcf_margin");
  assert.equal(margin.status, "ok");
  assert.equal(margin.status === "ok" ? margin.period : null, "FY ended 2026-01-25");
});

test("buildPeerCompSheet: FCF margin takes FCF and revenue from one column, never FY FCF over LTM revenue", () => {
  // The quarter a year before Q1 FY2027 forms LTM revenue to 2026-07-26; LTM cash flow still does not form.
  const { sheet, cell } = acmeSheet(quarter("2025-04-27", 2026, "Q1", { revenue: "40000000000" }));
  const revenue = cell("ltm_revenue");
  assert.equal(revenue.status === "ok" ? revenue.value.numeric_value : null, "233106000000", "LTM revenue to 2026-07-26");
  assert.equal(sheet.companies[0]!.ltm_end_date, "2026-07-26");
  const margin = cell("ltm_fcf_margin");
  assert.equal(margin.status, "ok");
  // FY2026: (90B - 10B) / 200B, both operands ending 2026-01-25.
  assert.equal(margin.status === "ok" ? margin.value.numeric_value : null, "40");
  assert.equal(margin.status === "ok" ? margin.period : null, "FY ended 2026-01-25");
});

// Revenue for the quarters to `ends`, and the same quarters a year earlier, so an LTM forms past the fiscal year on file.
const quartersTo = (ends: ReadonlyArray<string>, revenue: string): FactRow[] => ends.flatMap((end, index) => {
  const yearAgo = `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`;
  const value = String(BigInt(revenue) / 4n);
  return [...quarter(end, 2026, `Q${index + 1}`, { revenue: value }), ...quarter(yearAgo, 2025, `Q${index + 1}`, { revenue: value })];
});

test("buildPeerCompSheet: a fiscal-year figure is compared with the target's fiscal year, not its later LTM end", () => {
  // ALPHA and BETA close 2025-12-31 and have filed through 2026-06-30, so their LTM runs to 2026-06-30 while ROIC is the
  // fiscal year's. GAMMA's fiscal year ends 2025-06-30, six months before theirs.
  const half = ["2026-03-31", "2026-06-30"];
  const dossier = buildThreePeerDossier(
    { ALPHA: ["2025-12-31", "2024-12-31"], BETA: ["2025-12-31", "2024-12-31"], GAMMA: ["2025-06-30", "2024-06-30"] },
    { ALPHA: quartersTo(half, "100000000000"), BETA: quartersTo(half, "50000000000") },
  );
  const sheet = buildPeerCompSheet(dossier, { target: "ALPHA" });
  assert.equal(sheet.status, "ok");
  assert.equal(sheet.reference_ltm_end_date, "2026-06-30");

  // ROIC: ALPHA 32%; BETA NOPAT 25B × (1 − 5/25) = 20B over invested capital 100B + 50B − 50B = 100B, so 20%.
  const roic = sheet.metrics.find((m) => m.key === "roic")!;
  assert.equal(roic.peer_median?.numeric_value, "20", "BETA's fiscal-year ROIC counts beside ALPHA's");
  assert.equal(roic.subject_vs_peer_median?.spread_pp?.numeric_value, "12");
  assert.match(roic.note ?? "", /1 of 3 figures left out .*2025-12-31 \(GAMMA 2025-06-30\)/u, "the note still names the figure it left out");

  const revenue = sheet.metrics.find((m) => m.key === "ltm_revenue")!;
  assert.equal(revenue.peer_median?.numeric_value, "50000000000", "BETA's LTM to 2026-06-30 counts; GAMMA's year to 2025-06-30 does not");
  assert.match(revenue.note ?? "", /1 of 3 figures left out .*2026-06-30 \(GAMMA 2025-06-30\)/u);

  // With no target, a fiscal-year figure is compared with the latest fiscal year's end on the sheet.
  const untargeted = buildPeerCompSheet(dossier);
  assert.equal(untargeted.status, "ok");
  assert.equal(untargeted.metrics.find((m) => m.key === "roic")!.all_group_median?.numeric_value, "26", "ALPHA's 32% and BETA's 20%");
});

test("buildPeerCompSheet: a row compares every figure with one end, so an annual filer's year never joins a later LTM", () => {
  // ALPHA and BETA close 2025-12-31 and have filed through 2026-06-30; GAMMA, an annual filer, has only its 2025 year.
  const half = ["2026-03-31", "2026-06-30"];
  const fy = ["2025-12-31", "2024-12-31"] as const;
  const dossier = buildThreePeerDossier(
    { ALPHA: fy, BETA: fy, GAMMA: fy },
    { ALPHA: quartersTo(half, "100000000000"), BETA: quartersTo(half, "50000000000") },
  );
  const sheet = buildPeerCompSheet(dossier);
  assert.equal(sheet.status, "ok");
  const revenue = sheet.metrics.find((m) => m.key === "ltm_revenue")!;
  assert.equal(revenue.reference_end, "2026-06-30");
  assert.deepEqual(revenue.cells.map((c) => c.status === "ok" ? [c.company, c.period_end, c.in_statistics] : [c.company]), [
    ["ALPHA", "2026-06-30", true], ["BETA", "2026-06-30", true], ["GAMMA", "2025-12-31", false],
  ], "GAMMA's year to 2025-12-31 is 181 days before the LTM the others reach");
  assert.match(revenue.note ?? "", /1 of 3 figures left out .*2026-06-30 \(GAMMA 2025-12-31\)/u);

  // ROIC is every company's fiscal year, so its statistics are dated to the fiscal year, and a citation of that date seals.
  const targeted = buildPeerCompSheet(dossier, { target: "ALPHA" });
  assert.equal(targeted.status, "ok");
  const tagged = tagPeerCompSheet(dossier, targeted);
  const roic = tagged.sheet.metrics.find((m) => m.key === "roic")!;
  assert.equal(roic.reference_end, "2025-12-31");
  const resolved = resolveDossierCitations(`Peers' median ROIC is for the fiscal year ended 2025-12-31 [${roic.peer_median_tag}].`, tagged.dossier);
  assert.ok(resolved.provenance_fact_refs.length > 0, "the median is dated to the fiscal year it covers");
});

test("buildPeerCompSheet: a fiscal year ending after the quarters on file is the latest twelve months, as the valuation takes it", () => {
  // Between a 10-K and the next 10-Q: quarters only through Q3 (2025-09-30) beside a fiscal year ending 2025-12-31.
  const q3 = ["2025-03-31", "2025-06-30", "2025-09-30"];
  const year = ["2025-12-31", "2024-12-31"] as const;
  const sheet = buildPeerCompSheet(
    buildThreePeerDossier(
      { ALPHA: year, BETA: year, GAMMA: year },
      { ALPHA: quartersTo(q3, "100000000000"), BETA: quartersTo(q3, "50000000000"), GAMMA: quartersTo(q3, "200000000000") },
    ),
    { target: "ALPHA" },
  );
  assert.equal(sheet.status, "ok");
  assert.equal(sheet.reference_ltm_end_date, "2025-12-31");
  const alphaRevenue = sheet.metrics.find((m) => m.key === "ltm_revenue")!.cells.find((c) => c.company === "ALPHA")!;
  assert.equal(alphaRevenue.status === "ok" ? alphaRevenue.period_end : null, "2025-12-31");
  assert.equal(alphaRevenue.status === "ok" ? alphaRevenue.value.numeric_value : null, "100000000000", "the fiscal year's revenue");
  const multiples = sheet.metrics.filter((m) => ["ev_to_ltm_revenue", "ev_to_ltm_ebit", "ev_to_ltm_fcf"].includes(m.key));
  assert.equal(multiples.length, 3);
  for (const row of multiples) {
    assert.equal(row.note, undefined, `${row.key} leaves no figure out`);
    assert.ok(row.peer_median !== null, `${row.key} has a peer median`);
  }
});
