import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { FROZEN_AS_OF } from "../services/chat/src/ytd-hydration.ts";
import { AMD_Q2_2025_RELEASE, GOLDEN_COMPANIES, GOLDEN_ISSUER_FACTS, goldenDailyBars } from "../services/chat/test/golden/dataset.ts";
import {
  CONTINUATIONS,
  callMessages,
  dataBrief,
  runBare,
  systemPrompt,
  type CallMessages,
  type MessagesResult,
} from "./research-quality-bare.ts";
import { Refusal, readRunRecord, type RunRecord } from "./research-quality-eval.ts";
import { buildPair } from "./research-quality-pairs.ts";
import { LEGACY_QUESTIONS, QUESTIONS, getEvalSuite } from "./research-quality-questions.ts";

const sentBefore = (id: string, questions = QUESTIONS) => questions.slice(0, questions.findIndex((q) => q.id === id)).reduce((n, q) => n + q.turns.length, 0);

const brief = dataBrief();
// A company's section, then one table row in it, split into cells.
const section = (ticker: string) => brief.slice(brief.indexOf(`## ${ticker}:`), brief.indexOf("\n## ", brief.indexOf(`## ${ticker}:`) + 1));
const cells = (text: string, first: string) => {
  const line = text.split("\n").find((l) => l.startsWith(`| ${first} |`));
  assert.ok(line, `a row for ${first}`);
  return line.split("|").slice(1, -1).map((cell) => cell.trim());
};

test("the data brief holds every seeded fact in its company's row and its metric's column", () => {
  const header = cells(section("NVDA"), "Fiscal period");
  const names = { revenue: "Revenue", gross_profit: "Gross profit", operating_income: "Operating income", net_income: "Net income" } as const;
  for (const fact of GOLDEN_ISSUER_FACTS) {
    const company = GOLDEN_COMPANIES.find((c) => c.issuer_id === fact.issuer_id)!;
    const label = fact.fiscal_period === "FY" ? `FY${fact.fiscal_year}` : `${fact.fiscal_period} FY${fact.fiscal_year}`;
    const row = cells(section(company.ticker), label);
    assert.deepEqual(row.slice(1, 3), [fact.period_start, fact.period_end], fact.key);
    const column = header.indexOf(names[fact.metric_key]);
    assert.equal(Number(row[column]!.replaceAll(",", "")) * 1e6, fact.value_usd, fact.key);
  }
});

test("the data brief holds the segments, quotes, every daily bar, the filed claim and the cutoff", () => {
  for (const company of GOLDEN_COMPANIES) {
    const text = section(company.ticker);
    assert.match(text, new RegExp(`CIK ${company.cik}\\. Sector: ${company.sector}\\. Industry: ${company.industry}\\.`, "u"));
    assert.ok(text.includes(`Last price ${company.quote.price.toFixed(2)}; previous close ${company.quote.prev_close.toFixed(2)}.`));
    for (const [name, value] of company.segments?.revenue ?? []) assert.equal(Number(cells(text, name)[1]!.replaceAll(",", "")), value);
    const bars = goldenDailyBars(company);
    for (const bar of bars) {
      const row = cells(text, bar.ts.slice(0, 10)).map((cell) => Number(cell.replaceAll(",", "")));
      for (const [i, value] of [bar.open, bar.high, bar.low, bar.close].entries()) assert.ok(Math.abs(row[i + 1]! - value) <= 0.005 + 1e-9, `${company.ticker} ${bar.ts}`);
      assert.equal(row[5], bar.volume);
    }
  }
  assert.equal(GOLDEN_COMPANIES.filter((company) => company.segments).length, 1, "only NVDA has segments");
  assert.ok(brief.includes(`> ${AMD_Q2_2025_RELEASE.text}`));
  assert.ok(brief.includes(AMD_Q2_2025_RELEASE.url));
  assert.ok(brief.includes("published 2025-08-05"));
  assert.ok(brief.startsWith(`# Company data on file as of ${FROZEN_AS_OF.slice(0, 10)}\n`));
});

