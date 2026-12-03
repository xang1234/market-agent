// What a turn about a company is planned as (#398): the one choice its reading
// and resolved scope make, and the figures a follow-up keeps, at the period it
// reads.

import { balanceComponents, type BalanceSumKind, type FinancialPlan, type PeriodSelector } from "../../financial-core/src/index.ts";
import type { PlanningContext } from "../../financial-engine/src/planner.ts";
import type { FinancialEvidencePort } from "../../financial-engine/src/ports.ts";
import { valuationOperations, valuationOutputs, type Valuation } from "../../financial-engine/src/valuation-plan.ts";
import type { ScenarioAsk } from "./eps-scenarios.ts";
import { MARGINS, nodeIdOf, planned, planningQuarters, quarterId, slotOf, type ReadyPlan } from "./company-overview.ts";
import { BALANCE_SHEET_ITEMS, readingAsks, type FiscalQuarter, type IncomeItem, type PERIOD_FIELDS, type PeriodType, type ResearchScope, type ScopeFacet, type ScopeProposal } from "./research-scope.ts";

/**
 * The period a turn's figures are read at: the latest, of the type its scope
 * records, if any; a fiscal year; or a fiscal quarter, which with no year
 * named is each company's newest such quarter.
 */
export type ReadPeriod =
  | Readonly<{ kind: "latest"; period: PeriodType | null }>
  | Readonly<{ kind: "fiscal_year"; fiscal_year: number }>
  | Readonly<{ kind: "fiscal_quarter"; fiscal_period: FiscalQuarter["fiscal_period"]; fiscal_year: number | null }>;

export const LATEST: ReadPeriod = { kind: "latest", period: null };

/** A request the engine declines with no model, by its reason (financial-runtime.ts REASON_TEXT). */
export type NamedGap = "valuation_period" | "undefined_metric" | "trailing_twelve_months" | "range" | "relative_period" | "peers" | "unquartered_trend";

/** How a turn about a company is answered: by the analyst path, or by the engine with one plan. */
export type PlanChoice =
  | Readonly<{ kind: "analyst" }>
  | Readonly<{ kind: "segments_gap" }>
  | Readonly<{ kind: "named_gap"; reason: NamedGap }>
  | Readonly<{ kind: "trend"; period: ReadPeriod }>
  // byYear: a question naming no figure, so a company with no quarter has
  // the overview's lines at its latest fiscal year instead (#643).
  | Readonly<{ kind: "overview"; period: ReadPeriod; peers: boolean; byYear?: true }>
  | Readonly<{ kind: "kept_figures"; metrics: ReadonlyArray<string>; period: ReadPeriod }>
  // P/E multiples the message states (eps-scenarios.ts): it outranks every route, P/E at the current price included.
  | Readonly<{ kind: "scenario"; ask: ScenarioAsk }>
  // The fixed annual cash-resilience view (financial-runtime.ts planCashResilience).
  | Readonly<{ kind: "cash_resilience" }>
  // The standout-finding detectors' plan for one company (standout-findings.ts); only the analyst agent's get_findings asks it.
  | Readonly<{ kind: "findings" }>
  // One company's last quarters of income lines and margins (company-overview.ts planCompanyHistory); only the analyst agent's fact sheet asks it.
  | Readonly<{ kind: "history" }>
  | Readonly<{ kind: "planner" }>;

const PLANNER: PlanChoice = { kind: "planner" };
const INCOME_STATEMENT = "income_statement";

