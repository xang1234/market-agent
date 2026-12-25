import assert from "node:assert/strict";
import test from "node:test";

import { buildTurnDossier, decimalText, extendTurnDossier, rational, renderDossierMarkdown, type BalanceFaceRead, type BalanceLineAbsence, type CompanyRead, type ConsensusRow, type DerivedEntry, type DossierEntry, type FactRow, type TurnDossier } from "../src/dossier.ts";
import { BALANCE_COMPONENTS } from "../../financial-core/src/definitions.ts";
import { divideRationals } from "../../financial-core/src/rational.ts";
import { stableUuid } from "../src/chat-ids.ts";
import { resolveDossierCitations } from "../src/citation-resolver.ts";
import { auditAnswerProse, knownFigures } from "../src/prose-audit.ts";
import { baseRateTableAsOf, computeValuation } from "../src/valuation-tool.ts";
import { AS_OF, companyRead, fact, LISTING, ok, PRICE_SOURCE, quarter, QUARTERS, SOURCE, year, YEARS, ytdChart, ytdCompany, type YtdSpec } from "./dossier-fixtures.ts";

const entry = (dossier: TurnDossier, id: string | null | undefined) => dossier.entries.get(id!)! as Exclude<DossierEntry, { kind: "claim" }>;
const derived = (dossier: TurnDossier, id: string | undefined) => entry(dossier, id) as DerivedEntry;

const BAR = { value: "178.40", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" };
const PRICE = ok(BAR);
// The golden dataset's read of the same bar, in a frozen data mode: its base rates read the pinned table, though its archive (2026-11-24) is after AS_OF (#917).
const FROZEN_PRICE = ok({ ...BAR, frozen: true });
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };

test("each quarter's margins are exact, and its year-over-year growth is matched by end date, not by fiscal label", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS)] });
  const quarters = dossier.companies[0]!.quarterly_financials;
  assert.equal(quarters.status, "ok");
  const latest = quarters.data[0]!;
  assert.equal(latest.period, "Q2 FY2027");
  const margin = derived(dossier, latest.values.gross_margin);
  // 46,200 / 62,100 = 74.39613526570048...%: rounded half-even to ten places, shown to two.
  assert.equal(margin.numeric_value, "74.3961352657");
  assert.equal(margin.value_text, "74.40%");
  assert.equal(margin.primary_fact_id, QUARTERS.find((row) => row.metric_key === "gross_profit")!.fact_id);
  assert.deepEqual(margin.operand_fact_ids, [QUARTERS.find((row) => row.metric_key === "gross_profit")!.fact_id, QUARTERS.find((row) => row.metric_key === "revenue")!.fact_id]);
  // The year-ago quarter ended 2025-07-27 (labelled Q1 FY2026); the quarter labelled Q2 FY2026 ended 2025-10-26.
  const growth = derived(dossier, latest.values.revenue_growth_yoy);
  assert.equal(growth.numeric_value, "35");
  assert.equal(growth.label, "Revenue growth vs Q1 FY2026");
  // FCF is OCF less capex, exactly; its conversion divides by net income.
  assert.equal(derived(dossier, latest.values.free_cash_flow).numeric_value, "28500000000");
  assert.equal(derived(dossier, latest.values.fcf_conversion).numeric_value, "80.5084745763");
  // An older quarter whose year-ago quarter is not on file has no growth at all.
  assert.equal(quarters.data.at(-1)!.values.revenue_growth_yoy, undefined);
});

test("a fiscal year carries its balances, and net cash needs a debt line on file", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS])] });
  const years = dossier.companies[0]!.annual_financials;
  assert.equal(years.status, "ok");
  const fy = years.data[0]!;
  assert.equal(entry(dossier, fy.values.net_cash).numeric_value, "32000000000");
  assert.equal(derived(dossier, fy.values.sbc_share_of_fcf).value_text, "5.00%");
  assert.equal(years.data[1]!.values.net_cash, undefined, "FY2025 has no balances on file, so no net cash, never zero debt");

  const noDebt = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "long_term_debt_noncurrent")])] });
  const fyNoDebt = noDebt.companies[0]!.annual_financials;
  assert.equal(fyNoDebt.status, "ok");
  assert.equal(fyNoDebt.data[0]!.values.net_cash, undefined);
});

test("a fiscal year shows dividends paid and buybacks, a scoped one naming its scope; a quarter shows neither", () => {
  const filed = { dividends_paid: "3000000000", share_repurchases: "5000000000" };
  const rows = [...QUARTERS, ...YEARS, ...year("2026-01-25", 2026, filed), ...QUARTERS.filter((row) => row.metric_key === "revenue").map((row) => ({ ...row, fact_id: `${row.fact_id}-x`, metric_key: "dividends_paid" }))];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows)] });
  const markdown = renderDossierMarkdown(dossier);
  assert.match(markdown, /^- FY2026 \(ended 2026-01-25\): .*; dividends \$3\.00B \[F\d+\]; buybacks \$5\.00B \[F\d+\]$/mu);
  const quarters = dossier.companies[0]!.quarterly_financials;
  assert.equal(quarters.status, "ok");
  assert.ok(quarters.data.every((row) => row.values.dividends_paid === undefined));

  const scoped = rows.map((row) => (row.metric_key === "dividends_paid" && row.period_kind === "fiscal_y" ? { ...row, concept_scopes: ["all_classes_dividends" as const] } : row));
  const scopedDossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(scoped)] });
  assert.match(renderDossierMarkdown(scopedDossier), /; dividends \(all classes\) \$3\.00B \[F\d+\]; buybacks \$5\.00B \[F\d+\]$/mu);
  const annual = scopedDossier.companies[0]!.annual_financials;
  assert.equal(annual.status === "ok" && entry(scopedDossier, annual.data[0]!.values.dividends_paid).label, "Dividends paid (all classes, may include preferred and noncontrolling-interest dividends)");
});

test("the markdown is deterministic, tags every value, and gives the same ids whatever order the rows arrive in", () => {
  const rows = [...QUARTERS, ...YEARS];
  const first = renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows)] }));
  for (const order of [[...rows].reverse(), [...rows].sort((a, b) => a.fact_id.localeCompare(b.fact_id))]) {
    assert.equal(renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead(order)] })), first);
  }
  assert.match(first, /- Q2 FY2027 \(ended 2026-07-26\): revenue \$62\.10B \[F1\]; gross profit \$46\.20B \[F2\];/u);
  assert.match(first, /gross margin 74\.40% \[D\d+\]/u);
  // Every number on a period line carries a tag.
  for (const line of first.split("\n").filter((text) => /^- (Q\d|FY)/u.test(text))) {
    for (const cell of line.split(": ").slice(1).join(": ").split("; ")) assert.match(cell, /\[[FD]\d+\]$/u, cell);
  }
});

test("two cutoffs minutes apart on one UTC date render the same markdown, dated by day, so the cached prompt holds", () => {
  const read = companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: SPLITS_NONE });
  const later = buildTurnDossier({ as_of: "2026-09-01T00:07:30.123Z", companies: [read] });
  const first = renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [read] }));
  assert.equal(renderDossierMarkdown(later), first);
  assert.ok(first.startsWith("# Company dossier, as of 2026-09-01\n"), first.slice(0, 60));
  assert.match(first, /^- Market cap, at the 2026-08-31 price: /mu, "the valuation, which reads the cutoff, is in the compared text");
  assert.equal(later.as_of, "2026-09-01T00:07:30.123Z", "the dossier keeps its full cutoff for the seal");
});

test("sections not on file fold into one quiet line, and a failed read says nothing about its section", () => {
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead(QUARTERS, { insiders: { status: "read_failed", reason: "the read failed (SQLSTATE 42P01)" } })],
  });
  const markdown = renderDossierMarkdown(dossier);
  const missing = markdown.split("\n").filter((line) => line.startsWith("Not on file"));
  assert.equal(missing.length, 1);
  assert.equal(missing[0], "Not on file: annual financials, returns on capital, reinvestment profile, financial bridges, accounting quality, valuation, segments, geographic revenue, price performance, guidance record, non-GAAP reconciliations, 13F holders, 8-K events, 10-K claims and earnings-release commentary, analyst consensus, price move split, floor math, margin and ROIC history, earnings-day reactions, market structure.");
  assert.match(markdown, /^Could not be read just now, so nothing is said about them: insider trades \(the read failed \(SQLSTATE 42P01\)\)\.$/mu);
  assert.doesNotMatch(markdown, /### (Segments|Valuation|Insider)/u);
  assert.equal(dossier.companies[0]!.annual_financials.status, "not_on_file");
});

test("valuation multiples and the reverse DCF come from the price, split-restated shares and the latest fiscal year", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: SPLITS_NONE })] });
  const valuation = dossier.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  const { values, reverse_dcf, inputs } = valuation.data;
  // 178.40 × 24.3B shares
  assert.equal(entry(dossier, values.market_cap).numeric_value, "4335120000000");
  assert.equal(entry(dossier, values.enterprise_value).numeric_value, "4303120000000");
  // (4,303.12B) / (90B − 10B)
  assert.equal(entry(dossier, values.ev_to_fcf).value_text, "53.79x");
  assert.equal(entry(dossier, values.pe).value_text, "44.60x");
  assert.equal(derived(dossier, values.market_cap).primary_fact_id, null, "a price-based value rests on no one filed fact");
  assert.deepEqual(inputs && { fcf: inputs.free_cash_flow, shares: inputs.shares, net_cash: inputs.net_cash, price: inputs.price }, { fcf: "80000000000", shares: "24300000000", net_cash: "32000000000", price: "178.4" });
  assert.equal(reverse_dcf.kind, "value");
  assert.equal(entry(dossier, reverse_dcf.todays_multiple).value_text, "53.79x");
  assert.match(entry(dossier, reverse_dcf.required_growth).value_text, /^\d+\.\d\d%$/u);
  // A live turn dated before the earliest base-rate archive reads no table.
  assert.equal(reverse_dcf.base_rate, null);
  assert.equal(reverse_dcf.base_rate_note, "No base-rate table comes from an SEC archive dated on or before 2026-08-31.");
});

test("a split after the share count was filed restates shares and EPS; without verified split history, share-based multiples decline", () => {
  const split = { ...SPLITS_NONE, splits: [{ execution_date: "2026-06-10", split_from: "1", split_to: "4", provider_ref: null }] };
  const restated = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: split })] });
  const valuation = restated.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  assert.equal(entry(restated, valuation.data.values.shares).numeric_value, "97200000000");
  assert.equal(entry(restated, valuation.data.values.pe).value_text, "178.40x");

  for (const splits of [null, { ...SPLITS_NONE, checked_at: "2026-08-01T00:00:00.000Z" }, { status: "gap" as const, reason_code: "split_history_missing" as const }]) {
    const unverified = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits })] });
    const section = unverified.companies[0]!.valuation;
    assert.equal(section.status, "ok");
    assert.equal(section.data.values.market_cap, undefined);
    assert.deepEqual(section.data.notes, ["Share-based multiples are not shown: the split history is not verified through the cutoff."]);
    assert.equal(section.data.reverse_dcf.kind, "declined");
  }
});

test("a year-to-date chart's series and a one-year return become entries; a missing FCF declines the reverse DCF with its reason", () => {
  const seriesRef = "11111111-1111-4111-8111-111111111111";
  const chart = { kind: "perf_comparison", data_ref: { kind: "perf_comparison", id: "c", params: { series_refs: [seriesRef] } }, provenance_series_specs: [{ series_ref: seriesRef, source_id: PRICE_SOURCE, end_close: 178.4, currency: "USD" }] };
  const perf = ok({
    chart_blocks: [chart],
    figures: [
      { metric: "Price return", period: "the year to date", value: "12.5%", quantity: { kind: "fraction", value: 0.125 }, series_ref: seriesRef, source_ids: [PRICE_SOURCE] },
      { metric: "Last close", period: "the Aug 31, 2026 session", value: "$178.40", quantity: { kind: "amount", value: 178.4 }, series_ref: seriesRef, source_ids: [PRICE_SOURCE] },
    ],
    gap: null,
    one_year: { start_date: "2025-08-29", start_close: "160", end_date: "2026-08-31", end_close: "178.4", source_id: PRICE_SOURCE },
  });
  const noFcf: FactRow[] = [...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "operating_cash_flow")];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(noFcf, { price: PRICE, splits: SPLITS_NONE, perf })] });
  const company = dossier.companies[0]!;
  assert.equal(company.price_performance.status, "ok");
  const ytd = entry(dossier, company.price_performance.data.ytd_return);
  assert.equal(ytd.kind, "series");
  assert.equal(ytd.kind === "series" && ytd.value_text, "12.5%");
  assert.equal(ytd.numeric_value, "12.5", "in percent, as its label");
  assert.equal(entry(dossier, company.price_performance.data.one_year_return).value_text, "11.50%");
  assert.deepEqual(dossier.chart_blocks, [chart]);
  assert.equal(company.valuation.status, "ok");
  assert.deepEqual(company.valuation.data.reverse_dcf, { kind: "declined", reason_code: "missing_input", text: "The reverse DCF is not computed: FY2026 operating cash flow and capex not on file." });
  assert.equal(company.valuation.data.values.ev_to_fcf, undefined);
});

test("segments show each one's revenue and its share of the company's revenue for the same period", () => {
  const segments = [
    { ...fact("revenue", "fiscal_q", "2026-07-26", "55200000000", { fiscal_year: 2027, fiscal_period: "Q2" }), fact_id: "22222222-2222-4222-8222-222222222222", segment_name: "Data Center" },
    { ...fact("revenue", "fiscal_q", "2026-07-26", "6900000000", { fiscal_year: 2027, fiscal_period: "Q2" }), fact_id: "33333333-3333-4333-8333-333333333333", segment_name: "Gaming" },
    { ...fact("revenue", "fiscal_q", "2026-04-26", "50000000000", { fiscal_year: 2027, fiscal_period: "Q1" }), fact_id: "44444444-4444-4444-8444-444444444444", segment_name: "Data Center" },
  ];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { segments: ok(segments) })] });
  const section = dossier.companies[0]!.segments;
  assert.equal(section.status, "ok");
  assert.equal(section.data.period, "Q2 FY2027");
  assert.deepEqual(section.data.rows.map((row) => [row.name, entry(dossier, row.revenue).value_text, entry(dossier, row.share!).value_text]), [
    ["Data Center", "$55.20B", "88.89%"],
    ["Gaming", "$6.90B", "11.11%"],
  ]);
  assert.deepEqual(derived(dossier, section.data.rows[0]!.share!).source_ids, [SOURCE]);
  // The same rows in another order give the same section.
  const reversed = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { segments: ok([...segments].reverse()) })] });
  assert.equal(renderDossierMarkdown(reversed), renderDossierMarkdown(dossier));
  assert.match(renderDossierMarkdown(dossier), /\n### Segments, Q2 FY2027\n/u, "two periods on file: no note");
  const single = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { segments: ok(segments.slice(0, 2)) })] });
  assert.match(renderDossierMarkdown(single), /\n### Segments, Q2 FY2027 \(only period on file; no prior segment history\)\n/u);
  const annualSameDate = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead(QUARTERS, {
      segments: ok([
        ...segments.slice(0, 2),
        { ...fact("revenue", "fiscal_y", "2026-07-26", "180000000000", { fiscal_year: 2027, fiscal_period: "FY" }), fact_id: "55555555-5555-4555-8555-555555555555", segment_name: "Data Center" },
      ]),
    })],
  });
  assert.match(renderDossierMarkdown(annualSameDate), /\n### Segments, Q2 FY2027 \(only period on file; no prior segment history\)\n/u, "an annual row on the same date does not supply prior quarterly history");
});

test("a segment's operating margin takes the operating income of its revenue's own duration, never a longer period ending that day", () => {
  const seg = (metric: string, start: string, value: string, extra: Partial<FactRow> = {}) =>
    ({ ...fact(metric, "fiscal_q", "2026-07-26", value, { fiscal_year: 2027, fiscal_period: "Q2", period_start: start, ...extra }), fact_id: stableUuid(`dossier-test:segment-duration:${metric}:${start}`), segment_name: "Data Center" });
  const revenue = [seg("revenue", "2026-04-27", "55200000000")];
  const operating = [
    // The 13-week quarter, its currency as filed with a stray space.
    seg("operating_income", "2026-04-27", "33120000000", { currency: " usd" }),
    // The 52-week year ending the same day, stored under the quarter's period kind.
    seg("operating_income", "2025-07-28", "120000000000"),
  ];
  for (const order of [(rows: typeof operating) => rows, (rows: typeof operating) => [...rows].reverse()]) {
    const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { segments: ok(revenue), segment_operating_income: ok(order(operating)) })] });
    const section = dossier.companies[0]!.segments;
    assert.equal(section.status, "ok");
    const [center] = section.data.rows;
    assert.ok(center!.operating_margin !== undefined, "the quarter's own operating income gives a margin");
    assert.equal(entry(dossier, center!.operating_margin).value_text, "60.00%");
    assert.deepEqual(derived(dossier, center!.operating_margin).operand_fact_ids, [operating[0]!.fact_id, revenue[0]!.fact_id]);
  }
  // The year alone is no quarter's operating income.
  const yearOnly = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { segments: ok(revenue), segment_operating_income: ok(operating.slice(1)) })] });
  const alone = yearOnly.companies[0]!.segments;
  assert.ok(alone.status === "ok");
  assert.deepEqual([alone.data.rows[0]!.operating_income, alone.data.rows[0]!.operating_margin], [undefined, undefined]);
});

test("a segment shows its operating income and margin beside its revenue for the same period, and geography is a revenue mix of its own", () => {
  const seg = (metric: string, end: string, period: string, value: string, name: string) =>
    ({ ...fact(metric, "fiscal_q", end, value, { fiscal_year: 2027, fiscal_period: period }), fact_id: stableUuid(`dossier-test:segment:${metric}:${name}:${end}`), segment_name: name });
  const revenue = [
    seg("revenue", "2026-07-26", "Q2", "55200000000", "Data Center"),
    seg("revenue", "2026-07-26", "Q2", "6900000000", "Gaming"),
    seg("revenue", "2026-04-26", "Q1", "50000000000", "Data Center"),
  ];
  const operating = [
    seg("operating_income", "2026-07-26", "Q2", "33120000000", "Data Center"),
    seg("operating_income", "2026-04-26", "Q1", "29000000000", "Data Center"),
    // Gaming's operating income is for a quarter whose Gaming revenue is not on file: no margin, never a revenue line.
    seg("operating_income", "2026-04-26", "Q1", "1000000000", "Gaming"),
    // Two figures for Gaming's latest quarter, of two lengths ending that day, are no one figure, whichever arrives first.
    { ...seg("operating_income", "2026-07-26", "Q2", "2000000000", "Gaming"), period_start: "2026-04-27" },
    { ...seg("operating_income", "2026-07-26", "Q2", "2100000000", "Gaming"), period_start: "2026-04-20", fact_id: stableUuid("dossier-test:segment:gaming-q2-14-weeks") },
  ];
  const geography = [
    seg("revenue", "2026-07-26", "Q2", "31050000000", "United States"),
    seg("revenue", "2026-07-26", "Q2", "31050000000", "Taiwan"),
  ];
  const read = (order: <T>(rows: T[]) => T[]) => companyRead(QUARTERS, { segments: ok(order(revenue)), segment_operating_income: ok(order(operating)), geographic_revenue: ok(order(geography)) });
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [read((rows) => rows)] });
  const section = dossier.companies[0]!.segments;
  assert.equal(section.status, "ok");
  const [center, gaming] = section.data.rows;
  assert.deepEqual([entry(dossier, center!.operating_income).value_text, entry(dossier, center!.operating_margin).value_text], ["$33.12B", "60.00%"]);
  const margin = derived(dossier, center!.operating_margin);
  assert.equal(margin.formula, "segment operating income / segment revenue");
  assert.deepEqual(margin.operand_fact_ids, [operating[0]!.fact_id, revenue[0]!.fact_id]);
  assert.deepEqual([center!.prior[0]!.period, entry(dossier, center!.prior[0]!.operating_income).value_text, entry(dossier, center!.prior[0]!.operating_margin).value_text], ["Q1 FY2027", "$29.00B", "58.00%"]);
  assert.deepEqual([gaming!.name, gaming!.operating_income, gaming!.operating_margin, gaming!.prior], ["Gaming", undefined, undefined, []]);

  const geo = dossier.companies[0]!.geographic_revenue;
  assert.equal(geo.status, "ok");
  assert.deepEqual(geo.data.rows.map((row) => [row.name, entry(dossier, row.revenue).value_text, entry(dossier, row.share!).value_text]), [["Taiwan", "$31.05B", "50.00%"], ["United States", "$31.05B", "50.00%"]]);
  assert.equal(derived(dossier, geo.data.rows[0]!.share!).formula, "region revenue / company revenue");

  const markdown = renderDossierMarkdown(dossier);
  assert.match(markdown, /\n- Data Center: \$55\.20B \[F\d+\], 88\.89% \[D\d+\] of revenue, operating income \$33\.12B \[F\d+\], 60\.00% \[D\d+\] operating margin; Q1 FY2027: \$50\.00B \[F\d+\], 87\.71% \[D\d+\], operating income \$29\.00B \[F\d+\], 58\.00% \[D\d+\] operating margin\n- Gaming: \$6\.90B \[F\d+\], 11\.11% \[D\d+\] of revenue\n/u);
  assert.match(markdown, /\n### Revenue by geography, Q2 FY2027 \(only period on file; no prior geographic history\)\n- Taiwan: \$31\.05B \[F\d+\], 50\.00% \[D\d+\] of revenue\n- United States: \$31\.05B \[F\d+\], 50\.00% \[D\d+\] of revenue\n/u);
  assert.equal(renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [read((rows) => [...rows].reverse())] })), markdown, "the same rows in another order give the same dossier");

  // Business revenue alone reads as it did before; geography not on file is said.
  const plain = renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { segments: ok(revenue) })] }));
  assert.match(plain, /\n- Data Center: \$55\.20B \[F\d+\], 88\.89% \[D\d+\] of revenue; Q1 FY2027: \$50\.00B \[F\d+\], 87\.71% \[D\d+\]\n/u);
  assert.match(plain, /^Not on file: .*geographic revenue/mu);
});

