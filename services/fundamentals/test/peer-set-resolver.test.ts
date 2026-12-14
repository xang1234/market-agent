import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { bootstrapDatabase, connectedClient, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import {
  DEFAULT_PEER_LIMIT,
  createSqlPeerSetResolver,
} from "../src/peer-set-resolver.ts";
import type { FundamentalsQueryExecutor } from "../src/sec-facts-repository.ts";

const PRIMARY = "22222222-2222-4222-a222-222222222222";
const PEER_A = "33333333-3333-4333-a333-333333333333";
const PEER_B = "44444444-4444-4444-a444-444444444444";

function mockDb(rows: ReadonlyArray<{ issuer_id: string }>) {
  const calls: Array<{ text: string; values: unknown[] }> = [];
  const db: FundamentalsQueryExecutor = {
    // A concrete mock can't satisfy the generic query<R> return precisely; use
    // the codebase's mock-executor convention (Promise<any>) rather than an
    // `as never[]` cast on the rows.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async query(text: string, values?: unknown[]): Promise<any> {
      calls.push({ text, values: values ?? [] });
      return { rows };
    },
  };
  return { db, calls };
}

test("resolvePeers maps rows to issuer refs and defaults to the top-5 limit", async () => {
  const { db, calls } = mockDb([{ issuer_id: PEER_A }, { issuer_id: PEER_B }]);
  const peers = await createSqlPeerSetResolver(db).resolvePeers(PRIMARY);

  assert.deepEqual(peers, [
    { kind: "issuer", id: PEER_A },
    { kind: "issuer", id: PEER_B },
  ]);
  assert.deepEqual(calls[0].values, [PRIMARY, DEFAULT_PEER_LIMIT]);
});

test("resolvePeers passes a custom limit through", async () => {
  const { db, calls } = mockDb([]);
  await createSqlPeerSetResolver(db).resolvePeers(PRIMARY, { limit: 3 });
  assert.deepEqual(calls[0].values, [PRIMARY, 3]);
});

test("resolvePeers passes the as-of cutoff through", async () => {
  const { db, calls } = mockDb([]);
  await createSqlPeerSetResolver(db).resolvePeers(PRIMARY, { asOf: "2026-09-01T00:00:00.000Z" });
  assert.deepEqual(calls[0].values, [PRIMARY, DEFAULT_PEER_LIMIT, "2026-09-01T00:00:00.000Z"]);
});

test("resolvePeers returns an empty set when no peers match", async () => {
  const { db } = mockDb([]);
  const peers = await createSqlPeerSetResolver(db).resolvePeers(PRIMARY);
  assert.deepEqual(peers, []);
});

test("resolvePeers rejects an invalid issuer id and a non-positive limit", async () => {
  const { db } = mockDb([]);
  const resolver = createSqlPeerSetResolver(db);
  await assert.rejects(() => resolver.resolvePeers("not-a-uuid"), /issuer_id/);
  await assert.rejects(() => resolver.resolvePeers(PRIMARY, { limit: 0 }), /limit/);
  await assert.rejects(() => resolver.resolvePeers(PRIMARY, { asOf: "2026-09-01" }), /as_of/);
});

test("resolvePeers for an issuer merged away returns the peers of the issuer it merged into (#705)", async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker not available");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "peer-set-merged");
  const db = await connectedClient(t, databaseUrl);
  const merged = "4f000000-0000-4000-8000-000000000705";
  await db.query(
    `insert into issuers (issuer_id, legal_name, industry) values ($1, 'Primary', 'Semiconductors'), ($2, 'Peer A', 'Semiconductors')`,
    [PRIMARY, PEER_A],
  );
  await db.query(`insert into issuer_merges (dropped_issuer_id, kept_issuer_id) values ($1, $2)`, [merged, PRIMARY]);

  assert.deepEqual(await createSqlPeerSetResolver(db).resolvePeers(merged), [{ kind: "issuer", id: PEER_A }]);
});