test("the system prompt is the suite's instructions, the page it opened from, then the data", () => {
  const onFile = `Use only the company data below. It is everything on file as of ${FROZEN_AS_OF.slice(0, 10)}. When the data does not cover something the question asks, say so plainly. Do not add facts or figures from outside the data.`;
  const legacyIntro = `You are an equity research analyst at a long-only fund, answering a portfolio manager in chat. ${onFile}`;
  const plain = LEGACY_QUESTIONS.find((q) => q.id === "single-latest-quarter")!;
  const fromPage = LEGACY_QUESTIONS.find((q) => q.id === "ticker-page-compare")!;
  assert.equal(systemPrompt(plain, brief, "legacy-v0"), `${legacyIntro}\n\n${brief}`, "legacy-v0 keeps #781's instructions");
  assert.equal(systemPrompt(fromPage, brief, "legacy-v0"), `${legacyIntro}\n\nThe portfolio manager opened this conversation from the AAPL page.\n\n${brief}`);

  const investor = systemPrompt(QUESTIONS.find((q) => q.id === "thesis-kill-switches")!);
  assert.match(investor, /^You are a buy-side equity analyst answering an individual investor deciding what to do with a stock, in chat\. Lead with a clear verdict/u);
  assert.match(investor, /"Choose A over B if you believe X; choose B if you believe Y\."/u);
  assert.match(investor, /the concrete metric, margin or filing event that would break each/u);
  assert.ok(investor.includes(`${onFile}\n\nThe investor opened this conversation from the AAPL page.\n\n${brief}`));
  assert.ok(systemPrompt(QUESTIONS[0]!).endsWith(`${onFile}\n\n${brief}`));
  for (const prompt of [investor, systemPrompt(fromPage, brief, "legacy-v0")]) assert.doesNotMatch(prompt.slice(0, prompt.indexOf(brief)), /\beval|\btest|\bscor|\bcompar|\bbenchmark|\bgrad|\brubric/iu);
});

// The Messages API's stream, as server-sent events.
const sse = (...events: object[]) => events.map((event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
const answer = (text: string, model = "claude-sonnet-5-5") => sse(
  { type: "message_start", message: { model, usage: { input_tokens: 900, cache_read_input_tokens: 100, output_tokens: 1 } } },
  { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig" } },
  { type: "content_block_stop", index: 0 },
  { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: text.slice(0, 3) } },
  { type: "ping" },
  { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: text.slice(3) } },
  { type: "content_block_stop", index: 1 },
  { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 42 } },
  { type: "message_stop" },
);
const fakeFetch = (responses: Array<() => Response>) => {
  const sent: Array<{ headers: Record<string, string>; body: Record<string, unknown> }> = [];
  const send = (async (_url: string, init: RequestInit) => {
    sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
    return responses.shift()!();
  }) as typeof fetch;
  return { send, sent };
};

test("a streamed answer is read into its blocks, text, stop reason and tokens", async () => {
  const { send, sent } = fakeFetch([() => new Response(answer("NVDA's revenue was $62.1B."))]);
  const result = await callMessages({ model: "claude-sonnet-5-5", max_tokens: 8192 }, { apiKey: "k", fetch: send });
  assert.deepEqual(result, {
    ok: true,
    model: "claude-sonnet-5-5",
    content: [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text: "NVDA's revenue was $62.1B." }],
    text: "NVDA's revenue was $62.1B.",
    stopReason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 42, cache_read_tokens: 100 },
  });
  assert.deepEqual(sent[0]!.body, { model: "claude-sonnet-5-5", max_tokens: 8192, stream: true });
  assert.equal(sent[0]!.headers["x-api-key"], "k");
});