// Working-capital lines, total assets and R&D at the two fiscal year ends of YEARS.
const QUALITY_ROWS: FactRow[] = [
  ...QUARTERS, ...YEARS,
  ...[["accounts_receivable", "20000000000", "10000000000"], ["inventory", "6000000000", "5000000000"], ["accounts_payable", "4000000000", "3000000000"], ["total_assets", "300000000000", "200000000000"]]
    .flatMap(([metric, latest, prior]) => [
      fact(metric!, "point", "2026-01-25", latest!, { fiscal_year: 2026, fiscal_period: "FY" }),
      fact(metric!, "point", "2025-01-26", prior!, { fiscal_year: 2025, fiscal_period: "FY" }),
    ]),
  ...year("2026-01-25", 2026, { research_and_development: "10000000000" }),
];

test("the accounting quality section tags each figure with its operands and sources, and names each one it declines", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUALITY_ROWS)] });
  const section = dossier.companies[0]!.accounting_quality;
  assert.equal(section.status, "ok");
  const markdown = renderDossierMarkdown(dossier);
  const tagOf = (line: RegExp) => {
    const match = line.exec(markdown);
    assert.ok(match, `${line} in\n${markdown}`);
    return derived(dossier, match[1]);
  };
  assert.match(markdown, /\n### Working capital & cash conversion cycle \(FY2026, FY flows\)\n/u);
  // 20B of receivables on 200B of revenue, a year of days.
  const dso = tagOf(/\n- DSO \(FY2026\): 36\.50 days \[(D\d+)\]\n/u);
  assert.deepEqual([dso.label, dso.unit, dso.numeric_value, dso.period, dso.period_end], ["DSO", "number", "36.5", "FY2026", "2026-01-25"]);
  const receivable = QUALITY_ROWS.find((row) => row.metric_key === "accounts_receivable" && row.period_end === "2026-01-25")!;
  const revenue = YEARS.find((row) => row.metric_key === "revenue" && row.period_end === "2026-01-25")!;
  assert.deepEqual([...dso.operand_fact_ids].sort(), [receivable.fact_id, revenue.fact_id].sort());
  assert.deepEqual(dso.source_ids, [SOURCE]);
  assert.equal(dso.bindings.length, 2);
  const yoy = tagOf(/\n- DSO YoY change \(FY2025 to FY2026\): \+8\.42 days \[(D\d+)\]\n/u);
  assert.equal(yoy.operand_fact_ids.length, 4, "both years' receivables and revenue");
  assert.equal(tagOf(/\n- Sloan accruals \(\(NI − OCF\) \/ Avg Assets\) \(FY2026\): 4\.00% \[(D\d+)\]\n/u).unit, "percent");
  assert.equal(tagOf(/\n- R&D % of revenue \(FY2026\): 5\.00% \[(D\d+)\]\n/u).formula, "R&D expense / revenue");
  // Declines are named, never a figure.
  assert.match(markdown, /\n- Interest coverage is not computed: FY2026 interest expense is not on file\.\n/u);
  assert.match(markdown, /\n- FCF less SBC yield is not computed: market cap is not on file\.\n/u);
  assert.match(markdown, /\n- SG&A % of revenue is not computed: FY2026 SG&A expense is not on file\.\n/u);

  // A writer citing a figure of the section resolves it and passes the prose audit.
  const prose = `DSO was 36.5 days [${dso.id}] in FY2026, up 8.42 days [${yoy.id}] on the year.`;
  const resolved = resolveDossierCitations(prose, dossier);
  assert.deepEqual(resolved.warnings, []);
  // A derived figure shows as text and seals its operands (citation-resolver.ts numericSegment).
  assert.deepEqual(resolved.figures.map((figure) => [figure.id, figure.correction]), [[dso.id, "none"], [yoy.id, "none"]]);
  assert.ok(yoy.operand_fact_ids.every((id) => resolved.provenance_fact_refs.includes(id)), JSON.stringify(resolved.provenance_fact_refs));
  assert.deepEqual(auditAnswerProse({ markdown: prose, dossier, resolved, known: knownFigures([markdown]) }), []);
});

test("the accounting quality section reads market cap from the valuation, with its price source, and a company with no fiscal year has none", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUALITY_ROWS, { price: PRICE, splits: SPLITS_NONE })] });
  const markdown = renderDossierMarkdown(dossier);
  const valuation = dossier.companies[0]!.valuation;
  assert.ok(valuation.status === "ok" && valuation.data.values.market_cap);
  // (90B OCF − 10B capex − 4B SBC) over the valuation's market cap.
  const match = /\n- FCF less SBC yield \(FY2026, market cap at 2026-08-31\): (\d+\.\d{2})% \[(D\d+)\]\n/u.exec(markdown);
  assert.ok(match, markdown);
  const yieldEntry = derived(dossier, match[2]);
  assert.ok(yieldEntry.source_ids.includes(PRICE_SOURCE) && yieldEntry.source_ids.includes(SOURCE), JSON.stringify(yieldEntry.source_ids));
  const cap = derived(dossier, valuation.data.values.market_cap);
  assert.ok(cap.operand_fact_ids.every((id) => yieldEntry.operand_fact_ids.includes(id)), "the market cap's share count is an operand");

  const quarterly = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS)] });
  assert.equal(quarterly.companies[0]!.accounting_quality.status, "not_on_file");
  assert.match(renderDossierMarkdown(quarterly), /^Not on file: .*accounting quality/mu);
});

const CONSENSUS_SOURCE = stableUuid("dossier-test:consensus-source");
const UNITS: Readonly<Record<string, string>> = { eps_next_q: "usd_per_share", eps_next_y: "usd_per_share", target_price: "usd", recommendation_mean: "recommendation_1_to_5" };
const capture = (day: string, field: string, raw: string, fiscalPeriod: string | null = null): ConsensusRow => ({
  capture_id: stableUuid(`dossier-test:capture:${day}:${field}`), field_key: field, raw_label: field, raw_value: raw, unit: UNITS[field] ?? "percent",
  captured_on: day, source_id: CONSENSUS_SOURCE, fiscal_period: fiscalPeriod,
});
const labelled = (dossier: TurnDossier, label: string) => [...dossier.entries.values()].filter((value) => value.kind === "derived" && value.label === label) as DerivedEntry[];

test("a consensus capture with no number is left out, never read as zero, and a rating reads as a plain number", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { consensus: ok([capture("2026-08-28", "eps_next_y", "-"), capture("2026-08-28", "recommendation_mean", "1.80")]) })] });
  assert.equal(dossier.companies[0]!.consensus.status, "ok");
  assert.match(renderDossierMarkdown(dossier), /\n- Analyst consensus: recommendation_mean, captured 2026-08-28: 1\.80 \[D\d+\]\n- No 30-day change: no capture on file from 2026-07-19 to 2026-07-29\.\n- No 60-day change: .*\n- No 90-day change: no capture on file from 2026-05-20 to 2026-05-30\.\n/u);
  assert.equal(labelled(dossier, "Analyst consensus: eps_next_y").length, 0);
  const none = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { consensus: ok([capture("2026-08-28", "eps_next_y", "-")]) })] });
  assert.equal(none.companies[0]!.consensus.status, "not_on_file");
});

test("each consensus field changes against the latest capture at or before 30, 60 and 90 days earlier, in its own unit, and a missing window or rolled period is named, never read as zero", () => {
  const captures = [
    capture("2026-08-28", "eps_next_y", "$5.10", "FY2027"), capture("2026-08-28", "eps_growth_next_5y", "25.5%"), capture("2026-08-28", "target_price", "200"),
    capture("2026-08-28", "recommendation_mean", "1.80"), capture("2026-08-28", "eps_next_q", "1.30"),
    // Inside 30 days of the latest, so no 30-day change reads it.
    capture("2026-07-31", "eps_growth_next_5y", "99%"),
    capture("2026-07-27", "eps_next_y", "4.90", "FY2027"), capture("2026-07-27", "eps_growth_next_5y", "22%"), capture("2026-07-27", "target_price", "190.50"),
    capture("2026-07-27", "recommendation_mean", "2.00"), capture("2026-07-27", "eps_next_q", "1.20"),
    // Nothing from 2026-06-19 to 2026-06-29, so no 60-day change.
    capture("2026-05-30", "eps_next_y", "4.00", "FY2026"), capture("2026-05-30", "eps_growth_next_5y", "20%"), capture("2026-05-30", "target_price", "-"),
  ];
  const build = (rows: ReadonlyArray<ConsensusRow>) => buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { splits: SPLITS_NONE, consensus: ok(rows) })] });
  const dossier = build(captures);
  const change = (label: string) => labelled(dossier, `Change in analyst consensus: ${label}`).map(({ numeric_value, unit, value_text, period }) => ({ numeric_value, unit, value_text, period }));
  assert.deepEqual(change("eps_next_y (FY2027)"), [{ numeric_value: "0.2", unit: "per_share", value_text: "$0.20", period: "captured 2026-07-27 to 2026-08-28" }]);
  assert.deepEqual(change("eps_growth_next_5y"), [
    { numeric_value: "3.5", unit: "percentage_points", value_text: "3.50 pp", period: "captured 2026-07-27 to 2026-08-28" },
    { numeric_value: "5.5", unit: "percentage_points", value_text: "5.50 pp", period: "captured 2026-05-30 to 2026-08-28" },
  ]);
  assert.deepEqual(change("target_price"), [{ numeric_value: "9.5", unit: "per_share", value_text: "$9.50", period: "captured 2026-07-27 to 2026-08-28" }]);
  assert.deepEqual(change("recommendation_mean"), [{ numeric_value: "-0.2", unit: "number", value_text: "-0.20", period: "captured 2026-07-27 to 2026-08-28" }]);
  assert.deepEqual(change("eps_next_q"), [], "a rolling field with no fiscal period named on either capture is not compared");
  const markdown = renderDossierMarkdown(dossier);
  assert.match(markdown, /\n- Analyst consensus: eps_next_y \(FY2027\), captured 2026-08-28: \$5\.10 \[D\d+\]; 30-day change since 2026-07-27: \$0\.20 \[D\d+\]; 90-day change not shown: on 2026-05-30 it covered FY2026\n/u);
  assert.match(markdown, /- Analyst consensus: target_price, captured 2026-08-28: \$200 \[D\d+\]; 30-day change since 2026-07-27: \$9\.50 \[D\d+\]; 90-day change not shown: no single figure was captured on 2026-05-30\n/u);
  assert.match(markdown, /- Analyst consensus: eps_next_q, captured 2026-08-28: \$1\.30 \[D\d+\]; 30-day change not shown: the fiscal period it covers is not named on both captures; 90-day change not shown: none captured from 2026-05-20 to 2026-05-30\n/u);
  assert.match(markdown, /\n- No 60-day change: no capture on file from 2026-06-19 to 2026-06-29\.\n/u);
  assert.doesNotMatch(markdown, /99\.00%|0\.00 pp/u);
  assert.equal(renderDossierMarkdown(build([...captures].reverse())), markdown, "the same captures in any order read the same");
});

test("a per-share consensus change is not shown across a stock split or without split history through the latest capture, while percent and rating changes are", () => {
  const captures = [
    capture("2026-08-28", "eps_next_y", "5.00", "FY2027"), capture("2026-08-28", "target_price", "100"),
    capture("2026-08-28", "eps_growth_next_5y", "22%"), capture("2026-08-28", "recommendation_mean", "1.80"),
    capture("2026-07-27", "eps_next_y", "10.00", "FY2027"), capture("2026-07-27", "target_price", "200"),
    capture("2026-07-27", "eps_growth_next_5y", "20%"), capture("2026-07-27", "recommendation_mean", "2.00"),
  ];
  const lineOf = (splits: CompanyRead["splits"], field: string) => {
    const markdown = renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { splits, consensus: ok(captures) })] }));
    return markdown.split("\n").find((line) => line.startsWith(`- Analyst consensus: ${field}`))!.replace(/\[D\d+\]/gu, "[D]");
  };
  const splitOn = (day: string) => ({ ...SPLITS_NONE, splits: [{ execution_date: day, split_from: "1", split_to: "2", provider_ref: null }] });
  // A 2-for-1 split halves an unchanged estimate and target, which is no revision.
  assert.equal(lineOf(splitOn("2026-08-10"), "eps_next_y"), "- Analyst consensus: eps_next_y (FY2027), captured 2026-08-28: $5.00 [D]; 30-day change not shown: a stock split executed from 2026-07-27 to 2026-08-28");
  assert.equal(lineOf(splitOn("2026-08-10"), "target_price"), "- Analyst consensus: target_price, captured 2026-08-28: $100 [D]; 30-day change not shown: a stock split executed from 2026-07-27 to 2026-08-28");
  assert.match(lineOf(splitOn("2026-08-10"), "eps_growth_next_5y"), /; 30-day change since 2026-07-27: 2\.00 pp \[D\]$/u);
  assert.match(lineOf(splitOn("2026-08-10"), "recommendation_mean"), /; 30-day change since 2026-07-27: -0\.20 \[D\]$/u);
  // A split on either capture day leaves that capture's share basis unknown; one before the earlier capture does not.
  for (const day of ["2026-07-27", "2026-08-28"]) assert.match(lineOf(splitOn(day), "target_price"), /30-day change not shown: a stock split executed/u, day);
  assert.match(lineOf(splitOn("2026-07-26"), "target_price"), /; 30-day change since 2026-07-27: -\$100\.00 \[D\]$/u);
  for (const splits of [null, { ...SPLITS_NONE, checked_at: "2026-08-20T12:00:00.000Z" }]) {
    assert.match(lineOf(splits, "eps_next_y"), /; 30-day change not shown: the split history is not verified through 2026-08-28$/u);
    assert.match(lineOf(splits, "target_price"), /; 30-day change not shown: the split history is not verified through 2026-08-28$/u);
    assert.match(lineOf(splits, "eps_growth_next_5y"), /; 30-day change since 2026-07-27: 2\.00 pp \[D\]$/u);
  }
});

test("a consensus change reads the latest earlier capture of its own field from its own source", () => {
  const other = stableUuid("dossier-test:other-consensus-source");
  const intruders = [
    { ...capture("2026-07-29", "eps_growth_next_5y", "30%"), source_id: other, capture_id: stableUuid("dossier-test:other-capture") },
    capture("2026-07-29", "recommendation_mean", "2.00"),
  ];
  for (const intruder of intruders) {
    const captures = [capture("2026-08-28", "eps_growth_next_5y", "45%"), capture("2026-08-28", "target_price", "200"), capture("2026-07-28", "eps_growth_next_5y", "40%"), intruder];
    const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS, { splits: SPLITS_NONE, consensus: ok(captures) })] });
    assert.deepEqual(
      labelled(dossier, "Change in analyst consensus: eps_growth_next_5y").map(({ value_text, period }) => ({ value_text, period })),
      [{ value_text: "5.00 pp", period: "captured 2026-07-28 to 2026-08-28" }],
      intruder.field_key,
    );
    assert.match(renderDossierMarkdown(dossier), /- Analyst consensus: target_price, captured 2026-08-28: \$200 \[D\d+\]; 30-day change not shown: none captured from 2026-07-19 to 2026-07-29\n/u);
  }
});

test("reported, consensus and required growth sit side by side, with the consensus gap only for the fiscal year after the latest reported", () => {
  const facts = [...QUARTERS, ...YEARS, fact("eps_diluted", "fiscal_y", "2025-01-26", "2.50", { period_start: "2024-01-28", fiscal_year: 2025, fiscal_period: "FY" })];
  const growth = [capture("2026-08-28", "eps_growth_this_y", "45%", "FY2027"), capture("2026-08-28", "eps_growth_next_y", "20%", "FY2028"), capture("2026-08-28", "eps_growth_next_5y", "25.5%")];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(facts, { price: PRICE, splits: SPLITS_NONE, consensus: ok(growth) })] });
  const section = dossier.companies[0]!.consensus;
  assert.equal(section.status, "ok");
  // FY2026 diluted EPS $4.00 against FY2025's $2.50 is 60% growth; consensus has FY2027 at 45%.
  const [eps] = labelled(dossier, "Diluted EPS growth vs FY2025");
  assert.equal(eps!.numeric_value, "60");
  const [gap] = labelled(dossier, "Attributed consensus EPS growth for FY2027 minus reported diluted EPS growth for FY2026");
  assert.deepEqual({ value: gap!.numeric_value, unit: gap!.unit, text: gap!.value_text }, { value: "-15", unit: "percentage_points", text: "-15.00 pp" });
  assert.deepEqual(gap!.operand_fact_ids, eps!.operand_fact_ids);
  assert.ok(gap!.source_ids.includes(CONSENSUS_SOURCE));
  const lines = section.data.growth.map((line) => line.replace(/\[D\d+\]/gu, "[D]"));
  assert.deepEqual(lines.filter((line) => !line.startsWith("Required by the price")), [
    "Reported: Revenue growth vs FY2025, FY2026: 53.85% [D]",
    "Reported: Diluted EPS growth vs FY2025, FY2026: 60.00% [D]",
    "Attributed consensus: Analyst consensus: eps_growth_next_5y, captured 2026-08-28: 25.50% [D]",
    "Attributed consensus: Analyst consensus: eps_growth_next_y (FY2028), captured 2026-08-28: 20.00% [D]",
    "Attributed consensus: Analyst consensus: eps_growth_this_y (FY2027), captured 2026-08-28: 45.00% [D]",
    "Gap: Attributed consensus EPS growth for FY2027 minus reported diluted EPS growth for FY2026, consensus captured 2026-08-28: -15.00 pp [D]",
  ]);
  assert.match(lines.find((line) => line.startsWith("Required by the price")) ?? "", /^Required by the price: FCF growth the price requires .*: -?\d+\.\d\d% \[D\]$/u);
  assert.match(renderDossierMarkdown(dossier), /\n### Growth: reported, attributed consensus, and required by the price\n- Reported: Revenue growth/u);

  const growthOf = (read: Partial<CompanyRead>) => {
    const built = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(facts, { price: PRICE, splits: SPLITS_NONE, ...read })] }).companies[0]!.consensus;
    return built.status === "ok" ? built.data.growth.at(-1) : built.status;
  };
  assert.equal(growthOf({ consensus: ok([capture("2026-08-28", "eps_growth_this_y", "45%")]) }), "No gap to consensus: no consensus EPS growth on file names the fiscal year after FY2026.");
  assert.equal(growthOf({ splits: null, consensus: ok(growth) }), "No gap to consensus: diluted EPS growth for the latest fiscal year is not on file on one split basis.");
  assert.equal(growthOf({ consensus: ok([capture("2026-08-28", "target_price", "200")]) }), undefined, "no consensus growth field, no growth block");
});

test("a dossier extended mid-turn numbers on after its entries, and an entry it holds keeps its id", () => {
  const first = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS)] });
  const peer = stableUuid("dossier-test:peer");
  const peerRows = QUARTERS.map((row) => ({ ...row, fact_id: stableUuid(`peer:${row.fact_id}`) }));
  const claim = { claim_id: stableUuid("dossier-test:claim"), source_id: SOURCE, document_id: stableUuid("dossier-test:doc"), predicate: "risk.factor", text: "We depend on foundries.", published_at: null, period: "10-K" };
  const { dossier, claims } = extendTurnDossier(first, {
    companies: [companyRead(peerRows, { issuer_id: peer, company: "PEER" })],
    claims: [{ row: claim, company: { issuer_id: peer, label: "PEER" }, category: "risk.factor" }],
  });
  for (const [id, held] of first.entries) assert.deepEqual(dossier.entries.get(id), held, `${id} is unchanged`);
  const max = (book: TurnDossier, prefix: string) => Math.max(0, ...[...book.entries.keys()].filter((id) => id.startsWith(prefix)).map((id) => Number(id.slice(1))));
  const added = [...dossier.entries.keys()].filter((id) => !first.entries.has(id));
  assert.ok(added.length > 0);
  assert.ok(added.every((id) => Number(id.slice(1)) > max(first, id[0]!)), `new ids follow the old: ${added.join(" ")}`);
  assert.deepEqual(dossier.companies.map((company) => company.company), ["ACME", "PEER"]);
  // The same claim added again is the same entry.
  const again = extendTurnDossier(dossier, { claims: [{ row: claim, company: { issuer_id: peer, label: "PEER" }, category: "risk.factor" }] });
  assert.deepEqual(again.claims, claims);
  assert.equal(again.dossier.entries.size, dossier.entries.size);
});

