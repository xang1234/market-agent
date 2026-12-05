import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import test, { type TestContext } from "node:test";
import {
  createDevApiServer,
  createFixtureDevApiAdapters,
  createServiceDevApiAdapters,
} from "../src/http.ts";
import { EvidenceInspectionError } from "../../evidence/src/inspector.ts";
import type { AgentLoopStages } from "../../agents/src/agent-loop.ts";
import type { FindingRow } from "../../agents/src/finding-generator.ts";
import type { JsonValue } from "../../shared/src/json.ts";
import { signTrustedUserId } from "../../shared/src/request-auth.ts";
import { fakePgQuery } from "./fakes.ts";

async function startServer(
  t: TestContext,
  env: Record<string, string | undefined> = {},
  options: Parameters<typeof createDevApiServer>[1] = { adapters: createFixtureDevApiAdapters() },
): Promise<string> {
  const server = createDevApiServer(env, options);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

test("health endpoint reports ok plus parsed flags", async (t) => {
  const base = await startServer(t, { MA_FLAG_SHOW_DEV_BANNER: "true" });

  const response = await fetch(`${base}/healthz`);
  const body = await response.json() as Record<string, unknown>;

  assert.equal(response.status, 200);
  assert.equal(body.status, "ok");
  assert.deepEqual(body.flags, {
    llmSettingsEnabled: false,
    placeholderApiEnabled: true,
    showDevBanner: true,
  });
});

test("placeholder route returns 503 when placeholder API is disabled", async (t) => {
  const base = await startServer(t, { MA_FLAG_PLACEHOLDER_API: "false" });

  const response = await fetch(`${base}/v1/dev/placeholders`);
  const body = await response.json() as Record<string, unknown>;

  assert.equal(response.status, 503);
  assert.equal(body.error, "placeholder api disabled");
});

test("POST /v1/evidence/inspect requires x-user-id", async (t) => {
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async () => {
          throw new Error("should not inspect without auth");
        },
      },
    } as never,
  });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      snapshot_id: "11111111-1111-4111-8111-111111111111",
      ref: { kind: "source", id: "22222222-2222-4222-8222-222222222222" },
    }),
  });

  assert.equal(response.status, 401);
});

test("POST /v1/evidence/inspect returns adapter inspection", async (t) => {
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async ({ snapshotId, ref }) => ({
          snapshot_id: snapshotId,
          ref,
          kind: ref.kind,
          title: "sec filing",
          subtitle: "https://www.sec.gov/Archives/example",
          badges: ["primary"],
          rows: [{ label: "Provider", value: "sec" }],
          links: [{ label: "Open source", href: "https://www.sec.gov/Archives/example" }],
          related_refs: [],
        }),
      },
    },
  });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-user-id": "00000000-0000-4000-8000-000000000001",
    },
    body: JSON.stringify({
      snapshot_id: "11111111-1111-4111-8111-111111111111",
      ref: { kind: "source", id: "22222222-2222-4222-8222-222222222222" },
    }),
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json() as { title?: string; rows?: Array<{ label: string; value: string }> };
  assert.equal(body.title, "sec filing");
  assert.equal(body.rows?.[0]?.value, "sec");
});

test("POST /v1/evidence/inspect passes every inspectable kind to the adapter, a series included (#317)", async (t) => {
  const seen: string[] = [];
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async ({ snapshotId, ref }) => {
          seen.push(ref.kind);
          return { snapshot_id: snapshotId, ref, kind: ref.kind, title: "t", subtitle: null, badges: [], rows: [], links: [], related_refs: [] };
        },
      },
    },
  });
  const inspect = (kind: string) => fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-id": "00000000-0000-4000-8000-000000000001" },
    body: JSON.stringify({ snapshot_id: "11111111-1111-4111-8111-111111111111", ref: { kind, id: "22222222-2222-4222-8222-222222222222" } }),
  });
  for (const kind of ["source", "document", "claim", "event", "fact", "series"]) {
    assert.equal((await inspect(kind)).status, 200, kind);
  }
  assert.deepEqual(seen, ["source", "document", "claim", "event", "fact", "series"]);
  assert.equal((await inspect("chart")).status, 400);
});

