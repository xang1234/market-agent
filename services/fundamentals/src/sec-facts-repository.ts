import { isDeepStrictEqual } from "node:util";
import {
  createMetricRegistry,
  mapStatement,
  mapStatementLine,
  resolveMetric,
  type MappedStatement,
  type MetricDefinition,
  type MetricRegistry,
} from "./metric-mapper.ts";
import {
  buildSecSource,
  fetchCompanyFacts,
  extractStatementWithTokens,
  reportsNoncontrollingInterest,
  SecEdgarFetchError,
  SEC_COVER_COUNT_CONCEPT,
  SEC_INCOME_METRIC_KEYS,
  SEC_METRIC_KEYS_BY_FAMILY,
  SEC_PRETAX_TOTAL_CONCEPTS,
  US_GAAP_TO_METRIC_KEY,
  secCoverCountValues,
  secFiscalYearWindow,
  secTokenLocator,
  secTokenProofHash,
  refutedCashFlowValues,
  selectSecConceptValue,
  sourceIdForAccession,
  type ExtractStatementInput,
  type SecCompanyFacts,
  type SecCompanyFactsFetch,
  type SecConcept,
  type SecConceptValue,
  type SecEdgarFetcher,
  type SecDerivation,
  type SecFetchEvidence,
  type SecSource,
  type SecPartsSum,
  type SecShareScale,
  type SecSourceToken,
  type SecValueLocation,
} from "./sec-edgar.ts";
import { DERIVATION_PROOF_VERSION, type ConceptScopeV1, type DerivationProofV1, type NoncontrollingInterestInferenceV1, type PeriodDifferenceProofV1, type PretaxFromPartsInferenceV1, type ShareCountScaleInferenceV1 } from "../../financial-core/src/contracts.ts";
import { resolveMetricDefinition, type MetricValueKind } from "../../financial-core/src/definitions.ts";
import { derivationValue } from "../../financial-core/src/derivation.ts";
import { canonicalDecimalString, parseFinancialDecimal } from "../../financial-core/src/exact-decimal.ts";
import type { ShareBasis } from "../../financial-core/src/evidence-vocabulary.ts";
import { explainedBySplits, filingRounding, sameRoundedFigure, splitHistoryCovers, splitsRestate, sumWithinRounding, type RoundedFigure } from "../../financial-core/src/split-adjustment.ts";
import { loadSubjectSplitHistory, type SubjectSplitHistory } from "../../market/src/split-history.ts";
import {
  checkTokenAgainstStoredValue,
  recordFactFinancialContexts,
  recordFactPrecisionAttestation,
  recordFactPrecisionAttestations,
} from "../../evidence/src/financial-attestations.ts";
import { recordFactFinancialContext } from "../../evidence/src/financial-context.ts";
import { withPinnedTransaction, type TransactionalQueryExecutor } from "./pinned-transaction.ts";
import { recordSecFetchPublication, secAccessionVersionHash } from "./sec-publication-proof.ts";
import { secDerivedLine, secPartsSumLine } from "./sec-derivation-proof.ts";
import { recordSecFilingAcceptances, type SecFilingRef } from "./sec-acceptance.ts";
import { readSecBalanceFace, recordSecBalanceAbsences, recordSecBalanceFaceRead, resolveSecLaterBalanceLines, secComparativeBalanceSheet, secFaceRetryDueSql, storeSecBalanceFaceRead, type SecBalanceFaceRead, type SecBalanceSheetFiling } from "./sec-balance-absence.ts";
import { factActiveSql, factKnownAtSql } from "../../evidence/src/fact-activity.ts";
import { FundamentalsDataUnavailableError } from "./availability.ts";
import { FROZEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { issuerHoldsCik } from "../../shared/src/identifiers.ts";
import { isNonEmpty, type Outcome } from "../../shared/src/outcome.ts";
import {
  FISCAL_PERIODS,
  normalizedStatement,
  type CoverageLevel,
  type FiscalPeriod,
  type StatementFamily,
  type NormalizedStatement,
  type StatementLine,
  type PeriodKind,
} from "./statement.ts";
import type {
  StatementLookup,
  StatementRepository,
} from "./statement-repository.ts";
import {
  buildKeyStats,
  type KeyStatsEnvelope,
} from "./key-stats.ts";
import type { StatsRepository } from "./stats-repository.ts";
import type { UUID } from "./subject-ref.ts";

export type FundamentalsQueryExecutor = {
  query<R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: R[] }>;
};

export type FundamentalsTransactionalQueryExecutor = TransactionalQueryExecutor<FundamentalsQueryExecutor>;

export type SecBackedStatementRepositoryOptions = {
  fetcher?: SecEdgarFetcher | null;
  sourceId: UUID;
  // Snapshot cutoff: read only facts known by then (fact-activity.ts). Omit ⇒ now.
  cutoff?: string;
  clock?: () => Date;
  logger?: Pick<Console, "warn">;
};

export function createSecBackedStatementRepository(
  db: FundamentalsTransactionalQueryExecutor,
  options: SecBackedStatementRepositoryOptions,
): StatementRepository {
  const clock = options.clock ?? (() => new Date());
  const logger = options.logger ?? console;

  return {
    async find(lookup: StatementLookup): Promise<NormalizedStatement | null> {
      const existing = await loadStatementFromFacts(db, lookup, options.cutoff);
      if (existing) return existing.normalized;
      // A cutoff-scoped lookup never fetches live: whatever SEC returns now was
      // not known at the cutoff.
      if (options.cutoff !== undefined) return null;

      if (lookup.family !== "income" || lookup.basis !== "as_reported") {
        return null;
      }
      if (!options.fetcher) {
        return null;
      }
      return hydrateSecIssuer(db, {
        issuerId: lookup.issuer_id,
        fiscal_year: lookup.fiscal_year,
        fiscal_period: lookup.fiscal_period,
        fetcher: options.fetcher,
        sourceId: options.sourceId,
        clock,
        logger,
      });
    },
  };
}

// Null for a frozen golden issuer, whose illustrative figures live SEC data
// must not repair; null when the issuer has no usable CIK or SEC has no such
// statement (a 404, or no us-gaap values for it). A failure of SEC's download
// or data throws FundamentalsDataUnavailableError; a failure storing it throws
// as it is.
export async function hydrateSecIssuer(
  db: FundamentalsTransactionalQueryExecutor,
  input: {
    issuerId: UUID;
    fiscal_year: number;
    fiscal_period: FiscalPeriod;
    fetcher: SecEdgarFetcher;
    sourceId: UUID;
    clock?: () => Date;
    logger?: Pick<Console, "warn">;
  },
): Promise<NormalizedStatement | null> {
  const outcome = await hydrateSecPeriods(db, input, () => [{ fiscal_year: input.fiscal_year, fiscal_period: input.fiscal_period }]);
  switch (outcome.status) {
    case "stored":
      return outcome.rows[0];
    case "empty":
      return null;
    case "failed":
      throw outcome.cause;
  }
}

// Stores the issuer's annual statements for the latest fiscal years its
// planned reads need (from the latest year with a 10-K revenue value) and its
// latest `quarters` fiscal quarters from one companyfacts download, unless
// every read is already stored with its proofs. `reads` is how many of the
// latest fiscal years each metric is read for; a quarter is a 10-Q's
// statements and cover count, or a fourth quarter derived from the 10-K. A
// period SEC has no statement for is skipped. Resolves stored with what is on
// file for the reads, proven before or stored now; empty for a frozen golden
// issuer, one with no usable CIK, or one SEC has no statement for; failed with
// SEC's failure once the periods that extract are stored. A failure storing
// them throws as it is.
export async function hydrateSecIssuerLatestYears(
  db: FundamentalsTransactionalQueryExecutor,
  input: {
    issuerId: UUID;
    reads: ReadonlyMap<string, number>;
    quarters?: number;
    fetcher: SecEdgarFetcher;
    sourceId: UUID;
    clock?: () => Date;
    logger?: Pick<Console, "warn">;
  },
): Promise<Outcome<Readonly<{ fiscal_year: number }>>> {
  if (FROZEN_ISSUER_IDS.has(input.issuerId)) return { status: "empty", reason: "frozen_issuer" };
  const quarters = input.quarters ?? 0;
  const proven = await storedProvenReads(db, input.issuerId, input.reads, quarters > 0, (input.clock ?? (() => new Date()))());
  if (isNonEmpty(proven)) return { status: "stored", rows: proven };
  const years = Math.max(0, ...input.reads.values());
  return hydrateSecPeriods(db, input, (facts) => {
    const latest = latestAnnualRevenueYear(facts);
    const annual = latest === null ? [] : Array.from({ length: years }, (_, offset) => ({ fiscal_year: latest - offset, fiscal_period: "FY" as const }));
    return [...annual, ...latestFiscalQuarters(facts, latest, quarters)];
  });
}

const QUARTERS = ["Q1", "Q2", "Q3", "Q4"] as const;

// The newest `count` fiscal quarters, newest first, counted back from the
// quarter of the 10-Q filed last (by its income values: JPM's 10-Qs tag no
// revenue concept we read), or from the latest 10-K's fourth quarter when that
// 10-K is the newer filing.
function latestFiscalQuarters(facts: SecCompanyFacts, latestAnnualYear: number | null, count: number): Array<{ fiscal_year: number; fiscal_period: FiscalPeriod }> {
  let tenQ: SecConceptValue | undefined;
  for (const [conceptName, metricKey] of Object.entries(US_GAAP_TO_METRIC_KEY)) {
    if (!SEC_INCOME_METRIC_KEYS.includes(metricKey)) continue;
    for (const values of Object.values(facts.facts["us-gaap"]?.[conceptName]?.units ?? {})) {
      for (const value of values) {
        if (value.form === "10-Q" && Number.isInteger(value.fy) && QUARTERS.some((quarter) => quarter === value.fp)
          && (!tenQ || value.filed > tenQ.filed || (value.filed === tenQ.filed && value.accn > tenQ.accn))) tenQ = value;
      }
    }
  }
  const ordinals = [
    ...(latestAnnualYear === null ? [] : [latestAnnualYear * 4 + 3]),
    ...(tenQ ? [tenQ.fy * 4 + QUARTERS.findIndex((quarter) => quarter === tenQ!.fp)] : []),
  ];
  if (ordinals.length === 0) return [];
  const newest = Math.max(...ordinals);
  return Array.from({ length: count }, (_, offset) => ({ fiscal_year: Math.floor((newest - offset) / 4), fiscal_period: QUARTERS[(newest - offset) % 4]! }));
}

// The proven facts on file for the planned reads when every one is stored as
// SEC facts the engine would accept, none otherwise: a precision proof with
// its token, a financial context, and a publication proof, for the latest
// fiscal year on file and the years before it each metric needs. A latest year
// that ended more than a filing cycle ago (15 months) does not count: a newer
// 10-K is due, so the issuer is fetched again. With quarters, neither does a
// latest proven quarter, of any metric, whose next filing is due: 45 days
// after the next quarter ends for a 10-Q, 90 for the 10-K after a third quarter.
// Nor does a newest 10-K whose balance sheet index an outage kept unread, once
// its retry is due (secFaceRetryDueSql, #886).
async function storedProvenReads(
  db: FundamentalsQueryExecutor,
  issuerId: UUID,
  reads: ReadonlyMap<string, number>,
  quarters: boolean,
  now: Date,
): Promise<ReadonlyArray<{ metric_key: string; fiscal_year: number; period_end: string }>> {
  const { rows: [retry] } = await db.query<{ due: boolean }>(`select ${secFaceRetryDueSql("$1::uuid", "$2::timestamptz")} as due`, [issuerId, now.toISOString()]);
  if (retry?.due) return [];
  const { rows: found } = await db.query<{ metric_key: string; fiscal_year: number; fiscal_period: FiscalPeriod; period_end: string }>(
    `select distinct m.metric_key, f.fiscal_year, f.fiscal_period::text as fiscal_period, f.period_end::text as period_end
       from facts f
       join metrics m on m.metric_id = f.metric_id
       join sources s on s.source_id = f.source_id
      where f.subject_kind = 'issuer'
        and f.subject_id = $1
        -- A year's flows are fiscal_y facts; its year-end balances are point facts.
        -- Any quarter dates the latest 10-Q: JPM's tag no revenue.
        and (m.metric_key = any($2::text[]) and f.period_kind in ('fiscal_y', 'point') and f.fiscal_period = 'FY'
             or $3 and f.period_kind = 'fiscal_q')
        and s.provider = 'sec_edgar'
        and ${factActiveSql("f")}
        and exists (select 1 from current_fact_precision_attestations a
                     where a.fact_id = f.fact_id and a.precision_class <> 'legacy_unverified'
                       and a.raw_token is not null and a.token_proof_hash is not null)
        and exists (select 1 from fact_financial_contexts c where c.fact_id = f.fact_id)
        and exists (select 1 from current_source_publication_attestations p
                     where p.source_id = f.source_id and p.source_version_hash = normalized_content_hash(s.content_hash))`,
    [issuerId, [...reads.keys()], quarters],
  );
  const rows = found.filter((row) => row.fiscal_period === "FY");
  const latest = rows.reduce<(typeof rows)[number] | null>((best, row) => (best === null || Number(row.fiscal_year) > Number(best.fiscal_year) ? row : best), null);
  if (latest === null || !(monthsAfter(latest.period_end, 15) > now)) return [];
  if (quarters) {
    // Tie-break same period_end deterministically (Q4 > Q3 > Q2 > Q1).
    const quarter = found.reduce<(typeof found)[number] | null>((best, row) =>
      row.fiscal_period !== "FY" && (best === null || row.period_end > best.period_end || (row.period_end === best.period_end && row.fiscal_period > best.fiscal_period))
        ? row
        : best, null);
    if (quarter === null) return [];
    const due = monthsAfter(quarter.period_end, 3);
    due.setUTCDate(due.getUTCDate() + (quarter.fiscal_period === "Q3" ? 90 : 45));
    if (!(due > now)) return [];
  }
  const proven = new Set(rows.map((row) => `${row.metric_key}:${Number(row.fiscal_year)}`));
  return [...reads].every(([metric, years]) =>
    Array.from({ length: years }, (_, offset) => proven.has(`${metric}:${Number(latest.fiscal_year) - offset}`)).every(Boolean))
    ? found
    : [];
}

function monthsAfter(date: string, months: number): Date {
  const [year, month, day] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year!, month! + months, 0)).getUTCDate();
  return new Date(Date.UTC(year!, month! - 1 + months, Math.min(day!, lastDay)));
}

