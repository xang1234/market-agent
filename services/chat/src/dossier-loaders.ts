// The Company Dossier's reads: official data only, no
// model call. Every query reads at the turn's cutoff ($as_of, never now()),
// sees only sources public or the user's own, and follows a merged issuer to
// the one kept (current_issuer_id). A section whose read fails is
// read_failed with its cause, so it never reads as "none on file"; a lost
// connection still throws, since then no section can be read.

import { guidanceRecord, type StoredFigure, type StoredRelease } from "../../evidence/src/guidance-record.ts";
import { citableClaimSql } from "../../evidence/src/citable-claim.ts";
import type { EventType } from "../../evidence/src/event-repo.ts";
import { factActiveSql, factKnownAtSql, factVisibleAtSql } from "../../evidence/src/fact-activity.ts";
import { loadLatestFilingClaims, loadMultiPeriodClaimEvidence } from "../../evidence/src/local-runtime-evidence.ts";
import { loadNonGaapHistory, type NonGaapHistory } from "../../evidence/src/non-gaap-history.ts";
import { sourceDisclosure } from "../../evidence/src/source-disclosure.ts";
import { CONCEPT_SCOPE_KINDS, isConceptScopeKind, qualityFlagPath, type ConceptScopeV1 } from "../../financial-core/src/contracts.ts";
import { BALANCE_COMPONENTS, FINANCE_LEASE_KEYS, resolveMetricDefinition } from "../../financial-core/src/definitions.ts";
import { derivationIssue } from "../../financial-core/src/derivation.ts";
import { conservativeAvailability, localDateOf, publicAtCutoff, type PublicationTiming } from "../../financial-core/src/public-time.ts";
import { compareRationals } from "../../financial-core/src/rational.ts";
import { splitReferenceDate } from "../../financial-core/src/split-adjustment.ts";
import { MISLABELED_POLYGON_RANGE_SQL } from "../../market/src/cache-repository.ts";
import { readPriceObservations } from "../../market/src/price-observations.ts";
import { selectPrice } from "../../market/src/select-price.ts";
import { loadSubjectSplitHistory, type SubjectSplitHistory } from "../../market/src/split-history.ts";
import { completedSessionsEnd, dailyBarSessionDate, isCompletedSession, isCurrentEnd, lastRegularSessionDate, sessionDate, shiftDate } from "../../market/src/ytd-window.ts";
import { isDatabaseError } from "../../shared/src/database-error.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import {
  buildTurnDossier,
  CONSENSUS_BASELINE_DAYS,
  CONSENSUS_CHANGE_DAYS,
  rational,
  type BalanceComponentPresence,
  type BalanceFaceRead,
  type ClaimRow,
  type CompanyRead,
  type ConsensusRow,
  type FactPeriodKind,
  type FactRow,
  type GuidanceRead,
  type HolderRow,
  type InsiderRow,
  type PerfRead,
  type PriceSectionStatus,
  type Profile,
  type SectionStatus,
  type SegmentFactRow,
  type TurnDossier,
} from "./dossier.ts";
import { loadPricePerformance, perfDisclosureBlocks, priceFigures } from "./perf-block.ts";
import { OWN_LOW_YEARS, type DailyClose } from "./floor-math.ts";
import type { ReactionInputs } from "./lookback.ts";
import { BENCHMARK_SYMBOL, type MarketBarsRead, type StoredDailyBars } from "./market-structure-section.ts";
import type { FilingForm, StoredFiling } from "./filing-text.ts";
import { PRICE_MOVE_YEARS, yearsBefore, type WindowClose } from "./price-move.ts";
import { BAR_HISTORY_YEARS } from "./ytd-hydration.ts";

export type IssuerRead = Readonly<{ issuer_id: string; as_of: string; user_id: string | null; listing_id?: string | null }>;

const DAY_MS = 86_400_000;
const INSIDER_MATERIAL_USD = 100_000;
const LOOKBACK_DAYS = 365;
export const CONSENSUS_DAYS = 7;
const CONSENSUS_HISTORY_DAYS = CONSENSUS_DAYS + Math.max(...CONSENSUS_CHANGE_DAYS) + CONSENSUS_BASELINE_DAYS;
const LIST_LIMIT = 20;
const HOLDERS_SHOWN = 10;
const EXPLAINED_QUARTERS = 8;
const EXPLANATIONS_PER_QUARTER = 3;
// Ten fiscal years for the lookback (#931), and the balance sheet a year before the earliest that its ROIC averages.
const FACT_HISTORY_DAYS = 11 * 366;

export const DOSSIER_METRICS = [
  "revenue", "gross_profit", "operating_income", "net_income", "net_income_consolidated", "operating_cash_flow", "capex",
  "stock_based_compensation", "stock_based_compensation_expense", "eps_diluted", "weighted_average_diluted_shares", "shares_outstanding",
  "income_tax_expense", "pretax_income", "pretax_income_before_equity_method", "total_equity", "dividends_paid", "share_repurchases",
  "interest_expense", "depreciation_and_amortization",
  ...BALANCE_COMPONENTS.map((component) => component.metric_key), ...FINANCE_LEASE_KEYS, "total_debt",
  // The accounting quality section's lines (accounting-quality.ts).
  "cost_of_revenue", "research_and_development", "sga_expense", "acquisitions_cash", "accounts_receivable", "inventory", "accounts_payable", "deferred_revenue",
  "remaining_performance_obligations", "goodwill", "intangible_assets", "ppe_net", "preferred_stock", "noncontrolling_interest",
  "operating_lease_liabilities", "total_assets",
];

const TEN_K_PREDICATES = ["business.description", "business.products", "business.customers", "business.competition", "risk.factor"];

// Connection-class failures (SQLSTATE 08, 57P0x shutdowns, socket errnos, pg's code-less ones): the pool is down, so nothing can be read.
function isConnectionLoss(error: unknown): boolean {
  if (!isDatabaseError(error)) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code !== "string" || code.startsWith("08") || code.startsWith("57P") || !/^[0-9A-Z]{5}$/u.test(code);
}

/** A section's read: its failure as read_failed with its cause; a lost connection and a bug still throw. */
async function section<S extends SectionStatus<unknown> | PriceSectionStatus>(read: () => Promise<S>): Promise<S | Readonly<{ status: "read_failed"; reason: string }>> {
  try {
    return await read();
  } catch (error) {
    if (!isDatabaseError(error) || isConnectionLoss(error)) throw error;
    const code = (error as { code?: string }).code;
    return { status: "read_failed", reason: `the read failed${code ? ` (SQLSTATE ${code})` : ""}` };
  }
}

const listed = <T>(rows: ReadonlyArray<T>): SectionStatus<ReadonlyArray<T>> => (rows.length === 0 ? { status: "not_on_file" } : { status: "ok", data: rows });
const utcDate = (instant: string) => new Date(instant).toISOString().slice(0, 10);
const daysBefore = (instant: string, days: number) => new Date(Date.parse(instant) - days * DAY_MS).toISOString().slice(0, 10);
const iso = (value: Date | string) => (value instanceof Date ? value : new Date(value)).toISOString();

// ---------------------------------------------------------------------------
// The dossier

export type TurnDossierInput = Readonly<{
  issuer_ids: ReadonlyArray<string>;
  // Preferred listing per issuer when the user named a specific share class (e.g. GOOGL vs GOOG).
  listing_ids?: Readonly<Record<string, string>>;
  as_of: string;
  user_id: string | null;
  // The answer's snapshot, which the price chart is sealed into.
  snapshot_id: string;
  // The frozen data modes (frozenDataMode): their year-to-date window is charted whatever its age.
  frozen_prices?: boolean;
}>;

// A pg Pool (identifiable by numeric totalCount) runs queries concurrently across pooled clients;
// a single PoolClient warns in pg@8 and errors in pg@9 if queried concurrently, so its reads queue.
const canParallelize = (db: QueryExecutor): boolean => typeof (db as { totalCount?: unknown }).totalCount === "number";

/** db, or for one client a view of it that runs one query at a time, so callers may read concurrently. */
export function concurrentReads(db: QueryExecutor): QueryExecutor {
  if (canParallelize(db)) return db;
  let tail: Promise<unknown> = Promise.resolve();
  return {
    query: (text, values) => {
      const run = tail.then(() => db.query(text, values));
      tail = run.catch(() => undefined);
      return run;
    },
  } as QueryExecutor;
}

/** Every named company's dossier, read at the cutoff, companies in the order named. */
export async function loadTurnDossier(db: QueryExecutor, input: TurnDossierInput): Promise<TurnDossier> {
  const dossier = buildTurnDossier({ as_of: input.as_of, companies: await loadCompanyReads(db, input) });
  // One disclosure covers every chart of a snapshot (perf-block.ts), so it is built once, for all of them.
  const charts = dossier.chart_blocks.filter((block) => block.kind === "perf_comparison");
  return charts.length === 0 ? dossier : { ...dossier, chart_blocks: [...charts, ...perfDisclosureBlocks(...charts)] };
}

/** Each named company's reads at the cutoff, in the order named, for a dossier to build or extend (extendTurnDossier). */
export async function loadCompanyReads(db: QueryExecutor, input: TurnDossierInput): Promise<CompanyRead[]> {
  const reader = concurrentReads(db);
  const issuerIds = [...new Set(input.issuer_ids)];
  const shared = issuerIds.length >= 2 ? sharedYtdChart(reader, input, issuerIds) : null;
  const reads = await Promise.all(issuerIds.map((issuer_id, index) =>
    loadCompanyRead(reader, { issuer_id, as_of: input.as_of, user_id: input.user_id, listing_id: input.listing_ids?.[issuer_id] ?? input.listing_ids?.[issuer_id.toLowerCase()] ?? null }, input, shared && { ...shared, index }),
  ));
  // The one chart drew every company: each read already holds its part.
  if (shared && (await shared.chart) !== null) return reads;
  return combineYtdCharts(reader, reads, input);
}

type SharedChart = Readonly<{ block: Record<string, unknown>; first: number; members: ReadonlySet<number> }>;
type SharedYtd = Readonly<{ listed: (index: number, listing: Listing | null) => void; chart: Promise<SharedChart | null> }>;

// A turn naming two or more companies draws their year-to-date returns as one
// chart, read once every company's listing is known. Null when it draws no
// chart: each company then reads its own, and combineYtdCharts joins those it can.
function sharedYtdChart(db: QueryExecutor, turn: TurnDossierInput, issuerIds: ReadonlyArray<string>): SharedYtd {
  const listings = new Array<Listing | null | undefined>(issuerIds.length);
  let waiting = issuerIds.length;
  let allListed!: () => void;
  const ready = new Promise<void>((resolve) => { allListed = resolve; });
  const chart = ready.then(async (): Promise<SharedChart | null> => {
    const seen = new Set<string>();
    const charted = listings.flatMap((listing, index) => (listing && !seen.has(listing.id) && seen.add(listing.id) ? [{ index, listing }] : []));
    if (charted.length < 2) return null;
    const block = await loadPricePerformance(db, {
      listings: charted.map((entry) => entry.listing),
      snapshotId: turn.snapshot_id,
      asOf: turn.as_of,
      userId: turn.user_id,
      period: "ytd",
      scope: `dossier:multi:${charted.map((entry) => issuerIds[entry.index]).join(",")}:`,
      ...(turn.frozen_prices ? { frozenPrices: true } : {}),
    });
    return block.kind === "perf_comparison" ? { block, first: charted[0]!.index, members: new Set(charted.map((entry) => entry.index)) } : null;
  }).catch((error: unknown) => {
    // A failed read draws no shared chart: each company reads its own, and reports its own failure.
    if (!isDatabaseError(error) || isConnectionLoss(error)) throw error;
    console.warn("[chat] the turn's shared YTD chart could not be read; each company reads its own", error);
    return null;
  });
  return {
    listed: (index, listing) => {
      if (listings[index] !== undefined) return;
      listings[index] = listing;
      if (--waiting === 0) allListed();
    },
    chart,
  };
}

