import assert from "node:assert/strict";
import test from "node:test";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, expectRejected, startServer } from "./financial-migration-helpers.ts";

const ISSUER = "0f000000-0000-4000-8000-000000000097";
const SOURCE = "0f000000-0000-4000-8000-000000000098";
const INDEX = "'https://www.sec.gov/Archives/edgar/data/1018724/000101872426000004/MetaLinks.json'";
const HASH = `'${"a".repeat(64)}'`;
const ROLE = "'http://www.amazon.com/role/CONSOLIDATEDBALANCESHEETS'";
const read = (observed: string, columns: string, values: string) =>
  `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, reported_at, observed_at, ${columns})
   values ('${ISSUER}', '2025-12-31', '${SOURCE}', ${INDEX}, '2026-02-25T00:00:00Z', '${observed}', ${values})`;

test("0097 unread debt amounts and liabilities ceiling", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "balance-sheet-debt-bound-0097");
  const db = await createDatabase(t, server, "balance_sheet_debt_bound_0097");
  await applyCanonicalSchema(db);
  const canonical = await catalogSnapshot(db);
  await db.query(`
    insert into issuers (issuer_id, legal_name, cik) values ('${ISSUER}', 'AMAZON COM INC', '1018724');
    insert into sources (source_id, provider, kind, trust_tier, license_class, retrieved_at)
      values ('${SOURCE}', 'sec_edgar', 'filing', 'primary', 'public', now());
  `);

  await t.test("a read states unread amounts and a ceiling; a failure states neither", async () => {
    const lines = "evidence_hash, statement_role, unread_debt_lines, unread_debt_amounts, liabilities_ceiling";
    await db.query(read("2026-12-23T00:00:00Z", lines, `${HASH}, ${ROLE}, array['OtherLiabilitiesNoncurrent'], '[{"concept": "OtherLiabilitiesNoncurrent", "value": "42"}]', '{"value": "1200", "subtracted": ["StockholdersEquity"]}'`));
    // A read stored before 0097 never looked.
    await db.query(read("2026-12-23T01:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], null, null`));
    await db.query(read("2026-12-23T02:00:00Z", "failure, unread_debt_amounts, liabilities_ceiling", `'its index could not be fetched (sec_edgar: HTTP 503)', null, null`));
    // Well-formed values, so only `failure is null` rejects them.
    for (const [column, value] of [["unread_debt_amounts", "[]"], ["liabilities_ceiling", '{"value": "1", "subtracted": ["StockholdersEquity"]}']] as const) {
      await expectRejected(db, read("2026-12-23T03:00:00Z", `failure, ${column}`, `'its index could not be fetched (sec_edgar: HTTP 503)', '${value}'`), /balance_sheet_face_reads_debt_bound_check/);
    }
    // A missing key reads as null, which a check passes unless it is ruled out.
    for (const [amounts, ceiling] of [["{}", "null"], ["null", "[]"], ["null", '"1200"'], ["null", '{"value": "1"}'], ["null", '{"subtracted": ["StockholdersEquity"]}']]) {
      await expectRejected(db, read("2026-12-23T04:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], ${amounts === "null" ? "null" : `'${amounts}'`}, ${ceiling === "null" ? "null" : `'${ceiling}'`}`),
        /balance_sheet_face_reads_debt_bound_check/);
    }
    await expectRejected(db, `update balance_sheet_face_reads set liabilities_ceiling = null`, /append-only/);
  });

  await t.test("down drops the columns and up rebuilds exactly what the canonical schema defines", async () => {
    await applyMigration(db, "0097", "down");
    assert.equal((await db.query(`select count(*)::int as n from information_schema.columns where table_name = 'balance_sheet_face_reads' and column_name in ('unread_debt_amounts', 'liabilities_ceiling')`)).rows[0].n, 0);
    await applyMigration(db, "0097", "up");
    await applyMigration(db, "0097", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });
});
