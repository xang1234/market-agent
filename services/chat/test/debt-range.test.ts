import assert from "node:assert/strict";
import test from "node:test";

import { cashRange, debtRange, type DebtRange } from "../src/debt-range.ts";
import { balancesAt, decimalText, type BalanceFaceRead, type FactRow } from "../src/dossier.ts";
import { stableUuid } from "../src/chat-ids.ts";
import { fact } from "./dossier-fixtures.ts";

// COST's FY2026 balance sheet, as dossier.test.ts reads it: debt 6162000000, cash and investments 21301000000.
const FY = "2026-01-25";
const EARLIER = "2025-01-26";
const INDEX = "https://www.sec.gov/Archives/edgar/data/909832/000090983226000010/MetaLinks.json";
const ROLE = "http://www.costco.com/role/BalanceSheet";
const at = (metric: string, value: string, end = FY): FactRow => fact(metric, "point", end, value, { fiscal_year: 2026, fiscal_period: "FY" });
const COST: ReadonlyArray<FactRow> = [
  at("cash_and_equivalents", "20207000000"),
  at("short_term_investments", "1094000000"),
  at("long_term_debt_current", "2248000000"),
  at("long_term_debt_noncurrent", "3914000000"),
];
const faceAt = (overrides: Partial<BalanceFaceRead> = {}): BalanceFaceRead => ({
  period_end: FY, source_id: stableUuid("debt-range-test:index"), evidence_ref: INDEX, evidence_hash: "c".repeat(64), statement_role: ROLE,
  unread_debt_lines: [], off_face_debt_lines: [], finance_lease_lines: {}, unread_debt_amounts: null, liabilities_ceiling: null, failure: null,
  reported_at: "2026-03-01T00:00:00.000Z", observed_at: "2026-03-02T10:00:00.000Z", ...overrides,
});

const range = (faces: ReadonlyArray<BalanceFaceRead>, extra: ReadonlyArray<FactRow> = [], rows: ReadonlyArray<FactRow> = [...COST, ...extra]) =>
  debtRange({ end: FY, balances: balancesAt(rows, FY), rows, presence: {}, faces });
const ends = (result: DebtRange | null) => {
  assert.ok(result !== null, "a range");
  return [result.low === null ? null : decimalText(result.low), result.high === null ? null : decimalText(result.high)];
};

test("certified debt gives no range", () => {
  assert.equal(range([faceAt()]), null);
});

test("an off-face line the base sums is left out of the low end only", () => {
  const result = range([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })]);
  assert.deepEqual(ends(result), ["3914000000", "6162000000"]);
  assert.deepEqual(result!.lines.map(({ concept, why, counted_at }) => ({ concept, why, counted_at })), [{ concept: "us-gaap:LongTermDebtCurrent", why: "off_face", counted_at: "high" }]);
  assert.equal(decimalText(result!.lines[0]!.amount!), "2248000000");
});

test("a negative debt line gives no range, since leaving it out would raise the low end above the high (#956)", () => {
  assert.equal(range([faceAt({ off_face_debt_lines: ["CommercialPaper"] })], [at("commercial_paper", "-100000000")]), null);
  // Inside an off-face total, and a part presented beside its total (#900).
  assert.equal(range([faceAt({ off_face_debt_lines: ["DebtCurrent", "CommercialPaper"] })], [], [at("cash_and_equivalents", "1"), at("debt_current", "100000000"), at("commercial_paper", "-50000000"), at("short_term_borrowings", "120000000")]), null);
  assert.equal(range([faceAt({ unread_debt_lines: ["ConvertibleLongTermNotesPayable"] })], [], [at("cash_and_equivalents", "1"), at("long_term_debt_noncurrent", "100000000"), at("convertible_notes_noncurrent", "-20000000")]), null);
});

