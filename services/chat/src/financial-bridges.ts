// Financial bridges: what moved operating income and diluted EPS from the prior fiscal year to the latest, and how the latest
// year's net income became free cash flow, from filed 10-K figures with exact arithmetic. The prior year is found by end date.
// Operating income and FCF parts sum to their headline exactly; EPS factors multiply to the EPS ratio exactly, and like the
// price move split (price-move.ts) each factor is also shown as its share of the log change. A bridge that cannot be formed says why.
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { canonicalDecimalString } from "../../financial-core/src/exact-decimal.ts";
import { endsStepsApart } from "../../financial-core/src/periods.ts";
import {
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalFromDecimal,
  rationalSign,
  roundRational,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import { rational, type Book, type Company, type FactRow, type Period, type SectionStatus, type SplitBasis } from "./dossier.ts";

type DeclineCode = "missing_input" | "incompatible_currency" | "incompatible_definition" | "nonpositive_denominator" | "split_history_unverified" | "incompatible_basis";
export type BridgeDecline = Readonly<{ kind: "declined"; reason_code: DeclineCode; text: string }>;

// Entry ids.
export type OperatingIncomeBridge = Readonly<{ kind: "value"; change: string; revenue: string; gross_margin: string; opex: string }>;
export type EpsBridge = Readonly<{
  kind: "value";
  // Percent changes: the EPS ratio is the product of the three factor ratios.
  change: string;
  operating_income: string;
  below_operating: string;
  shares: string;
  // Each factor's percent of ln(EPS ratio), in the order above, summing to 100; null when EPS did not move.
  log_shares: Triple<string> | null;
  // The latest year's interest expense, part of the below-operating items, when on file.
  interest: Readonly<{ name: string; id: string }> | null;
}>;
// Terms added (1) or subtracted (−1), summing to free cash flow.
export type FcfBridge = Readonly<{ kind: "value"; fcf: string; terms: ReadonlyArray<Readonly<{ name: string; sign: 1 | -1; id: string }>> }>;
export type FinancialBridges = Readonly<{
  operating_income: OperatingIncomeBridge | BridgeDecline;
  eps: EpsBridge | BridgeDecline;
  fcf: FcfBridge | BridgeDecline;
}>;

type Triple<T> = readonly [T, T, T];

const ONE = rationalFromDecimal({ coefficient: 1n, scale: 0 })!;
const HUNDRED = rationalFromDecimal({ coefficient: 100n, scale: 0 })!;

const declined = (reason_code: DeclineCode, text: string): BridgeDecline => ({ kind: "declined", reason_code, text });
const oneCurrency = (rows: ReadonlyArray<FactRow>) => new Set(rows.map((row) => (row.currency ?? "").trim().toUpperCase())).size <= 1;
const scopeOf = (row: FactRow) => [...(row.concept_scopes ?? [])].sort((a, b) => a.localeCompare(b)).join(",");
const valueOf = (row: FactRow) => rational(row.value)!;
const sub = (a: ExactRational, b: ExactRational) => subtractRationals(a, b)!;
const mul = (a: ExactRational, b: ExactRational) => multiplyRationals(a, b)!;
const div = (a: ExactRational, b: ExactRational) => divideRationals(a, b)!;
const percentChange = (ratio: ExactRational) => mul(sub(ratio, ONE), HUNDRED);

// Each year's named lines, or the text naming every one not on file.
function linesOf<K extends string>(years: ReadonlyArray<Period>, lines: ReadonlyArray<readonly [name: string, metric: K]>): Array<Record<K, FactRow>> | string {
  const missing = years.flatMap((year) => lines.filter(([, metric]) => !year.facts.has(metric)).map(([name]) => `${year.label} ${name}`));
  if (missing.length > 0) return `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not on file`;
  return years.map((year) => Object.fromEntries(lines.map(([, metric]) => [metric, year.facts.get(metric)!])) as Record<K, FactRow>);
}

/** The bridges from a company's fiscal years, newest first; the EPS bridge reads EPS and diluted shares on the cutoff's split basis. */
export function financialBridges(years: ReadonlyArray<Period>, company: Company, book: Book, basis: SplitBasis): SectionStatus<FinancialBridges> {
  const latest = years[0];
  if (latest === undefined) return { status: "not_on_file" };
  const prior = years.find((year) => endsStepsApart(latest.end, year.end, 12));
  const span = prior ? `${prior.label} to ${latest.label}` : latest.label;
  const entry = (label: string, period: string, value: ExactRational, unit: "currency" | "percent", formula: string, operands: ReadonlyArray<FactRow>) =>
    book.derived({
      company, label, period, period_end: latest.end, value, unit, ...(unit === "currency" && operands[0]?.currency ? { currency: operands[0].currency } : {}),
      formula, primary: null, operands,
    });

  const operatingIncome = (): OperatingIncomeBridge | BridgeDecline => {
    const not = (reason: DeclineCode, why: string) => declined(reason, `The operating income bridge is not formed: ${why}.`);
    if (prior === undefined) return not("missing_input", `no fiscal year ending a year before ${latest.label} is on file`);
    const lines = linesOf([prior, latest], [["revenue", "revenue"], ["gross profit", "gross_profit"], ["operating income", "operating_income"]]);
    if (typeof lines === "string") return not("missing_input", lines);
    const [before, after] = lines as [Record<"revenue" | "gross_profit" | "operating_income", FactRow>, Record<"revenue" | "gross_profit" | "operating_income", FactRow>];
    const used = [before.revenue, after.revenue, before.gross_profit, after.gross_profit, before.operating_income, after.operating_income];
    if (!oneCurrency(used)) return not("incompatible_currency", "its figures are not in one currency");
    const [r0, r1, gp0, gp1, oi0, oi1] = used.map(valueOf) as [ExactRational, ExactRational, ExactRational, ExactRational, ExactRational, ExactRational];
    if (rationalSign(r0) <= 0 || rationalSign(r1) <= 0) return not("nonpositive_denominator", "revenue is not positive in both years, so there are no margins");
    // ΔOI = (R1 − R0)·OI0/R0 + R1·(GP1/R1 − GP0/R0) − R1·(OpEx1/R1 − OpEx0/R0), OpEx = GP − OI: the terms telescope to OI1 − OI0.
    const opexRatio = (gp: ExactRational, oi: ExactRational, r: ExactRational) => div(sub(gp, oi), r);
    return {
      kind: "value",
      change: entry("Operating income change", span, sub(oi1, oi0), "currency", `operating income ${latest.label} − operating income ${prior.label}`, [before.operating_income, after.operating_income]),
      revenue: entry(`Revenue growth at the ${prior.label} operating margin`, span, mul(sub(r1, r0), div(oi0, r0)), "currency",
        `(revenue ${latest.label} − revenue ${prior.label}) × operating income ${prior.label} / revenue ${prior.label}`, [before.revenue, after.revenue, before.operating_income]),
      gross_margin: entry(`Gross margin change on ${latest.label} revenue`, span, mul(r1, sub(div(gp1, r1), div(gp0, r0))), "currency",
        `revenue ${latest.label} × (gross margin ${latest.label} − gross margin ${prior.label})`, used.slice(0, 4)),
      opex: entry(`Operating expense ratio change on ${latest.label} revenue`, span, mul(r1, sub(opexRatio(gp0, oi0, r0), opexRatio(gp1, oi1, r1))), "currency",
        `revenue ${latest.label} × ((gross profit − operating income) / revenue in ${prior.label} − the same in ${latest.label})`, used),
    };
  };

  const eps = (): EpsBridge | BridgeDecline => {
    const not = (reason: DeclineCode, why: string) => declined(reason, `The diluted EPS bridge is not formed: ${why}.`);
    if (prior === undefined) return not("missing_input", `no fiscal year ending a year before ${latest.label} is on file`);
    const lines = linesOf([prior, latest], [["operating income", "operating_income"], ["diluted EPS", "eps_diluted"], ["diluted shares", "weighted_average_diluted_shares"]]);
    if (typeof lines === "string") return not("missing_input", lines);
    type Year = Record<"operating_income" | "eps_diluted" | "weighted_average_diluted_shares", FactRow>;
    const [before, after] = lines as [Year, Year];
    if (!oneCurrency([before.operating_income, after.operating_income, before.eps_diluted, after.eps_diluted])) return not("incompatible_currency", "operating income and EPS are not in one currency");
    if (scopeOf(before.eps_diluted) !== scopeOf(after.eps_diluted)) return not("incompatible_definition", `${prior.label} and ${latest.label} diluted EPS are filed under different scopes (continuing operations and total)`);
    if (basis.splits === null) return not("split_history_unverified", "the split history is not verified through the cutoff, so EPS and share counts cannot be put on one share basis");
    const restated = [basis.restateFact(before.eps_diluted, "per_share"), basis.restateFact(after.eps_diluted, "per_share"),
      basis.restateFact(before.weighted_average_diluted_shares, "share_count_average"), basis.restateFact(after.weighted_average_diluted_shares, "share_count_average")]
      .flatMap((figure) => (figure.status === "ok" ? [figure.value] : []));
    if (restated.length < 4) return not("incompatible_basis", "a diluted EPS or share count has no verifiable as-filed split basis");
    const [e0, e1, s0, s1] = restated as [ExactRational, ExactRational, ExactRational, ExactRational];
    const [oi0, oi1] = [valueOf(before.operating_income), valueOf(after.operating_income)];
    if ([oi0, oi1, e0, e1, s0, s1].some((value) => rationalSign(value) <= 0)) {
      return not("nonpositive_denominator", "operating income, diluted EPS and diluted shares are not all positive in both years, so their ratios have no log split");
    }
    // EPS = OI × (EPS × shares / OI) / shares, so EPS1/EPS0 = (OI1/OI0) × (conversion1/conversion0) × (shares0/shares1) exactly.
    const factors: Triple<ExactRational> = [div(oi1, oi0), div(div(mul(e1, s1), oi1), div(mul(e0, s0), oi0)), div(s0, s1)];
    const total = div(e1, e0);
    const used = [before.eps_diluted, after.eps_diluted, before.operating_income, after.operating_income, before.weighted_average_diluted_shares, after.weighted_average_diluted_shares];
    const pct = (label: string, ratio: ExactRational, formula: string, operands: ReadonlyArray<FactRow>) => entry(label, span, percentChange(ratio), "percent", formula, operands);
    const epsName = scopeOf(after.eps_diluted) === "" ? "Diluted EPS" : figureLabel("eps_diluted", after.eps_diluted.concept_scopes)!;
    const shares = logShares(total, factors);
    const interest = latest.facts.get("interest_expense");
    const share = (at: 0 | 1 | 2, name: string) => entry(`${name} share of the log EPS change`, span, shares![at], "percent",
      at < 2 ? "ln(factor ratio) / ln(EPS ratio), rounded to 0.01 point" : "100 − the other two shares, which is ln(share count factor) / ln(EPS ratio)", used);
    return {
      kind: "value",
      change: pct(`${epsName} change`, total, `EPS ${latest.label} / EPS ${prior.label} − 1, each on the cutoff's split basis`, used.slice(0, 2)),
      operating_income: pct("Operating income growth", factors[0], `operating income ${latest.label} / operating income ${prior.label} − 1`, used.slice(2, 4)),
      below_operating: pct("Below-operating items' effect on EPS (tax, interest, other)", factors[1],
        `(EPS × diluted shares / operating income) in ${latest.label} / the same in ${prior.label} − 1`, used),
      shares: pct("Diluted share count's effect on EPS", factors[2], `diluted shares ${prior.label} / diluted shares ${latest.label} − 1, each on the cutoff's split basis`, used.slice(4)),
      log_shares: shares === null ? null : [share(0, "Operating income"), share(1, "Below-operating items"), share(2, "Diluted share count")],
      interest: interest === undefined ? null : { name: `${latest.label} ${interest.concept_scopes?.length ? "nonoperating interest expense" : "interest expense"}`, id: book.fact(interest, company) },
    };
  };

  const fcf = (): FcfBridge | BridgeDecline => {
    const not = (reason: DeclineCode, why: string) => declined(reason, `The free cash flow bridge is not formed: ${why}.`);
    const lines = linesOf([latest], [["net income including noncontrolling interest", "net_income_consolidated"], ["operating cash flow", "operating_cash_flow"], ["capex", "capex"]]);
    if (typeof lines === "string") return not("missing_input", lines);
    const { net_income_consolidated: net, operating_cash_flow: ocf, capex } = lines[0]!;
    if (ocf.concept_scopes?.includes("continuing_operations_ocf")) {
      return not("incompatible_definition", `${latest.label} operating cash flow is filed for continuing operations only, and net income includes discontinued operations`);
    }
    // A line not on file folds into the residual, which names it, so it never reads as zero.
    const optional = [["D&A", "depreciation_and_amortization"], ["SBC", "stock_based_compensation"]] as const;
    const present = optional.flatMap(([name, metric]) => (latest.facts.has(metric) ? [{ name, row: latest.facts.get(metric)! }] : []));
    const folded = optional.filter(([, metric]) => !latest.facts.has(metric)).map(([name]) => name);
    const added = [net, ...present.map((line) => line.row)];
    if (!oneCurrency([...added, ocf, capex])) return not("incompatible_currency", `its ${latest.label} figures are not in one currency`);
    const residual = added.reduce((rest, row) => sub(rest, valueOf(row)), valueOf(ocf));
    const including = folded.length > 0 ? `, including ${folded.join(" and ")} (not on file)` : "";
    const scopes = [...new Set([...(ocf.concept_scopes ?? []), ...(capex.concept_scopes ?? [])])];
    return {
      kind: "value",
      fcf: entry(scopes.length > 0 ? figureLabel("free_cash_flow", scopes)! : "Free cash flow", latest.label, sub(valueOf(ocf), valueOf(capex)), "currency", "operating cash flow − capex", [ocf, capex]),
      terms: [
        { name: "consolidated net income", sign: 1, id: book.fact(net, company) },
        ...present.map((line) => ({ name: line.name, sign: 1 as const, id: book.fact(line.row, company) })),
        {
          name: `working capital and other${including}`, sign: 1,
          id: entry(`Working capital and other operating items${including}`, latest.label, residual, "currency",
            `operating cash flow − ${["net income", ...present.map((line) => line.name)].join(" − ")}`, [...added, ocf]),
        },
        { name: "capex", sign: -1, id: book.fact(capex, company) },
      ],
    };
  };

  return { status: "ok", data: { operating_income: operatingIncome(), eps: eps(), fcf: fcf() } };
}

// Each factor's percent of ln(total), rounded to 0.01 point, the last 100 less the other two so they sum to 100; null when the total is 1.
function logShares(total: ExactRational, factors: Triple<ExactRational>): Triple<ExactRational> | null {
  if (compareRationals(total, ONE) === 0) return null;
  const ln = (value: ExactRational) => Math.log(Number(canonicalDecimalString(roundRational(value, 15))));
  const [first, second] = factors.slice(0, 2).map((factor) => rational((Math.round((10_000 * ln(factor)) / ln(total)) / 100).toFixed(2))!) as [ExactRational, ExactRational];
  return [first, second, sub(sub(HUNDRED, first), second)];
}

/** The section as the writer reads it: each value with its tag, each bridge not formed with its reason. */
export function financialBridgesMarkdown(data: FinancialBridges, named: (id: string) => string, tagged: (id: string) => string | null): string[] {
  const out = ["### Financial bridges (exact: parts sum, and EPS factors compound as 1 + change)"];
  const { operating_income: oi, eps, fcf } = data;
  out.push(oi.kind === "declined"
    ? `- ${oi.text}`
    : `- ${named(oi.change)} = revenue growth at the prior operating margin ${tagged(oi.revenue)} + gross margin change ${tagged(oi.gross_margin)} + opex/revenue change ${tagged(oi.opex)}`);
  if (eps.kind === "declined") out.push(`- ${eps.text}`);
  else {
    const logs = eps.log_shares === null ? "; EPS did not move, so there is no log change to share out" : `; of the log change, ${eps.log_shares.map(tagged).join(", ")}`;
    const interest = eps.interest === null ? "" : `; ${eps.interest.name} ${tagged(eps.interest.id)}`;
    out.push(`- ${named(eps.change)}; 1 + change = (1 + operating income ${tagged(eps.operating_income)}) × (1 + below-operating items (tax, interest, other) ${tagged(eps.below_operating)}) × (1 + diluted share count ${tagged(eps.shares)})${logs}${interest}`);
  }
  if (fcf.kind === "declined") out.push(`- ${fcf.text}`);
  else out.push(`- ${named(fcf.fcf)} = ${fcf.terms.map((term, at) => `${at === 0 ? "" : term.sign === 1 ? "+ " : "− "}${term.name} ${tagged(term.id)}`).join(" ")}`);
  return out;
}
