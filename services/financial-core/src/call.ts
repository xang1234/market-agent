// The Call (ADR 0005, ADR 0006, #604): the agent's opinion on a stock,
// assembled from inputs an engine run certified, the owner's hurdle settings
// and the valuation model. Facts, assumptions and what the price requires
// each carry their kind and basis; the stance cites the rows it rests on.
//
// The exit multiple is anchored against the issuer's own last ten fiscal
// years of EV/FCF (#605), the growth the price requires is set against how
// often comparable companies delivered it (growth-base-rates.ts), and the base
// and bear cases are anchored on the median and the 25th percentile of that
// history's total free cash flow growth. callStance (valuation-model.ts) runs
// ADR 0005's rules 2 to 6 and the stability rule on them. The Call reads facts
// by identity and never feeds the fact layer.

import { inferenceNote, type ContinuingOperationsOcfV1, type DecimalString, type GapDisposition, type IsoDate, type IsoDateTime, type LocalId, type ProductiveAssetsCapexV1, type ReasonCode, type Sha256Hex, type UUID } from "./contracts.ts";
import { balanceComponents } from "./definitions.ts";
import { BASE_RATE_POINT_PLACES, growthBaseRate, MIN_BASE_RATE_WINDOWS, type BaseRateBucket, type GrowthBaseRates } from "./growth-base-rates.ts";
import { canonicalDecimalString, parseFinancialDecimal, type ExactDecimal } from "./exact-decimal.ts";
import { localDateOf } from "./public-time.ts";
import type { RecordedSplit } from "./split-adjustment.ts";
import { fixed } from "./value-text.ts";
import { addRationals, compareRationals, divideRationals, multiplyRationals, rationalFromDecimal, rationalSign, roundRational, subtractRationals, type ExactRational } from "./rational.ts";
import {
  callStance,
  consensusRow,
  requiredGrowth,
  sessionsAfter,
  todaysMultiple,
  valuePerShare,
  STANCE_TEXT,
  VALUATION_OUTCOMES,
  type ConsensusCapture,
  type StanceMoveResult,
  type StanceResult,
  type StanceSettings,
  type ValuationInputs,
  type ValuationOutcome,
  type ValuationOutcomeResult,
  type ValuationValue,
} from "./valuation-model.ts";

export const CALL_VERSION = "call.v3";

/** Advice and valuation words: a price comparison ask with one is declined (#224), and neither a comparison nor a Call says one. */
export const ADVICE_WORDS = /\b(?:upside|downside|targets?|hold|expected|returns?|undervalued|overvalued|fair|worth|buy|sell|forecasts?|recommend\w*|cheap|expensive|potential)\b/iu;

/** ADR 0005's stance wording. A stated Call alone may say it; a factual answer never does. */
export const STANCE_WORDS = /\b(?:clears your hurdle|near your hurdle|falls short of your hurdle)\b/iu;

/** The fiscal years of EV/FCF an exit multiple is anchored on (operator decision on #605, 2026-11-21). */
export const ANCHOR_FISCAL_YEARS = 10;

type PlanNode = Readonly<Record<string, unknown> & { node_id: LocalId }>;
export type NetCashVersion = "net_cash.v1" | "net_cash.v2";
export const NET_CASH_BALANCES: Readonly<Record<NetCashVersion, ReadonlyArray<string>>> = {
  "net_cash.v1": [
    "cash_and_equivalents", "marketable_securities_current", "marketable_securities_noncurrent", "short_term_investments", "debt_securities_current",
    "long_term_debt_current", "long_term_debt_noncurrent", "commercial_paper", "short_term_borrowings",
  ],
  "net_cash.v2": balanceComponents("net_cash").map((component) => component.metric_key),
};
const BALANCES = NET_CASH_BALANCES["net_cash.v2"];

// The node a fiscal year's input is read from, `offset` years before the latest: the latest year's are the Call's own nodes.
function yearNode(offset: number, node: string): LocalId {
  return offset === 0 ? node : `fy${offset}_${node}`;
}

/** The nodes one fiscal year of the anchor's history reads its figures and citations from. */
export function callHistoryNodes(offset: number): Readonly<{
  free_cash_flow: LocalId;
  net_cash: LocalId;
  shares: LocalId;
  cited: Readonly<{ free_cash_flow: ReadonlyArray<LocalId>; net_cash: ReadonlyArray<LocalId>; shares: ReadonlyArray<LocalId> }>;
}> {
  const node = (name: string) => yearNode(offset, name);
  return {
    free_cash_flow: node("free_cash_flow"),
    net_cash: node("net_cash"),
    shares: node("weighted_average_diluted_shares"),
    cited: { free_cash_flow: [node("operating_cash_flow"), node("capex")], net_cash: BALANCES.map(node), shares: [node("weighted_average_diluted_shares")] },
  };
}

// One fiscal year's free cash flow and net cash, `offset` years before the latest.
function yearOperations(slot: LocalId, offset: number, netCash: NetCashVersion): PlanNode[] {
  const node = (name: string) => yearNode(offset, name);
  const read = (metric: string) => ({ node_id: node(metric), operation: "reported_metric", subject_slot: slot, metric_key: metric, period: { kind: "latest", period_type: "annual", offset } });
  return [
    read("operating_cash_flow"),
    read("capex"),
    { node_id: node("free_cash_flow"), operation: "free_cash_flow", operating_cash_flow: node("operating_cash_flow"), capex: node("capex") },
    ...NET_CASH_BALANCES[netCash].map(read),
    { node_id: node("net_cash"), operation: "net_cash", ...Object.fromEntries(NET_CASH_BALANCES[netCash].map((metric) => [metric, node(metric)])) },
  ];
}

/**
 * The model's nodes for one subject's Call: FY free cash flow, net cash from
 * the latest 10-K's balance sheet, last fiscal year's stock-based
 * compensation, and the share count and price a market cap reads
 * (valuation-plan.ts's market cap nodes).
 */
export function callModelOperations(slot: LocalId, netCash: NetCashVersion = "net_cash.v2"): ReadonlyArray<PlanNode> {
  return [
    ...yearOperations(slot, 0, netCash),
    { node_id: "stock_based_compensation", operation: "reported_metric", subject_slot: slot, metric_key: "stock_based_compensation", period: { kind: "latest", period_type: "annual", offset: 0 } },
    { node_id: "market_cap_px", operation: "reported_metric", subject_slot: slot, metric_key: "share_price", period: { kind: "at_cutoff" } },
    { node_id: "market_cap_shares", operation: "reported_metric", subject_slot: slot, metric_key: "shares_outstanding", period: { kind: "latest", period_type: "quarterly", offset: 0 } },
    { node_id: "market_cap", operation: "market_cap", price: "market_cap_px", shares: "market_cap_shares" },
  ];
}

/**
 * The engine plan's nodes for one subject's Call inputs: the model's, and for
 * the exit multiple's anchor each of the last ten fiscal years' free cash
 * flow, net cash and diluted weighted-average shares, and the latest fiscal
 * year's revenue, which picks the base rate's size bucket. A cover count binds
 * only from the latest filing (select-inputs.ts rule 9), so a year's EV reads
 * its 10-K's diluted count. The seal regenerates a Call only from a run whose
 * plan has exactly these, or exactly those of an earlier version.
 */
export function callInputOperations(slot: LocalId, netCash: NetCashVersion = "net_cash.v2"): ReadonlyArray<PlanNode> {
  const shares = (offset: number) => ({
    node_id: callHistoryNodes(offset).shares, operation: "reported_metric", subject_slot: slot, metric_key: "weighted_average_diluted_shares",
    period: { kind: "latest", period_type: "annual", offset },
  });
  return [
    ...callModelOperations(slot, netCash),
    shares(0),
    ...Array.from({ length: ANCHOR_FISCAL_YEARS - 1 }, (_, index) => [...yearOperations(slot, index + 1, netCash), shares(index + 1)]).flat(),
    { node_id: "revenue", operation: "reported_metric", subject_slot: slot, metric_key: "revenue", period: { kind: "latest", period_type: "annual", offset: 0 } },
  ];
}