test("an unread line that maps to a debt component not stored on the date leaves the high end open", () => {
  // Every mapped debt concept is a base component, so in Stage 1 an unread line's amount is either already summed or not on file.
  const result = range([faceAt({ unread_debt_lines: ["CommercialPaper"] })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.deepEqual(result!.lines.map(({ concept, why, amount }) => ({ concept, why, amount })), [{ concept: "us-gaap:CommercialPaper", why: "unread_face", amount: null }]);
});

test("an unread line with no stored amount leaves the high end open", () => {
  const result = range([faceAt({ unread_debt_lines: ["NotesPayableCurrent", "orcl:NotesPayable"] })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.deepEqual(result!.lines.map(({ concept, amount }) => ({ concept, amount })), [
    { concept: "orcl:NotesPayable", amount: null },
    { concept: "us-gaap:NotesPayableCurrent", amount: null },
  ]);
});

test("an unread line the base already sums adds nothing", () => {
  const result = range([faceAt({ unread_debt_lines: ["LongTermDebtCurrent", "NotesPayableCurrent"] })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.deepEqual(result!.lines.map(({ concept }) => concept), ["us-gaap:NotesPayableCurrent"]);
});

test("a finance lease whose placement is unsettled counts at the high end only", () => {
  const result = range([faceAt({ finance_lease_lines: { finance_lease: null } })], [at("finance_lease", "300000000")]);
  assert.deepEqual(ends(result), ["6162000000", "6462000000"]);
  assert.deepEqual(result!.lines.map(({ concept, why }) => ({ concept, why })), [{ concept: "finance_lease", why: "lease_placement" }]);
});

test("disagreeing lease figures count at the high end only, at the larger figure", () => {
  const leases = [at("finance_lease", "300000000"), at("finance_lease_current", "100000000"), at("finance_lease_noncurrent", "150000000")];
  const result = range([faceAt({ finance_lease_lines: { finance_lease: null, finance_lease_current: null, finance_lease_noncurrent: null } })], leases);
  assert.deepEqual(ends(result), ["6162000000", "6462000000"]);
  assert.ok(result!.lines.every((line) => line.why === "lease_disagreement"));
});

test("a read made before leases were recorded adds the stored leases at the high end", () => {
  const result = range([faceAt({ finance_lease_lines: null })], [at("finance_lease", "300000000")]);
  assert.deepEqual(ends(result), ["6162000000", "6462000000"]);
  assert.deepEqual(result!.lines.map(({ concept, why }) => ({ concept, why })), [{ concept: "finance_lease", why: "lease_unread" }]);
});

test("a read made before leases were recorded, with no lease stored, adds nothing: both ends are the base", () => {
  const result = range([faceAt({ finance_lease_lines: null })]);
  assert.deepEqual(ends(result), ["6162000000", "6162000000"]);
  assert.deepEqual(result!.lines, []);
});

test("a debt component reported earlier and missing now: low is what is present, high is open", () => {
  const result = range([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })], [at("commercial_paper", "100000000", EARLIER)]);
  assert.deepEqual(ends(result), ["3914000000", null]);
  assert.ok(result!.lines.some((line) => line.concept === "commercial_paper" && line.why === "missing_component" && line.amount === null));
});

test("a failed face read or null line lists give no range", () => {
  assert.equal(range([faceAt({ evidence_hash: null, statement_role: null, unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null, failure: "its index could not be fetched (sec_edgar: HTTP 503)" })]), null);
  assert.equal(range([faceAt({ unread_debt_lines: null, off_face_debt_lines: null })]), null);
});

test("order does not move the range", () => {
  const extra = [at("finance_lease", "300000000")];
  const rows = [...COST, ...extra];
  const older = faceAt({ unread_debt_lines: [], observed_at: "2026-03-01T10:00:00.000Z" });
  const newer = faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"], finance_lease_lines: { finance_lease: null } });
  const expected = range([older, newer], extra, rows);
  assert.deepEqual(ends(expected), ["3914000000", "6462000000"]);
  const permutations = (items: ReadonlyArray<FactRow>): FactRow[][] =>
    items.length <= 1 ? [[...items]] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
  for (const order of permutations(rows)) {
    for (const faces of [[older, newer], [newer, older]]) assert.deepEqual(range(faces, [], order), expected);
  }
});

test("cash with a component reported earlier and missing now has a floor and an open ceiling", () => {
  const rows = [...COST.filter((row) => row.metric_key !== "short_term_investments"), at("short_term_investments", "900000000", EARLIER)];
  const result = cashRange({ end: FY, balances: balancesAt(rows, FY), rows, presence: {} });
  assert.ok(result !== null);
  assert.equal(decimalText(result.low), "20207000000");
  assert.equal(result.high, null);
  assert.deepEqual(result.missing, ["short_term_investments"]);
  assert.equal(cashRange({ end: FY, balances: balancesAt(COST, FY), rows: COST, presence: {} }), null, "cash that sums gives no range");
});

test("an unread part the base sums inside its total counts once at each end: in the total at the low end, beside it at the high end", () => {
  // Current debt and leases (2.5B) and the 2.248B of current maturities, each on a line of its own (#900): each adds into total liabilities.
  const rows = [...COST, at("long_term_debt_and_lease_current", "2500000000")];
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["LongTermDebtCurrent"] })], [], rows)), ["6414000000", "8662000000"]);
});

