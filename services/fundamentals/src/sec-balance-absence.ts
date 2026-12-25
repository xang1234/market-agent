// A balance-sheet line a 10-K's own XBRL proves absent (#807). Companyfacts
// cannot: a line tagged with a company concept is missing from it just as a
// line the filer dropped is, so net cash and total debt read a component an
// earlier filing reported as unknown, never zero (ADR 0006). The EDGAR
// renderer's index of the filing (MetaLinks.json) lists every element each
// statement presents, with its debit or credit balance. A balance sheet whose
// monetary lines on a component's side (debit for cash, credit for debt) are
// each that side's components the statement stored, a line known to hold none,
// or a line the 10-K leaves empty on its balance date, has no line for any
// other component on that side.

import { BALANCE_COMPONENTS, explainsAbsence, FINANCE_LEASE_KEYS, includesComponent, roundsToZero, type BalanceComponent, type FinanceLeaseKey } from "../../financial-core/src/definitions.ts";
import { canonicalDecimalString, parseFinancialDecimal } from "../../financial-core/src/exact-decimal.ts";
import { addRationals, compareRationals, rationalFromDecimal, rationalSign, rationalToValue, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { US_GAAP_TO_METRIC_KEY, type SecCompanyFacts, type SecConceptValue, type SecEdgarFetcher, type SecFetchResult, type SecSourceToken } from "./sec-edgar.ts";
import type { FundamentalsQueryExecutor } from "./sec-facts-repository.ts";
import type { UUID } from "./subject-ref.ts";

export type SecBalanceSheetFace = Readonly<{
  role: string;
  /** Each monetary line with its balance: a us-gaap line by its name, any other as prefix:name (kdp:StructuredPayablesCurrent). */
  concepts: ReadonlyMap<string, "debit" | "credit">;
  /** Debit lines the statement's calculation adds, at weight 1 each step, into us-gaap Assets: assets, which hold no borrowing (#886). */
  assets: ReadonlySet<string>;
  /** Lines the statement's calculation adds, at any weight, into us-gaap Assets or an equity total: inside assets or equity, so no debt (spec 2026-12-22). */
  outsideLiabilities: ReadonlySet<string>;
  /** Lines the statement's calculation adds, at any weight, into us-gaap Liabilities, LiabilitiesAndStockholdersEquity or an equity total, itself included: inside liabilities or equity, so no cash (#965). */
  outsideAssets: ReadonlySet<string>;
  /** The presented lines the calculation adds straight into LiabilitiesAndStockholdersEquity, named as in concepts, sorted, each with its weight. */
  lseChildren: ReadonlyMap<string, number>;
  /** Whether the statement presents an axis, member, or table, so a line may hold a dimensional fact companyfacts lacks. */
  dimensional: boolean;
}>;

/** A 10-K's balance statement as stored, with the issuer and what the 10-K itself states for the balance date. */
export type SecBalanceStatement = Readonly<{
  cik: number;
  /** Metric keys the stored statement holds. */
  lines: ReadonlySet<string>;
  /** us-gaap concepts the 10-K states for the date outside any dimension (secStatedConcepts). */
  stated: ReadonlySet<string>;
}>;

// Dated through the 2021 taxonomy (http://fasb.org/us-gaap/2021-01-31), by year since.
const US_GAAP_NAMESPACE = /^http:\/\/fasb\.org\/us-gaap\/\d{4}(?:-\d{2}-\d{2})?$/u;

export function secMetaLinksUrl(cik: number, accessionNumber: string): string {
  return `https://www.sec.gov/Archives/edgar/data/${cik}/${accessionNumber.replaceAll("-", "")}/MetaLinks.json`;
}

/** The us-gaap equity totals: a line adding into one is equity, never debt (spec 2026-12-22). */
export const EQUITY_TOTALS: ReadonlySet<string> = new Set([
  "StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "MinorityInterest",
  "PartnersCapital", "PartnersCapitalIncludingPortionAttributableToNoncontrollingInterest",
  "MembersEquity", "MembersEquityIncludingPortionAttributableToNoncontrollingInterest",
]);

/**
 * The monetary lines a filing's balance sheet presents, each with its balance:
 * its one statement role that presents both us-gaap Assets and
 * LiabilitiesAndStockholdersEquity. Null when there is not exactly one, or
 * when it presents a monetary line with no debit or credit balance to side it.
 */
export function secBalanceSheetFace(metaLinks: unknown): SecBalanceSheetFace | null {
  const instances = isRecord(metaLinks) && isRecord(metaLinks.instance) ? Object.values(metaLinks.instance) : [];
  const [instance] = instances;
  if (instances.length !== 1 || !isRecord(instance) || !isRecord(instance.report) || !isRecord(instance.tag)) return null;
  const tags = Object.entries(instance.tag).filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]));
  const presented = (role: string) => tags.filter(([, tag]) => Array.isArray(tag.presentation) && tag.presentation.includes(role));
  const usGaap = (tag: Record<string, unknown>) => typeof tag.nsuri === "string" && US_GAAP_NAMESPACE.test(tag.nsuri) && typeof tag.localname === "string";
  const roles = Object.values(instance.report).filter(isRecord).flatMap((report) => {
    if (report.groupType !== "statement" || typeof report.role !== "string") return [];
    const roleLines = presented(report.role);
    const hasAssets = roleLines.some(([, tag]) => usGaap(tag) && tag.localname === "Assets");
    const hasLiabilitiesAndEquity = roleLines.some(([, tag]) => usGaap(tag) && tag.localname === "LiabilitiesAndStockholdersEquity");
    return hasAssets && hasLiabilitiesAndEquity ? [report.role] : [];
  });
  const [role] = roles;
  if (roles.length !== 1 || role === undefined) return null;
  const onRole = presented(role);
  const lines = onRole.filter(([, tag]) => tag.xbrltype === "monetaryItemType" || tag.crdr !== undefined);
  if (lines.some(([, tag]) => typeof tag.localname !== "string" || (tag.crdr !== "debit" && tag.crdr !== "credit"))) return null;
  // MetaLinks ids are prefix_name, so a company line reads kdp:StructuredPayablesCurrent; a us-gaap name never has a colon.
  const name = ([id, tag]: [string, Record<string, unknown>]) => {
    const localname = tag.localname as string;
    return usGaap(tag) ? localname : `${id.slice(0, Math.max(0, id.length - localname.length - 1))}:${localname}`;
  };
  // MetaLinks gives each tag one parent per calculation role. A contra-liability such as a debt discount is a debit too, but it adds into a liability.
  // Each parent on the way must be a debit line the index lists.
  const byId = new Map(tags);
  const addsIntoAssets = (start: string) => {
    for (let id = start, seen = new Set<string>(); !seen.has(id);) {
      seen.add(id);
      const calculation = byId.get(id)?.calculation;
      const step = isRecord(calculation) && Object.hasOwn(calculation, role) ? calculation[role] : undefined;
      if (!isRecord(step) || step.weight !== 1 || typeof step.parentTag !== "string") return false;
      const parent = byId.get(step.parentTag);
      if (parent === undefined || parent.crdr !== "debit") return false;
      if (usGaap(parent) && parent.localname === "Assets") return true;
      id = step.parentTag;
    }
    return false;
  };
  const stepOf = (id: string) => {
    const calculation = byId.get(id)?.calculation;
    const step = isRecord(calculation) && Object.hasOwn(calculation, role) ? calculation[role] : undefined;
    return isRecord(step) && typeof step.parentTag === "string" ? { parent: step.parentTag, weight: step.weight } : undefined;
  };
  const parentOf = (id: string) => stepOf(id)?.parent;
  const isUsGaapLine = (id: string | undefined, ...names: ReadonlyArray<string>) => {
    const tag = id === undefined ? undefined : byId.get(id);
    return tag !== undefined && usGaap(tag) && names.includes(tag.localname as string);
  };
  // The lines whose calculation path reaches one of the totals. Any weight: a contra-asset subtracts into Assets,
  // treasury stock into equity, and either is still inside that total. The line itself too: an equity total
  // presented on its own line is equity. The walk stops at its own side's totals: on a net-assets face (equity =
  // Assets - Liabilities) a line under Assets is still an asset line, one under Liabilities still a liability (#967).
  const linesWithin = (stops: ReadonlyArray<string>, ...totals: ReadonlyArray<string>) => new Set(lines.filter(([start]) => {
    for (let id: string | undefined = start, seen = new Set<string>(); id !== undefined && !seen.has(id); id = parentOf(id)) {
      seen.add(id);
      if (isUsGaapLine(id, ...stops)) return false; // first, so a total ever listed in both fails closed
      if (isUsGaapLine(id, ...totals)) return true;
    }
    return false;
  }).map(name));
  return {
    role,
    concepts: new Map(lines.map((line) => [name(line), line[1].crdr as "debit" | "credit"] as const)),
    outsideLiabilities: linesWithin(["Liabilities", "LiabilitiesCurrent", "LiabilitiesNoncurrent"], "Assets", ...EQUITY_TOTALS),
    outsideAssets: linesWithin(["Assets", "AssetsCurrent", "AssetsNoncurrent"], "Liabilities", "LiabilitiesAndStockholdersEquity", ...EQUITY_TOTALS),
    lseChildren: new Map(onRole.filter(([id, tag]) => typeof tag.localname === "string" && isUsGaapLine(parentOf(id), "LiabilitiesAndStockholdersEquity"))
      .map((line) => [name(line), Number(stepOf(line[0])!.weight)] as const).sort(([left], [right]) => left.localeCompare(right))),
    assets: new Set(lines.filter(([id, tag]) => tag.crdr === "debit" && addsIntoAssets(id)).map(name)),
    dimensional: onRole.some(([, tag]) => tag.xbrltype === "domainItemType" || (typeof tag.localname === "string" && (tag.localname.endsWith("Axis") || tag.localname.endsWith("Table")))),
  };
}