/** The node each Call figure is read from. */
export const CALL_FIGURE_NODES: Readonly<Record<CallFactId | "market_cap", LocalId>> = Object.freeze({
  free_cash_flow: "free_cash_flow",
  net_cash: "net_cash",
  stock_based_compensation: "stock_based_compensation",
  shares_outstanding: "market_cap_shares",
  share_price: "market_cap_px",
  market_cap: "market_cap",
  revenue: "revenue",
});

/** The nodes a Call's inputs run publishes: each Call figure's, and each history year's. */
export const CALL_OUTPUT_NODES: ReadonlyArray<LocalId> = Object.freeze([
  ...new Set([
    ...Object.values(CALL_FIGURE_NODES),
    ...Array.from({ length: ANCHOR_FISCAL_YEARS }, (_, offset) => {
      const { free_cash_flow, net_cash, shares } = callHistoryNodes(offset);
      return [free_cash_flow, net_cash, shares];
    }).flat(),
  ]),
]);

/** The owner's hurdle settings (ADR 0005), each a canonical decimal inside its range. */
export type CallSettings = Readonly<{
  required_return: DecimalString;
  margin_of_safety: DecimalString;
  bear_loss_limit: DecimalString;
  near_band: DecimalString;
}>;

// ponytail: no settings store exists yet, so every Call uses ADR 0005's initial values and records them.
export const DEFAULT_CALL_SETTINGS: CallSettings = Object.freeze({ required_return: "0.1", margin_of_safety: "1.25", bear_loss_limit: "0.25", near_band: "0.1" });

const ONE = rationalFromDecimal({ coefficient: 1n, scale: 0 })!;
const SETTING_RANGES: Readonly<Record<keyof CallSettings, (value: ExactRational) => boolean>> = {
  required_return: (value) => rationalSign(value) > 0,
  margin_of_safety: (value) => compareRationals(value, ONE) >= 0,
  bear_loss_limit: (value) => rationalSign(value) > 0 && compareRationals(value, ONE) < 0,
  near_band: (value) => rationalSign(value) > 0,
};

/** The settings, or null when any is missing, extra, not a canonical decimal, or outside ADR 0005's range. */
export function parseCallSettings(value: unknown): CallSettings | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value);
  const names = Object.keys(SETTING_RANGES) as Array<keyof CallSettings>;
  if (entries.length !== names.length) return null;
  for (const name of names) {
    const text = (value as Record<string, unknown>)[name];
    const exact = typeof text === "string" ? decimal(text) : null;
    if (exact === null || canonicalDecimalString(exact) !== text || !SETTING_RANGES[name](rationalFromDecimal(exact)!)) return null;
  }
  return Object.freeze(Object.fromEntries(names.map((name) => [name, (value as Record<string, string>)[name]]))) as CallSettings;
}

export const CALL_INPUT_KINDS = ["reported_fact", "attributed_consensus", "market_observation", "owner_policy", "agent_assumption", "deterministic_result"] as const;
export type CallInputKind = (typeof CALL_INPUT_KINDS)[number];

export type CallFactId = "free_cash_flow" | "net_cash" | "stock_based_compensation" | "shares_outstanding" | "share_price" | "revenue";
export type CallRowId =
  | CallFactId
  | "required_return"
  | "exit_multiple"
  | "anchored_exit_multiple"
  | "share_change"
  | "base_case"
  | "bear_case"
  | "required_growth"
  | "required_growth_anchored"
  | "base_rate"
  | "consensus";

/** A filing or observation a fact is read from; `date` is the day its publication proof says it was public by, or the close's session day. */
export type CallSource = Readonly<{ source_id: UUID; accession: string | null; period_end: IsoDate | null; date: IsoDate }>;
export type CallCitation = CallSource & Readonly<{ text: string }>;

export type CallFigure =
  | Readonly<{ kind: "value"; text: string }>
  | Readonly<{ kind: "outcome"; outcome: string; reason_code: ReasonCode | null; text: string }>;

export type CallRow = Readonly<{
  id: CallRowId;
  label: string;
  kind: CallInputKind;
  /** What the row rests on. An agent assumption's starts "judgment:" or "anchored:". */
  basis: string;
  figure: CallFigure;
  citations: ReadonlyArray<CallCitation>;
  /** The rows it is computed from. */
  from: ReadonlyArray<CallRowId>;
}>;

export type CallReason = Readonly<{ cites: CallRowId; text: string }>;

/** A part of a stated Call that ADR 0005 lists and neither ADR defines, so it is not shown. */
export type CallNotShown = Readonly<{ part: "skew" | "falsifiers"; text: string }>;

/** ADR 0005's stance: declined under the first rule from 0 to 3 that matches, or stated under rule 4, 5 or 6. */
export type CallStance =
  | Readonly<{ kind: "declined"; rule: 0 | 1 | 2 | 3; text: string; reasons: ReadonlyArray<CallReason> }>
  | Readonly<{ kind: "stated"; rule: 4 | 5 | 6; text: StanceText; reasons: ReadonlyArray<CallReason>; not_shown: ReadonlyArray<CallNotShown> }>;

type StanceText = (typeof STANCE_TEXT)[4 | 5 | 6];

/** The certified run a Call's inputs come from, and the fingerprint of its bound inputs. */
export type CallInputsRef = Readonly<{ snapshot_id: UUID; run_id: UUID; unit_id: LocalId; fingerprint: Sha256Hex }>;

export type CallContent = Readonly<{
  version: typeof CALL_VERSION;
  call_date: IsoDate;
  subject: Readonly<{ issuer_id: UUID; label: string }>;
  settings: CallSettings;
  inputs: CallInputsRef;
  /** The sha256 of the base-rate table the Call read (its data/growth-base-rates/ file), or null when none was loaded; the seal reads the same one. */
  base_rate_table: Sha256Hex | null;
  /** Row 1: facts used, each cited. */
  facts: ReadonlyArray<CallRow>;
  /** Row 2: assumptions, each with its kind and basis. */
  assumptions: ReadonlyArray<CallRow>;
  /** Row 3: what the price requires, and the consensus shown beside it. */
  requires: ReadonlyArray<CallRow>;
  stance: CallStance;
}>;

/** A Call as #604 sealed it, before the exit multiple was anchored (#605): three assumptions and two requires rows. */
export type CallContentV1 = Omit<CallContent, "version" | "base_rate_table"> & Readonly<{ version: "call.v1" }>;

/** A Call as #605 sealed it, before its base rate: no revenue fact and no base-rate row. */
export type CallContentV2 = Omit<CallContent, "version" | "base_rate_table"> & Readonly<{ version: "call.v2" }>;

/** What a call.v2 Call was assembled from: no revenue and no base-rate table. */
export type CallEvidenceV2 = Omit<CallEvidence, "figures" | "citations" | "base_rates"> & Readonly<{
  figures: Omit<CallEvidence["figures"], "revenue">;
  citations: Omit<CallEvidence["citations"], "revenue">;
}>;

/** What a call.v1 Call was assembled from: no anchor history. */
export type CallEvidenceV1 = Omit<CallEvidenceV2, "history" | "closes" | "splits">;

/** An engine result: its certified value, or the gap it published. */
export type CallEngineFigure =
  | Readonly<{ kind: "value"; value: DecimalString; currency: string | null }>
  | Readonly<{ kind: "gap"; disposition: GapDisposition; reason_code: ReasonCode }>;

