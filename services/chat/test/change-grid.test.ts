import assert from "node:assert/strict";
import test from "node:test";

import { addRationals, compareRationals } from "../../financial-core/src/rational.ts";
import type { ChangeGrid, GridColumn, LineKey } from "../src/change-grid.ts";
import { buildTurnDossier, rational, renderDossierMarkdown, type CompanyRead, type DerivedEntry, type FactRow } from "../src/dossier.ts";
import { AS_OF, LISTING, companyRead, quarter, year } from "./dossier-fixtures.ts";

const K = (thousands: number) => `${Math.round(thousands)}000`;
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };

// Twelve calendar quarters, newest first, revenue in thousands. The quarter a year before the latest is labelled Q1 FY2025
// and the one labelled Q2 FY2025 ends five quarters before it: a trap for a prior quarter found by label.
const ENDS = ["2026-06-30", "2026-03-31", "2025-12-31", "2025-09-30", "2025-06-30", "2025-03-31", "2024-12-31", "2024-09-30", "2024-06-30", "2024-03-31", "2023-12-31", "2023-09-30"];
const LABELS: ReadonlyArray<readonly [number, string]> = [[2026, "Q2"], [2026, "Q1"], [2025, "Q4"], [2025, "Q3"], [2025, "Q1"], [2025, "Q2"], [2024, "Q4"], [2024, "Q3"], [2024, "Q2"], [2024, "Q1"], [2023, "Q4"], [2023, "Q3"]];
const REVENUE = [130_000, 120_000, 110_000, 105_000, 100_000, 95_000, 90_000, 88_000, 80_000, 78_000, 76_000, 74_000];

// Every line a fixed share of revenue, except operating income, which doubles its margin in the latest quarter.
function quarterValues(at: number): Record<string, string> {
  const r = REVENUE[at]!;
  return { revenue: K(r), gross_profit: K(r / 2), operating_income: K(at === 0 ? (2 * r) / 5 : r / 5), net_income: K(r / 10), eps_diluted: (r / 100_000).toFixed(2), operating_cash_flow: K((3 * r) / 10), capex: K(r / 10) };
}

function quarters(edit: (at: number, values: Record<string, string>) => Record<string, string> | null = (_, values) => values, count = ENDS.length): FactRow[] {
  return ENDS.slice(0, count).flatMap((end, at) => {
    const values = edit(at, quarterValues(at));
    return values === null ? [] : quarter(end, LABELS[at]![0], LABELS[at]![1], values);
  });
}

// The year ending 2024-12-31 is labelled FY2023 and the one labelled FY2024 ends two years before the latest.
const YEARS = [
  ...year("2025-12-31", 2025, { revenue: K(400_000), gross_profit: K(200_000), operating_income: K(80_000), net_income: K(40_000), eps_diluted: "4.00", operating_cash_flow: K(120_000), capex: K(40_000) }),
  ...year("2024-12-31", 2023, { revenue: K(350_000), gross_profit: K(175_000), operating_income: K(70_000), net_income: K(35_000), eps_diluted: "3.50", operating_cash_flow: K(105_000), capex: K(35_000) }),
  ...year("2023-12-31", 2024, { revenue: K(300_000), gross_profit: K(150_000), operating_income: K(60_000), net_income: K(30_000), eps_diluted: "3.00", operating_cash_flow: K(90_000), capex: K(30_000) }),
];

function gridOf(facts: ReadonlyArray<FactRow>, overrides: Partial<CompanyRead> = { splits: SPLITS_NONE }) {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(facts, overrides)] });
  const section = dossier.companies[0]!.change_grid;
  assert.equal(section.status, "ok");
  const grid = section.data as ChangeGrid;
  const entry = (id: string) => dossier.entries.get(id) as DerivedEntry;
  // Each part of a cell: its exact value, or why it is not formed.
  const cell = (line: LineKey, column: GridColumn) => grid.rows.find((row) => row.line === line)!.cells[column].map((part) => (part.kind === "value" ? entry(part.id).numeric_value : part.text));
  const markdown = renderDossierMarkdown(dossier);
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.startsWith("### Change grid"));
  const end = lines.findIndex((line, at) => at > start && (line === "" || line.startsWith("#")));
  return { grid, entry, cell, section: lines.slice(start, end).join("\n"), markdown };
}

