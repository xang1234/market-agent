// A cold company's one companyfacts download stores its latest quarters and
// its newest 10-Q's cover count beside its annual years, and the newest 10-K's
// own balance sheet proves a line it dropped absent (#853). The download is
// MSFT's, cut to the concepts read here; the balance sheet index is its FY2026
// 10-K's.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { backfillSecCompanionStatements, hydrateSecIssuerLatestYears, type FundamentalsTransactionalQueryExecutor } from "../src/sec-facts-repository.ts";
import { sourceIdForAccession, type SecEdgarFetcher } from "../src/sec-edgar.ts";
import { secFetched } from "./fakes.ts";

const ISSUER = "85300000-0000-4000-8000-000000000001";
const FALLBACK_SOURCE_ID = "85300000-0000-4000-8000-000000000009";
const K26 = "0001193125-26-323660";
const FACTS = JSON.parse(await readFile(new URL("./msft-fy2026.companyfacts.json", import.meta.url), "utf8")) as unknown;
const METALINKS = (JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks.json", import.meta.url), "utf8")) as { MSFT: unknown }).MSFT;

test("a cold hydrate stores the latest quarters, the newest cover count, and the absences the newest 10-K proves", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for SEC quarter hydration coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "fin-sec-latest-quarters");
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'MICROSOFT CORP', '789019')`, [ISSUER]);
  const requests: string[] = [];
  const fetcher: SecEdgarFetcher = async (path) => {
    requests.push(path);
    const completed_at = "2026-12-07T10:00:00.000Z";
    if (path.startsWith("/api/xbrl/companyfacts/")) return secFetched(FACTS, { url: `https://data.sec.gov${path}`, completed_at });
    if (path.endsWith("/MetaLinks.json")) return secFetched(METALINKS, { url: path, completed_at });
    return secFetched({ filings: { recent: { accessionNumber: [], acceptanceDateTime: [] } } }, { url: `https://data.sec.gov${path}`, completed_at });
  };
  const hydrate = (now: string) => hydrateSecIssuerLatestYears(db, {
    issuerId: ISSUER,
    reads: new Map([["revenue", 2]]),
    quarters: 4,
    fetcher,
    sourceId: FALLBACK_SOURCE_ID,
    clock: () => new Date(now),
    logger: { warn: () => {} },
  });

  await t.test("the download's years, its latest four quarters and its newest 10-Q's share count are stored", async () => {
    const outcome = await hydrate("2026-12-07T12:00:00.000Z");
    assert.equal(outcome.status, "stored");
    assert.deepEqual(requests.filter((path) => path.startsWith("/api/xbrl/companyfacts/")), ["/api/xbrl/companyfacts/CIK0000789019.json"]);
    const revenue = (await db.query(
      `select f.period_kind::text as kind, f.fiscal_year, f.fiscal_period::text as fiscal_period, f.period_start::text as start, f.period_end::text as end, f.value_num::text as value
         from facts f join metrics m on m.metric_id = f.metric_id
        where f.subject_id = $1 and m.metric_key = 'revenue' and f.invalidated_at is null
        order by f.period_kind, f.period_end`,
      [ISSUER],
    )).rows;
    assert.deepEqual(revenue, [
      { kind: "fiscal_q", fiscal_year: 2026, fiscal_period: "Q2", start: "2025-10-01", end: "2025-12-31", value: "81273000000" },
      { kind: "fiscal_q", fiscal_year: 2026, fiscal_period: "Q3", start: "2026-01-01", end: "2026-03-31", value: "82886000000" },
      // The year less the three 10-Q quarters: 331,839 − 77,673 − 81,273 − 82,886.
      { kind: "fiscal_q", fiscal_year: 2026, fiscal_period: "Q4", start: "2026-04-01", end: "2026-06-30", value: "90007000000" },
      { kind: "fiscal_q", fiscal_year: 2027, fiscal_period: "Q1", start: "2026-07-01", end: "2026-09-30", value: "92279000000" },
      { kind: "fiscal_y", fiscal_year: 2025, fiscal_period: "FY", start: "2024-07-01", end: "2025-06-30", value: "281724000000" },
      { kind: "fiscal_y", fiscal_year: 2026, fiscal_period: "FY", start: "2025-07-01", end: "2026-06-30", value: "331839000000" },
    ]);
    const [shares] = (await db.query(
      `select f.period_end::text as end, f.value_num::text as value, f.fiscal_year, f.fiscal_period::text as fiscal_period, c.dimension_scope
         from facts f join metrics m on m.metric_id = f.metric_id left join fact_financial_contexts c on c.fact_id = f.fact_id
        where f.subject_id = $1 and m.metric_key = 'shares_outstanding'
        order by f.period_end desc limit 1`,
      [ISSUER],
    )).rows;
    assert.deepEqual(shares, { end: "2026-10-22", value: "7426194552", fiscal_year: 2027, fiscal_period: "Q1", dimension_scope: "consolidated" });
  });

  await t.test("the FY2026 10-K's balance sheet, all us-gaap lines, proves the commercial paper FY2024 and FY2025 reported absent", async () => {
    assert.deepEqual(requests.filter((path) => path.endsWith("/MetaLinks.json")), ["https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/MetaLinks.json"],
      "one request reads the newest 10-K's balance sheet for its absences and its face");
    const absences = (await db.query(
      `select m.metric_key, a.period_end::text as period_end, a.source_id::text as source_id, a.statement_role, a.evidence_ref,
              to_char(a.reported_at at time zone 'UTC', 'YYYY-MM-DD') as filed
         from balance_line_absences a join metrics m on m.metric_id = a.metric_id
        where a.issuer_id = $1`,
      [ISSUER],
    )).rows;
    assert.deepEqual(absences, [{
      metric_key: "commercial_paper",
      period_end: "2026-06-30",
      source_id: sourceIdForAccession(K26),
      statement_role: "http://www.microsoft.com/20260630/taxonomy/role/Role_StatementBALANCESHEETS",
      evidence_ref: "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/MetaLinks.json",
      filed: "2026-07-29",
    }]);
  });

  await t.test("the newest 10-K's balance sheet is read for lines that may hold debt on its own date: MSFT's debt side reads in full (#886)", async () => {
    const faces = (await db.query(
      `select period_end::text as period_end, source_id::text as source_id, evidence_ref, evidence_hash is not null as hashed, statement_role,
              unread_debt_lines, off_face_debt_lines, failure, to_char(reported_at at time zone 'UTC', 'YYYY-MM-DD') as filed, observed_at
         from balance_sheet_face_reads where issuer_id = $1`,
      [ISSUER],
    )).rows;
    assert.deepEqual(faces, [{
      period_end: "2026-06-30",
      source_id: sourceIdForAccession(K26),
      evidence_ref: "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/MetaLinks.json",
      hashed: true,
      statement_role: "http://www.microsoft.com/20260630/taxonomy/role/Role_StatementBALANCESHEETS",
      unread_debt_lines: [],
      off_face_debt_lines: [],
      failure: null,
      filed: "2026-07-29",
      observed_at: new Date("2026-12-07T10:00:00.000Z"),
    }]);
  });

  await t.test("stored quarters are read, not downloaded again, until the next 10-Q is due", async () => {
    requests.length = 0;
    assert.equal((await hydrate("2026-12-07T12:00:00.000Z")).status, "stored");
    assert.equal(requests.length, 0);
    // Q1 FY2027 ended 2026-09-30: Q2's 10-Q is due 45 days after 2026-12-30.
    assert.equal((await hydrate("2027-02-15T00:00:00.000Z")).status, "stored");
    assert.ok(requests.includes("/api/xbrl/companyfacts/CIK0000789019.json"));
    const absences = (await db.query(`select count(*)::int as n from balance_line_absences where issuer_id = $1`, [ISSUER])).rows[0];
    assert.deepEqual(absences, { n: 1 }, "a second read of the same 10-K adds no proof");
  });
});

