import assert from "node:assert/strict";
import test from "node:test";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, expectRejected, startServer } from "./financial-migration-helpers.ts";

const ISSUER = "0f000000-0000-4000-8000-000000000091";
const SOURCE = "0f000000-0000-4000-8000-000000000092";
const HASH = "a".repeat(64);
const absence = (hash = HASH) =>
  `insert into balance_line_absences (issuer_id, metric_id, period_end, source_id, statement_role, evidence_ref, evidence_hash, reported_at, observed_at)
   select '${ISSUER}', metric_id, '2026-06-30', '${SOURCE}', 'http://www.microsoft.com/role/BALANCESHEETS',
          'https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/MetaLinks.json', '${hash}', '2026-07-29T00:00:00Z', '2026-12-07T00:00:00Z'
     from metrics where metric_key = 'commercial_paper'`;

test("0091 balance line absences", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "balance-line-absences-0091");
  const db = await createDatabase(t, server, "balance_line_absences_0091");
  await applyCanonicalSchema(db);
  const canonical = await catalogSnapshot(db);
  await db.query(`
    insert into metrics (metric_key, display_name, unit_class, aggregation, interpretation, canonical_source_class)
      values ('commercial_paper', 'Commercial paper', 'currency', 'point', 'balance', 'filing');
    insert into issuers (issuer_id, legal_name, cik) values ('${ISSUER}', 'MICROSOFT CORP', '789019');
    insert into sources (source_id, provider, kind, trust_tier, license_class, retrieved_at)
      values ('${SOURCE}', 'sec_edgar', 'filing', 'primary', 'public', now());
  `);

  await t.test("a proof is append-only and names the evidence it read", async () => {
    await db.query(absence());
    await expectRejected(db, `update balance_line_absences set observed_at = now()`, /append-only/);
    await expectRejected(db, absence("not-a-hash"), /balance_line_absences_evidence_hash_check/);
  });

  await t.test("down drops the proofs and up rebuilds exactly what the canonical schema defines", async () => {
    await applyMigration(db, "0091", "down");
    assert.equal((await db.query(`select to_regclass('balance_line_absences')::text as t`)).rows[0].t, null);
    await applyMigration(db, "0091", "up");
    await applyMigration(db, "0091", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });
});
