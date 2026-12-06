// Net cash and total debt (ADR 0006, #602): cash and securities less debt, and
// the debt alone, over one 10-K's balance sheet.

import assert from "node:assert/strict";
import test from "node:test";
import { evaluateBoundPlan } from "../src/bound-evaluation.ts";
import { presentFinancialUnit } from "../src/presentation.ts";
import { aapl, AAPL, balance, balancePlan, gapOf, plan, publish, slotBindings, USD, valueOf, type Node } from "./balance-fixtures.ts";

test("AAPL FY2026: net cash is 56,824,000,000 and total debt 80,111,000,000, exactly", () => {
  const results = publish();
  assert.deepEqual(results.net_cash!.payload, { kind: "value", value: "56824000000", unit: USD, exact: true, rounding: null });
  assert.deepEqual(results.total_debt!.payload, { kind: "value", value: "80111000000", unit: USD, exact: true, rounding: null });
});

test("a component the 10-K does not report is left out of the sum, never read as a number", () => {
  // Without the noncurrent securities, 136.935B − 80.213B of cash and securities less 80.111B of debt.
  assert.equal(valueOf(publish(aapl({ marketable_securities_noncurrent: "missing_input" })).net_cash), "-23389000000");
  assert.equal(valueOf(publish(aapl({ short_term_borrowings: "missing_input", commercial_paper: "missing_input" })).total_debt), "78114000000");
});

test("a component that is reported but unusable, or unread, blocks the figure instead of being left out", () => {
  for (const reason of ["ineligible_input", "context_unverified", "restatement_unverified", "conflicting_evidence", "database_error", "incompatible_period"] as const) {
    const results = publish(aapl({ marketable_securities_noncurrent: reason, long_term_debt_current: reason }));
    assert.deepEqual([gapOf(results.net_cash), gapOf(results.total_debt)], [["blocked_dependency", "blocked_by_dependency"], ["blocked_dependency", "blocked_by_dependency"]], reason);
  }
});

test("a component whose absence the store can't prove blocks both figures and says why (#792)", () => {
  const bindings = slotBindings(aapl({ commercial_paper: "absence_unverified" }));
  const results = publish(aapl({ commercial_paper: "absence_unverified" }));
  assert.deepEqual([gapOf(results.net_cash), gapOf(results.total_debt)], [["blocked_dependency", "blocked_by_dependency"], ["blocked_dependency", "blocked_by_dependency"]]);
  assert.deepEqual(evaluateBoundPlan(plan(), bindings).nodes.get("commercial_paper"), {
    status: "gap",
    disposition: "missing",
    reason_code: "absence_unverified",
    explanation: "No filing in the store reports this balance for the period, though an earlier 10-K public before the knowledge cutoff did, so the store may have missed it; it is not taken as absent.",
    cause: "evidence",
  });
});

test("no cash and equivalents is a missing input for net cash; total debt still computes", () => {
  const results = publish(aapl({ cash_and_equivalents: "missing_input" }));
  assert.deepEqual(gapOf(results.net_cash), ["missing", "missing_input"]);
  assert.equal(valueOf(results.total_debt), "80111000000");
});

test("no debt key at all is a missing input for both, never zero debt", () => {
  const results = publish(aapl({}, { cash_and_equivalents: "36305000000", marketable_securities_current: "20417000000" }));
  assert.deepEqual([gapOf(results.net_cash), gapOf(results.total_debt)], [["missing", "missing_input"], ["missing", "missing_input"]]);
});

test("short-term investments or current debt securities beside current marketable securities is conflicting evidence, not a sum", () => {
  for (const overlap of ["short_term_investments", "debt_securities_current"]) {
    const results = publish(aapl({ [overlap]: balance(overlap, "1000000000") }));
    assert.deepEqual(gapOf(results.net_cash), ["incompatible", "conflicting_evidence"], overlap);
    assert.equal(valueOf(results.total_debt), "80111000000", overlap);
  }
  // Without current marketable securities, the two are distinct lines and add.
  const distinct = publish(aapl({}, { cash_and_equivalents: "100", short_term_investments: "10", debt_securities_current: "5", long_term_debt_noncurrent: "50" }));
  assert.equal(valueOf(distinct.net_cash), "65");
});

