// A balance line a 10-K's balance statement lacks, stated for that statement's
// own date by a later filing (#807): a 10-K/A, or a 10-Q's comparative balance
// sheet. It is stored from the first filing that states it, on that filing's
// source, dated by that filing, with its context, precision and publication
// proofs. NVDA's FY2026 10-K tags its marketable securities with a company
// concept that holds equity securities too; its FY2027 Q1 10-Q states the debt
// securities alone, 39.065B, for 2026-01-25. A 10-Q's own quarter is never a year's.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { hydrateSecIssuerLatestYears } from "../src/sec-facts-repository.ts";
import { sourceIdForAccession, type SecCompanyFacts } from "../src/sec-edgar.ts";
import { AMENDED_K25A, amendedFacts, balanceRecoveryFetcher, filedBy, MSFT_METALINKS, NVDA_FACTS, NVDA_K26, NVDA_Q1_FY27, NVDA_Q2_FY27, restatedIn } from "./sec-balance-recovery-fixture.ts";

const NVDA = "80700000-0000-4000-8000-000000000001";
const NVDA_RESTATED = "80700000-0000-4000-8000-000000000002";
const AMENDED = "80700000-0000-4000-8000-000000000003";
const QUARTER_ONLY = "80700000-0000-4000-8000-000000000004";
const FALLBACK_SOURCE_ID = "80700000-0000-4000-8000-000000000009";

