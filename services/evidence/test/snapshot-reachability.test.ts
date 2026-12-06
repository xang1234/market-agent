import assert from "node:assert/strict";
import test from "node:test";

import { snapshotHasCurrentReachability } from "../src/snapshot-reachability.ts";
import { fakePgQuery } from "./fakes.ts";

const SNAPSHOT = "11111111-1111-4111-8111-111111111111";

test("snapshot reachability recognizes a discovery candidate alongside chat messages", async () => {
  const queries: string[] = [];
  const db = {
    query: fakePgQuery(async (text: string) => {
      queries.push(text);
      return { rows: [{ reachable: true }], rowCount: 1 };
    }),
  };
  assert.equal(await snapshotHasCurrentReachability(db, SNAPSHOT), true);
  const query = queries.join("\n");
  for (const table of ["chat_messages", "discovery_candidates"]) {
    assert.match(query, new RegExp(table));
  }
});

test("snapshot reachability returns false only when every product consumer is absent", async () => {
  const db = { query: fakePgQuery(() => ({ rows: [{ reachable: false }], rowCount: 1 })) };
  assert.equal(await snapshotHasCurrentReachability(db, SNAPSHOT), false);
});
