import assert from "node:assert/strict";
import test from "node:test";

import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import {
  addMember,
  DefaultWatchlistDeleteError,
  deleteWatchlist,
  findDefaultManualWatchlistId,
  listDefaultMembers,
  listMembers,
  WatchlistNotFoundError,
} from "../src/queries.ts";

const USER = "a1111111-1111-4111-8111-111111111111";
const STRANGER = "a1111111-1111-4111-8111-111111111112";
const SUBJECTS = ["b2222222-2222-4222-8222-222222222221", "b2222222-2222-4222-8222-222222222222"];

test("the default list's members and a list's delete, each one statement, against Postgres", async (t) => {
  if (!dockerAvailable()) return t.skip("docker unavailable");
  const { databaseUrl } = await bootstrapDatabase(t, "watchlists-queries");
  const db = await connectedClient(t, databaseUrl);
  await db.query(`insert into users (user_id, email) values ($1, 'owner@example.com'), ($2, 'stranger@example.com')`, [USER, STRANGER]);

  const defaultId = await findDefaultManualWatchlistId(db, USER);
  assert.deepEqual(await listDefaultMembers(db, USER), [], "an empty default list lists no members");
  for (const id of SUBJECTS) await addMember(db, defaultId, { kind: "issuer", id });
  assert.deepEqual(await listDefaultMembers(db, USER), await listMembers(db, defaultId));
  assert.equal((await listDefaultMembers(db, USER)).length, 2);
  await assert.rejects(listDefaultMembers(db, "a1111111-1111-4111-8111-111111111119"), WatchlistNotFoundError);

  const { rows: [named] } = await db.query<{ watchlist_id: string }>(
    `insert into watchlists (user_id, name, mode) values ($1, 'Named', 'manual') returning watchlist_id::text`,
    [USER],
  );
  await assert.rejects(deleteWatchlist(db, STRANGER, named!.watchlist_id), WatchlistNotFoundError);
  await assert.rejects(deleteWatchlist(db, USER, defaultId), DefaultWatchlistDeleteError);
  await deleteWatchlist(db, USER, named!.watchlist_id);
  const { rows } = await db.query<{ watchlist_id: string }>(`select watchlist_id::text from watchlists where user_id = $1`, [USER]);
  assert.deepEqual(rows.map((row) => row.watchlist_id), [defaultId], "the named list is gone, the default stays");
});
