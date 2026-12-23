import assert from "node:assert/strict";
import test from "node:test";
import { stableUuid } from "../src/chat-ids.ts";
import { buildTurnDossier, renderDossierMarkdown, type BalanceFaceRead, type CompanyRead, type DerivedEntry, type FactRow } from "../src/dossier.ts";
import { AS_OF, companyRead, fact, LISTING, ok, PRICE_SOURCE, QUARTERS, year, YEARS } from "./dossier-fixtures.ts";

// Finance leases count as debt, operating leases do not (owner, 2026-12-19, #949). Each balance sheet below is a 10-K's own
// figures, read at the fixture's fiscal year end.
const FY = "2026-01-25";
const PRIOR = "2025-01-26";
const INDEX = "https://www.sec.gov/Archives/edgar/data/104169/000010416926000055/MetaLinks.json";
const PRICE = ok({ value: "178.40", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" });
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };
const MARKET_CAP = 4335120000000n; // 178.40 × 24.3B shares

// The 10-K's balance sheet read in full, with the line that holds each finance lease the 10-K states (null: none named).
const faceAt = (finance_lease_lines: BalanceFaceRead["finance_lease_lines"], overrides: Partial<BalanceFaceRead> = {}): BalanceFaceRead => ({
  period_end: FY, source_id: stableUuid("finance-leases:10-K"), evidence_ref: INDEX, evidence_hash: "c".repeat(64), statement_role: "http://acme.example/role/BalanceSheet",
  unread_debt_lines: [], off_face_debt_lines: [], failure: null, finance_lease_lines, unread_debt_amounts: null, liabilities_ceiling: null, reported_at: "2026-03-01T00:00:00.000Z", observed_at: "2026-03-02T10:00:00.000Z", ...overrides,
});
const point = (metric: string, value: string, end = FY) => fact(metric, "point", end, value, { fiscal_year: Number(end.slice(0, 4)), fiscal_period: "FY" });

type Lines = Readonly<Record<string, string>>;
function read(lines: Lines, overrides: Partial<CompanyRead> = {}, more: ReadonlyArray<FactRow> = []) {
  const rows = [
    ...QUARTERS,
    ...YEARS.filter((row) => !(row.period_kind === "point" && row.period_end === FY && row.metric_key !== "shares_outstanding")),
    ...Object.entries(lines).map(([metric, value]) => point(metric, value)),
    ...more,
  ];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, balance_presence: ok({}), ...overrides })] });
  const company = dossier.companies[0]!;
  const annual = company.annual_financials;
  const { valuation } = company;
  assert.ok(annual.status === "ok" && valuation.status === "ok");
  const entry = (id: string | undefined) => (id === undefined ? undefined : dossier.entries.get(id) as DerivedEntry);
  const values = annual.data[0]!.values;
  return {
    debt: entry(values.total_debt), net_cash: entry(values.net_cash), ev: entry(valuation.data.values.enterprise_value), cash: entry(values.cash),
    inputs: valuation.data.inputs, reverse: valuation.data.reverse_dcf, notes: valuation.data.notes, markdown: renderDossierMarkdown(dossier), prior: annual.data[1]?.values,
  };
}

function certifies(why: string, result: ReturnType<typeof read>, debt: bigint, cash: bigint, notes: ReadonlyArray<string | RegExp> = []) {
  assert.equal(result.debt?.numeric_value, String(debt), `${why}: total debt`);
  assert.equal(result.net_cash?.numeric_value, String(cash - debt), `${why}: net cash`);
  assert.equal(result.ev?.numeric_value, String(MARKET_CAP - cash + debt), `${why}: EV`);
  assert.equal(result.inputs?.net_cash, String(cash - debt), `${why}: the reverse DCF's net cash`);
  assert.equal(result.reverse.kind, "value", `${why}: the reverse DCF`);
  for (const note of notes) {
    const says = (text: string | undefined) => (typeof note === "string" ? text?.includes(note) : note.test(text ?? ""));
    assert.ok(says(result.debt!.formula) && says(result.ev!.formula) && says(result.markdown), `${why}: ${String(note)} in ${result.debt!.formula}`);
  }
}