test("POST /v1/evidence/inspect hides missing and authorization reason", async (t) => {
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async () => {
          throw new EvidenceInspectionError(404, "source not found");
        },
      },
    } as never,
  });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-user-id": "00000000-0000-4000-8000-000000000001",
    },
    body: JSON.stringify({
      snapshot_id: "11111111-1111-4111-8111-111111111111",
      ref: { kind: "source", id: "22222222-2222-4222-8222-222222222222" },
    }),
  });

  assert.equal(response.status, 404);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json() as { error?: string };
  assert.equal(body.error, "evidence is not available for this artifact");
  assert.equal(JSON.stringify(body).includes("source not found"), false);
});

test("GET /v1/agents and POST /v1/agents/:id/runs expose agent workflow data", async (t) => {
  const base = await startServer(t);
  const headers = { "x-user-id": "00000000-0000-4000-8000-000000000001" };

  const list = await fetch(`${base}/v1/agents`, { headers });
  const listBody = await list.json() as { agents?: Array<{ agent_id: string }> };
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(listBody.agents));
  assert.ok(listBody.agents.length > 0);

  const run = await fetch(`${base}/v1/agents/${listBody.agents[0].agent_id}/runs`, {
    method: "POST",
    headers,
  });
  const runBody = await run.json() as Record<string, unknown>;
  assert.equal(run.status, 201);
  assert.equal(runBody.agent_id, listBody.agents[0].agent_id);
  assert.equal(runBody.status, "completed");
});

test("POST /v1/agents accepts a watchlist universe", async (t) => {
  const base = await startServer(t);
  const universe = { mode: "watchlist", watchlist_id: "33333333-3333-4333-8333-333333333333" };
  const created = await fetch(`${base}/v1/agents`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-id": "00000000-0000-4000-8000-000000000001" },
    body: JSON.stringify({ name: "Watchlist bot", thesis: "Track guidance", cadence: "hourly", universe }),
  });
  assert.equal(created.status, 201);
  assert.deepEqual((await created.json() as { universe?: unknown }).universe, universe);
});

test("PATCH and DELETE /v1/agents expose update and delete controls", async (t) => {
  const base = await startServer(t);
  const headers = {
    "content-type": "application/json",
    "x-user-id": "00000000-0000-4000-8000-000000000001",
  };
  const issuerId = "11111111-1111-4111-8111-111111111111";
  const themeId = "22222222-2222-4222-8222-222222222222";

  const created = await fetch(`${base}/v1/agents`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "Review bot",
      thesis: "Track guidance",
      cadence: "daily",
      universe: { mode: "static", subject_refs: [{ kind: "issuer", id: issuerId }] },
      alert_rules: [
        {
          rule_id: "guidance-risk",
          severity_at_least: "high",
          headline_contains: "guidance",
          channels: ["email"],
        },
      ],
    }),
  });
  const agent = await created.json() as {
    agent_id: string;
    universe?: unknown;
    alert_rules?: unknown;
  };
  assert.deepEqual(agent.universe, { mode: "static", subject_refs: [{ kind: "issuer", id: issuerId }] });
  assert.deepEqual(agent.alert_rules, [
    {
      rule_id: "guidance-risk",
      severity_at_least: "high",
      headline_contains: "guidance",
      channels: ["email"],
    },
  ]);

  const patched = await fetch(`${base}/v1/agents/${agent.agent_id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      enabled: false,
      universe: { mode: "static", subject_refs: [{ kind: "theme", id: themeId }] },
      alert_rules: [
        {
          rule_id: "quality-risk",
          severity_at_least: "critical",
          headline_contains: "margin",
          channels: [],
        },
      ],
    }),
  });
  const patchBody = await patched.json() as Record<string, unknown>;
  assert.equal(patched.status, 200);
  assert.equal(patchBody.enabled, false);
  assert.deepEqual(patchBody.universe, { mode: "static", subject_refs: [{ kind: "theme", id: themeId }] });
  assert.deepEqual(patchBody.alert_rules, [
    {
      rule_id: "quality-risk",
      severity_at_least: "critical",
      headline_contains: "margin",
      channels: [],
    },
  ]);

  const malformedUniverse = await fetch(`${base}/v1/agents/${agent.agent_id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      universe: { mode: "static", subject_refs: [{ kind: "listing", id: "AAPL" }] },
    }),
  });
  assert.equal(malformedUniverse.status, 400);

  const deleted = await fetch(`${base}/v1/agents/${agent.agent_id}`, {
    method: "DELETE",
    headers,
  });
  assert.equal(deleted.status, 204);
});