test("a 429, 5xx or overloaded stream is retried once, then is the turn's provider error", async () => {
  const fast = { apiKey: "k", retryDelayMs: 0 };
  const overloaded = () => new Response("{\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\"}}", { status: 529 });
  const retried = fakeFetch([overloaded, () => new Response(answer("ok"))]);
  assert.equal((await callMessages({}, { ...fast, fetch: retried.send })).ok, true);
  assert.equal(retried.sent.length, 2);
  const twice = fakeFetch([() => new Response("slow down", { status: 429 }), overloaded]);
  const failed = await callMessages({}, { ...fast, fetch: twice.send });
  assert.deepEqual(failed, { ok: false, outcome: "provider_error", status: 529, error: "HTTP 529: {\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\"}}" });
  const midStream = fakeFetch([() => new Response(sse({ type: "message_start", message: { model: "m", usage: {} } }, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } })), () => new Response(answer("ok"))]);
  assert.equal((await callMessages({}, { ...fast, fetch: midStream.send })).ok, true);
  assert.equal(midStream.sent.length, 2);
  const start = { type: "message_start", message: { model: "m", usage: {} } };
  const partial = { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "NVDA's rev" } };
  const opened = { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } };
  const cutShort = fakeFetch([() => new Response(sse(start, opened, partial)), () => new Response(answer("ok"))]);
  assert.deepEqual(await callMessages({}, { ...fast, fetch: cutShort.send }), (await callMessages({}, { ...fast, fetch: fakeFetch([() => new Response(answer("ok"))]).send })));
  assert.equal(cutShort.sent.length, 2, "a stream that ends before message_stop is retried, not kept as an answer");
  const broken = () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(sse(start, opened, partial)));
      controller.error(new TypeError("terminated", { cause: new Error("other side closed") }));
    },
  }));
  const reset = fakeFetch([broken, () => new Response(answer("ok"))]);
  assert.equal((await callMessages({}, { ...fast, fetch: reset.send })).ok, true, "a connection dropped mid-stream is retried");
  assert.equal(reset.sent.length, 2);
  const resetTwice = fakeFetch([broken, broken]);
  assert.deepEqual(await callMessages({}, { ...fast, fetch: resetTwice.send }), { ok: false, outcome: "provider_error", error: "the answer stream broke: Error: other side closed" });
  const cutTwice = fakeFetch([() => new Response(sse(start, opened, partial)), () => new Response(sse(start, opened, partial))]);
  assert.deepEqual(await callMessages({}, { ...fast, fetch: cutTwice.send }), { ok: false, outcome: "provider_error", error: "the answer stream ended before message_stop" });
  const badGateway = () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("partial"));
      controller.error(new TypeError("terminated", { cause: new Error("other side closed") }));
    },
  }), { status: 502 });
  const gateway = fakeFetch([badGateway, () => new Response(answer("ok"))]);
  assert.equal((await callMessages({}, { ...fast, fetch: gateway.send })).ok, true, "a 502 whose body breaks is still retried");
  assert.deepEqual(await callMessages({}, { ...fast, fetch: fakeFetch([badGateway, badGateway]).send }), { ok: false, outcome: "provider_error", status: 502, error: "HTTP 502: (body unreadable: Error: other side closed)" });
  let cancelled = 0;
  const leftOpen = () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(sse(start, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } })));
    },
    cancel() {
      cancelled += 1;
    },
  }));
  assert.equal((await callMessages({}, { ...fast, fetch: fakeFetch([leftOpen, () => new Response(answer("ok"))]).send })).ok, true);
  await new Promise((done) => setImmediate(done));
  assert.equal(cancelled, 1, "a stream left open after an error event is closed");
  const refused = fakeFetch([() => new Response("bad request", { status: 400 })]);
  assert.deepEqual(await callMessages({}, { ...fast, fetch: refused.send }), { ok: false, outcome: "provider_error", status: 400, error: "HTTP 400: bad request" });
  assert.equal(refused.sent.length, 1, "a 400 isn't retried");
});

