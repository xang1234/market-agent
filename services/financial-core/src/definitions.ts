// Approved financial definitions, catalog v1. Models may propose metric keys;
// only these reviewed definitions resolve. No executable user rules.

import type { ConceptScopeV1, FactInferenceV1, FinancialUnit, MetricKey, VersionTag } from "./contracts.ts";
import type { ShareBasis } from "./evidence-vocabulary.ts";
import { addRationals, compareRationals, rationalFromDecimal, rationalSign, subtractRationals, type ExactRational } from "./rational.ts";

const ZERO = rationalFromDecimal({ coefficient: 0n, scale: 0 })!;

/**
 * flow: duration value, additive across contiguous quarters (revenue); the
 * only kind trailing_sum accepts.
 * balance: instant value, never summed across periods (total assets).
 * per_share / share_count_average: duration values that are not additive (EPS,
 * weighted-average shares).
 * share_count: instant share count.
 * price: a share price at an instant, bound from a price observation, never a fact.
 */
export type MetricValueKind = "flow" | "balance" | "per_share" | "share_count_average" | "share_count" | "price";

export type MetricDefinition = Readonly<{
  metric_key: MetricKey;
  definition_version: VersionTag;
  label: string;
  value_kind: MetricValueKind;
  unit_kind: FinancialUnit["kind"];
  share_basis: ShareBasis;
}>;

function metric(
  metric_key: MetricKey,
  label: string,
  value_kind: MetricValueKind,
  unit_kind: FinancialUnit["kind"],
  share_basis: MetricDefinition["share_basis"] = "not_applicable",
): MetricDefinition {
  return Object.freeze({
    metric_key,
    definition_version: `${metric_key}.v1`,
    label,
    value_kind,
    unit_kind,
    share_basis,
  });
}

