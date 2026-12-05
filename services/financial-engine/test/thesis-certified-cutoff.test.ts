import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Client } from "pg";
import { connectedPool, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { assess, revenueCondition, saveVersion } from "../../agents/test/financial-thesis-fixtures.ts";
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

test("a saved thesis condition", { skip: !dockerAvailable(), timeout: 300_000 }, async (t) => {
  const db = await engineDatabase(t, "thesis-certified-cutoff");
  const pool = await connectedPool(t, databaseUrl(db), { max: 8 });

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
});
