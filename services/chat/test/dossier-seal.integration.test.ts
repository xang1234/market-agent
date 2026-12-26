// The Company Dossier end to end on Postgres: the golden
// dataset plus synthetic cash flow, balance sheet, guidance, Form 4, 13F, 8-K,
// 10-K and consensus rows (some past the cutoff or another user's), read at
// the golden cutoff; a writer's answer citing it resolved into one rich_text
// block; and that block, with the price chart it cites, sealed in strict mode
// beside one logged tool call. A cited fact then opens in the inspector.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";

import { Pool } from "pg";

import { bootstrapDatabase, connectedClient, dockerAvailable, registerLifoCleanup } from "../../../db/test/docker-pg.ts";
import { recordFactPrecisionAttestation, recordSourcePublicationAttestation } from "../../evidence/src/financial-attestations.ts";
import { recordFactFinancialContext } from "../../evidence/src/financial-context.ts";
import { loadEvidenceInspection } from "../../evidence/src/inspector.ts";
import { loadVerifierFactsForRefs, loadVerifierRowsForRefs } from "../../evidence/src/local-runtime-evidence.ts";
import { hashJsonValue } from "../../observability/src/tool-call.ts";
import { STAGED_SNAPSHOT_MANIFEST, type SnapshotManifestDraft } from "../../snapshot/src/manifest-staging.ts";
import { sealSnapshotInTransaction, snapshotTransactionClient } from "../../snapshot/src/snapshot-sealer.ts";
import { buildDossierRichTextBlock, chartSeriesRefs } from "../src/citation-resolver.ts";
import { buildDossierVisualBlocks } from "../src/dossier-visuals.ts";
import { listChatMessagesForThread } from "../src/messages.ts";
import { buildTurnDossier, renderDossierMarkdown, type DossierEntry, type TurnDossier } from "../src/dossier.ts";
import { loadBalanceComponentPresence, loadBalanceFaceReads, loadIssuerEvents, loadIssuerFacts, loadIssuerHolders, loadIssuerInsiders, loadIssuerSegments, loadCompanyReads, loadLatestPrice, loadTurnDossier, searchIssuerDocuments } from "../src/dossier-loaders.ts";
import { computeValuation } from "../src/valuation-tool.ts";
import { AMD, NVDA, OTHER_USER, seedNvdaRows, USER_ID, type Db } from "./dossier-db-fixtures.ts";
import { GOLDEN_AS_OF, seedGoldenDataset } from "./golden/dataset.ts";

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

  await t.test("two companies share one year-to-date chart, each holding its own figures, read alike from a pool or one client", async () => {
    const input = { issuer_ids: [NVDA, AMD], ...read, snapshot_id: snapshotId, frozen_prices: true };
    const [fromClient, fromPool] = [await loadCompanyReads(client, input), await loadCompanyReads(pool, input)];
    assert.deepEqual(fromPool, fromClient);
    const [nvdaRead, amdRead] = fromClient;
    const perf = (company: typeof nvdaRead) => (company!.perf.status === "ok" ? company!.perf.data : assert.fail("perf"));
    const [chart] = perf(nvdaRead).chart_blocks;
    assert.deepEqual((chart!.series as Array<{ name: string }>).map((line) => line.name), [nvdaRead!.company, amdRead!.company]);
    assert.deepEqual(perf(amdRead).chart_blocks, []);
    const specs = (chart!.provenance_series_specs as Array<{ series_ref: string }>).map((spec) => spec.series_ref);
    assert.deepEqual([nvdaRead, amdRead].map((company) => [...new Set(perf(company).figures.map((figure) => figure.series_ref))]), [[specs[0]], [specs[1]]]);
  });

  await t.test("the per-section helpers read the same rows on their own", async () => {
    const nvdaRead = { issuer_id: NVDA, ...read };
    assert.deepEqual((await loadIssuerInsiders(client, nvdaRead)).map((row) => row.insider_name), ["Jensen Huang"]);
    assert.deepEqual((await loadIssuerHolders(client, nvdaRead)).map((row) => [row.filer_name, row.filing_period]), [["Vanguard Group", "2026-06-30"], ["BlackRock", "2026-06-30"], ["Alpha Small", "2026-06-30"]]);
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
    assert.match(explanation.kind === "claim" ? explanation.period : "", /^earnings release, quarter ended \d{4}-\d{2}-\d{2}$/u);
    assert.match(renderDossierMarkdown(dossier), /\n### Earnings-release commentary \(8-K Item 2\.02 exhibits, not the 10-K\)\n- earnings release, quarter ended /u);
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
    // The writer's $99.9B is not the dossier's FCF: the prose shows the corrected derived value while operand facts still seal, and the unknown tag is dropped.
    assert.deepEqual(warnings.map((warning) => [warning.kind, warning.id]), [["corrected", fcf.id], ["unknown_id", "F999"]]);
    const segments = block.segments as Array<Record<string, unknown>>;
    assert.deepEqual(segments.filter((segment) => segment.type === "ref").map((segment) => segment.ref_kind), ["fact", "series", "claim", "claim", "claim", "claim"]);
    assert.ok(segments.some((segment) => segment.type === "text" && String(segment.text).includes("$96.90B")));
    assert.ok(segments.every((segment) => segment.type !== "text" || !String(segment.text).includes("[")), "no raw tag is left in the prose");

    const visuals = buildDossierVisualBlocks({ dossier, snapshot_id: snapshotId, as_of: GOLDEN_AS_OF, prose: block, charted: chartSeriesRefs(chart) });
    assert.deepEqual(visuals.map((visual) => visual.kind), ["comparison_bars"], "two companies are compared in bars, with no KPI strip");
    const bars = visuals[0]!.groups as Array<{ label: string; bars: Array<{ label: string; value_ref: string; ref_kind?: string; format: string }> }>;
    assert.ok(bars.some((group) => group.label === "Revenue") && bars.some((group) => group.label === "YTD return"), JSON.stringify(bars.map((group) => group.label)));
    const ytdBars = bars.find((group) => group.label === "YTD return")!.bars;
    assert.deepEqual(ytdBars.map((bar) => bar.ref_kind), ["series", "series"]);
    assert.equal(ytdBars[0]!.format, "value_text" in ytd ? ytd.value_text : "", "a price return shows as its chart labels it");

    const blocks = [block, ...visuals, ...chart];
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

    // Every bar opens in the inspector, and the saved bars read back source-linked.
    for (const bar of bars.flatMap((group) => group.bars)) {
      const opened = await loadEvidenceInspection(client, { user_id: USER_ID, snapshot_id: snapshotId, ref: { kind: bar.ref_kind === "series" ? "series" : "fact", id: bar.value_ref } });
      assert.equal(opened.ref.id, bar.value_ref, `${bar.label} ${bar.format}`);
    }
    const [saved] = (await listChatMessagesForThread(client, { thread_id: threadId, user_id: USER_ID }))!.messages;
    assert.equal(saved!.block_proofs[visuals[0]!.id as string]!.evidence, "linked");
  });

  await t.test("one company's KPI strip seals in strict mode, showing a figure its prose cites exactly as the chip shows it", async () => {
    const kpiSnapshot = randomUUID();
    const kpiThread = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'KPI')`, [kpiThread, USER_ID]);
    const single = await loadTurnDossier(client, { issuer_ids: [NVDA], ...read, snapshot_id: kpiSnapshot, frozen_prices: true });
    const year = single.companies[0]!.annual_financials.status === "ok" ? single.companies[0]!.annual_financials.data[0]! : assert.fail("years");
    const revenue = single.entries.get(year.values.revenue!)!;
    if (revenue.kind !== "fact") return assert.fail("revenue is a filed fact");
    // One decimal fewer than the dossier prints: the chip keeps the writer's text, so the strip must show it too.
    const written = `$${(Number(revenue.numeric_value) / 1e9).toFixed(1)}B`;
    assert.notEqual(written, revenue.value_text);
    const chart = single.chart_blocks.filter((entry) => entry.snapshot_id === kpiSnapshot);
    const toolCallId = randomUUID();
    const toolResult = { tool: "company_dossier", as_of: GOLDEN_AS_OF, entries: single.entries.size };
    await client.query(
      `insert into tool_call_logs (tool_call_id, thread_id, tool_name, args, result_hash, duration_ms, status) values ($1::uuid, $2::uuid, 'company_dossier', $3::jsonb, $4, 0, 'ok')`,
      [toolCallId, kpiThread, JSON.stringify({ issuer_ids: [NVDA] }), hashJsonValue(toolResult)],
    );
    const markdown = `NVIDIA's ${year.period} revenue was ${written} [${revenue.id}].`;
    const { block } = buildDossierRichTextBlock({ snapshot_id: kpiSnapshot, as_of: GOLDEN_AS_OF, markdown, dossier: single, includeSeriesRefs: chartSeriesRefs(chart), tool_call_ids: [toolCallId] });
    const [strip, ...others] = buildDossierVisualBlocks({ dossier: single, snapshot_id: kpiSnapshot, as_of: GOLDEN_AS_OF, prose: block, charted: chartSeriesRefs(chart) });
    assert.equal(others.length, 0);
    assert.equal(strip!.kind, "metric_row");
    const items = strip!.items as Array<{ label: string; value_ref: string; format: string; ref_kind?: string; subtitle?: string }>;
    assert.deepEqual([items[0]!.label, items[0]!.value_ref, items[0]!.format], ["Revenue", revenue.fact_id, written]);
    assert.match(items[0]!.subtitle ?? "", /% YoY$/u);
    assert.ok(items.length >= 2 && items.length <= 4);

    const blocks = [block, strip!, ...chart];
    const manifest = manifestOf(blocks, GOLDEN_AS_OF, hashJsonValue(toolResult));
    const db = await pool.connect();
    try {
      await db.query("begin");
      const rows = await loadVerifierRowsForRefs(db, { source_ids: manifest.source_ids, document_refs: manifest.document_refs, claim_refs: manifest.claim_refs, user_id: USER_ID });
      const facts = await loadVerifierFactsForRefs(db, { fact_refs: manifest.fact_refs, cutoff: GOLDEN_AS_OF });
      const seal = await sealSnapshotInTransaction(snapshotTransactionClient(db), {
        snapshot_id: kpiSnapshot, thread_id: kpiThread, manifest, blocks: blocks as never, facts, sources: rows.sources, documents: rows.documents, claims: rows.claims,
      });
      await db.query("commit");
      assert.deepEqual(seal.verification.failures, []);
      assert.equal(seal.ok, true);
    } catch (error) {
      await db.query("rollback").catch(() => {});
      throw error;
    } finally {
      db.release();
    }
    await client.query(
      `insert into chat_messages (thread_id, role, snapshot_id, blocks, content_hash) values ($1::uuid, 'assistant', $2::uuid, $3::jsonb, 'sha256:kpi')`,
      [kpiThread, kpiSnapshot, JSON.stringify(blocks)],
    );
    const [saved] = (await listChatMessagesForThread(client, { thread_id: kpiThread, user_id: USER_ID }))!.messages;
    assert.equal(saved!.block_proofs[strip!.id as string]!.evidence, "linked");
    for (const item of items) {
      const opened = await loadEvidenceInspection(client, { user_id: USER_ID, snapshot_id: kpiSnapshot, ref: { kind: item.ref_kind === "series" ? "series" : "fact", id: item.value_ref } });
      assert.equal(opened.ref.id, item.value_ref, item.label);
    }
  });

  await t.test("private market bar ranges owned by another user are excluded, and listing_ids picks a requested share class", async () => {
    const nvdaListingId = nvda!.profile.status === "ok" ? nvda!.profile.data.listing_id! : assert.fail("nvda listing");
    const otherMarketSource = (await client.query<{ id: string }>(
      `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
       values ('custom', 'market_data', 'https://example.test/private-bars', 'primary', 'private', '2026-08-31T00:00:00Z', $1::uuid)
       returning source_id::text as id`,
      [OTHER_USER],
    )).rows[0]!.id;
    const privateRangeId = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, $2::uuid, 'custom', '1d', 'split_adjusted', '2025-12-01T05:00:00Z', $3::timestamptz, $3::timestamptz, 'eod', 'USD',
               $3::timestamptz + interval '1 hour', $3::timestamptz + interval '100 years')
       returning bar_range_id::text as id`,
      [nvdaListingId, otherMarketSource, GOLDEN_AS_OF],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2025-12-31T05:00:00Z', 100, 100, 100, 100, 1000),
              ($1::uuid, '2026-08-31T04:00:00Z', 9999, 9999, 9999, 9999, 1000)`,
      [privateRangeId],
    );
    const isolated = await loadTurnDossier(client, { issuer_ids: [NVDA], ...read, snapshot_id: randomUUID(), frozen_prices: true });
    const isolatedPrice = isolated.companies[0]!.valuation;
    assert.equal(isolatedPrice.status, "ok");
    const priceEntry = isolated.entries.get(isolatedPrice.data.values.price!)!;
    assert.notEqual(priceEntry.kind === "derived" ? priceEntry.value_text : null, "$9999.00");
    assert.doesNotMatch(renderDossierMarkdown(isolated), /9999|9,899/u);

    // Secondary active share-class listing on NVDA: listing_ids selects it over alphabetically earlier NVDA.
    const nvdxInstrument = randomUUID();
    const nvdxListing = randomUUID();
    await client.query(
      `insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1::uuid, $2::uuid, 'common_stock', 'class_b')`,
      [nvdxInstrument, NVDA],
    );
    await client.query(
      `insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone)
       values ($1::uuid, $2::uuid, 'XNAS', 'NVDX', 'USD', 'America/New_York')`,
      [nvdxListing, nvdxInstrument],
    );
    await client.query(
      `insert into listing_split_coverage (listing_id, checked_at, source_id)
       values ($1::uuid, $2::timestamptz, '00000000-0000-4000-a000-000000000009'::uuid)`,
      [nvdxListing, GOLDEN_AS_OF],
    );
    const nvdxRange = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'golden_fixture', '1d', 'split_adjusted',
               '2025-12-01T05:00:00Z', $2::timestamptz, $2::timestamptz, 'eod', 'USD', $2::timestamptz, $2::timestamptz + interval '100 years')
       returning bar_range_id::text as id`,
      [nvdxListing, GOLDEN_AS_OF],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2025-12-31T05:00:00Z', 50, 50, 50, 50, 1000),
              ($1::uuid, '2026-08-31T04:00:00Z', 55, 55, 55, 55, 1000)`,
      [nvdxRange],
    );
    const secondary = await loadTurnDossier(client, { issuer_ids: [NVDA], listing_ids: { [NVDA]: nvdxListing }, ...read, snapshot_id: randomUUID(), frozen_prices: true });
    assert.equal(secondary.companies[0]!.profile.status, "ok");
    assert.equal(secondary.companies[0]!.profile.data.listing_id, nvdxListing);
    assert.equal(secondary.companies[0]!.profile.data.ticker, "NVDX");
    assert.equal(secondary.companies[0]!.valuation.status, "ok");
    assert.equal(secondary.companies[0]!.valuation.data.inputs?.price, "55");
  });

  await t.test("Postgres reads preserve quality_flags concept scopes and block balance sums on ineligible balance rows", async () => {
    const nvdaListingId = nvda!.profile.status === "ok" ? nvda!.profile.data.listing_id! : assert.fail("nvda listing");
    await client.query(
      `update facts f set quality_flags = '[{"kind":"continuing_operations_ocf"}]'::jsonb
         from metrics m
        where m.metric_id = f.metric_id
          and f.subject_kind = 'issuer' and f.subject_id = $1::uuid
          and m.metric_key = 'operating_cash_flow' and f.period_kind = 'fiscal_y' and f.period_end = '2026-01-25'`,
      [NVDA],
    );
    await client.query(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'point', '2026-01-25'::date, 2026, 'FY', 1500000000, 'currency', 'USD',
              '2026-03-01T00:00:00Z'::timestamptz, '2026-03-01T00:00:00Z'::timestamptz, '2026-03-01T00:00:00Z'::timestamptz,
              (select source_id from facts where subject_id = $1::uuid and period_kind = 'point' limit 1),
              'reported', 'disputed', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'long_term_debt_current'`,
      [NVDA],
    );
    const checked = await loadTurnDossier(client, { issuer_ids: [NVDA], listing_ids: { [NVDA]: nvdaListingId }, ...read, snapshot_id: randomUUID(), frozen_prices: true });
    const fy = checked.companies[0]!.annual_financials;
    assert.equal(fy.status, "ok");
    assert.equal(fy.data[0]!.values.sbc_share_of_fcf, undefined, "continuing_operations_ocf declines SBC/FCF");
    assert.equal(fy.data[0]!.values.fcf_conversion, undefined, "continuing_operations_ocf declines FCF conversion");
    const fcfEntry = checked.entries.get(fy.data[0]!.values.free_cash_flow!)!;
    assert.equal(fcfEntry.kind, "derived");
    assert.match(fcfEntry.label, /continuing-operations OCF/u);
    assert.equal(fy.data[0]!.values.total_debt, undefined, "disputed long_term_debt_current blocks total debt sum");
    assert.equal(fy.data[0]!.values.net_cash, undefined, "disputed long_term_debt_current blocks net cash");
    assert.equal(checked.companies[0]!.valuation.status, "ok");
    assert.ok(checked.companies[0]!.valuation.data.values.market_cap, "market cap still computes on NVDA listing");
    assert.equal(checked.companies[0]!.valuation.data.values.enterprise_value, undefined);
    assert.equal(checked.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
  });

  await t.test("Postgres reads enforce precision eligibility, share-count coverage_level, freshness, and split-basis checks", async () => {
    const nvdaListingId = nvda!.profile.status === "ok" ? nvda!.profile.data.listing_id! : assert.fail("nvda listing");
    const prove = async (factId: string, token: string, locator: string) =>
      recordFactPrecisionAttestation(client, {
        fact_id: factId,
        precision_class: "source_token_preserved",
        raw_token: token,
        token_proof_hash: createHash("sha256").update(`${locator}=${token}`).digest("hex"),
        source_locator: locator,
        validation_method: "dossier_test_declared_token.v1",
      });
    const pubSource = async (url: string, publishedAt: string) => {
      const hash = createHash("sha256").update(url).digest("hex");
      const id = (await client.query<{ id: string }>(
        `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, content_hash)
         values ('sec_edgar', 'filing', $1, 'primary', 'public', $2::timestamptz, $3)
         returning source_id::text as id`,
        [url, publishedAt, `sha256:${hash}`],
      )).rows[0]!.id;
      await recordSourcePublicationAttestation(client, {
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
        mapping_version: "dossier-test-declaration.v1",
      });
      return id;
    };

    // Facts without a precision proof or explicitly marked legacy_unverified are excluded from issuer and segment reads.
    const unverifiedSource = await pubSource("https://www.sec.gov/nvda-legacy-unverified", "2026-04-01T00:00:00Z");
    const legacyFactId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'fiscal_q', '2024-01-29'::date, '2024-04-28'::date, 2025, 'Q1', 999000000000, 'currency', 'USD',
              '2026-04-01T00:00:00Z'::timestamptz, '2026-04-01T00:00:00Z'::timestamptz, '2026-04-01T00:00:00Z'::timestamptz,
              $2::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'revenue'
       returning fact_id::text as id`,
      [NVDA, unverifiedSource],
    )).rows[0]!.id;
    await recordFactPrecisionAttestation(client, { fact_id: legacyFactId, precision_class: "legacy_unverified", validation_method: "backfill:value_mismatch" });
    await recordFactFinancialContext(client, {
      fact_id: legacyFactId,
      context_version: "sec_companyfacts.v1",
      period_type: "duration",
      dimension_scope: "consolidated",
      dimension_members: [],
      reporting_basis: "as_reported",
      adjustment_basis: "unadjusted",
      share_basis: "not_applicable",
      fiscal_calendar_version: "sec_edgar.v1",
      disclosure_relation: "original",
      source_context_ref: "dossier-test:legacy",
    });
    const unattestedSegId = (await client.query<{ id: string }>(
      `insert into segments (issuer_id, axis, name, definition_as_of) values ($1::uuid, 'business', 'Legacy Unverified Segment', '2026-01-25T00:00:00Z'::timestamptz)
       returning segment_id::text as id`,
      [NVDA],
    )).rows[0]!.id;
    const legacySegFactId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'segment', $1::uuid, m.metric_id, 'fiscal_q', '2025-10-27'::date, '2026-01-25'::date, 2026, 'Q4', 777000000000, 'currency', 'USD',
              '2026-04-01T00:00:00Z'::timestamptz, '2026-04-01T00:00:00Z'::timestamptz, '2026-04-01T00:00:00Z'::timestamptz,
              $2::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'revenue'
       returning fact_id::text as id`,
      [unattestedSegId, unverifiedSource],
    )).rows[0]!.id;
    await recordFactPrecisionAttestation(client, { fact_id: legacySegFactId, precision_class: "legacy_unverified", validation_method: "backfill:value_mismatch" });
    const issuerFacts = await loadIssuerFacts(client, { issuer_id: NVDA, ...read });
    assert.equal(issuerFacts.some((row) => row.fact_id === legacyFactId), false, "legacy_unverified issuer fact is excluded");
    const segmentFacts = (await loadIssuerSegments(client, { issuer_id: NVDA, ...read })).revenue;
    assert.equal(segmentFacts.some((row) => row.fact_id === legacySegFactId), false, "legacy_unverified segment fact is excluded");

    // Full cover count dated 2026-06-01, filed 2026-06-20, with a 2:1 split on 2026-06-10 in between -> ambiguous split basis.
    const splitBoundSource = await pubSource("https://www.sec.gov/nvda-10q-q1-fy2027-split", "2026-06-20T00:00:00Z");
    const splitBoundId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'point', '2026-06-01'::date, 2027, 'Q1', 24300000000, 'shares', null,
              '2026-06-20T00:00:00Z'::timestamptz, '2026-06-20T00:00:00Z'::timestamptz, '2026-06-20T00:00:00Z'::timestamptz,
              $2::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'shares_outstanding'
       returning fact_id::text as id`,
      [NVDA, splitBoundSource],
    )).rows[0]!.id;
    await prove(splitBoundId, "24300000000", "dossier-test:shares-split-bound");
    await client.query(
      `insert into fact_financial_contexts
         (fact_id, context_version, period_type, dimension_scope, dimension_members, reporting_basis, adjustment_basis, as_filed_on, share_basis, fiscal_calendar_version, disclosure_relation)
       values ($1::uuid, 'sec_companyfacts.v1', 'instant', 'consolidated', '[]'::jsonb, 'as_reported', 'as_filed', '2026-06-01'::date, 'not_applicable', 'sec_edgar.v1', 'original')`,
      [splitBoundId],
    );
    await client.query(
      `insert into listing_splits (listing_id, execution_date, split_from, split_to, source_id)
       values ($1::uuid, '2026-06-10'::date, 1, 2, '00000000-0000-4000-a000-000000000009'::uuid)`,
      [nvdaListingId],
    );
    const ambiguous = await loadTurnDossier(client, { issuer_ids: [NVDA], listing_ids: { [NVDA]: nvdaListingId }, ...read, snapshot_id: randomUUID(), frozen_prices: true });
    assert.equal(ambiguous.companies[0]!.valuation.status, "ok");
    assert.equal(ambiguous.companies[0]!.valuation.data.values.market_cap, undefined);
    assert.equal(ambiguous.companies[0]!.valuation.data.inputs, null);
    assert.equal(ambiguous.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
    assert.equal(ambiguous.companies[0]!.valuation.data.reverse_dcf.reason_code, "incompatible_basis");

    // Newer multi-class partial cover count (stored with no financial context, matching secCoverCount) declines with incompatible_scope.
    const partialSource = await pubSource("https://www.sec.gov/nvda-10q-q2-fy2027-partial", "2026-07-20T00:00:00Z");
    const partialId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'point', '2026-07-15'::date, 2027, 'Q2', 12000000000, 'shares', null,
              '2026-07-20T00:00:00Z'::timestamptz, '2026-07-20T00:00:00Z'::timestamptz, '2026-07-20T00:00:00Z'::timestamptz,
              $2::uuid, 'reported', 'authoritative', 'filing_time', 'partial', 1
         from metrics m where m.metric_key = 'shares_outstanding'
       returning fact_id::text as id`,
      [NVDA, partialSource],
    )).rows[0]!.id;
    await prove(partialId, "12000000000", "dossier-test:shares-partial");
    const partial = await loadTurnDossier(client, { issuer_ids: [NVDA], listing_ids: { [NVDA]: nvdaListingId }, ...read, snapshot_id: randomUUID(), frozen_prices: true });
    assert.equal(partial.companies[0]!.valuation.status, "ok");
    assert.equal(partial.companies[0]!.valuation.data.values.market_cap, undefined);
    assert.ok(partial.companies[0]!.valuation.data.values.pe, "P/E still computes when share count is partial");
    assert.equal(partial.companies[0]!.valuation.data.inputs, null);
    assert.equal(partial.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
    assert.equal(partial.companies[0]!.valuation.data.reverse_dcf.reason_code, "incompatible_scope");

    // A stale newest cover count (> 130 days old at the cutoff) declines with stale_input while preserving P/E.
    const staleSource = await pubSource("https://www.sec.gov/nvda-stale-shares", "2026-08-01T00:00:00Z");
    const staleId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'point', '2026-02-20'::date, 2026, 'FY', 24300000000, 'shares', null,
              '2026-08-01T00:00:00Z'::timestamptz, '2026-08-01T00:00:00Z'::timestamptz, '2026-08-01T00:00:00Z'::timestamptz,
              $2::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'shares_outstanding'
       returning fact_id::text as id`,
      [NVDA, staleSource],
    )).rows[0]!.id;
    await prove(staleId, "24300000000", "dossier-test:shares-stale");
    await recordFactFinancialContext(client, {
      fact_id: staleId,
      context_version: "sec_companyfacts.v1",
      period_type: "instant",
      dimension_scope: "consolidated",
      dimension_members: [],
      reporting_basis: "as_reported",
      adjustment_basis: "as_filed",
      as_filed_on: "2026-02-20",
      share_basis: "not_applicable",
      fiscal_calendar_version: "sec_edgar.v1",
      disclosure_relation: "original",
      source_context_ref: "dossier-test:shares-stale",
    });
    const stale = await loadTurnDossier(client, { issuer_ids: [NVDA], listing_ids: { [NVDA]: nvdaListingId }, ...read, snapshot_id: randomUUID(), frozen_prices: true });
    assert.equal(stale.companies[0]!.valuation.status, "ok");
    assert.equal(stale.companies[0]!.valuation.data.values.market_cap, undefined);
    assert.ok(stale.companies[0]!.valuation.data.values.pe, "P/E still computes when share count is stale");
    assert.equal(stale.companies[0]!.valuation.data.inputs, null);
    assert.equal(stale.companies[0]!.valuation.data.reverse_dcf.kind, "declined");
    assert.equal(stale.companies[0]!.valuation.data.reverse_dcf.reason_code, "stale_input");
  });

  await t.test("Postgres reads decline unverified restatements, apply economic restatements, and decline conflicting active facts", async () => {
    const prove = async (factId: string, token: string, locator: string) =>
      recordFactPrecisionAttestation(client, {
        fact_id: factId,
        precision_class: "source_token_preserved",
        raw_token: token,
        token_proof_hash: createHash("sha256").update(`${locator}=${token}`).digest("hex"),
        source_locator: locator,
        validation_method: "dossier_test_declared_token.v1",
      });
    const newSource = async (url: string) => {
      const hash = createHash("sha256").update(url).digest("hex");
      const id = (await client.query<{ id: string }>(
        `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, content_hash)
         values ('sec_edgar', 'filing', $1, 'primary', 'public', '2026-06-01T00:00:00Z'::timestamptz, $2)
         returning source_id::text as id`,
        [url, `sha256:${hash}`],
      )).rows[0]!.id;
      await recordSourcePublicationAttestation(client, {
        source_id: id,
        document_id: null,
        source_version_hash: hash,
        available_not_before: null,
        available_no_later_than: "2026-06-01T00:00:00Z",
        timing_precision: "instant",
        source_timezone: "UTC",
        proof_method: "controlled_public_fetch",
        proof_ref: url,
        proof_hash: hash,
        mapping_version: "dossier-test-declaration.v1",
      });
      return id;
    };

    // 1. unverified_restatement on Q1 FY2026 gross_profit declines that metric/period instead of publishing an unresolved value.
    const q1Gp = (await client.query<{ fact_id: string; period_start: string; period_end: string; value_num: string }>(
      `select f.fact_id::text, f.period_start::text, f.period_end::text, f.value_num::text
         from facts f join metrics m on m.metric_id = f.metric_id
        where f.subject_kind = 'issuer' and f.subject_id = $1::uuid and m.metric_key = 'gross_profit'
          and f.period_kind = 'fiscal_q' and f.fiscal_year = 2026 and f.fiscal_period = 'Q1'`,
      [NVDA],
    )).rows[0]!;
    const unverifiedRestateSource = await newSource("https://www.sec.gov/nvda-unverified-restatement");
    const unverifiedRestateId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence, supersedes)
       select 'issuer', $1::uuid, m.metric_id, 'fiscal_q', $2::date, $3::date, 2026, 'Q1', $4::numeric, 'currency', 'USD',
              '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz,
              $5::uuid, 'restated', 'authoritative', 'filing_time', 'full', 1, $6::uuid
         from metrics m where m.metric_key = 'gross_profit'
       returning fact_id::text as id`,
      [NVDA, q1Gp.period_start, q1Gp.period_end, q1Gp.value_num, unverifiedRestateSource, q1Gp.fact_id],
    )).rows[0]!.id;
    await prove(unverifiedRestateId, q1Gp.value_num, "dossier-test:unverified-restatement");
    await client.query(
      `insert into fact_financial_contexts
         (fact_id, context_version, period_type, dimension_scope, dimension_members, reporting_basis, adjustment_basis, share_basis, fiscal_calendar_version, disclosure_relation)
       values ($1::uuid, 'sec_companyfacts.v1', 'duration', 'consolidated', '[]'::jsonb, 'as_restated', 'unadjusted', 'not_applicable', 'sec_edgar.v1', 'unverified_restatement')`,
      [unverifiedRestateId],
    );

    // 2. economic_restatement on Q2 FY2026 net_income supersedes the original value cleanly.
    const q2Ni = (await client.query<{ fact_id: string; period_start: string; period_end: string; value: string }>(
      `select f.fact_id::text, f.period_start::text, f.period_end::text, (f.value_num * f.scale)::text as value
         from facts f join metrics m on m.metric_id = f.metric_id
        where f.subject_kind = 'issuer' and f.subject_id = $1::uuid and m.metric_key = 'net_income'
          and f.period_kind = 'fiscal_q' and f.fiscal_year = 2026 and f.fiscal_period = 'Q2'`,
      [NVDA],
    )).rows[0]!;
    const econRestateSource = await newSource("https://www.sec.gov/nvda-economic-restatement");
    const econRestateId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence, supersedes)
       select 'issuer', $1::uuid, m.metric_id, 'fiscal_q', $2::date, $3::date, 2026, 'Q2', 27123000000, 'currency', 'USD',
              '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz,
              $4::uuid, 'restated', 'authoritative', 'filing_time', 'full', 1, $5::uuid
         from metrics m where m.metric_key = 'net_income'
       returning fact_id::text as id`,
      [NVDA, q2Ni.period_start, q2Ni.period_end, econRestateSource, q2Ni.fact_id],
    )).rows[0]!.id;
    await prove(econRestateId, "27123000000", "dossier-test:economic-restatement");
    await client.query(
      `insert into fact_financial_contexts
         (fact_id, context_version, period_type, dimension_scope, dimension_members, reporting_basis, adjustment_basis, share_basis, fiscal_calendar_version, disclosure_relation)
       values ($1::uuid, 'sec_companyfacts.v1', 'duration', 'consolidated', '[]'::jsonb, 'as_restated', 'unadjusted', 'not_applicable', 'sec_edgar.v1', 'economic_restatement')`,
      [econRestateId],
    );

    // 3. Two conflicting eligible originals for Q3 FY2026 operating_income decline that metric/period.
    const q3Op = (await client.query<{ period_start: string; period_end: string }>(
      `select f.period_start::text, f.period_end::text
         from facts f join metrics m on m.metric_id = f.metric_id
        where f.subject_kind = 'issuer' and f.subject_id = $1::uuid and m.metric_key = 'operating_income'
          and f.period_kind = 'fiscal_q' and f.fiscal_year = 2026 and f.fiscal_period = 'Q3'`,
      [NVDA],
    )).rows[0]!;
    const conflictSource = await newSource("https://www.sec.gov/nvda-conflicting-original");
    const conflictId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'fiscal_q', $2::date, $3::date, 2026, 'Q3', 12345000000, 'currency', 'USD',
              '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz,
              $4::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'operating_income'
       returning fact_id::text as id`,
      [NVDA, q3Op.period_start, q3Op.period_end, conflictSource],
    )).rows[0]!.id;
    await prove(conflictId, "12345000000", "dossier-test:conflicting-original");
    await recordFactFinancialContext(client, {
      fact_id: conflictId,
      context_version: "sec_companyfacts.v1",
      period_type: "duration",
      dimension_scope: "consolidated",
      dimension_members: [],
      reporting_basis: "as_reported",
      adjustment_basis: "unadjusted",
      share_basis: "not_applicable",
      fiscal_calendar_version: "sec_edgar.v1",
      disclosure_relation: "original",
      source_context_ref: "dossier-test:conflicting-original",
    });

    // 4. Conflicting eligible originals for Data Center segment revenue decline Data Center for that period.
    const dcSeg = (await client.query<{ segment_id: string; period_start: string; period_end: string }>(
      `select sg.segment_id::text, f.period_start::text, f.period_end::text
         from segments sg join facts f on f.subject_kind = 'segment' and f.subject_id = sg.segment_id
        where sg.issuer_id = $1::uuid and sg.name = 'Data Center' limit 1`,
      [NVDA],
    )).rows[0]!;
    const conflictSegId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'segment', $1::uuid, m.metric_id, 'fiscal_q', $2::date, $3::date, 2026, 'Q4', 11111000000, 'currency', 'USD',
              '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz, '2026-06-01T00:00:00Z'::timestamptz,
              $4::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'revenue'
       returning fact_id::text as id`,
      [dcSeg.segment_id, dcSeg.period_start, dcSeg.period_end, conflictSource],
    )).rows[0]!.id;
    await prove(conflictSegId, "11111000000", "dossier-test:conflicting-segment");

    const facts = await loadIssuerFacts(client, { issuer_id: NVDA, ...read });
    assert.equal(facts.some((row) => row.metric_key === "gross_profit" && row.period_end === q1Gp.period_end), false, "unverified_restatement declines Q1 gross_profit");
    const q2NiRow = facts.find((row) => row.metric_key === "net_income" && row.period_end === q2Ni.period_end);
    assert.equal(q2NiRow?.fact_id, econRestateId, "economic_restatement replaces original Q2 net_income");
    assert.equal(q2NiRow?.first_reported, q2Ni.value, "the restatement carries the Q2 net_income first reported");
    const q2Revenue = facts.find((row) => row.metric_key === "revenue" && row.period_end === q2Ni.period_end);
    assert.ok(q2Revenue && !("first_reported" in q2Revenue), "a figure never restated is its own first report");
    assert.equal(facts.some((row) => row.metric_key === "operating_income" && row.period_end === q3Op.period_end), false, "conflicting originals decline Q3 operating_income");
    const segments = (await loadIssuerSegments(client, { issuer_id: NVDA, ...read })).revenue;
    assert.equal(segments.some((row) => row.segment_name === "Data Center" && row.period_end === dcSeg.period_end), false, "conflicting segment originals decline Data Center");
  });

  await t.test("Postgres reads require consolidated financial context on issuer facts and conservative publication proofs on issuer and segment facts", async () => {
    const prove = async (factId: string, token: string, locator: string) =>
      recordFactPrecisionAttestation(client, {
        fact_id: factId,
        precision_class: "source_token_preserved",
        raw_token: token,
        token_proof_hash: createHash("sha256").update(`${locator}=${token}`).digest("hex"),
        source_locator: locator,
        validation_method: "dossier_test_declared_token.v1",
      });
    const insertSource = async (url: string, pub?: { at: string; precision: "instant" | "date"; tz: string }) => {
      const hash = createHash("sha256").update(url).digest("hex");
      const id = (await client.query<{ id: string }>(
        `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, content_hash)
         values ('sec_edgar', 'filing', $1, 'primary', 'public', '2026-05-01T00:00:00Z'::timestamptz, $2)
         returning source_id::text as id`,
        [url, `sha256:${hash}`],
      )).rows[0]!.id;
      if (pub) {
        await recordSourcePublicationAttestation(client, {
          source_id: id,
          document_id: null,
          source_version_hash: hash,
          available_not_before: null,
          available_no_later_than: pub.at,
          timing_precision: pub.precision,
          source_timezone: pub.tz,
          proof_method: "controlled_public_fetch",
          proof_ref: url,
          proof_hash: hash,
          mapping_version: "dossier-test-declaration.v1",
        });
      }
      return id;
    };
    const validSource = await insertSource("https://www.sec.gov/nvda-context-check", { at: "2026-05-01T00:00:00Z", precision: "instant", tz: "UTC" });
    const unattestedPubSource = await insertSource("https://www.sec.gov/nvda-no-pub-proof");
    // Date-precision proof on 2026-09-01 in America/New_York -> conservative upper bound is 2026-09-02T03:59:59.999Z > GOLDEN_AS_OF.
    const latePubSource = await insertSource("https://www.sec.gov/nvda-late-pub-proof", { at: "2026-09-01T00:00:00Z", precision: "date", tz: "America/New_York" });

    // 1. Issuer fact with segment-scoped financial context is rejected.
    const segmentScopedId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'fiscal_q', '2023-01-30'::date, '2023-04-30'::date, 2024, 'Q1', 888000000000, 'currency', 'USD',
              '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz,
              $2::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'revenue'
       returning fact_id::text as id`,
      [NVDA, validSource],
    )).rows[0]!.id;
    await prove(segmentScopedId, "888000000000", "dossier-test:segment-scoped-issuer");
    await recordFactFinancialContext(client, {
      fact_id: segmentScopedId,
      context_version: "sec_companyfacts.v1",
      period_type: "duration",
      dimension_scope: "segment",
      dimension_members: [{ axis: "ProductOrServiceAxis", member: "DataCenterMember" }],
      reporting_basis: "as_reported",
      adjustment_basis: "unadjusted",
      share_basis: "not_applicable",
      fiscal_calendar_version: "sec_edgar.v1",
      disclosure_relation: "original",
      source_context_ref: "dossier-test:segment-scoped-issuer",
    });

    // 2. Issuer fact with no financial context is rejected.
    const noContextId = (await client.query<{ id: string }>(
      `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                          as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
       select 'issuer', $1::uuid, m.metric_id, 'fiscal_q', '2023-05-01'::date, '2023-07-30'::date, 2024, 'Q2', 777000000000, 'currency', 'USD',
              '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz,
              $2::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
         from metrics m where m.metric_key = 'revenue'
       returning fact_id::text as id`,
      [NVDA, validSource],
    )).rows[0]!.id;
    await prove(noContextId, "777000000000", "dossier-test:no-context-issuer");

    // 3. Issuer facts with missing publication proof or post-cutoff date-precision publication proof are rejected.
    const insertPubFact = async (sourceId: string, start: string, end: string, fp: string, token: string, locator: string) => {
      const id = (await client.query<{ id: string }>(
        `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                            as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
         select 'issuer', $1::uuid, m.metric_id, 'fiscal_q', $2::date, $3::date, 2024, $4, $5::numeric, 'currency', 'USD',
                '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz,
                $6::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
           from metrics m where m.metric_key = 'revenue'
         returning fact_id::text as id`,
        [NVDA, start, end, fp, token, sourceId],
      )).rows[0]!.id;
      await prove(id, token, locator);
      await recordFactFinancialContext(client, {
        fact_id: id,
        context_version: "sec_companyfacts.v1",
        period_type: "duration",
        dimension_scope: "consolidated",
        dimension_members: [],
        reporting_basis: "as_reported",
        adjustment_basis: "unadjusted",
        share_basis: "not_applicable",
        fiscal_calendar_version: "sec_edgar.v1",
        disclosure_relation: "original",
        source_context_ref: locator,
      });
      return id;
    };
    const noPubIssuerId = await insertPubFact(unattestedPubSource, "2023-07-31", "2023-10-29", "Q3", "666000000000", "dossier-test:no-pub-issuer");
    const latePubIssuerId = await insertPubFact(latePubSource, "2023-10-30", "2024-01-28", "Q4", "555000000000", "dossier-test:late-pub-issuer");

    // 4. Segment facts with missing or post-cutoff publication proof are rejected.
    const pubSegId = (await client.query<{ id: string }>(
      `insert into segments (issuer_id, axis, name, definition_as_of) values ($1::uuid, 'business', 'Unproven Pub Segment', '2026-01-25T00:00:00Z'::timestamptz)
       returning segment_id::text as id`,
      [NVDA],
    )).rows[0]!.id;
    const insertPubSegFact = async (sourceId: string, token: string, locator: string) => {
      const id = (await client.query<{ id: string }>(
        `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                            as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
         select 'segment', $1::uuid, m.metric_id, 'fiscal_q', '2025-10-27'::date, '2026-01-25'::date, 2026, 'Q4', $2::numeric, 'currency', 'USD',
                '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz, '2026-05-01T00:00:00Z'::timestamptz,
                $3::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
           from metrics m where m.metric_key = 'revenue'
         returning fact_id::text as id`,
        [pubSegId, token, sourceId],
      )).rows[0]!.id;
      await prove(id, token, locator);
      return id;
    };
    const noPubSegId = await insertPubSegFact(unattestedPubSource, "444000000000", "dossier-test:no-pub-seg");
    const latePubSegId = await insertPubSegFact(latePubSource, "333000000000", "dossier-test:late-pub-seg");

    const facts = await loadIssuerFacts(client, { issuer_id: NVDA, ...read });
    for (const [id, label] of [
      [segmentScopedId, "segment-scoped issuer fact"],
      [noContextId, "missing-context issuer fact"],
      [noPubIssuerId, "unattested-publication issuer fact"],
      [latePubIssuerId, "post-cutoff date-precision issuer fact"],
    ] as const) {
      assert.equal(facts.some((row) => row.fact_id === id), false, `${label} is excluded`);
    }
    const segments = (await loadIssuerSegments(client, { issuer_id: NVDA, ...read })).revenue;
    assert.equal(segments.some((row) => row.fact_id === noPubSegId || row.fact_id === latePubSegId), false, "unproven or post-cutoff segment facts are excluded");
  });

  await t.test("loadLatestPrice uses range fetched_at as the split-adjustment basis and enforces bar freshness in live mode", async () => {
    const nvdpInstrument = randomUUID();
    const nvdpListing = randomUUID();
    await client.query(`insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1::uuid, $2::uuid, 'common_stock', 'class_c')`, [nvdpInstrument, NVDA]);
    await client.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1::uuid, $2::uuid, 'XNAS', 'NVDP', 'USD', 'America/New_York')`, [nvdpListing, nvdpInstrument]);
    await client.query(`insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1::uuid, $2::timestamptz, '00000000-0000-4000-a000-000000000009'::uuid)`, [nvdpListing, GOLDEN_AS_OF]);
    // 2:1 split executing on Monday 2026-08-31; range's last bar is Friday 2026-08-28 (as_of = 2026-08-28),
    // but it was fetched on Monday morning 2026-08-31 (fetched_at = 2026-08-31T14:00:00Z), so close=$100 is already split-adjusted.
    await client.query(
      `insert into listing_splits (listing_id, execution_date, split_from, split_to, source_id)
       values ($1::uuid, '2026-08-31'::date, 1, 2, '00000000-0000-4000-a000-000000000009'::uuid)`,
      [nvdpListing],
    );
    const rangeId = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'polygon', '1d', 'split_adjusted',
               '2026-08-01T04:00:00Z', '2026-08-28T04:00:00Z', '2026-08-28T04:00:00Z', 'eod', 'USD',
               '2026-08-31T14:00:00Z', '2126-08-31T14:00:00Z')
       returning bar_range_id::text as id`,
      [nvdpListing],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2026-08-28T04:00:00Z', 100, 100, 100, 100, 1000)`,
      [rangeId],
    );
    const listing = { id: nvdpListing, label: "NVDP", timezone: "America/New_York" };
    // Live Monday 11:00 AM EDT: Friday 2026-08-28 is the last completed session, and as_filed_on is 2026-08-31 (fetched_at) so $100 is not halved again.
    const mondayMorning = "2026-08-31T15:00:00.000Z";
    const freshBar = await loadLatestPrice(client, { issuer_id: NVDA, as_of: mondayMorning, user_id: USER_ID, listing_id: nvdpListing }, listing, false);
    assert.equal(freshBar.status, "ok");
    assert.equal(freshBar.data.trade_date, "2026-08-28");
    assert.equal(freshBar.data.as_filed_on, "2026-08-31");
    assert.equal(freshBar.data.frozen, undefined);
    const mondayDossier = buildTurnDossier({
      as_of: mondayMorning,
      companies: [{
        issuer_id: NVDA,
        company: "NVDP",
        profile: { status: "ok", data: { ticker: "NVDP", legal_name: "NVIDIA", cik: null, sector: null, industry: null, listing_id: nvdpListing, exchange: "XNAS", listing_timezone: "America/New_York" } },
        facts: { status: "ok", data: [] },
        segments: { status: "not_on_file" },
        price: freshBar,
        splits: { status: "ok", listing_id: nvdpListing, timezone: "America/New_York", checked_at: GOLDEN_AS_OF, splits: [{ execution_date: "2026-08-31", split_from: "1", split_to: "2", provider_ref: null }] },
        perf: { status: "not_on_file" },
        guidance: { status: "not_on_file" },
        non_gaap: { status: "not_on_file" },
        insiders: { status: "not_on_file" },
        holders: { status: "not_on_file" },
        events: { status: "not_on_file" },
        filing_claims: { status: "not_on_file" },
        consensus: { status: "not_on_file" },
      }],
    });
    const mondayVal = mondayDossier.companies[0]!.valuation;
    assert.equal(mondayVal.status, "ok");
    const priceEntry = mondayDossier.entries.get(mondayVal.data.values.price!)!;
    assert.equal(priceEntry.kind === "derived" ? priceEntry.value_text : null, "$100.00", "already split-adjusted close is not double-halved");

    // After Monday 2026-08-31 closes (GOLDEN_AS_OF), Friday's bar is stale in live mode, but allowed in frozen mode.
    const liveStale = await loadLatestPrice(client, { issuer_id: NVDA, as_of: GOLDEN_AS_OF, user_id: USER_ID, listing_id: nvdpListing }, listing, false);
    assert.equal(liveStale.status, "declined");
    assert.equal(liveStale.reason_code, "stale_input", "a bar found but older than the last session reads as stale, not as no price on file");
    const frozenOk = await loadLatestPrice(client, { issuer_id: NVDA, as_of: GOLDEN_AS_OF, user_id: USER_ID, listing_id: nvdpListing }, listing, true);
    assert.equal(frozenOk.status, "ok");
    assert.equal(frozenOk.data.frozen, true);

    // At Friday's historical cutoff (before Monday's fetch/split), the Monday-fetched range is skipped rather than leaking post-split prices.
    const beforeFetch = await loadLatestPrice(client, { issuer_id: NVDA, as_of: "2026-08-28T21:00:00.000Z", user_id: USER_ID, listing_id: nvdpListing }, listing, false);
    assert.equal(beforeFetch.status, "not_on_file");

    // Conversely, a range fetched before the Monday split (fetched_at = Friday, close = $200) keeps its pre-split basis
    // and IS restated once to $100 at Monday's cutoff.
    await client.query(`delete from market_bar_ranges where bar_range_id = $1::uuid`, [rangeId]);
    const preSplitRange = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'polygon', '1d', 'split_adjusted',
               '2026-08-01T04:00:00Z', '2026-08-28T04:00:00Z', '2026-08-28T04:00:00Z', 'eod', 'USD',
               '2026-08-28T21:00:00Z', '2126-08-28T21:00:00Z')
       returning bar_range_id::text as id`,
      [nvdpListing],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2026-08-28T04:00:00Z', 200, 200, 200, 200, 1000)`,
      [preSplitRange],
    );
    const preSplitBar = await loadLatestPrice(client, { issuer_id: NVDA, as_of: mondayMorning, user_id: USER_ID, listing_id: nvdpListing }, listing, false);
    assert.equal(preSplitBar.status, "ok");
    assert.equal(preSplitBar.data.as_filed_on, "2026-08-28");
    const restatedDossier = buildTurnDossier({
      as_of: mondayMorning,
      companies: [{
        issuer_id: NVDA,
        company: "NVDP",
        profile: { status: "ok", data: { ticker: "NVDP", legal_name: "NVIDIA", cik: null, sector: null, industry: null, listing_id: nvdpListing, exchange: "XNAS", listing_timezone: "America/New_York" } },
        facts: { status: "ok", data: [] },
        segments: { status: "not_on_file" },
        price: preSplitBar,
        splits: { status: "ok", listing_id: nvdpListing, timezone: "America/New_York", checked_at: GOLDEN_AS_OF, splits: [{ execution_date: "2026-08-31", split_from: "1", split_to: "2", provider_ref: null }] },
        perf: { status: "not_on_file" },
        guidance: { status: "not_on_file" },
        non_gaap: { status: "not_on_file" },
        insiders: { status: "not_on_file" },
        holders: { status: "not_on_file" },
        events: { status: "not_on_file" },
        filing_claims: { status: "not_on_file" },
        consensus: { status: "not_on_file" },
      }],
    });
    const restatedVal = restatedDossier.companies[0]!.valuation;
    assert.equal(restatedVal.status, "ok");
    const restatedPrice = restatedDossier.entries.get(restatedVal.data.values.price!)!;
    assert.equal(restatedPrice.kind === "derived" ? restatedPrice.value_text : null, "$100.00", "pre-split-fetched close is restated once across Monday's 2:1 split");
  });

  await t.test("loadLatestPrice preserves price-observation refusals instead of falling back to cached bars", async () => {
    // 1. Conflicting fresh price observations from the allowed market_data source + fresh cached bar:
    // must decline with conflicting_evidence in both live and frozen modes.
    const conflictInstrument = randomUUID();
    const conflictListing = randomUUID();
    await client.query(`insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1::uuid, $2::uuid, 'common_stock', 'class_d')`, [conflictInstrument, NVDA]);
    await client.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1::uuid, $2::uuid, 'XNAS', 'NVDC', 'USD', 'America/New_York')`, [conflictListing, conflictInstrument]);
    await client.query(`insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1::uuid, $2::timestamptz, '00000000-0000-4000-a000-000000000009'::uuid)`, [conflictListing, GOLDEN_AS_OF]);
    const conflictRange = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'polygon', '1d', 'split_adjusted',
               '2026-08-01T04:00:00Z', '2026-08-31T04:00:00Z', '2026-08-31T04:00:00Z', 'eod', 'USD',
               $2::timestamptz, '2126-08-31T21:00:00Z')
       returning bar_range_id::text as id`,
      [conflictListing, GOLDEN_AS_OF],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2026-08-31T04:00:00Z', 100, 100, 100, 100, 1000)`,
      [conflictRange],
    );
    await client.query(
      `insert into price_observations (listing_id, source_id, kind, price_text, currency, observed_at, known_at, fetched_at, body_sha256)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'session_close', '100.00', 'USD', '2026-08-31T20:00:00Z', '2026-08-31T20:05:00Z', $2::timestamptz, repeat('a', 64)),
              ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'session_close', '105.00', 'USD', '2026-08-31T20:00:00Z', '2026-08-31T20:05:00Z', $2::timestamptz, repeat('b', 64))`,
      [conflictListing, GOLDEN_AS_OF],
    );
    const conflictListingMeta = { id: conflictListing, label: "NVDC", timezone: "America/New_York" };
    for (const frozenPrices of [false, true]) {
      const priceRead = await loadLatestPrice(client, { issuer_id: NVDA, as_of: GOLDEN_AS_OF, user_id: USER_ID, listing_id: conflictListing }, conflictListingMeta, frozenPrices);
      assert.equal(priceRead.status, "declined");
      assert.equal(priceRead.reason_code, "conflicting_evidence");
    }
    const conflictDossier = await loadTurnDossier(client, { issuer_ids: [NVDA], listing_ids: { [NVDA]: conflictListing }, ...read, snapshot_id: randomUUID(), frozen_prices: true });
    const conflictVal = conflictDossier.companies[0]!.valuation;
    assert.equal(conflictVal.status, "ok");
    assert.deepEqual(conflictVal.data.values, {}, "no price or multiples are computed when price observations conflict");
    assert.equal(conflictVal.data.inputs, null);
    assert.equal(conflictVal.data.reverse_dcf.kind, "declined");
    assert.equal(conflictVal.data.reverse_dcf.reason_code, "conflicting_evidence");

    // 2. Unknown publication time on a price observation + fresh cached bar: must decline with publication_time_unknown.
    const unknownInstrument = randomUUID();
    const unknownListing = randomUUID();
    await client.query(`insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1::uuid, $2::uuid, 'common_stock', 'class_e')`, [unknownInstrument, NVDA]);
    await client.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1::uuid, $2::uuid, 'XNAS', 'NVDU', 'USD', 'America/New_York')`, [unknownListing, unknownInstrument]);
    await client.query(`insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1::uuid, $2::timestamptz, '00000000-0000-4000-a000-000000000009'::uuid)`, [unknownListing, GOLDEN_AS_OF]);
    const unknownRange = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'polygon', '1d', 'split_adjusted',
               '2026-08-01T04:00:00Z', '2026-08-31T04:00:00Z', '2026-08-31T04:00:00Z', 'eod', 'USD',
               $2::timestamptz, '2126-08-31T21:00:00Z')
       returning bar_range_id::text as id`,
      [unknownListing, GOLDEN_AS_OF],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2026-08-31T04:00:00Z', 100, 100, 100, 100, 1000)`,
      [unknownRange],
    );
    await client.query(
      `insert into price_observations (listing_id, source_id, kind, price_text, currency, observed_at, known_at, fetched_at, body_sha256)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'session_close', '100.00', 'USD', '2026-08-31T20:00:00Z', null, $2::timestamptz, repeat('c', 64))`,
      [unknownListing, GOLDEN_AS_OF],
    );
    const unknownRead = await loadLatestPrice(client, { issuer_id: NVDA, as_of: GOLDEN_AS_OF, user_id: USER_ID, listing_id: unknownListing }, { id: unknownListing, label: "NVDU", timezone: "America/New_York" }, false);
    assert.equal(unknownRead.status, "declined");
    assert.equal(unknownRead.reason_code, "publication_time_unknown");

    // 3. Stale split history on a fresh price observation + same-day cached bar: must decline with split_history_stale.
    const staleSplitInstrument = randomUUID();
    const staleSplitListing = randomUUID();
    await client.query(`insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1::uuid, $2::uuid, 'common_stock', 'class_f')`, [staleSplitInstrument, NVDA]);
    await client.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1::uuid, $2::uuid, 'XNAS', 'NVDS', 'USD', 'America/New_York')`, [staleSplitListing, staleSplitInstrument]);
    await client.query(`insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1::uuid, '2026-08-28T21:00:00Z'::timestamptz, '00000000-0000-4000-a000-000000000009'::uuid)`, [staleSplitListing]);
    const staleSplitRange = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'polygon', '1d', 'split_adjusted',
               '2026-08-01T04:00:00Z', '2026-08-31T04:00:00Z', '2026-08-31T04:00:00Z', 'eod', 'USD',
               $2::timestamptz, '2126-08-31T21:00:00Z')
       returning bar_range_id::text as id`,
      [staleSplitListing, GOLDEN_AS_OF],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2026-08-31T04:00:00Z', 100, 100, 100, 100, 1000)`,
      [staleSplitRange],
    );
    await client.query(
      `insert into price_observations (listing_id, source_id, kind, price_text, currency, observed_at, known_at, fetched_at, body_sha256)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'session_close', '100.00', 'USD', '2026-08-31T20:00:00Z', '2026-08-31T20:05:00Z', $2::timestamptz, repeat('d', 64))`,
      [staleSplitListing, GOLDEN_AS_OF],
    );
    const staleSplitRead = await loadLatestPrice(client, { issuer_id: NVDA, as_of: GOLDEN_AS_OF, user_id: USER_ID, listing_id: staleSplitListing }, { id: staleSplitListing, label: "NVDS", timezone: "America/New_York" }, false);
    assert.equal(staleSplitRead.status, "declined");
    assert.equal(staleSplitRead.reason_code, "split_history_stale");

    // A price observation read in a frozen data mode says so, as a bar does: its turn's base rates read the pinned table (#917).
    const observedInstrument = randomUUID();
    const observedListing = randomUUID();
    await client.query(`insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1::uuid, $2::uuid, 'common_stock', 'class_h')`, [observedInstrument, NVDA]);
    await client.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1::uuid, $2::uuid, 'XNAS', 'NVDQ', 'USD', 'America/New_York')`, [observedListing, observedInstrument]);
    await client.query(`insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1::uuid, '2026-08-31T21:00:00Z'::timestamptz, '00000000-0000-4000-a000-000000000009'::uuid)`, [observedListing]);
    await client.query(
      `insert into price_observations (listing_id, source_id, kind, price_text, currency, observed_at, known_at, fetched_at, body_sha256)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'session_close', '100.00', 'USD', '2026-08-31T20:00:00Z', '2026-08-31T20:05:00Z', $2::timestamptz, repeat('e', 64))`,
      [observedListing, GOLDEN_AS_OF],
    );
    for (const frozenPrices of [false, true]) {
      const observed = await loadLatestPrice(client, { issuer_id: NVDA, as_of: GOLDEN_AS_OF, user_id: USER_ID, listing_id: observedListing }, { id: observedListing, label: "NVDQ", timezone: "America/New_York" }, frozenPrices);
      assert.equal(observed.status, "ok");
      assert.deepEqual([observed.data.kind, observed.data.frozen], ["price_observation", frozenPrices ? true : undefined]);
    }

    // 4. Cached Monday daily bar stamped at Sunday 21:00 EST (02:00Z Monday) resolves to Monday 2026-12-07,
    //    while a forming Tuesday 02:00Z bar is ignored before Tuesday's close.
    const overnightInstrument = randomUUID();
    const overnightListing = randomUUID();
    await client.query(`insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1::uuid, $2::uuid, 'common_stock', 'class_g')`, [overnightInstrument, NVDA]);
    await client.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1::uuid, $2::uuid, 'XNAS', 'NVDO', 'USD', 'America/New_York')`, [overnightListing, overnightInstrument]);
    await client.query(`insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1::uuid, '2026-12-08T05:05:00Z'::timestamptz, '00000000-0000-4000-a000-000000000009'::uuid)`, [overnightListing]);
    const overnightRange = (await client.query<{ id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, '00000000-0000-4000-a000-000000000009'::uuid, 'polygon', '1d', 'split_adjusted',
               '2026-12-01T05:00:00Z', '2026-12-08T05:00:00Z', '2026-12-07T02:00:00Z', 'eod', 'USD',
               '2026-12-08T05:05:00Z', '2126-12-08T05:05:00Z')
       returning bar_range_id::text as id`,
      [overnightListing],
    )).rows[0]!.id;
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1::uuid, '2026-12-07T02:00:00Z', 95.8, 96.5, 95.5, 96.34, 1000),
              ($1::uuid, '2026-12-08T02:00:00Z', 96.4, 97.0, 96.0, 96.90, 500)`,
      [overnightRange],
    );
    const overnightRead = await loadLatestPrice(
      client,
      { issuer_id: NVDA, as_of: "2026-12-08T05:10:40.000Z", user_id: USER_ID, listing_id: overnightListing },
      { id: overnightListing, label: "NVDO", timezone: "America/New_York" },
      false,
    );
    assert.equal(overnightRead.status, "ok");
    assert.equal(overnightRead.data.trade_date, "2026-12-07");
    assert.equal(overnightRead.data.value, "96.34");

    // An overnight-stamped Monday bar fetched intraday BEFORE Monday closed must never pass as Monday's close.
    await client.query(`update market_bar_ranges set fetched_at = '2026-12-07T16:00:00Z'::timestamptz where bar_range_id = $1::uuid`, [overnightRange]);
    const intradayOvernightRead = await loadLatestPrice(
      client,
      { issuer_id: NVDA, as_of: "2026-12-08T05:10:40.000Z", user_id: USER_ID, listing_id: overnightListing },
      { id: overnightListing, label: "NVDO", timezone: "America/New_York" },
      false,
    );
    assert.equal(intradayOvernightRead.status, "not_on_file");
    // So must a Monday bar stamped at New York midnight, as Polygon's are, fetched at the same hour.
    await client.query(`update market_bars set ts = '2026-12-07T05:00:00Z' where bar_range_id = $1::uuid and ts = '2026-12-07T02:00:00Z'`, [overnightRange]);
    const intradayMidnightRead = await loadLatestPrice(
      client,
      { issuer_id: NVDA, as_of: "2026-12-08T05:10:40.000Z", user_id: USER_ID, listing_id: overnightListing },
      { id: overnightListing, label: "NVDO", timezone: "America/New_York" },
      false,
    );
    assert.equal(intradayMidnightRead.status, "not_on_file");
  });

  await t.test("extraction_correction resolves through its correction chain and its superseded or not-yet-public ancestors", async () => {
    const prove = async (factId: string, token: string, locator: string) =>
      recordFactPrecisionAttestation(client, {
        fact_id: factId,
        precision_class: "source_token_preserved",
        raw_token: token,
        token_proof_hash: createHash("sha256").update(`${locator}=${token}`).digest("hex"),
        source_locator: locator,
        validation_method: "dossier_test_declared_token.v1",
      });
    const newSource = async (url: string, at: string) => {
      const hash = createHash("sha256").update(url).digest("hex");
      const id = (await client.query<{ id: string }>(
        `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, content_hash)
         values ('sec_edgar', 'filing', $1, 'primary', 'public', $2::timestamptz, $3)
         returning source_id::text as id`,
        [url, at, `sha256:${hash}`],
      )).rows[0]!.id;
      await recordSourcePublicationAttestation(client, {
        source_id: id,
        document_id: null,
        source_version_hash: hash,
        available_not_before: null,
        available_no_later_than: at,
        timing_precision: "instant",
        source_timezone: "UTC",
        proof_method: "controlled_public_fetch",
        proof_ref: url,
        proof_hash: hash,
        mapping_version: "dossier-test-declaration.v1",
      });
      return id;
    };
    const insertFact = async (input: {
      subjectKind: "issuer" | "segment";
      subjectId: string;
      metric: string;
      start: string | null;
      end: string;
      fy: number;
      fp: string;
      value: string;
      at: string;
      sourceId: string;
      method: "reported" | "restated" | "extracted";
      relation: "original" | "economic_restatement" | "extraction_correction" | "unverified_restatement";
      supersedes?: string;
      locator: string;
      withPrecision?: boolean;
    }) => {
      const id = (await client.query<{ id: string }>(
        `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period, value_num, unit, currency,
                            as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence, supersedes)
         select $1, $2::uuid, m.metric_id, case when $3::date is null then 'point' else 'fiscal_q' end, $3::date, $4::date, $5, $6, $7::numeric, 'currency', 'USD',
                $8::timestamptz, $8::timestamptz, $8::timestamptz,
                $9::uuid, $10, 'authoritative', 'filing_time', 'full', 1, $11::uuid
           from metrics m where m.metric_key = $12
         returning fact_id::text as id`,
        [input.subjectKind, input.subjectId, input.start, input.end, input.fy, input.fp, input.value, input.at, input.sourceId, input.method, input.supersedes ?? null, input.metric],
      )).rows[0]!.id;
      if (input.withPrecision !== false) await prove(id, input.value, input.locator);
      await recordFactFinancialContext(client, {
        fact_id: id,
        context_version: "sec_companyfacts.v1",
        period_type: input.start === null ? "instant" : "duration",
        dimension_scope: input.subjectKind === "issuer" ? "consolidated" : "segment",
        dimension_members: input.subjectKind === "issuer" ? [] : [{ axis: "ProductOrServiceAxis", member: "GamingMember" }],
        reporting_basis: input.relation === "original" ? "as_reported" : "as_restated",
        adjustment_basis: "unadjusted",
        share_basis: "not_applicable",
        fiscal_calendar_version: "sec_edgar.v1",
        disclosure_relation: input.relation,
        source_context_ref: input.locator,
      });
      return id;
    };

    const origSrc1 = await newSource("https://www.sec.gov/nvda-ancestry-orig-1", "2024-03-01T00:00:00Z");
    const restSrc1 = await newSource("https://www.sec.gov/nvda-ancestry-rest-1", "2025-03-01T00:00:00Z");
    const corrSrc1 = await newSource("https://www.sec.gov/nvda-ancestry-corr-1", "2025-03-10T00:00:00Z");
    const origId1 = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-01-31", end: "2022-05-01", fy: 2023, fp: "Q1", value: "1000000000", at: "2024-03-01T00:00:00Z", sourceId: origSrc1, method: "reported", relation: "original", locator: "ancestry:orig-1" });
    const restId1 = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-01-31", end: "2022-05-01", fy: 2023, fp: "Q1", value: "900000000", at: "2025-03-01T00:00:00Z", sourceId: restSrc1, method: "restated", relation: "economic_restatement", supersedes: origId1, locator: "ancestry:rest-1", withPrecision: false });
    const corrId1 = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-01-31", end: "2022-05-01", fy: 2023, fp: "Q1", value: "950000000", at: "2025-03-10T00:00:00Z", sourceId: corrSrc1, method: "restated", relation: "extraction_correction", supersedes: restId1, locator: "ancestry:corr-1" });
    await client.query(`update facts set superseded_by = $2::uuid where fact_id = $1::uuid`, [restId1, corrId1]);

    const origSrc2 = await newSource("https://www.sec.gov/nvda-ancestry-orig-2", "2024-06-01T00:00:00Z");
    const restEarlySrc = await newSource("https://www.sec.gov/nvda-ancestry-rest-early", "2025-06-01T00:00:00Z");
    const restLateSrc = await newSource("https://www.sec.gov/nvda-ancestry-rest-late", "2026-03-01T00:00:00Z");
    const corrEarlySrc = await newSource("https://www.sec.gov/nvda-ancestry-corr-early", "2026-06-01T00:00:00Z");
    const origId2 = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-05-02", end: "2022-07-31", fy: 2023, fp: "Q2", value: "790000000", at: "2024-06-01T00:00:00Z", sourceId: origSrc2, method: "reported", relation: "original", locator: "ancestry:orig-2" });
    const restEarlyId = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-05-02", end: "2022-07-31", fy: 2023, fp: "Q2", value: "800000000", at: "2025-06-01T00:00:00Z", sourceId: restEarlySrc, method: "restated", relation: "economic_restatement", supersedes: origId2, locator: "ancestry:rest-early" });
    const restLateId = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-05-02", end: "2022-07-31", fy: 2023, fp: "Q2", value: "820000000", at: "2026-03-01T00:00:00Z", sourceId: restLateSrc, method: "restated", relation: "economic_restatement", supersedes: origId2, locator: "ancestry:rest-late" });
    const corrEarlyId = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-05-02", end: "2022-07-31", fy: 2023, fp: "Q2", value: "810000000", at: "2026-06-01T00:00:00Z", sourceId: corrEarlySrc, method: "restated", relation: "extraction_correction", supersedes: restEarlyId, locator: "ancestry:corr-early" });
    await client.query(`update facts set superseded_by = $2::uuid where fact_id = $1::uuid`, [restEarlyId, corrEarlyId]);

    const origSrc3 = await newSource("https://www.sec.gov/nvda-ancestry-orig-3", "2024-09-01T00:00:00Z");
    const unvSrc = await newSource("https://www.sec.gov/nvda-ancestry-unv", "2025-06-01T00:00:00Z");
    const corrUnvSrc = await newSource("https://www.sec.gov/nvda-ancestry-corr-unv", "2025-06-10T00:00:00Z");
    const origId3 = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-08-01", end: "2022-10-30", fy: 2023, fp: "Q3", value: "690000000", at: "2024-09-01T00:00:00Z", sourceId: origSrc3, method: "reported", relation: "original", locator: "ancestry:orig-3" });
    const unvId = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-08-01", end: "2022-10-30", fy: 2023, fp: "Q3", value: "700000000", at: "2025-06-01T00:00:00Z", sourceId: unvSrc, method: "restated", relation: "unverified_restatement", supersedes: origId3, locator: "ancestry:unv", withPrecision: false });
    const corrUnvId = await insertFact({ subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-08-01", end: "2022-10-30", fy: 2023, fp: "Q3", value: "690000000", at: "2025-06-10T00:00:00Z", sourceId: corrUnvSrc, method: "restated", relation: "extraction_correction", supersedes: unvId, locator: "ancestry:corr-unv" });
    await client.query(`update facts set superseded_by = $2::uuid where fact_id = $1::uuid`, [unvId, corrUnvId]);

    const gamingSeg = (await client.query<{ id: string }>(
      `insert into segments (issuer_id, name, axis, definition_as_of)
       values ($1::uuid, 'Ancestry Gaming', 'business', '2024-01-01T00:00:00Z'::timestamptz)
       returning segment_id::text as id`,
      [NVDA],
    )).rows[0]!.id;
    const segOrigSrc = await newSource("https://www.sec.gov/nvda-ancestry-seg-orig", "2024-03-01T00:00:00Z");
    const segRestSrc = await newSource("https://www.sec.gov/nvda-ancestry-seg-rest", "2025-03-01T00:00:00Z");
    const segCorrSrc = await newSource("https://www.sec.gov/nvda-ancestry-seg-corr", "2025-03-10T00:00:00Z");
    const segOrigId = await insertFact({ subjectKind: "segment", subjectId: gamingSeg, metric: "revenue", start: "2022-01-31", end: "2022-05-01", fy: 2023, fp: "Q1", value: "100000000", at: "2024-03-01T00:00:00Z", sourceId: segOrigSrc, method: "reported", relation: "original", locator: "ancestry:seg-orig" });
    const segRestId = await insertFact({ subjectKind: "segment", subjectId: gamingSeg, metric: "revenue", start: "2022-01-31", end: "2022-05-01", fy: 2023, fp: "Q1", value: "90000000", at: "2025-03-01T00:00:00Z", sourceId: segRestSrc, method: "restated", relation: "economic_restatement", supersedes: segOrigId, locator: "ancestry:seg-rest" });
    const segCorrId = await insertFact({ subjectKind: "segment", subjectId: gamingSeg, metric: "revenue", start: "2022-01-31", end: "2022-05-01", fy: 2023, fp: "Q1", value: "95000000", at: "2025-03-10T00:00:00Z", sourceId: segCorrSrc, method: "restated", relation: "extraction_correction", supersedes: segRestId, locator: "ancestry:seg-corr" });
    await client.query(`update facts set superseded_by = $2::uuid where fact_id = $1::uuid`, [segRestId, segCorrId]);

    const supersede = (factId: string, by: string) => client.query(`update facts set superseded_by = $2::uuid where fact_id = $1::uuid`, [factId, by]);
    const q4 = { subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2022-10-31", end: "2023-01-29", fy: 2023, fp: "Q4", method: "restated" } as const;
    const baseId4 = await insertFact({ ...q4, value: "600000000", at: "2024-12-01T00:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-chain-base", "2024-12-01T00:00:00Z"), method: "reported", relation: "original", locator: "chain:base" });
    const corr1Id4 = await insertFact({ ...q4, value: "610000000", at: "2025-01-01T00:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-chain-corr-1", "2025-01-01T00:00:00Z"), relation: "extraction_correction", supersedes: baseId4, locator: "chain:corr-1", withPrecision: false });
    const corr2Id4 = await insertFact({ ...q4, value: "620000000", at: "2025-02-01T00:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-chain-corr-2", "2025-02-01T00:00:00Z"), relation: "extraction_correction", supersedes: corr1Id4, locator: "chain:corr-2" });
    await supersede(corr1Id4, corr2Id4);

    // A restatement whose correction is not eligible at the cutoff (no precision proof, or public only after it) has no citable successor.
    for (const [start, end, fp, correction] of [["2021-02-01", "2021-05-02", "Q1", "unproven"], ["2021-05-03", "2021-08-01", "Q2", "not-yet-public"]] as const) {
      const period = { subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start, end, fy: 2022, fp, method: "restated" } as const;
      const origId = await insertFact({ ...period, value: "500000000", at: "2023-03-01T00:00:00Z", sourceId: await newSource(`https://www.sec.gov/nvda-${correction}-orig`, "2023-03-01T00:00:00Z"), method: "reported", relation: "original", locator: `${correction}:orig` });
      const restId = await insertFact({ ...period, value: "520000000", at: "2024-03-01T00:00:00Z", sourceId: await newSource(`https://www.sec.gov/nvda-${correction}-rest`, "2024-03-01T00:00:00Z"), relation: "economic_restatement", supersedes: origId, locator: `${correction}:rest` });
      const corrId = correction === "unproven"
        ? await insertFact({ ...period, value: "530000000", at: "2024-03-10T00:00:00Z", sourceId: await newSource(`https://www.sec.gov/nvda-${correction}-corr`, "2024-03-10T00:00:00Z"), relation: "extraction_correction", supersedes: restId, locator: `${correction}:corr`, withPrecision: false })
        : await insertFact({ ...period, value: "530000000", at: "2026-08-31T20:00:00Z", sourceId: await newSource(`https://www.sec.gov/nvda-${correction}-corr`, "2026-09-01T06:00:00Z"), relation: "extraction_correction", supersedes: restId, locator: `${correction}:corr` });
      await supersede(restId, corrId);
    }

    const q3y22 = { subjectKind: "issuer", subjectId: NVDA, metric: "revenue", start: "2021-08-02", end: "2021-10-31", fy: 2022, fp: "Q3", method: "restated" } as const;
    const origIdLate = await insertFact({ ...q3y22, value: "450000000", at: "2023-09-01T00:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-late-orig", "2023-09-01T00:00:00Z"), method: "reported", relation: "original", locator: "late:orig" });
    const restIdLate = await insertFact({ ...q3y22, value: "460000000", at: "2026-08-31T20:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-late-rest", "2026-09-01T06:00:00Z"), relation: "economic_restatement", supersedes: origIdLate, locator: "late:rest" });
    const corrIdLate = await insertFact({ ...q3y22, value: "465000000", at: "2026-08-31T21:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-late-corr", "2026-08-31T21:00:00Z"), relation: "extraction_correction", supersedes: restIdLate, locator: "late:corr" });
    await supersede(restIdLate, corrIdLate);

    const balance = { subjectKind: "issuer", subjectId: NVDA, metric: "short_term_borrowings", start: null, end: "2020-01-26", fy: 2020, fp: "FY", method: "restated" } as const;
    const origBalanceId = await insertFact({ ...balance, value: "290000000", at: "2020-03-01T00:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-balance-orig", "2020-03-01T00:00:00Z"), method: "reported", relation: "original", locator: "balance:orig" });
    const unvBalanceId = await insertFact({ ...balance, value: "300000000", at: "2025-01-01T00:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-balance-unv", "2025-01-01T00:00:00Z"), relation: "unverified_restatement", supersedes: origBalanceId, locator: "balance:unv" });
    const corrBalanceId = await insertFact({ ...balance, value: "310000000", at: "2025-01-10T00:00:00Z", sourceId: await newSource("https://www.sec.gov/nvda-balance-corr", "2025-01-10T00:00:00Z"), relation: "extraction_correction", supersedes: unvBalanceId, locator: "balance:corr" });
    await supersede(origBalanceId, unvBalanceId);
    await supersede(unvBalanceId, corrBalanceId);

    const facts = await loadIssuerFacts(client, { issuer_id: NVDA, ...read });
    const q1 = facts.find((row) => row.metric_key === "revenue" && row.period_end === "2022-05-01");
    assert.equal(q1?.fact_id, corrId1, "extraction_correction of superseded economic_restatement beats original");
    const q2 = facts.find((row) => row.metric_key === "revenue" && row.period_end === "2022-07-31");
    assert.equal(q2?.fact_id, restLateId, "extraction_correction inherits earlier restatement filing date");
    assert.equal(facts.some((row) => row.metric_key === "revenue" && row.period_end === "2022-10-30"), false, "extraction_correction of unverified_restatement declines period");
    const revenueAt = (end: string) => facts.find((row) => row.metric_key === "revenue" && row.period_end === end);
    assert.equal(revenueAt("2023-01-29")?.fact_id, corr2Id4, "a correction replaces every fact its correction chain corrects");
    assert.equal(revenueAt("2021-05-02"), undefined, "a restatement superseded by an unproven correction declines, not the original");
    assert.equal(revenueAt("2021-08-01"), undefined, "a restatement superseded by a not-yet-public correction declines, not the original");
    assert.equal(revenueAt("2021-10-31")?.fact_id, corrIdLate, "a correction of a not-yet-public restatement is restated");

    const presence = await loadBalanceComponentPresence(client, { issuer_id: NVDA, ...read });
    assert.notEqual(presence.short_term_borrowings?.earliest_end, "2020-01-26", "a correction of an unverified restatement is no eligible balance");
    assert.ok(presence.short_term_borrowings?.ineligible_ends.includes("2020-01-26"));

    // A 10-K's balance sheet proves a line absent only once that 10-K is filed and its index read by the cutoff (#853).
    const indexSource = await newSource("https://www.sec.gov/nvda-balance-sheet-index", "2021-03-01T00:00:00Z");
    for (const [end, filed, observed] of [["2020-01-26", "2020-02-20", "2021-03-01"], ["2021-01-31", "2021-02-26", "2099-01-01"], ["2022-01-30", "2099-01-01", "2021-03-01"]]) {
      await client.query(
        `insert into balance_line_absences (issuer_id, metric_id, period_end, source_id, statement_role, evidence_ref, evidence_hash, reported_at, observed_at)
         select $1::uuid, metric_id, $2::date, $3::uuid, 'balance-sheet-role', 'https://www.sec.gov/nvda-balance-sheet-index', $4, $5::timestamptz, $6::timestamptz
           from metrics where metric_key = 'commercial_paper'`,
        [NVDA, end, indexSource, "b".repeat(64), `${filed}T00:00:00Z`, `${observed}T00:00:00Z`],
      );
    }
    assert.deepEqual((await loadBalanceComponentPresence(client, { issuer_id: NVDA, ...read })).commercial_paper?.absences, [{
      period_end: "2020-01-26", source_id: indexSource, statement_role: "balance-sheet-role", evidence_ref: "https://www.sec.gov/nvda-balance-sheet-index",
      evidence_hash: "b".repeat(64), reported_at: "2020-02-20T00:00:00.000Z", observed_at: "2021-03-01T00:00:00.000Z",
    }]);

    // So is its read of what the balance sheet presents that may hold debt (#886), a failure included.
    for (const [end, filed, observed, failure] of [["2020-01-26", "2020-02-20", "2021-03-01", null], ["2020-01-26", "2020-02-20", "2021-03-02", "its index could not be fetched (sec_edgar: HTTP 503)"],
      ["2021-01-31", "2021-02-26", "2099-01-01", null], ["2022-01-30", "2099-01-01", "2021-03-01", null]] as const) {
      await client.query(
        `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, off_face_debt_lines, failure, reported_at, observed_at, finance_lease_lines)
         values ($1::uuid, $2::date, $3::uuid, 'https://www.sec.gov/nvda-balance-sheet-index', $4, $5, $6::text[], $7::text[], $8, $9::timestamptz, $10::timestamptz, $11::jsonb)`,
        [NVDA, end, indexSource, failure === null ? "b".repeat(64) : null, failure === null ? "balance-sheet-role" : null, failure === null ? ["nvda:Borrowings"] : null,
          failure === null ? ["CommercialPaper"] : null, failure, `${filed}T00:00:00Z`, `${observed}T00:00:00Z`, failure === null ? JSON.stringify({ finance_lease: null, finance_lease_current: "OtherLiabilitiesCurrent" }) : null],
      );
    }
    assert.deepEqual(await loadBalanceFaceReads(client, { issuer_id: NVDA, ...read }), [{
      period_end: "2020-01-26", source_id: indexSource, evidence_ref: "https://www.sec.gov/nvda-balance-sheet-index", evidence_hash: "b".repeat(64), statement_role: "balance-sheet-role",
      unread_debt_lines: ["nvda:Borrowings"], off_face_debt_lines: ["CommercialPaper"], finance_lease_lines: { finance_lease: null, finance_lease_current: "OtherLiabilitiesCurrent" }, unread_debt_amounts: null, liabilities_ceiling: null, failure: null, reported_at: "2020-02-20T00:00:00.000Z", observed_at: "2021-03-01T00:00:00.000Z",
    }, {
      period_end: "2020-01-26", source_id: indexSource, evidence_ref: "https://www.sec.gov/nvda-balance-sheet-index", evidence_hash: null, statement_role: null,
      unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null, unread_debt_amounts: null, liabilities_ceiling: null, failure: "its index could not be fetched (sec_edgar: HTTP 503)", reported_at: "2020-02-20T00:00:00.000Z", observed_at: "2021-03-02T00:00:00.000Z",
    }], "only a 10-K filed and read by the cutoff");
    // A read on another user's private source is that user's alone.
    const privateIndex = (await client.query<{ id: string }>(
      `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
       values ('custom', 'filing', 'https://example.test/private-balance-sheet-index', 'primary', 'private', '2021-03-01T00:00:00Z', $1::uuid)
       returning source_id::text as id`,
      [OTHER_USER],
    )).rows[0]!.id;
    await client.query(
      `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, reported_at, observed_at)
       values ($1::uuid, '2020-01-26', $2::uuid, 'https://example.test/private-balance-sheet-index', $3, 'balance-sheet-role', '{}', '2020-02-21T00:00:00Z', '2021-03-03T00:00:00Z')`,
      [NVDA, privateIndex, "d".repeat(64)],
    );
    assert.ok(!(await loadBalanceFaceReads(client, { issuer_id: NVDA, ...read })).some((face) => face.source_id === privateIndex), "another user's read never reaches this one");
    assert.ok((await loadBalanceFaceReads(client, { issuer_id: NVDA, ...read, user_id: OTHER_USER })).some((face) => face.source_id === privateIndex), "its owner reads it");

    const segments = (await loadIssuerSegments(client, { issuer_id: NVDA, ...read })).revenue;
    const segQ1 = segments.find((row) => row.segment_name === "Ancestry Gaming" && row.period_end === "2022-05-01");
    assert.equal(segQ1?.fact_id, segCorrId, "segment extraction_correction of superseded economic_restatement beats original");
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
