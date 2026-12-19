import assert from "node:assert/strict";
import test from "node:test";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, expectRejected, startServer } from "./financial-migration-helpers.ts";

const ISSUER = "0f000000-0000-4000-8000-000000000949";
const SOURCE = "0f000000-0000-4000-8000-00000000094a";
const INDEX = "'https://www.sec.gov/Archives/edgar/data/104169/000010416926000055/MetaLinks.json'";
const HASH = `'${"a".repeat(64)}'`;
const ROLE = "'http://www.walmartstores.com/role/ConsolidatedBalanceSheets'";
const read = (observed: string, columns: string, values: string) =>
  `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, reported_at, observed_at, ${columns})
   values ('${ISSUER}', '2025-12-31', '${SOURCE}', ${INDEX}, '2026-02-25T00:00:00Z', '${observed}', ${values})`;

test("0096 finance lease lines", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "balance-sheet-finance-lease-0096");
  const db = await createDatabase(t, server, "balance_sheet_finance_lease_0096");
  await applyCanonicalSchema(db);
  const canonical = await catalogSnapshot(db);
  await db.query(`
    insert into issuers (issuer_id, legal_name, cik) values ('${ISSUER}', 'WALMART INC', '104169');
    insert into sources (source_id, provider, kind, trust_tier, license_class, retrieved_at)
      values ('${SOURCE}', 'sec_edgar', 'filing', 'primary', 'public', now());
  `);

  await t.test("a read names the line that holds each finance lease; a failure names none", async () => {
    const lines = "evidence_hash, statement_role, unread_debt_lines, finance_lease_lines";
    await db.query(read("2026-12-19T00:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], '{"finance_lease_current": "FinanceLeaseLiabilityCurrent", "finance_lease": null}'`));
    await db.query(read("2026-12-19T01:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], '{}'`));
    // A read stored before 0096 never looked.
    await db.query(read("2026-12-19T02:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], null`));
    await db.query(read("2026-12-19T03:00:00Z", "failure, finance_lease_lines", `'its index could not be fetched (sec_edgar: HTTP 503)', null`));
    await expectRejected(db, read("2026-12-19T04:00:00Z", "failure, finance_lease_lines", `'its index could not be fetched (sec_edgar: HTTP 503)', '{}'`),
      /balance_sheet_face_reads_finance_lease_check/);
    for (const value of ["[]", "null", '"FinanceLeaseLiabilityCurrent"']) {
      await expectRejected(db, read("2026-12-19T05:00:00Z", lines, `${HASH}, ${ROLE}, array[]::text[], '${value}'`), /balance_sheet_face_reads_finance_lease_check/);
    }
    await expectRejected(db, `update balance_sheet_face_reads set finance_lease_lines = null`, /append-only/);
  });

  await t.test("down drops the column and up rebuilds exactly what the canonical schema defines", async () => {
    await applyMigration(db, "0096", "down");
    assert.equal((await db.query(`select count(*)::int as n from information_schema.columns where table_name = 'balance_sheet_face_reads' and column_name = 'finance_lease_lines'`)).rows[0].n, 0);
    await applyMigration(db, "0096", "up");
    await applyMigration(db, "0096", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });
});