test("filings in CAD paired with a USD price never mix currencies in EV, multiples, or reverse DCF", () => {
  const cadRows = [...QUARTERS, ...YEARS].map((row) => (row.currency === null ? row : { ...row, currency: "CAD" }));
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(cadRows, { price: PRICE, splits: SPLITS_NONE })] });
  const annual = dossier.companies[0]!.annual_financials;
  assert.equal(annual.status, "ok");
  assert.match(entry(dossier, annual.data[0]!.values.free_cash_flow).value_text, /CAD$/u);
  assert.match(entry(dossier, annual.data[0]!.values.net_cash).value_text, /CAD$/u);
  const valuation = dossier.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  assert.equal(valuation.data.values.enterprise_value, undefined);
  assert.equal(valuation.data.values.ev_to_fcf, undefined);
  assert.equal(valuation.data.values.ev_to_ebit, undefined);
  assert.equal(valuation.data.values.pe, undefined);
  assert.ok(valuation.data.notes.some((note) => note.includes("Enterprise value is not shown")));
  assert.ok(valuation.data.notes.some((note) => note.includes("P/E is not shown")));
  assert.equal(valuation.data.reverse_dcf.kind, "declined");
  assert.equal(valuation.data.reverse_dcf.reason_code, "incompatible_currency");

  // Mixed filing currencies (OCF in CAD, capex in USD) also decline FCF and reverse DCF.
  const mixed = [...QUARTERS, ...YEARS].map((row) => (row.metric_key === "operating_cash_flow" ? { ...row, currency: "CAD" } : row));
  const mixedDossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(mixed, { price: PRICE, splits: SPLITS_NONE })] });
  assert.equal(mixedDossier.companies[0]!.annual_financials.status === "ok" && mixedDossier.companies[0]!.annual_financials.data[0]!.values.free_cash_flow, undefined);
  assert.equal(mixedDossier.companies[0]!.valuation.status === "ok" && mixedDossier.companies[0]!.valuation.data.reverse_dcf.kind === "declined" && mixedDossier.companies[0]!.valuation.data.reverse_dcf.reason_code, "incompatible_currency");
});

test("concept-scoped OCF or capex preserves scoped labels and declines SBC/FCF and FCF conversion ratios", () => {
  const scopedRows = [...QUARTERS, ...YEARS].map((row) => {
    if (row.metric_key === "operating_cash_flow") return { ...row, concept_scopes: ["continuing_operations_ocf" as const] };
    if (row.metric_key === "capex") return { ...row, concept_scopes: ["productive_assets_capex" as const] };
    return row;
  });
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(scopedRows, { price: PRICE, splits: SPLITS_NONE })] });
  const annual = dossier.companies[0]!.annual_financials;
  assert.equal(annual.status, "ok");
  const fy = annual.data[0]!;
  assert.equal(entry(dossier, fy.values.free_cash_flow).label, "Free cash flow (continuing-operations OCF less productive-asset capex)");
  assert.equal(entry(dossier, fy.values.operating_cash_flow).label, "Operating cash flow (continuing operations, excludes discontinued operations)");
  assert.equal(entry(dossier, fy.values.capex).label, "Capital expenditures (productive-asset cash payments, may include intangibles)");
  assert.equal(fy.values.sbc_share_of_fcf, undefined, "SBC/FCF declines on scoped FCF");
  assert.equal(fy.values.fcf_conversion, undefined, "FCF conversion declines on scoped FCF");
  const valuation = dossier.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  assert.match(entry(dossier, valuation.data.values.ev_to_fcf).label, /continuing-operations OCF less productive-asset capex/u);
  assert.match(renderDossierMarkdown(dossier), /Free cash flow \(continuing-operations OCF less productive-asset capex\)/u);
});

test("a previously reported or ineligible balance component cannot be treated as zero in total debt, net cash, or EV", () => {
  // Issuer reported long_term_debt_current in FY2025, then omitted it in FY2026: absence is unverified.
  const priorCurrentDebt = fact("long_term_debt_current", "point", "2025-01-26", "2000000000", { fiscal_year: 2025, fiscal_period: "FY" });
  const unverified = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, priorCurrentDebt], { price: PRICE, splits: SPLITS_NONE })] });
  const annual = unverified.companies[0]!.annual_financials;
  assert.equal(annual.status, "ok");
  assert.equal(annual.data[0]!.values.total_debt, undefined);
  assert.equal(annual.data[0]!.values.net_cash, undefined);
  const valuation = unverified.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  assert.equal(valuation.data.values.enterprise_value, undefined);
  assert.equal(valuation.data.reverse_dcf.kind, "declined");
  assert.ok(valuation.data.notes.some((note) => note.includes("cannot be treated as zero")));

  // An ineligible balance component at the FY2026 balance date (e.g. disputed row) also blocks total debt and EV.
  const ineligible = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...QUARTERS, ...YEARS], {
      price: PRICE,
      splits: SPLITS_NONE,
      balance_presence: ok({ long_term_debt_current: { earliest_end: null, ineligible_ends: ["2026-01-25"], absences: [] } }),
    })],
  });
  assert.equal(ineligible.companies[0]!.annual_financials.status === "ok" && ineligible.companies[0]!.annual_financials.data[0]!.values.total_debt, undefined);
  assert.equal(ineligible.companies[0]!.valuation.status === "ok" && ineligible.companies[0]!.valuation.data.values.enterprise_value, undefined);

  // When an excluding component is present (marketable_securities_current explains missing short_term_investments), cash still sums cleanly.
  const mktCurr = fact("marketable_securities_current", "point", "2026-01-25", "5000000000", { fiscal_year: 2026, fiscal_period: "FY" });
  const priorSti = fact("short_term_investments", "point", "2025-01-26", "4000000000", { fiscal_year: 2025, fiscal_period: "FY" });
  const explained = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, mktCurr, priorSti], { price: PRICE, splits: SPLITS_NONE })] });
  assert.equal(explained.companies[0]!.annual_financials.status === "ok" && entry(explained, explained.companies[0]!.annual_financials.data[0]!.values.cash).numeric_value, "45000000000");
});

test("a debt line beside the total that includes it is counted once, as the engine counts it (#809)", () => {
  const fy = (metric: string, value: string) => fact(metric, "point", "2026-01-25", value, { fiscal_year: 2026, fiscal_period: "FY" });
  const lines = [fy("debt_current", "10161000000"), fy("long_term_debt_current", "3500000000")];
  const priorPaper = fact("commercial_paper", "point", "2025-01-26", "0", { fiscal_year: 2025, fiscal_period: "FY" });
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, ...lines, priorPaper])] });
  const annual = dossier.companies[0]!.annual_financials;
  assert.equal(annual.status, "ok");
  assert.equal(entry(dossier, annual.data[0]!.values.total_debt).numeric_value, "18161000000");
  assert.equal(entry(dossier, annual.data[0]!.values.net_cash).numeric_value, "21839000000");

  const larger = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, fy("debt_current", "1000000000"), fy("long_term_debt_current", "3500000000")])] });
  assert.equal(larger.companies[0]!.annual_financials.status === "ok" && larger.companies[0]!.annual_financials.data[0]!.values.total_debt, undefined);

  const overlapping = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, fy("marketable_securities", "1934000000"), fy("short_term_investments", "500000000")])] });
  assert.equal(overlapping.companies[0]!.annual_financials.status === "ok" && overlapping.companies[0]!.annual_financials.data[0]!.values.cash, undefined);
  assert.equal(overlapping.companies[0]!.annual_financials.status === "ok" && overlapping.companies[0]!.annual_financials.data[0]!.values.net_cash, undefined);

  const summed = (debtCurrent: string) => {
    const read = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, fy("debt_current", debtCurrent), fy("long_term_debt_current", "3500000000"), fy("short_term_borrowings", "6661000000")])] });
    const values = read.companies[0]!.annual_financials.status === "ok" ? read.companies[0]!.annual_financials.data[0]!.values : {};
    return values.total_debt === undefined ? undefined : entry(read, values.total_debt).numeric_value;
  };
  assert.equal(summed("10161000000"), "18161000000");
  assert.equal(summed("10000000000"), undefined);
});

test("a bound DebtCurrent explains a missing LongTermDebtCurrent, but a bound LongTermDebtCurrent never explains a missing DebtCurrent (#809)", () => {
  const fy = (metric: string, value: string) => fact(metric, "point", "2026-01-25", value, { fiscal_year: 2026, fiscal_period: "FY" });
  const prior = (metric: string, value: string) => fact(metric, "point", "2025-01-26", value, { fiscal_year: 2025, fiscal_period: "FY" });
  const totalDebt = (rows: ReturnType<typeof fact>[]) => {
    const read = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, ...rows])] });
    const values = read.companies[0]!.annual_financials.status === "ok" ? read.companies[0]!.annual_financials.data[0]!.values : {};
    return values.total_debt === undefined ? undefined : entry(read, values.total_debt).numeric_value;
  };
  assert.equal(totalDebt([prior("long_term_debt_current", "1750000000"), fy("debt_current", "10161000000")]), "18161000000");
  assert.equal(totalDebt([prior("debt_current", "5232000000"), fy("long_term_debt_current", "3500000000")]), undefined);
});

// The balance sheets MSFT and COST filed for FY2026 (at the fixture's dates): each dropped a debt line an earlier
// 10-K reported, MSFT's commercial paper (6.693B at FY2024, 0 at FY2025) and short-term borrowings, COST's other
// short-term borrowings (88M at FY2022), and each 10-K's balance sheet presents only us-gaap lines (#853, #807).
const FY = "2026-01-25";
type Shape = Readonly<{ lines: Readonly<Record<string, string>>; dropped: Readonly<Record<string, ReadonlyArray<readonly [end: string, value: string]>>>; debt: string; net_cash: string }>;
const SHAPES: Readonly<Record<"MSFT" | "COST", Shape>> = {
  MSFT: {
    lines: { cash_and_equivalents: "20935000000", short_term_investments: "55908000000", long_term_debt_current: "9227000000", long_term_debt_noncurrent: "31067000000" },
    dropped: { commercial_paper: [["2024-01-28", "6693000000"], ["2025-01-26", "0"]], short_term_borrowings: [["2024-01-28", "0"]] },
    debt: "40294000000",
    net_cash: "36549000000",
  },
  COST: {
    lines: { cash_and_equivalents: "20207000000", short_term_investments: "1094000000", long_term_debt_current: "2248000000", long_term_debt_noncurrent: "3914000000" },
    dropped: { other_short_term_borrowings: [["2024-01-28", "88000000"]] },
    debt: "6162000000",
    net_cash: "15139000000",
  },
};

// The FY2026 10-K whose balance sheet index proves the dropped line absent: a source of its own, apart from the facts'.
const INDEX_SOURCE = stableUuid("dossier-test:balance-sheet-index");
const INDEX = "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/MetaLinks.json";
const ROLE = "http://www.microsoft.com/20260630/taxonomy/role/Role_StatementBALANCESHEETS";
const proofAt = (end: string): BalanceLineAbsence => ({
  period_end: end, source_id: INDEX_SOURCE, statement_role: ROLE, evidence_ref: INDEX, evidence_hash: "c".repeat(64),
  reported_at: "2026-03-01T00:00:00.000Z", observed_at: "2026-03-02T10:00:00.000Z",
});

function shapeRead(shape: Shape, absent: Readonly<Record<string, ReadonlyArray<string>>>, ineligible: Readonly<Record<string, ReadonlyArray<string>>> = {}, extra: ReadonlyArray<FactRow> = []) {
  const rows = [
    ...extra,
    ...QUARTERS,
    ...YEARS.filter((row) => !(row.period_kind === "point" && row.period_end === FY && row.metric_key !== "shares_outstanding")),
    ...Object.entries(shape.lines).map(([metric, value]) => fact(metric, "point", FY, value, { fiscal_year: 2026, fiscal_period: "FY" })),
    ...Object.entries(shape.dropped).flatMap(([metric, reports]) => reports.map(([end, value]) => fact(metric, "point", end, value, { fiscal_year: Number(end.slice(0, 4)), fiscal_period: "FY" }))),
  ];
  const presence = Object.fromEntries([...new Set([...Object.keys(absent), ...Object.keys(ineligible)])].map((metric) =>
    [metric, { earliest_end: null, ineligible_ends: ineligible[metric] ?? [], absences: (absent[metric] ?? []).map(proofAt) }]));
  return buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, balance_presence: ok(presence) })] });
}

test("a debt line an earlier 10-K reported and the latest 10-K's balance sheet proves absent is not a gap: total debt, net cash, EV and the reverse DCF compute (#853)", () => {
  for (const [name, shape] of Object.entries(SHAPES)) {
    const unproven = shapeRead(shape, {});
    const unprovenYear = unproven.companies[0]!.annual_financials.status === "ok" ? unproven.companies[0]!.annual_financials.data[0]!.values : {};
    assert.equal(unprovenYear.total_debt, undefined, `${name}: a dropped line nothing proves absent is never zero`);
    assert.equal(unprovenYear.net_cash, undefined, name);
    assert.equal(unproven.companies[0]!.valuation.status === "ok" && unproven.companies[0]!.valuation.data.reverse_dcf.kind, "declined", name);

    const proven = shapeRead(shape, Object.fromEntries(Object.keys(shape.dropped).map((metric) => [metric, [FY]])));
    const annual = proven.companies[0]!.annual_financials;
    assert.equal(annual.status, "ok");
    const debt = derived(proven, annual.data[0]!.values.total_debt);
    assert.equal(debt.numeric_value, shape.debt, `${name}: current and noncurrent long-term debt, each once`);
    assert.equal(debt.operand_fact_ids.length, 2, name);
    // The derivation names each line read as absent, the 10-K and statement that prove it, and the index read; the 10-K is its source.
    assert.equal(debt.formula, ["sum of debt balances", ...Object.keys(shape.dropped).map((metric) =>
      `${metric.replaceAll("_", " ")} proven absent at ${FY}: no line for it on the balance sheet (${ROLE}) of the 10-K filed 2026-03-01, per ${INDEX} (sha256 ${"c".repeat(64)})`)].join("; "), name);
    assert.ok(debt.source_ids.includes(INDEX_SOURCE), name);
    const netCash = derived(proven, annual.data[0]!.values.net_cash);
    assert.equal(netCash.numeric_value, shape.net_cash, name);
    assert.match(netCash.formula, /^cash and investments − total debt; .* proven absent at 2026-01-25: /u, name);
    assert.ok(netCash.source_ids.includes(INDEX_SOURCE), name);
    const cash = entry(proven, annual.data[0]!.values.cash);
    assert.ok(cash.kind === "derived" && !cash.source_ids.includes(INDEX_SOURCE), `${name}: no cash line was read as absent`);
    const valuation = proven.companies[0]!.valuation;
    assert.equal(valuation.status, "ok");
    // 178.40 × 24.3B shares, less net cash.
    const ev = derived(proven, valuation.data.values.enterprise_value);
    assert.equal(ev.numeric_value, String(4335120000000n - BigInt(shape.net_cash)), name);
    assert.match(ev.formula, /^market cap − net cash; .* proven absent at 2026-01-25: /u, name);
    assert.equal(valuation.data.inputs?.net_cash, shape.net_cash, name);
    assert.equal(valuation.data.reverse_dcf.kind, "value", name);
    for (const id of [valuation.data.values.enterprise_value, valuation.data.values.ev_to_fcf, valuation.data.reverse_dcf.kind === "value" ? valuation.data.reverse_dcf.required_growth : undefined]) {
      assert.ok(derived(proven, id).source_ids.includes(INDEX_SOURCE), `${name}: what rests on net cash rests on the proof`);
    }
    assert.ok(!derived(proven, valuation.data.values.market_cap).source_ids.includes(INDEX_SOURCE), name);
    // Absence-proof provenance reaches the rendered dossier markdown via valuation notes.
    const markdown = renderDossierMarkdown(proven);
    for (const metric of Object.keys(shape.dropped)) {
      assert.ok(markdown.includes(`Note: ${metric.replaceAll("_", " ")} proven absent at ${FY}: no line for it on the balance sheet (${ROLE}) of the 10-K filed 2026-03-01, per ${INDEX} (sha256 ${"c".repeat(64)}).`), `${name}: markdown surfaces ${metric} proof`);
    }
  }
});

test("multiple absence proofs for one date pick the newest filing regardless of input order (#859)", () => {
  const older = { period_end: FY, source_id: stableUuid("older-10k"), statement_role: ROLE, evidence_ref: INDEX, evidence_hash: "a".repeat(64), reported_at: "2026-02-01T00:00:00.000Z", observed_at: "2026-02-02T00:00:00.000Z" };
  const amended = { period_end: FY, source_id: stableUuid("amended-10ka"), statement_role: ROLE, evidence_ref: `${INDEX}#amended`, evidence_hash: "b".repeat(64), reported_at: "2026-04-01T00:00:00.000Z", observed_at: "2026-04-02T00:00:00.000Z" };
  const buildWith = (absences: ReadonlyArray<typeof older>) => buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([
      ...YEARS.filter((row) => !["cash_and_equivalents", "short_term_investments", "long_term_debt_current", "long_term_debt_noncurrent"].includes(row.metric_key)),
      ...Object.entries(SHAPES.COST.lines).map(([metric, value]) => fact(metric, "point", FY, value, { fiscal_year: 2026, fiscal_period: "FY" })),
    ], {
      price: PRICE,
      splits: SPLITS_NONE,
      balance_presence: ok({ other_short_term_borrowings: { earliest_end: "2022-01-30", ineligible_ends: [], absences } }),
    })],
  });
  const first = buildWith([older, amended]);
  const reversed = buildWith([amended, older]);
  assert.equal(renderDossierMarkdown(first), renderDossierMarkdown(reversed));
  const debtId = first.companies[0]!.annual_financials.status === "ok" ? first.companies[0]!.annual_financials.data[0]!.values.total_debt : undefined;
  assert.ok(derived(first, debtId).source_ids.includes(amended.source_id));
  assert.match(derived(first, debtId).formula, /filed 2026-04-01/u);
});

test("one debt line left beside a line its 10-K proves absent is total debt only with the proof named, never the lone fact (#859)", () => {
  const { long_term_debt_current: _dropped, ...lines } = SHAPES.COST.lines;
  const shape = { ...SHAPES.COST, lines };
  const yearOf = (dossier: TurnDossier) => (dossier.companies[0]!.annual_financials.status === "ok" ? dossier.companies[0]!.annual_financials.data[0]!.values : {});
  assert.equal(yearOf(shapeRead(shape, {})).total_debt, undefined, "unproven, the dropped line is unknown");
  const proven = shapeRead(shape, { other_short_term_borrowings: [FY] });
  const debt = entry(proven, yearOf(proven).total_debt);
  assert.equal(debt.kind, "derived");
  assert.equal(debt.numeric_value, "3914000000");
  assert.equal(debt.kind === "derived" && debt.operand_fact_ids.length, 1);
  assert.equal(debt.kind === "derived" && debt.formula, `sum of debt balances; other short term borrowings proven absent at ${FY}: no line for it on the balance sheet (${ROLE}) of the 10-K filed 2026-03-01, per ${INDEX} (sha256 ${"c".repeat(64)})`);
  assert.ok(debt.kind === "derived" && debt.source_ids.includes(INDEX_SOURCE));
});