export const METRIC_CATALOG_V1: ReadonlyMap<MetricKey, MetricDefinition> = new Map(
  [
    metric("revenue", "Revenue", "flow", "currency"),
    metric("gross_profit", "Gross profit", "flow", "currency"),
    metric("research_and_development", "Research and development", "flow", "currency"),
    metric("sga_expense", "Selling, general and administrative expense", "flow", "currency"),
    metric("operating_income", "Operating income", "flow", "currency"),
    // Attributable to the parent, as EPS is: us-gaap NetIncomeLoss, or ProfitLoss
    // for a period with no noncontrolling interest. Net margin divides it.
    metric("net_income", "Net income", "flow", "currency"),
    // us-gaap ProfitLoss, or NetIncomeLoss for a period with no noncontrolling
    // interest. OCF is consolidated, so cash conversion divides by this.
    metric("net_income_consolidated", "Net income including noncontrolling interest", "flow", "currency"),
    // Including discontinued operations, like capex. SEC ingestion certifies
    // NetCashProvidedByUsedInOperatingActivities, or the continuing-operations
    // line for a filer that tags only that, with its scope recorded
    // (ContinuingOperationsOcfV1, #743).
    metric("operating_cash_flow", "Operating cash flow", "flow", "currency"),
    // Cash paid for PP&E, reported as a nonnegative outflow. SEC ingestion
    // certifies PaymentsToAcquirePropertyPlantAndEquipment, or
    // PaymentsToAcquireProductiveAssets for a filer that tags that instead, with
    // its scope recorded (ProductiveAssetsCapexV1, #731).
    metric("capex", "Capital expenditures (PP&E cash payments)", "flow", "currency"),
    // Cash paid to common shareholders, each a nonnegative outflow. SEC
    // ingestion certifies PaymentsOfDividendsCommonStock and
    // PaymentsForRepurchaseOfCommonStock, or the line for every class of equity
    // for a filer that tags that instead, with its scope recorded
    // (AllClassesDividendsV1, AllEquityRepurchasesV1, #910).
    metric("dividends_paid", "Dividends paid (common stock)", "flow", "currency"),
    metric("share_repurchases", "Share repurchases (common stock)", "flow", "currency"),
    metric("acquisitions_cash", "Cash paid for acquisitions (net of cash acquired)", "flow", "currency"),
    // A Call's inputs (ADR 0005), each one reported us-gaap concept (#594),
    // never a sum of tags: net cash and total debt sum them (BALANCE_COMPONENTS).
    // Income from continuing operations before income taxes, including equity-method income.
    metric("pretax_income", "Pretax income (including equity-method income)", "flow", "currency"),
    // The figure a filer that reports affiliates' profit after tax (CAT) tags instead.
    metric("pretax_income_before_equity_method", "Pretax income before equity-method income", "flow", "currency"),
    metric("income_tax_expense", "Income tax expense (benefit)", "flow", "currency"),
    // The expense recognized; it can differ from the cash flow add-back.
    metric("stock_based_compensation_expense", "Stock-based compensation expense", "flow", "currency"),
    metric("stock_based_compensation", "Stock-based compensation (cash flow add-back)", "flow", "currency"),
    // The cash flow add-back, us-gaap DepreciationDepletionAndAmortization.
    metric("depreciation_and_amortization", "Depreciation and amortization (cash flow add-back)", "flow", "currency"),
    // us-gaap InterestExpense, or InterestExpenseNonoperating or InterestExpenseDebt for a
    // filer that tags only that, with its scope recorded (NonoperatingInterestExpenseV1, DebtInterestExpenseV1).
    metric("interest_expense", "Interest expense", "flow", "currency"),
    // SEC ingestion certifies EarningsPerShareBasic/Diluted, or the
    // continuing-operations line for a filer that tags only that, with its
    // scope recorded (ContinuingOperationsEpsV1, #875).
    metric("eps_basic", "EPS (basic)", "per_share", "currency_per_share", "basic"),
    metric("eps_diluted", "EPS (diluted)", "per_share", "currency_per_share", "diluted"),
    metric("weighted_average_basic_shares", "Weighted-average basic shares", "share_count_average", "shares", "basic"),
    metric("weighted_average_diluted_shares", "Weighted-average diluted shares", "share_count_average", "shares", "diluted"),
    metric("cash_and_equivalents", "Cash and equivalents (excluding restricted cash)", "balance", "currency"),
    // Each investment concept is its own figure: marketable securities may hold
    // equities, debt securities hold none, short-term investments may hold time deposits.
    metric("marketable_securities_current", "Marketable securities (current)", "balance", "currency"),
    metric("marketable_securities_noncurrent", "Marketable securities (noncurrent)", "balance", "currency"),
    metric("debt_securities_current", "Debt securities (current)", "balance", "currency"),
    metric("available_for_sale_debt_securities_current", "Available-for-sale debt securities (current)", "balance", "currency"),
    metric("available_for_sale_debt_securities_noncurrent", "Available-for-sale debt securities (noncurrent)", "balance", "currency"),
    metric("available_for_sale_debt_securities_excluding_accrued_interest_current", "Available-for-sale debt securities, excluding accrued interest (current)", "balance", "currency"),
    metric("available_for_sale_debt_securities_excluding_accrued_interest_noncurrent", "Available-for-sale debt securities, excluding accrued interest (noncurrent)", "balance", "currency"),
    metric("short_term_investments", "Short-term investments", "balance", "currency"),
    metric("marketable_securities", "Marketable securities", "balance", "currency"),
    metric("other_short_term_investments", "Other short-term investments", "balance", "currency"),
    metric("long_term_debt_current", "Long-term debt (current portion)", "balance", "currency"),
    metric("long_term_debt_noncurrent", "Long-term debt (noncurrent)", "balance", "currency"),
    metric("convertible_debt_current", "Convertible debt (current)", "balance", "currency"),
    metric("convertible_debt_noncurrent", "Convertible debt (noncurrent)", "balance", "currency"),
    metric("notes_and_loans_noncurrent", "Notes and loans payable (noncurrent)", "balance", "currency"),
    metric("convertible_notes_noncurrent", "Convertible notes payable (noncurrent)", "balance", "currency"),
    metric("commercial_paper", "Commercial paper", "balance", "currency"),
    metric("short_term_borrowings", "Short-term borrowings", "balance", "currency"),
    metric("other_short_term_borrowings", "Other short-term borrowings", "balance", "currency"),
    metric("long_term_debt_and_lease_current", "Long-term debt and lease obligation (current)", "balance", "currency"),
    metric("long_term_debt_and_lease_noncurrent", "Long-term debt and lease obligation (noncurrent)", "balance", "currency"),
    metric("debt_current", "Debt (current)", "balance", "currency"),
    // Debt by owner policy (#949), placed by placeFinanceLeases. Each is the us-gaap finance lease liability, or before 2019 the capital lease obligation.
    metric("finance_lease_current", "Finance lease liability (current)", "balance", "currency"),
    metric("finance_lease_noncurrent", "Finance lease liability (noncurrent)", "balance", "currency"),
    metric("finance_lease", "Finance lease liability", "balance", "currency"),
    metric("remaining_performance_obligations", "Remaining performance obligations", "balance", "currency"),
    metric("accounts_receivable", "Accounts receivable (net, current)", "balance", "currency"),
    metric("inventory", "Inventory (net)", "balance", "currency"),
    metric("accounts_payable", "Accounts payable (current)", "balance", "currency"),
    metric("deferred_revenue", "Deferred revenue (current)", "balance", "currency"),
    metric("goodwill", "Goodwill", "balance", "currency"),
    metric("intangible_assets", "Intangible assets (net, excluding goodwill)", "balance", "currency"),
    metric("ppe_net", "Property, plant and equipment (net)", "balance", "currency"),
    metric("preferred_stock", "Preferred stock", "balance", "currency"),
    metric("noncontrolling_interest", "Noncontrolling interest", "balance", "currency"),
    metric("operating_lease_liabilities", "Operating lease liabilities", "balance", "currency"),
    metric("total_assets", "Total assets", "balance", "currency"),
    metric("total_liabilities", "Total liabilities", "balance", "currency"),
    // Keyed as stored: SEC ingestion maps us-gaap StockholdersEquity (parent
    // equity, before noncontrolling interest) to total_equity.
    metric("total_equity", "Stockholders' equity", "balance", "currency"),
    metric("shares_outstanding", "Shares outstanding", "share_count", "shares"),
    metric("share_price", "Share price", "price", "currency_per_share"),
  ].map((definition) => [definition.metric_key, definition]),
);

