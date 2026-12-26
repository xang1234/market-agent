// compute_valuation: a reverse DCF and value-per-share
// sensitivity on the inputs a turn's dossier already read, with no model call
// and no database read. Every number is the valuation model's
// (financial-core/valuation-model.ts) in exact rationals; an input that is not
// on file, or a model outcome, is a typed decline that shows no number.

import { readdirSync, readFileSync } from "node:fs";

import { canonicalDecimalString, parseFinancialDecimal } from "../../financial-core/src/exact-decimal.ts";
import {
  BASE_RATE_OUTCOMES,
  BASE_RATE_POINT_PLACES,
  growthBaseRate,
  growthBaseRatesAsOf,
  newestArchiveFirst,
  parseGrowthBaseRates,
  type BaseRate,
  type BaseRateOutcome,
  type GrowthBaseRates,
} from "../../financial-core/src/growth-base-rates.ts";
import { addRationals, compareRationals, divideRationals, multiplyRationals, rationalFromDecimal, rationalSign, roundRational, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { requiredGrowth, todaysMultiple, valuePerShare, type ValuationInputs, type ValueParts } from "../../financial-core/src/valuation-model.ts";
import { fixed } from "../../financial-core/src/value-text.ts";
import type { TurnDossier } from "./dossier.ts";

/** A company's valuation inputs as the dossier read them, each exact decimal text. */
export type ValuationInputsText = Readonly<{
  call_date: string;
  listing_timezone: string;
  // The latest fiscal year's operating cash flow less capex, USD.
  free_cash_flow: string;
  fcf_period_end: string;
  // The same year's revenue: the base rate's size bucket.
  revenue: string;
  // Restated to the cutoff's split basis.
  shares: string;
  net_cash: string;
  price: string;
  price_date: string;
  currency: string;
  reporting_currency: string;
  // The same fiscal year's stock-based compensation in the price's currency, when on file and non-negative (ADR 0006 default dilution).
  stock_based_compensation?: string;
  // A frozen data mode's turn (the golden dataset): its base rates may read the pinned table, though newer than call_date.
  frozen: boolean;
}>;

// The table a base rate read, and the windows behind its count.
export type BaseRateProvenance = Readonly<{
  table_sha256: string;
  archive_date: string;
  start_years: Readonly<{ first: number; last: number }>;
  horizon_years: number;
  // Windows at this revenue scale whose filer stopped filing before the last year: not counted in n.
  ended_early: number;
  // Total windows at this revenue scale excluded from n across all outcome categories.
  excluded: number;
  // Per-reason counts of windows excluded from n.
  outcomes: Readonly<Record<BaseRateOutcome, number>>;
  // Of the n, the windows that ended at or below zero, counted at -100%.
  non_positive_end: number;
  // A filer starts a window in each start year, so its windows share years.
  overlapping_windows: true;
  // The archive is dated after call_date: a frozen golden turn reads the pinned table.
  pinned_after_cutoff?: true;
}>;

type TableDecline = Readonly<{ kind: "declined"; reason_code: "no_table" | "no_table_by_cutoff"; text: string }>;
type TableAsOf = Readonly<{ kind: "table"; table: GrowthBaseRates; pinned_after_cutoff: boolean }> | TableDecline;

export type BaseRateResult =
  | (Readonly<{ kind: "value"; bucket: string; n: number; at_or_above: number; growth: string }> & BaseRateProvenance)
  | Readonly<{ kind: "declined"; reason_code: "no_bucket" | "thin_bucket" | TableDecline["reason_code"]; text: string }>;

// The growth the price requires with the exit multiple moved off today's.
export type ExitSensitivity =
  | Readonly<{ kind: "value"; scale: string; exit_multiple: ExactRational; required_growth: ExactRational }>
  | Readonly<{ kind: "declined"; scale: string; exit_multiple: ExactRational; outcome: string; reason_code: string | null; text: string }>;

// Year-5 FCF at the required growth over year-5 revenue at the median five-year revenue growth of filers at this revenue scale.
export type ImpliedFcfMargin =
  | (Readonly<{ kind: "value"; margin: ExactRational; revenue_growth: ExactRational; bucket: string; n: number }> & BaseRateProvenance)
  | Readonly<{ kind: "declined"; reason_code: "no_bucket" | "thin_bucket" | TableDecline["reason_code"] | "numeric_limit_exceeded"; text: string }>;

// The perpetual FCF growth an exit multiple implies at the required return (ADR 0006's diagnostic row).
export type TerminalGrowth =
  | Readonly<{ kind: "value"; growth: ExactRational; above_long_run_cap: boolean; at_or_above_required_return: boolean }>
  | Readonly<{ kind: "declined"; reason_code: "non_positive_base"; text: string }>;

export type ReverseDcf =
  | Readonly<{
    kind: "value"; inputs: ValuationInputsText; todays_multiple: ExactRational; required_growth: ExactRational; base_rate: BaseRateResult;
    // V's three terms per share at the required growth: they sum to the value there exactly.
    parts: ValueParts;
    exit_sensitivity: ReadonlyArray<ExitSensitivity>;
    implied_fcf_margin: ImpliedFcfMargin;
    // At today's multiple.
    terminal_growth: TerminalGrowth;
    // The annual share change d the solve applied, and why.
    share_change: ShareChange;
  }>
  | Readonly<{ kind: "declined"; outcome: string; reason_code: string | null; text: string }>;

const ZERO = exact("0")!;
const ONE = exact("1")!;
const HUNDRED = exact("100")!;
// ADR 0005's long-run growth cap.
const LONG_RUN_GROWTH_CAP = exact("0.04")!;

/** g = (r·X − 1) / (X + 1): the Gordon perpetuity X = (1 + g) / (r − g) solved for g, flagged above the 4% cap or at or above r. */
export function impliedTerminalGrowth(exitMultiple: ExactRational, requiredReturn: ExactRational): TerminalGrowth {
  if (rationalSign(exitMultiple) <= 0 || rationalSign(requiredReturn) <= 0) {
    return { kind: "declined", reason_code: "non_positive_base", text: "Implied perpetual growth needs an exit multiple and a required return above 0." };
  }
  const growth = divideRationals(subtractRationals(multiplyRationals(requiredReturn, exitMultiple)!, ONE)!, addRationals(exitMultiple, ONE)!)!;
  return {
    kind: "value", growth,
    above_long_run_cap: compareRationals(growth, LONG_RUN_GROWTH_CAP) > 0,
    // ponytail: g = r − (1 + r) / (X + 1) < r whenever X > 0 and r > 0, so this guard never fires on a value the decline above lets through.
    at_or_above_required_return: compareRationals(growth, requiredReturn) >= 0,
  };
}

/** How an implied perpetual growth stands against the 4% cap and the required return (`returnText`, e.g. "10%"). */
export function terminalGrowthStanding(growth: Pick<Extract<TerminalGrowth, { kind: "value" }>, "above_long_run_cap" | "at_or_above_required_return">, returnText: string, shown?: string): string {
  const beforeRounding = growth.above_long_run_cap && shown === "4.00%" ? " before rounding" : "";
  const atReturn = growth.at_or_above_required_return ? ` and at or above the ${returnText} required return, where a perpetuity has no finite value` : "";
  return `${growth.above_long_run_cap ? "above" : "not above"} the 4% long-run growth cap${beforeRounding}${atReturn}`;
}

// The exit multiple 25% either side of today's (#905).
const EXIT_SCALES = ["0.75", "1.25"] as const;

function exact(text: string): ExactRational | null {
  const parsed = parseFinancialDecimal(text);
  return parsed.ok ? rationalFromDecimal(parsed.value) : null;
}

function modelInputs(text: ValuationInputsText, requiredReturn: ExactRational): ValuationInputs | null {
  const [fcf, shares, netCash, price] = [text.free_cash_flow, text.shares, text.net_cash, text.price].map(exact);
  if (!fcf || !shares || !netCash || !price) return null;
  return {
    call_date: text.call_date,
    listing_timezone: text.listing_timezone,
    free_cash_flow: fcf,
    period_end: text.fcf_period_end,
    shares,
    net_cash: netCash,
    price,
    price_date: text.price_date,
    currency: { reporting: text.reporting_currency, price: text.currency },
    required_return: requiredReturn,
  };
}

type GrowthBaseRateArchive = Readonly<{ tables: ReadonlyArray<GrowthBaseRates>; current: string }>;
let committed: GrowthBaseRateArchive | undefined;

/** Every table in financial-core's data/growth-base-rates/ that parses, newest archive first, and the one CURRENT names; read once. */
export function committedGrowthBaseRates(): GrowthBaseRateArchive {
  if (committed === undefined) {
    const directory = new URL("../../financial-core/data/growth-base-rates/", import.meta.url);
    committed = {
      tables: readdirSync(directory).filter((name) => name.endsWith(".json"))
        .map((name) => parseGrowthBaseRates(readFileSync(new URL(name, directory), "utf8")))
        .filter((table): table is GrowthBaseRates => table !== null)
        .sort(newestArchiveFirst),
      current: readFileSync(new URL("CURRENT", directory), "utf8").trim(),
    };
  }
  return committed;
}

/** The base-rate table a valuation dated `call_date` reads (growthBaseRatesAsOf), or why it reads none. */
export function baseRateTableAsOf(inputs: Pick<ValuationInputsText, "call_date" | "frozen">, archive = committedGrowthBaseRates()): TableAsOf {
  const found = growthBaseRatesAsOf(inputs.call_date, { ...archive, allowNewerFallback: inputs.frozen });
  if (found) return { kind: "table", ...found };
  return archive.tables.length === 0
    ? { kind: "declined", reason_code: "no_table", text: "The base-rate table could not be read." }
    : { kind: "declined", reason_code: "no_table_by_cutoff", text: `No base-rate table comes from an SEC archive dated on or before ${inputs.call_date}.` };
}

const EXCLUSION_LABELS: Readonly<Record<BaseRateOutcome, (horizon: number) => string>> = {
  non_positive_base: () => "non-positive start",
  ended_early: (horizon) => `stopped filing before year ${horizon}`,
  missing_end: () => "missing end",
  incompatible_definition: () => "incompatible definition",
  mismatched_period: () => "mismatched period",
  missing_shares: () => "missing shares",
};

function provenance(source: Extract<TableAsOf, { kind: "table" }>, rate: Extract<BaseRate, { kind: "value" }>): BaseRateProvenance {
  const { table } = source;
  const excluded = BASE_RATE_OUTCOMES.reduce((sum, key) => sum + rate.outcomes[key], 0);
  return {
    table_sha256: table.table_sha256, archive_date: table.archive.date, start_years: table.start_years, horizon_years: table.horizon_years,
    ended_early: rate.outcomes.ended_early, excluded, outcomes: rate.outcomes, non_positive_end: rate.non_positive_end, overlapping_windows: true,
    ...(source.pinned_after_cutoff ? { pinned_after_cutoff: true as const } : {}),
  };
}

/** The provenance as the dossier states it beside a base-rate figure. */
export function baseRateDisclosure(source: BaseRateProvenance): string {
  const breakdown = BASE_RATE_OUTCOMES.flatMap((key) => (source.outcomes[key] > 0 ? [`${source.outcomes[key]} ${EXCLUSION_LABELS[key](source.horizon_years)}`] : []));
  const exclusions = source.excluded === 0 ? "0 more excluded" : `${source.excluded} more excluded (${breakdown.join(", ")})`;
  return [
    `table ${source.table_sha256.slice(0, 12)} from the ${source.archive_date} SEC archive`,
    ...(source.pinned_after_cutoff ? ["pinned for the frozen golden dataset, though its archive is dated after this turn"] : []),
    `${source.horizon_years}-year windows starting FY${source.start_years.first} to FY${source.start_years.last}, which overlap`,
    exclusions,
    `${source.non_positive_end} ended at or below zero, counted at -100%`,
  ].join("; ");
}

/** Of the five-year windows that began at this revenue, how many grew free cash flow at least `growth` a year. */
export function fcfBaseRate(revenue: ExactRational, growth: ExactRational, source: TableAsOf): BaseRateResult {
  if (source.kind === "declined") return source;
  // The table's points are stored to four places, so a growth is set against them rounded to the same.
  const rounded = rationalFromDecimal(roundRational(growth, BASE_RATE_POINT_PLACES))!;
  const rate = growthBaseRate(source.table, "fcf", revenue, rounded);
  if (rate.kind === "outcome") {
    return { kind: "declined", reason_code: rate.outcome, text: rate.outcome === "no_bucket" ? "No base-rate bucket holds this revenue." : `Too few five-year windows at this revenue scale (${rate.n}) for a base rate.` };
  }
  return { kind: "value", bucket: rate.bucket.id, n: rate.n, at_or_above: rate.at_or_above, growth: percent(rounded, 2), ...provenance(source, rate) };
}

// The annual share change d a run applies: the one stated, else ADR 0006's default, last fiscal year's
// stock-based compensation / market cap at the Call date, whose use as the future rate is judgment.
export type ShareChange = Readonly<{ value: ExactRational; basis: "stated" | "judgment" | "not_on_file"; text: string }>;

function shareChangeOf(text: ValuationInputsText, inputs: ValuationInputs, stated: ExactRational | null): ShareChange {
  if (stated !== null) return { value: stated, basis: "stated", text: "as stated" };
  const sbc = text.stock_based_compensation === undefined || text.reporting_currency.trim().toUpperCase() !== text.currency.trim().toUpperCase()
    ? null
    : exact(text.stock_based_compensation);
  const marketCap = multiplyRationals(inputs.price, inputs.shares)!;
  if (sbc === null || rationalSign(sbc) < 0 || rationalSign(marketCap) <= 0) {
    return { value: ZERO, basis: "not_on_file", text: "none: last fiscal year's stock-based compensation is not on file in the price's currency" };
  }
  return { value: divideRationals(sbc, marketCap)!, basis: "judgment", text: "last fiscal year's stock-based compensation / market cap at the Call date (ADR 0006); its use as the future rate is judgment" };
}

/** Today's multiple and the five-year FCF growth the price requires when the exit is at it. */
export function reverseDcf(text: ValuationInputsText, options: Readonly<{ required_return: string; share_change?: string }>): ReverseDcf {
  const inputs = modelInputs(text, exact(options.required_return)!);
  if (inputs === null) return { kind: "declined", outcome: "missing_inputs", reason_code: "missing_input", text: "An input is not an exact decimal." };
  const stated = options.share_change === undefined ? null : exact(options.share_change);
  if (options.share_change !== undefined && (stated === null || rationalSign(stated) < 0)) {
    return { kind: "declined", outcome: "invalid_inputs", reason_code: "ineligible_input", text: "Share change must be a non-negative exact decimal." };
  }
  const change = shareChangeOf(text, inputs, stated);
  const shareChange = change.value;
  const today = todaysMultiple(inputs);
  if (today.kind === "outcome") return { kind: "declined", outcome: today.outcome, reason_code: today.reason_code, text: today.text };
  const growth = requiredGrowth(inputs, { share_change: shareChange, exit_multiple: today.value });
  if (growth.kind === "outcome") return { kind: "declined", outcome: growth.outcome, reason_code: growth.reason_code, text: growth.text };
  const atSolved = valuePerShare(inputs, { share_change: shareChange, exit_multiple: today.value }, growth.growth);
  if (atSolved.kind === "outcome") return { kind: "declined", outcome: atSolved.outcome, reason_code: atSolved.reason_code, text: atSolved.text };
  const exitSensitivity = EXIT_SCALES.map((scale): ExitSensitivity => {
    const exit = multiplyRationals(today.value, exact(scale)!)!;
    const moved = requiredGrowth(inputs, { share_change: shareChange, exit_multiple: exit });
    return moved.kind === "outcome"
      ? { kind: "declined", scale, exit_multiple: exit, outcome: moved.outcome, reason_code: moved.reason_code, text: moved.text }
      : { kind: "value", scale, exit_multiple: exit, required_growth: moved.growth };
  });
  const revenue = exact(text.revenue)!;
  const table = baseRateTableAsOf(text);
  return {
    kind: "value", inputs: text, todays_multiple: today.value, required_growth: growth.growth, base_rate: fcfBaseRate(revenue, growth.growth, table),
    parts: atSolved.parts, exit_sensitivity: exitSensitivity, implied_fcf_margin: impliedFcfMargin(inputs.free_cash_flow, revenue, growth.growth, table),
    terminal_growth: impliedTerminalGrowth(today.value, inputs.required_return),
    share_change: change,
  };
}

/** F0·(1+g)^5 / (R0·(1+m)^5), m the median five-year revenue growth of the windows that began at this revenue. */
export function impliedFcfMargin(freeCashFlow: ExactRational, revenue: ExactRational, growth: ExactRational, source: TableAsOf): ImpliedFcfMargin {
  if (source.kind === "declined") return source;
  const rate = growthBaseRate(source.table, "revenue", revenue, ZERO);
  if (rate.kind === "outcome") {
    return { kind: "declined", reason_code: rate.outcome, text: rate.outcome === "no_bucket" ? "No base-rate bucket holds this revenue." : `Too few five-year revenue windows at this revenue scale (${rate.n}) for a median.` };
  }
  // base·(1 + annual)^5, or null past the exact-arithmetic limits.
  const grown = (base: ExactRational, annual: ExactRational) => {
    const factor = addRationals(ONE, annual);
    let value: ExactRational | null = factor && base;
    for (let year = 1; year <= 5 && value !== null; year += 1) value = multiplyRationals(value, factor!);
    return value;
  };
  const fcf = grown(freeCashFlow, growth);
  const sales = grown(revenue, rate.p50);
  const margin = fcf && sales && divideRationals(fcf, sales);
  return margin
    ? { kind: "value", margin, revenue_growth: rate.p50, bucket: rate.bucket.id, n: rate.n, ...provenance(source, rate) }
    : { kind: "declined", reason_code: "numeric_limit_exceeded", text: "The calculation exceeds the exact-arithmetic limits, so no number is shown." };
}

// ---------------------------------------------------------------------------
// The tool

export const VALUATION_TOOL = "compute_valuation";
export const VALUATION_MODEL_VERSION = "valuation_model.v1";

export type ValuationRequest = Readonly<{
  tickers_or_issuers: ReadonlyArray<string>;
  // Year-5 exit multiples of FCF, e.g. [15, 20]; today's multiple is always run too.
  exit_multiples?: ReadonlyArray<number | string>;
  // Annual, as a fraction: 0.1 is 10%.
  required_return?: number | string;
  // Annual gross share dilution from issuance as a fraction, compounded over 5 years: 0.02 is 2%/yr.
  // Exclude buybacks (never net them against issuance, never negative): they are paid from the FCF already valued (ADR 0006).
  share_change?: number | string;
  growth_rates?: ReadonlyArray<number | string>;
}>;

export type ScenarioTerminalGrowth = Readonly<{
  // The perpetual FCF growth the exit implies at the required return; the flag only when it is above the 4% cap or at or above that return.
  terminal_growth: string; terminal_growth_exact: string; above_long_run_cap: boolean; terminal_growth_flag?: string;
}>;
type Declined = Readonly<{ status: "declined"; reason_code: string; text: string }>;
export type DeclinedScenario = Declined & Partial<ScenarioTerminalGrowth>;
// Each `_exact` is the exact decimal of the figure shown beside it (a percent as its percent number), rounded to 10 places.
export type ScenarioBaseRate =
  | Extract<BaseRateResult, { kind: "declined" }>
  | (Extract<BaseRateResult, { kind: "value" }> & Readonly<{ share: string; share_exact: string }>);
export type Scenario = Readonly<{
  required_growth: string; required_growth_exact: string; base_rate: ScenarioBaseRate;
}> & ScenarioTerminalGrowth;
export type Cell =
  | Readonly<{
    value_per_share: string;
    value_per_share_exact: string;
    margin_of_safety: string | null;
    margin_of_safety_exact: string | null;
    // Conditional difference vs current price: (V - P) / P, bounded even when V < P or V <= 0.
    value_vs_price: string;
    value_vs_price_exact: string;
  }>
  | Readonly<{ declined: string }>;

export type CompanyValuation =
  | Readonly<{
    query: string;
    company: string;
    issuer_id: string;
    status: "ok";
    model_version: typeof VALUATION_MODEL_VERSION;
    price: string;
    price_date: string;
    required_return: string;
    share_change: string;
    share_change_exact: string;
    share_change_basis: "annual";
    share_change_from: Readonly<{ basis: ShareChange["basis"]; text: string }>;
    todays_multiple: string;
    at_todays_multiple: Scenario | DeclinedScenario;
    at_exit_multiples: ReadonlyArray<Readonly<{ exit_multiple: string }> & (Scenario | DeclinedScenario)>;
    sensitivity: Readonly<{ growth_rates: ReadonlyArray<string>; exit_multiples: ReadonlyArray<string>; cells: ReadonlyArray<ReadonlyArray<Cell>> }>;
    // What the model ran on, so the result can be run again.
    inputs: ValuationInputsText;
    // Certified inputs, or an end of the approximate range when total debt is withheld (spec 2026-12-21).
    basis: ValuationBasis;
    // On approximate runs: what the net cash is, so the answer says it.
    approximate_note?: string;
  }>
  | (Declined & Readonly<{ query: string; company?: string; issuer_id?: string }>);

export type ValuationBasis = "certified" | "approximate_conservative" | "approximate_optimistic";

export type ValuationToolResult =
  | Readonly<{ tool: typeof VALUATION_TOOL; status: "ok"; as_of: string; companies: ReadonlyArray<CompanyValuation> }>
  | Readonly<{ tool: typeof VALUATION_TOOL; status: "invalid_arguments"; reason: string }>;

const DEFAULT_EXIT_MULTIPLES = ["10", "15", "20", "25"];
// The required return the dossier's reverse DCF, the driver model and a rerun without one use.
export const REQUIRED_RETURN = "0.1";
const DEFAULT_GROWTH_RATES = ["0", "0.05", "0.1", "0.15", "0.2"];
const MAX_POINTS = 8;
const MAX_COMPANIES = 8;

/** The reverse DCF and sensitivity for each company asked about, from the dossier's inputs. */
export function computeValuation(dossier: TurnDossier, request: ValuationRequest): ValuationToolResult {
  const invalid = (reason: string): ValuationToolResult => ({ tool: VALUATION_TOOL, status: "invalid_arguments", reason });
  if (!request || typeof request !== "object") {
    return invalid("request must be an object");
  }
  if (!Array.isArray(request.tickers_or_issuers) || request.tickers_or_issuers.length === 0 || request.tickers_or_issuers.length > MAX_COMPANIES || request.tickers_or_issuers.some((name) => typeof name !== "string" || name.trim() === "")) {
    return invalid(`tickers_or_issuers must name 1 to ${MAX_COMPANIES} companies`);
  }
  if (request.exit_multiples !== undefined && !Array.isArray(request.exit_multiples)) {
    return invalid(`exit_multiples must be an array of 1 to ${MAX_POINTS} numbers above 0`);
  }
  if (request.growth_rates !== undefined && !Array.isArray(request.growth_rates)) {
    return invalid(`growth_rates must be an array of 1 to ${MAX_POINTS} decimals above -1`);
  }
  const requiredReturn = decimalArgument(request.required_return ?? REQUIRED_RETURN);
  const shareChange = request.share_change === undefined ? null : decimalArgument(request.share_change);
  const exits = (request.exit_multiples ?? DEFAULT_EXIT_MULTIPLES).map(decimalArgument);
  const growths = (request.growth_rates ?? DEFAULT_GROWTH_RATES).map(decimalArgument);
  if (requiredReturn === null || rationalSign(requiredReturn) <= 0) return invalid("required_return must be a decimal above 0, such as 0.1 for 10%");
  if (request.share_change !== undefined && shareChange === null) return invalid("share_change must be an annual decimal of 0 or more for gross share dilution from issuance before buybacks, such as 0.02 for 2%/yr");
  if (shareChange !== null && rationalSign(shareChange) < 0) return invalid("share_change cannot be negative: share repurchases are paid from the free cash flow already valued, so shrinking the share count counts that cash twice. Use 0, or a positive annual decimal for gross share dilution from issuance (such as stock-based compensation) without subtracting buybacks (0.02 is 2%/yr).");
  if (exits.length === 0 || exits.length > MAX_POINTS || exits.some((value) => value === null || rationalSign(value) <= 0)) return invalid(`exit_multiples must be 1 to ${MAX_POINTS} numbers above 0`);
  if (growths.length === 0 || growths.length > MAX_POINTS || growths.some((value) => value === null || compareRationals(value, exact("-1")!) <= 0)) return invalid(`growth_rates must be 1 to ${MAX_POINTS} decimals above -1`);
  const settings = { requiredReturn, shareChange, exits: exits as ExactRational[], growths: growths as ExactRational[] };
  return { tool: VALUATION_TOOL, status: "ok", as_of: dossier.as_of, companies: request.tickers_or_issuers.flatMap((query) => companyValuation(dossier, query, settings)) };
}

function decimalArgument(value: unknown): ExactRational | null {
  if (typeof value === "number") return Number.isFinite(value) ? exact(String(value)) : null;
  return typeof value === "string" ? exact(value.trim()) : null;
}

type Settings = Readonly<{ requiredReturn: ExactRational; shareChange: ExactRational | null; exits: ReadonlyArray<ExactRational>; growths: ReadonlyArray<ExactRational> }>;

// The company's run on its certified inputs, or, when those are withheld, one run per end of its approximate range,
// the conservative end first (an open one declines in its place).
function companyValuation(dossier: TurnDossier, query: string, settings: Settings): CompanyValuation[] {
  const run = (text: ValuationInputsText | null, basis: ValuationBasis, note?: string): CompanyValuation => runValuation(dossier, query, settings, text, basis, note);
  const company = companyNamed(dossier, query);
  const data = company?.valuation.status === "ok" ? company.valuation.data : null;
  const approximate = data?.inputs === null ? data.approximate : undefined;
  if (approximate === undefined) return [run(data?.inputs ?? null, "certified")];
  const open = approximate.reverse_dcf.conservative;
  const debtWhy = "certified total debt is withheld, so every debt line whose placement the filing does not prove is";
  const conservativeWhy = [
    approximate.cash && "a cash component reported before is missing on this date, so the cash components present are all that count",
    // A loose end counts the unplaced lines at no amount of their own: the ceiling bounds them in their place.
    approximate.debt && (approximate.loose
      ? "certified total debt is withheld, so only total liabilities bound every debt line whose placement the filing does not prove"
      : `${debtWhy} counted in full`),
  ].filter(Boolean).join("; and ");
  const conservative = approximate.inputs.conservative
    ? run(approximate.inputs.conservative, "approximate_conservative", `On approximate net cash, ${approximate.end_labels.conservative.replaceAll(" at", " counted at")}: ${conservativeWhy}. Not certified${approximate.loose ? ". Loose: debt counted at most at total liabilities. This end decides nothing: the Call is undecided, never PASS on it, and the narrower end is not the answer." : "; judge on this end."}`)
    : { query, company: company!.company, issuer_id: company!.issuer_id, status: "declined" as const, reason_code: open.kind === "declined" ? open.reason_code : "missing_inputs", text: open.kind === "declined" ? open.text : "The approximate inputs are not on file." };
  if (!approximate.inputs.optimistic) return [conservative];
  // A cash range has no ceiling, so only a debt range has an optimistic run.
  const optimisticNote = `On approximate net cash, ${approximate.end_labels.optimistic.replaceAll(" at", " counted at")}: ${debtWhy} left out. Not certified.${conservative.status !== "ok" ? " The end to judge on is open, so this is not the answer." : approximate.loose ? " The end to judge on is loose, so this is not the answer." : ""}`;
  return [conservative, run(approximate.inputs.optimistic, "approximate_optimistic", optimisticNote)];
}

function companyNamed(dossier: TurnDossier, query: string) {
  const wanted = query.trim().toLowerCase();
  return dossier.companies.find((entry) => {
    const profile = entry.profile.status === "ok" ? entry.profile.data : null;
    return [entry.company, entry.issuer_id, profile?.ticker, profile?.legal_name].some((name) => name?.toLowerCase() === wanted);
  });
}

function runValuation(dossier: TurnDossier, query: string, settings: Settings, text: ValuationInputsText | null, basis: ValuationBasis, note?: string): CompanyValuation {
  const company = companyNamed(dossier, query);
  if (company === undefined) return { query, status: "declined", reason_code: "not_in_dossier", text: `${query} is not one of the companies this turn read.` };
  const named = { query, company: company.company, issuer_id: company.issuer_id };
  if (company.valuation.status !== "ok") {
    return { ...named, status: "declined", reason_code: company.valuation.status === "read_failed" ? "read_failed" : "missing_inputs", text: company.valuation.status === "read_failed" ? company.valuation.reason : "No price or filed figures are on file." };
  }
  const inputs = text && modelInputs(text, settings.requiredReturn);
  if (!text || !inputs) {
    const reason = company.valuation.data.reverse_dcf;
    return { ...named, status: "declined", reason_code: "missing_inputs", text: reason.kind === "declined" ? reason.text : "A valuation input is not on file." };
  }
  const today = todaysMultiple(inputs);
  if (today.kind === "outcome") return { ...named, status: "declined", reason_code: today.outcome, text: today.text };
  const change = shareChangeOf(text, inputs, settings.shareChange);
  const revenue = exact(text.revenue)!;
  const table = baseRateTableAsOf(text);
  const returnText = percent(multiplyRationals(settings.requiredReturn, HUNDRED)!, 2, true);
  const solve = (exit: ExactRational): Scenario | DeclinedScenario => {
    const terminal = impliedTerminalGrowth(exit, settings.requiredReturn);
    const terminalFields: Partial<ScenarioTerminalGrowth> = terminal.kind === "declined"
      ? {}
      : (() => {
        const shown = percent(terminal.growth, 2);
        const flagged = terminal.above_long_run_cap || terminal.at_or_above_required_return;
        return {
          terminal_growth: shown,
          terminal_growth_exact: exactText(multiplyRationals(terminal.growth, HUNDRED)!),
          above_long_run_cap: terminal.above_long_run_cap,
          ...(flagged ? { terminal_growth_flag: `The ${fixed(roundRational(exit, 2), 2)}x exit implies ${shown} perpetual FCF growth, ${terminalGrowthStanding(terminal, returnText, shown)}.` } : {}),
        };
      })();
    const growth = requiredGrowth(inputs, { share_change: change.value, exit_multiple: exit });
    if (growth.kind === "outcome") return { status: "declined", reason_code: growth.outcome, text: growth.text, ...terminalFields };
    if (terminal.kind === "declined") return { status: "declined", reason_code: terminal.reason_code, text: terminal.text };
    return {
      required_growth: percent(growth.growth, 1),
      required_growth_exact: exactText(multiplyRationals(growth.growth, HUNDRED)!),
      base_rate: withShare(fcfBaseRate(revenue, growth.growth, table)),
      ...(terminalFields as ScenarioTerminalGrowth),
    };
  };
  const fmtMoney = (amount: string) => (text.currency.toUpperCase() === "USD" ? `$${amount}` : `${amount} ${text.currency.toUpperCase()}`);
  const cells = settings.growths.map((growth) => settings.exits.map((exit): Cell => {
    const value = valuePerShare(inputs, { share_change: change.value, exit_multiple: exit }, growth);
    if (value.kind === "outcome") return { declined: value.text };
    // Margin of safety: how far the price sits below the value, as a share of the value.
    const margin = rationalSign(value.value) > 0 ? multiplyRationals(divideRationals(subtractRationals(value.value, inputs.price)!, value.value)!, HUNDRED) : null;
    // Conditional difference vs current price: (V - P) / P, bounded for overvalued and negative-equity-value cells.
    const priceGap = multiplyRationals(divideRationals(subtractRationals(value.value, inputs.price)!, inputs.price)!, HUNDRED)!;
    return {
      value_per_share: fmtMoney(value.text),
      value_per_share_exact: exactText(value.value),
      margin_of_safety: margin === null ? null : percent(margin, 1, true),
      margin_of_safety_exact: margin === null ? null : exactText(margin),
      value_vs_price: percent(priceGap, 1, true),
      value_vs_price_exact: exactText(priceGap),
    };
  }));
  return {
    ...named,
    status: "ok",
    model_version: VALUATION_MODEL_VERSION,
    price: fmtMoney(fixed(roundRational(inputs.price, 2), 2)),
    price_date: text.price_date,
    required_return: returnText,
    share_change: percent(multiplyRationals(change.value, HUNDRED)!, 2, true),
    share_change_exact: exactText(change.value),
    share_change_basis: "annual",
    share_change_from: { basis: change.basis, text: change.text },
    todays_multiple: today.text,
    at_todays_multiple: solve(today.value),
    at_exit_multiples: settings.exits.map((exit) => ({ exit_multiple: `${fixed(roundRational(exit, 2), 2)}x`, ...solve(exit) })),
    sensitivity: {
      growth_rates: settings.growths.map((growth) => percent(multiplyRationals(growth, HUNDRED)!, 2, true)),
      exit_multiples: settings.exits.map((exit) => `${fixed(roundRational(exit, 2), 2)}x`),
      cells,
    },
    inputs: text,
    basis,
    ...(note === undefined ? {} : { approximate_note: note }),
  };
}

const exactText = (value: ExactRational) => canonicalDecimalString(roundRational(value, 10));

// The share of windows a base rate counts, as a percent: the figure its [D#] tag backs.
function withShare(rate: BaseRateResult): ScenarioBaseRate {
  if (rate.kind === "declined") return rate;
  const share = multiplyRationals(divideRationals(exact(String(rate.at_or_above))!, exact(String(rate.n))!)!, HUNDRED)!;
  return { ...rate, share: percent(share, 2, true), share_exact: exactText(share) };
}

// A fraction as a percent ("12.3%"), or a percent number as itself when `already` says it is one.
function percent(value: ExactRational, places: number, already = false): string {
  const shown = already ? value : multiplyRationals(value, HUNDRED)!;
  return `${fixed(roundRational(shown, places), places)}%`;
}