test("the newest 10-K's facts and its face read commit in one transaction, before any later filing's (#886)", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for SEC face read coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "fin-sec-face-atomic");
  const pool = await connectedPool(t, databaseUrl);
  await pool.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  const requests: string[] = [];
  const fetcher: SecEdgarFetcher = async (path) => {
    requests.push(path);
    const completed_at = "2026-12-07T10:00:00.000Z";
    if (path.startsWith("/api/xbrl/companyfacts/")) return secFetched(FACTS, { url: `https://data.sec.gov${path}`, completed_at });
    if (path.endsWith("/MetaLinks.json")) return secFetched(METALINKS, { url: path, completed_at });
    return secFetched({ filings: { recent: { accessionNumber: [], acceptanceDateTime: [] } } }, { url: `https://data.sec.gov${path}`, completed_at });
  };
  // A store whose every transaction after the first fails, as a crash after the first commit leaves it.
  const crashingAfterFirstTransaction = (): FundamentalsTransactionalQueryExecutor => {
    let transactions = 0;
    return {
      query: (text, values) => pool.query(text, values),
      connect: async () => {
        const client = await pool.connect();
        const transaction = ++transactions;
        return {
          query: (text: string, values?: unknown[]) => (transaction > 1 && text !== "rollback" ? Promise.reject(new Error("connection reset")) : client.query(text, values)),
          release: () => client.release(),
        };
      },
    } as FundamentalsTransactionalQueryExecutor;
  };
  const clock = () => new Date("2026-12-07T12:00:00.000Z");
  const ingests = [
    ["a cold hydrate", "85300000-0000-4000-8000-000000000011", "789019", (db: FundamentalsTransactionalQueryExecutor, issuerId: string) =>
      hydrateSecIssuerLatestYears(db, { issuerId, reads: new Map([["revenue", 2]]), quarters: 4, fetcher, sourceId: FALLBACK_SOURCE_ID, clock, logger: { warn: () => {} } })],
    ["a backfill", "85300000-0000-4000-8000-000000000012", "789020", (db: FundamentalsTransactionalQueryExecutor, issuerId: string) =>
      backfillSecCompanionStatements(db, { issuerId, fetcher, sourceId: FALLBACK_SOURCE_ID, clock, logger: { warn: () => {} }, annualHistoryYears: 2 })],
  ] as const;
  for (const [name, issuerId, cik, ingest] of ingests) {
    await t.test(name, async () => {
      await pool.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'MICROSOFT CORP', $2)`, [issuerId, cik]);
      requests.length = 0;
      await assert.rejects(ingest(crashingAfterFirstTransaction(), issuerId), /connection reset/u);
      assert.deepEqual(requests.filter((path) => path.endsWith("/MetaLinks.json")), [`https://www.sec.gov/Archives/edgar/data/${cik}/000119312526323660/MetaLinks.json`], "read once, before anything is stored");
      const facts = (await pool.query<{ xmin: string; fiscal_years: number[]; first_observed: Date }>(
        `select xmin::text as xmin, array_agg(distinct fiscal_year order by fiscal_year) as fiscal_years, min(observed_at) as first_observed
           from facts where subject_id = $1 group by xmin::text`,
        [issuerId],
      )).rows;
      assert.equal(facts.length, 1, "one transaction committed before the crash");
      assert.deepEqual(facts[0]!.fiscal_years, [2026], "the newest 10-K's");
      const faces = (await pool.query<{ xmin: string; period_end: string; hashed: boolean; unread_debt_lines: string[]; off_face_debt_lines: string[]; observed_at: Date }>(
        `select xmin::text as xmin, period_end::text as period_end, evidence_hash is not null as hashed, unread_debt_lines, off_face_debt_lines, observed_at
           from balance_sheet_face_reads where issuer_id = $1`,
        [issuerId],
      )).rows;
      assert.deepEqual(faces.map(({ xmin, period_end, hashed, unread_debt_lines, off_face_debt_lines }) => ({ xmin, period_end, hashed, unread_debt_lines, off_face_debt_lines })),
        [{ xmin: facts[0]!.xmin, period_end: "2026-06-30", hashed: true, unread_debt_lines: [], off_face_debt_lines: [] }], "the face read committed with the 10-K's facts");
      assert.ok(faces[0]!.observed_at <= facts[0]!.first_observed, "so every cutoff that reads the facts reads the face");
    });
  }
});