// When two or more companies have YTD charts in the same turn, replace their separate single-line
// charts with one combined multi-company perf_comparison block so comparisons render side by side.
async function combineYtdCharts(db: QueryExecutor, reads: ReadonlyArray<CompanyRead>, turn: TurnDossierInput): Promise<CompanyRead[]> {
  const seenListings = new Set<string>();
  const charted = reads.flatMap((read, index) => {
    const profile = read.profile.status === "ok" ? read.profile.data : null;
    if (!profile?.listing_id || seenListings.has(profile.listing_id) || read.perf.status !== "ok" || read.perf.data.chart_blocks.length === 0) return [];
    seenListings.add(profile.listing_id);
    return [{ index, listing: { id: profile.listing_id, label: read.company, ...(profile.listing_timezone ? { timezone: profile.listing_timezone } : {}) } }];
  });
  if (charted.length < 2) return [...reads];
  const combined = await loadPricePerformance(db, {
    listings: charted.map((entry) => entry.listing),
    snapshotId: turn.snapshot_id,
    asOf: turn.as_of,
    userId: turn.user_id,
    period: "ytd",
    scope: `dossier:multi:${charted.map((entry) => reads[entry.index]!.issuer_id).join(",")}:`,
    ...(turn.frozen_prices ? { frozenPrices: true } : {}),
  });
  if (combined.kind !== "perf_comparison") return [...reads];
  const allFigures = priceFigures(combined, "ytd");
  const byIndex = new Map(charted.map((entry, pos) => [entry.index, { label: entry.listing.label, first: pos === 0 }]));
  return reads.map((read, index) => {
    const entry = byIndex.get(index);
    if (!entry || read.perf.status !== "ok") return read;
    return {
      ...read,
      perf: {
        status: "ok",
        data: {
          ...read.perf.data,
          chart_blocks: entry.first ? [combined] : [],
          figures: allFigures.filter((figure) => figure.company === entry.label),
        },
      },
    };
  });
}

// Each read starts once what it needs is known: splits, price and performance
// once the profile names the listing, the quarters' explanations once the facts
// name the quarters, and the rest at once.
async function loadCompanyRead(db: QueryExecutor, read: IssuerRead, turn: TurnDossierInput, shared: (SharedYtd & { index: number }) | null): Promise<CompanyRead> {
  const profileRead = section(() => loadIssuerProfile(db, read));
  const factsRead = section(async () => listed(await loadIssuerFacts(db, read)));
  const listingRead = profileRead.then((profile): { company: string; listing: Listing | null } => {
    const known = profile.status === "ok" ? profile.data : null;
    const company = known?.ticker ?? known?.legal_name ?? `issuer:${read.issuer_id.slice(0, 8)}`;
    return { company, listing: known?.listing_id && known.listing_timezone ? { id: known.listing_id, label: company, timezone: known.listing_timezone } : null };
  });
  if (shared) listingRead.then(({ listing }) => shared.listed(shared.index, listing), () => shared.listed(shared.index, null));
  const splitsRead = listingRead.then(({ listing }) => section(async (): Promise<SectionStatus<SubjectSplitHistory>> => {
    const splitSubject = read.listing_id && listing?.id === read.listing_id
      ? { kind: "listing" as const, id: listing.id }
      : { kind: "issuer" as const, id: read.issuer_id };
    return { status: "ok", data: await loadSubjectSplitHistory(db, splitSubject, read.as_of) };
  }));
  const priceRead = Promise.all([listingRead, splitsRead]).then(([{ listing }, history]) => (listing === null
    ? { status: "not_on_file" } as const
    : section(() => loadLatestPrice(db, read, listing, turn.frozen_prices ?? false, history.status === "ok" ? history.data : undefined))));
  const [{ company, listing }, profile, facts, splits, price, window_closes, daily_closes, perf, filing_claims, balance_presence, balance_faces, segments, guidance, non_gaap, insiders, holders, events, consensus, earnings, market_bars] = await Promise.all([
    listingRead,
    profileRead,
    factsRead,
    splitsRead,
    priceRead,
    Promise.all([listingRead, priceRead]).then(([{ listing }, latest]) => (listing === null || latest.status !== "ok"
      ? { status: "not_on_file" } as const
      : section(async (): Promise<SectionStatus<ReadonlyArray<WindowClose>>> => ({ status: "ok", data: await loadWindowCloses(db, read, listing, latest.data.trade_date) })))),
    Promise.all([listingRead, priceRead]).then(([{ listing }, latest]) => (listing === null || latest.status !== "ok"
      ? { status: "not_on_file" } as const
      : section(async (): Promise<SectionStatus<ReadonlyArray<DailyClose>>> => ({ status: "ok", data: await loadDailyCloses(db, read, listing, latest.data.trade_date) })))),
    listingRead.then(({ listing }) => (listing === null
      ? { status: "not_on_file" } as const
      : section(() => loadPerformance(db, read, listing, turn, shared && shared.chart.then((chart) => ({ chart, index: shared.index })))))),
    section(async () => listed(await loadFilingClaims(db, read, factsRead.then((read) => (read.status === "ok" ? latestQuarterEnds(read.data) : []))))),
    section(async (): Promise<SectionStatus<BalanceComponentPresence>> => ({ status: "ok", data: await loadBalanceComponentPresence(db, read) })),
    section(async (): Promise<SectionStatus<ReadonlyArray<BalanceFaceRead>>> => ({ status: "ok", data: await loadBalanceFaceReads(db, read) })),
    section(async (): Promise<SectionStatus<SegmentReads>> => ({ status: "ok", data: await loadIssuerSegments(db, read) })),
    section(() => loadIssuerGuidance(db, read)),
    section(async (): Promise<SectionStatus<NonGaapHistory>> => {
      const history = await loadNonGaapHistory(db, read);
      return history.quarters.length === 0 ? { status: "not_on_file" } : { status: "ok", data: history };
    }),
    section(async () => listed(await loadIssuerInsiders(db, read))),
    section(async () => listed(await loadIssuerHolders(db, read))),
    section(async () => listed(await loadIssuerEvents(db, read))),
    section(async () => listed(await loadIssuerConsensus(db, read))),
    listingRead.then(({ listing }) => (listing === null
      ? { status: "not_on_file" } as const
      : section(async (): Promise<SectionStatus<ReactionInputs>> => ({ status: "ok", data: await loadEarningsReactionInputs(db, read, listing) })))),
    listingRead.then(({ listing }) => (listing === null ? { status: "not_on_file" } as const : section(() => loadMarketBars(db, read, listing)))),
  ] as const);
  return {
    issuer_id: read.issuer_id,
    company,
    profile,
    facts,
    balance_presence,
    balance_faces,
    ...segmentSections(segments),
    price,
    splits: splits.status === "ok" ? splits.data : null,
    perf,
    guidance,
    non_gaap,
    insiders,
    holders,
    events,
    filing_claims,
    consensus,
    window_closes,
    daily_closes,
    earnings,
    market_bars,
  };
}

function latestQuarterEnds(rows: ReadonlyArray<FactRow>): string[] {
  const ends = rows.filter((row) => row.period_kind === "fiscal_q" && row.metric_key === "revenue" && row.period_end !== null).map((row) => row.period_end!);
  return [...new Set(ends)].sort((a, b) => b.localeCompare(a)).slice(0, EXPLAINED_QUARTERS);
}

// ---------------------------------------------------------------------------
// Profile and facts

export async function loadIssuerProfile(db: QueryExecutor, read: IssuerRead): Promise<SectionStatus<Profile>> {
  return (await loadIssuerProfiles(db, [read]))[0]!;
}

/** loadIssuerProfile for several issuers in one query, in the order given. */
export async function loadIssuerProfiles(db: QueryExecutor, reads: ReadonlyArray<IssuerRead>): Promise<Array<SectionStatus<Profile>>> {
  if (reads.length === 0) return [];
  const { rows } = await db.query<Omit<Profile, "exchange"> & { mic: string | null; n: string }>(
    `select r.n::text as n, i.legal_name, i.cik, i.sector, i.industry,
            l.listing_id::text as listing_id, l.ticker, l.mic, l.timezone as listing_timezone
       from unnest($1::uuid[], $2::timestamptz[], $3::uuid[]) with ordinality as r(id, as_of, listing_id, n)
       join issuers i on i.issuer_id = current_issuer_id(r.id)
       left join lateral (
         select l.* from instruments n join listings l on l.instrument_id = n.instrument_id
          where n.issuer_id = any(issuer_family_ids(i.issuer_id)) and n.asset_type = 'common_stock'
            and (l.active_from is null or l.active_from <= r.as_of)
            and (l.active_to is null or l.active_to > r.as_of)
          order by case when r.listing_id is not null and l.listing_id = r.listing_id then 0 else 1 end, l.ticker, l.listing_id
          limit 1
       ) l on true`,
    [reads.map((read) => read.issuer_id), reads.map((read) => read.as_of), reads.map((read) => read.listing_id ?? null)],
  );
  const byIndex = new Map(rows.map(({ n, mic, ...profile }) => [Number(n) - 1, { ...profile, exchange: mic }]));
  return reads.map((_, index) => {
    const profile = byIndex.get(index);
    return profile === undefined ? { status: "not_on_file" } : { status: "ok", data: profile };
  });
}

type FactDbRow = Omit<FactRow, "as_of" | "reported_at" | "concept_scopes" | "coverage_level" | "adjustment_basis" | "as_filed_on"> & {
  as_of: Date;
  reported_at: Date | null;
  concept_scope: string | null;
  coverage_level: string;
  adjustment_basis: string | null;
  as_filed_on: string | null;
  has_context: boolean;
  dimension_scope: string | null;
  supersedes: string | null;
  disclosure_relation: string | null;
  raw_value_text: string;
  precision_class: string | null;
  token_proof_hash: string | null;
  derivation: unknown;
  publication: ReadonlyArray<PublicationTiming>;
  active: boolean;
  eligible: boolean;
};

type DisclosureLink = Pick<FactDbRow, "fact_id" | "supersedes" | "disclosure_relation">;
type FactAncestryRow = DisclosureLink & Pick<FactDbRow, "value" | "reported_at" | "as_of" | "publication">;