test("a debt-free balance sheet whose 10-K proves every debt component absent has zero total debt: net cash, EV, EV multiples and the reverse DCF compute on the proof; one unproven component still declines (#876)", () => {
  // ZVIA's FY2025 balance sheet presents cash and no debt line; its 10-K proves each debt component absent.
  const shape: Shape = { lines: { cash_and_equivalents: "25354000", short_term_investments: "5000000" }, dropped: {}, debt: "0", net_cash: "30354000" };
  const debtComponents = BALANCE_COMPONENTS.filter((component) => component.side === "debt").map((component) => component.metric_key);
  const yearOf = (dossier: TurnDossier) => (dossier.companies[0]!.annual_financials.status === "ok" ? dossier.companies[0]!.annual_financials.data[0]!.values : {});
  const proofNote = `total debt proven zero at ${FY}: no debt line on the balance sheet (${ROLE}) of the 10-K filed 2026-03-01, per ${INDEX} (sha256 ${"c".repeat(64)})`;

  for (const [why, absent] of [
    ["no proof", {}],
    ["one component unproven", Object.fromEntries(debtComponents.slice(1).map((metric) => [metric, [FY]]))],
    ["proofs for another date", Object.fromEntries(debtComponents.map((metric) => [metric, ["2025-01-26"]]))],
  ] as const) {
    const unproven = shapeRead(shape, absent);
    assert.equal(yearOf(unproven).total_debt, undefined, `${why}: no debt line is never zero debt`);
    assert.equal(yearOf(unproven).net_cash, undefined, why);
    const valuation = unproven.companies[0]!.valuation;
    assert.ok(valuation.status === "ok" && valuation.data.values.enterprise_value === undefined && valuation.data.reverse_dcf.kind === "declined", why);
    assert.ok(valuation.status === "ok" && valuation.data.notes.includes("Enterprise value is not shown: the latest fiscal year's cash or debt balances are not on file."), why);
  }

  const proven = shapeRead(shape, Object.fromEntries(debtComponents.map((metric) => [metric, [FY]])));
  const debt = derived(proven, yearOf(proven).total_debt);
  assert.deepEqual([debt.numeric_value, debt.operand_fact_ids, debt.primary_fact_id, debt.value_text], ["0", [], null, "$0"]);
  assert.equal(debt.formula, `sum of debt balances; ${proofNote}`, "one proof names the debt-free balance sheet once");
  assert.deepEqual(debt.source_ids, [INDEX_SOURCE]);
  const netCash = derived(proven, yearOf(proven).net_cash);
  assert.equal(netCash.numeric_value, shape.net_cash, "net cash is the cash and investments");
  assert.equal(netCash.formula, `cash and investments − total debt; ${proofNote}`);
  assert.ok(netCash.source_ids.includes(INDEX_SOURCE));

  const valuation = proven.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  const ev = derived(proven, valuation.data.values.enterprise_value);
  // 178.40 × 24.3B shares, less the cash.
  assert.equal(ev.numeric_value, String(4335120000000n - 30354000n));
  assert.equal(ev.formula, `market cap − net cash; ${proofNote}`);
  assert.equal(valuation.data.inputs?.net_cash, shape.net_cash);
  assert.equal(valuation.data.reverse_dcf.kind, "value");
  for (const id of [valuation.data.values.enterprise_value, valuation.data.values.ev_to_fcf, valuation.data.values.ev_to_ebit, valuation.data.reverse_dcf.kind === "value" ? valuation.data.reverse_dcf.required_growth : undefined]) {
    assert.ok(id !== undefined && derived(proven, id).source_ids.includes(INDEX_SOURCE), "what rests on net cash rests on the proof");
  }
  assert.deepEqual(valuation.data.notes.filter((note) => note.includes("proven")), [`Note: ${proofNote}.`]);
  assert.ok(renderDossierMarkdown(proven).includes(`Note: ${proofNote}.`));

  const ineligible = shapeRead(shape, Object.fromEntries(debtComponents.map((metric) => [metric, [FY]])), { commercial_paper: [FY] });
  assert.equal(yearOf(ineligible).total_debt, undefined, "a row stored on the date contradicts the proof");
});

test("a debt-free company's accounting-quality total debt, full EV bridge and net debt / EBITDA rest on the 10-K that proves the zero", () => {
  const shape: Shape = { lines: { cash_and_equivalents: "25354000", short_term_investments: "5000000" }, dropped: {}, debt: "0", net_cash: "30354000" };
  const debtComponents = BALANCE_COMPONENTS.filter((component) => component.side === "debt").map((component) => component.metric_key);
  // FY D&A beside the fixture's operating income, so net debt / EBITDA computes.
  const proven = shapeRead(shape, Object.fromEntries(debtComponents.map((metric) => [metric, [FY]])), {}, year(FY, 2026, { depreciation_and_amortization: "6000000000" }));
  const section = proven.companies[0]!.accounting_quality;
  assert.equal(section.status, "ok");
  for (const path of ["credit_and_ev.full_ev_bridge.total_debt", "credit_and_ev.full_ev_bridge.enterprise_value", "credit_and_ev.net_debt_to_ebitda"]) {
    const id = section.data.ids[path];
    assert.ok(id !== undefined, `${path} is computed: ${JSON.stringify(Object.keys(section.data.ids))}`);
    assert.ok(derived(proven, id).source_ids.includes(INDEX_SOURCE), `${path} seals the proving 10-K: ${JSON.stringify(derived(proven, id).source_ids)}`);
  }
  // Cash has rows of its own and no proof: its sources stay the facts'.
  assert.ok(!derived(proven, section.data.ids["credit_and_ev.full_ev_bridge.cash_and_investments"]).source_ids.includes(INDEX_SOURCE));
});

test("an absence proof explains only its own line on its own date, and never a line stored but ineligible there (#853)", () => {
  const yearOf = (dossier: TurnDossier) => (dossier.companies[0]!.annual_financials.status === "ok" ? dossier.companies[0]!.annual_financials.data[0]!.values : {});
  assert.equal(yearOf(shapeRead(SHAPES.MSFT, { commercial_paper: [FY] })).total_debt, undefined, "short-term borrowings is unproven");
  assert.equal(yearOf(shapeRead(SHAPES.MSFT, { commercial_paper: ["2025-01-26"], short_term_borrowings: ["2025-01-26"] })).total_debt, undefined, "a proof for another year's balance sheet");
  assert.equal(yearOf(shapeRead(SHAPES.COST, { other_short_term_borrowings: [FY] }, { other_short_term_borrowings: [FY] })).total_debt, undefined, "a row stored on the date contradicts the proof");
});

test("convertible debt and AFS debt securities certify net cash and reverse DCF without double-counting nested or overlapping lines", () => {
  const readValues = (lines: Readonly<Record<string, string>>) => {
    const dossier = shapeRead({ lines, dropped: {}, debt: "0", net_cash: "0" }, {});
    const annual = dossier.companies[0]!.annual_financials;
    assert.equal(annual.status, "ok");
    const values = annual.data[0]!.values;
    const val = (id: string | undefined) => (id === undefined ? undefined : entry(dossier, id).numeric_value);
    const revKind = dossier.companies[0]!.valuation.status === "ok" ? dossier.companies[0]!.valuation.data.reverse_dcf.kind : null;
    return { cash: val(values.cash), debt: val(values.total_debt), net_cash: val(values.net_cash), revKind };
  };

  // PANW pattern: convertible_debt_noncurrent alone on debt side.
  assert.deepEqual(readValues({
    cash_and_equivalents: "2514000000",
    short_term_investments: "557000000",
    convertible_debt_noncurrent: "1774000000",
  }), { cash: "3071000000", debt: "1774000000", net_cash: "1297000000", revKind: "value" });

  // NET pattern: AFS debt securities current + current & noncurrent convertible debt.
  assert.deepEqual(readValues({
    cash_and_equivalents: "943536000",
    available_for_sale_debt_securities_current: "3157715000",
    convertible_debt_current: "1291281000",
    convertible_debt_noncurrent: "1974120000",
  }), { cash: "4101251000", debt: "3265401000", net_cash: "835850000", revKind: "value" });

  // SentinelOne containment pattern: AFS current reported beside ShortTermInvestments is counted inside it, never twice.
  assert.deepEqual(readValues({
    cash_and_equivalents: "169627000",
    short_term_investments: "459041000",
    available_for_sale_debt_securities_current: "459041000",
    available_for_sale_debt_securities_noncurrent: "104692000",
    convertible_debt_noncurrent: "100000000",
  }), { cash: "733360000", debt: "100000000", net_cash: "633360000", revKind: "value" });

  // Overlap refusal: convertible_debt_noncurrent beside long_term_debt_noncurrent fails closed rather than double-counting.
  assert.deepEqual(readValues({
    cash_and_equivalents: "1000000000",
    long_term_debt_noncurrent: "500000000",
    convertible_debt_noncurrent: "200000000",
  }), { cash: "1000000000", debt: undefined, net_cash: undefined, revKind: "declined" });

  // NKE FY2026 10-K: its 1.464B of short-term investments are AFS debt securities excluding accrued interest.
  assert.deepEqual(readValues({
    cash_and_equivalents: "7563000000",
    available_for_sale_debt_securities_excluding_accrued_interest_current: "1464000000",
    long_term_debt_current: "2000000000",
    long_term_debt_noncurrent: "5942000000",
  }), { cash: "9027000000", debt: "7942000000", net_cash: "1085000000", revKind: "value" });

  // INTU FY2026 10-K: investments and long-term investments, current and noncurrent.
  assert.deepEqual(readValues({
    cash_and_equivalents: "4705000000",
    available_for_sale_debt_securities_excluding_accrued_interest_current: "2495000000",
    available_for_sale_debt_securities_excluding_accrued_interest_noncurrent: "248000000",
    long_term_debt_current: "1249000000",
    long_term_debt_noncurrent: "6420000000",
  }), { cash: "7448000000", debt: "7669000000", net_cash: "-221000000", revKind: "value" });

  // Rockwell Medical states its 14.286M of AFS securities at 2025-12-31 under both concepts: one line, counted once.
  const rockwell = { cash_and_equivalents: "10711000", available_for_sale_debt_securities_current: "14286000", long_term_debt_noncurrent: "8826000" };
  assert.deepEqual(readValues({ ...rockwell, available_for_sale_debt_securities_excluding_accrued_interest_current: "14286000" }),
    { cash: "24997000", debt: "8826000", net_cash: "16171000", revKind: "value" });
  // Without its accrued interest the figure is never larger, so a larger one is conflicting evidence.
  assert.deepEqual(readValues({ ...rockwell, available_for_sale_debt_securities_excluding_accrued_interest_current: "14300000" }),
    { cash: undefined, debt: "8826000", net_cash: undefined, revKind: "declined" });
});

test("notes and loans, and convertible notes, due after a year are noncurrent debt: alone each is a debt line, and beside noncurrent long-term or convertible debt it is counted in that line (#887)", () => {
  const read = (lines: Readonly<Record<string, string>>, dropped: Shape["dropped"] = {}) => {
    const dossier = shapeRead({ lines, dropped, debt: "0", net_cash: "0" }, {});
    const values = dossier.companies[0]!.annual_financials.status === "ok" ? dossier.companies[0]!.annual_financials.data[0]!.values : {};
    const val = (id: string | undefined) => (id === undefined ? undefined : entry(dossier, id).numeric_value);
    return { debt: val(values.total_debt), net_cash: val(values.net_cash) };
  };
  // ServiceNow's FY2025 10-K (0001373715-26-000007) presents 1.491B of convertible notes, its only debt line.
  assert.deepEqual(read({ cash_and_equivalents: "3726000000", convertible_notes_noncurrent: "1491000000" }), { debt: "1491000000", net_cash: "2235000000" });
  // Oracle's FY2025 10-K (0000950170-25-087926) presents 7.271B of current notes, stated again as DebtCurrent, and 85.297B of noncurrent notes and loans.
  assert.deepEqual(read({ cash_and_equivalents: "10786000000", debt_current: "7271000000", notes_and_loans_noncurrent: "85297000000" }), { debt: "92568000000", net_cash: "-81782000000" });
  // Planet Fitness's FY2025 10-K (0001637207-26-000011) presents 2.458B of notes and loans; its note states the same figure as noncurrent long-term debt.
  const planetFitness = { cash_and_equivalents: "345652000", long_term_debt_current: "23875000", long_term_debt_noncurrent: "2458379000", notes_and_loans_noncurrent: "2458379000" };
  assert.deepEqual(read(planetFitness), { debt: "2482254000", net_cash: "-2136602000" });
  // Bruker's FY2025 10-K (0001193125-26-082523) presents 1.853B of noncurrent debt; its note states 1.850B of it as notes and loans.
  assert.deepEqual(read({ cash_and_equivalents: "298800000", long_term_debt_and_lease_current: "16600000", long_term_debt_noncurrent: "1852500000", notes_and_loans_noncurrent: "1850100000" }),
    { debt: "1869100000", net_cash: "-1570300000" });
  // Varonis's FY2025 10-K (0001628280-26-005450) presents 452M of convertible debt; its note states the same figure as convertible notes.
  assert.deepEqual(read({ cash_and_equivalents: "202482000", convertible_debt_current: "0", convertible_debt_noncurrent: "452259000", convertible_notes_noncurrent: "452259000" }),
    { debt: "452259000", net_cash: "-249777000" });
  // A part larger than the line said to hold it is conflicting evidence; a zero part adds nothing.
  assert.deepEqual(read({ ...planetFitness, notes_and_loans_noncurrent: "2458379001" }), { debt: undefined, net_cash: undefined });
  assert.deepEqual(read({ ...planetFitness, notes_and_loans_noncurrent: "0", convertible_notes_noncurrent: "0" }), { debt: "2482254000", net_cash: "-2136602000" });
  // Noncurrent long-term debt on file holds the convertible notes an earlier 10-K stated (CRM's, through 2017); convertible
  // notes never hold the long-term debt an earlier 10-K stated (ServiceNow's, 2019-2021), which stays unproven.
  assert.deepEqual(read({ cash_and_equivalents: "1000", long_term_debt_noncurrent: "500" }, { convertible_notes_noncurrent: [["2024-01-28", "400"]] }), { debt: "500", net_cash: "500" });
  assert.deepEqual(read({ cash_and_equivalents: "3726000000", convertible_notes_noncurrent: "1491000000" }, { long_term_debt_noncurrent: [["2024-01-28", "1"]] }), { debt: undefined, net_cash: undefined });
});

test("short-term borrowings at the figure of current maturities or commercial paper are one line; at another figure each is its own (#884)", () => {
  const read = (lines: Readonly<Record<string, string>>, dropped: Shape["dropped"] = {}, absent: Readonly<Record<string, ReadonlyArray<string>>> = {}) => {
    const dossier = shapeRead({ lines, dropped, debt: "0", net_cash: "0" }, absent);
    const values = dossier.companies[0]!.annual_financials.status === "ok" ? dossier.companies[0]!.annual_financials.data[0]!.values : {};
    const val = (id: string | undefined) => (id === undefined ? undefined : entry(dossier, id).numeric_value);
    return { debt: val(values.total_debt), net_cash: val(values.net_cash) };
  };
  // IBM's FY2025 10-K (0000051143-26-000010) presents one 6.424B "Short-term debt" line; its long-term debt note states the same 6.424B as current maturities.
  const ibm = {
    cash_and_equivalents: "13587000000",
    available_for_sale_debt_securities_excluding_accrued_interest_current: "830000000",
    short_term_borrowings: "6424000000",
    long_term_debt_and_lease_current: "6424000000",
    long_term_debt_and_lease_noncurrent: "54836000000",
    long_term_debt_noncurrent: "54836000000",
  };
  assert.deepEqual(read(ibm), { debt: "61260000000", net_cash: "-46843000000" });
  // ONEOK's FY2025 10-K (0001039684-26-000006) presents short-term borrowings and current maturities as two lines; its 820M of short-term borrowings are commercial paper.
  assert.deepEqual(read({
    cash_and_equivalents: "78000000",
    commercial_paper: "820000000",
    short_term_borrowings: "820000000",
    long_term_debt_current: "1241000000",
    long_term_debt_noncurrent: "30755000000",
  }), { debt: "32816000000", net_cash: "-32738000000" });
  // Honeywell's FY2025 10-K (0000773840-26-000013) presents commercial paper and other short-term borrowings beside current maturities of long-term debt.
  assert.deepEqual(read({
    cash_and_equivalents: "12487000000",
    short_term_investments: "443000000",
    short_term_borrowings: "5893000000",
    long_term_debt_and_lease_current: "1546000000",
    long_term_debt_and_lease_noncurrent: "27141000000",
  }), { debt: "34580000000", net_cash: "-21650000000" });
  // A current debt total beside both is the filer's own sum, whichever way the two relate.
  assert.deepEqual(read({ ...ibm, debt_current: "6424000000" }), { debt: "61260000000", net_cash: "-46843000000" });
  assert.deepEqual(read({ ...ibm, debt_current: "12848000000" }), { debt: "67684000000", net_cash: "-53267000000" });
  // Short-term borrowings at the figure of current maturities that a stated total of them also holds would count them twice.
  assert.deepEqual(read({ ...ibm, long_term_debt_current: "6424000000", long_term_debt_and_lease_current: "6500000000" }), { debt: undefined, net_cash: undefined });
  // Coca-Cola's FY2025 10-K (0001628280-26-010047) states current maturities and no short-term borrowings, last reported at 2022-12-31.
  // Current maturities sit beside short-term borrowings as often as inside them, so they never explain the missing line.
  const ko = {
    cash_and_equivalents: "10270000000",
    marketable_securities: "1934000000",
    other_short_term_investments: "3602000000",
    commercial_paper: "1495000000",
    other_short_term_borrowings: "56000000",
    long_term_debt_and_lease_current: "1822000000",
    long_term_debt_and_lease_noncurrent: "42119000000",
  };
  const koDropped = { short_term_borrowings: [["2022-12-31", "2373000000"]] } as const;
  assert.deepEqual(read(ko, koDropped), { debt: undefined, net_cash: undefined });
  assert.deepEqual(read(ko, koDropped, { short_term_borrowings: [FY] }), { debt: "45492000000", net_cash: "-29686000000" });
  // Forward direction: present short-term borrowings never explain a dropped commercial paper or current maturities line without a proof.
  assert.deepEqual(
    read({ cash_and_equivalents: "1000", short_term_borrowings: "200" }, { commercial_paper: [["2022-12-31", "100"]] }),
    { debt: undefined, net_cash: undefined },
  );
  assert.deepEqual(
    read({ cash_and_equivalents: "1000", short_term_borrowings: "200" }, { long_term_debt_and_lease_current: [["2022-12-31", "100"]] }),
    { debt: undefined, net_cash: undefined },
  );
  // Convertible current maturities at the same positive figure as short-term borrowings count once.
  assert.deepEqual(
    read({ cash_and_equivalents: "1000", short_term_borrowings: "200", convertible_debt_current: "200" }),
    { debt: "200", net_cash: "800" },
  );
  // Zero lines never match `mayHold`, so 0 short-term borrowings beside 0 current maturities inside a nonzero lease total certifies cleanly.
  assert.deepEqual(
    read({ cash_and_equivalents: "1000", short_term_borrowings: "0", long_term_debt_current: "0", long_term_debt_and_lease_current: "500" }),
    { debt: "500", net_cash: "500" },
  );
  assert.deepEqual(
    read({ cash_and_equivalents: "1000", short_term_borrowings: "0", long_term_debt_current: "0" }),
    { debt: "0", net_cash: "1000" },
  );
  // Two distinct mayHold targets both matching short-term borrowings exceed it when summed and fail closed.
  assert.deepEqual(
    read({ cash_and_equivalents: "1000", short_term_borrowings: "100", commercial_paper: "100", long_term_debt_current: "100" }),
    { debt: undefined, net_cash: undefined },
  );
});

test("FCF conversion divides by consolidated net income, and declines when only parent-attributable net income is on file", () => {
  // With noncontrolling interest ($125B consolidated vs $100B parent), $80B FCF converts at 64.00%, not 80.00%.
  const withNci = [...QUARTERS, ...YEARS].map((row) =>
    row.metric_key === "net_income_consolidated" && row.period_kind === "fiscal_y" ? { ...row, value: "125000000000" } : row,
  );
  const nciDossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(withNci)] });
  assert.equal(nciDossier.companies[0]!.annual_financials.status, "ok");
  assert.equal(derived(nciDossier, nciDossier.companies[0]!.annual_financials.data[0]!.values.fcf_conversion).value_text, "64.00%");

  // Without net_income_consolidated, FCF conversion declines rather than dividing by parent-attributable net_income.
  const withoutConsolidated = [...QUARTERS, ...YEARS].filter((row) => row.metric_key !== "net_income_consolidated");
  const declinedDossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(withoutConsolidated)] });
  assert.equal(declinedDossier.companies[0]!.annual_financials.status, "ok");
  assert.equal(declinedDossier.companies[0]!.annual_financials.data[0]!.values.fcf_conversion, undefined);
});