export type BalanceSide = "cash" | "debt";

/**
 * A balance net cash and total debt read (ADR 0006): its side, whether the
 * definition needs it, the keys that may be the same balance-sheet line beside
 * it on one date (`excludes`: both reported is conflicting evidence), and the
 * keys it totals (`contains`: beside it, a part is counted in it, #809), and
 * the keys it may hold or sit beside (`mayHold`: one stated at its positive
 * figure on one date is counted in it, and at another figure or zero each is a
 * line of its own, #884). Operating leases, equity investments, restricted cash,
 * pensions and finance-arm receivables are not components. Finance leases are
 * debt but not components: whether a debt line already holds one is the
 * filing's to say (placeFinanceLeases, #949).
 */
export type BalanceComponent = Readonly<{
  metric_key: MetricKey;
  side: BalanceSide;
  required: boolean;
  excludes?: ReadonlyArray<MetricKey>;
  contains?: ReadonlyArray<MetricKey>;
  mayHold?: ReadonlyArray<MetricKey>;
}>;

export const BALANCE_COMPONENTS = [
  { metric_key: "cash_and_equivalents", side: "cash", required: true },
  {
    metric_key: "marketable_securities_current", side: "cash", required: false,
    contains: ["available_for_sale_debt_securities_current"],
  },
  {
    metric_key: "marketable_securities_noncurrent", side: "cash", required: false,
    contains: ["available_for_sale_debt_securities_noncurrent"],
  },
  {
    metric_key: "short_term_investments", side: "cash", required: false,
    excludes: ["marketable_securities_current"],
    contains: ["other_short_term_investments", "available_for_sale_debt_securities_current"],
  },
  {
    metric_key: "debt_securities_current", side: "cash", required: false,
    excludes: ["marketable_securities_current"],
    contains: ["available_for_sale_debt_securities_current"],
  },
  // The same securities without their accrued interest, so never more than the
  // AFS figure and never a line beside it: Rockwell Medical and Quince state
  // both at one value for 2025-12-31 (NKE, INTU and IBM tag only this one).
  {
    metric_key: "available_for_sale_debt_securities_current", side: "cash", required: false,
    contains: ["available_for_sale_debt_securities_excluding_accrued_interest_current"],
  },
  {
    metric_key: "available_for_sale_debt_securities_noncurrent", side: "cash", required: false,
    contains: ["available_for_sale_debt_securities_excluding_accrued_interest_noncurrent"],
  },
  { metric_key: "available_for_sale_debt_securities_excluding_accrued_interest_current", side: "cash", required: false },
  { metric_key: "available_for_sale_debt_securities_excluding_accrued_interest_noncurrent", side: "cash", required: false },
  {
    metric_key: "marketable_securities", side: "cash", required: false,
    contains: ["marketable_securities_current", "marketable_securities_noncurrent"],
    excludes: ["short_term_investments", "debt_securities_current"],
  },
  { metric_key: "other_short_term_investments", side: "cash", required: false },
  { metric_key: "long_term_debt_current", side: "debt", required: false },
  // Notes and loans, and convertible notes, due after a year: beside noncurrent long-term debt, and convertible notes beside
  // convertible debt, a 10-K states each at that line's figure (Planet Fitness, Varonis) or inside it (Bruker) (#887, ADR 0006).
  { metric_key: "long_term_debt_noncurrent", side: "debt", required: false, contains: ["notes_and_loans_noncurrent", "convertible_notes_noncurrent"] },
  {
    metric_key: "convertible_debt_current", side: "debt", required: false,
    excludes: ["long_term_debt_current", "long_term_debt_and_lease_current"],
  },
  {
    metric_key: "convertible_debt_noncurrent", side: "debt", required: false,
    excludes: ["long_term_debt_noncurrent", "long_term_debt_and_lease_noncurrent"],
    contains: ["convertible_notes_noncurrent"],
  },
  { metric_key: "notes_and_loans_noncurrent", side: "debt", required: false },
  { metric_key: "convertible_notes_noncurrent", side: "debt", required: false },
  { metric_key: "commercial_paper", side: "debt", required: false },
  // A short-term debt line may hold commercial paper and current maturities (IBM's does) or sit beside them (Honeywell's
  // does), and the tags never say which. 10-Ks state one figure under both concepts only for one line (ADR 0006).
  {
    metric_key: "short_term_borrowings", side: "debt", required: false,
    contains: ["other_short_term_borrowings"],
    mayHold: ["commercial_paper", "long_term_debt_current", "long_term_debt_and_lease_current", "convertible_debt_current"],
  },
  { metric_key: "other_short_term_borrowings", side: "debt", required: false },
  { metric_key: "long_term_debt_and_lease_current", side: "debt", required: false, contains: ["long_term_debt_current"] },
  { metric_key: "long_term_debt_and_lease_noncurrent", side: "debt", required: false, contains: ["long_term_debt_noncurrent"] },
  {
    metric_key: "debt_current", side: "debt", required: false,
    contains: ["commercial_paper", "short_term_borrowings", "long_term_debt_and_lease_current", "convertible_debt_current"],
  },
] as const satisfies ReadonlyArray<BalanceComponent>;

