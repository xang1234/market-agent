import assert from "node:assert/strict";
import test from "node:test";

import { createHash, randomUUID } from "node:crypto";
import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { createFact } from "../../evidence/src/fact-repo.ts";
import { recordFactPrecisionAttestation } from "../../evidence/src/financial-attestations.ts";
import { recordFactFinancialContext } from "../../evidence/src/financial-context.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { loadIssuerConsensus, loadIssuerFacts, loadIssuerSegments, loadStoredFilings, loadTurnDossier } from "../src/dossier-loaders.ts";
import { buildTurnDossier, renderDossierMarkdown } from "../src/dossier.ts";
import { companyRead } from "./dossier-fixtures.ts";
import { GOLDEN_AS_OF, GOLDEN_COMPANIES, GOLDEN_SOURCE_ID, seedGoldenDataset } from "./golden/dataset.ts";

const NVDA = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!;
const FINVIZ = "00000000-0000-4000-a000-000000000015";
const USER = "7a000000-0000-4000-8000-000000000011";
const OTHER_USER = "7a000000-0000-4000-8000-000000000012";
const AS_OF = "2026-09-01T00:00:00.000Z";

test("consensus captures are read back 107 days from the cutoff, retrieved by it and visible to the user, and none when the latest is over 7 days old", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for consensus history coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-consensus-history");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  for (const [id, email] of [[USER, "consensus@chat.example.test"], [OTHER_USER, "other-consensus@chat.example.test"]]) {
    await client.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  const { rows: [{ source_id: privateSource }] } = await client.query<{ source_id: string }>(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
     values ('finviz_dev_consensus', 'reference_data', 'https://finviz.com/private', 'tertiary', 'free_dev', '2026-01-01T00:00:00Z', $1::uuid) returning source_id::text`,
    [OTHER_USER],
  );
  const capture = (day: string, value: string, retrievedAt = `${day}T21:00:00.000Z`, source = FINVIZ) => client.query(
    `insert into consensus_captures (issuer_id, listing_id, source_id, captured_on, retrieved_at, field_key, raw_label, raw_value, value, unit)
     values ($1::uuid, $2::uuid, $3::uuid, $4::date, $5::timestamptz, 'eps_growth_next_5y', 'EPS next 5Y', $6 || '%', $6::numeric, 'percent')`,
    [NVDA.issuer_id, NVDA.listing_id, source, day, retrievedAt, value],
  );
  await capture("2026-08-28", "25.5");
  await capture("2026-07-27", "22");
  await capture("2026-05-30", "20");
  // Before the window, after the cutoff, retrieved after the cutoff, and another user's.
  await capture("2026-05-16", "10");
  await capture("2026-09-03", "99");
  await capture("2026-08-30", "98", "2026-09-02T00:00:00.000Z");
  await capture("2026-08-31", "97", "2026-08-31T21:00:00.000Z", privateSource);

  const read = (asOf: string) => loadIssuerConsensus(client as unknown as QueryExecutor, { issuer_id: NVDA.issuer_id, as_of: asOf, user_id: USER });
  const rows = await read(AS_OF);
  assert.deepEqual(rows.map((row) => [row.captured_on, row.raw_value]), [["2026-08-28", "25.5%"], ["2026-07-27", "22%"], ["2026-05-30", "20%"]]);
  const markdown = renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead([], { consensus: { status: "ok", data: rows } })] }));
  assert.match(markdown, /- Analyst consensus: EPS next 5Y, captured 2026-08-28: 25\.50% \[D1\]; 30-day change since 2026-07-27: 3\.50 pp \[D2\]; 90-day change since 2026-05-30: 5\.50 pp \[D3\]\n- No 60-day change: no capture on file from 2026-06-19 to 2026-06-29\.\n/u);
  // Seventeen days after the latest capture, consensus is not current, so no history is read as it.
  assert.deepEqual(await read("2026-09-20T00:00:00.000Z"), []);
});

test("the accounting lines, segment operating income and geographic revenue are read under revenue's rules, each in its own field", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for dossier loader coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-accounting-segments");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  const db = client as unknown as QueryExecutor;
  const metricId = async (key: string) => (await client.query<{ id: string }>(`select metric_id::text as id from metrics where metric_key = $1`, [key])).rows[0]!.id;
  // A fact on the golden filing, precision-proven unless `proven` is false; an issuer fact also carries its consolidated context.
  const filed = async (input: { subject_kind: "issuer" | "segment"; subject_id: string; metric: string; kind: "point" | "fiscal_q" | "fiscal_y"; start: string | null; end: string; fiscal_year: number; fiscal_period: string; value: string; proven?: boolean }) => {
    const row = await createFact(client, {
      subject_kind: input.subject_kind, subject_id: input.subject_id, metric_id: await metricId(input.metric), period_kind: input.kind,
      period_start: input.start, period_end: input.end, fiscal_year: input.fiscal_year, fiscal_period: input.fiscal_period,
      value_num: Number(input.value), unit: "currency", currency: "USD", as_of: GOLDEN_AS_OF, reported_at: GOLDEN_AS_OF, observed_at: GOLDEN_AS_OF,
      source_id: GOLDEN_SOURCE_ID, method: "reported", verification_status: "authoritative", freshness_class: "filing_time", coverage_level: "full",
      entitlement_channels: ["app"], confidence: 1,
    });
    const locator = `dossier-loaders-test:${input.metric}:${input.subject_id}:${input.end}`;
    if (input.proven !== false) {
      await recordFactPrecisionAttestation(client, {
        fact_id: row.fact_id, precision_class: "source_token_preserved", raw_token: input.value,
        token_proof_hash: createHash("sha256").update(`${locator}=${input.value}`).digest("hex"), source_locator: locator, validation_method: "golden_fixture_declared_token.v1",
      });
    }
    if (input.subject_kind === "issuer") {
      await recordFactFinancialContext(client, {
        fact_id: row.fact_id, context_version: "golden_fixture_context.v1", period_type: input.kind === "point" ? "instant" : "duration", dimension_scope: "consolidated",
        dimension_members: [], reporting_basis: "as_reported", adjustment_basis: "unadjusted", share_basis: "not_applicable",
        fiscal_calendar_version: "golden_fixture_fiscal_year.v1", disclosure_relation: "original", source_context_ref: locator,
      });
    }
    return row.fact_id;
  };
  const issuer = { subject_kind: "issuer" as const, subject_id: NVDA.issuer_id, fiscal_year: 2026, fiscal_period: "FY" };
  const receivable = await filed({ ...issuer, metric: "accounts_receivable", kind: "point", start: null, end: "2026-01-25", value: "23065000000" });
  const research = await filed({ ...issuer, metric: "research_and_development", kind: "fiscal_y", start: "2025-01-27", end: "2026-01-25", value: "12914000000" });
  const unproven = await filed({ ...issuer, metric: "inventory", kind: "point", start: null, end: "2026-01-25", value: "19784000000", proven: false });
  // Days inventory and payables read cost of revenue first (accounting-quality.ts), for a filer with no gross profit line.
  const cost = await filed({ ...issuer, metric: "cost_of_revenue", kind: "fiscal_y", start: "2025-01-27", end: "2026-01-25", value: "62475000000" });

  const segment = async (axis: string, name: string) => (await client.query<{ id: string }>(
    `insert into segments (issuer_id, axis, name, definition_as_of) values ($1::uuid, $2, $3, $4::timestamptz)
     on conflict (issuer_id, axis, name, definition_as_of) do update set name = excluded.name returning segment_id::text as id`,
    [NVDA.issuer_id, axis, name, GOLDEN_AS_OF],
  )).rows[0]!.id;
  const q4 = { subject_kind: "segment" as const, kind: "fiscal_q" as const, start: "2025-10-27", end: "2026-01-25", fiscal_year: 2026, fiscal_period: "Q4" };
  const income = await filed({ ...q4, subject_id: await segment("business", "Data Center"), metric: "operating_income", value: "35000000000" });
  const states = await filed({ ...q4, subject_id: await segment("geography", "United States"), metric: "revenue", value: "31050000000" });
  await filed({ ...q4, subject_id: await segment("geography", "Taiwan"), metric: "revenue", value: "31050000000", proven: false });

  const read = { issuer_id: NVDA.issuer_id, as_of: AS_OF, user_id: USER };
  const facts = await loadIssuerFacts(db, read);
  assert.deepEqual([receivable, research, cost, unproven].map((id) => facts.some((row) => row.fact_id === id)), [true, true, true, false], "an unproven inventory figure is not read");
  const segments = await loadIssuerSegments(db, read);
  assert.deepEqual(segments.revenue.map((row) => row.segment_name).sort(), ["Automotive", "Data Center", "Gaming", "OEM & Other", "Professional Visualization"], "business revenue alone");
  assert.deepEqual(segments.operating_income.map((row) => [row.segment_name, row.fact_id]), [["Data Center", income]]);
  assert.deepEqual(segments.geographic_revenue.map((row) => [row.segment_name, row.fact_id]), [["United States", states]], "an unproven region is not read");

  const markdown = renderDossierMarkdown(await loadTurnDossier(db, { issuer_ids: [NVDA.issuer_id], as_of: AS_OF, user_id: USER, snapshot_id: randomUUID() }));
  assert.match(markdown, /\n- Data Center: \$55\.20B \[F\d+\], 88\.89% \[D\d+\] of revenue, operating income \$35\.00B \[F\d+\], 63\.41% \[D\d+\] operating margin\n/u);
  assert.match(markdown, /\n### Revenue by geography, Q4 FY2026 \(only period on file; no prior geographic history\)\n- United States: \$31\.05B \[F\d+\], 50\.00% \[D\d+\] of revenue\n/u);
  // 12.914B of R&D on 209.911B of FY2026 revenue.
  assert.match(markdown, /\n- R&D % of revenue \(FY2026\): 6\.15% \[D\d+\]\n/u);
});

test("filings filed the same day are ordered by accession, latest first, never by their random document ids", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for dossier loader coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-stored-filings-order");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  const filedAt = "2026-08-20T21:00:00Z";
  // The later accession has the higher-sorting document id's opposite; one with no accession sorts last.
  const filing = async (documentId: string, accession: string | null) => {
    await client.query(
      `insert into documents (document_id, source_id, kind, title, published_at, content_hash, raw_blob_id, parse_status, created_at, provider_doc_id)
       values ($1::uuid, $2::uuid, 'filing', '10-Q', $3::timestamptz, $4, 'blob:' || $1, 'parsed', $3::timestamptz, $5)`,
      [documentId, GOLDEN_SOURCE_ID, filedAt, `sha256:${createHash("sha256").update(documentId).digest("hex")}`, accession],
    );
    await client.query(
      `insert into mentions (document_id, subject_kind, subject_id, prominence, confidence, created_at) values ($1::uuid, 'issuer', $2::uuid, 'headline', 1, $3::timestamptz)`,
      [documentId, NVDA.issuer_id, filedAt],
    );
  };
  await filing("00000000-0000-4000-8000-000000000001", null);
  await filing("00000000-0000-4000-8000-000000000002", "0001045810-26-000001");
  await filing("ffffffff-0000-4000-8000-000000000003", "0001045810-26-000002");
  const filings = await loadStoredFilings(client as unknown as QueryExecutor, { issuer_id: NVDA.issuer_id, as_of: AS_OF, user_id: null }, "10-Q", 20);
  assert.deepEqual(filings.filter((row) => row.filed_on === "2026-08-20").map((row) => row.accession), ["0001045810-26-000002", "0001045810-26-000001", null]);
});