test("partial share counts decline issuer-wide valuation rather than understating market cap or falling back to older counts", () => {
  const olderFull = fact("shares_outstanding", "point", "2026-02-20", "24500000000", {
    fiscal_year: 2026,
    fiscal_period: "FY",
    reported_at: "2026-02-25T00:00:00.000Z",
    coverage_level: "full",
  });
  const latestPartial = fact("shares_outstanding", "point", "2026-05-20", "12000000000", {
    fiscal_year: 2027,
    fiscal_period: "Q1",
    reported_at: "2026-05-25T00:00:00.000Z",
    coverage_level: "partial",
  });
  const partialRows = [...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "shares_outstanding"), olderFull, latestPartial];
  const partialDossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(partialRows, { price: PRICE, splits: SPLITS_NONE })] });
  const partialVal = partialDossier.companies[0]!.valuation;
  assert.equal(partialVal.status, "ok");
  assert.equal(partialVal.data.values.shares, undefined);
  assert.equal(partialVal.data.values.market_cap, undefined);
  assert.equal(partialVal.data.values.enterprise_value, undefined);
  assert.equal(partialVal.data.values.ev_to_fcf, undefined);
  assert.equal(entry(partialDossier, partialVal.data.values.pe).value_text, "44.60x", "P/E still computes when share count is partial");
  assert.equal(partialVal.data.inputs, null);
  assert.equal(partialVal.data.reverse_dcf.kind, "declined");
  assert.equal(partialVal.data.reverse_dcf.reason_code, "incompatible_scope");

  // Same filing with both a full and partial row also declines.
  const sameFilingFull = fact("shares_outstanding", "point", "2026-05-19", "24300000000", {
    fact_id: stableUuid("dossier-test:shares-same-filing-full"),
    fiscal_year: 2027,
    fiscal_period: "Q1",
    reported_at: "2026-05-25T00:00:00.000Z",
    coverage_level: "full",
  });
  const mixedFiling = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "shares_outstanding"), sameFilingFull, latestPartial], { price: PRICE, splits: SPLITS_NONE })],
  });
  assert.equal(mixedFiling.companies[0]!.valuation.status, "ok");
  assert.equal(mixedFiling.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
  assert.equal(mixedFiling.companies[0]!.valuation.data.reverse_dcf.reason_code, "incompatible_scope");

  // A newer full count supersedes an older partial count.
  const olderPartial = fact("shares_outstanding", "point", "2026-02-20", "12000000000", {
    fiscal_year: 2026,
    fiscal_period: "FY",
    reported_at: "2026-02-25T00:00:00.000Z",
    coverage_level: "partial",
  });
  const newerFull = fact("shares_outstanding", "point", "2026-05-20", "24300000000", {
    fiscal_year: 2027,
    fiscal_period: "Q1",
    reported_at: "2026-05-25T00:00:00.000Z",
    coverage_level: "full",
  });
  const superseded = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "shares_outstanding"), olderPartial, newerFull], { price: PRICE, splits: SPLITS_NONE })],
  });
  assert.equal(superseded.companies[0]!.valuation.status, "ok");
  assert.equal(entry(superseded, superseded.companies[0]!.valuation.data.values.shares).numeric_value, "24300000000");
});

test("stale outstanding-share counts (> 130 days before cutoff) decline issuer-wide valuation", () => {
  const withoutShares = [...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "shares_outstanding")];
  // 2026-04-23 is 131 days before 2026-09-01 -> stale; must decline rather than falling back to annual diluted shares.
  const staleShares = fact("shares_outstanding", "point", "2026-04-23", "24300000000", {
    fiscal_year: 2026,
    fiscal_period: "FY",
    reported_at: "2026-04-25T00:00:00.000Z",
    coverage_level: "full",
  });
  const staleDossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...withoutShares, staleShares], { price: PRICE, splits: SPLITS_NONE })],
  });
  assert.equal(staleDossier.companies[0]!.valuation.status, "ok");
  assert.equal(staleDossier.companies[0]!.valuation.data.values.shares, undefined);
  assert.equal(staleDossier.companies[0]!.valuation.data.values.market_cap, undefined);
  assert.equal(entry(staleDossier, staleDossier.companies[0]!.valuation.data.values.pe).value_text, "44.60x", "P/E still computes when share count is stale");
  assert.equal(staleDossier.companies[0]!.valuation.data.inputs, null);
  assert.equal(staleDossier.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
  assert.equal(staleDossier.companies[0]!.valuation.data.reverse_dcf.reason_code, "stale_input");

  // 2026-04-24 is exactly 130 days before 2026-09-01 -> fresh.
  const boundaryFresh = fact("shares_outstanding", "point", "2026-04-24", "24300000000", {
    fiscal_year: 2026,
    fiscal_period: "FY",
    reported_at: "2026-04-26T00:00:00.000Z",
    coverage_level: "full",
  });
  const freshDossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...withoutShares, boundaryFresh], { price: PRICE, splits: SPLITS_NONE })],
  });
  assert.equal(freshDossier.companies[0]!.valuation.status, "ok");
  assert.equal(entry(freshDossier, freshDossier.companies[0]!.valuation.data.values.shares).numeric_value, "24300000000");
});

test("share counts and EPS use recorded split-basis dates and decline ambiguous share-count splits", () => {
  const twoForOne = { ...SPLITS_NONE, splits: [{ execution_date: "2026-06-10", split_from: "1", split_to: "2", provider_ref: null }] };
  const withoutShares = [...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "shares_outstanding")];

  // Split between cover-page count date (2026-06-01) and filing date (2026-06-20): basis is ambiguous, decline instead of halving market cap.
  const splitBetweenCountAndFiling = fact("shares_outstanding", "point", "2026-06-01", "24300000000", {
    fiscal_year: 2027,
    fiscal_period: "Q1",
    reported_at: "2026-06-20T00:00:00.000Z",
    coverage_level: "full",
    adjustment_basis: "as_filed",
    as_filed_on: "2026-06-01",
  });
  const betweenDossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...withoutShares, splitBetweenCountAndFiling], { price: PRICE, splits: twoForOne })],
  });
  assert.equal(betweenDossier.companies[0]!.valuation.status, "ok");
  assert.equal(betweenDossier.companies[0]!.valuation.data.values.market_cap, undefined);
  assert.equal(entry(betweenDossier, betweenDossier.companies[0]!.valuation.data.values.pe).value_text, "89.20x", "P/E still computes with split-restated EPS");
  assert.equal(betweenDossier.companies[0]!.valuation.data.inputs, null);
  assert.equal(betweenDossier.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
  assert.equal(betweenDossier.companies[0]!.valuation.data.reverse_dcf.reason_code, "incompatible_basis");

  // Split within 7 days before the count date (2026-06-15 vs 2026-06-10 split): also ambiguous.
  const splitWithinWindow = fact("shares_outstanding", "point", "2026-06-15", "24300000000", {
    fiscal_year: 2027,
    fiscal_period: "Q1",
    reported_at: "2026-06-20T00:00:00.000Z",
    coverage_level: "full",
    adjustment_basis: "as_filed",
    as_filed_on: "2026-06-15",
  });
  const windowDossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...withoutShares, splitWithinWindow], { price: PRICE, splits: twoForOne })],
  });
  assert.equal(windowDossier.companies[0]!.valuation.status, "ok");
  assert.equal(windowDossier.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
  assert.equal(windowDossier.companies[0]!.valuation.data.reverse_dcf.reason_code, "incompatible_basis");

  // Pre-split count with recorded as_filed_on well before split restates cleanly, and EPS uses its recorded as_filed_on rather than reported_at.
  const cleanPreSplit = fact("shares_outstanding", "point", "2026-05-20", "24300000000", {
    fiscal_year: 2027,
    fiscal_period: "Q1",
    reported_at: "2026-05-25T00:00:00.000Z",
    coverage_level: "full",
    adjustment_basis: "as_filed",
    as_filed_on: "2026-05-20",
  });
  const epsRecordedBasis = withoutShares.map((row) =>
    row.metric_key === "eps_diluted" && row.period_kind === "fiscal_y"
      ? { ...row, reported_at: "2026-06-20T00:00:00.000Z", adjustment_basis: "as_filed", as_filed_on: "2026-06-01" }
      : row,
  );
  const cleanDossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...epsRecordedBasis, cleanPreSplit], { price: PRICE, splits: twoForOne })],
  });
  assert.equal(cleanDossier.companies[0]!.valuation.status, "ok");
  assert.equal(entry(cleanDossier, cleanDossier.companies[0]!.valuation.data.values.shares).numeric_value, "48600000000");
  // EPS $4.00 restated from as_filed_on 2026-06-01 across the 2026-06-10 2:1 split -> $2.00; $178.40 / $2.00 = 89.20x.
  assert.equal(entry(cleanDossier, cleanDossier.companies[0]!.valuation.data.values.pe).value_text, "89.20x");

  // A non-as_filed adjustment_basis (e.g. split_adjusted with no reference date) declines.
  const splitAdjustedShares = fact("shares_outstanding", "point", "2026-05-20", "24300000000", {
    fiscal_year: 2027,
    fiscal_period: "Q1",
    reported_at: "2026-05-25T00:00:00.000Z",
    coverage_level: "full",
    adjustment_basis: "split_adjusted",
  });
  const unverifiedBasis = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...withoutShares, splitAdjustedShares], { price: PRICE, splits: SPLITS_NONE })],
  });
  assert.equal(unverifiedBasis.companies[0]!.valuation.status, "ok");
  assert.equal(unverifiedBasis.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
  assert.equal(unverifiedBasis.companies[0]!.valuation.data.reverse_dcf.reason_code, "incompatible_basis");
});

test("P/E still computes with no share count on file, and conflicting period facts are declined", () => {
  const noShares = [...QUARTERS, ...YEARS.filter((row) => row.metric_key !== "shares_outstanding" && row.metric_key !== "weighted_average_diluted_shares")];
  const peOnly = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(noShares, { price: PRICE, splits: SPLITS_NONE })] });
  const valuation = peOnly.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  assert.equal(valuation.data.values.market_cap, undefined);
  assert.equal(valuation.data.values.enterprise_value, undefined);
  assert.equal(entry(peOnly, valuation.data.values.pe).value_text, "44.60x");
  assert.equal(valuation.data.reverse_dcf.kind, "declined");
  assert.equal(valuation.data.reverse_dcf.reason_code, "missing_input");

  // Two conflicting gross_profit rows for the same quarter omit gross_profit and gross_margin instead of picking one.
  const conflictingGp = fact("gross_profit", "fiscal_q", "2026-07-26", "40000000000", {
    fact_id: stableUuid("dossier-test:conflicting-gp"),
    period_start: "2026-04-27",
    fiscal_year: 2027,
    fiscal_period: "Q2",
  });
  const conflicted = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, conflictingGp])] });
  const quarters = conflicted.companies[0]!.quarterly_financials;
  assert.equal(quarters.status, "ok");
  assert.equal(quarters.data[0]!.values.gross_profit, undefined);
  assert.equal(quarters.data[0]!.values.gross_margin, undefined);
});

test("a stale cached bar declines valuation in live mode, while frozen-data mode explicitly permits historical bars", () => {
  const staleBarData = { value: "178.40", trade_date: "2026-08-28", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-28", currency: "USD" };
  const live = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: ok(staleBarData), splits: SPLITS_NONE })] });
  assert.equal(live.companies[0]!.valuation.status, "ok");
  assert.equal(live.companies[0]!.valuation.data.values.price, undefined);
  assert.equal(live.companies[0]!.valuation.data.values.market_cap, undefined);
  assert.equal(live.companies[0]!.valuation.data.values.pe, undefined);
  assert.equal(live.companies[0]!.valuation.data.inputs, null);
  assert.equal(live.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
  assert.equal(live.companies[0]!.valuation.data.reverse_dcf.reason_code, "stale_input");

  const frozen = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: ok({ ...staleBarData, frozen: true }), splits: SPLITS_NONE })] });
  assert.equal(frozen.companies[0]!.valuation.status, "ok");
  assert.equal(entry(frozen, frozen.companies[0]!.valuation.data.values.price).value_text, "$178.40");
  assert.equal(entry(frozen, frozen.companies[0]!.valuation.data.values.pe).value_text, "44.60x");

  // A declined price read (e.g. conflicting price observations) declines all valuation outputs with its reason.
  const conflicted = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([...QUARTERS, ...YEARS], {
      price: { status: "declined", reason_code: "conflicting_evidence", text: "The price is not shown: conflicting market price observations are on file at the latest trade time." },
      splits: SPLITS_NONE,
    })],
  });
  const conflictedVal = conflicted.companies[0]!.valuation;
  assert.equal(conflictedVal.status, "ok");
  assert.deepEqual(conflictedVal.data.values, {});
  assert.equal(conflictedVal.data.inputs, null);
  assert.equal(conflictedVal.data.reverse_dcf.kind, "declined");
  assert.equal(conflictedVal.data.reverse_dcf.reason_code, "conflicting_evidence");
});

const peerRead = (name: string, scale: bigint, rows: ReadonlyArray<FactRow> = [...QUARTERS, ...YEARS], price = PRICE) => companyRead(
  rows.map((row) => ({
    ...row,
    fact_id: stableUuid(`${name}:${row.fact_id}`),
    value: row.metric_key === "operating_income" ? String((BigInt(row.value) * scale) / 100n) : row.value,
  })),
  { issuer_id: stableUuid(`dossier-test:${name}`), company: name, price, splits: SPLITS_NONE },
);
const continuingOcf = (rows: ReadonlyArray<FactRow>) => rows.map((row) => (row.metric_key === "operating_cash_flow" ? { ...row, concept_scopes: ["continuing_operations_ocf" as const] } : row));

test("a comparison mints each pair's spreads once, larger minus smaller, keeps their ids when a company is added, and shows only for two to five companies", () => {
  const two = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: SPLITS_NONE }), peerRead("PEER", 50n)] });
  assert.equal(two.comparison?.spreads.length, 1);
  const spreads = two.comparison!.spreads[0]!.ids.map((id) => derived(two, id));
  const margin = spreads.find((spread) => spread.label === "Operating margin spread (ACME minus PEER, latest FY)")!;
  assert.equal(margin.numeric_value, "30", "60% against 30% on FY2026's $120B and $60B of operating income over $200B of revenue");
  assert.equal(margin.unit, "percentage_points");
  assert.equal(margin.value_text, "30.00 pp");
  assert.equal(margin.operand_fact_ids.length, 4);
  assert.ok(spreads.some((spread) => spread.label === "EV/EBIT spread (PEER minus ACME)" && Number(spread.numeric_value) > 0), "the cheaper company is subtracted, so the value is never negative");
  assert.ok(!spreads.some((spread) => spread.label.startsWith("Gross margin spread") && spread.numeric_value !== "0"), "equal gross margins spread to zero");

  const three = extendTurnDossier(two, { companies: [peerRead("THIRD", 75n)] }).dossier;
  for (const [id, held] of two.entries) assert.deepEqual(three.entries.get(id), held, `${id} is unchanged`);
  assert.deepEqual(three.comparison!.spreads[0], two.comparison!.spreads[0], "the first pair keeps its spreads");
  const lastHeld = Math.max(...[...two.entries.keys()].filter((id) => id.startsWith("D")).map((id) => Number(id.slice(1))));
  assert.ok(three.comparison!.spreads[1]!.ids.every((id) => Number(id.slice(1)) > lastHeld));

  const markdown = renderDossierMarkdown(three);
  assert.ok(markdown.indexOf("## Side-by-side comparison") > markdown.indexOf("## THIRD"), "the comparison follows every company's section");
  assert.match(markdown, /\n\| Metric \| ACME \| PEER \| THIRD \|\n/u);
  assert.match(markdown, /\n\| Latest FY operating margin \| 60\.00% \[D\d+\] \| 30\.00% \[D\d+\] \| 45\.00% \[D\d+\] \|\n/u);
  assert.match(markdown, /\n- Operating margin spread \(ACME minus PEER, latest FY\): 30\.00 pp \[D\d+\] \(FY2026 \(ended 2026-01-25\)\)\n/u);
  assert.match(markdown, /\n\| Latest FY total debt \| \$8\.00B \[F\d+\] \|/u);
  assert.doesNotMatch(markdown, /\| (YTD return|1Y return) \|/u, "a metric no company has on file takes no row");
  assert.doesNotMatch(markdown, /Fiscal calendars differ/u, "one calendar, no warning");
  assert.doesNotMatch(renderDossierMarkdown({ ...three, companies: [three.companies[2]!] }), /Side-by-side/u, "a one-company snippet shows no comparison");

  const six = ["B", "C", "D", "E", "F"].reduce((dossier, name) => extendTurnDossier(dossier, { companies: [peerRead(name, 50n)] }).dossier, buildTurnDossier({ as_of: AS_OF, companies: [companyRead(QUARTERS)] }));
  assert.equal(six.companies.length, 6);
  assert.equal(six.comparison, undefined);
  assert.doesNotMatch(renderDossierMarkdown(six), /Side-by-side/u);
});

test("10-K claims and earnings-release commentary are listed apart, each line naming its source", () => {
  const claim = (key: string, predicate: string, period: string, text: string) => ({ claim_id: stableUuid(`dossier-test:${key}`), source_id: SOURCE, document_id: stableUuid(`dossier-test:doc:${key}`), predicate, text, published_at: null, period });
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead(QUARTERS, { filing_claims: ok([
      claim("risk", "risk.factor", "10-K filed 2026-02-25", "We depend on foundries."),
      claim("why", "management.explanation.revenue", "earnings release, quarter ended 2026-07-26", "Data Center revenue grew on Blackwell demand."),
    ]) })],
  });
  const markdown = renderDossierMarkdown(dossier);
  assert.match(markdown, /\n### 10-K claims\n- 10-K filed 2026-02-25: "We depend on foundries\." \[C1\]\n\n### Earnings-release commentary \(8-K Item 2\.02 exhibits, not the 10-K\)\n- earnings release, quarter ended 2026-07-26: "Data Center revenue grew on Blackwell demand\." \[C2\]\n/u);
});

test("a comparison keeps each company's FCF definition and growth hurdle in its cells, and spreads FCF multiples only on one definition", () => {
  // Frozen reads, so each company has a base rate to compare.
  const halfPrice = ok({ ...BAR, value: "89.20", frozen: true });
  const mixed = buildTurnDossier({ as_of: AS_OF, companies: [peerRead("ACME", 100n, continuingOcf([...QUARTERS, ...YEARS]), FROZEN_PRICE), peerRead("PEER", 100n, undefined, halfPrice)] });
  const labels = mixed.comparison!.spreads[0]!.ids.map((id) => derived(mixed, id).label);
  assert.ok(!labels.some((label) => label.startsWith("EV/FCF spread")), "continuing-operations FCF against FCF gives no EV/FCF spread");
  assert.ok(labels.some((label) => label.startsWith("EV/EBIT spread")));
  const same = buildTurnDossier({ as_of: AS_OF, companies: [peerRead("ACME", 100n, continuingOcf([...QUARTERS, ...YEARS])), peerRead("PEER", 100n, continuingOcf([...QUARTERS, ...YEARS]), halfPrice)] });
  const sameEvFcf = same.comparison!.spreads[0]!.ids.map((id) => derived(same, id)).find((item) => item.label.startsWith("EV/FCF spread"));
  assert.ok(sameEvFcf, "one FCF definition on both sides still spreads");
  assert.deepEqual(sameEvFcf.concept_scopes, ["continuing_operations_ocf"]);
  assert.match(renderDossierMarkdown(same), /- EV\/FCF spread .* \(Free cash flow \(continuing-operations OCF less PP&E cash capex\)\): /u);

  const markdown = renderDossierMarkdown(mixed);
  const row = (name: string) => markdown.split("\n").find((line) => line.startsWith(`| ${name} |`));
  assert.match(row("Latest FY FCF") ?? "", /^\| Latest FY FCF \| \$80\.00B \[D\d+\] \(Free cash flow \(continuing-operations OCF less PP&E cash capex\)\) \| \$80\.00B \[D\d+\] \|$/u);
  assert.match(row("EV/FCF") ?? "", /^\| EV\/FCF \| \d+\.\d\dx \[D\d+\] \(Free cash flow \(continuing-operations OCF less PP&E cash capex\)\) \| \d+\.\d\dx \[D\d+\] \|$/u);

  assert.equal(row("Base rate (5Y FCF growth)"), undefined);
  const cells = mixed.companies.map((company) => {
    const reverse = company.valuation.status === "ok" ? company.valuation.data.reverse_dcf : null;
    assert.ok(reverse?.kind === "value" && reverse.base_rate !== null);
    const base = derived(mixed, reverse.base_rate);
    assert.match(base.label, new RegExp(`^Share of \\d+ five-year windows \\(revenue_\\w+\\) whose FCF grew at least ${entry(mixed, reverse.required_growth).value_text.replace(".", "\\.")} a year$`, "u"));
    return { hurdle: entry(mixed, reverse.required_growth).value_text, cell: `${base.label}: ${base.value_text} [${base.id}]` };
  });
  assert.notEqual(cells[0]!.hurdle, cells[1]!.hurdle, "half the price needs less growth");
  assert.equal(row("Historical windows meeting implied growth"), `| Historical windows meeting implied growth | ${cells.map(({ cell }) => cell).join(" | ")} |`);
});