const TENK_LINES: Record<string, Record<string, string>> = {
  KO: { cash_and_equivalents: "10270000000", other_short_term_investments: "3602000000", marketable_securities: "1934000000", commercial_paper: "1495000000", other_short_term_borrowings: "56000000", long_term_debt_and_lease_current: "1822000000", long_term_debt_and_lease_noncurrent: "42119000000" },
  HON: { cash_and_equivalents: "12487000000", short_term_investments: "443000000", short_term_borrowings: "5893000000", long_term_debt_and_lease_current: "1546000000", long_term_debt_and_lease_noncurrent: "27141000000" },
  PEP: { cash_and_equivalents: "9159000000", short_term_investments: "371000000", debt_current: "6861000000", long_term_debt_noncurrent: "42321000000" },
  CSCO: { cash_and_equivalents: "7218000000", short_term_investments: "8700000000", debt_current: "10161000000", long_term_debt_current: "3500000000", long_term_debt_noncurrent: "19372000000" },
  QCOM: { cash_and_equivalents: "4636000000", marketable_securities_current: "3045000000", debt_current: "2492000000", long_term_debt_current: "1993000000", long_term_debt_noncurrent: "12620000000" },
};

test("the standard concepts KO, HON and PEP tag instead of the parts count as debt and securities (#809)", () => {
  const figures = (ticker: string) => {
    const results = publish(aapl({}, TENK_LINES[ticker]));
    return [valueOf(results.net_cash), valueOf(results.total_debt)];
  };
  assert.deepEqual(figures("KO"), ["-29686000000", "45492000000"]);
  assert.deepEqual(figures("HON"), ["-21650000000", "34580000000"]);
  assert.deepEqual(figures("PEP"), ["-39652000000", "49182000000"]);
});

test("a part reported beside the total that includes it is counted once, in the total (#809)", () => {
  const csco = publish(aapl({}, TENK_LINES.CSCO));
  assert.deepEqual([valueOf(csco.net_cash), valueOf(csco.total_debt)], ["-13615000000", "29533000000"]);
  const qcom = publish(aapl({}, TENK_LINES.QCOM));
  assert.deepEqual([valueOf(qcom.net_cash), valueOf(qcom.total_debt)], ["-7431000000", "15112000000"]);
  const nested = publish(aapl({}, { cash_and_equivalents: "100", debt_current: "50", long_term_debt_and_lease_current: "30", long_term_debt_current: "20", long_term_debt_and_lease_noncurrent: "70", long_term_debt_noncurrent: "60" }));
  assert.equal(valueOf(nested.total_debt), "120");
  const securities = publish(aapl({}, { cash_and_equivalents: "100", marketable_securities: "40", marketable_securities_current: "25", marketable_securities_noncurrent: "15", long_term_debt_noncurrent: "10" }));
  assert.equal(valueOf(securities.net_cash), "130");
  const investments = publish(aapl({}, { cash_and_equivalents: "100", short_term_investments: "50", other_short_term_investments: "30", long_term_debt_noncurrent: "10" }));
  assert.equal(valueOf(investments.net_cash), "140");
});

test("the parts reported inside a total count once, in the total, while together they are at most it; past it they are conflicting evidence (#809)", () => {
  const debt = (lines: Record<string, string>) => {
    const results = publish(aapl({}, { cash_and_equivalents: "100", ...lines }));
    return [results.net_cash, results.total_debt].map((result) => result?.payload.kind === "value" ? valueOf(result) : gapOf(result));
  };
  assert.deepEqual(debt({ debt_current: "70", long_term_debt_current: "40", short_term_borrowings: "30" }), ["30", "70"]);
  assert.deepEqual(debt({ debt_current: "70", long_term_debt_and_lease_current: "40", long_term_debt_current: "35", short_term_borrowings: "30" }), ["30", "70"]);
  const conflicting = ["incompatible", "conflicting_evidence"];
  assert.deepEqual(debt({ debt_current: "60", long_term_debt_current: "40", short_term_borrowings: "30" }), [conflicting, conflicting]);
  assert.deepEqual(debt({ debt_current: "60", long_term_debt_and_lease_current: "40", long_term_debt_current: "35", short_term_borrowings: "30" }), [conflicting, conflicting]);
});

test("a part larger than the total that would include it, or unclassified securities beside short-term investments, is conflicting evidence (#809)", () => {
  const larger = publish(aapl({}, { ...TENK_LINES.CSCO, long_term_debt_current: "11000000000" }));
  assert.deepEqual([gapOf(larger.net_cash), gapOf(larger.total_debt)], [["incompatible", "conflicting_evidence"], ["incompatible", "conflicting_evidence"]]);
  for (const overlap of ["short_term_investments", "debt_securities_current"]) {
    const results = publish(aapl({}, { ...TENK_LINES.KO, [overlap]: "100000000" }));
    assert.deepEqual(gapOf(results.net_cash), ["incompatible", "conflicting_evidence"], overlap);
    assert.equal(valueOf(results.total_debt), "45492000000", overlap);
  }
});