const COMPONENT_BY_KEY = new Map<MetricKey, BalanceComponent>(BALANCE_COMPONENTS.map((component) => [component.metric_key, component]));

function transitiveContains(metricKey: MetricKey): ReadonlySet<MetricKey> {
  const nested = new Set<MetricKey>();
  const stack = [...(COMPONENT_BY_KEY.get(metricKey)?.contains ?? [])];
  while (stack.length > 0) {
    const key = stack.pop()!;
    if (nested.has(key)) continue;
    nested.add(key);
    for (const child of COMPONENT_BY_KEY.get(key)?.contains ?? []) stack.push(child);
  }
  return nested;
}

const CONTAINED_BY = new Map<MetricKey, ReadonlySet<MetricKey>>(
  BALANCE_COMPONENTS.map((component) => [component.metric_key, transitiveContains(component.metric_key)]),
);

/** Whether `total` includes `part`, directly or through a line it includes. */
export function includesComponent(total: BalanceComponent, part: BalanceComponent): boolean {
  return CONTAINED_BY.get(total.metric_key)?.has(part.metric_key) ?? false;
}

export function explainsAbsence(present: BalanceComponent, absent: BalanceComponent): boolean {
  return Boolean(present.excludes?.includes(absent.metric_key) || absent.excludes?.includes(present.metric_key)) || includesComponent(present, absent);
}

export type BalanceSelection<T> =
  | Readonly<{ ok: true; selected: ReadonlyArray<T> }>
  | Readonly<{ ok: false; reason: "overlapping" | "part_exceeds_total" }>;