test("a finance lease disputed or ineligible on the date leaves the high end open and names it", () => {
  const presence = { finance_lease: { ineligible_ends: [FY], earliest_end: "2024-01-01", absences: [] } } as unknown as Parameters<typeof debtRange>[0]["presence"];
  const result = debtRange({ end: FY, balances: balancesAt(COST, FY), rows: COST, presence, faces: [faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })] });
  assert.deepEqual(ends(result), ["3914000000", null]);
  assert.ok(result!.lines.some((line) => line.concept === "finance_lease" && line.amount === null), result!.lines.map((line) => line.concept).join(", "));
});

// Gemini's review of #955: each case below gave a wrong end before the range read each lease's own placement.
const withCash = (...rows: FactRow[]) => [at("cash_and_equivalents", "20207000000"), ...rows];

test("a lease the 10-K states with no stored liability leaves the high end open (INTC, FCX)", () => {
  const result = range([faceAt({ finance_lease_lines: { finance_lease: null } })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.ok(result!.lines.some((line) => line.concept === "finance_lease" && line.amount === null));
});

test("an off-face total keeps the presented parts it holds at the low end (ADI)", () => {
  const adi = withCash(at("commercial_paper", "500000000"), at("long_term_debt_current", "1181000000"), at("long_term_debt_noncurrent", "6000000000"), at("debt_current", "1681000000"));
  assert.deepEqual(ends(range([faceAt({ off_face_debt_lines: ["DebtCurrent"] })], [], adi)), ["7681000000", "7681000000"]);
  const noted = withCash(at("long_term_debt_noncurrent", "10000000000"), at("long_term_debt_and_lease_noncurrent", "10500000000"));
  assert.deepEqual(ends(range([faceAt({ off_face_debt_lines: ["LongTermDebtAndCapitalLeaseObligations"] })], [], noted)), ["10000000000", "10500000000"]);
});

test("an unread part presented beside its total counts at the high end (#900)", () => {
  const rows = withCash(at("long_term_debt_noncurrent", "100000000"), at("convertible_notes_noncurrent", "20000000"));
  const result = range([faceAt({ unread_debt_lines: ["ConvertibleLongTermNotesPayable"] })], [], rows);
  assert.deepEqual(ends(result), ["100000000", "120000000"]);
  assert.deepEqual(result!.lines.map(({ concept, counted_at }) => ({ concept, counted_at })), [{ concept: "us-gaap:ConvertibleLongTermNotesPayable", counted_at: "high" }]);
});

test("one lease part above the undivided figure is the larger figure at the high end (Caesars)", () => {
  const leases = [at("finance_lease", "147000000"), at("finance_lease_noncurrent", "13096000000")];
  const result = range([faceAt({ finance_lease_lines: { finance_lease: null, finance_lease_noncurrent: null } })], leases);
  assert.deepEqual(ends(result), ["6162000000", "19258000000"]);
  assert.deepEqual(result!.lines.map(({ concept, why }) => ({ concept, why })), [{ concept: "finance_lease_noncurrent", why: "lease_disagreement" }]);
});

test("a lease a debt line holds adds nothing while its other term is unplaced", () => {
  const rows = withCash(at("long_term_debt_and_lease_noncurrent", "10000000000"), at("short_term_borrowings", "500000000"), at("finance_lease_noncurrent", "1000000000"), at("finance_lease_current", "50000000"));
  assert.deepEqual(ends(range([faceAt({ finance_lease_lines: { finance_lease_current: null, finance_lease_noncurrent: null } })], [], rows)), ["10500000000", "10550000000"]);
});

test("a lease placed in another liability counts at both ends beside an unplaced one (LIN)", () => {
  const leases = [at("finance_lease_current", "62000000"), at("finance_lease_noncurrent", "200000000")];
  assert.deepEqual(ends(range([faceAt({ finance_lease_lines: { finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: null } })], leases)), ["6224000000", "6424000000"]);
});

test("lease parts that meet the undivided figure by rounding are not a disagreement (Brookdale)", () => {
  const leases = [at("finance_lease_current", "37007000"), at("finance_lease_noncurrent", "266895000"), at("finance_lease", "303900000")];
  const result = range([faceAt({ finance_lease_lines: { finance_lease: null, finance_lease_current: null, finance_lease_noncurrent: null } })], leases);
  assert.deepEqual(ends(result), ["6162000000", "6465902000"]);
  assert.ok(result!.lines.every((line) => line.why !== "lease_disagreement"));
});

test("a missing debt component does not make a held lease count at the low end", () => {
  const rows = withCash(at("long_term_debt_and_lease_noncurrent", "10000000000"), at("long_term_debt_and_lease_current", "2000000000"), at("finance_lease_noncurrent", "1000000000"), at("finance_lease_current", "200000000"), at("commercial_paper", "100000000", EARLIER));
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["NotesPayableCurrent"] })], [], rows)), ["12000000000", null]);
  const unplaced = [...COST, at("finance_lease", "300000000"), at("commercial_paper", "100000000", EARLIER)];
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["NotesPayableCurrent"], finance_lease_lines: { finance_lease: null } })], [], unplaced)), ["6162000000", null]);
});