const ISO_UTC = `'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;

const PUBLICATION_LATERAL_SQL = `left join lateral (
         select jsonb_agg(jsonb_build_object(
                  'available_not_before', to_char(p.available_not_before at time zone 'UTC', ${ISO_UTC}),
                  'available_no_later_than', to_char(p.available_no_later_than at time zone 'UTC', ${ISO_UTC}),
                  'timing_precision', p.timing_precision,
                  'source_timezone', p.source_timezone)
                  order by p.available_no_later_than, p.attestation_id) as publication
           from current_source_publication_attestations p
           left join documents d on d.document_id = p.document_id
          where p.source_id = f.source_id
            and p.source_version_hash = normalized_content_hash(s.content_hash)
            and (p.document_id is null or d.deleted_at is null)
       ) pub on true`;

const FACT_COLUMNS = `f.fact_id::text as fact_id, f.source_id::text as source_id, m.metric_key, f.period_kind,
            f.period_start::text as period_start, f.period_end::text as period_end, f.fiscal_year, f.fiscal_period,
            (f.value_num * f.scale)::text as value, f.unit, f.currency, f.as_of, f.reported_at,
            f.coverage_level::text as coverage_level, ctx.adjustment_basis as adjustment_basis, ctx.as_filed_on::text as as_filed_on,
            ctx.fact_id is not null as has_context, ctx.dimension_scope as dimension_scope,
            f.supersedes::text as supersedes, ctx.disclosure_relation as disclosure_relation,
            f.value_num::text as raw_value_text, prec.precision_class, prec.token_proof_hash, prec.derivation,
            coalesce(pub.publication, '[]'::jsonb) as publication,
            jsonb_path_query_first(f.quality_flags, '${qualityFlagPath(CONCEPT_SCOPE_KINDS)}')->>'kind' as concept_scope`;

// A fact is precise when it has a current non-legacy_unverified
// precision attestation whose raw token, proof hash, and attested value/scale match the stored fact.
const PRECISION_ELIGIBLE_SQL = `prec.precision_attestation_id is not null
        and prec.precision_class <> 'legacy_unverified'
        and prec.raw_token is not null
        and prec.token_proof_hash is not null
        and prec.value_text is not null
        and prec.scale_text is not null
        and f.value_num = prec.value_text::numeric
        and f.scale = prec.scale_text::numeric
        and ((prec.precision_class = 'derived_from_source_tokens') = (prec.derivation is not null))`;

// One fact per metric and period: authoritative first, then the latest known, then by id.
const FACT_PRIORITY = `case f.verification_status when 'authoritative' then 0 when 'corroborated' then 1 else 2 end, f.as_of desc, f.observed_at desc, f.fact_id`;

const OPTIONAL_BALANCE_METRICS = [...BALANCE_COMPONENTS.filter((component) => !component.required).map((component) => component.metric_key), ...FINANCE_LEASE_KEYS];

function earliestPublicAvailability(
  proofs: ReadonlyArray<PublicationTiming>,
  cutoff: string,
): Readonly<{ status: "eligible"; upper_bound: string } | { status: "not_yet_public" | "unknown" }> {
  let best: string | null = null;
  let anyKnown = false;
  for (const proof of proofs) {
    const availability = conservativeAvailability(proof);
    if (!availability.known) continue;
    anyKnown = true;
    if (publicAtCutoff(proof, cutoff) !== "eligible") continue;
    if (best === null || Date.parse(availability.upper_bound) < Date.parse(best)) {
      best = availability.upper_bound;
    }
  }
  if (best !== null) return { status: "eligible", upper_bound: best };
  return { status: anyKnown ? "not_yet_public" : "unknown" };
}

// Currency lines the dossier reads that financial-core defines no metric for.
const UNDEFINED_CURRENCY_METRICS: ReadonlySet<string> = new Set(["total_debt", "cost_of_revenue"]);

function unitMatchesMetric(metricKey: string, unit: string, currency: string | null): boolean {
  const unitKind = UNDEFINED_CURRENCY_METRICS.has(metricKey) ? "currency" : resolveMetricDefinition(metricKey)?.unit_kind ?? null;
  if (unitKind === "currency" || unitKind === "currency_per_share") {
    return unit === unitKind && currency !== null && /^[A-Z]{3}$/u.test(currency);
  }
  if (unitKind === "shares" || unitKind === "count") return unit === unitKind;
  return false;
}

function precisionDerivationValid(row: FactDbRow): boolean {
  if (row.precision_class !== "derived_from_source_tokens") return row.derivation === null;
  if (row.derivation === null || row.period_end === null || row.fiscal_year === null) return false;
  const valueKind = resolveMetricDefinition(row.metric_key)?.value_kind ?? null;
  return derivationIssue(row.derivation, {
    value_kind: valueKind,
    source_id: row.source_id,
    token_proof_hash: row.token_proof_hash,
    value_text: row.raw_value_text,
    period: { start: row.period_start, end: row.period_end, fiscal_year: row.fiscal_year },
  }) === null;
}

function disclosureLevel(row: DisclosureLink, ancestry: ReadonlyMap<string, DisclosureLink>, seen = new Set<string>()): "original" | "restated" | "unverified" {
  const relation = row.disclosure_relation ?? "original";
  if (relation === "economic_restatement") return "restated";
  if (relation === "unverified_restatement") return "unverified";
  if (relation === "original" || row.supersedes === null || seen.has(row.fact_id)) return "original";
  const target = ancestry.get(row.supersedes);
  return target ? disclosureLevel(target, ancestry, new Set([...seen, row.fact_id])) : "original";
}

// What a restated figure was first reported as: the root of its supersession chain (#941).
function firstReported(row: FactAncestryRow, ancestry: ReadonlyMap<string, FactAncestryRow>): Pick<FactRow, "first_reported"> {
  if (disclosureLevel(row, ancestry) !== "restated") return {};
  let link = row;
  const seen = new Set<string>();
  while (link.supersedes !== null && !seen.has(link.fact_id)) {
    seen.add(link.fact_id);
    const next = ancestry.get(link.supersedes);
    if (next === undefined) return { first_reported: null };
    link = next;
  }
  return { first_reported: link.value };
}

function effectiveFiledAt(row: FactAncestryRow, ancestry: ReadonlyMap<string, FactAncestryRow>, cutoff: string, seen = new Set<string>()): number {
  if (row.disclosure_relation === "extraction_correction" && row.supersedes !== null && !seen.has(row.fact_id)) {
    const target = ancestry.get(row.supersedes);
    if (target) return effectiveFiledAt(target, ancestry, cutoff, new Set([...seen, row.fact_id]));
  }
  if (row.reported_at !== null) return Date.parse(iso(row.reported_at));
  const pub = earliestPublicAvailability(row.publication, cutoff);
  return Date.parse(pub.status === "eligible" ? pub.upper_bound : iso(row.as_of));
}

// The as_restated choice over the eligible rows, superseded or not:
// an eligible extraction correction replaces every fact its correction chain corrects, a group
// with an unverified restatement declines, the latest economic restatement wins, and conflicting
// values decline. A winner superseded by the cutoff has no citable successor, so it declines too.
function resolveFactGroup<T extends FactDbRow>(eligible: ReadonlyArray<T>, ancestry: ReadonlyMap<string, FactAncestryRow>, cutoff: string): T | null {
  if (eligible.length === 0) return null;
  const corrected = new Set<string>();
  for (const row of eligible) {
    let link: DisclosureLink | undefined = row;
    while (link?.disclosure_relation === "extraction_correction" && link.supersedes !== null && !corrected.has(link.supersedes)) {
      corrected.add(link.supersedes);
      link = ancestry.get(link.supersedes);
    }
  }
  const current = eligible.filter((row) => !corrected.has(row.fact_id));
  if (current.length === 0) return null;
  if (current.some((row) => disclosureLevel(row, ancestry) === "unverified")) return null;
  const restated = current.filter((row) => disclosureLevel(row, ancestry) === "restated");
  let disclosures: T[];
  if (restated.length > 0) {
    const latestFiled = Math.max(...restated.map((row) => effectiveFiledAt(row, ancestry, cutoff)));
    disclosures = restated.filter((row) => effectiveFiledAt(row, ancestry, cutoff) === latestFiled);
  } else {
    disclosures = current.filter((row) => disclosureLevel(row, ancestry) === "original");
  }
  if (disclosures.length === 0) return null;
  const firstValue = rational(disclosures[0]!.value);
  if (firstValue === null) return null;
  const firstCurrency = (disclosures[0]!.currency ?? "").trim().toUpperCase();
  for (let i = 1; i < disclosures.length; i += 1) {
    const candidate = disclosures[i]!;
    const candidateValue = rational(candidate.value);
    if (candidateValue === null || compareRationals(candidateValue, firstValue) !== 0) return null;
    if ((candidate.currency ?? "").trim().toUpperCase() !== firstCurrency) return null;
  }
  return disclosures.find((row) => row.active) ?? null;
}

function partitionVisibleFacts<T extends FactDbRow>(rows: ReadonlyArray<T>, cutoff: string, keyOf: (row: T) => string): { groups: Map<string, T[]>; ancestry: Map<string, FactAncestryRow> } {
  const groups = new Map<string, T[]>();
  const ancestry = new Map<string, FactAncestryRow>();
  for (const row of rows) {
    ancestry.set(row.fact_id, row);
    if (row.eligible && earliestPublicAvailability(row.publication, cutoff).status === "eligible" && precisionDerivationValid(row) && unitMatchesMetric(row.metric_key, row.unit, row.currency)) {
      const key = keyOf(row);
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }
  }
  return { groups, ancestry };
}

function factRow({
  concept_scope,
  coverage_level,
  adjustment_basis,
  as_filed_on,
  has_context: _ctx,
  dimension_scope: _dim,
  supersedes: _sup,
  disclosure_relation: _rel,
  raw_value_text: _raw,
  precision_class: _pc,
  token_proof_hash: _hash,
  derivation: _deriv,
  publication: _pub,
  active: _active,
  eligible: _eligible,
  ...row
}: FactDbRow): FactRow {
  const scopes: ConceptScopeV1["kind"][] = isConceptScopeKind(concept_scope) ? [concept_scope] : [];
  return {
    ...row,
    period_kind: row.period_kind as FactPeriodKind,
    as_of: iso(row.as_of),
    reported_at: row.reported_at === null ? null : iso(row.reported_at),
    coverage_level,
    ...(adjustment_basis !== null ? { adjustment_basis } : {}),
    ...(as_filed_on !== null ? { as_filed_on } : {}),
    ...(scopes.length > 0 ? { concept_scopes: scopes } : {}),
  };
}

/** Each 10-K's balance sheet read for lines that may hold debt, filed and read by the cutoff (#886). */
export async function loadBalanceFaceReads(db: QueryExecutor, read: IssuerRead): Promise<BalanceFaceRead[]> {
  const { rows } = await db.query<Omit<BalanceFaceRead, "reported_at" | "observed_at"> & { reported_at: Date; observed_at: Date }>(
    `select r.period_end::text as period_end, r.source_id::text as source_id, r.evidence_ref, r.evidence_hash,
            r.statement_role, r.unread_debt_lines, r.off_face_debt_lines, r.finance_lease_lines, r.unread_debt_amounts, r.liabilities_ceiling, r.failure, r.reported_at, r.observed_at
       from balance_sheet_face_reads r
       join sources s on s.source_id = r.source_id
      where r.issuer_id = any(issuer_family_ids($1::uuid))
        and r.reported_at <= $2::timestamptz
        and r.observed_at <= $2::timestamptz
        and (s.user_id is null or s.user_id = $3::uuid)
      order by r.period_end, r.reported_at, r.observed_at, r.source_id`,
    [read.issuer_id, read.as_of, read.user_id],
  );
  return rows.map(({ reported_at, observed_at, ...face }) => ({ ...face, reported_at: iso(reported_at), observed_at: iso(observed_at) }));
}

/**
 * Earliest eligible balance date across all history and dates with ineligible stored balance rows
 * known by the cutoff, so balance sums never treat an unverified missing component as zero (#792, #602).
 */
export async function loadBalanceComponentPresence(db: QueryExecutor, read: IssuerRead): Promise<BalanceComponentPresence> {
  const reader = concurrentReads(db);
  const factsRead = reader.query<DisclosureLink & {
    metric_key: string;
    period_end: string;
    has_value: boolean;
    method: string;
    verification_status: string;
    app_entitled: boolean;
    source_kind: string;
    unit: string;
    currency: string | null;
    precision_ok: boolean;
    has_context: boolean;
    dimension_scope: string | null;
    known_at_cutoff: boolean;
    present_by_cutoff: boolean;
    publication: ReadonlyArray<PublicationTiming>;
  }>(
    `select f.fact_id::text as fact_id,
            f.supersedes::text as supersedes,
            m.metric_key,
            f.period_end::text as period_end,
            f.value_num is not null as has_value,
            f.method::text as method,
            f.verification_status::text as verification_status,
            f.entitlement_channels ? 'app' as app_entitled,
            s.kind::text as source_kind,
            f.unit,
            f.currency,
            coalesce((${PRECISION_ELIGIBLE_SQL}), false) and prec.precision_class <> 'derived_from_source_tokens' as precision_ok,
            ctx.fact_id is not null as has_context,
            ctx.dimension_scope as dimension_scope,
            ctx.disclosure_relation as disclosure_relation,
            ${factKnownAtSql("f", "$4::timestamptz")} as known_at_cutoff,
            (f.reported_at is null or f.reported_at <= $4::timestamptz)
              and f.observed_at <= $4::timestamptz
              and f.as_of <= $4::timestamptz
              and f.superseded_by is null as present_by_cutoff,
            coalesce(pub.publication, '[]'::jsonb) as publication
       from facts f
       join metrics m on m.metric_id = f.metric_id
       join sources s on s.source_id = f.source_id
       left join current_fact_precision_attestations prec on prec.fact_id = f.fact_id
       left join fact_financial_contexts ctx on ctx.fact_id = f.fact_id
       ${PUBLICATION_LATERAL_SQL}
      where f.subject_kind = 'issuer'
        and f.subject_id = any(issuer_family_ids($1::uuid))
        and m.metric_key = any($2::text[])
        and f.period_kind in ('point', 'fiscal_y')
        and f.period_end is not null
        and (s.user_id is null or s.user_id = $3::uuid)`,
    [read.issuer_id, OPTIONAL_BALANCE_METRICS, read.user_id, read.as_of],
  );
  // A 10-K filed and read by the cutoff whose balance sheet has no line for the component (#807).
  const absencesRead = reader.query<{ metric_key: string; period_end: string; source_id: string; statement_role: string; evidence_ref: string; evidence_hash: string; reported_at: Date; observed_at: Date }>(
    `select m.metric_key, a.period_end::text as period_end, a.source_id::text as source_id,
            a.statement_role, a.evidence_ref, a.evidence_hash, a.reported_at, a.observed_at
       from balance_line_absences a
       join metrics m on m.metric_id = a.metric_id
       join sources s on s.source_id = a.source_id
      where a.issuer_id = any(issuer_family_ids($1::uuid))
        and m.metric_key = any($2::text[])
        and a.reported_at <= $3::timestamptz
        and a.observed_at <= $3::timestamptz
        and (s.user_id is null or s.user_id = $4::uuid)
      order by a.period_end, a.reported_at desc, a.observed_at desc, a.source_id, a.issuer_id`,
    [read.issuer_id, OPTIONAL_BALANCE_METRICS, read.as_of, read.user_id],
  );
  const [{ rows }, { rows: absences }] = await Promise.all([factsRead, absencesRead]);
  const ancestry = new Map(rows.map((row) => [row.fact_id, row]));
  const byMetric = new Map<string, { earliest_end: string | null; ineligible: Set<string> }>();
  for (const row of rows) {
    const pub = earliestPublicAvailability(row.publication, read.as_of);
    if (pub.status === "not_yet_public") continue;
    const entry = byMetric.get(row.metric_key) ?? { earliest_end: null, ineligible: new Set<string>() };
    const eligible = pub.status === "eligible"
      && row.has_value
      && row.known_at_cutoff
      && row.app_entitled
      && row.source_kind === "filing"
      && (row.method === "reported" || row.method === "extracted" || row.method === "restated")
      && (row.verification_status === "authoritative" || row.verification_status === "corroborated")
      && row.precision_ok
      && row.has_context
      && row.dimension_scope === "consolidated"
      && disclosureLevel(row, ancestry) !== "unverified"
      && unitMatchesMetric(row.metric_key, row.unit, row.currency);
    if (eligible) {
      if (entry.earliest_end === null || row.period_end < entry.earliest_end) entry.earliest_end = row.period_end;
    } else if (row.present_by_cutoff && row.source_kind === "filing" && row.app_entitled && row.dimension_scope !== "segment") {
      entry.ineligible.add(row.period_end);
    }
    byMetric.set(row.metric_key, entry);
  }
  const out: Record<string, BalanceComponentPresence[string]> = {};
  for (const metric of new Set([...byMetric.keys(), ...absences.map((row) => row.metric_key)])) {
    const entry = byMetric.get(metric);
    out[metric] = {
      earliest_end: entry?.earliest_end ?? null,
      ineligible_ends: [...(entry?.ineligible ?? [])].sort((a, b) => a.localeCompare(b)),
      absences: absences.flatMap(({ metric_key, reported_at, observed_at, ...proof }) =>
        (metric_key === metric ? [{ ...proof, reported_at: iso(reported_at), observed_at: iso(observed_at) }] : [])),
    };
  }
  return out;
}

/** The issuer's filed figures the dossier reads, known by the cutoff, precision-attested, publication-proven, consolidated, one per metric and period, from the last seven years. */
export async function loadIssuerFacts(db: QueryExecutor, read: IssuerRead): Promise<FactRow[]> {
  const { rows } = await db.query<FactDbRow>(
    `select ${FACT_COLUMNS},
            ${factActiveSql("f", "$5::timestamptz")} as active,
            coalesce((${PRECISION_ELIGIBLE_SQL})
              and (m.metric_key = 'shares_outstanding' or (ctx.fact_id is not null and ctx.dimension_scope = 'consolidated')), false) as eligible
       from facts f
       join metrics m on m.metric_id = f.metric_id
       join sources s on s.source_id = f.source_id
       left join current_fact_precision_attestations prec on prec.fact_id = f.fact_id
       left join fact_financial_contexts ctx on ctx.fact_id = f.fact_id
       ${PUBLICATION_LATERAL_SQL}
      where f.subject_kind = 'issuer'
        and f.subject_id = any(issuer_family_ids($1::uuid))
        and m.metric_key = any($2::text[])
        and f.value_num is not null
        and f.period_end is not null
        and f.period_end > $4::date
        and f.method in ('reported', 'extracted', 'restated')
        and f.verification_status in ('authoritative', 'corroborated')
        and f.entitlement_channels ? 'app'
        and s.kind = 'filing'
        and (s.user_id is null or s.user_id = $3::uuid)
        and ${factVisibleAtSql("f", "$5::timestamptz")}
      order by m.metric_key, f.period_kind, f.period_end, f.period_start,
               case when m.metric_key = 'shares_outstanding' then f.reported_at end,
               case when m.metric_key = 'shares_outstanding' then f.coverage_level end,
               ${FACT_PRIORITY}`,
    [read.issuer_id, DOSSIER_METRICS, read.user_id, daysBefore(read.as_of, FACT_HISTORY_DAYS), read.as_of],
  );
  const { groups, ancestry } = partitionVisibleFacts(rows, read.as_of, (row) =>
    row.metric_key === "shares_outstanding" ? "shares_outstanding" : `${row.metric_key}|${row.period_kind}|${row.period_end}|${row.period_start ?? ""}`);
  const shareRows = groups.get("shares_outstanding") ?? [];
  groups.delete("shares_outstanding");
  const out: FactRow[] = [];
  for (const group of groups.values()) {
    const resolved = resolveFactGroup(group, ancestry, read.as_of);
    if (resolved !== null) out.push({ ...factRow(resolved), ...firstReported(resolved, ancestry) });
  }
  if (shareRows.length > 0) {
    const shareFiledAt = (row: FactDbRow) => Date.parse(row.reported_at === null ? `${row.period_end}T00:00:00.000Z` : iso(row.reported_at));
    const latestFiled = Math.max(...shareRows.map(shareFiledAt));
    const newestFiling = shareRows.filter((row) => shareFiledAt(row) === latestFiled);
    const hasPartial = newestFiling.some((row) => row.coverage_level !== "full");
    // Multi-class partial cover counts are intentionally stored with no financial context (secCoverCount):
    // preserve them so latestShares declines with incompatible_scope rather than falling back.
    // Full cover counts must carry a verified consolidated context.
    if (hasPartial || newestFiling.every((row) => row.has_context && row.dimension_scope === "consolidated")) {
      const shareGroups = new Map<string, FactDbRow[]>();
      for (const row of newestFiling) {
        const key = `${row.period_end}|${row.period_start ?? ""}|${row.coverage_level}`;
        const list = shareGroups.get(key) ?? [];
        list.push(row);
        shareGroups.set(key, list);
      }
      const resolvedShares: FactRow[] = [];
      let shareInvalid = false;
      for (const group of shareGroups.values()) {
        const resolved = resolveFactGroup(group, ancestry, read.as_of);
        if (resolved === null) {
          shareInvalid = true;
          break;
        }
        resolvedShares.push(factRow(resolved));
      }
      if (!shareInvalid) out.push(...resolvedShares);
    }
  }
  return out;
}

export type SegmentReads = Readonly<{ revenue: SegmentFactRow[]; operating_income: SegmentFactRow[]; geographic_revenue: SegmentFactRow[] }>;

/**
 * Top-level business segments' revenue and operating income, and geographic regions' revenue, known by the cutoff,
 * precision-attested, publication-proven, one fact per segment, metric and period; each in its own list.
 */
export async function loadIssuerSegments(db: QueryExecutor, read: IssuerRead): Promise<SegmentReads> {
  const { rows } = await db.query<FactDbRow & { segment_name: string; axis: string; definition_as_of: Date }>(
    `select ${FACT_COLUMNS}, sg.name as segment_name, sg.axis, sg.definition_as_of,
            ${factActiveSql("f", "$3::timestamptz")} as active,
            coalesce((${PRECISION_ELIGIBLE_SQL}), false) as eligible
       from segments sg
       join facts f on f.subject_kind = 'segment' and f.subject_id = sg.segment_id
       join metrics m on m.metric_id = f.metric_id
       join sources s on s.source_id = f.source_id
       left join current_fact_precision_attestations prec on prec.fact_id = f.fact_id
       left join fact_financial_contexts ctx on ctx.fact_id = f.fact_id
       ${PUBLICATION_LATERAL_SQL}
      where sg.issuer_id = any(issuer_family_ids($1::uuid))
        and ((sg.axis = 'business' and m.metric_key in ('revenue', 'operating_income')) or (sg.axis = 'geography' and m.metric_key = 'revenue'))
        and sg.parent_segment_id is null
        and sg.definition_as_of <= $3::timestamptz
        and f.value_num is not null
        and f.period_end is not null
        and f.method in ('reported', 'extracted', 'restated')
        and f.verification_status in ('authoritative', 'corroborated')
        and f.entitlement_channels ? 'app'
        and s.kind = 'filing'
        and (s.user_id is null or s.user_id = $2::uuid)
        and ${factVisibleAtSql("f", "$3::timestamptz")}
      order by sg.axis, m.metric_key, sg.name, f.period_kind, f.period_end, f.period_start, sg.definition_as_of desc, ${FACT_PRIORITY}`,
    [read.issuer_id, read.user_id, read.as_of],
  );
  const { groups, ancestry } = partitionVisibleFacts(rows, read.as_of, (row) => `${row.axis}|${row.metric_key}|${row.segment_name}|${row.period_kind}|${row.period_end}|${row.period_start ?? ""}`);
  const out: { revenue: SegmentFactRow[]; operating_income: SegmentFactRow[]; geographic_revenue: SegmentFactRow[] } = { revenue: [], operating_income: [], geographic_revenue: [] };
  for (const group of groups.values()) {
    const newestDef = Math.max(...group.map((row) => Date.parse(iso(row.definition_as_of))));
    const activeDefRows = group.filter((row) => Date.parse(iso(row.definition_as_of)) === newestDef);
    const resolved = resolveFactGroup(activeDefRows, ancestry, read.as_of);
    if (resolved === null) continue;
    const list = resolved.axis === "geography" ? out.geographic_revenue : resolved.metric_key === "operating_income" ? out.operating_income : out.revenue;
    list.push({ ...factRow(resolved), segment_name: resolved.segment_name });
  }
  return out;
}

// One read, three sections: a failed read fails all three.
function segmentSections(read: SectionStatus<SegmentReads> | Readonly<{ status: "read_failed"; reason: string }>) {
  const of = (pick: (reads: SegmentReads) => SegmentFactRow[]): SectionStatus<ReadonlyArray<SegmentFactRow>> => (read.status === "ok" ? listed(pick(read.data)) : read);
  return {
    segments: of((reads) => reads.revenue),
    segment_operating_income: of((reads) => reads.operating_income),
    geographic_revenue: of((reads) => reads.geographic_revenue),
  };
}

// ---------------------------------------------------------------------------
// Prices

type Listing = Readonly<{ id: string; label: string; timezone: string }>;

const PRICE_DECLINE_TEXT: Readonly<Record<string, string>> = {
  conflicting_evidence: "The price is not shown: conflicting market price observations are on file at the latest trade time.",
  precision_unverified: "The price is not shown: the latest market price observation does not have verified numeric precision.",
  publication_time_unknown: "The price is not shown: the latest market price observation has no provable publication time.",
  source_class_not_allowed: "The price is not shown: stored price observations are not from an allowed market-data source.",
  split_history_stale: "The price is not shown: the split history is not verified through the cutoff.",
  incompatible_basis: "The price is not shown: the latest market price observation cannot be restated to the cutoff's split basis.",
  numeric_limit_exceeded: "The price is not shown: the latest market price observation cannot be restated to the cutoff's split basis.",
  stale_input: "The price is not shown: the latest stored price is older than the last completed trading session.",
};

/**
 * The latest price known by the cutoff: the price observation selectPrice
 * binds, else (when no eligible price observation is on file, or an older
 * non-conflicting observation is stale) the close of the latest stored daily
 * bar on or before it (a development database often has only bars). Evidence-
 * quality refusals from selectPrice (e.g. conflicting observations, unverified
 * precision, unknown publication time, stale split history) are preserved
 * rather than overridden by cached bars.
 */
export async function loadLatestPrice(db: QueryExecutor, read: IssuerRead, listing: Listing, frozenPrices = false, splits?: SubjectSplitHistory): Promise<PriceSectionStatus> {
  const splitSubject = read.listing_id && listing.id === read.listing_id
    ? { kind: "listing" as const, id: listing.id }
    : { kind: "issuer" as const, id: read.issuer_id };
  const reader = concurrentReads(db);
  const [stored, page] = await Promise.all([
    splits ?? loadSubjectSplitHistory(reader, splitSubject, read.as_of),
    readPriceObservations(reader, { listing_id: listing.id, as_of: read.as_of }),
  ]);
  const history = stored.status === "ok"
    ? { ...stored, splits: stored.splits.map(({ execution_date, split_from, split_to }) => ({ execution_date, split_from, split_to })) }
    : stored;
  if (page.status === "error") {
    return { status: "read_failed", reason: "the price-observation read failed" };
  }
  const effectiveHistory = history.status === "ok"
    ? history
    : { status: "ok" as const, listing_id: listing.id, timezone: listing.timezone, checked_at: "0001-01-01T00:00:00.000Z", splits: [] };
  const selected = selectPrice(page, effectiveHistory, { knowledge_cutoff: read.as_of, allowed_source_classes: ["market_data"] });
  if (selected.status === "selected") {
    if (history.status !== "ok") {
      return { status: "declined", reason_code: "split_history_stale", text: PRICE_DECLINE_TEXT.split_history_stale! };
    }
    return {
      status: "ok",
      data: {
        value: selected.value,
        trade_date: localDateOf(Date.parse(selected.observation.observed_at), listing.timezone),
        source_id: selected.observation.source_id,
        kind: "price_observation",
        as_filed_on: localDateOf(Date.parse(selected.observation.observed_at), listing.timezone),
        currency: selected.observation.currency,
        ...(frozenPrices ? { frozen: true } : {}),
      },
    };
  }
  if (selected.reason_code !== "missing_input" && selected.reason_code !== "stale_input") {
    return {
      status: "declined",
      reason_code: selected.reason_code,
      text: PRICE_DECLINE_TEXT[selected.reason_code] ?? `The price is not shown (${selected.reason_code}).`,
    };
  }
  const noUsableBar = (): PriceSectionStatus => (
    selected.reason_code === "stale_input"
      ? { status: "declined", reason_code: "stale_input", text: PRICE_DECLINE_TEXT.stale_input! }
      : { status: "not_on_file" }
  );
  const completedEnd = completedSessionsEnd(read.as_of, listing.timezone);
  const { rows } = await db.query<{ close: string; ts: Date | string; range_as_of: Date | string; fetched_at: Date | string; source_id: string; currency: string }>(
    `with latest_per_range as (
       select close, ts, range_as_of, fetched_at, source_id, currency, adjustment_basis, bar_range_id
         from (
           select b.close::text as close, b.ts, r.as_of as range_as_of, r.fetched_at,
                  r.source_id::text as source_id, r.currency, r.adjustment_basis, r.bar_range_id,
                  row_number() over (partition by r.bar_range_id order by b.ts desc) as rn
             from market_bar_ranges r
             join market_bars b on b.bar_range_id = r.bar_range_id
             join sources s on s.source_id = r.source_id
            where r.listing_id = $1::uuid
              and r.interval = '1d'
              and r.adjustment_basis in ('split_adjusted', 'split_and_div_adjusted')
              and not ${MISLABELED_POLYGON_RANGE_SQL.replaceAll("source_id", "r.source_id").replaceAll("adjustment_basis", "r.adjustment_basis")}
              and r.as_of <= $2::timestamptz
              and b.ts <= $2::timestamptz
              and b.ts < $4::timestamptz
              and (s.user_id is null or ($3::uuid is not null and s.user_id = $3::uuid))
         ) ranked
        where rn <= 2
     )
     select close, ts, range_as_of, fetched_at, source_id, currency
       from latest_per_range
      order by ts desc, adjustment_basis = 'split_adjusted' desc, fetched_at desc, bar_range_id`,
    [listing.id, read.as_of, read.user_id, completedEnd],
  );
  // Providers (Polygon, Stooq) stamp r.as_of with the last bar's timestamp while split-adjusting
  // the returned closes as of r.fetched_at, so the split basis date is the range's fetch date
  // (never earlier than the bar or r.as_of) and must not postdate the cutoff's reference date.
  const referenceDate = splitReferenceDate(read.as_of, listing.timezone);
  const picked = rows
    .map((row) => {
      const barIso = iso(row.ts);
      const tradeDate = dailyBarSessionDate(barIso, listing.timezone);
      const overnightStamped = sessionDate(barIso, listing.timezone) !== tradeDate;
      return {
        row,
        barIso,
        tradeDate,
        overnightStamped,
        basisDate: localDateOf(Math.max(Date.parse(barIso), Date.parse(iso(row.range_as_of)), Date.parse(iso(row.fetched_at))), listing.timezone),
      };
    })
    .find((entry) =>
      entry.basisDate <= referenceDate
      && isCompletedSession(entry.barIso, read.as_of, listing.timezone)
      && (!entry.overnightStamped || isCompletedSession(entry.barIso, iso(entry.row.fetched_at), listing.timezone)),
    );
  if (picked === undefined) return noUsableBar();
  const tradeDate = picked.tradeDate;
  // A bar older than the last completed session is a stale price, whatever selectPrice found.
  if (!frozenPrices && tradeDate < lastRegularSessionDate(read.as_of, listing.timezone)) {
    return { status: "declined", reason_code: "stale_input", text: PRICE_DECLINE_TEXT.stale_input! };
  }
  return {
    status: "ok",
    data: {
      value: picked.row.close,
      trade_date: tradeDate,
      source_id: picked.row.source_id,
      kind: "market_bar",
      as_filed_on: picked.basisDate,
      currency: picked.row.currency,
      ...(frozenPrices ? { frozen: true } : {}),
    },
  };
}

// shared: the turn's one chart of every company (sharedYtdChart); a company it does not draw reads its own.
async function loadPerformance(db: QueryExecutor, read: IssuerRead, listing: Listing, turn: TurnDossierInput, shared: Promise<{ chart: SharedChart | null; index: number }> | null): Promise<SectionStatus<PerfRead>> {
  const ownChart = () => loadPricePerformance(db, {
    listings: [listing],
    snapshotId: turn.snapshot_id,
    asOf: read.as_of,
    userId: read.user_id,
    period: "ytd",
    scope: `dossier:${read.issuer_id}:`,
    ...(turn.frozen_prices ? { frozenPrices: true } : {}),
  });
  const [drawn, oneYear] = await Promise.all([
    (async () => {
      const turnChart = await shared;
      const chart = turnChart?.chart;
      return chart?.members.has(turnChart!.index)
        ? { shared: chart, first: chart.first === turnChart!.index, own: null }
        : { shared: null, first: false, own: await ownChart() };
    })(),
    loadOneYearCloses(db, listing, read.as_of, read.user_id, turn.frozen_prices === true),
  ]);
  if (drawn.shared) {
    const figures = priceFigures(drawn.shared.block, "ytd").filter((figure) => figure.company === listing.label);
    return { status: "ok", data: { chart_blocks: drawn.first ? [drawn.shared.block] : [], figures, gap: null, one_year: oneYear } };
  }
  const chart = drawn.own!;
  if (chart.kind !== "perf_comparison") {
    const segments = Array.isArray(chart.segments) ? chart.segments as Array<{ text?: unknown }> : [];
    const gap = segments.map((segment) => (typeof segment.text === "string" ? segment.text : "")).join("") || "No year-to-date chart could be drawn.";
    return oneYear === null ? { status: "not_on_file" } : { status: "ok", data: { chart_blocks: [], figures: [], gap, one_year: oneYear } };
  }
  return { status: "ok", data: { chart_blocks: [chart], figures: priceFigures(chart, "ytd"), gap: null, one_year: oneYear } };
}

// Each price-move window's start close: the latest stored split-adjusted daily
// close on or before the session date 1, 3 or 5 years before `endDate` (the
// latest price's session), within a week, from any stored range, dated by its
// exchange-local session as the latest price is (loadLatestPrice). Its split
// basis is its range's fetch date, which must not postdate the cutoff's
// reference date; a window with no such close is left out.
export async function loadWindowCloses(db: QueryExecutor, read: IssuerRead, listing: Listing, endDate: string): Promise<WindowClose[]> {
  const starts = PRICE_MOVE_YEARS.map((years) => ({ years, date: yearsBefore(endDate, years) }));
  const closes = await storedCloses(db, read, listing, "exists (select 1 from unnest($4::date[]) as start(day) where b.ts >= start.day - interval '9 days' and b.ts < start.day + interval '2 days')", starts.map((start) => start.date));
  return starts.flatMap(({ years, date }) => {
    const close = closes.find((row) => row.date <= date && row.date > shiftDate(date, -7));
    return close === undefined ? [] : [{ years, ...close }];
  });
}

// Every stored split-adjusted daily close of the floor math's window, the five
// years to `endDate` (the latest price's session), one a session: the newest
// stamp, from the range fetched last, among the closes loadWindowCloses would
// read, so each is dated and on a split basis as those are.
export async function loadDailyCloses(db: QueryExecutor, read: IssuerRead, listing: Listing, endDate: string): Promise<DailyClose[]> {
  const start = yearsBefore(endDate, OWN_LOW_YEARS);
  const closes = await storedCloses(db, read, listing, "b.ts >= $4::date - interval '2 days'", start);
  const bySession = new Map<string, DailyClose>();
  for (const close of closes) if (close.date >= start && !bySession.has(close.date)) bySession.set(close.date, close);
  return [...bySession.values()];
}

// Completed split-adjusted daily closes by the cutoff matching `bars` (a SQL
// condition on b.ts reading $4), newest stamp first and, for one stamp, the
// range fetched last first. A close's split basis is its range's fetch date,
// which must not postdate the cutoff's reference date.
async function storedCloses(db: QueryExecutor, read: IssuerRead, listing: Listing, bars: string, window: unknown): Promise<DailyClose[]> {
  const { rows } = await db.query<{ ts: Date | string; close: string; source_id: string; range_as_of: Date | string; fetched_at: Date | string }>(
    `select b.ts, b.close::text as close, r.source_id::text as source_id, r.as_of as range_as_of, r.fetched_at
       from market_bar_ranges r
       join market_bars b on b.bar_range_id = r.bar_range_id
       join sources s on s.source_id = r.source_id
      where r.listing_id = $1::uuid and r.interval = '1d' and r.adjustment_basis = 'split_adjusted'
        and not ${MISLABELED_POLYGON_RANGE_SQL.replaceAll("source_id", "r.source_id").replaceAll("adjustment_basis", "r.adjustment_basis")}
        and r.as_of <= $2::timestamptz and b.ts <= $2::timestamptz
        and (s.user_id is null or ($3::uuid is not null and s.user_id = $3::uuid))
        and ${bars}
      order by b.ts desc, r.fetched_at desc, r.bar_range_id`,
    [listing.id, read.as_of, read.user_id, window],
  );
  return rows.flatMap((row) => {
    const bar = storedClose(row, read.as_of, listing.timezone);
    return bar === null ? [] : [{ date: bar.date, close: row.close, source_id: row.source_id, as_filed_on: bar.basis }];
  });
}

// A stored daily bar's session and the date its split basis is as of, when the session closed by the
// cutoff and the basis is no later than the cutoff's reference date; else null. An overnight-stamped
// bar fetched before its session closed was still forming, as loadOneYearCloses reads it.
function storedClose(row: Readonly<{ ts: Date | string; range_as_of: Date | string; fetched_at: Date | string }>, asOf: string, timezone: string): { date: string; basis: string } | null {
  const barIso = iso(row.ts);
  const basis = localDateOf(Math.max(Date.parse(barIso), Date.parse(iso(row.range_as_of)), Date.parse(iso(row.fetched_at))), timezone);
  const date = dailyBarSessionDate(barIso, timezone);
  const overnightStamped = sessionDate(barIso, timezone) !== date;
  const completed = isCompletedSession(barIso, asOf, timezone) && (!overnightStamped || isCompletedSession(barIso, iso(row.fetched_at), timezone));
  return completed && basis <= splitReferenceDate(asOf, timezone) ? { date, basis } : null;
}

// The lookback's earnings-day reactions (lookback.ts): every Item 2.02 8-K filed by the cutoff, dated by
// its filing date; every completed split-adjusted daily close stored by then, from any range; and every
// "EPS next Q" capture naming a fiscal quarter retrieved by then.
export async function loadEarningsReactionInputs(db: QueryExecutor, read: IssuerRead, listing: Listing): Promise<ReactionInputs> {
  const reader = concurrentReads(db);
  const [releases, bars, captures] = await Promise.all([
    reader.query<{ accession: string; occurred_at: Date | string; source_id: string }>(
      `select distinct on (e.payload_json->>'accession') e.payload_json->>'accession' as accession, e.occurred_at, s.source_id::text as source_id
         from events e
         join event_subjects es on es.event_id = e.event_id
         join sources s on s.source_id = (e.source_ids->>0)::uuid
        where es.subject_kind = 'issuer' and es.subject_id = any(issuer_family_ids($1::uuid))
          and e.status <> 'canceled' and e.payload_json->>'form' = '8-K' and e.payload_json->>'item_code' = '2.02'
          and e.occurred_at <= $2::timestamptz and e.created_at <= $2::timestamptz
          and (s.user_id is null or s.user_id = $3::uuid)
        order by e.payload_json->>'accession', e.occurred_at, e.event_id`,
      [read.issuer_id, read.as_of, read.user_id],
    ),
    reader.query<{ bar_range_id: string; ts: Date | string; close: string; source_id: string; range_as_of: Date | string; fetched_at: Date | string }>(
      `select r.bar_range_id::text as bar_range_id, b.ts, b.close::text as close, r.source_id::text as source_id, r.as_of as range_as_of, r.fetched_at
         from market_bar_ranges r
         join market_bars b on b.bar_range_id = r.bar_range_id
         join sources s on s.source_id = r.source_id
        where r.listing_id = $1::uuid and r.interval = '1d' and r.adjustment_basis = 'split_adjusted'
          and not ${MISLABELED_POLYGON_RANGE_SQL.replaceAll("source_id", "r.source_id").replaceAll("adjustment_basis", "r.adjustment_basis")}
          and r.as_of <= $2::timestamptz and b.ts <= $2::timestamptz and r.fetched_at <= $2::timestamptz
          and (s.user_id is null or ($3::uuid is not null and s.user_id = $3::uuid))`,
      [listing.id, read.as_of, read.user_id],
    ),
    reader.query<ConsensusRow>(
      `select c.capture_id::text as capture_id, c.field_key, c.raw_label, c.raw_value, c.unit, c.captured_on::text as captured_on,
              c.source_id::text as source_id, c.fiscal_period
         from consensus_captures c join sources s on s.source_id = c.source_id
        where c.issuer_id = any(issuer_family_ids($1::uuid))
          and c.field_key = 'eps_next_q' and c.fiscal_period is not null
          and c.captured_on <= $3::date and c.retrieved_at <= $2::timestamptz
          and (s.user_id is null or s.user_id = $4::uuid)`,
      [read.issuer_id, read.as_of, utcDate(read.as_of), read.user_id],
    ),
  ]);
  return {
    releases: releases.rows.map((row) => ({ accession: row.accession, filed_on: utcDate(iso(row.occurred_at)), source_id: row.source_id })),
    bars: bars.rows.flatMap((row) => {
      const bar = storedClose(row, read.as_of, listing.timezone);
      return bar === null ? [] : [{ range_id: row.bar_range_id, fetched_at: iso(row.fetched_at), source_id: row.source_id, date: bar.date, close: row.close }];
    }),
    captures: captures.rows,
  };
}

// SPY's listing active at the cutoff, if one is on file: resolver discovery stores it once SPY is resolved.
// Of several, one trading in dollars first, then one with a public split-adjusted daily range stored by then.
export async function benchmarkListing(db: Pick<QueryExecutor, "query">, asOf: string): Promise<{ id: string; timezone: string } | undefined> {
  const { rows } = await db.query<{ id: string; timezone: string }>(
    `select l.listing_id::text as id, l.timezone from listings l
      where l.ticker = $1 and (l.active_from is null or l.active_from <= $2::timestamptz) and (l.active_to is null or l.active_to > $2::timestamptz)
      order by l.trading_currency = 'USD' desc,
               exists (select 1 from market_bar_ranges r join sources s on s.source_id = r.source_id
                        where r.listing_id = l.listing_id and r.interval = '1d' and r.adjustment_basis = 'split_adjusted'
                          and not ${MISLABELED_POLYGON_RANGE_SQL.replaceAll("source_id", "r.source_id").replaceAll("adjustment_basis", "r.adjustment_basis")}
                          and r.as_of <= $2::timestamptz and r.fetched_at <= $2::timestamptz and s.user_id is null) desc,
               l.mic, l.listing_id
      limit 1`,
    [BENCHMARK_SYMBOL, asOf],
  );
  return rows[0];
}

// The market structure section's bars: the listing's, and SPY's from stored bars (turn hydration fetches
// them with a company's own), else why beta has no benchmark. Not on file when the listing has none.
export async function loadMarketBars(db: QueryExecutor, read: IssuerRead, listing: Listing): Promise<SectionStatus<MarketBarsRead>> {
  const target = await storedDailyBars(db, read, listing);
  if (target === null) return { status: "not_on_file" };
  const spy = await benchmarkListing(db, read.as_of);
  const bars = spy === undefined ? null : await storedDailyBars(db, read, { ...spy, label: BENCHMARK_SYMBOL });
  const benchmark = bars ?? {
    ok: false, reason: "benchmark_not_on_file",
    detail: spy === undefined ? `no ${BENCHMARK_SYMBOL} listing is on file` : `no ${BENCHMARK_SYMBOL} split-adjusted daily bars are stored by the cutoff`,
  } as const;
  return { status: "ok", data: { target, benchmark } };
}

// Every completed bar in the BAR_HISTORY_YEARS to the cutoff of one stored split-adjusted daily range, so
// all share one split basis. A range is judged by its completed bars in that window, never by its end or
// fetch time, which a short range fetched later outruns: of the ranges whose last completed session is the
// last regular one by the cutoff (staleListings' rule), the one whose bars start first, then the one fetched
// last; with none that current, the one ending latest, then starting first. A range stored before a split
// executed by the cutoff is on another basis than the cutoff's (splitFactor), so none is read.
// ponytail: one range, never stitched; a window longer than the newest range is the upgrade if beta needs it.
async function storedDailyBars(db: QueryExecutor, read: IssuerRead, listing: Listing): Promise<StoredDailyBars | null> {
  const barWindow = `b.ts <= $2::timestamptz and b.ts > $2::timestamptz - interval '${BAR_HISTORY_YEARS} years'`;
  // Each candidate range's first bar before the completed sessions' end, and its last two, as staleListings reads them.
  const { rows: tails } = await db.query<{ bar_range_id: string; ts: Date | string; first_ts: Date | string; range_as_of: Date | string; fetched_at: Date | string }>(
    `with ranges as (
       select r.bar_range_id, r.as_of, r.fetched_at
         from market_bar_ranges r join sources s on s.source_id = r.source_id
        where r.listing_id = $1::uuid and r.interval = '1d' and r.adjustment_basis = 'split_adjusted'
          and not ${MISLABELED_POLYGON_RANGE_SQL.replaceAll("source_id", "r.source_id").replaceAll("adjustment_basis", "r.adjustment_basis")}
          and r.as_of <= $2::timestamptz and r.fetched_at <= $2::timestamptz
          and (s.user_id is null or ($3::uuid is not null and s.user_id = $3::uuid))
          and least(r.range_end, r.fetched_at) > $2::timestamptz - interval '${BAR_HISTORY_YEARS} years'
          and not exists (select 1 from listing_splits sp where sp.listing_id = r.listing_id
                            and sp.execution_date > (greatest(r.as_of, r.fetched_at) at time zone $4)::date
                            and sp.execution_date <= ($2::timestamptz at time zone $4)::date)
     ),
     bars as (
       select b.bar_range_id, b.ts, min(b.ts) over w as first_ts, row_number() over (w order by b.ts desc) as rn
         from market_bars b join ranges using (bar_range_id)
        where ${barWindow} and b.ts < $5::timestamptz
       window w as (partition by b.bar_range_id)
     )
     select b.bar_range_id::text as bar_range_id, b.ts, b.first_ts, r.as_of as range_as_of, r.fetched_at
       from bars b join ranges r using (bar_range_id)
      where b.rn <= 2`,
    [listing.id, read.as_of, read.user_id, listing.timezone, completedSessionsEnd(read.as_of, listing.timezone)],
  );
  const ranges = new Map<string, { id: string; first: string; last: string; fetched_at: string }>();
  for (const row of tails) {
    const last = storedClose(row, read.as_of, listing.timezone)?.date;
    const prev = ranges.get(row.bar_range_id);
    if (last !== undefined && (prev === undefined || last > prev.last)) {
      ranges.set(row.bar_range_id, { id: row.bar_range_id, first: iso(row.first_ts), last, fetched_at: iso(row.fetched_at) });
    }
  }
  const lastSession = lastRegularSessionDate(read.as_of, listing.timezone);
  const current = (range: { last: string }) => range.last >= lastSession;
  const [picked] = [...ranges.values()].sort((a, b) =>
    Number(current(b)) - Number(current(a))
    || (current(a) ? 0 : b.last.localeCompare(a.last))
    || a.first.localeCompare(b.first)
    || b.fetched_at.localeCompare(a.fetched_at)
    || a.id.localeCompare(b.id));
  if (picked === undefined) return null;
  const { rows } = await db.query<{ ts: Date | string; high: string; low: string; close: string; volume: string; source_id: string; currency: string; range_as_of: Date | string; fetched_at: Date | string }>(
    `select b.ts, b.high::text as high, b.low::text as low, b.close::text as close, b.volume::text as volume,
            r.source_id::text as source_id, r.currency, r.as_of as range_as_of, r.fetched_at
       from market_bars b join market_bar_ranges r using (bar_range_id)
      where b.bar_range_id = $1::uuid and ${barWindow}
      order by b.ts`,
    [picked.id, read.as_of],
  );
  const bars = rows.flatMap((row) => {
    const bar = storedClose(row, read.as_of, listing.timezone);
    return bar === null ? [] : [{ ts: iso(row.ts), date: bar.date, high: row.high, low: row.low, close: row.close, volume: row.volume }];
  });
  return bars.length === 0 ? null : { source_id: rows[0]!.source_id, timezone: listing.timezone, currency: rows[0]!.currency, bars };
}

// How far before the cutoff a stored range must start to hold a one-year
// return's start close: a year, and the week that close may fall in. Turn
// hydration asks for two years (barsRequestRange).
export const ONE_YEAR_LOOKBACK = "1 year 7 days";

// The latest completed split-adjusted close by the cutoff and the latest on or
// before its session date a year earlier, within a week, from one stored range
// so both share a basis, each dated by its exchange-local session as the
// latest price is (loadLatestPrice). Outside the frozen modes the end close
// must be current, as the YTD chart's is (isCurrentEnd).
async function loadOneYearCloses(db: QueryExecutor, listing: Listing, asOf: string, userId: string | null, frozenPrices: boolean): Promise<PerfRead["one_year"]> {
  const { rows } = await db.query<{ ts: Date | string; close: string; source_id: string; fetched_at: Date | string }>(
    `with picked as (
       select r.bar_range_id, r.source_id, r.fetched_at
         from market_bar_ranges r join sources s on s.source_id = r.source_id
        where r.listing_id = $1::uuid and r.interval = '1d' and r.adjustment_basis = 'split_adjusted'
          and not ${MISLABELED_POLYGON_RANGE_SQL.replaceAll("source_id", "r.source_id").replaceAll("adjustment_basis", "r.adjustment_basis")}
          and r.as_of <= $2::timestamptz and (s.user_id is null or ($3::uuid is not null and s.user_id = $3::uuid))
        order by r.range_start <= $2::timestamptz - interval '${ONE_YEAR_LOOKBACK}' desc, r.range_end desc, r.fetched_at desc, r.bar_range_id
        limit 1
     ),
     bars as (
       select b.ts, b.close from market_bars b join picked using (bar_range_id)
        where b.ts <= $2::timestamptz and b.ts < $4::timestamptz
     )
     select b.ts, b.close::text as close, p.source_id::text as source_id, p.fetched_at
       from bars b, picked p
      where b.ts > (select max(ts) from bars) - interval '1 year 14 days'
      order by b.ts desc`,
    [listing.id, asOf, userId, completedSessionsEnd(asOf, listing.timezone)],
  );
  const closes = rows.flatMap((row) => {
    const barIso = iso(row.ts);
    const date = dailyBarSessionDate(barIso, listing.timezone);
    const overnightStamped = sessionDate(barIso, listing.timezone) !== date;
    const completed = isCompletedSession(barIso, asOf, listing.timezone)
      && (!overnightStamped || isCompletedSession(barIso, iso(row.fetched_at), listing.timezone));
    return completed ? [{ date, close: row.close, source_id: row.source_id }] : [];
  });
  const end = closes[0];
  if (end === undefined || (!frozenPrices && !isCurrentEnd(end.date, asOf, listing.timezone))) return null;
  // The same month and day a year earlier; a string compare reads Feb 29 of a non-leap year as after Feb 28.
  const yearBefore = (date: string) => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
  const start = closes.find((close) => close.date <= yearBefore(end.date) && close.date > yearBefore(shiftDate(end.date, -7)));
  return start === undefined ? null : { start_date: start.date, start_close: start.close, end_date: end.date, end_close: end.close, source_id: end.source_id };
}

// ---------------------------------------------------------------------------
// Guidance, insiders, holders, events, claims, consensus

/**
 * Management's guidance against what it then reported (guidance-record.ts),
 * from the releases filed by the cutoff and visible to the user, and the
 * split history known then. A guide whose claim was not citable at the cutoff
 * guides nothing.
 */
export async function loadIssuerGuidance(db: QueryExecutor, read: IssuerRead): Promise<SectionStatus<GuidanceRead>> {
  const visibleRelease = `from earnings_release_quarters q
       join documents d on d.document_id = q.document_id and d.deleted_at is null and d.parse_status <> 'superseded'
       join sources ds on ds.source_id = d.source_id
      where q.issuer_id = any(issuer_family_ids($1::uuid))
        and q.filed_on <= $3::date
        and q.created_at <= $2::timestamptz
        and coalesce(d.published_at, d.created_at) <= $2::timestamptz
        and (ds.user_id is null or ds.user_id = $4::uuid)`;
  const params = [read.issuer_id, read.as_of, utcDate(read.as_of), read.user_id];
  const reader = concurrentReads(db);
  const releasesRead = reader.query<StoredRelease>(
    `select q.document_id::text as document_id, q.quarter_end::text as quarter_end, q.filed_on::text as filed_on,
            d.title as form, d.provider_doc_id as accession, null::text as url
       ${visibleRelease}`,
    params,
  );
  const figuresRead = reader.query<StoredFigure>(
    `select f.document_id::text as document_id, f.claim_id::text as claim_id, f.kind, f.metric, f.basis,
            f.low::float8 as low, f.high::float8 as high, f.quote
       from earnings_release_figures f
       left join claims c on c.claim_id = f.claim_id
      where f.document_id in (select q.document_id ${visibleRelease})
        and f.created_at <= $2::timestamptz
        and (f.claim_id is null or (c.status in ('extracted', 'corroborated') and c.superseded_at is null and c.created_at <= $2::timestamptz))
      order by f.document_id, f.kind, f.metric, f.basis, f.quote`,
    params,
  );
  // The split history as known at the cutoff: checked through no later than it.
  const splitsRead = reader.query<{ checked_through: string | null; splits: string[] }>(
    `with listing as (
       select l.listing_id from listings l join instruments i on i.instrument_id = l.instrument_id
        where i.asset_type = 'common_stock' and i.issuer_id = any(issuer_family_ids($1::uuid)))
     select (select case when count(*) > 0 and count(*) = count(c.checked_at)
                         then least((min(c.checked_at) at time zone 'UTC')::date, $2::date)::text end
               from listing left join listing_split_coverage c using (listing_id)) as checked_through,
            array(select distinct s.execution_date::text from listing join listing_splits s using (listing_id)
                   where s.execution_date <= $2::date order by 1) as splits`,
    [read.issuer_id, utcDate(read.as_of)],
  );
  const [{ rows: releases }, { rows: figures }, { rows: [splits] }] = await Promise.all([releasesRead, figuresRead, splitsRead]);
  if (releases.length === 0) return { status: "not_on_file" };
  const record = guidanceRecord(releases, figures, { checked_through: splits!.checked_through, splits: splits!.splits });
  if (record.rows.length === 0) return { status: "not_on_file" };
  const guideClaims = [...new Set(record.rows.flatMap((row) => (row.guided.source.claim_id ? [row.guided.source.claim_id] : [])))];
  const claims = await loadCitableClaims(db, read, guideClaims, (row) => `guidance, release filed ${row.published_at?.slice(0, 10) ?? "undated"}`);
  return { status: "ok", data: { record, claims: new Map(claims.map((claim) => [claim.claim_id, claim])) } };
}

type ClaimDbRow = Omit<ClaimRow, "period" | "published_at"> & { published_at: Date | null };

async function loadCitableClaims(db: QueryExecutor, read: IssuerRead, claimIds: ReadonlyArray<string>, period: (row: ClaimRow) => string): Promise<ClaimRow[]> {
  if (claimIds.length === 0) return [];
  const { rows } = await db.query<ClaimDbRow>(
    `select c.claim_id::text as claim_id, c.reported_by_source_id::text as source_id, d.source_id::text as document_source_id, c.document_id::text as document_id,
            c.predicate, c.text_canonical as text, d.published_at
       from claims c
       join documents d on d.document_id = c.document_id
       join sources s on s.source_id = c.reported_by_source_id
      where c.claim_id = any($1::uuid[])
        and ${citableClaimSql("$2::uuid", "$3::timestamptz")}
      order by c.claim_id`,
    [claimIds, read.user_id, read.as_of],
  );
  return rows.map((row) => {
    const claim = { ...row, published_at: row.published_at === null ? null : iso(row.published_at), period: "" };
    return { ...claim, period: period(claim) };
  });
}

/** Officers' and directors' open-market buys and sells of $100k or more in the 365 days to the cutoff, filed by it. */
export async function loadIssuerInsiders(db: QueryExecutor, read: IssuerRead): Promise<InsiderRow[]> {
  const { rows } = await db.query<InsiderRow>(
    `select t.insider_name, t.insider_role, t.transaction_date::text as transaction_date, t.transaction_type,
            t.shares::text as shares, t.price::text as price, coalesce(t.value, t.shares * t.price)::text as value, t.source_id::text as source_id
       from insider_transactions t
       join sources s on s.source_id = t.source_id
      where t.issuer_id = any(issuer_family_ids($1::uuid))
        and t.transaction_code in ('P', 'S')
        and t.insider_role not in ('10% Owner', 'Insider')
        and abs(coalesce(t.value, t.shares * t.price)) >= $5::numeric
        and t.filed_at <= $2::timestamptz
        and t.created_at <= $2::timestamptz
        and t.transaction_date > $3::date and t.transaction_date <= $4::date
        and (s.user_id is null or s.user_id = $6::uuid)
      order by t.transaction_date desc, t.accession, t.insider_name, t.shares desc
      limit ${LIST_LIMIT}`,
    [read.issuer_id, read.as_of, daysBefore(read.as_of, LOOKBACK_DAYS), utcDate(read.as_of), INSIDER_MATERIAL_USD, read.user_id],
  );
  return rows;
}

/** The largest 13F positions of the latest period filed by the cutoff. */
export async function loadIssuerHolders(db: QueryExecutor, read: IssuerRead): Promise<HolderRow[]> {
  const { rows } = await db.query<HolderRow>(
    `with visible as (
       select h.* from institutional_holdings h join sources s on s.source_id = h.source_id
        where h.issuer_id = any(issuer_family_ids($1::uuid))
          and h.filing_date <= $3::date
          and h.created_at <= $2::timestamptz
          and (s.user_id is null or s.user_id = $4::uuid)
     )
     select filer_name, shares::text as shares, value_usd::text as value_usd, filing_period::text as filing_period,
            filing_date::text as filing_date, source_id::text as source_id
       from visible
      where filing_period = (select max(filing_period) from visible)
      order by visible.value_usd desc, visible.filer_name, visible.filer_cik
      limit ${HOLDERS_SHOWN}`,
    [read.issuer_id, read.as_of, utcDate(read.as_of), read.user_id],
  );
  return rows;
}

/** The material events 8-Ks reported in the 365 days to the cutoff, as their claims citable then. */
export async function loadIssuerEvents(db: QueryExecutor, read: IssuerRead): Promise<ClaimRow[]> {
  const { rows } = await db.query<ClaimDbRow & { occurred_at: Date }>(
    `select distinct on (e.occurred_at, c.claim_id)
            c.claim_id::text as claim_id, c.reported_by_source_id::text as source_id, d.source_id::text as document_source_id, c.document_id::text as document_id,
            c.predicate, c.text_canonical as text, d.published_at, e.occurred_at
       from events e
       join event_subjects es on es.event_id = e.event_id
       join claims c on c.claim_id in (select x::uuid from jsonb_array_elements_text(e.source_claim_ids) x)
       join documents d on d.document_id = c.document_id
       join sources s on s.source_id = c.reported_by_source_id
      where es.subject_kind = 'issuer'
        and es.subject_id = any(issuer_family_ids($1::uuid))
        and e.status <> 'canceled'
        and e.payload_json->>'form' like '8-K%'
        and e.occurred_at <= $2::timestamptz
        and e.occurred_at > $2::timestamptz - interval '${LOOKBACK_DAYS} days'
        and e.created_at <= $2::timestamptz
        and ${citableClaimSql("$3::uuid", "$2::timestamptz")}
      order by e.occurred_at desc, c.claim_id
      limit ${LIST_LIMIT}`,
    [read.issuer_id, read.as_of, read.user_id],
  );
  return rows.map(({ occurred_at, ...row }) => ({ ...row, published_at: row.published_at === null ? null : iso(row.published_at), period: `8-K filed ${utcDate(iso(occurred_at))}` }));
}

// The latest 10-K's business, competition and risk claims, and management's explanations of the latest quarters.
async function loadFilingClaims(db: QueryExecutor, read: IssuerRead, quarters: Promise<ReadonlyArray<string>>): Promise<ClaimRow[]> {
  const [tenK, byQuarter] = await Promise.all([
    loadLatestFilingClaims(db, { issuer_ids: [read.issuer_id], role: "subject", predicates: TEN_K_PREDICATES, as_of: read.as_of, user_id: read.user_id, limit: 12 }),
    quarters.then(async (ends) => [ends, await loadMultiPeriodClaimEvidence(db, {
      issuer_id: read.issuer_id, period_kind: "fiscal_q", period_ends: ends, predicate_prefixes: ["management.explanation."],
      user_id: read.user_id, as_of: read.as_of, limit: EXPLANATIONS_PER_QUARTER,
    })] as const),
  ]);
  const tenKDocSources = new Map(tenK.reads.map((item) => [item.filing.document_id, item.filing.source_id]));
  const filed = tenK.claims.map((claim) => ({
    claim_id: claim.claim_id, source_id: claim.source_id,
    ...(tenKDocSources.has(claim.document_id) ? { document_source_id: tenKDocSources.get(claim.document_id)! } : {}),
    document_id: claim.document_id, predicate: claim.predicate, text: claim.text_canonical,
    published_at: claim.published_at, period: `10-K filed ${claim.published_at?.slice(0, 10) ?? "undated"}`,
  }));
  const explained: ClaimRow[] = [];
  const [quarterEnds, evidenceByEnd] = byQuarter;
  for (const end of quarterEnds) {
    const evidence = evidenceByEnd.get(end)!;
    const docSources = new Map(evidence.verifier_documents.map((doc) => [doc.document_id, doc.source_id]));
    explained.push(...evidence.claims.map((claim) => ({
      claim_id: claim.claim_id, source_id: claim.source_id,
      ...(docSources.has(claim.document_id) ? { document_source_id: docSources.get(claim.document_id)! } : {}),
      document_id: claim.document_id, predicate: claim.predicate, text: claim.text_canonical,
      published_at: claim.published_at, period: `earnings release, quarter ended ${end}`,
    })));
  }
  return [...filed, ...explained];
}

/**
 * Analyst consensus captures retrieved by the cutoff, back far enough for the 90-day change of
 * a capture CONSENSUS_DAYS old, newest first; none unless the latest is within CONSENSUS_DAYS.
 */
export async function loadIssuerConsensus(db: QueryExecutor, read: IssuerRead): Promise<ConsensusRow[]> {
  const { rows } = await db.query<ConsensusRow>(
    `select c.capture_id::text as capture_id, c.field_key, c.raw_label, c.raw_value, c.unit, c.captured_on::text as captured_on,
            c.source_id::text as source_id, c.fiscal_period
       from consensus_captures c join sources s on s.source_id = c.source_id
      where c.issuer_id = any(issuer_family_ids($1::uuid))
        and c.captured_on <= $3::date and c.captured_on >= $4::date
        and c.retrieved_at <= $2::timestamptz
        and (s.user_id is null or s.user_id = $5::uuid)
      order by c.captured_on desc, c.field_key, c.source_id, c.capture_id`,
    [read.issuer_id, read.as_of, utcDate(read.as_of), daysBefore(read.as_of, CONSENSUS_HISTORY_DAYS), read.user_id],
  );
  return rows.length > 0 && rows[0]!.captured_on >= daysBefore(read.as_of, CONSENSUS_DAYS) ? rows : [];
}

const likeEscaped = (text: string) => text.replace(/[\\%_]/gu, "\\$&");

export type IssuerDocument = Readonly<{ document_id: string; source_id: string; kind: string; title: string | null; published_at: string | null; accession: string | null; url: string | null }>;

/** The issuer's documents (filings, releases, articles naming it up top) published by the cutoff, newest first, optionally by title. */
export async function searchIssuerDocuments(db: QueryExecutor, read: IssuerRead & Readonly<{ query?: string; kinds?: ReadonlyArray<string>; limit?: number }>): Promise<IssuerDocument[]> {
  const query = read.query?.trim() ?? "";
  const { rows } = await db.query<Omit<IssuerDocument, "published_at"> & { published_at: Date | null }>(
    `select distinct on (coalesce(d.published_at, d.created_at), d.document_id)
            d.document_id::text as document_id, d.source_id::text as source_id, d.kind::text as kind, d.title, d.published_at,
            d.provider_doc_id as accession, s.canonical_url as url
       from mentions m
       join documents d on d.document_id = m.document_id
       join sources s on s.source_id = d.source_id
      where m.subject_kind = 'issuer'
        and m.subject_id = any(issuer_family_ids($1::uuid))
        and m.prominence in ('headline', 'lead')
        and d.deleted_at is null and d.parse_status <> 'superseded'
        and coalesce(d.published_at, d.created_at) <= $2::timestamptz
        and d.created_at <= $2::timestamptz
        and (s.user_id is null or s.user_id = $3::uuid)
        and ($4::text is null or d.title ilike '%' || $4::text || '%')
        and ($5::text[] is null or d.kind::text = any($5::text[]))
      order by coalesce(d.published_at, d.created_at) desc, d.document_id
      limit $6::int`,
    [read.issuer_id, read.as_of, read.user_id, query === "" ? null : likeEscaped(query), read.kinds ?? null, Math.min(read.limit ?? LIST_LIMIT, 50)],
  );
  return rows.map((row) => ({ ...row, published_at: row.published_at === null ? null : iso(row.published_at) }));
}

export const CATALYST_LOOKBACK_DAYS = Object.freeze({ min: 7, max: 365, fallback: 180 });
export const CATALYST_LIMIT = Object.freeze({ min: 1, max: 25, fallback: 12 });
const CATALYST_PREDICATES = ["management.explanation.%", "guidance.%", "kpi.commentary", "segment.commentary", "management.tone", "material_event.%"];
const CATALYST_DOCUMENT_KINDS = ["article", "press_release", "transcript"];
const CATALYST_FORMS = ["10-Q", "10-Q/A", "8-K", "8-K/A"];
const CATALYST_EVENT_TYPES: ReadonlyArray<EventType> = [
  "earnings_release", "guidance_update", "m_and_a", "product_launch", "lawsuit", "rating_change", "dividend", "split",
  "officer_change", "restatement", "material_agreement", "bankruptcy", "delisting", "auditor_change", "material_event",
];

type CatalystSource = Readonly<{ provider: string; url: string | null; source_disclosure: string | null }>;
type CatalystEventSource = Readonly<{ url: string; source_disclosure: string | null }>;
export type CatalystClaimRow = ClaimRow & CatalystSource & Readonly<{ document_kind: string; document_title: string | null }>;
export type CatalystEventRow = Readonly<{
  event_id: string; event_type: string; occurred_at: string; form: string | null; item_code: string | null;
  sources: ReadonlyArray<CatalystEventSource>; claims: ReadonlyArray<CatalystClaimRow>;
}>;
export type CatalystDocumentRow = IssuerDocument & CatalystSource;
export type RecentCatalystsResult = Readonly<{
  lookback_days: number;
  claims: ReadonlyArray<CatalystClaimRow>;
  events: ReadonlyArray<CatalystEventRow>;
  documents: ReadonlyArray<CatalystDocumentRow>;
}>;

type CatalystClaimDbRow = Omit<CatalystClaimRow, "published_at" | "period" | "source_disclosure"> & { published_at: Date | null; license_class: string };
type CatalystEventDbRow = Omit<CatalystEventRow, "occurred_at" | "sources" | "claims"> & {
  occurred_at: Date; claim_ids: string[]; sources: Array<{ url: string; provider: string; license_class: string }>;
};

const bounded = (value: number | undefined, range: Readonly<{ min: number; max: number; fallback: number }>) =>
  value !== undefined && Number.isInteger(value) ? Math.min(Math.max(value, range.min), range.max) : range.fallback;

const catalystPeriod = (kind: string, title: string | null, published: string | null) =>
  `${kind === "filing" ? `${title ?? "filing"} filed` : `${kind.replaceAll("_", " ")} published`} ${published?.slice(0, 10) ?? "undated"}`;

const catalystFiledJoin = (issuer: string, cutoff: string) => `left join lateral (
       select min(e.occurred_at) as filed_at
         from events e
         join event_subjects es on es.event_id = e.event_id
        where d.kind = 'filing' and d.published_at is null
          and es.subject_kind = 'issuer' and es.subject_id = any(issuer_family_ids(${issuer}))
          and e.source_ids ? d.source_id::text
          and e.status <> 'canceled'
          and e.payload_json->>'form' = d.title
          and (e.payload_json->>'accession' is null or e.payload_json->>'accession' = d.provider_doc_id)
          and e.occurred_at <= ${cutoff}
          and e.created_at <= ${cutoff} and es.created_at <= ${cutoff}
       ) f on true`;
const CATALYST_DATED = "case when d.kind = 'filing' then coalesce(d.published_at, f.filed_at) else coalesce(d.published_at, d.created_at) end";
const ISSUER_SUBJECT_SQL = `exists (select 1 from claim_arguments ca where ca.claim_id = c.claim_id and ca.role = 'subject' and ca.subject_kind = 'issuer'
               and ca.subject_id = any(issuer_family_ids($4::uuid)) and ca.created_at <= $1::timestamptz)`;

async function catalystClaims(db: QueryExecutor, read: IssuerRead, filter: string, params: ReadonlyArray<unknown>, limit: number, rank?: string): Promise<CatalystClaimRow[]> {
  const { rows } = await db.query<CatalystClaimDbRow>(
    `select c.claim_id::text as claim_id, c.reported_by_source_id::text as source_id, d.source_id::text as document_source_id, c.document_id::text as document_id,
            c.predicate, c.text_canonical as text, coalesce(d.published_at, f.filed_at) as published_at, d.kind::text as document_kind, d.title as document_title,
            s.provider, s.license_class, s.canonical_url as url
       from claims c
       join documents d on d.document_id = c.document_id
       join sources s on s.source_id = c.reported_by_source_id
       ${catalystFiledJoin("$4::uuid", "$1::timestamptz")}
      where ${citableClaimSql("$2::uuid", "$1::timestamptz")}
        and d.created_at <= $1::timestamptz
        and (${CATALYST_DATED} is null or ${CATALYST_DATED} <= $1::timestamptz)
        and ${filter}
      order by ${rank === undefined ? "" : `${rank}, `}${CATALYST_DATED} desc nulls last, c.claim_id
      limit $3::int`,
    [read.as_of, read.user_id, limit, read.issuer_id, ...params],
  );
  return rows.map(({ license_class, published_at, ...row }) => {
    const published = published_at === null ? null : iso(published_at);
    return { ...row, published_at: published, period: catalystPeriod(row.document_kind, row.document_title, published), source_disclosure: sourceDisclosure({ provider: row.provider, license_class }) };
  });
}

export async function loadRecentCatalysts(db: QueryExecutor, read: IssuerRead & Readonly<{ lookback_days?: number; limit?: number }>): Promise<RecentCatalystsResult> {
  const lookbackDays = bounded(read.lookback_days, CATALYST_LOOKBACK_DAYS);
  const limit = bounded(read.limit, CATALYST_LIMIT);
  const recentClaims = () => catalystClaims(db, read,
    `${ISSUER_SUBJECT_SQL}
        and ${CATALYST_DATED} <= $1::timestamptz
        and ${CATALYST_DATED} > $1::timestamptz - make_interval(days => $5::int)
        and c.predicate not like 'business.%' and c.predicate <> 'risk.factor'
        and (c.predicate like any($6::text[]) or d.kind::text = any($7::text[]) or (d.kind = 'filing' and d.title = any($8::text[])))`,
    [lookbackDays, CATALYST_PREDICATES, CATALYST_DOCUMENT_KINDS, CATALYST_FORMS], limit);
  const recentEvents = async () => (await db.query<CatalystEventDbRow>(
    `select e.event_id::text as event_id, e.event_type, e.occurred_at, e.payload_json->>'form' as form, e.payload_json->>'item_code' as item_code,
            array(select x from jsonb_array_elements_text(e.source_claim_ids) x order by x) as claim_ids, src.sources
       from events e
      cross join lateral (
            select bool_and(s.user_id is null or s.user_id is not distinct from $3::uuid) as visible,
                   coalesce(jsonb_agg(jsonb_build_object('url', s.canonical_url, 'provider', s.provider, 'license_class', s.license_class) order by s.canonical_url, s.source_id)
                              filter (where s.canonical_url is not null), '[]'::jsonb) as sources
              from jsonb_array_elements_text(e.source_ids) x join sources s on s.source_id = x::uuid) src
      where exists (select 1 from event_subjects es where es.event_id = e.event_id and es.subject_kind = 'issuer'
                      and es.subject_id = any(issuer_family_ids($1::uuid)) and es.created_at <= $2::timestamptz)
        and src.visible
        and e.status <> 'canceled'
        and e.event_type = any($4::text[])
        and e.occurred_at <= $2::timestamptz
        and e.occurred_at > $2::timestamptz - make_interval(days => $5::int)
        and e.created_at <= $2::timestamptz
      order by e.occurred_at desc, e.event_id
      limit $6::int`,
    [read.issuer_id, read.as_of, read.user_id, CATALYST_EVENT_TYPES, lookbackDays, limit],
  )).rows;
  const recentDocuments = async () => (await db.query<Omit<CatalystDocumentRow, "published_at" | "source_disclosure"> & { published_at: Date | null; license_class: string }>(
    `select d.document_id::text as document_id, d.source_id::text as source_id, d.kind::text as kind, d.title, coalesce(d.published_at, f.filed_at) as published_at,
            d.provider_doc_id as accession, s.canonical_url as url, s.provider, s.license_class
       from documents d
       join sources s on s.source_id = d.source_id
       ${catalystFiledJoin("$1::uuid", "$2::timestamptz")}
      where exists (select 1 from mentions m where m.document_id = d.document_id and m.subject_kind = 'issuer' and m.prominence in ('headline', 'lead')
                      and m.subject_id = any(issuer_family_ids($1::uuid)) and m.created_at <= $2::timestamptz)
        and d.deleted_at is null and d.parse_status <> 'superseded'
        and ${CATALYST_DATED} <= $2::timestamptz
        and ${CATALYST_DATED} > $2::timestamptz - make_interval(days => $4::int)
        and d.created_at <= $2::timestamptz
        and (s.user_id is null or s.user_id = $3::uuid)
        and (d.kind::text = any($5::text[]) or (d.kind = 'filing' and d.title = any($6::text[])))
      order by ${CATALYST_DATED} desc, d.document_id
      limit $7::int`,
    [read.issuer_id, read.as_of, read.user_id, lookbackDays, CATALYST_DOCUMENT_KINDS, CATALYST_FORMS, limit],
  )).rows.map(({ license_class, published_at, ...row }) => ({ ...row, published_at: published_at === null ? null : iso(published_at), source_disclosure: sourceDisclosure({ provider: row.provider, license_class }) }));
  const [claims, events, documents] = canParallelize(db)
    ? await Promise.all([recentClaims(), recentEvents(), recentDocuments()])
    : [await recentClaims(), await recentEvents(), await recentDocuments()];
  const linkedIds = [...new Set(events.flatMap((event) => event.claim_ids))];
  const linked = new Map((linkedIds.length === 0 ? [] : await catalystClaims(db, read, "c.claim_id = any($5::uuid[])", [linkedIds], linkedIds.length)).map((row) => [row.claim_id, row]));
  return {
    lookback_days: lookbackDays,
    claims,
    events: events.map(({ claim_ids, occurred_at, sources, ...event }) => ({
      ...event,
      occurred_at: iso(occurred_at),
      sources: sources.map(({ url, provider, license_class }) => ({ url, source_disclosure: sourceDisclosure({ provider, license_class }) })),
      claims: claim_ids.flatMap((id) => linked.get(id) ?? []),
    })),
    documents,
  };
}

const FILING_SEARCH_LIMIT = Object.freeze({ min: 1, max: 20, fallback: 12 });
const FILING_SEARCH_FORMS = ["10-K", "10-K/A", "10-Q", "10-Q/A", "8-K", "8-K/A"];

/** The issuer's own claims in its 10-K, 10-Q and 8-K filings and press releases, citable at the cutoff, holding every word of the query: the exact phrase first, then newest first. */
export async function searchFilingClaims(db: QueryExecutor, read: IssuerRead & Readonly<{ query: string; limit?: number }>): Promise<CatalystClaimRow[]> {
  const words = read.query.split(/\s+/u).filter((word) => word !== "");
  if (words.length === 0) return [];
  return catalystClaims(db, read,
    `${ISSUER_SUBJECT_SQL}
        and ((d.kind = 'filing' and d.title = any($5::text[])) or d.kind = 'press_release')
        and c.text_canonical ilike all($6::text[])`,
    [FILING_SEARCH_FORMS, words.map((word) => `%${likeEscaped(word)}%`), `%${likeEscaped(words.join(" "))}%`],
    bounded(read.limit, FILING_SEARCH_LIMIT),
    "c.text_canonical ilike $7::text desc");
}

/** The company's latest stored filings of a form, filed and stored by the cutoff and visible to the user, newest first: on one day, by accession. */
export async function loadStoredFilings(db: QueryExecutor, read: IssuerRead, form: FilingForm, limit: number): Promise<StoredFiling[]> {
  const { rows } = await db.query<Omit<StoredFiling, "filed_on"> & { published_at: Date | string }>(
    `select d.document_id::text as document_id, d.source_id::text as source_id, d.title as form, d.published_at,
            d.provider_doc_id as accession, s.canonical_url as url, d.raw_blob_id
       from documents d
       join sources s on s.source_id = d.source_id
      where exists (select 1 from mentions m where m.document_id = d.document_id and m.subject_kind = 'issuer' and m.prominence in ('headline', 'lead')
                      and m.subject_id = any(issuer_family_ids($1::uuid)) and m.created_at <= $2::timestamptz)
        and d.kind = 'filing' and d.title = $4
        and d.deleted_at is null and d.parse_status <> 'superseded'
        and d.created_at <= $2::timestamptz and d.published_at <= $2::timestamptz
        and (s.user_id is null or s.user_id = $3::uuid)
      order by d.published_at desc, d.provider_doc_id desc nulls last, d.document_id
      limit $5::int`,
    [read.issuer_id, read.as_of, read.user_id, form, limit],
  );
  return rows.map(({ published_at, ...row }) => ({ ...row, filed_on: utcDate(iso(published_at)) }));
}