// `mayHold` edges must stay acyclic and subordinate to any shared `contains` container.
export function selectBalanceComponents<T extends Readonly<{ component: BalanceComponent }>>(
  reported: ReadonlyArray<T>,
  exceeds: (parts: ReadonlyArray<T>, total: T) => boolean,
  samePositive: (a: T, b: T) => boolean,
): BalanceSelection<T> {
  const keys = new Set(reported.map(({ component }) => component.metric_key));
  if (reported.some(({ component }) => component.excludes?.some((key) => keys.has(key)))) {
    return { ok: false, reason: "overlapping" };
  }
  const contains = (total: T, part: T) => includesComponent(total.component, part.component)
    || ((total.component.mayHold?.includes(part.component.metric_key) ?? false) && samePositive(total, part));
  // Holding is transitive: short-term borrowings at the figure of current debt and leases that hold current maturities
  // at another figure would hold the maturities and sit beside them (#895).
  if (reported.some((total) => reported.some((line) => contains(total, line) && reported.some((part) => contains(line, part) && !contains(total, part))))) {
    return { ok: false, reason: "overlapping" };
  }
  const outermost = (lines: ReadonlyArray<T>) => lines.filter((part) => !lines.some((total) => contains(total, part)));
  if (reported.some((total) => {
    const parts = outermost(reported.filter((part) => contains(total, part)));
    return parts.length > 0 && exceeds(parts, total);
  })) {
    return { ok: false, reason: "part_exceeds_total" };
  }
  const selected = outermost(reported);
  // Two lines that each hold one part would count it twice.
  if (reported.some((part) => selected.filter((total) => contains(total, part)).length > 1)) return { ok: false, reason: "overlapping" };
  return { ok: true, selected };
}

export const FINANCE_LEASE_KEYS = ["finance_lease_current", "finance_lease_noncurrent", "finance_lease"] as const;
export type FinanceLeaseKey = (typeof FINANCE_LEASE_KEYS)[number];

/** The balance sheet line a filing puts a finance lease in, or two: debt lines, with the component each is stored as, one of its own, another liability, or a debt line and another together (`split`). */
export type FinanceLeaseLine =
  | Readonly<{ line: string; kind: "debt"; metric_keys: ReadonlyArray<MetricKey> }>
  | Readonly<{ line: string; kind: "own" | "other" | "split" }>;

/**
 * Whether total debt adds a lease (`counted`), already holds it in a debt line (`held`), or cannot tell (`unplaced`); `line` is what
 * says so, null when no reported debt line could hold it, and `parts` the sum of the parts where the undivided figure disagrees with it.
 */
export type FinanceLeasePlacement =
  | Readonly<{ metric_key: FinanceLeaseKey; placed: "counted"; line: FinanceLeaseLine | null }>
  | Readonly<{ metric_key: FinanceLeaseKey; placed: "held"; by: string }>
  | Readonly<{ metric_key: FinanceLeaseKey; placed: "unplaced"; parts?: ExactRational }>;

/**
 * Finance leases count as debt and operating leases do not (owner, 2026-12-19,
 * #949, ADR 0006): each lease a filing states for a balance date is counted
 * once, by where the filing puts it. `leases` holds each stated figure, null
 * for one the filing has without a usable figure; `debt` each debt component
 * stated for the date; `named` the line the filing names for a lease.
 *
 * A lease is read as its current and noncurrent terms: the parts stated, or one
 * part and the rest of the undivided figure. Each term is placed on its own:
 *
 * 1. A named line decides: a debt line on file, above zero and as large as the
 *    lease holds it, any other line does not, and one shared between the two
 *    cannot tell. The line of an undivided figure is that of a part with none.
 * 2. A debt and lease line holds its term's lease by its definition, on the same
 *    terms, and beside a noncurrent one so does current debt ("current maturity
 *    of long-term debt and capital lease obligations"): MU's 10-K names both.
 * 3. Where no debt line of its term is as large as the lease, none holds it.
 * 4. Otherwise nothing says. us-gaap defines long-term debt without leases, yet
 *    HCA's holds 758M of them, and equal figures cannot tell IBM, whose line
 *    holds its leases, from LIN, whose does not.
 *
 * Parts that do not come to the undivided figure leave neither to take: Cencora's
 * FY2019 10-K states 320.518M noncurrent beside an undivided zero. The rest of an
 * undivided figure has no row of its own, so it counts only with its part, and is
 * held only where the lines that hold the terms are, together, as large as the
 * undivided figure (#957).
 */