async function hydrateSecPeriods(
  db: FundamentalsTransactionalQueryExecutor,
  input: { issuerId: UUID; fetcher: SecEdgarFetcher; sourceId: UUID; clock?: () => Date; logger?: Pick<Console, "warn"> },
  periodsOf: (facts: SecCompanyFacts) => ReadonlyArray<{ fiscal_year: number; fiscal_period: FiscalPeriod }>,
): Promise<Outcome<NormalizedStatement>> {
  if (FROZEN_ISSUER_IDS.has(input.issuerId)) return { status: "empty", reason: "frozen_issuer" };
  const logger = input.logger ?? console;
  const clock = input.clock ?? (() => new Date());
  const issuer = await loadIssuer(db, input.issuerId);
  const cik = Number(issuer?.cik);
  if (!Number.isInteger(cik) || cik <= 0) return { status: "empty", reason: "no_cik" };

  const metaLinksFetcher = memoizeMetaLinksFetcher(input.fetcher);
  // SEC's failures are held until what did extract is stored, so a bad
  // year never costs the years beside it.
  const filings: ExtractedFiling[] = [];
  let secFailure: { error: unknown; fiscal_year?: number; fiscal_period?: FiscalPeriod } | null = null;
  try {
    const fetched = await fetchCompanyFacts(input.fetcher, cik);
    for (const period of periodsOf(fetched.facts)) {
      try {
        filings.push(await extractFiling({ fetched, cik, issuerId: input.issuerId, ...period, fallbackSourceId: input.sourceId, income: "require", fetcher: metaLinksFetcher, logger }));
      } catch (error) {
        if (!isMissingCoverage(error instanceof Error ? error.message : String(error))) secFailure ??= { error, ...period };
      }
    }
  } catch (error) {
    secFailure = { error };
  }
  const faces = await readFaces(metaLinksFetcher, { issuerId: input.issuerId, cik, filings, all: false, clock, logger });
  const stored = await storeFilings(db, filings, clock, faces, (filing, error) => {
    secFailure ??= { error, fiscal_year: filing.target.fiscal_year, fiscal_period: filing.target.fiscal_period };
  });
  await recordSecFilingAcceptances(db, input.fetcher, { cik, filings: stored.flatMap((entry) => (entry.filing ? [entry.filing] : [])), logger });
  await readNewestBalanceSheet(db, metaLinksFetcher, { issuerId: input.issuerId, cik, stored, faces, clock, logger });
  if (secFailure !== null) {
    const { error, ...period } = secFailure;
    logger.warn("sec_edgar fundamentals ingestion failed", {
      issuer_id: input.issuerId,
      ...period,
      error: error instanceof Error ? error.message : String(error),
    });
    const unavailable = classifySecIngestionError(error);
    if (unavailable) return { status: "failed", cause: unavailable };
  }
  const statements = stored.flatMap((entry) => (entry.statement ? [entry.statement] : []));
  return isNonEmpty(statements) ? { status: "stored", rows: statements } : { status: "empty", reason: "missing_coverage" };
}

// For every SEC income period already on file for an issuer, from one
// companyfacts download: stores the cash flow and balance sheet, and repairs
// the income statement. Those periods are otherwise read from facts and never
// fetched again, so this is how they gain the families ingested since, and how
// facts the old period selector got wrong (a 10-K's oldest comparative, a
// framed prior-year quarter) are replaced. With annualHistoryYears (dev only,
// #610), it also stores the download's newest that many 10-K fiscal years,
// whether or not any income is on file for them. With readAllTenKFaces, each
// of its 10-Ks' balance sheets is read for lines that may hold debt, one index
// a 10-K, not the newest's alone (#887). Resolves stored with the
// periods the download holds statements for, now on file; empty for a frozen
// golden issuer, one with no usable CIK, one with nothing to backfill, or a
// download with nothing for its periods. A failure throws.
export async function backfillSecCompanionStatements(
  db: FundamentalsTransactionalQueryExecutor,
  input: {
    issuerId: UUID;
    fetcher: SecEdgarFetcher;
    sourceId: UUID;
    clock?: () => Date;
    logger?: Pick<Console, "warn">;
    annualHistoryYears?: number;
    readAllTenKFaces?: boolean;
  },
): Promise<Exclude<Outcome<Readonly<{ fiscal_year: number; fiscal_period: FiscalPeriod }>>, { status: "failed" }>> {
  if (FROZEN_ISSUER_IDS.has(input.issuerId)) return { status: "empty", reason: "frozen_issuer" };
  const issuer = await loadIssuer(db, input.issuerId);
  const cik = Number(issuer?.cik);
  if (!Number.isInteger(cik) || cik <= 0) return { status: "empty", reason: "no_cik" };
  const { rows } = await db.query<{ fiscal_year: number; fiscal_period: FiscalPeriod }>(
    `select distinct f.fiscal_year, f.fiscal_period::text as fiscal_period
       from facts f
       join metrics m on m.metric_id = f.metric_id
       join sources s on s.source_id = f.source_id
      where f.subject_kind = 'issuer'
        and f.subject_id = $1
        and f.method = 'reported'
        and f.period_kind in ('fiscal_q', 'fiscal_y')
        and s.provider = 'sec_edgar'
        and (${factActiveSql("f")} and m.metric_key = any($2::text[])
          -- A net income from ProfitLoss that 0076 invalidated may have been its period's only income fact (#342).
          or m.metric_key = 'net_income' and f.invalidated_at is not null
             and (f.quality_flags @> '[{"concept": "ProfitLoss"}]'
               or exists (select 1 from fact_precision_attestations p where p.fact_id = f.fact_id and p.source_locator like '%#ProfitLoss|%')))
      order by f.fiscal_year, f.fiscal_period`,
    [input.issuerId, SEC_INCOME_METRIC_KEYS],
  );
  const history = input.annualHistoryYears ?? 0;
  if (rows.length === 0 && history === 0) return { status: "empty", reason: "no_income_periods" };
  const fetched = await fetchCompanyFacts(input.fetcher, cik);
  const metaLinksFetcher = memoizeMetaLinksFetcher(input.fetcher);
  const periods = new Map(rows.map((row) => [`${row.fiscal_year}|${row.fiscal_period}`, row]));
  for (const fiscal_year of tenKFiscalYears(fetched.facts, history)) periods.set(`${fiscal_year}|FY`, { fiscal_year, fiscal_period: "FY" });
  const extracted: ExtractedFiling[] = [];
  for (const period of periods.values()) {
    extracted.push(await extractFiling({
      fetched,
      cik,
      issuerId: input.issuerId,
      fiscal_year: period.fiscal_year,
      fiscal_period: period.fiscal_period,
      fallbackSourceId: input.sourceId,
      income: "repair",
      fetcher: metaLinksFetcher,
      logger: input.logger ?? console,
    }));
  }
  const clock = input.clock ?? (() => new Date());
  const logger = input.logger ?? console;
  const faces = await readFaces(metaLinksFetcher, { issuerId: input.issuerId, cik, filings: extracted, all: input.readAllTenKFaces ?? false, clock, logger });
  const stored = await storeFilings(db, extracted, clock, faces);
  const filings = stored.flatMap((entry) => (entry.filing ? [entry.filing] : []));
  const onFile = stored.flatMap((entry) => (entry.stored ? [{ fiscal_year: entry.extracted.target.fiscal_year, fiscal_period: entry.extracted.target.fiscal_period }] : []));
  await recordSecFilingAcceptances(db, input.fetcher, { cik, filings, logger });
  // A turn reads proven periods from facts without downloading again, so this is how an issuer on file gains its proof (#876).
  await readNewestBalanceSheet(db, metaLinksFetcher, { issuerId: input.issuerId, cik, stored, faces, clock, logger });
  return isNonEmpty(onFile) ? { status: "stored", rows: onFile } : { status: "empty", reason: "missing_coverage" };
}

/** The newest `count` fiscal years an original 10-K in the download reports, by its fiscal-year label. */
function tenKFiscalYears(facts: SecCompanyFacts, count: number): number[] {
  const years = new Set<number>();
  for (const concept of Object.values(facts.facts["us-gaap"] ?? {})) {
    for (const values of Object.values(concept.units)) {
      for (const value of values) if (value.form === "10-K" && value.fp === "FY" && Number.isInteger(value.fy)) years.add(value.fy);
    }
  }
  return [...years].sort((left, right) => right - left).slice(0, count);
}

type Extracted = {
  statement: NormalizedStatement;
  tokens: ReadonlyMap<string, SecSourceToken>;
  derivations: ReadonlyMap<string, SecDerivation>;
  inferences: ReadonlyMap<string, NoncontrollingInterestInferenceV1>;
  sums: ReadonlyMap<string, SecPartsSum>;
};

type IngestInput = {
  fetched: SecCompanyFactsFetch;
  cik: number;
  issuerId: UUID;
  fiscal_year: number;
  fiscal_period: FiscalPeriod;
  fallbackSourceId: UUID;
  income: "require" | "repair";
  fetcher: SecEdgarFetcher;
  logger: Pick<Console, "warn">;
};

function memoizeMetaLinksFetcher(fetcher: SecEdgarFetcher): SecEdgarFetcher {
  const cache = new Map<string, ReturnType<SecEdgarFetcher>>();
  return (path) => {
    if (!path.endsWith("/MetaLinks.json")) return fetcher(path);
    const cached = cache.get(path);
    if (cached) return cached;
    const pending = fetcher(path);
    cache.set(path, pending);
    return pending;
  };
}

type ExtractedFiling = Readonly<{
  input: IngestInput;
  accessionNumber: string | null;
  source: SecSource | null;
  sourceId: UUID;
  target: Omit<ExtractStatementInput, "family">;
  income: Extracted | null;
  companions: ReadonlyArray<Extracted>;
  coverCount: CoverCount | null;
  laterBalance: ReadonlyArray<PointLine>;
}>;

/**
 * A filing's cover-page count of its common shares (#444): a point at the
 * count's own date S, labeled with the filing's fiscal year and period and
 * filed on D. It is certified only when the filing lists one count. With
 * several, each covers part of the registrant's shares, so the newest is
 * stored with its token as partial coverage and no context: binding gaps on
 * its scope, never on an older filing's count. A count without its lossless
 * token is not stored.
 */
type CoverCount = PointLine & Readonly<{ certified: boolean }>;

/** One fact at a date, from one filing's token: a cover count, or a later filing's balance line. */
type PointLine = Readonly<{ period: Omit<FactBatch, "lines">; line: StatementLine; token: SecSourceToken }>;

const SEC_COVER_COUNT_METRIC_KEY = "shares_outstanding";

function secCoverCount(input: IngestInput, accessionNumber: string, sourceId: UUID): CoverCount | null {
  const [value, ...others] = secCoverCountValues(input.fetched.facts, accessionNumber).sort((left, right) => right.end.localeCompare(left.end));
  const fiscalPeriod = FISCAL_PERIODS.find((period) => period === value?.fp);
  if (value?.val_token === undefined || fiscalPeriod === undefined || !Number.isInteger(value.fy)) return null;
  return {
    period: {
      subject: { kind: "issuer", id: input.issuerId },
      period_kind: "point",
      period_start: null,
      period_end: value.end,
      fiscal_year: value.fy,
      fiscal_period: fiscalPeriod,
      as_of: input.fetched.evidence.completed_at,
      // Midnight UTC, so the stored instant's date is the filing date wherever it is read.
      reported_at: `${value.filed}T00:00:00.000Z`,
      source_id: sourceId,
    },
    line: { metric_key: SEC_COVER_COUNT_METRIC_KEY, value_num: value.val, unit: "shares", scale: 1, coverage_level: others.length === 0 ? "full" : "partial" },
    token: { token: value.val_token, concept: SEC_COVER_COUNT_CONCEPT, unit: "shares", accn: value.accn, form: value.form, filed: value.filed, start: null, end: value.end },
    certified: others.length === 0,
  };
}

// Reads the filing's statements out of the download, without the database.
// Throws when a required income statement cannot be extracted.
async function extractFiling(input: IngestInput): Promise<ExtractedFiling> {
  const accessionNumber = statementAccession(input.fetched.facts, input.fiscal_year, input.fiscal_period);
  const source = accessionNumber ? secFilingSource(input.cik, accessionNumber, input.fetched.evidence.completed_at) : null;
  const sourceId = source?.source_id ?? input.fallbackSourceId;
  const target = {
    subject: { kind: "issuer", id: input.issuerId },
    facts: input.fetched.facts,
    fiscal_year: input.fiscal_year,
    fiscal_period: input.fiscal_period,
    accession_number: accessionNumber ?? undefined,
    source_id: sourceId,
    as_of: input.fetched.evidence.completed_at,
  } as const;
  const income: Extracted | null = input.income === "require"
    ? extracted(extractStatementWithTokens({ ...target, family: "income" }))
    : statementsOf(target, ["income"], input.logger)[0] ?? null;
  const companions = statementsOf(target, COMPANION_FAMILIES, input.logger);
  return {
    input,
    accessionNumber,
    source,
    sourceId,
    target,
    income,
    companions,
    coverCount: accessionNumber ? secCoverCount(input, accessionNumber, sourceId) : null,
    laterBalance: input.fiscal_period === "FY" ? await laterBalanceLines(input, companions) : [],
  };
}

// The balance lines later filings first state for the 10-K's own balance date
// that its balance statement lacks (#807), each on its filing's source and
// dated by its filing, never by the 10-K's.
async function laterBalanceLines(input: IngestInput, companions: ReadonlyArray<Extracted>): Promise<PointLine[]> {
  const balance = companions.find((entry) => entry.statement.family === "balance");
  const tenK = balance && [...balance.tokens.values()][0];
  if (!balance || !tenK) return [];
  if (balance.statement.lines.some((line) => line.currency !== undefined && line.currency !== "USD")) return [];
  const recovered = await resolveSecLaterBalanceLines(input.fetched.facts, input.fetcher, {
    cik: input.cik,
    date: balance.statement.period_end,
    fiscalYear: balance.statement.fiscal_year,
    accessionNumber: tenK.accn,
    filed: tenK.filed,
    lines: new Set(balance.statement.lines.map((line) => line.metric_key)),
    tokens: new Map([...balance.tokens].map(([metricKey, sourceToken]) => [metricKey, sourceToken.token] as const)),
    logger: input.logger,
  });
  return recovered.map(({ metric_key, token }) => ({
    period: {
      subject: { kind: "issuer", id: input.issuerId },
      period_kind: "point",
      period_start: null,
      period_end: token.end,
      fiscal_year: balance.statement.fiscal_year,
      fiscal_period: "FY",
      as_of: input.fetched.evidence.completed_at,
      // Midnight UTC, so the stored instant's date is the filing date wherever it is read.
      reported_at: `${token.filed}T00:00:00.000Z`,
      source_id: sourceIdForAccession(token.accn),
    },
    line: { metric_key, value_num: Number(token.token), unit: "currency", currency: "USD", scale: 1, coverage_level: "full" },
    token,
  }));
}

type StoredFiling = { statement: NormalizedStatement | null; filing: SecFilingRef | null; stored: boolean; extracted: ExtractedFiling };

/** What one download's filings share, worked out once for all of them. */
type DownloadState = {
  registry: MetricRegistry;
  /** The download's newest filing date (newestFiledDate). */
  newestFiled: string;
  /** Whether a committed filing has retired the inferences this download refutes. */
  inferencesChecked: boolean;
};

/** A 10-K's face reads, stored in the transaction that stores its facts (storeFiling, #886). */
type FaceReads = ReadonlyArray<Readonly<{ tenK: SecBalanceSheetFiling; read: SecBalanceFaceRead }>>;

/** A 10-K's balance sheet at its own balance date, then at each earlier one its balance sheet presents (#890). */
type TenKBalanceSheets = Readonly<{ filing: ExtractedFiling; sheets: readonly [SecBalanceSheetFiling, ...SecBalanceSheetFiling[]] }>;

// Each 10-K among a download's filings, newest first, with its balance sheets,
// or null for one whose balance statement did not extract. A comparative
// column reads against what the download stores for that date
// (secComparativeBalanceSheet): the earlier 10-K's statement and the lines
// later filings recovered for it (#807), as GEHC's FY2023 current debt, first
// stated in its Q1 2024 10-Q. A read is seen from when it is observed, so one
// recovered after the reading 10-K was filed still reads against it.
function tenKBalanceSheets(filings: ReadonlyArray<ExtractedFiling>, issuerId: UUID, cik: number, logger: Pick<Console, "warn">): Array<TenKBalanceSheets | null> {
  const tenKs = filings
    .filter((filing) => filing.target.fiscal_period === "FY")
    .sort((left, right) => right.target.fiscal_year - left.target.fiscal_year)
    .map((filing) => {
      const balance = filing.companions.find((entry) => entry.statement.family === "balance");
      const filed = balance && [...balance.tokens.values()][0]?.filed;
      if (!filing.accessionNumber || !balance || !filed) return null;
      const tenK: SecBalanceSheetFiling = {
        issuerId,
        cik,
        accessionNumber: filing.accessionNumber,
        sourceId: filing.sourceId,
        balanceDate: balance.statement.period_end,
        filed,
        lines: new Set(balance.statement.lines.map((line) => line.metric_key)),
        facts: filing.input.fetched.facts,
        logger,
      };
      const stored = new Map([
        ...balance.statement.lines.map((line) => [line.metric_key, line.value_num] as const),
        ...filing.laterBalance.map((entry) => [entry.line.metric_key, entry.line.value_num] as const),
      ]);
      return { filing, tenK, stored };
    });
  return tenKs.map((entry) => entry && {
    filing: entry.filing,
    sheets: [entry.tenK, ...tenKs.flatMap((earlier) =>
      (earlier && secComparativeBalanceSheet(entry.tenK, earlier.tenK.balanceDate, earlier.stored)) ?? [])],
  });
}