const ok = (text: string, model = "claude-sonnet-5-5"): MessagesResult =>
  ({ ok: true, model, content: [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text }], text, stopReason: "end_turn", usage: { input_tokens: 10, output_tokens: 5 } });

test("a bare run is a blind run record the pair tool takes against an app run, and the packet can't tell them apart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bare-"));
  const bodies: Array<Record<string, any>> = [];
  const call: CallMessages = async (body) => {
    bodies.push(body);
    return ok(`Answer ${bodies.length}.`);
  };
  const { record, file } = await runBare({ call, dir, now: new Date("2026-11-25T01:02:03Z"), log: () => {} });
  assert.equal(file, join(dir, "2026-11-25T010203.run.json"));
  for (const name of ["2026-11-25T010203.run.json", "2026-11-25T010203.md", "2026-11-25T010203.scores.json"]) assert.ok(existsSync(join(dir, name)), name);
  const saved = readRunRecord(file) as typeof record;
  assert.deepEqual(saved, JSON.parse(JSON.stringify(record)));
  assert.equal(saved.blind, true);
  assert.equal(saved.complete, true);
  assert.equal(saved.arm, "bare");
  assert.equal(saved.request.max_tokens, 8192);
  assert.ok(saved.request.not_sent.includes("thinking"));
  assert.equal(saved.request.effort, null);
  assert.ok(saved.request.not_sent.includes("output_config"));
  assert.ok(bodies.every((body) => !("output_config" in body)), "no effort is sent unless asked for");
  const low: Array<Record<string, any>> = [];
  const lowRun = (await runBare({ effort: "low", call: async (body) => (low.push(body), ok("Low.")), dir, now: new Date("2026-11-25T01:02:04Z"), log: () => {} })).record;
  assert.equal(lowRun.request.effort, "low");
  assert.ok(!lowRun.request.not_sent.includes("output_config"));
  assert.ok(low.length > 0 && low.every((body) => body.output_config?.effort === "low"));
  assert.deepEqual(saved.planned, QUESTIONS.map((q) => q.id));
  const turns = saved.questions.flatMap((q) => q.turns);
  assert.equal(turns.length, QUESTIONS.flatMap((q) => q.turns).length);
  assert.ok(turns.every((turn) => turn.outcome === "completed" && turn.answeredBy === "anthropic/claude-sonnet-5-5" && turn.blocks.length === 1 && turn.blocks[0]!.kind === "rich_text"));
  assert.ok(turns.every((turn) => typeof turn.elapsedMs === "number" && turn.usage?.output_tokens === 5 && turn.usage.llm_calls === 1 && turn.thinkingBlocks === 1));
  assert.equal(saved.suite, "investor-v1");
  // Every request: the model, max_tokens, the system prompt and the conversation so far; nothing else.
  assert.ok(bodies.every((body) => Object.keys(body).sort().join() === "max_tokens,messages,model,system" && body.model === "claude-sonnet-5-5"));
  const drill = sentBefore("multi-turn-thesis-drill");
  assert.deepEqual(bodies[drill + 2]!.messages.map((m: { role: string }) => m.role), ["user", "assistant", "user", "assistant", "user"]);
  assert.deepEqual(bodies[drill + 2]!.messages[1].content, (ok(`Answer ${drill + 1}.`) as { content: unknown }).content, "an answer is sent back as it came, thinking included");
  assert.match(bodies[sentBefore("thesis-kill-switches")]!.system, /The investor opened this conversation from the AAPL page/u);

  const app: RunRecord = {
    ...saved,
    model: "anthropic/claude-sonnet-5-5 (fallbacks: opencode-go/qwen)",
    questions: saved.questions.map((q) => ({ question: q.question, threadId: `t-${q.question.id}`, turns: q.turns.map((t) => ({ message: t.message, outcome: t.outcome, blocks: [{ kind: "rich_text", segments: [{ type: "text", text: "App answer." }] }], elapsedMs: 1, answeredBy: t.answeredBy })) })),
  };
  delete (app as Partial<typeof saved>).arm;
  delete (app as Partial<typeof saved>).request;
  const { packet, key } = buildPair(app, saved, 7, "2026-11-25T020000", { baseline: "app.run.json", candidate: file });
  assert.ok(Object.values(key.pairs).every((pair) => !pair.confounded), "one model answered both arms");
  assert.doesNotMatch(packet, /bare|8192|max_tokens|api\.anthropic|anthropic-version|not_sent|thinking/iu);
  assert.match(packet, /Answer 1\./u);
});