test("a lease disputed on the date leaves the high end open on a read made before leases were recorded", () => {
  const presence = { finance_lease: { ineligible_ends: [FY], earliest_end: EARLIER, absences: [] } } as unknown as Parameters<typeof debtRange>[0]["presence"];
  assert.deepEqual(ends(debtRange({ end: FY, balances: balancesAt(COST, FY), rows: COST, presence, faces: [faceAt({ finance_lease_lines: null })] })), ["6162000000", null]);
  const conflicting = [...COST, at("finance_lease", "100000000"), { ...at("finance_lease", "500000000"), fact_id: stableUuid("debt-range-test:conflict") }];
  assert.deepEqual(ends(range([faceAt({ finance_lease_lines: null })], [], conflicting)), ["6162000000", null]);
});

test("a read made before off-face lines were recorded gives no range", () => {
  assert.equal(range([faceAt({ unread_debt_lines: ["NotesPayableCurrent"], off_face_debt_lines: null })]), null);
});

test("a zero lease beside an unplaced one keeps the high end closed", () => {
  const leases = [at("finance_lease_current", "0"), at("finance_lease_noncurrent", "300000000")];
  assert.deepEqual(ends(range([faceAt({ finance_lease_lines: { finance_lease_noncurrent: null } })], leases)), ["6162000000", "6462000000"]);
});

