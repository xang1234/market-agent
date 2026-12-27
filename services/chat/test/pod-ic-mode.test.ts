import assert from "node:assert/strict";
import { type AddressInfo } from "node:net";
import test from "node:test";

import { createChatCoordinator, type ChatTurnRunContext } from "../src/coordinator.ts";
import { createChatServer } from "../src/http.ts";
import {
  isAnalystMode,
  POD_IC_INSTRUCTIONS,
  POD_IC_MAX_STEPS,
  POD_IC_TOOLS_EXTRA,
  POD_IC_TURN_MS,
  modedQuestion,
} from "../src/pod-ic-mode.ts";

test("modedQuestion: no word in the question switches mode; only /ic or the mode sent", () => {
  for (const question of [
    "What did AMD's 10-K say about the short thesis risk from export controls?",
    "Is the NVDA/AMD pair trade crowded? Just the facts",
    "Write an IC memo on NVDA",
    "Give me a pod pitch on AMD",
    "Evaluate NVDA long vs AMD short as a pair trade",
    "/icon NVDA",
  ]) {
    assert.deepEqual(modedQuestion(question), { mode: "factual", text: question }, question);
    assert.deepEqual(modedQuestion(question, "factual"), { mode: "factual", text: question }, question);
    assert.deepEqual(modedQuestion(question, "pod_ic"), { mode: "pod_ic", text: question }, question);
  }
  assert.deepEqual(modedQuestion("/ic NVDA"), { mode: "pod_ic", text: "NVDA" });
  assert.deepEqual(modedQuestion("  /IC   Compare NVDA and AMD  ", "factual"), { mode: "pod_ic", text: "Compare NVDA and AMD" });
  assert.deepEqual(modedQuestion("/ic"), { mode: "pod_ic", text: "" });
});

test("isAnalystMode: validates boundary mode strings", () => {
  assert.equal(isAnalystMode("factual"), true);
  assert.equal(isAnalystMode("pod_ic"), true);
  assert.equal(isAnalystMode("ic"), false);
  assert.equal(isAnalystMode(""), false);
  assert.equal(isAnalystMode(undefined), false);
});

test("POD_IC_INSTRUCTIONS and constants: enforce institutional sections, citation rules, and extended budgets", () => {
  assert.equal(POD_IC_MAX_STEPS, 7);
  assert.equal(POD_IC_TURN_MS, 120_000);
  assert.deepEqual(POD_IC_TOOLS_EXTRA.map((t) => t.name), ["run_driver_model", "get_peer_comp_sheet"]);
  const driver = POD_IC_TOOLS_EXTRA[0]!.parameters as { properties: Record<string, { enum?: unknown[]; items?: { properties: object } }> };
  for (const gone of ["hurdle_rate", "current_price", "currency"]) assert.equal(gone in driver.properties, false, gone);
  assert.deepEqual(driver.properties.exit_metric!.enum, ["ev_to_ebitda", "ev_to_ebit", "ev_to_fcf"]);
  assert.deepEqual(Object.keys(driver.properties.segments!.items!.properties), ["name", "metric", "exit_multiple"]);
  // Only EV/EBIT and EV/EBITDA exits have a peer anchor; an EV/FCF exit and a segment multiple are judgment (#975).
  const described = driver as unknown as { properties: Record<string, { description?: string; items?: { properties: Record<string, { description?: string }> } }> };
  assert.match(described.properties.exit_multiple!.description!, /EV\/FCF has no peer anchor/u);
  assert.match(described.properties.segments!.items!.properties.exit_multiple!.description!, /no segment peer range/u);
  // A declined anchored case is never laundered through a judgment multiple or by dropping the overhead.
  assert.match(POD_IC_INSTRUCTIONS, /Never rerun a declined EV\/EBIT or EV\/EBITDA case as an EV\/FCF exit/u);
  assert.match(POD_IC_INSTRUCTIONS, /never drop a corporate overhead/u);
  assert.doesNotMatch(described.properties.segments!.items!.properties.metric!.description!, /anchored/u);
  assert.match(POD_IC_TOOLS_EXTRA[0]!.description, /An EV\/FCF exit and SOTP segment multiples have no peer anchor/u);

  for (const required of [
    /Executive Verdict & Position Framing/u,
    /Long \/ Short \/ Pair \/ Pass/u,
    /your opinion, never a verified fact/u,
    /give no probability for any scenario/u,
    /owner's fixed required return, which you do not choose/u,
    /inside the peer range of the same multiple/u,
    /An EV\/FCF exit and each sum-of-the-parts segment multiple have no peer anchor/u,
    /Variant Perception & Key Debate/u,
    /Driver-Based Bull \/ Base \/ Bear Valuation & Skew/u,
    /Calendarized Peer Comps & Relative Valuation/u,
    /Business, Working Capital & Earnings Quality Audit/u,
    /Catalyst Path & Distinct Kill-Switches/u,
    /sessions to exit \$50M at 10% of ADV/u,
    /idiosyncratic \(beta-adjusted\) move/u,
    /A filing passage carries no tag: quote it verbatim/u,
    /search_filings .*get_filing_disclosures/u,
    /\[F1\]/u,
    /Never invent a figure/u,
    /Never name a tool or function/u,
  ]) {
    assert.match(POD_IC_INSTRUCTIONS, required, `POD_IC_INSTRUCTIONS should include ${required}`);
  }
});