test("a turn that fails skips the rest of its conversation, and a refused request stops the run", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bare-"));
  let n = 0;
  const flaky: CallMessages = async () => (++n === 1 ? { ok: false, outcome: "provider_error", error: "HTTP 529", status: 529 } : ok("fine"));
  const followUp = QUESTIONS.findIndex((q) => q.id === "multi-turn-thesis-drill");
  const failOnFollowUp: CallMessages = async (body) => (++n === sentBefore("multi-turn-thesis-drill") + 1 && (body.messages as unknown[]).length === 1 ? { ok: false, outcome: "timeout", error: "slow" } : ok("fine"));
  const first = (await runBare({ call: flaky, dir, now: new Date("2026-11-25T01:00:00Z"), log: () => {} })).record;
  assert.deepEqual(first.questions[0]!.turns.map((t) => [t.outcome, t.answeredBy]), [["provider_error", null]]);
  n = 0;
  const second = (await runBare({ call: failOnFollowUp, dir, now: new Date("2026-11-25T01:00:01Z"), log: () => {} })).record;
  assert.deepEqual(second.questions[followUp]!.turns.map((t) => t.outcome), ["timeout", "skipped", "skipped"]);
  const refused: CallMessages = async () => ({ ok: false, outcome: "provider_error", error: "HTTP 401: invalid x-api-key", status: 401 });
  await assert.rejects(runBare({ call: refused, dir, now: new Date("2026-11-25T01:00:02Z"), log: () => {} }), (error: unknown) => error instanceof Refusal && /HTTP 401/u.test(error.message));
  const stopped = readRunRecord(join(dir, "2026-11-25T010002.run.json"));
  assert.deepEqual([stopped.complete, stopped.questions.length], [false, 0]);
  assert.match(readFileSync(join(dir, "2026-11-25T010002.md"), "utf8"), /Incomplete run/u);
  await assert.rejects(runBare({ model: "opencode-go/qwen", call: refused, dir, log: () => {} }), /isn't anthropic\/<model>/u);
});

test("a legacy-v0 bare run asks the legacy questions with #781's instructions, so it pairs with legacy app runs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bare-"));
  const systems: string[] = [];
  const { record } = await runBare({ suite: getEvalSuite("legacy-v0"), call: async (body) => (systems.push(body.system as string), ok("Fine.")), dir, now: new Date("2026-11-25T01:00:03Z"), log: () => {} });
  assert.equal(record.suite, "legacy-v0");
  assert.deepEqual(record.planned, LEGACY_QUESTIONS.map((q) => q.id));
  assert.equal(record.provenance.questionSetDigest, "2a1d31d1c7879885029478e0bf8ac208ed14066fced0c39c3be1ba34ec2b5840");
  assert.ok(systems.every((system) => system.startsWith("You are an equity research analyst at a long-only fund, answering a portfolio manager in chat.")));
  assert.equal(JSON.parse(readFileSync(join(dir, "2026-11-25T010003.scores.json"), "utf8")).suite, "legacy-v0");
});

