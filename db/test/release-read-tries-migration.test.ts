import assert from "node:assert/strict";
import test from "node:test";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, expectRejected, IDS, seedLegacyEvidence, startServer } from "./financial-migration-helpers.ts";

const DOCUMENT = "0f000000-0000-4000-8000-0000000000f7";

test("0095 release read tries", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "release-read-tries-0095");
  const db = await createDatabase(t, server, "release_read_tries_0095");
  await applyCanonicalSchema(db);
  await seedLegacyEvidence(db);
  await db.query(
    `insert into documents (document_id, source_id, kind, content_hash, raw_blob_id) values ($1, $2, 'filing', 'hash-0095', 'sha256:0095')`,
    [DOCUMENT, IDS.publicSource],
  );
  await db.query(
    `insert into claims (document_id, predicate, text_canonical, polarity, modality, reported_by_source_id, confidence, status)
     values ($1, 'material_event.guidance_update', 'Material event reported via 8-K: guidance update (2.02).', 'neutral', 'asserted', $2, 0.9, 'extracted')`,
    [DOCUMENT, IDS.publicSource],
  );
  const tries = async () => (await db.query(`select figures_tries, figures_tried_at from claims where document_id = $1`, [DOCUMENT])).rows;

  await t.test("a claim is untried until a read fails, and a count always has its time", async () => {
    assert.deepEqual(await tries(), [{ figures_tries: 0, figures_tried_at: null }]);
    await expectRejected(db, `update claims set figures_tries = 1 where document_id = '${DOCUMENT}'`, /claims_figures_tries_pair/);
    await expectRejected(db, `update claims set figures_tried_at = now() where document_id = '${DOCUMENT}'`, /claims_figures_tries_pair/);
    await db.query(`update claims set figures_tries = 1, figures_tried_at = now() where document_id = $1`, [DOCUMENT]);
  });

  await t.test("down drops the tries and keeps the claim; up rebuilds what the canonical schema defines, and reruns cleanly", async () => {
    const canonical = await catalogSnapshot(db);
    await applyMigration(db, "0095", "down");
    assert.equal((await db.query(`select 1 from information_schema.columns where table_name = 'claims' and column_name like 'figures_trie%'`)).rows.length, 0);
    assert.equal((await db.query(`select 1 from claims where document_id = $1`, [DOCUMENT])).rows.length, 1);
    await applyMigration(db, "0095", "up");
    await applyMigration(db, "0095", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
    assert.deepEqual(await tries(), [{ figures_tries: 0, figures_tried_at: null }]);
  });
});
