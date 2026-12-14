// What the reverse DCF's price leans on (#905), as dossier entries: how much of the value per share
// at the required growth sits in each of the model's three terms, the growth required with the exit
// multiple 25% either side of today's, the perpetual growth today's multiple implies, and the year-5
// FCF margin the price requires beside the FCF margins on file. Each is a property of the price,
// never a forecast (ADR 0005, ADR 0006).

import type { IsoDate } from "../../financial-core/src/contracts.ts";
import { parseDerivedDecimalText } from "../../financial-core/src/exact-decimal.ts";
import { addRationals, compareRationals, divideRationals, multiplyRationals, rationalFromDecimal, rationalSign, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import type { Book, Company, FactRow } from "./dossier.ts";
import { baseRateDisclosure, terminalGrowthStanding, type ReverseDcf } from "./valuation-tool.ts";

type Declined = Readonly<{ kind: "declined"; reason_code: string; text: string }>;

export type ReverseDcfChecks = Readonly<{
  // Entry ids: the share of value per share at the required growth in the year-5 exit value, five years' FCF and net cash.
  value_shares: Readonly<{ kind: "value"; exit: string; cash_flows: string; net_cash: string }> | Declined;
  // Entry ids: the exit at 0.75× and at 1.25× today's multiple, and the growth the price requires there.
  exit_sensitivity: ReadonlyArray<Readonly<{ kind: "value"; exit_multiple: string; required_growth: string }> | (Declined & Readonly<{ exit_multiple: string }>)>;
  // Entry id: the perpetual FCF growth today's multiple implies at the 10% return, and where it stands against the 4% cap and that return.
  terminal_growth: Readonly<{ kind: "value"; growth: string; above_long_run_cap: boolean; at_or_above_required_return: boolean }> | Declined;
  // Entry ids: the margin and the median revenue growth it assumes, with the base-rate table that median is read from.
  // above_history: whether the margin is above the highest FCF margin on file; null when none is on file.
  implied_fcf_margin: Readonly<{ kind: "value"; margin: string; revenue_growth: string; table_note: string; above_history: boolean | null }> | Declined;
  fcf_margin_history: Readonly<{ kind: "value"; low: string; median: string; high: string }> | Declined;
}>;

// A fiscal year as the dossier read it: one fact per metric.
type Year = Readonly<{ label: string; end: IsoDate; facts: ReadonlyMap<string, FactRow> }>;
type Context = Readonly<{ book: Book; company: Company; operands: ReadonlyArray<FactRow>; sources: ReadonlyArray<string> }>;

const TWO = rationalFromDecimal({ coefficient: 2n, scale: 0 })!;
const HUNDRED = rationalFromDecimal({ coefficient: 100n, scale: 0 })!;
const percent = (fraction: ExactRational) => multiplyRationals(fraction, HUNDRED)!;

export function reverseDcfChecks(result: Extract<ReverseDcf, { kind: "value" }>, years: ReadonlyArray<Year>, context: Context): ReverseDcfChecks {
  const { book, company, operands, sources } = context;
  const priced = (label: string, value: ExactRational, formula: string, more: ReadonlyArray<FactRow> = [], unit: "percent" | "multiple" = "percent") =>
    book.derived({ company, label, period: `at the ${result.inputs.price_date} price`, value: unit === "percent" ? percent(value) : value, unit, formula, primary: null, operands: [...operands, ...more], sources });

  const { cash_flows, exit, net_cash } = result.parts;
  const value = addRationals(addRationals(cash_flows, exit)!, net_cash)!;
  const k = "k = (1 + g) / (1 + r), g the required growth, V(g) = the three terms' sum";
  const valueShares: ReverseDcfChecks["value_shares"] = rationalSign(value) <= 0
    ? { kind: "declined", reason_code: "non_positive_base", text: "Value per share at the required growth is not positive, so it is not split." }
    : {
      kind: "value",
      exit: priced("Share of value per share in the year-5 exit value (reverse DCF at the required growth)", divideRationals(exit, value)!, `X·(F0/S0)·k^5 / V(g), X today's multiple, ${k}`),
      cash_flows: priced("Share of value per share in five years' FCF (reverse DCF at the required growth)", divideRationals(cash_flows, value)!, `Σ_{t=1..5} (F0/S0)·k^t / V(g), ${k}`),
      net_cash: priced("Share of value per share in net cash (reverse DCF at the required growth)", divideRationals(net_cash, value)!, `(N/S0) / V(g), ${k}`),
    };

  const exitSensitivity = result.exit_sensitivity.map((moved) => {
    const multiple = priced(`Exit multiple at ${moved.scale}× today's EV / FCF (reverse DCF sensitivity)`, moved.exit_multiple, `${moved.scale} × (price × shares − net cash) / free cash flow`, [], "multiple");
    return moved.kind === "declined"
      ? { kind: "declined" as const, exit_multiple: multiple, reason_code: moved.reason_code ?? moved.outcome, text: moved.text }
      : {
        kind: "value" as const, exit_multiple: multiple,
        required_growth: priced(`FCF growth the price requires (5 years, exit at ${moved.scale}× today's multiple, 10% return)`, moved.required_growth,
          `growth g where value per share at g equals the price, with the exit multiple ${moved.scale} × today's`),
      };
  });

  const terminal = result.terminal_growth;
  const terminalGrowth: ReverseDcfChecks["terminal_growth"] = terminal.kind === "declined"
    ? terminal
    : {
      kind: "value",
      growth: priced("Perpetual FCF growth today's multiple implies (Gordon growth at a 10% return)", terminal.growth,
        "g = (r × X − 1) / (X + 1), X today's EV / FCF and r the 10% required return: X = (1 + g) / (r − g) solved for g"),
      above_long_run_cap: terminal.above_long_run_cap,
      at_or_above_required_return: terminal.at_or_above_required_return,
    };

  // The margins are read before any entry is numbered, so the entries number in the order the dossier shows them.
  const margins = fcfMargins(years);
  const highest = margins.reduce<Margin | null>((best, entry) => (best === null || compareRationals(entry.margin, best.margin) > 0 ? entry : best), null);
  const implied = result.implied_fcf_margin;
  const revenue = years[0]?.facts.get("revenue");
  const impliedMargin: ReverseDcfChecks["implied_fcf_margin"] = implied.kind === "declined"
    ? implied
    : {
      kind: "value",
      revenue_growth: book.derived({
        company, label: `Median five-year revenue growth of ${implied.n} windows (${implied.bucket}), a year`, period: `SEC filers' history, ${implied.archive_date} archive`, value: percent(implied.revenue_growth), unit: "percent",
        formula: `the nearest-rank median of base-rate table ${implied.table_sha256}'s five-year revenue growths for windows that began at this revenue; ${baseRateDisclosure(implied)}`, primary: null, operands: [],
      }),
      table_note: baseRateDisclosure(implied),
      margin: priced(
        "Year-5 FCF margin the price requires (FCF at the required growth; revenue at the median five-year revenue growth of filers at this revenue scale)",
        implied.margin,
        `FCF × (1 + g)^5 / (revenue × (1 + m)^5), g the required growth, m the median five-year revenue growth in base-rate bucket ${implied.bucket}: a reference class, not a forecast`,
        revenue ? [revenue] : [],
      ),
      above_history: highest === null ? null : compareRationals(implied.margin, highest.margin) > 0,
    };

  return {
    value_shares: valueShares,
    exit_sensitivity: exitSensitivity,
    terminal_growth: terminalGrowth,
    implied_fcf_margin: impliedMargin,
    fcf_margin_history: marginHistory(margins, book, company),
  };
}

type Margin = Readonly<{ year: Year; margin: ExactRational; rows: readonly [FactRow, FactRow, FactRow] }>;

// FCF / revenue for each fiscal year on file, newest first, with OCF, capex and positive revenue in one currency and FCF on the latest year's scope.
function fcfMargins(years: ReadonlyArray<Year>): Margin[] {
  const scopeOf = (rows: ReadonlyArray<FactRow | undefined>) => [...new Set(rows.flatMap((row) => row?.concept_scopes ?? []))].sort((a, b) => a.localeCompare(b)).join(",");
  const latestScope = scopeOf([years[0]?.facts.get("operating_cash_flow"), years[0]?.facts.get("capex")]);
  return years.flatMap((year) => {
    const rows = ["operating_cash_flow", "capex", "revenue"].map((key) => year.facts.get(key));
    if (rows.some((row) => row === undefined)) return [];
    const [ocf, capex, revenue] = rows as [FactRow, FactRow, FactRow];
    if (new Set([ocf, capex, revenue].map((row) => row.currency?.trim().toUpperCase() ?? "")).size !== 1 || scopeOf([ocf, capex]) !== latestScope) return [];
    const [cash, spent, sales] = [ocf, capex, revenue].map((row) => exact(row.value));
    if (!cash || !spent || !sales || rationalSign(sales) <= 0) return [];
    // Capex is a nonnegative outflow (definitions.ts), so free cash flow is OCF less it.
    return [{ year, margin: divideRationals(subtractRationals(cash, spent)!, sales)!, rows: [ocf, capex, revenue] as const }];
  });
}

// The lowest, median and highest margin as entries; one year on file is one entry.
function marginHistory(margins: ReadonlyArray<Margin>, book: Book, company: Company): ReverseDcfChecks["fcf_margin_history"] {
  if (margins.length === 0) {
    return { kind: "declined", reason_code: "missing_input", text: "No fiscal year on file has operating cash flow, capex and positive revenue in one currency on the latest year's FCF scope." };
  }
  const named = margins.map((entry) => entry.year.label).join(", ");
  const yearly = (label: string, entry: Margin, formula: string) => book.derived({
    company, label, period: entry.year.label, period_end: entry.year.end, value: percent(entry.margin), unit: "percent", formula, primary: entry.rows[0], operands: entry.rows,
  });
  if (margins.length === 1) {
    const only = yearly("FCF margin of the only fiscal year with FCF on file", margins[0]!, "free cash flow / revenue");
    return { kind: "value", low: only, median: only, high: only };
  }
  // Newest first, so of equal margins the newest year is named.
  const low = margins.reduce((best, entry) => (compareRationals(entry.margin, best.margin) < 0 ? entry : best));
  const high = margins.reduce((best, entry) => (compareRationals(entry.margin, best.margin) > 0 ? entry : best));
  const sorted = margins.map((entry) => entry.margin).sort(compareRationals);
  const middle = sorted.length >> 1;
  const median = sorted.length % 2 === 1 ? sorted[middle]! : divideRationals(addRationals(sorted[middle - 1]!, sorted[middle]!)!, TWO)!;
  const count = `${margins.length} fiscal years with FCF on file`;
  return {
    kind: "value",
    low: yearly(`Lowest FCF margin of the ${count}`, low, `free cash flow / revenue, the lowest of ${named}`),
    median: book.derived({
      company, label: `Median FCF margin of the ${count}`, period: `${margins.at(-1)!.year.label} to ${margins[0]!.year.label}`, value: percent(median), unit: "percent",
      formula: `median of free cash flow / revenue over ${named}`, primary: null, operands: margins.flatMap((entry) => entry.rows),
    }),
    high: yearly(`Highest FCF margin of the ${count}`, high, `free cash flow / revenue, the highest of ${named}`),
  };
}

function exact(text: string): ExactRational | null {
  const parsed = parseDerivedDecimalText(text);
  return parsed.ok ? rationalFromDecimal(parsed.value) : null;
}

/** The checks as dossier lines, each value with its tag. */
export function reverseDcfCheckLines(checks: ReverseDcfChecks, named: (id: string) => string, tagged: (id: string) => string | null): string[] {
  const shares = checks.value_shares;
  const terminal = checks.terminal_growth;
  const implied = checks.implied_fcf_margin;
  const history = checks.fcf_margin_history;
  return [
    shares.kind === "value"
      ? `- Where value per share sits at the required growth: year-5 exit value ${tagged(shares.exit)}, five years' FCF ${tagged(shares.cash_flows)}, net cash ${tagged(shares.net_cash)}`
      : `- Where value per share sits at the required growth: ${shares.text}`,
    `- FCF growth the price requires with the exit multiple 25% either side of today's: ${checks.exit_sensitivity.map((moved) => `exit at ${tagged(moved.exit_multiple)}: ${moved.kind === "value" ? tagged(moved.required_growth) : moved.text}`).join("; ")}`,
    terminal.kind === "value" ? `- ${named(terminal.growth)}, ${terminalGrowthStanding(terminal, "10%", tagged(terminal.growth)?.split(" ")[0])}.` : `- Perpetual FCF growth today's multiple implies: not computed. ${terminal.text}`,
    ...(implied.kind === "value" ? [`- ${named(implied.revenue_growth)} (${implied.table_note})`, `- ${named(implied.margin)}`] : [`- Year-5 FCF margin the price requires: not computed. ${implied.text}`]),
    ...(history.kind === "value" ? [...new Set([history.low, history.median, history.high])].map((id) => `- ${named(id)}`) : [`- FCF margin on file: ${history.text}`]),
    ...(implied.kind === "value" && implied.above_history !== null
      ? [`- The year-5 FCF margin the price requires is ${implied.above_history ? "above" : "not above"} the highest FCF margin on file.`]
      : []),
  ];
}