/** The us-gaap concepts a filing states for a date outside any dimension, as companyfacts holds them. */
export function secStatedConcepts(facts: SecCompanyFacts, accessionNumber: string, date: string): ReadonlySet<string> {
  return new Set(Object.entries(facts.facts["us-gaap"] ?? {})
    .filter(([, concept]) => Object.values(concept.units).some((values) =>
      values.some((value) => value.accn === accessionNumber && value.start === undefined && value.end === date)))
    .map(([concept]) => concept));
}

/** The 10-K's exact USD amount of a us-gaap concept on a balance date, outside any dimension; null when it states none, two that differ, or one with no exact token. */
export function secStatedValue(facts: SecCompanyFacts, concept: string, accessionNumber: string, date: string): string | null {
  const tokens = new Set(statedPoints(facts, concept, accessionNumber, date).map((value) => value.val_token));
  const [token] = tokens;
  return tokens.size === 1 && token !== undefined ? token : null;
}

const statedPoints = (facts: SecCompanyFacts, concept: string, accessionNumber: string, date: string) =>
  (facts.facts["us-gaap"]?.[concept]?.units.USD ?? []).filter((value) => value.accn === accessionNumber && value.start === undefined && value.end === date);

const exact = (token: string) => {
  const parsed = parseFinancialDecimal(token);
  return parsed.ok ? rationalFromDecimal(parsed.value) : null;
};

export type UnreadDebtAmount = Readonly<{ concept: string; value: string }>;

/** The amount the 10-K states for each unread us-gaap line that may hold debt (spec 2026-12-22, part 2); a company line has none. */
export function unreadDebtAmounts(facts: SecCompanyFacts, accessionNumber: string, date: string, unread: ReadonlyArray<string>): UnreadDebtAmount[] {
  return unread.filter((concept) => !concept.includes(":")).flatMap((concept) => {
    const value = secStatedValue(facts, concept, accessionNumber, date);
    return value === null ? [] : [{ concept, value }];
  }).sort((left, right) => left.concept.localeCompare(right.concept));
}

export type LiabilitiesCeiling = Readonly<{ value: string; subtracted: ReadonlyArray<string> }>;

/**
 * At most what the balance sheet holds outside equity (spec 2026-12-22, part 3):
 * LiabilitiesAndStockholdersEquity less the equity totals its calculation adds
 * straight into it, each stated for the date. Every debt line and finance lease
 * is a liability, so total debt can't exceed it. It stands only when the lines
 * adding into the total are all us-gaap, each at weight 1, and add up to it
 * within their printed rounding: MetaLinks keeps one parent per line, so a line
 * calculated elsewhere would be missing (NEE's redeemable NCI), and a line whose
 * cell companyfacts lacks (a face with an axis) would hold what the stated ones
 * leave over. A 10-K rounds each line on its own, so they may miss the total by
 * a unit (TMO, BMY, BDX, YUM, BR, CCL, ZBH, #966): the ceiling is then the
 * larger of the total less equity and the other lines' sum, never below the
 * liabilities the filing prints. Each
 * line left in must be stated at zero or more, or left empty, which the exact
 * sum proves holds nothing: a negative one would put the ceiling below the
 * liabilities, and a company line's sign is unknown. Null otherwise.
 */
export function liabilitiesCeiling(face: SecBalanceSheetFace, facts: SecCompanyFacts, accessionNumber: string, date: string): LiabilitiesCeiling | null {
  const value = (concept: string) => {
    const token = secStatedValue(facts, concept, accessionNumber, date);
    return token === null ? null : exact(token);
  };
  const total = value("LiabilitiesAndStockholdersEquity");
  const children = [...face.lseChildren];
  const subtracted = children.flatMap(([concept]) => (EQUITY_TOTALS.has(concept) ? [concept] : []));
  if (total === null || subtracted.length === 0 || children.some(([concept, weight]) => concept.includes(":") || weight !== 1)) return null;
  let sum = exact("0")!;
  let equity = exact("0")!;
  const figures: ExactRational[] = [total];
  for (const [concept] of children) {
    const empty = statedPoints(facts, concept, accessionNumber, date).length === 0;
    if (empty && EQUITY_TOTALS.has(concept)) return null;
    const amount = empty ? exact("0") : value(concept);
    if (amount === null || (!EQUITY_TOTALS.has(concept) && rationalSign(amount) < 0)) return null;
    sum = addRationals(sum, amount)!;
    figures.push(amount);
    if (EQUITY_TOTALS.has(concept)) equity = addRationals(equity, amount)!;
  }
  // The printed unit comes from each exact token's trailing zeros (roundsToZero), never from a JavaScript number.
  if (!roundsToZero(subtractRationals(sum, total)!, figures)) return null;
  const [fromTotal, lines] = [subtractRationals(total, equity)!, subtractRationals(sum, equity)!];
  const represented = rationalToValue(compareRationals(lines, fromTotal) > 0 ? lines : fromTotal);
  return represented?.exact ? { value: canonicalDecimalString(represented.value), subtracted } : null;
}

