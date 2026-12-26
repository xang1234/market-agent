// Business-segment revenue from an issuer's latest 10-K (#853). The filing's
// XBRL instance states each top-level segment's revenue for its fiscal year and
// the two before, so one download gives a three-year breakdown. The facts are
// stored as the companyfacts statements are (sec-facts-repository.ts): on the
// accession's source, each with its token's precision proof, and the accession
// proven public by the download's completion. No model call.

import { createHash } from "node:crypto";
import { recordFactPrecisionAttestation } from "../../evidence/src/financial-attestations.ts";
import { extractXbrlExtensionSegments, type XbrlSegmentFactItem } from "../../evidence/src/reader/xbrl-segment-extractor.ts";
import { recentSubmissionRows, type FetchFilingInput, type FetchFilingResult, type SecSubmissions } from "../../evidence/src/sec-edgar.ts";
import { withTransaction } from "../../evidence/src/transaction.ts";
import type { QueryExecutor } from "../../evidence/src/types.ts";
import { FROZEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { issuerHoldsCik } from "../../shared/src/identifiers.ts";
import { isNonEmpty, type Outcome } from "../../shared/src/outcome.ts";
import { buildSecSource, sourceIdForAccession, US_GAAP_TO_METRIC_KEY } from "./sec-edgar.ts";
import { recordSecFetchPublication, secAccessionVersionHash } from "./sec-publication-proof.ts";

const SEGMENTS_AXIS = "us-gaap:StatementBusinessSegmentsAxis";
const GEOGRAPHY_AXES: ReadonlySet<string> = new Set(["srt:StatementGeographicalAxis", "us-gaap:StatementGeographicalAxis"]);
// A segment's own revenue or operating income is tagged on its member alone, or on its member as an
// operating segment of the consolidation; any other dimension is a slice of it.
const OPERATING_SEGMENT = "srt:ConsolidationItemsAxis=us-gaap:OperatingSegmentsMember";
// The concepts consolidated revenue is read from, in the order it prefers them.
const REVENUE_CONCEPTS = Object.keys(US_GAAP_TO_METRIC_KEY).filter((concept) => US_GAAP_TO_METRIC_KEY[concept] === "revenue");
const OPERATING_INCOME_CONCEPTS: ReadonlyArray<string> = ["OperatingIncomeLoss"];
// An instance's lexical decimal: stored exactly as written.
const DECIMAL = /^-?\d+(?:\.\d+)?$/u;
const DAY_MS = 86_400_000;
// ponytail: a larger instance (the biggest banks' run 15 MB) would hold the
// process for seconds while it parses; reading only its segment contexts is the upgrade.
const MAX_INSTANCE_BYTES = 25_000_000;

export type SegmentAxisKind = "business" | "geography";
export type SegmentMetricKey = "revenue" | "operating_income";

export type SegmentRevenue = Readonly<{
  segment: string;
  period_start: string;
  period_end: string;
  fiscal_year: number;
  // The instance's value as written, its currency, and where it says so.
  token: string;
  currency: string;
  locator: string;
}>;

export type SegmentFact = SegmentRevenue & Readonly<{
  axis: SegmentAxisKind;
  metric_key: SegmentMetricKey;
}>;

export type AnnualSegmentFinancials = Readonly<{
  period_end: string;
  business_revenue: ReadonlyArray<SegmentRevenue>;
  geographic_revenue: ReadonlyArray<SegmentRevenue>;
  segment_operating_income: ReadonlyArray<SegmentRevenue>;
  rows: ReadonlyArray<SegmentFact>;
}>;

function extractAnnualSegmentSlice(
  items: ReadonlyArray<XbrlSegmentFactItem>,
  focus: number,
  end: string,
  axisMatches: (axisName: string) => boolean,
  preferredConcepts: ReadonlyArray<string>,
): SegmentRevenue[] {
  const facts = items.filter((item): item is XbrlSegmentFactItem & { currency: string; period_start: string } =>
    axisMatches(item.axis.name)
    && item.context_dimensions.every((dimension) => dimension.axis.name === item.axis.name || `${dimension.axis.name}=${dimension.member.name}` === OPERATING_SEGMENT)
    && item.concept.prefix === "us-gaap" && preferredConcepts.includes(item.concept.local_name)
    && item.currency !== undefined && item.scale === 1 && DECIMAL.test(item.value_token)
    // A fiscal year, 52 or 53 weeks included.
    && item.period_start !== null && Math.abs(Date.parse(item.period_end) - Date.parse(item.period_start) - 365 * DAY_MS) <= 15 * DAY_MS);
  const groups = new Map<string, typeof facts>();
  for (const fact of facts) {
    const key = `${fact.member.name}|${fact.period_start}|${fact.period_end}`;
    groups.set(key, [...(groups.get(key) ?? []), fact]);
  }
  const rows = [...groups.values()].flatMap((group) => {
    const concept = preferredConcepts.find((name) => group.some((fact) => fact.concept.local_name === name));
    // A value stated twice is cited where the member stands alone, whatever the instance's order.
    const stated = group.filter((fact) => fact.concept.local_name === concept)
      .sort((a, b) => a.context_dimensions.length - b.context_dimensions.length || a.context_ref.localeCompare(b.context_ref));
    const [fact] = stated;
    if (fact === undefined || stated.some((other) => other.value_token !== fact.value_token || other.currency !== fact.currency)) return [];
    return [{
      segment: fact.member.label,
      period_start: fact.period_start,
      period_end: fact.period_end,
      // The year before the instance's ends about 365 days before its period end.
      fiscal_year: focus - Math.round((Date.parse(end) - Date.parse(fact.period_end)) / (365.25 * DAY_MS)),
      token: fact.value_token,
      currency: fact.currency,
      locator: `${fact.concept.name}@${fact.context_ref}`,
    }];
  });
  rows.sort((a, b) => a.segment.localeCompare(b.segment) || a.period_end.localeCompare(b.period_end));
  return rows;
}

function readInstanceHeader(xbrl: string): Readonly<{ focus: number; end: string }> | null {
  const focus = /<dei:DocumentFiscalYearFocus\b[^>]*>\s*(\d{4})\s*</u.exec(xbrl)?.[1];
  const end = /<dei:DocumentPeriodEndDate\b[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*</u.exec(xbrl)?.[1];
  if (focus === undefined || end === undefined) return null;
  return { focus: Number(focus), end };
}

function segmentFactItems(xbrl: string, end: string, localConcepts: ReadonlyArray<string>): XbrlSegmentFactItem[] {
  const concepts = localConcepts.map((concept) => `us-gaap:${concept}`);
  return extractXbrlExtensionSegments({ xbrl, source_id: "", as_of: end, concepts })
    .items
    .filter((item): item is XbrlSegmentFactItem => item.item_type === "xbrl_segment_fact");
}

/**
 * Each top-level business segment's revenue for each fiscal year an XBRL
 * instance states, and the instance's period end; null without its fiscal
 * year focus and period end. A segment and year whose preferred concept states
 * two values or currencies is left out.
 */
export function annualSegmentRevenue(xbrl: string): Readonly<{ period_end: string; rows: ReadonlyArray<SegmentRevenue> }> | null {
  const header = readInstanceHeader(xbrl);
  if (header === null) return null;
  const items = segmentFactItems(xbrl, header.end, REVENUE_CONCEPTS);
  const rows = extractAnnualSegmentSlice(items, header.focus, header.end, (axis) => axis === SEGMENTS_AXIS, REVENUE_CONCEPTS);
  return { period_end: header.end, rows };
}

/**
 * Each geographic region's revenue (StatementGeographicalAxis) for each fiscal
 * year an XBRL instance states, and the instance's period end; null without its
 * fiscal year focus and period end.
 */
export function annualGeographicRevenue(xbrl: string): Readonly<{ period_end: string; rows: ReadonlyArray<SegmentRevenue> }> | null {
  const header = readInstanceHeader(xbrl);
  if (header === null) return null;
  const items = segmentFactItems(xbrl, header.end, REVENUE_CONCEPTS);
  const rows = extractAnnualSegmentSlice(items, header.focus, header.end, (axis) => GEOGRAPHY_AXES.has(axis), REVENUE_CONCEPTS);
  return { period_end: header.end, rows };
}

/**
 * Each top-level business segment's operating income (OperatingIncomeLoss) for
 * each fiscal year an XBRL instance states, and the instance's period end; null
 * without its fiscal year focus and period end.
 */
export function annualSegmentOperatingIncome(xbrl: string): Readonly<{ period_end: string; rows: ReadonlyArray<SegmentRevenue> }> | null {
  const header = readInstanceHeader(xbrl);
  if (header === null) return null;
  const items = segmentFactItems(xbrl, header.end, OPERATING_INCOME_CONCEPTS);
  const rows = extractAnnualSegmentSlice(items, header.focus, header.end, (axis) => axis === SEGMENTS_AXIS, OPERATING_INCOME_CONCEPTS);
  return { period_end: header.end, rows };
}

/**
 * Extracts business-segment revenue, geographic revenue, and business-segment
 * operating income in one pass over the XBRL instance.
 */
export function annualSegmentFinancials(xbrl: string): AnnualSegmentFinancials | null {
  const header = readInstanceHeader(xbrl);
  if (header === null) return null;
  const items = segmentFactItems(xbrl, header.end, [...REVENUE_CONCEPTS, ...OPERATING_INCOME_CONCEPTS]);
  const business_revenue = extractAnnualSegmentSlice(items, header.focus, header.end, (axis) => axis === SEGMENTS_AXIS, REVENUE_CONCEPTS);
  const geographic_revenue = extractAnnualSegmentSlice(items, header.focus, header.end, (axis) => GEOGRAPHY_AXES.has(axis), REVENUE_CONCEPTS);
  const segment_operating_income = extractAnnualSegmentSlice(items, header.focus, header.end, (axis) => axis === SEGMENTS_AXIS, OPERATING_INCOME_CONCEPTS);
  const rows: SegmentFact[] = [
    ...business_revenue.map((row): SegmentFact => ({ ...row, axis: "business", metric_key: "revenue" })),
    ...segment_operating_income.map((row): SegmentFact => ({ ...row, axis: "business", metric_key: "operating_income" })),
    ...geographic_revenue.map((row): SegmentFact => ({ ...row, axis: "geography", metric_key: "revenue" })),
  ].sort((a, b) => a.axis.localeCompare(b.axis) || a.metric_key.localeCompare(b.metric_key) || a.segment.localeCompare(b.segment) || a.period_end.localeCompare(b.period_end));
  return { period_end: header.end, business_revenue, geographic_revenue, segment_operating_income, rows };
}

export type SecArchiveClient = {
  fetchSubmissions(cik: number): Promise<SecSubmissions>;
  fetchFiling(input: FetchFilingInput): Promise<FetchFilingResult>;
};

/**
 * Stores the segment figures of the issuer's latest 10-K, in one transaction:
 * its segments, defined as of the 10-K's period end, and a fact per segment,
 * metric and fiscal year. Stored with the rows this read stored, so a 10-K read
 * before stores what a newer extraction reads in it (operating income,
 * geographic revenue); empty for a frozen golden issuer, one with no usable CIK
 * or 10-K, an instance too large to read, a filing with no business segments,
 * or one whose every row is on file. A failure fetching or storing throws.
 */
export async function hydrateSecIssuerSegments(
  db: QueryExecutor,
  input: { issuerId: string; secClient: SecArchiveClient; logger?: Pick<Console, "warn"> },
): Promise<Outcome<Readonly<{ segment: string; fiscal_year: number; axis: SegmentAxisKind; metric_key: SegmentMetricKey }>>> {
  if (FROZEN_ISSUER_IDS.has(input.issuerId)) return { status: "empty", reason: "frozen_issuer" };
  const { rows: [issuer] } = await db.query<{ cik: string | null }>(`select cik from issuers where issuer_id = $1`, [input.issuerId]);
  const cik = Number(issuer?.cik);
  if (!Number.isInteger(cik) || cik <= 0) return { status: "empty", reason: "no_cik" };
  const latest = recentSubmissionRows((await input.secClient.fetchSubmissions(cik)).filings.recent).find((row) => row.form === "10-K");
  // EDGAR extracts an inline XBRL filing's instance beside its primary document.
  if (latest === undefined || !latest.primaryDocument.endsWith(".htm")) return { status: "empty", reason: "no_inline_xbrl_10k" };
  const document = latest.primaryDocument.replace(/\.htm$/u, "_htm.xml");
  const fetched = await input.secClient.fetchFiling({ cik, accession_number: latest.accession, document });
  if (fetched.bytes.length > MAX_INSTANCE_BYTES) {
    (input.logger ?? console).warn(`[sec-segments] ${latest.accession}: XBRL instance of ${fetched.bytes.length} bytes not read`);
    return { status: "empty", reason: "xbrl_instance_too_large" };
  }
  const read = annualSegmentFinancials(new TextDecoder("utf-8").decode(fetched.bytes));
  if (read === null || !isNonEmpty(read.rows)) return { status: "empty", reason: "no_business_segments" };
  const rows = read.rows;
  const source = buildSecSource({
    source_id: sourceIdForAccession(latest.accession),
    cik,
    accession_number: latest.accession,
    retrieved_at: fetched.retrievedAt,
    content_hash: secAccessionVersionHash(latest.accession),
  });
  return withTransaction(db, async ({ db: tx }) => {
    if (!(await issuerHoldsCik(tx, input.issuerId, cik))) return { status: "empty", reason: "cik_moved" };
    // The accession's source, as the companyfacts statements store it. An
    // `on conflict do update` returning the row sees a concurrent transaction's
    // commit after waiting on the unique index, unlike a CTE `union all select`
    // which reads the statement's starting snapshot.
    const { rows: [stored] } = await tx.query<{ content_hash: string | null }>(
      `insert into sources (source_id, provider, kind, canonical_url, trust_tier, license_class, retrieved_at, content_hash)
       values ($1::uuid, $2, $3, $4, $5, $6, $7::timestamptz, $8)
       on conflict (source_id) do update set retrieved_at = sources.retrieved_at
         where sources.content_hash is not distinct from excluded.content_hash
       returning content_hash`,
      [source.source_id, source.provider, source.kind, source.canonical_url, source.trust_tier, source.license_class, source.retrieved_at, source.content_hash],
    );
    if (stored?.content_hash !== source.content_hash) throw new Error(`sec_edgar source ${source.source_id} has another content_hash; a source version never changes`);
    await recordSecFetchPublication(tx, {
      sourceId: source.source_id,
      accessionNumber: latest.accession,
      evidence: { url: fetched.url, body_sha256: createHash("sha256").update(fetched.bytes).digest("hex"), completed_at: fetched.retrievedAt },
    });
    const definedAt = `${read.period_end}T00:00:00.000Z`;
    const segmentIds = new Map<string, string>();
    for (const axis of ["business", "geography"] as const) {
      const names = [...new Set(rows.filter((row) => row.axis === axis).map((row) => row.segment))];
      if (names.length === 0) continue;
      const segmentRows = (await tx.query<{ name: string; segment_id: string }>(
        `insert into segments (issuer_id, axis, name, definition_as_of)
         select $1::uuid, $2, name, $4::timestamptz from unnest($3::text[]) as name
         on conflict (issuer_id, axis, name, definition_as_of) do update set name = excluded.name
         returning name, segment_id::text as segment_id`,
        [input.issuerId, axis, names, definedAt],
      )).rows;
      for (const row of segmentRows) segmentIds.set(`${axis}|${row.name}`, row.segment_id);
    }
    const metricKeys = [...new Set(rows.map((row) => row.metric_key))];
    const metricRows = (await tx.query<{ metric_key: string; metric_id: string }>(
      `select metric_key, metric_id::text as metric_id from metrics where metric_key = any($1::text[])`,
      [metricKeys],
    )).rows;
    const metricIds = new Map(metricRows.map((row) => [row.metric_key, row.metric_id] as const));
    for (const key of metricKeys) {
      if (!metricIds.has(key)) throw new Error(`metric '${key}' missing from db/seed/metrics.sql`);
    }
    const storedRows: Array<Readonly<{ segment: string; fiscal_year: number; axis: SegmentAxisKind; metric_key: SegmentMetricKey }>> = [];
    for (const row of rows) {
      const { rows: [inserted] } = await tx.query<{ fact_id: string }>(
        `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period,
                            value_num, unit, currency, scale, as_of, observed_at, source_id, method, verification_status,
                            freshness_class, coverage_level, confidence)
         values ('segment', $1::uuid, $2::uuid, 'fiscal_y', $3::date, $4::date, $5, 'FY', $6::numeric, 'currency', $7, 1,
                 $8::timestamptz, $8::timestamptz, $9::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1)
         on conflict do nothing
         returning fact_id::text as fact_id`,
        // Dated and observed when the download completed, as the companyfacts statements are dated.
        [segmentIds.get(`${row.axis}|${row.segment}`), metricIds.get(row.metric_key), row.period_start, row.period_end, row.fiscal_year, row.token, row.currency, fetched.retrievedAt, source.source_id],
      );
      // A fact stored before carries the proof it was stored with.
      if (inserted === undefined) continue;
      storedRows.push({ segment: row.segment, fiscal_year: row.fiscal_year, axis: row.axis, metric_key: row.metric_key });
      await recordFactPrecisionAttestation(tx, {
        fact_id: inserted.fact_id,
        precision_class: "source_token_preserved",
        raw_token: row.token,
        token_proof_hash: createHash("sha256").update(JSON.stringify(["sec_xbrl_instance.v1", cik, latest.accession, document, row.locator, row.token])).digest("hex"),
        source_locator: `${fetched.url}#${row.locator}`,
        validation_method: "sec_xbrl_instance_token.v1",
      });
    }
    return isNonEmpty(storedRows) ? { status: "stored", rows: storedRows } : { status: "empty", reason: "latest_10k_on_file" };
  });
}
