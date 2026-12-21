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
  unread_debt_lines: [], off_face_debt_lines: [], finance_lease_lines: {}, failure: null,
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

test("disagreeing lease figures take the smaller at the low end and the larger at the high end", () => {
  const leases = [at("finance_lease", "300000000"), at("finance_lease_current", "100000000"), at("finance_lease_noncurrent", "150000000")];
  const result = range([faceAt({ finance_lease_lines: { finance_lease: null, finance_lease_current: null, finance_lease_noncurrent: null } })], leases);
  assert.deepEqual(ends(result), ["6412000000", "6462000000"]);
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

test("an unread part whose total the base sums adds nothing, so no amount counts twice", () => {
  // Current debt and leases (2.5B) holds the 2.248B of current maturities the balance sheet presents unread (#900's shape).
  const rows = [...COST, at("long_term_debt_and_lease_current", "2500000000")];
  assert.deepEqual(ends(range([faceAt({ unread_debt_lines: ["LongTermDebtCurrent"] })], [], rows)), ["6414000000", "6414000000"]);
});

test("a finance lease disputed or ineligible on the date leaves the high end open and names it", () => {
  const presence = { finance_lease: { ineligible_ends: [FY], earliest_end: "2024-01-01", absences: [] } } as unknown as Parameters<typeof debtRange>[0]["presence"];
  const result = debtRange({ end: FY, balances: balancesAt(COST, FY), rows: COST, presence, faces: [faceAt({ off_face_debt_lines: ["LongTermDebtCurrent"] })] });
  assert.deepEqual(ends(result), ["3914000000", null]);
  assert.ok(result!.lines.some((line) => line.concept === "finance_lease" && line.amount === null), result!.lines.map((line) => line.concept).join(", "));
});