// us-gaap lines that hold no standalone cash or debt component, as the reviewed
// 10-Ks' balance sheets present them. A balance concept mapped to a metric that is
// not a cash or debt component is listed here too (a test holds it), so mapping a
// line for another use never decides what it holds. Includes standard Reg S-X Rule
// 5-02 catch-all buckets (OtherAssets*, OtherLiabilities*, AccruedLiabilitiesCurrent,
// PrepaidExpenseAndOtherAssetsCurrent), so the proof rules out a separate face
// line (material balances), not an immaterial balance folded into a catch-all bucket.
// Reviewed (#876, MetaLinks.json of each filing):
// - MSFT and COST FY2026 10-Ks (#859): both prove their debt side.
// - ZVIA FY2025 10-K (0001437749-26-005601): every line is listed here or mapped,
//   so both sides read: its short-term investments (last reported 2022) and every
//   debt component (it presents none) are proven absent.
// - PEP FY2025 10-K (0000077476-26-000007): the debt side reads; the cash side
//   does not (EquityMethodInvestments, OtherInvestments).
// - KO FY2025 10-K (0001628280-26-010047): proves neither side. NotesAndLoansPayable
//   (1.551B: its 1.495B commercial paper and 56M other borrowings) and the disposal
//   group's liabilities (2.570B, 1.435B of them borrowings in KO's own concepts:
//   187M loans and notes payable, 398M current maturities, 850M long-term debt) are
//   unmapped lines that hold borrowings. NotesAndLoansPayable stays unmapped: by its
//   definition it may total current and noncurrent notes, as Weyerhaeuser's does.
// - KDP and MNST FY2025 10-Ks: their company lines are in REVIEWED_ISSUER_LINES.
// - The 2025-2026 10-Ks of 116 non-financial large caps (2026-12-09, ADR 0006): each
//   line added then has no debt, cash or securities calculation child in any role
//   of the 129 surveyed (13 financials too) other than a face line of its own
//   (LiabilitiesNoncurrent, AssetsNoncurrent); and in every newly read filing the
//   off-face debt totals the 10-K states match its debt lines to within 0.4%. CRM's
//   AccountsPayableAndOtherAccruedLiabilitiesCurrent holds its 275M current finance
//   lease, folded as SHW, GD, VRTX and LIN fold theirs into OtherLiabilities*: total
//   debt counts each from the lease's own figure (REVIEWED_LEASE_LINES, #949).
//   OtherLiabilities (unclassified) is left out: AXP's holds 4.054B of bank overdrafts.
// - The FY2025 10-Ks of AMT (0001053507-26-000035), BKNG, ETN (0001551182-26-000007), HCA,
//   LLY, MDLZ (0001628280-26-005345), NEE, UBER, UPS and WM (0001104659-26-012049) (#887):
//   asset retirement, landfill and environmental obligations, payroll, advertising, construction
//   and trade payables, derivatives, regulatory liabilities, transition tax, self-insurance
//   (UPS's own workers' compensation and auto claims, not an insurer's), and equity lines.
//   None has a debt, cash or securities calculation child in any role of those 10-Ks or the
//   FY2024 ones; each 10-K's debt note totals its face debt lines. Of 132 large caps' newest
//   10-Ks, only AXP and MS present one besides; their bank lines keep both sides unread.
// ponytail: grows by reviewed 10-K; an issuer with an unreviewed line proves nothing.
export const HOLDS_NO_COMPONENT: ReadonlySet<string> = new Set([
  // Debit: trade and operating receivables, inventory, prepaid and deferred costs (finance-arm loan books stay unlisted).
  "AccountsReceivableNetCurrent", "ReceivablesNetCurrent", "AccountsNotesAndLoansReceivableNetCurrent", "AccountsAndNotesReceivableNet",
  "AccountsAndOtherReceivablesNetCurrent", "OtherReceivables", "OtherReceivablesNetCurrent", "IncomeTaxesReceivable", "UnbilledReceivablesCurrent",
  "ContractWithCustomerAssetNetCurrent", "ContractWithCustomerAssetNetNoncurrent", "InventoryNet", "InventoryFinishedGoodsNetOfReserves",
  "InventoryWorkInProcessNetOfReserves", "InventoryRawMaterialsAndSuppliesNetOfReserves", "InventoryRawMaterialsNetOfReserves",
  "InventoryNetOfAllowancesCustomerAdvancesAndProgressBillings", "PrepaidExpenseCurrent", "PrepaidTaxes", "CapitalizedContractCostNetCurrent",
  "CapitalizedContractCostNetNoncurrent", "DeferredIncomeTaxAssetsNet", "DeferredIncomeTaxesAndOtherAssetsNoncurrent",
  "DefinedBenefitPlanAssetsForPlanBenefitsNoncurrent",
  // Debit: property, leased and intangible assets.
  "PropertyPlantAndEquipmentNet", "PropertyPlantAndEquipmentGross", "PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization",
  "PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetBeforeAccumulatedDepreciationAndAmortization", "Land", "LandAndLandImprovements",
  "BuildingsAndImprovementsGross", "MachineryAndEquipmentGross", "ConstructionInProgressGross", "CapitalizedComputerSoftwareNet",
  "OperatingLeaseRightOfUseAsset", "FinanceLeaseRightOfUseAsset", "Goodwill", "IntangibleAssetsNetIncludingGoodwill", "FiniteLivedIntangibleAssetsNet",
  "IntangibleAssetsNetExcludingGoodwill", "OtherIntangibleAssetsNet", "IndefiniteLivedIntangibleAssetsExcludingGoodwill", "IndefiniteLivedTrademarks",
  "IndefiniteLivedLicenseAgreements", "IndefiniteLivedFranchiseRights",
  // Debit: Reg S-X 5-02 catch-alls and subtotals whose parts are face lines of their own, treasury stock and other contra-equity.
  "OtherAssetsCurrent", "PrepaidExpenseAndOtherAssetsCurrent", "OtherAssetsNoncurrent", "Assets", "AssetsCurrent", "AssetsNoncurrent",
  "AssetsNoncurrentOtherThanNoncurrentInvestmentsAndPropertyPlantAndEquipment", "TreasuryStockValue", "TreasuryStockCommonValue",
  "DeferredCompensationEquity", "CommonStockSharesHeldInEmployeeTrust",
  // Credit: contra-assets.
  "AllowanceForDoubtfulAccountsReceivableCurrent", "AccumulatedDepreciationDepletionAndAmortizationPropertyPlantAndEquipment",
  "PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAccumulatedDepreciationAndAmortization",
  // Credit: payables, accruals, taxes, derivatives and reserves (none a borrowing).
  "AccountsPayableCurrent", "AccountsPayableTradeCurrent", "AccountsPayableAndAccruedLiabilitiesCurrent", "AccountsPayableAndOtherAccruedLiabilitiesCurrent",
  "AccruedLiabilitiesCurrent", "OtherAccruedLiabilitiesCurrent", "AccruedLiabilitiesAndOtherLiabilities", "EmployeeRelatedLiabilitiesCurrent",
  "DeferredCompensationLiabilityCurrent", "AccruedMarketingCostsCurrent", "AccruedIncomeTaxesCurrent", "TaxesPayableCurrent",
  "AccrualForTaxesOtherThanIncomeTaxesCurrent", "SalesAndExciseTaxPayableCurrent", "InterestPayableCurrent", "DividendsPayableCurrent",
  "DividendsPayableCurrentAndNoncurrent", "DerivativeLiabilitiesCurrent", "LitigationReserveCurrent", "LitigationReserveNoncurrent",
  "ContractWithCustomerLiabilityCurrent", "ContractWithCustomerLiabilityNoncurrent", "DeferredRevenueCurrent", "DeferredRevenueNoncurrent",
  "GovernmentAssistanceLiabilityNoncurrent", "AccruedIncomeTaxesNoncurrent",
  // Operating leases are not debt (owner policy, #952: finance leases are debt, operating leases are not); a finance lease has concepts of its own.
  "OperatingLeaseLiability", "OperatingLeaseLiabilityCurrent", "OperatingLeaseLiabilityNoncurrent",
  // Contract backlog, a disclosure rather than a borrowing.
  "RevenueRemainingPerformanceObligation",
  "LiabilityForUncertainTaxPositionsNoncurrent", "DeferredIncomeTaxLiabilitiesNet", "PensionAndOtherPostretirementDefinedBenefitPlansLiabilitiesNoncurrent",
  "DefinedBenefitPensionPlanLiabilitiesNoncurrent", "OtherPostretirementDefinedBenefitPlanLiabilitiesNoncurrent",
  "PensionAndOtherPostretirementAndPostemploymentBenefitPlansLiabilitiesNoncurrent", "PostemploymentBenefitsLiabilityNoncurrent",
  "AccountsPayableCurrentAndNoncurrent", "ConstructionPayableCurrent", "AccruedSalariesCurrent", "AccruedAdvertisingCurrent",
  "SelfInsuranceReserveCurrent", "DerivativeLiabilitiesNoncurrent", "RegulatoryLiabilityCurrent", "RegulatoryLiabilityNoncurrent",
  "TaxCutsAndJobsActOf2017TransitionTaxForAccumulatedForeignEarningsLiabilityNoncurrent", "AssetRetirementObligation",
  "AssetRetirementObligationsNoncurrent", "AccruedCappingClosurePostClosureAndEnvironmentalCostsNoncurrent",
  // Credit: catch-alls and subtotals whose parts are face lines of their own.
  "OtherLiabilitiesCurrent", "OtherLiabilitiesNoncurrent", "DeferredIncomeTaxesAndOtherLiabilitiesNoncurrent", "DeferredTaxAndOtherLiabilitiesNoncurrent",
  "DeferredCreditsAndOtherLiabilities", "DeferredCreditsAndOtherLiabilitiesNoncurrent", "LiabilitiesOtherThanLongtermDebtNoncurrent", "LiabilitiesCurrent",
  "LiabilitiesNoncurrent", "CommitmentsAndContingencies", "Liabilities",
  // Credit: equity, temporary equity and noncontrolling interests.
  "PreferredStockValue", "PreferredStockValueOutstanding", "CommonStockValue", "CommonStockValueOutstanding", "AdditionalPaidInCapital",
  "AdditionalPaidInCapitalCommonStock", "CommonStocksIncludingAdditionalPaidInCapital", "OtherAdditionalCapital", "RetainedEarningsAccumulatedDeficit",
  "AccumulatedOtherComprehensiveIncomeLossNetOfTax", "StockholdersEquityBeforeTreasuryStock", "MinorityInterest", "NoncontrollingInterestInVariableInterestEntity",
  "RedeemableNoncontrollingInterestEquityCarryingAmount", "RedeemableNoncontrollingInterestEquityCommonCarryingAmount",
  "TemporaryEquityCarryingAmountAttributableToParent", "TemporaryEquityCarryingAmountIncludingPortionAttributableToNoncontrollingInterests",
  "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "LiabilitiesAndStockholdersEquity",
  "NonredeemableNoncontrollingInterest", "CompensationAndBenefitsTrust", "StockholdersEquity", "StockholdersEquityAttributableToNoncontrollingInterest",
]);
// Known asset-side unmapped concepts that may hold cash/investments without
// holding debt. Any other unmapped concept fails closed on BOTH sides, because
// XBRL crdr reflects debit/credit balance rather than asset/liability section
// (e.g. a contra-liability debt discount has crdr="debit"), unless the
// statement's own calculation places it: a debit line added into Assets is a
// cash-side line (SecBalanceSheetFace.assets), a line inside Assets or equity
// holds no debt (outsideLiabilities), and one inside liabilities or equity holds
// no cash (outsideAssets), so the debt discount leaves only the debt side unread. Unclassified
// "other assets" lines are here, never in HOLDS_NO_COMPONENT: DE's OtherAssets
// holds equity-method investments and restricted cash. Finance-arm receivables, a
// disposal group's liabilities, unmapped borrowings and insurance, bank or
// customer-fund lines stay unlisted (ADR 0006).
export const CASH_SIDE_ONLY_UNMAPPED: ReadonlySet<string> = new Set([
  // Cash and restricted cash.
  "CashCashEquivalentsAndShortTermInvestments", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
  "RestrictedCashAndCashEquivalentsAtCarryingValue", "RestrictedCash", "RestrictedCashNoncurrent",
  // Investments and securities.
  "LongTermInvestments", "OtherLongTermInvestments", "Investments", "LongTermInvestmentsAndReceivablesNet", "EquityMethodInvestments", "OtherInvestments",
  "InvestmentsInAffiliatesSubsidiariesAssociatesAndJointVentures", "InvestmentsInAffiliatesSubsidiariesAssociatesAndJointVenturesFairValueDisclosure",
  "EquitySecuritiesFvNi",
  // Assets held for sale and unclassified catch-alls.
  "AssetsOfDisposalGroupIncludingDiscontinuedOperation", "AssetsOfDisposalGroupIncludingDiscontinuedOperationCurrent",
  "DisposalGroupIncludingDiscontinuedOperationAssetsNoncurrent", "AssetsHeldForSaleNotPartOfDisposalGroupCurrent", "OtherAssets",
  "PrepaidExpenseAndOtherAssets",
]);
// Lines one issuer's reviewed 10-K presents that hold no cash or debt component
// there, by CIK, each with the balance it was reviewed with. Applies across
// future 10-Ks of that issuer (like HOLDS_NO_COMPONENT). The same line on
// another issuer's balance sheet, or with another balance, reads as any other
// line does: a company line proves nothing. A 10-K never says what one holds:
// none anchors it to a us-gaap concept (ADR 0006). Reviewed (MetaLinks.json, companyfacts
// and the XBRL instance of each filing):
// - MNST FY2025 10-K (0001104659-26-020831): accrued promotional allowances, 384.070M
//   owed to bottlers, distributors and retailers, under current liabilities.
// - KDP FY2025 10-K (0001418135-26-000016): structured payables, 25M of supplier
//   arrangements KDP's note calls more representative of a financing transaction,
//   carrying interest, presented apart from its borrowings under current
//   liabilities. They read by that balance-sheet classification, as working
//   capital (owner's Option A, ADR 0006). Equity-method investments, 1.660B, are
//   its named investees (Nutrabolt 1.168B, Chobani 359M, Athletic Brewing 53M,
//   Tractor 52M, others 28M); restricted cash is 18M, current.
// - PLTR FY2025 10-K (0001321655-26-000011, #887): customer deposits, 357.066M current
//   and 18K noncurrent, are amounts billed or paid ahead of a term the customer may
//   cancel for a pro-rata refund. Note 3 counts them with deferred revenue as its
//   812.3M of contract liabilities. Note 6: no debt outstanding, 500M revolver undrawn.
// - ABT FY2025 10-K (0001628280-26-010185, #887): post-employment obligations and other
//   long-term liabilities, 7.550B, are pensions 2.125B, unrecognized tax benefits
//   1.397B, deferred taxes 559M, operating leases 931M and all other 2.538B (its
//   calculation children, OtherLiabilitiesNoncurrent for the last). Note 10's 12.929B
//   of debt is its two face debt lines; finance leases are not significant.
// - The FY2025 10-Ks below (#887): no line has a calculation child in any role of the
//   10-K or the FY2024 one, and each debt note totals the face debt lines, to its
//   rounding (finance leases inside them unless named).
//   - BKNG (0001075531-26-000009): deferred merchant bookings, 5.270B, travelers' payments
//     ahead of their stays, mostly owed to travel providers and refundable on cancellation.
//     Debt 18.736B; its 6M finance lease is in accrued liabilities.
//   - CMCSA (0001628280-26-004994): advance on sale of investment, 0 (9.167B at 2024), Disney's
//     2023 payment for the Hulu stake, held until the June 2025 sale; the Hulu-collateralized
//     term loan was repaid in 2023. Debt 98.9B.
//   - COP (0001163165-26-000009): AROs (8.364B) and accrued environmental costs (220M), less
//     370M current in other accruals: 8.214B. Debt 23.444B.
//   - FCX (0000831259-26-000012): environmental obligations 2.018B and AROs 3.836B, 313M of
//     them current. Debt 9.379B. Its 1.113B of leases, operating and finance (2025 finance
//     lease cost 76M), are its noncurrent operating lease line and 103M in accrued liabilities.
//   - GILD (0000882095-26-000006): accrued rebates, 4.337B, owed to payers and providers. Debt 24.937B.
//   - HCA (0001193125-26-044769): professional liability risks, 1.466B, the noncurrent part of
//     its 2.044B malpractice reserves for its own facilities' claims, part insured through
//     its captive (self-insurance, no policies sold to others; Note 6 captive investments of
//     485M are tagged AvailableForSaleSecuritiesDebtSecuritiesNoncurrent); income taxes and
//     other liabilities, 2.219B (no separate deferred-tax face line; Note 4 discloses 919M net
//     deferred tax liability, 519M gross unrecognized tax benefits and 78M accrued interest).
//     Debt 46.492B, 758M finance leases inside.
//   - IBM (0000051143-26-000010): other accrued expenses and liabilities, 4.116B (derivatives
//     254M, workforce reductions, warranties). Debt 61.259B: 6.424B short-term, all current
//     maturities, and 54.836B long-term, 1.153B finance leases inside.
//   - LLY (0000059478-26-000013): sales rebates and discounts, 17.382B (managed care, Medicare,
//     Medicaid and chargebacks). Debt 42.503B.
//   - MO (0000764180-26-000017): accrued settlement charges, 2.178B, State Settlement
//     Agreements payments to the states. Debt 25.709B.
//   - NEE (0000753308-26-000015): accrued interest and taxes, 1.185B. Long-term debt 93.056B
//     beside 1.955B commercial paper and 608M other short-term debt; no storm-recovery bonds.
//     Its 1.143B of finance leases are in other liabilities.
//   - NFLX (0001065280-26-000034): content liabilities, 4.085B current and 1.579B noncurrent,
//     owed for licensed and produced content. Senior notes 14.463B.
//   - UPS (0001628280-26-008432): accrued group welfare and retirement plan contributions,
//     1.389B, owed to its defined contribution and multiemployer plans. Debt 24.127B.
// - MCD FY2025 10-K (0000063908-26-000035, #949): its two lease lines hold operating
//   and finance leases together: 694M current is 671M operating and 23M finance,
//   14.147B long-term is 11.817B and 2.329B (its lease note's table). Neither is mapped
//   whole. Its finance leases count from their own us-gaap figures (REVIEWED_LEASE_LINES).
//   UBER (0001543151-26-000015) is not reviewed: its accrued and other current liabilities sum
//   LongTermDebtCurrent (1.150B at 2024, 0 at 2025) and a 138M finance lease, and its
//   insurance reserves (12.463B) are its captive's reserves for platform auto liability.
const REVIEWED_ISSUER_LINES: ReadonlyArray<Readonly<{ cik: number; name: string; crdr: "debit" | "credit" }>> = [
  { cik: 865752, name: "mnst:AccruedPromotionalAllowancesLiabilitiesCurrent", crdr: "credit" },
  { cik: 1418135, name: "kdp:StructuredPayablesCurrent", crdr: "credit" },
  { cik: 1418135, name: "EquityMethodInvestments", crdr: "debit" },
  { cik: 1418135, name: "RestrictedCashAndCashEquivalentsAtCarryingValue", crdr: "debit" },
  { cik: 1321655, name: "pltr:CustomerDepositCurrent", crdr: "credit" },
  { cik: 1321655, name: "pltr:CustomerDepositNoncurrent", crdr: "credit" },
  { cik: 1800, name: "abt:PostEmploymentObligationsDeferredIncomeTaxesAndOtherLongTermLiabilities", crdr: "credit" },
  { cik: 1075531, name: "bkng:DeferredMerchantBookings", crdr: "credit" },
  { cik: 1166691, name: "cmcsa:AdvanceOnSaleOfInvestment", crdr: "credit" },
  { cik: 1163165, name: "cop:AssetRetirementObligationsAndAccruedEnvironmentalCostNonCurrent", crdr: "credit" },
  { cik: 831259, name: "fcx:EnvironmentalAndAssetRetirementObligationsCurrent", crdr: "credit" },
  { cik: 831259, name: "fcx:EnvironmentalAndAssetRetirementObligationsNoncurrent", crdr: "credit" },
  { cik: 882095, name: "gild:AccruedRebates", crdr: "credit" },
  { cik: 860730, name: "hca:ProfessionalLiabilityRisks", crdr: "credit" },
  { cik: 860730, name: "hca:IncomeTaxesAndOtherLiabilities", crdr: "credit" },
  { cik: 51143, name: "ibm:AccruedLiabilitiesAndOtherLiabilitiesCurrent", crdr: "credit" },
  { cik: 59478, name: "lly:SalesRebatesAndDiscounts", crdr: "credit" },
  { cik: 764180, name: "mo:AccruedSettlementLiabilityCurrent", crdr: "credit" },
  { cik: 753308, name: "nee:AccruedInterestAndTaxes", crdr: "credit" },
  { cik: 1065280, name: "nflx:ContentLiabilitiesCurrent", crdr: "credit" },
  { cik: 1065280, name: "nflx:ContentLiabilitiesNoncurrent", crdr: "credit" },
  { cik: 1090727, name: "ups:AccruedGroupWelfareAndRetirementPlanContributions", crdr: "credit" },
  { cik: 63908, name: "mcd:CurrentLeaseLiabilityNet", crdr: "credit" },
  { cik: 63908, name: "mcd:LongTermLeaseLiabilityNoncurrentNet", crdr: "credit" },
];
// The balance sheet line one issuer's reviewed 10-K puts a finance lease in (#949), read while its balance sheet presents
// that line; a lease split between two lines has one entry for each, and is read while both are presented. A 10-K states it
// as the value of FinanceLeaseLiability*StatementOfFinancialPositionExtensibleList, which is in its inline XBRL alone:
// MetaLinks.json lists that fact without its value, and companyfacts leaves it out. Each is read from `since`, the earliest
// balance date its reviewed 10-K presents: KDP's FY2013 to FY2017 10-Ks tag debt and lease lines that held its capital leases.
// - AAPL FY2026 (0000320193-26-000026): its ExtensibleLists.
// - CRM FY2026, SHW, GD and LIN FY2025: their ExtensibleLists, read for the 2026-12-09 survey (ADR 0006). LIN's names its current lease's line alone.
// - BKNG, HCA and NEE FY2025 (#887): their lease and debt notes. HCA's 46.492B of debt counts 758M of finance leases.
// - COST FY2026 (0000909832-26-000093), KDP FY2025 (0001418135-26-000016) and BJ FY2025 (0001531152-26-000007): their ExtensibleLists, which name the same lines for both years shown.
// - MSFT FY2026 (0001193125-26-323660): its lease note has no ExtensibleList, and its table puts 4.290B in other current liabilities
//   and 62.304B in other long-term liabilities. Both parts and their total carry the one undivided concept.
// - MCD FY2025: its lease note's table (REVIEWED_ISSUER_LINES). Its ExtensibleList names OperatingLeaseLiabilityNoncurrent, which its balance sheet does not present.
// ponytail: grows by reviewed 10-K, as REVIEWED_ISSUER_LINES does; reading the ExtensibleList from each 10-K's own document would replace it.
const REVIEWED_LEASE_LINES: ReadonlyArray<Readonly<{ cik: number; since: string; lease: FinanceLeaseKey; line: string }>> = [
  { cik: 320193, since: "2025-09-27", lease: "finance_lease_current", line: "OtherLiabilitiesCurrent" },
  { cik: 320193, since: "2025-09-27", lease: "finance_lease_noncurrent", line: "OtherLiabilitiesNoncurrent" },
  { cik: 1108524, since: "2025-01-31", lease: "finance_lease_current", line: "AccountsPayableAndOtherAccruedLiabilitiesCurrent" },
  { cik: 1108524, since: "2025-01-31", lease: "finance_lease_noncurrent", line: "OtherLiabilitiesNoncurrent" },
  { cik: 89800, since: "2024-12-31", lease: "finance_lease_current", line: "OtherLiabilitiesCurrent" },
  { cik: 89800, since: "2024-12-31", lease: "finance_lease_noncurrent", line: "OtherLiabilitiesNoncurrent" },
  { cik: 40533, since: "2024-12-31", lease: "finance_lease_current", line: "OtherLiabilitiesCurrent" },
  { cik: 40533, since: "2024-12-31", lease: "finance_lease_noncurrent", line: "OtherLiabilitiesNoncurrent" },
  { cik: 1707925, since: "2024-12-31", lease: "finance_lease_current", line: "OtherLiabilitiesCurrent" },
  { cik: 1075531, since: "2024-12-31", lease: "finance_lease_current", line: "AccruedLiabilitiesCurrent" },
  { cik: 860730, since: "2024-12-31", lease: "finance_lease_current", line: "DebtCurrent" },
  { cik: 860730, since: "2024-12-31", lease: "finance_lease_noncurrent", line: "LongTermDebtNoncurrent" },
  { cik: 753308, since: "2024-12-31", lease: "finance_lease", line: "OtherLiabilitiesNoncurrent" },
  { cik: 909832, since: "2025-08-31", lease: "finance_lease_current", line: "OtherLiabilitiesCurrent" },
  { cik: 909832, since: "2025-08-31", lease: "finance_lease_noncurrent", line: "OtherLiabilitiesNoncurrent" },
  { cik: 1418135, since: "2024-12-31", lease: "finance_lease_current", line: "OtherLiabilitiesCurrent" },
  { cik: 1418135, since: "2024-12-31", lease: "finance_lease_noncurrent", line: "OtherLiabilitiesNoncurrent" },
  { cik: 1531152, since: "2025-02-01", lease: "finance_lease_current", line: "AccruedLiabilitiesAndOtherLiabilities" },
  { cik: 1531152, since: "2025-02-01", lease: "finance_lease_noncurrent", line: "OtherLiabilitiesNoncurrent" },
  { cik: 789019, since: "2025-06-30", lease: "finance_lease", line: "OtherLiabilitiesCurrent" },
  { cik: 789019, since: "2025-06-30", lease: "finance_lease", line: "OtherLiabilitiesNoncurrent" },
  { cik: 63908, since: "2024-12-31", lease: "finance_lease_current", line: "mcd:CurrentLeaseLiabilityNet" },
  { cik: 63908, since: "2024-12-31", lease: "finance_lease_noncurrent", line: "mcd:LongTermLeaseLiabilityNoncurrentNet" },
];
const METRIC_OF_CONCEPT: ReadonlyMap<string, string> = new Map(Object.entries(US_GAAP_TO_METRIC_KEY));
const COMPONENT_OF_METRIC: ReadonlyMap<string, BalanceComponent> = new Map(BALANCE_COMPONENTS.map((component) => [component.metric_key, component] as const));
const SIDE_OF_METRIC: ReadonlyMap<string, "cash" | "debt"> = new Map(BALANCE_COMPONENTS.map((component) => [component.metric_key, component.side] as const));
const CONCEPT_OF_METRIC: ReadonlyMap<string, string> = new Map(
  Object.entries(US_GAAP_TO_METRIC_KEY)
    .filter(([, metricKey]) => SIDE_OF_METRIC.has(metricKey))
    .map(([concept, metricKey]) => [metricKey, concept] as const),
);