// The lane each facet asks for, when a question names no metric: a figure
// the engine shows, something only the analyst path answers (the previous
// answer's evidence, guidance from claims, market data per #398 D2), or neither.
const FACET_LANE: Readonly<Record<ScopeFacet, "figure" | "analyst" | "neutral">> = {
  peers: "neutral",
  segments: "figure",
  margins: "figure",
  margin_trend: "figure",
  price_window: "analyst",
  price_history: "analyst",
  benchmark: "analyst",
  guidance: "analyst",
  explains: "neutral",
  evidence: "analyst",
  latest_quarter: "neutral",
  latest_fiscal_year: "neutral",
};
const OVERVIEW_ASKS: ReadonlySet<ScopeFacet> = new Set(["latest_quarter", "latest_fiscal_year", "peers", "explains"]);
// A broad income ask may name the margins the overview shows ("NVDA's profitability").
const OVERVIEW_ASKS_OF_INCOME: ReadonlySet<ScopeFacet> = new Set([...OVERVIEW_ASKS, "margins"]);
// The income lines the overview shows each company's latest of.
const OVERVIEW_ITEMS: ReadonlySet<string> = new Set(["revenue", ...MARGINS.flatMap(({ metric, numerator }) => [metric, numerator])]);
const OVERVIEW_SHOWS: ReadonlySet<ScopeFacet | (typeof PERIOD_FIELDS)[number]> = new Set(["latest_quarter", "margins", "margin_trend"]);
const KEPT_ASKS: ReadonlySet<ScopeFacet> = new Set(["explains", "latest_quarter", "latest_fiscal_year"]);
const TREND_ASKS: ReadonlySet<ScopeFacet> = new Set(["margin_trend", "margins", "explains"]);
const MARGIN_ITEMS: ReadonlySet<string> = new Set(MARGINS.map(({ metric }) => metric));
const READ_PERIODS: ReadonlySet<ScopeProposal["period"]["kind"]> = new Set(["none", "latest", "fiscal_year", "fiscal_quarter"]);
const LATEST_ASKS: ReadonlySet<ScopeFacet> = new Set(["latest_quarter", "latest_fiscal_year"]);
export const VALUATIONS: ReadonlySet<string> = new Set<Valuation>(["market_cap", "pe_ratio"]);

/**
 * The one plan a turn about a company gets. The analyst path keeps a turn that
 * asks for no figure but something only it answers; a follow-up naming no
 * company of its own whose scope keeps guidance, or keeps market data and that
 * names no period; and a follow-up that names no company and turns nothing
 * off, asking only for a cause at whatever period, or for nothing with no
 * period. A gap the engine declines with no model: segments asked for, or kept
 * by a turn naming no figure of its own; a period no fiscal field holds, asked
 * by a follow-up naming no company or figure; kept figures with peers, or none
 * the engine can plan at the period. Otherwise, with a scope: one company's
 * margin trend, the companies' overview, or the figures a follow-up keeps
 * beside the income statement. A follow-up naming no company or figure that
 * turns off what none of those leaves out, asking at most why, is the
 * analyst's; anything else is the planner's.
 */
