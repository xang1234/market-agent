import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "pg";
import { dockerAvailable } from "./docker-pg.ts";
import { applyCanonicalSchema, applyMigration, catalogSnapshot, createDatabase, startServer } from "./financial-migration-helpers.ts";

const RETIRED = [
  "calls", "scenario_price_comparisons", "snapshot_financial_runs", "analyze_run_financial_sections", "financial_run_events",
  "financial_run_inputs", "financial_run_units", "financial_results", "financial_runs", "financial_plans", "financial_definition_versions",
  "screener_certified_valuations", "screener_valuation_runs", "screener_screens", "artifact_ingestion_ledger", "portfolio_holdings",
  "portfolios", "agent_thesis_assessments", "agent_thesis_versions", "agent_run_logs", "alerts_fired", "findings", "agents",
  "grid_cells", "grid_rows", "grid_runs", "research_grids", "analyze_template_runs", "analyze_templates", "claim_cluster_members",
  "claim_clusters",
];
const USER = "0f000000-0000-4000-8000-000000000090";
const AGENT = "0f000000-0000-4000-8000-0000000000a9";
const SCREENER_USER = "00000000-0000-4000-8000-0000000005ee";

const present = async (db: Client) =>
  (await db.query<{ name: string }>(`select name from unnest($1::text[]) as name where to_regclass(name) is not null`, [RETIRED])).rows.map((row) => row.name);
const activities = async (db: Client) =>
  (await db.query<{ agent_id: string }>(`select agent_id::text as agent_id from run_activities`)).rows;

test("0090 retires the parked tables", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for migration coverage");
    return;
  }
  const server = await startServer(t, "retire-parked-0090");
  const db = await createDatabase(t, server, "retire_parked_0090");
  await applyCanonicalSchema(db);
  const canonical = await catalogSnapshot(db);
  assert.deepEqual(await present(db), []);
  await db.query(`insert into users (user_id, email) values ($1, 'owner@example.test')`, [USER]);

  await t.test("up drops every retired table and keeps an activity naming a dropped agent", async () => {
    await applyMigration(db, "0090", "down");
    assert.deepEqual((await present(db)).sort(), [...RETIRED].sort());
    assert.equal((await db.query(`select 1 from users where user_id = $1`, [SCREENER_USER])).rowCount, 1);
    await db.query(`insert into agents (agent_id, user_id, name, thesis, universe, cadence) values ($1, $2, 'Monitor', 'Thesis', '[]', 'daily')`, [AGENT, USER]);
    await db.query(`insert into run_activities (user_id, agent_id, stage, subject_refs, summary) values ($1, $2, 'found', '[]', 'Read the 10-Q.')`, [USER, AGENT]);

    await applyMigration(db, "0090", "up");
    await applyMigration(db, "0090", "up");
    assert.deepEqual(await present(db), []);
    assert.deepEqual(await activities(db), [{ agent_id: AGENT }]);
    assert.equal((await db.query(`select 1 from users where user_id = $1`, [SCREENER_USER])).rowCount, 0);
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });

  await t.test("down recreates the tables while a kept activity names an agent that is gone", async () => {
    await applyMigration(db, "0090", "down");
    assert.deepEqual((await present(db)).sort(), [...RETIRED].sort());
    assert.deepEqual(await activities(db), [{ agent_id: AGENT }]);
    await applyMigration(db, "0090", "up");
    assert.deepEqual(await catalogSnapshot(db), canonical);
  });
});