test("q/q and y/y in % and $ against the quarters found by end date, not by fiscal label", () => {
  const { grid, cell, entry } = gridOf([...quarters(), ...YEARS]);
  assert.deepEqual(grid.quarter, { label: "Q2 FY2026", end: "2026-06-30" });
  // 130 vs 120 the quarter before, and vs 100 the quarter ending 2025-06-30, labelled Q1 FY2025.
  assert.deepEqual(cell("revenue", "qoq"), ["8.3333333333", "10000000"]);
  assert.deepEqual(cell("revenue", "yoy"), ["30", "30000000"]);
  const yoy = grid.rows[0]!.cells.yoy.map((part) => entry((part as { id: string }).id));
  assert.deepEqual(yoy.map((found) => [found.label, found.period, found.value_text]), [
    ["Revenue y/y growth", "Q1 FY2025 to Q2 FY2026", "30.00%"],
    ["Revenue y/y change", "Q1 FY2025 to Q2 FY2026", "$30.00M"],
  ]);
  // A per-share change for EPS: 1.30 vs 1.00.
  assert.deepEqual(cell("eps_diluted", "yoy"), ["30", "0.3"]);
  assert.equal(yoy[0]!.operand_fact_ids.length, 2);
});

test("a two-year stack adds the two y/y growths, labelled as a stack and never compounded", () => {
  const { grid, cell, entry } = gridOf([...quarters(), ...YEARS]);
  // 30% (130 vs 100) + 25% (100 vs 80): compounded it would be 62.5%.
  assert.deepEqual(cell("revenue", "stack"), ["55"]);
  const stack = entry((grid.rows[0]!.cells.stack[0] as { id: string }).id);
  assert.equal(stack.label, "Revenue two-year stack (two y/y changes added, not compounded)");
  assert.equal(stack.period, "Q2 FY2024 to Q2 FY2026");
  // Fiscal years by end date: 400 vs 350 (labelled FY2023) vs 300 (labelled FY2024), 1/7 + 1/6 exactly.
  assert.deepEqual(cell("revenue", "fy_yoy"), ["14.2857142857"], "a fiscal year's change in $ is left to the fiscal-year table");
  const [fyYoy, fyStack] = [grid.rows[0]!.cells.fy_yoy[0], grid.rows[0]!.cells.fy_stack[0]].map((part) => entry((part as { id: string }).id));
  assert.equal(fyYoy!.period, "FY2023 to FY2025");
  assert.equal(fyStack!.period, "FY2024 to FY2025");
  assert.equal(compareRationals(rational(fyStack!.numeric_value)!, addRationals(rational("14.2857142857")!, rational("16.6666666667")!)!), 0);
});

test("every summed line's LTM is its TTM by the one rule, with its y/y against the TTM a year earlier", () => {
  // Q4 is not stored. TTM revenue to Q2 FY2026 is FY2025 plus Q1-Q2 FY2026 less the same quarters a year earlier:
  // 400 + 120 + 130 − 95 − 100. A year earlier, 350 (the year ending 2024-12-31) + 95 + 100 − 78 − 80.
  const { cell, grid, entry } = gridOf([...quarters((at, values) => (at === 2 ? null : values)), ...YEARS]);
  assert.deepEqual(cell("revenue", "ltm"), ["455000000"]);
  assert.deepEqual(cell("revenue", "ltm_yoy"), ["17.5710594315"], "an LTM's change in $ is left out");
  const revenue = entry((grid.rows[0]!.cells.ltm[0] as { id: string }).id);
  assert.deepEqual([revenue.label, revenue.period, revenue.operand_fact_ids.length], ["Revenue, LTM (TTM)", "LTM to Q2 FY2026", 5]);
  // Free cash flow's TTM is OCF's less capex's: 120 + 39 + 36 − 30 − 28.5 less 40 + 13 + 12 − 10 − 9.5.
  assert.deepEqual(cell("free_cash_flow", "ltm"), ["91000000"]);
  // A margin's LTM divides the TTMs: operating income 80 + 24 + 52 − 19 − 20 over revenue 455.
  assert.deepEqual(cell("operating_margin", "ltm"), ["25.7142857143"]);
  const margin = entry((grid.rows.find((row) => row.line === "operating_margin")!.cells.ltm[0] as { id: string }).id);
  assert.match(margin.formula, /^TTM operating income \/ TTM revenue, LTM to Q2 FY2026; a TTM is the fiscal year ending then/);
  // The TTM a year earlier needs the quarter ending 2024-06-30; the TTM now does not.
  const earlier = gridOf([...quarters((at, values) => (at === 8 ? null : values)), ...YEARS]);
  assert.deepEqual(earlier.cell("revenue", "ltm"), ["455000000"]);
  assert.deepEqual(earlier.cell("revenue", "ltm_yoy"), ["TTM revenue to 2025-06-30 cannot be formed: the fiscal year or quarters it sums are not all on file"]);
  const now = gridOf([...quarters((at, values) => (at === 5 ? null : values)), ...YEARS]);
  assert.deepEqual(now.cell("revenue", "ltm"), ["TTM revenue to 2026-06-30 cannot be formed: the fiscal year or quarters it sums are not all on file"]);
  assert.deepEqual(now.cell("gross_margin", "ltm"), ["TTM gross profit to 2026-06-30 cannot be formed: the fiscal year or quarters it sums are not all on file"]);
  assert.deepEqual(now.cell("revenue", "yoy"), ["30", "30000000"], "y/y does not need the missing quarter");
});