export function placeFinanceLeases(
  leases: ReadonlyMap<FinanceLeaseKey, ExactRational | null>,
  debt: ReadonlyMap<MetricKey, ExactRational>,
  named: ReadonlyMap<FinanceLeaseKey, FinanceLeaseLine>,
): FinanceLeasePlacement[] {
  const noncurrent = debt.has("long_term_debt_and_lease_noncurrent") ? ["long_term_debt_and_lease_noncurrent"] : [];
  const current = debt.has("long_term_debt_and_lease_current") ? ["long_term_debt_and_lease_current"] : noncurrent.length > 0 && debt.has("debt_current") ? ["debt_current"] : [];
  const place = (metric_key: FinanceLeaseKey, lease: ExactRational | null, line: FinanceLeaseLine | undefined): FinanceLeasePlacement[] => {
    if (lease !== null && rationalSign(lease) === 0) return [];
    const heldBy = (by: string, keys: ReadonlyArray<MetricKey>): FinanceLeasePlacement[] => {
      const lines = keys.map((key) => debt.get(key) ?? ZERO);
      const together = total(outermost(keys).map((key) => debt.get(key) ?? ZERO));
      const holds = lines.every((value) => rationalSign(value) > 0) && together !== null && (lease === null || compareRationals(together, lease) >= 0);
      return [holds ? { metric_key, placed: "held", by } : { metric_key, placed: "unplaced" }];
    };
    if (line?.kind === "debt") return heldBy(line.line, line.metric_keys);
    if (line !== undefined) return [lease === null || line.kind === "split" ? { metric_key, placed: "unplaced" } : { metric_key, placed: "counted", line }];
    const undivided = metric_key === "finance_lease";
    const holders = undivided ? [...current, ...noncurrent] : metric_key === "finance_lease_current" ? current : noncurrent;
    if (holders.length === (undivided ? 2 : 1)) return heldBy(holders.join(" and "), holders);
    // An undivided lease has a part in each term, so any debt line may hold one of them.
    const mayHold = [...debt].some(([key, value]) => rationalSign(value) > 0
      && (undivided || lease === null || (key.endsWith("_noncurrent") === (metric_key === "finance_lease_noncurrent") && compareRationals(value, lease) >= 0)));
    return [lease === null || mayHold ? { metric_key, placed: "unplaced" } : { metric_key, placed: "counted", line: null }];
  };

  const whole = leases.get("finance_lease");
  const parts = LEASE_TERMS.filter((key) => leases.has(key));
  const line = named.get("finance_lease");
  const placePart = (key: FinanceLeaseKey, lease: ExactRational | null) => place(key, lease, named.get(key) ?? line);
  // The debt lines a term's lease is held by, as `place` finds them.
  const holderKeys = (key: FinanceLeaseKey): ReadonlyArray<MetricKey> => {
    const own = named.get(key) ?? line;
    if (own?.kind === "debt") return own.metric_keys;
    return key === "finance_lease_current" ? current : noncurrent;
  };
  // Each term fits its line, but held together they fit only if their lines are, together, as large; a line inside another adds nothing.
  const holdTogether = (terms: ReadonlyArray<FinanceLeasePlacement>, amount: ExactRational | null): boolean => {
    const together = total(outermost(terms.flatMap((term) => holderKeys(term.metric_key))).map((key) => debt.get(key) ?? ZERO));
    return amount === null || (together !== null && compareRationals(together, amount) >= 0);
  };
  const placeParts = () => {
    const placed = parts.flatMap((key) => placePart(key, leases.get(key)!));
    return placed.length > 1 && placed.every((lease) => lease.placed === "held") && !holdTogether(placed, total(parts.map((key) => leases.get(key)!)))
      ? parts.map((metric_key): FinanceLeasePlacement => ({ metric_key, placed: "unplaced" }))
      : placed;
  };
  if (whole === undefined) return placeParts();
  if (parts.length === 0) return place("finance_lease", whole, line);
  // Two lines of their own may be two leases, the undivided concept on one of them, so neither is read as the other's part.
  const apart = line?.kind === "own" && parts.some((key) => named.get(key)?.kind === "own");

  // The undivided figure where both terms are in debt lines or both are in none: the rest of it has no row to count apart.
  const asOne = (figure: (key: FinanceLeaseKey) => ExactRational | null): FinanceLeasePlacement[] => {
    const terms = LEASE_TERMS.flatMap((key) => placePart(key, figure(key)));
    const unplaced: FinanceLeasePlacement[] = [
      // With no undivided figure to name, the parts on file that kept it out are named.
      ...(whole === null ? terms.filter((term) => term.placed === "unplaced" && leases.has(term.metric_key)) : []),
      { metric_key: "finance_lease", placed: "unplaced" },
    ];
    // A lease that places no term certifies nothing.
    if (apart || terms.length === 0 || terms.some((term) => term.placed === "unplaced")) return unplaced;
    // Every reading below certifies, so each holds: a part on file with no usable figure is held, by definition, never
    // counted at a figure derived for it; and the lines that hold terms are, together, as large as the lease they hold.
    const unusable = LEASE_TERMS.filter((key) => leases.get(key) === null);
    if (!unusable.every((key) => terms.some((term) => term.metric_key === key && term.placed === "held"))) return unplaced;
    const held = terms.filter((term) => term.placed === "held");
    const counted = terms.filter((term) => term.placed === "counted");
    if (!holdTogether(held, counted.length > 0 ? null : whole ?? total(LEASE_TERMS.map(figure)))) return unplaced;
    if (counted.length === 0) return [{ metric_key: "finance_lease", placed: "held", by: [...new Set(held.map(({ by }) => by))].join(" and ") }];
    if (whole === null) return unplaced;
    if (held.length === 0) return [{ metric_key: "finance_lease", placed: "counted", line: line ?? null }];
    // A part counted from its own row beside the rest held: each term as it is placed. The rest has no row to count.
    return counted.every((term) => leases.get(term.metric_key) != null) ? terms : unplaced;
  };
  const figures = parts.map((key) => leases.get(key)!);
  const sum = total(figures);
  const rest = whole === null || sum === null ? null : subtractRationals(whole, sum);
  if (whole === null || sum === null || rest === null) {
    const above = whole !== null && figures.some((figure) => figure && compareRationals(figure, whole) > 0);
    // An undivided figure that cannot be used may have a share in a term its part puts at zero. Beside a known one, a part
    // with no usable figure is what the other part leaves of it, so its line is checked against that.
    return above ? [{ metric_key: "finance_lease", placed: "unplaced" }] : asOne((key) => {
      const value = leases.get(key) ?? null;
      if (whole === null) return value !== null && rationalSign(value) === 0 ? null : value;
      const other = leases.get(key === "finance_lease_current" ? "finance_lease_noncurrent" : "finance_lease_current");
      const left = value ?? (other == null ? null : subtractRationals(whole, other));
      // Nothing left for a part on file says only that its figure is unknown, never that it is zero.
      return value === null && left !== null && rationalSign(left) <= 0 && leases.has(key) ? null : left;
    });
  }
  // One part short of the undivided figure leaves a rest; a part is above it, or two parts differ from it, by rounding alone.
  if (parts.length === 1 && rationalSign(rest) > 0) return asOne((key) => leases.get(key) ?? rest);
  if (!roundsToZero(rest, [...figures, whole])) return [{ metric_key: "finance_lease", placed: "unplaced", parts: sum }];
  // One part at the undivided figure, each on a line of its own, may be two leases, so rounding does not make them one.
  // Two parts above zero, each on a line of its own, that come to it make it their subtotal.
  const subtotal = parts.length === 2 && parts.every((key) => named.get(key)?.kind === "own" && rationalSign(leases.get(key)!) > 0);
  if (apart && !subtotal) return [{ metric_key: "finance_lease", placed: "unplaced" }];
  return line !== undefined && !parts.some((key) => named.has(key)) ? place("finance_lease", whole, line) : placeParts();
}