const LEASE_CONCEPTS: ReadonlyMap<string, ReadonlyArray<string>> = new Map(FINANCE_LEASE_KEYS.map((key) =>
  [key, Object.entries(US_GAAP_TO_METRIC_KEY).filter(([, metricKey]) => metricKey === key).map(([concept]) => concept)] as const));

const OPTIONAL_COMPONENTS = BALANCE_COMPONENTS.filter((component) => !component.required);
const ALL_SIDES: ReadonlySet<"cash" | "debt"> = new Set(["cash", "debt"]);

/**
 * The monetary lines on a 10-K's balance sheet that leave a side (cash, debt)
 * unread, by concept: an unmapped us-gaap concept not known to hold no
 * component, or a mapped component the stored statement lacks (such as a
 * dimensional line companyfacts cannot read). A company line not reviewed for
 * this issuer (JPM's) may be any line, so it leaves both sides unread, unless
 * the statement adds it into Assets: NVDA's marketable securities and META's
 * nonmarketable equity securities may hold cash-side securities, never debt.
 * A us-gaap line whose cell for the balance date the 10-K leaves empty holds
 * nothing: on a statement with no axis, member, or table every us-gaap cell is
 * a fact companyfacts holds, so MNST's long-term debt, stated for the prior
 * year alone, is no unread line. A finance lease on a line of its own is debt
 * (#949), so one the stored statement lacks leaves the debt side unread. A
 * read part on a line of its own beside a
 * read total that includes it is unread (#900): each line adds into the
 * statement's total, so counting the part inside the total would drop it.
 * A line the statement adds into liabilities or equity holds no cash (#965):
 * GRMN's warranty accrual leaves only the debt side unread.
 */
