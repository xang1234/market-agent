import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { extractXbrlExtensionSegments } from "../../evidence/src/reader/xbrl-segment-extractor.ts";
import { filingArchiveUrl, type FetchFilingInput } from "../../evidence/src/sec-edgar.ts";
import { GOLDEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { buildSecSource, sourceIdForAccession } from "../src/sec-edgar.ts";
import {
  annualGeographicRevenue,
  annualSegmentFinancials,
  annualSegmentOperatingIncome,
  annualSegmentRevenue,
  hydrateSecIssuerSegments,
  type SecArchiveClient,
} from "../src/sec-segment-revenue.ts";

const fixture = (name: string) => readFile(join(import.meta.dirname, "fixtures", "sec-xbrl", name), "utf8");
const brief = (rows: ReadonlyArray<{ segment: string; fiscal_year: number; period_start: string; period_end: string; token: string }>) =>
  rows.map((row) => [row.segment, row.fiscal_year, row.period_start, row.period_end, row.token]);

test("extraction targeted at the revenue concepts keeps exactly the facts of those concepts that a full extraction gives", async () => {
  for (const name of ["meta-20251231-segments_htm.xml", "msft-20260630-segments_htm.xml"]) {
    const xbrl = await fixture(name);
    const concepts = ["us-gaap:Revenues", "us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax"];
    const input = { xbrl, source_id: "", as_of: "2026-06-30" };
    const full = extractXbrlExtensionSegments(input).items.filter((item) => item.item_type !== "xbrl_segment_definition" && concepts.includes(item.concept.name));
    const targeted = extractXbrlExtensionSegments({ ...input, concepts }).items.filter((item) => item.item_type !== "xbrl_segment_definition");
    assert.ok(full.length > 0, name);
    assert.deepEqual(targeted, full, name);
  }
});

test("a 10-K instance gives each business segment's revenue for three fiscal years, never a product slice of it (META)", async () => {
  const read = annualSegmentRevenue(await fixture("meta-20251231-segments_htm.xml"));
  assert.equal(read?.period_end, "2025-12-31");
  // Family of Apps is also tagged per product (advertising, other revenue); its own revenue is the total.
  assert.deepEqual(brief(read!.rows), [
    ["Family Of Apps", 2023, "2023-01-01", "2023-12-31", "133006000000"],
    ["Family Of Apps", 2024, "2024-01-01", "2024-12-31", "162355000000"],
    ["Family Of Apps", 2025, "2025-01-01", "2025-12-31", "198759000000"],
    ["Reality Labs", 2023, "2023-01-01", "2023-12-31", "1896000000"],
    ["Reality Labs", 2024, "2024-01-01", "2024-12-31", "2146000000"],
    ["Reality Labs", 2025, "2025-01-01", "2025-12-31", "2207000000"],
  ]);
  assert.ok(read!.rows.every((row) => row.currency === "USD" && row.locator.startsWith("us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax@c-")));
});

test("a fiscal year ending in June is labeled by the instance's fiscal year focus (MSFT)", async () => {
  const read = annualSegmentRevenue(await fixture("msft-20260630-segments_htm.xml"));
  assert.deepEqual(brief(read!.rows), [
    ["Intelligent Cloud", 2024, "2023-07-01", "2024-06-30", "87464000000"],
    ["Intelligent Cloud", 2025, "2024-07-01", "2025-06-30", "106265000000"],
    ["Intelligent Cloud", 2026, "2025-07-01", "2026-06-30", "137791000000"],
    ["More Personal Computing", 2024, "2023-07-01", "2024-06-30", "50838000000"],
    ["More Personal Computing", 2025, "2024-07-01", "2025-06-30", "54649000000"],
    ["More Personal Computing", 2026, "2025-07-01", "2026-06-30", "54052000000"],
    ["Productivity And Business Processes", 2024, "2023-07-01", "2024-06-30", "106820000000"],
    ["Productivity And Business Processes", 2025, "2024-07-01", "2025-06-30", "120810000000"],
    ["Productivity And Business Processes", 2026, "2025-07-01", "2026-06-30", "139996000000"],
  ]);
});

const DEI_CONTEXT = `<context id="d"><entity><identifier scheme="http://www.sec.gov/CIK">1</identifier></entity><period><startDate>2025-01-01</startDate><endDate>2025-12-31</endDate></period></context>`;
function context(id: string, start: string, end: string, members: ReadonlyArray<readonly [string, string]>): string {
  const segment = members.map(([axis, member]) => `<xbrldi:explicitMember dimension="${axis}">${member}</xbrldi:explicitMember>`).join("");
  return `<context id="${id}"><entity><identifier scheme="http://www.sec.gov/CIK">1</identifier><segment>${segment}</segment></entity><period><startDate>${start}</startDate><endDate>${end}</endDate></period></context>`;
}
const fact = (concept: string, contextRef: string, value: string) => `<us-gaap:${concept} contextRef="${contextRef}" decimals="-6" unitRef="usd">${value}</us-gaap:${concept}>`;
function instance(parts: ReadonlyArray<string>, dei = true): string {
  return `<xbrl xmlns="http://www.xbrl.org/2003/instance" xmlns:dei="http://xbrl.sec.gov/dei/2025" xmlns:us-gaap="http://fasb.org/us-gaap/2025" xmlns:xbrldi="http://xbrl.org/2006/xbrldi" xmlns:iso4217="http://www.xbrl.org/2003/iso4217">
${DEI_CONTEXT}${parts.join("\n")}
<unit id="usd"><measure>iso4217:USD</measure></unit>
${dei ? `<dei:DocumentFiscalYearFocus contextRef="d">2025</dei:DocumentFiscalYearFocus><dei:DocumentPeriodEndDate contextRef="d">2025-12-31</dei:DocumentPeriodEndDate>` : ""}
</xbrl>`;
}
const SEGMENT = "us-gaap:StatementBusinessSegmentsAxis";
const segmentOf = (member: string): readonly [string, string] => [SEGMENT, `x:${member}Member`];

test("a segment's revenue reads its member alone or as an operating segment, in revenue's preferred concept, and leaves out a year it states two ways", () => {
  const year = ["2025-01-01", "2025-12-31"] as const;
  const parts = [
    // Tagged as an operating segment of the consolidation.
    context("a", ...year, [segmentOf("Alpha"), ["srt:ConsolidationItemsAxis", "us-gaap:OperatingSegmentsMember"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "a", "100"),
    // A quarter, an intersegment elimination and a product slice are not the segment's year.
    context("aq", "2025-10-01", "2025-12-31", [segmentOf("Alpha")]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "aq", "30"),
    context("ae", ...year, [segmentOf("Alpha"), ["srt:ConsolidationItemsAxis", "us-gaap:IntersegmentEliminationMember"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "ae", "-5"),
    context("ap", ...year, [segmentOf("Alpha"), ["srt:ProductOrServiceAxis", "x:WidgetsMember"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "ap", "60"),
    // Both concepts: the one consolidated revenue prefers is read.
    context("b", ...year, [segmentOf("Beta")]),
    fact("Revenues", "b", "75"),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "b", "70"),
    // Two values for one concept: left out rather than one picked.
    context("c", ...year, [segmentOf("Gamma")]),
    context("c2", ...year, [segmentOf("Gamma"), ["srt:ConsolidationItemsAxis", "us-gaap:OperatingSegmentsMember"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "c", "40"),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "c2", "41"),
    // The same value twice is one fact.
    context("d1", ...year, [segmentOf("Delta")]),
    context("d2", ...year, [segmentOf("Delta"), ["srt:ConsolidationItemsAxis", "us-gaap:OperatingSegmentsMember"]]),
    fact("Revenues", "d1", "12.5"),
    fact("Revenues", "d2", "12.5"),
    // A geography is not a business segment.
    context("g", ...year, [["srt:StatementGeographicalAxis", "country:US"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "g", "90"),
  ];
  const read = annualSegmentRevenue(instance(parts));
  assert.deepEqual(annualSegmentRevenue(instance([...parts].reverse())), read, "the instance's order moves no reading");
  assert.deepEqual(brief(read!.rows), [
    ["Alpha", 2025, "2025-01-01", "2025-12-31", "100"],
    ["Beta", 2025, "2025-01-01", "2025-12-31", "70"],
    ["Delta", 2025, "2025-01-01", "2025-12-31", "12.5"],
  ]);
  assert.equal(annualSegmentRevenue(instance([context("a", ...year, [segmentOf("Alpha")]), fact("Revenues", "a", "1")], false)), null, "no fiscal year focus, no fiscal year to label");
});

test("geographic revenue reads srt: and us-gaap: StatementGeographicalAxis and segment EBIT reads OperatingIncomeLoss on business segments", () => {
  const fy25 = ["2025-01-01", "2025-12-31"] as const;
  const fy24 = ["2024-01-01", "2024-12-31"] as const;
  const parts = [
    // Geographic revenue on srt:StatementGeographicalAxis and us-gaap:StatementGeographicalAxis
    context("g_us_25", ...fy25, [["srt:StatementGeographicalAxis", "country:US"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "g_us_25", "120000"),
    fact("Revenues", "g_us_25", "125000"),
    context("g_us_24", ...fy24, [["srt:StatementGeographicalAxis", "country:US"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "g_us_24", "100000"),
    context("g_eu_25", ...fy25, [["us-gaap:StatementGeographicalAxis", "x:EuropeMember"]]),
    fact("Revenues", "g_eu_25", "45000"),
    // Cross-slice (business segment + geography) and quarterly geo are ignored
    context("g_cross", ...fy25, [["srt:StatementGeographicalAxis", "country:US"], segmentOf("Alpha")]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "g_cross", "60000"),
    context("g_q4", "2025-10-01", "2025-12-31", [["srt:StatementGeographicalAxis", "country:US"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "g_q4", "35000"),
    // Conflicting geographic revenue dropped
    context("g_ap1", ...fy25, [["srt:StatementGeographicalAxis", "x:AsiaPacificMember"]]),
    context("g_ap2", ...fy25, [["srt:StatementGeographicalAxis", "x:AsiaPacificMember"], ["srt:ConsolidationItemsAxis", "us-gaap:OperatingSegmentsMember"]]),
    fact("Revenues", "g_ap1", "20000"),
    fact("Revenues", "g_ap2", "21000"),

    // Business segment revenue + operating income (including negative operating loss)
    context("b_alpha_25", ...fy25, [segmentOf("Alpha")]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "b_alpha_25", "140000"),
    fact("OperatingIncomeLoss", "b_alpha_25", "52000"),
    context("b_beta_25", ...fy25, [segmentOf("Beta"), ["srt:ConsolidationItemsAxis", "us-gaap:OperatingSegmentsMember"]]),
    fact("RevenueFromContractWithCustomerExcludingAssessedTax", "b_beta_25", "25000"),
    fact("OperatingIncomeLoss", "b_beta_25", "-4500"),
    // Product-sliced EBIT and intersegment elimination EBIT are ignored
    context("b_alpha_prod", ...fy25, [segmentOf("Alpha"), ["srt:ProductOrServiceAxis", "x:WidgetsMember"]]),
    fact("OperatingIncomeLoss", "b_alpha_prod", "30000"),
    context("b_alpha_elim", ...fy25, [segmentOf("Alpha"), ["srt:ConsolidationItemsAxis", "us-gaap:IntersegmentEliminationMember"]]),
    fact("OperatingIncomeLoss", "b_alpha_elim", "-200"),
    // Geographic operating income is not business segment operating income
    fact("OperatingIncomeLoss", "g_us_25", "40000"),
  ];

  const geo = annualGeographicRevenue(instance(parts));
  assert.deepEqual(annualGeographicRevenue(instance([...parts].reverse())), geo, "geographic revenue is arrival-order independent");
  assert.equal(geo?.period_end, "2025-12-31");
  assert.deepEqual(brief(geo!.rows), [
    ["Europe", 2025, "2025-01-01", "2025-12-31", "45000"],
    ["US", 2024, "2024-01-01", "2024-12-31", "100000"],
    ["US", 2025, "2025-01-01", "2025-12-31", "120000"],
  ]);

  const ebit = annualSegmentOperatingIncome(instance(parts));
  assert.deepEqual(annualSegmentOperatingIncome(instance([...parts].reverse())), ebit, "segment operating income is arrival-order independent");
  assert.equal(ebit?.period_end, "2025-12-31");
  assert.deepEqual(brief(ebit!.rows), [
    ["Alpha", 2025, "2025-01-01", "2025-12-31", "52000"],
    ["Beta", 2025, "2025-01-01", "2025-12-31", "-4500"],
  ]);

  const all = annualSegmentFinancials(instance(parts));
  assert.equal(all?.period_end, "2025-12-31");
  assert.deepEqual(all?.business_revenue, annualSegmentRevenue(instance(parts))?.rows);
  assert.deepEqual(all?.geographic_revenue, geo?.rows);
  assert.deepEqual(all?.segment_operating_income, ebit?.rows);
  assert.equal(all?.rows.length, 7);
});

// META's latest 10-K, as SEC's submissions list it.
const CIK = 1326801;
const ACCESSION = "0001628280-26-003942";
const RETRIEVED_AT = "2026-02-01T00:00:00.000Z";

function archive(xbrl: string, options: { tenK?: boolean; onFetch?: () => Promise<void> } = {}): SecArchiveClient & { fetched: FetchFilingInput[] } {
  const fetched: FetchFilingInput[] = [];
  return {
    fetched,
    fetchSubmissions: async () => ({
      filings: {
        recent: {
          accessionNumber: ["0001628280-26-000001", ...(options.tenK === false ? [] : [ACCESSION])],
          form: ["8-K", ...(options.tenK === false ? [] : ["10-K"])],
          primaryDocument: ["meta-8k.htm", ...(options.tenK === false ? [] : ["meta-20251231.htm"])],
          filingDate: ["2026-04-29", ...(options.tenK === false ? [] : ["2026-01-29"])],
        },
      },
    }),
    fetchFiling: async (input) => {
      fetched.push(input);
      await options.onFetch?.();
      return { bytes: new TextEncoder().encode(xbrl), contentType: "application/xml", retrievedAt: RETRIEVED_AT, url: filingArchiveUrl(input) };
    },
  };
}

test("hydrating a company's segments stores its latest 10-K's segment revenue once, with every proof the dossier reads", { timeout: 180_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for segment hydration coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "fin-sec-segments");
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  const META = "35000000-0000-4000-8000-000000000001";
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Meta Platforms, Inc.', '0001326801')`, [META]);
  const xbrl = await fixture("meta-20251231-segments_htm.xml");
  const sourceId = sourceIdForAccession(ACCESSION);

  const client = archive(xbrl);
  const outcome = await hydrateSecIssuerSegments(db, { issuerId: META, secClient: client });
  assert.equal(outcome.status, "stored");
  assert.deepEqual(client.fetched, [{ cik: CIK, accession_number: ACCESSION, document: "meta-20251231_htm.xml" }]);

  const stored = async () => (await db.query<{ name: string; definition_as_of: string; fiscal_year: number; value: string; source_id: string; raw_token: string; precision_class: string; source_locator: string }>(
    `select sg.name, to_char(sg.definition_as_of at time zone 'UTC', 'YYYY-MM-DD') as definition_as_of, f.fiscal_year, f.value_num::text as value,
            f.source_id::text as source_id, a.raw_token, a.precision_class, a.source_locator
       from segments sg
       join facts f on f.subject_kind = 'segment' and f.subject_id = sg.segment_id
       join metrics m on m.metric_id = f.metric_id and m.metric_key = 'revenue'
       left join current_fact_precision_attestations a on a.fact_id = f.fact_id
      where sg.issuer_id = $1 and sg.axis = 'business' and sg.parent_segment_id is null
        and f.period_kind = 'fiscal_y' and f.fiscal_period = 'FY' and f.method = 'reported' and f.verification_status = 'authoritative'
      order by sg.name, f.fiscal_year`,
    [META],
  )).rows;
  const rows = await stored();
  assert.deepEqual(rows.map((row) => [row.name, row.definition_as_of, row.fiscal_year, row.value, row.raw_token, row.precision_class]), [
    ["Family Of Apps", "2025-12-31", 2023, "133006000000", "133006000000", "source_token_preserved"],
    ["Family Of Apps", "2025-12-31", 2024, "162355000000", "162355000000", "source_token_preserved"],
    ["Family Of Apps", "2025-12-31", 2025, "198759000000", "198759000000", "source_token_preserved"],
    ["Reality Labs", "2025-12-31", 2023, "1896000000", "1896000000", "source_token_preserved"],
    ["Reality Labs", "2025-12-31", 2024, "2146000000", "2146000000", "source_token_preserved"],
    ["Reality Labs", "2025-12-31", 2025, "2207000000", "2207000000", "source_token_preserved"],
  ]);
  assert.ok(rows.every((row) => row.source_id === sourceId && row.source_locator.startsWith(`${filingArchiveUrl({ cik: CIK, accession_number: ACCESSION, document: "meta-20251231_htm.xml" })}#us-gaap:`)));
  // The accession's source, as companyfacts statements store it, proven public by the download.
  const { rows: [proof] } = await db.query<{ kind: string; provider: string; content_hash: string; version: string; available: string; proof_hash: string }>(
    `select s.kind, s.provider, s.content_hash, p.source_version_hash as version, to_char(p.available_no_later_than at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as available, p.proof_hash
       from sources s join current_source_publication_attestations p on p.source_id = s.source_id where s.source_id = $1`,
    [sourceId],
  );
  const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
  assert.deepEqual(proof, { kind: "filing", provider: "sec_edgar", content_hash: sha256(ACCESSION), version: sha256(ACCESSION), available: RETRIEVED_AT, proof_hash: sha256(xbrl) });

  // Run again: nothing new was inserted, so it reports empty (letting the 6h hold apply) and keeps identical rows/proofs.
  assert.deepEqual(await hydrateSecIssuerSegments(db, { issuerId: META, secClient: archive(xbrl) }), { status: "empty", reason: "latest_10k_on_file" });
  assert.deepEqual(await stored(), rows);
  const { rows: [counts] } = await db.query<{ segments: number; attestations: number }>(
    `select (select count(*)::int from segments where issuer_id = $1) as segments,
            (select count(*)::int from fact_precision_attestations a join facts f on f.fact_id = a.fact_id where f.source_id = $2) as attestations`,
    [META, sourceId],
  );
  assert.deepEqual(counts, { segments: 2, attestations: 6 });

  await t.test("succeeds when a parallel filings transaction inserts the same 10-K source concurrently", async () => {
    const CONCURRENT = "35000000-0000-4000-8000-000000000009";
    const CONCURRENT_ACC = "0001628280-26-009999";
    const concurrentSource = buildSecSource({
      source_id: sourceIdForAccession(CONCURRENT_ACC),
      cik: 1000009,
      accession_number: CONCURRENT_ACC,
      retrieved_at: RETRIEVED_AT,
      content_hash: sha256(CONCURRENT_ACC),
    });
    await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Concurrent Corp.', '1000009')`, [CONCURRENT]);
    const other = await db.connect();
    try {
      await other.query("begin");
      await other.query(
        `insert into sources (source_id, provider, kind, canonical_url, trust_tier, license_class, retrieved_at, content_hash)
         values ($1::uuid, $2, $3, $4, $5, $6, $7::timestamptz, $8)`,
        [concurrentSource.source_id, concurrentSource.provider, concurrentSource.kind, concurrentSource.canonical_url, concurrentSource.trust_tier, concurrentSource.license_class, concurrentSource.retrieved_at, concurrentSource.content_hash],
      );
      const concurrentClient = {
        fetchSubmissions: async () => ({ filings: { recent: { accessionNumber: [CONCURRENT_ACC], form: ["10-K"], primaryDocument: ["meta-20251231.htm"], filingDate: ["2026-01-29"] } } }),
        fetchFiling: async (input: FetchFilingInput) => ({ bytes: new TextEncoder().encode(xbrl), contentType: "application/xml", retrievedAt: RETRIEVED_AT, url: filingArchiveUrl(input) }),
      };
      const pending = hydrateSecIssuerSegments(db, { issuerId: CONCURRENT, secClient: concurrentClient });
      await new Promise((resolve) => setTimeout(resolve, 100));
      await other.query("commit");
      const concurrentOutcome = await pending;
      assert.equal(concurrentOutcome.status, "stored");
    } catch (error) {
      await other.query("rollback").catch(() => {});
      throw error;
    } finally {
      other.release();
    }
  });

  await t.test("stores nothing, and says why, for a golden issuer, no CIK, no 10-K, an instance too large to read, or a CIK that moved", async () => {
    const golden = archive(xbrl);
    assert.deepEqual(await hydrateSecIssuerSegments(db, { issuerId: GOLDEN_ISSUER_IDS.NVDA, secClient: golden }), { status: "empty", reason: "frozen_issuer" });
    assert.deepEqual(golden.fetched, []);
    const [bare, noTenK, large, moved] = ["35000000-0000-4000-8000-000000000002", "35000000-0000-4000-8000-000000000003", "35000000-0000-4000-8000-000000000004", "35000000-0000-4000-8000-000000000005"];
    await db.query(
      `insert into issuers (issuer_id, legal_name, cik) values ($1, 'No CIK Corp.', null), ($2, 'No 10-K Corp.', '1000002'), ($3, 'Large Corp.', '1000003'), ($4, 'Moved Corp.', '1000004')`,
      [bare, noTenK, large, moved],
    );
    assert.deepEqual(await hydrateSecIssuerSegments(db, { issuerId: bare, secClient: archive(xbrl) }), { status: "empty", reason: "no_cik" });
    assert.deepEqual(await hydrateSecIssuerSegments(db, { issuerId: noTenK, secClient: archive(xbrl, { tenK: false }) }), { status: "empty", reason: "no_inline_xbrl_10k" });
    const warnings: unknown[] = [];
    assert.deepEqual(
      await hydrateSecIssuerSegments(db, { issuerId: large, secClient: archive(xbrl.padEnd(25_000_001)), logger: { warn: (message: unknown) => warnings.push(message) } }),
      { status: "empty", reason: "xbrl_instance_too_large" },
    );
    assert.equal(warnings.length, 1);
    // Another issuer takes the CIK while the instance downloads (#685).
    const movedOutcome = await hydrateSecIssuerSegments(db, { issuerId: moved, secClient: archive(xbrl, { onFetch: async () => { await db.query(`update issuers set cik = null where issuer_id = $1`, [moved]); } }) });
    assert.deepEqual(movedOutcome, { status: "empty", reason: "cik_moved" });
    const { rows: [none] } = await db.query<{ n: number }>(`select count(*)::int as n from segments where issuer_id = any($1::uuid[])`, [[bare, noTenK, large, moved]]);
    assert.equal(none!.n, 0);
  });

  await t.test("stores geographic revenue and business-segment operating income alongside business-segment revenue, idempotently", async () => {
    const EXPANDED = "35000000-0000-4000-8000-000000000010";
    const EXPANDED_ACC = "0001628280-26-009910";
    await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'GeoAndEbit Corp.', '1000010')`, [EXPANDED]);
    const fy25 = ["2025-01-01", "2025-12-31"] as const;
    const expandedXbrl = instance([
      context("b_cloud", ...fy25, [segmentOf("Cloud")]),
      fact("RevenueFromContractWithCustomerExcludingAssessedTax", "b_cloud", "800000000"),
      fact("OperatingIncomeLoss", "b_cloud", "310000000"),
      context("g_us", ...fy25, [["srt:StatementGeographicalAxis", "country:US"]]),
      fact("RevenueFromContractWithCustomerExcludingAssessedTax", "g_us", "550000000"),
    ]);
    const expandedClient: SecArchiveClient = {
      fetchSubmissions: async () => ({ filings: { recent: { accessionNumber: [EXPANDED_ACC], form: ["10-K"], primaryDocument: ["geo-20251231.htm"], filingDate: ["2026-02-15"] } } }),
      fetchFiling: async (input: FetchFilingInput) => ({ bytes: new TextEncoder().encode(expandedXbrl), contentType: "application/xml", retrievedAt: RETRIEVED_AT, url: filingArchiveUrl(input) }),
    };
    assert.equal((await hydrateSecIssuerSegments(db, { issuerId: EXPANDED, secClient: expandedClient })).status, "stored");
    const { rows: expandedRows } = await db.query<{ axis: string; name: string; metric_key: string; value: string; precision_class: string }>(
      `select sg.axis, sg.name, m.metric_key, f.value_num::text as value, a.precision_class
         from segments sg
         join facts f on f.subject_kind = 'segment' and f.subject_id = sg.segment_id
         join metrics m on m.metric_id = f.metric_id
         join current_fact_precision_attestations a on a.fact_id = f.fact_id
        where sg.issuer_id = $1
        order by sg.axis, m.metric_key, sg.name`,
      [EXPANDED],
    );
    assert.deepEqual(expandedRows, [
      { axis: "business", name: "Cloud", metric_key: "operating_income", value: "310000000", precision_class: "source_token_preserved" },
      { axis: "business", name: "Cloud", metric_key: "revenue", value: "800000000", precision_class: "source_token_preserved" },
      { axis: "geography", name: "US", metric_key: "revenue", value: "550000000", precision_class: "source_token_preserved" },
    ]);
    assert.deepEqual(await hydrateSecIssuerSegments(db, { issuerId: EXPANDED, secClient: expandedClient }), { status: "empty", reason: "latest_10k_on_file" });
  });

  await t.test("a 10-K read before for business revenue alone stores its operating income and geographic revenue when read again, and says it stored only those", async () => {
    const UPGRADED = "35000000-0000-4000-8000-000000000011";
    const UPGRADED_ACC = "0001628280-26-009911";
    await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Upgraded Corp.', '1000011')`, [UPGRADED]);
    const fy25 = ["2025-01-01", "2025-12-31"] as const;
    const revenueOnly = [
      context("b_cloud", ...fy25, [segmentOf("Cloud")]),
      fact("RevenueFromContractWithCustomerExcludingAssessedTax", "b_cloud", "800000000"),
    ];
    const read = (xbrl: string): SecArchiveClient => ({
      fetchSubmissions: async () => ({ filings: { recent: { accessionNumber: [UPGRADED_ACC], form: ["10-K"], primaryDocument: ["up-20251231.htm"], filingDate: ["2026-02-15"] } } }),
      fetchFiling: async (input: FetchFilingInput) => ({ bytes: new TextEncoder().encode(xbrl), contentType: "application/xml", retrievedAt: RETRIEVED_AT, url: filingArchiveUrl(input) }),
    });
    assert.deepEqual(await hydrateSecIssuerSegments(db, { issuerId: UPGRADED, secClient: read(instance(revenueOnly)) }), {
      status: "stored", rows: [{ segment: "Cloud", fiscal_year: 2025, axis: "business", metric_key: "revenue" }],
    });
    const expanded = instance([
      ...revenueOnly,
      fact("OperatingIncomeLoss", "b_cloud", "310000000"),
      context("g_us", ...fy25, [["srt:StatementGeographicalAxis", "country:US"]]),
      fact("RevenueFromContractWithCustomerExcludingAssessedTax", "g_us", "550000000"),
    ]);
    const again = await hydrateSecIssuerSegments(db, { issuerId: UPGRADED, secClient: read(expanded) });
    assert.equal(again.status, "stored");
    assert.deepEqual(again.status === "stored" ? [...again.rows].sort((a, b) => a.axis.localeCompare(b.axis) || a.metric_key.localeCompare(b.metric_key)) : again, [
      { segment: "Cloud", fiscal_year: 2025, axis: "business", metric_key: "operating_income" },
      { segment: "US", fiscal_year: 2025, axis: "geography", metric_key: "revenue" },
    ]);
  });
});