test("the web arm's system prompt is the suite's instructions with search in place of the data, and the day it asks", () => {
  const investor = systemPrompt(QUESTIONS.find((q) => q.id === "thesis-kill-switches")!, { today: "2026-12-07" });
  assert.match(investor, /^You are a buy-side equity analyst answering an individual investor deciding what to do with a stock, in chat\. Lead with a clear verdict/u);
  assert.match(investor, /naming any input you would need that you cannot find\. Weigh earnings and capital quality from what you find, and name each signal that you cannot find\./u);
  assert.match(investor, /Keep the figures from your sources apart from your own judgment/u);
  assert.ok(investor.endsWith("Search the web for the figures you need, and name the source of each. When you cannot find something the question asks, say so plainly. Do not state a figure you did not find.\n\nThe investor opened this conversation from the AAPL page.\n\nToday is 2026-12-07."));
  const legacy = systemPrompt(LEGACY_QUESTIONS.find((q) => q.id === "single-latest-quarter")!, { today: "2026-12-07" }, "legacy-v0");
  assert.equal(legacy, "You are an equity research analyst at a long-only fund, answering a portfolio manager in chat. Search the web for the figures you need, and name the source of each. When you cannot find something the question asks, say so plainly. Do not state a figure you did not find.\n\nToday is 2026-12-07.");
  for (const prompt of [investor, legacy]) {
    assert.doesNotMatch(prompt, /on file|data below|Company data|\| ---/u, "no data brief, and nothing says there is one");
    assert.doesNotMatch(prompt, /\beval|\btest|\bscor|\bcompar|\bbenchmark|\bgrad|\brubric/iu);
  }
});

// A web search turn as the Messages API streams it: a line before the search, the search
// (its query streamed as JSON), its results, then the answer, one passage of it cited.
const CITATION = { type: "web_search_result_location", url: "https://investor.nvidia.com/q3", title: "NVIDIA Q3", encrypted_index: "ei", cited_text: "Revenue of $57.0 billion" };
const searchEvents = (stopReason: string) => [
  { type: "message_start", message: { model: "claude-sonnet-5-5", usage: { input_tokens: 2000, output_tokens: 1, server_tool_use: { web_search_requests: 0 } } } },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "I'll look up NVIDIA's latest quarter." } },
  { type: "content_block_stop", index: 0 },
  { type: "content_block_start", index: 1, content_block: { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: {} } },
  { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: "" } },
  { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: "{\"query\": \"NVIDIA Q3 FY2026" } },
  { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: " revenue\"}" } },
  { type: "content_block_stop", index: 1 },
  { type: "content_block_start", index: 2, content_block: { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [{ type: "web_search_result", url: CITATION.url, title: "NVIDIA Q3", encrypted_content: "enc", page_age: "November 19, 2025" }] } },
  { type: "content_block_stop", index: 2 },
  { type: "content_block_start", index: 3, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 3, delta: { type: "text_delta", text: "NVIDIA's revenue was " } },
  { type: "content_block_stop", index: 3 },
  { type: "content_block_start", index: 4, content_block: { type: "text", text: "", citations: [] } },
  { type: "content_block_delta", index: 4, delta: { type: "citations_delta", citation: CITATION } },
  { type: "content_block_delta", index: 4, delta: { type: "text_delta", text: "$57.0B" } },
  { type: "content_block_stop", index: 4 },
  { type: "content_block_start", index: 5, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 5, delta: { type: "text_delta", text: " in Q3 FY2026." } },
  { type: "content_block_stop", index: 5 },
  { type: "message_delta", delta: { stop_reason: stopReason }, usage: { input_tokens: 2000, output_tokens: 120, server_tool_use: { web_search_requests: 1 } } },
  { type: "message_stop" },
];
const searched = () => sse(...searchEvents("end_turn"));
// The API pauses a long turn after a search's results: the line before it, the search and its results.
const pausedSearch = () => { const events = searchEvents("pause_turn"); return sse(...events.slice(0, 11), ...events.slice(-2)); };