test("an LTM to a fiscal year's end is that year, and a year-earlier Q4 on file only as its year still forms", () => {
  // The latest quarter is Q4 FY2025, ending with FY2025; Q4 a year earlier is on file only as the year ending 2024-12-31.
  const { cell, grid } = gridOf([...quarters((at, values) => (at < 2 || at === 6 ? null : values)), ...YEARS]);
  assert.deepEqual(grid.quarter, { label: "Q4 FY2025", end: "2025-12-31" });
  assert.deepEqual(cell("revenue", "ltm"), ["400000000"]);
  // 400 against 350.
  assert.deepEqual(cell("revenue", "ltm_yoy"), ["14.2857142857"]);
  assert.deepEqual(cell("revenue", "yoy"), ["no quarter ending 4 quarters before Q4 FY2025 is on file"]);
});

test("LTM diluted EPS is the dossier's one TTM figure, not four quarterly EPS summed", () => {
  // Q4 EPS is never stored. TTM to Q2 FY2026 is FY2025 plus Q1-Q2 FY2026 less the same quarters a year earlier:
  // 4.00 + 1.30 + 1.20 − 1.00 − 0.95. A year earlier, 3.50 (the year ending 2024-12-31) + 1.00 + 0.95 − 0.80 − 0.78.
  const { cell, grid, entry } = gridOf([...quarters((at, { eps_diluted, ...values }) => (at === 2 ? values : { ...values, eps_diluted: eps_diluted! })), ...YEARS]);
  assert.deepEqual(cell("eps_diluted", "ltm"), ["4.55"]);
  assert.deepEqual(cell("eps_diluted", "ltm_yoy"), ["17.5710594315"]);
  const ltm = entry((grid.rows.find((row) => row.line === "eps_diluted")!.cells.ltm[0] as { id: string }).id);
  assert.equal(ltm.operand_fact_ids.length, 5);
  assert.match(ltm.formula, /a TTM is the fiscal year ending then, or the prior fiscal year plus the year's quarters to date less the same quarters a year earlier/);
});

test("a margin changes in basis points, an exact percentage-point value shown in bps", () => {
  const { cell, grid, entry } = gridOf([...quarters((at, values) => (at === 1 ? { ...values, gross_profit: K(54_000) } : values)), ...YEARS]);
  // 50% against 45%.
  assert.deepEqual(cell("gross_margin", "qoq"), ["5"]);
  const change = entry((grid.rows.find((row) => row.line === "gross_margin")!.cells.qoq[0] as { id: string }).id);
  assert.deepEqual([change.unit, change.value_text, change.label], ["percentage_points", "500 bps", "Gross margin q/q change"]);
  assert.deepEqual(cell("gross_margin", "yoy"), ["0"]);
});

test("free cash flow is OCF less capex in each period, and a part not on file names itself", () => {
  const { cell } = gridOf([...quarters(), ...YEARS]);
  // 0.2 × (130 − 120).
  assert.deepEqual(cell("free_cash_flow", "qoq"), ["8.3333333333", "2000000"]);
  const missing = gridOf([...quarters((at, { capex, ...values }) => (at === 1 ? values : { ...values, capex: capex! })), ...YEARS]);
  assert.deepEqual(missing.cell("free_cash_flow", "qoq"), ["Q1 FY2026 capex is not on file"]);
  assert.deepEqual(missing.cell("free_cash_flow", "ltm"), ["TTM capex to 2026-06-30 cannot be formed: the fiscal year or quarters it sums are not all on file"]);
  assert.deepEqual(missing.cell("operating_cash_flow", "qoq"), ["8.3333333333", "3000000"]);
});

test("a percent change over a base at or below zero is not formed, and the change in $ still is", () => {
  const { cell } = gridOf([...quarters((at, values) => (at === 1 ? { ...values, net_income: K(-5_000) } : values)), ...YEARS]);
  assert.deepEqual(cell("net_income", "qoq"), ["Q1 FY2026 net income is zero or negative, so there is no percent change", "18000000"]);
});

test("EPS is put on the cutoff's split basis, and declines when the split history is unverified", () => {
  // A 2-for-1 split after the year-earlier quarter was filed: 2.00 then is 1.00 now.
  const split = { ...SPLITS_NONE, splits: [{ execution_date: "2025-09-15", split_from: "1", split_to: "2", provider_ref: null }] };
  const rows = quarters((at, values) => (at === 4 ? { ...values, eps_diluted: "2.00" } : values))
    .map((row) => ({ ...row, reported_at: `${row.period_end! < "2025-09-15" ? "2025-08-01" : "2026-08-01"}T00:00:00.000Z` }));
  assert.deepEqual(gridOf([...rows, ...YEARS], { splits: split }).cell("eps_diluted", "yoy"), ["30", "0.3"]);
  const unverified = gridOf([...quarters(), ...YEARS], { splits: null });
  const why = "the split history is not verified through the cutoff, so diluted EPS cannot be put on one share basis";
  for (const column of ["qoq", "yoy", "stack", "ltm", "ltm_yoy", "fy_yoy", "fy_stack"] as const) assert.deepEqual(unverified.cell("eps_diluted", column), [why]);
  assert.deepEqual(unverified.cell("revenue", "yoy"), ["30", "30000000"]);
});

test("figures in different currencies or filed under different scopes are not compared", () => {
  const euro = gridOf([...quarters().map((row) => (row.metric_key === "revenue" && row.period_end === "2025-06-30" ? { ...row, currency: "EUR" } : row)), ...YEARS]);
  assert.deepEqual(euro.cell("revenue", "yoy"), ["Q1 FY2025 and Q2 FY2026 revenue are not in one currency"]);
  assert.deepEqual(euro.cell("gross_margin", "yoy"), ["Q1 FY2025 gross margin figures are not in one currency"]);
  assert.deepEqual(euro.cell("revenue", "ltm"), ["TTM revenue to 2026-06-30 is not all in USD"]);
  const cash = gridOf([...quarters().map((row) => (row.metric_key === "operating_cash_flow" && row.period_end === "2026-06-30" ? { ...row, concept_scopes: ["continuing_operations_ocf" as const] } : row)), ...YEARS]);
  assert.deepEqual(cash.cell("operating_cash_flow", "ltm"), ["TTM operating cash flow to 2026-06-30 mixes figures filed under different scopes (continuing operations and total)"]);
  const scoped = gridOf([...quarters().map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2026-06-30" ? { ...row, concept_scopes: ["continuing_operations_eps" as const] } : row)), ...YEARS]);
  assert.deepEqual(scoped.cell("eps_diluted", "qoq"), ["Q1 FY2026 and Q2 FY2026 diluted EPS are filed under different scopes (such as continuing operations and total)"]);
  assert.equal(scoped.grid.rows.find((row) => row.line === "eps_diluted")!.name, "EPS (diluted, continuing operations, excludes discontinued operations)");
});

test("a quarter's change far outside the line's own earlier changes is a possible one-off, with its fences", () => {
  const { grid, entry, section } = gridOf([...quarters(), ...YEARS]);
  const present = grid.one_offs.filter((check) => check.status === "present").map((check) => `${check.line} ${check.change}`);
  assert.deepEqual(present, ["operating_income qoq", "operating_income yoy", "operating_margin qoq", "operating_margin yoy"]);
  // Operating income y/y is 160%; its seven earlier y/y growths have quartiles 14/74 (18.92%) and 25%, so the fences
  // are 18.92% − 3 × 6.08 and 25% + 3 × 6.08.
  const check = grid.one_offs.find((found) => found.line === "operating_income" && found.change === "yoy")!;
  assert.equal(check.status, "present");
  if (check.status !== "present") return;
  assert.deepEqual([check.id, check.low, check.high].map((id) => entry(id).numeric_value), ["160", "0.6756756757", "43.2432432432"]);
  assert.equal(entry(check.low).operand_fact_ids.length, 11, "operating income in the eleven quarters the earlier changes span");
  assert.equal(grid.one_offs.find((found) => found.line === "revenue" && found.change === "yoy")!.status, "absent");
  assert.match(section, /- Possible one-offs \(.*cause not known\): Operating income Q\/Q 116\.67% \[D\d+\], outside -?\d+\.\d+% \[D\d+\] to \d+\.\d+% \[D\d+\]; Operating income Y\/Y 160\.00% \[D\d+\], outside 0\.68% \[D\d+\] to 43\.24% \[D\d+\];/);
});

test("the one-off test needs six earlier changes, and says how many it had", () => {
  const { grid, section } = gridOf([...quarters(undefined, 9), ...YEARS]);
  const revenue = grid.one_offs.filter((check) => check.line === "revenue");
  assert.deepEqual(revenue.map((check) => check.status), ["absent", "declined"]);
  assert.equal((revenue[1] as { text: string }).text, "4 earlier y/y changes are on file; the one-off test needs 6");
  assert.match(section, /Not checked: Revenue Y\/Y \((\w)\),.*\(\1\) 4 earlier y\/y changes are on file; the one-off test needs 6/s);
});

test("the grid renders one row a line, each value not formed marked with its reason once", () => {
  const { section } = gridOf([...quarters((at, values) => (at === 2 ? null : values)), ...YEARS], { splits: null });
  const lines = section.split("\n");
  assert.equal(lines[0], "### Change grid: Q/Q, Y/Y and 2-yr stack for Q2 FY2026 (ended 2026-06-30), LTM to it, and FY2025 (earlier periods found by end date; growth, then for Q/Q and Y/Y the change in $ or per share for EPS; margins change in bps; a 2-yr stack adds two Y/Y changes and is not compounded growth)");
  assert.equal(lines[1], "| Line | Q/Q | Y/Y | 2-yr stack | LTM | LTM Y/Y | FY Y/Y | FY 2-yr stack |");
  assert.match(lines[3]!, /^\| Revenue \| 8\.33% \[D\d+\], \$10\.00M \[D\d+\] \| 30\.00% \[D\d+\], \$30\.00M \[D\d+\] \| 55\.00% \[D\d+\] \| \$455\.00M \[D\d+\] \| 17\.57% \[D\d+\] \| 14\.29% \[D\d+\] \| 30\.95% \[D\d+\] \|$/, "the LTM does not need the missing Q4");
  assert.equal(lines[7], "| Diluted EPS | not formed (a) | not formed (a) | not formed (a) | not formed (a) | not formed (a) | not formed (a) | not formed (a) |");
  assert.equal(lines.at(-1), "- Not formed or not checked: (a) the split history is not verified through the cutoff, so diluted EPS cannot be put on one share basis.");
  assert.equal(lines.length, 3 + 10 + 2);
});

test("the grid reads the same whatever order the rows arrive in", () => {
  const rows = [...quarters(), ...YEARS];
  assert.equal(gridOf([...rows].reverse()).markdown, gridOf(rows).markdown);
  assert.equal(gridOf([...rows.slice(40), ...rows.slice(0, 40)]).markdown, gridOf(rows).markdown);
});

test("with no fiscal quarter the quarter columns say so, and with nothing on file there is no grid", () => {
  const { cell, section } = gridOf(YEARS);
  assert.deepEqual(cell("revenue", "qoq"), ["no fiscal quarter is on file"]);
  assert.deepEqual(cell("revenue", "fy_yoy"), ["14.2857142857"], "a fiscal year's change in $ is left to the fiscal-year table");
  assert.match(section, /^### Change grid: Q\/Q, Y\/Y and 2-yr stack for the latest quarter \(none on file\), LTM to it, and FY2025/);
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([])] });
  assert.equal(dossier.companies[0]!.change_grid.status, "not_on_file");
  assert.match(renderDossierMarkdown(dossier), /Not on file: .*change grid/);
});