export function unreadBalanceLines(
  face: SecBalanceSheetFace,
  statement: SecBalanceStatement,
): Readonly<Record<"cash" | "debt", ReadonlyArray<string>>> {
  const cellsKnown = !face.dimensional && statement.stated.has("Assets");
  const unread = { cash: [] as string[], debt: [] as string[] };
  const read: Array<readonly [string, BalanceComponent]> = [];
  for (const [concept, crdr] of face.concepts) {
    if (REVIEWED_ISSUER_LINES.some((line) => line.cik === statement.cik && line.name === concept && line.crdr === crdr)) continue;
    const company = concept.includes(":");
    if (!company && cellsKnown && !statement.stated.has(concept)) continue;
    const metric = company ? undefined : METRIC_OF_CONCEPT.get(concept);
    const side = metric === undefined ? undefined : SIDE_OF_METRIC.get(metric);
    if (side !== undefined) {
      if (!statement.lines.has(metric!)) unread[side].push(concept);
      else read.push([concept, COMPONENT_OF_METRIC.get(metric!)!]);
    } else if (metric !== undefined && LEASE_CONCEPTS.has(metric)) {
      if (!statement.lines.has(metric)) unread.debt.push(concept);
    } else if (metric === undefined && !HOLDS_NO_COMPONENT.has(concept)) {
      if (!face.outsideAssets.has(concept)) unread.cash.push(concept);
      if (!CASH_SIDE_ONLY_UNMAPPED.has(concept) && !face.assets.has(concept) && !face.outsideLiabilities.has(concept)) unread.debt.push(concept);
    }
  }
  for (const [concept, part] of read) {
    if (read.some(([, total]) => includesComponent(total, part))) unread[part.side].push(concept);
  }
  return unread;
}