test("agent routes are scoped to the authenticated user", async (t) => {
  const base = await startServer(t);
  const userA = "00000000-0000-4000-8000-000000000001";
  const userB = "00000000-0000-4000-8000-000000000002";
  const headersA = {
    "content-type": "application/json",
    "x-user-id": userA,
  };

  const created = await fetch(`${base}/v1/agents`, {
    method: "POST",
    headers: headersA,
    body: JSON.stringify({ name: "Private monitor", thesis: "Track margins", cadence: "daily" }),
  });
  const agent = await created.json() as { agent_id: string };

  const run = await fetch(`${base}/v1/agents/${agent.agent_id}/runs`, {
    method: "POST",
    headers: { "x-user-id": userA },
  });
  assert.equal(run.status, 201);

  const listB = await fetch(`${base}/v1/agents`, {
    headers: { "x-user-id": userB },
  });
  const listBBody = await listB.json() as { agents?: unknown[]; runs?: unknown[] };
  assert.equal(listB.status, 200);
  assert.deepEqual(listBBody.agents, []);
  assert.deepEqual(listBBody.runs, []);

  const patchB = await fetch(`${base}/v1/agents/${agent.agent_id}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-user-id": userB,
    },
    body: JSON.stringify({ enabled: false }),
  });
  assert.equal(patchB.status, 404);

  const runB = await fetch(`${base}/v1/agents/${agent.agent_id}/runs`, {
    method: "POST",
    headers: { "x-user-id": userB },
  });
  assert.equal(runB.status, 404);

  const deleteB = await fetch(`${base}/v1/agents/${agent.agent_id}`, {
    method: "DELETE",
    headers: { "x-user-id": userB },
  });
  assert.equal(deleteB.status, 404);
});

test("Agents BFF routes use durable adapters instead of server-local state", async (t) => {
  const adapters = createFixtureDevApiAdapters();
  const userId = "00000000-0000-4000-8000-000000000001";
  const headers = {
    "content-type": "application/json",
    "x-user-id": userId,
  };
  const firstBase = await startServer(t, {}, { adapters });

  const created = await fetch(`${firstBase}/v1/agents`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "Durable monitor", thesis: "Track restarts", cadence: "daily" }),
  });
  const agent = await created.json() as { agent_id: string };
  assert.equal(created.status, 201);

  const run = await fetch(`${firstBase}/v1/agents/${agent.agent_id}/runs`, {
    method: "POST",
    headers: { "x-user-id": userId },
  });
  assert.equal(run.status, 201);

  const secondBase = await startServer(t, {}, { adapters });
  const persistedAgents = await fetch(`${secondBase}/v1/agents`, {
    headers: { "x-user-id": userId },
  });
  const persistedAgentsBody = await persistedAgents.json() as {
    agents?: Array<{ agent_id: string; name: string }>;
    runs?: Array<{ agent_id: string; status: string }>;
  };
  assert.equal(persistedAgents.status, 200);
  assert.ok(persistedAgentsBody.agents?.some((persisted) => persisted.agent_id === agent.agent_id));
  assert.ok(persistedAgentsBody.runs?.some((persisted) => persisted.agent_id === agent.agent_id));
});

test("service Agent adapter runs the durable loop and writes activity before completion", async () => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const agentId = "11111111-1111-4111-8111-111111111111";
  const db = fakeAgentLoopDb({ userId, agentId });
  const adapters = createServiceDevApiAdapters({
    db,
    createAgentLoopStages: createActivityAgentLoopStages,
  });

  const run = await adapters.agents.run({ userId, agentId });

  assert.equal(run?.agent_id, agentId);
  assert.equal(run?.status, "completed");
  assert.ok(db.queries.some((query) => query.text.includes("insert into run_activities")));
  assert.ok(db.queries.some((query) => query.text.includes("update agents") && query.text.includes("watermarks")));
  assert.ok(db.queries.some((query) => query.text.includes("update agent_run_logs") && query.text.includes("status = 'completed'")));
  const completeQueryIndex = db.queries.findIndex((query) =>
    query.text.includes("update agent_run_logs") && query.text.includes("status = 'completed'")
  );
  const activityQueryIndex = db.queries.findIndex((query) => query.text.includes("insert into run_activities"));
  assert.ok(activityQueryIndex > -1);
  assert.ok(completeQueryIndex > activityQueryIndex);
});

test("service Agent adapter reloads watermarks after claiming the run", async () => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const agentId = "11111111-1111-4111-8111-111111111111";
  const db = fakeAgentLoopDb({
    userId,
    agentId,
    agentWatermarksByRead: [{ cursor: "stale" }, { cursor: "fresh" }],
  });
  let observedWatermarks: unknown = null;
  const adapters = createServiceDevApiAdapters({
    db,
    createAgentLoopStages({ agent }) {
      assert.deepEqual(agent.watermarks, { cursor: "fresh" });
      return {
        readDeltas: async ({ current_watermarks }) => {
          observedWatermarks = current_watermarks;
          return {};
        },
        extractEvidence: async () => ({}),
        clusterEvidence: async () => ({}),
        analyze: async () => ({}),
        nextWatermarks: async () => ({ cursor: "next" }),
        applySideEffects: async () => ({ findings: 0 }),
      };
    },
  });

  const run = await adapters.agents.run({ userId, agentId });

  assert.equal(run?.status, "completed");
  assert.deepEqual(observedWatermarks, { cursor: "fresh" });
  assert.equal(db.queries.filter((query) => query.text.includes("from agents") && query.text.includes("where agent_id")).length, 4);
});

test("service Agent adapter lets durable loop stages create findings and evaluate alerts", async () => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const agentId = "11111111-1111-4111-8111-111111111111";
  const findingId = "44444444-4444-4444-8444-444444444444";
  const db = fakeAgentLoopDb({
    userId,
    agentId,
    alertRules: [
      {
        rule_id: "margin-risk",
        severity_at_least: "high",
        headline_contains: "margin risk",
        channels: ["email"],
      },
    ],
  });
  const finding: FindingRow = {
    finding_id: findingId,
    agent_id: agentId,
    snapshot_id: "55555555-5555-4555-8555-555555555555",
    subject_refs: [{ kind: "issuer", id: "22222222-2222-4222-8222-222222222222" }],
    claim_cluster_ids: [],
    severity: "critical",
    headline: "Margin risk widened after supplier warning",
    summary_blocks: [],
    created_at: "2026-05-06T00:00:00.000Z",
  };
  const adapters = createServiceDevApiAdapters({
    db,
    createAgentLoopStages() {
      const stages: AgentLoopStages<JsonValue, JsonValue, JsonValue, { findings: FindingRow[] }> = {
        readDeltas: async () => ({ cursor: "old" }),
        extractEvidence: async () => ({ docs: 1 }),
        clusterEvidence: async () => ({ clusters: 1 }),
        analyze: async () => ({ findings: [finding] }),
        nextWatermarks: async () => ({ cursor: "new" }),
        applySideEffects: async ({ tx, analysis }) => {
          await tx.query("insert into findings (finding_id, agent_id, headline) values ($1, $2, $3)", [
            analysis.findings[0].finding_id,
            analysis.findings[0].agent_id,
            analysis.findings[0].headline,
          ]);
          await tx.query("insert into run_activities (agent_id, stage, summary) values ($1, $2, $3)", [
            agentId,
            "found",
            "Created one finding",
          ]);
          return { findings: analysis.findings.length };
        },
        alertFindings: async ({ analysis }) => analysis.findings,
      };
      return stages;
    },
  });

  const run = await adapters.agents.run({ userId, agentId });
  const completed = db.queries.find((query) =>
    query.text.includes("update agent_run_logs") && query.text.includes("status = 'completed'")
  );

  assert.equal(run?.status, "completed");
  assert.deepEqual(JSON.parse(String(completed?.values?.[1])), {
    trigger: "manual",
    status: "completed",
    findings: 1,
    alerts: { evaluated_rules: 1, evaluated_findings: 1, fired: 1 },
    next_watermarks: { cursor: "new" },
  });
  assert.ok(db.queries.some((query) => query.text.includes("insert into findings")));
  assert.ok(db.queries.some((query) => query.text.includes("insert into run_activities")));
  assert.ok(db.queries.some((query) => query.text.includes("insert into alerts_fired")));
});

test("GET /v1/agents/:id/findings and /activity expose the adapter-backed product surfaces", async (t) => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const agentId = "11111111-1111-4111-8111-111111111111";
  const calls: string[] = [];
  const adapters = {
    agents: {
      list: async () => ({ agents: [], runs: [] }),
      create: async () => {
        throw new Error("not used");
      },
      update: async () => null,
      delete: async () => false,
      run: async () => null,
      listFindings: async (input: { userId: string; agentId: string }) => {
        calls.push(`findings:${input.userId}:${input.agentId}`);
        return {
          findings: [
            {
              finding_id: "44444444-4444-4444-8444-444444444444",
              agent_id: input.agentId,
              snapshot_id: "55555555-5555-4555-8555-555555555555",
              headline: "Operating margin quality improved",
              severity: "medium",
              subject_refs: [{ kind: "issuer", id: "22222222-2222-4222-8222-222222222222" }],
              summary_blocks: [],
              created_at: "2026-05-06T00:00:00.000Z",
            },
          ],
        };
      },
      listActivity: async (input: { userId: string; agentId: string }) => {
        calls.push(`activity:${input.userId}:${input.agentId}`);
        return {
          activity: [
            {
              run_activity_id: "33333333-3333-4333-8333-333333333333",
              agent_id: input.agentId,
              stage: "found",
              subject_refs: [{ kind: "issuer", id: "22222222-2222-4222-8222-222222222222" }],
              source_refs: ["66666666-6666-4666-8666-666666666666"],
              summary: "Created 1 source-backed finding.",
              ts: "2026-05-06T00:00:00.000Z",
            },
          ],
        };
      },
    },
  };
  const base = await startServer(t, {}, { adapters: adapters as never });

  const findingsResponse = await fetch(`${base}/v1/agents/${agentId}/findings`, {
    headers: { "x-user-id": userId },
  });
  const findingsBody = await findingsResponse.json() as { findings?: Array<{ headline?: string }> };
  const activityResponse = await fetch(`${base}/v1/agents/${agentId}/activity`, {
    headers: { "x-user-id": userId },
  });
  const activityBody = await activityResponse.json() as { activity?: Array<{ summary?: string }> };

  assert.equal(findingsResponse.status, 200);
  assert.equal(findingsBody.findings?.[0]?.headline, "Operating margin quality improved");
  assert.equal(activityResponse.status, 200);
  assert.equal(activityBody.activity?.[0]?.summary, "Created 1 source-backed finding.");
  assert.deepEqual(calls, [
    `findings:${userId}:${agentId}`,
    `activity:${userId}:${agentId}`,
  ]);
});

test("service Agent adapter lists owned durable findings and activity", async () => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const agentId = "11111111-1111-4111-8111-111111111111";
  const db = fakeAgentDetailsDb({ userId, agentId });
  const adapters = createServiceDevApiAdapters({
    db,
    createAgentLoopStages: createActivityAgentLoopStages,
  });

  const findings = await adapters.agents.listFindings({ userId, agentId });
  const activity = await adapters.agents.listActivity({ userId, agentId });
  const missing = await adapters.agents.listFindings({
    userId: "00000000-0000-4000-8000-000000000099",
    agentId,
  });

  assert.deepEqual(findings?.findings.map((finding) => finding.headline), ["Operating margin quality improved"]);
  assert.deepEqual(activity?.activity.map((item) => item.summary), ["Created 1 source-backed finding."]);
  assert.equal(missing, null);
});

test("POST /v1/agents/:id/runs rejects durable adapter without loop stages", async (t) => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const agentId = "11111111-1111-4111-8111-111111111111";
  const db = fakeAgentLoopDb({ userId, agentId });
  const adapters = createServiceDevApiAdapters({
    db,
  });
  const base = await startServer(t, {}, { adapters });

  const response = await fetch(`${base}/v1/agents/${agentId}/runs`, {
    method: "POST",
    headers: { "x-user-id": userId },
  });
  const body = await response.json() as { error?: string };

  assert.equal(response.status, 503);
  assert.equal(body.error, "durable agent loop stages are not configured");
  assert.equal(db.queries.some((query) => query.text.includes("insert into agent_run_logs")), false);
});

test("service Agent adapter marks the run failed when the durable loop fails", async () => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const agentId = "11111111-1111-4111-8111-111111111111";
  const db = fakeAgentLoopDb({ userId, agentId });
  const adapters = createServiceDevApiAdapters({
    db,
    createAgentLoopStages() {
      return {
        readDeltas: async () => {
          throw new Error("evidence reader unavailable");
        },
        extractEvidence: async () => ({}),
        clusterEvidence: async () => ({}),
        analyze: async () => ({}),
        nextWatermarks: async () => ({}),
        applySideEffects: async () => ({}),
      };
    },
  });

  const run = await adapters.agents.run({ userId, agentId });

  assert.equal(run?.status, "failed");
  assert.equal(run?.error, "evidence reader unavailable");
  assert.ok(db.queries.some((query) => query.text.includes("status = 'failed'")));
  assert.equal(db.queries.some((query) => query.text.includes("insert into run_activities")), false);
});

test("GET /v1/agents requires an authenticated user", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/agents`);
  const body = await response.json() as Record<string, unknown>;

  assert.equal(response.status, 401);
  assert.equal(body.error, "'x-user-id' header is required");
});