const LEASE_TERMS = ["finance_lease_current", "finance_lease_noncurrent"] as const;

/** Debt lines once each, without a line another of them includes: what they hold together. */
function outermost(keys: ReadonlyArray<MetricKey>): ReadonlyArray<MetricKey> {
  const unique = [...new Set(keys)];
  return unique.filter((key) => !unique.some((other) => other !== key && includesComponent(COMPONENT_BY_KEY.get(other)!, COMPONENT_BY_KEY.get(key)!)));
}

function total(values: ReadonlyArray<ExactRational | null>): ExactRational | null {
  return values.reduce<ExactRational | null>((sum, value) => sum && value && addRationals(sum, value), ZERO);
}

/**
 * Whether what is left between figures is their rounding: at most half a unit of the last digit each is printed to.
 * companyfacts keeps no printed decimals, so a unit is read from trailing zeros and is a million at most.
 */
export function roundsToZero(left: ExactRational, figures: ReadonlyArray<ExactRational>): boolean {
  const halves = total(figures.map((value) => (rationalSign(value) === 0 ? ZERO : rationalFromDecimal({ coefficient: 5n, scale: Math.max(-6, value.numerator.scale) + 1 }))));
  const size = rationalSign(left) < 0 ? subtractRationals(ZERO, left) : left;
  return halves !== null && size !== null && compareRationals(size, halves) <= 0;
}