/** The sides unreadBalanceLines leaves unread; both when the balance sheet index cannot be read. */
export function unreadBalanceSides(
  face: SecBalanceSheetFace | null,
  statement: SecBalanceStatement,
): ReadonlySet<"cash" | "debt"> {
  if (face === null) return new Set(ALL_SIDES);
  const lines = unreadBalanceLines(face, statement);
  return new Set([...ALL_SIDES].filter((side) => lines[side].length > 0));
}

/** A balance line a later filing first states for a 10-K's balance date, with that filing's token. */
export type SecLaterBalanceLine = Readonly<{ metric_key: string; token: SecSourceToken }>;

export type SecLaterBalanceTarget = Readonly<{
  date: string;
  fiscalYear: number;
  accessionNumber: string;
  filed: string;
  lines: ReadonlySet<string>;
  /** Exact source tokens for the 10-K's reported balance components (metric_key -> val_token). */
  tokens: ReadonlyMap<string, string>;
  /**
   * Balance-sheet sides proven to have an unread line on the 10-K's own face
   * (from MetaLinks.json). Required for comparative filings (10-Q, 10-Q/A,
   * next 10-K, or a later year's 10-K/A); undefined fails closed for those
   * filings while still allowing a same-year 10-K/A amendment.
   */
  unreadSides?: ReadonlySet<"cash" | "debt">;
}>;

const LATER_BALANCE_FORMS: ReadonlySet<string> = new Set(["10-K", "10-K/A", "10-Q", "10-Q/A"]);

/**
 * The optional balance components a 10-K's balance statement lacks that a
 * later filing states for that statement's own date (#807): a same-year 10-K/A,
 * or — only when the 10-K's own balance sheet has an unread line on that side —
 * a 10-Q's comparative balance sheet or the next 10-K's. NVDA's FY2026 10-K
 * tags its marketable securities with a company concept that holds equity
 * securities too; its FY2027 10-Qs state the debt securities alone for the same
 * date. Each line comes from the first eligible filing to state it, by filing
 * date then accession, with one lossless token, so it is that filing's original
 * disclosure, dated by it. A component the 10-K's own lines include, exclude,
 * or sit inside (explainsAbsence, either way) stays the 10-K's, and a filing
 * that recasts or drops any same-side line the 10-K reported is skipped so two
 * presentations of the same date are never summed.
 */
export function secLaterBalanceLines(
  facts: SecCompanyFacts,
  balance: SecLaterBalanceTarget,
): SecLaterBalanceLine[] {
  return selectLaterBalanceLines(facts, balance).map(({ metric_key, token }) => ({ metric_key, token }));
}

/**
 * Resolves later balance lines for a 10-K, fetching MetaLinks.json only when a
 * comparative filing (anything other than a same-year 10-K/A) is an eligible
 * candidate. A failed MetaLinks.json fetch fails closed for comparative filings
 * while still allowing a same-year 10-K/A.
 */