test("a component from another filing or another balance-sheet date is an incompatible period", () => {
  const otherFiling = publish(aapl({ commercial_paper: balance("commercial_paper", "1997000000", { source_id: "99999999-9999-4999-8999-999999999999" }) }));
  assert.deepEqual([gapOf(otherFiling.net_cash), gapOf(otherFiling.total_debt)], [["incompatible", "incompatible_period"], ["incompatible", "incompatible_period"]]);
  const otherDate = publish(aapl({ cash_and_equivalents: balance("cash_and_equivalents", "29943000000", { end: "2025-09-27" }) }));
  assert.deepEqual(gapOf(otherDate.net_cash), ["incompatible", "incompatible_period"]);
  assert.equal(valueOf(otherDate.total_debt), "80111000000");
});

test("a quarter's balance sheet is not a 10-K's: net cash v1 is a fiscal year-end figure", () => {
  const quarter = { end: "2026-06-27", fiscal_period: "Q3" as const };
  const inputs = Object.fromEntries(Object.entries(AAPL).map(([key, value]) => [key, balance(key, value, quarter)]));
  const results = publish(aapl(inputs));
  assert.deepEqual([gapOf(results.net_cash), gapOf(results.total_debt)], [["unsupported", "unsupported_period"], ["unsupported", "unsupported_period"]]);
});

test("components in another currency do not add, and a negative balance is not one", () => {
  const euro = publish(aapl({ commercial_paper: balance("commercial_paper", "1997000000", { unit: { kind: "currency", currency: "EUR" } }) }));
  assert.deepEqual(gapOf(euro.net_cash), ["incompatible", "incompatible_currency"]);
  const negative = publish(aapl({ long_term_debt_current: balance("long_term_debt_current", "-9906000000") }));
  assert.deepEqual([gapOf(negative.net_cash), gapOf(negative.total_debt)], [["incompatible", "incompatible_definition"], ["incompatible", "incompatible_definition"]]);
});

test("the answer labels net cash so a net debt reads as negative net cash", () => {
  const built = plan();
  const results = Object.values(publish(aapl({}, { cash_and_equivalents: "10000000000", long_term_debt_noncurrent: "30000000000" })))
    .map((result) => ({ ...result, result_id: `r_${result.output_id}` }));
  const content = presentFinancialUnit({ plan: built, run_id: "run", unit_id: "balance", results, subject_names: { a: "Apple Inc." }, periods: new Map(), concept_scopes: new Map() });
  assert.deepEqual(content.results.map((result) => [content.labels[result.measure_label_id]!.text, result.presented.kind === "value" && result.presented.full_text]), [
    ["Net cash (cash and securities less debt)", "USD -20000000000"],
    ["Total debt (long-term debt, commercial paper and short-term borrowings)", "USD 30000000000"],
  ]);
});

test("a plan wires every component to that company's balance of that key, for one fiscal year", () => {
  const issues = (edit: (operations: Node[]) => Node[]) => {
    const validated = balancePlan(edit);
    return validated.ok ? [] : validated.issues.map((issue) => issue.code);
  };
  const retarget = (key: string, change: Partial<Node>) => (operations: Node[]) => operations.map((node) => node.node_id === key ? { ...node, ...change } : node);
  assert.deepEqual(issues((operations) => operations), []);
  assert.deepEqual(issues(retarget("commercial_paper", { metric_key: "total_liabilities" })), ["invalid_balance_component", "invalid_balance_component"]);
  assert.deepEqual(issues(retarget("commercial_paper", { period: { kind: "fiscal_period", fiscal_year: 2025, fiscal_period: "FY" } })), ["invalid_balance_component", "invalid_balance_component"]);
  assert.deepEqual(issues(retarget("cash_and_equivalents", { period: { kind: "latest", period_type: "quarterly", offset: 0 } })), ["invalid_balance_component"]);
  const latestYear = (operations: Node[]) => operations.map((node) => node.operation === "reported_metric" ? { ...node, period: { kind: "latest", period_type: "annual", offset: 0 } } : node);
  assert.deepEqual(issues(latestYear), []);
});