test("resolvePeers ranks peers by their latest annual revenue known at the cutoff (#663)", async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker not available");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "peer-set-revenue");
  const db = await connectedClient(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  const [peerC, peerD, peerE, other, merged, user] = [
    "55555555-5555-4555-a555-555555555555", "66666666-6666-4666-a666-666666666666", "77777777-7777-4777-a777-777777777777",
    "88888888-8888-4888-a888-888888888888", "4f000000-0000-4000-8000-000000000663", "99999999-9999-4999-a999-999999999999",
  ];
  await db.query(
    `insert into issuers (issuer_id, legal_name, industry)
     values ($1, 'Primary', 'Semiconductors'), ($2, 'Peer A', 'Semiconductors'), ($3, 'Peer B', 'Semiconductors'),
            ($4, 'Peer C', 'Semiconductors'), ($5, 'Peer D', 'Semiconductors'), ($6, 'Peer E', 'Semiconductors'), ($7, 'Other', 'Software')`,
    [PRIMARY, PEER_A, PEER_B, peerC, peerD, peerE, other],
  );
  await db.query(`insert into issuer_merges (dropped_issuer_id, kept_issuer_id) values ($1, $2)`, [merged, peerD]);
  await db.query(`insert into users (user_id, email) values ($1, 'peer@example.test')`, [user]);
  const source = async (userId: string | null) => (await db.query<{ id: string }>(
    `insert into sources (provider, kind, trust_tier, license_class, retrieved_at, user_id)
     values ('sec_edgar', 'filing', 'primary', 'public', '2026-01-01T00:00:00Z', $1) returning source_id::text as id`,
    [userId],
  )).rows[0]!.id;
  const [filing, laterFiling, privateFiling] = [await source(null), await source(null), await source(user)];
  const revenue = async (issuer: string, input: { fy: number; value: string; scale?: string; known: string; reportedAt?: string; kind?: string; currency?: string; sourceId?: string }) => db.query(
    `insert into facts (subject_kind, subject_id, metric_id, period_kind, period_end, fiscal_year, fiscal_period, value_num, unit, currency, scale,
                        as_of, reported_at, observed_at, source_id, method, verification_status, freshness_class, coverage_level, confidence)
     select 'issuer', $1::uuid, m.metric_id, $2, make_date($3::int, 12, 31), $3::int, case when $2 = 'fiscal_y' then 'FY' else 'Q4' end,
            $4::numeric, 'currency', $5, $6::numeric, $7::timestamptz, $8::timestamptz, $7::timestamptz, $9::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
       from metrics m where m.metric_key = 'revenue'`,
    [issuer, input.kind ?? "fiscal_y", input.fy, input.value, input.currency ?? "USD", input.scale ?? "1", input.known, input.reportedAt ?? input.known, input.sourceId ?? filing],
  );
  const known = "2026-03-01T00:00:00Z";
  const cutoff = "2026-09-01T00:00:00.000Z";
  await revenue(PEER_A, { fy: 2025, value: "50", scale: "1000000000", known });
  await revenue(PEER_B, { fy: 2025, value: "40000000000", known });
  await revenue(PEER_B, { fy: 2026, value: "90000000000", known: "2026-10-01T00:00:00Z" });
  await revenue(peerC, { fy: 2025, value: "50000000000", known });
  await revenue(peerC, { fy: 2026, value: "100000000000", known, kind: "fiscal_q" });
  await revenue(peerC, { fy: 2026, value: "999000000000", known, sourceId: privateFiling });
  await revenue(peerE, { fy: 2026, value: "7000000000000", known, currency: "JPY" });
  await revenue(merged, { fy: 2025, value: "60000000000", known });
  await revenue(other, { fy: 2025, value: "500000000000", known });

  const resolver = createSqlPeerSetResolver(db);
  const ids = async (asOf?: string) => (await resolver.resolvePeers(PRIMARY, asOf === undefined ? {} : { asOf })).map((peer) => peer.id);
  assert.deepEqual(await ids(cutoff), [peerD, PEER_A, peerC, PEER_B, peerE],
    "D by its merged-away id's revenue, A and C tied at $50B by id, B's revenue filed after the cutoff unseen, and E with no USD revenue last");
  assert.deepEqual(await ids(), [PEER_B, peerD, PEER_A, peerC, peerE], "without a cutoff, B's latest annual revenue counts");
  assert.deepEqual((await resolver.resolvePeers(PRIMARY, { asOf: cutoff, limit: 2 })).map((peer) => peer.id), [peerD, PEER_A]);

  // Same period-end from a newer filing wins even when an older filing was downloaded later (arrival-order invariance).
  await revenue(PEER_B, { fy: 2025, value: "90000000000", known: "2026-03-20T00:00:00Z", reportedAt: "2026-03-20T00:00:00Z", sourceId: laterFiling });
  assert.deepEqual(await ids(cutoff), [PEER_B, peerD, PEER_A, peerC, peerE]);
  await db.query(
    `update facts set as_of = '2026-03-30T00:00:00Z', observed_at = '2026-03-30T00:00:00Z'
      where subject_id = $1::uuid and fiscal_year = 2025 and source_id = $2::uuid`,
    [PEER_B, filing],
  );
  assert.deepEqual(await ids(cutoff), [PEER_B, peerD, PEER_A, peerC, peerE], "later download timestamp on an older filing does not override a newer reported_at");
});