// Gemini's review of 24f2a9f70.
test("an unread lease line with no stored row leaves the high end open", () => {
  for (const finance_lease_lines of [null, {}]) {
    const result = range([faceAt({ unread_debt_lines: ["FinanceLeaseLiabilityCurrent", "FinanceLeaseLiabilityNoncurrent"], finance_lease_lines })]);
    assert.deepEqual(ends(result), ["6162000000", null]);
    assert.ok(result!.lines.some((line) => line.concept === "us-gaap:FinanceLeaseLiabilityNoncurrent" && line.amount === null));
  }
});

test("a lease part with no usable figure beside an undivided one leaves the high end open", () => {
  assert.deepEqual(ends(range([faceAt({ finance_lease_lines: { finance_lease_noncurrent: null } })], [at("finance_lease", "0")])), ["6162000000", null]);
  const conflicting = [...COST, at("finance_lease", "100000000"), at("finance_lease_noncurrent", "320518000"), { ...at("finance_lease_noncurrent", "321000000"), fact_id: stableUuid("debt-range-test:noncurrent") }];
  assert.deepEqual(ends(range([faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })], [], conflicting)), ["3914000000", null]);
});

test("every stored debt line off the face leaves a low end of what else is counted", () => {
  const unmapped = [at("cash_and_equivalents", "1000000000"), at("short_term_borrowings", "500000000")];
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["LongTermDebt"], off_face_debt_lines: ["ShortTermBorrowings"] })], [], unmapped)), ["0", null]);
  const leased = [at("cash_and_equivalents", "1000000000"), at("short_term_borrowings", "100000000"), at("finance_lease", "2000000000")];
  assert.deepEqual(ends(range([faceAt({ off_face_debt_lines: ["ShortTermBorrowings"], finance_lease_lines: { finance_lease: "FinanceLeaseLiability" } })], [], leased)), ["2000000000", "2100000000"]);
});

test("a lease part larger than the undivided figure is the row and line the high end counts", () => {
  const leases = [at("finance_lease", "100000000"), at("finance_lease_noncurrent", "100400000")];
  const result = range([faceAt({ finance_lease_lines: { finance_lease: "LongTermDebtNoncurrent and OtherLiabilitiesNoncurrent" } })], leases);
  assert.deepEqual(ends(result), ["6162000000", "6262400000"]);
  assert.deepEqual(result!.lines.map(({ concept }) => concept), ["finance_lease_noncurrent"]);
  assert.ok(result!.rows.some((row) => row.metric_key === "finance_lease_noncurrent"));
});

test("disagreeing leases a debt and lease line may hold add nothing at the low end (HD)", () => {
  const rows = withCash(at("long_term_debt_and_lease_current", "1000000000"), at("long_term_debt_and_lease_noncurrent", "40000000000"),
    at("finance_lease", "2900000000"), at("finance_lease_current", "288000000"), at("finance_lease_noncurrent", "2675000000"));
  assert.deepEqual(ends(range([faceAt({ finance_lease_lines: { finance_lease: null, finance_lease_current: null, finance_lease_noncurrent: null } })], [], rows)), ["41000000000", "43963000000"]);
});

// Gemini's review of 9b575e0db.
test("a lease with no usable figure that a debt and lease line holds adds nothing and opens nothing (LRCX, OC)", () => {
  const rows = withCash(at("long_term_debt_and_lease_current", "500000000"), at("long_term_debt_and_lease_noncurrent", "5000000000"), at("short_term_borrowings", "200000000"));
  const result = range([faceAt({ off_face_debt_lines: ["ShortTermBorrowings"], finance_lease_lines: { finance_lease: null } })], [], rows);
  assert.deepEqual(ends(result), ["5500000000", "5700000000"]);
  assert.deepEqual(result!.lines.map(({ concept }) => concept), ["us-gaap:ShortTermBorrowings"]);
  const disputed = withCash(at("long_term_debt_current", "500000000"), at("long_term_debt_and_lease_noncurrent", "5000000000"), at("finance_lease_current", "50000000"),
    at("finance_lease_noncurrent", "200000000"), { ...at("finance_lease_noncurrent", "210000000"), fact_id: stableUuid("debt-range-test:held") });
  const held = range([faceAt({ finance_lease_lines: { finance_lease_current: null, finance_lease_noncurrent: null } })], [], disputed);
  assert.deepEqual(ends(held), ["5500000000", "5550000000"]);
  assert.deepEqual(held!.lines.map(({ concept }) => concept), ["finance_lease_current"]);
});