test("a YTD return spread needs both returns on one window and split basis, and keeps the series it rests on", () => {
  const [acme, peer] = ["e4444444-4444-4444-8444-444444444444", "e5555555-5555-4555-8555-555555555555"];
  const spec = (series_ref: string, changed: Partial<YtdSpec> = {}): YtdSpec => ({ series_ref, baseline_date: "2025-12-31", end_date: "2026-08-31", adjustment_basis: "split_adjusted", ...changed });
  const spreadOf = (dossier: TurnDossier) => [...dossier.entries.values()].find((held): held is DerivedEntry => held.kind === "derived" && held.label.startsWith("YTD return spread"));
  const later = (changed: Partial<YtdSpec>, charted = true) => extendTurnDossier(
    buildTurnDossier({ as_of: AS_OF, companies: [ytdCompany("ACME", acme, "12.5", [ytdChart([spec(acme)])])] }),
    { companies: [ytdCompany("PEER", peer, "5", charted ? [ytdChart([spec(peer, changed)])] : [])] },
  ).dossier;

  const combined = buildTurnDossier({ as_of: AS_OF, companies: [ytdCompany("ACME", acme, "12.5", [ytdChart([spec(acme), spec(peer)])]), ytdCompany("PEER", peer, "5", [])] });
  const spread = spreadOf(combined);
  assert.ok(spread, "the second line of one combined chart is read from that chart");
  assert.equal(spread.label, "YTD return spread (ACME minus PEER)");
  assert.equal(spread.numeric_value, "7.5");
  assert.deepEqual(spread.series_refs, [acme, peer]);
  assert.equal(spreadOf(later({}))?.numeric_value, "7.5", "a company read mid-turn on the same window and basis");

  assert.equal(spreadOf(later({ end_date: "2026-08-28" })), undefined, "returns ending on different sessions");
  assert.equal(spreadOf(later({ baseline_date: "2026-01-02" })), undefined, "returns from different baseline closes");
  assert.equal(spreadOf(later({ adjustment_basis: "split_and_div_adjusted" })), undefined, "a price return against a total return");
  assert.equal(spreadOf(later({}, false)), undefined, "a return whose chart is not on file");
});

test("spreads skip fiscal periods ending more than 45 days apart and print their period context", () => {
  const shiftDate = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const shiftRows = (rows: ReadonlyArray<FactRow>, yearDays: number, quarterDays: number) => rows.map((row) => {
    const days = row.period_kind === "fiscal_q" ? quarterDays : row.fiscal_period === "FY" ? yearDays : 0;
    if (days === 0 || row.period_end === null) return row;
    return { ...row, period_end: shiftDate(row.period_end, days), ...(row.period_start ? { period_start: shiftDate(row.period_start, days) } : {}) };
  });
  const offsetQuarter = buildTurnDossier({
    as_of: AS_OF,
    companies: [
      companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: SPLITS_NONE }),
      peerRead("OFFSETQ", 50n, shiftRows([...QUARTERS, ...YEARS], -29, -86)),
    ],
  });
  const offsetQLabels = offsetQuarter.comparison!.spreads[0]!.ids.map((id) => derived(offsetQuarter, id).label);
  assert.ok(offsetQLabels.includes("Operating margin spread (ACME minus OFFSETQ, latest FY)"), "29 days apart still spreads FY");
  assert.ok(!offsetQLabels.some((label) => label.includes("latest quarter")), "86 days apart skips latest-quarter spread");
  assert.match(renderDossierMarkdown(offsetQuarter), /- Operating margin spread \(ACME minus OFFSETQ, latest FY\): 30\.00 pp \[D\d+\] \(ACME FY2026 \(ended 2026-01-25\) vs OFFSETQ FY2026 \(ended 2025-12-27\)\)/u);

  const offsetYear = buildTurnDossier({
    as_of: AS_OF,
    companies: [
      companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: SPLITS_NONE }),
      peerRead("OFFSETY", 50n, shiftRows([...QUARTERS, ...YEARS], -209, 0)),
    ],
  });
  const offsetYLabels = offsetYear.comparison!.spreads[0]!.ids.map((id) => derived(offsetYear, id).label);
  assert.ok(!offsetYLabels.some((label) => label.includes("latest FY") || label.startsWith("EV/") || label.startsWith("P/E")), "FYs 209 days apart skip FY and FY-multiple spreads");
  assert.ok(offsetYLabels.includes("Operating margin spread (ACME minus OFFSETY, latest quarter)"), "aligned quarters still spread");
});

test("mixed-currency or conflicting balance lines withhold debt, net cash, and EV with specific reasons", () => {
  const withoutDebt = YEARS.filter((row) => row.metric_key !== "long_term_debt" && row.metric_key !== "short_term_debt");
  const mixed = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([
      ...QUARTERS,
      ...withoutDebt,
      fact("debt_current", "point", "2026-01-25", "100000000", { fiscal_year: 2026, fiscal_period: "FY", currency: "USD" }),
      fact("long_term_debt_current", "point", "2026-01-25", "90000000", { fiscal_year: 2026, fiscal_period: "FY", currency: "EUR" }),
    ], { price: PRICE, splits: SPLITS_NONE })],
  });
  assert.equal(mixed.companies[0]!.annual_financials.status, "ok");
  assert.equal(mixed.companies[0]!.annual_financials.data[0]!.values.total_debt, undefined);
  assert.equal(mixed.companies[0]!.annual_financials.data[0]!.values.net_cash, undefined);
  assert.equal(mixed.companies[0]!.valuation.status, "ok");
  assert.equal(mixed.companies[0]!.valuation.data.values.enterprise_value, undefined);
  assert.ok(mixed.companies[0]!.valuation.data.notes.some((note) => note.includes("different currencies")));

  const partsExceed = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([
      ...QUARTERS,
      ...withoutDebt,
      fact("debt_current", "point", "2026-01-25", "60000000", { fiscal_year: 2026, fiscal_period: "FY" }),
      fact("long_term_debt_current", "point", "2026-01-25", "40000000", { fiscal_year: 2026, fiscal_period: "FY" }),
      fact("short_term_borrowings", "point", "2026-01-25", "30000000", { fiscal_year: 2026, fiscal_period: "FY" }),
    ], { price: PRICE, splits: SPLITS_NONE })],
  });
  assert.equal(partsExceed.companies[0]!.valuation.status, "ok");
  assert.equal(partsExceed.companies[0]!.valuation.data.values.enterprise_value, undefined);
  assert.ok(partsExceed.companies[0]!.valuation.data.notes.some((note) => note.includes("conflict or overlap")));
  assert.ok(!partsExceed.companies[0]!.valuation.data.notes.some((note) => note.includes("missing or ineligible")));
});

test("the fiscal calendar warning names each company's latest year and quarter by label and end date", () => {
  const lagging = peerRead("LAG", 50n, [...QUARTERS.filter((row) => row.period_end! < "2026-04-01"), ...YEARS]);
  const markdown = renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: SPLITS_NONE }), lagging] }));
  assert.match(markdown, /\n- Fiscal calendars differ: ACME latest fiscal year FY2026 ended 2026-01-25, latest quarter Q2 FY2027 ended 2026-07-26; LAG latest fiscal year FY2026 ended 2026-01-25, latest quarter Q4 FY2026 ended 2026-01-25\. The latest quarters end about 6 months apart/u);
});

test("retail 12-week and 16-week fiscal quarters (e.g. Costco) appear in quarterly financials", () => {
  const costcoQuarters = [
    fact("revenue", "fiscal_q", "2026-08-30", "84400000000", { period_start: "2026-05-11", fiscal_year: 2026, fiscal_period: "Q4" }),
    fact("revenue", "fiscal_q", "2026-05-10", "63200000000", { period_start: "2026-02-16", fiscal_year: 2026, fiscal_period: "Q3" }),
    fact("revenue", "fiscal_q", "2025-08-31", "79700000000", { period_start: "2025-05-12", fiscal_year: 2025, fiscal_period: "Q4" }),
  ];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(costcoQuarters)] });
  const quarters = dossier.companies[0]!.quarterly_financials;
  assert.equal(quarters.status, "ok");
  assert.deepEqual(quarters.data.map((row) => row.period), ["Q4 FY2026", "Q3 FY2026", "Q4 FY2025"]);
  assert.ok(quarters.data[0]!.values.revenue_growth_yoy, "16-week Q4 matches its year-ago 16-week Q4");
});

const continuingEps = (rows: ReadonlyArray<FactRow>) => rows.map((row) => (row.metric_key === "eps_diluted" ? { ...row, concept_scopes: ["continuing_operations_eps" as const] } : row));
const CONTINUING_EPS = "EPS (diluted, continuing operations, excludes discontinued operations)";

test("diluted EPS filed for continuing operations names that scope in its label, P/E's label and a note (#875)", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(continuingEps([...QUARTERS, ...YEARS]), { price: PRICE, splits: SPLITS_NONE })] });
  const annual = dossier.companies[0]!.annual_financials;
  assert.equal(annual.status, "ok");
  assert.equal(entry(dossier, annual.data[0]!.values.eps_diluted).label, CONTINUING_EPS);
  const valuation = dossier.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  const pe = derived(dossier, valuation.data.values.pe);
  assert.equal(pe.label, `P/E on FY2026 ${CONTINUING_EPS}`);
  assert.equal(pe.value_text, "44.60x", "the scope changes the label, not the figure");
  assert.deepEqual(pe.concept_scopes, ["continuing_operations_eps"]);
  assert.ok(valuation.data.notes.includes(`Note: FY2026 ${CONTINUING_EPS}.`));
  const markdown = renderDossierMarkdown(dossier);
  assert.match(markdown, /- FY2026 \(ended 2026-01-25\): .*EPS \(diluted, continuing operations, excludes discontinued operations\) \$4\.00 \[F\d+\]/u);
  assert.match(markdown, /P\/E on FY2026 EPS \(diluted, continuing operations, excludes discontinued operations\)/u);

  const total = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: PRICE, splits: SPLITS_NONE })] });
  const totalValuation = total.companies[0]!.valuation;
  assert.equal(totalValuation.status, "ok");
  assert.equal(derived(total, totalValuation.data.values.pe).label, "P/E on FY2026 diluted EPS");
  assert.equal(derived(total, totalValuation.data.values.pe).concept_scopes, undefined);
  assert.ok(!totalValuation.data.notes.some((note) => note.includes("continuing operations")));
  assert.match(renderDossierMarkdown(total), /- FY2026 \(ended 2026-01-25\): .*diluted EPS \$4\.00 \[F\d+\]/u);
});

test("a comparison names continuing-operations EPS in its P/E cell, and spreads P/E only on one EPS definition (#875)", () => {
  const halfPrice = ok({ value: "89.20", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" });
  const mixed = buildTurnDossier({ as_of: AS_OF, companies: [peerRead("ACME", 100n, continuingEps([...QUARTERS, ...YEARS])), peerRead("PEER", 100n, undefined, halfPrice)] });
  const labels = mixed.comparison!.spreads[0]!.ids.map((id) => derived(mixed, id).label);
  assert.ok(!labels.some((label) => label.startsWith("P/E spread")), "continuing-operations EPS against total EPS gives no P/E spread");
  assert.ok(labels.some((label) => label.startsWith("EV/EBIT spread")));
  const row = renderDossierMarkdown(mixed).split("\n").find((line) => line.startsWith("| P/E |"));
  assert.match(row ?? "", /^\| P\/E \| 44\.60x \[D\d+\] \(EPS \(diluted, continuing operations, excludes discontinued operations\)\) \| 22\.30x \[D\d+\] \|$/u);

  const same = buildTurnDossier({ as_of: AS_OF, companies: [peerRead("ACME", 100n, continuingEps([...QUARTERS, ...YEARS])), peerRead("PEER", 100n, continuingEps([...QUARTERS, ...YEARS]), halfPrice)] });
  const samePe = same.comparison!.spreads[0]!.ids.map((id) => derived(same, id)).find((item) => item.label.startsWith("P/E spread"));
  assert.ok(samePe, "one EPS definition on both sides still spreads");
  assert.deepEqual(samePe.concept_scopes, ["continuing_operations_eps"]);
  assert.match(renderDossierMarkdown(same), /- P\/E spread .* \(EPS \(diluted, continuing operations, excludes discontinued operations\)\): /u);
});

test("reported EPS growth and its consensus gap need both years' diluted EPS on one scope, and name a continuing-operations one (#875)", () => {
  const facts = [...QUARTERS, ...YEARS, fact("eps_diluted", "fiscal_y", "2025-01-26", "2.50", { period_start: "2024-01-28", fiscal_year: 2025, fiscal_period: "FY" })];
  const build = (rows: ReadonlyArray<FactRow>) =>
    buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, consensus: ok([capture("2026-08-28", "eps_growth_this_y", "45%", "FY2027")]) })] });
  const continuing = build(continuingEps(facts));
  const [eps] = labelled(continuing, `${CONTINUING_EPS} growth vs FY2025`);
  assert.deepEqual([eps?.numeric_value, eps?.concept_scopes], ["60", ["continuing_operations_eps"]]);
  const [gap] = labelled(continuing, `Attributed consensus EPS growth for FY2027 minus reported ${CONTINUING_EPS} growth for FY2026`);
  assert.deepEqual([gap?.numeric_value, gap?.concept_scopes], ["-15", ["continuing_operations_eps"]]);

  const fy2025Continuing = facts.map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2025-01-26" ? { ...row, concept_scopes: ["continuing_operations_eps" as const] } : row));
  const mixed = build(fy2025Continuing);
  const section = mixed.companies[0]!.consensus;
  assert.equal(section.status, "ok");
  assert.ok(![...mixed.entries.values()].some((value) => value.kind === "derived" && /EPS growth (vs|for FY2026)/u.test(value.label)), "no growth or gap across EPS scopes");
  assert.equal(section.data.growth.at(-1), `No gap to consensus: FY2026 diluted EPS and FY2025 ${CONTINUING_EPS} are not on one scope.`);
});

// A 10-K's balance sheet read for lines that may hold debt on its own date (#886), by default COST's FY2026 one, which reads in full.
const faceAt = (overrides: Partial<BalanceFaceRead> = {}): BalanceFaceRead => ({
  period_end: FY, source_id: INDEX_SOURCE, evidence_ref: INDEX, evidence_hash: "c".repeat(64), statement_role: ROLE, unread_debt_lines: [], off_face_debt_lines: [], finance_lease_lines: {}, unread_debt_amounts: null, liabilities_ceiling: null, failure: null,
  reported_at: "2026-03-01T00:00:00.000Z", observed_at: "2026-03-02T10:00:00.000Z", ...overrides,
});

// COST's FY2026 year beside the face reads given: certified as before, or withheld with the note given.
const COST_FACE_ROWS = [
  ...QUARTERS,
  ...YEARS.filter((row) => !(row.period_kind === "point" && row.period_end === FY && row.metric_key !== "shares_outstanding")),
  ...Object.entries(SHAPES.COST.lines).map(([metric, value]) => fact(metric, "point", FY, value, { fiscal_year: 2026, fiscal_period: "FY" })),
];
const faceDossier = (faces?: CompanyRead["balance_faces"]) =>
  buildTurnDossier({ as_of: AS_OF, companies: [companyRead(COST_FACE_ROWS, { price: PRICE, splits: SPLITS_NONE, balance_presence: ok({}), ...(faces === undefined ? {} : { balance_faces: faces }) })] });
const faceYearOf = (dossier: TurnDossier) => (dossier.companies[0]!.annual_financials.status === "ok" ? dossier.companies[0]!.annual_financials.data[0]!.values : {});
const debtCertified = (why: string, faces?: CompanyRead["balance_faces"]) => {
  const dossier = faceDossier(faces);
  assert.equal(derived(dossier, faceYearOf(dossier).total_debt).numeric_value, SHAPES.COST.debt, why);
  assert.equal(derived(dossier, faceYearOf(dossier).net_cash).numeric_value, SHAPES.COST.net_cash, why);
  const valuation = dossier.companies[0]!.valuation;
  assert.ok(valuation.status === "ok" && valuation.data.values.enterprise_value !== undefined && valuation.data.values.ev_to_revenue !== undefined && valuation.data.reverse_dcf.kind === "value", why);
};
const debtWithheld = (why: string, faces: CompanyRead["balance_faces"], text?: string) => {
  const dossier = faceDossier(faces);
  const year = faceYearOf(dossier);
  assert.deepEqual([year.total_debt, year.net_cash], [undefined, undefined], why);
  assert.ok(year.cash !== undefined, `${why}: the cash side is not gated`);
  const valuation = dossier.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  assert.deepEqual([valuation.data.values.enterprise_value, valuation.data.values.ev_to_fcf, valuation.data.values.ev_to_ebit, valuation.data.values.ev_to_revenue, valuation.data.inputs], [undefined, undefined, undefined, undefined, null], why);
  for (const metric of ["price", "shares", "market_cap", "pe"] as const) assert.ok(valuation.data.values[metric] !== undefined, `${why}: ${metric} does not rest on debt`);
  if (text === undefined) return;
  assert.deepEqual(valuation.data.reverse_dcf, { kind: "declined", reason_code: "absence_unverified", text: `The reverse DCF is not computed: ${text}.` }, why);
  assert.ok(valuation.data.notes.includes(`Enterprise value is not shown: ${text}.`), why);
  assert.ok(renderDossierMarkdown(dossier).includes(`Enterprise value is not shown: ${text}.`), why);
};

test("total debt, net cash, EV, its multiples and the reverse DCF are withheld while the 10-K's balance sheet presents a line nothing reads that may hold debt (#886)", () => {
  const certified = debtCertified;
  const withheld = debtWithheld;

  certified("no read on file (a golden or older store) changes nothing");
  certified("a balance sheet whose debt side reads in full", ok([faceAt()]));
  certified("a read of another balance date", ok([faceAt({ period_end: "2025-01-26", unread_debt_lines: ["NotesPayableCurrent"] })]));
  withheld("an unmapped us-gaap borrowing and a company line", ok([faceAt({ unread_debt_lines: ["NotesPayableCurrent", "orcl:NotesPayable"] })]),
    `total debt at ${FY} is withheld: the balance sheet (${ROLE}) of the 10-K filed 2026-03-01 presents us-gaap:NotesPayableCurrent, orcl:NotesPayable, which may hold debt the stored debt lines do not account for, per ${INDEX} (sha256 ${"c".repeat(64)})`);
  withheld("an index that could not be fetched", ok([faceAt({ evidence_hash: null, statement_role: null, unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null, failure: "its index could not be fetched (sec_edgar: HTTP 503)" })]),
    `total debt at ${FY} is withheld: the balance sheet of the 10-K filed 2026-03-01 was not read for lines that may hold debt, since its index could not be fetched (sec_edgar: HTTP 503), per ${INDEX}`);
  withheld("an unread face read", { status: "read_failed", reason: "the read failed" });

  // The newest 10-K's read for the date: a read of its index over a failure to fetch it, and of those the newest.
  const unread = faceAt({ unread_debt_lines: ["LongTermDebt"] });
  const failure = { evidence_hash: null, statement_role: null, unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null, failure: "its index could not be fetched (sec_edgar: HTTP 503)" };
  const rejected = { statement_role: null, unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null, failure: "its index presents no single balance sheet whose monetary lines each have a debit or credit balance" };
  const later = { observed_at: "2026-03-05T00:00:00.000Z" };
  certified("a later read once the line is reviewed", ok([unread, faceAt(later)]));
  withheld("a read newer than the one that read in full", ok([faceAt(), faceAt({ unread_debt_lines: ["LongTermDebt"], ...later })]));
  certified("a later failure to fetch the same index", ok([faceAt(), faceAt({ ...failure, ...later })]));
  certified("a later read of an index an outage kept unread", ok([faceAt({ ...failure, observed_at: "2026-03-01T12:00:00.000Z" }), faceAt(later)]));
  withheld("a later reading of the same index that rejects it", ok([faceAt(), faceAt({ ...rejected, ...later })]),
    `total debt at ${FY} is withheld: the balance sheet of the 10-K filed 2026-03-01 was not read for lines that may hold debt, since ${rejected.failure}, per ${INDEX} (sha256 ${"c".repeat(64)})`);
  withheld("a rejected index over a later failure to fetch it", ok([faceAt(rejected), faceAt({ ...failure, ...later })]),
    `total debt at ${FY} is withheld: the balance sheet of the 10-K filed 2026-03-01 was not read for lines that may hold debt, since ${rejected.failure}, per ${INDEX} (sha256 ${"c".repeat(64)})`);
  withheld("a newer filing's read for the date", ok([faceAt(), faceAt({ ...failure, source_id: stableUuid("dossier-test:10-K/A"), reported_at: "2026-04-01T00:00:00.000Z" })]));
});

test("total debt is withheld while the 10-K states a debt line on no line of its balance sheet that a presented line may hold (#890)", () => {
  const index = `${INDEX} (sha256 ${"c".repeat(64)})`;
  debtCertified("a read stored before off-face lines were recorded", ok([faceAt({ off_face_debt_lines: null })]));
  debtCertified("off-face lines at another balance date", ok([faceAt({ period_end: "2025-01-26", off_face_debt_lines: ["CommercialPaper"] })]));
  // LIN's FY2025 10-K: its 4.226B of commercial paper, which its short-term debt holds, is stated in a note alone.
  debtWithheld("commercial paper stated off the face", ok([faceAt({ off_face_debt_lines: ["CommercialPaper"] })]),
    `total debt at ${FY} is withheld: the 10-K filed 2026-03-01 states us-gaap:CommercialPaper on no line of its balance sheet (${ROLE}), so a presented debt line may already hold it and the sum would count it twice, per ${index}`);
  debtWithheld("an unread face line and an off-face line", ok([faceAt({ unread_debt_lines: ["LongTermDebt"], off_face_debt_lines: ["LongTermDebtCurrent", "ShortTermBorrowings"] })]),
    `total debt at ${FY} is withheld: the balance sheet (${ROLE}) of the 10-K filed 2026-03-01 presents us-gaap:LongTermDebt, which may hold debt the stored debt lines do not account for; and the 10-K filed 2026-03-01 states us-gaap:LongTermDebtCurrent, us-gaap:ShortTermBorrowings on no line of its balance sheet (${ROLE}), so a presented debt line may already hold them and the sum would count them twice, per ${index}`);
  debtWithheld("the newest read names one", ok([faceAt(), faceAt({ off_face_debt_lines: ["CommercialPaper"], observed_at: "2026-03-05T00:00:00.000Z" })]));
  debtCertified("a later read that names none", ok([faceAt({ off_face_debt_lines: ["CommercialPaper"] }), faceAt({ observed_at: "2026-03-05T00:00:00.000Z" })]));
});