// The newest 10-K's balance sheets, or with `all` every 10-K's, read before
// anything is stored, so no request runs inside a transaction and no 10-K's
// facts commit without its reads. A 10-K's sheets share its one index.
async function readFaces(
  fetcher: SecEdgarFetcher,
  input: { issuerId: UUID; cik: number; filings: ReadonlyArray<ExtractedFiling>; all: boolean; clock: () => Date; logger: Pick<Console, "warn"> },
): Promise<ReadonlyMap<ExtractedFiling, FaceReads>> {
  const tenKs = tenKBalanceSheets(input.filings, input.issuerId, input.cik, input.logger);
  const faces = new Map<ExtractedFiling, FaceReads>();
  for (const entry of input.all ? tenKs : tenKs.slice(0, 1)) {
    if (entry === null) continue;
    const { filing, sheets } = entry;
    const attemptedAt = input.clock().toISOString();
    const reads = [];
    for (const tenK of sheets) reads.push({ tenK, read: await readSecBalanceFace(fetcher, { ...tenK, attemptedAt }) });
    faces.set(filing, reads);
  }
  return faces;
}

// The newest stored 10-K's balance sheet: the lines it proves absent, and, when
// its faces were not read before the store, its faces (#886). The memoized
// fetcher shares one index among the recovery, the faces and the proof.
// ponytail: a turn reads only the newest 10-K's index, which covers the year
// net cash and EV read and the year before it; an older year's dropped line
// stays unproven, and its face unread, until a backfill reads its 10-K. Reading
// each stored 10-K would cost a turn's cold fetch ten indexes per company.
async function readNewestBalanceSheet(
  db: FundamentalsQueryExecutor,
  fetcher: SecEdgarFetcher,
  input: { issuerId: UUID; cik: number; stored: ReadonlyArray<StoredFiling>; faces: ReadonlyMap<ExtractedFiling, FaceReads>; clock: () => Date; logger: Pick<Console, "warn"> },
): Promise<void> {
  const [newest] = tenKBalanceSheets(input.stored.flatMap((entry) => (entry.stored ? [entry.extracted] : [])), input.issuerId, input.cik, input.logger);
  if (!newest) return;
  await recordSecBalanceAbsences(db, fetcher, { ...newest.sheets[0], recoveredLines: new Set(newest.filing.laterBalance.map((entry) => entry.line.metric_key)) });
  if (input.faces.has(newest.filing)) return;
  const attemptedAt = input.clock().toISOString();
  for (const tenK of newest.sheets) await recordSecBalanceFaceRead(db, fetcher, { ...tenK, attemptedAt });
}

// Stores one download's filings (all of one issuer), each in its own
// transaction. The last one also retires the golden facts they replace and
// walks the issuer's restatements (issuerWideRecords), once for them all: the
// walk reads every filing on file. When the last stores nothing, a transaction
// of its own does it. `unavailable` takes SEC's failure of one filing's data,
// which costs only that filing; without it, that failure throws.
async function storeFilings(
  db: FundamentalsTransactionalQueryExecutor,
  filings: ReadonlyArray<ExtractedFiling>,
  clock: () => Date,
  faces: ReadonlyMap<ExtractedFiling, FaceReads>,
  unavailable?: (filing: ExtractedFiling, error: FundamentalsDataUnavailableError) => void,
): Promise<StoredFiling[]> {
  const [first] = filings;
  if (!first) return [];
  const { input } = first;
  const download: DownloadState = {
    registry: await loadMetricRegistry(db, filings.flatMap(filingMetricKeys)),
    newestFiled: newestFiledDate(input.fetched),
    inferencesChecked: false,
  };
  const stored: StoredFiling[] = [];
  let walked = false;
  let caught: unknown;
  let failed = false;
  try {
    for (const [index, filing] of filings.entries()) {
      try {
        const outcome = await storeFiling(db, filing, download, clock, index === filings.length - 1, faces.get(filing) ?? []);
        walked = outcome.walked;
        stored.push({ statement: outcome.statement, filing: outcome.filing, stored: outcome.stored, extracted: filing });
      } catch (error) {
        if (!unavailable || !(error instanceof FundamentalsDataUnavailableError)) throw error;
        unavailable(filing, error);
      }
    }
  } catch (error) {
    caught = error;
    failed = true;
  }
  if (!walked && stored.some((entry) => entry.stored)) {
    try {
      await withPinnedTransaction(db, async (client) => {
        await lockIssuer(client, input.issuerId);
        if (await issuerHoldsCik(client, input.issuerId, input.cik)) await issuerWideRecords(client, input, clock);
      });
    } catch (fallbackError) {
      if (!failed) throw fallbackError;
    }
  }
  if (failed) throw caught;
  return stored;
}

// Retires the golden facts SEC facts replace, and records the restatements
// the download shows of every original on file.
async function issuerWideRecords(db: FundamentalsQueryExecutor, input: IngestInput, clock: () => Date): Promise<void> {
  await retireGoldenFacts(db, input.issuerId);
  await recordSecRestatements(db, {
    facts: input.fetched.facts,
    cik: input.cik,
    issuerId: input.issuerId,
    evidence: input.fetched.evidence,
    clock,
  });
}

function filingMetricKeys({ income, companions, coverCount, laterBalance }: ExtractedFiling): string[] {
  return [
    ...[...(income ? [income] : []), ...companions].flatMap((entry) => entry.statement.lines.map((line) => line.metric_key)),
    ...(coverCount ? [coverCount.line.metric_key] : []),
    ...laterBalance.map((entry) => entry.line.metric_key),
  ];
}

// Each ingest of an issuer checks its inferences against what it reads, so
// two at once could each re-store a figure the other refutes (#342).
async function lockIssuer(db: FundamentalsQueryExecutor, issuerId: UUID): Promise<void> {
  await db.query("select pg_advisory_xact_lock(hashtextextended($1::text, 0))", [issuerId]);
}

// Stores one filing's statements for a fiscal period from a companyfacts
// download, in one transaction: the income statement, and the same filing's
// cash flow and balance sheet beside it. Income is "require" (a lookup: it must
// extract) or "repair" (a backfill: stored income facts that differ from the
// filing are replaced; a period it cannot extract is left as it is). Returns
// the income statement, or null without it, the accession filing it stored
// facts on, and whether its statements are on file (stored now, or already
// stored as filed). Every period of one download is dated
// by that download's completion, never by when it was processed.
async function storeFiling(
  db: FundamentalsTransactionalQueryExecutor,
  { input, accessionNumber, source, sourceId, target, income, companions, coverCount, laterBalance }: ExtractedFiling,
  download: DownloadState,
  clock: () => Date,
  // Whether this filing's transaction runs issuerWideRecords for the download.
  walk: boolean,
  // The filing's face reads, when it is a 10-K whose faces were read (readFaces).
  faces: FaceReads,
): Promise<Omit<StoredFiling, "extracted"> & { walked: boolean }> {
  const asOf = input.fetched.evidence.completed_at;
  const { registry } = download;
  const mapped = [
    ...(income ? [{ ...income, mapped: mapSecStatement(registry, income.statement) }] : []),
    ...mapCompanions(registry, companions, target, input.logger),
  ];
  const cover = coverCount && mapPointLine(registry, coverCount, target, input.logger);
  const later = laterBalance.flatMap((entry) => mapPointLine(registry, entry, target, input.logger) ?? []);
  if (mapped.length === 0 && !cover) {
    if (source) await upsertSecFilingSource(db, source);
    return { statement: income?.statement ?? null, filing: null, stored: false, walked: false };
  }
  const stored = await withPinnedTransaction(db, async (client) => {
    await lockIssuer(client, input.issuerId);
    if (!(await issuerHoldsCik(client, input.issuerId, input.cik))) return false;
    if (source) await upsertSecFilingSource(client, source);
    // With the 10-K's facts, so a cutoff that reads them reads what its balance sheet presents (#886).
    for (const { tenK, read } of faces) await storeSecBalanceFaceRead(client, tenK, read);
    // A download older than one already stored may lack the noncontrolling
    // interest the newer one reported, so it leaves every figure it would
    // infer as it is: none stored, none retired.
    const newest = await isNewestDownload(client, input.issuerId, download.newestFiled);
    if (!newest && (income?.inferences.size ?? 0) > 0) {
      input.logger?.warn(`sec: a download older than one stored for issuer ${input.issuerId} infers no net income`);
    }
    // The repair retires stored income and cash flow facts the filing
    // contradicts, then stores the filing's in their place (the active identity
    // is unique). A cash flow line can change concept too (#932: MCD's D&A).
    const stale = new Map<string, string[]>();
    if (input.income === "repair") {
      for (const entry of mapped) {
        if (entry.statement !== income?.statement && entry.statement.family !== "cashflow") continue;
        for (const [metricKey, ids] of await staleStatementFacts(client, input.issuerId, input.cik, entry, input.fetched.facts)) stale.set(metricKey, ids);
      }
    }
    if (!newest) for (const metricKey of income?.inferences.keys() ?? []) stale.delete(metricKey);
    if (stale.size > 0) await invalidateWithDependents(client, input.issuerId, [...stale.values()].flat());
    // Before any fact is stored, so none conflicts with a refuted inference
    // still active. The download's own inferences are never refuted by it, so
    // once one filing has committed this, the rest need not.
    if (!download.inferencesChecked) {
      await retireRefutedInferences(client, input.issuerId, input.fetched.facts);
      await retireRefutedPartsSums(client, input.issuerId, input.fetched.facts);
    }
    for (const entry of mapped) {
      const statement = newest ? entry.mapped : { ...entry.mapped, lines: entry.mapped.lines.filter((line) => !entry.inferences.has(line.metric_key)) };
      const inserted = await persistStatementFacts(client, statement, clock, {
        cik: input.cik,
        tokens: entry.tokens,
        derivations: entry.derivations,
        inferences: entry.inferences,
        sums: entry.sums,
        retrievedAt: asOf,
        logger: input.logger,
      });
      for (const [metricKey, oldIds] of stale) {
        const newId = inserted.get(metricKey);
        if (newId) {
          await client.query(`update facts set superseded_by = $2, updated_at = now() where fact_id = any($1::uuid[])`, [oldIds, newId]);
        }
      }
    }
    if (cover) {
      await persistStatementFacts(client, cover.facts, clock, {
        cik: input.cik,
        tokens: new Map([[SEC_COVER_COUNT_METRIC_KEY, cover.token]]),
        retrievedAt: asOf,
        certify: cover.certified,
        logger: input.logger,
      });
    }
    // Before the restatement walk, so a later filing's line is walked as an original.
    for (const entry of later) {
      const laterSourceId = await upsertSecFilingSource(client, secFilingSource(input.cik, entry.token.accn, asOf));
      await persistStatementFacts(client, entry.facts, clock, {
        cik: input.cik,
        tokens: new Map([[entry.line.metric_key, entry.token]]),
        retrievedAt: asOf,
        yearEnd: true,
        logger: input.logger,
      });
      await recordSecFetchPublication(client, { sourceId: laterSourceId, accessionNumber: entry.token.accn, evidence: input.fetched.evidence });
    }
    if (walk) await issuerWideRecords(client, input, clock);
    if (accessionNumber) {
      await recordSecFetchPublication(client, { sourceId, accessionNumber, evidence: input.fetched.evidence });
    }
    return true;
  });
  if (!stored) {
    input.logger.warn(`sec: issuer ${input.issuerId} no longer holds CIK ${input.cik}; its download is not stored`);
    return { statement: null, filing: null, stored: false, walked: false };
  }
  download.inferencesChecked = true;
  return { statement: income?.statement ?? null, filing: accessionNumber ? { sourceId, accessionNumber } : null, stored: true, walked: walk };
}

// A metric our registry lacks is ours and throws as it is. A line SEC tagged
// with a unit its metric cannot take is SEC's data, so that failure is
// classified like an extraction failure.
function mapSecStatement(registry: MetricRegistry, statement: NormalizedStatement): MappedStatement {
  for (const line of statement.lines) resolveMetric(registry, line.metric_key);
  try {
    return mapStatement(registry, statement);
  } catch (error) {
    throw new FundamentalsDataUnavailableError("provider_error", error instanceof Error ? error.message : String(error), false);
  }
}

// The stored, active SEC facts for a statement's period that the filing
// contradicts, their ids by metric_key: a metric the statement has, with another value,
// dates or inference basis; or one of its family the statement lacks, dated for
// another period (the old selector's comparative, with nothing to replace it),
// inferred, read from a D&A value its own filing refutes (#932), or an unproven
// net income that is the download's ProfitLoss for its period (#342: ingestion
// once stored ProfitLoss as net income, with no proof, and no longer yields it
// where the filer reports a noncontrolling interest). A value is compared with
// its token as a precision proof compares them, since one stored from a JS
// number may round it.
async function staleStatementFacts(
  db: FundamentalsQueryExecutor,
  issuerId: UUID,
  cik: number,
  { statement, tokens, derivations, inferences }: Extracted,
  facts: SecCompanyFacts,
): Promise<Map<string, string[]>> {
  const { rows } = await db.query<{
    fact_id: string;
    metric_key: string;
    stored_value: string | null;
    stored_scale: string;
    period_start: string | null;
    period_end: string;
    inference: NoncontrollingInterestInferenceV1 | null;
    proven: boolean;
  }>(
    // Dates as text: pg reads a date column as a local-time Date, which can
    // shift a day when written back as ISO.
    `select f.fact_id::text as fact_id, m.metric_key, f.value_num::text as stored_value, f.scale::text as stored_scale,
            f.period_start::text as period_start, f.period_end::text as period_end, ${INFERENCE_SQL} as inference,
            exists (select 1 from current_fact_precision_attestations a
                     where a.fact_id = f.fact_id and a.precision_class <> 'legacy_unverified') as proven
       from facts f
       join metrics m on m.metric_id = f.metric_id
       join sources s on s.source_id = f.source_id
      where f.subject_kind = 'issuer'
        and f.subject_id = $1
        and f.period_kind = $2
        and f.fiscal_year = $3
        and f.fiscal_period = $4
        and f.method = 'reported'
        and s.provider = 'sec_edgar'
        and ${factActiveSql("f")}
        and m.metric_key = any($5::text[])`,
    [issuerId, statement.period_kind, statement.fiscal_year, statement.fiscal_period, SEC_METRIC_KEYS_BY_FAMILY[statement.family]],
  );
  const profitLoss = Object.values(facts.facts["us-gaap"]?.ProfitLoss?.units ?? {}).flatMap((values) => (Array.isArray(values) ? values : []));
  const isProfitLoss = (row: (typeof rows)[number]) => profitLoss.some((value) =>
    (value.start ?? null) === row.period_start && value.end === row.period_end
    && checkTokenAgainstStoredValue(value.val_token ?? String(value.val), row.stored_value).status === "match");
  const refuted = statement.family === "cashflow"
    ? refutedCashFlowValues(facts, {
        fiscal_year: statement.fiscal_year,
        fiscal_period: statement.fiscal_period,
        accession_number: statementAccession(facts, statement.fiscal_year, statement.fiscal_period) ?? undefined,
      })
    : [];
  const isRefuted = (row: (typeof rows)[number]) => row.metric_key === "depreciation_and_amortization" && refuted.some((value) =>
    (value.start ?? null) === row.period_start && value.end === row.period_end
    && checkTokenAgainstStoredValue(value.val_token ?? String(value.val), row.stored_value).status === "match");
  // A metric can have rows from several filings: every contradicted one goes.
  const stale = new Map<string, string[]>();
  for (const row of rows) {
    const line = statement.lines.find((candidate) => candidate.metric_key === row.metric_key);
    const otherDates = row.period_start !== statement.period_start || row.period_end !== statement.period_end;
    const derivation = derivations.get(row.metric_key);
    const exact = tokens.get(row.metric_key)?.token ?? (derivation && secDerivedLine(cik, statement, row.metric_key, derivation)?.sum);
    // A count read at another scale (#932) is another figure.
    const otherValue = (line !== undefined && Number(row.stored_scale) !== line.scale) || (exact
      ? checkTokenAgainstStoredValue(exact, row.stored_value).status !== "match"
      : (row.stored_value === null ? null : Number(row.stored_value)) !== line?.value_num);
    const otherBasis = !isDeepStrictEqual(claimOf(row.inference), claimOf(inferences.get(row.metric_key)));
    const unreproduced = line === undefined && (row.inference !== null || isRefuted(row) || (row.metric_key === "net_income" && !row.proven && isProfitLoss(row)));
    const contradicted = otherDates || (line !== undefined && (otherValue || otherBasis)) || unreproduced;
    if (contradicted) stale.set(row.metric_key, [...(stale.get(row.metric_key) ?? []), row.fact_id]);
  }
  return stale;
}

