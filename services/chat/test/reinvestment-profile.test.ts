import assert from "node:assert/strict";
import test from "node:test";

import { buildTurnDossier, renderDossierMarkdown, type CompanyRead, type DerivedEntry, type FactRow } from "../src/dossier.ts";
import { DOSSIER_METRICS } from "../src/dossier-loaders.ts";
import type { BuybackWindow, ProfileDecline, ProfileFigure, ReinvestmentProfile } from "../src/reinvestment-profile.ts";
import { AS_OF, LISTING, companyRead, year } from "./dossier-fixtures.ts";

const M = (millions: number) => (millions === 0 ? "0" : `${millions}000000`);
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };

// Fiscal years ending Dec 31, $M: operating cash flow, capex, D&A, share repurchases, then diluted shares in millions.
const TABLE: ReadonlyArray<readonly [end: string, fiscalYear: number, ocf: number, capex: number, da: number, buybacks: number, shares: number]> = [
  ["2025-12-31", 2025, 1000, 300, 150, 350, 96],
  ["2024-12-31", 2024, 500, 100, 100, 200, 100],
  ["2023-12-31", 2023, 1000, 100, 50, 450, 98],
  ["2022-12-31", 2022, 1000, 100, 50, 90, 95],
  ["2021-12-31", 2021, 1000, 100, 50, 90, 97],
  ["2020-12-31", 2020, 1000, 100, 50, 0, 100],
];

function rows(table = TABLE): FactRow[] {
  return [
    ...table.flatMap(([end, fiscalYear, ocf, capex, da, buybacks, shares]) => year(end, fiscalYear, {
      revenue: M(5000), operating_cash_flow: M(ocf), capex: M(capex), depreciation_and_amortization: M(da), share_repurchases: M(buybacks), weighted_average_diluted_shares: M(shares),
    })),
    ...year("2025-12-31", 2025, { stock_based_compensation: M(70), dividends_paid: M(140) }),
  ];
}

const without = (facts: ReadonlyArray<FactRow>, metric: string, end: string) => facts.filter((row) => !(row.metric_key === metric && row.period_end === end));
const changed = (facts: ReadonlyArray<FactRow>, match: (row: FactRow) => boolean, extra: Partial<FactRow>) => facts.map((row) => (match(row) ? { ...row, ...extra } : row));

function profileOf(facts: ReadonlyArray<FactRow>, overrides: Partial<CompanyRead> = { splits: SPLITS_NONE }) {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(facts, overrides)] });
  const company = dossier.companies[0]!;
  assert.equal(company.reinvestment_profile.status, "ok");
  const data = (company.reinvestment_profile as { data: ReinvestmentProfile }).data;
  const entry = (id: string) => dossier.entries.get(id) as DerivedEntry;
  const shown = (figure: ProfileFigure) => (figure.kind === "value" ? [entry(figure.id).period, entry(figure.id).numeric_value] : [figure.reason_code, figure.text]);
  const ratio = (name: string) => {
    const row = data.capex.find((candidate) => candidate.name === name)!;
    return { years: row.years.map(({ figure }) => shown(figure)), total: shown(row.total) };
  };
  const windows = () => {
    assert.ok(!("kind" in data.buybacks), (data.buybacks as ProfileDecline).text);
    return (data.buybacks as ReadonlyArray<BuybackWindow>).map(({ years, figure }) => (figure.kind === "value"
      ? [years, entry(figure.shares).period, entry(figure.shares).numeric_value, entry(figure.buybacks).period, entry(figure.buybacks).numeric_value, figure.reading]
      : [years, figure.reason_code, figure.text]));
  };
  return { data, company, entry, shown, ratio, windows, markdown: renderDossierMarkdown(dossier) };
}

test("capex over OCF and over D&A for each year, and their sums over sums, never an average of ratios", () => {
  const { ratio } = profileOf(rows());
  // (300 + 100 × 4) / (1,000 + 500 + 1,000 × 3) = 700 / 4,500; the average of the ratios would be 16%.
  assert.deepEqual(ratio("Capex / OCF"), {
    years: [["FY2025", "30"], ["FY2024", "20"], ["FY2023", "10"], ["FY2022", "10"], ["FY2021", "10"]],
    total: ["FY2021 to FY2025", "15.5555555556"],
  });
  // 700 / (150 + 100 + 50 × 3); the average of the ratios would be 1.8x.
  assert.deepEqual(ratio("Capex / D&A"), {
    years: [["FY2025", "2"], ["FY2024", "1"], ["FY2023", "2"], ["FY2022", "2"], ["FY2021", "2"]],
    total: ["FY2021 to FY2025", "1.75"],
  });
});