export function routeTurn(reading: ScopeProposal | null, scope: ResearchScope | null): PlanChoice {
  if (reading === null) return PLANNER;
  const { asks, offFacets, offMetrics } = readingAsks(reading);
  const namesFigure = reading.metrics.some((metric) => !offMetrics.has(metric.metric_key)) || reading.income_items.length > 0;
  const own = reading.companies.kind === "as_named" && reading.companies.names.length > 0;
  const lanes = new Set([...asks].map((facet) => FACET_LANE[facet]));
  const followUp = namedCompanies(reading.companies) === 0;
  const turnsOff = offFacets.size > 0 || offMetrics.size > 0;
  const asksWhy = asks.has("explains") && [...asks].every((facet) => facet === "explains" || LATEST_ASKS.has(facet));
  const asksNothing = asks.size === 0 && reading.period.kind === "none";
  if (!namesFigure && !lanes.has("figure")) {
    const keptAnalyst = scope !== null && !own && (scope.guidance === true || (reading.period.kind === "none" && (scope.price_window !== null || scope.benchmark)));
    if (lanes.has("analyst") || keptAnalyst || (followUp && !turnsOff && (asksWhy || asksNothing))) return { kind: "analyst" };
  }
  if (asks.has("segments") || (scope?.segments === true && !namesFigure)) return { kind: "segments_gap" };
  if (scope === null) return PLANNER;
  const { kind } = reading.period;
  if (kind === "trailing_twelve_months" || kind === "range" || kind === "other") {
    return own || namesFigure ? PLANNER : { kind: "named_gap", reason: kind === "other" ? "relative_period" : kind };
  }
  const period = readPeriod(scope);
  const kept = scope.inherited.includes("metrics") ? scope.metrics.map((metric) => metric.metric_key) : [];
  const keptIncome = kept.every((key) => key === INCOME_STATEMENT);
  const asksNoFigure = READ_PERIODS.has(reading.period.kind) && reading.metrics.length === 0 && reading.income_items.length === 0;
  // A broad ask is answered with defaults, not a menu (#517). The income
  // statement asked of no other figure ("NVDA's profit") reads as the
  // overview, or at a fiscal year as the statement's figures for that year;
  // so do only lines the overview shows ("AAPL's sales") at no named period.
  const namesPeriod = reading.period.kind === "fiscal_year" || reading.period.kind === "fiscal_quarter";
  const broadIncome = READ_PERIODS.has(reading.period.kind) && reading.metrics.length > 0 &&
    reading.metrics.every((metric) => metric.metric_key === INCOME_STATEMENT) &&
    (reading.income_items.length === 0 || (!namesPeriod && reading.income_items.every((item) => OVERVIEW_ITEMS.has(item))));
  const overviewAsks = broadIncome ? OVERVIEW_ASKS_OF_INCOME : OVERVIEW_ASKS;
  const overview = (asksNoFigure || broadIncome) && offMetrics.size === 0 && ![...offFacets].some((facet) => OVERVIEW_SHOWS.has(facet)) &&
    [...asks].every((facet) => overviewAsks.has(facet));
  const oneCompany = scope.companies.length === 1;
  const askedTrend = (reading.period.kind === "none" || reading.period.kind === "latest") && asks.has("margin_trend") &&
    [...asks].every((facet) => TREND_ASKS.has(facet)) && offMetrics.size === 0 &&
    reading.metrics.every((metric) => metric.metric_key === INCOME_STATEMENT) && reading.income_items.every((item) => MARGIN_ITEMS.has(item));
  const keptTrend = (reading.period.kind === "fiscal_year" || reading.period.kind === "fiscal_quarter") && overview && scope.margin_trend && keptIncome;
  if (oneCompany && (askedTrend || keptTrend)) return { kind: "trend", period };
  // A follow-up naming no period that keeps an annual answer's income figures
  // ("what about NVDA?", "add MSFT") asks that question again at its year, not
  // a quarterly overview (#627).
  const keptYear = kept.length > 0 && reading.period.kind === "none";
  if (overview && keptIncome && (broadIncome || keptYear) && !asks.has("peers") && readsYear(period)) return { kind: "kept_figures", metrics: [INCOME_STATEMENT], period };
  if (overview && keptIncome) return { kind: "overview", period, peers: asks.has("peers"), ...(asksNoFigure ? { byYear: true as const } : {}) };
  // Figures the engine plans with no model, with no qualifier and no period
  // of their own ("AMD's earnings per share"), at the scope's period: with
  // none, the latest fiscal year (#517). Beside another such figure, the
  // income statement or its lines join them ("revenue and free cash flow"),
  // its margins too, so a reply taking every offered option is one plan of
  // them all rather than the model's.
  const figures = reading.metrics.map((metric) => metric.metric_key);
  const others = figures.filter((key) => key !== INCOME_STATEMENT);
  const income = others.length < figures.length || reading.income_items.length > 0;
  const plannable = (key: string) => Object.hasOwn(ENGINE_READS_BY_CATALOG_METRIC, key) || (VALUATIONS.has(key) && period.kind === "latest");
  if (READ_PERIODS.has(reading.period.kind) && !namesPeriod && others.length > 0 && others.every(plannable) &&
    reading.income_items.every((item) => INCOME_ITEM_FIGURE[item] !== null) && offMetrics.size === 0 && offFacets.size === 0 && keptIncome &&
    [...asks].every((facet) => KEPT_ASKS.has(facet) || (income && facet === "margins"))) {
    return { kind: "kept_figures", metrics: income ? [INCOME_STATEMENT, ...others] : others, period };
  }
  if (asksNoFigure && !keptIncome && [...asks].every((facet) => KEPT_ASKS.has(facet) || facet === "peers")) {
    if (asks.has("peers")) return { kind: "named_gap", reason: "peers" };
    const planned = kept.filter((key) => Object.hasOwn(ENGINE_READS_BY_CATALOG_METRIC, key) || (VALUATIONS.has(key) && period.kind === "latest"));
    if (planned.length > 0) return { kind: "kept_figures", metrics: planned, period };
    return { kind: "named_gap", reason: kept.some((key) => VALUATIONS.has(key)) ? "valuation_period" : "undefined_metric" };
  }
  return followUp && asksNoFigure && [...asks].every((facet) => facet === "explains") ? { kind: "analyst" } : PLANNER;
}

// The companies a reading's change names, whatever it does with them.
function namedCompanies(change: ScopeProposal["companies"]): number {
  switch (change.kind) {
    case "compare":
      return change.add.length;
    case "drop":
      return change.drop.length + change.add.length;
    default:
      return change.names.length;
  }
}