test("a stored unplaced lease is still named while another leaves the high end open (MMM)", () => {
  const rows = [...COST, at("finance_lease_noncurrent", "300000000")];
  const result = range([faceAt({ finance_lease_lines: { finance_lease_current: null, finance_lease_noncurrent: null } })], [], rows);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.deepEqual(result!.lines.map(({ concept, amount }) => [concept, amount === null ? null : decimalText(amount)]), [["finance_lease_current", null], ["finance_lease_noncurrent", "300000000"]]);
});

test("an unread lease line with no row is named once", () => {
  const result = range([faceAt({ unread_debt_lines: ["FinanceLeaseLiabilityNoncurrent"], finance_lease_lines: { finance_lease_noncurrent: "FinanceLeaseLiabilityNoncurrent" } })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.equal(result!.lines.length, 1);
});

test("an undivided lease and a part on two lines of their own both count at the high end", () => {
  const leases = [at("finance_lease_current", "111000000"), at("finance_lease", "250000000")];
  const result = range([faceAt({ finance_lease_lines: { finance_lease_current: "FinanceLeaseLiabilityCurrent", finance_lease: "FinanceLeaseLiability" } })], leases);
  assert.equal(ends(result)[1], "6523000000");
});

test("a stored lease the face presents on its own line counts at the high end though a debt and lease line could hold it", () => {
  const rows = withCash(at("long_term_debt_and_lease_noncurrent", "5000000000"), at("finance_lease_noncurrent", "300000000"));
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["FinanceLeaseLiabilityNoncurrent"], finance_lease_lines: null })], [], rows)), ["5000000000", "5300000000"]);
});

// Gemini's review of f092e9ebc: a lease the face presents counts at the high end whichever key the placement names.
test("an undivided lease the face presents counts at the high end though its parts are placed in debt and lease lines", () => {
  const rows = withCash(at("long_term_debt_and_lease_current", "1000000000"), at("long_term_debt_and_lease_noncurrent", "5000000000"),
    at("finance_lease_current", "100000000"), at("finance_lease_noncurrent", "300000000"), at("finance_lease", "400000000"));
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["FinanceLeaseLiability"], finance_lease_lines: null })], [], rows)), ["6000000000", "6400000000"]);
});

test("a lease part the face presents counts at the high end though the undivided figure is held (BA)", () => {
  const rows = withCash(at("debt_current", "8461000000"), at("long_term_debt_and_lease_noncurrent", "45637000000"), at("finance_lease_current", "111000000"), at("finance_lease", "250000000"));
  const [low, high] = ends(range([faceAt({ unread_debt_lines: ["FinanceLeaseLiabilityCurrent"], finance_lease_lines: null })], [], rows));
  assert.equal(low, "54098000000");
  assert.ok(high !== null && BigInt(high) >= 54209000000n, String(high));
});

test("two lease lines the face presents on a read made before leases were recorded both count at the high end", () => {
  const leases = [at("finance_lease_current", "111000000"), at("finance_lease", "250000000")];
  assert.equal(ends(range([faceAt({ unread_debt_lines: ["FinanceLeaseLiabilityCurrent", "FinanceLeaseLiability"], finance_lease_lines: null })], leases))[1], "6523000000");
});

test("a lease the face presents with an unusable stored figure leaves the high end open", () => {
  const rows = withCash(at("long_term_debt_and_lease_current", "500000000"), at("long_term_debt_and_lease_noncurrent", "5000000000"), at("finance_lease", "0"));
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["FinanceLeaseLiability"], finance_lease_lines: { finance_lease: null } })], [], rows)), ["5500000000", null]);
});