// An inference's claim, without the concept list it was checked against: a
// longer list in a later release does not make the stored figure another one.
function claimOf(inference: NoncontrollingInterestInferenceV1 | null | undefined) {
  return inference ? { kind: inference.kind, concept: inference.concept } : null;
}

function extracted(result: ReturnType<typeof extractStatementWithTokens>): Extracted {
  return { statement: normalizedStatement(result.statement), tokens: result.tokens, derivations: result.derivations, inferences: result.inferences, sums: result.sums };
}

// The statements of these families for the filing being ingested. A filer that
// tags none of a family's concepts has no such statement; any other failure
// (concepts disagreeing on the period, a second currency) is logged and costs
// only that family, never the statement a lookup asked for.
function statementsOf(
  target: Omit<ExtractStatementInput, "family">,
  families: ReadonlyArray<StatementFamily>,
  logger: Pick<Console, "warn">,
): Extracted[] {
  return families.flatMap((family) => {
    try {
      return [extracted(extractStatementWithTokens({ ...target, family }))];
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!isMissingCoverage(message)) {
        logger.warn("sec_edgar statement extraction failed", {
          issuer_id: target.subject.id,
          family,
          fiscal_year: target.fiscal_year,
          fiscal_period: target.fiscal_period,
          error: message,
        });
      }
      return [];
    }
  });
}

const COMPANION_FAMILIES = ["cashflow", "balance"] as const;