const USER_SCOPED_ROUTES: Array<[string, string]> = [
  ["GET", "/v1/agents/11111111-1111-4111-8111-111111111111/thesis"],
  ["POST", "/v1/evidence/inspect"],
  ["GET", "/v1/agents"],
  ["POST", "/v1/agents"],
  ["PATCH", "/v1/agents/11111111-1111-4111-8111-111111111111"],
  ["DELETE", "/v1/agents/11111111-1111-4111-8111-111111111111"],
  ["GET", "/v1/agents/11111111-1111-4111-8111-111111111111/findings"],
  ["GET", "/v1/agents/11111111-1111-4111-8111-111111111111/activity"],
  ["POST", "/v1/agents/11111111-1111-4111-8111-111111111111/runs"],
];

test("every user-scoped route rejects an x-user-id that is not a UUID", async (t) => {
  const base = await startServer(t);

  for (const [method, path] of USER_SCOPED_ROUTES) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { "content-type": "application/json", "x-user-id": "not-a-uuid" },
      body: method === "GET" || method === "DELETE" ? undefined : "{}",
    });
    assert.equal(response.status, 401, `${method} ${path}`);
    assert.deepEqual(await response.json(), { error: "'x-user-id' header is required" }, `${method} ${path}`);
  }
});

test("trusted_proxy mode rejects an unsigned user id on every user-scoped route", async (t) => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const base = await startServer(t, { MA_AUTH_MODE: "trusted_proxy", MA_AUTH_PROXY_SECRET: "proxy-secret" });

  for (const [method, path] of USER_SCOPED_ROUTES) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { "content-type": "application/json", "x-user-id": userId, "x-authenticated-user-id": userId },
      body: method === "GET" || method === "DELETE" ? undefined : "{}",
    });
    assert.equal(response.status, 401, `${method} ${path}`);
    assert.deepEqual(
      await response.json(),
      { error: "'x-authenticated-user-id and x-authenticated-user-signature' headers are required" },
      `${method} ${path}`,
    );
  }
});