/** What a Call is assembled from: one certified run's results and sources, the owner's settings, and the consensus captures on file. */
export type CallEvidence = Readonly<{
  call_date: IsoDate;
  /** The listing's time zone, which the Call and price dates are dated in. */
  listing_timezone: string;
  subject: CallContent["subject"];
  settings: CallSettings;
  inputs: CallInputsRef;
  net_cash_version: NetCashVersion;
  figures: Readonly<Record<CallFactId | "market_cap", CallEngineFigure>>;
  citations: Readonly<Record<CallFactId, ReadonlyArray<CallSource>>>;
  /** The fiscal year end free cash flow is for. */
  fiscal_year_end: IsoDate | null;
  /** The session date of the price. */
  price_date: IsoDate | null;
  /** Present when the bound capex is filed as productive assets (#731). */
  capex_scope: ProductiveAssetsCapexV1 | null;
  /** Present when the bound operating cash flow is filed for continuing operations (#743). */
  ocf_scope: ContinuingOperationsOcfV1 | null;
  consensus: ReadonlyArray<ConsensusCapture & Readonly<{ source_id: UUID }>>;
  /** The anchor's fiscal years, latest first: empty when the latest has no bound statement. */
  history: ReadonlyArray<CallHistoryYear>;
  /** The newest close capture retrieved by the Call's cutoff, or null when there is none. */
  closes: CallCloses | null;
  /** The listing's splits, or null when its split history is unknown. */
  splits: ReadonlyArray<RecordedSplit> | null;
  /** The base-rate table (data/growth-base-rates/), or null when none is loaded. */
  base_rates: GrowthBaseRates | null;
}>;

/** One fiscal year's certified figures, each on the Call date's split basis, and the sources it binds. */
export type CallHistoryYear = Readonly<{
  fiscal_year: number;
  /** The end of the period free cash flow is for, or null when none is bound. */
  period_end: IsoDate | null;
  figures: Readonly<{ free_cash_flow: CallEngineFigure; net_cash: CallEngineFigure; shares: CallEngineFigure }>;
  citations: Readonly<{ free_cash_flow: ReadonlyArray<CallSource>; net_cash: ReadonlyArray<CallSource>; shares: ReadonlyArray<CallSource> }>;
  /** Present when the year's operating cash flow is filed for continuing operations (#743); older callers omit it. */
  ocf_scope?: ContinuingOperationsOcfV1 | null;
}>;

/** One set of dev split-adjusted daily closes, as captured (daily_close_captures): never certified. */
export type CallCloses = Readonly<{
  source_id: UUID;
  /** When the provider answered: the closes are on the split basis of that instant's day on the listing's calendar. */
  retrieved_at: IsoDateTime;
  currency: string;
  /** Ordered by trade date. */
  closes: ReadonlyArray<Readonly<{ trade_date: IsoDate; close_text: DecimalString }>>;
}>;

const FACTS: ReadonlyArray<Readonly<{ id: CallFactId; label: string; kind: CallInputKind; basis: string; source: (citation: CallSource) => string }>> = [
  { id: "free_cash_flow", label: "Free cash flow", kind: "deterministic_result", basis: "free_cash_flow.v1: operating cash flow less PP&E capex, as reported in the latest 10-K", source: tenK },
  { id: "net_cash", label: "Net cash", kind: "deterministic_result", basis: "cash and securities less debt, from the same 10-K's balance sheet", source: tenK },
  { id: "stock_based_compensation", label: "Stock-based compensation", kind: "reported_fact", basis: "Reported in the latest 10-K's cash flow statement", source: tenK },
  {
    id: "shares_outstanding", label: "Shares outstanding", kind: "reported_fact", basis: "The newest cover-page count, under the engine's age and split rules",
    source: (citation) => `${citation.accession ?? "Filing"}, cover date ${citation.period_end}, public by ${citation.date}`,
  },
  { id: "share_price", label: "Share price", kind: "market_observation", basis: "The latest stored close on or before the Call date", source: (citation) => `Close on ${citation.date}` },
  { id: "revenue", label: "Revenue", kind: "reported_fact", basis: "Reported in the latest 10-K; it picks the base rate's size bucket and is never a model input", source: tenK },
];

// A caller written before #731 or #743 passes no scope, and its OCF is the total and its capex PP&E.
function freeCashFlowBasis({ ocf_scope, capex_scope }: Pick<CallEvidence, "ocf_scope" | "capex_scope">): string | null {
  const scopes = [ocf_scope, capex_scope].filter((scope) => scope != null);
  if (scopes.length === 0) return null;
  const capex = capex_scope == null ? "PP&E capex" : "capex";
  return `free_cash_flow.v1: operating cash flow less ${capex}, as reported in the latest 10-K. ${scopes.map((scope) => inferenceNote(scope).text).join(" ")}`;
}

function tenK(citation: CallSource): string {
  return `10-K${citation.accession === null ? "" : ` ${citation.accession}`}, period ended ${citation.period_end}, public by ${citation.date}`;
}

// The model input each valuation outcome is about; any of these declines the Call under rule 0.
const INPUT_OUTCOME_ROWS: Partial<Record<ValuationOutcome, CallFactId>> = {
  non_positive_free_cash_flow: "free_cash_flow",
  stale_filing: "free_cash_flow",
  shares_missing: "shares_outstanding",
  price_missing: "share_price",
  stale_price: "share_price",
  incompatible_currency: "share_price",
};

const MODEL_INPUTS: ReadonlyArray<CallRowId> = ["free_cash_flow", "net_cash", "shares_outstanding", "share_price", "required_return", "exit_multiple", "share_change"];
const ANCHORED_MODEL_INPUTS = MODEL_INPUTS.map((id) => id === "exit_multiple" ? "anchored_exit_multiple" : id);

const ANCHOR_RULE = `The lowest of today's multiple, the median EV/FCF of the last ${ANCHOR_FISCAL_YEARS} fiscal years and the multiple whose implied perpetual growth at your required return is 4%, when each of those years has a multiple`;

/** The Call its evidence gives: rows 1 to 3 and the stance, declined under rules 0 to 3 or stated under 4 to 6. */
export function assembleCall(evidence: CallEvidence): CallContent {
  const engine = factFigures(evidence);
  const facts = FACTS.map((fact): CallRow => ({
    id: fact.id,
    label: fact.label,
    kind: fact.kind,
    basis: fact.id === "free_cash_flow" ? freeCashFlowBasis(evidence) ?? fact.basis
      : fact.id === "net_cash" ? `${evidence.net_cash_version}: ${fact.basis}` : fact.basis,
    figure: engine[fact.id],
    citations: evidence.citations[fact.id].map((citation) => ({ ...citation, text: fact.source(citation) })),
    from: [],
  }));
  // Revenue is not a model input, so its gap leaves the base rate uncomputed and declines nothing.
  const causes: Cause[] = facts.flatMap((row) => row.figure.kind === "outcome" && row.id !== "revenue" ? [{ cites: row.id, label: row.label, figure: row.figure }] : []);
  const { multiple, shareChange, growth, today, growthAt, required, valueAt, stanceAt } = modelFigures(evidence, causes);
  // Only a Call no input outcome declines is anchored; otherwise both anchored rows and both cases name the first cause.
  const anchor = causes.length > 0 ? null : anchorExitMultiple(evidence, today);
  const cases = anchor === null ? null : anchoredCases(evidence, anchor, valueAt);
  const caseRow = (name: CaseName): CallRow => {
    const value = cases?.kind === "anchored" ? cases[name] : null;
    return {
      id: CASE_ROWS[name].id, label: CASE_ROWS[name].label, kind: "agent_assumption",
      basis: value?.kind === "anchored" ? value.basis : CASE_ROWS[name].rule,
      figure: value?.kind === "anchored" ? { kind: "value", text: value.text }
        : value?.kind === "outcome" ? outcomeFigure(value.result)
        : cases?.kind === "unanchored" ? { kind: "outcome", outcome: "unanchored", reason_code: null, text: `Not anchored: ${lowerFirst(cases.text)}` }
        : notComputedFigure(causes[0]!),
      citations: [], from: ["revenue", "anchored_exit_multiple", "share_change"],
    };
  };
  const assumptions: CallRow[] = [
    {
      id: "required_return", label: "Required return (r)", kind: "owner_policy", basis: "Your hurdle settings",
      figure: { kind: "value", text: `${percentText(evidence.settings.required_return)}%` }, citations: [], from: [],
    },
    {
      id: "exit_multiple", label: "Today's multiple", kind: "deterministic_result",
      basis: "(P × S0 − N) ÷ F0 at the Call date", figure: multiple, citations: [],
      from: ["share_price", "shares_outstanding", "net_cash", "free_cash_flow"],
    },
    {
      id: "anchored_exit_multiple", label: "Exit multiple (X), anchored", kind: "agent_assumption",
      basis: anchor?.kind === "anchored" ? anchor.basis : ANCHOR_RULE,
      figure: anchor === null ? notComputedFigure(causes[0]!)
        : anchor.kind === "anchored" ? { kind: "value", text: `${multipleText(anchor.value)}x` }
        : { kind: "outcome", outcome: "unanchored", reason_code: null, text: `Not anchored: ${lowerFirst(anchor.text)}` },
      citations: anchor?.kind === "anchored" ? anchor.citations : [],
      from: ["exit_multiple", "required_return"],
    },
    {
      id: "share_change", label: "Annual share change (d)", kind: "agent_assumption",
      basis: "judgment: last fiscal year's stock-based compensation ÷ market cap at the Call date, used as the future rate", figure: shareChange, citations: [],
      from: ["stock_based_compensation", "share_price", "shares_outstanding"],
    },
    caseRow("base"),
    caseRow("bear"),
  ];
  const requires: CallRow[] = [
    {
      id: "required_growth", label: "Required growth at today's multiple", kind: "deterministic_result",
      basis: "The annual growth of free cash flow per share at which five years of discounted cash flow, the exit at today's multiple and net cash per share equal the price",
      figure: growth, citations: [], from: MODEL_INPUTS,
    },
    {
      id: "required_growth_anchored", label: "Required growth at the anchored exit multiple", kind: "deterministic_result",
      basis: "The annual growth of free cash flow per share at which five years of discounted cash flow, the exit at the anchored exit multiple and net cash per share equal the price",
      figure: anchor === null ? notComputedFigure(causes[0]!)
        : anchor.kind === "anchored" ? growthAt(anchor.value)
        : { kind: "outcome", outcome: "unanchored", reason_code: null, text: "Not computed: the exit multiple is not anchored." },
      citations: [], from: ANCHORED_MODEL_INPUTS,
    },
    baseRateRow(evidence, causes, growth, required),
    consensus(evidence),
  ];
  return {
    version: CALL_VERSION,
    call_date: evidence.call_date,
    subject: evidence.subject,
    settings: evidence.settings,
    inputs: evidence.inputs,
    base_rate_table: evidence.base_rates?.table_sha256 ?? null,
    facts,
    assumptions,
    requires,
    stance: stanceOf(causes, anchor, cases, evidence, stanceAt),
  };
}