// Whether a period reads a fiscal year: one named, or the latest of a scope that reads years.
const readsYear = (period: ReadPeriod) => period.kind === "fiscal_year" || (period.kind === "latest" && period.period === "fiscal_year");

type ScopePeriod = Pick<ResearchScope, "fiscal_year" | "fiscal_quarter" | "latest_period">;

/** The period a resolved scope reads its figures at: its quarter, else its fiscal year, else the latest. */
export function readPeriod(scope: ScopePeriod): ReadPeriod {
  if (scope.fiscal_quarter !== null) return { kind: "fiscal_quarter", ...scope.fiscal_quarter };
  return scope.fiscal_year === null ? { kind: "latest", period: scope.latest_period ?? null } : { kind: "fiscal_year", fiscal_year: scope.fiscal_year };
}

/** A plan's period type: the one every reported figure in it is of, or null. */
export function planPeriod(plan: FinancialPlan): PeriodType | null {
  const types = new Set(plan.operations.flatMap((node): PeriodType[] => {
    if (node.operation !== "reported_metric" || node.period.kind === "at_cutoff") return [];
    const annual = node.period.kind === "latest" ? node.period.period_type === "annual" : node.period.fiscal_period === "FY";
    return [annual ? "fiscal_year" : "quarter"];
  }));
  return types.size === 1 ? [...types][0]! : null;
}

/**
 * The defaults an overview or a figures plan, planned with no model, chose
 * for what its question left open, for its note (#517): the period, when the
 * question asks for a figure, neither it nor its scope names one, and it is
 * no valuation; and
 * profit, read as each of its lines with its margin, when it names the income
 * statement and no line.
 */
export function defaultsNote(choice: PlanChoice, reading: ScopeProposal, scope: ScopePeriod, shown: PeriodType | null, companies: number): string[] {
  const { asks, offMetrics } = readingAsks(reading);
  const named = reading.metrics.filter((metric) => !offMetrics.has(metric.metric_key));
  if (named.length === 0 || (choice.kind !== "overview" && choice.kind !== "kept_figures")) return [];
  const showsProfit = choice.kind === "overview" || choice.metrics.includes(INCOME_STATEMENT);
  // A valuation is valued at the cutoff, as its label says. A latest of
  // another type than the scope reads is periodNote's to name.
  const valued = choice.kind === "kept_figures" && choice.metrics.some((key) => VALUATIONS.has(key));
  const periodOpen = reading.period.kind === "none" && ![...asks].some((facet) => LATEST_ASKS.has(facet)) && !valued &&
    scope.fiscal_year === null && scope.fiscal_quarter === null && (scope.latest_period == null || scope.latest_period === shown);
  const whose = companies > 1 ? "each company's" : "the";
  const latest = shown === "quarter" ? "latest reported quarter" : shown === "fiscal_year" ? "latest fiscal year" : null;
  return [
    ...(periodOpen && latest !== null ? [`No period was named, so ${whose} ${latest} is shown.`] : []),
    ...(showsProfit && named.some((metric) => metric.metric_key === INCOME_STATEMENT) && reading.income_items.length === 0
      ? ["Profit is shown as gross profit, operating income and net income, each with its margin."]
      : []),
  ];
}

/** What an answer's note says when its figures are of another period type than the one its turn read; null when they are not. */
export function periodNote(scope: ScopePeriod, shown: PeriodType | null): string | null {
  const read = readPeriod(scope);
  const readType = read.kind === "latest" ? read.period : read.kind === "fiscal_year" ? "fiscal_year" : "quarter";
  if (shown === null || readType === null || shown === readType) return null;
  if (shown === "quarter") {
    return read.kind === "fiscal_year"
      ? `Fiscal ${read.fiscal_year} is shown by quarter, to the newest quarter reported in it.`
      : "These figures are quarterly, not for the latest fiscal year.";
  }
  if (read.kind !== "fiscal_quarter") return "These figures are for the latest fiscal year, not the latest quarter.";
  return `These figures are for a fiscal year, not ${read.fiscal_year === null ? `each company's newest ${read.fiscal_period}` : `${read.fiscal_period} FY${read.fiscal_year}`}.`;
}

type Computed = Readonly<{ operation: string; inputs: Readonly<Record<string, string>> }>;

// Every balance the sum reads, then the sum: each node field is named for its balance.
function balanceSum(kind: BalanceSumKind): ReadonlyArray<string | Computed> {
  const keys = balanceComponents(kind).map((component) => component.metric_key);
  return [...keys, { operation: kind, inputs: Object.fromEntries(keys.map((key) => [key, key])) }];
}

