// SEC EDGAR primary-source anchor (spec §6.3.1).
//
// Models data.sec.gov's per-issuer XBRL `companyfacts` payload, builds a
// `Source` row pointing at a specific filing accession, and extracts a
// `NormalizedStatementInput` from the payload for a (fiscal_year,
// fiscal_period, family) target. US-GAAP concept names map to canonical
// `metric_key`s aligned with `db/seed/metrics.sql`, so values extracted
// here resolve through the metric-mapper to the same `metric_id`s a
// hand-seeded registry uses.

import { createHash } from "node:crypto";
import type { NoncontrollingInterestInferenceV1 } from "../../financial-core/src/contracts.ts";
import type {
  FiscalPeriod,
  NormalizedStatementInput,
  StatementFamily,
  StatementLine,
} from "./statement.ts";
import type { IssuerSubjectRef, UUID } from "./subject-ref.ts";
import {
  assertIso8601Utc,
  assertPositiveInteger,
  assertUuid,
} from "./validators.ts";
import { boundedInteger, isSourceNumber } from "./lossless-financial-json.ts";
import { correctSecTaggingErrors } from "./sec-tagging-errors.ts";
import { FINANCE_LEASE_KEYS } from "../../financial-core/src/definitions.ts";
import { canonicalDecimalString, parseFinancialDecimal } from "../../financial-core/src/exact-decimal.ts";
import { addRationals, rationalFromDecimal, rationalToValue } from "../../financial-core/src/rational.ts";

// --- Companyfacts schema ---------------------------------------------------

export type SecConceptValue = {
  end: string;
  start?: string;
  /** Legacy JavaScript number; strict financial paths use val_token instead. */
  val: number;
  /** Exact source token when the response was parsed losslessly. */
  val_token?: string;
  accn: string;
  fy: number;
  fp: string;
  form: string;
  filed: string;
  frame?: string;
  /** A value computed from others (a discrete quarter): the filed values it came from. */
  derived_from?: Readonly<{ minuend: SecConceptValue; subtrahends: ReadonlyArray<SecConceptValue> }>;
  /** A share count filed without its scale, and the same filing's figures that prove it (correctSecTaggingErrors). */
  scale?: SecShareScale;
};

/** The scale a share count is read at, `factor` times its token, because the same filing's net income over this EPS ties to it only there (#932). */
export type SecShareScale = Readonly<{ factor: string; eps_concept: string; eps: string; net_income: string }>;

export type SecConcept = {
  label: string;
  description: string;
  units: Record<string, ReadonlyArray<SecConceptValue>>;
  /** USD values left out of `units` because their own filing refutes them (correctSecTaggingErrors). */
  refuted?: ReadonlyArray<SecConceptValue>;
};

export type SecCompanyFacts = {
  cik: number;
  entityName: string;
  facts: {
    "us-gaap"?: Record<string, SecConcept>;
    dei?: Record<string, SecConcept>;
  };
};

// --- Fetcher abstraction ---------------------------------------------------

/** What one SEC fetch proves: which URL returned these bytes, and when the body was fully read. */
export type SecFetchEvidence = Readonly<{
  url: string;
  body_sha256: string;
  completed_at: string;
}>;

export type SecFetchResult = SecFetchEvidence & Readonly<{ json: unknown }>;

export type SecEdgarFetcher = (path: string) => Promise<SecFetchResult>;

export class SecEdgarFetchError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "SecEdgarFetchError";
    this.status = status;
  }
}

export function companyFactsPath(cik: number): string {
  assertPositiveInteger(cik, "companyFactsPath.cik");
  return `/api/xbrl/companyfacts/CIK${String(cik).padStart(10, "0")}.json`;
}

export type SecCompanyFactsFetch = Readonly<{ facts: SecCompanyFacts; evidence: SecFetchEvidence }>;

export async function fetchCompanyFacts(
  fetcher: SecEdgarFetcher,
  cik: number,
): Promise<SecCompanyFactsFetch> {
  const { json, ...evidence } = await fetcher(companyFactsPath(cik));
  const raw = fromLosslessCompanyFacts(json);
  assertCompanyFacts(raw, "fetchCompanyFacts.response");
  return { facts: correctSecTaggingErrors(raw), evidence };
}

// A lossless response carries SourceNumber tokens where the companyfacts
// schema has numbers: the top-level cik, and each concept value's val and fy.
// This walks exactly that structure. cik and fy become bounded integers; val
// keeps its exact token in val_token beside the number the legacy statement
// reader uses. A token anywhere else is a schema change and is rejected, never
// silently rounded. Plain-number fixtures pass through unchanged.
function fromLosslessCompanyFacts(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const { cik, facts, ...rest } = raw;
  rejectStrayNumbers(rest, "companyfacts");
  return {
    ...rest,
    // Some companies' cik is served as a zero-padded string ("0002023554").
    cik: isSourceNumber(cik) ? boundedInteger(cik, "cik", { min: 1, max: 9_999_999_999 }) : typeof cik === "string" && /^\d{1,10}$/u.test(cik) ? Number(cik) : cik,
    facts: mapRecord(facts, (taxonomy) => mapRecord(taxonomy, losslessConcept)),
  };
}

function losslessConcept(concept: unknown): unknown {
  if (!isRecord(concept)) return concept;
  const { units, ...rest } = concept;
  rejectStrayNumbers(rest, "companyfacts concept");
  return { ...rest, units: mapRecord(units, (values) => (Array.isArray(values) ? values.flatMap(losslessConceptValue) : values)) };
}

// SEC serves fy 0 on some points of old 8-Ks and 10-Qs (#961). Such a point names no fiscal year, so it is dropped
// rather than failing the issuer; a token that is not an integer is still a schema change, and rejected.
function losslessConceptValue(entry: unknown): unknown[] {
  if (!isRecord(entry)) return [entry];
  const { val, fy, ...rest } = entry;
  rejectStrayNumbers(rest, "companyfacts value");
  if (isSourceNumber(fy) && /^-?\d+$/u.test(fy.token) && (Number(fy.token) < 1900 || Number(fy.token) > 2200)) return [];
  const year = isSourceNumber(fy) ? boundedInteger(fy, "fy", { min: 1900, max: 2200 }) : fy;
  return [isSourceNumber(val) ? { ...rest, fy: year, val: Number(val.token), val_token: val.token } : { ...rest, fy: year, val }];
}

function rejectStrayNumbers(fields: Record<string, unknown>, label: string): void {
  const stray = Object.keys(fields).find((key) => isSourceNumber(fields[key]));
  if (stray !== undefined) throw new Error(`${label}.${stray}: unexpected numeric field`);
}

function mapRecord(value: unknown, map: (child: unknown) => unknown): unknown {
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, map(child)]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) && !isSourceNumber(value);
}

// Top-level shape only — concept and unit walking is defended structurally
// in extractStatement. A deep XBRL validator is out of scope.
export function assertCompanyFacts(
  value: unknown,
  label: string,
): asserts value is SecCompanyFacts {
  if (!value || typeof value !== "object") {
    throw new Error(`${label}: must be an object`);
  }
  const v = value as Record<string, unknown>;
  assertPositiveInteger(v.cik, `${label}.cik`);
  if (typeof v.entityName !== "string" || v.entityName.length === 0) {
    throw new Error(`${label}.entityName: must be a non-empty string`);
  }
  if (!v.facts || typeof v.facts !== "object") {
    throw new Error(`${label}.facts: must be an object`);
  }
}