const ruleZero = (reasons: ReadonlyArray<CallReason>): CallStance => ({ kind: "declined", rule: 0, text: "Declined under rule 0: an input has no certified value, so no stance is stated.", reasons });

// The first of rules 0 and 1 that matches, or callStance's rules 2 to 6.
function stanceOf(causes: ReadonlyArray<Cause>, anchor: Anchor | null, cases: Cases | null, evidence: CallEvidence, stanceAt: ModelFigures["stanceAt"]): CallStance {
  if (anchor === null || cases === null) return ruleZero(causes.map(reason));
  if (cases.kind === "unanchored") {
    return {
      kind: "declined",
      rule: 1,
      text: `Declined under rule 1: ${anchor.kind === "unanchored" ? "neither the exit multiple nor the bear case is anchored" : "the exit multiple is anchored, but the bear case is not"}, so no stance is stated.`,
      reasons: [...(anchor.kind === "unanchored" ? [{ cites: "anchored_exit_multiple" as const, text: anchor.text }] : []), { cites: "bear_case", text: cases.text }],
    };
  }
  const { exit, base, bear } = cases;
  if (base.kind === "anchored" && bear.kind === "anchored") return statedOrDeclined(stanceAt(base.growth, bear.growth, exit), evidence);
  // A case growth the model's range excludes (the -100% floor) leaves V or B without a value: an input range outcome.
  return ruleZero((["base", "bear"] as const).flatMap((name) => {
    const scenario = cases[name];
    return scenario.kind === "outcome" ? [reason({ cites: CASE_ROWS[name].id, label: CASE_ROWS[name].label, figure: outcomeFigure(scenario.result) })] : [];
  }));
}

type CaseName = "base" | "bear";

const CASE_ROWS: Readonly<Record<CaseName, Readonly<{ id: "base_case" | "bear_case"; label: string; rule: string }>>> = {
  base: { id: "base_case", label: "Base case", rule: "Growth at the median of total free cash flow growth among five-year windows that began at a similar size, at the anchored exit multiple and the share change d" },
  bear: { id: "bear_case", label: "Bear case", rule: "Growth at the 25th percentile of total free cash flow growth among five-year windows that began at a similar size, at the anchored exit multiple and the share change d" },
};

type CaseValue = Readonly<{ kind: "anchored"; growth: ExactRational; basis: string; text: string }> | Readonly<{ kind: "outcome"; result: ValuationOutcomeResult }>;

/** Both cases read one bucket at the anchored exit multiple, so they are anchored together, or neither is, for one reason. */
type Cases = Readonly<{ kind: "unanchored"; text: string }> | Readonly<{ kind: "anchored"; exit: ExactRational; base: CaseValue; bear: CaseValue }>;

/**
 * The base and bear cases (owner decisions, 2026-11-24 and 2026-11-25):
 * growth at the nearest-rank median and 25th percentile of five-year total
 * free cash flow growth among windows that began at the Call's size bucket,
 * each at the anchored exit multiple and the share change d. V and B are V(g)
 * at those assumptions. Total, not per share: the model's g leaves buybacks
 * out and applies only d, so growth per share would count buybacks twice.
 */
function anchoredCases(evidence: CallEvidence, anchor: Anchor, valueAt: ModelFigures["valueAt"]): Cases {
  const unanchored = (text: string): Cases => ({ kind: "unanchored", text });
  if (anchor.kind === "unanchored") return unanchored("Both cases use the anchored exit multiple, which is not anchored.");
  const table = evidence.base_rates;
  const revenue = evidence.figures.revenue;
  if (table === null) return unanchored("No base-rate table is loaded.");
  if (revenue.kind === "gap") return unanchored(`Revenue is not certified (${revenue.disposition}, ${revenue.reason_code}), so no size bucket holds the Call.`);
  if (revenue.currency !== "USD") return unanchored("Revenue is not in USD; nothing is converted.");
  // The percentiles do not depend on the growth set against them.
  const rates = growthBaseRate(table, "fcf", rational(revenue.value), ZERO);
  if (rates.kind === "outcome") {
    return unanchored(rates.outcome === "no_bucket" ? "No size bucket holds a starting revenue that is not positive."
      : `Only ${rates.n} windows began in ${bucketText(rates.bucket!)}, fewer than the ${MIN_BASE_RATE_WINDOWS} a base rate needs.`);
  }
  const at = (name: CaseName): CaseValue => {
    const [percentile, rank, growth] = name === "base" ? ["median", Math.ceil(rates.n / 2), rates.p50] as const : ["25th percentile", Math.ceil(rates.n / 4), rates.p25] as const;
    const value = valueAt(growth, anchor.value);
    if (value.kind === "outcome") return { kind: "outcome", result: value };
    return {
      kind: "anchored",
      growth,
      text: `Growth ${percent(growth, BASE_RATE_POINT_PLACES - 2)}% a year at ${multipleText(anchor.value)}x: ${name} value USD ${value.text} per share`,
      basis: `anchored: growth is the ${percentile}, at rank ${rank} of ${rates.n}, of total free cash flow growth over five-year windows that began at ${bucketText(rates.bucket)}, `
        + `from SEC's companyfacts archive of ${table.archive.date} (sha256 ${table.archive.sha256}). It is a frequency of reported history, not a probability. `
        + "Total, not per share: buybacks are left out of g, as d leaves them out. The exit multiple is the anchored exit multiple and the share change is d",
    };
  };
  return { kind: "anchored", exit: anchor.value, base: at("base"), bear: at("bear") };
}

const NOT_SHOWN: ReadonlyArray<CallNotShown> = [
  { part: "skew", text: "ADR 0005 and ADR 0006 define no bull case, so the difference from a bull value is not shown." },
  { part: "falsifiers", text: "ADR 0005 and ADR 0006 define no falsifiers, so what would change the stance is not shown." },
];