test("an unrecognized MA_AUTH_MODE fails when the server is built", () => {
  assert.throws(() => createDevApiServer({ MA_AUTH_MODE: "prod" }), /unrecognized MA_AUTH_MODE 'prod'/);
});

test("trusted_proxy mode accepts a signed user id", async (t) => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const base = await startServer(t, { MA_AUTH_MODE: "trusted_proxy", MA_AUTH_PROXY_SECRET: "proxy-secret" });

  const response = await fetch(`${base}/v1/agents`, {
    headers: {
      "x-authenticated-user-id": userId,
      "x-authenticated-user-signature": signTrustedUserId(userId, "proxy-secret"),
    },
  });

  assert.equal(response.status, 200);
});

test("POST /v1/agents returns 400 for malformed JSON", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/agents`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-user-id": "00000000-0000-4000-8000-000000000001",
    },
    body: "{not json",
  });
  const body = await response.json() as Record<string, unknown>;

  assert.equal(response.status, 400);
  assert.equal(body.error, "request body must be valid JSON");
});

test("GET /v1/dev/services documents local BFF routing and intentional exclusions", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/dev/services`);
  const body = await response.json() as { services?: Array<{ name: string; status: string }> };

  assert.equal(response.status, 200);
  assert.ok(body.services?.some((service) => service.name === "chat" && service.status === "vite_proxy"));
  assert.ok(body.services?.some((service) => service.name === "agents" && service.status === "bff_durable_adapter"));
});