// A valuation is the one at the cutoff (valuation-plan.ts), so only the latest has one.
export const ENGINE_READS_BY_CATALOG_METRIC: Readonly<Record<string, ReadonlyArray<string | Computed>>> = {
  income_statement: [
    "revenue",
    ...MARGINS.map(({ numerator }) => numerator),
    ...MARGINS.map(({ metric, numerator }) => ({ operation: metric, inputs: { numerator, revenue: "revenue" } })),
  ],
  operating_cash_flow: ["operating_cash_flow"],
  capex: ["capex"],
  free_cash_flow: ["operating_cash_flow", "capex", { operation: "free_cash_flow", inputs: { operating_cash_flow: "operating_cash_flow", capex: "capex" } }],
  eps_basic: ["eps_basic"],
  eps_diluted: ["eps_diluted"],
  balance_sheet: BALANCE_SHEET_ITEMS,
  cash_and_equivalents: ["cash_and_equivalents"],
  total_assets: ["total_assets"],
  total_liabilities: ["total_liabilities"],
  total_equity: ["total_equity"],
  // Each family's figures as filed: a filer tags some of them, and the rest are gaps.
  pretax_income: ["pretax_income", "pretax_income_before_equity_method"],
  income_tax_expense: ["income_tax_expense"],
  stock_based_compensation: ["stock_based_compensation_expense", "stock_based_compensation"],
  long_term_debt: ["long_term_debt_current", "long_term_debt_noncurrent"],
  short_term_debt: ["commercial_paper", "short_term_borrowings"],
  marketable_securities: ["marketable_securities_current", "marketable_securities_noncurrent", "debt_securities_current", "short_term_investments"],
  remaining_performance_obligations: ["remaining_performance_obligations"],
  net_cash: balanceSum("net_cash"),
  total_debt: balanceSum("total_debt"),
};

export const INCOME_LINE_READS: Readonly<Record<string, ReadonlyArray<string | Computed>>> = Object.fromEntries([
  ["revenue", ["revenue"]],
  ...MARGINS.flatMap(({ metric, numerator }) => [[numerator, [numerator]], [metric, [{ operation: metric, inputs: { numerator, revenue: "revenue" } }]]]),
]);

// The chat catalog key (research-scope.ts) of each figure the engine names,
// or null for a figure no chat reader serves: a follow-up reads the others.
// Every engine metric is listed (#381), so a new one cannot silently drop out.
export const SCOPE_METRICS: Readonly<Record<string, string | null>> = {
  revenue: "income_statement",
  gross_profit: "income_statement",
  operating_income: "income_statement",
  net_income: "income_statement",
  // Only cash resilience shows it; no chat reader does.
  net_income_consolidated: null,
  pretax_income: "pretax_income",
  pretax_income_before_equity_method: "pretax_income",
  income_tax_expense: "income_tax_expense",
  stock_based_compensation_expense: "stock_based_compensation",
  stock_based_compensation: "stock_based_compensation",
  long_term_debt_current: "long_term_debt",
  long_term_debt_noncurrent: "long_term_debt",
  commercial_paper: "short_term_debt",
  short_term_borrowings: "short_term_debt",
  marketable_securities_current: "marketable_securities",
  marketable_securities_noncurrent: "marketable_securities",
  debt_securities_current: "marketable_securities",
  short_term_investments: "marketable_securities",
  remaining_performance_obligations: "remaining_performance_obligations",
  gross_margin: "income_statement",
  operating_margin: "income_statement",
  net_margin: "income_statement",
  free_cash_flow: "free_cash_flow",
  net_cash: "net_cash",
  total_debt: "total_debt",
  operating_cash_flow: "operating_cash_flow",
  capex: "capex",
  eps_basic: "eps_basic",
  eps_diluted: "eps_diluted",
  cash_and_equivalents: "cash_and_equivalents",
  total_assets: "total_assets",
  total_liabilities: "total_liabilities",
  total_equity: "total_equity",
  // No chat reader serves a share count.
  weighted_average_basic_shares: null,
  weighted_average_diluted_shares: null,
  shares_outstanding: null,
  // A share price is shown only beside the valuation it prices.
  share_price: null,
  market_cap: "market_cap",
  pe_ratio: "pe_ratio",
  // A scenario rests on the user's multiples, which no saved scope carries (#201).
  scenario_eps_multiple: null,
};