// The row each stability move moves, and how the move is said.
const MOVE_ROWS: Readonly<Record<StanceMoveResult["move"]["input"], Readonly<{ cites: CallRowId; subject: string; scope: string }>>> = {
  growth: { cites: "base_case", subject: "Growth one point", scope: " in the base and bear cases together" },
  share_change: { cites: "share_change", subject: "The share change one point", scope: " in both cases" },
  required_return: { cites: "required_return", subject: "Your required return one point", scope: "" },
  exit_multiple: { cites: "anchored_exit_multiple", subject: "The exit multiple 1x", scope: " in both cases" },
};

/**
 * The stance callStance gives, with its reasons. A stated stance shows V, B,
 * the hurdle price and each stability move's hurdle price; a declined one
 * (ADR 0005's declined layout) shows no hurdle price, only what declined it.
 */
function statedOrDeclined(result: StanceResult, evidence: CallEvidence): CallStance {
  const { settings } = evidence;
  if (result.rule === 0) return ruleZero([{ cites: "base_case", text: result.outcome.text }]);
  if (result.rule === 2) {
    return {
      kind: "declined",
      rule: 2,
      text: "Declined under rule 2: the base or bear value per share is zero or negative, so there is no positive hurdle price and no stance is stated.",
      reasons: [
        ...(rationalSign(result.base) <= 0 ? [{ cites: "base_case" as const, text: `The base value V is ${usd(result.base)} per share.` }] : []),
        ...(rationalSign(result.bear) <= 0 ? [{ cites: "bear_case" as const, text: `The bear value B is ${usd(result.bear)} per share.` }] : []),
      ],
    };
  }
  const tested = result.kind === "declined" ? result.tests : result;
  const byInput = Object.entries(MOVE_ROWS).map(([input, row]) => [row, result.moves.filter((entry) => entry.move.input === input)] as const);
  const flips = (entry: StanceMoveResult) => entry.result !== null && entry.result.rule !== tested.rule;
  const direction = (entry: StanceMoveResult) => entry.move.direction === "up" ? "higher" : "lower";
  if (result.kind === "declined") {
    return {
      kind: "declined",
      rule: 3,
      text: "Declined under rule 3: a one-point move in growth, the share change or your required return, or a 1x move in the exit multiple, changes the stance, so no stance is stated.",
      reasons: byInput.flatMap(([row, moves]) => moves.flatMap((entry) => entry.result === null
        ? [{ cites: row.cites, text: `${row.subject} ${direction(entry)}${row.scope} is not tested: it leaves its valid range.` }]
        : flips(entry) ? [{ cites: row.cites, text: `${row.subject} ${direction(entry)}${row.scope} changes the stance.` }] : [])),
    };
  }
  const margin = rational(settings.margin_of_safety);
  const loss = rational(settings.bear_loss_limit);
  const price = rational((evidence.figures.share_price as Extract<CallEngineFigure, { kind: "value" }>).value);
  const near = multiplyRationals(result.hurdle, addRationals(ONE, rational(settings.near_band))!)!;
  const band = `H × (1 + your ${percentText(settings.near_band)}% near band) = ${usd(near)}`;
  // No tested move changes a stated stance, so each has a hurdle price.
  const moved = (entry: StanceMoveResult) => entry.result === null ? `${direction(entry)} is not tested, since it leaves its valid range`
    : `${direction(entry)}, H ${"hurdle" in entry.result ? usd(entry.result.hurdle) : "none"}`;
  return {
    kind: "stated",
    rule: result.rule,
    text: result.text,
    reasons: [
      { cites: "base_case", text: `The base value V is ${usd(result.base)} per share. The value test holds up to V ÷ your margin of safety ${settings.margin_of_safety} = ${usd(divideRationals(result.base, margin)!)}.` },
      { cites: "bear_case", text: `The bear value B is ${usd(result.bear)} per share. The bear-loss test holds up to B ÷ (1 − your ${percentText(settings.bear_loss_limit)}% bear-loss limit) = ${usd(divideRationals(result.bear, subtractRationals(ONE, loss)!)!)}.` },
      {
        cites: "share_price",
        text: `The hurdle price H is ${usd(result.hurdle)}, the lower of the two. The price, ${usd(price)}, is `
          + (result.rule === 4 ? "at or below H." : result.rule === 5 ? `above H and at or below ${band}.` : `above ${band}.`),
      },
      ...byInput.map(([row, moves]) => ({ cites: row.cites, text: `${row.subject}${row.scope}: ${moves.map(moved).join("; ")}. No tested move changes the stance.` })),
    ],
    not_shown: NOT_SHOWN,
  };
}

const usd = (value: ExactRational) => `USD ${fixed(roundRational(value, 2), 2)}`;

const BASE_RATE_BASIS = "A frequency of reported history, not a probability. Each window is one 10-K filer's annual growth over five fiscal years "
  + "in total free cash flow, before any change in share count, as the model's g is, grouped by starting revenue";

/**
 * Row 3's base rate: of the five-year windows that began at a similar size,
 * how many delivered the growth the price requires at today's multiple, in
 * total free cash flow, with revenue's shown beside it and never fed in.
 */
function baseRateRow(evidence: CallEvidence, causes: ReadonlyArray<Cause>, growth: CallFigure, required: ExactRational | null): CallRow {
  const table = evidence.base_rates;
  const revenue = evidence.figures.revenue;
  const row = (basis: string, figure: CallFigure): CallRow => ({
    id: "base_rate", label: "How often similar-sized companies delivered it", kind: "deterministic_result", basis, figure, citations: [],
    from: ["required_growth", "revenue"],
  });
  const not = (outcome: string, text: string, reason_code: ReasonCode | null = null): CallFigure => ({ kind: "outcome", outcome, reason_code, text: `Not computed: ${text}` });
  if (table === null) return row(BASE_RATE_BASIS, not("no_base_rates", "no base-rate table is loaded."));
  const basis = `${BASE_RATE_BASIS}. Starts FY${table.start_years.first} to FY${table.start_years.last}, from SEC's companyfacts archive of ${table.archive.date} (sha256 ${table.archive.sha256}). Revenue's base rate is shown beside it and is never an input`;
  if (causes.length > 0) return row(basis, notComputedFigure(causes[0]!));
  if (required === null) return row(basis, growth.kind === "outcome" ? { ...growth, text: `Not computed: required growth at today's multiple is not. ${growth.text}` } : growth);
  if (revenue.kind === "gap") return row(basis, not(revenue.disposition, `revenue is not certified (${revenue.disposition}, ${revenue.reason_code}).`, revenue.reason_code));
  if (revenue.currency !== "USD") return row(basis, not("incompatible_currency", "revenue is not in USD; nothing is converted.", "incompatible_currency"));
  const start = rational(revenue.value);
  // The points are stored to BASE_RATE_POINT_PLACES, so the growth counted against them is rounded to those places and stated as counted.
  const cutoff = rationalFromDecimal(roundRational(required, BASE_RATE_POINT_PLACES))!;
  const total = growthBaseRate(table, "fcf", start, cutoff);
  if (total.kind === "outcome") {
    return row(basis, total.outcome === "no_bucket"
      ? not("no_bucket", "no size bucket holds a starting revenue that is not positive.")
      : not("thin_bucket", `only ${total.n} windows began in ${bucketText(total.bucket!)}, fewer than the ${MIN_BASE_RATE_WINDOWS} a base rate needs.`));
  }
  const sales = growthBaseRate(table, "revenue", start, cutoff);
  const { outcomes } = total;
  // Total free cash flow reads no share count, so no window lacks one.
  const uncounted = [
    [outcomes.ended_early, "that ended early (the filer stopped filing before year 5)"], [outcomes.missing_end, "with no year-5 figure"],
    [outcomes.incompatible_definition, "whose two ends use different capex or cash flow concepts"],
    [outcomes.mismatched_period, "whose cash flow and capex at one end cover different periods"],
    [outcomes.non_positive_base, "that started at zero or negative free cash flow"],
  ] as const;
  const rate = `${percent(cutoff, BASE_RATE_POINT_PLACES - 2)}% a year`;
  return row(
    `${basis}. Not among the ${total.n}: ${LIST.format(uncounted.map(([count, text]) => `${count} ${text}`))}. ${total.non_positive_end} of the ${total.n} ended at or below zero and count as -100%`,
    {
      kind: "value",
      text: `Of ${total.n} five-year windows that began at a similar size (${bucketText(total.bucket)}), ${total.at_or_above} (${share(total.at_or_above, total.n)}) delivered free cash flow growth of at least ${rate}. `
        + (sales.kind === "value"
          ? `Beside it, revenue grew at least that fast in ${sales.at_or_above} of ${sales.n} (${share(sales.at_or_above, sales.n)}).`
          : `Beside it, revenue has too few windows in that bucket (${sales.n}).`),
    },
  );
}

