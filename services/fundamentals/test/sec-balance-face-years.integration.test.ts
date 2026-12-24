// IBM's FY2025 10-K's balance sheet has a 2024-12-31 column, where its 5.089B of
// short-term debt sits beside 5.059B of current maturities its note states (#890).
// A cold fetch reads that column from the one index it fetches for the newest
// 10-K; a backfill reads every 10-K's index (#887). The downloads are IBM's, cut
// to its FY2025, FY2024 and FY2023 10-Ks (ibm-fy2025.companyfacts.json), and GEHC's, cut
// to its FY2024 and FY2023 10-Ks and its Q1 2024 10-Q (gehc-fy2024.companyfacts.json).

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { FundamentalsDataUnavailableError } from "../src/availability.ts";
import { secFaceRetryDueSql } from "../src/sec-balance-absence.ts";
import { backfillSecCompanionStatements, hydrateSecIssuerLatestYears, type FundamentalsTransactionalQueryExecutor } from "../src/sec-facts-repository.ts";
import { backfillSecStatements } from "../src/sec-statements-backfill-cli.ts";
import { sourceIdForAccession, type SecEdgarFetcher } from "../src/sec-edgar.ts";
import { secFetched } from "./fakes.ts";

const K25 = "0000051143-26-000010";
const K24 = "0000051143-25-000015";
const FALLBACK_SOURCE_ID = "89000000-0000-4000-8000-000000000009";
const FACTS = JSON.parse(await readFile(new URL("./ibm-fy2025.companyfacts.json", import.meta.url), "utf8")) as unknown;
const METALINKS = JSON.parse(await readFile(new URL("./ibm-balance-sheet-metalinks.json", import.meta.url), "utf8")) as Record<string, unknown>;
const OFF_FACE_2024 = ["LongTermDebtAndCapitalLeaseObligationsCurrent"];
const GEHC_K24 = "0001932393-25-000005";
const GEHC_FACTS = JSON.parse(await readFile(new URL("./gehc-fy2024.companyfacts.json", import.meta.url), "utf8")) as unknown;
const GEHC_METALINKS = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-comparative.json", import.meta.url), "utf8")) as Record<string, unknown>;

// SEC's responses, an index given as null answering as SEC does for a 10-K filed before inline XBRL.
const ibmFetcher = (requests: string[], indexes: Readonly<Record<string, unknown>> = METALINKS, facts: unknown = FACTS): SecEdgarFetcher => async (path) => {
  requests.push(path);
  const completed_at = "2026-12-10T10:00:00.000Z";
  if (path.startsWith("/api/xbrl/companyfacts/")) return secFetched(facts, { url: `https://data.sec.gov${path}`, completed_at });
  if (path.endsWith("/MetaLinks.json")) {
    const index = indexes[Object.keys(indexes).find((accn) => path.includes(accn.replaceAll("-", ""))) ?? ""];
    if (index === null || index === undefined) throw new Error("sec_edgar: HTTP 404");
    return secFetched(index, { url: path, completed_at });
  }
  return secFetched({ filings: { recent: { accessionNumber: [], acceptanceDateTime: [] } } }, { url: `https://data.sec.gov${path}`, completed_at });
};