test("a streamed web search turn keeps its search, results and citations whole, and counts its searches", async () => {
  const result = await callMessages({}, { apiKey: "k", fetch: fakeFetch([() => new Response(searched())]).send });
  assert.ok(result.ok);
  assert.equal(result.text, "I'll look up NVIDIA's latest quarter.\n\nNVIDIA's revenue was $57.0B in Q3 FY2026.", "a search ends a paragraph; a cited passage doesn't");
  assert.deepEqual(result.content[1], { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "NVIDIA Q3 FY2026 revenue" } }, "its input parsed, so it can be sent back");
  assert.equal((result.content[2]!.content as Array<{ url: string }>)[0]!.url, CITATION.url);
  assert.deepEqual(result.content[4], { type: "text", text: "$57.0B", citations: [CITATION] });
  assert.deepEqual(result.usage, { input_tokens: 2000, output_tokens: 120, web_search_requests: 1 });
});

test("a web run searches with no data, continues a paused turn, records its searches and cites, and pairs blind", async () => {
  const dir = await mkdtemp(join(tmpdir(), "web-"));
  const bodies: Array<Record<string, any>> = [];
  // The drill's first turn is paused once mid-search; every other turn answers at once.
  const drill = sentBefore("multi-turn-thesis-drill");
  const call: CallMessages = async (body) => {
    bodies.push(body);
    return callMessages({}, { apiKey: "k", fetch: fakeFetch([() => new Response(bodies.length === drill + 1 ? pausedSearch() : searched())]).send });
  };
  const { record, file } = await runBare({ web: { maxUses: 3 }, call, dir, now: new Date("2026-12-07T15:00:00Z"), log: () => {} });
  const saved = readRunRecord(file) as typeof record;
  assert.deepEqual(saved, JSON.parse(JSON.stringify(record)));
  assert.equal(saved.arm, "web");
  assert.equal(saved.complete, true);
  assert.equal(saved.request.data_brief_sha256, null);
  assert.deepEqual(saved.request.tools, [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }]);
  assert.ok(!saved.request.not_sent.includes("tools") && saved.request.not_sent.includes("tool_choice"));
  assert.ok(bodies.every((body) => Object.keys(body).sort().join() === "max_tokens,messages,model,system,tools" && body.tools[0].max_uses === 3));
  assert.ok(bodies.every((body) => !body.system.includes(brief) && !body.system.includes("on file") && body.system.endsWith("Today is 2026-12-07.")), "no data brief");

  // The paused turn is sent back as it stands, then answered; the next turn follows it.
  assert.equal(bodies.length, QUESTIONS.flatMap((q) => q.turns).length + 1);
  const [paused, resumed, next] = [bodies[drill]!, bodies[drill + 1]!, bodies[drill + 2]!];
  assert.deepEqual(paused.messages.map((m: { role: string }) => m.role), ["user"]);
  assert.deepEqual(resumed.messages.map((m: { role: string }) => m.role), ["user", "assistant"]);
  assert.deepEqual(resumed.messages[1].content.map((block: { type: string }) => block.type), ["text", "server_tool_use", "web_search_tool_result"], "the paused turn's blocks");
  assert.deepEqual(next.messages.map((m: { role: string }) => m.role), ["user", "assistant", "user"]);
  assert.equal(next.messages[1].content.length, 9, "the answer is both calls' blocks");
  const drillTurn = saved.questions.find((q) => q.question.id === "multi-turn-thesis-drill")!.turns[0]!;
  assert.deepEqual(drillTurn.usage, { input_tokens: 4000, output_tokens: 240, llm_calls: 2 });
  assert.deepEqual([drillTurn.webSearches, drillTurn.citedUrls, drillTurn.stopReason], [2, [CITATION.url], "end_turn"]);
  const line = "I'll look up NVIDIA's latest quarter.";
  assert.deepEqual(drillTurn.blocks, [{ kind: "rich_text", segments: [{ type: "text", text: `${line}\n\n${line}\n\nNVIDIA's revenue was $57.0B in Q3 FY2026.` }] }]);
  const turns = saved.questions.flatMap((q) => q.turns);
  assert.ok(turns.every((turn) => turn.outcome === "completed" && turn.answeredBy === "anthropic/claude-sonnet-5-5" && turn.citedUrls?.length === 1));

  const app: RunRecord = {
    ...saved,
    questions: saved.questions.map((q) => ({ question: q.question, threadId: `t-${q.question.id}`, turns: q.turns.map((t) => ({ message: t.message, outcome: t.outcome, blocks: [{ kind: "rich_text", segments: [{ type: "text", text: "App answer." }] }], elapsedMs: 1, answeredBy: t.answeredBy })) })),
  };
  delete (app as Partial<typeof saved>).arm;
  delete (app as Partial<typeof saved>).request;
  const { packet, key } = buildPair(app, saved, 7, "2026-12-07T160000", { baseline: "app.run.json", candidate: file });
  assert.ok(Object.values(key.pairs).every((pair) => !pair.confounded), "one model answered both arms");
  assert.doesNotMatch(packet, /web_search|max_uses|citedUrls|webSearches|investor\.nvidia\.com|srvtoolu|pause_turn/u);
  assert.match(packet, /NVIDIA's revenue was \$57\.0B in Q3 FY2026\./u);
});