function withheld(why: string, result: ReturnType<typeof read>, text: string) {
  assert.deepEqual([result.debt, result.net_cash, result.ev, result.inputs], [undefined, undefined, undefined, null], why);
  assert.ok(result.cash !== undefined, `${why}: the cash side is not gated`);
  assert.deepEqual(result.reverse, { kind: "declined", reason_code: "absence_unverified", text: `The reverse DCF is not computed: ${text}.` }, why);
  assert.ok(result.notes.includes(`Enterprise value is not shown: ${text}.`), `${why}: ${result.notes.join(" | ")}`);
}
const faces = (...reads: BalanceFaceRead[]) => ({ balance_faces: ok(reads) });

const WMT = { cash_and_equivalents: "10727000000", short_term_borrowings: "6596000000", long_term_debt_current: "3542000000", long_term_debt_noncurrent: "34624000000",
  finance_lease_current: "856000000", finance_lease_noncurrent: "5905000000", finance_lease: "6761000000" };
const WMT_LINES = { finance_lease_current: "FinanceLeaseLiabilityCurrent", finance_lease_noncurrent: "FinanceLeaseLiabilityNoncurrent", finance_lease: null };

test("finance leases on balance sheet lines of their own are debt: total debt, net cash, EV and the reverse DCF count them once (#949)", () => {
  const wmt = read(WMT, faces(faceAt(WMT_LINES)));
  certifies("WMT", wmt, 51_523_000_000n, 10_727_000_000n, [
    "finance lease current counted as debt, from its own balance sheet line", "finance lease noncurrent counted as debt, from its own balance sheet line",
  ]);
  assert.equal(wmt.debt!.operand_fact_ids.length, 5, "three debt lines and two leases, the undivided figure beside its parts left out");
  const undivided = read(WMT, faces(faceAt({ finance_lease_current: null, finance_lease_noncurrent: null, finance_lease: "FinanceLeaseLiability" })));
  certifies("one undivided line of its own, split in a note", undivided, 51_523_000_000n, 10_727_000_000n, ["finance lease counted as debt, from its own balance sheet line"]);
  assert.equal(undivided.debt!.operand_fact_ids.length, 4);
});