// --- Source row ------------------------------------------------------------

// `provider` and `license_class` match db/seed/sources.sql so dedup against
// the seeded base row works on (provider, kind) rather than on string
// drift between value-object and seed.
export type SecSource = {
  source_id: UUID;
  provider: "sec_edgar";
  kind: "filing";
  canonical_url: string;
  trust_tier: "primary";
  license_class: "public";
  retrieved_at: string;
  content_hash: string;
};

export type BuildSecSourceInput = {
  source_id: UUID;
  cik: number;
  accession_number: string;
  retrieved_at: string;
  content_hash: string;
};

export function buildSecSource(input: BuildSecSourceInput): SecSource {
  assertUuid(input.source_id, "buildSecSource.source_id");
  assertPositiveInteger(input.cik, "buildSecSource.cik");
  if (!ACCESSION_PATTERN.test(input.accession_number)) {
    throw new Error(
      `buildSecSource.accession_number: must match NNNNNNNNNN-NN-NNNNNN; received "${input.accession_number}"`,
    );
  }
  assertIso8601Utc(input.retrieved_at, "buildSecSource.retrieved_at");
  if (typeof input.content_hash !== "string" || input.content_hash.length === 0) {
    throw new Error(`buildSecSource.content_hash: must be a non-empty string`);
  }
  return Object.freeze({
    source_id: input.source_id,
    provider: "sec_edgar",
    kind: "filing",
    canonical_url: edgarFilingUrl(input.cik, input.accession_number),
    trust_tier: "primary",
    license_class: "public",
    retrieved_at: input.retrieved_at,
    content_hash: input.content_hash,
  });
}

const ACCESSION_PATTERN = /^\d{10}-\d{2}-\d{6}$/;

function edgarFilingUrl(cik: number, accession_number: string): string {
  // EDGAR archive URL: cik unpadded, accession-no-dashes in path, with-dashes in filename.
  const accnNoDashes = accession_number.replace(/-/g, "");
  return `https://www.sec.gov/Archives/edgar/data/${cik}/${accnNoDashes}/${accession_number}-index.htm`;
}

// --- US-GAAP concept → metric_key mapping ----------------------------------

// Order matters: extractStatement walks this map in declared order so
// concept-name aliases collapse deterministically. Modern (post-ASC 606)
// names appear before legacy aliases so transition-year filings — where
// both `RevenueFromContractWithCustomerExcludingAssessedTax` and
// `Revenues` are present — pick the modern tag.
export const US_GAAP_TO_METRIC_KEY: Readonly<Record<string, string>> = {
  // Revenue (modern → legacy; IncludingAssessedTax last so it only fills gaps like CRWD without overriding Revenues)
  RevenueFromContractWithCustomerExcludingAssessedTax: "revenue",
  SalesRevenueNet: "revenue",
  Revenues: "revenue",
  RevenueFromContractWithCustomerIncludingAssessedTax: "revenue",

  // Costs and gross profit
  CostOfGoodsAndServicesSold: "cost_of_revenue",
  CostOfRevenue: "cost_of_revenue",
  GrossProfit: "gross_profit",

  // Operating
  OperatingExpenses: "operating_expenses",
  ResearchAndDevelopmentExpense: "research_and_development",
  ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost: "research_and_development",
  SellingGeneralAndAdministrativeExpense: "sga_expense",
  OperatingIncomeLoss: "operating_income",

  // Income before income taxes, including equity-method income. A filer that
  // reports its affiliates' profit after tax (CAT) tags only the figure before
  // that profit, a different figure, so it keeps its own key.
  IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest: "pretax_income",
  IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments: "pretax_income_before_equity_method",
  IncomeTaxExpenseBenefit: "income_tax_expense",
  // The 2024 taxonomy added InterestExpenseNonoperating, which leaves out
  // interest a filer classifies as operating. A filer that tags only it
  // certifies with that scope recorded; a filing that tags both is read as the
  // total, since this order picks the first concept with a value.
  InterestExpense: "interest_expense",
  InterestExpenseNonoperating: "interest_expense",
  InterestExpenseDebt: "interest_expense",
  // The expense recognized, which can differ from the cash flow add-back
  // (stock_based_compensation): ADBE, NVDA.
  AllocatedShareBasedCompensationExpense: "stock_based_compensation_expense",

  // Net income attributable to the parent
  NetIncomeLoss: "net_income",

  // EPS. Some filers (MNST) tag only the continuing-operations EPS, which
  // certifies with that scope recorded (#875); a filing that tags both is read
  // as the total, since this order picks the first concept with a value.
  EarningsPerShareBasic: "eps_basic",
  EarningsPerShareDiluted: "eps_diluted",
  IncomeLossFromContinuingOperationsPerBasicShare: "eps_basic",
  IncomeLossFromContinuingOperationsPerDilutedShare: "eps_diluted",

  // Shares
  WeightedAverageNumberOfSharesOutstandingBasic: "weighted_average_basic_shares",
  WeightedAverageNumberOfDilutedSharesOutstanding: "weighted_average_diluted_shares",

  // Cash flow (a 10-Q reports these year to date). Some filers (CAT and COST
  // through FY2018) tag only the continuing-operations OCF, which certifies with
  // that scope recorded (#743); a filing that tags both is read as the total.
  NetCashProvidedByUsedInOperatingActivities: "operating_cash_flow",
  NetCashProvidedByUsedInOperatingActivitiesContinuingOperations: "operating_cash_flow",
  // A payment, reported as a positive outflow. Some filers (NVDA) tag only the
  // broader productive-assets line, which may add purchased intangibles. It
  // certifies with that scope recorded (#731); a filing that tags both is read
  // as PP&E, since this order picks the first concept with a value.
  PaymentsToAcquirePropertyPlantAndEquipment: "capex",
  PaymentsToAcquireProductiveAssets: "capex",
  ShareBasedCompensation: "stock_based_compensation",
  // The cash flow add-back. Depletion is zero for a filer with no natural resources.
  // A filer whose add-back leaves out depletion (MCD) or amortization (UNP) tags
  // a narrower concept, which certifies with that scope recorded; a filing that
  // tags more than one is read as the broadest its own figures do not refute
  // (correctSecTaggingErrors).
  DepreciationDepletionAndAmortization: "depreciation_and_amortization",
  DepreciationAndAmortization: "depreciation_and_amortization",
  Depreciation: "depreciation_and_amortization",
  // Payments, reported as positive outflows (#910). Some filers (AAPL, NVDA) tag
  // dividends to every class, which can include preferred and noncontrolling
  // interests, and a few tag repurchases of any equity, instead of the common
  // stock line. Each certifies with that scope recorded; a filing that tags both
  // is read as common stock, since this order picks the first concept with a value.
  PaymentsOfDividendsCommonStock: "dividends_paid",
  PaymentsOfDividends: "dividends_paid",
  PaymentsForRepurchaseOfCommonStock: "share_repurchases",
  PaymentsForRepurchaseOfEquity: "share_repurchases",
  PaymentsToAcquireBusinessesNetOfCashAcquired: "acquisitions_cash",

  // Balance sheet (instants at the period end)
  Assets: "total_assets",
  Liabilities: "total_liabilities",
  StockholdersEquity: "total_equity",
  CashAndCashEquivalentsAtCarryingValue: "cash_and_equivalents",
  // Each investment concept is its own figure: marketable securities may hold
  // equities, debt securities hold none, and short-term investments may hold
  // time deposits that are not securities.
  MarketableSecuritiesCurrent: "marketable_securities_current",
  MarketableSecuritiesNoncurrent: "marketable_securities_noncurrent",
  DebtSecuritiesCurrent: "debt_securities_current",
  AvailableForSaleSecuritiesDebtSecuritiesCurrent: "available_for_sale_debt_securities_current",
  AvailableForSaleSecuritiesDebtSecuritiesNoncurrent: "available_for_sale_debt_securities_noncurrent",
  DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent: "available_for_sale_debt_securities_excluding_accrued_interest_current",
  DebtSecuritiesAvailableForSaleExcludingAccruedInterestNoncurrent: "available_for_sale_debt_securities_excluding_accrued_interest_noncurrent",
  ShortTermInvestments: "short_term_investments",
  LongTermDebtCurrent: "long_term_debt_current",
  LongTermDebtNoncurrent: "long_term_debt_noncurrent",
  ConvertibleDebtCurrent: "convertible_debt_current",
  ConvertibleDebtNoncurrent: "convertible_debt_noncurrent",
  LongTermNotesAndLoans: "notes_and_loans_noncurrent",
  ConvertibleLongTermNotesPayable: "convertible_notes_noncurrent",
  CommercialPaper: "commercial_paper",
  ShortTermBorrowings: "short_term_borrowings",
  MarketableSecurities: "marketable_securities",
  OtherShortTermInvestments: "other_short_term_investments",
  OtherShortTermBorrowings: "other_short_term_borrowings",
  LongTermDebtAndCapitalLeaseObligationsCurrent: "long_term_debt_and_lease_current",
  LongTermDebtAndCapitalLeaseObligations: "long_term_debt_and_lease_noncurrent",
  DebtCurrent: "debt_current",
  // Finance leases, debt by owner policy (#949), each beside its name before ASC 842 (2019): the same liability, so either certifies.
  FinanceLeaseLiabilityCurrent: "finance_lease_current",
  CapitalLeaseObligationsCurrent: "finance_lease_current",
  FinanceLeaseLiabilityNoncurrent: "finance_lease_noncurrent",
  CapitalLeaseObligationsNoncurrent: "finance_lease_noncurrent",
  FinanceLeaseLiability: "finance_lease",
  CapitalLeaseObligations: "finance_lease",
  RevenueRemainingPerformanceObligation: "remaining_performance_obligations",
  // Working capital, operating assets, and EV-bridge lines (outside cash/debt BALANCE_COMPONENTS).
  AccountsReceivableNetCurrent: "accounts_receivable",
  InventoryNet: "inventory",
  AccountsPayableCurrent: "accounts_payable",
  ContractWithCustomerLiabilityCurrent: "deferred_revenue",
  DeferredRevenueCurrent: "deferred_revenue",
  Goodwill: "goodwill",
  IntangibleAssetsNetExcludingGoodwill: "intangible_assets",
  PropertyPlantAndEquipmentNet: "ppe_net",
  PreferredStockValue: "preferred_stock",
  MinorityInterest: "noncontrolling_interest",
  StockholdersEquityAttributableToNoncontrollingInterest: "noncontrolling_interest",
  OperatingLeaseLiability: "operating_lease_liabilities",
  // ponytail: no total_debt. Filers split debt across LongTermDebt, its current and
  // noncurrent parts, and commercial paper; summing tags is a definition, not a
  // reported figure. Add it with a reviewed debt definition (#226).

  // Net income including noncontrolling interest, last: one whose period
  // disagrees is dropped alone, so it is never the value the others are
  // checked against.
  ProfitLoss: "net_income_consolidated",
};