test("buybacks over 1, 3 and 5 years sit beside the diluted share count's change, read by whether the count fell, held or rose and whether buybacks were filed", () => {
  const { windows } = profileOf(rows());
  assert.deepEqual(windows(), [
    // 96 / 100 − 1; 350 / 700
    [1, "FY2024 to FY2025", "-4", "FY2025", "50", "net_shrink"],
    // 96 / 95 − 1; (350 + 200 + 450) / (700 + 400 + 900): buybacks of half of FCF and the count still rose.
    [3, "FY2022 to FY2025", "1.0526315789", "FY2023 to FY2025", "50", "dilution_exceeded"],
    // 96 / 100 − 1; 1,180 / 3,800
    [5, "FY2020 to FY2025", "-4", "FY2021 to FY2025", "31.0526315789", "net_shrink"],
  ]);
  const flat = rows(TABLE.map(([end, fiscalYear, ocf, capex, da]) => [end, fiscalYear, ocf, capex, da, 0, 100] as const));
  assert.deepEqual(profileOf(flat).windows().map((window) => window.at(-1)), ["no_buybacks", "no_buybacks", "no_buybacks"]);
  // FY2025's count held at FY2024's 100 with buybacks filed: they only offset dilution.
  const held = rows(TABLE.map(([end, fiscalYear, ocf, capex, da, bought, shares]) => [end, fiscalYear, ocf, capex, da, bought, end === "2025-12-31" ? 100 : shares] as const));
  assert.equal(profileOf(held).windows()[0]![5], "offset_only");
  assert.match(profileOf(held).markdown, /Over 1 year: .*; the share count held flat, so the buybacks only offset dilution\./u);
  // The same falling share counts with buybacks filed as zero: the count fell, but not through buybacks.
  const noBuys = rows(TABLE.map(([end, fiscalYear, ocf, capex, da, , shares]) => [end, fiscalYear, ocf, capex, da, 0, shares] as const));
  const zero = profileOf(noBuys);
  assert.deepEqual(zero.windows().map((window) => window.at(-1)), ["shrink_without_buybacks", "no_buybacks", "shrink_without_buybacks"]);
  assert.match(zero.markdown, /Over 1 year: .*; the share count fell while buybacks are filed as zero, so the fall is not from buybacks\./u);
});

test("the SBC share of FCF and the reinvestment payout are the fiscal-year row's and returns on capital's entries, not recomputed", () => {
  const { data, company } = profileOf(rows());
  assert.equal(company.annual_financials.status, "ok");
  assert.equal(company.returns_on_capital.status, "ok");
  assert.deepEqual(data.sbc_share, { kind: "value", id: company.annual_financials.data[0]!.values.sbc_share_of_fcf });
  assert.deepEqual(data.payout, company.returns_on_capital.data.payout);
  assert.equal(data.payout.kind, "value");

  const noSbc = profileOf(without(rows(), "stock_based_compensation", "2025-12-31")).data.sbc_share;
  assert.deepEqual(noSbc, { kind: "declined", reason_code: "missing_input", text: "FY2025 SBC as % of FCF is not computed: SBC is not on file." });
  const burn = changed(rows(), (row) => row.metric_key === "operating_cash_flow" && row.period_end === "2025-12-31", { value: M(200) });
  assert.equal((profileOf(burn).data.sbc_share as ProfileDecline).reason_code, "nonpositive_denominator");
});

test("diluted share counts are put on the cutoff's split basis, and an unverified split history declines buybacks once", () => {
  const split = { ...SPLITS_NONE, splits: [{ execution_date: "2023-06-10", split_from: "1", split_to: "2", provider_ref: null }] };
  // Filed before a 2-for-1 split: 47.5M and 50M are 95M and 100M after it.
  const filedBefore = (end: string, value: string, filed: string) =>
    (facts: FactRow[]) => changed(facts, (row) => row.metric_key === "weighted_average_diluted_shares" && row.period_end === end, { value, reported_at: filed });
  const facts = filedBefore("2020-12-31", "50000000", "2021-02-25T00:00:00.000Z")(filedBefore("2022-12-31", "47500000", "2023-02-25T00:00:00.000Z")(rows()));
  assert.deepEqual(profileOf(facts, { splits: split }).windows(), profileOf(rows()).windows());

  const { data, ratio } = profileOf(rows(), { splits: null });
  assert.deepEqual(data.buybacks, {
    kind: "declined", reason_code: "split_history_unverified",
    text: "Buyback effectiveness is not computed: the split history is not verified through the cutoff, so diluted share counts cannot be put on one share basis.",
  });
  assert.equal(ratio("Capex / OCF").total[0], "FY2021 to FY2025", "capex needs no share basis");
});

