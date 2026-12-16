// The change grid (#928), Blotnick's modeling step 4: before forming a view, read each line's changes. For the latest
// quarter, q/q and y/y and the two-year stack; the LTM (each figure the dossier's one TTM rule, a margin dividing two
// of them) with its y/y; and the latest fiscal year's y/y and stack. Every prior period is found by end date, never by
// fiscal label, and the arithmetic is exact. A flow line changes in %, and a quarter's change also in $ (per share for
// EPS, on the cutoff's split basis); a margin changes in basis points. A two-year stack adds two y/y changes and is never
// compounded growth. A quarter's q/q or y/y far outside the line's own earlier changes is flagged as a possible one-off,
// never given a cause. Each value not formed says why.

import { figureLabel } from "../../financial-core/src/definitions.ts";
import { endsQuartersApart, endsStepsApart } from "../../financial-core/src/periods.ts";
import {
  addRationals,
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalSign,
  roundRational,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import { fixed } from "../../financial-core/src/value-text.ts";
import { rational, type Book, type Company, type DossierUnit, type FactRow, type Period, type SectionStatus, type SplitBasis } from "./dossier.ts";
import { FLOW_NAMES, ttmAt, ttmTables, TTM_RULE, TTM_SUM, type Declined as TtmDecline, type Flow, type TtmTables } from "./price-move.ts";

type IsoDate = string;
type DeclineCode = "missing_input" | "incompatible_currency" | "incompatible_definition" | "nonpositive_denominator" | "split_history_unverified" | "incompatible_basis" | "short_history" | TtmDecline["reason_code"];
export type GridDecline = Readonly<{ kind: "declined"; reason_code: DeclineCode; text: string }>;
// A cell holds a quarter's growth % then its change in $, else one value: a growth %, a margin change, a stack, an LTM.
export type GridCell = ReadonlyArray<Readonly<{ kind: "value"; id: string }> | GridDecline>;
export type GridColumn = "qoq" | "yoy" | "stack" | "ltm" | "ltm_yoy" | "fy_yoy" | "fy_stack";
export type GridRow = Readonly<{ line: LineKey; name: string; cells: Readonly<Record<GridColumn, GridCell>> }>;
// A quarter's q/q or y/y read against the line's own earlier changes of that kind: outside the fences, inside, or not checked.
export type OneOffCheck = Readonly<{ line: LineKey; change: "qoq" | "yoy" } & (
  | { status: "present"; id: string; low: string; high: string }
  | { status: "absent" }
  | { status: "declined"; reason_code: DeclineCode; text: string }
)>;
export type ChangeGrid = Readonly<{
  quarter: Readonly<{ label: string; end: IsoDate }> | null;
  year: Readonly<{ label: string; end: IsoDate }> | null;
  rows: ReadonlyArray<GridRow>;
  one_offs: ReadonlyArray<OneOffCheck>;
}>;

// A line sums its parts in each period; a margin is that sum over revenue.
type Line = Readonly<{ key: LineKey; name: string; kind: "currency" | "per_share" | "margin"; parts: ReadonlyArray<readonly [metric: Flow, sign: 1 | -1]> }>;
const LINES = [
  { key: "revenue", name: "Revenue", kind: "currency", parts: [["revenue", 1]] },
  { key: "gross_profit", name: "Gross profit", kind: "currency", parts: [["gross_profit", 1]] },
  { key: "operating_income", name: "Operating income", kind: "currency", parts: [["operating_income", 1]] },
  { key: "net_income", name: "Net income", kind: "currency", parts: [["net_income", 1]] },
  { key: "eps_diluted", name: "Diluted EPS", kind: "per_share", parts: [["eps_diluted", 1]] },
  { key: "operating_cash_flow", name: "Operating cash flow", kind: "currency", parts: [["operating_cash_flow", 1]] },
  // Capex is a nonnegative outflow (definitions.ts), so free cash flow is OCF less it, as the period tables show it.
  { key: "free_cash_flow", name: "Free cash flow", kind: "currency", parts: [["operating_cash_flow", 1], ["capex", -1]] },
  { key: "gross_margin", name: "Gross margin", kind: "margin", parts: [["gross_profit", 1]] },
  { key: "operating_margin", name: "Operating margin", kind: "margin", parts: [["operating_income", 1]] },
  { key: "net_margin", name: "Net margin", kind: "margin", parts: [["net_income", 1]] },
] as const satisfies ReadonlyArray<Line>;
export type LineKey = "revenue" | "gross_profit" | "operating_income" | "net_income" | "eps_diluted" | "operating_cash_flow" | "free_cash_flow" | "gross_margin" | "operating_margin" | "net_margin";

// ponytail: Tukey's far-out fences (k = 3, quartiles by nearest rank) over at least 6 earlier changes, fixed from #928
// and never tuned to a result. Seasonal lines get wide fences from their own swings; a seasonal model if that misleads.
const FENCE_IQRS = rational("3")!;
const MIN_HISTORY = 6;

const ZERO = rational("0")!;
const HUNDRED = rational("100")!;
const add = (a: ExactRational, b: ExactRational) => addRationals(a, b)!;
const sub = (a: ExactRational, b: ExactRational) => subtractRationals(a, b)!;
const declined = (reason_code: DeclineCode, text: string): GridDecline => ({ kind: "declined", reason_code, text });
const isDeclined = (value: object): value is GridDecline => "kind" in value && value.kind === "declined";
// "Diluted EPS" reads "diluted EPS" mid-sentence.
const lower = (name: string) => (/^[A-Z][a-z]/u.test(name) ? `${name[0]!.toLowerCase()}${name.slice(1)}` : name);
const currencyOf = (row: FactRow) => (row.currency ?? "").trim().toUpperCase();

// One quarter, one fiscal year, or a TTM: what a figure is labelled and dated.
type Span = Readonly<{ label: string; end: IsoDate }>;
// One metric over a span: its value (diluted EPS on the cutoff's split basis) and the facts it read.
type Sum = Readonly<{ value: ExactRational; rows: ReadonlyArray<FactRow> }>;
// A line over a span: its value (a margin in percent), the facts it read, their one currency and their scopes.
type Figure = Readonly<{ line: Line; span: Span; value: ExactRational; rows: ReadonlyArray<FactRow>; currency: string; scope: string }>;

// A line from each of its metrics over one span: the parts added (free cash flow is OCF less capex), a margin over revenue.
function lineFigure(line: Line, span: Span, sumOf: (metric: Flow) => Sum | GridDecline): Figure | GridDecline {
  const sums = new Map<Flow, Sum>();
  for (const metric of [...line.parts.map(([metric]) => metric), ...(line.kind === "margin" ? ["revenue" as const] : [])]) {
    const sum = sumOf(metric);
    if (isDeclined(sum)) return sum;
    sums.set(metric, sum);
  }
  const rows = [...sums.values()].flatMap((sum) => sum.rows);
  const currencies = new Set(rows.map(currencyOf));
  if (currencies.size > 1) return declined("incompatible_currency", `${span.label} ${lower(line.name)} figures are not in one currency`);
  const total = line.parts.reduce((sum, [metric, sign]) => (sign === 1 ? add : sub)(sum, sums.get(metric)!.value), ZERO);
  let value = total;
  if (line.kind === "margin") {
    const revenue = sums.get("revenue")!.value;
    if (rationalSign(revenue) <= 0) return declined("nonpositive_denominator", `${span.label} revenue is zero or negative, so there is no margin`);
    value = multiplyRationals(divideRationals(total, revenue)!, HUNDRED)!;
  }
  return { line, span, value, rows, currency: [...currencies][0]!, scope: [...new Set(rows.flatMap((row) => row.concept_scopes ?? []))].sort((a, b) => a.localeCompare(b)).join(",") };
}

// A line in one fiscal quarter or year, from the one fact each metric has there.
function figureOf(line: Line, period: Period | GridDecline, basis: SplitBasis): Figure | GridDecline {
  if (isDeclined(period)) return period;
  return lineFigure(line, period, (metric) => {
    const row = period.facts.get(metric);
    if (row === undefined) return declined("missing_input", `${period.label} ${FLOW_NAMES[metric]} is not on file`);
    if (line.kind !== "per_share") return { value: rational(row.value)!, rows: [row] };
    const restated = basis.restateFact(row, "per_share");
    if (restated.status === "split_history_unverified") return declined("split_history_unverified", "the split history is not verified through the cutoff, so diluted EPS cannot be put on one share basis");
    if (restated.status !== "ok") return declined("incompatible_basis", `${period.label} diluted EPS has no verifiable as-filed split basis`);
    return { value: restated.value, rows: [row] };
  });
}

// The newer figure less the older, and its growth over the older (for a flow line, whose base must be positive).
type Change = Readonly<{ newer: Figure; older: Figure; diff: ExactRational; growth: ExactRational | GridDecline }>;

function changeOf(newer: Figure | GridDecline, older: Figure | GridDecline): Change | GridDecline {
  if (isDeclined(newer)) return newer;
  if (isDeclined(older)) return older;
  const name = lower(newer.line.name);
  if (newer.currency !== older.currency) return declined("incompatible_currency", `${older.span.label} and ${newer.span.label} ${name} are not in one currency`);
  if (newer.scope !== older.scope) return declined("incompatible_definition", `${older.span.label} and ${newer.span.label} ${name} are filed under different scopes (such as continuing operations and total)`);
  const diff = sub(newer.value, older.value);
  const growth = rationalSign(older.value) > 0
    ? multiplyRationals(divideRationals(diff, older.value)!, HUNDRED)!
    : declined("nonpositive_denominator", `${older.span.label} ${name} is zero or negative, so there is no percent change`);
  return { newer, older, diff, growth };
}

// What a margin's change is read in (percentage points), else the flow's growth: the figure a stack adds and a one-off test reads.
const headline = (change: Change) => (change.newer.line.kind === "margin" ? change.diff : change.growth);

/** The grid from a company's fiscal quarters and years on file, newest first, one per end date, and its fact rows for each TTM; EPS on the cutoff's split basis. */
export function changeGrid(quarters: ReadonlyArray<Period>, years: ReadonlyArray<Period>, facts: ReadonlyArray<FactRow>, company: Company, book: Book, basis: SplitBasis): SectionStatus<ChangeGrid> {
  const q0 = quarters[0];
  const fy0 = years[0];
  if (q0 === undefined && fy0 === undefined) return { status: "not_on_file" };
  const quarter = (steps: number): Period | GridDecline => {
    if (q0 === undefined) return declined("missing_input", "no fiscal quarter is on file");
    const found = steps === 0 ? q0 : quarters.find((candidate) => endsQuartersApart(q0.end, candidate.end, steps));
    return found ?? declined("missing_input", `no quarter ending ${steps} quarters before ${q0.label} is on file`);
  };
  const year = (steps: number): Period | GridDecline => {
    if (fy0 === undefined) return declined("missing_input", "no fiscal year is on file");
    const found = steps === 0 ? fy0 : years.find((candidate) => endsStepsApart(fy0.end, candidate.end, 12 * steps));
    return found ?? declined("missing_input", `no fiscal year ending ${steps === 1 ? "a year" : `${steps} years`} before ${fy0.label} is on file`);
  };
  const spans = { q0: quarter(0), q1: quarter(1), q4: quarter(4), q8: quarter(8), fy0: year(0), fy1: year(1), fy2: year(2) };
  // A line's LTM: each metric's TTM by the dossier's one rule, to the quarter `steps` before the latest, else to the fiscal
  // year ending then (a Q4 is often on file only as its year).
  const tables = Object.fromEntries(Object.keys(FLOW_NAMES).map((metric) => [metric, ttmTables(facts, metric as Flow)])) as Record<Flow, TtmTables>;
  const ltm = (line: Line, steps: number): Figure | GridDecline => {
    const at = quarter(steps);
    const end = isDeclined(at) ? years.find((candidate) => q0 !== undefined && endsQuartersApart(q0.end, candidate.end, steps)) ?? at : at;
    if (isDeclined(end)) return end;
    return lineFigure(line, { label: `LTM to ${end.label}`, end: end.end }, (metric) => {
      const found = ttmAt(tables[metric], end.end, basis, null);
      return found.kind === "declined" ? declined(found.reason_code, lower(found.text).replace(/\.$/u, "")) : found;
    });
  };

  const entry = (figures: ReadonlyArray<Figure>, label: string, value: ExactRational, unit: DossierUnit, formula: string) => {
    const [newest] = figures;
    const oldest = figures.at(-1)!;
    const operands = [...new Map(figures.flatMap((figure) => figure.rows).map((row) => [row.fact_id, row])).values()];
    return book.derived({
      company, label, period: figures.length === 1 ? newest!.span.label : `${oldest.span.label} to ${newest!.span.label}`, period_end: newest!.span.end,
      value, unit, ...(unit === "currency" || unit === "per_share" ? { currency: newest!.currency } : {}),
      // A margin change is percentage points, shown in basis points, as a writer may cite it either way.
      ...(unit === "percentage_points" ? { value_text: `${fixed(roundRational(multiplyRationals(value, HUNDRED)!, 0), 0)} bps` } : {}),
      formula, primary: null, operands,
    });
  };
  const nameOf = (line: Line, figure: Figure) => (figure.scope === "" ? line.name : figureLabel(line.key, figure.scope.split(",")) ?? line.name);
  const what = (line: Line) => (line.kind === "margin" ? `${lower(line.name)} (${line.parts[0]![0].replaceAll("_", " ")} / revenue)` : lower(line.name));

  // A change as the grid shows it: a margin in basis points; a flow as growth %, then for a quarter the change in $ (per
  // share for EPS). An LTM's or fiscal year's change in $ is left out to keep the prompt short; the fiscal-year table shows each year.
  const shown = (line: Line, change: Change | GridDecline, kind: string, how: string, dollars: boolean): GridCell => {
    if (isDeclined(change)) return [change];
    const name = nameOf(line, change.newer);
    const base = `${what(line)} ${change.newer.span.label} − the same ${change.older.span.label}`;
    const diff = () => ({ kind: "value" as const, id: entry([change.newer, change.older], `${name} ${kind} change`, change.diff, line.kind === "margin" ? "percentage_points" : line.kind, `${base}${how}`) });
    if (line.kind === "margin") return [diff()];
    const growth = isDeclined(change.growth)
      ? change.growth
      : { kind: "value" as const, id: entry([change.newer, change.older], `${name} ${kind} growth`, change.growth, "percent", `(${base}) / the same ${change.older.span.label}${how}`) };
    return dollars ? [growth, diff()] : [growth];
  };
  const ltmShown = (line: Line, ltm: Figure | GridDecline): GridCell => {
    if (isDeclined(ltm)) return [ltm];
    const formula = line.kind === "margin"
      ? `TTM ${FLOW_NAMES[line.parts[0]![0]]} / TTM revenue, ${ltm.span.label}; ${TTM_SUM}`
      : `${what(line)} ${ltm.span.label}; ${line.kind === "per_share" ? TTM_RULE : TTM_SUM}`;
    return [{ kind: "value", id: entry([ltm], `${nameOf(line, ltm)}, LTM (TTM${line.kind === "margin" ? " sums divided" : ""})`, ltm.value, line.kind === "margin" ? "percent" : line.kind, formula) }];
  };
  const stacked = (line: Line, now: Change | GridDecline, before: Change | GridDecline): GridCell => {
    if (isDeclined(now)) return [now];
    if (isDeclined(before)) return [before];
    const [a, b] = [headline(now), headline(before)];
    if (isDeclined(a)) return [a];
    if (isDeclined(b)) return [b];
    const unit = line.kind === "margin" ? "percentage_points" : "percent";
    const measure = line.kind === "margin" ? "y/y change" : "y/y growth";
    return [{ kind: "value", id: entry([now.newer, now.older, before.older], `${nameOf(line, now.newer)} two-year stack (two y/y changes added, not compounded)`, add(a, b), unit,
      `${measure} to ${now.newer.span.label} + ${measure} to ${before.newer.span.label}, each against the period ending a year earlier`) }];
  };

  const rows: GridRow[] = [];
  const oneOffs: OneOffCheck[] = [];
  for (const line of LINES) {
    const figure = (period: Period | GridDecline) => figureOf(line, period, basis);
    const [fq0, fq4, ffy0, ffy1] = [spans.q0, spans.q4, spans.fy0, spans.fy1].map(figure);
    const [fltm0, fltm4] = [ltm(line, 0), ltm(line, 4)];
    const qoq = changeOf(fq0!, figure(spans.q1));
    const yoy = changeOf(fq0!, fq4!);
    const fyYoy = changeOf(ffy0!, ffy1!);
    const byEnd = ", the earlier period found by end date";
    const cells: Record<GridColumn, GridCell> = {
      qoq: shown(line, qoq, "q/q", byEnd, true),
      yoy: shown(line, yoy, "y/y", byEnd, true),
      stack: stacked(line, yoy, changeOf(fq4!, figure(spans.q8))),
      ltm: ltmShown(line, fltm0),
      ltm_yoy: shown(line, changeOf(fltm0, fltm4), "LTM y/y", byEnd, false),
      fy_yoy: shown(line, fyYoy, "y/y", byEnd, false),
      fy_stack: stacked(line, fyYoy, changeOf(ffy1!, figure(spans.fy2))),
    };
    const scoped = [fq0, fltm0, ffy0].find((found): found is Figure => found !== undefined && !isDeclined(found) && found.scope !== "");
    rows.push({ line: line.key, name: scoped ? nameOf(line, scoped) : line.name, cells });
    oneOffs.push(oneOff(line, "qoq", qoq, cells.qoq, 1), oneOff(line, "yoy", yoy, cells.yoy, 4));
  }

  // Tests the quarter's change against the line's changes of the same kind ending at each earlier quarter on file.
  function oneOff(line: Line, kind: "qoq" | "yoy", latest: Change | GridDecline, cell: GridCell, steps: number): OneOffCheck {
    const head = { line: line.key, change: kind } as const;
    const not = (why: GridDecline): OneOffCheck => ({ ...head, status: "declined", reason_code: why.reason_code, text: why.text });
    if (isDeclined(latest)) return not(latest);
    const value = headline(latest);
    if (isDeclined(value)) return not(value);
    const history = quarters.slice(1).flatMap((newer) => {
      const older = quarters.find((candidate) => endsQuartersApart(newer.end, candidate.end, steps));
      if (older === undefined) return [];
      const change = changeOf(figureOf(line, newer, basis), figureOf(line, older, basis));
      const measure = isDeclined(change) ? change : headline(change);
      return isDeclined(change) || isDeclined(measure) || change.newer.scope !== latest.newer.scope ? [] : [{ change, measure }];
    });
    const label = kind === "qoq" ? "q/q" : "y/y";
    if (history.length < MIN_HISTORY) return not(declined("short_history", `${history.length} earlier ${label} ${history.length === 1 ? "change is" : "changes are"} on file; the one-off test needs ${MIN_HISTORY}`));
    const sorted = history.map((point) => point.measure).sort(compareRationals);
    const n = sorted.length;
    // Nearest rank: the ⌈n/4⌉-th and ⌈3n/4⌉-th lowest, in integers.
    const [q1, q3] = [sorted[Math.floor((n + 3) / 4) - 1]!, sorted[Math.floor((3 * n + 3) / 4) - 1]!];
    const reach = multiplyRationals(sub(q3, q1), FENCE_IQRS)!;
    const [low, high] = [sub(q1, reach), add(q3, reach)];
    if (compareRationals(value, low) >= 0 && compareRationals(value, high) <= 0) return { ...head, status: "absent" };
    const figures = history.flatMap((point) => [point.change.newer, point.change.older]).sort((a, b) => b.span.end.localeCompare(a.span.end));
    const fence = (side: string, at: ExactRational, rule: string) => entry(figures, `${nameOf(line, latest.newer)} ${label} ${line.kind === "margin" ? "change" : "growth"}, ${side} far-out fence of ${n} earlier quarters`,
      at, line.kind === "margin" ? "percentage_points" : "percent", `${rule} of the ${n} earlier ${label} changes on file, quartiles by nearest rank`);
    return { ...head, status: "present", id: (cell[0] as { id: string }).id, low: fence("low", low, "first quartile − 3 × interquartile range"), high: fence("high", high, "third quartile + 3 × interquartile range") };
  }

  return {
    status: "ok",
    data: { quarter: q0 ? { label: q0.label, end: q0.end } : null, year: fy0 ? { label: fy0.label, end: fy0.end } : null, rows, one_offs: oneOffs },
  };
}

const CHANGE_NAMES = { qoq: "Q/Q", yoy: "Y/Y" } as const;
const HEADERS: ReadonlyArray<readonly [GridColumn, string]> = [
  ["qoq", "Q/Q"], ["yoy", "Y/Y"], ["stack", "2-yr stack"], ["ltm", "LTM"], ["ltm_yoy", "LTM Y/Y"], ["fy_yoy", "FY Y/Y"], ["fy_stack", "FY 2-yr stack"],
];
/** The grid as the writer reads it: one row per line, each value tagged, each value not formed marked with its reason below. */
export function changeGridMarkdown(grid: ChangeGrid, tagged: (id: string) => string | null): string[] {
  const reasons: string[] = [];
  const mark = (text: string) => {
    const at = reasons.includes(text) ? reasons.indexOf(text) : reasons.push(text) - 1;
    return `(${at < 26 ? String.fromCharCode(97 + at) : `r${at + 1}`})`;
  };
  const quarter = grid.quarter ? `${grid.quarter.label} (ended ${grid.quarter.end})` : "the latest quarter (none on file)";
  const out = [
    `### Change grid: Q/Q, Y/Y and 2-yr stack for ${quarter}, LTM to it, and ${grid.year?.label ?? "the latest fiscal year (none on file)"} `
      + "(earlier periods found by end date; growth, then for Q/Q and Y/Y the change in $ or per share for EPS; margins change in bps; a 2-yr stack adds two Y/Y changes and is not compounded growth)",
    `| Line | ${HEADERS.map(([, header]) => header).join(" | ")} |`,
    `| --- |${" --- |".repeat(HEADERS.length)}`,
  ];
  const present: string[] = [];
  const unchecked: string[] = [];
  const cell = (parts: GridCell) => [...new Set(parts.map((part) => (part.kind === "value" ? tagged(part.id)! : `not formed ${mark(part.text)}`)))].join(", ");
  for (const row of grid.rows) out.push(`| ${row.name} | ${HEADERS.map(([column]) => cell(row.cells[column])).join(" | ")} |`);
  for (const row of grid.rows) {
    const checks = grid.one_offs.filter((check) => check.line === row.line);
    for (const check of checks) {
      if (check.status === "present") present.push(`${row.name} ${CHANGE_NAMES[check.change]} ${tagged(check.id)}, outside ${tagged(check.low)} to ${tagged(check.high)}`);
    }
    const declined = checks.flatMap((check) => (check.status === "declined" ? [{ change: CHANGE_NAMES[check.change], why: mark(check.text) }] : []));
    if (declined.length === 2 && declined[0]!.why === declined[1]!.why) unchecked.push(`${row.name} Q/Q and Y/Y ${declined[0]!.why}`);
    else unchecked.push(...declined.map((check) => `${row.name} ${check.change} ${check.why}`));
  }
  out.push(`- Possible one-offs (a Q/Q or Y/Y outside Q1 − 3 × IQR to Q3 + 3 × IQR of the line's own earlier changes of that kind; cause not known): ${present.length > 0 ? present.join("; ") : "none"}`
    + `${unchecked.length > 0 ? `. Not checked: ${unchecked.join(", ")}` : ""}.`);
  if (reasons.length > 0) out.push(`- Not formed or not checked: ${reasons.map((text, at) => `${mark(text)} ${text}`).join("; ")}.`);
  return out;
}
