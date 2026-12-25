// Returns on capital (#904): ROIC, ROIIC over one, three and five fiscal years, whether returns on new
// capital run below ROIC, the reinvestment payout and sustainable growth, from a company's filed 10-K
// figures with exact arithmetic. Earlier years are found by end date. A figure that cannot be computed
// says why. dossier.ts builds the section with its entry book and balance sums.
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { endsStepsApart } from "../../financial-core/src/periods.ts";
import {
  addRationals,
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalFromDecimal,
  rationalSign,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import {
  balancesAt,
  balanceSum,
  displayValue,
  provenAbsent,
  rational,
  type BalanceSum,
  type BalanceSumResult,
  type Book,
  type Company,
  type CompanyRead,
  type FactRow,
  type Period,
  type SectionStatus,
} from "./dossier.ts";

type IsoDate = string;

export type DeclineCode =
  | "missing_input"
  | "incompatible_currency"
  | "conflicting_evidence"
  | "absence_unverified"
  | "nonpositive_denominator"
  | "tax_rate_out_of_range"
  | "small_capital_change"
  | "capital_light_expansion"
  | "incompatible_basis";

export type ReturnsDecline = Readonly<{ kind: "declined"; reason_code: DeclineCode; text: string }>;
export type ReturnFigure = Readonly<{ kind: "value"; id: string }> | ReturnsDecline;

export type ReturnsOnCapital = Readonly<{
  period: string;
  basis: string;
  // Entry ids, null when not computed (returns says why).
  nopat: string | null;
  invested_capital: string | null;
  // ROIC with its ROIIC windows and their trajectory, declined as one when ROIC cannot be computed.
  returns:
    | Readonly<{
      kind: "value";
      roic: string;
      roiic: ReadonlyArray<Readonly<{ years: number; figure: ReturnFigure }>>;
      // ROIIC over TRAJECTORY_YEARS against ROIC: below it, ROIC fell over those years.
      trajectory: Readonly<{ kind: "falling" | "not_falling"; roiic: string }> | ReturnsDecline;
    }>
    | ReturnsDecline;
  payout: ReturnFigure;
  sustainable_growth: ReturnFigure;
}>;

const ROIIC_YEARS = [1, 3, 5] as const;
const TRAJECTORY_YEARS = 3;
const YEARS_IN_WORDS: Readonly<Record<number, string>> = { 1: "one year", 3: "three years", 5: "five years" };
const exactly = (coefficient: bigint, scale = 0) => rationalFromDecimal({ coefficient, scale })!;
const ZERO = exactly(0n);
const ONE = exactly(1n);
const TWO = exactly(2n);
const HUNDRED = exactly(100n);
// ponytail: a fixed floor; invested capital that grew less than this is within ordinary year-end swings, so a return on the change is noise.
const MIN_CAPITAL_GROWTH = exactly(5n, 2);
const CAPITAL = "stockholders' equity + total debt − cash and current investments";
// Stockholders' equity is the parent's alone; consolidated operating income, debt and cash also fund the noncontrolling interest.
const CAPITAL_WITH_NCI = "stockholders' equity + noncontrolling interest + total debt − cash and current investments";
// Long-term securities are capital the business holds, not idle cash: netting them made AAPL's ROIC 275% (#911).
// The marketable securities total is left out too: a filer of only the total declines, else its current line is summed.
const NONCURRENT_CASH: ReadonlySet<string> = new Set(["marketable_securities", "marketable_securities_noncurrent", "available_for_sale_debt_securities_noncurrent", "available_for_sale_debt_securities_excluding_accrued_interest_noncurrent"]);
const NOPAT = "operating income × (1 − income tax expense / pretax income, or pretax income before equity-method income when only that is filed)";
// Pretax income, else the figure before equity-method income a filer such as PM or CAT tags alone (sec-edgar.ts).
const PRETAX = [["pretax income", "pretax_income"], ["pretax income before equity-method income", "pretax_income_before_equity_method"]] as const;

type Why = Readonly<{ ok: false; reason_code: DeclineCode; why: string }>;
type Amount = Readonly<{ ok: true; value: ExactRational; rows: ReadonlyArray<FactRow> }>;
type Nopat = Amount & Readonly<{ rate: ExactRational; rawRate: ExactRational; taxFloored: boolean; pretax: string }>;
type Capital = Amount & Readonly<{ label: string; formula: string; sources: ReadonlyArray<string> }>;
// Whether invested capital adds noncontrolling interest: the latest balance sheet's choice, held for every year.
type CapitalBasis = Readonly<{ average: boolean; nci: boolean; words: string; at: (end: IsoDate) => Capital | Why }>;
type Roic = Amount & Readonly<{ nopat: Nopat; capital: Capital }>;
type Payout = Amount & Readonly<{ label: string; formula: string }>;
type Window =
  | Readonly<{ kind: "value"; years: number; id: string; value: ExactRational }>
  | Readonly<{ kind: "declined"; years: number; decline: ReturnsDecline }>;

const fail = (reason_code: DeclineCode, why: string): Why => ({ ok: false, reason_code, why });
const declined = (subject: string, failure: Pick<Why, "reason_code" | "why">, verb = "is"): ReturnsDecline =>
  ({ kind: "declined", reason_code: failure.reason_code, text: `${subject} ${verb} not computed: ${failure.why}.` });
const listed = (names: ReadonlyArray<string>) => (names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const notOnFile = (label: string, names: ReadonlyArray<string>) => fail("missing_input", `${label} ${listed(names)} ${names.length === 1 ? "is" : "are"} not on file`);
const oneCurrency = (rows: ReadonlyArray<FactRow>) => new Set(rows.map((row) => row.currency?.trim().toUpperCase() ?? "")).size <= 1;
const ratio = (numerator: ExactRational, denominator: ExactRational) => divideRationals(numerator, denominator)!;
const percent = (value: ExactRational) => multiplyRationals(value, HUNDRED)!;
const nopatFormula = (nopat: Nopat) => (nopat.taxFloored
  ? `operating income × (1 − 0%), tax benefit floored at 0% effective tax (filed income tax expense / ${nopat.pretax} was ${displayValue(percent(nopat.rawRate), "percent")})`
  : `operating income × (1 − income tax expense / ${nopat.pretax}), an effective tax rate of ${displayValue(percent(nopat.rate), "percent")}`);

/** The section from a company's fiscal years, newest first, and the rows they were read from. */
export function returnsOnCapital(read: CompanyRead, rows: ReadonlyArray<FactRow>, years: ReadonlyArray<Period>, company: Company, book: Book): SectionStatus<ReturnsOnCapital> {
  const latest = years[0];
  if (latest === undefined) return { status: "not_on_file" };
  const employed = capitalBasis(read, rows, latest.end);
  const nopat = nopatOf(latest);
  const capital = employed.at(latest.end);
  const roic = roicOf(latest, nopat, capital);
  const payout = payoutOf(latest);
  const entry = (label: string, period: string, value: ExactRational, unit: "currency" | "percent", formula: string, operands: ReadonlyArray<FactRow>, sources: ReadonlyArray<string> = []) => {
    const used = [...new Map(operands.map((row) => [row.fact_id, row])).values()];
    const currency = unit === "currency" ? used[0]?.currency : null;
    return book.derived({ company, label, period, period_end: latest.end, value, unit, ...(currency ? { currency } : {}), formula, primary: used[0] ?? null, operands: used, sources });
  };

  const nopatId = nopat.ok ? entry("NOPAT", latest.label, nopat.value, "currency", nopatFormula(nopat), nopat.rows) : null;
  const capitalId = capital.ok ? entry(capital.label, latest.label, capital.value, "currency", capital.formula, capital.rows, capital.sources) : null;
  const returns = (): ReturnsOnCapital["returns"] => {
    if (!roic.ok) return declined("ROIC, ROIIC and the ROIC trajectory", roic, "are");
    const roicId = entry("ROIC", latest.label, percent(roic.value), "percent", roicFormula(roic), roic.rows, roic.capital.sources);
    const windows = ROIIC_YEARS.map((count): Window => {
      const subject = `ROIIC over ${count} year${count === 1 ? "" : "s"}`;
      const earlier = years.find((period) => endsStepsApart(latest.end, period.end, 12 * count));
      const result = roiicOf(latest, count, roic, earlier, employed.at);
      if (!result.ok) return { kind: "declined", years: count, decline: declined(subject, result) };
      const formula = `(NOPAT ${latest.label} − NOPAT ${result.earlier}) / (invested capital ${latest.label} − invested capital ${result.earlier}), each read as ROIC reads it`;
      return { kind: "value", years: count, id: entry(subject, result.period, percent(result.value), "percent", formula, result.rows, result.sources), value: result.value };
    });
    const three = windows.find((window) => window.years === TRAJECTORY_YEARS)!;
    return {
      kind: "value",
      roic: roicId,
      roiic: windows.map((window) => ({ years: window.years, figure: window.kind === "value" ? { kind: "value", id: window.id } : window.decline })),
      trajectory: three.kind === "value"
        ? { kind: compareRationals(three.value, roic.value) < 0 ? "falling" : "not_falling", roiic: three.id }
        : declined("The ROIC trajectory", { reason_code: three.decline.reason_code, why: `ROIIC over ${YEARS_IN_WORDS[TRAJECTORY_YEARS]} is not computed` }),
    };
  };
  const returnsSection = returns();
  const payoutFigure: ReturnFigure = payout.ok
    ? { kind: "value", id: entry(payout.label, latest.label, percent(payout.value), "percent", payout.formula, payout.rows) }
    : declined("The reinvestment payout", payout);
  const growth: ReturnFigure = (() => {
    if (!roic.ok) return declined("Sustainable growth", { reason_code: roic.reason_code, why: "ROIC is not computed" });
    if (rationalSign(roic.nopat.value) <= 0) {
      return declined("Sustainable growth", fail("nonpositive_denominator", `${latest.label} NOPAT is not positive`));
    }
    const missing = ([["operating cash flow", "operating_cash_flow"], ["capex", "capex"]] as const)
      .filter(([, key]) => !latest.facts.has(key))
      .map(([name]) => name);
    if (missing.length > 0) return declined("Sustainable growth", notOnFile(latest.label, missing));
    const ocf = latest.facts.get("operating_cash_flow")!;
    const capex = latest.facts.get("capex")!;
    if (!oneCurrency([ocf, capex, ...roic.nopat.rows])) {
      return declined("Sustainable growth", fail("incompatible_currency", `${latest.label} cash flow and NOPAT figures are not in one currency`));
    }
    const fcf = subtractRationals(rational(ocf.value)!, rational(capex.value)!)!;
    const reinvestmentRate = subtractRationals(ONE, ratio(fcf, roic.nopat.value))!;
    if (rationalSign(reinvestmentRate) <= 0) {
      return declined("Sustainable growth", fail("incompatible_basis", `${latest.label} free cash flow is at or above NOPAT, so 1 − FCF / NOPAT is no reinvestment rate: levered free cash flow and unlevered NOPAT differ in scope`));
    }
    const value = multiplyRationals(roic.value, reinvestmentRate)!;
    return {
      kind: "value",
      id: entry("Sustainable growth", latest.label, percent(value), "percent", "ROIC × (1 − FCF / NOPAT)", [...roic.rows, ocf, capex], roic.capital.sources),
    };
  })();
  // A payout line filed in a concept scope (#731, #743, #910) is named, so the payout never reads as the reviewed lines'.
  const scoped = payout.ok ? payout.rows.flatMap((row) => (row.concept_scopes?.length ? [figureLabel(row.metric_key, row.concept_scopes)!] : [])) : [];
  const taxBasis = nopat.ok && nopat.taxFloored ? "; tax benefit floored at 0% effective tax" : "";
  return {
    status: "ok",
    data: {
      period: latest.label,
      basis: `NOPAT is ${NOPAT}; invested capital is ${employed.words}, ${employed.average ? "the average of opening and closing balances" : "the closing balance"}${employed.nci ? "" : `, on parent stockholders' equity alone: noncontrolling interest at ${latest.end} is not on file`}; ROIIC is the change in NOPAT over the change in invested capital, earlier years found by end date${taxBasis}${scoped.length > 0 ? `; the reinvestment payout reads ${scoped.join(", ")}` : ""}`,
      nopat: nopatId,
      invested_capital: capitalId,
      returns: returnsSection,
      payout: payoutFigure,
      sustainable_growth: growth,
    },
  };
}

// Operating income taxed at the year's effective rate, income tax expense over pretax income.
function nopatOf(year: Period): Nopat | Why {
  const [name, key] = PRETAX.find(([, metric]) => year.facts.has(metric)) ?? PRETAX[0];
  const lines = [["operating income", "operating_income"], ["income tax expense", "income_tax_expense"], [name, key]] as const;
  const missing = lines.filter(([, metric]) => !year.facts.has(metric)).map(([line]) => line);
  if (missing.length > 0) return notOnFile(year.label, missing);
  const [operating, tax, pretax] = lines.map(([, metric]) => year.facts.get(metric)!) as [FactRow, FactRow, FactRow];
  if (!oneCurrency([operating, tax, pretax])) return fail("incompatible_currency", `${year.label} operating income, income tax expense and ${name} are not in one currency`);
  const before = rational(pretax.value)!;
  if (rationalSign(before) <= 0) return fail("nonpositive_denominator", `${year.label} ${name} is not positive, so it has no effective tax rate`);
  const rawRate = ratio(rational(tax.value)!, before);
  if (compareRationals(rawRate, ONE) > 0) return fail("tax_rate_out_of_range", `${year.label} income tax expense exceeds ${name}`);
  const taxFloored = rationalSign(rawRate) < 0;
  const rate = taxFloored ? ZERO : rawRate;
  const operatingValue = rational(operating.value)!;
  const value = taxFloored ? operatingValue : multiplyRationals(operatingValue, subtractRationals(ONE, rate)!)!;
  return { ok: true, value, rate, rawRate, taxFloored, pretax: name, rows: [operating, tax, pretax] };
}

// Invested capital at a balance date, its debt and cash read as net cash reads them, with noncontrolling interest when `nci`.
function capitalAt(read: CompanyRead, rows: ReadonlyArray<FactRow>, end: IsoDate, nci: boolean): (Amount & Readonly<{ sums: ReadonlyArray<BalanceSum> }>) | Why {
  const balances = balancesAt(rows, end);
  const equity = balances.get("total_equity");
  if (equity === undefined) return fail("missing_input", `stockholders' equity at ${end} is not on file`);
  const minority = balances.get("noncontrolling_interest");
  // Unfiled is not zero: a year without it would put a different capital base under ROIIC's change.
  if (nci && minority === undefined) return fail("missing_input", `noncontrolling interest at ${end} is not on file, so invested capital there is not on the latest year's basis`);
  const equities = nci ? [equity, minority!] : [equity];
  const debtRow = balances.get("total_debt");
  if (balances.has("marketable_securities") && !balances.has("marketable_securities_current")) {
    return fail("missing_input", `marketable securities at ${end} are filed as one total, so their current part is not known`);
  }
  const cash = balanceSum(balances, "cash", rows, end, read.balance_presence, undefined, NONCURRENT_CASH);
  const debt: BalanceSumResult = debtRow
    ? { status: "ok", value: rational(debtRow.value)!, rows: [debtRow], absent: [], leases: [] }
    : balanceSum(balances, "debt", rows, end, read.balance_presence, read.balance_faces);
  if (cash.status !== "ok") return sumFailure("cash", end, cash);
  if (debt.status !== "ok") return sumFailure("total debt", end, debt);
  const used = [...equities, ...debt.rows, ...cash.rows];
  if (!oneCurrency(used)) return fail("incompatible_currency", `stockholders' equity, debt and cash at ${end} are not in one currency`);
  const equityValue = equities.reduce((sum, row) => addRationals(sum, rational(row.value)!)!, ZERO);
  return { ok: true, value: subtractRationals(addRationals(equityValue, debt.value)!, cash.value)!, rows: used, sums: [cash, debt] };
}

function sumFailure(side: string, end: IsoDate, sum: Exclude<BalanceSumResult, BalanceSum>): Why {
  if (sum.status === "missing") return fail("missing_input", `${side} at ${end} is not on file`);
  switch (sum.reason) {
    case "debt_withheld":
      return fail("absence_unverified", sum.text);
    case "conflict":
      return fail("conflicting_evidence", `the ${side} lines at ${end} conflict or overlap, so they cannot be summed`);
    case "mixed_currency":
      return fail("incompatible_currency", `the ${side} lines at ${end} are in different currencies`);
    case "missing":
      return fail("missing_input", `a ${side} line reported before is missing or ineligible at ${end}, so it cannot be read as zero`);
  }
}

/**
 * The invested capital a fiscal year employs: the average of its opening and closing balances when the
 * latest year's opening one is certified, else its closing balance, with noncontrolling interest when the
 * latest balance sheet's is on file. One basis for every year, so ROIIC and ROIC compare exactly: ROIIC
 * over a window below ROIC means ROIC fell over it.
 */
function capitalBasis(read: CompanyRead, rows: ReadonlyArray<FactRow>, latestEnd: IsoDate): CapitalBasis {
  // ponytail: no 10-K proof can show a face has no NCI line yet (balance_line_absences covers cash and debt
  // components only), so an unfiled one is never read as zero; recording that proof is the upgrade.
  const nci = balancesAt(rows, latestEnd).has("noncontrolling_interest");
  const words = nci ? CAPITAL_WITH_NCI : CAPITAL;
  const balanceDates = [...new Set(rows.flatMap((row) =>
    (row.metric_key === "total_equity" && row.period_end !== null && (row.period_kind === "point" || row.period_kind === "fiscal_y") ? [row.period_end] : [])))]
    .sort((a, b) => b.localeCompare(a));
  const closing = (end: IsoDate): Capital | Why => {
    const at = capitalAt(read, rows, end, nci);
    if (!at.ok) return at;
    const proven = provenAbsent(`${words} at ${end}`, at.sums);
    return { ...at, label: `Invested capital at ${end}`, formula: proven.formula, sources: proven.sources };
  };
  const averaged = (end: IsoDate): Capital | Why => {
    const opening = balanceDates.find((date) => endsStepsApart(end, date, 12));
    if (opening === undefined) return fail("missing_input", `no balance sheet a year before ${end} is on file`);
    const start = capitalAt(read, rows, opening, nci);
    if (!start.ok) return start;
    const close = capitalAt(read, rows, end, nci);
    if (!close.ok) return close;
    if (!oneCurrency([...start.rows, ...close.rows])) return fail("incompatible_currency", `the balances at ${opening} and at ${end} are not in one currency`);
    const proven = provenAbsent(`(${words}) at ${opening} and at ${end}, averaged`, [...start.sums, ...close.sums]);
    return {
      ok: true, value: ratio(addRationals(start.value, close.value)!, TWO), rows: [...close.rows, ...start.rows],
      label: `Invested capital (average of ${opening} and ${end} balances)`, formula: proven.formula, sources: proven.sources,
    };
  };
  const average = averaged(latestEnd).ok;
  return { average, nci, words, at: average ? averaged : closing };
}

const roicFormula = (roic: Roic) => `NOPAT / invested capital; NOPAT = ${nopatFormula(roic.nopat)}; invested capital = ${roic.capital.formula}`;

export type YearRoic =
  | Readonly<{ ok: true; percent: ExactRational; formula: string; rows: ReadonlyArray<FactRow>; sources: ReadonlyArray<string> }>
  | Readonly<{ ok: false; reason_code: DeclineCode; why: string }>;

/** Each fiscal year's ROIC in percent, newest first, on the capital basis the section's ROIC uses, so the latest is the section's. */
export function roicHistory(read: CompanyRead, rows: ReadonlyArray<FactRow>, years: ReadonlyArray<Period>): YearRoic[] {
  if (years.length === 0) return [];
  const employed = capitalBasis(read, rows, years[0]!.end);
  return years.map((year) => {
    const roic = roicOf(year, nopatOf(year), employed.at(year.end));
    return roic.ok ? { ok: true, percent: percent(roic.value), formula: roicFormula(roic), rows: roic.rows, sources: roic.capital.sources } : roic;
  });
}

function roicOf(year: Period, nopat: Nopat | Why, capital: Capital | Why): Roic | Why {
  if (!nopat.ok || !capital.ok) {
    const failures = [nopat, capital].filter((part): part is Why => !part.ok);
    return fail(failures[0]!.reason_code, failures.map((part) => part.why).join("; and "));
  }
  if (rationalSign(capital.value) <= 0) return fail("nonpositive_denominator", `invested capital for ${year.label} is not positive`);
  if (!oneCurrency([...nopat.rows, ...capital.rows])) return fail("incompatible_currency", `${year.label} NOPAT and invested capital are not in one currency`);
  return { ok: true, value: ratio(nopat.value, capital.value), rows: [...nopat.rows, ...capital.rows], nopat, capital };
}

// The change in NOPAT over the change in invested capital, from the fiscal year ending `years` before the latest.
function roiicOf(
  latest: Period,
  years: number,
  roic: Roic,
  earlier: Period | undefined,
  employedAt: (end: IsoDate) => Capital | Why,
): (Amount & Readonly<{ period: string; earlier: string; sources: ReadonlyArray<string> }>) | Why {
  if (earlier === undefined) return fail("missing_input", `no fiscal year ending ${YEARS_IN_WORDS[years]} before ${latest.label} is on file`);
  const nopat = nopatOf(earlier);
  if (!nopat.ok) return nopat;
  const capital = employedAt(earlier.end);
  if (!capital.ok) return capital;
  if (rationalSign(capital.value) <= 0) return fail("nonpositive_denominator", `invested capital for ${earlier.label} is not positive`);
  const rows = [...roic.rows, ...nopat.rows, ...capital.rows];
  if (!oneCurrency(rows)) return fail("incompatible_currency", `${earlier.label} and ${latest.label} figures are not in one currency`);
  const change = subtractRationals(roic.capital.value, capital.value)!;
  const deltaNopat = subtractRationals(roic.nopat.value, nopat.value)!;
  if (rationalSign(change) <= 0) {
    if (rationalSign(deltaNopat) > 0) {
      return fail("capital_light_expansion", `${rationalSign(change) < 0 ? "invested capital shrank" : "invested capital did not grow"} while NOPAT grew from ${earlier.label} to ${latest.label} (capital-light expansion)`);
    }
    return fail("nonpositive_denominator", `invested capital did not grow from ${earlier.label} to ${latest.label}`);
  }
  if (compareRationals(change, multiplyRationals(capital.value, MIN_CAPITAL_GROWTH)!) < 0) {
    return fail("small_capital_change", `invested capital grew less than 5% from ${earlier.label} to ${latest.label}, too little for a return on the change to mean anything`);
  }
  return {
    ok: true, value: ratio(deltaNopat, change), rows, period: `${earlier.label} to ${latest.label}`, earlier: earlier.label,
    sources: [...new Set([...roic.capital.sources, ...capital.sources])],
  };
}

// Capital return payout against free cash flow, all from the year's cash flow statement.
function payoutOf(year: Period): Payout | Why {
  const missingCash = ([["operating cash flow", "operating_cash_flow"], ["capex", "capex"]] as const)
    .filter(([, key]) => !year.facts.has(key))
    .map(([name]) => name);
  if (missingCash.length > 0) return notOnFile(year.label, missingCash);
  const ocf = year.facts.get("operating_cash_flow")!;
  const capex = year.facts.get("capex")!;
  const dividends = year.facts.get("dividends_paid");
  const buybacks = year.facts.get("share_repurchases");
  if (dividends === undefined && buybacks === undefined) {
    return notOnFile(year.label, ["dividends paid", "share repurchases"]);
  }
  const capitalReturns = [dividends, buybacks].filter((row): row is FactRow => row !== undefined);
  const used = [...capitalReturns, ocf, capex];
  if (!oneCurrency(used)) return fail("incompatible_currency", `${year.label} cash flow figures are not in one currency`);
  const fcf = subtractRationals(rational(ocf.value)!, rational(capex.value)!)!;
  if (rationalSign(fcf) <= 0) return fail("nonpositive_denominator", `${year.label} free cash flow is not positive`);
  if (dividends !== undefined && buybacks !== undefined) {
    return {
      ok: true,
      value: ratio(addRationals(rational(dividends.value)!, rational(buybacks.value)!)!, fcf),
      rows: used,
      label: "Reinvestment payout",
      formula: "(dividends paid + share repurchases) / (operating cash flow − capex)",
    };
  }
  if (buybacks !== undefined) {
    return {
      ok: true,
      value: ratio(rational(buybacks.value)!, fcf),
      rows: used,
      label: "Share repurchases / FCF (dividends not on file)",
      formula: "share repurchases / (operating cash flow − capex); dividends paid not on file",
    };
  }
  return {
    ok: true,
    value: ratio(rational(dividends!.value)!, fcf),
    rows: used,
    label: "Dividends paid / FCF (share repurchases not on file)",
    formula: "dividends paid / (operating cash flow − capex); share repurchases not on file",
  };
}

/** The section as the writer reads it: each value with its tag, each figure not computed with its reason. */
export function returnsOnCapitalMarkdown(data: ReturnsOnCapital, named: (id: string) => string, tagged: (id: string) => string | null): string[] {
  const line = (figure: ReturnFigure) => `- ${figure.kind === "value" ? named(figure.id) : figure.text}`;
  const out = [`### Returns on capital, ${data.period}`, ...[data.nopat, data.invested_capital].flatMap((id) => (id === null ? [] : [`- ${named(id)}`]))];
  const returns = data.returns;
  if (returns.kind === "declined") {
    out.push(`- ${returns.text}`);
  } else {
    const trajectory = returns.trajectory;
    const over = `ROIIC over ${YEARS_IN_WORDS[TRAJECTORY_YEARS]}`;
    out.push(`- ${named(returns.roic)}`, ...returns.roiic.map(({ figure }) => line(figure)), trajectory.kind === "declined"
      ? `- ${trajectory.text}`
      : trajectory.kind === "falling"
        ? `- ${over} ${tagged(trajectory.roiic)} is below ROIC ${tagged(returns.roic)}: returns on new capital are below the current return, so ROIC is falling.`
        : `- ${over} ${tagged(trajectory.roiic)} is at or above ROIC ${tagged(returns.roic)}: returns on new capital are not below the current return, so ROIC is not falling.`);
  }
  out.push(line(data.payout), line(data.sustainable_growth), `- Basis: ${data.basis}.`);
  return out;
}