test("a 10-K's comparative column is read from its own index and committed with its facts (#890)", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for SEC face read coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "fin-sec-face-years");
  const pool = await connectedPool(t, databaseUrl);
  await pool.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  const clock = () => new Date("2026-12-10T12:00:00.000Z");
  // A company of its own for each case, holding the CIK (reviewed lines are an issuer's own).
  const issuer = async (n: number, cik = "51143") => {
    const issuerId = `89000000-0000-4000-8000-00000000000${n}`;
    await pool.query(`update issuers set cik = null where cik = $1`, [cik]);
    await pool.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'ISSUER', $2)`, [issuerId, cik]);
    return issuerId;
  };
  // Each face read with the fiscal years of the facts committed in its transaction.
  const facesOf = async (issuerId: string) => (await pool.query(
    `select r.period_end::text as period_end, r.source_id::text as source_id, to_char(r.reported_at at time zone 'UTC', 'YYYY-MM-DD') as filed,
            r.unread_debt_lines, r.off_face_debt_lines, r.finance_lease_lines, r.failure,
            (select array_agg(distinct f.fiscal_year order by f.fiscal_year) from facts f where f.subject_id = r.issuer_id and f.xmin = r.xmin) as committed_with
       from balance_sheet_face_reads r where r.issuer_id = $1
      order by r.period_end, r.reported_at`,
    [issuerId],
  )).rows;
  const retryDue = async (issuerId: string, at: string) =>
    (await pool.query<{ due: boolean }>(`select ${secFaceRetryDueSql("$1::uuid", "$2::timestamptz")} as due`, [issuerId, at])).rows[0]!.due;
  const index = (accn: string) => `https://www.sec.gov/Archives/edgar/data/51143/${accn.replaceAll("-", "")}/MetaLinks.json`;

  await t.test("a cold fetch reads the newest 10-K's own and comparative columns from one request, both committed with its facts before any later transaction", async () => {
    const issuerId = await issuer(1);
    const requests: string[] = [];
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
    await assert.rejects(hydrateSecIssuerLatestYears(crashingAfterFirstTransaction(), {
      issuerId, reads: new Map([["revenue", 2]]), fetcher: ibmFetcher(requests), sourceId: FALLBACK_SOURCE_ID, clock, logger: { warn: () => {} },
    }), /connection reset/u);
    assert.deepEqual(requests.filter((path) => path.endsWith("/MetaLinks.json")), [index(K25)], "the newest 10-K's index, once");
    assert.deepEqual(await facesOf(issuerId), [
      { period_end: "2024-12-31", source_id: sourceIdForAccession(K25), filed: "2026-02-24", unread_debt_lines: [], off_face_debt_lines: OFF_FACE_2024, finance_lease_lines: {}, failure: null, committed_with: [2025] },
      { period_end: "2025-12-31", source_id: sourceIdForAccession(K25), filed: "2026-02-24", unread_debt_lines: [], off_face_debt_lines: [], finance_lease_lines: {}, failure: null, committed_with: [2025] },
    ]);
  });

  await t.test("backfill:sec-statements reads every 10-K's index, each committed with that 10-K's facts (#887)", async () => {
    const issuerId = await issuer(2);
    const requests: string[] = [];
    assert.deepEqual(await backfillSecStatements(pool, ibmFetcher(requests), [issuerId], { log: () => {}, warn: () => {}, error: () => {} }, 2), { failures: 0 });
    assert.deepEqual(requests.filter((path) => path.endsWith("/MetaLinks.json")).sort(), [index(K24), index(K25)], "one request a 10-K");
    assert.deepEqual(await facesOf(issuerId), [
      { period_end: "2024-12-31", source_id: sourceIdForAccession(K24), filed: "2025-02-25", unread_debt_lines: [], off_face_debt_lines: OFF_FACE_2024, finance_lease_lines: {}, failure: null, committed_with: [2024] },
      { period_end: "2024-12-31", source_id: sourceIdForAccession(K25), filed: "2026-02-24", unread_debt_lines: [], off_face_debt_lines: OFF_FACE_2024, finance_lease_lines: {}, failure: null, committed_with: [2025] },
      { period_end: "2025-12-31", source_id: sourceIdForAccession(K25), filed: "2026-02-24", unread_debt_lines: [], off_face_debt_lines: [], finance_lease_lines: {}, failure: null, committed_with: [2025] },
    ]);
    const before = requests.length;
    await backfillSecCompanionStatements(pool, { issuerId, fetcher: ibmFetcher(requests), sourceId: FALLBACK_SOURCE_ID, clock, logger: { warn: () => {} }, annualHistoryYears: 2 });
    assert.deepEqual(requests.slice(before).filter((path) => path.endsWith("/MetaLinks.json")), [index(K25)], "without the flag, the newest 10-K's index alone");
  });

  await t.test("a 10-K filed before inline XBRL has no index: its year's read is a failure, never retried", async () => {
    const issuerId = await issuer(3);
    const requests: string[] = [];
    await backfillSecCompanionStatements(pool, {
      issuerId, fetcher: ibmFetcher(requests, { ...METALINKS, [K24]: null }), sourceId: FALLBACK_SOURCE_ID, clock, logger: { warn: () => {} }, annualHistoryYears: 2, readAllTenKFaces: true,
    });
    const [own] = await facesOf(issuerId);
    assert.deepEqual(own, {
      period_end: "2024-12-31", source_id: sourceIdForAccession(K24), filed: "2025-02-25", unread_debt_lines: null, off_face_debt_lines: null, finance_lease_lines: null,
      failure: "its index could not be fetched (sec_edgar: HTTP 404)", committed_with: [2024],
    });
    // A FY2017 10-K's 404, which no later column reads.
    const { rows: [{ id }] } = await pool.query<{ id: string }>(
      `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at)
       values ('sec_edgar', 'filing', 'https://www.sec.gov/Archives/edgar/data/51143/000104746918001117/', 'primary', 'public', '2026-12-10T10:00:00Z')
       returning source_id::text as id`,
    );
    await pool.query(
      `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, failure, reported_at, observed_at)
       values ($1::uuid, '2017-12-31', $2::uuid, 'https://www.sec.gov/Archives/edgar/data/51143/000104746918001117/MetaLinks.json',
               'its index could not be fetched (sec_edgar: HTTP 404)', '2018-02-27T00:00:00Z', '2026-12-10T10:00:00Z')`,
      [issuerId, id],
    );
    assert.equal(await retryDue(issuerId, "2026-12-11T12:00:00.000Z"), false, "only the newest balance date's outage is retried");
  });

  await t.test("a newest 10-K read before finance leases were is fetched once more; a read that names them, or an index that never parsed, is final (#949)", async () => {
    const issuerId = await issuer(7);
    const read = async (columns: string, values: string, observed: string) => pool.query(
      `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, reported_at, observed_at, ${columns})
       values ($1::uuid, '2025-12-31', $2::uuid, $3, repeat('a', 64), '2026-02-24T00:00:00Z', $4::timestamptz, ${values})`,
      [issuerId, sourceIdForAccession(K25), index(K25), observed],
    );
    await read("statement_role, unread_debt_lines, off_face_debt_lines", "'role', '{}', '{}'", "2026-12-10T10:00:00Z");
    assert.equal(await retryDue(issuerId, "2026-12-10T15:59:00.000Z"), false, "not within six hours of the last read");
    assert.equal(await retryDue(issuerId, "2026-12-10T16:00:00.000Z"), true);
    await read("statement_role, unread_debt_lines, off_face_debt_lines, finance_lease_lines", "'role', '{}', '{}', '{}'", "2026-12-10T16:00:00Z");
    assert.equal(await retryDue(issuerId, "2026-12-20T00:00:00.000Z"), false);
    const unparsed = await issuer(8);
    await pool.query(
      `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, failure, reported_at, observed_at)
       values ($1::uuid, '2025-12-31', $2::uuid, $3, repeat('a', 64), 'its index presents no single balance sheet', '2026-02-24T00:00:00Z', '2026-12-10T10:00:00Z')`,
      [unparsed, sourceIdForAccession(K25), index(K25)],
    );
    assert.equal(await retryDue(unparsed, "2026-12-20T00:00:00.000Z"), false);
  });

  await t.test("when the newest 10-K fails to store, the newest stored 10-K's own and comparative columns are read after the store", async () => {
    const issuerId = await issuer(4);
    // A store whose first transaction, the newest 10-K's, SEC's data fails.
    const failingFirstTransaction = (): FundamentalsTransactionalQueryExecutor => {
      let transactions = 0;
      return {
        query: (text, values) => pool.query(text, values),
        connect: async () => {
          const client = await pool.connect();
          const transaction = ++transactions;
          return {
            query: (text: string, values?: unknown[]) => (transaction === 1 && text !== "rollback"
              ? Promise.reject(new FundamentalsDataUnavailableError("provider_error", "sec_edgar: the FY2025 10-K is unavailable", true))
              : client.query(text, values)),
            release: () => client.release(),
          };
        },
      } as FundamentalsTransactionalQueryExecutor;
    };
    await hydrateSecIssuerLatestYears(failingFirstTransaction(), {
      issuerId, reads: new Map([["revenue", 3]]), fetcher: ibmFetcher([]), sourceId: FALLBACK_SOURCE_ID, clock, logger: { warn: () => {} },
    });
    assert.deepEqual((await facesOf(issuerId)).map(({ period_end, source_id, off_face_debt_lines }) => ({ period_end, source_id, off_face_debt_lines })), [
      { period_end: "2023-12-31", source_id: sourceIdForAccession(K24), off_face_debt_lines: ["LongTermDebtAndCapitalLeaseObligationsCurrent"] },
      { period_end: "2024-12-31", source_id: sourceIdForAccession(K24), off_face_debt_lines: OFF_FACE_2024 },
    ]);
  });

  await t.test("a comparative column reads the lines later filings recovered for the earlier 10-K: GEHC's FY2023 current debt (#807)", async () => {
    // GEHC's FY2023 10-K presents gehc:NetParentInvestment, which its calculation adds into StockholdersEquity: equity, no
    // debt (spec 2026-12-22), so its debt side reads in full and nothing is withheld.
    // As though that line added into nothing, it would leave the debt side unread, so the Q1 2024 10-Q's 1.002B of current debt
    // for 2023-12-31 is stored beside the 10-K's 1.006B of short-term borrowings. The FY2024 10-K states it on no face line.
    const hydrateGehc = async (n: number, indexes: Readonly<Record<string, unknown>>) => {
      const issuerId = await issuer(n, "1932393");
      await hydrateSecIssuerLatestYears(pool, { issuerId, reads: new Map([["revenue", 2]]), fetcher: ibmFetcher([], indexes, GEHC_FACTS), sourceId: FALLBACK_SOURCE_ID, clock, logger: { warn: () => {} } });
      const read = (await facesOf(issuerId)).find((face) => face.period_end === "2023-12-31" && face.source_id === sourceIdForAccession(GEHC_K24))!;
      return { unread_debt_lines: read.unread_debt_lines, off_face_debt_lines: read.off_face_debt_lines };
    };
    assert.deepEqual(await hydrateGehc(9, GEHC_METALINKS), { unread_debt_lines: [], off_face_debt_lines: [] }, "the equity line is no debt");
    // The read stores its ceiling: 32.454B of liabilities and equity less 7.145B of equity, the 25.144B of liabilities and 165M of
    // redeemable noncontrolling interest (spec 2026-12-22); with nothing unread, no amounts.
    const stored = await pool.query(
      `select r.unread_debt_amounts, r.liabilities_ceiling from balance_sheet_face_reads r join issuers i on i.issuer_id = r.issuer_id
        where i.cik = '1932393' and r.period_end = '2023-12-31' and r.source_id = $1 order by r.observed_at desc limit 1`, [sourceIdForAccession(GEHC_K24)]);
    assert.deepEqual(stored.rows[0], { unread_debt_amounts: [], liabilities_ceiling: { value: "25309000000", subtracted: ["StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"] } });
    const k23 = structuredClone(GEHC_METALINKS["0001932393-24-000013"]) as { instance: Record<string, { tag: Record<string, Record<string, unknown>> }> };
    delete Object.values(k23.instance)[0]!.tag.gehc_NetParentInvestment!.calculation;
    const unplaced = { ...GEHC_METALINKS, "0001932393-24-000013": k23 };
    assert.deepEqual(await hydrateGehc(5, unplaced), { unread_debt_lines: [], off_face_debt_lines: ["LongTermDebtCurrent"] },
      "the recovered line is named, so 10.444B is withheld");
    // As though the FY2024 10-K presented current debt on its balance sheet: the recovered line reads it.
    const index = GEHC_METALINKS[GEHC_K24] as { instance: Record<string, { tag: Record<string, unknown>; report: Record<string, { role: string }> }> };
    const [[name, instance]] = Object.entries(index.instance);
    const role = Object.values(instance.report)[0]!.role;
    const presented = { instance: { [name]: { ...instance, tag: { ...instance.tag, "us-gaap_LongTermDebtCurrent": {
      xbrltype: "monetaryItemType", nsuri: "http://fasb.org/us-gaap/2024", localname: "LongTermDebtCurrent", crdr: "credit", presentation: [role],
    } } } } };
    assert.deepEqual(await hydrateGehc(6, { ...unplaced, [GEHC_K24]: presented }), { unread_debt_lines: [], off_face_debt_lines: [] });
  });
});