const share = (count: number, total: number) => `${fixed(roundRational(divideRationals(rational(String(count * 100)), rational(String(total)))!, 1), 1)}%`;

function bucketText(bucket: BaseRateBucket): string {
  const usd = (value: ExactRational) => `USD ${fixed(roundRational(divideRationals(value, rational("1000000000"))!, 1), 1)}B`;
  return bucket.revenue_max === null ? `starting revenue ${usd(bucket.revenue_min)} and up` : `starting revenue ${usd(bucket.revenue_min)} to under ${usd(bucket.revenue_max)}`;
}

/**
 * A Call as call.v2 states it (#605): no revenue fact and no base-rate row. A
 * Call sealed before its base rate regenerates with this, from its own plan's
 * inputs, so its seal still holds.
 */
export function assembleCallV2(evidence: CallEvidenceV2): CallContentV2 {
  const { base_rate_table: _table, ...call } = assembleCall({
    ...evidence,
    figures: { ...evidence.figures, revenue: { kind: "gap", disposition: "missing", reason_code: "missing_input" } },
    citations: { ...evidence.citations, revenue: [] },
    base_rates: null,
  });
  const exitReason = call.stance.reasons.find((entry) => entry.cites === "anchored_exit_multiple");
  const bearReason = { cites: "bear_case" as const, text: "No bear case is anchored yet, so the bear value per share is not computed." };
  return {
    ...call,
    version: "call.v2",
    facts: call.facts.filter((row) => row.id !== "revenue"),
    assumptions: call.assumptions.filter((row) => row.id !== "base_case").map((row) => row.id !== "bear_case" ? row : {
      id: "bear_case", label: "Bear case", kind: "agent_assumption",
      basis: "None is assumed: rule 1 needs an anchored bear case before a bear value per share, a hurdle price or a stance is stated",
      figure: { kind: "outcome", outcome: "unanchored", reason_code: null, text: "Not anchored" }, citations: [], from: [],
    }),
    requires: call.requires.filter((row) => row.id !== "base_rate"),
    stance: call.stance.rule === 0 ? call.stance : {
      kind: "declined",
      rule: 1,
      text: exitReason === undefined
        ? "Declined under rule 1: the exit multiple is anchored, but the bear case is not, so no stance is stated."
        : "Declined under rule 1: neither the exit multiple nor the bear case is anchored, so no stance is stated.",
      reasons: [...(exitReason === undefined ? [] : [exitReason]), bearReason],
    },
  };
}

/**
 * A Call as call.v1 states it (#604): today's multiple as the exit multiple,
 * declined under rule 1 for want of an anchor. A Call sealed before #605
 * regenerates with this, from its own plan's inputs, so its seal still holds.
 */
export function assembleCallV1(evidence: CallEvidenceV1): CallContentV1 {
  const call = assembleCallV2({ ...evidence, history: [], closes: null, splits: null });
  const row = (id: CallRowId) => [...call.assumptions, ...call.requires].find((entry) => entry.id === id)!;
  return {
    ...call,
    version: "call.v1",
    assumptions: [
      row("required_return"),
      { ...row("exit_multiple"), label: "Exit multiple (X): today's multiple", basis: "(P × S0 − N) ÷ F0 at the Call date; no anchored exit multiple exists yet" },
      row("share_change"),
    ],
    requires: [row("required_growth"), row("consensus")],
    stance: call.stance.rule === 0 ? call.stance : {
      kind: "declined",
      rule: 1,
      text: "Declined under rule 1: the exit multiple has no anchor, so no stance is stated.",
      reasons: [{
        cites: "exit_multiple",
        text: "Today's multiple is the only exit multiple on file. Anchoring another needs about ten years of the company's own multiple history, which is not captured yet.",
      }],
    },
  };
}

type Outcome = Extract<CallFigure, { kind: "outcome" }>;
// An input outcome that declines the Call under rule 0, by the row it is about.
type Cause = Readonly<{ cites: CallRowId; label: string; figure: Outcome }>;

const reason = (cause: Cause): CallReason => ({ cites: cause.cites, text: `${cause.label}: ${cause.figure.text}` });

const notComputedFigure = (cause: Cause): CallFigure => ({ ...cause.figure, text: `Not computed. ${reason(cause).text}` });

type ModelFigures = Readonly<{
  multiple: CallFigure;
  shareChange: CallFigure;
  growth: CallFigure;
  /** Today's multiple, when it is positive. */
  today: ExactRational | null;
  /** The growth the price requires at another exit multiple. */
  growthAt: (exitMultiple: ExactRational) => CallFigure;
  /** The growth the price requires at today's multiple, when it has one. */
  required: ExactRational | null;
  /** V(g) at an exit multiple, with the share change d. */
  valueAt: (growth: ExactRational, exitMultiple: ExactRational) => ValuationValue | ValuationOutcomeResult;
  /** ADR 0005's rules 2 to 6 for base and bear growth at one exit multiple, with the share change d. */
  stanceAt: (base: ExactRational, bear: ExactRational, exitMultiple: ExactRational) => StanceResult;
}>;

/**
 * Today's multiple, the share change and the growth the price requires, from
 * the model. An input outcome the model finds (a stale filing or price, a
 * non-positive free cash flow) or a market cap the engine did not certify
 * joins `causes`; with any cause, each figure names the first.
 */
