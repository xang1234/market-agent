// The Company Dossier's synthetic rows beside the golden dataset: NVIDIA's cash flow,
// balance sheet, guidance, Form 4, 13F, 8-K, 10-K and consensus rows (some past the
// golden cutoff or another user's), for the suites that read a dossier on Postgres.
import { createHash, randomUUID } from "node:crypto";

import { recordFactPrecisionAttestation, recordSourcePublicationAttestation } from "../../evidence/src/financial-attestations.ts";
import { recordFactFinancialContext } from "../../evidence/src/financial-context.ts";
import { GOLDEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { GOLDEN_AS_OF, GOLDEN_COMPANIES, MARKET_SOURCE_ID } from "./golden/dataset.ts";

export const USER_ID = "7a000000-0000-4000-8000-000000000001";
export const OTHER_USER = "7a000000-0000-4000-8000-000000000002";
export const NVDA = GOLDEN_ISSUER_IDS.NVDA;
export const AMD = GOLDEN_ISSUER_IDS.AMD;
const NVDA_LISTING = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!.listing_id;
const KNOWN = "2026-03-01T00:00:00.000Z";
const LATER = "2026-10-01T00:00:00.000Z";

export type Db = { query: (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

async function source(db: Db, kind: string, url: string, user: string | null = null, publishedAt: string | null = KNOWN): Promise<string> {
  const hash = createHash("sha256").update(url).digest("hex");
  const { rows } = await db.query(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id, content_hash)
     values ('sec_edgar', $1::source_kind, $2, 'primary', 'public', $3::timestamptz, $4::uuid, $5) returning source_id::text as id`,
    [kind, url, publishedAt ?? KNOWN, user, `sha256:${hash}`],
  );
  const id = rows[0]!.id as string;
  if (kind === "filing" && publishedAt !== null) {
    await recordSourcePublicationAttestation(db as never, {
      source_id: id,
      document_id: null,
      source_version_hash: hash,
      available_not_before: null,
      available_no_later_than: publishedAt,
      timing_precision: "instant",
      source_timezone: "UTC",
      proof_method: "controlled_public_fetch",
      proof_ref: url,
      proof_hash: hash,
      mapping_version: "dossier-fixture-declaration.v1",
    });
  }
  return id;
}

async function document(db: Db, sourceId: string, title: string, publishedAt: string, readState: unknown = null): Promise<string> {
  const { rows } = await db.query(
    `insert into documents (source_id, kind, title, published_at, content_hash, raw_blob_id, parse_status, created_at, read_state, provider_doc_id)
     values ($1::uuid, 'filing', $2, $3::timestamptz, $4, $5, 'parsed', $3::timestamptz, $6::jsonb, $7) returning document_id::text as id`,
    [sourceId, title, publishedAt, `sha256:${randomUUID().replaceAll("-", "").padEnd(64, "0")}`, `blob:${randomUUID()}`, readState === null ? null : JSON.stringify(readState), `0001045810-26-${randomUUID().slice(0, 6)}`],
  );
  await db.query(`insert into mentions (document_id, subject_kind, subject_id, prominence, confidence, created_at) values ($1::uuid, 'issuer', $2::uuid, 'headline', 1, $3::timestamptz)`, [rows[0]!.id, NVDA, publishedAt]);
  return rows[0]!.id as string;
}

async function claim(db: Db, input: { documentId: string; sourceId: string; predicate: string; text: string; createdAt: string; period?: { kind: string; end: string } }): Promise<string> {
  const { rows } = await db.query(
    `insert into claims (document_id, predicate, text_canonical, polarity, modality, reported_by_source_id, attributed_to_type, attributed_to_id,
                         effective_time, confidence, status, created_at, updated_at, period_kind, period_end, period_bound_at)
     values ($1::uuid, $2, $3, 'neutral', 'asserted', $4::uuid, 'issuer', $5, $6::timestamptz, 0.95, 'extracted', $6::timestamptz, $6::timestamptz, $7, $8::date, $9::timestamptz)
     returning claim_id::text as id`,
    [input.documentId, input.predicate, input.text, input.sourceId, NVDA, input.createdAt, input.period?.kind ?? null, input.period?.end ?? null, input.period ? input.createdAt : null],
  );
  await db.query(`insert into claim_arguments (claim_id, subject_kind, subject_id, role, created_at) values ($1::uuid, 'issuer', $2::uuid, 'subject', $3::timestamptz)`, [rows[0]!.id, NVDA, input.createdAt]);
  return rows[0]!.id as string;
}

export async function seedNvdaRows(db: Db) {
  const filing = await source(db, "filing", "https://www.sec.gov/nvda-10k-fy2026", null, KNOWN);
  const q1Filing = await source(db, "filing", "https://www.sec.gov/nvda-10q-q1-fy2027", null, "2026-05-25T00:00:00.000Z");
  const lateFiling = await source(db, "filing", "https://www.sec.gov/nvda-10q-q2-fy2027", null, LATER);
  const fact = async (metric: string, kind: string, end: string, value: string, extra: { start?: string; fy?: number; fp?: string; reported?: string; sourceId?: string } = {}) => {
    const reportedAt = extra.reported ?? KNOWN;
    const { rows } = await db.query(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, $3, $4::date, $5::date, $6, $7, $8::numeric, $9, $10, $11::timestamptz, $11::timestamptz, $11::timestamptz,
              $12::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = $2
       returning fact_id::text as id`,
      [NVDA, metric, kind, extra.start ?? null, end, extra.fy ?? 2026, extra.fp ?? "FY", value, metric.includes("shares") ? "shares" : metric === "eps_diluted" ? "currency_per_share" : "currency",
        metric.includes("shares") ? null : "USD", reportedAt, extra.sourceId ?? filing],
    );
    const factId = rows[0]!.id as string;
    const locator = `dossier-db-fixtures:${metric}:${kind}:${end}`;
    await recordFactPrecisionAttestation(db as never, {
      fact_id: factId,
      precision_class: "source_token_preserved",
      raw_token: value,
      token_proof_hash: createHash("sha256").update(`${locator}=${value}`).digest("hex"),
      source_locator: locator,
      validation_method: "dossier_fixture_declared_token.v1",
    });
    const splitRestated = metric === "shares_outstanding" || metric === "eps_diluted" || metric === "weighted_average_diluted_shares";
    await recordFactFinancialContext(db as never, {
      fact_id: factId,
      context_version: "dossier_fixture_context.v1",
      period_type: kind === "point" ? "instant" : "duration",
      dimension_scope: "consolidated",
      dimension_members: [],
      reporting_basis: "as_reported",
      ...(splitRestated
        ? { adjustment_basis: "as_filed" as const, as_filed_on: metric === "shares_outstanding" ? end : reportedAt.slice(0, 10) }
        : { adjustment_basis: "unadjusted" as const }),
      share_basis: metric === "eps_diluted" || metric === "weighted_average_diluted_shares" ? "diluted" : "not_applicable",
      fiscal_calendar_version: "dossier_fixture_fiscal_year.v1",
      disclosure_relation: "original",
      source_context_ref: locator,
    });
  };
  const fy = { start: "2025-01-27", fy: 2026, fp: "FY" };
  await fact("net_income_consolidated", "fiscal_y", "2026-01-25", "112507000000", fy);
  await fact("operating_cash_flow", "fiscal_y", "2026-01-25", "102700000000", fy);
  await fact("capex", "fiscal_y", "2026-01-25", "5800000000", fy);
  await fact("stock_based_compensation", "fiscal_y", "2026-01-25", "6400000000", fy);
  await fact("eps_diluted", "fiscal_y", "2026-01-25", "4.58", fy);
  await fact("weighted_average_diluted_shares", "fiscal_y", "2026-01-25", "24500000000", fy);
  await fact("net_income_consolidated", "fiscal_q", "2026-01-25", "35400000000", { start: "2025-10-27", fy: 2026, fp: "Q4" });
  await fact("operating_cash_flow", "fiscal_q", "2026-01-25", "36200000000", { start: "2025-10-27", fy: 2026, fp: "Q4" });
  await fact("capex", "fiscal_q", "2026-01-25", "1700000000", { start: "2025-10-27", fy: 2026, fp: "Q4" });
  await fact("cash_and_equivalents", "point", "2026-01-25", "43200000000");
  await fact("long_term_debt_noncurrent", "point", "2026-01-25", "8500000000");
  await fact("shares_outstanding", "point", "2026-05-20", "24300000000", { fy: 2027, fp: "Q1", reported: "2026-05-25T00:00:00.000Z", sourceId: q1Filing });
  // Filed after the cutoff: not known at it.
  await fact("shares_outstanding", "point", "2026-08-20", "1", { reported: LATER, fy: 2027, fp: "Q2", sourceId: lateFiling });
  await db.query(`insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1::uuid, $2::timestamptz, $3::uuid)`, [NVDA_LISTING, GOLDEN_AS_OF, MARKET_SOURCE_ID]);

  // The guidance in the Q3 release for Q4, and Q4's reported revenue in the next.
  const q3Release = await document(db, filing, "8-K", "2025-11-19T21:00:00.000Z");
  const q4Release = await document(db, filing, "8-K", "2026-02-25T21:00:00.000Z");
  const guide = await claim(db, { documentId: q3Release, sourceId: filing, predicate: "guidance.revenue", text: "Revenue is expected to be $62.0 billion, plus or minus 2%.", createdAt: "2025-11-20T00:00:00.000Z" });
  await db.query(
    `insert into earnings_release_quarters (document_id, issuer_id, quarter_end, filed_on, created_at) values
       ($1::uuid, $3::uuid, '2025-10-26', '2025-11-19', '2025-11-20T00:00:00Z'), ($2::uuid, $3::uuid, '2026-01-25', '2026-02-25', '2026-02-26T00:00:00Z')`,
    [q3Release, q4Release, NVDA],
  );
  await db.query(
    `insert into earnings_release_figures (document_id, claim_id, kind, metric, basis, low, high, quote, created_at) values
       ($1::uuid, $3::uuid, 'guidance', 'revenue', 'gaap', 60760000000, 63240000000, 'Revenue is expected to be $62.0 billion, plus or minus 2%.', '2025-11-20T00:00:00Z'),
       ($2::uuid, null, 'result', 'revenue', 'gaap', 62100000000, 62100000000, 'Revenue was $62.1 billion.', '2026-02-26T00:00:00Z')`,
    [q3Release, q4Release, guide],
  );

  // Form 4: a CEO's $18M sale; a sale under $100k, a 10% owner's, and one past the cutoff are left out.
  const form4 = await source(db, "filing", "https://www.sec.gov/nvda-form4");
  const insider = (name: string, role: string, date: string, shares: string, price: string, filed: string) =>
    db.query(
      `insert into insider_transactions (issuer_id, insider_name, insider_role, transaction_date, transaction_code, transaction_type, acquired_disposed,
                                         shares, price, value, source_id, accession, filed_at, created_at)
       values ($1::uuid, $2, $3, $4::date, 'S', 'sell', 'D', $5::numeric, $6::numeric, $5::numeric * $6::numeric, $7::uuid, $8, $9::timestamptz, $9::timestamptz)`,
      [NVDA, name, role, date, shares, price, form4, `0001-${name}`, filed],
    );
  await insider("Jensen Huang", "President and CEO", "2026-06-15", "100000", "180", "2026-06-17T00:00:00Z");
  await insider("Small Seller", "Director", "2026-06-16", "200", "180", "2026-06-17T00:00:00Z");
  await insider("Big Fund", "10% Owner", "2026-06-16", "1000000", "180", "2026-06-17T00:00:00Z");
  await insider("Late Seller", "CFO", "2026-08-28", "100000", "180", "2026-09-02T00:00:00Z");

  // 13F: the June period is the latest filed by the cutoff; September's is filed after it.
  const thirteenF = await source(db, "filing", "https://www.sec.gov/13f");
  const holding = (cik: string, name: string, shares: string, value: string, period: string, filed: string) =>
    db.query(
      `insert into institutional_holdings (filer_cik, filer_name, issuer_id, cusip, shares, value_usd, filing_period, filing_date, source_id, accession, created_at)
       values ($1, $2, $3::uuid, '67066G104', $4::numeric, $5::numeric, $6::date, $7::date, $8::uuid, $1 || $6, $7::timestamptz)`,
      [cik, name, NVDA, shares, value, period, filed, thirteenF],
    );
  await holding("102909", "Vanguard Group", "2100000000", "378000000000", "2026-06-30", "2026-08-14");
  await holding("1364742", "BlackRock", "1800000000", "324000000000", "2026-06-30", "2026-08-14");
  // $90B sorts ahead of $378B lexicographically ("9" > "3"), so numeric ordering keeps it third.
  await holding("999999", "Alpha Small", "500000000", "90000000000", "2026-06-30", "2026-08-14");
  await holding("102909", "Vanguard Group", "2200000000", "400000000000", "2026-09-30", "2026-11-14");

  // An 8-K officer change in the window, and one another user uploaded.
  const eightK = await document(db, filing, "8-K", "2026-05-01T20:00:00.000Z");
  const officer = await claim(db, { documentId: eightK, sourceId: filing, predicate: "material_event.officer_change", text: "Material event reported via 8-K: officer change (5.02).", createdAt: "2026-05-02T00:00:00.000Z" });
  const privateSource = await source(db, "filing", "https://example.test/other-user-8k", OTHER_USER);
  const privateDoc = await document(db, privateSource, "8-K", "2026-05-03T20:00:00.000Z");
  const privateClaim = await claim(db, { documentId: privateDoc, sourceId: privateSource, predicate: "material_event.material_agreement", text: "Material event reported via 8-K: material agreement (1.01).", createdAt: "2026-05-04T00:00:00.000Z" });
  for (const [claimId, sourceId, at] of [[officer, filing, "2026-05-01T00:00:00Z"], [privateClaim, privateSource, "2026-05-03T00:00:00Z"]] as const) {
    const { rows } = await db.query(
      `insert into events (event_type, occurred_at, status, source_claim_ids, source_ids, payload_json, created_at)
       values ('officer_change', $1::timestamptz, 'reported', $2::jsonb, $3::jsonb, '{"form": "8-K", "item_code": "5.02"}', $1::timestamptz) returning event_id::text as id`,
      [at, JSON.stringify([claimId]), JSON.stringify([sourceId])],
    );
    await db.query(`insert into event_subjects (event_id, subject_kind, subject_id, role, created_at) values ($1::uuid, 'issuer', $2::uuid, 'subject', $3::timestamptz)`, [rows[0]!.id, NVDA, at]);
  }

  // The FY2026 10-K, both items read, and management's explanation of Q4.
  const tenK = await document(db, filing, "10-K", "2026-02-26T21:00:00.000Z", { "1": { state: "read" }, "1A": { state: "read" } });
  await claim(db, { documentId: tenK, sourceId: filing, predicate: "business.competition", text: "We compete with AMD and Intel in data center accelerators.", createdAt: "2026-03-01T00:00:00.000Z" });
  await claim(db, { documentId: tenK, sourceId: filing, predicate: "risk.factor", text: "We depend on third-party foundries to manufacture our products.", createdAt: "2026-03-01T00:00:00.000Z" });
  await claim(db, { documentId: q4Release, sourceId: filing, predicate: "management.explanation.revenue", text: "Data Center revenue grew on demand for Blackwell systems.", createdAt: "2026-02-26T00:00:00.000Z", period: { kind: "fiscal_q", end: "2026-01-25" } });

  // Consensus captured three days before the cutoff, and one after it.
  for (const [day, value] of [["2026-08-28", "25.5"], ["2026-09-03", "99"]] as const) {
    await db.query(
      `insert into consensus_captures (issuer_id, listing_id, source_id, captured_on, retrieved_at, field_key, raw_label, raw_value, value, unit)
       values ($1::uuid, $2::uuid, '00000000-0000-4000-a000-000000000015', $3::date, $3::timestamptz, 'eps_growth_next_5y', 'EPS next 5Y', $4 || '%', $4::numeric, 'percent')`,
      [NVDA, NVDA_LISTING, day, value],
    );
  }
}
