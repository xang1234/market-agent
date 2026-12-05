import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Client } from "pg";
import { connectedPool, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { assess, revenueCondition, saveVersion } from "../../agents/test/financial-thesis-fixtures.ts";
import { chatHarness, completed, revenueModel } from "../../chat/test/financial-fixtures.ts";
import { databaseUrl, engineDatabase, IDS } from "./db-fixtures.ts";

const CUTOFF = "2024-03-01T00:00:00.000Z";

type Certified = Readonly<{
  cutoff: string;
  basis: string;
  unit_state: string;
  coverage: string;
  disposition: string;
  payload: Record<string, unknown>;
  /** The bound facts behind the output, with the period each was bound for. */
  inputs: ReadonlyArray<Readonly<{ fact_id: string; period: unknown }>>;
}>;

/** One committed output as the certificate covers it, read from the ledger rather than any surface's copy. */
async function certified(db: Client, runId: string, outputId: string): Promise<Certified> {
  const row = (await db.query(
    `select to_char(r.knowledge_cutoff at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as cutoff, p.plan->'policies'->>'reporting_basis' as basis,
            u.state as unit_state, u.coverage_state as coverage, res.disposition, res.payload, res.node_id, res.dependencies
       from financial_runs r
       join financial_plans p on p.plan_id = r.plan_id and p.user_id = r.user_id
       join financial_results res on res.run_id = r.run_id and res.output_id = $2
       join financial_run_units u on u.run_id = r.run_id and u.unit_id = res.unit_id
      where r.run_id = $1`,
    [runId, outputId],
  )).rows[0];
  assert.ok(row, `run ${runId} has no committed output ${outputId}`);
  const slots = [row.node_id, ...(row.dependencies as string[])];
  const inputs = (await db.query(
    `select fact_id::text, bound_payload->'period' as period from financial_run_inputs
      where run_id = $1 and binding_status = 'bound' and input_slot = any($2::text[]) order by fact_id`,
    [runId, slots],
  )).rows;
  return { cutoff: row.cutoff, basis: row.basis, unit_state: row.unit_state, coverage: row.coverage, disposition: row.disposition, payload: row.payload, inputs };
}

async function runFor(db: Client, parentId: string): Promise<string> {
  const rows = (await db.query(`select run_id::text from financial_runs where parent_id = $1`, [parentId])).rows;
  assert.equal(rows.length, 1, `one financial run for parent ${parentId}`);
  return rows[0].run_id;
}

test("cross-surface parity", { skip: !dockerAvailable(), timeout: 300_000 }, async (t) => {
  const db = await engineDatabase(t, "cross-surface-parity");
  const pool = await connectedPool(t, databaseUrl(db), { max: 8 });

  // Chat: a model-planned turn for AAA's FY2023 revenue.
  const threadId = randomUUID();
  await db.query(`insert into chat_threads (thread_id, user_id) values ($1, $2)`, [threadId, IDS.owner]);
  completed((await chatHarness(pool, { model: revenueModel(["AAA"]) }).run({ threadId, userId: IDS.owner, userIntent: "Revenue for AAA" })).events);
  const chat = await certified(db, await runFor(db, threadId), "a_out");

  // Thesis: the saved condition "annual revenue > 1".
  const agentId = randomUUID();
  await db.query(
    `insert into agents (agent_id, user_id, name, thesis, universe, cadence) values ($1, $2, 'Parity monitor', 'Legacy thesis', $3::jsonb, 'daily')`,
    [agentId, IDS.owner, JSON.stringify({ mode: "static", subject_refs: [{ kind: "issuer", id: IDS.issuerA }] })],
  );
  const [condition] = await assess(pool, await saveVersion(pool, agentId, 0, [revenueCondition("gt", "1")]), CUTOFF);
  const thesisRun = condition!.financial!.run_id;

  await t.test("a thesis condition certifies its verdict as restated at its pinned cutoff", async () => {
    const predicate = await certified(db, thesisRun, "predicate");
    assert.deepEqual([predicate.basis, predicate.cutoff, (predicate.payload as { outcome: boolean }).outcome], ["as_restated", CUTOFF, true]);
  });

  await t.test("chat certifies the same restated value and disclosure as a saved rule", async () => {
    const saved = await certified(db, thesisRun, "value");
    assert.deepEqual([chat.payload, chat.inputs, chat.basis], [saved.payload, saved.inputs, saved.basis]);
    assert.deepEqual([chat.basis, chat.coverage, chat.inputs.map((input) => input.fact_id)], ["as_restated", "complete", [IDS.restated]]);
    // Allowed difference: Chat answers at the turn's own time; a saved rule pins its cutoff.
    assert.ok(chat.cutoff > saved.cutoff);
  });
});
