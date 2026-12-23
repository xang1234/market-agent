import assert from "node:assert/strict";
import test from "node:test";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, expectRejected, startServer } from "./financial-migration-helpers.ts";

const ISSUER = "0f000000-0000-4000-8000-000000000093";
const SOURCE = "0f000000-0000-4000-8000-000000000094";
const INDEX = "'https://www.sec.gov/Archives/edgar/data/1341439/000095017025087926/MetaLinks.json'";
const read = (columns: Readonly<{ hash?: string; role?: string; lines?: string; failure?: string; observed?: string }>) =>
  `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, failure, reported_at, observed_at)
   values ('${ISSUER}', '2025-05-31', '${SOURCE}', ${INDEX}, ${columns.hash ?? "null"}, ${columns.role ?? "null"}, ${columns.lines ?? "null"}, ${columns.failure ?? "null"},
           '2025-06-20T00:00:00Z', '${columns.observed ?? "2026-12-09T00:00:00Z"}')`;
const HASH = `'${"a".repeat(64)}'`;
const ROLE = "'http://www.oracle.com/role/ConsolidatedBalanceSheets'";

test("0093 balance sheet face reads", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "balance-sheet-face-reads-0093");
  const db = await createDatabase(t, server, "balance_sheet_face_reads_0093");
  await applyCanonicalSchema(db);
  const canonical = await catalogSnapshot(db);
  await db.query(`
    insert into issuers (issuer_id, legal_name, cik) values ('${ISSUER}', 'ORACLE CORP', '1341439');
    insert into sources (source_id, provider, kind, trust_tier, license_class, retrieved_at)
      values ('${SOURCE}', 'sec_edgar', 'filing', 'primary', 'public', now());
  `);

  await t.test("a read names the lines it could not read, or why it read none, and is append-only", async () => {
    await db.query(read({ hash: HASH, role: ROLE, lines: `array['LongTermNotesAndLoans', 'NotesPayableCurrent']` }));
    await db.query(read({ hash: HASH, role: ROLE, lines: `array[]::text[]`, observed: "2026-12-10T00:00:00Z" }));
    await db.query(read({ failure: "'the index fetch failed: HTTP 503'", observed: "2026-12-11T00:00:00Z" }));
    await db.query(read({ hash: HASH, failure: "'the index presents no single balance sheet'", observed: "2026-12-12T00:00:00Z" }));
    await expectRejected(db, `update balance_sheet_face_reads set observed_at = now()`, /append-only/);
    await expectRejected(db, read({ hash: "'not-a-hash'", role: ROLE, lines: "array[]::text[]", observed: "2026-12-13T00:00:00Z" }), /balance_sheet_face_reads_evidence_hash_check/);
    // A read with no failure has its index's hash, its statement and its lines; a failure has neither statement nor lines.
    for (const columns of [{ role: ROLE, lines: "array[]::text[]" }, { hash: HASH, lines: "array[]::text[]" }, { hash: HASH, role: ROLE }, { hash: HASH, role: ROLE, lines: "array[]::text[]", failure: "'x'" }, {}]) {
      await expectRejected(db, read({ ...columns, observed: "2026-12-14T00:00:00Z" }), /balance_sheet_face_reads_check/);
    }
  });

  await t.test("down drops the reads and up rebuilds exactly what the canonical schema defines", async () => {
    await applyMigration(db, "0093", "down");
    assert.equal((await db.query(`select to_regclass('balance_sheet_face_reads')::text as t`)).rows[0].t, null);
    await applyMigration(db, "0093", "up");
    await applyMigration(db, "0093", "up");
    await applyMigration(db, "0094", "up");
    await applyMigration(db, "0096", "up");
    await applyMigration(db, "0097", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });
});
