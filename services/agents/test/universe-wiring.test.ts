import test from "node:test";
import assert from "node:assert/strict";
import type { QueryResult } from "pg";

import type { QueryExecutor } from "../src/agent-repo.ts";
import { resolvePortfolio } from "../src/universe-wiring.ts";
import { UniverseValidationError } from "../src/universe.ts";

const USER_ID = "11111111-1111-4111-a111-111111111111";

function fakeDb(responder: (text: string) => unknown[]): QueryExecutor {
  return {
    async query<R extends Record<string, unknown>>(text: string) {
      const rows = responder(text) as R[];
      return { rows, rowCount: rows.length, command: "", oid: 0, fields: [] } satisfies QueryResult<R>;
    },
  };
}

const HOLDING = {
  portfolio_holding_id: "h1",
  portfolio_id: "p1",
  subject_kind: "instrument",
  subject_id: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",
  quantity: 1,
  cost_basis: null,
  opened_at: null,
  closed_at: null,
  created_at: "x",
  updated_at: "x",
};
const PORTFOLIO = {
  portfolio_id: "p1",
  user_id: USER_ID,
  name: "p",
  base_currency: "USD",
  created_at: "x",
  updated_at: "x",
};

test("resolvePortfolio maps holdings to subject refs when the user owns the portfolio", async () => {
  const db = fakeDb((text) =>
    text.includes("portfolio_holdings")
      ? [HOLDING]
      : text.includes("from portfolios") // getPortfolio ownership check
        ? [PORTFOLIO]
        : [],
  );
  const refs = await resolvePortfolio(db, USER_ID, "p1");
  assert.equal(refs[0].kind, "instrument");
});

test("resolvePortfolio rejects a portfolio the user does not own", async () => {
  const db = fakeDb((text) => (text.includes("portfolio_holdings") ? [HOLDING] : []));
  await assert.rejects(() => resolvePortfolio(db, USER_ID, "p-other"), UniverseValidationError);
});
