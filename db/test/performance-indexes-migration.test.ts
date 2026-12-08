import assert from "node:assert/strict";
import test from "node:test";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, startServer } from "./financial-migration-helpers.ts";

const KEPT = "0f000000-0000-4000-8000-000000000921";
const DROPPED = "0f000000-0000-4000-8000-000000000922";
const OTHER = "0f000000-0000-4000-8000-000000000923";
const UNSEEN = "0f000000-0000-4000-8000-000000000924";

test("0092 performance indexes", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "performance-indexes-0092");
  const db = await createDatabase(t, server, "performance_indexes_0092");
  await applyCanonicalSchema(db);
  const canonical = await catalogSnapshot(db);
  await db.query(`
    insert into issuers (issuer_id, legal_name) values ('${KEPT}', 'Kept'), ('${OTHER}', 'Other');
    insert into issuer_merges (dropped_issuer_id, kept_issuer_id) values ('${DROPPED}', '${KEPT}');
  `);

  await t.test("a family holds exactly the ids current_issuer_id equates", async () => {
    const ids = [KEPT, DROPPED, OTHER, UNSEEN, null];
    for (const target of ids) {
      for (const col of ids) {
        const { rows } = await db.query(
          `select coalesce(current_issuer_id($1::uuid) = current_issuer_id($2::uuid), false) as old,
                  coalesce($1::uuid = any(issuer_family_ids($2::uuid)), false) as new`,
          [col, target],
        );
        assert.equal(rows[0].new, rows[0].old, `col ${col} target ${target}`);
      }
    }
  });

  await t.test("the planner can serve the new predicates from the new indexes", async () => {
    await db.query("begin");
    try {
      await db.query("set local enable_seqscan = off");
      const plan = async (sql: string) =>
        (await db.query<{ "QUERY PLAN": string }>(`explain ${sql}`)).rows.map((row) => row["QUERY PLAN"]).join("\n");
      assert.match(
        await plan(`select 1 from price_observations where listing_id = '${KEPT}' and source_id = '${OTHER}' and known_at is not null order by observed_at desc, known_at desc limit 1`),
        /price_observations_latest_idx/,
      );
      assert.match(await plan(`select 1 from issuer_aliases where starts_with(normalized_name, 'a') or starts_with(normalized_name, 'the a')`), /issuer_aliases_normalized_name_pattern_idx/);
      assert.match(await plan(`select 1 from sources where canonical_url = 'https://x'`), /sources_canonical_url_idx/);
      assert.match(await plan(`select 1 from documents where raw_blob_id = 'b'`), /documents_raw_blob_id_idx/);
      assert.match(await plan(`select 1 from claims where reported_by_source_id = '${OTHER}' and superseded_at is null`), /claims_reported_by_source_idx/);
      assert.match(await plan(`select 1 from events where source_ids @> '["${OTHER}"]'::jsonb`), /events_source_ids_gin_idx/);
      assert.match(await plan(`select 1 from instruments where upper(cusip) = '037833100'`), /instruments_upper_cusip_idx/);
    } finally {
      await db.query("rollback");
    }
  });

  await t.test("down drops everything and up rebuilds exactly what the canonical schema defines", async () => {
    await applyMigration(db, "0092", "down");
    const { rows } = await db.query(
      `select to_regprocedure('issuer_family_ids(uuid)')::text as fn, to_regclass('price_observations_latest_idx')::text as idx`,
    );
    assert.deepEqual(rows, [{ fn: null, idx: null }]);
    await applyMigration(db, "0092", "up");
    await applyMigration(db, "0092", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });
});