test("a year missing a line declines alone, and the sum runs over the years before it", () => {
  const { ratio, windows } = profileOf(without(without(rows(), "depreciation_and_amortization", "2023-12-31"), "share_repurchases", "2024-12-31"));
  const da = ratio("Capex / D&A");
  assert.deepEqual(da.years[2], ["missing_input", "not computed: D&A is not on file"]);
  // (300 + 100) / (150 + 100)
  assert.deepEqual(da.total, ["FY2024 to FY2025", "1.6"]);
  assert.deepEqual(ratio("Capex / OCF").total, ["FY2021 to FY2025", "15.5555555556"]);
  assert.deepEqual(windows().map((window) => window.slice(0, 3)), [
    [1, "FY2024 to FY2025", "-4"],
    [3, "missing_input", "Buyback effectiveness over 3 years is not computed: FY2024 share repurchases is not on file."],
    [5, "missing_input", "Buyback effectiveness over 5 years is not computed: FY2024 share repurchases is not on file."],
  ]);

  // Adjacent years declined for one reason read as one range; with no year computed, the sum's decline would only repeat them.
  const noDa = rows().flatMap((row) => (row.metric_key !== "depreciation_and_amortization" ? [row] : row.period_end === "2022-12-31" ? [{ ...row, value: "0" }] : []));
  assert.match(profileOf(noDa).markdown,
    /^- Capex \/ D&A: FY2023 to FY2025 not computed: D&A is not on file; FY2022 not computed: D&A is not positive; FY2021 not computed: D&A is not on file$/mu);
});

test("years are found by end date: a missing fiscal year ends the run, and a window that needs it declines", () => {
  const gap = rows().filter((row) => row.period_end !== "2023-12-31");
  const { ratio, windows } = profileOf(gap);
  assert.deepEqual(ratio("Capex / OCF").years.map(([period]) => period), ["FY2025", "FY2024"]);
  // (300 + 100) / (1,000 + 500)
  assert.deepEqual(ratio("Capex / OCF").total, ["FY2024 to FY2025", "26.6666666667"]);
  assert.deepEqual(windows()[1], [3, "missing_input", "Buyback effectiveness over 3 years is not computed: no fiscal year ending two years before FY2025 is on file."]);
  const alone = profileOf(year("2025-12-31", 2025, { revenue: M(5000), operating_cash_flow: M(1000), capex: M(300), depreciation_and_amortization: M(150) }));
  assert.deepEqual(alone.ratio("Capex / OCF").total, ["missing_input", "Capex / OCF summed over consecutive years is not computed: no fiscal year ending a year before FY2025 is on file."]);
});

test("non-positive D&A and free cash flow denominators decline with their reason", () => {
  const noDa = changed(rows(), (row) => row.metric_key === "depreciation_and_amortization" && row.period_end === "2025-12-31", { value: "0" });
  const da = profileOf(noDa).ratio("Capex / D&A");
  assert.deepEqual(da.years[0], ["nonpositive_denominator", "not computed: D&A is not positive"]);
  assert.deepEqual(da.total, ["nonpositive_denominator", "Capex / D&A summed over consecutive years is not computed: FY2025 D&A is not positive."]);

  const burn = changed(rows(), (row) => row.metric_key === "operating_cash_flow" && row.period_end === "2025-12-31", { value: M(200) });
  const { windows, ratio } = profileOf(burn);
  assert.deepEqual(windows()[0], [1, "nonpositive_denominator", "Buyback effectiveness over 1 year is not computed: free cash flow FY2025 is not positive."]);
  assert.equal(windows()[1]![0], 3);
  assert.equal(windows()[1]![5], "dilution_exceeded", "the three years' FCF is still positive");
  assert.deepEqual(ratio("Capex / OCF").years[0], ["FY2025", "150"]);
});