test("http reads the mode sent, or a leading /ic, and resolves the question without the prefix", async (t) => {
  const seen: ChatTurnRunContext[] = [];
  const server = createChatServer({
    runner: async (context) => {
      seen.push(context);
      context.emit("turn.completed", {});
    },
    preResolveSubject: async ({ text }) => {
      if (text === "NVDA") {
        return {
          status: "resolved",
          input_text: text,
          normalized_input: "nvda",
          subject_ref: { kind: "issuer", id: "00000000-0000-4000-8000-000000000099" },
          identity_level: "issuer",
          display_label: "NVDA",
          resolution_path: "exact_ticker",
          confidence: 1,
          handoff: { display_labels: { ticker: "NVDA" } },
        } as never;
      }
      return { status: "not_found", input_text: text, normalized_input: text.toLowerCase(), message: "not found" } as never;
    },
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const { port } = server.address() as AddressInfo;

  // Invalid mode returns 400
  const bad = await fetch(`http://127.0.0.1:${port}/v1/chat/threads/t1/stream?run_id=r1&mode=invalid`);
  assert.equal(bad.status, 400);

  // Valid mode=pod_ic threads through to runner and resolves "/ic NVDA" cleanly
  const okRes = await fetch(`http://127.0.0.1:${port}/v1/chat/threads/t1/stream?run_id=r2&user_intent=${encodeURIComponent("/ic NVDA")}&mode=pod_ic`);
  assert.equal(okRes.status, 200);
  await okRes.body?.cancel();
  // Wait briefly for runner completion via coordinator
  const coordinator = createChatCoordinator({
    runner: async (context) => {
      seen.push(context);
      context.emit("turn.completed", {});
    },
  });
  const h = coordinator.getOrCreateTurn({ threadId: "t2", runId: "r3", userIntent: "NVDA", mode: "pod_ic" });
  await h.completed;
  for (const [runId, query] of [
    ["r4", `user_intent=${encodeURIComponent("/ic NVDA")}`],
    ["r5", `user_intent=${encodeURIComponent("Is the NVDA/AMD pair trade crowded? Just the facts")}&mode=factual`],
    ["r6", `user_intent=${encodeURIComponent("What did AMD's 10-K say about the short thesis risk from export controls?")}`],
  ] as const) {
    const res = await fetch(`http://127.0.0.1:${port}/v1/chat/threads/t1/stream?run_id=${runId}&${query}`);
    assert.equal(res.status, 200);
    await res.body?.cancel();
  }
  await waitFor(() => ["r2", "r4", "r5", "r6"].every((runId) => seen.some((ctx) => ctx.runId === runId)));
  const byRun = (runId: string) => seen.find((ctx) => ctx.runId === runId)!;
  assert.ok(seen.some((ctx) => ctx.runId === "r3" && ctx.mode === "pod_ic"));
  assert.equal(byRun("r2").mode, "pod_ic");
  assert.equal(byRun("r2").userIntent, "NVDA");
  assert.equal(byRun("r2").subjectPreResolution?.display_label, "NVDA");
  assert.equal(byRun("r4").mode, "pod_ic");
  assert.equal(byRun("r4").userIntent, "NVDA");
  assert.equal(byRun("r5").mode, undefined);
  assert.equal(byRun("r6").mode, undefined);
});

async function waitFor(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !ready(); i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(ready(), "runner never saw every turn");
}