export async function resolveSecLaterBalanceLines(
  facts: SecCompanyFacts,
  fetcher: SecEdgarFetcher,
  balance: Omit<SecLaterBalanceTarget, "unreadSides"> & Readonly<{ cik: number; logger: Pick<Console, "warn"> }>,
): Promise<SecLaterBalanceLine[]> {
  const probed = selectLaterBalanceLines(facts, { ...balance, unreadSides: ALL_SIDES });
  if (probed.every((entry) => entry.sameYearAmendment)) {
    return probed.map(({ metric_key, token }) => ({ metric_key, token }));
  }
  let unreadSides: ReadonlySet<"cash" | "debt"> | undefined;
  try {
    const fetched = await fetcher(secMetaLinksUrl(balance.cik, balance.accessionNumber));
    unreadSides = unreadBalanceSides(secBalanceSheetFace(fetched.json), {
      cik: balance.cik,
      lines: balance.lines,
      stated: secStatedConcepts(facts, balance.accessionNumber, balance.date),
    });
  } catch (error) {
    balance.logger.warn("sec_edgar balance sheet index fetch failed", {
      cik: balance.cik,
      accession: balance.accessionNumber,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return secLaterBalanceLines(facts, { ...balance, unreadSides });
}

type SelectedLaterBalanceLine = SecLaterBalanceLine & Readonly<{ sameYearAmendment: boolean }>;

function selectLaterBalanceLines(
  facts: SecCompanyFacts,
  balance: SecLaterBalanceTarget,
): SelectedLaterBalanceLine[] {
  const reported = BALANCE_COMPONENTS.filter((component) => balance.lines.has(component.metric_key));
  return OPTIONAL_COMPONENTS.flatMap((component) => {
    if (balance.lines.has(component.metric_key) || reported.some((other) => explainsAbsence(other, component) || explainsAbsence(component, other))) return [];
    const sameSideReported = reported.filter((other) => other.side === component.side);
    const concept = CONCEPT_OF_METRIC.get(component.metric_key);
    if (concept === undefined) return [];
    const first = firstLaterStatement(
      facts,
      facts.facts["us-gaap"]?.[concept]?.units.USD ?? [],
      balance,
      component.side,
      sameSideReported,
    );
    if (!first) return [];
    return [{
      metric_key: component.metric_key,
      token: { token: first.val_token!, concept, unit: "USD", accn: first.accn, form: first.form, filed: first.filed, start: null, end: balance.date },
      sameYearAmendment: isSameYearAmendment(first, balance.fiscalYear),
    }];
  });
}

function isSameYearAmendment(value: Pick<SecConceptValue, "form" | "fy">, fiscalYear: number): boolean {
  return value.form === "10-K/A" && value.fy === fiscalYear;
}

// A filing stating two figures for the date, one without its token, a
// comparative filing on a side the 10-K's balance sheet already read in full,
// or a filing that recasts (or, for a comparative, omits) any same-side line
// the 10-K reported is skipped.
function firstLaterStatement(
  facts: SecCompanyFacts,
  values: ReadonlyArray<SecConceptValue>,
  balance: SecLaterBalanceTarget,
  side: "cash" | "debt",
  sameSideReported: ReadonlyArray<(typeof BALANCE_COMPONENTS)[number]>,
): SecConceptValue | undefined {
  const byFiling = new Map<string, SecConceptValue[]>();
  for (const value of values) {
    if (value.start !== undefined || value.end !== balance.date || !LATER_BALANCE_FORMS.has(value.form)) continue;
    if (value.accn === balance.accessionNumber || value.filed < balance.filed) continue;
    byFiling.set(value.accn, [...(byFiling.get(value.accn) ?? []), value]);
  }
  return [...byFiling.values()]
    .filter((stated) => stated[0]!.val_token !== undefined && stated.every((value) => value.val_token === stated[0]!.val_token))
    .map((stated) => stated[0]!)
    .filter((candidate) => {
      const amendment = isSameYearAmendment(candidate, balance.fiscalYear);
      if (!amendment && !balance.unreadSides?.has(side)) return false;
      return preservesReportedSide(facts, candidate.accn, balance, sameSideReported, amendment);
    })
    .sort((left, right) => left.filed.localeCompare(right.filed) || left.accn.localeCompare(right.accn))[0];
}

function preservesReportedSide(
  facts: SecCompanyFacts,
  accn: string,
  balance: SecLaterBalanceTarget,
  sameSideReported: ReadonlyArray<(typeof BALANCE_COMPONENTS)[number]>,
  sameYearAmendment: boolean,
): boolean {
  const usGaap = facts.facts["us-gaap"] ?? {};
  for (const other of sameSideReported) {
    const reportedToken = balance.tokens.get(other.metric_key);
    const concept = CONCEPT_OF_METRIC.get(other.metric_key);
    if (reportedToken === undefined || concept === undefined) return false;
    const stated = (usGaap[concept]?.units.USD ?? []).filter(
      (value) => value.accn === accn && value.start === undefined && value.end === balance.date,
    );
    if (!sameYearAmendment && stated.length === 0) return false;
    if (stated.some((value) => value.val_token !== reportedToken)) return false;
  }
  return true;
}

/**
 * Records the optional balance components a 10-K's balance sheet proves absent
 * on its balance date: each one the download reports before that date (or, when
 * the statement has no debt line, every debt component), that the 10-K's balance
 * statement lacks, and that no line on it (or recovered for it)
 * explains, when every monetary line on the component's side of the balance
 * sheet is read (unreadBalanceSides). One request, made only when there is such
 * a component; a failed or unreadable one proves nothing and records nothing.
 */
export async function recordSecBalanceAbsences(
  db: FundamentalsQueryExecutor,
  fetcher: SecEdgarFetcher,
  input: SecBalanceSheetFiling & Readonly<{ recoveredLines?: ReadonlySet<string> }>,
): Promise<void> {
  const present = input.recoveredLines && input.recoveredLines.size > 0
    ? new Set([...input.lines, ...input.recoveredLines])
    : input.lines;
  const reportedBefore = (metricKey: string) => Object.entries(US_GAAP_TO_METRIC_KEY).some(([concept, key]) =>
    key === metricKey && (input.facts.facts["us-gaap"]?.[concept]?.units.USD ?? []).some((value) => value.start === undefined && value.end < input.balanceDate));
  // A balance sheet with no debt line is debt-free only when every debt
  // component is proven absent, so each is a candidate, reported before or not (#876).
  const debtFree = !BALANCE_COMPONENTS.some((component) => component.side === "debt" && present.has(component.metric_key));
  const candidates = OPTIONAL_COMPONENTS.filter((component) =>
    !present.has(component.metric_key)
    && !BALANCE_COMPONENTS.some((other) => present.has(other.metric_key) && explainsAbsence(other, component))
    && (reportedBefore(component.metric_key) || (debtFree && component.side === "debt")));
  if (candidates.length === 0) return;
  let fetched;
  try {
    fetched = await fetcher(secMetaLinksUrl(input.cik, input.accessionNumber));
  } catch (error) {
    input.logger.warn("sec_edgar balance sheet index fetch failed", { cik: input.cik, accession: input.accessionNumber, error: error instanceof Error ? error.message : String(error) });
    return;
  }
  const face = secBalanceSheetFace(fetched.json);
  if (face === null) return;
  const unread = unreadBalanceSides(face, {
    cik: input.cik,
    lines: input.lines,
    stated: secStatedConcepts(input.facts, input.accessionNumber, input.balanceDate),
  });
  const absent = candidates.filter((component) => !unread.has(component.side));
  if (absent.length === 0) return;
  await unlessIssuerGone(input, "balance line absence", () => db.query(`insert into balance_line_absences
       (issuer_id, metric_id, period_end, source_id, statement_role, evidence_ref, evidence_hash, reported_at, observed_at)
     select $1::uuid, m.metric_id, $3::date, $4::uuid, $5, $6, $7, $8::timestamptz, $9::timestamptz
       from metrics m
      where m.metric_key = any($2::text[])
     on conflict do nothing`, [
    input.issuerId,
    absent.map((component) => component.metric_key),
    input.balanceDate,
    input.sourceId,
    face.role,
    fetched.url,
    fetched.body_sha256,
    // Midnight UTC, so the stored instant's date is the filing date wherever it is read.
    `${input.filed}T00:00:00.000Z`,
    fetched.completed_at,
  ]));
}

/** The 10-K whose balance sheet is read, at its own balance date or a comparative one, with the statement the store holds for that date. */
export type SecBalanceSheetFiling = Readonly<{
  issuerId: UUID;
  cik: number;
  accessionNumber: string;
  sourceId: UUID;
  balanceDate: string;
  filed: string;
  lines: ReadonlySet<string>;
  facts: SecCompanyFacts;
  logger: Pick<Console, "warn">;
}>;

/** One read of a 10-K's balance sheet for lines that may hold debt (#886), a row of balance_sheet_face_reads. */
export type SecBalanceFaceRead = Readonly<{
  evidence_ref: string;
  evidence_hash: string | null;
  statement_role: string | null;
  unread_debt_lines: ReadonlyArray<string> | null;
  off_face_debt_lines: ReadonlyArray<string> | null;
  finance_lease_lines: FinanceLeaseLines | null;
  /** The amount the 10-K states for each us-gaap line in unread_debt_lines; none on a face with an axis (spec 2026-12-22). Null on a failure. */
  unread_debt_amounts: ReadonlyArray<UnreadDebtAmount> | null;
  /** At most the face's liabilities (liabilitiesCeiling); null where it doesn't stand, and on a failure. */
  liabilities_ceiling: LiabilitiesCeiling | null;
  failure: string | null;
  observed_at: string;
}>;

/** Each finance lease a 10-K states for a balance date, by metric key, with the balance sheet line that holds it, or two joined by " and ": null where nothing on file names one, and {} when it states none (#949). */
export type FinanceLeaseLines = Readonly<Partial<Record<FinanceLeaseKey, string | null>>>;

const DEBT_COMPONENTS: ReadonlyArray<BalanceComponent> = BALANCE_COMPONENTS.filter((component) => component.side === "debt");

/**
 * The debt components the stored statement holds for a 10-K's balance date, at
 * a figure other than zero, on no line of its balance sheet, that no presented
 * debt line accounts for (#890). A presented line accounts for one it includes
 * or excludes, or one it states at the same figure under a related concept
 * (IBM's FY2025 short-term debt and current maturities). Any other such figure
 * is a note's, on a line the tags do not name: a presented debt line may hold
 * it (LIN's and MKC's short-term borrowings hold their commercial paper), so
 * the sum may count it twice. `face` holds the lines with a figure stated for
 * the date. `figures` maps each debt component the stored statement holds to
 * its figure, null where the 10-K states two, or none: an earlier filing's
 * figure that a comparative column leaves out may sit inside a presented line.
 */
export function offFaceDebtLines(face: SecBalanceSheetFace, figures: ReadonlyMap<string, number | null>): string[] {
  const stored = DEBT_COMPONENTS.filter((component) => figures.has(component.metric_key));
  const presented = stored.filter((component) => face.concepts.has(CONCEPT_OF_METRIC.get(component.metric_key)!));
  const related = (a: BalanceComponent, b: BalanceComponent) =>
    explainsAbsence(a, b) || explainsAbsence(b, a) || Boolean(a.mayHold?.includes(b.metric_key) || b.mayHold?.includes(a.metric_key));
  const sameFigure = (a: BalanceComponent, b: BalanceComponent) => {
    const figure = figures.get(a.metric_key);
    return figure !== null && figure !== undefined && figure > 0 && figure === figures.get(b.metric_key);
  };
  return stored
    .filter((part) => !presented.includes(part) && figures.get(part.metric_key) !== 0)
    .filter((part) => !presented.some((line) => explainsAbsence(line, part) || (related(line, part) && sameFigure(line, part))))
    .map((part) => CONCEPT_OF_METRIC.get(part.metric_key)!)
    .sort((left, right) => left.localeCompare(right));
}

/** The figure of each debt line the stored statement holds, as the 10-K states it for the balance date; null when it states two or none. */
function statedDebtFigures(input: SecBalanceSheetFiling): ReadonlyMap<string, number | null> {
  return new Map(DEBT_COMPONENTS.filter((component) => input.lines.has(component.metric_key)).map((component) => {
    const values = new Set((input.facts.facts["us-gaap"]?.[CONCEPT_OF_METRIC.get(component.metric_key)!]?.units.USD ?? [])
      .filter((value) => value.accn === input.accessionNumber && value.start === undefined && value.end === input.balanceDate)
      .map((value) => value.val));
    return [component.metric_key, values.size === 1 ? [...values][0]! : null] as const;
  }));
}

/**
 * The finance leases a company has at a balance date, at a figure other than
 * zero, each with the face line of this 10-K that holds it: its own line, or
 * the issuer's reviewed one (REVIEWED_LEASE_LINES). Each figure is the one the
 * latest 10-K to state it gives, up to this one: a comparative column may
 * restate a lease to zero, and leaves out much of what the year's own 10-K
 * says (INTC's FY2025 10-K, the 235M its FY2024 one states due). Payments
 * still due and no liability above zero are a lease with no figure, under the
 * undivided key. So is principal paid in the year where no 10-K states
 * payments due or a liability (FCX, 37M). A liability at zero says that lease
 * is paid off (Aon FY2025), unless it is the noncurrent part alone, which a
 * lease in its last year does not have.
 */
export function financeLeaseLines(face: SecBalanceSheetFace, input: Pick<SecBalanceSheetFiling, "cik" | "accessionNumber" | "balanceDate" | "filed" | "facts">): FinanceLeaseLines {
  const stated = (concepts: ReadonlyArray<string>) => {
    // A 10-K filed before the date dates a maturity by it, not a balance.
    const values = concepts.flatMap((concept) => (input.facts.facts["us-gaap"]?.[concept]?.units.USD ?? [])
      .filter((value) => value.end === input.balanceDate && value.form.startsWith("10-K") && value.filed >= input.balanceDate && value.filed <= input.filed)
      .map((value) => ({ concept, val: value.val, accn: value.accn, filed: value.filed })));
    return values.filter((value) => values.every((other) => other.filed <= value.filed));
  };
  const lines: Partial<Record<FinanceLeaseKey, string | null>> = {};
  for (const key of FINANCE_LEASE_KEYS) {
    const concepts = LEASE_CONCEPTS.get(key)!;
    const figures = stated(concepts).filter((value) => value.val !== 0);
    if (figures.length === 0) continue;
    const reviewed = REVIEWED_LEASE_LINES.filter((line) => line.cik === input.cik && line.lease === key && line.since <= input.balanceDate).map(({ line }) => line);
    lines[key] = concepts.find((concept) => face.concepts.has(concept) && figures.some((value) => value.concept === concept && value.accn === input.accessionNumber))
      ?? (reviewed.length > 0 && reviewed.every((line) => face.concepts.has(line)) ? reviewed.join(" and ") : null);
  }
  if (Object.keys(lines).length > 0) return lines;
  const due = stated(["FinanceLeaseLiabilityPaymentsDue"]);
  const paidOff = (["finance_lease", "finance_lease_current"] as const).some((key) => stated(LEASE_CONCEPTS.get(key)!).length > 0);
  const payments = due.length > 0 ? due : paidOff ? [] : stated(["FinanceLeasePrincipalPayments"]);
  return payments.some((value) => value.val !== 0) ? { finance_lease: null } : lines;
}

/**
 * A 10-K's balance sheet at an earlier date it presents a column for, against
 * the statement the store holds for that date (#890), or null for any other
 * date. A balance sheet column states us-gaap Assets and
 * LiabilitiesAndStockholdersEquity outside any dimension; a note's earlier
 * total assets (MKC's, COST's and OKE's third year) states no total
 * liabilities and equity. A debt line the store holds that the column leaves
 * out stays in the sum at an earlier filing's figure, which a presented line
 * may hold as it may on the earlier 10-K's own face: COST's FY2023 10-K no
 * longer states the 88M of other short-term borrowings its FY2022 10-K stated
 * off its face. So it stays, to be named off the face, unless the store holds
 * it at zero, which adds nothing: MSFT's FY2025 commercial paper.
 */
export function secComparativeBalanceSheet(
  tenK: SecBalanceSheetFiling,
  balanceDate: string,
  stored: ReadonlyMap<string, number | null>,
): SecBalanceSheetFiling | null {
  const stated = secStatedConcepts(tenK.facts, tenK.accessionNumber, balanceDate);
  if (balanceDate >= tenK.balanceDate || !stated.has("Assets") || !stated.has("LiabilitiesAndStockholdersEquity")) return null;
  const emptyZero = (metricKey: string, figure: number | null) =>
    figure === 0 && SIDE_OF_METRIC.get(metricKey) === "debt" && !stated.has(CONCEPT_OF_METRIC.get(metricKey)!);
  return { ...tenK, balanceDate, lines: new Set([...stored].filter(([metricKey, figure]) => !emptyZero(metricKey, figure)).map(([metricKey]) => metricKey)) };
}

/**
 * Reads what a 10-K's balance sheet shows on the debt side for a balance date
 * it presents (#886): the lines that may hold debt that nothing reads
 * (unreadBalanceLines), none when the side reads in full, or why the face could
 * not be read. Total debt sums the lines the store maps, so such a line may
 * hold debt the sum leaves out, and the dossier withholds total debt while the
 * newest read names one or a failure. From the same index it records the debt
 * lines the store holds that no line stated for the date presents or accounts
 * for (offFaceDebtLines, #890), which the sum may count twice, and the line
 * that holds each finance lease the 10-K states (financeLeaseLines, #949). A
 * failed fetch is a failure, dated when it was tried, never a balance sheet
 * with nothing unread. Only the fetch's failure is caught: a fault reading a
 * fetched index throws.
 */
export async function readSecBalanceFace(
  fetcher: SecEdgarFetcher,
  input: SecBalanceSheetFiling & Readonly<{ attemptedAt: string }>,
): Promise<SecBalanceFaceRead> {
  const url = secMetaLinksUrl(input.cik, input.accessionNumber);
  let fetched: SecFetchResult;
  try {
    fetched = await fetcher(url);
  } catch (error) {
    const failure = `its index could not be fetched (${error instanceof Error ? error.message : String(error)})`;
    return { evidence_ref: url, evidence_hash: null, statement_role: null, unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null, unread_debt_amounts: null, liabilities_ceiling: null, failure, observed_at: input.attemptedAt };
  }
  const read = { evidence_ref: fetched.url, evidence_hash: fetched.body_sha256, observed_at: fetched.completed_at };
  const face = secBalanceSheetFace(fetched.json);
  if (face === null) {
    return { ...read, statement_role: null, unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null, unread_debt_amounts: null, liabilities_ceiling: null, failure: "its index presents no single balance sheet whose monetary lines each have a debit or credit balance" };
  }
  const stated = secStatedConcepts(input.facts, input.accessionNumber, input.balanceDate);
  const { debt } = unreadBalanceLines(face, { cik: input.cik, lines: input.lines, stated });
  return {
    ...read,
    statement_role: face.role,
    unread_debt_lines: [...debt].sort((left, right) => left.localeCompare(right)),
    // A line presents a stored component only where the 10-K states it for the date, on a face with an axis too.
    off_face_debt_lines: offFaceDebtLines({ ...face, concepts: new Map([...face.concepts].filter(([concept]) => stated.has(concept))) }, statedDebtFigures(input)),
    finance_lease_lines: financeLeaseLines(face, input),
    // A face with an axis may show a cell companyfacts doesn't hold, so its stated amount is not the line's.
    unread_debt_amounts: unreadDebtAmounts(input.facts, input.accessionNumber, input.balanceDate, face.dimensional ? [] : debt),
    liabilities_ceiling: liabilitiesCeiling(face, input.facts, input.accessionNumber, input.balanceDate),
    failure: null,
  };
}

/** Stores a 10-K's face read; inside the transaction that stores the 10-K's facts, so a cutoff that reads them reads it (#886). */
export async function storeSecBalanceFaceRead(
  db: FundamentalsQueryExecutor,
  filing: Pick<SecBalanceSheetFiling, "issuerId" | "balanceDate" | "sourceId" | "filed">,
  read: SecBalanceFaceRead,
): Promise<void> {
  await db.query(
    `insert into balance_sheet_face_reads
       (issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, failure, reported_at, observed_at, off_face_debt_lines, finance_lease_lines, unread_debt_amounts, liabilities_ceiling)
     values ($1::uuid, $2::date, $3::uuid, $4, $5, $6, $7::text[], $8, $9::timestamptz, $10::timestamptz, $11::text[], $12::jsonb, $13::jsonb, $14::jsonb)
     on conflict do nothing`,
    [
      filing.issuerId,
      filing.balanceDate,
      filing.sourceId,
      read.evidence_ref,
      read.evidence_hash,
      read.statement_role,
      read.unread_debt_lines,
      read.failure,
      // Midnight UTC, so the stored instant's date is the filing date wherever it is read.
      `${filing.filed}T00:00:00.000Z`,
      read.observed_at,
      read.off_face_debt_lines,
      read.finance_lease_lines === null ? null : JSON.stringify(read.finance_lease_lines),
      read.unread_debt_amounts === null ? null : JSON.stringify(read.unread_debt_amounts),
      read.liabilities_ceiling === null ? null : JSON.stringify(read.liabilities_ceiling),
    ],
  );
}

/** Reads a 10-K's face and stores it after its facts committed, as a 10-K whose own store failed leaves its predecessor's read (#886). */
export async function recordSecBalanceFaceRead(
  db: FundamentalsQueryExecutor,
  fetcher: SecEdgarFetcher,
  input: SecBalanceSheetFiling & Readonly<{ attemptedAt: string }>,
): Promise<void> {
  const read = await readSecBalanceFace(fetcher, input);
  await unlessIssuerGone(input, "balance sheet face read", () => storeSecBalanceFaceRead(db, input, read));
}

// ponytail: a 404 is retried as an outage is, once per cooldown per company named in chat.
const SEC_FACE_RETRY_HOURS = 6;

/**
 * Whether an issuer's newest 10-K balance sheet on file was only tried, its
 * index never fetched, or read before finance leases were, and last tried SEC_FACE_RETRY_HOURS or more before
 * `at` (#886): an SEC outage while it was read. A turn fetches its filings
 * again then; a read the index answered, even one it could not parse, is final,
 * unless it was stored before finance leases were read (migration 0096, #949):
 * total debt is withheld on it, so a turn fetches that 10-K once more.
 * Only the newest balance date counts: an earlier one's failure, such as a
 * pre-2019 10-K's index that SEC never rendered (HTTP 404), is never retried.
 * `issuer` and `at` are SQL expressions (a uuid, a timestamptz).
 */
export function secFaceRetryDueSql(issuer: string, at: string): string {
  return `exists (
    select 1
      from (
        select n.period_end, n.source_id
          from balance_sheet_face_reads n
          join sources ns on ns.source_id = n.source_id
         where n.issuer_id = any(issuer_family_ids(${issuer}))
           and ns.user_id is null
           and ns.provider = 'sec_edgar'
         order by n.period_end desc, n.reported_at desc, (n.evidence_hash is null) asc, n.source_id asc
         limit 1
      ) newest
      join balance_sheet_face_reads r
        on r.issuer_id = any(issuer_family_ids(${issuer}))
       and r.period_end = newest.period_end
       and r.source_id = newest.source_id
     group by newest.period_end, newest.source_id
    having bool_and(r.evidence_hash is null or (r.failure is null and r.finance_lease_lines is null))
       and max(r.observed_at) <= ${at} - interval '${SEC_FACE_RETRY_HOURS} hours')`;
}

// An issuer merge running after storeFiling committed can remove the issuer;
// what a 10-K's index shows after the fact must not fail the stored filing.
async function unlessIssuerGone(
  input: Readonly<{ cik: number; accessionNumber: string; logger: Pick<Console, "warn"> }>,
  what: string,
  write: () => Promise<unknown>,
): Promise<void> {
  try {
    await write();
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23503") {
      input.logger.warn(`sec_edgar ${what} write skipped after concurrent issuer change`, { cik: input.cik, accession: input.accessionNumber });
      return;
    }
    throw error;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
