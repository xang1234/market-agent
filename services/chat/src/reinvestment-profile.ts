// Reinvestment profile (#930): how much of operating cash flow goes back into the business, whether capex runs above D&A,
// and whether buybacks shrink the diluted share count, only offset dilution or fall short of it, from filed 10-K figures with exact
// arithmetic. Years are consecutive by end date and totals are sums over sums. The payout share of FCF (returns-on-capital.ts)
// and the SBC share of FCF (the fiscal-year rows) are referenced by entry, never recomputed. A figure not computed says why.
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { endsStepsApart } from "../../financial-core/src/periods.ts";
import { addRationals, divideRationals, multiplyRationals, rationalFromDecimal, rationalSign, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { rational, YEARS_SHOWN, type Book, type Company, type FactRow, type Period, type SectionStatus, type SplitBasis } from "./dossier.ts";
import type { ReturnFigure } from "./returns-on-capital.ts";

type DeclineCode = "missing_input" | "incompatible_currency" | "incompatible_definition" | "nonpositive_denominator" | "split_history_unverified" | "incompatible_basis";
export type ProfileDecline = Readonly<{ kind: "declined"; reason_code: DeclineCode; text: string }>;
export type ProfileFigure = Readonly<{ kind: "value"; id: string }> | ProfileDecline;

// One capex ratio for each consecutive fiscal year ending at the latest, newest first, and its sum over sum across the
// leading years that share the latest's currency and concepts.
export type CapexRatio = Readonly<{ name: string; years: ReadonlyArray<Readonly<{ period: string; figure: ProfileFigure }>>; total: ProfileFigure }>;
export type BuybackReading = "net_shrink" | "offset_only" | "dilution_exceeded" | "shrink_without_buybacks" | "no_buybacks";
// Entry ids: the diluted share count's change from the year `years` before the latest, and the buybacks of the `years` years since over their FCF.
export type BuybackWindow = Readonly<{ years: number; figure: Readonly<{ kind: "value"; shares: string; buybacks: string; reading: BuybackReading }> | ProfileDecline }>;
export type ReinvestmentProfile = Readonly<{
  period: string;
  capex: ReadonlyArray<CapexRatio>;
  // One decline when the split history cannot put share counts on one basis.
  buybacks: ReadonlyArray<BuybackWindow> | ProfileDecline;
  // The latest fiscal year's SBC as % of FCF entry, and returns on capital's reinvestment payout.
  sbc_share: ProfileFigure;
  payout: ReturnFigure;
  // The label of each line read in a concept scope (#731, #743, #910).
  scopes: ReadonlyArray<string>;
}>;

export type ProfileInput = Readonly<{
  // Fiscal years, newest first, one per end date.
  years: ReadonlyArray<Period>;
  company: Company;
  book: Book;
  basis: SplitBasis;
  // The latest fiscal year's row entry, absent when the row could not compute it.
  sbc_share: string | undefined;
  payout: ReturnFigure;
}>;

// Capex over each base: the base line, and how the ratio shows.
const RATIOS = [
  { name: "Capex / OCF", base: ["OCF", "operating_cash_flow"], unit: "percent" },
  { name: "Capex / D&A", base: ["D&A", "depreciation_and_amortization"], unit: "multiple" },
] as const;
const BUYBACK_YEARS = [1, 3, 5] as const;
const FLOWS = [["share repurchases", "share_repurchases"], ["operating cash flow", "operating_cash_flow"], ["capex", "capex"]] as const;
const YEARS_IN_WORDS: Readonly<Record<number, string>> = { 1: "a year", 2: "two years", 3: "three years", 4: "four years", 5: "five years" };
const READINGS: Readonly<Record<BuybackReading, string>> = {
  net_shrink: "the share count fell, a net shrink",
  offset_only: "the share count held flat, so the buybacks only offset dilution",
  dilution_exceeded: "the share count rose despite buybacks, so dilution exceeded them",
  shrink_without_buybacks: "the share count fell while buybacks are filed as zero, so the fall is not from buybacks",
  no_buybacks: "buybacks are filed as zero and the share count did not fall",
};
// The reading by whether the share count fell, held or rose, then whether buybacks were filed above zero: every case.
const READING: Readonly<Record<"fell" | "held" | "rose", Readonly<Record<"bought" | "none", BuybackReading>>>> = {
  fell: { bought: "net_shrink", none: "shrink_without_buybacks" },
  held: { bought: "offset_only", none: "no_buybacks" },
  rose: { bought: "dilution_exceeded", none: "no_buybacks" },
};
const COUNT = { [-1]: "fell", 0: "held", 1: "rose" } as const;
const ONE = rationalFromDecimal({ coefficient: 1n, scale: 0 })!;
const HUNDRED = rationalFromDecimal({ coefficient: 100n, scale: 0 })!;

type Why = Readonly<{ ok: false; reason_code: DeclineCode; why: string }>;
type Ratio = Readonly<{ ok: true; capex: ExactRational; base: ExactRational; rows: ReadonlyArray<FactRow> }>;

const fail = (reason_code: DeclineCode, why: string): Why => ({ ok: false, reason_code, why });
const declined = (subject: string, failure: Pick<Why, "reason_code" | "why">): ProfileDecline =>
  ({ kind: "declined", reason_code: failure.reason_code, text: `${subject} is not computed: ${failure.why}.` });
const valueOf = (row: FactRow) => rational(row.value)!;
const sum = (values: ReadonlyArray<ExactRational>) => values.reduce((total, next) => addRationals(total, next)!);
const ratio = (numerator: ExactRational, denominator: ExactRational, unit: "percent" | "multiple") =>
  unit === "percent" ? multiplyRationals(divideRationals(numerator, denominator)!, HUNDRED)! : divideRationals(numerator, denominator)!;
const currencyOf = (row: FactRow) => (row.currency ?? "").trim().toUpperCase();
const oneCurrency = (rows: ReadonlyArray<FactRow>) => new Set(rows.map(currencyOf)).size <= 1;
// The lines' currencies and concept scopes, so a sum across years never adds two currencies or two concepts.
const signature = (rows: ReadonlyArray<FactRow>) => rows.map((row) => `${row.metric_key}:${currencyOf(row)}:${[...(row.concept_scopes ?? [])].sort().join(",")}`).join("|");
const notOnFile = (lines: ReadonlyArray<string>) => fail("missing_input", `${lines.join(", ")} ${lines.length === 1 ? "is" : "are"} not on file`);
const span = (first: Period, last: Period) => (first === last ? last.label : `${first.label} to ${last.label}`);

/** The section from a company's fiscal years, newest first. */
export function reinvestmentProfile(input: ProfileInput): SectionStatus<ReinvestmentProfile> {
  const { years, company, book, basis } = input;
  const latest = years[0];
  if (latest === undefined) return { status: "not_on_file" };
  // The fiscal year ending `step` years before the latest, by end date.
  const back = (step: number) => (step === 0 ? latest : years.find((year) => endsStepsApart(latest.end, year.end, 12 * step)));
  const scopes = new Set<string>();
  const entry = (label: string, period: string, value: ExactRational, unit: "percent" | "multiple", formula: string, operands: ReadonlyArray<FactRow>) => {
    for (const row of operands) if (row.concept_scopes?.length) scopes.add(figureLabel(row.metric_key, row.concept_scopes)!);
    return book.derived({ company, label, period, period_end: latest.end, value, unit, formula, primary: null, operands });
  };

  const window: Period[] = [];
  for (let step = 0; step < YEARS_SHOWN; step += 1) {
    const year = back(step);
    if (year === undefined) break;
    window.push(year);
  }
  const capex = RATIOS.map(({ name, base, unit }): CapexRatio => {
    const [baseName, baseKey] = base;
    const ratios = window.map((year): Ratio | Why => {
      const missing = [["capex", "capex"], base].filter(([, metric]) => !year.facts.has(metric)).map(([line]) => line);
      if (missing.length > 0) return notOnFile(missing);
      const rows = [year.facts.get("capex")!, year.facts.get(baseKey)!] as const;
      if (!oneCurrency(rows)) return fail("incompatible_currency", `capex and ${baseName} are not in one currency`);
      if (rationalSign(valueOf(rows[1])) <= 0) return fail("nonpositive_denominator", `${baseName} is not positive`);
      return { ok: true, capex: valueOf(rows[0]), base: valueOf(rows[1]), rows };
    });
    const figures = ratios.map((result, at) => {
      const period = window[at]!.label;
      const figure: ProfileFigure = result.ok
        ? { kind: "value", id: entry(name, period, ratio(result.capex, result.base, unit), unit, `capex / ${baseName}`, result.rows) }
        : { kind: "declined", reason_code: result.reason_code, text: `not computed: ${result.why}` };
      return { period, figure };
    });
    // The leading years whose ratio is computed in the latest's currencies and concepts.
    const first = ratios[0]!;
    const breaks = ratios.findIndex((result) => !result.ok || (first.ok && signature(result.rows) !== signature(first.rows)));
    const run = (breaks === -1 ? ratios : ratios.slice(0, breaks)) as Ratio[];
    const total = (): ProfileFigure => {
      const subject = `${name} summed over consecutive years`;
      if (run.length >= 2) {
        const summed = span(window[run.length - 1]!, latest);
        return { kind: "value", id: entry(`${name}, sum over sum`, summed, ratio(sum(run.map((year) => year.capex)), sum(run.map((year) => year.base)), unit), unit,
          `Σ capex / Σ ${baseName}, ${summed}`, run.flatMap((year) => year.rows)) };
      }
      const blocker = ratios[run.length];
      const label = window[run.length]?.label;
      if (blocker === undefined) return declined(subject, fail("missing_input", `no fiscal year ending ${YEARS_IN_WORDS[run.length]} before ${latest.label} is on file`));
      if (!blocker.ok) return declined(subject, { reason_code: blocker.reason_code, why: `${label} ${blocker.why}` });
      return declined(subject, oneCurrency([...blocker.rows, ...run[0]!.rows])
        ? fail("incompatible_definition", `${label} capex or ${baseName} is filed under another concept than ${latest.label}'s`)
        : fail("incompatible_currency", `${label} and ${latest.label} are not in one currency`));
    };
    return { name, years: figures, total: total() };
  });

  const buybacks = (): ReinvestmentProfile["buybacks"] => {
    if (basis.splits === null) {
      return declined("Buyback effectiveness", fail("split_history_unverified", "the split history is not verified through the cutoff, so diluted share counts cannot be put on one share basis"));
    }
    return BUYBACK_YEARS.map((count): BuybackWindow => {
      const not = (failure: Why) => ({ years: count, figure: declined(`Buyback effectiveness over ${count === 1 ? "1 year" : `${count} years`}`, failure) });
      const spanned = Array.from({ length: count + 1 }, (_, step) => back(step));
      const gap = spanned.indexOf(undefined);
      if (gap !== -1) return not(fail("missing_input", `no fiscal year ending ${YEARS_IN_WORDS[gap]} before ${latest.label} is on file`));
      const periods = spanned as Period[];
      const earlier = periods[count]!;
      const summed = periods.slice(0, count);
      const missing = [
        ...[latest, earlier].flatMap((year) => (year.facts.has("weighted_average_diluted_shares") ? [] : [`${year.label} diluted shares`])),
        ...summed.flatMap((year) => FLOWS.filter(([, metric]) => !year.facts.has(metric)).map(([line]) => `${year.label} ${line}`)),
      ];
      if (missing.length > 0) return not(notOnFile(missing));
      const flows = summed.map((year) => FLOWS.map(([, metric]) => year.facts.get(metric)!) as [FactRow, FactRow, FactRow]);
      const cash = flows.flat();
      if (!oneCurrency(cash)) return not(fail("incompatible_currency", "the buyback and free cash flow figures are not in one currency"));
      if (new Set(flows.map(signature)).size > 1) {
        return not(fail("incompatible_definition", "share repurchases, operating cash flow or capex is filed under different concepts across the years summed"));
      }
      const shareRows = [latest, earlier].map((year) => year.facts.get("weighted_average_diluted_shares")!);
      const restated = shareRows.map((row) => basis.restateFact(row, "share_count_average")).flatMap((figure) => (figure.status === "ok" ? [figure.value] : []));
      if (restated.length < 2) return not(fail("incompatible_basis", "a diluted share count has no verifiable as-filed split basis"));
      const [now, then] = restated as [ExactRational, ExactRational];
      if (rationalSign(then) <= 0) return not(fail("nonpositive_denominator", `${earlier.label} diluted shares are not positive`));
      const repurchased = sum(flows.map(([bought]) => valueOf(bought)));
      const fcf = sum(flows.map(([, ocf, spent]) => subtractRationals(valueOf(ocf), valueOf(spent))!));
      const years = span(summed.at(-1)!, latest);
      if (rationalSign(fcf) <= 0) return not(fail("nonpositive_denominator", `free cash flow ${years} is not positive`));
      const change = multiplyRationals(subtractRationals(divideRationals(now, then)!, ONE)!, HUNDRED)!;
      return {
        years: count,
        figure: {
          kind: "value",
          shares: entry("Diluted share count change", `${earlier.label} to ${latest.label}`, change, "percent",
            `diluted shares ${latest.label} / diluted shares ${earlier.label} − 1, each on the cutoff's split basis`, shareRows),
          buybacks: entry("Buybacks as % of FCF", years, ratio(repurchased, fcf, "percent"), "percent", `Σ share repurchases / Σ (operating cash flow − capex), ${years}`, cash),
          reading: READING[COUNT[rationalSign(change)]][rationalSign(repurchased) > 0 ? "bought" : "none"],
        },
      };
    });
  };

  return {
    status: "ok",
    data: { period: latest.label, capex, buybacks: buybacks(), sbc_share: sbcShare(latest, input.sbc_share), payout: input.payout, scopes: [...scopes] },
  };
}

// The fiscal-year row's SBC as % of FCF (dossier.ts periodRow), or why that row has none.
function sbcShare(latest: Period, id: string | undefined): ProfileFigure {
  if (id !== undefined) return { kind: "value", id };
  const subject = `${latest.label} SBC as % of FCF`;
  const sbc = latest.facts.get("stock_based_compensation") ?? latest.facts.get("stock_based_compensation_expense");
  const [ocf, capex] = [latest.facts.get("operating_cash_flow"), latest.facts.get("capex")];
  const missing = ([["SBC", sbc], ["operating cash flow", ocf], ["capex", capex]] as const).filter(([, row]) => row === undefined).map(([line]) => line);
  if (sbc === undefined || ocf === undefined || capex === undefined) return declined(subject, notOnFile(missing));
  if (ocf.concept_scopes?.length || capex.concept_scopes?.length) return declined(subject, fail("incompatible_definition", "free cash flow is read in a concept scope, so SBC is not set against it"));
  if (!oneCurrency([sbc, ocf, capex])) return declined(subject, fail("incompatible_currency", "SBC and free cash flow are not in one currency"));
  return declined(subject, fail("nonpositive_denominator", "free cash flow is not positive"));
}

/** The section as the writer reads it: each value with its tag, each figure not computed with its reason. */
export function reinvestmentProfileMarkdown(data: ReinvestmentProfile, named: (id: string) => string, tagged: (id: string) => string | null): string[] {
  const shown = (figure: ProfileFigure | ReturnFigure) => (figure.kind === "value" ? named(figure.id) : figure.text);
  const out = [`### Reinvestment profile, ${data.period}`];
  for (const row of data.capex) {
    // Adjacent years not computed for one reason read as one range, oldest first, as consecutive years allow.
    const runs: Array<{ periods: string[]; text: string; value: boolean }> = [];
    for (const { period, figure } of row.years) {
      const text = figure.kind === "value" ? tagged(figure.id)! : figure.text;
      const last = runs.at(-1);
      if (figure.kind === "declined" && last && !last.value && last.text === text) last.periods.push(period);
      else runs.push({ periods: [period], text, value: figure.kind === "value" });
    }
    const years = runs.map(({ periods, text }) => `${periods.length === 1 ? periods[0] : `${periods.at(-1)} to ${periods[0]}`} ${text}`);
    // With no year computed, the sum's decline repeats the years'.
    out.push(`- ${row.name}: ${years.join("; ")}${runs.some((run) => run.value) ? `; ${shown(row.total)}` : ""}`);
  }
  if ("kind" in data.buybacks) out.push(`- ${data.buybacks.text}`);
  else {
    for (const { years, figure } of data.buybacks) {
      out.push(figure.kind === "declined" ? `- ${figure.text}` : `- Over ${years === 1 ? "1 year" : `${years} years`}: ${named(figure.shares)}; ${named(figure.buybacks)}; ${READINGS[figure.reading]}.`);
    }
  }
  out.push(`- ${shown(data.sbc_share)}; ${shown(data.payout)}`);
  out.push("- Basis: consecutive fiscal years by end date, sums over sums; diluted shares are weighted averages on the cutoff's split basis.");
  if (data.scopes.length > 0) out.push(`- Lines read in a concept scope: ${data.scopes.join("; ")}.`);
  return out;
}
