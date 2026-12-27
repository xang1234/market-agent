// The prompt-cached analyst on Postgres: the golden dataset plus the dossier's
// synthetic NVIDIA rows, read at the golden cutoff, with scripted model replies
// that cite the tags the system prompt shows them. The last case runs a whole
// turn through the coordinator and the chat seal in strict mode.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";

import { bootstrapDatabase, connectedClient, connectedPool, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { LlmProviderError, type ControlledRouter, type LlmChatRequest, type LlmToolCall, type LlmUsage } from "../../llm/src/router.ts";
import { MemoryObjectStore, type ObjectStore } from "../../evidence/src/object-store.ts";
import { tenKAnalystSections } from "../../evidence/src/sec-10k-sections.ts";
import { hashJsonValue } from "../../observability/src/tool-call.ts";
import type { JsonObject } from "../../shared/src/json.ts";
import { cachedAnalystRunner, POD_IC_TOOLS, resolveAnalystReasoning, shippedCharts, tagValuation, TOOLS, type CachedAnalystDeps } from "../src/cached-analyst.ts";
import { AGENT_OPINION, conversationMessage, conversationText } from "../src/thread-context.ts";
import { buildDossierRichTextBlock, chartSeriesRefs } from "../src/citation-resolver.ts";
import { createChatCoordinator, type ChatAnalystAnswer, type ChatAnalystToolCall, type ChatTurnRunContext } from "../src/coordinator.ts";
import { buildTurnDossier } from "../src/dossier.ts";
import { loadTurnDossier } from "../src/dossier-loaders.ts";
import type { ChatSubjectPreResolution } from "../src/subjects.ts";
import { AMD, NVDA, OTHER_USER, seedNvdaRows, USER_ID } from "./dossier-db-fixtures.ts";
import { AS_OF, ytdChart, ytdCompany } from "./dossier-fixtures.ts";
import { RISKS_2026, tenKHtml } from "./filing-text-fixtures.ts";
import { GOLDEN_AS_OF, seedGoldenDataset } from "./golden/dataset.ts";

type Reply = { text?: string; chunks?: string[]; toolCalls?: LlmToolCall[]; truncated?: boolean; deployment?: { channel: string; model: string } };
type Step = (request: LlmChatRequest) => Reply;

const USAGE: LlmUsage = { inputTokens: 12_000, outputTokens: 600, totalTokens: 12_600, cacheReadTokens: 0, cacheWriteTokens: 11_000 };
const CACHED: LlmUsage = { inputTokens: 13_000, outputTokens: 400, totalTokens: 13_400, cacheReadTokens: 11_000, cacheWriteTokens: 1_500 };

function scripted(steps: ReadonlyArray<Step>): ControlledRouter & { sent: LlmChatRequest[] } {
  const sent: LlmChatRequest[] = [];
  return {
    sent,
    complete: async (request, controls) => {
      sent.push(request);
      const step = steps[sent.length - 1];
      if (!step) throw new Error(`no reply scripted for call ${sent.length}`);
      const reply = step(request);
      for (const chunk of reply.chunks ?? []) controls?.onTextDelta?.(chunk);
      return { text: reply.text ?? reply.chunks?.join("") ?? "", ...(reply.toolCalls ? { toolCalls: reply.toolCalls } : {}), ...(reply.truncated ? { truncated: true } : {}), usage: sent.length === 1 ? USAGE : CACHED, deployment: reply.deployment ?? { channel: "anthropic", model: "claude-sonnet-5-5" } };
    },
  };
}

const call = (name: string, args: Record<string, unknown>): LlmToolCall => ({ id: `call-${randomUUID()}`, name, arguments: args as LlmToolCall["arguments"] });
const system = (request: LlmChatRequest) => request.messages[0]!.content;
const toolResult = (request: LlmChatRequest, name: string) => {
  const found = request.messages.find((message) => message.role === "toolResult" && message.toolName === name);
  assert.ok(found, `the request carries ${name}'s result`);
  return found.content;
};
// The first "<value> [<tag>]" after a label, as the dossier prints it.
const tagged = (text: string, label: RegExp): { value: string; tag: string } => {
  const match = new RegExp(`${label.source}.*?([-+$\\d.,]+[%BMTx]?) \\[([FDCP]\\d+)\\]`, "u").exec(text);
  assert.ok(match, `the text tags ${label}`);
  return { value: match[1]!, tag: match[2]! };
};
const quoted = (text: string, start: string): string => {
  const match = new RegExp(`"${start}[^"]*" \\[(C\\d+)\\]`, "u").exec(text);
  assert.ok(match, `the text quotes "${start}…"`);
  return match[1]!;
};
// A rerun at 12%, 10% growth and a 20x exit, and an answer that misstates its value per share beside the cell's own tag.
const RERUN = { tickers_or_issuers: ["NVDA"], growth_rates: [0.1], exit_multiples: [20], required_return: 0.12 };
const RERUN_LEAD = "At 12% required return, 10% growth and 20x exit the model gives";
type RerunCell = { value_per_share: string; value_per_share_tag: string; margin_of_safety_tag: string };
type RerunScenario = { required_growth_tag: string; base_rate: { kind: string; share?: string }; base_rate_tag?: string; terminal_growth: string; terminal_growth_tag: string };
type Rerun = { companies: Array<{ todays_multiple: string; at_todays_multiple: RerunScenario; at_exit_multiples: Array<RerunScenario>; sensitivity: { cells: RerunCell[][] } }> };
const rerunCell = (result: unknown) => (result as Rerun).companies[0]!.sensitivity.cells[0]![0]!;
const misstatedRerun = (args: Record<string, unknown> = RERUN, written = "$93.50") => scripted([
  () => ({ toolCalls: [call("compute_valuation", args)] }),
  (request) => ({ text: `${RERUN_LEAD} ${written} per share [${rerunCell(JSON.parse(toolResult(request, "compute_valuation"))).value_per_share_tag}].` }),
]);
// Every figure the tool computed in a result: the paths to its shown and exact values.
const figurePaths = (value: unknown, path: ReadonlyArray<string> = []): string[][] =>
  typeof value !== "object" || value === null
    ? []
    : Object.entries(value).flatMap(([key, item]) => (/^(?:required_growth|terminal_growth|value_per_share|margin_of_safety|share)(?:_exact)?$/u.test(key) && typeof item === "string" ? [[...path, key]] : figurePaths(item, [...path, key])));
const withFigure = (result: JsonObject, path: ReadonlyArray<string>, text: string): JsonObject => {
  const copy = structuredClone(result);
  const parent = path.slice(0, -1).reduce<Record<string, unknown>>((at, key) => at[key] as Record<string, unknown>, copy);
  parent[path.at(-1)!] = text;
  return copy;
};
const maxId = (text: string, prefix: string) => Math.max(0, ...[...text.matchAll(new RegExp(`\\[${prefix}(\\d+)\\]`, "gu"))].map((match) => Number(match[1])));

type Segment = { type: string; text?: string; ref_kind?: string; ref_id?: string; format?: string };
const segmentsOf = (block: Record<string, unknown>) => block.segments as Segment[];
const prose = (block: Record<string, unknown>) => segmentsOf(block).map((segment) => segment.text ?? segment.format ?? "").join("");
const shownLive = (events: ReadonlyArray<Record<string, unknown>>, blockId: unknown) => events
  .filter((event) => event.type === "block.delta" && event.block_id === blockId)
  .reduce((text, event) => {
    const delta = event.delta as { reset?: true; segment?: { text: string } };
    return delta.reset ? "" : text + delta.segment!.text;
  }, "");

const resolved = (mention: string, id: string, ticker: string) => ({
  status: "resolved", input_text: mention, subject_ref: { kind: "issuer", id }, display_label: ticker, handoff: { display_labels: { ticker } },
}) as unknown as ChatSubjectPreResolution;
const resolveMention = async (mention: string): Promise<ChatSubjectPreResolution> => {
  const known: Record<string, [string, string]> = { NVDA: [NVDA, "NVDA"], AMD: [AMD, "AMD"] };
  const hit = known[mention.trim().toUpperCase()];
  return hit ? resolved(mention, hit[0], hit[1]) : { status: "not_found", input_text: mention } as unknown as ChatSubjectPreResolution;
};

test("the prompt-cached analyst", { skip: !dockerAvailable(), timeout: 300_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "chat-cached-analyst");
  const client = await connectedClient(t, databaseUrl);
  for (const [id, email] of [[USER_ID, "cached@chat.example.test"], [OTHER_USER, "other@chat.example.test"]]) {
    await client.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  await seedGoldenDataset(client);
  await seedNvdaRows(client);
  const pool = await connectedPool(t, databaseUrl);

  const logged: ChatAnalystToolCall[] = [];
  const agentOf = (router: ControlledRouter, extra: Partial<CachedAnalystDeps> = {}) => cachedAnalystRunner({
    db: () => pool,
    resolveMention,
    router: async () => router,
    asOf: () => GOLDEN_AS_OF,
    frozenPrices: true,
    logToolCalls: async (_threadId, calls) => {
      logged.push(...calls);
    },
    ...extra,
  });
  const resolvedIn = async (question: string) => (await Promise.all(["NVDA", "AMD"].filter((ticker) => question.includes(ticker)).map(resolveMention))) as never;
  const ask = async (router: ControlledRouter, question: string, liveProse = false, extra: Partial<CachedAnalystDeps> = {}) => {
    logged.length = 0;
    const events: Array<Record<string, unknown>> = [];
    const context: ChatTurnRunContext = {
      threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: question, subjectPreResolutions: await resolvedIn(question), liveProse,
      emit: (type, payload) => {
        events.push({ type, ...payload });
        return { type } as never;
      },
    };
    const result = await agentOf(router, extra)(context);
    assert.ok(result !== null && typeof result === "object", `the agent answered: ${String(result)}`);
    return { result: result as ChatAnalystAnswer, events };
  };

  await t.test("a dossier that holds the answer is answered in one cached call, prose first, its figures and quote clickable", async () => {
    const router = scripted([(request) => {
      const prompt = system(request);
      const revenue = tagged(prompt, /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
      const growth = tagged(prompt, /FCF growth the price requires/u);
      const competition = quoted(prompt, "We compete with AMD");
      return { text: `**Verdict / Trade-off:** NVDA's latest quarterly revenue was ${revenue.value} [${revenue.tag}], and the price requires ${growth.value} [${growth.tag}] FCF growth a year.\n\nIts 10-K says: [${competition}]` };
    }]);
    const { result, events } = await ask(router, "How does NVDA look on valuation?");
    assert.equal(router.sent.length, 1);
    const [request] = router.sent;
    assert.equal(request!.cacheRetention, "short");
    assert.equal(request!.reasoning, "medium");
    assert.equal(request!.maxTokens, 16384);
    assert.deepEqual(request!.tools!.map((tool) => tool.name), TOOLS.map((tool) => tool.name));
    assert.match(system(request!), /Verdict \/ Trade-off[\s\S]*# Company dossier, as of/u, "the instructions lead, then the dossier");
    const instructions = system(request!).split("# Company dossier")[0]!;
    for (const [rule, why] of [
      [/On an investment, valuation or comparison question, lead with a clear \*\*Verdict \/ Trade-off\*\*/u, "the buy-side verdict stays for investment questions"],
      [/A pure factual lookup .*gets a direct answer with cited figures: no \*\*Verdict \/ Trade-off\*\* and no bull or bear case\./u, "a factual lookup skips the forced verdict"],
      [/leave a multiple or the reverse DCF uncomputed, abstain from a valuation call: name each missing input, never estimate the multiple or treat net income as FCF/u, "missing valuation inputs abstain"],
      [/^- When only an approximate valuation is on file, use it, call it approximate, and judge on the end with debt counted at its widest\. If that end is not computed, say the valuation is incomplete and name the open line, rather than reading the narrower end as the answer\. If that end is marked loose \(at most total liabilities\), it decides nothing: say the Call is undecided, never PASS on that end, and do not read the narrower end as the answer\.$/mu, "an approximate valuation is judged on its conservative end and called approximate, and a loose end decides nothing"],
      [/cite at least one active warning on file: .*implied perpetual growth above the 4% long-run cap.*a 10-K risk claim, or a guidance miss\./u, "an active warning, risk or miss is cited"],
    ] as const) assert.match(instructions, rule, why);
    assert.deepEqual(request!.messages.map((message) => message.role), ["system", "user"]);

    assert.equal(result.blocks[0]!.kind, "rich_text", "the prose comes first");
    assert.equal(result.blocks.filter((block) => block.kind === "financial_answer").length, 0);
    assert.deepEqual(result.blocks.map((block) => block.kind), ["rich_text", "metric_row"], "no chart for a question about valuation that cites none; the company's key figures follow the prose");
    const refs = segmentsOf(result.blocks[0]!).filter((segment) => segment.type === "ref");
    assert.deepEqual(refs.map((segment) => segment.ref_kind), ["fact", "claim"], "the reverse DCF rests on no one filed fact, so its growth shows as text");
    assert.ok(segmentsOf(result.blocks[0]!).every((segment) => !segment.text?.includes("[")), "no raw tag is left");
    assert.deepEqual(result.answer_usage, { input_tokens: 12_000, output_tokens: 600, cache_read_tokens: 0, cache_write_tokens: 11_000, llm_calls: 1 });
    assert.equal(result.answered_by, "anthropic/claude-sonnet-5-5");

    assert.deepEqual(logged.map((entry) => [entry.tool_name, entry.status]), [["load_company_dossier", "ok"]]);
    assert.deepEqual(result.blocks[0]!.tool_call_ids, [logged[0]!.tool_call_id], "the seal has an ok logged call to rest on");
    assert.deepEqual((logged[0]!.result as { companies: string[] }).companies, ["NVDA"]);
    assert.deepEqual(events.filter((event) => event.type === "tool.started" || event.type === "tool.completed").map((event) => [event.type, event.tool_name, event.status ?? null]), [
      ["tool.started", "load_company_dossier", null],
      ["tool.completed", "load_company_dossier", "ok"],
    ]);
  });

  await t.test("a follow-up 30 seconds later with a note of its own sends the first turn's system prompt and tools byte for byte", async () => {
    const answer = (request: LlmChatRequest): Reply => {
      const revenue = tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
      return { text: `Revenue was ${revenue.value} [${revenue.tag}].` };
    };
    const [first, second] = [scripted([answer]), scripted([answer])];
    const [opening, followUp] = ["How does NVDA look on valuation?", "And NVDA versus ZZZQ?"];
    const threadId = randomUUID();
    const turn = async (question: string): Promise<ChatTurnRunContext> => ({
      threadId, runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: question, subjectPreResolutions: await resolvedIn(question),
      emit: () => ({ type: "noop" } as never),
    });
    const at = (ms: number) => () => new Date(Date.parse(GOLDEN_AS_OF) + ms).toISOString();
    await agentOf(first, { asOf: at(0) })(await turn(opening));
    const earlier = [{ role: "user", text: opening }, { role: "assistant", text: "Revenue was up." }, { role: "user", text: followUp }];
    await agentOf(second, { asOf: at(30_000), conversation: async () => earlier })({ ...await turn(followUp), unresolvedMentions: ["ZZZQ"] });

    const [one, two] = [first.sent[0]!, second.sent[0]!];
    assert.equal(system(two), system(one), "the same system prompt, so the provider's cache holds");
    assert.deepEqual(two.tools, one.tools);
    assert.equal(two.cacheRetention, "short");
    assert.deepEqual(two.messages.slice(1), [
      { role: "user", content: opening },
      { role: "assistant", content: "Revenue was up." },
      { role: "user", content: `${followUp}\n\nNote for this turn: No company matched ZZZQ.` },
    ], "the turn's note rides on its own question, which is sent once");
  });

  await t.test("tools add a peer, a valuation and a chart over several cached steps, the same prefix each time, ids never reused", async () => {
    const router = scripted([
      () => ({ toolCalls: [call("compute_valuation", { tickers_or_issuers: ["NVDA"], exit_multiples: [15, 20], required_return: 0.12 }), call("get_company_dossier", { company: "AMD" })] }),
      () => ({
        toolCalls: [
          call("get_price_performance", { companies: ["NVDA", "AMD"], period: "ytd" }),
          call("get_insider_trades", { company: "NVDA" }),
          call("get_material_events", { company: "NVDA" }),
          call("search_filings", { company: "NVDA", query: "10-K" }),
          call("get_peer_set", { company: "NVDA" }),
        ],
      }),
      (request) => {
        const amd = tagged(toolResult(request, "get_company_dossier"), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
        const returns = JSON.parse(toolResult(request, "get_price_performance")) as { figures: Array<{ company: string; metric: string; value: string; tag: string }> };
        const nvdaReturn = returns.figures.find((figure) => figure.company === "NVDA" && figure.metric === "Price return")!;
        const valuation = JSON.parse(toolResult(request, "compute_valuation")) as { companies: Array<{ status: string; required_return: string }> };
        assert.equal(valuation.companies[0]!.status, "ok");
        const event = JSON.parse(toolResult(request, "get_material_events")) as { events: Array<{ tag: string }> };
        return { text: `AMD's latest quarterly revenue was ${amd.value} [${amd.tag}]. NVDA is ${nvdaReturn.value} [${nvdaReturn.tag}] this year, at a ${valuation.companies[0]!.required_return} hurdle. An 8-K reported: [${event.events[0]!.tag}]` };
      },
    ]);
    const { result } = await ask(router, "Is NVDA a better buy than its peers?");
    assert.equal(router.sent.length, 3);
    assert.equal(result.answer_usage?.llm_calls, 3);
    assert.deepEqual(result.answer_usage, { input_tokens: 38_000, output_tokens: 1_400, cache_read_tokens: 22_000, cache_write_tokens: 14_000, llm_calls: 3 });
    for (const request of router.sent.slice(1)) {
      assert.deepEqual(request.tools, router.sent[0]!.tools, "the same tools on every call");
      assert.equal(system(request), system(router.sent[0]!), "the same system prompt on every call");
    }

    const initial = system(router.sent[0]!);
    const amdSection = toolResult(router.sent[2]!, "get_company_dossier");
    assert.match(amdSection, /## AMD/u);
    assert.match(amdSection, /## Side-by-side comparison/u);
    assert.match(amdSection, /Fiscal calendars differ:/u);
    // Past the header, whose citation example is [F1].
    const amdOnly = amdSection.slice(amdSection.indexOf("## AMD"), amdSection.indexOf("## Side-by-side comparison"));
    const amdFacts = [...amdOnly.matchAll(/\[(F\d+)\]/gu)].map((match) => Number(match[1]!.slice(1)));
    assert.ok(amdFacts.length > 0 && amdFacts.every((id) => id > maxId(initial, "F")), "the peer's ids follow every id the model was shown");
    const comparisonPart = amdSection.slice(amdSection.indexOf("## Side-by-side comparison"));
    const spreadIds = [...comparisonPart.matchAll(/spread \([^)]+\): [^\n]+\[(D\d+)\]/gu)].map((match) => Number(match[1]!.slice(1)));
    assert.ok(spreadIds.length > 0 && spreadIds.every((id) => id > maxId(initial, "D")), "newly minted comparison spreads follow every earlier derived id");

    assert.deepEqual(logged.map((entry) => entry.tool_name), [
      "load_company_dossier", "compute_valuation", "get_company_dossier",
      "get_price_performance", "get_insider_trades", "get_material_events", "search_filings", "get_peer_set",
    ], "the dossier and seven tool calls, past the old cap of four, logged in the order asked");
    assert.equal(new Set(logged.map((entry) => entry.tool_call_id)).size, 8);
    assert.ok(logged.every((entry) => entry.status === "ok"), JSON.stringify(logged.map((entry) => [entry.tool_name, entry.status, entry.result])));

    const [card, ...rest] = result.blocks;
    const charts = rest.filter((block) => block.kind === "perf_comparison");
    assert.equal(charts.length, 1, "the tool's chart; the dossier's own, neither cited nor asked about, stays out");
    const series = segmentsOf(card!).find((segment) => segment.ref_kind === "series");
    assert.ok(series && chartSeriesRefs(charts).has(series.ref_id!), "the return's chip is a line of a chart the message ships");
    assert.ok(rest.some((block) => block.kind !== "perf_comparison"), "the charts' disclosure ships beside them");
    assert.deepEqual(segmentsOf(card!).filter((segment) => segment.type === "ref").map((segment) => segment.ref_kind), ["fact", "series", "claim"]);
  });

  await t.test("search_filings quotes the stored claims a query names, by tag, known at the cutoff; without a query it reads the latest 10-K", async () => {
    type Found = { status: string; claims: Array<{ tag: string; text: string; period: string; predicate?: string; url?: string }> };
    const asked = { search: call("search_filings", { company: "NVDA", query: "third-party FOUNDRIES" }), latest: call("search_filings", { company: "NVDA" }) };
    const results: Record<string, Found> = {};
    const router = scripted([
      () => ({ toolCalls: [asked.search, asked.latest] }),
      (request) => {
        for (const [key, toolCall] of Object.entries(asked)) {
          results[key] = JSON.parse(request.messages.find((message) => message.role === "toolResult" && message.toolCallId === toolCall.id)!.content);
        }
        return { text: `Its 10-K warns: [${results.search!.claims[0]!.tag}]` };
      },
    ]);
    const { result } = await ask(router, "What does NVDA say about its foundries?");
    assert.deepEqual(results.search!.claims.map(({ text, period, predicate, url }) => ({ text, period, predicate, url })), [
      { text: "We depend on third-party foundries to manufacture our products.", period: "10-K filed 2026-02-26", predicate: "risk.factor", url: "https://www.sec.gov/nvda-10k-fy2026" },
    ]);
    assert.match(results.search!.claims[0]!.tag, /^C\d+$/u);
    const { rows: [foundries] } = await client.query<{ claim_id: string }>(`select claim_id::text as claim_id from claims where text_canonical = 'We depend on third-party foundries to manufacture our products.'`);
    assert.deepEqual(segmentsOf(result.blocks[0]!).filter((segment) => segment.type === "ref").map((segment) => [segment.ref_kind, segment.ref_id]), [["claim", foundries!.claim_id]]);
    assert.ok(results.latest!.claims.some((claim) => claim.text === "We compete with AMD and Intel in data center accelerators."), "without a query, the latest 10-K's claims as before");

    const early = scripted([
      () => ({ toolCalls: [call("search_filings", { company: "NVDA", query: "foundries" })] }),
      (request) => {
        results.early = JSON.parse(toolResult(request, "search_filings"));
        return { text: "Nothing on file yet." };
      },
    ]);
    await ask(early, "What did NVDA say about its foundries?", false, { asOf: () => "2026-02-27T00:00:00.000Z" });
    assert.equal(results.early!.status, "not_on_file", "the 10-K's claims were written after that cutoff");

    let padded: { status: string; query?: string; documents?: Array<{ title: string | null }> } | undefined;
    const trimmedRouter = scripted([
      () => ({ toolCalls: [call("search_filings", { company: "NVDA", query: " 10-K " })] }),
      (request) => {
        padded = JSON.parse(toolResult(request, "search_filings"));
        return { text: "Found the 10-K filing." };
      },
    ]);
    await ask(trimmedRouter, "Find NVDA's 10-K.", false);
    assert.equal(padded?.status, "ok", "leading and trailing spaces in query are trimmed for title search");
    assert.equal(padded?.query, "10-K");
    assert.ok((padded?.documents?.length ?? 0) > 0);
  });

  await t.test("search_filings searches the latest stored 10-K's text, each passage a verbatim slice with its document and source ids; unread or unstored text says so plainly", async (st) => {
    type Passage = { document_id: string; source_id: string; form: string; filed_on: string; section: string; start_offset: number; end_offset: number; quote: string };
    type Searched = { status: string; reason?: string; passages?: Passage[]; full_text_notes?: string[] };
    const { rows: [tenK] } = await client.query<{ document_id: string; source_id: string; filed_on: string }>(
      `select d.document_id::text as document_id, d.source_id::text as source_id, to_char(d.published_at at time zone 'UTC', 'YYYY-MM-DD') as filed_on
         from documents d join mentions m on m.document_id = d.document_id
        where m.subject_id = $1::uuid and d.title = '10-K' and d.published_at <= $2::timestamptz order by d.published_at desc limit 1`,
      [NVDA, GOLDEN_AS_OF],
    );
    const html = tenKHtml(RISKS_2026);
    const store = new MemoryObjectStore();
    const { blob } = await store.put(new TextEncoder().encode(html));
    const { rows: [{ previous }] } = await client.query<{ previous: string }>(`select raw_blob_id as previous from documents where document_id = $1::uuid`, [tenK!.document_id]);
    await client.query(`update documents set raw_blob_id = $2 where document_id = $1::uuid`, [tenK!.document_id, blob.raw_blob_id]);
    st.after(() => client.query(`update documents set raw_blob_id = $2 where document_id = $1::uuid`, [tenK!.document_id, previous]));

    const results: Record<string, Searched> = {};
    const asked = {
      risks: call("search_filings", { company: "NVDA", query: "wafer capacity constraints", section: "risk_factors", form: "10-K" }),
      amd: call("search_filings", { company: "AMD", query: "wafer capacity" }),
      amdNotes: call("get_filing_disclosures", { company: "AMD" }),
      nvdaNotes: call("get_filing_disclosures", { company: "NVDA" }),
      sectionOnly: call("search_filings", { company: "NVDA", section: "risk_factors" }),
      formOnly: call("search_filings", { company: "NVDA", form: "10-Q" }),
    };
    const router = (extra: string) => scripted([
      () => ({ toolCalls: Object.values(asked) }),
      (request) => {
        for (const [key, toolCall] of Object.entries(asked)) results[`${key}${extra}`] = JSON.parse(request.messages.find((message) => message.role === "toolResult" && message.toolCallId === toolCall.id)!.content);
        return { text: "Its 10-K names foundry capacity as a supply risk." };
      },
    ]);
    const gets = new Map<string, number>();
    const counting: ObjectStore = { put: (bytes) => store.put(bytes), has: (id) => store.has(id), delete: (id) => store.delete(id), get: (id) => {
      gets.set(id, (gets.get(id) ?? 0) + 1);
      return store.get(id);
    } };
    await ask(router(""), "What does NVDA's 10-K say about wafer capacity?", false, { objectStore: counting });
    assert.equal(gets.get(blob.raw_blob_id), 1, "two tools reading one filing in a turn read it from the store once");
    assert.ok([...gets.values()].every((count) => count === 1), JSON.stringify([...gets]));
    assert.equal(results.sectionOnly!.status, "invalid_arguments", "a section filters a full-text query, so it needs one");
    assert.equal(results.formOnly!.status, "invalid_arguments", "a form filters a full-text query, so it needs one");
    const section = tenKAnalystSections(html)["1A"];
    assert.ok(!("error" in section));
    const passages = results.risks!.passages!;
    assert.ok(passages.length > 0, JSON.stringify(results.risks));
    for (const passage of passages) {
      assert.equal(passage.quote, section.text.slice(passage.start_offset, passage.end_offset));
      assert.deepEqual([passage.document_id, passage.source_id, passage.form, passage.filed_on, passage.section], [tenK!.document_id, tenK!.source_id, "10-K", tenK!.filed_on, "risk_factors"]);
    }
    assert.deepEqual(results.amd, { status: "not_on_file", company: "AMD", query: "wafer capacity", reason: "no stored filing title matches the query phrase and no extracted claim holds every query word. no 10-K or 10-Q of AMD is stored, so no full text was searched; filings are not fetched from SEC here" } as unknown as Searched);
    assert.deepEqual(results.amdNotes, { status: "not_on_file", company: "AMD", reason: "no 10-K of AMD is stored; filings are not fetched from SEC here" } as unknown as Searched);

    // No object store: the text is unread, and the answer says so rather than that the filing holds nothing.
    await ask(router(":none"), "What does NVDA's 10-K say about wafer capacity?");
    assert.equal(results["risks:none"]!.status, "not_on_file", "no store is a known limit, kept as its reason");
    assert.match(results["risks:none"]!.reason!, /the 10-K filed \d{4}-\d{2}-\d{2} was not read: chat has no object store configured/u);
    assert.doesNotMatch(results["risks:none"]!.reason!, /no passage/u, "no text was read, so none is said to lack a query word");

    // The store fails: the read failed, and neither tool answers that the filing holds nothing.
    const down: ObjectStore = { ...counting, get: async () => { throw new Error("connect ECONNREFUSED 127.0.0.1:9000"); } };
    await ask(router(":down"), "What does NVDA's 10-K say about wafer capacity?", false, { objectStore: down });
    for (const key of ["risks:down", "nvdaNotes:down"]) {
      const failed = results[key] as Searched & { filings?: Array<{ form: string; filed_on: string; reason: string }> };
      assert.equal(failed.status, "read_failed", JSON.stringify(failed));
      assert.ok(failed.filings!.some((filing) => filing.form === "10-K" && filing.filed_on === tenK!.filed_on && /the object store read failed \(connect ECONNREFUSED/u.test(filing.reason)), JSON.stringify(failed));
    }
  });

  await t.test("search_filings reads each stored filing as itself, though two share one blob, and with a section and no form reads only the forms holding it", async (st) => {
    type Searched = { status: string; passages?: Array<{ document_id: string; form: string; section: string; start_offset: number }> };
    const { rows: [tenK] } = await client.query<{ document_id: string; previous: string }>(
      `select d.document_id::text as document_id, d.raw_blob_id as previous
         from documents d join mentions m on m.document_id = d.document_id
        where m.subject_id = $1::uuid and d.title = '10-K' and d.published_at <= $2::timestamptz order by d.published_at desc limit 1`,
      [NVDA, GOLDEN_AS_OF],
    );
    const store = new MemoryObjectStore();
    const { blob } = await store.put(new TextEncoder().encode(tenKHtml(RISKS_2026)));
    await client.query(`update documents set raw_blob_id = $2 where document_id = $1::uuid`, [tenK!.document_id, blob.raw_blob_id]);
    // A 10-Q of NVDA beside it, whose bytes are not in the store.
    const tenQ = randomUUID();
    await client.query(
      `insert into documents select (jsonb_populate_record(null::documents, to_jsonb(d) || jsonb_build_object(
         'document_id', $2::text, 'title', '10-Q', 'provider_doc_id', d.provider_doc_id || '-q', 'content_hash', d.content_hash || '-q', 'raw_blob_id', 'sha256:' || repeat('a', 64)))).*
         from documents d where d.document_id = $1::uuid`,
      [tenK!.document_id, tenQ],
    );
    await client.query(
      `insert into mentions select (jsonb_populate_record(null::mentions, to_jsonb(m) || jsonb_build_object('mention_id', gen_random_uuid()::text, 'document_id', $2::text))).*
         from mentions m where m.document_id = $1::uuid`,
      [tenK!.document_id, tenQ],
    );
    st.after(async () => {
      await client.query(`delete from mentions where document_id = $1::uuid`, [tenQ]);
      await client.query(`delete from documents where document_id = $1::uuid`, [tenQ]);
      await client.query(`update documents set raw_blob_id = $2 where document_id = $1::uuid`, [tenK!.document_id, tenK!.previous]);
    });

    const results: Record<string, Searched> = {};
    const asked = {
      business: call("search_filings", { company: "NVDA", query: "zeppelin", section: "business" }),
      all: call("search_filings", { company: "NVDA", query: "wafer capacity constraints" }),
    };
    const router = (extra: string) => scripted([
      () => ({ toolCalls: Object.values(asked) }),
      (request) => {
        for (const [key, toolCall] of Object.entries(asked)) results[`${key}${extra}`] = JSON.parse(request.messages.find((message) => message.role === "toolResult" && message.toolCallId === toolCall.id)!.content);
        return { text: "Its 10-K names foundry capacity as a supply risk." };
      },
    ]);
    await ask(router(""), "What does NVDA's 10-K say about wafer capacity?", false, { objectStore: store });
    assert.equal(results.business!.status, "not_on_file", `a 10-Q has no business section, so its failed read decides nothing: ${JSON.stringify(results.business)}`);

    // The 10-Q's bytes are the 10-K's: each filing is still read and cited as itself.
    await client.query(`update documents set raw_blob_id = $2 where document_id = $1::uuid`, [tenQ, blob.raw_blob_id]);
    await ask(router(":shared"), "What does NVDA's 10-K say about wafer capacity?", false, { objectStore: store });
    const passages = results["all:shared"]!.passages ?? [];
    assert.ok(passages.some((passage) => passage.document_id === tenK!.document_id), JSON.stringify(results["all:shared"]));
    assert.ok(passages.every((passage) => (passage.document_id === tenQ) === (passage.form === "10-Q")), JSON.stringify(passages));
    assert.equal(new Set(passages.map((passage) => `${passage.document_id}:${passage.section}:${passage.start_offset}`)).size, passages.length, "no passage is the other filing's, twice");
  });

  const nvdaInputsRestOn = async () => {
    const dossier = await loadTurnDossier(pool, { issuer_ids: [NVDA], as_of: GOLDEN_AS_OF, user_id: USER_ID, snapshot_id: randomUUID(), frozen_prices: true });
    const valuation = dossier.companies[0]!.valuation;
    assert.ok(valuation.status === "ok" && valuation.data.provenance);
    return valuation.data.provenance;
  };

  await t.test("a valuation rerun tags each figure it computes, a wrong figure beside a tag shows the cell's value, and the logged result hashes every figure deterministically (#918)", async () => {
    const router = misstatedRerun();
    const { result } = await ask(router, "Run NVDA at 12% required return, 10% growth and a 20x exit.");
    const shown = JSON.parse(toolResult(router.sent[1]!, "compute_valuation")) as JsonObject;
    const nvda = (shown as unknown as Rerun).companies[0]!;
    const cell = rerunCell(shown);
    for (const tag of [nvda.at_todays_multiple.required_growth_tag, nvda.at_todays_multiple.base_rate_tag!, nvda.at_todays_multiple.terminal_growth_tag, nvda.at_exit_multiples[0]!.required_growth_tag, nvda.at_exit_multiples[0]!.terminal_growth_tag, cell.value_per_share_tag, cell.margin_of_safety_tag]) {
      assert.match(tag, /^D\d+$/u);
    }
    assert.equal(prose(result.blocks[0]!), `${RERUN_LEAD} ${cell.value_per_share} per share.`, "the cell's value replaces the misstated one");
    const restsOn = await nvdaInputsRestOn();
    assert.deepEqual([result.blocks[0]!.provenance_fact_refs, result.blocks[0]!.source_refs], [restsOn.operand_fact_ids, restsOn.source_ids], "the block seals the facts and sources the inputs rest on");

    const valuation = logged.find((entry) => entry.tool_name === "compute_valuation")!;
    assert.doesNotMatch(JSON.stringify(valuation.result), /_tag"/u, "the logged payload omits ephemeral turn tag numbers");
    const hash = hashJsonValue(valuation.result!);
    assert.notEqual(hash, hashJsonValue({ status: "ok" }));
    const paths = figurePaths(valuation.result);
    assert.ok(paths.length >= 8, JSON.stringify(paths));
    for (const path of paths) assert.notEqual(hashJsonValue(withFigure(valuation.result as JsonObject, path, "999.99")), hash, `${path.join(".")} is hashed`);

    // Two identical reruns within one turn get distinct tags and identical result hashes.
    const repeated = scripted([
      () => ({ toolCalls: [call("compute_valuation", RERUN), call("compute_valuation", RERUN)] }),
      (request) => {
        const results = request.messages.filter((message) => message.role === "toolResult" && message.toolName === "compute_valuation").map((message) => JSON.parse(message.content) as Rerun);
        assert.equal(results.length, 2);
        const [first, second] = results.map((entry) => rerunCell(entry));
        assert.notEqual(first!.value_per_share_tag, second!.value_per_share_tag, "parallel reruns in one turn mint distinct tags");
        return { text: `${RERUN_LEAD} ${first!.value_per_share} per share [${first!.value_per_share_tag}].` };
      },
    ]);
    await ask(repeated, "Run NVDA at 12% required return, 10% growth and a 20x exit.");
    const repeatedCalls = logged.filter((entry) => entry.tool_name === "compute_valuation");
    assert.equal(repeatedCalls.length, 2);
    assert.equal(hashJsonValue(repeatedCalls[0]!.result!), hash, "the same rerun logs the same hash");
    assert.equal(hashJsonValue(repeatedCalls[1]!.result!), hash, "a second identical rerun in the same turn logs the same hash despite advancing tag numbers");

    await ask(misstatedRerun({ ...RERUN, growth_rates: [0.11] }), "Run NVDA at 12% required return, 11% growth and a 20x exit.");
    assert.notEqual(hashJsonValue(logged.find((entry) => entry.tool_name === "compute_valuation")!.result!), hash, "another growth rate logs another hash");
  });

  await t.test("citing a valuation rerun's base_rate_tag seals the annual revenue fact, its binding, its distinct source, and scenario assumptions (#918)", async (st) => {
    const previous = process.env.CHAT_DATABASE_URL;
    process.env.CHAT_DATABASE_URL = databaseUrl;
    const runtime = await import("../src/local-runtime.ts");
    st.after(async () => {
      await runtime.closeLocalRuntimePoolForTests();
      if (previous === undefined) delete process.env.CHAT_DATABASE_URL;
      else process.env.CHAT_DATABASE_URL = previous;
    });

    const { rows: [revenueFact] } = await client.query<{ fact_id: string; source_id: string }>(
      `select f.fact_id::text as fact_id, f.source_id::text as source_id
         from facts f
         join metrics m on m.metric_id = f.metric_id
        where f.subject_kind = 'issuer'
          and f.subject_id = $1::uuid
          and m.metric_key = 'revenue'
          and f.period_kind = 'fiscal_y'
        order by f.period_end desc
        limit 1`,
      [NVDA],
    );
    assert.ok(revenueFact, "NVDA annual revenue fact is in Postgres");
    const valuationOnly = await nvdaInputsRestOn();
    assert.ok(!valuationOnly.operand_fact_ids.includes(revenueFact.fact_id), "revenue is outside the non-base-rate valuation operands");
    assert.ok(!valuationOnly.source_ids.includes(revenueFact.source_id), "revenue comes from its own distinct source in the golden + synthetic fixture");

    // Direct entry check: base_rate_tag binds exit, required return, share change, and revenue provenance.
    const dossier = await loadTurnDossier(pool, { issuer_ids: [NVDA], as_of: GOLDEN_AS_OF, user_id: USER_ID, snapshot_id: randomUUID(), frozen_prices: true });
    const { computeValuation } = await import("../src/valuation-tool.ts");
    const raw = computeValuation(dossier, RERUN);
    assert.equal(raw.status, "ok");
    const taggedResult = tagValuation(dossier, raw);
    const taggedNvda = (taggedResult.result as unknown as Rerun).companies[0]!;
    assert.ok(taggedNvda.at_todays_multiple.base_rate_tag);
    const baseRateEntry = taggedResult.dossier.entries.get(taggedNvda.at_todays_multiple.base_rate_tag);
    assert.ok(baseRateEntry && baseRateEntry.kind === "derived");
    assert.match(baseRateEntry.label, /exit at today's .*12\.00% required return, \d+\.\d\d% a year share change, last fiscal year's SBC \/ market cap, judgment\)$/u);
    assert.ok(baseRateEntry.operand_fact_ids.includes(revenueFact.fact_id));
    assert.ok(baseRateEntry.source_ids.includes(revenueFact.source_id));
    assert.ok(baseRateEntry.bindings.some((binding) => binding.fact_id === revenueFact.fact_id));

    // terminal_growth_tag names its exit, required return and formula, and rests on the inputs' facts and sources.
    // 20x at 12%: (0.12 × 20 − 1) / 21 = 1.4 / 21 = 6.67%, above the 4% cap.
    const terminal = taggedResult.dossier.entries.get(taggedNvda.at_exit_multiples[0]!.terminal_growth_tag);
    assert.ok(terminal?.kind === "derived");
    assert.deepEqual([terminal.label, terminal.value_text, terminal.numeric_value], ["Perpetual FCF growth the exit multiple implies (exit at 20.00x, 12.00% required return)", "6.67%", "6.6666666667"]);
    assert.equal(terminal.formula, "valuation_model.v1: g = (r × X − 1) / (X + 1), X the 20.00x exit multiple and r the 12.00% required return: X = (1 + g) / (r − g) solved for g");
    assert.deepEqual([terminal.operand_fact_ids, terminal.source_ids], [valuationOnly.operand_fact_ids, valuationOnly.source_ids]);

    // Full strict-mode coordinator turn citing at_todays_multiple.base_rate_tag.
    const threadId = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Base rate provenance')`, [threadId, USER_ID]);
    const baseRateRouter = scripted([
      () => ({ toolCalls: [call("compute_valuation", RERUN)] }),
      (request) => {
        const nvda = (JSON.parse(toolResult(request, "compute_valuation")) as Rerun).companies[0]!;
        assert.ok(nvda.at_todays_multiple.base_rate.share && nvda.at_todays_multiple.base_rate_tag);
        return { text: `Historical share ${nvda.at_todays_multiple.base_rate.share} [${nvda.at_todays_multiple.base_rate_tag}].` };
      },
    ]);
    const coordinator = createChatCoordinator({
      analystAgent: agentOf(baseRateRouter, {
        researchScope: runtime.researchScope,
        logToolCalls: runtime.writeLocalToolCallLogs,
      }),
      persistAssistantMessage: runtime.persistAssistantMessage,
      preResolveSubject: runtime.preResolveSubject,
    });
    const turnId = randomUUID();
    const handle = coordinator.getOrCreateTurn({ threadId, userId: USER_ID, runId: turnId, turnId, userIntent: "Run NVDA at 12% required return, 10% growth and a 20x exit." });
    await handle.completed;
    assert.deepEqual(handle.events.filter((event) => event.type === "turn.error"), []);
    assert.equal((handle.events.find((event) => event.type === "snapshot.sealed")?.verification as { ok?: boolean } | undefined)?.ok, true);

    const { rows: [message] } = await client.query<{ blocks: Array<Record<string, unknown>> }>(`select blocks from chat_messages where thread_id = $1::uuid and role = 'assistant'`, [threadId]);
    assert.ok(message, "the answer is saved");
    const block = message.blocks[0]!;
    assert.ok((block.provenance_fact_refs as string[]).includes(revenueFact.fact_id), "sealed provenance_fact_refs includes annual revenue");
    assert.ok((block.source_refs as string[]).includes(revenueFact.source_id), "sealed source_refs includes annual revenue's distinct source");
    const bindings = ((block.data_ref as { params?: { fact_bindings?: Array<{ fact_id: string }> } } | undefined)?.params?.fact_bindings) ?? [];
    assert.ok(bindings.some((binding) => binding.fact_id === revenueFact.fact_id), "sealed fact_bindings includes annual revenue");
  });

  await t.test("mixed-model fallback steps preserve per-model usage in answer_usage.by_model", async () => {
    const router = scripted([
      () => ({ toolCalls: [call("get_peer_set", { company: "NVDA" })], deployment: { channel: "anthropic", model: "claude-sonnet-5-5" } }),
      (request) => {
        const rev = tagged(system(request), /- Q4 FY2026 \(ended 2026-01-25\): revenue/u);
        return { text: `NVDA Q4 FY2026 revenue was ${rev.value} [${rev.tag}].`, deployment: { channel: "anthropic", model: "claude-opus-5-5" } };
      },
    ]);
    const { result } = await ask(router, "Analyze NVDA's latest quarter and peers.");
    assert.equal(result.answered_by, "anthropic/claude-opus-5-5");
    assert.deepEqual(result.answer_usage, {
      input_tokens: 25_000,
      output_tokens: 1_000,
      cache_read_tokens: 11_000,
      cache_write_tokens: 12_500,
      llm_calls: 2,
      by_model: {
        "anthropic/claude-sonnet-5-5": { input_tokens: 12_000, output_tokens: 600, cache_read_tokens: 0, cache_write_tokens: 11_000, llm_calls: 1 },
        "anthropic/claude-opus-5-5": { input_tokens: 13_000, output_tokens: 400, cache_read_tokens: 11_000, cache_write_tokens: 1_500, llm_calls: 1 },
      },
    });
  });

  await t.test("the analyst's verdict, comparison and conviction reach the reader as written", async () => {
    const router = scripted([(request) => {
      const growth = tagged(system(request), /FCF growth the price requires/u);
      return {
        text: [
          "**Verdict / Trade-off:** Choose NVDA over AMD if you believe data-center demand keeps compounding; choose AMD if you believe share gains matter more.",
          `I expect NVDA to outperform, with moderate conviction: the reverse-DCF implied growth of ${growth.value} [${growth.tag}] is demanding but reachable.`,
          "**Bear case:** a gross margin below 70% would break the thesis.",
        ].join("\n\n"),
      };
    }]);
    const { result } = await ask(router, "Should I buy NVDA or AMD?");
    const text = prose(result.blocks[0]!);
    for (const phrase of ["Choose NVDA over AMD if you believe", "choose AMD if you believe", "outperform", "moderate conviction", "reverse-DCF implied growth", "Bear case"]) {
      assert.ok(text.includes(phrase), `"${phrase}" is shown: ${text}`);
    }
  });

  await t.test("the answer streams as the model writes it, tags held back and a tool step's preamble cleared, in the block the seal completes, for a client that asks for it", async () => {
    const script = () => scripted([
      () => ({ chunks: ["Let me add ", "AMD's dossier first."], toolCalls: [call("get_company_dossier", { company: "AMD" })] }),
      (request) => {
        const nvda = tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
        const amd = tagged(toolResult(request, "get_company_dossier"), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
        return { chunks: [`NVDA's latest quarterly revenue was ${nvda.value} [`, nvda.tag, `] and AMD's was ${amd.value} [${amd.tag}].`] };
      },
    ]);
    const legacy = await ask(script(), "Compare NVDA with AMD");
    assert.deepEqual(legacy.events.filter((event) => String(event.type).startsWith("block.")), [], "a client that did not ask gets the answer only once it is sealed");
    assert.equal(legacy.result.streamed_block_id, undefined);
    const { result, events } = await ask(script(), "Compare NVDA with AMD", true);
    const began = events.filter((event) => event.type === "block.began");
    assert.deepEqual(began.map((event) => [event.block_id, event.kind]), [[result.blocks[0]!.id, "rich_text"]]);
    assert.equal(result.streamed_block_id, result.blocks[0]!.id);
    const resetAt = events.findIndex((event) => event.type === "block.delta" && (event.delta as { reset?: true }).reset);
    const peerReadAt = events.findIndex((event) => event.type === "tool.started" && event.tool_name === "get_company_dossier");
    assert.ok(resetAt !== -1 && resetAt < peerReadAt, "the preamble is cleared before the step's tools run");
    assert.equal(shownLive(events.slice(0, resetAt), result.streamed_block_id), "Let me add AMD's dossier first.");
    const shown = shownLive(events, result.streamed_block_id);
    assert.doesNotMatch(shown, /\[/u, "no raw tag flashes");
    assert.match(shown, /^NVDA's latest quarterly revenue was \$[\d.]+[BMT]? and AMD's was \$[\d.]+[BMT]?\.$/u);
    assert.deepEqual(segmentsOf(result.blocks[0]!).filter((segment) => segment.type === "ref").map((segment) => segment.ref_kind), ["fact", "fact"], "the sealed block carries the chips");
  });

  await t.test("a loop that spends its five steps on tools says the answer is unfinished, never its last preamble", async () => {
    const reading = () => ({ chunks: ["Let me check the insider trades."], toolCalls: [call("get_insider_trades", { company: "NVDA" })] });
    const router = scripted([reading, reading, reading, reading, reading]);
    const { result, events } = await ask(router, "How does NVDA look on valuation?", true);
    assert.equal(shownLive(events, result.streamed_block_id), "", "the last preamble streamed is cleared too");
    assert.equal(router.sent.length, 5);
    assert.equal(result.answer_usage?.llm_calls, 5);
    const text = prose(result.blocks[0]!);
    assert.match(text, /could not be finished within the turn's steps/u);
    assert.doesNotMatch(text, /Let me check/u);
  });

  await t.test("without(dropped) leaves a withdrawn quote out and keeps the rest", async () => {
    let claimTag = "";
    const router = scripted([(request) => {
      claimTag = quoted(system(request), "We compete with AMD");
      const revenue = tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
      return { text: `Revenue was ${revenue.value} [${revenue.tag}]. Its 10-K says: [${claimTag}]` };
    }]);
    const { result } = await ask(router, "What does NVDA's 10-K say about competition?");
    const quote = segmentsOf(result.blocks[0]!).find((segment) => segment.ref_kind === "claim")!;
    const after = result.without!({ withdrawn: [quote.ref_id!], unchecked: [] }).blocks[0]!;
    assert.deepEqual(after.claim_refs, []);
    assert.ok(!segmentsOf(after).some((segment) => segment.ref_kind === "claim"));
    assert.match(prose(after), /a quote is left out here: it is no longer citable/u);
    assert.deepEqual(segmentsOf(after).filter((segment) => segment.type === "ref").map((segment) => segment.ref_kind), ["fact"], "the figure stays");
  });

  await t.test("a company resolved to its instrument, as an ISIN resolves, reads its issuer's dossier", async () => {
    const { rows: [instrument] } = await client.query<{ instrument_id: string }>(`select instrument_id::text as instrument_id from instruments where issuer_id = $1::uuid limit 1`, [NVDA]);
    const router = scripted([(request) => {
      const revenue = tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
      return { text: `Revenue was ${revenue.value} [${revenue.tag}].` };
    }]);
    const subject = { status: "resolved", input_text: "US67066G1040", subject_ref: { kind: "instrument", id: instrument!.instrument_id }, display_label: "NVDA", handoff: { display_labels: { ticker: "NVDA" } } };
    const result = await agentOf(router)({
      threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: "How did revenue do?", subjectPreResolutions: [subject] as never,
      emit: () => ({ type: "noop" } as never),
    });
    assert.equal(router.sent.length, 1, "the analyst answers instead of asking for a company");
    assert.deepEqual((result as ChatAnalystAnswer).blocks[0]!.subject_refs, [{ kind: "issuer", id: NVDA }]);
  });

  await t.test("a whole first turn through the coordinator resolves its company, seals in strict mode, and reports its usage", async () => {
    const previous = process.env.CHAT_DATABASE_URL;
    process.env.CHAT_DATABASE_URL = databaseUrl;
    const runtime = await import("../src/local-runtime.ts");
    t.after(async () => {
      await runtime.closeLocalRuntimePoolForTests();
      if (previous === undefined) delete process.env.CHAT_DATABASE_URL;
      else process.env.CHAT_DATABASE_URL = previous;
    });
    const threadId = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Cached analyst')`, [threadId, USER_ID]);
    const router = scripted([(request) => {
      const prompt = system(request);
      const revenue = tagged(prompt, /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
      const evFcf = tagged(prompt, /EV \/ FY\d{4} FCF/u);
      const ytd = tagged(prompt, /Year-to-date price return/u);
      const competition = quoted(prompt, "We compete with AMD");
      return { chunks: [`**Verdict / Trade-off:** revenue was ${revenue.value} [${revenue.tag}] at ${evFcf.value} [`, `${evFcf.tag}] FCF, and the stock is ${ytd.value} [${ytd.tag}] this year. `, `Its 10-K says: [${competition}]`] };
    }]);
    const coordinator = createChatCoordinator({
      analystAgent: agentOf(router, { researchScope: runtime.researchScope, logToolCalls: runtime.writeLocalToolCallLogs }),
      persistAssistantMessage: runtime.persistAssistantMessage,
      preResolveSubject: runtime.preResolveSubject,
    });
    const turnId = randomUUID();
    const handle = coordinator.getOrCreateTurn({ threadId, userId: USER_ID, runId: turnId, turnId, userIntent: "How does NVDA look on valuation?", liveProse: true });
    await handle.completed;
    const errors = handle.events.filter((event) => event.type === "turn.error");
    assert.deepEqual(errors, []);
    assert.deepEqual(handle.events.filter((event) => event.type === "turn.started").map((event) => event.bundle_id), ["analyst_agent"], "one turn.started, naming the analyst");
    assert.deepEqual(handle.events.find((event) => event.type === "tool.completed")?.tool_name, "resolve_subjects", "the coordinator resolved NVDA before the agent read it");
    const sealed = handle.events.find((event) => event.type === "snapshot.sealed");
    assert.deepEqual((sealed?.verification as { ok?: boolean } | undefined)?.ok, true);
    const answerBegan = handle.events.filter((event) => event.type === "block.began" && event.kind === "rich_text");
    assert.equal(answerBegan.length, 1, "the streamed answer begins once");
    assert.ok(answerBegan[0]!.seq < sealed!.seq, "the answer shows before the seal");
    assert.doesNotMatch(shownLive(handle.events, answerBegan[0]!.block_id), /\[/u);
    const answerDone = handle.events.find((event) => event.type === "block.completed" && event.block_id === answerBegan[0]!.block_id)!;
    assert.ok(answerDone.seq > sealed!.seq);
    assert.deepEqual((answerDone.segments as Segment[]).filter((segment) => segment.type === "ref").map((segment) => segment.ref_kind), ["fact", "series", "claim"], "the seal swaps the draft for the verified chips");
    const done = handle.events.find((event) => event.type === "turn.completed")!;
    assert.equal(done.bundle_id, "analyst_agent");
    assert.deepEqual(done.answer_usage, { input_tokens: 12_000, output_tokens: 600, cache_read_tokens: 0, cache_write_tokens: 11_000, llm_calls: 1 });

    const { rows: [message] } = await client.query<{ blocks: Array<Record<string, unknown>>; research_scope: { companies: Array<{ issuer_id: string; label?: string }> } | null }>(
      `select blocks, research_scope from chat_messages where thread_id = $1::uuid and role = 'assistant'`,
      [threadId],
    );
    assert.ok(message, "the answer is saved");
    assert.equal(message.blocks[0]!.kind, "rich_text");
    assert.deepEqual(segmentsOf(message.blocks[0]!).filter((segment) => segment.type === "ref").map((segment) => segment.ref_kind), ["fact", "series", "claim"]);
    assert.ok(message.blocks.some((block) => block.kind === "perf_comparison"), "the cited return's chart is saved beside it");
    assert.deepEqual(message.research_scope?.companies.map((company) => company.issuer_id.toLowerCase()), [NVDA.toLowerCase()]);
  });

  await t.test("a whole turn through the coordinator seals a corrected valuation rerun in strict mode, and tool_call_logs keeps the hash of its whole result (#918)", async (st) => {
    const previous = process.env.CHAT_DATABASE_URL;
    process.env.CHAT_DATABASE_URL = databaseUrl;
    const runtime = await import("../src/local-runtime.ts");
    st.after(async () => {
      await runtime.closeLocalRuntimePoolForTests();
      if (previous === undefined) delete process.env.CHAT_DATABASE_URL;
      else process.env.CHAT_DATABASE_URL = previous;
    });
    const threadId = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Valuation rerun')`, [threadId, USER_ID]);
    const calls: ChatAnalystToolCall[] = [];
    const coordinator = createChatCoordinator({
      analystAgent: agentOf(misstatedRerun(), {
        researchScope: runtime.researchScope,
        logToolCalls: async (id, made) => {
          calls.push(...made);
          await runtime.writeLocalToolCallLogs(id, made);
        },
      }),
      persistAssistantMessage: runtime.persistAssistantMessage,
      preResolveSubject: runtime.preResolveSubject,
    });
    const turnId = randomUUID();
    const handle = coordinator.getOrCreateTurn({ threadId, userId: USER_ID, runId: turnId, turnId, userIntent: "Run NVDA at 12% required return, 10% growth and a 20x exit." });
    await handle.completed;
    assert.deepEqual(handle.events.filter((event) => event.type === "turn.error"), []);
    assert.equal((handle.events.find((event) => event.type === "snapshot.sealed")?.verification as { ok?: boolean } | undefined)?.ok, true);

    const valuation = calls.find((entry) => entry.tool_name === "compute_valuation")!;
    const { rows: [log] } = await client.query<{ result_hash: string }>(`select result_hash from tool_call_logs where tool_call_id = $1::uuid`, [valuation.tool_call_id]);
    assert.equal(log?.result_hash, hashJsonValue(valuation.result!));
    assert.notEqual(log?.result_hash, hashJsonValue({ status: "ok" }));
    const { rows: [message] } = await client.query<{ blocks: Array<Record<string, unknown>> }>(`select blocks from chat_messages where thread_id = $1::uuid and role = 'assistant'`, [threadId]);
    assert.ok(message, "the answer is saved");
    assert.equal(prose(message.blocks[0]!), `${RERUN_LEAD} ${rerunCell(valuation.result).value_per_share} per share.`);
    const restsOn = await nvdaInputsRestOn();
    assert.deepEqual([message.blocks[0]!.provenance_fact_refs, message.blocks[0]!.source_refs], [restsOn.operand_fact_ids, restsOn.source_ids]);
    assert.ok((message.blocks[0]!.tool_call_ids as string[]).includes(valuation.tool_call_id), "the seal rests on the rerun's logged call");
  });

  // A whole turn through the coordinator in strict mode: its events and the answer it saved, if any.
  const strictTurn = async (st: TestContext, router: ControlledRouter, question: string) => {
    const previous = process.env.CHAT_DATABASE_URL;
    process.env.CHAT_DATABASE_URL = databaseUrl;
    const runtime = await import("../src/local-runtime.ts");
    st.after(async () => {
      await runtime.closeLocalRuntimePoolForTests();
      if (previous === undefined) delete process.env.CHAT_DATABASE_URL;
      else process.env.CHAT_DATABASE_URL = previous;
    });
    const threadId = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Audit')`, [threadId, USER_ID]);
    const coordinator = createChatCoordinator({
      analystAgent: agentOf(router, { researchScope: runtime.researchScope, logToolCalls: runtime.writeLocalToolCallLogs }),
      persistAssistantMessage: runtime.persistAssistantMessage,
      preResolveSubject: runtime.preResolveSubject,
    });
    const turnId = randomUUID();
    const handle = coordinator.getOrCreateTurn({ threadId, userId: USER_ID, runId: turnId, turnId, userIntent: question, liveProse: true });
    await handle.completed;
    const { rows } = await client.query<{ blocks: Array<Record<string, unknown>> }>(`select blocks from chat_messages where thread_id = $1::uuid and role = 'assistant'`, [threadId]);
    return { events: handle.events, saved: rows[0] };
  };
  const refused = (events: ReadonlyArray<Record<string, unknown>>) => {
    assert.equal(events.some((event) => event.type === "snapshot.sealed"), false, "nothing is sealed");
    const error = events.find((event) => event.type === "turn.error");
    assert.equal(error?.error_code, "snapshot_verification_failed");
    return (error!.failures as Array<{ kind: string; figure: string }>).map((failure) => [failure.kind, failure.figure]);
  };
  // The #915 reproduction: NVDA's quarterly revenue tag labelled as AMD's trailing net income, and an untagged growth rate.
  const mislabelled = (request: LlmChatRequest) => {
    const revenue = tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
    return { revenue, text: `**Verdict / Trade-off:** AMD trailing net income was ${revenue.value} [${revenue.tag}]. Revenue rose 999%.` };
  };

  await t.test("a #915 answer gets one repair on the cached prefix, and a repair that keeps its errors is refused in strict mode, nothing saved", async (st) => {
    const router = scripted([(request) => ({ chunks: [mislabelled(request).text] }), (request) => ({ chunks: [mislabelled(request).text] })]);
    const { events, saved } = await strictTurn(st, router, "How does NVDA look on valuation?");
    const revenue = mislabelled(router.sent[0]!).revenue.value;
    assert.deepEqual(refused(events), [["untagged_figure", "999%"], ["cross_company_tag", revenue], ["period_kind_mismatch", revenue]]);
    assert.equal(saved, undefined, "no answer is saved");

    assert.equal(router.sent.length, 2, "one repair, no more");
    const [first, repair] = router.sent as [LlmChatRequest, LlmChatRequest];
    assert.equal(system(repair), system(first), "the repair keeps the cached system prompt");
    assert.deepEqual(repair.tools, first.tools);
    assert.deepEqual(repair.messages.slice(0, first.messages.length), first.messages);
    assert.deepEqual(repair.messages.at(-2), { role: "assistant", content: mislabelled(first).text }, "the draft it repairs");
    const note = repair.messages.at(-1)!;
    assert.equal(note.role, "user");
    for (const said of ["999%", "gives it to AMD", "a trailing figure"]) assert.ok(note.content.includes(said), `the note names ${said}: ${note.content}`);
    const streamed = events.filter((event) => event.type === "block.delta").map((event) => event.delta as { reset?: true; segment?: { text?: string } });
    const resetIndex = streamed.findIndex((delta) => delta.reset);
    assert.ok(resetIndex !== -1, "the failed draft is cleared from the stream before the repair");
    assert.deepEqual(streamed.slice(resetIndex + 1), [], "a failed repair emits zero unverified deltas after reset");
    const blockId = events.find((event) => event.type === "block.began")?.block_id;
    assert.equal(shownLive(events, blockId), "", "no unverified repair text remains shown");
  });

  await t.test("a repair that fixes the #915 answer buffers unverified tokens, emits once verified, and seals the repaired answer", async (st) => {
    const repairControls: Array<unknown> = [];
    const baseRouter = scripted([
      (request) => ({ chunks: [mislabelled(request).text] }),
      (request) => {
        const { revenue } = mislabelled(request);
        return { chunks: [`**Verdict / Trade-off:** NVDA's latest quarterly revenue was ${revenue.value} [${revenue.tag}].`] };
      },
    ]);
    const router: ControlledRouter & { sent: LlmChatRequest[] } = {
      sent: baseRouter.sent,
      complete: async (request, controls) => {
        if (baseRouter.sent.length === 1) repairControls.push(controls);
        return baseRouter.complete(request, controls);
      },
    };
    const { events, saved } = await strictTurn(st, router, "How does NVDA look on valuation?");
    assert.deepEqual(events.filter((event) => event.type === "turn.error"), []);
    assert.equal((events.find((event) => event.type === "snapshot.sealed")?.verification as { ok?: boolean } | undefined)?.ok, true);
    assert.ok(saved);
    assert.match(prose(saved.blocks[0]!), /^\*\*Verdict \/ Trade-off:\*\* NVDA's latest quarterly revenue was \$[\d.]+B\.$/u);
    assert.equal((events.find((event) => event.type === "turn.completed")?.answer_usage as { llm_calls?: number } | undefined)?.llm_calls, 2);
    assert.deepEqual(repairControls, [undefined], "repairDraft does not stream unverified tokens to onTextDelta");
    const blockId = events.find((event) => event.type === "block.began")?.block_id;
    assert.match(shownLive(events, blockId), /^\*\*Verdict \/ Trade-off:\*\* NVDA's latest quarterly revenue was \$[\d.]+B\.$/u, "verified repaired text is emitted after audit passes");
  });

  await t.test("a material same_unit figure mismatch triggers repairDraft and fails strict mode if unrepaired", async (st) => {
    const bad = (request: LlmChatRequest) => {
      const revenue = tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
      return { text: `**Verdict / Trade-off:** NVDA exploded to $999.99B [${revenue.tag}] in quarterly revenue.` };
    };
    const router = scripted([bad, bad]);
    const { events, saved } = await strictTurn(st, router, "How does NVDA look on valuation?");
    assert.deepEqual(refused(events), [["material_figure_mismatch", "$999.99B"]]);
    assert.equal(saved, undefined);
    assert.equal(router.sent.length, 2);
  });

  await t.test("a material same_unit figure mismatch is repaired, and the repaired answer is what streams", async (st) => {
    const revenueOf = (request: LlmChatRequest) => tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
    const router = scripted([
      (request) => ({ chunks: [`**Verdict / Trade-off:** NVDA exploded to $999.99B [${revenueOf(request).tag}] in quarterly revenue.`] }),
      (request) => ({ chunks: [`**Verdict / Trade-off:** NVDA's latest quarterly revenue was ${revenueOf(request).value} [${revenueOf(request).tag}].`] }),
    ]);
    const { events, saved } = await strictTurn(st, router, "How does NVDA look on valuation?");
    assert.equal(router.sent.length, 2, "one repair");
    assert.match(router.sent[1]!.messages.at(-1)!.content as string, /\$999\.99B .*which differs materially/u, "the repair note names the drift");
    assert.ok(saved);
    const blockId = events.find((event) => event.type === "block.began")?.block_id;
    assert.match(shownLive(events, blockId), /^\*\*Verdict \/ Trade-off:\*\* NVDA's latest quarterly revenue was \$[\d.]+B\.$/u);
  });

  await t.test("tool schema numbers (such as 2.4% or 17% from TOOLS) are never whitelisted as known figures", async (st) => {
    const draft = () => ({ text: "**Verdict / Trade-off:** NVDA revenue grew 2.4% and operating margin rose 17%." });
    const router = scripted([draft, draft]);
    const { events, saved } = await strictTurn(st, router, "How does NVDA look on valuation?");
    assert.deepEqual(refused(events), [["untagged_figure", "2.4%"], ["untagged_figure", "17%"]]);
    assert.equal(saved, undefined);
  });

  await t.test("mid-turn peer lookups stay out of research_scope.companies and subject_refs so follow-up turns do not inherit stale peers", async (st) => {
    const previous = process.env.CHAT_DATABASE_URL;
    process.env.CHAT_DATABASE_URL = databaseUrl;
    const runtime = await import("../src/local-runtime.ts");
    st.after(async () => {
      await runtime.closeLocalRuntimePoolForTests();
      if (previous === undefined) delete process.env.CHAT_DATABASE_URL;
      else process.env.CHAT_DATABASE_URL = previous;
    });
    const threadId = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Peer scope')`, [threadId, USER_ID]);
    const turn1Router = scripted([
      () => ({ toolCalls: [call("get_company_dossier", { company: "AMD" })] }),
      (request) => {
        const nvda = tagged(system(request), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
        const amd = tagged(toolResult(request, "get_company_dossier"), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
        return { text: `NVDA revenue was ${nvda.value} [${nvda.tag}] versus AMD revenue of ${amd.value} [${amd.tag}].` };
      },
    ]);
    const coordinator1 = createChatCoordinator({
      analystAgent: agentOf(turn1Router, { researchScope: runtime.researchScope, logToolCalls: runtime.writeLocalToolCallLogs }),
      persistAssistantMessage: runtime.persistAssistantMessage,
      preResolveSubject: runtime.preResolveSubject,
      loadPriorSubjects: runtime.loadPriorSubjects,
    });
    const turn1Id = randomUUID();
    const h1 = coordinator1.getOrCreateTurn({ threadId, userId: USER_ID, runId: turn1Id, turnId: turn1Id, userIntent: "Is NVDA a better buy than its peers?" });
    await h1.completed;
    assert.deepEqual(h1.events.filter((event) => event.type === "turn.error"), []);

    const { rows: [saved] } = await client.query<{
      blocks: Array<Record<string, unknown>>;
      research_scope: { companies: Array<{ issuer_id: string; label?: string }> } | null;
    }>(`select blocks, research_scope from chat_messages where thread_id = $1::uuid and role = 'assistant'`, [threadId]);
    assert.ok(saved);
    assert.deepEqual(saved.research_scope?.companies.map((company) => company.issuer_id.toLowerCase()), [NVDA.toLowerCase()], "mid-turn peer AMD is not saved into research_scope.companies");
    assert.deepEqual(saved.blocks[0]!.subject_refs, [{ kind: "issuer", id: NVDA }], "mid-turn peer AMD is not saved into prose subject_refs");

    const prior = await runtime.loadPriorSubjects({ threadId, userId: USER_ID });
    assert.deepEqual(prior.subjects.map((subject) => subject.input_text), ["NVDA"], "follow-up inherits only primary company NVDA, not auto-fetched peer AMD");
  });

  await t.test("an untagged value per share beside a valuation rerun is refused in strict mode, even when the repair call fails (#918)", async (st) => {
    const router = scripted([
      () => ({ toolCalls: [call("compute_valuation", RERUN)] }),
      () => ({ text: `${RERUN_LEAD} $999.99 per share.` }),
      () => {
        throw new LlmProviderError("provider_failed", "the repair call failed");
      },
    ]);
    const { events, saved } = await strictTurn(st, router, "Run NVDA at 12% required return, 10% growth and a 20x exit.");
    assert.deepEqual(refused(events), [["untagged_figure", "$999.99"]], "the scenario's inputs are the question's and the tool call's, so only the value is flagged");
    assert.equal(saved, undefined);
    assert.equal(router.sent.length, 3);
  });

  await t.test("get_price_performance deduplicates duplicate company requests, and an expired turn deadline hands off cleanly", async () => {
    const dupRouter = scripted([
      () => ({ toolCalls: [call("get_price_performance", { companies: ["NVDA", "NVDA"], period: "ytd" })] }),
      (request) => {
        const returns = JSON.parse(toolResult(request, "get_price_performance")) as { status: string; figures: Array<{ company: string; metric: string; value: string; tag: string }> };
        assert.equal(returns.status, "ok");
        const nvdaReturns = returns.figures.filter((figure) => figure.metric === "Price return");
        assert.equal(nvdaReturns.length, 1);
        return { text: `NVDA is ${nvdaReturns[0]!.value} [${nvdaReturns[0]!.tag}] this year.` };
      },
    ]);
    const { result: dupResult } = await ask(dupRouter, "Show NVDA YTD return");
    const charts = dupResult.blocks.filter((block) => block.kind === "perf_comparison");
    assert.equal(charts.length, 1);
    assert.equal((charts[0]!.series as unknown[]).length, 1);

    // A stalled async dependency aborts cleanly to "model_failed" when the turn deadline fires.
    let releaseStalled: (() => void) | undefined;
    const stalled = new Promise<ControlledRouter | null>((resolve) => {
      releaseStalled = () => resolve(null);
    });
    const started = Date.now();
    const outcome = await agentOf(dupRouter, {
      router: () => stalled,
      turnMs: 40,
    })({
      threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: "How does NVDA look?", subjectPreResolutions: await resolvedIn("NVDA"),
      emit: () => ({ type: "noop" } as never),
    });
    releaseStalled?.();
    assert.equal(outcome, "model_failed");
    assert.ok(Date.now() - started < 2_000, "aborted promptly on turn deadline");
  });

  await t.test("medium reasoning is the default with maxTokens=16384, and explicit low override uses maxTokens=8192", async () => {
    let seen: LlmChatRequest | undefined;
    const router = scripted([(request) => {
      seen = request;
      return { text: "NVDA has strong margins." };
    }]);
    await agentOf(router, { reasoning: () => "medium" })({
      threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: "How does NVDA look?", subjectPreResolutions: await resolvedIn("NVDA"),
      emit: () => ({ type: "noop" } as never),
    });
    assert.equal(seen?.reasoning, "medium");
    assert.equal(seen?.maxTokens, 16384);

    let seenLow: LlmChatRequest | undefined;
    const lowRouter = scripted([(request) => {
      seenLow = request;
      return { text: "NVDA has strong margins." };
    }]);
    await agentOf(lowRouter, { reasoning: () => "low" })({
      threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: "How does NVDA look?", subjectPreResolutions: await resolvedIn("NVDA"),
      emit: () => ({ type: "noop" } as never),
    });
    assert.equal(seenLow?.reasoning, "low");
    assert.equal(seenLow?.maxTokens, 8192);
  });

  await t.test("a truncated reply with empty text reports the length limit instead of the step cap", async () => {
    const router = scripted([() => ({ text: "", truncated: true })]);
    const { result } = await ask(router, "How does NVDA look?");
    assert.match(prose(result.blocks[0]!), /length limit before any text could be written/u);
    assert.doesNotMatch(prose(result.blocks[0]!), /turn's steps/u);
  });

  await t.test("get_company_dossier hydrates an added company on the fly and advances as_of", async () => {
    const LATER_AS_OF = "2026-09-01T00:00:05.000Z";
    let now = GOLDEN_AS_OF;
    const hydrated: Array<{ ids: string[]; turnId: string }> = [];
    const router = scripted([
      () => ({ toolCalls: [call("get_company_dossier", { company: "AMD" })] }),
      (request) => {
        const amd = tagged(toolResult(request, "get_company_dossier"), /- Q\d FY\d{4} \(ended [\d-]+\): revenue/u);
        return { text: `AMD's latest quarterly revenue was ${amd.value} [${amd.tag}].` };
      },
    ]);
    const turnId = randomUUID();
    const events: Array<Record<string, unknown>> = [];
    const context: ChatTurnRunContext = {
      threadId: randomUUID(), runId: randomUUID(), turnId, userId: USER_ID, userIntent: "Compare NVDA with its peer", subjectPreResolutions: await resolvedIn("NVDA"),
      emit: (type, payload) => {
        events.push({ type, ...payload });
        return { type } as never;
      },
    };
    const result = await agentOf(router, {
      asOf: () => now,
      hydrate: async (companies, turn) => {
        hydrated.push({ ids: companies.map((company) => company.issuer_id), turnId: turn.turnId });
        if (companies.some((company) => company.issuer_id === AMD)) now = LATER_AS_OF;
        return new Set<string>();
      },
    })(context);
    assert.ok(result !== null && typeof result === "object");
    assert.deepEqual(hydrated, [
      { ids: [NVDA], turnId },
      { ids: [AMD], turnId: `${turnId}-${AMD.slice(0, 8)}` },
    ], "pre-turn hydrates NVDA and get_company_dossier hydrates AMD with its own step turnId");
    assert.equal(result.blocks[0]!.as_of, LATER_AS_OF, "block as_of advances to cover rows stored during mid-turn hydration");
  });

  await t.test("get_company_dossier surfaces a still-loading note when mid-turn hydration exceeds its budget", async () => {
    const router = scripted([
      () => ({ toolCalls: [call("get_company_dossier", { company: "AMD" })] }),
      () => ({ text: "NVDA is on file; AMD is still loading." }),
    ]);
    const context: ChatTurnRunContext = {
      threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: "Compare NVDA with its peer", subjectPreResolutions: await resolvedIn("NVDA"),
      emit: () => ({ type: "noop" }) as never,
    };
    const result = await agentOf(router, {
      hydrate: async (companies) => new Set(companies.filter((company) => company.issuer_id === AMD).map((company) => company.issuer_id.toLowerCase())),
    })(context);
    assert.ok(result !== null && typeof result === "object");
    assert.match(toolResult(router.sent[1]!, "get_company_dossier"), /Filings for AMD are still loading; ask again in a minute\./u);
    const prose = segmentsOf(result.blocks[0]!).filter((segment) => segment.type === "text").map((segment) => segment.text).join("");
    assert.match(prose, /Filings for AMD are still loading; ask again in a minute\./u);
  });

  await t.test("pod_ic mode, sent explicitly, offers the driver model and peer sheet, declines an unanchored multiple, and marks its answer as opinion that a factual follow-up reads as such", async () => {
    const results = (request: LlmChatRequest, name: string) =>
      request.messages.filter((message) => message.role === "toolResult" && message.toolName === name).map((message) => JSON.parse(message.content as string) as Record<string, unknown>);
    const router = scripted([
      () => ({ toolCalls: [call("get_company_dossier", { company: "AMD" })] }),
      () => ({
        toolCalls: [
          call("get_peer_comp_sheet", { target: "NVDA" }),
          // Not offered in Pod IC: its value grid capitalizes at multiples nothing anchors.
          call("compute_valuation", { tickers_or_issuers: ["NVDA"], exit_multiples: [40] }),
          // One peer loaded, so an EV/EBIT exit has no range to sit in.
          call("run_driver_model", {
            company: "NVDA", mode: "operating_drivers", horizon_years: 3, revenue_growth: 0.2, target_operating_margin: 0.6,
            da_pct_revenue: 0.03, capex_pct_revenue: 0.04, cash_tax_rate: 0.15, exit_metric: "ev_to_ebit", exit_multiple: 20,
          }),
          call("run_driver_model", { company: "NVDA", mode: "risk_reward_skew", bull: 250, base: 180, bear: 120 }),
        ],
      }),
      (request) => {
        const comp = results(request, "get_peer_comp_sheet")[0] as { status: string; metrics: Array<{ key: string; peer_median?: { value_text: string } | null; peer_median_tag?: string }> };
        const [drivers, skew] = results(request, "run_driver_model") as [{ status: string; reason_code: string }, { status: string; bull_vs_price: { value_text: string }; bull_vs_price_tag: string }];
        assert.equal(comp.status, "ok");
        assert.deepEqual([drivers.status, drivers.reason_code], ["declined", "no_peer_anchor"]);
        const valuation = request.messages.filter((message) => message.role === "toolResult" && message.toolName === "compute_valuation").map((message) => String(message.content));
        assert.deepEqual(valuation, ['refused (unknown_tool) no tool named "compute_valuation"'], "no unanchored value grid in Pod IC");
        assert.equal(skew.status, "ok");
        // NVDA's revenue ends 2026-01-25 and AMD's 2026-06-27, so their margins share no peer median; FY growth to 2025-12 and 2026-01 does.
        const growth = comp.metrics.find((m) => m.key === "ltm_revenue_growth_yoy")!;
        return {
          text: `**Executive Verdict & Position Framing:** My stance is Long, as opinion: the bull case sits ${skew.bull_vs_price.value_text} [${skew.bull_vs_price_tag}] above the price, and the peer median revenue growth is ${growth.peer_median!.value_text} [${growth.peer_median_tag}]. With one peer loaded there is no exit-multiple range, so the operating model is left out.`,
        };
      },
    ]);
    const context: ChatTurnRunContext = {
      threadId: randomUUID(),
      runId: randomUUID(),
      turnId: randomUUID(),
      userId: USER_ID,
      userIntent: "Pitch NVDA vs peers",
      mode: "pod_ic",
      subjectPreResolutions: await resolvedIn("NVDA"),
      emit: () => ({ type: "noop" }) as never,
    };
    const result = await agentOf(router)(context);
    assert.ok(result !== null && typeof result === "object");
    assert.equal(result.verification.ok, true, JSON.stringify(result.verification));
    assert.deepEqual(router.sent[0]!.tools!.map((t) => t.name), POD_IC_TOOLS.map((t) => t.name));
    assert.match(system(router.sent[0]!), /Executive Verdict & Position Framing/u);
    assert.equal(router.sent[0]!.messages.at(-1)!.content, "Pitch NVDA vs peers");
    assert.equal(result.blocks[0]!.agent_opinion, true, "the memo is the agent's opinion");
    assert.ok(logged.some((entry) => entry.tool_name === "get_peer_comp_sheet" && entry.status === "ok"));
    const driverRuns = logged.filter((entry) => entry.tool_name === "run_driver_model").map((entry) => (entry.result as { status?: string; reason_code?: string }));
    assert.deepEqual(driverRuns.map((run) => [run.status, run.reason_code]), [["declined", "no_peer_anchor"], ["ok", undefined]]);

    // The next turn, factual, reads that memo as opinion and answers with the factual prompt and tools.
    const followUp = "What was NVDA's latest quarterly revenue?";
    const factual = scripted([() => ({ text: "Not on file in this test." })]);
    await agentOf(factual, {
      conversation: async () => [{ role: "user", text: "Pitch NVDA vs peers" }, { role: "assistant", text: conversationText(result.blocks) }, { role: "user", text: followUp }],
    })({ ...context, runId: randomUUID(), turnId: randomUUID(), userIntent: followUp, mode: undefined });
    assert.doesNotMatch(system(factual.sent[0]!), /Executive Verdict/u);
    assert.deepEqual(factual.sent[0]!.tools!.map((t) => t.name), TOOLS.map((t) => t.name));
    assert.ok(String(factual.sent[0]!.messages[2]!.content).startsWith(AGENT_OPINION), "the earlier memo reads as the agent's opinion");

    // Verify 7-step budget in pod_ic mode (6 tool rounds + 1 answer step succeeds, whereas factual stops at 5).
    const sixToolCalls = Array.from({ length: 6 }, () => () => ({ toolCalls: [call("get_insider_trades", { company: "NVDA" })] }));
    const deepRouter = scripted([...sixToolCalls, () => ({ text: "Completed deep IC review after six tool rounds.", chunks: ["Completed deep IC review", " after six tool rounds."] })]);
    const began: Array<Record<string, unknown>> = [];
    const deepResult = await agentOf(deepRouter)({
      threadId: randomUUID(),
      runId: randomUUID(),
      turnId: randomUUID(),
      userId: USER_ID,
      userIntent: "Write an IC memo on NVDA",
      mode: "pod_ic",
      liveProse: true,
      subjectPreResolutions: await resolvedIn("NVDA"),
      emit: (type, payload) => {
        if (type === "block.began") began.push(payload ?? {});
        return { type } as never;
      },
    });
    assert.ok(deepResult !== null && typeof deepResult === "object");
    assert.equal(deepRouter.sent.length, 7);
    assert.match(prose(deepResult.blocks[0]!), /Completed deep IC review/u);
    // The memo streams under the header it is saved with (#975).
    assert.deepEqual(began, [{ block_id: deepResult.blocks[0]!.id, kind: "rich_text", agent_opinion: true, as_of: deepResult.blocks[0]!.as_of }]);
  });

  await t.test("a figure from an earlier Pod IC memo is not known to a factual follow-up, and is to a Pod IC one (#975)", async () => {
    const memo = [{ kind: "rich_text", segments: [{ type: "text", text: "Long NVDA: value per share $987.65, implied IRR 23.4%." }], agent_opinion: true }];
    const question = "What is NVDA worth per share?";
    const restated = () => ({ text: "NVDA is worth $987.65 per share, with an implied IRR of 23.4%." });
    const followUp = async (mode: ChatTurnRunContext["mode"]) => {
      const router = scripted([restated, restated]);
      const result = await agentOf(router, {
        conversation: async () => [{ role: "user", text: "Pitch NVDA" }, conversationMessage("assistant", memo), { role: "user", text: question }],
      })({
        threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: question, mode,
        subjectPreResolutions: await resolvedIn("NVDA"), emit: () => ({ type: "noop" }) as never,
      });
      assert.ok(result !== null && typeof result === "object");
      return result.verification;
    };
    const factual = await followUp(undefined);
    assert.equal(factual.ok, false);
    assert.deepEqual((factual as { failures: ReadonlyArray<Record<string, unknown>> }).failures.map((failure) => [failure.kind, failure.figure]), [["untagged_figure", "$987.65"], ["untagged_figure", "23.4%"]]);
    assert.deepEqual(await followUp("pod_ic"), { ok: true });
  });
});

test("factual TOOLS stays untouched while POD_IC_TOOLS drops compute_valuation and appends run_driver_model and get_peer_comp_sheet", () => {
  assert.ok(!TOOLS.some((t) => t.name === "run_driver_model" || t.name === "get_peer_comp_sheet"));
  const properties = (tool: (typeof TOOLS)[number]) => Object.keys((tool.parameters as { properties: object }).properties);
  assert.ok(properties(TOOLS.find((t) => t.name === "compute_valuation")!).includes("required_return"));
  // compute_valuation's grid capitalizes at multiples nothing anchors, so Pod IC does not offer it (ADR 0007).
  const factual = TOOLS.filter((t) => t.name !== "compute_valuation");
  assert.deepEqual(POD_IC_TOOLS.slice(0, factual.length), factual);
  assert.deepEqual(POD_IC_TOOLS.slice(factual.length).map((t) => t.name), ["run_driver_model", "get_peer_comp_sheet"]);
});

test("compute_valuation's schema offers no negative share change and excludes netting buybacks against issuance (#916)", () => {
  const valuation = TOOLS.find((tool) => tool.name === "compute_valuation")!;
  const shareChange = (valuation.parameters as { properties: { share_change: { minimum?: number; description: string } } }).properties.share_change;
  assert.equal(shareChange.minimum, 0);
  assert.doesNotMatch(shareChange.description, /-0\.02|buyback is|\bnet\s+dilution\b/iu);
  assert.match(shareChange.description, /before subtracting any buybacks/iu);
});

test("resolveAnalystReasoning defaults to medium, preserves explicit env overrides, and rejects unknown values", () => {
  assert.equal(resolveAnalystReasoning({}), "medium");
  assert.equal(resolveAnalystReasoning({ CHAT_ANALYST_REASONING: "  " }), "medium");
  assert.equal(resolveAnalystReasoning({ CHAT_ANALYST_REASONING: "low" }), "low");
  assert.equal(resolveAnalystReasoning({ CHAT_ANALYST_REASONING: "Medium" }), "medium");
  assert.equal(resolveAnalystReasoning({ CHAT_ANALYST_REASONING: "high" }), "high");
  assert.throws(() => resolveAnalystReasoning({ CHAT_ANALYST_REASONING: "med" }), /CHAT_ANALYST_REASONING/u);
});

test("an answer citing only a YTD return spread ships the chart and the series specs the spread rests on", () => {
  const [acme, peer] = ["e6666666-6666-4666-8666-666666666666", "e7777777-7777-4777-8777-777777777777"];
  const chart = ytdChart([acme, peer].map((series_ref) => ({ series_ref, baseline_date: "2025-12-31", end_date: "2026-08-31", adjustment_basis: "split_adjusted" })));
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [ytdCompany("ACME", acme, "12.5", [chart]), ytdCompany("PEER", peer, "5", [])] });
  const spread = [...dossier.entries.values()].find((held) => held.kind === "derived" && held.label.startsWith("YTD return spread"));
  assert.ok(spread);
  const markdown = `ACME has outrun PEER by 7.50 pp [${spread.id}] this year.`;

  const charts = shippedCharts(dossier, [], markdown, "Which is the better business?");
  assert.deepEqual(charts, [chart], "was: no chart");
  const { block, warnings } = buildDossierRichTextBlock({ snapshot_id: "snapshot", as_of: AS_OF, markdown, dossier, includeSeriesRefs: chartSeriesRefs(charts) });
  assert.deepEqual(warnings, []);
  const specs = [block, ...charts].flatMap((shipped) => (Array.isArray(shipped.provenance_series_specs) ? shipped.provenance_series_specs as Array<{ series_ref: string }> : []));
  assert.deepEqual(specs.map((spec) => spec.series_ref), [acme, peer], "was: no series specs");
});