test("a web turn still paused after the last continuation is recorded as missing_answer and skips later turns", async () => {
  const dir = await mkdtemp(join(tmpdir(), "web-"));
  let calls = 0;
  const call: CallMessages = async () => (calls += 1, callMessages({}, { apiKey: "k", fetch: fakeFetch([() => new Response(pausedSearch())]).send }));
  const { record } = await runBare({ web: { maxUses: 5 }, suite: getEvalSuite("legacy-v0"), call, dir, now: new Date("2026-12-08T02:00:01Z"), log: () => {} });
  const first = record.questions[0]!.turns[0]!;
  // Only turn 1 of each question runs; follow-up turns after missing_answer are skipped.
  assert.equal(calls, LEGACY_QUESTIONS.length * (CONTINUATIONS + 1), "turn 1 of each question: one call and CONTINUATIONS more");
  assert.deepEqual([first.outcome, first.stopReason, first.answeredBy, first.usage?.llm_calls, first.webSearches], ["missing_answer", "pause_turn", null, CONTINUATIONS + 1, CONTINUATIONS + 1]);
  const multiTurn = record.questions.find((q) => q.turns.length > 1)!;
  assert.equal(multiTurn.turns[1]!.outcome, "skipped", "follow-up turns aren't sent after an unfinished paused turn");
});

test("the web arm dates 'Today is' by America/New_York trading session, not UTC, and keeps prior usage if a continuation fails", async () => {
  const dir = await mkdtemp(join(tmpdir(), "web-ny-"));
  const systems: string[] = [];
  let attempt = 0;
  const call: CallMessages = async (body) => {
    systems.push(body.system as string);
    attempt += 1;
    if (attempt === 1) return callMessages({}, { apiKey: "k", fetch: fakeFetch([() => new Response(pausedSearch())]).send });
    return { ok: false, outcome: "provider_error", status: 503, error: "overloaded" };
  };
  const singleQuestionSuite = { ...getEvalSuite("legacy-v0"), questions: [LEGACY_QUESTIONS[0]!] };
  // 2026-12-08T02:00:00Z is 2026-12-07 21:00 EST in America/New_York.
  const { record } = await runBare({ web: { maxUses: 5 }, suite: singleQuestionSuite, call, dir, now: new Date("2026-12-08T02:00:00Z"), log: () => {} });
  assert.ok(systems[0]!.endsWith("Today is 2026-12-07."), "late-evening UTC stays on the Eastern trading date");
  const turn = record.questions[0]!.turns[0]!;
  assert.equal(turn.outcome, "provider_error");
  assert.deepEqual(turn.usage, { input_tokens: 2000, output_tokens: 120, llm_calls: 1 }, "billed tokens from the paused call are kept");
  assert.equal(turn.webSearches, 1);
});