// The engine figure each income item names; operating expenses are none.
export const INCOME_ITEM_FIGURE: Readonly<Record<IncomeItem, string | null>> = {
  revenue: "revenue",
  gross_margin: "gross_margin",
  operating_expenses: null,
  operating_income: "operating_income",
  operating_margin: "operating_margin",
  net_income: "net_income",
  net_margin: "net_margin",
};

type Node = Record<string, unknown> & { node_id: string };
const FIGURES_UNPLANNED = "[chat] the follow-up's figures could not be planned; the planner answers";

/**
 * Each company's figures for the chat catalog metrics, at the period: the
 * latest of its type, the year or quarter named, or a quarter named alone at
 * the company's newest such quarter; a valuation at the cutoff. Null when a
 * metric has no entry or is a valuation at a fiscal period, or a company has
 * no such quarter or cannot be read or planned.
 */
export async function planScopeFigures(
  context: PlanningContext,
  evidence: FinancialEvidencePort,
  metrics: ReadonlyArray<string>,
  period: ReadPeriod,
): Promise<ReadyPlan | null> {
  const valuations = metrics.filter((key): key is Valuation => VALUATIONS.has(key));
  const figures = metrics.filter((key) => !VALUATIONS.has(key)).map((key) => ENGINE_READS_BY_CATALOG_METRIC[key] ?? INCOME_LINE_READS[key]);
  if (metrics.length === 0 || figures.some((entry) => entry === undefined) || (valuations.length > 0 && period.kind !== "latest")) return null;
  const selectors = await periodSelectors(context, evidence, period);
  if (selectors === null) return null;
  const several = selectors.length > 1;
  const parts = selectors.map((selector, index) => {
    const slot = slotOf(index);
    const id = nodeIdOf(several, slot);
    const suffix = selector.kind === "fiscal_period" ? quarterId(selector) : selector.kind === "latest" && selector.period_type === "quarterly" ? "latest_q" : "latest_fy";
    const reported = (metric: string): Node => ({ node_id: id(`${metric}_${suffix}`), operation: "reported_metric", subject_slot: slot, metric_key: metric, period: selector });
    const shown = figures.flat().map((figure): Node => typeof figure === "string"
      ? reported(figure)
      : { node_id: id(`${figure.operation}_${suffix}`), operation: figure.operation, ...Object.fromEntries(Object.entries(figure.inputs).map(([role, metric]) => [role, reported(metric).node_id])) });
    const inputs = figures.flat().flatMap((figure) => typeof figure === "string" ? [] : Object.values(figure.inputs).map(reported));
    const valued = valuations.flatMap((valuation) => valuationOperations(id(valuation), slot, valuation) as Node[]);
    const valuationShown = valuations.flatMap((valuation) => valuationOutputs(id(valuation), valuation).map((nodeId) => valued.find((node) => node.node_id === nodeId)!));
    return { operations: [...inputs, ...shown, ...valued], outputs: [...shown, ...valuationShown] };
  });
  const distinct = (nodes: ReadonlyArray<Node>) => [...new Map(nodes.map((node) => [node.node_id, node])).values()];
  return planned(context, { operations: distinct(parts.flatMap((part) => part.operations)), outputs: distinct(parts.flatMap((part) => part.outputs)) }, FIGURES_UNPLANNED);
}

async function periodSelectors(context: PlanningContext, evidence: FinancialEvidencePort, period: ReadPeriod): Promise<PeriodSelector[] | null> {
  const each = (selector: PeriodSelector) => context.requested_subjects.map(() => selector);
  switch (period.kind) {
    case "latest":
      return each({ kind: "latest", period_type: period.period === "quarter" ? "quarterly" : "annual", offset: 0 });
    case "fiscal_year":
      return each({ kind: "fiscal_period", fiscal_year: period.fiscal_year, fiscal_period: "FY" });
    case "fiscal_quarter": {
      if (period.fiscal_year !== null) return each(fiscalPeriod({ fiscal_year: period.fiscal_year, fiscal_period: period.fiscal_period }));
      const companies = await planningQuarters(context, evidence, FIGURES_UNPLANNED, period);
      return companies && companies.map(({ anchor }) => fiscalPeriod(anchor));
    }
  }
}

const fiscalPeriod = (quarter: FiscalQuarter): PeriodSelector => ({ kind: "fiscal_period", ...quarter });