// The approximate valuation beside a withheld total debt (spec 2026-12-21): its debt and cash ranges, priced at both ends.
const approximateOf = (dossier: TurnDossier) => {
  const valuation = dossier.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  return valuation.data.approximate;
};

test("a withheld debt side shows approximate net cash, EV and reverse DCF at both ends, labelled approximate (#spec 2026-12-21)", () => {
  const faces = ok([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })]);
  debtWithheld("the certified fields stay withheld", faces);
  const dossier = faceDossier(faces);
  const approximate = approximateOf(dossier)!;
  assert.ok(approximate, "an approximate valuation is shown");
  const conservative = derived(dossier, approximate.net_cash.conservative!);
  const optimistic = derived(dossier, approximate.net_cash.optimistic!);
  assert.deepEqual([conservative.numeric_value, optimistic.numeric_value], ["15139000000", "17387000000"]);
  for (const id of [approximate.net_cash.conservative, approximate.net_cash.optimistic, approximate.ev.conservative, approximate.ev.optimistic, approximate.ev_to_fcf.conservative, approximate.ev_to_fcf.optimistic]) {
    assert.match(derived(dossier, id!).label, /approximate/u);
  }
  assert.equal(conservative.label, "Net cash, approximate (debt at its widest)");
  assert.equal(optimistic.label, "Net cash, approximate (debt at its narrowest)");
  // Cash is certified here, so the formula names no cash end (#956).
  assert.match(conservative.formula, /^certified cash and investments − debt at its widest: /u);
  assert.match(optimistic.formula, /^certified cash and investments − debt at its narrowest: /u);
  assert.equal(approximate.reverse_dcf.conservative.kind, "value");
  assert.equal(approximate.reverse_dcf.optimistic?.kind, "value");
  assert.equal(approximate.inputs.conservative?.net_cash, "15139000000");
  const markdown = renderDossierMarkdown(dossier);
  assert.ok(markdown.includes("Approximate valuation"), markdown);
  assert.ok(markdown.includes("  - Debt line us-gaap:LongTermDebtCurrent: $2.25B, stated off the balance sheet, so a presented line may already hold it; counted at the widest end only."), markdown);
});

test("an open high end declines the conservative reverse DCF and names the open line", () => {
  const dossier = faceDossier(ok([faceAt({ unread_debt_lines: ["NotesPayableCurrent"] })]));
  const approximate = approximateOf(dossier)!;
  assert.equal(approximate.net_cash.conservative, null);
  assert.equal(approximate.reverse_dcf.conservative.kind, "declined");
  assert.equal(approximate.reverse_dcf.conservative.reason_code, "approximate_open");
  assert.ok(approximate.reverse_dcf.conservative.text.includes("us-gaap:NotesPayableCurrent"), approximate.reverse_dcf.conservative.text);
  assert.ok(approximate.reverse_dcf.conservative.text.includes("no stored amount"), approximate.reverse_dcf.conservative.text);
  assert.ok(renderDossierMarkdown(dossier).includes("  - Debt line us-gaap:NotesPayableCurrent: no stored amount, presented on the balance sheet and read by no stored line; counted at the widest end only."));
  assert.equal(derived(dossier, approximate.net_cash.optimistic!).numeric_value, SHAPES.COST.net_cash, "the optimistic end is the stored lines alone");
});

test("a conservative end the liabilities ceiling closes is labelled loose, and the ceiling is named as no debt", () => {
  const dossier = faceDossier(ok([faceAt({ unread_debt_lines: ["orcl:NotesPayable"], liabilities_ceiling: { value: "9000000000", subtracted: ["StockholdersEquity"] } })]));
  const approximate = approximateOf(dossier)!;
  assert.equal(approximate.loose, true);
  assert.ok(approximate.end_labels.conservative.endsWith("conservative end loose (at most total liabilities)"), approximate.end_labels.conservative);
  assert.equal(derived(dossier, approximate.net_cash.conservative!).label, `Net cash, approximate (${approximate.end_labels.conservative})`);
  const markdown = renderDossierMarkdown(dossier);
  // The ceiling names the equity totals it subtracts (#966).
  assert.match(markdown, /  - Debt line us-gaap:LiabilitiesAndStockholdersEquity less StockholdersEquity: \$9[.0]*B, at most total liabilities, an upper bound and not debt; counted at the widest end only\./u);
  assert.ok(derived(dossier, approximate.net_cash.conservative!).formula.endsWith("debt at its widest: at most total liabilities, LiabilitiesAndStockholdersEquity less StockholdersEquity, which bound every debt line"),
    derived(dossier, approximate.net_cash.conservative!).formula);
  // The ceiling bounds the line it caps, which is not counted (#966).
  assert.ok(markdown.includes("  - Debt line orcl:NotesPayable: no stored amount, presented on the balance sheet and read by no stored line; bounded at the widest end by the liabilities ceiling, not counted."), markdown);
  assert.equal(markdown.match(/counted at the widest end only/gu)?.length, 1, "the ceiling line alone");
  assert.ok(markdown.includes("  - The widest end is loose: only total liabilities bound its debt, so it decides nothing. The Call is undecided: never PASS on the conservative end, and the narrower end is not the answer."), markdown);
  assert.ok(!derived(dossier, approximate.net_cash.conservative!).formula.includes("counted in full"), "the ceiling, not the lines, bounds it");
  assert.equal(approximateOf(faceDossier(ok([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })])))!.loose, false);
  assert.ok(!renderDossierMarkdown(faceDossier(ok([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })]))).includes("is loose"));
});

test("a certified valuation has no approximate field", () => {
  for (const faces of [undefined, ok([faceAt()]), ok([faceAt({ period_end: "2025-01-26", off_face_debt_lines: ["CommercialPaper"] })])]) {
    assert.equal(approximateOf(faceDossier(faces)), undefined);
  }
});

test("a price in another currency gives no approximate EV or reverse DCF", () => {
  // COST's filings in CAD beside a USD price: net cash is a CAD figure, and nothing prices it.
  const cad = COST_FACE_ROWS.map((row) => (row.currency === null ? row : { ...row, currency: "CAD" }));
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(cad, { price: PRICE, splits: SPLITS_NONE, balance_presence: ok({}), balance_faces: ok([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })]) })] });
  const approximate = approximateOf(dossier)!;
  assert.deepEqual([approximate.ev.conservative, approximate.ev.optimistic, approximate.ev_to_fcf.conservative, approximate.ev_to_fcf.optimistic], [null, null, null, null]);
  assert.equal(approximate.reverse_dcf.conservative.kind, "declined");
  assert.notEqual(approximate.reverse_dcf.optimistic?.kind, "value");
});

test("a missing cash component with certified debt labels the range by cash, never by debt", () => {
  const rows = [...COST_FACE_ROWS.filter((row) => !(row.metric_key === "short_term_investments" && row.period_end === FY)), fact("short_term_investments", "point", "2025-01-26", "900000000", { fiscal_year: 2025, fiscal_period: "FY" })];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, balance_presence: ok({}), balance_faces: ok([faceAt()]) })] });
  const approximate = approximateOf(dossier)!;
  assert.ok(approximate && approximate.debt === null && approximate.cash !== null);
  const conservative = derived(dossier, approximate.net_cash.conservative!);
  assert.deepEqual([conservative.label, conservative.numeric_value], ["Net cash, approximate (cash at its floor)", "14045000000"]);
  const labels = [...dossier.entries.values()].flatMap((value) => (value.kind === "derived" && value.label.includes("approximate") ? [`${value.label} ${value.formula}`] : []));
  assert.ok(labels.length > 0 && labels.every((label) => !/debt at its|debt line/u.test(label)), labels.join("\n"));
  const run = computeValuation(dossier, { tickers_or_issuers: [dossier.companies[0]!.company] });
  assert.ok(run.status === "ok" && run.companies[0]!.status === "ok");
  assert.match(run.companies[0]!.approximate_note!, /cash counted at its floor/u);
  assert.doesNotMatch(run.companies[0]!.approximate_note!, /debt/u);
});

test("an approximate range beside a certified side that stands on an absence proof names the proof as a source (#956)", () => {
  // A debt-free balance sheet proven so by its 10-K, and a short-term investments line reported a year earlier and missing now.
  const debtComponents = BALANCE_COMPONENTS.filter((component) => component.side === "debt").map((component) => component.metric_key);
  const dossier = shapeRead(
    { lines: { cash_and_equivalents: "25354000" }, dropped: { short_term_investments: [["2025-01-26", "5000000"]] }, debt: "0", net_cash: "25354000" },
    Object.fromEntries(debtComponents.map((metric) => [metric, [FY]])),
  );
  const approximate = approximateOf(dossier)!;
  assert.ok(approximate && approximate.debt === null && approximate.cash !== null);
  assert.ok(approximate.provenance.source_ids.includes(INDEX_SOURCE), JSON.stringify(approximate.provenance.source_ids));
  for (const id of [approximate.net_cash.conservative, approximate.ev.conservative]) assert.ok(derived(dossier, id!).source_ids.includes(INDEX_SOURCE), id!);
});

test("a range on both cash and debt names both in its labels and its note (#956)", () => {
  const rows = [...COST_FACE_ROWS.filter((row) => !(row.metric_key === "short_term_investments" && row.period_end === FY)), fact("short_term_investments", "point", "2025-01-26", "900000000", { fiscal_year: 2025, fiscal_period: "FY" })];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, balance_presence: ok({}), balance_faces: ok([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })]) })] });
  const approximate = approximateOf(dossier)!;
  assert.ok(approximate && approximate.debt !== null && approximate.cash !== null);
  assert.deepEqual(approximate.end_labels, { conservative: "cash at its floor and debt at its widest", optimistic: "cash at its ceiling and debt at its narrowest" });
  assert.equal(derived(dossier, approximate.net_cash.conservative!).label, "Net cash, approximate (cash at its floor and debt at its widest)");
  const open = approximate.reverse_dcf.optimistic;
  assert.ok(open?.kind === "declined" && open.text.startsWith("The approximate reverse DCF (cash at its ceiling and debt at its narrowest) is not computed"), JSON.stringify(open));
  const run = computeValuation(dossier, { tickers_or_issuers: [dossier.companies[0]!.company] });
  assert.ok(run.status === "ok" && run.companies[0]!.status === "ok");
  const note = run.companies[0]!.approximate_note!;
  assert.match(note, /cash counted at its floor and debt counted at its widest/u);
  assert.match(note, /cash components present are all that count/u);
  assert.match(note, /counted in full/u);
});

test("approximate figures are never fact refs", () => {
  const dossier = faceDossier(ok([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })]));
  const id = approximateOf(dossier)!.net_cash.conservative!;
  const resolved = resolveDossierCitations(`Net cash is about $15.1B [${id}].`, dossier);
  assert.ok(!resolved.segments.some((segment) => segment.type === "ref"), JSON.stringify(resolved.segments));
  assert.ok(resolved.segments.some((segment) => segment.type === "text" && segment.text.includes("15.1")), JSON.stringify(resolved.segments));
});

test("short-term borrowings at the figure of current debt and leases that hold current maturities at another figure are conflicting evidence, though the face read names no off-face line (#895)", () => {
  // COST's FY2026 balance sheet with short-term borrowings beside its 2.248B of current maturities, and a note stating the
  // borrowings' figure as current debt and leases: the face read accounts for that note by the borrowings' figure (#890).
  const read = (lines: Readonly<Record<string, string>>) => buildTurnDossier({ as_of: AS_OF, companies: [companyRead(
    [...COST_FACE_ROWS, ...Object.entries(lines).map(([metric, value]) => fact(metric, "point", FY, value, { fiscal_year: 2026, fiscal_period: "FY" }))],
    { price: PRICE, splits: SPLITS_NONE, balance_presence: ok({}), balance_faces: ok([faceAt()]) },
  )] });
  const triple = { short_term_borrowings: "3000000000", long_term_debt_and_lease_current: "3000000000" };
  for (const [why, lines] of [["the triple", triple], ["a current debt total at their figure", { ...triple, debt_current: "3000000000" }]] as const) {
    const dossier = read(lines);
    assert.deepEqual([faceYearOf(dossier).total_debt, faceYearOf(dossier).net_cash], [undefined, undefined], why);
    const valuation = dossier.companies[0]!.valuation;
    assert.ok(valuation.status === "ok" && valuation.data.notes.includes("Enterprise value is not shown: latest fiscal year cash or debt balance lines conflict or overlap, so they cannot be summed safely."), why);
  }
  // At the figure of the current maturities, the borrowings and the note's line are that one line.
  const atOneFigure = read({ short_term_borrowings: "2248000000", long_term_debt_and_lease_current: "2248000000" });
  assert.equal(derived(atOneFigure, faceYearOf(atOneFigure).total_debt).numeric_value, SHAPES.COST.debt);
});

// #905: what the reverse DCF's price leans on. The implied margin reads the base-rate table, so these run as the frozen golden turn.
const reverseOf = (dossier: TurnDossier) => {
  const valuation = dossier.companies[0]!.valuation;
  assert.ok(valuation.status === "ok" && valuation.data.reverse_dcf.kind === "value");
  return valuation.data.reverse_dcf;
};
// FY2025 at 46 / 130 and FY2024 at 25%, beside FY2026's 40%. FY2023 mixes currencies, FY2022's FCF is on another scope and FY2021 has no revenue: none is counted.
const HISTORY: FactRow[] = [
  ...year("2025-01-26", 2025, { operating_cash_flow: "50000000000", capex: "4000000000" }),
  ...year("2024-01-28", 2024, { revenue: "100000000000", operating_cash_flow: "30000000000", capex: "5000000000" }),
  ...year("2023-01-29", 2023, { revenue: "80000000000", operating_cash_flow: "30000000000" }),
  fact("capex", "fiscal_y", "2023-01-29", "2000000000", { period_start: "2022-01-31", fiscal_year: 2023, fiscal_period: "FY", currency: "EUR" }),
  ...year("2022-01-30", 2022, { revenue: "60000000000", capex: "1000000000" }),
  fact("operating_cash_flow", "fiscal_y", "2022-01-30", "50000000000", { period_start: "2021-02-01", fiscal_year: 2022, fiscal_period: "FY", concept_scopes: ["continuing_operations_ocf"] }),
  ...year("2021-01-31", 2021, { revenue: "0", operating_cash_flow: "1000000000", capex: "0" }),
];

test("the reverse DCF shows where value sits at the required growth, the growth at the exit 25% either side, and the implied FCF margin against the margins on file", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, ...HISTORY], { price: FROZEN_PRICE, splits: SPLITS_NONE })] });
  const reverse = reverseOf(dossier);
  assert.ok(reverse.value_shares.kind === "value");
  const shares = [reverse.value_shares.exit, reverse.value_shares.cash_flows, reverse.value_shares.net_cash].map((id) => derived(dossier, id));
  assert.deepEqual(shares.map((share) => share.value_text), ["90.53%", "8.73%", "0.74%"]);
  assert.ok(Math.abs(shares.reduce((sum, share) => sum + Number(share.numeric_value), 0) - 100) < 1e-9, "the three shares are the whole value");
  assert.match(shares[0]!.formula, /^X·\(F0\/S0\)·k\^5 \/ V\(g\)/u);
  assert.deepEqual(shares[0]!.operand_fact_ids, derived(dossier, reverse.required_growth).operand_fact_ids, "a share rests on the reverse DCF's own facts");

  assert.deepEqual(reverse.exit_sensitivity.map((moved) => (moved.kind === "value" ? [entry(dossier, moved.exit_multiple).value_text, entry(dossier, moved.required_growth).value_text] : moved.text)), [["40.34x", "14.10%"], ["67.24x", "3.61%"]]);

  assert.ok(reverse.implied_fcf_margin.kind === "value" && reverse.fcf_margin_history.kind === "value");
  const implied = derived(dossier, reverse.implied_fcf_margin.margin);
  assert.equal(implied.value_text, "49.58%");
  assert.deepEqual([derived(dossier, reverse.implied_fcf_margin.revenue_growth).label, derived(dossier, reverse.implied_fcf_margin.revenue_growth).value_text], ["Median five-year revenue growth of 650 windows (revenue_50B_plus), a year", "3.55%"]);
  assert.ok(implied.operand_fact_ids.includes(YEARS.find((row) => row.metric_key === "revenue")!.fact_id), "the implied margin names the revenue it divides");
  const { low, median, high } = reverse.fcf_margin_history;
  assert.deepEqual([low, median, high].map((id) => [derived(dossier, id).period, derived(dossier, id).value_text]), [["FY2024", "25.00%"], ["FY2024 to FY2026", "35.38%"], ["FY2026", "40.00%"]]);
  assert.equal(derived(dossier, median).formula, "median of free cash flow / revenue over FY2026, FY2025, FY2024");
  assert.equal(derived(dossier, median).operand_fact_ids.length, 9);
  assert.equal(reverse.implied_fcf_margin.above_history, true);

  const markdown = renderDossierMarkdown(dossier);
  for (const line of [
    /^- Where value per share sits at the required growth: year-5 exit value 90\.53% \[D\d+\], five years' FCF 8\.73% \[D\d+\], net cash 0\.74% \[D\d+\]$/mu,
    /^- FCF growth the price requires with the exit multiple 25% either side of today's: exit at 40\.34x \[D\d+\]: 14\.10% \[D\d+\]; exit at 67\.24x \[D\d+\]: 3\.61% \[D\d+\]$/mu,
    /^- Median five-year revenue growth of 650 windows \(revenue_50B_plus\), a year, SEC filers' history, 2026-11-24 archive: 3\.55% \[D\d+\] \(table [0-9a-f]{12} from the 2026-11-24 SEC archive; pinned for the frozen golden dataset, .*\)$/mu,
    /^- Year-5 FCF margin the price requires \(.*\), at the 2026-08-31 price: 49\.58% \[D\d+\]$/mu,
    // ADR 0006's default d: FY2026's $4.00B of stock-based compensation over the market cap at the price.
    /^- Share change the solve applies: \d+\.\d\d% a year, last fiscal year's stock-based compensation \/ market cap at the Call date \(ADR 0006\); its use as the future rate is judgment$/mu,
    /^- Lowest FCF margin of the 3 fiscal years with FCF on file, FY2024: 25\.00% \[D\d+\]$/mu,
    /^- Median FCF margin of the 3 fiscal years with FCF on file, FY2024 to FY2026: 35\.38% \[D\d+\]$/mu,
    /^- Highest FCF margin of the 3 fiscal years with FCF on file, FY2026: 40\.00% \[D\d+\]$/mu,
    /^- The year-5 FCF margin the price requires is above the highest FCF margin on file\.$/mu,
  ]) assert.match(markdown, line);
  // The years are read by end date, so any arrival order gives the same entries and ids.
  const rows = [...QUARTERS, ...YEARS, ...HISTORY];
  for (const order of [[...rows].reverse(), [...rows].sort((a, b) => a.fact_id.localeCompare(b.fact_id))]) {
    assert.equal(renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead(order, { price: FROZEN_PRICE, splits: SPLITS_NONE })] })), markdown);
  }
});

test("a year on file above the implied margin clears the flag, and an even count of years takes the mean of the middle two", () => {
  const richer = HISTORY.map((row) => (row.metric_key === "operating_cash_flow" && row.period_end === "2024-01-28" ? { ...row, value: "65000000000" } : row));
  const above = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, ...richer], { price: FROZEN_PRICE, splits: SPLITS_NONE })] });
  const reverse = reverseOf(above);
  assert.ok(reverse.implied_fcf_margin.kind === "value" && reverse.fcf_margin_history.kind === "value");
  assert.equal(reverse.implied_fcf_margin.above_history, false);
  assert.deepEqual([derived(above, reverse.fcf_margin_history.high).period, derived(above, reverse.fcf_margin_history.high).value_text], ["FY2024", "60.00%"]);
  assert.match(renderDossierMarkdown(above), /^- The year-5 FCF margin the price requires is not above the highest FCF margin on file\.$/mu);

  const two = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, ...HISTORY.filter((row) => row.period_end !== "2024-01-28")], { price: FROZEN_PRICE, splits: SPLITS_NONE })] });
  const pair = reverseOf(two);
  assert.ok(pair.fcf_margin_history.kind === "value");
  // (40% + 46/130) / 2
  assert.equal(derived(two, pair.fcf_margin_history.median).numeric_value, "37.6923076923");

  // One year on file is one entry, shown once.
  const one = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS], { price: FROZEN_PRICE, splits: SPLITS_NONE })] });
  const single = reverseOf(one);
  assert.ok(single.fcf_margin_history.kind === "value");
  assert.equal(new Set([single.fcf_margin_history.low, single.fcf_margin_history.median, single.fcf_margin_history.high]).size, 1);
  assert.equal(renderDossierMarkdown(one).match(/FCF margin of the only fiscal year with FCF on file, FY2026: 40\.00%/gu)?.length, 1);
});