// A companion whose metrics the registry lacks is logged and left out, like
// a failed extraction, so it cannot cost the income statement either.
function mapCompanions(
  registry: MetricRegistry,
  companions: ReadonlyArray<Extracted>,
  target: Omit<ExtractStatementInput, "family">,
  logger: Pick<Console, "warn">,
): Array<Extracted & { mapped: MappedStatement }> {
  return companions.flatMap((entry) => {
    try {
      return [{ ...entry, mapped: mapStatement(registry, entry.statement) }];
    } catch (error) {
      logger.warn("sec_edgar statement mapping failed", {
        issuer_id: target.subject.id,
        family: entry.statement.family,
        fiscal_year: target.fiscal_year,
        fiscal_period: target.fiscal_period,
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  });
}

// Like a companion, a cover count or later balance line whose metric the
// registry lacks is logged and left out, so it cannot cost the statements.
function mapPointLine<T extends PointLine>(
  registry: MetricRegistry,
  entry: T,
  target: Omit<ExtractStatementInput, "family">,
  logger: Pick<Console, "warn">,
): (T & { facts: FactBatch }) | null {
  try {
    return { ...entry, facts: { ...entry.period, lines: [mapStatementLine(registry, entry.line)] } };
  } catch (error) {
    logger.warn("sec_edgar point line mapping failed", {
      issuer_id: target.subject.id,
      metric_key: entry.line.metric_key,
      accession_number: entry.token.accn,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

function isMissingCoverage(message: string): boolean {
  return message.includes("no us-gaap values") ||
    message.includes('has no "us-gaap" taxonomy') ||
    message.includes("no monetary lines extracted");
}

// The accession's source row, built from SEC's data: a malformed accession
// throws here, before anything is stored.
function secFilingSource(cik: number, accessionNumber: string, retrievedAt: string): SecSource {
  return buildSecSource({
    source_id: sourceIdForAccession(accessionNumber),
    cik,
    accession_number: accessionNumber,
    retrieved_at: retrievedAt,
    content_hash: secAccessionVersionHash(accessionNumber),
  });
}

async function upsertSecFilingSource(db: FundamentalsQueryExecutor, source: SecSource): Promise<UUID> {
  // The accession is the source version: a re-ingest refreshes retrieved_at
  // but never rewrites the hash that publication proofs are bound to.
  const result = await db.query<{ source_id: string }>(
    `insert into sources
       (source_id, provider, kind, canonical_url, trust_tier, license_class, retrieved_at, content_hash)
     values ($1::uuid, $2, $3, $4, $5, $6, $7::timestamptz, $8)
     on conflict (source_id)
     do update set canonical_url = excluded.canonical_url,
                   retrieved_at = excluded.retrieved_at
             where sources.content_hash is not distinct from excluded.content_hash
     returning source_id::text as source_id`,
    [
      source.source_id,
      source.provider,
      source.kind,
      source.canonical_url,
      source.trust_tier,
      source.license_class,
      source.retrieved_at,
      source.content_hash,
    ],
  );
  const stored = result.rows[0]?.source_id;
  if (stored === undefined) {
    throw new Error(`sec_edgar source ${source.source_id} (${source.canonical_url}) has another content_hash; a source version never changes`);
  }
  return stored as UUID;
}

function statementAccession(
  facts: SecCompanyFacts,
  fiscalYear: number,
  fiscalPeriod: FiscalPeriod,
): string | null {
  const counts = new Map<string, number>();
  const usGaap = facts.facts["us-gaap"];
  if (!usGaap) return null;
  const fiscalWindow = secFiscalYearWindow(facts, fiscalYear);
  for (const [conceptName, metricKey] of Object.entries(US_GAAP_TO_METRIC_KEY)) {
    if (!SEC_INCOME_METRIC_KEYS.includes(metricKey)) continue;
    const concept = usGaap[conceptName];
    if (!concept) continue;
    for (const [unitCode, values] of Object.entries(concept.units)) {
      const match = selectSecConceptValue(values, {
        fiscal_year: fiscalYear,
        fiscal_period: fiscalPeriod,
        fiscal_window: fiscalWindow,
      }, unitCode);
      if (!match) continue;
      counts.set(match.accn, (counts.get(match.accn) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

export type SecBackedStatsRepositoryOptions = {
  statements: StatementRepository;
  // Snapshot cutoff for the latest-year lookup (pass the same to `statements`).
  cutoff?: string;
  // The fiscal year to load (a question that names one, #180); default the latest.
  fiscalYear?: number;
  fetcher?: SecEdgarFetcher | null;
  // The fallback source of an issuer hydrated cold (see hydrateSecIssuer).
  sourceId: UUID;
  clock?: () => Date;
  logger?: Pick<Console, "warn">;
};

export function createSecBackedStatsRepository(
  db: FundamentalsTransactionalQueryExecutor,
  options: SecBackedStatsRepositoryOptions,
): StatsRepository {
  const clock = options.clock ?? (() => new Date());
  const logger = options.logger ?? console;

  return {
    async find(issuer_id: UUID): Promise<KeyStatsEnvelope | null> {
      const year = (options.fiscalYear === undefined ? null : { fiscal_year: options.fiscalYear })
        ?? await loadLatestFiscalYear(db, issuer_id, options.cutoff);
      // An issuer with no year on file is hydrated from one download: the
      // latest 10-K year and the one before it. A cutoff-scoped lookup never
      // discovers live (see the statement repository).
      const statements = year
        ? await storedStatements(options.statements, issuer_id, year.fiscal_year)
        : options.cutoff === undefined && options.fetcher
          ? await hydrateLatestTwoYears(db, issuer_id, { fetcher: options.fetcher, sourceId: options.sourceId, clock, logger })
          : null;
      if (!statements) return null;
      const { current, prior } = statements;
      const registry = await loadMetricRegistry(
        db,
        Array.from(new Set([
          ...current.lines.map((line) => line.metric_key),
          ...(prior?.lines.map((line) => line.metric_key) ?? []),
        ])),
      );

      return buildKeyStats({
        statement: mapStatement(registry, current),
        prior_statement: prior ? mapStatement(registry, prior) : undefined,
        freshness_policy: { as_of: clock().toISOString() },
      });
    },
  };
}

type YearStatements = { current: NormalizedStatement; prior: NormalizedStatement | null };

async function storedStatements(statements: StatementRepository, issuer_id: UUID, fiscal_year: number): Promise<YearStatements | null> {
  const lookup = { issuer_id, family: "income", basis: "as_reported", fiscal_period: "FY" } as const;
  const current = await statements.find({ ...lookup, fiscal_year });
  if (!current) return null;
  return { current, prior: await statements.find({ ...lookup, fiscal_year: fiscal_year - 1 }) };
}

// The latest 10-K year with revenue and the year before it, stored from one
// companyfacts download. Null when SEC has no such year (a 404, or no us-gaap
// revenue) or the issuer has no usable CIK; SEC's other failures throw.
async function hydrateLatestTwoYears(
  db: FundamentalsTransactionalQueryExecutor,
  issuerId: UUID,
  input: { fetcher: SecEdgarFetcher; sourceId: UUID; clock: () => Date; logger: Pick<Console, "warn"> },
): Promise<YearStatements | null> {
  const latest = { fiscal_year: null as number | null };
  const outcome = await hydrateSecPeriods(db, { issuerId, ...input }, (facts) => {
    latest.fiscal_year = latestAnnualRevenueYear(facts);
    if (latest.fiscal_year === null) return [];
    return [{ fiscal_year: latest.fiscal_year, fiscal_period: "FY" }, { fiscal_year: latest.fiscal_year - 1, fiscal_period: "FY" }];
  });
  if (outcome.status === "failed") throw outcome.cause;
  if (outcome.status === "empty") return null;
  const of = (fiscal_year: number | null) => outcome.rows.find((statement) => statement.fiscal_year === fiscal_year) ?? null;
  const current = of(latest.fiscal_year);
  return current ? { current, prior: of(current.fiscal_year - 1) } : null;
}

function latestAnnualRevenueYear(facts: SecCompanyFacts): number | null {
  const usGaap = facts.facts["us-gaap"];
  if (!usGaap) return null;
  let latest: number | null = null;
  for (const [conceptName, metricKey] of Object.entries(US_GAAP_TO_METRIC_KEY)) {
    if (metricKey !== "revenue") continue;
    const concept = usGaap[conceptName];
    if (!concept) continue;
    for (const values of Object.values(concept.units)) {
      for (const value of values) {
        if (value.fp !== "FY" || value.form !== "10-K") continue;
        latest = latest === null ? value.fy : Math.max(latest, value.fy);
      }
    }
  }
  return latest;
}

function classifySecIngestionError(error: unknown): FundamentalsDataUnavailableError | null {
  if (error instanceof FundamentalsDataUnavailableError) return error;

  if (error instanceof SecEdgarFetchError) {
    if (error.status === 404) return null;
    if (error.status === 429) {
      return new FundamentalsDataUnavailableError("rate_limited", error.message, true);
    }
    return new FundamentalsDataUnavailableError(
      "provider_error",
      error.message,
      error.status >= 500,
    );
  }

  const message = error instanceof Error ? error.message : String(error);
  if (isMissingCoverage(message)) {
    return null;
  }

  return new FundamentalsDataUnavailableError("provider_error", message, false);
}

type IssuerRow = {
  issuer_id: string;
  cik: string | null;
};

async function loadIssuer(
  db: FundamentalsQueryExecutor,
  issuerId: UUID,
): Promise<IssuerRow | null> {
  const result = await db.query<IssuerRow>(
    `select issuer_id::text as issuer_id, cik
       from issuers
      where issuer_id = $1`,
    [issuerId],
  );
  return result.rows[0] ?? null;
}

async function loadMetricRegistry(
  db: FundamentalsQueryExecutor,
  metricKeys: ReadonlyArray<string>,
): Promise<MetricRegistry> {
  const uniqueKeys = Array.from(new Set(metricKeys));
  const result = await db.query<MetricDefinition>(
    `select metric_id::text as metric_id,
            metric_key,
            display_name,
            unit_class,
            aggregation,
            interpretation,
            canonical_source_class,
            definition_version,
            notes
       from metrics
      where metric_key = any($1::text[])`,
    [uniqueKeys],
  );
  return createMetricRegistry(result.rows);
}

type StatementFactRow = {
  fact_id: string;
  metric_key: string;
  metric_id: string;
  period_kind: PeriodKind;
  period_start: Date | string | null;
  period_end: Date | string;
  fiscal_year: number;
  fiscal_period: FiscalPeriod;
  value_num: string | number | null;
  value_text: string | null;
  unit: string;
  currency: string | null;
  scale: string | number;
  as_of: Date | string;
  reported_at: Date | string | null;
  source_id: string;
  coverage_level: CoverageLevel;
};

async function loadStatementFromFacts(
  db: FundamentalsQueryExecutor,
  lookup: StatementLookup,
  cutoff?: string,
): Promise<{ normalized: NormalizedStatement; mapped: MappedStatement } | null> {
  if (lookup.family !== "income" || lookup.basis !== "as_reported") {
    return null;
  }

  const periodKind = periodKindFor(lookup.fiscal_period);
  const result = await db.query<StatementFactRow>(
    `select distinct on (m.metric_key)
            f.fact_id::text as fact_id,
            m.metric_key,
            f.metric_id::text as metric_id,
            f.period_kind::text as period_kind,
            f.period_start,
            f.period_end,
            f.fiscal_year,
            f.fiscal_period,
            f.value_num,
            f.value_text,
            f.unit,
            f.currency,
            f.scale,
            f.as_of,
            f.reported_at,
            f.source_id::text as source_id,
            f.coverage_level
       from facts f
       join metrics m on m.metric_id = f.metric_id
      where f.subject_kind = 'issuer'
        and f.subject_id = $1
        and f.period_kind = $2
        and f.fiscal_year = $3
        and f.fiscal_period = $4
        and f.method = 'reported'
        and ${cutoff === undefined ? factActiveSql("f") : factKnownAtSql("f", "$6::timestamptz")}
        and m.metric_key = any($5::text[])
      order by m.metric_key, f.as_of desc, f.created_at desc`,
    [lookup.issuer_id, periodKind, lookup.fiscal_year, lookup.fiscal_period, SEC_INCOME_METRIC_KEYS, ...(cutoff === undefined ? [] : [cutoff])],
  );
  if (result.rows.length === 0) return null;

  const lines = result.rows.map(lineFromFactRow);
  const reportingCurrency = firstCurrency(lines);
  if (!reportingCurrency) return null;

  const base = result.rows[0];
  const normalized = normalizedStatement({
    subject: { kind: "issuer", id: lookup.issuer_id },
    family: "income",
    basis: "as_reported",
    period_kind: periodKind,
    period_start: dateString(base.period_start),
    period_end: dateString(base.period_end) ?? "",
    fiscal_year: lookup.fiscal_year,
    fiscal_period: lookup.fiscal_period,
    reporting_currency: reportingCurrency,
    as_of: isoString(base.as_of),
    reported_at: base.reported_at ? isoString(base.reported_at) : null,
    source_id: base.source_id,
    lines,
  });

  const registry = createMetricRegistry(result.rows.map((row) => ({
    metric_id: row.metric_id,
    metric_key: row.metric_key,
    display_name: row.metric_key,
    unit_class: unitClassFor(row.unit),
    aggregation: row.metric_key.includes("eps") ? "point_in_time" : "sum",
    interpretation: "neutral",
    canonical_source_class: "gaap",
    definition_version: 1,
    notes: null,
  })));
  return { normalized, mapped: mapStatement(registry, normalized) };
}

function lineFromFactRow(row: StatementFactRow): StatementLine {
  const out: StatementLine = {
    metric_key: row.metric_key,
    value_num: row.value_num === null ? null : Number(row.value_num),
    unit: row.unit,
    scale: Number(row.scale),
    coverage_level: row.coverage_level,
    // Lineage anchor: this line was loaded from a persisted fact, so carry its
    // id forward for derived-fact provenance (key-stat input refs).
    fact_id: row.fact_id,
  };
  if (row.value_text !== null) out.value_text = row.value_text;
  if (row.currency !== null) out.currency = row.currency;
  return out;
}

function firstCurrency(lines: ReadonlyArray<StatementLine>): string | null {
  for (const line of lines) {
    if (line.currency) return line.currency;
  }
  return null;
}

// Lines taken verbatim from a losslessly parsed response are written from
// their exact source token (Postgres numeric parses it without loss) and
// receive a source_token_preserved precision attestation in the same
// transaction, so a fact never lands without its proof. A derived flow line is
// written from its inputs' exact sum and proven by its derivation (#481). A
// line with neither keeps the legacy number and gets no precision proof, so
// strict financial binding treats it as a gap. A line that conflicts with
// a stored fact whose value and dates equal its token or sum, and whose
// precision is unproven, revalidates that fact. Each such fact, inserted or
// already stored, gets its financial context when recordSecOriginalContexts
// certifies it, unless `certify` is false.
async function persistStatementFacts(
  db: FundamentalsQueryExecutor,
  statement: FactBatch,
  clock: () => Date,
  provenance: {
    cik: number;
    tokens: ReadonlyMap<string, SecSourceToken>;
    derivations?: ReadonlyMap<string, SecDerivation>;
    inferences?: ReadonlyMap<string, NoncontrollingInterestInferenceV1>;
    sums?: ReadonlyMap<string, SecPartsSum>;
    retrievedAt?: string;
    certify?: boolean;
    /** Every line is a balance at its fiscal year's closing date, whatever filing states it (#807). */
    yearEnd?: boolean;
    logger: Pick<Console, "warn">;
  },
): Promise<Map<string, string>> {
  const observedAt = clock().toISOString();
  const lineageSources = new Map<string, UUID>();
  const lines = [];
  for (const line of statement.lines) {
    const token = provenance.tokens.get(line.metric_key);
    const derivation = provenance.derivations?.get(line.metric_key);
    const partsSum = provenance.sums?.get(line.metric_key);
    const derived = derivation ? secDerivedLine(provenance.cik, statement, line.metric_key, derivation)
      : partsSum ? secPartsSumLine(provenance.cik, statement, line.metric_key, partsSum) : null;
    if ((derivation || partsSum) && derived?.status === "unproven") {
      provenance.logger.warn("sec_edgar derived value left unproven", {
        reason: derived.issue,
        issuer_id: statement.subject.id,
        metric_key: line.metric_key,
        accession: derivation?.minuend.accn ?? partsSum?.parts[0]?.value.accn,
        period_start: statement.period_start,
        period_end: statement.period_end,
      });
    }
    const proven = derived?.status === "proven" ? derived : null;
    const attestation = token
      ? {
          precision_class: "source_token_preserved" as const,
          raw_token: token.token,
          token_proof_hash: secTokenProofHash(provenance.cik, token),
          source_locator: secTokenLocator(provenance.cik, token),
          validation_method: "sec_companyfacts_lossless_json.v1",
        }
      : proven && {
          precision_class: "derived_from_source_tokens" as const,
          derivation: proven.proof,
          source_locator: proven.locator,
          validation_method: partsSum ? "sec_companyfacts_parts_sum.v1" : "sec_companyfacts_period_difference.v1",
        };
    const inference = provenance.inferences?.get(line.metric_key) ?? null;
    const qualityFlags = [
      ...(derivation ? [await derivationLineage(db, derivation, provenance.cik, provenance.retrievedAt ?? observedAt, lineageSources)] : []),
      ...(inference ? [inference] : []),
      ...(token?.scale ? [shareCountScale(token.concept, token.scale)] : []),
      ...(partsSum && proven ? [pretaxFromParts(partsSum)] : []),
    ];
    const exact = token ? { value: token.token, at: token } : proven && { value: proven.sum, at: proven.at };
    lines.push({ line, derivation, attestation, inference, qualityFlags, exact, value: token?.token ?? derived?.sum ?? line.value_num });
  }
  if (lines.length === 0) return new Map();

  // One insert for every line; a line that conflicts with a stored fact inserts none.
  const { rows: inserted } = await db.query<{ fact_id: string; metric_id: string }>(
    `insert into facts (
       subject_kind, subject_id, metric_id, period_kind, period_start,
       period_end, fiscal_year, fiscal_period, value_num, value_text,
       unit, currency, scale, as_of, reported_at, observed_at, source_id,
       method, definition_version, verification_status, freshness_class,
       coverage_level, confidence, quality_flags
     )
     select 'issuer'::subject_kind, $1::uuid, l.metric_id, $2::text, $3::date, $4::date, $5::integer, $6::text, l.value_num, l.value_text,
            l.unit, l.currency, l.scale, $7::timestamptz, $8::timestamptz, $9::timestamptz, $10::uuid,
            'reported'::fact_method, 1, 'authoritative'::verification_status, 'filing_time'::freshness_class, l.coverage_level, 1, l.quality_flags::jsonb
       from unnest($11::uuid[], $12::numeric[], $13::text[], $14::text[], $15::text[], $16::numeric[], $17::coverage_level[], $18::text[])
            with ordinality as l(metric_id, value_num, value_text, unit, currency, scale, coverage_level, quality_flags, ord)
      order by l.ord
     on conflict do nothing
     returning fact_id::text as fact_id, metric_id::text as metric_id`,
    [
      statement.subject.id,
      statement.period_kind,
      statement.period_start,
      statement.period_end,
      statement.fiscal_year,
      statement.fiscal_period,
      statement.as_of,
      statement.reported_at,
      observedAt,
      statement.source_id,
      lines.map(({ line }) => line.metric_id),
      lines.map(({ value }) => value),
      lines.map(({ line }) => line.value_text ?? null),
      lines.map(({ line }) => line.unit),
      lines.map(({ line }) => line.currency ?? null),
      lines.map(({ line }) => line.scale),
      lines.map(({ line }) => line.coverage_level),
      lines.map(({ qualityFlags }) => JSON.stringify(qualityFlags)),
    ],
  );
  const insertedByMetric = new Map(inserted.map((row) => [row.metric_id, row.fact_id]));
  // The facts this call inserted, by metric_key.
  const insertedIds = new Map<string, string>();
  for (const { line } of lines) {
    const factId = insertedByMetric.get(line.metric_id);
    if (factId) insertedIds.set(line.metric_key, factId);
  }

  // A proven line that inserted nothing proves the stored fact it equals, if any.
  const proving = lines.flatMap((entry) => (entry.attestation && entry.exact ? [{ ...entry, attestation: entry.attestation, exact: entry.exact, factId: insertedByMetric.get(entry.line.metric_id) ?? null }] : []));
  const lockedIds = await lockStoredExactFacts(db, statement, proving.filter((entry) => entry.factId === null));
  const stored = proving.flatMap((entry) => {
    const storedId = entry.factId ?? lockedIds.get(entry.line.metric_id);
    return storedId ? [{ ...entry, storedId }] : [];
  });
  const alreadyProven = await provenPrecisionFacts(db, stored.filter((entry) => entry.factId === null).map((entry) => entry.storedId));
  await recordFactPrecisionAttestations(db, stored.flatMap(({ attestation, factId, storedId }) => {
    if (factId === null && alreadyProven.has(storedId)) return [];
    return [attestation.precision_class === "source_token_preserved" && factId === null
      ? { ...attestation, fact_id: storedId, precision_class: "revalidated_against_source" as const }
      : { ...attestation, fact_id: storedId }];
  }));
  if (provenance.certify !== false) {
    await recordSecOriginalContexts(db, stored
      .filter(({ line, derivation }) => !(derivation && derivedAcrossPerimeters(line.metric_key, derivation)))
      .map(({ storedId, line, exact, attestation }) => ({ factId: storedId, line, token: exact.at, locator: attestation.source_locator })), provenance.yearEnd === true);
  }
  return insertedIds;
}

// A total filed only as parts certifies with its parts and the figures that corroborate their sum (#914).
function pretaxFromParts(sum: SecPartsSum): PretaxFromPartsInferenceV1 {
  return { kind: "pretax_from_parts", concept: sum.concept, parts: sum.parts.map((part) => part.concept), corroborated_by: [...sum.corroborated_by] };
}

// A count filed without its scale is read at it, with the figures that prove it (#932).
function shareCountScale(concept: string, scale: SecShareScale): ShareCountScaleInferenceV1 {
  return { kind: "share_count_scale", concept, scale: scale.factor, eps_concept: scale.eps_concept, eps: scale.eps, net_income: scale.net_income };
}

/** What facts are stored from: a statement's period, or a cover count's, and its lines. */
type FactBatch = Pick<
  MappedStatement,
  "subject" | "period_kind" | "period_start" | "period_end" | "fiscal_year" | "fiscal_period" | "as_of" | "reported_at" | "source_id" | "lines"
>;

// The stored active facts, by metric_id, that equal each line's exact value
// for the statement's period and source, locked. The caller reads their proofs
// in a later statement, which sees a proof a concurrent ingestion committed
// while this lock waited. A stored fact with another inference claim
// (`claimOf`) is another figure, never proven by its line.
async function lockStoredExactFacts(
  db: FundamentalsQueryExecutor,
  statement: FactBatch,
  lines: ReadonlyArray<{ line: MappedStatement["lines"][number]; exact: { value: string }; inference: NoncontrollingInterestInferenceV1 | null }>,
): Promise<Map<string, string>> {
  if (lines.length === 0) return new Map();
  const { rows } = await db.query<{ metric_id: string; fact_id: string }>(
    `select f.metric_id::text as metric_id, f.fact_id::text as fact_id
       from unnest($8::uuid[], $9::numeric[], $10::text[], $11::numeric[]) as l(metric_id, value_num, inference, scale)
       join facts f on f.metric_id = l.metric_id and f.value_num = l.value_num and f.scale = l.scale
                   and (${INFERENCE_SQL} - 'checked') is not distinct from (l.inference::jsonb - 'checked')
      where f.subject_kind = 'issuer' and f.subject_id = $1 and f.period_kind = $2
        and f.fiscal_year = $3 and f.fiscal_period = $4 and f.source_id = $5 and f.method = 'reported'
        and ${factActiveSql("f")}
        and f.period_start is not distinct from $6::date and f.period_end = $7::date
      for update of f`,
    [
      statement.subject.id,
      statement.period_kind,
      statement.fiscal_year,
      statement.fiscal_period,
      statement.source_id,
      statement.period_start,
      statement.period_end,
      lines.map(({ line }) => line.metric_id),
      lines.map(({ exact }) => exact.value),
      lines.map(({ inference }) => (inference === null ? null : JSON.stringify(inference))),
      lines.map(({ line }) => line.scale),
    ],
  );
  const locked = new Map<string, string>();
  for (const row of rows) if (!locked.has(row.metric_id)) locked.set(row.metric_id, row.fact_id);
  return locked;
}

async function provenPrecisionFacts(db: FundamentalsQueryExecutor, factIds: ReadonlyArray<string>): Promise<Set<string>> {
  if (factIds.length === 0) return new Set();
  const { rows } = await db.query<{ fact_id: string }>(
    `select fact_id::text as fact_id from current_fact_precision_attestations where fact_id = any($1::uuid[]) and precision_class <> 'legacy_unverified'`,
    [factIds],
  );
  return new Set(rows.map((row) => row.fact_id));
}

// A split restates per-share values and share counts. A filing states its own
// period's EPS and weighted-average counts on the split basis of its filing
// date, every split before it included. Its cover-page count is a count as of
// the count's own date (#444): a split after that date is not in it, though the
// filing's statements reflect it. Each is as filed on that date, and binding
// restates it to an analysis's reference date. The share basis is the engine
// definition's.
function secSplitBasis(metricKey: string, token: SecValueLocation) {
  const definition = resolveMetricDefinition(metricKey);
  if (definition === null || !splitsRestate(definition.value_kind)) return { adjustment_basis: "unadjusted", share_basis: "not_applicable" } as const;
  return {
    adjustment_basis: "as_filed",
    as_filed_on: definition.value_kind === "share_count" ? token.end : token.filed,
    share_basis: definition.share_basis,
  } as const;
}

// A fact's no_noncontrolling_interest inference (#342), or null.
const INFERENCE_SQL = `jsonb_path_query_first(f.quality_flags, '$[*] ? (@.kind == "no_noncontrolling_interest")')`;

// The download's newest filing date. A date that is malformed or later than
// the fetch itself would raise the stored date past every honest download, so
// it dates nothing.
function newestFiledDate(fetched: { facts: SecCompanyFacts; evidence: { completed_at: string } }): string {
  const fetchedOn = fetched.evidence.completed_at.slice(0, 10);
  let newest = "0001-01-01";
  for (const concepts of Object.values(fetched.facts.facts)) {
    for (const concept of Object.values(concepts ?? {})) {
      for (const values of Object.values(concept?.units ?? {})) {
        if (!Array.isArray(values)) continue;
        for (const { filed } of values) {
          if (typeof filed === "string" && filed > newest && filed <= fetchedOn && /^\d{4}-\d{2}-\d{2}$/.test(filed)) newest = filed;
        }
      }
    }
  }
  return newest;
}

// Records the download's newest filing date for the issuer, and says whether
// no download stored before it had a newer one. Compared by filing date, so
// two downloads either side of a filing the same day compare equal.
async function isNewestDownload(db: FundamentalsQueryExecutor, issuerId: UUID, newest: string): Promise<boolean> {
  const { rows } = await db.query<{ newest: boolean }>(
    `insert into sec_issuer_downloads (issuer_id, newest_filed) values ($1, $2::date)
     on conflict (issuer_id) do update set newest_filed = greatest(sec_issuer_downloads.newest_filed, excluded.newest_filed)
     returning newest_filed = $2::date as newest`,
    [issuerId, newest],
  );
  return rows[0]?.newest === true;
}

// An inferred figure holds only while no filing shows a noncontrolling
// interest for its period (#342). Any download can be the first to show one,
// for any period on file, so every filing's transaction checks them all.
async function retireRefutedInferences(db: FundamentalsQueryExecutor, issuerId: UUID, facts: SecCompanyFacts): Promise<void> {
  const usGaap = facts.facts["us-gaap"];
  if (!usGaap) return;
  const { rows } = await db.query<{ fact_id: string; period_start: string | null; period_end: string }>(
    `select f.fact_id::text as fact_id, f.period_start::text as period_start, f.period_end::text as period_end
       from facts f
       join sources s on s.source_id = f.source_id
      where f.subject_kind = 'issuer' and f.subject_id = $1 and s.provider = 'sec_edgar'
        and ${factActiveSql("f")}
        and ${INFERENCE_SQL} is not null`,
    [issuerId],
  );
  const refuted = rows.filter((row) => reportsNoncontrollingInterest(usGaap, row.period_start, row.period_end)).map((row) => row.fact_id);
  if (refuted.length > 0) await invalidateWithDependents(db, issuerId, refuted);
}

// A total derived from its parts holds only while no filing states another
// total for its period (#914). Any download can be the first to, so every
// filing's transaction checks them all, as it does inferred net income.
async function retireRefutedPartsSums(db: FundamentalsQueryExecutor, issuerId: UUID, facts: SecCompanyFacts): Promise<void> {
  const usGaap = facts.facts["us-gaap"];
  // A download that states no total refutes none.
  if (!usGaap || !SEC_PRETAX_TOTAL_CONCEPTS.some((concept) => (usGaap[concept]?.units?.USD ?? []).length > 0)) return;
  const { rows } = await db.query<{ fact_id: string; period_start: string | null; period_end: string; value: string }>(
    `select f.fact_id::text as fact_id, f.period_start::text as period_start,
            f.period_end::text as period_end, f.value_num::text as value
       from facts f
       join sources s on s.source_id = f.source_id
      where f.subject_kind = 'issuer' and f.subject_id = $1 and s.provider = 'sec_edgar'
        and ${factActiveSql("f")}
        and f.quality_flags @> '[{"kind": "pretax_from_parts"}]'::jsonb`,
    [issuerId],
  );
  const refuted = rows.filter((row) => SEC_PRETAX_TOTAL_CONCEPTS.some((concept) => (usGaap[concept]?.units?.USD ?? []).some((value) =>
    (value.start ?? null) === row.period_start && value.end === row.period_end
      && checkTokenAgainstStoredValue(value.val_token ?? String(value.val), row.value).status !== "match"))).map((row) => row.fact_id);
  if (refuted.length > 0) await invalidateWithDependents(db, issuerId, refuted);
}

// repair:issuer-splits keeps the live issuer of a golden ticker and moves the
// golden dataset's illustrative figures onto it (issuer-splits.ts). Each one a
// filing reports for its metric and period is retired as a stale fact is. The
// filing's figure supersedes it. A statement read at an earlier cutoff still
// returns it, but the financial engine skips a retired fact whatever the cutoff,
// so a Call at the golden cutoff shows a gap for that period.
export async function retireGoldenFacts(db: FundamentalsQueryExecutor, issuerId: UUID): Promise<void> {
  if (FROZEN_ISSUER_IDS.has(issuerId)) return;
  const { rows } = await db.query<{ fact_id: string; superseded_by: string }>(
    `select distinct on (g.fact_id) g.fact_id::text as fact_id, r.fact_id::text as superseded_by
       from facts g
       join sources gs on gs.source_id = g.source_id and gs.provider = 'golden_fixture'
       join facts r on r.subject_kind = 'issuer' and r.subject_id = g.subject_id and r.metric_id = g.metric_id and r.period_kind = g.period_kind
                   and r.fiscal_year = g.fiscal_year and r.fiscal_period = g.fiscal_period and r.method = 'reported' and ${factActiveSql("r")}
       join sources rs on rs.source_id = r.source_id and rs.provider = 'sec_edgar'
      where g.subject_kind = 'issuer' and g.subject_id = $1 and ${factActiveSql("g")}
      order by g.fact_id, r.as_of desc, r.created_at desc`,
    [issuerId],
  );
  if (rows.length === 0) return;
  await invalidateWithDependents(db, issuerId, rows.map((row) => row.fact_id));
  await db.query(
    `update facts f set superseded_by = r.superseded_by, updated_at = now()
       from unnest($1::uuid[], $2::uuid[]) as r(fact_id, superseded_by) where f.fact_id = r.fact_id`,
    [rows.map((row) => row.fact_id), rows.map((row) => row.superseded_by)],
  );
}

// Invalidates the facts and every active fact of the issuer that rests on one,
// at any depth: derived from it (analyze's quality_flags input_fact_ids), or its
// restatement, which as_restated would otherwise read over the replacement (#932).
// The restatement walk stores again those that restate the replacement.
async function invalidateWithDependents(db: FundamentalsQueryExecutor, issuerId: UUID, factIds: ReadonlyArray<string>): Promise<void> {
  await db.query(
    `with recursive refuted(fact_id) as (
       select unnest($2::uuid[])
       union
       select d.fact_id
         from refuted r
         join facts d on d.subject_kind = 'issuer' and d.subject_id = $1 and d.invalidated_at is null
                     and (d.quality_flags @> jsonb_build_array(jsonb_build_object('input_fact_ids', jsonb_build_array(r.fact_id::text)))
                       or (d.method = 'restated' and d.supersedes = r.fact_id))
     )
     update facts f set invalidated_at = now(), updated_at = now()
       from refuted r
      where f.fact_id = r.fact_id and f.invalidated_at is null`,
    [issuerId, factIds],
  );
}

const SEC_CONTEXT_VERSION = "sec_companyfacts_context.v1";

// A metric mapped from several concepts is certified only from the reviewed
// one, or a scoped one (secConceptScope). OCF and EPS are the totals, matching
// capex's scope. Facts from the other concepts stay readable in statements but
// get no context. A Call's inputs (#594) are each one reviewed concept, so an
// alias mapped beside one later is never certified unreviewed. Finance leases
// are left out: the two concepts each maps from, before and after ASC 842, are
// both reviewed as the same liability (#949).
export const SEC_CERTIFIED_CONCEPTS: Readonly<Record<string, string>> = {
  capex: "PaymentsToAcquirePropertyPlantAndEquipment",
  operating_cash_flow: "NetCashProvidedByUsedInOperatingActivities",
  eps_basic: "EarningsPerShareBasic",
  eps_diluted: "EarningsPerShareDiluted",
  pretax_income: "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
  pretax_income_before_equity_method: "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
  income_tax_expense: "IncomeTaxExpenseBenefit",
  stock_based_compensation_expense: "AllocatedShareBasedCompensationExpense",
  stock_based_compensation: "ShareBasedCompensation",
  interest_expense: "InterestExpense",
  depreciation_and_amortization: "DepreciationDepletionAndAmortization",
  dividends_paid: "PaymentsOfDividendsCommonStock",
  share_repurchases: "PaymentsForRepurchaseOfCommonStock",
  long_term_debt_current: "LongTermDebtCurrent",
  long_term_debt_noncurrent: "LongTermDebtNoncurrent",
  convertible_debt_current: "ConvertibleDebtCurrent",
  convertible_debt_noncurrent: "ConvertibleDebtNoncurrent",
  notes_and_loans_noncurrent: "LongTermNotesAndLoans",
  convertible_notes_noncurrent: "ConvertibleLongTermNotesPayable",
  commercial_paper: "CommercialPaper",
  short_term_borrowings: "ShortTermBorrowings",
  marketable_securities_current: "MarketableSecuritiesCurrent",
  marketable_securities_noncurrent: "MarketableSecuritiesNoncurrent",
  debt_securities_current: "DebtSecuritiesCurrent",
  available_for_sale_debt_securities_current: "AvailableForSaleSecuritiesDebtSecuritiesCurrent",
  available_for_sale_debt_securities_noncurrent: "AvailableForSaleSecuritiesDebtSecuritiesNoncurrent",
  available_for_sale_debt_securities_excluding_accrued_interest_current: "DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent",
  available_for_sale_debt_securities_excluding_accrued_interest_noncurrent: "DebtSecuritiesAvailableForSaleExcludingAccruedInterestNoncurrent",
  short_term_investments: "ShortTermInvestments",
  marketable_securities: "MarketableSecurities",
  other_short_term_investments: "OtherShortTermInvestments",
  other_short_term_borrowings: "OtherShortTermBorrowings",
  long_term_debt_and_lease_current: "LongTermDebtAndCapitalLeaseObligationsCurrent",
  long_term_debt_and_lease_noncurrent: "LongTermDebtAndCapitalLeaseObligations",
  debt_current: "DebtCurrent",
  remaining_performance_obligations: "RevenueRemainingPerformanceObligation",
};

// Capex a filer tags as PaymentsToAcquireProductiveAssets instead of PP&E
// (#731), and OCF (#743) or EPS (#875) a filer tags only for continuing
// operations, certify too (operator, 2026-11-21), with the concept recorded in
// quality_flags: productive assets may include purchased intangibles, and a
// continuing-operations line excludes discontinued operations. So do dividends
// and repurchases a filer tags for every class of equity instead of common
// stock (#910), interest expense a filer tags only as nonoperating or as interest
// on debt, and D&A a filer tags without depletion (MCD) or as depreciation alone
// (UNP, #932).
// Extraction reads a filing that tags both as its reviewed concept
// (US_GAAP_TO_METRIC_KEY's order).
function secConceptScope(metricKey: string, concept: string): ConceptScopeV1 | null {
  if (metricKey === "capex" && concept === "PaymentsToAcquireProductiveAssets") return { kind: "productive_assets_capex", concept };
  if (metricKey === "operating_cash_flow" && concept === "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations") return { kind: "continuing_operations_ocf", concept };
  if (metricKey === "eps_basic" && concept === "IncomeLossFromContinuingOperationsPerBasicShare") return { kind: "continuing_operations_eps", concept };
  if (metricKey === "eps_diluted" && concept === "IncomeLossFromContinuingOperationsPerDilutedShare") return { kind: "continuing_operations_eps", concept };
  if (metricKey === "dividends_paid" && concept === "PaymentsOfDividends") return { kind: "all_classes_dividends", concept };
  if (metricKey === "share_repurchases" && concept === "PaymentsForRepurchaseOfEquity") return { kind: "all_equity_repurchases", concept };
  if (metricKey === "interest_expense" && concept === "InterestExpenseNonoperating") return { kind: "nonoperating_interest_expense", concept };
  if (metricKey === "interest_expense" && concept === "InterestExpenseDebt") return { kind: "debt_interest_expense", concept };
  if (metricKey === "depreciation_and_amortization" && concept === "DepreciationAndAmortization") return { kind: "without_depletion_da", concept };
  if (metricKey === "depreciation_and_amortization" && concept === "Depreciation") return { kind: "depreciation_only_da", concept };
  return null;
}

// A continuing-operations line covers the businesses its own filing reports as
// continuing, and a discontinuation changes that set under the same concept. A
// quarter derived from another filing's year to date may subtract a figure
// covering other businesses, and no filing states which, so it does not certify.
// ponytail: EPS is never derived (deriveFourthQuarterConceptValue reads USD only); its kind is here so it stays guarded if it ever is.
function derivedAcrossPerimeters(metricKey: string, derivation: SecDerivation): boolean {
  const kind = secConceptScope(metricKey, derivation.concept)?.kind;
  return (kind === "continuing_operations_ocf" || kind === "continuing_operations_eps")
    && derivation.subtrahends.some((input) => input.accn !== derivation.minuend.accn);
}

// Selection takes every token from the filing whose own period it is, never
// from a later filing's comparative, so the stored fact is that filing's
// original disclosure. Companyfacts carries only undimensioned values, which
// are consolidated.
async function recordSecOriginalContexts(
  db: FundamentalsQueryExecutor,
  facts: ReadonlyArray<{ factId: string; line: MappedStatement["lines"][number]; token: SecValueLocation; locator: string }>,
  yearEnd: boolean,
): Promise<void> {
  const certified = facts.flatMap(({ factId, line, token, locator }) => {
    // The statement contract labels every balance FY of its fiscal year, so a
    // certified 10-Q balance would be read as the year's closing one. A cover
    // count keeps its filing's own fiscal period, and a later filing's line for
    // the 10-K's own balance date is that year's closing balance (#807).
    if (token.start === null && token.form !== "10-K" && token.concept !== SEC_COVER_COUNT_CONCEPT && !yearEnd) return [];
    const certifiedConcept = SEC_CERTIFIED_CONCEPTS[line.metric_key];
    const scope = secConceptScope(line.metric_key, token.concept);
    if (certifiedConcept !== undefined && token.concept !== certifiedConcept && scope === null) return [];
    return [{ factId, line, token, locator, scope }];
  });
  if (certified.length === 0) return;
  // A fact stored before its concept certified gains the scope with its context.
  for (const { factId, scope } of certified) {
    if (scope === null) continue;
    await db.query(
      `update facts set quality_flags = quality_flags || $2::jsonb, updated_at = now() where fact_id = $1 and not quality_flags @> $2::jsonb`,
      [factId, JSON.stringify([scope])],
    );
  }
  const { rows: existing } = await db.query<{ fact_id: string }>(
    `select fact_id::text as fact_id from fact_financial_contexts where fact_id = any($1::uuid[])`,
    [certified.map(({ factId }) => factId)],
  );
  const contexted = new Set(existing.map((row) => row.fact_id));
  await recordFactFinancialContexts(db, certified.filter(({ factId }) => !contexted.has(factId)).map(({ factId, line, token, locator }) => ({
    fact_id: factId,
    context_version: SEC_CONTEXT_VERSION,
    period_type: token.start === null ? "instant" : "duration",
    dimension_scope: "consolidated",
    dimension_members: [],
    reporting_basis: "as_reported",
    ...secSplitBasis(line.metric_key, token),
    fiscal_calendar_version: "sec_filer_fiscal_year.v1",
    disclosure_relation: "original",
    source_context_ref: locator,
  })));
}

// A discrete quarter computed from filed values (a cash flow year to date less
// the previous one, a year less three quarters) usually spans filings: the
// fact's source is the statement's filing, and its lineage names every input
// with its own filing source, so a reader can cite each one.
export const SEC_DERIVATION_KIND = "sec_period_difference";

async function derivationLineage(
  db: FundamentalsQueryExecutor,
  derivation: SecDerivation,
  cik: number,
  retrievedAt: string,
  // Each input filing's source, upserted once per statement.
  upserted: Map<string, UUID>,
): Promise<Record<string, unknown>> {
  const inputs = [derivation.minuend, ...derivation.subtrahends];
  const sources = new Map<string, UUID>();
  for (const accn of new Set(inputs.map((input) => input.accn))) {
    let sourceId = upserted.get(accn);
    if (sourceId === undefined) {
      sourceId = await upsertSecFilingSource(db, secFilingSource(cik, accn, retrievedAt));
      upserted.set(accn, sourceId);
    }
    sources.set(accn, sourceId);
  }
  return {
    kind: SEC_DERIVATION_KIND,
    concept: derivation.concept,
    unit: derivation.unit,
    input_source_ids: [...new Set(sources.values())],
    inputs: inputs.map((input) => ({
      accn: input.accn,
      start: input.start ?? null,
      end: input.end,
      value: input.val_token ?? String(input.val),
      source_id: sources.get(input.accn)!,
    })),
  };
}

// A filing repeats earlier periods beside its own (#321). Every stored original
// disclosure of the issuer is walked through the later filings in the download
// that give the same concept, unit and dates, in filing order: a 10-K or its
// amendment for a year, and a 10-Q or its amendment too for a quarter (#513). Each
// is judged against the figure that stands, the original or the last restatement.
// A value that differs, past the coarser of the two filings' roundings, is stored
// as that period's restatement, on the restating filing's source, naming the
// original, and then stands, so a filing that reverses a restatement is one too. A
// companyfacts download lists every filing, so the stored history does not depend
// on which period was ingested first (#333), and repeating a restated value adds
// nothing. A filing giving two different values, or a value without its lossless
// token, is skipped; an original with no recorded concept is left as it is. A
// filing filed no later than the original is never later, whatever its fiscal tags
// say (secFiscalYearWindow). A restated fact's method keeps it out of every
// as-reported reader.
//
// A filing too short to show its rounding is read exactly, unless its own zeros
// could hide the difference. That may be no restatement at all, so it is
// unverified: a gap, never a false restatement or a stale figure.
//
// A derived quarter was never stated, so its own filing's line for it counts as a
// later statement, and the walk carries its inputs as they then stand. Every line
// is checked against them, one repeating the figure included, and taken only when
// they give it within rounding: a 10-K that re-presents one quarter alone would
// otherwise leave a year whose quarters overstate it. Failing that it is
// unverified, as it is from the first filing that moves an input and does not state
// the quarter: the number is not re-derived, so as_restated answers a gap rather
// than a stale figure. Nothing later clears an unverified statement: the period's
// later filings wait for it.
//
// Only us-gaap concepts are compared: a cover count (dei) is a count as of its
// own date, and a later filing states a later date's count, never that one's.
//
// An as-filed EPS or share count is on the split basis of its filing date
// (#387), so a later filing states it on its own. When the listing's splits
// between the two filing dates explain the figure, equal or not, it is the same
// one; otherwise it is a restatement, as filed on the later filing's date. Without
// those splits on file an equal figure stays the same one, as most never change,
// and a different one is stored as an unverified restatement. A later filing's
// stored statement converges to the verdict under the splits on file, so a rerun
// after `npm run sync:splits` decides an unverified one and a second rerun changes
// nothing.
async function recordSecRestatements(db: FundamentalsQueryExecutor, input: RestatementInput): Promise<void> {
  const { rows: originals } = await db.query<SecOriginal>(
    `select f.fact_id::text as fact_id, f.metric_id::text as metric_id, m.metric_key, f.period_kind::text as period_kind,
            f.period_start::text as period_start, f.period_end::text as period_end, f.fiscal_year, f.fiscal_period,
            f.value_num::text as value, f.unit, f.currency, f.scale::text as scale, c.source_context_ref,
            c.as_filed_on::text as as_filed_on, c.share_basis, ${INFERENCE_SQL} as inference, a.derivation, a.token_proof_hash, a.source_locator
       from facts f
       join metrics m on m.metric_id = f.metric_id
       join fact_financial_contexts c on c.fact_id = f.fact_id
       left join current_fact_precision_attestations a on a.fact_id = f.fact_id
      where f.subject_kind = 'issuer' and f.subject_id = $1 and f.method = 'reported'
        and ${factActiveSql("f")}
        and c.context_version = $2 and c.disclosure_relation = 'original'`,
    [input.issuerId, SEC_CONTEXT_VERSION],
  );
  if (originals.length === 0) return;
  const { rows: stated } = await db.query<{ fact_id: string; supersedes: string; source_id: string; disclosure_relation: string | null }>(
    `select f.fact_id::text as fact_id, f.supersedes::text as supersedes, f.source_id::text as source_id, c.disclosure_relation
       from facts f
       left join fact_financial_contexts c on c.fact_id = f.fact_id
      where f.subject_kind = 'issuer' and f.subject_id = $1 and f.method = 'restated' and ${factActiveSql("f")}`,
    [input.issuerId],
  );
  const storedLater = new Map(stated.map((row) => [`${row.supersedes}|${row.source_id}`, row]));
  const splitHistories = new Map<string, SubjectSplitHistory>();
  // The listing active on the later filing's date: noon UTC falls on that
  // date in every market from UTC-11 to UTC+11.
  const splitsOn = async (date: string) => {
    const known = splitHistories.get(date);
    if (known) return known;
    const history = await loadSubjectSplitHistory(db, { kind: "issuer", id: input.issuerId }, `${date}T12:00:00.000Z`);
    splitHistories.set(date, history);
    return history;
  };
  const usGaap = input.facts.facts["us-gaap"] ?? {};
  const memo = { sources: new Map<string, UUID>(), published: new Set<string>() };
  const roundingsByValues = new Map<ReadonlyArray<SecConceptValue>, FilingRoundings>();
  for (const original of originals) {
    const located = /#([^|]+)\|([^|]+)\|([^|]+)\|/u.exec(original.source_context_ref ?? "");
    if (!located) continue;
    const [, concept, unit, originalAccession] = located;
    const values = usGaap[concept!]?.units?.[unit!] ?? [];
    const originalValue = values.find((value) => value.accn === originalAccession);
    if (originalValue === undefined) continue;
    const originalFiled = originalValue.filed;
    const roundingsFor = (list: ReadonlyArray<SecConceptValue>) => {
      const known = roundingsByValues.get(list) ?? filingRoundings(list, resolveMetricDefinition(original.metric_key)?.value_kind ?? "per_share");
      roundingsByValues.set(list, known);
      return known;
    };
    const roundings = roundingsFor(values);
    // A sum of parts is revised by retirePartsSumsTotalsRefute, never walked as a period (#914).
    if (original.derivation !== null && original.derivation.version !== DERIVATION_PROOF_VERSION) continue;
    const derivation = original.derivation;
    const record = async (later: LaterStatement, relation: LaterRelation | null) => {
      const current = storedLater.get(`${original.fact_id}|${sourceIdForAccession(later.accession)}`);
      if (current !== undefined && current.disclosure_relation !== relation) {
        await db.query(`update facts set invalidated_at = now(), updated_at = now() where fact_id = $1`, [current.fact_id]);
      }
      if (relation !== null) await storeLaterStatement(db, input, memo, original, later, relation, current?.disclosure_relation === relation);
    };
    // A year's balance first stated in a 10-Q's comparative (#807) is restated by a later 10-Q too.
    const statements = periodStatements(values, original.period_start, original.period_end, original.fiscal_period === "FY" && !originalValue.form.startsWith("10-Q"));
    const isLater = ({ accession, filed }: PeriodStatement) => filed >= originalFiled && (derivation !== null || accession !== originalAccession);
    const rescoped = reviewedLines(usGaap, original, concept!, unit!, roundingsFor).filter((line) => line.input !== undefined || isLater(line));
    // A figure in a scoped concept changes scope at an equal figure: a filing
    // that states it only in the reviewed concept restates it there, and a
    // later one stating it in the scoped concept alone restates it back, for
    // continuing-operations OCF (operator 2026-11-22, #752), productive-assets
    // capex (operator 2026-11-23, #758) and continuing-operations EPS (#875).
    // Equal is within rounding, so the
    // restatement keeps the figure that stands, from the filing it stands on.
    const unordered = unorderedDates([statements, ...(derivation?.terms ?? []).map((term) => termStatements(values, term))], roundings);
    // Only a figure whose scope can switch is read in every order (#756).
    const sameDay = rescoped.length > 0 ? scopedFiguresByDate(statements, rescoped, roundings, originalFiled) : new Map<string, ScopedFigures[]>();
    let standing: StatedFigure = { value: atScale(original.value, original.scale), as_filed_on: original.as_filed_on, rounding: roundings.get(originalAccession!) ?? null };
    const inputs: RoundedFigure[] = derivation?.terms.map((term) => ({ value: term.raw_token, rounding: roundings.get(term.source.accession) ?? null })) ?? [];
    // A derived figure stands on its unmoved inputs, whose rounding a line may fall within.
    let asDerived = derivation !== null;
    let asReviewed = false;
    let standsOn: LaterStatement | null = null;
    // A restated row sits on the later filing's source, and a derivation proves
    // only a fact on its first input's own source (#758), so a derived figure
    // that a line repeats only within rounding is unverified there.
    const rescope = (later: LaterStatement): [LaterStatement, LaterRelation] =>
      later.token === standing.value || (standsOn === null && original.token_proof_hash === null) ? [later, "economic_restatement"]
      : standsOn === null && derivation !== null ? [later, "unverified_restatement"]
      : [{ ...later, stands: standsOn ?? "original" }, "economic_restatement"];
    for (const filing of filingsInOrder(statements, derivation, values, rescoped)) {
      // Decided once a date, from where the year stands before that day's first filing.
      // `read` does not model a derivation's inputs, which a later filing may move
      // even after one stands on the figure, so a derived figure is opposed by any two.
      const day = sameDay.get(filing.filed);
      sameDay.delete(filing.filed);
      if (day !== undefined && (derivation !== null ? day.length > 1 : opposed(day, { figure: standing, reviewed: asReviewed }))) unordered.add(filing.filed);
      // A line in another scope only ever repeats the figure that stands, or leaves it unverified (#731).
      const changed = unordered.has(filing.filed) && filing.rescoped.length > 0
        ? filing.rescoped[0]
        : filing.rescoped.find((line) => sameRoundedFigure(line.term === null ? standing : inputs[line.term]!, { value: line.token, rounding: line.rounding }) !== true);
      if (changed !== undefined) {
        await record(changed, "unverified_restatement");
        break;
      }
      let moved: FiledInput | null = null;
      for (const input of filing.inputs) {
        const figure: RoundedFigure = { value: input.statement.token, rounding: roundings.get(input.statement.accession) ?? null };
        if (sameRoundedFigure(inputs[input.term]!, figure) === true) continue;
        inputs[input.term] = figure;
        moved ??= input;
      }
      if (moved !== null) asDerived = false;
      // A filing that states the reviewed concept reads as it (#731, #743), so once the year stands there it keeps it there.
      // Inputs it repeats unmoved leave the quarter its reviewed line.
      const reviewed = filing.rescoped.find((line) => line.term === null);
      if (moved === null && (filing.statement === null || (asReviewed && reviewed !== undefined)) && (filing.inputs.length === 0 || reviewed !== undefined)) {
        const switched = asReviewed ? undefined : reviewed;
        const [stored, relation] = switched ? rescope(switched) : [filing.rescoped[0]!, null];
        await record(stored, relation);
        if (relation === "unverified_restatement") break;
        if (switched) asReviewed = true;
        continue;
      }
      const statement = filing.statement !== null && isLater(filing.statement) ? filing.statement : null;
      if (statement === null) {
        if (moved !== null) {
          await record({ ...moved.statement, concept: concept!, unit: unit!, input: derivation!.terms[moved.term]! }, "unverified_restatement");
          break;
        }
        await record({ ...(filing.statement ?? filing.inputs[0]!.statement), concept: concept!, unit: unit! }, null);
        continue;
      }
      const figure: StatedFigure = { value: statement.token, as_filed_on: original.as_filed_on === null ? null : statement.filed, rounding: roundings.get(statement.accession) ?? null };
      const relation = unordered.has(statement.filed) || (derivation !== null && !inputsGive(derivation, inputs, figure))
        ? "unverified_restatement"
        : asDerived ? null : await laterRelation(original.metric_key, standing, figure, splitsOn);
      const later: LaterStatement = { ...statement, concept: concept!, unit: unit! };
      // Once the year stands in the reviewed concept, a line in the scoped one
      // alone changes scope back, so only an equal one tells what it states.
      const back = asReviewed && relation === null;
      const [stored, storedRelation] = back ? rescope(later) : [later, asReviewed ? "unverified_restatement" : relation];
      await record(stored, storedRelation);
      if (storedRelation === "unverified_restatement") break;
      asReviewed = false;
      if (relation !== null) {
        standing = figure;
        standsOn = later;
        asDerived = false;
      }
    }
  }
}

const FORMS_STATING_A_YEAR = ["10-K", "10-K/A"];
const FORMS_STATING_A_QUARTER = [...FORMS_STATING_A_YEAR, "10-Q", "10-Q/A"];

/**
 * One filing's statement of a period. `token` is the figure the walk compares:
 * a count filed without its scale (#932) is that token times the scale, and
 * `as_filed` keeps the filed token and the scale it is read at.
 */
type PeriodStatement = Readonly<{ accession: string; filed: string; form: string; token: string; as_filed?: Readonly<{ token: string; scale: SecShareScale }> }>;

// Each filing's one statement of a period, in filing order. A 10-Q states a
// year-end balance as a comparative, so a year reads 10-Ks only.
function periodStatements(values: ReadonlyArray<SecConceptValue>, start: string | null, end: string, annual: boolean): PeriodStatement[] {
  const forms = annual ? FORMS_STATING_A_YEAR : FORMS_STATING_A_QUARTER;
  const byFiling = new Map<string, { filed: string; form: string; tokens: Map<string | null, PeriodStatement["as_filed"]> }>();
  for (const value of values) {
    if (!forms.includes(value.form) || (value.start ?? null) !== start || value.end !== end) continue;
    const filing = byFiling.get(value.accn) ?? { filed: value.filed, form: value.form, tokens: new Map() };
    filing.tokens.set(statedToken(value), value.scale && value.val_token !== undefined ? { token: value.val_token, scale: value.scale } : undefined);
    byFiling.set(value.accn, filing);
  }
  return [...byFiling].flatMap(([accession, { filed, form, tokens }]) => {
    const [[token, as_filed] = [null, undefined], ...others] = tokens;
    return others.length > 0 || token === null ? [] : [{ accession, filed, form, token, ...(as_filed ? { as_filed } : {}) }];
  }).sort((left, right) => left.filed.localeCompare(right.filed) || left.accession.localeCompare(right.accession));
}

// A value's figure as the walk compares it: its token, times the scale a count filed without one is read at (#932).
function statedToken(value: Pick<SecConceptValue, "val_token" | "scale">): string | null {
  return value.val_token === undefined ? null : atScale(value.val_token, value.scale?.factor ?? "1");
}

// An SEC fact's scale is 1 or the power of ten a count is read at.
function atScale(token: string, factor: string): string {
  if (factor === "1") return token;
  const zeros = /^10+$/u.test(factor) ? factor.length - 1 : null;
  const parsed = parseFinancialDecimal(token);
  if (zeros === null || !parsed.ok) throw new Error(`sec_edgar: ${token} at scale ${factor} is not a filed figure at a power of ten`);
  return canonicalDecimalString({ coefficient: parsed.value.coefficient, scale: parsed.value.scale - zeros });
}

/** A filing's line in the metric's reviewed concept, at that filing's rounding, for the period (term null) or one of a derived quarter's inputs. */
type RescopedLine = LaterStatement & Readonly<{ rounding: number | null; term: number | null }>;

/**
 * A filing's capex is its PP&E line when it states one, as extraction reads it
 * (US_GAAP_TO_METRIC_KEY's order). So for an original in a scoped concept
 * (secConceptScope), each filing's line in the metric's reviewed concept states
 * the period, or a derived quarter's input, in another scope. An input's own
 * filing is left out: its derivation already read that filing in this concept.
 */
function reviewedLines(
  usGaap: Readonly<Record<string, SecConcept>>,
  original: SecOriginal,
  concept: string,
  unit: string,
  roundingsOf: (values: ReadonlyArray<SecConceptValue>) => FilingRoundings,
): RescopedLine[] {
  const reviewed = SEC_CERTIFIED_CONCEPTS[original.metric_key];
  if (reviewed === undefined || secConceptScope(original.metric_key, concept) === null) return [];
  const values = usGaap[reviewed]?.units?.[unit] ?? [];
  const roundings = roundingsOf(values);
  const line = (term: number | null, input?: DerivationTerm) => (statement: PeriodStatement): RescopedLine =>
    ({ ...statement, concept: reviewed, unit, rounding: roundings.get(statement.accession) ?? null, term, ...(input ? { input } : {}) });
  return [
    ...periodStatements(values, original.period_start, original.period_end, original.fiscal_period === "FY").map(line(null)),
    ...(original.derivation?.version === DERIVATION_PROOF_VERSION ? original.derivation.terms : []).flatMap((input, term) =>
      termStatements(values, input).filter(({ accession }) => accession !== input.source.accession).map(line(term, input))),
  ];
}

type DerivationTerm = PeriodDifferenceProofV1["terms"][number];

function termStatements(values: ReadonlyArray<SecConceptValue>, term: DerivationTerm): PeriodStatement[] {
  return periodStatements(values, term.start, term.end, term.span === "fiscal_year").filter(({ filed }) => filed >= term.source.filed);
}

/** The dates two filings state one figure differently, beyond rounding. Accession order is not filing order, so nothing tells which stands. */
function unorderedDates(statementLists: ReadonlyArray<ReadonlyArray<PeriodStatement>>, roundings: FilingRoundings): Set<string> {
  const figure = ({ accession, token }: PeriodStatement): RoundedFigure => ({ value: token, rounding: roundings.get(accession) ?? null });
  return new Set(statementLists.flatMap((statements) => statements
    .filter((one, index) => statements.slice(index + 1).some((other) => other.filed === one.filed && sameRoundedFigure(figure(one), figure(other)) !== true))
    .map(({ filed }) => filed)));
}

/** One filing's statement of a scoped figure's period, in the scoped and the reviewed concept (#752, #758). */
type ScopedFigures = { filed: string; scoped?: RoundedFigure; reviewed?: RoundedFigure };

/** The figure a period stands at, and whether in the reviewed concept, or null once unverified. */
type Standing = Readonly<{ figure: RoundedFigure; reviewed: boolean }> | null;

/** Each date's filings of a period from the original's date on, the original included, by scope. One filing's two scopes are its own to reconcile (#731, #743). */
function scopedFiguresByDate(
  statements: ReadonlyArray<PeriodStatement>,
  lines: ReadonlyArray<RescopedLine>,
  roundings: FilingRoundings,
  originalFiled: string,
): Map<string, ScopedFigures[]> {
  const byFiling = new Map<string, ScopedFigures>();
  const of = ({ accession, filed }: PeriodStatement) => byFiling.get(accession) ?? byFiling.set(accession, { filed }).get(accession)!;
  for (const statement of statements) {
    if (statement.filed >= originalFiled) of(statement).scoped = { value: statement.token, rounding: roundings.get(statement.accession) ?? null };
  }
  for (const line of lines) if (line.term === null) of(line).reviewed = { value: line.token, rounding: line.rounding };
  return Map.groupBy(byFiling.values(), ({ filed }) => filed);
}

/** How recordSecRestatements' walk reads one filing of a stated period from where it stands. */
function read(stands: Standing, { scoped, reviewed }: ScopedFigures): Standing {
  if (stands === null || (reviewed !== undefined && sameRoundedFigure(stands.figure, reviewed) !== true)) return null;
  if (scoped === undefined || (stands.reviewed && reviewed !== undefined)) return { figure: stands.figure, reviewed: true };
  const same = sameRoundedFigure(stands.figure, scoped);
  return same === true ? { figure: stands.figure, reviewed: false } : same === false && !stands.reviewed ? { figure: scoped, reviewed: false } : null;
}

/**
 * Whether one date's filings fail to leave a period standing at one figure in
 * one scope in every order. Accession order is not filing order, so nothing
 * tells which stands (#752, #756). An order that leaves it unverified stands
 * nowhere, and the walk would store that day's filings before it as if read first.
 */
function opposed(filings: ReadonlyArray<ScopedFigures>, stands: Standing): boolean {
  if (filings.length < 2) return false;
  const [first, ...others] = orders(filings).map((order) => order.reduce(read, stands));
  return first === null || others.some((other) => other === null || other.reviewed !== first!.reviewed || sameRoundedFigure(other.figure, first!.figure) !== true);
}

// ponytail: every order, n! of a day's filings of one period, which are two or three.
function orders<T>(items: ReadonlyArray<T>): T[][] {
  return items.length <= 1 ? [[...items]] : items.flatMap((item, index) => orders(items.toSpliced(index, 1)).map((rest) => [item, ...rest]));
}

/** A later filing's statement of one of a derived quarter's inputs, by its place among the terms. */
type FiledInput = Readonly<{ term: number; statement: PeriodStatement }>;

type WalkedFiling = { filed: string; accession: string; statement: PeriodStatement | null; inputs: FiledInput[]; rescoped: RescopedLine[] };

/** What each filing states of a period and of a derived quarter's inputs, in either scope, in filing order. */
function filingsInOrder(
  statements: ReadonlyArray<PeriodStatement>,
  derivation: PeriodDifferenceProofV1 | null,
  values: ReadonlyArray<SecConceptValue>,
  rescoped: ReadonlyArray<RescopedLine>,
): WalkedFiling[] {
  const filings = new Map<string, WalkedFiling>();
  const filingOf = ({ accession, filed }: PeriodStatement) => {
    const filing = filings.get(accession) ?? { filed, accession, statement: null, inputs: [], rescoped: [] };
    filings.set(accession, filing);
    return filing;
  };
  for (const statement of statements) filingOf(statement).statement = statement;
  for (const [term, derived] of (derivation?.terms ?? []).entries()) {
    for (const statement of termStatements(values, derived)) filingOf(statement).inputs.push({ term, statement });
  }
  for (const line of rescoped) filingOf(line).rescoped.push(line);
  return [...filings.values()].sort((left, right) => left.filed.localeCompare(right.filed) || left.accession.localeCompare(right.accession));
}

/** Whether a derived quarter's inputs, as they stand, sum to a line for it within their rounding. */
function inputsGive(derivation: PeriodDifferenceProofV1, inputs: ReadonlyArray<RoundedFigure>, line: RoundedFigure): boolean {
  const sum = derivationValue({ ...derivation, terms: derivation.terms.map((term, index) => ({ ...term, raw_token: inputs[index]!.value })) });
  return sum !== null && sumWithinRounding(line, sum, inputs.map((input) => input.rounding));
}

/** Each filing's rounding of one concept and unit (filingRounding). */
type FilingRoundings = ReadonlyMap<string, number | null>;

function filingRoundings(values: ReadonlyArray<SecConceptValue>, valueKind: MetricValueKind): FilingRoundings {
  const tokens = new Map<string, string[]>();
  for (const value of values) {
    const { accn } = value;
    const val_token = statedToken(value);
    if (val_token === null) continue;
    const stated = tokens.get(accn);
    if (stated) stated.push(val_token);
    else tokens.set(accn, [val_token]);
  }
  return new Map([...tokens].map(([accn, stated]) => [accn, filingRounding(stated, valueKind)]));
}

type RestatementInput = Readonly<{
  facts: SecCompanyFacts;
  cik: number;
  issuerId: UUID;
  evidence: SecFetchEvidence;
  clock: () => Date;
}>;

type SecOriginal = {
  fact_id: string;
  metric_id: string;
  metric_key: string;
  period_kind: string;
  period_start: string | null;
  period_end: string;
  fiscal_year: number;
  fiscal_period: FiscalPeriod;
  value: string;
  unit: string;
  currency: string | null;
  scale: string;
  source_context_ref: string | null;
  as_filed_on: string | null;
  share_basis: ShareBasis;
  // A later filing's figure stands in on the same basis as the original's.
  inference: NoncontrollingInterestInferenceV1 | null;
  /** A derived quarter's proof over its inputs; null for a stated figure. */
  derivation: DerivationProofV1 | null;
  token_proof_hash: string | null;
  source_locator: string | null;
};

/** A figure as a filing states it, that filing's rounding, and the filing date whose split basis it is on: null for a value splits do not move. */
type StatedFigure = RoundedFigure & Readonly<{ as_filed_on: string | null }>;

type LaterRelation = "economic_restatement" | "unverified_restatement";

/**
 * How a later filing's figure for a period relates to the one that stands, null
 * when it is the same figure at the coarser of their filings' roundings. A
 * difference only a filing too short to show its rounding could hide is unverified.
 * An as-filed figure is compared on the listing's splits between the two filing
 * dates, so an equal one across a split has changed. Without those splits on file
 * an equal figure is the same one and any other is unverified.
 */
async function laterRelation(
  metricKey: string,
  standing: StatedFigure,
  later: StatedFigure,
  splitsOn: (date: string) => Promise<SubjectSplitHistory>,
): Promise<LaterRelation | null> {
  const same = sameRoundedFigure(standing, later);
  if (standing.as_filed_on === null || later.as_filed_on === null) return same === true ? null : same === false ? "economic_restatement" : "unverified_restatement";
  const history = await splitsOn(later.as_filed_on);
  if (history.status !== "ok" || !splitHistoryCovers(history.checked_at, later.as_filed_on, history.timezone)) return same === true ? null : "unverified_restatement";
  const definition = resolveMetricDefinition(metricKey);
  const explained = definition === null ? null : explainedBySplits({
    earlier: { ...standing, as_filed_on: standing.as_filed_on },
    later: { ...later, as_filed_on: later.as_filed_on },
    value_kind: definition.value_kind,
    splits: history.splits,
  });
  return explained === true ? null : explained === false ? "economic_restatement" : "unverified_restatement";
}

/**
 * A later filing's statement of an original's period, or, for a derived quarter
 * whose `input` it changes, of that input alone.
 */
type LaterStatement = PeriodStatement & Readonly<{
  concept: string;
  unit: string;
  input?: DerivationTerm;
  /** For a change of scope only: the statement whose figure it repeats within rounding and stores, or the original (#752, #758). */
  stands?: LaterStatement | "original";
}>;

/**
 * Stores a later filing's statement of an original's period on the restating
 * filing's source, unless that filing's statement is already stored. A changed
 * input says nothing of the quarter's own figure, so its row keeps the standing
 * figure and that figure's proof, and locates the input. Selection never binds
 * it: it only makes as_restated a gap from that filing on.
 */
async function storeLaterStatement(
  db: FundamentalsQueryExecutor,
  input: RestatementInput,
  memo: { sources: Map<string, UUID>; published: Set<string> },
  original: SecOriginal,
  later: LaterStatement,
  relation: LaterRelation,
  // The filing's statement is stored with this relation: only its source and publication are refreshed.
  alreadyStored: boolean,
): Promise<void> {
  const asOf = input.evidence.completed_at;
  let sourceId = memo.sources.get(later.accession);
  if (sourceId === undefined) {
    sourceId = await upsertSecFilingSource(db, secFilingSource(input.cik, later.accession, asOf));
    memo.sources.set(later.accession, sourceId);
  }
  // The restating filing need not be the one this ingest is for; this
  // download listing it proves it was public by the download's completion,
  // and an earlier download may be the tighter proof of a row already stored.
  if (!memo.published.has(later.accession)) {
    await recordSecFetchPublication(db, { sourceId, accessionNumber: later.accession, evidence: input.evidence });
    memo.published.add(later.accession);
  }
  if (alreadyStored) return;
  const sourceToken = (statement: LaterStatement): SecSourceToken => ({
    token: statement.as_filed?.token ?? statement.token,
    concept: statement.concept,
    unit: statement.unit,
    accn: statement.accession,
    form: statement.form,
    filed: statement.filed,
    start: statement.input ? statement.input.start : original.period_start,
    end: statement.input ? statement.input.end : original.period_end,
  });
  // A statement's own token, at the scale it is read at (#932).
  const proven = (statement: LaterStatement) => {
    const token = sourceToken(statement);
    return { value: token.token, scale: statement.as_filed?.scale.factor ?? "1", proof: secTokenProofHash(input.cik, token), locator: secTokenLocator(input.cik, token), as_filed: statement.as_filed };
  };
  // A changed input stores the figure that stands with its proof, and locates
  // the input. A change of scope stores the figure that stands, proved and
  // located in the filing that states it.
  const stored = later.stands === "original"
    ? { value: original.value, scale: original.scale, proof: original.token_proof_hash!, locator: original.source_locator!, as_filed: undefined }
    : later.stands ? proven(later.stands)
    : later.input ? { ...proven(later), value: original.value, scale: original.scale, proof: original.token_proof_hash!, as_filed: undefined }
    : proven(later);
  const inserted = await db.query<{ fact_id: string }>(
    `insert into facts (
       subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period,
       value_num, unit, currency, scale, as_of, reported_at, observed_at, source_id, method, definition_version,
       verification_status, freshness_class, coverage_level, confidence, supersedes, quality_flags
     ) values (
       'issuer', $1, $2, $3, $4, $5, $6, $17, $7, $8, $9, $10, $11, $15, $12, $13, 'restated', 1,
       'authoritative', 'filing_time', 'full', 1, $14, $16::jsonb
     )
     on conflict do nothing
     returning fact_id::text as fact_id`,
    [
      input.issuerId, original.metric_id, original.period_kind, original.period_start, original.period_end, original.fiscal_year,
      stored.value, original.unit, original.currency, stored.scale, asOf, input.clock().toISOString(), sourceId, original.fact_id,
      later.filed,
      JSON.stringify([original.inference, secConceptScope(original.metric_key, later.concept), stored.as_filed ? shareCountScale(later.concept, stored.as_filed.scale) : null].filter((flag) => flag !== null)),
      original.fiscal_period,
    ],
  );
  const factId = inserted.rows[0]?.fact_id;
  if (!factId) return;
  await recordFactPrecisionAttestation(db, {
    fact_id: factId,
    precision_class: "source_token_preserved",
    raw_token: stored.value,
    token_proof_hash: stored.proof,
    source_locator: stored.locator,
    validation_method: later.input ? "sec_companyfacts_changed_input.v1" : later.stands ? "sec_companyfacts_rescoped_figure.v1" : "sec_companyfacts_lossless_json.v1",
  });
  await recordFactFinancialContext(db, {
    fact_id: factId,
    context_version: SEC_CONTEXT_VERSION,
    period_type: original.period_start === null ? "instant" : "duration",
    dimension_scope: "consolidated",
    dimension_members: [],
    reporting_basis: "as_restated",
    ...(original.as_filed_on === null ? { adjustment_basis: "unadjusted" } : { adjustment_basis: "as_filed", as_filed_on: later.filed }),
    share_basis: original.share_basis,
    fiscal_calendar_version: "sec_filer_fiscal_year.v1",
    disclosure_relation: relation,
    source_context_ref: stored.locator,
  });
}

async function loadLatestFiscalYear(
  db: FundamentalsQueryExecutor,
  issuerId: UUID,
  cutoff?: string,
): Promise<{ fiscal_year: number } | null> {
  const result = await db.query<{ fiscal_year: number }>(
    `select max(f.fiscal_year)::int as fiscal_year
       from facts f
       join metrics m on m.metric_id = f.metric_id
      where f.subject_kind = 'issuer'
        and f.subject_id = $1
        and f.period_kind = 'fiscal_y'
        and f.fiscal_period = 'FY'
        and f.method = 'reported'
        and ${cutoff === undefined ? factActiveSql("f") : factKnownAtSql("f", "$2::timestamptz")}
        and m.metric_key = 'revenue'`,
    cutoff === undefined ? [issuerId] : [issuerId, cutoff],
  );
  const fiscalYear = result.rows[0]?.fiscal_year;
  return typeof fiscalYear === "number" ? { fiscal_year: fiscalYear } : null;
}

function periodKindFor(fiscalPeriod: FiscalPeriod): PeriodKind {
  return fiscalPeriod === "FY" ? "fiscal_y" : "fiscal_q";
}

// pg reads a date column as local midnight, so its calendar date is the local
// one: toISOString would shift it a day east of UTC.
function dateString(value: Date | string | null): string | null {
  if (value === null) return null;
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return value.slice(0, 10);
}

function isoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function unitClassFor(unit: string): MetricDefinition["unit_class"] {
  if (unit === "shares" || unit === "count") return "count";
  return "currency";
}