// Gemini's review of #959: a lease the face presents is not held by any placement, whichever key that placement names.
test("a lease the face presents leaves the high end open when a related lease figure is disputed", () => {
  const disputed = (metric: string, value: string) => ({ ...at(metric, value), fact_id: stableUuid(`debt-range-test:${metric}:${value}`) });
  const perTerm = withCash(at("long_term_debt_and_lease_noncurrent", "5000000000"), at("finance_lease_current", "100000000"),
    disputed("finance_lease_noncurrent", "100000000"), disputed("finance_lease_noncurrent", "900000000"), at("finance_lease", "100000000"));
  assert.equal(ends(range([faceAt({ unread_debt_lines: ["FinanceLeaseLiability"], finance_lease_lines: null })], [], perTerm))[1], null);
  const zeroParts = withCash(at("long_term_debt_and_lease_current", "500000000"), at("long_term_debt_and_lease_noncurrent", "5000000000"),
    at("finance_lease_current", "0"), at("finance_lease_noncurrent", "0"), disputed("finance_lease", "200000000"), disputed("finance_lease", "800000000"));
  assert.equal(ends(range([faceAt({ unread_debt_lines: ["FinanceLeaseLiabilityCurrent"], finance_lease_lines: null })], [], zeroParts))[1], null);
});

// The unread debt bound (spec 2026-12-22): an unread line's stated amount, and the liabilities ceiling.
const CEILING = (value: string) => ({ value, subtracted: ["StockholdersEquity"] });
const highBasis = (result: DebtRange | null) => result?.high_basis;

test("an unread us-gaap line with no stored row counts its face-read amount at the high end", () => {
  const result = range([faceAt({ unread_debt_lines: ["NotesPayableCurrent"], unread_debt_amounts: [{ concept: "NotesPayableCurrent", value: "42" }] })]);
  assert.deepEqual(ends(result), ["6162000000", "6162000042"]);
  assert.equal(highBasis(result), "lines");
  assert.deepEqual(result!.lines.map(({ concept, why, amount }) => ({ concept, why, amount: amount && decimalText(amount) })), [{ concept: "us-gaap:NotesPayableCurrent", why: "unread_face", amount: "42" }]);
});

test("an unread extension line is capped by the liabilities ceiling", () => {
  const result = range([faceAt({ unread_debt_lines: ["orcl:NotesPayable"], liabilities_ceiling: CEILING("9000000000") })]);
  assert.deepEqual(ends(result), ["6162000000", "9000000000"]);
  assert.equal(highBasis(result), "liabilities_ceiling");
  const ceiling = result!.lines.find((line) => line.why === "liabilities_ceiling");
  assert.deepEqual(ceiling && { concept: ceiling.concept, amount: decimalText(ceiling.amount!), subtracted: ceiling.subtracted },
    { concept: "us-gaap:LiabilitiesAndStockholdersEquity", amount: "9000000000", subtracted: ["StockholdersEquity"] });
  // The line names every equity total the read subtracted (#966).
  const two = range([faceAt({ unread_debt_lines: ["orcl:NotesPayable"], liabilities_ceiling: { value: "9000000000", subtracted: ["MinorityInterest", "StockholdersEquity"] } })]);
  assert.deepEqual(two!.lines.find((line) => line.why === "liabilities_ceiling")?.subtracted, ["MinorityInterest", "StockholdersEquity"]);
  assert.ok(result!.lines.every((line) => line.why === "liabilities_ceiling" || line.subtracted === undefined), "no other line subtracts anything");
  // The ceiling is counted at the widest end in place of every line below it, which it bounds (#966).
  assert.deepEqual(result!.lines.map(({ concept, counted_at }) => ({ concept, counted_at })),
    [{ concept: "orcl:NotesPayable", counted_at: "under_ceiling" }, { concept: "us-gaap:LiabilitiesAndStockholdersEquity", counted_at: "high" }]);
});