function modelFigures(evidence: CallEvidence, causes: Cause[]): ModelFigures {
  if (causes.length === 0) {
    const value = (id: CallFactId) => rational((evidence.figures[id] as Extract<CallEngineFigure, { kind: "value" }>).value);
    const currency = (id: CallFactId) => (evidence.figures[id] as Extract<CallEngineFigure, { kind: "value" }>).currency ?? "";
    const inputs: ValuationInputs = {
      call_date: evidence.call_date,
      listing_timezone: evidence.listing_timezone,
      free_cash_flow: value("free_cash_flow"),
      period_end: evidence.fiscal_year_end!,
      shares: value("shares_outstanding"),
      net_cash: value("net_cash"),
      price: value("share_price"),
      price_date: evidence.price_date!,
      currency: { reporting: currency("free_cash_flow"), price: currency("share_price") },
      required_return: rational(evidence.settings.required_return),
    };
    const today = todaysMultiple(inputs);
    const about = today.kind === "outcome" && today.outcome === "incompatible_currency" && currency("free_cash_flow") !== "USD"
      ? "free_cash_flow"
      : today.kind === "outcome" ? INPUT_OUTCOME_ROWS[today.outcome] : undefined;
    if (about !== undefined) causes.push({ cites: about, label: FACTS.find((fact) => fact.id === about)!.label, figure: outcomeFigure(today as ValuationOutcomeResult) });
    const cap = evidence.figures.market_cap;
    if (causes.length === 0 && cap.kind === "gap") causes.push({ cites: "share_change", label: "Market cap", figure: gapFigure(cap) });
    if (causes.length === 0 && cap.kind === "value") {
      const d = divideRationals(value("stock_based_compensation"), rational(cap.value));
      const shareChange: CallFigure = d === null ? outcomeFigure(VALUATION_RESULT("numeric_limit_exceeded")) : { kind: "value", text: `${percent(d, 3)}% a year` };
      const growthAt = (exitMultiple: ExactRational) => d === null ? shareChange : solved(requiredGrowth(inputs, { share_change: d, exit_multiple: exitMultiple }));
      const valueAt = (g: ExactRational, exitMultiple: ExactRational) => d === null ? VALUATION_RESULT("numeric_limit_exceeded") : valuePerShare(inputs, { share_change: d, exit_multiple: exitMultiple }, g);
      const settings: StanceSettings = {
        margin_of_safety: rational(evidence.settings.margin_of_safety), bear_loss_limit: rational(evidence.settings.bear_loss_limit), near_band: rational(evidence.settings.near_band),
      };
      const stanceAt = (base: ExactRational, bear: ExactRational, exitMultiple: ExactRational): StanceResult => d === null ? NO_STANCE
        : callStance(inputs, { growth: base, share_change: d, exit_multiple: exitMultiple }, { growth: bear, share_change: d, exit_multiple: exitMultiple }, settings);
      if (today.kind === "outcome") return { multiple: outcomeFigure(today), shareChange, growth: outcomeFigure(today), today: null, growthAt, required: null, valueAt, stanceAt };
      if (d !== null && compareRationals(d, MINUS_ONE) <= 0) {
        causes.push({ cites: "share_change", label: "Annual share change (d)", figure: outcomeFigure(VALUATION_RESULT("share_change_out_of_range")) });
        const notComputed = notComputedFigure(causes[0]!);
        return { multiple: { kind: "value", text: today.text }, shareChange: causes[0]!.figure, growth: notComputed, today: null, growthAt: () => notComputed, required: null, valueAt, stanceAt };
      }
      const solve = d === null ? null : requiredGrowth(inputs, { share_change: d, exit_multiple: today.value });
      return {
        multiple: { kind: "value", text: today.text }, shareChange, growth: solve === null ? shareChange : solved(solve), today: today.value, growthAt,
        required: solve?.kind === "value" ? solve.growth : null, valueAt, stanceAt,
      };
    }
  }
  const notComputed = notComputedFigure(causes[0]!);
  return { multiple: notComputed, shareChange: notComputed, growth: notComputed, today: null, growthAt: () => notComputed, required: null, valueAt: () => VALUATION_RESULT("numeric_limit_exceeded"), stanceAt: () => NO_STANCE };
}

const NO_STANCE: StanceResult = { kind: "declined", rule: 0, outcome: { kind: "outcome", outcome: "numeric_limit_exceeded", ...VALUATION_OUTCOMES.numeric_limit_exceeded } };

type Anchor =
  | Readonly<{ kind: "anchored"; value: ExactRational; basis: string; citations: ReadonlyArray<CallCitation> }>
  | Readonly<{ kind: "unanchored"; text: string }>;

type YearMultiple = Readonly<{ fiscal_year: number; multiple: ExactRational; citations: ReadonlyArray<CallCitation> }>;

const FOUR_PERCENT = rational("0.04");
const MAX_CLOSE_SESSIONS = 5;

/**
 * The anchored exit multiple (operator decision on #605): the lowest of
 * today's multiple, the median of the last ten fiscal years' EV/FCF and the
 * cap at which the implied perpetual growth (X·r − 1) / (X + 1) is 4%. Each
 * year's EV is its last captured close on or before its fiscal year end times
 * its diluted shares restated to the closes' split basis, less its net cash.
 * A year without a multiple, a capex tag blocking its free cash flow
 * included, leaves the exit multiple unanchored. The closes are dev only, so
 * an anchored multiple is an agent assumption and never certified.
 */
function anchorExitMultiple(evidence: CallEvidence, today: ExactRational | null): Anchor {
  const unanchored = (text: string): Anchor => ({ kind: "unanchored", text });
  if (today === null) return unanchored("There is no positive multiple today.");
  const { closes, splits } = evidence;
  if (closes === null) return unanchored("No closes are captured for the listing by the Call's cutoff.");
  if (splits === null) return unanchored("The listing's split history is unknown, so no share count can be put on the closes' split basis.");
  // The engine states each count on the Call date's split basis; the closes are on the basis of the day they were retrieved,
  // on the listing's calendar as split dates are. captured_on is the UTC day (0081), already the next day for an evening
  // capture in New York.
  const capturedOn = localDateOf(Date.parse(closes.retrieved_at), evidence.listing_timezone);
  const basis = splits
    .filter((split) => split.execution_date > capturedOn && split.execution_date <= evidence.call_date)
    .reduce((factor, split) => multiplyRationals(factor, divideRationals(rational(split.split_to), rational(split.split_from))!)!, ONE);
  const years = evidence.history.map((year) => yearMultiple(year, closes, capturedOn, basis, evidence.listing_timezone));
  const multiples = years.filter((year): year is YearMultiple => "multiple" in year);
  if (multiples.length < ANCHOR_FISCAL_YEARS) {
    const gaps = years.flatMap((year) => "text" in year ? [` FY${year.fiscal_year}: ${year.text}.`] : []);
    return unanchored(`Only ${multiples.length} of the last ${ANCHOR_FISCAL_YEARS} fiscal years have an EV/FCF multiple.${gaps.join("")}`);
  }
  const sorted = multiples.map((year) => year.multiple).sort(compareRationals);
  const middle = sorted.length >> 1;
  const median = sorted.length % 2 === 1 ? sorted[middle]! : divideRationals(addRationals(sorted[middle - 1]!, sorted[middle]!)!, rational("2"))!;
  // gT <= 4% exactly when X·(r − 4%) <= 1 + 4%; at r <= 4% no positive X implies more, so nothing caps it.
  const r = rational(evidence.settings.required_return);
  const cap = compareRationals(r, FOUR_PERCENT) > 0 ? divideRationals(addRationals(ONE, FOUR_PERCENT)!, subtractRationals(r, FOUR_PERCENT)!) : null;
  const value = [today, median, ...(cap === null ? [] : [cap])].reduce((low, candidate) => compareRationals(candidate, low) < 0 ? candidate : low);
  const span = `FY${multiples.at(-1)!.fiscal_year} to FY${multiples[0]!.fiscal_year}`;
  const rate = `your ${percentText(evidence.settings.required_return)}% required return`;
  const capped = cap === null
    ? `, with no cap: at ${rate} no multiple implies perpetual growth above 4%`
    : ` and ${multipleText(cap)}x, the multiple whose implied perpetual growth at ${rate} is 4%`;
  return {
    kind: "anchored",
    value,
    basis: `anchored: the lowest of today's multiple ${multipleText(today)}x, the ${span} median EV/FCF ${multipleText(median)}x (range ${multipleText(sorted[0]!)}x to ${multipleText(sorted.at(-1)!)}x)${capped}. `
      + "Each year's EV is its last close on or before its fiscal year end times its diluted weighted-average shares on the closes' split basis, less its net cash. "
      + shareBasis(evidence),
    citations: [
      ...multiples.map((year) => year.citations).reverse().flat(),
      { source_id: closes.source_id, accession: null, period_end: null, date: capturedOn, text: `yfinance split-adjusted daily closes, captured ${capturedOn}; dev only, never certified` },
    ],
  };
}

// A past 10-K's cover count never binds (select-inputs.ts rule 9), so the years' counts are diluted averages and today's is a
// cover count: how far apart the two are in the latest year, and which way that moves the years' multiples against today's.
function shareBasis(evidence: CallEvidence): string {
  const latest = evidence.history[0]!;
  const diluted = rational((latest.figures.shares as Extract<CallEngineFigure, { kind: "value" }>).value);
  const cover = rational((evidence.figures.shares_outstanding as Extract<CallEngineFigure, { kind: "value" }>).value);
  const gap = subtractRationals(divideRationals(diluted, cover)!, ONE)!;
  const side = rationalSign(gap);
  const lead = `A past 10-K's cover count never binds, while today's multiple uses the latest one. FY${latest.fiscal_year}'s diluted average`;
  if (side === 0) return `${lead} equals it.`;
  return `${lead} is ${percent(side > 0 ? gap : multiplyRationals(gap, MINUS_ONE)!, 2)}% ${side > 0 ? "above" : "below"} it, so the years' multiples read ${side > 0 ? "high" : "low"} against today's.`;
}