test("a sum never adds two currencies or two concepts, and a scoped line names its scope", () => {
  const euro = changed(rows(), (row) => row.period_end === "2024-12-31" && row.currency !== null, { currency: "EUR" });
  const inEuro = profileOf(euro);
  assert.deepEqual(inEuro.ratio("Capex / OCF").years[1], ["FY2024", "20"], "one year in one currency is still a ratio");
  assert.deepEqual(inEuro.ratio("Capex / OCF").total, ["incompatible_currency", "Capex / OCF summed over consecutive years is not computed: FY2024 and FY2025 are not in one currency."]);
  assert.deepEqual(inEuro.windows()[1]!.slice(0, 2), [3, "incompatible_currency"]);

  const productive = changed(rows(), (row) => row.metric_key === "capex" && row.period_end === "2025-12-31", { concept_scopes: ["productive_assets_capex"] });
  const scoped = profileOf(productive);
  assert.deepEqual(scoped.ratio("Capex / D&A").total, ["incompatible_definition", "Capex / D&A summed over consecutive years is not computed: FY2024 capex or D&A is filed under another concept than FY2025's."]);
  assert.deepEqual(scoped.windows()[1], [3, "incompatible_definition", "Buyback effectiveness over 3 years is not computed: share repurchases, operating cash flow or capex is filed under different concepts across the years summed."]);
  assert.deepEqual(scoped.data.scopes, ["Capital expenditures (productive-asset cash payments, may include intangibles)"]);
  assert.match(scoped.markdown, /^- Lines read in a concept scope: Capital expenditures \(productive-asset cash payments, may include intangibles\)\.$/mu);
  assert.deepEqual(scoped.data.sbc_share, { kind: "declined", reason_code: "incompatible_definition", text: "FY2025 SBC as % of FCF is not computed: free cash flow is read in a concept scope, so SBC is not set against it." });

  const allEquity = profileOf(changed(rows(), (row) => row.metric_key === "share_repurchases", { concept_scopes: ["all_equity_repurchases"] }));
  assert.equal(allEquity.windows()[2]![5], "net_shrink");
  assert.deepEqual(allEquity.data.scopes, ["Share repurchases (all equity, may include preferred stock)"]);
});

test("the section renders every figure tagged, compactly, and the same facts in any arrival order give the same dossier", () => {
  const { markdown } = profileOf(rows());
  const start = markdown.indexOf("### Reinvestment profile");
  const section = markdown.slice(start, markdown.indexOf("\n\n", start));
  assert.equal(section.replace(/\[D\d+\]/gu, "[D]"), [
    "### Reinvestment profile, FY2025",
    "- Capex / OCF: FY2025 30.00% [D]; FY2024 20.00% [D]; FY2023 10.00% [D]; FY2022 10.00% [D]; FY2021 10.00% [D]; Capex / OCF, sum over sum, FY2021 to FY2025: 15.56% [D]",
    "- Capex / D&A: FY2025 2.00x [D]; FY2024 1.00x [D]; FY2023 2.00x [D]; FY2022 2.00x [D]; FY2021 2.00x [D]; Capex / D&A, sum over sum, FY2021 to FY2025: 1.75x [D]",
    "- Over 1 year: Diluted share count change, FY2024 to FY2025: -4.00% [D]; Buybacks as % of FCF, FY2025: 50.00% [D]; the share count fell, a net shrink.",
    "- Over 3 years: Diluted share count change, FY2022 to FY2025: 1.05% [D]; Buybacks as % of FCF, FY2023 to FY2025: 50.00% [D]; the share count rose despite buybacks, so dilution exceeded them.",
    "- Over 5 years: Diluted share count change, FY2020 to FY2025: -4.00% [D]; Buybacks as % of FCF, FY2021 to FY2025: 31.05% [D]; the share count fell, a net shrink.",
    "- SBC as % of FCF, FY2025: 10.00% [D]; Reinvestment payout, FY2025: 70.00% [D]",
    "- Basis: consecutive fiscal years by end date, sums over sums; diluted shares are weighted averages on the cutoff's split basis.",
  ].join("\n"));
  assert.ok(Buffer.byteLength(section) < 1300, `${Buffer.byteLength(section)} bytes`);
  assert.equal(profileOf([...rows()].reverse()).markdown, markdown);
});

test("the dossier loader reads every metric the profile uses", () => {
  const used = new Set(rows().map((row) => row.metric_key));
  assert.deepEqual([...used].filter((metric) => !DOSSIER_METRICS.includes(metric)), []);
});