test("the high end is the smaller of the line sum and the ceiling", () => {
  const face = (ceiling: string) => faceAt({ unread_debt_lines: ["NotesPayableCurrent"], unread_debt_amounts: [{ concept: "NotesPayableCurrent", value: "1000000000" }], liabilities_ceiling: CEILING(ceiling) });
  const capped = range([face("7000000000")]);
  assert.deepEqual([ends(capped)[1], highBasis(capped)], ["7000000000", "liabilities_ceiling"]);
  const summed = range([face("8000000000")]);
  assert.deepEqual([ends(summed)[1], highBasis(summed)], ["7162000000", "lines"]);
  assert.ok(!summed!.lines.some((line) => line.why === "liabilities_ceiling"), "a ceiling not taken is not a line");
  assert.ok(summed!.lines.every((line) => line.counted_at === "high"), "the lines it leaves are counted at the widest end");
  assert.ok(capped!.lines.every((line) => line.counted_at === (line.why === "liabilities_ceiling" ? "high" : "under_ceiling")));
});

test("an open lease is capped by the ceiling too", () => {
  const result = range([faceAt({ finance_lease_lines: { finance_lease: null }, liabilities_ceiling: CEILING("9000000000") })], [at("finance_lease", "300000000")]);
  assert.equal(highBasis(range([faceAt({ finance_lease_lines: { finance_lease: null } })], [at("finance_lease", "300000000")])), "lines", "without a ceiling the lease's own figure bounds it");
  const open = range([faceAt({ unread_debt_lines: ["FinanceLeaseLiability"], finance_lease_lines: { finance_lease: null }, liabilities_ceiling: CEILING("9000000000") })]);
  assert.deepEqual([ends(open)[1], highBasis(open)], ["9000000000", "liabilities_ceiling"]);
  assert.ok(result !== null);
});

test("a ceiling below the low end leaves the high end open", () => {
  const result = range([faceAt({ unread_debt_lines: ["orcl:NotesPayable"], liabilities_ceiling: CEILING("5000000000") })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.equal(highBasis(result), null);
  assert.ok(!result!.lines.some((line) => line.why === "liabilities_ceiling"), "a ceiling that can't stand is counted at no end, so no line names it");
});

test("a read stored before 0097 (no amounts, no ceiling) gives the range it gave before", () => {
  const result = range([faceAt({ unread_debt_lines: ["NotesPayableCurrent", "orcl:NotesPayable"] })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  assert.equal(highBasis(result), null);
});

// Final review of the unread debt bound.
test("a negative stated amount for an unread line leaves the high end open", () => {
  const result = range([faceAt({ unread_debt_lines: ["OtherLiabilities"], unread_debt_amounts: [{ concept: "OtherLiabilities", value: "-300000000" }] })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
});

test("a mapped line the store doesn't hold stays open, whatever amount the 10-K states (a disputed or lease line)", () => {
  const result = range([faceAt({ unread_debt_lines: ["CommercialPaper"], unread_debt_amounts: [{ concept: "CommercialPaper", value: "42" }] })]);
  assert.deepEqual(ends(result), ["6162000000", null]);
  const leases = [at("finance_lease_current", "100000000"), at("finance_lease_noncurrent", "200000000")];
  const leased = range([faceAt({ unread_debt_lines: ["FinanceLeaseLiability"], unread_debt_amounts: [{ concept: "FinanceLeaseLiability", value: "300000000" }], finance_lease_lines: { finance_lease: "FinanceLeaseLiability" } })], leases);
  assert.notEqual(ends(leased)[1], "6762000000", "the lease is never counted twice");
});

test("the 10-K's USD amounts and ceiling bound only USD lines", () => {
  const cad = COST.map((row) => ({ ...row, currency: "CAD" }));
  const result = range([faceAt({ unread_debt_lines: ["NotesPayableCurrent"], unread_debt_amounts: [{ concept: "NotesPayableCurrent", value: "42" }], liabilities_ceiling: CEILING("9000000000") })], [], cad);
  assert.deepEqual(ends(result), ["6162000000", null]);
});