test("a finance lease inside a debt and lease line is never counted twice (#949)", () => {
  const HD = { cash_and_equivalents: "1389000000", commercial_paper: "4464000000", long_term_debt_and_lease_current: "4967000000", long_term_debt_and_lease_noncurrent: "46341000000",
    finance_lease_current: "288000000", finance_lease_noncurrent: "2675000000", finance_lease: "2963000000" };
  const none = { finance_lease_current: null, finance_lease_noncurrent: null, finance_lease: null };
  certifies("HD", read(HD, faces(faceAt(none))), 55_772_000_000n, 1_389_000_000n, ["finance lease noncurrent not added, since long term debt and lease noncurrent already holds it"]);
  certifies("HD with no read of the date's balance sheet", read(HD), 55_772_000_000n, 1_389_000_000n);
  // Current debt holds current leases by its definition, beside a noncurrent line that holds the rest: MU's 10-K names both lines.
  const MU = { cash_and_equivalents: "9000000000", debt_current: "491000000", long_term_debt_and_lease_noncurrent: "4688000000", finance_lease_current: "491000000", finance_lease_noncurrent: "1896000000" };
  certifies("MU", read(MU, faces(faceAt({ finance_lease_current: null, finance_lease_noncurrent: null }))), 5_179_000_000n, 9_000_000_000n, ["finance lease current not added, since debt current already holds it"]);
  const TMO = { cash_and_equivalents: "9852000000", debt_current: "3533000000", long_term_debt_and_lease_noncurrent: "35852000000", finance_lease: "213000000" };
  certifies("TMO, which states its leases undivided", read(TMO, faces(faceAt({ finance_lease: null }))), 39_385_000_000n, 9_852_000_000n);
  // A line smaller than the lease cannot hold it, so what the definition says is not what the filer did.
  withheld("a debt and lease line smaller than the lease", read({ ...HD, long_term_debt_and_lease_noncurrent: "2000000000" }, faces(faceAt(none))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a noncurrent finance lease liability of $2.68B, and what was read of it does not settle whether a debt line already holds it`);
});

test("a finance lease the filing puts inside a plain debt line is not added; one it places nowhere withholds total debt by name (#949)", () => {
  const HCA = { cash_and_equivalents: "1040000000", debt_current: "4889000000", long_term_debt_noncurrent: "41603000000", finance_lease_current: "133000000", finance_lease_noncurrent: "625000000", finance_lease: "758000000" };
  certifies("HCA, whose debt note counts its 758M of finance leases", read(HCA, faces(faceAt({ finance_lease_current: "DebtCurrent", finance_lease_noncurrent: "LongTermDebtNoncurrent", finance_lease: null }))),
    46_492_000_000n, 1_040_000_000n, ["finance lease current not added, since us-gaap:DebtCurrent already holds it"]);

  const COST = { cash_and_equivalents: "20207000000", long_term_debt_current: "2248000000", long_term_debt_noncurrent: "3914000000", finance_lease_current: "94000000", finance_lease_noncurrent: "1319000000", finance_lease: "1413000000" };
  const why = `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a current finance lease liability of $94.00M and a noncurrent finance lease liability of $1.32B, and what was read of it does not settle whether a debt line already holds them`;
  withheld("a COST whose 10-K names no line", read(COST, faces(faceAt({ finance_lease_current: null, finance_lease_noncurrent: null, finance_lease: null }))), why);
  withheld("COST with no read of the date's balance sheet", read(COST), why);
  const MSFT = { cash_and_equivalents: "20935000000", long_term_debt_current: "9227000000", long_term_debt_noncurrent: "31067000000", finance_lease: "66594000000" };
  const undivided = `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a finance lease liability of $66.59B, and what was read of it does not settle whether a debt line already holds it`;
  withheld("MSFT, which states its leases undivided, with no line named", read(MSFT, faces(faceAt({ finance_lease: null }))), undivided);
  withheld("an undivided lease split between a debt line and another", read(MSFT, faces(faceAt({ finance_lease: "LongTermDebtCurrent and OtherLiabilitiesNoncurrent" }))), undivided);
  withheld("INTC, which states lease payments due and no liability", read({ cash_and_equivalents: "14265000000", debt_current: "2499000000", long_term_debt_noncurrent: "44086000000" }, faces(faceAt({ finance_lease: null }))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states finance leases with no usable liability figure on file for them, so the sum would leave them out`);
});

test("a finance lease inside a line that is no debt is counted from its own figure, and the line is named (#949)", () => {
  const GD = { cash_and_equivalents: "2333000000", debt_current: "1006000000", long_term_debt_noncurrent: "7007000000", finance_lease_current: "39000000", finance_lease_noncurrent: "353000000", finance_lease: "392000000" };
  certifies("GD", read(GD, faces(faceAt({ finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent", finance_lease: null }))), 8_405_000_000n, 2_333_000_000n,
    ["finance lease noncurrent counted as debt at its own stated figure, which the filing puts in us-gaap:OtherLiabilitiesNoncurrent"]);
  certifies("COST", read({ cash_and_equivalents: "20207000000", long_term_debt_current: "2248000000", long_term_debt_noncurrent: "3914000000", finance_lease_current: "94000000", finance_lease_noncurrent: "1319000000", finance_lease: "1413000000" },
    faces(faceAt({ finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent", finance_lease: null }))), 7_575_000_000n, 20_207_000_000n);
  certifies("MSFT, whose one undivided lease is in two liabilities", read({ cash_and_equivalents: "20935000000", long_term_debt_current: "9227000000", long_term_debt_noncurrent: "31067000000", finance_lease: "66594000000" },
    faces(faceAt({ finance_lease: "OtherLiabilitiesCurrent and OtherLiabilitiesNoncurrent" }))), 106_888_000_000n, 20_935_000_000n,
    ["finance lease counted as debt at its own stated figure, which the filing puts in us-gaap:OtherLiabilitiesCurrent and us-gaap:OtherLiabilitiesNoncurrent"]);
  // NEE's are undivided, and MCD's sit with operating leases on two company lines, which are not mapped whole.
  certifies("NEE", read({ cash_and_equivalents: "2812000000", long_term_debt_current: "3500000000", long_term_debt_noncurrent: "89556000000", commercial_paper: "1955000000", other_short_term_borrowings: "608000000", finance_lease: "1143000000" },
    faces(faceAt({ finance_lease: "OtherLiabilitiesNoncurrent" }))), 96_762_000_000n, 2_812_000_000n);
  certifies("MCD's lease lines", read({ cash_and_equivalents: "774000000", long_term_debt_noncurrent: "39973000000", finance_lease_current: "23000000", finance_lease_noncurrent: "2329000000", finance_lease: "2352000000" },
    faces(faceAt({ finance_lease_current: "mcd:CurrentLeaseLiabilityNet", finance_lease_noncurrent: "mcd:LongTermLeaseLiabilityNoncurrentNet", finance_lease: null }))), 42_325_000_000n, 774_000_000n,
    ["which the filing puts in mcd:CurrentLeaseLiabilityNet"]);
  // No debt line is large enough to hold it, so it sits in another liability: MNST's FY2024 4.2M beside noncurrent debt alone.
  certifies("a current lease beside noncurrent debt alone", read({ cash_and_equivalents: "1533000000", long_term_debt_noncurrent: "373951000", finance_lease_current: "4200000" }, faces(faceAt({ finance_lease_current: null }))),
    378_151_000n, 1_533_000_000n, ["finance lease current counted as debt at its own stated figure, since no debt line reported could hold it"]);
});

test("lease parts and an undivided figure that disagree withhold total debt; a printed unit apart, the parts count (#949)", () => {
  const apart = (why: string, lines: Lines, sum: string, whole: string) =>
    withheld(why, read({ cash_and_equivalents: "900000000", ...lines }, faces(faceAt({ ...(lines.finance_lease_current ? { finance_lease_current: "OtherLiabilitiesCurrent" } : {}), finance_lease_noncurrent: "OtherLiabilitiesNoncurrent", ...(lines.finance_lease === "0" ? {} : { finance_lease: null }) }))),
      `total debt at ${FY} is withheld: finance leases count as debt, and the finance lease parts the filing states come to ${sum} where its undivided figure is ${whole}`);
  apart("Par Pacific FY2025", { long_term_debt_current: "4930000", long_term_debt_noncurrent: "797940000", finance_lease_current: "2303000", finance_lease_noncurrent: "12002000", finance_lease: "14093000" }, "$14.30M", "$14.09M");
  apart("Caesars FY2025, one part above the undivided figure", { long_term_debt_current: "114000000", long_term_debt_noncurrent: "11670000000", finance_lease_noncurrent: "13096000000", finance_lease: "147000000" }, "$13.10B", "$147.00M");
  apart("Cencora FY2019, a part beside an undivided zero", { debt_current: "139012000", long_term_debt_noncurrent: "4033880000", finance_lease_noncurrent: "320518000", finance_lease: "0" }, "$320.52M", "$0");
  apart("round figures far apart", { long_term_debt_noncurrent: "4000000000", finance_lease_current: "100000000", finance_lease_noncurrent: "200000000", finance_lease: "400000000" }, "$300.00M", "$400.00M");
  // XPO FY2025: 54M and 195M, and 248M undivided, each rounded to a million.
  certifies("XPO", read({ cash_and_equivalents: "900000000", long_term_debt_noncurrent: "3253000000", finance_lease_current: "54000000", finance_lease_noncurrent: "195000000", finance_lease: "248000000" },
    faces(faceAt({ finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent", finance_lease: null }))), 3_502_000_000n, 900_000_000n);
});

test("one lease part beside a larger undivided figure stands only where each term is placed (#949, #956)", () => {
  const cash_and_equivalents = "900000000";
  const BA = { cash_and_equivalents, debt_current: "8461000000", long_term_debt_and_lease_noncurrent: "45637000000", finance_lease_current: "111000000", finance_lease: "250000000" };
  certifies("Boeing FY2025, both in its debt and lease lines", read(BA, faces(faceAt({ finance_lease_current: null, finance_lease: null }))), 54_098_000_000n, 900_000_000n);
  const unplaced = (why: string, lines: BalanceFaceRead["finance_lease_lines"]) => withheld(why, read(BA, faces(faceAt(lines))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a finance lease liability of $250.00M, and what was read of it does not settle whether a debt line already holds it`);
  // The current part counts from its own line and the debt and lease line holds the rest: 54.098B and 111M.
  certifies("the current part on a line of its own, the rest in the debt and lease line", read(BA, faces(faceAt({ finance_lease_current: "FinanceLeaseLiabilityCurrent", finance_lease: null }))), 54_209_000_000n, 900_000_000n);
  withheld("an undivided figure with no amount, its current part on a line of its own", read({ ...BA, finance_lease: "-1" }, faces(faceAt({ finance_lease_current: "FinanceLeaseLiabilityCurrent", finance_lease: null }))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states finance leases with no usable liability figure on file for them, so the sum would leave them out`);
  unplaced("two lease lines, the undivided concept on the noncurrent one", { finance_lease_current: "FinanceLeaseLiabilityCurrent", finance_lease: "FinanceLeaseLiability" });
  unplaced("the part in a debt line, the undivided figure in another", { finance_lease_current: "DebtCurrent", finance_lease: "OtherLiabilitiesNoncurrent" });
});

test("a debt line holds a lease only when it is on file and large enough, and a line shared with another liability never does (#949)", () => {
  const HCA = { cash_and_equivalents: "1040000000", long_term_debt_noncurrent: "41603000000", finance_lease_current: "133000000", finance_lease_noncurrent: "625000000", finance_lease: "758000000" };
  const lines = faces(faceAt({ finance_lease_current: "DebtCurrent", finance_lease_noncurrent: "LongTermDebtNoncurrent", finance_lease: null }));
  const why = `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a current finance lease liability of $133.00M, and what was read of it does not settle whether a debt line already holds it`;
  withheld("the named debt line is not on file", read(HCA, lines), why);
  withheld("the named debt line is smaller than the lease", read({ ...HCA, debt_current: "100000000" }, lines), why);
  // Tribune Publishing FY2020: 7.036M of principal paid, no liability figure, and a debt and lease line at zero.
  withheld("a debt and lease line at zero", read({ cash_and_equivalents: "99000000", long_term_debt_and_lease_noncurrent: "0" }, faces(faceAt({ finance_lease: null }))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states finance leases with no usable liability figure on file for them, so the sum would leave them out`);
  const split = (why: string, debt: Lines, line: string) => withheld(why, read({ cash_and_equivalents: "99000000", ...debt, finance_lease_noncurrent: "100000000" }, faces(faceAt({ finance_lease_noncurrent: line }))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a noncurrent finance lease liability of $100.00M, and what was read of it does not settle whether a debt line already holds it`);
  split("split with a debt and lease line", { long_term_debt_and_lease_noncurrent: "500000000" }, "LongTermDebtAndCapitalLeaseObligations and OtherLiabilitiesNoncurrent");
  split("split with a debt line smaller than the lease", { long_term_debt_noncurrent: "50000000" }, "LongTermDebtNoncurrent and OtherLiabilitiesNoncurrent");
});

test("a finance lease is debt on a balance sheet with no debt line, and never makes an unread one debt-free (#949)", () => {
  const VRTX = { cash_and_equivalents: "5084800000", finance_lease_current: "5500000", finance_lease_noncurrent: "106700000", finance_lease: "112200000" };
  const placed = faces(faceAt({ finance_lease_current: null, finance_lease_noncurrent: null, finance_lease: null }));
  const proof = { period_end: FY, source_id: stableUuid("finance-leases:10-K"), statement_role: "http://acme.example/role/BalanceSheet", evidence_ref: INDEX, evidence_hash: "c".repeat(64), reported_at: "2026-03-01T00:00:00.000Z", observed_at: "2026-03-02T10:00:00.000Z" };
  const debtKeys = ["long_term_debt_current", "long_term_debt_noncurrent", "convertible_debt_current", "convertible_debt_noncurrent", "notes_and_loans_noncurrent", "convertible_notes_noncurrent", "commercial_paper",
    "short_term_borrowings", "other_short_term_borrowings", "long_term_debt_and_lease_current", "long_term_debt_and_lease_noncurrent", "debt_current"];
  const proven = ok(Object.fromEntries(debtKeys.map((key) => [key, { earliest_end: null, ineligible_ends: [], absences: [proof] }])));
  certifies("VRTX, whose 10-K proves every debt line absent", read(VRTX, { ...placed, balance_presence: proven }), 112_200_000n, 5_084_800_000n,
    [`total debt other than finance leases proven zero at ${FY}: no debt line on the balance sheet`]);
  const unproven = read(VRTX, placed);
  assert.deepEqual([unproven.debt, unproven.net_cash], [undefined, undefined], "no debt line on file is unknown, with a finance lease beside it too");
  const zero = read({ cash_and_equivalents: "5084800000", finance_lease: "0" }, placed);
  assert.equal(zero.debt, undefined, "a lease stated at zero is no debt line either");
});

test("a finance lease stated at zero adds nothing and says nothing, and an undivided figure fills a part left out (#949)", () => {
  const lines = { cash_and_equivalents: "10727000000", long_term_debt_current: "3542000000", long_term_debt_noncurrent: "34624000000" };
  const bare = read(lines, faces(faceAt({})));
  certifies("a 10-K that states no finance lease", bare, 38_166_000_000n, 10_727_000_000n);
  const zero = read({ ...lines, finance_lease_current: "0", finance_lease_noncurrent: "0", finance_lease: "0" }, faces(faceAt({})));
  certifies("stated at zero", zero, 38_166_000_000n, 10_727_000_000n);
  assert.deepEqual([zero.debt!.formula, zero.debt!.operand_fact_ids], [bare.debt!.formula, bare.debt!.operand_fact_ids]);
  // BKNG: 6M current, and 6M undivided. One figure, so no noncurrent part is missing.
  certifies("one part at the undivided figure", read({ ...lines, finance_lease_current: "6000000", finance_lease: "6000000" }, faces(faceAt({ finance_lease_current: "AccruedLiabilitiesCurrent", finance_lease: null }))), 38_172_000_000n, 10_727_000_000n);
  // One part beside a larger undivided figure: the rest is in no line the part's own names.
  withheld("one part beside a larger undivided figure", read({ ...lines, finance_lease_current: "6000000", finance_lease: "9000000" }, faces(faceAt({ finance_lease_current: "AccruedLiabilitiesCurrent", finance_lease: null }))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a finance lease liability of $9.00M, and what was read of it does not settle whether a debt line already holds it`);
});

test("a store read before finance leases counted as debt withholds total debt until its 10-K is read again (#949)", () => {
  const lines = { cash_and_equivalents: "10727000000", long_term_debt_current: "3542000000", long_term_debt_noncurrent: "34624000000" };
  withheld("a read stored before", read(lines, faces(faceAt(null))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the 10-K for this date was read before they did, so whether it states any is not known`);
  withheld("another date's read stored before", read(lines, faces(faceAt(null, { period_end: PRIOR }))),
    `total debt at ${FY} is withheld: finance leases count as debt, and this company's 10-Ks were read before they did, so whether one states any is not known`);
  certifies("read again since", read(lines, faces(faceAt(null), faceAt({}, { observed_at: "2026-12-20T00:00:00.000Z" }))), 38_166_000_000n, 10_727_000_000n);
  certifies("a golden store, whose 10-Ks were never read", read(lines), 38_166_000_000n, 10_727_000_000n);
  // A turn reads the newest 10-K again: an earlier year it does not present stays unknown.
  const earlier = Object.entries(lines).map(([metric, value]) => point(metric, value, PRIOR));
  const turn = (prior: BalanceFaceRead["finance_lease_lines"]) => read(lines, faces(faceAt({}), faceAt(prior, { period_end: PRIOR, reported_at: "2025-03-01T00:00:00.000Z" })), earlier);
  const year = turn(null);
  certifies("the year read again", year, 38_166_000_000n, 10_727_000_000n);
  assert.deepEqual([year.prior?.total_debt, year.prior?.net_cash], [undefined, undefined]);
  assert.ok(turn({}).prior?.total_debt !== undefined, "the earlier year, read again too");
  // A debt and lease line holds whatever its 10-K states, once its facts hold the leases.
  const held = { cash_and_equivalents: "10727000000", long_term_debt_and_lease_current: "3542000000", long_term_debt_and_lease_noncurrent: "34624000000", finance_lease_current: "288000000", finance_lease_noncurrent: "2675000000" };
  certifies("leases on file inside debt and lease lines", read(held, faces(faceAt(null))), 38_166_000_000n, 10_727_000_000n);
});

test("a finance lease an earlier 10-K reported and this one's facts leave out is never zero, unless this one's balance sheet was read (#949)", () => {
  const lines = { cash_and_equivalents: "10727000000", long_term_debt_current: "3542000000", long_term_debt_noncurrent: "34624000000" };
  const prior = [point("finance_lease_current", "4000000", PRIOR), point("finance_lease_noncurrent", "40000000", PRIOR)];
  const unread = read(lines, {}, prior);
  assert.deepEqual([unread.debt, unread.net_cash, unread.ev], [undefined, undefined, undefined]);
  assert.ok(unread.notes.some((note) => note.includes("a previously reported cash or debt balance component is missing")), unread.notes.join(" | "));
  // 3M's FY2024 10-K states its noncurrent lease and leaves out the current part its FY2022 one gives: the note names the figure stated.
  withheld("one part stated", read({ ...lines, finance_lease_noncurrent: "47000000" }, {}, prior),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a noncurrent finance lease liability of $47.00M, and what was read of it does not settle whether a debt line already holds it`);
  // Its FY2022 10-K gives the undivided figure too, which FY2024's leaves out as well.
  withheld("one part stated, after a year that gave all three", read({ ...lines, finance_lease_noncurrent: "47000000" }, {}, [...prior, point("finance_lease", "44000000", PRIOR)]),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states a noncurrent finance lease liability of $47.00M, and what was read of it does not settle whether a debt line already holds it`);
  certifies("its balance sheet read, stating none", read(lines, faces(faceAt({})), prior), 38_166_000_000n, 10_727_000_000n);
  // The next 10-K's comparative column states a noncurrent lease the year's own 10-K put at an undivided zero.
  withheld("a lease the comparative column adds", read({ ...lines, finance_lease: "0" }, faces(faceAt({ finance_lease_noncurrent: null }))),
    `total debt at ${FY} is withheld: finance leases count as debt, and the filing states finance leases with no usable liability figure on file for them, so the sum would leave them out`);
  // Tallgrass FY2019 and Core Scientific FY2022 state a zero liability beside payments due, which the face read records as a lease.
  const dueZeros: ReadonlyArray<Lines> = [{ finance_lease: "0" }, { finance_lease_current: "0", finance_lease_noncurrent: "0", finance_lease: "0" }];
  for (const zeros of dueZeros) {
    withheld("a zero liability beside payments due", read({ ...lines, ...zeros }, faces(faceAt({ finance_lease: null }))),
      `total debt at ${FY} is withheld: finance leases count as debt, and the filing states finance leases with no usable liability figure on file for them, so the sum would leave them out`);
  }
  certifies("the undivided figure on file covers a part the comparative column adds", read({ ...lines, finance_lease: "44000000" }, faces(faceAt({ finance_lease_noncurrent: null, finance_lease: "OtherLiabilitiesNoncurrent" }))), 38_210_000_000n, 10_727_000_000n);
  // A balance sheet that states none does not settle a figure the store holds for its date and cannot use.
  for (const [why, result] of [
    ["two filings' figures", read(lines, faces(faceAt({})), [point("finance_lease_noncurrent", "100000000"), point("finance_lease_noncurrent", "200000000")])],
    ["two filings' undivided figures, beside parts that cannot be checked against either", read({ ...lines, finance_lease_current: "2303000", finance_lease_noncurrent: "12002000" },
      faces(faceAt({ finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent" })), [point("finance_lease", "14093000"), point("finance_lease", "14500000")])],
    ["two filings' figures for a part, beside an undivided zero", read({ ...lines, finance_lease: "0" }, faces(faceAt({})), [point("finance_lease_noncurrent", "320518000"), point("finance_lease_noncurrent", "321000000")])],
    ["an unverified restatement", read(lines, { ...faces(faceAt({})), balance_presence: ok({ finance_lease_noncurrent: { earliest_end: null, ineligible_ends: [FY], absences: [] } }) })],
  ] as const) assert.deepEqual([result.debt, result.net_cash], [undefined, undefined], why);
  certifies("the undivided figure stands for both parts", read({ ...lines, finance_lease: "44000000" }, faces(faceAt({ finance_lease: "OtherLiabilitiesNoncurrent" })), prior), 38_210_000_000n, 10_727_000_000n);
  certifies("a debt and lease line holds them", read({ cash_and_equivalents: "10727000000", long_term_debt_and_lease_current: "3542000000", long_term_debt_and_lease_noncurrent: "34624000000" }, {}, prior), 38_166_000_000n, 10_727_000_000n);
});

test("a finance lease reads the same whatever order its rows arrive in, and in one currency alone (#949)", () => {
  const entries = Object.entries(WMT);
  const orders = entries.map((_, start) => [...entries.slice(start), ...entries.slice(0, start)]).flatMap((order) => [order, [...order].reverse()]);
  const formulas = new Set(orders.map((order) => read(Object.fromEntries(order), faces(faceAt(WMT_LINES))).debt!.formula));
  assert.equal(formulas.size, 1);
  const { finance_lease_current: _, ...rest } = WMT;
  const mixed = read(rest, faces(faceAt(WMT_LINES)), [fact("finance_lease_current", "point", FY, "856000000", { fiscal_year: 2026, fiscal_period: "FY", currency: "EUR" })]);
  assert.equal(mixed.debt, undefined);
  assert.ok(mixed.notes.some((note) => note.includes("different currencies")));
});

test("invested capital and ROIC count finance leases as total debt does, and decline by name when one is unplaced (#949)", () => {
  const returns = (lines: BalanceFaceRead["finance_lease_lines"]) => {
    const rows = [
      ...year(FY, 2026, { revenue: "713000000000", operating_income: "29000000000", income_tax_expense: "6000000000", pretax_income: "28000000000" }),
      ...Object.entries({ ...WMT, total_equity: "99617000000" }).map(([metric, value]) => point(metric, value)),
    ];
    const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { balance_presence: ok({}), ...faces(faceAt(lines)) })] });
    const section = dossier.companies[0]!.returns_on_capital;
    assert.ok(section.status === "ok");
    return { dossier, data: section.data };
  };
  const { dossier, data } = returns(WMT_LINES);
  // 99.617B equity + 51.523B debt − 10.727B cash.
  assert.equal((dossier.entries.get(data.invested_capital!) as DerivedEntry).numeric_value, "140413000000");
  const unplaced = returns({ finance_lease_current: null, finance_lease_noncurrent: null, finance_lease: null }).data.returns;
  assert.ok(unplaced.kind === "declined" && unplaced.reason_code === "absence_unverified");
  assert.match(unplaced.text, /a noncurrent finance lease liability of \$5.90B, and what was read of it does not settle whether a debt line already holds them/u);
});