test("an implied margin with no bucket and no FCF margin on file each decline in words, and no flag is raised", () => {
  // Revenue of zero: no base-rate bucket holds it, and no year has positive revenue to divide by.
  const zero = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS.map((row) => (row.metric_key === "revenue" && row.period_end === "2026-01-25" ? { ...row, value: "0" } : row))], { price: FROZEN_PRICE, splits: SPLITS_NONE })] });
  const reverse = reverseOf(zero);
  assert.deepEqual(reverse.implied_fcf_margin, { kind: "declined", reason_code: "no_bucket", text: "No base-rate bucket holds this revenue." });
  assert.deepEqual(reverse.fcf_margin_history, { kind: "declined", reason_code: "missing_input", text: "No fiscal year on file has operating cash flow, capex and positive revenue in one currency on the latest year's FCF scope." });
  const markdown = renderDossierMarkdown(zero);
  assert.match(markdown, /^- Year-5 FCF margin the price requires: not computed\. No base-rate bucket holds this revenue\.$/mu);
  assert.match(markdown, /^- FCF margin on file: No fiscal year on file has operating cash flow/mu);
  assert.doesNotMatch(markdown, /highest FCF margin on file\.$/mu);
});

test("a live turn before the earliest base-rate archive declines the base rate and implied margin by its date and keeps the growth the price requires; a frozen turn names the pinned table", () => {
  const read = (price: typeof PRICE) => buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...YEARS, ...HISTORY], { price, splits: SPLITS_NONE })] });
  const live = renderDossierMarkdown(read(PRICE));
  const byCutoff = "No base-rate table comes from an SEC archive dated on or before 2026-08-31.";
  assert.match(live, /^- FCF growth the price requires \(5 years, exit at today's multiple, 10% return\), at the 2026-08-31 price: \d+\.\d\d% \[D\d+\]$/mu);
  assert.match(live, /^- FCF growth the price requires with the exit multiple 25% either side of today's: exit at 40\.34x \[D\d+\]: 14\.10% \[D\d+\]; exit at 67\.24x \[D\d+\]: 3\.61% \[D\d+\]$/mu);
  assert.ok(live.includes(`\n- Base rate: ${byCutoff}\n`), live);
  assert.ok(live.includes(`\n- Year-5 FCF margin the price requires: not computed. ${byCutoff}\n`), live);

  const frozen = read(FROZEN_PRICE);
  const choice = baseRateTableAsOf({ call_date: "2026-08-31", frozen: true });
  assert.ok(choice.kind === "table" && choice.pinned_after_cutoff);
  const pinned = choice.table;
  const { fcf, revenue } = pinned.buckets.find((bucket) => bucket.id === "revenue_50B_plus")!.metrics;
  const labels = {
    non_positive_base: "non-positive start",
    ended_early: "stopped filing before year 5",
    missing_end: "missing end",
    incompatible_definition: "incompatible definition",
    mismatched_period: "mismatched period",
    missing_shares: "missing shares",
  } as const;
  const disclosure = (counts: typeof fcf) => {
    const excluded = Object.values(counts.outcomes).reduce((a, b) => a + b, 0);
    const parts = (Object.keys(labels) as Array<keyof typeof labels>).flatMap((key) => (counts.outcomes[key] > 0 ? [`${counts.outcomes[key]} ${labels[key]}`] : []));
    return `table ${pinned.table_sha256.slice(0, 12)} from the 2026-11-24 SEC archive; pinned for the frozen golden dataset, though its archive is dated after this turn; `
      + `5-year windows starting FY2003 to FY2020, which overlap; ${excluded} more excluded (${parts.join(", ")}); ${counts.non_positive_end} ended at or below zero, counted at -100%`;
  };
  const markdown = renderDossierMarkdown(frozen);
  const reverse = reverseOf(frozen);
  const base = derived(frozen, reverse.base_rate!);
  assert.ok(markdown.includes(`\n- Base rate: ${reverse.base_rate_note}: ${base.value_text} [${base.id}]\n`), markdown);
  assert.match(reverse.base_rate_note!, /^\d+ of \d+ five-year windows at this revenue scale grew FCF at least that fast \(/u);
  assert.ok(reverse.base_rate_note!.endsWith(`(${disclosure(fcf)})`), reverse.base_rate_note!);
  assert.equal(base.period, "SEC filers' history, 2026-11-24 archive");
  assert.ok(base.formula.endsWith(`windows in base-rate table ${pinned.table_sha256}; ${disclosure(fcf)}`), base.formula);
  assert.ok(reverse.implied_fcf_margin.kind === "value");
  const growth = derived(frozen, reverse.implied_fcf_margin.revenue_growth);
  assert.ok(markdown.includes(`, SEC filers' history, 2026-11-24 archive: ${growth.value_text} [${growth.id}] (${disclosure(revenue)})\n`), markdown);
  assert.ok(growth.formula.endsWith(`base-rate table ${pinned.table_sha256}'s five-year revenue growths for windows that began at this revenue; ${disclosure(revenue)}`), growth.formula);
  assert.notEqual(fcf.outcomes.ended_early, revenue.outcomes.ended_early, "each figure states its own metric's windows");
});

test("a sub-cent price under heavy net debt can leave value at the required growth below zero, and the split declines rather than dividing by it", () => {
  // No stock-based compensation, so no share change: against a sub-cent market cap it would be a dilution no growth could meet.
  const indebted = YEARS.filter((row) => row.metric_key !== "stock_based_compensation").map((row) => (row.metric_key === "long_term_debt_noncurrent" ? { ...row, value: "1040000000000" } : row));
  const penny = ok({ value: "0.001", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" });
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([...QUARTERS, ...indebted], { price: penny, splits: SPLITS_NONE })] });
  const reverse = reverseOf(dossier);
  assert.deepEqual(reverse.value_shares, { kind: "declined", reason_code: "non_positive_base", text: "Value per share at the required growth is not positive, so it is not split." });
  assert.match(renderDossierMarkdown(dossier), /^- Where value per share sits at the required growth: Value per share at the required growth is not positive, so it is not split\.$/mu);
});

// The latest fiscal year's valuation on the rows given, at the 2026-08-31 price unless another is given.
const valuationOn = (rows: ReadonlyArray<FactRow>, read: Partial<CompanyRead> = {}) => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, ...read })] });
  const valuation = dossier.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  return { dossier, data: valuation.data };
};
const ROWS = [...QUARTERS, ...YEARS];
const withCapex = (value: string) => ROWS.map((row) => (row.metric_key === "capex" && row.period_kind === "fiscal_y" ? { ...row, value } : row));

test("the reverse DCF shows the perpetual FCF growth today's multiple implies, on today's multiple's facts and sources, and whether it is above the 4% long-run cap", () => {
  const { dossier, data } = valuationOn(ROWS);
  assert.ok(data.reverse_dcf.kind === "value" && data.reverse_dcf.terminal_growth.kind === "value");
  const growth = derived(dossier, data.reverse_dcf.terminal_growth.growth);
  const multiple = derived(dossier, data.reverse_dcf.todays_multiple);
  // X = $4,303.12B / $80B = 53.789, so g = (0.1 × 53.789 − 1) / 54.789 = 437.89 / 54.789 percent.
  assert.deepEqual([growth.numeric_value, growth.value_text, growth.unit], [decimalText(divideRationals(rational("437.89")!, rational("54.789")!)!), "7.99%", "percent"]);
  assert.deepEqual([growth.operand_fact_ids, growth.source_ids], [multiple.operand_fact_ids, multiple.source_ids], "it rests on today's multiple's facts and the price");
  assert.match(growth.formula, /^g = \(r × X − 1\) \/ \(X \+ 1\), X today's EV \/ FCF and r the 10% required return/u);
  assert.equal(data.reverse_dcf.terminal_growth.above_long_run_cap, true);
  assert.match(renderDossierMarkdown(dossier), /^- Perpetual FCF growth today's multiple implies \(Gordon growth at a 10% return\), at the 2026-08-31 price: 7\.99% \[D\d+\], above the 4% long-run growth cap\.$/mu);

  // At $50 the multiple is ($1,215B − $32B) / $80B = 14.7875x: (1.47875 − 1) / 15.7875 is 3.03%.
  const cheap = valuationOn(ROWS, { price: ok({ ...BAR, value: "50.00" }) });
  assert.ok(cheap.data.reverse_dcf.kind === "value" && cheap.data.reverse_dcf.terminal_growth.kind === "value");
  assert.equal(cheap.data.reverse_dcf.terminal_growth.above_long_run_cap, false);
  assert.match(renderDossierMarkdown(cheap.dossier), /^- Perpetual FCF growth today's multiple implies \(Gordon growth at a 10% return\), at the 2026-08-31 price: 3\.03% \[D\d+\], not above the 4% long-run growth cap\.$/mu);
});

test("EV / revenue divides EV by the latest fiscal year's revenue, and still computes where FCF is at or below zero and EV/FCF does not", () => {
  const base = valuationOn(ROWS);
  const multiple = derived(base.dossier, base.data.values.ev_to_revenue);
  // $4,303.12B of EV over FY2026's $200B of revenue.
  assert.deepEqual([multiple.label, multiple.numeric_value, multiple.value_text], ["EV / FY2026 revenue", "21.5156", "21.52x"]);
  assert.ok(multiple.operand_fact_ids.includes(YEARS.find((row) => row.metric_key === "revenue")!.fact_id), "it names the revenue it divides");
  assert.ok(multiple.source_ids.includes(PRICE_SOURCE), "and the price its EV rests on");

  for (const [why, rows] of [
    ["FCF below zero", withCapex("95000000000")],
    ["FCF at zero", withCapex("90000000000")],
    ["no OCF", ROWS.filter((row) => !(row.metric_key === "operating_cash_flow" && row.period_kind === "fiscal_y"))],
  ] as const) {
    const { dossier, data } = valuationOn(rows);
    assert.deepEqual([data.values.ev_to_fcf, data.reverse_dcf.kind], [undefined, "declined"], why);
    assert.equal(derived(dossier, data.values.ev_to_revenue).value_text, "21.52x", why);
    assert.match(renderDossierMarkdown(dossier), /^- EV \/ FY2026 revenue, at the 2026-08-31 price: 21\.52x \[D\d+\]$/mu, why);
  }
});

test("EV / revenue is never computed without EV, nor on revenue at or below zero or in another currency than the price", () => {
  for (const [why, rows] of [
    ["no share count", ROWS.filter((row) => row.metric_key !== "shares_outstanding" && row.metric_key !== "weighted_average_diluted_shares")],
    ["no debt line", ROWS.filter((row) => row.metric_key !== "long_term_debt_noncurrent")],
    ["filings in another currency than the price", ROWS.map((row) => (row.currency === null ? row : { ...row, currency: "CAD" }))],
  ] as const) {
    const { data } = valuationOn(rows);
    assert.deepEqual([data.values.enterprise_value, data.values.ev_to_revenue], [undefined, undefined], why);
  }
  const revenueAt = (value: string, currency = "USD") =>
    valuationOn(ROWS.map((row) => (row.metric_key === "revenue" && row.period_kind === "fiscal_y" && row.period_end === "2026-01-25" ? { ...row, value, currency } : row))).data;
  for (const value of ["0", "-1000000000"]) {
    const data = revenueAt(value);
    assert.ok(data.values.enterprise_value !== undefined && data.values.ev_to_revenue === undefined, value);
  }
  const cad = revenueAt("200000000000", "CAD");
  assert.ok(cad.values.enterprise_value !== undefined && cad.values.ev_to_revenue === undefined);
  assert.ok(cad.notes.includes("EV / FY2026 revenue is not shown: revenue is not in USD."));
});

test("two companies with EV / revenue compare it side by side and spread it, though one has no EV/FCF", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(ROWS, { price: PRICE, splits: SPLITS_NONE }), peerRead("PEER", 100n, withCapex("95000000000"), ok({ ...BAR, value: "89.20" }))] });
  const labels = dossier.comparison!.spreads[0]!.ids.map((id) => derived(dossier, id));
  assert.ok(!labels.some((spread) => spread.label.startsWith("EV/FCF spread")), "PEER's FCF is below zero, so no EV/FCF");
  // PEER: ($2,167.56B − $32B) / $200B = 10.6778x, against ACME's 21.5156x.
  const spread = labels.find((item) => item.label === "EV/Revenue spread (ACME minus PEER)");
  assert.deepEqual([spread?.numeric_value, spread?.value_text], ["10.8378", "10.84x"]);
  const markdown = renderDossierMarkdown(dossier);
  assert.match(markdown, /\n\| EV\/Revenue \| 21\.52x \[D\d+\] \| 10\.68x \[D\d+\] \|\n/u);
  assert.match(markdown, /\n- EV\/Revenue spread \(ACME minus PEER\): 10\.84x \[D\d+\]/u);
});

test("a failed balance presence read builds no approximate cash range", () => {
  // A stored total debt certifies the debt side without the presence read; cash still needs it.
  const rows = [
    ...COST_FACE_ROWS.filter((row) => !(row.metric_key === "short_term_investments" && row.period_end === FY)),
    fact("short_term_investments", "point", "2025-01-26", "900000000", { fiscal_year: 2025, fiscal_period: "FY" }),
    fact("total_debt", "point", FY, "6162000000", { fiscal_year: 2026, fiscal_period: "FY" }),
  ];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, balance_presence: { status: "read_failed", reason: "SQLSTATE 42P01" }, balance_faces: ok([faceAt()]) })] });
  assert.equal(approximateOf(dossier), undefined);
});

test("cash and ranged debt in different currencies decline the approximate reverse DCF for currency, not a missing input", () => {
  const rows = COST_FACE_ROWS.map((row) => (row.metric_key.startsWith("long_term_debt") ? { ...row, currency: "CAD" } : row));
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, balance_presence: ok({}), balance_faces: ok([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })]) })] });
  const approximate = approximateOf(dossier)!;
  assert.equal(approximate.reverse_dcf.conservative.kind, "declined");
  assert.equal(approximate.reverse_dcf.conservative.reason_code, "incompatible_currency");
});

test("LTM valuation multiples compute alongside FY multiples using the latest certified balance-sheet date and fall back explicitly to FY net cash", () => {
  // Four consecutive quarters ending 2026-07-26 (Q2 FY2027), all with revenue, EBIT, OCF, capex, D&A, and diluted EPS.
  // LTM sums: revenue 250B, EBIT 100B, D&A 20B (EBITDA 120B), OCF 110B, capex 10B (FCF 100B), diluted EPS $5.00.
  const qMetrics = [
    ["2026-07-26", 2027, "Q2", { revenue: "70000000000", operating_income: "30000000000", depreciation_and_amortization: "6000000000", operating_cash_flow: "32000000000", capex: "3000000000", eps_diluted: "1.50" }],
    ["2026-04-26", 2027, "Q1", { revenue: "65000000000", operating_income: "26000000000", depreciation_and_amortization: "5000000000", operating_cash_flow: "29000000000", capex: "3000000000", eps_diluted: "1.30" }],
    ["2026-01-25", 2026, "Q4", { revenue: "60000000000", operating_income: "24000000000", depreciation_and_amortization: "5000000000", operating_cash_flow: "26000000000", capex: "2000000000", eps_diluted: "1.20" }],
    ["2025-10-26", 2026, "Q3", { revenue: "55000000000", operating_income: "20000000000", depreciation_and_amortization: "4000000000", operating_cash_flow: "23000000000", capex: "2000000000", eps_diluted: "1.00" }],
  ] as const;
  const baseRows: FactRow[] = [
    ...qMetrics.flatMap(([end, fy, fp, metrics]) => quarter(end, fy, fp, metrics)),
    ...YEARS,
  ];
  // 1) No 10-Q balance sheet at 2026-07-26 -> EV falls back to latest certified FY balance sheet (2026-01-25, net cash $32B, EV $4,303.12B).
  const fallback = valuationOn(baseRows);
  const fv = fallback.data.values;
  // Market cap 4,335.12B, FY net cash 32B -> EV 4,303.12B.
  assert.equal(derived(fallback.dossier, fv.ltm_pe).value_text, "35.68x");
  assert.equal(derived(fallback.dossier, fv.ev_to_ltm_fcf).value_text, "43.03x");
  assert.equal(derived(fallback.dossier, fv.ev_to_ltm_ebit).value_text, "43.03x");
  assert.equal(derived(fallback.dossier, fv.ev_to_ltm_revenue).value_text, "17.21x");
  assert.equal(derived(fallback.dossier, fv.ev_to_ltm_ebitda).value_text, "35.86x");
  assert.match(derived(fallback.dossier, fv.ev_to_ltm_fcf).label, /2026-07-26.*2026-01-25/u);
  assert.match(derived(fallback.dossier, fv.ev_to_ltm_ebitda).formula, /2026-01-25/u);
  const mdFallback = renderDossierMarkdown(fallback.dossier);
  assert.match(mdFallback, /LTM P\/E/u);
  assert.match(mdFallback, /EV \/ LTM EBITDA/u);

  // 2) Certified 10-Q balance sheet at 2026-07-26 (cash $100B, debt $0? Use $20B debt -> net cash $80B, EV = 4,335.12B - 80B = 4,255.12B).
  const withQBalance: FactRow[] = [
    ...baseRows,
    fact("cash_and_equivalents", "point", "2026-07-26", "100000000000", { fiscal_year: 2027, fiscal_period: "Q2" }),
    fact("long_term_debt_noncurrent", "point", "2026-07-26", "20000000000", { fiscal_year: 2027, fiscal_period: "Q2" }),
  ];
  const latestBal = valuationOn(withQBalance);
  const lv = latestBal.data.values;
  // EV 4,255.12B / 100B FCF = 42.55x; / 120B EBITDA = 35.46x; / 250B revenue = 17.02x.
  assert.equal(derived(latestBal.dossier, lv.ev_to_ltm_fcf).value_text, "42.55x");
  assert.equal(derived(latestBal.dossier, lv.ev_to_ltm_ebit).value_text, "42.55x");
  assert.equal(derived(latestBal.dossier, lv.ev_to_ltm_revenue).value_text, "17.02x");
  assert.equal(derived(latestBal.dossier, lv.ev_to_ltm_ebitda).value_text, "35.46x");
  assert.match(derived(latestBal.dossier, lv.ev_to_ltm_fcf).label, /balance sheet 2026-07-26/u);

  // 3) Without D&A on file, EV/LTM EBITDA is omitted (never fabricated as EBIT + 0).
  const noDa = valuationOn(baseRows.filter((row) => row.metric_key !== "depreciation_and_amortization"));
  assert.equal(noDa.data.values.ev_to_ltm_ebitda, undefined);
  assert.ok(noDa.data.values.ev_to_ltm_ebit !== undefined);

  // 3b) D&A filed as depreciation only: the EBITDA label says so; filed as the reviewed concept, it says nothing.
  assert.match(derived(fallback.dossier, fv.ev_to_ltm_ebitda).label, /^EV \/ LTM EBITDA \(to 2026-07-26; /u);
  const depreciationOnly = valuationOn(baseRows.map((row) => (row.metric_key === "depreciation_and_amortization" ? { ...row, concept_scopes: ["depreciation_only_da" as const] } : row)));
  const scopedEbitda = derived(depreciationOnly.dossier, depreciationOnly.data.values.ev_to_ltm_ebitda);
  assert.equal(scopedEbitda.value_text, "35.86x");
  assert.match(scopedEbitda.label, /^EV \/ LTM EBITDA \(D&A: Depreciation \(leaves out amortization and depletion\); to 2026-07-26; /u);
  assert.match(scopedEbitda.formula, /LTM Depreciation \(leaves out amortization and depletion\)\)/u);

  // 4) When latest 10-K debt is withheld (#886), LTM EV multiples do not bypass withholding on an unreviewed 10-Q balance sheet, while LTM P/E still computes.
  const withheld = valuationOn(withQBalance, { balance_faces: ok([faceAt({ unread_debt_lines: ["NotesPayableCurrent"] })]) });
  assert.equal(withheld.data.values.enterprise_value, undefined);
  assert.equal(withheld.data.values.ev_to_ltm_fcf, undefined);
  assert.equal(withheld.data.values.ev_to_ltm_ebit, undefined);
  assert.equal(withheld.data.values.ev_to_ltm_revenue, undefined);
  assert.equal(withheld.data.values.ev_to_ltm_ebitda, undefined);
  assert.equal(derived(withheld.dossier, withheld.data.values.ltm_pe).value_text, "35.68x");
});