const UNIT_TO_LINE_UNIT: Readonly<Record<string, { unit: string; currency?: string }>> = {
  USD: { unit: "currency", currency: "USD" },
  "USD/shares": { unit: "currency_per_share", currency: "USD" },
  shares: { unit: "shares" },
  pure: { unit: "pure" },
};

// --- Statement extraction --------------------------------------------------

export type ExtractStatementInput = {
  subject: IssuerSubjectRef;
  facts: SecCompanyFacts;
  family: StatementFamily;
  fiscal_year: number;
  fiscal_period: FiscalPeriod;
  accession_number?: string;
  source_id: UUID;
  as_of: string;
  reported_at?: string | null;
};

/** Exact source token for an extracted line, with the locator that proves it. */
export type SecSourceToken = Readonly<{
  token: string;
  concept: string;
  unit: string;
  accn: string;
  /** The filing's form, the value's own: 10-K or 10-Q for an original, which selection takes, and also their amendments for a later statement. */
  form: string;
  /** The filing's date as SEC lists it with the value. */
  filed: string;
  start: string | null;
  end: string;
  /** The token is a count filed without this scale (#932). */
  scale?: SecShareScale;
}>;

/** Where companyfacts states a value: a token's place, or a derived value's own filing and period. */
export type SecValueLocation = Omit<SecSourceToken, "token" | "scale">;

export function secTokenLocator(cik: number, token: SecValueLocation): string {
  return `sec_edgar:companyfacts:CIK${String(cik).padStart(10, "0")}#${token.concept}|${token.unit}|${token.accn}|${token.start ?? ""}..${token.end}`;
}

/** Binds the exact token to its location in the SEC response. */
export function secTokenProofHash(cik: number, token: SecSourceToken): string {
  return createHash("sha256")
    .update(JSON.stringify(["sec_edgar_companyfacts.v1", cik, token.concept, token.unit, token.accn, token.start, token.end, token.token]))
    .digest("hex");
}

