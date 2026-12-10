import assert from "node:assert/strict";
import test from "node:test";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, expectRejected, startServer } from "./financial-migration-helpers.ts";

const ISSUER = "0f000000-0000-4000-8000-000000000890";
const SOURCE = "0f000000-0000-4000-8000-000000000891";
const INDEX = "'https://www.sec.gov/Archives/edgar/data/1707925/000162828026011430/MetaLinks.json'";
const HASH = `'${"a".repeat(64)}'`;
const ROLE = "'http://www.linde.com/role/CONSOLIDATEDBALANCESHEETS'";
const read = (observed: string, columns: string, values: string) =>
  `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, reported_at, observed_at, ${columns})
   values ('${ISSUER}', '2025-12-31', '${SOURCE}', ${INDEX}, '2026-02-27T00:00:00Z', '${observed}', ${values})`;

test("0094 off-face debt lines", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "balance-sheet-off-face-0094");
  const db = await createDatabase(t, server, "balance_sheet_off_face_0094");
  await applyCanonicalSchema(db);
  const canonical = await catalogSnapshot(db);
  await db.query(`
    insert into issuers (issuer_id, legal_name, cik) values ('${ISSUER}', 'LINDE PLC', '1707925');
    insert into sources (source_id, provider, kind, trust_tier, license_class, retrieved_at)
      values ('${SOURCE}', 'sec_edgar', 'filing', 'primary', 'public', now());
  `);

  await t.test("a read names the debt lines its 10-K states on no line of the balance sheet; a failure names none", async () => {
    const lines = "evidence_hash, statement_role, unread_debt_lines, off_face_debt_lines";
    await db.query(read("2026-12-10T00:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], array['CommercialPaper']`));
    await db.query(read("2026-12-10T01:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], array[]::text[]`));
    // A read stored before 0094 never looked.
    await db.query(read("2026-12-10T02:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], null`));
    await db.query(read("2026-12-10T03:00:00Z", "failure, off_face_debt_lines", `'its index could not be fetched (sec_edgar: HTTP 503)', null`));
    await expectRejected(db, read("2026-12-10T04:00:00Z", "failure, off_face_debt_lines", `'its index could not be fetched (sec_edgar: HTTP 503)', array[]::text[]`),
      /balance_sheet_face_reads_off_face_check/);
    await expectRejected(db, `update balance_sheet_face_reads set off_face_debt_lines = null`, /append-only/);
  });

  await t.test("down drops the column and up rebuilds exactly what the canonical schema defines", async () => {
    await applyMigration(db, "0094", "down");
    assert.equal((await db.query(`select count(*)::int as n from information_schema.columns where table_name = 'balance_sheet_face_reads' and column_name = 'off_face_debt_lines'`)).rows[0].n, 0);
    await applyMigration(db, "0094", "up");
    await applyMigration(db, "0094", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });
});
