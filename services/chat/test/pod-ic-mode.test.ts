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
  resolveAnalystMode,
  stripPodIcPrefix,
} from "../src/pod-ic-mode.ts";

test("resolveAnalystMode: defaults to factual for ordinary investment, comparison, and factual prompts", () => {
  for (const question of [
    "How does NVDA look on valuation?",
    "Should I buy NVDA or AMD?",
    "What was NVDA's Q4 FY2026 revenue?",
    "Give me the bull and bear case for AAPL.",
    "Compare MSFT and GOOGL on margins and multiples.",
    "Run NVDA at 12% required return, 10% growth and a 20x exit.",
    "What is the short-term risk for NVDA?",
  ]) {
    assert.equal(resolveAnalystMode({ question }), "factual", `expected factual for: ${question}`);
  }
});

test("resolveAnalystMode: activates pod_ic on explicitMode, /ic prefix, or explicit institutional IC phrasing", () => {
  assert.equal(resolveAnalystMode({ explicitMode: "pod_ic", question: "NVDA valuation" }), "pod_ic");
  assert.equal(resolveAnalystMode({ explicitMode: "factual", question: "/ic write an IC memo on NVDA" }), "factual", "explicit factual overrides auto-detection");

  for (const question of [
    "/ic NVDA",
    "/IC write a pitch on NVDA vs AMD",
    "  /ic  AAPL",
    "Write an IC memo on NVDA",
    "Prepare an investment committee memo for MSFT",
    "Give me a pod pitch on AMD",
    "Build a hedge fund pitch for META",
    "What is the short thesis on ACME?",
    "Evaluate NVDA long vs AMD short as a pair trade",
  ]) {
    assert.equal(resolveAnalystMode({ question }), "pod_ic", `expected pod_ic for: ${question}`);
  }
});

test("stripPodIcPrefix: strips leading /ic cleanly without altering non-/ic text", () => {
  assert.equal(stripPodIcPrefix("/ic NVDA"), "NVDA");
  assert.equal(stripPodIcPrefix("  /IC   Compare NVDA and AMD  "), "Compare NVDA and AMD");
  assert.equal(stripPodIcPrefix("/ic"), "");
  assert.equal(stripPodIcPrefix("How does NVDA look on valuation?"), "How does NVDA look on valuation?");
  assert.equal(stripPodIcPrefix("/icon NVDA"), "/icon NVDA");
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

  for (const required of [
    /Executive Verdict & Position Framing/u,
    /Long \/ Short \/ Pair Trade \/ Pass/u,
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

test("http + coordinator thread optional mode param and strip /ic during subject resolution", async (t) => {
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
  assert.ok(seen.some((ctx) => ctx.runId === "r3" && ctx.mode === "pod_ic"));
  assert.ok(seen.some((ctx) => ctx.runId === "r2" && ctx.mode === "pod_ic" && ctx.subjectPreResolution?.display_label === "NVDA"));
});