test("a balance line a later filing first states for a 10-K's balance date is stored from that filing, dated by it", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for SEC balance recovery coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "fin-sec-balance-recovery");
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(
    `insert into issuers (issuer_id, legal_name, cik) values ($1, 'NVIDIA CORP', '1045810'), ($2, 'Restated Corp', '1045811'), ($3, 'Amended Corp', '807001'), ($4, 'Quarter Only Corp', '807002')`,
    [NVDA, NVDA_RESTATED, AMENDED, QUARTER_ONLY],
  );
  // As a turn fetches: years and the latest quarters, so a 10-Q now due brings a new download.
  const hydrate = (issuerId: string, facts: SecCompanyFacts, completedAt: string, metaLinks?: unknown) => hydrateSecIssuerLatestYears(db, {
    issuerId,
    reads: new Map([["revenue", 2]]),
    quarters: 4,
    fetcher: balanceRecoveryFetcher(facts, completedAt, metaLinks),
    sourceId: FALLBACK_SOURCE_ID,
    clock: () => new Date(completedAt),
    logger: { warn: () => {} },
  });
  const rowsOf = async (issuerId: string, metricKey: string) => (await db.query(
    `select f.period_end::text as end, f.fiscal_year, f.fiscal_period::text as fiscal_period, f.method::text as method, f.value_num::text as value,
            f.source_id::text as source_id, to_char(f.reported_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as reported_at,
            to_char(f.as_of at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as as_of,
            c.period_type, c.dimension_scope, c.disclosure_relation, c.reporting_basis, a.precision_class, a.source_locator,
            exists (select 1 from current_source_publication_attestations p join sources s on s.source_id = p.source_id
                     where p.source_id = f.source_id and p.source_version_hash = normalized_content_hash(s.content_hash)
                       and p.available_no_later_than <= f.as_of) as published
       from facts f
       join metrics m on m.metric_id = f.metric_id
       left join fact_financial_contexts c on c.fact_id = f.fact_id
       left join current_fact_precision_attestations a on a.fact_id = f.fact_id
      where f.subject_id = $1 and m.metric_key = $2 and f.invalidated_at is null
      order by f.period_end, f.method, f.source_id`,
    [issuerId, metricKey],
  )).rows;

  await t.test("NVDA: nothing before its Q1 FY2027 10-Q; that 10-Q's figure for 2026-01-25 once it is read; the Q2 10-Q repeats it", async () => {
    assert.equal((await hydrate(NVDA, filedBy(NVDA_FACTS, "2026-03-01"), "2026-03-01T15:00:00.000Z")).status, "stored");
    assert.deepEqual(await rowsOf(NVDA, "debt_securities_current"), [], "the FY2026 10-K tags no debt securities");

    assert.equal((await hydrate(NVDA, filedBy(NVDA_FACTS, "2026-06-15"), "2026-06-15T15:00:00.000Z")).status, "stored");
    const recovered = {
      end: "2026-01-25", fiscal_year: 2026, fiscal_period: "FY", method: "reported", value: "39065000000",
      source_id: sourceIdForAccession(NVDA_Q1_FY27), reported_at: "2026-05-20T00:00:00Z", as_of: "2026-06-15T15:00:00Z",
      period_type: "instant", dimension_scope: "consolidated", disclosure_relation: "original", reporting_basis: "as_reported",
      precision_class: "source_token_preserved",
      source_locator: `sec_edgar:companyfacts:CIK0001045810#DebtSecuritiesCurrent|USD|${NVDA_Q1_FY27}|..2026-01-25`,
      published: true,
    };
    const [first, ownQuarter, ...rest] = await rowsOf(NVDA, "debt_securities_current");
    assert.deepEqual(first, recovered);
    assert.deepEqual(rest, []);
    assert.deepEqual([ownQuarter?.end, ownQuarter?.fiscal_year, ownQuarter?.value, ownQuarter?.source_id, ownQuarter?.disclosure_relation],
      ["2026-04-26", 2027, "37098000000", sourceIdForAccession(NVDA_Q1_FY27), null], "the 10-Q's own quarter balance stays uncertified");
    assert.deepEqual((await rowsOf(NVDA, "cash_and_equivalents")).filter((row) => row.end === "2026-01-25").map((row) => [row.source_id, row.disclosure_relation]),
      [[sourceIdForAccession(NVDA_K26), "original"]], "a line the 10-K reports stays the 10-K's, though the 10-Q repeats it");

    assert.equal((await hydrate(NVDA, NVDA_FACTS, "2026-09-15T15:00:00.000Z")).status, "stored");
    assert.deepEqual((await rowsOf(NVDA, "debt_securities_current")).filter((row) => row.end === "2026-01-25"), [recovered],
      "the Q2 10-Q states the same figure: no restatement, and the first filing stays the source");
  });

  await t.test("a later 10-Q that states another figure for the date restates it on its own source", async () => {
    const facts = { ...restatedIn(NVDA_FACTS, "DebtSecuritiesCurrent", NVDA_Q2_FY27, "2026-01-25", "39000000000"), cik: 1045811 };
    assert.equal((await hydrate(NVDA_RESTATED, filedBy(facts, "2026-06-15"), "2026-06-15T15:00:00.000Z")).status, "stored");
    assert.equal((await hydrate(NVDA_RESTATED, facts, "2026-09-15T15:00:00.000Z")).status, "stored");
    assert.deepEqual((await rowsOf(NVDA_RESTATED, "debt_securities_current")).filter((row) => row.end === "2026-01-25")
      .map((row) => [row.method, row.value, row.source_id, row.disclosure_relation]), [
      ["reported", "39065000000", sourceIdForAccession(NVDA_Q1_FY27), "original"],
      ["restated", "39000000000", sourceIdForAccession(NVDA_Q2_FY27), "economic_restatement"],
    ]);
  });

  await t.test("a balance first reported in a 10-K/A is stored on the amendment's source, dated by the amendment, with no contradictory absence proof", async () => {
    assert.equal((await hydrate(AMENDED, amendedFacts(807001, { amendment: true }), "2026-05-01T15:00:00.000Z", MSFT_METALINKS)).status, "stored");
    assert.deepEqual((await rowsOf(AMENDED, "commercial_paper")).map((row) => [row.end, row.fiscal_year, row.value, row.source_id, row.reported_at, row.disclosure_relation, row.published]), [
      ["2024-12-31", 2024, "30", sourceIdForAccession("0000807001-25-000010"), null, "original", true],
      ["2025-12-31", 2025, "25", sourceIdForAccession(AMENDED_K25A), "2026-04-15T00:00:00Z", "original", true],
    ]);
    const absences = await db.query(`select count(*)::int as n from balance_line_absences where issuer_id = $1`, [AMENDED]);
    assert.equal(absences.rows[0]?.n, 0, "a recovered line must not also be recorded as absent");
  });

  await t.test("a line a 10-Q reports at its own quarter only is stored for that quarter, uncertified, and never as the year's", async () => {
    assert.equal((await hydrate(QUARTER_ONLY, amendedFacts(807002, { amendment: false }), "2026-05-01T15:00:00.000Z")).status, "stored");
    assert.deepEqual((await rowsOf(QUARTER_ONLY, "short_term_borrowings")).map((row) => [row.end, row.fiscal_year, row.fiscal_period, row.value, row.disclosure_relation]), [
      ["2025-03-31", 2025, "FY", "50", null],
    ]);
  });
});