export function sourceIdForAccession(accessionNumber: string): UUID {
  const hash = createHash("sha256").update(accessionNumber).digest("hex").slice(0, 32).split("");
  hash[12] = "4";
  hash[16] = ((Number.parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  const hex = hash.join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}` as UUID;
}

export const SEC_COVER_COUNT_CONCEPT = "EntityCommonStockSharesOutstanding";

/**
 * The cover-page counts of the registrant's common shares outstanding that an
 * accession's 10-K or 10-Q lists (dei), each as of its own date. Companyfacts
 * carries undimensioned values only, so a registrant that tags one count per
 * share class lists none of them.
 */
export function secCoverCountValues(facts: SecCompanyFacts, accessionNumber: string): SecConceptValue[] {
  return (facts.facts.dei?.[SEC_COVER_COUNT_CONCEPT]?.units?.shares ?? [])
    .filter((value) => value.accn === accessionNumber && (value.form === "10-K" || value.form === "10-Q"));
}

export function extractStatement(input: ExtractStatementInput): NormalizedStatementInput {
  return extractStatementWithTokens(input).statement;
}

/**
 * One selection pass that yields the legacy statement plus, for each line
 * taken verbatim from a losslessly parsed value, its exact source token.
 */
export function extractStatementWithTokens(input: ExtractStatementInput): {
  statement: NormalizedStatementInput;
  tokens: ReadonlyMap<string, SecSourceToken>;
  // For each derived line, the filed values it was computed from (their
  // filings may differ from the statement's own).
  derivations: ReadonlyMap<string, SecDerivation>;
  // For each line that stands in for the other net income, why it may.
  inferences: ReadonlyMap<string, NoncontrollingInterestInferenceV1>;
  // For each line its filing states only as parts, the parts and what corroborates their sum (#914).
  sums: ReadonlyMap<string, SecPartsSum>;
} {
  const familyKeys = FAMILY_KEYS[input.family];
  const select = FAMILY_SELECTORS[input.family];
  const usGaap = input.facts.facts["us-gaap"];
  if (!usGaap) {
    throw new Error(
      `extractStatement: companyfacts has no "us-gaap" taxonomy for ${input.facts.entityName}`,
    );
  }
  const selection: SecStatementValueSelection = {
    fiscal_year: input.fiscal_year,
    fiscal_period: input.fiscal_period,
    accession_number: input.accession_number,
    fiscal_window: secFiscalYearWindow(input.facts, input.fiscal_year),
  };

  const selectionDescription = statementSelectionDescription(input.fiscal_period);
  const lines: StatementLine[] = [];
  const tokens = new Map<string, SecSourceToken>();
  const derivations = new Map<string, SecDerivation>();
  const seenKeys = new Set<string>();
  const observedCurrencies = new Set<string>();
  let resolvedPeriodStart: string | null = null;
  let resolvedPeriodEnd: string | null = null;

  const conceptOf = new Map<string, string>();
  let consolidatedDropped = false;
  // Walk the MAPPING in declared order (not the response): this fixes the
  // collision policy at code-defined priority. First-mapped concept that
  // has a matching value wins. Resolve core lines first, then prior drop-alone
  // lines (payouts, consolidated net income and finance leases), and newly added optional lines
  // (interest and D&A) last so an off-period optional line never anchors the
  // statement period ahead of an existing line.
  const entries = Object.entries(US_GAAP_TO_METRIC_KEY);
  const tier = (key: string) =>
    NEW_OPTIONAL_KEYS.has(key) ? 2 : LEFT_OUT_ALONE.has(key) || key === "net_income_consolidated" ? 1 : 0;
  const ordered = [0, 1, 2].flatMap((rank) => entries.filter(([, key]) => tier(key) === rank));
  for (const [conceptName, metricKey] of ordered) {
    if (!familyKeys.has(metricKey)) continue;
    if (seenKeys.has(metricKey)) continue;
    const concept = usGaap[conceptName];
    if (!concept || !concept.units || typeof concept.units !== "object") continue;

    for (const [unitCode, values] of Object.entries(concept.units)) {
      const lineUnit = UNIT_TO_LINE_UNIT[unitCode];
      if (!lineUnit) continue;

      // A filing can state a finance lease or optional balance line for a later day as well (e.g. adoption or acquisition date): the statement's own date is read.
      const pinBalanceDate = (FINANCE_LEASES.has(metricKey) || (input.family === "balance" && NEW_OPTIONAL_KEYS.has(metricKey))) && resolvedPeriodEnd !== null;
      const match = select(pinBalanceDate ? values.filter((value) => value.end === resolvedPeriodEnd) : values, selection, unitCode);
      if (!match) continue;
      // Depreciation alone stands for D&A only where the filing charges no
      // amortization of intangibles for the period: MSFT and ORCL do, so their
      // depreciation is a part of the add-back, not it (#932).
      if (conceptName === "Depreciation" && chargesAmortization(usGaap, match)) continue;

      // Period agreement: every matched value must share the same
      // (start, end). XBRL typos and restatements should fail loudly here
      // rather than silently picking last-iteration.
      if (resolvedPeriodEnd === null) {
        resolvedPeriodStart = match.start ?? null;
        resolvedPeriodEnd = match.end;
      } else if (
        match.end !== resolvedPeriodEnd ||
        (match.start ?? null) !== resolvedPeriodStart
      ) {
        if (metricKey === "net_income_consolidated") {
          consolidatedDropped = true;
          break;
        }
        // A payout line dated past the statement's period is a subsequent event's
        // (Bluerock Homes' FY2025 Q1 10-Q tags dividends paid through
        // 2025-04-15), never the period's figure, so it alone is left out (#910).
        // So is an interest or D&A line, so a line mapped later never fails a statement that extracted before it, and a
        // finance lease stated for the day a filer adopted ASC 842 and not for its balance date (#949).
        if (LEFT_OUT_ALONE.has(metricKey)) break;
        throw new Error(
          `extractStatement: concept "${conceptName}" period (${match.start ?? "—"}..${match.end}) disagrees with prior matches (${resolvedPeriodStart ?? "—"}..${resolvedPeriodEnd})`,
        );
      }

      const line: StatementLine = {
        metric_key: metricKey,
        value_num: match.val,
        unit: lineUnit.unit,
        scale: match.scale ? Number(match.scale.factor) : 1,
        coverage_level: "full",
      };
      if (lineUnit.currency !== undefined) {
        line.currency = lineUnit.currency;
        observedCurrencies.add(lineUnit.currency);
      }
      lines.push(line);
      if (match.val_token !== undefined) {
        tokens.set(metricKey, {
          token: match.val_token,
          concept: conceptName,
          unit: unitCode,
          accn: match.accn,
          form: match.form,
          filed: match.filed,
          start: match.start ?? null,
          end: match.end,
          ...(match.scale ? { scale: match.scale } : {}),
        });
      }
      if (match.derived_from !== undefined) {
        derivations.set(metricKey, { concept: conceptName, unit: unitCode, ...match.derived_from });
      }
      conceptOf.set(metricKey, conceptName);
      seenKeys.add(metricKey);
      break; // one unit per concept per period
    }
  }

  if (resolvedPeriodEnd === null) {
    throw new Error(
      `extractStatement: no us-gaap values for fiscal_year=${input.fiscal_year} fiscal_period="${input.fiscal_period}" ${selectionDescription}`,
    );
  }
  const inferences = new Map<string, NoncontrollingInterestInferenceV1>();
  const standIns = [["net_income", "net_income_consolidated"], ["net_income_consolidated", "net_income"]] as const;
  for (const [from, to] of standIns) {
    const line = lines.find((candidate) => candidate.metric_key === from);
    if (!line || seenKeys.has(to) || (to === "net_income_consolidated" && consolidatedDropped) || reportsNoncontrollingInterest(usGaap, resolvedPeriodStart, resolvedPeriodEnd)) continue;
    lines.push({ ...line, metric_key: to });
    const token = tokens.get(from);
    if (token) tokens.set(to, token);
    const derivation = derivations.get(from);
    if (derivation) derivations.set(to, derivation);
    inferences.set(to, { kind: "no_noncontrolling_interest", concept: conceptOf.get(from)!, checked: [...NONCONTROLLING_INTEREST_CHECKED] });
    seenKeys.add(to);
  }
  const sums = new Map<string, SecPartsSum>();
  const parts = input.family === "income" && input.fiscal_period === "FY" && !seenKeys.has("pretax_income") && !seenKeys.has("pretax_income_before_equity_method")
    && resolvedPeriodStart !== null && tokens.get("income_tax_expense")?.accn !== undefined
    // The filing whose tax line the statement read, which the sum's check needs anyway.
    ? pretaxFromParts(usGaap, tokens.get("income_tax_expense")!.accn, resolvedPeriodStart, resolvedPeriodEnd, !reportsNoncontrollingInterest(usGaap, resolvedPeriodStart, resolvedPeriodEnd))
    : null;
  if (parts !== null) {
    lines.push({ metric_key: "pretax_income", value_num: Number(parts.total), unit: "currency", currency: "USD", scale: 1, coverage_level: "full" });
    observedCurrencies.add("USD");
    sums.set("pretax_income", parts);
    seenKeys.add("pretax_income");
  }
  if (input.family === "balance" && !seenKeys.has("operating_lease_liabilities")) {
    const leaseSum = operatingLeaseFromParts(usGaap, selection, resolvedPeriodEnd);
    if (leaseSum !== null) {
      lines.push({ metric_key: "operating_lease_liabilities", value_num: Number(leaseSum.total), unit: "currency", currency: leaseSum.currency, scale: 1, coverage_level: "full" });
      observedCurrencies.add(leaseSum.currency);
      seenKeys.add("operating_lease_liabilities");
    }
  }
  if (observedCurrencies.size > 1) {
    throw new Error(
      `extractStatement: matched values use multiple currencies (${[...observedCurrencies].join(", ")}); single-currency reporting is required`,
    );
  }
  if (observedCurrencies.size === 0) {
    throw new Error(
      `extractStatement: no monetary lines extracted; cannot derive reporting_currency`,
    );
  }
  const reportingCurrency = observedCurrencies.values().next().value as string;

  // A balance sheet is a point at its period end. The statement contract labels
  // every point "FY" of its fiscal year; its date is the period end.
  const point = input.family === "balance";
  const statement: NormalizedStatementInput = {
    subject: input.subject,
    family: input.family,
    basis: "as_reported",
    period_kind: point ? "point" : input.fiscal_period === "FY" ? "fiscal_y" : "fiscal_q",
    period_start: point ? null : resolvedPeriodStart,
    period_end: resolvedPeriodEnd,
    fiscal_year: input.fiscal_year,
    fiscal_period: point ? "FY" : input.fiscal_period,
    reporting_currency: reportingCurrency,
    as_of: input.as_of,
    reported_at: input.reported_at ?? null,
    source_id: input.source_id,
    lines,
  };
  return { statement, tokens, derivations, inferences, sums };
}

function chargesAmortization(usGaap: Record<string, SecConcept>, at: SecConceptValue): boolean {
  return (usGaap.AmortizationOfIntangibleAssets?.units?.USD ?? []).some((value) =>
    value.accn === at.accn && value.start === at.start && value.end === at.end && value.val !== 0);
}

/** A total its filing states only as parts: the parts, their exact sum, and the filed figures that corroborate it (#914). */
export type SecPartsSum = Readonly<{
  concept: string;
  unit: string;
  total: string;
  parts: ReadonlyArray<Readonly<{ concept: string; value: SecConceptValue }>>;
  corroborated_by: ReadonlyArray<string>;
}>;

export const SEC_PRETAX_TOTAL_CONCEPTS = [
  "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
  "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
] as const;
const PRETAX_PARTS = ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesForeign"] as const;

/**
 * Pretax income a filing tags only as its domestic and foreign parts (MCD,
 * #914), when that filing's own net income including noncontrolling interest
 * plus income tax expense for the period equals their sum exactly: the parts
 * sum to a filed total in 1,871 of the 1,945 FY2025 10-Ks that tag both, so
 * the sum alone proves nothing. ProfitLoss is that net income, or NetIncomeLoss
 * where the filer reports no noncontrolling interest. Null when any filing
 * states a total for the period that is not the sum.
 */
function pretaxFromParts(usGaap: Record<string, SecConcept>, accession: string, start: string, end: string, parentIsConsolidated: boolean): SecPartsSum | null {
  const own = (concept: string) => {
    const values = (usGaap[concept]?.units?.USD ?? []).filter((value) => value.accn === accession && value.start === start && value.end === end);
    const tokens = new Set(values.map((value) => value.val_token));
    return tokens.size === 1 && values[0]!.val_token !== undefined ? values[0]! : null;
  };
  const parts = PRETAX_PARTS.map((concept) => ({ concept, value: own(concept) }));
  const income = own("ProfitLoss") ? "ProfitLoss" : parentIsConsolidated && own("NetIncomeLoss") ? "NetIncomeLoss" : null;
  const tax = own("IncomeTaxExpenseBenefit");
  if (income === null || tax === null || parts.some((part) => part.value === null)) return null;
  const total = exactSum(parts.map((part) => part.value!.val_token!));
  if (total === null || total !== exactSum([own(income)!.val_token!, tax.val_token!])) return null;
  const stated = SEC_PRETAX_TOTAL_CONCEPTS.flatMap((concept) => (usGaap[concept]?.units?.USD ?? []).filter((value) => value.start === start && value.end === end));
  if (stated.some((value) => value.val_token === undefined || exactSum([value.val_token]) !== total)) return null;
  return { concept: SEC_PRETAX_TOTAL_CONCEPTS[0], unit: "USD", total, parts: parts.map((part) => ({ concept: part.concept, value: part.value! })), corroborated_by: [income, "IncomeTaxExpenseBenefit"] };
}

function exactSum(tokens: ReadonlyArray<string>): string | null {
  let sum = rationalFromDecimal({ coefficient: 0n, scale: 0 });
  for (const token of tokens) {
    const parsed = parseFinancialDecimal(token);
    const value = parsed.ok ? rationalFromDecimal(parsed.value) : null;
    sum = sum && value && addRationals(sum, value);
  }
  const represented = sum && rationalToValue(sum);
  return represented?.exact ? canonicalDecimalString(represented.value) : null;
}

const OPERATING_LEASE_PARTS = ["OperatingLeaseLiabilityCurrent", "OperatingLeaseLiabilityNoncurrent"] as const;

// Operating lease liabilities when a filing tags current and noncurrent parts without the undivided total.
// Requires both parts on the balance date in the same currency so a missing part is never treated as zero.
function operatingLeaseFromParts(
  usGaap: Record<string, SecConcept>,
  selection: SecStatementValueSelection,
  periodEnd: string,
): Readonly<{ total: string; currency: string }> | null {
  for (const [unitCode, lineUnit] of Object.entries(UNIT_TO_LINE_UNIT)) {
    if (lineUnit.unit !== "currency" || lineUnit.currency === undefined) continue;
    const matched = OPERATING_LEASE_PARTS.map((concept) => {
      const values = (usGaap[concept]?.units?.[unitCode] ?? []).filter((value) => value.end === periodEnd);
      return selectBalanceConceptValue(values, selection);
    });
    if (matched.some((value) => value === undefined)) continue;
    const tokens = matched.map((value) => value!.val_token ?? String(value!.val));
    const total = exactSum(tokens);
    if (total !== null) return { total, currency: lineUnit.currency };
  }
  return null;
}

/**
 * A nonzero value of any of these over a span that overlaps a period, from
 * any filing, means some of the filer's income or equity then belonged to a
 * noncontrolling interest (a 0 is a dash line). Each is a us-gaap concept SEC filers tag in
 * companyfacts (Berkshire, Blackstone, Comcast, Exxon, KKR, Simon Property,
 * Walmart). IncomeLossFromContinuingOperationsBeforeIncomeTaxes...
 * NoncontrollingInterest is not one: it is income before that share, and
 * filers with none (Apple, Microsoft) tag it.
 */
export const SEC_NONCONTROLLING_INTEREST_CONCEPTS = [
  "NetIncomeLossAttributableToNoncontrollingInterest",
  "NetIncomeLossAttributableToRedeemableNoncontrollingInterest",
  "NetIncomeLossAttributableToNonredeemableNoncontrollingInterest",
  "IncomeLossAttributableToNoncontrollingInterest",
  "IncomeLossFromContinuingOperationsAttributableToNoncontrollingEntity",
  "ComprehensiveIncomeNetOfTaxAttributableToNoncontrollingInterest",
  "OtherComprehensiveIncomeLossNetOfTaxPortionAttributableToNoncontrollingInterest",
  "MinorityInterest",
  "MinorityInterestInOperatingPartnerships",
  "OtherMinorityInterests",
  "NonredeemableNoncontrollingInterest",
  "RedeemableNoncontrollingInterestEquityCarryingAmount",
  "RedeemableNoncontrollingInterestEquityCommonCarryingAmount",
  "RedeemableNoncontrollingInterestEquityFairValue",
  "PartnersCapitalAttributableToNoncontrollingInterest",
] as const;

// A total that differs from the parent's figure for the same span shows one
// too, its noncontrolling interest's line possibly an extension concept
// companyfacts lacks: ProfitLoss from NetIncomeLoss, or equity including
// noncontrolling interest from StockholdersEquity. Equal, or tagged alone, it
// shows none.
const EQUITY_INCLUDING_NONCONTROLLING_INTEREST = "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest";
const NONCONTROLLING_INTEREST_CHECKED = [...SEC_NONCONTROLLING_INTEREST_CONCEPTS, EQUITY_INCLUDING_NONCONTROLLING_INTEREST, "ProfitLoss"];

export function reportsNoncontrollingInterest(usGaap: Record<string, SecConcept>, start: string | null, end: string): boolean {
  const within = (name: string) => Object.values(usGaap[name]?.units ?? {})
    .flatMap((values) => (Array.isArray(values) ? values : []))
    .filter((value) => value.end >= (start ?? end) && (value.start ?? value.end) <= end);
  const differs = (total: string, parent: string) => {
    const own = within(parent);
    return within(total).some((value) => own.some((other) => other.start === value.start && other.end === value.end && other.val !== value.val));
  };
  return SEC_NONCONTROLLING_INTEREST_CONCEPTS.some((name) => within(name).some((value) => value.val !== 0))
    || differs("ProfitLoss", "NetIncomeLoss")
    || differs(EQUITY_INCLUDING_NONCONTROLLING_INTEREST, "StockholdersEquity");
}

/** A derived line's inputs: each filed value, by its filing (accession) and period. */
export type SecDerivation = Readonly<{ concept: string; unit: string; minuend: SecConceptValue; subtrahends: ReadonlyArray<SecConceptValue> }>;

export type SecStatementValueSelection = Pick<
  ExtractStatementInput,
  "fiscal_year" | "fiscal_period" | "accession_number"
> & {
  // The dates the fiscal year covers (secFiscalYearWindow); a value ending
  // outside them is another year's, whatever its fy says. Omitted: no bound.
  fiscal_window?: SecFiscalWindow | null;
};

export type SecFiscalWindow = { start: string; end: string };

export function selectSecConceptValue(
  values: ReadonlyArray<SecConceptValue>,
  input: SecStatementValueSelection,
  unitCode: string,
): SecConceptValue | undefined {
  if (input.fiscal_period === "Q4") {
    return deriveFourthQuarterConceptValue(values, input, unitCode);
  }
  if (input.fiscal_period === "FY") {
    return selectAnnualConceptValue(values, input);
  }
  return values
    .filter(
      (v) =>
        v.fy === input.fiscal_year &&
        v.fp === input.fiscal_period &&
        v.form === "10-Q" &&
        inFiscalWindow(v, input.fiscal_window) &&
        (input.accession_number === undefined || v.accn === input.accession_number),
    )
    .filter(isDiscreteQuarterDuration)
    .sort(compareQuarterFactQuality)[0];
}

// A filing repeats prior periods' values under its own fy, fp and accession;
// its own period is the one ending last.
function ownPeriodFirst(a: SecConceptValue, b: SecConceptValue): number {
  return b.end.localeCompare(a.end) || b.filed.localeCompare(a.filed);
}

// A filer's fy can be wrong: NVDA tagged its FY2021 Q1 and Q2 10-Qs fy=2020, so
// fy=2020 Q1 also holds the next year's quarter, and it ends last. The year's
// dates bound its periods: the 10-K's own year, or before that 10-K is filed,
// up to 53 weeks after the previous one. Null when neither is reported.
export function secFiscalYearWindow(facts: SecCompanyFacts, fiscalYear: number): SecFiscalWindow | null {
  const own = annualPeriod(facts, fiscalYear);
  if (own) return own;
  const prior = annualPeriod(facts, fiscalYear - 1);
  const start = prior && nextIsoDate(prior.end);
  const end = prior && addDays(prior.end, 371);
  return start && end ? { start, end } : null;
}

// The primary statement concepts that date a fiscal year, in the order that
// breaks a tie between contexts ending and filed the same day. Kept apart from
// US_GAAP_TO_METRIC_KEY, whose order is extraction's, so reordering it for
// extraction moves no fiscal year.
const ANNUAL_CONTEXT_CONCEPTS = [
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "SalesRevenueNet",
  "Revenues",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
  "CostOfGoodsAndServicesSold",
  "CostOfRevenue",
  "GrossProfit",
  "OperatingExpenses",
  "OperatingIncomeLoss",
  "NetIncomeLoss",
  "ProfitLoss",
  "EarningsPerShareBasic",
  "EarningsPerShareDiluted",
  "IncomeLossFromContinuingOperationsPerBasicShare",
  "IncomeLossFromContinuingOperationsPerDilutedShare",
  "WeightedAverageNumberOfSharesOutstandingBasic",
  "WeightedAverageNumberOfDilutedSharesOutstanding",
  "NetCashProvidedByUsedInOperatingActivities",
  "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
  "PaymentsToAcquirePropertyPlantAndEquipment",
  "PaymentsToAcquireProductiveAssets",
  "Assets",
  "Liabilities",
  "StockholdersEquity",
  "CashAndCashEquivalentsAtCarryingValue",
] as const;

// The fiscal year's own full-year period in its 10-K. Only the primary
// statement concepts date it: a 10-K can also carry a footnote's annual
// context outside the reporting year (a next-year commitment).
function annualPeriod(facts: SecCompanyFacts, fiscalYear: number): SecFiscalWindow | null {
  const usGaap = facts.facts["us-gaap"] ?? {};
  let best: SecConceptValue | undefined;
  for (const conceptName of ANNUAL_CONTEXT_CONCEPTS) {
    for (const values of Object.values(usGaap[conceptName]?.units ?? {})) {
      if (!Array.isArray(values)) continue;
      for (const v of values) {
        if (v.fy !== fiscalYear || v.fp !== "FY" || v.form !== "10-K" || !isAnnualDuration(v)) continue;
        if (!best || ownPeriodFirst(v, best) < 0) best = v;
      }
    }
  }
  return best?.start ? { start: best.start, end: best.end } : null;
}

function inFiscalWindow(value: SecConceptValue, window: SecFiscalWindow | null | undefined): boolean {
  return !window || (value.end >= window.start && value.end <= window.end);
}

// A full fiscal year, 52 or 53 weeks. A pre-2021 10-K also tags its fourth
// quarter alone as fp=FY, ending the same day.
function isAnnualDuration(value: SecConceptValue): boolean {
  if (value.start === undefined) return false;
  const days = inclusiveDurationDays(value.start, value.end);
  return days >= 350 && days <= 380;
}

function deriveFourthQuarterConceptValue(
  values: ReadonlyArray<SecConceptValue>,
  input: SecStatementValueSelection,
  unitCode: string,
): SecConceptValue | undefined {
  if (unitCode !== "USD") return undefined;

  const annual = selectAnnualConceptValue(values, input);
  if (!annual?.start) return undefined;

  const q1 = selectDiscreteQuarterConceptValue(values, input.fiscal_year, "Q1", input.fiscal_window);
  const q2 = selectDiscreteQuarterConceptValue(values, input.fiscal_year, "Q2", input.fiscal_window);
  const q3 = selectDiscreteQuarterConceptValue(values, input.fiscal_year, "Q3", input.fiscal_window);
  if (!q1?.start || !q2?.start || !q3?.start) return undefined;

  const q2ExpectedStart = nextIsoDate(q1.end);
  const q3ExpectedStart = nextIsoDate(q2.end);
  const q4Start = nextIsoDate(q3.end);
  if (
    q2ExpectedStart === null ||
    q3ExpectedStart === null ||
    q4Start === null ||
    q1.start !== annual.start ||
    q2.start !== q2ExpectedStart ||
    q3.start !== q3ExpectedStart ||
    inclusiveDurationDays(q4Start, annual.end) < 60 ||
    inclusiveDurationDays(q4Start, annual.end) > 125
  ) {
    return undefined;
  }

  const { val_token: _annualToken, ...annualWithoutToken } = annual;
  return {
    ...annualWithoutToken,
    val: annual.val - q1.val - q2.val - q3.val,
    fp: "Q4",
    form: annual.form,
    start: q4Start,
    end: annual.end,
    derived_from: { minuend: annual, subtrahends: [q1, q2, q3] },
  };
}

function selectAnnualConceptValue(
  values: ReadonlyArray<SecConceptValue>,
  input: SecStatementValueSelection,
): SecConceptValue | undefined {
  return values
    .filter(
      (v) =>
        v.fy === input.fiscal_year &&
        v.fp === "FY" &&
        v.form === "10-K" &&
        isAnnualDuration(v) &&
        inFiscalWindow(v, input.fiscal_window) &&
        (input.accession_number === undefined || v.accn === input.accession_number),
    )
    .sort((a, b) => ownPeriodFirst(a, b) || a.start!.localeCompare(b.start!))[0];
}

function selectDiscreteQuarterConceptValue(
  values: ReadonlyArray<SecConceptValue>,
  fiscalYear: number,
  fiscalPeriod: "Q1" | "Q2" | "Q3",
  window: SecFiscalWindow | null | undefined,
): SecConceptValue | undefined {
  return values
    .filter(
      (v) =>
        v.fy === fiscalYear &&
        v.fp === fiscalPeriod &&
        v.form === "10-Q" &&
        inFiscalWindow(v, window),
    )
    .filter(isDiscreteQuarterDuration)
    .sort(compareQuarterFactQuality)[0];
}

function statementSelectionDescription(fiscalPeriod: FiscalPeriod): string {
  if (fiscalPeriod === "FY") return 'form="10-K"';
  if (fiscalPeriod === "Q4") {
    return 'derived from form="10-K" FY and Q1-Q3 form="10-Q"';
  }
  return 'form="10-Q"';
}

export function isDiscreteQuarterDuration(value: SecConceptValue): boolean {
  if (value.start === undefined) return false;
  const days = inclusiveDurationDays(value.start, value.end);
  return days >= 60 && days <= 125;
}

function compareQuarterFactQuality(
  a: SecConceptValue,
  b: SecConceptValue,
): number {
  const ownPeriod = b.end.localeCompare(a.end);
  if (ownPeriod !== 0) return ownPeriod;
  const scoreDiff = quarterFactScore(b) - quarterFactScore(a);
  if (scoreDiff !== 0) return scoreDiff;
  return b.filed.localeCompare(a.filed);
}

function quarterFactScore(value: SecConceptValue): number {
  let score = 0;
  if (/^CY\d{4}Q[1-4]$/.test(value.frame ?? "")) score += 2;
  if (value.start !== undefined && inclusiveDurationDays(value.start, value.end) >= 80) {
    score += 1;
  }
  return score;
}

function inclusiveDurationDays(start: string, end: string): number {
  const startMs = parseSecDateMs(start);
  const endMs = parseSecDateMs(end);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return 0;
  }
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

function parseSecDateMs(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return Number.NaN;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const date = new Date(ms);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return Number.NaN;
  }
  return ms;
}

function nextIsoDate(value: string): string | null {
  return addDays(value, 1);
}

function addDays(value: string, days: number): string | null {
  const ms = parseSecDateMs(value);
  if (Number.isNaN(ms)) return null;
  return new Date(ms + days * 86_400_000).toISOString().slice(0, 10);
}

// metric_keys this module emits for income-family extraction. Used by
// downstream coverage tooling to know what registry entries to expect.
const INCOME_KEYS: ReadonlySet<string> = new Set([
  "revenue",
  "cost_of_revenue",
  "gross_profit",
  "operating_expenses",
  "research_and_development",
  "sga_expense",
  "operating_income",
  "net_income",
  "net_income_consolidated",
  "eps_basic",
  "eps_diluted",
  "weighted_average_basic_shares",
  "weighted_average_diluted_shares",
  "pretax_income",
  "pretax_income_before_equity_method",
  "income_tax_expense",
  "interest_expense",
  "stock_based_compensation_expense",
]);

export const SEC_INCOME_METRIC_KEYS: ReadonlyArray<string> = Object.freeze(
  Array.from(INCOME_KEYS),
);

const CASHFLOW_KEYS: ReadonlySet<string> = new Set(["operating_cash_flow", "capex", "stock_based_compensation", "depreciation_and_amortization", "dividends_paid", "share_repurchases", "acquisitions_cash"]);
const NEW_OPTIONAL_KEYS: ReadonlySet<string> = new Set([
  "depreciation_and_amortization",
  "interest_expense",
  "research_and_development",
  "sga_expense",
  "acquisitions_cash",
  "accounts_receivable",
  "inventory",
  "accounts_payable",
  "deferred_revenue",
  "goodwill",
  "intangible_assets",
  "ppe_net",
  "preferred_stock",
  "noncontrolling_interest",
  "operating_lease_liabilities",
]);
const FINANCE_LEASES: ReadonlySet<string> = new Set(FINANCE_LEASE_KEYS);
const LEFT_OUT_ALONE: ReadonlySet<string> = new Set(["dividends_paid", "share_repurchases", ...NEW_OPTIONAL_KEYS, ...FINANCE_LEASE_KEYS]);
export const BALANCE_KEYS: ReadonlySet<string> = new Set([
  "total_assets",
  "total_liabilities",
  "total_equity",
  "cash_and_equivalents",
  "marketable_securities_current",
  "marketable_securities_noncurrent",
  "debt_securities_current",
  "available_for_sale_debt_securities_current",
  "available_for_sale_debt_securities_noncurrent",
  "available_for_sale_debt_securities_excluding_accrued_interest_current",
  "available_for_sale_debt_securities_excluding_accrued_interest_noncurrent",
  "short_term_investments",
  "long_term_debt_current",
  "long_term_debt_noncurrent",
  "convertible_debt_current",
  "convertible_debt_noncurrent",
  "notes_and_loans_noncurrent",
  "convertible_notes_noncurrent",
  "commercial_paper",
  "short_term_borrowings",
  "marketable_securities",
  "other_short_term_investments",
  "other_short_term_borrowings",
  "long_term_debt_and_lease_current",
  "long_term_debt_and_lease_noncurrent",
  "debt_current",
  "finance_lease_current",
  "finance_lease_noncurrent",
  "finance_lease",
  "remaining_performance_obligations",
  "accounts_receivable",
  "inventory",
  "accounts_payable",
  "deferred_revenue",
  "goodwill",
  "intangible_assets",
  "ppe_net",
  "preferred_stock",
  "noncontrolling_interest",
  "operating_lease_liabilities",
]);

const FAMILY_KEYS: Readonly<Record<StatementFamily, ReadonlySet<string>>> = {
  income: INCOME_KEYS,
  cashflow: CASHFLOW_KEYS,
  balance: BALANCE_KEYS,
};

export const SEC_METRIC_KEYS_BY_FAMILY: Readonly<Record<StatementFamily, ReadonlyArray<string>>> = Object.freeze({
  income: SEC_INCOME_METRIC_KEYS,
  cashflow: Object.freeze(Array.from(CASHFLOW_KEYS)),
  balance: Object.freeze(Array.from(BALANCE_KEYS)),
});

type ConceptValueSelector = (
  values: ReadonlyArray<SecConceptValue>,
  input: SecStatementValueSelection,
  unitCode: string,
) => SecConceptValue | undefined;

const FAMILY_SELECTORS: Readonly<Record<StatementFamily, ConceptValueSelector>> = {
  income: selectSecConceptValue,
  cashflow: selectCashFlowConceptValue,
  balance: selectBalanceConceptValue,
};

// A 10-Q states cash flows year to date (Q2 covers six months, Q3 nine), so a
// quarter is its year-to-date value less the previous one, and Q4 is the year
// less nine months. Q1's year to date is the quarter itself.
function selectCashFlowConceptValue(
  values: ReadonlyArray<SecConceptValue>,
  input: SecStatementValueSelection,
  unitCode: string,
): SecConceptValue | undefined {
  if (input.fiscal_period === "FY" || input.fiscal_period === "Q1") {
    return selectSecConceptValue(values, input, unitCode);
  }
  if (unitCode !== "USD") return undefined;
  const ytd = input.fiscal_period === "Q4"
    ? selectAnnualConceptValue(values, input)
    : selectYearToDateConceptValue(values, input.fiscal_year, input.fiscal_period, input.fiscal_window, input.accession_number);
  const before = PREVIOUS_QUARTER[input.fiscal_period];
  const prior = selectYearToDateConceptValue(values, input.fiscal_year, before, input.fiscal_window);
  if (!ytd?.start || !prior?.start || prior.start !== ytd.start) return undefined;
  const start = nextIsoDate(prior.end);
  if (start === null) return undefined;
  const days = inclusiveDurationDays(start, ytd.end);
  if (days < 60 || days > 125) return undefined;
  const { val_token: _token, ...rest } = ytd;
  return { ...rest, val: ytd.val - prior.val, fp: input.fiscal_period, start, end: ytd.end, derived_from: { minuend: ytd, subtrahends: [prior] } };
}

/**
 * A period's cash flow figures as read before correctSecTaggingErrors, where
 * they rest on a value it refutes: the value itself, or a quarter's difference
 * of two year-to-date values when either is refuted. A figure stored before the
 * correction is one of these.
 */
export function refutedCashFlowValues(facts: SecCompanyFacts, input: Omit<SecStatementValueSelection, "fiscal_window">): SecConceptValue[] {
  const selection = { ...input, fiscal_window: secFiscalYearWindow(facts, input.fiscal_year) };
  return Object.values(facts.facts["us-gaap"] ?? {}).flatMap(({ units, refuted }) => {
    if (!refuted?.length) return [];
    const read = selectCashFlowConceptValue([...(units.USD ?? []), ...refuted], selection, "USD");
    if (!read) return [];
    const filed = read.derived_from ? [read.derived_from.minuend, ...read.derived_from.subtrahends] : [read];
    return filed.some((value) => refuted.includes(value)) ? [read] : [];
  });
}

const PREVIOUS_QUARTER = { Q2: "Q1", Q3: "Q2", Q4: "Q3" } as const;

// The filing's own year-to-date value: its latest period end, from the start
// of the fiscal year (the longest duration ending then).
function selectYearToDateConceptValue(
  values: ReadonlyArray<SecConceptValue>,
  fiscalYear: number,
  fiscalPeriod: "Q1" | "Q2" | "Q3",
  window: SecFiscalWindow | null | undefined,
  accessionNumber?: string,
): SecConceptValue | undefined {
  return values
    .filter(
      (v) =>
        v.fy === fiscalYear &&
        v.fp === fiscalPeriod &&
        v.form === "10-Q" &&
        v.start !== undefined &&
        inFiscalWindow(v, window) &&
        (accessionNumber === undefined || v.accn === accessionNumber),
    )
    .sort((a, b) => ownPeriodFirst(a, b) || a.start!.localeCompare(b.start!))[0];
}

// A balance is an instant (no start) at the filing's own period end. A fourth
// quarter ends with the year, so it reads the annual report's balance.
function selectBalanceConceptValue(
  values: ReadonlyArray<SecConceptValue>,
  input: SecStatementValueSelection,
): SecConceptValue | undefined {
  const annual = input.fiscal_period === "FY" || input.fiscal_period === "Q4";
  return values
    .filter(
      (v) =>
        v.start === undefined &&
        v.fy === input.fiscal_year &&
        v.fp === (annual ? "FY" : input.fiscal_period) &&
        v.form === (annual ? "10-K" : "10-Q") &&
        inFiscalWindow(v, input.fiscal_window) &&
        (input.accession_number === undefined || v.accn === input.accession_number),
    )
    .sort(ownPeriodFirst)[0];
}