// One fiscal year's EV/FCF, (close × shares − net cash) ÷ free cash flow, or why it has none.
function yearMultiple(year: CallHistoryYear, closes: CallCloses, capturedOn: IsoDate, basis: ExactRational, timeZone: string): YearMultiple | Readonly<{ fiscal_year: number; text: string }> {
  const missing = (text: string) => ({ fiscal_year: year.fiscal_year, text });
  const uncertified = (label: string, gap: Extract<CallEngineFigure, { kind: "gap" }>) => missing(`${label} not certified (${gap.disposition}, ${gap.reason_code})`);
  const { free_cash_flow: cash, net_cash: net, shares: count } = year.figures;
  if (cash.kind === "gap") return uncertified("free cash flow", cash);
  if (net.kind === "gap") return uncertified("net cash", net);
  if (count.kind === "gap") return uncertified("diluted shares", count);
  if (cash.currency !== "USD" || net.currency !== "USD" || closes.currency !== "USD") return missing("not in USD");
  const end = year.period_end!;
  if (year.citations.net_cash.some((citation) => citation.period_end !== end)) return missing(`net cash is not at its fiscal year end, ${end}`);
  if (year.citations.shares.some((citation) => citation.period_end !== end)) return missing(`diluted shares are not for the fiscal year that ends ${end}`);
  const flow = rational(cash.value);
  if (rationalSign(flow) <= 0) return missing("free cash flow is not positive");
  const close = closes.closes.findLast((entry) => entry.trade_date <= end);
  if (close === undefined) return missing(`the closes captured ${capturedOn} start on ${closes.closes[0]?.trade_date}, after its fiscal year end ${end}`);
  if (sessionsAfter(close.trade_date, end, timeZone) > MAX_CLOSE_SESSIONS) return missing(`no captured close in the ${MAX_CLOSE_SESSIONS} trading days to ${end}`);
  const price = rational(close.close_text);
  const restated = divideRationals(rational(count.value), basis)!;
  const enterprise = subtractRationals(multiplyRationals(price, restated)!, rational(net.value));
  if (enterprise !== null && rationalSign(enterprise) <= 0) return missing("net cash is at least the market cap");
  const multiple = enterprise === null ? null : divideRationals(enterprise, flow);
  if (multiple === null) return missing(VALUATION_OUTCOMES.numeric_limit_exceeded.text);
  const amount = (text: DecimalString) => `USD ${fixed(decimal(text)!, Math.max(decimal(text)!.scale, 0))}`;
  const computed = `FY${year.fiscal_year}: ${multipleText(multiple)}x, (close ${fixed(roundRational(price, 2), 2)} on ${close.trade_date} × ${fixed(roundRational(restated, 0), 0)} shares − net cash ${amount(net.value)}) ÷ free cash flow ${amount(cash.value)}`;
  // Each filing the year's figures came from and what it gave, the first free cash flow filing first.
  const filings = new Map<string, { source: CallSource; figures: string[] }>();
  for (const [figure, sources] of [["free cash flow", year.citations.free_cash_flow], ["net cash", year.citations.net_cash], ["diluted shares", year.citations.shares]] as const) {
    for (const source of sources) {
      const key = `${source.source_id}|${source.period_end}`;
      const filing = filings.get(key) ?? filings.set(key, { source, figures: [] }).get(key)!;
      if (!filing.figures.includes(figure)) filing.figures.push(figure);
    }
  }
  return {
    fiscal_year: year.fiscal_year,
    multiple,
    citations: [...filings.values()].map(({ source, figures }, index) => ({
      ...source,
      text: `${index === 0 ? `${computed}; ` : `FY${year.fiscal_year}: `}${LIST.format(figures)} from ${tenK(source)}${index === 0 && year.ocf_scope != null ? `. ${inferenceNote(year.ocf_scope).text}` : ""}`,
    })),
  };
}

const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });

const multipleText = (value: ExactRational) => fixed(roundRational(value, 2), 2);
const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

// Each fact's figure, with net cash from another filing or balance-sheet date than free cash flow's 10-K as incompatible_period (ADR 0006).
function factFigures(evidence: CallEvidence): Record<CallFactId | "market_cap", CallFigure> {
  const figures = Object.fromEntries(Object.entries(evidence.figures).map(([id, figure]) => [id, figure.kind === "gap" ? gapFigure(figure) : { kind: "value", text: valueText(id as CallFactId, figure) }])) as Record<CallFactId | "market_cap", CallFigure>;
  const tenKs = new Set(evidence.citations.free_cash_flow.map((citation) => citation.source_id));
  const sameFiling = evidence.citations.net_cash.every((citation) => tenKs.has(citation.source_id) && citation.period_end === evidence.fiscal_year_end);
  if (evidence.figures.free_cash_flow.kind === "value" && evidence.figures.net_cash.kind === "value" && !sameFiling) {
    figures.net_cash = { kind: "outcome", outcome: "incompatible_period", reason_code: "incompatible_period", text: "Not from free cash flow's 10-K and balance-sheet date" };
  }
  return figures;
}

function valueText(id: CallFactId, figure: Extract<CallEngineFigure, { kind: "value" }>): string {
  const exact = decimal(figure.value)!;
  const number = fixed(exact, Math.max(exact.scale, 0));
  if (id === "shares_outstanding") return `${number} shares`;
  const amount = `${figure.currency ?? ""} ${number}`.trim();
  return id === "share_price" ? `${amount} per share` : amount;
}

function gapFigure(figure: Extract<CallEngineFigure, { kind: "gap" }>): Outcome {
  return { kind: "outcome", outcome: figure.disposition, reason_code: figure.reason_code, text: `Not certified: ${figure.disposition} (${figure.reason_code})` };
}

function outcomeFigure(result: ValuationOutcomeResult): Outcome {
  return { kind: "outcome", outcome: result.outcome, reason_code: result.reason_code, text: result.text };
}

function solved(result: ReturnType<typeof requiredGrowth>): CallFigure {
  return result.kind === "value" ? { kind: "value", text: `${result.text} a year` } : outcomeFigure(result);
}

const VALUATION_RESULT = (outcome: ValuationOutcome): ValuationOutcomeResult => ({ kind: "outcome", outcome, ...VALUATION_OUTCOMES[outcome] });

function consensus(evidence: CallEvidence): CallRow {
  const row = consensusRow(evidence.consensus, evidence.call_date);
  const base = {
    id: "consensus" as const,
    label: "Attributed consensus: Finviz EPS growth, next 5 years",
    kind: "attributed_consensus" as const,
    from: [],
  };
  if (row.kind === "outcome") return { ...base, basis: "Finviz consensus as captured; none on or within 7 days before the Call date", figure: outcomeFigure(row), citations: [] };
  const capture = evidence.consensus.find((entry) => entry.captured_on === row.capture.captured_on && entry.eps_growth_next_5y === row.capture.eps_growth_next_5y)!;
  return {
    ...base,
    basis: `Finviz eps_growth_next_5y, captured ${capture.captured_on}. It is EPS growth, not free cash flow growth, shown beside the result and never an input`,
    figure: { kind: "value", text: `${capture.eps_growth_next_5y}%` },
    citations: [{ source_id: capture.source_id, accession: null, period_end: null, date: capture.captured_on, text: `Captured ${capture.captured_on}` }],
  };
}

function decimal(text: string): ExactDecimal | null {
  const parsed = parseFinancialDecimal(text);
  return parsed.ok ? parsed.value : null;
}

function rational(text: DecimalString): ExactRational {
  return rationalFromDecimal(decimal(text)!)!;
}

const MINUS_ONE = rationalFromDecimal({ coefficient: -1n, scale: 0 })!;
const ZERO = rationalFromDecimal({ coefficient: 0n, scale: 0 })!;
const HUNDRED = rationalFromDecimal({ coefficient: 100n, scale: 0 })!;

function percent(value: ExactRational, places: number): string {
  return fixed(roundRational(multiplyRationals(value, HUNDRED)!, places), places);
}

function percentText(text: DecimalString): string {
  return canonicalDecimalString(roundRational(multiplyRationals(rational(text), HUNDRED)!, 6));
}