export function resolveMetricDefinition(metricKey: MetricKey): MetricDefinition | null {
  return METRIC_CATALOG_V1.get(metricKey) ?? null;
}

// How a figure in each concept scope (#731, #743, #875, #910) reads: its own label, and its part of a free cash flow, where the
// reviewed concepts read "OCF" and "PP&E cash capex". One EPS scope covers both basic and diluted EPS.
const SCOPE_LABELS: Readonly<Record<ConceptScopeV1["kind"], ReadonlyArray<Readonly<{ metric_key: MetricKey; label: string; in_free_cash_flow?: string }>>>> = {
  productive_assets_capex: [{ metric_key: "capex", label: "Capital expenditures (productive-asset cash payments, may include intangibles)", in_free_cash_flow: "productive-asset capex" }],
  continuing_operations_ocf: [{ metric_key: "operating_cash_flow", label: "Operating cash flow (continuing operations, excludes discontinued operations)", in_free_cash_flow: "continuing-operations OCF" }],
  continuing_operations_eps: [
    { metric_key: "eps_basic", label: "EPS (basic, continuing operations, excludes discontinued operations)" },
    { metric_key: "eps_diluted", label: "EPS (diluted, continuing operations, excludes discontinued operations)" },
  ],
  all_classes_dividends: [{ metric_key: "dividends_paid", label: "Dividends paid (all classes, may include preferred and noncontrolling-interest dividends)" }],
  all_equity_repurchases: [{ metric_key: "share_repurchases", label: "Share repurchases (all equity, may include preferred stock)" }],
  nonoperating_interest_expense: [{ metric_key: "interest_expense", label: "Interest expense (nonoperating, leaves out interest classified as operating)" }],
  debt_interest_expense: [{ metric_key: "interest_expense", label: "Interest expense (interest on debt only, leaves out interest on other obligations)" }],
  without_depletion_da: [{ metric_key: "depreciation_and_amortization", label: "Depreciation and amortization (leaves out depletion)" }],
  depreciation_only_da: [{ metric_key: "depreciation_and_amortization", label: "Depreciation (leaves out amortization and depletion)" }],
};

/**
 * The label of a figure, so that one filed in a concept scope never reads as its metric's reviewed concept (#731).
 * The scope is an engine measure's concept_scopes or a bound input's inference; free cash flow names each part's.
 * Null for a key the catalog does not know.
 */
export function figureLabel(metricKey: MetricKey, scope: ReadonlyArray<string> | Pick<FactInferenceV1, "kind"> | undefined): string | null {
  const kinds = scope === undefined ? [] : "kind" in scope ? [scope.kind] : scope;
  const part = (metric: MetricKey) => kinds.flatMap((kind) => (Object.hasOwn(SCOPE_LABELS, kind) ? SCOPE_LABELS[kind as ConceptScopeV1["kind"]] : [])).find((entry) => entry.metric_key === metric);
  if (metricKey === "free_cash_flow") return `Free cash flow (${part("operating_cash_flow")?.in_free_cash_flow ?? "OCF"} less ${part("capex")?.in_free_cash_flow ?? "PP&E cash capex"})`;
  return part(metricKey)?.label ?? resolveMetricDefinition(metricKey)?.label ?? null;
}