function fakeAgentLoopDb(input: {
  userId: string;
  agentId: string;
  alertRules?: unknown[];
  agentWatermarksByRead?: unknown[];
}) {
  const queries: Array<{ text: string; values?: unknown[] }> = [];
  let agentReads = 0;
  const runIdFromInsert = () => queries.find((query) => query.text.includes("insert into agent_run_logs"))?.values?.[0] as string;
  const agentRow = () => ({
    agent_id: input.agentId,
    user_id: input.userId,
    name: "Durable loop monitor",
    thesis: "Track source-backed changes",
    universe: { mode: "static", subject_refs: [{ kind: "issuer", id: "22222222-2222-4222-8222-222222222222" }] },
    source_policy: null,
    cadence: "daily",
    prompt_template: null,
    alert_rules: input.alertRules ?? [],
    watermarks: input.agentWatermarksByRead?.[
      Math.min(agentReads, input.agentWatermarksByRead.length - 1)
    ] ?? { cursor: "old" },
    enabled: true,
    created_at: "2026-05-06T00:00:00.000Z",
    updated_at: "2026-05-06T00:00:00.000Z",
  });
  const db = {
    queries,
    async connect() {
      return db;
    },
    release() {
      // No-op test pool client.
    },
    query: fakePgQuery(async (text: string, values?: unknown[]) => {
      queries.push({ text, values });
      if (text === "begin" || text === "commit" || text === "rollback") {
        return { rows: [], rowCount: null };
      }
      if (text.includes("claim_expires_at <= now()")) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes("from agents") && text.includes("where agent_id")) {
        const row = agentRow();
        agentReads += 1;
        return { rows: values?.[0] === input.agentId ? [row] : [], rowCount: null };
      }
      if (text.includes("insert into agent_run_logs")) {
        return {
          rows: [
            {
              agent_run_log_id: values?.[0],
              agent_id: values?.[1],
              started_at: "2026-05-06T00:00:00.000Z",
              ended_at: null,
              duration_ms: null,
              inputs_watermark: values?.[2] === null ? null : JSON.parse(String(values?.[2])),
              outputs_summary: null,
              status: "running",
              error: null,
              claim_expires_at: values?.[3],
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes("insert into run_activities")) {
        if (values?.length === 3) {
          return {
            rows: [
              {
                run_activity_id: "33333333-3333-4333-8333-333333333333",
                user_id: input.userId,
                agent_id: values[0],
                stage: values[1],
                subject_refs: [],
                source_refs: [],
                summary: values[2],
                ts: "2026-05-06T00:00:00.000Z",
              },
            ],
            rowCount: 1,
          };
        }
        return {
          rows: [
            {
              run_activity_id: "33333333-3333-4333-8333-333333333333",
              user_id: values?.[0],
              agent_id: values?.[1],
              stage: values?.[2],
              subject_refs: JSON.parse(String(values?.[3])),
              source_refs: JSON.parse(String(values?.[4])),
              summary: values?.[5],
              ts: "2026-05-06T00:00:00.000Z",
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes("insert into findings")) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes("insert into alerts_fired")) {
        return {
          rows: [
            {
              alert_fired_id: "66666666-6666-4666-8666-666666666666",
              agent_id: input.agentId,
              run_id: runIdFromInsert(),
              rule_id: values?.[2],
              finding_id: values?.[3],
              channels: JSON.parse(String(values?.[4])),
              trigger_refs: JSON.parse(String(values?.[5])),
              status: "pending_notification",
              fired_at: "2026-05-06T00:00:00.000Z",
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes("update agents") && text.includes("watermarks")) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes("update agent_run_logs") && text.includes("set claim_expires_at = greatest")) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes("update agent_run_logs") && text.includes("status = 'completed'")) {
        return {
          rows: [
            {
              agent_run_log_id: values?.[0] ?? runIdFromInsert(),
              agent_id: input.agentId,
              started_at: "2026-05-06T00:00:00.000Z",
              ended_at: "2026-05-06T00:00:01.000Z",
              duration_ms: 1000,
              inputs_watermark: { trigger: "manual" },
              outputs_summary: JSON.parse(String(values?.[1])),
              status: "completed",
              error: null,
              claim_expires_at: null,
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes("update agent_run_logs") && text.includes("status = 'failed'")) {
        return {
          rows: [
            {
              agent_run_log_id: values?.[0] ?? runIdFromInsert(),
              agent_id: input.agentId,
              started_at: "2026-05-06T00:00:00.000Z",
              ended_at: "2026-05-06T00:00:01.000Z",
              duration_ms: 1000,
              inputs_watermark: { trigger: "manual" },
              outputs_summary: JSON.parse(String(values?.[1])),
              status: "failed",
              error: values?.[2],
              claim_expires_at: null,
            },
          ],
          rowCount: 1,
        };
      }
      throw new Error(`unexpected query: ${text}`);
    }),
  };
  return db;
}

function fakeAgentDetailsDb(input: {
  userId: string;
  agentId: string;
}) {
  const agentRow = {
    agent_id: input.agentId,
    user_id: input.userId,
    name: "Durable loop monitor",
    thesis: "Track source-backed changes",
    universe: { mode: "static", subject_refs: [{ kind: "issuer", id: "22222222-2222-4222-8222-222222222222" }] },
    source_policy: null,
    cadence: "daily",
    prompt_template: null,
    alert_rules: [],
    watermarks: { cursor: "old" },
    enabled: true,
    created_at: "2026-05-06T00:00:00.000Z",
    updated_at: "2026-05-06T00:00:00.000Z",
  };
  return {
    async connect() {
      return this;
    },
    release() {
      // No-op test pool client.
    },
    query: fakePgQuery(async (text: string, values?: unknown[]) => {
      if (text.includes("from agents") && text.includes("where agent_id")) {
        return { rows: values?.[0] === input.agentId ? [agentRow] : [], rowCount: null };
      }
      if (text.includes("from findings")) {
        return {
          rows: [
            {
              finding_id: "44444444-4444-4444-8444-444444444444",
              agent_id: input.agentId,
              snapshot_id: "55555555-5555-4555-8555-555555555555",
              headline: "Operating margin quality improved",
              severity: "medium",
              subject_refs: [{ kind: "issuer", id: "22222222-2222-4222-8222-222222222222" }],
              claim_cluster_ids: [],
              summary_blocks: [],
              created_at: "2026-05-06T00:00:00.000Z",
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes("from run_activities")) {
        return {
          rows: [
            {
              run_activity_id: "33333333-3333-4333-8333-333333333333",
              agent_id: input.agentId,
              stage: "found",
              subject_refs: [{ kind: "issuer", id: "22222222-2222-4222-8222-222222222222" }],
              source_refs: ["66666666-6666-4666-8666-666666666666"],
              summary: "Created 1 source-backed finding.",
              ts: "2026-05-06T00:00:00.000Z",
            },
          ],
          rowCount: 1,
        };
      }
      throw new Error(`unexpected query: ${text}`);
    }),
  };
}

function createActivityAgentLoopStages() {
  return {
    readDeltas: async () => ({ cursor: "old" }),
    extractEvidence: async () => ({ docs: 1 }),
    clusterEvidence: async () => ({ clusters: 1 }),
    analyze: async () => ({ findings: [] }),
    nextWatermarks: async () => ({ cursor: "new" }),
    applySideEffects: async ({ tx }: { tx: { query(text: string, values?: unknown[]): Promise<unknown> } }) => {
      await tx.query("insert into run_activities (agent_id, stage, summary) values ($1, $2, $3)", [
        "11111111-1111-4111-8111-111111111111",
        "found",
        "Completed agent run",
      ]);
      return { findings: 0, activities: 1 };
    },
  };
}
