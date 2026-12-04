// The Company Dossier end to end on Postgres: the golden
// dataset plus synthetic cash flow, balance sheet, guidance, Form 4, 13F, 8-K,
// 10-K and consensus rows (some past the cutoff or another user's), read at
// the golden cutoff; a writer's answer citing it resolved into one rich_text
// block; and that block, with the price chart it cites, sealed in strict mode
// beside one logged tool call. A cited fact then opens in the inspector.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { Pool } from "pg";

import { bootstrapDatabase, connectedClient, dockerAvailable, registerLifoCleanup } from "../../../db/test/docker-pg.ts";
import { loadEvidenceInspection } from "../../evidence/src/inspector.ts";
import { loadVerifierFactsForRefs, loadVerifierRowsForRefs } from "../../evidence/src/local-runtime-evidence.ts";
import { hashJsonValue } from "../../observability/src/tool-call.ts";
import { STAGED_SNAPSHOT_MANIFEST, type SnapshotManifestDraft } from "../../snapshot/src/manifest-staging.ts";
import { sealSnapshotInTransaction, snapshotTransactionClient } from "../../snapshot/src/snapshot-sealer.ts";
import { GOLDEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { buildDossierRichTextBlock, chartSeriesRefs } from "../src/citation-resolver.ts";
import { renderDossierMarkdown, type DossierEntry, type TurnDossier } from "../src/dossier.ts";
import { loadIssuerEvents, loadIssuerHolders, loadIssuerInsiders, loadTurnDossier, searchIssuerDocuments } from "../src/dossier-loaders.ts";
import { computeValuation } from "../src/valuation-tool.ts";
import { GOLDEN_AS_OF, GOLDEN_COMPANIES, MARKET_SOURCE_ID, seedGoldenDataset } from "./golden/dataset.ts";

const USER_ID = "7a000000-0000-4000-8000-000000000001";
const OTHER_USER = "7a000000-0000-4000-8000-000000000002";
const NVDA = GOLDEN_ISSUER_IDS.NVDA;
const AMD = GOLDEN_ISSUER_IDS.AMD;
const NVDA_LISTING = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!.listing_id;
const KNOWN = "2026-03-01T00:00:00.000Z";
const LATER = "2026-10-01T00:00:00.000Z";

type Db = { query: (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

async function source(db: Db, kind: string, url: string, user: string | null = null): Promise<string> {
  const { rows } = await db.query(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
     values ('sec_edgar', $1::source_kind, $2, 'primary', 'public', $3::timestamptz, $4::uuid) returning source_id::text as id`,
    [kind, url, KNOWN, user],
  );
  return rows[0]!.id as string;
}

async function document(db: Db, sourceId: string, title: string, publishedAt: string, readState: unknown = null): Promise<string> {
  const { rows } = await db.query(
    `insert into documents (source_id, kind, title, published_at, content_hash, raw_blob_id, parse_status, created_at, read_state, provider_doc_id)
     values ($1::uuid, 'filing', $2, $3::timestamptz, $4, $5, 'parsed', $3::timestamptz, $6::jsonb, $7) returning document_id::text as id`,
    [sourceId, title, publishedAt, `sha256:${randomUUID().replaceAll("-", "").padEnd(64, "0")}`, `blob:${randomUUID()}`, readState === null ? null : JSON.stringify(readState), `0001045810-26-${randomUUID().slice(0, 6)}`],
  );
  await db.query(`insert into mentions (document_id, subject_kind, subject_id, prominence, confidence) values ($1::uuid, 'issuer', $2::uuid, 'headline', 1)`, [rows[0]!.id, NVDA]);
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
  await db.query(`insert into claim_arguments (claim_id, subject_kind, subject_id, role) values ($1::uuid, 'issuer', $2::uuid, 'subject')`, [rows[0]!.id, NVDA]);
  return rows[0]!.id as string;
}

async function seedNvdaRows(db: Db) {
  const filing = await source(db, "filing", "https://www.sec.gov/nvda-10k-fy2026");
  const fact = async (metric: string, kind: string, end: string, value: string, extra: { start?: string; fy?: number; fp?: string; reported?: string } = {}) =>
    db.query(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, $3, $4::date, $5::date, $6, $7, $8::numeric, $9, $10, $11::timestamptz, $11::timestamptz, $11::timestamptz,
              $12::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = $2`,
      [NVDA, metric, kind, extra.start ?? null, end, extra.fy ?? 2026, extra.fp ?? "FY", value, metric.includes("shares") ? "shares" : metric === "eps_diluted" ? "currency_per_share" : "currency",
        metric.includes("shares") ? null : "USD", extra.reported ?? KNOWN, filing],
    );
  const fy = { start: "2025-01-27", fy: 2026, fp: "FY" };
  await fact("operating_cash_flow", "fiscal_y", "2026-01-25", "102700000000", fy);
  await fact("capex", "fiscal_y", "2026-01-25", "5800000000", fy);
  await fact("stock_based_compensation", "fiscal_y", "2026-01-25", "6400000000", fy);
  await fact("eps_diluted", "fiscal_y", "2026-01-25", "4.58", fy);
  await fact("weighted_average_diluted_shares", "fiscal_y", "2026-01-25", "24500000000", fy);
  await fact("operating_cash_flow", "fiscal_q", "2026-01-25", "36200000000", { start: "2025-10-27", fy: 2026, fp: "Q4" });
  await fact("capex", "fiscal_q", "2026-01-25", "1700000000", { start: "2025-10-27", fy: 2026, fp: "Q4" });
  await fact("cash_and_equivalents", "point", "2026-01-25", "43200000000");
  await fact("long_term_debt_noncurrent", "point", "2026-01-25", "8500000000");
  await fact("shares_outstanding", "point", "2026-02-20", "24300000000");
  // Filed after the cutoff: not known at it.
  await fact("shares_outstanding", "point", "2026-08-20", "1", { reported: LATER, fy: 2027, fp: "Q2" });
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
    await db.query(`insert into event_subjects (event_id, subject_kind, subject_id, role) values ($1::uuid, 'issuer', $2::uuid, 'subject')`, [rows[0]!.id, NVDA]);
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

const find = (dossier: TurnDossier, test: (entry: DossierEntry) => boolean): DossierEntry => {
  const found = [...dossier.entries.values()].find(test);
  assert.ok(found, "the dossier holds the entry the answer cites");
  return found;
};

test("a dossier read at the cutoff seals its inline citations in strict mode, and a cited fact opens with its source", { skip: !dockerAvailable(), timeout: 240_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "chat-dossier-seal");
  const client = await connectedClient(t, databaseUrl);
  const pool = new Pool({ connectionString: databaseUrl, max: 2 });
  registerLifoCleanup(t, () => pool.end());
  for (const [id, email] of [[USER_ID, "dossier@chat.example.test"], [OTHER_USER, "other@chat.example.test"]]) {
    await client.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  await seedGoldenDataset(client);
  await seedNvdaRows(client as unknown as Db);

  const threadId = randomUUID();
  const snapshotId = randomUUID();
  await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Dossier')`, [threadId, USER_ID]);
  const read = { as_of: GOLDEN_AS_OF, user_id: USER_ID };
  const dossier = await loadTurnDossier(client, { issuer_ids: [NVDA, AMD], ...read, snapshot_id: snapshotId, frozen_prices: true });
  const [nvda, amd] = dossier.companies;

  await t.test("every section reads at the cutoff, for this user only", () => {
    for (const key of ["profile", "quarterly_financials", "annual_financials", "valuation", "segments", "price_performance", "guidance_record", "insiders", "holders", "events", "filing_claims", "consensus"] as const) {
      assert.equal(nvda![key].status, "ok", key);
    }
    assert.equal(nvda!.non_gaap.status, "not_on_file");
    assert.equal(amd!.segments.status, "not_on_file");
    assert.equal(amd!.insiders.status, "not_on_file");
    const markdown = renderDossierMarkdown(dossier);
    assert.match(markdown, /Jensen Huang \(President and CEO\) sold 100,000 shares at \$180/u);
    assert.doesNotMatch(markdown, /Late Seller|Small Seller|Big Fund|material agreement|\$400\.00B|99\.00%/u);
    assert.match(markdown, /Top 13F holders, period ended 2026-06-30/u);
    assert.match(markdown, /guided \$60\.76B to \$63\.24B \[C\d+\], reported \$62\.10B: in line/u);
    assert.match(markdown, /Analyst consensus: EPS next 5Y, captured 2026-08-28: 25\.50% \[D\d+\]/u);
    assert.match(markdown, /Not on file: .*segments/u, "AMD's empty sections fold into one line");
    assert.ok(dossier.chart_blocks.some((block) => block.kind === "perf_comparison"));
  });

  await t.test("the valuation runs on the cutoff's split-restated shares and the latest fiscal year", () => {
    assert.equal(nvda!.valuation.status, "ok");
    const { values, reverse_dcf, inputs } = nvda!.valuation.data;
    assert.equal(inputs?.shares, "24300000000", "the share count filed after the cutoff is not known at it");
    assert.equal(inputs?.free_cash_flow, "96900000000");
    assert.equal(inputs?.net_cash, "34700000000");
    assert.equal(dossier.entries.get(values.price!)!.kind, "derived");
    assert.equal(reverse_dcf.kind, "value");
    const result = computeValuation(dossier, { tickers_or_issuers: ["NVDA", "AMD"] });
    assert.equal(result.status, "ok");
    assert.equal(result.companies[0]!.status, "ok");
    assert.deepEqual(result.companies[1] && result.companies[1].status === "declined" ? result.companies[1].reason_code : null, "missing_inputs");
  });

  await t.test("the per-section helpers read the same rows on their own", async () => {
    const nvdaRead = { issuer_id: NVDA, ...read };
    assert.deepEqual((await loadIssuerInsiders(client, nvdaRead)).map((row) => row.insider_name), ["Jensen Huang"]);
    assert.deepEqual((await loadIssuerHolders(client, nvdaRead)).map((row) => [row.filer_name, row.filing_period]), [["Vanguard Group", "2026-06-30"], ["BlackRock", "2026-06-30"]]);
    assert.deepEqual((await loadIssuerEvents(client, nvdaRead)).map((row) => row.predicate), ["material_event.officer_change"]);
    assert.deepEqual((await loadIssuerEvents(client, { ...nvdaRead, user_id: OTHER_USER })).map((row) => row.predicate).sort((a, b) => a.localeCompare(b)), ["material_event.material_agreement", "material_event.officer_change"]);
    assert.deepEqual((await searchIssuerDocuments(client, { ...nvdaRead, query: "10-K" })).map((row) => row.title), ["10-K"]);
  });

  await t.test("the answer's citations seal in strict mode beside its chart and one logged tool call", async () => {
    const latestQuarter = nvda!.quarterly_financials.status === "ok" ? nvda!.quarterly_financials.data[0]! : assert.fail("quarters");
    const revenue = dossier.entries.get(latestQuarter.values.revenue!)!;
    const margin = dossier.entries.get(latestQuarter.values.gross_margin!)!;
    const fcf = find(dossier, (entry) => entry.kind === "derived" && entry.label === "Free cash flow" && entry.period === "FY2026");
    const evFcf = find(dossier, (entry) => entry.kind === "derived" && entry.label.startsWith("EV / FY2026 FCF"));
    const competition = find(dossier, (entry) => entry.kind === "claim" && entry.category === "business.competition");
    const explanation = find(dossier, (entry) => entry.kind === "claim" && entry.category === "management.explanation.revenue");
    const guide = find(dossier, (entry) => entry.kind === "claim" && entry.category === "guidance");
    const event = find(dossier, (entry) => entry.kind === "claim" && entry.category === "event");
    const ytd = find(dossier, (entry) => entry.kind === "series" && entry.label === "Year-to-date price return");
    assert.equal(revenue.kind, "fact");
    const markdown = [
      `NVIDIA's ${revenue.kind === "fact" ? revenue.period : ""} revenue was $62.1B [${revenue.id}] at a gross margin of ${"value_text" in margin ? margin.value_text : ""} [${margin.id}], and FY2026 free cash flow was $99.9B [${fcf.id}].`,
      ` It trades at ${"value_text" in evFcf ? evFcf.value_text : ""} [${evFcf.id}] and is up ${"value_text" in ytd ? ytd.value_text : ""} [${ytd.id}] this year.`,
      ` Management said [${explanation.id}] Its guidance was "[${guide.id}]". Its 10-K says [${competition.id}] An 8-K reported [${event.id}] [F999]`,
    ].join("");
    const chart = dossier.chart_blocks.filter((block) => block.snapshot_id === snapshotId);
    const toolCallId = randomUUID();
    const toolResult = { tool: "company_dossier", as_of: GOLDEN_AS_OF, entries: dossier.entries.size };
    await client.query(
      `insert into tool_call_logs (tool_call_id, thread_id, tool_name, args, result_hash, duration_ms, status) values ($1::uuid, $2::uuid, 'company_dossier', $3::jsonb, $4, 0, 'ok')`,
      [toolCallId, threadId, JSON.stringify({ issuer_ids: [NVDA, AMD] }), hashJsonValue(toolResult)],
    );
    const { block, warnings } = buildDossierRichTextBlock({ snapshot_id: snapshotId, as_of: GOLDEN_AS_OF, markdown, dossier, includeSeriesRefs: chartSeriesRefs(chart), tool_call_ids: [toolCallId] });
    // The writer's $99.9B is not the dossier's FCF: the chip shows the dossier's value, and the unknown tag is dropped.
    assert.deepEqual(warnings.map((warning) => [warning.kind, warning.id]), [["corrected", fcf.id], ["unknown_id", "F999"]]);
    const segments = block.segments as Array<Record<string, unknown>>;
    assert.deepEqual(segments.filter((segment) => segment.type === "ref").map((segment) => segment.ref_kind), ["fact", "fact", "fact", "series", "claim", "claim", "claim", "claim"]);
    assert.ok(segments.some((segment) => segment.type === "ref" && segment.format === "$96.90B"));
    assert.ok(segments.every((segment) => segment.type !== "text" || !String(segment.text).includes("[")), "no raw tag is left in the prose");

    const blocks = [block, ...chart];
    assert.equal(blocks.filter((entry) => entry.kind === "financial_answer").length, 0);
    const manifest = manifestOf(blocks, GOLDEN_AS_OF, hashJsonValue(toolResult));
    const db = await pool.connect();
    try {
      await db.query("begin");
      const rows = await loadVerifierRowsForRefs(db, { source_ids: manifest.source_ids, document_refs: manifest.document_refs, claim_refs: manifest.claim_refs, user_id: USER_ID });
      const facts = await loadVerifierFactsForRefs(db, { fact_refs: manifest.fact_refs, cutoff: GOLDEN_AS_OF });
      const seal = await sealSnapshotInTransaction(snapshotTransactionClient(db), {
        snapshot_id: snapshotId, thread_id: threadId, manifest, blocks: blocks as never, facts, sources: rows.sources, documents: rows.documents, claims: rows.claims,
      });
      await db.query("commit");
      assert.deepEqual(seal.verification.failures, []);
      assert.equal(seal.verification.ok, true);
      assert.equal(seal.ok, true);
      assert.equal(manifest.tool_call_ids.length, 1);
      assert.ok(manifest.fact_refs.length >= 4 && manifest.claim_refs.length === 4 && manifest.series_specs.length >= 1);
    } catch (error) {
      await db.query("rollback").catch(() => {});
      throw error;
    } finally {
      db.release();
    }

    await client.query(
      `insert into chat_messages (thread_id, role, snapshot_id, blocks, content_hash) values ($1::uuid, 'assistant', $2::uuid, $3::jsonb, 'sha256:dossier')`,
      [threadId, snapshotId, JSON.stringify(blocks)],
    );
    const cited = segments.find((segment) => segment.type === "ref" && segment.ref_kind === "fact")!.ref_id as string;
    const inspection = await loadEvidenceInspection(client, { user_id: USER_ID, snapshot_id: snapshotId, ref: { kind: "fact", id: cited } });
    assert.equal(inspection.kind, "fact");
    assert.equal(inspection.ref.id, cited);
    assert.ok(inspection.related_refs.some((ref) => ref.kind === "source" && ref.id === (revenue.kind === "fact" ? revenue.source_id : "")), JSON.stringify(inspection.related_refs));
  });
});

// The manifest the chat seal builds from its blocks (local-runtime.ts manifestFromBlockRefs), with each series spec once.
function manifestOf(blocks: ReadonlyArray<Record<string, unknown>>, asOf: string, resultHash: string): SnapshotManifestDraft {
  const refs = (key: string) => [...new Set(blocks.flatMap((block) => (Array.isArray(block[key]) ? block[key] as string[] : [])))];
  const specs = [...new Map(blocks.flatMap((block) => (Array.isArray(block.provenance_series_specs) ? block.provenance_series_specs as Array<{ series_ref: string }> : [])).map((spec) => [spec.series_ref, spec])).values()];
  const subjects = [...new Map(blocks.flatMap((block) => (Array.isArray(block.subject_refs) ? block.subject_refs as Array<{ kind: string; id: string }> : [])).map((ref) => [`${ref.kind}:${ref.id}`, ref])).values()];
  const basis = new Set(specs.map((spec) => (spec as { adjustment_basis?: string }).adjustment_basis));
  const normalization = new Set(specs.map((spec) => (spec as { normalization?: string }).normalization));
  const toolCalls = refs("tool_call_ids");
  return {
    [STAGED_SNAPSHOT_MANIFEST]: true,
    subject_refs: subjects as never,
    fact_refs: refs("provenance_fact_refs"),
    claim_refs: refs("claim_refs"),
    event_refs: [],
    document_refs: refs("document_refs"),
    series_specs: specs as never,
    source_ids: refs("source_refs"),
    tool_call_ids: toolCalls,
    tool_call_result_hashes: toolCalls.map((tool_call_id) => ({ tool_call_id, result_hash: resultHash })),
    as_of: asOf,
    basis: basis.size === 1 ? [...basis][0] as never : "unadjusted",
    normalization: normalization.size === 1 ? [...normalization][0] as never : "raw",
    coverage_start: null,
    allowed_transforms: {},
    model_version: "chat-dossier-test",
    parent_snapshot: null,
  } as SnapshotManifestDraft;
}
