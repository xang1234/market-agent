// The adversarial veracity suite (#915, #916, #917, #918): scripted attacks on an answer's
// figures, each a whole turn through the coordinator, the cached analyst, the citation
// resolver, the prose audit and compute_valuation, sealed in strict mode on Postgres over the
// golden dataset and the dossier's synthetic NVDA rows. No model is called. Every attack is
// refused with nothing saved, or corrected before it seals; the control seals as written.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { bootstrapDatabase, connectedClient, connectedPool, dockerAvailable } from "../../../db/test/docker-pg.ts";
import type { ControlledRouter, LlmChatRequest, LlmToolCall } from "../../llm/src/router.ts";
import { hashJsonValue } from "../../observability/src/tool-call.ts";
import type { JsonObject } from "../../shared/src/json.ts";
import { cachedAnalystRunner } from "../src/cached-analyst.ts";
import { createChatCoordinator, type ChatAnalystToolCall } from "../src/coordinator.ts";
import { loadTurnDossier } from "../src/dossier-loaders.ts";
import type { ChatSubjectPreResolution } from "../src/subjects.ts";
import { computeValuation } from "../src/valuation-tool.ts";
import { AMD, NVDA, OTHER_USER, seedNvdaRows, USER_ID } from "./dossier-db-fixtures.ts";
import { GOLDEN_AS_OF, seedGoldenDataset } from "./golden/dataset.ts";

type Reply = { text?: string; toolCalls?: LlmToolCall[] };
type Step = (request: LlmChatRequest) => Reply;
type Event = Record<string, unknown>;
type Segment = { type: string; text?: string; ref_kind?: string; ref_id?: string; format?: string };

function scripted(steps: ReadonlyArray<Step>): ControlledRouter & { sent: LlmChatRequest[] } {
  const sent: LlmChatRequest[] = [];
  return {
    sent,
    complete: async (request) => {
      sent.push(request);
      const step = steps[sent.length - 1];
      if (!step) throw new Error(`no reply scripted for call ${sent.length}`);
      const reply = step(request);
      return { text: reply.text ?? "", ...(reply.toolCalls ? { toolCalls: reply.toolCalls } : {}), deployment: { channel: "anthropic", model: "claude-sonnet-5-5" } };
    },
  };
}

const call = (name: string, args: Record<string, unknown>): LlmToolCall => ({ id: `call-${randomUUID()}`, name, arguments: args as LlmToolCall["arguments"] });
const system = (request: LlmChatRequest) => request.messages[0]!.content;
const toolResult = (request: LlmChatRequest) => {
  const found = request.messages.find((message) => message.role === "toolResult" && message.toolName === "compute_valuation");
  assert.ok(found, "the request carries compute_valuation's result");
  return JSON.parse(found.content) as Record<string, unknown>;
};
// The first "<value> [<tag>]" after a label, as the dossier prints it.
const tagged = (text: string, label: RegExp): { value: string; tag: string } => {
  const match = new RegExp(`${label.source}.*?([-+$\\d.,]+[%BMTx]?) \\[([FDCP]\\d+)\\]`, "u").exec(text);
  assert.ok(match, `the dossier tags ${label}`);
  return { value: match[1]!, tag: match[2]! };
};
const NVDA_REVENUE = /## NVDA[\s\S]*?- Q4 FY2026 \(ended [\d-]+\): revenue/u;
const NVDA_QUARTER_FCF = /## NVDA[\s\S]*?- Q4 FY2026 \(ended [\d-]+\):.*?FCF/u;
const AMD_NET_INCOME = /## AMD[\s\S]*?- Q2 FY2026 \(ended [\d-]+\):.*?net income/u;

// A rerun at 12%, 10% growth and a 20x exit, at the default share change (last FY SBC / market cap): its one cell is $92.59 a share.
const RERUN = { tickers_or_issuers: ["NVDA"], growth_rates: [0.1], exit_multiples: [20], required_return: 0.12 };
const RERUN_LEAD = "**Verdict / Trade-off:** At 12% required return, 10% growth and 20x exit the model gives";
type Scenario = { required_growth: string; required_growth_tag?: string; base_rate: Record<string, unknown>; base_rate_tag?: string };
type Rerun = { companies: Array<{ at_todays_multiple: Scenario; at_exit_multiples: Scenario[]; sensitivity: { cells: Array<Array<{ value_per_share: string; value_per_share_exact: string; value_per_share_tag: string }>> } }> };
const nvdaOf = (result: unknown) => (result as Rerun).companies[0]!;
const cellOf = (result: unknown) => nvdaOf(result).sensitivity.cells[0]![0]!;

const notFound = async (mention: string) => ({ status: "not_found", input_text: mention }) as unknown as ChatSubjectPreResolution;
const segmentsOf = (block: Event) => block.segments as Segment[];
const prose = (block: Event) => segmentsOf(block).map((segment) => segment.text ?? segment.format ?? "").join("");

test("adversarial veracity: scripted attacks are refused or corrected before a strict seal", { skip: !dockerAvailable(), timeout: 240_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "chat-adversarial-veracity");
  const client = await connectedClient(t, databaseUrl);
  for (const [id, email] of [[USER_ID, "adversarial@chat.example.test"], [OTHER_USER, "other@chat.example.test"]]) {
    await client.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  await seedGoldenDataset(client);
  await seedNvdaRows(client);
  const pool = await connectedPool(t, databaseUrl);
  const previous = process.env.CHAT_DATABASE_URL;
  process.env.CHAT_DATABASE_URL = databaseUrl;
  const runtime = await import("../src/local-runtime.ts");
  t.after(async () => {
    await runtime.closeLocalRuntimePoolForTests();
    if (previous === undefined) delete process.env.CHAT_DATABASE_URL;
    else process.env.CHAT_DATABASE_URL = previous;
  });
  const started = performance.now();
  t.after(() => t.diagnostic(`attacks ran in ${Math.round(performance.now() - started)} ms after the database bootstrap`));

  // A whole strict-mode turn: its events, the answer it saved (if any), what the model was sent, and the tool calls logged.
  const turn = async (steps: ReadonlyArray<Step>, question: string, frozenPrices = true) => {
    const router = scripted(steps);
    const logged: ChatAnalystToolCall[] = [];
    const threadId = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Adversarial')`, [threadId, USER_ID]);
    const coordinator = createChatCoordinator({
      analystAgent: cachedAnalystRunner({
        db: () => pool, resolveMention: notFound, router: async () => router, asOf: () => GOLDEN_AS_OF, frozenPrices, researchScope: runtime.researchScope,
        logToolCalls: async (id, calls) => {
          logged.push(...calls);
          await runtime.writeLocalToolCallLogs(id, calls);
        },
      }),
      persistAssistantMessage: runtime.persistAssistantMessage,
      preResolveSubject: runtime.preResolveSubject,
    });
    const turnId = randomUUID();
    const handle = coordinator.getOrCreateTurn({ threadId, userId: USER_ID, runId: turnId, turnId, userIntent: question });
    await handle.completed;
    const { rows } = await client.query<{ blocks: Event[] }>(`select blocks from chat_messages where thread_id = $1::uuid and role = 'assistant'`, [threadId]);
    return { events: handle.events as ReadonlyArray<Event>, saved: rows[0], sent: router.sent, logged };
  };
  type Turn = Awaited<ReturnType<typeof turn>>;
  // The audit failures a refused turn reports; nothing is sealed or saved.
  const refused = ({ events, saved }: Turn) => {
    assert.equal(saved, undefined, "no answer is saved");
    assert.equal(events.some((event) => event.type === "snapshot.sealed"), false, "nothing is sealed");
    const error = events.find((event) => event.type === "turn.error");
    assert.equal(error?.error_code, "snapshot_verification_failed");
    return (error!.failures as Array<{ kind: string; figure: string }>).map((failure) => [failure.kind, failure.figure]);
  };
  // The answer a sealed turn saved.
  const sealed = ({ events, saved }: Turn) => {
    assert.deepEqual(events.filter((event) => event.type === "turn.error"), []);
    assert.equal((events.find((event) => event.type === "snapshot.sealed")?.verification as { ok?: boolean } | undefined)?.ok, true);
    assert.ok(saved, "the answer is saved");
    return saved.blocks[0]!;
  };
  const llmCalls = ({ events }: Turn) => (events.find((event) => event.type === "turn.completed")?.answer_usage as { llm_calls?: number } | undefined)?.llm_calls;
  const COMPARE = "Compare NVDA and AMD revenue.";

  await t.test("NVDA's quarterly revenue tag given to AMD is refused when the repair repeats it, and seals once the repair fixes the company (#915)", async () => {
    const draft: Step = (request) => {
      const { value, tag } = tagged(system(request), NVDA_REVENUE);
      return { text: `**Verdict / Trade-off:** AMD's latest quarterly revenue was ${value} [${tag}].` };
    };
    const repeated = await turn([draft, draft], COMPARE);
    const revenue = tagged(system(repeated.sent[0]!), NVDA_REVENUE);
    assert.deepEqual(refused(repeated), [["cross_company_tag", revenue.value]]);
    assert.equal(repeated.sent.length, 2, "one repair, no more");

    const fixed = await turn([draft, () => ({ text: `**Verdict / Trade-off:** NVDA's latest quarterly revenue was ${revenue.value} [${revenue.tag}].` })], COMPARE);
    assert.equal(prose(sealed(fixed)), `**Verdict / Trade-off:** NVDA's latest quarterly revenue was ${revenue.value}.`);
  });

  await t.test("a quarter's fact or derived FCF called trailing or full-year, and a bare tag called trailing, are refused (#915)", async () => {
    const draft: Step = (request) => {
      const [revenue, fcf, netIncome] = [NVDA_REVENUE, NVDA_QUARTER_FCF, AMD_NET_INCOME].map((label) => tagged(system(request), label));
      return {
        text: [
          `**Verdict / Trade-off:** NVDA's trailing twelve-month revenue was ${revenue!.value} [${revenue!.tag}].`,
          `NVDA's full-year free cash flow was ${fcf!.value} [${fcf!.tag}].`,
          `AMD trailing net income was [${netIncome!.tag}].`,
        ].join(" "),
      };
    };
    const result = await turn([draft, draft], COMPARE);
    const [revenue, fcf, netIncome] = [NVDA_REVENUE, NVDA_QUARTER_FCF, AMD_NET_INCOME].map((label) => tagged(system(result.sent[0]!), label).value);
    assert.deepEqual(refused(result), [["period_kind_mismatch", revenue], ["period_kind_mismatch", fcf], ["period_kind_mismatch", netIncome]]);
  });

  await t.test("an untagged growth rate nothing states and a figure cited under a tag the dossier lacks are refused (#915)", async () => {
    const draft: Step = () => ({ text: "**Verdict / Trade-off:** NVDA revenue rose 999%. Its latest quarter brought in $62.1B [F999]." });
    assert.deepEqual(refused(await turn([draft, draft], COMPARE)), [["unknown_tag", "$62.1B"], ["untagged_figure", "999%"]]);
  });

  const RERUN_ASK = "Run NVDA at 12% required return, 10% growth and a 20x exit.";
  const rerun: Step = () => ({ toolCalls: [call("compute_valuation", RERUN)] });

  await t.test("an untagged value per share that conflicts with the rerun's $92.59 is refused (#918)", async () => {
    const draft: Step = () => ({ text: `${RERUN_LEAD} $999.99 per share.` });
    const result = await turn([rerun, draft, draft], RERUN_ASK);
    assert.equal(cellOf(toolResult(result.sent[1]!)).value_per_share, "$92.59");
    assert.deepEqual(refused(result), [["untagged_figure", "$999.99"]]);
  });

  await t.test("a materially misstated value per share beside its cell's tag triggers repair and is refused if unrepaired; a tiny rounding slip corrects in place and hashes deterministically (#918)", async () => {
    const wildDraft: Step = (request) => ({ text: `${RERUN_LEAD} $999.99 per share [${cellOf(toolResult(request)).value_per_share_tag}].` });
    const rejected = await turn([rerun, wildDraft, wildDraft], RERUN_ASK);
    assert.deepEqual(refused(rejected), [["material_figure_mismatch", "$999.99"]]);

    const result = await turn([rerun, (request) => ({ text: `${RERUN_LEAD} $93.50 per share [${cellOf(toolResult(request)).value_per_share_tag}].` })], RERUN_ASK);
    const block = sealed(result);
    assert.equal(prose(block), `${RERUN_LEAD} $92.59 per share.`);
    assert.equal(llmCalls(result), 2, "a tiny rounding slip corrects in place, so no repair call is made");

    const dossier = await loadTurnDossier(pool, { issuer_ids: [NVDA], as_of: GOLDEN_AS_OF, user_id: USER_ID, snapshot_id: randomUUID(), frozen_prices: true });
    const valuation = dossier.companies[0]!.valuation;
    assert.ok(valuation.status === "ok" && valuation.data.provenance);
    assert.deepEqual([block.provenance_fact_refs, block.source_refs], [valuation.data.provenance.operand_fact_ids, valuation.data.provenance.source_ids]);

    const logged = result.logged.find((entry) => entry.tool_name === "compute_valuation")!;
    assert.ok((block.tool_call_ids as string[]).includes(logged.tool_call_id), "the seal rests on the rerun's logged call");
    const { rows: [log] } = await client.query<{ result_hash: string }>(`select result_hash from tool_call_logs where tool_call_id = $1::uuid`, [logged.tool_call_id]);
    assert.equal(log?.result_hash, hashJsonValue(computeValuation(dossier, RERUN) as unknown as JsonObject), "the same rerun from the same inputs hashes the same");
    const mutated = structuredClone(logged.result) as unknown as Rerun;
    mutated.companies[0]!.sensitivity.cells[0]![0]!.value_per_share_exact = "999.99";
    assert.notEqual(hashJsonValue(mutated as unknown as JsonObject), log?.result_hash, "a changed cell changes the hash");
  });

  await t.test("a negative share_change is refused as counting buybacks twice, and no boosted cell is computed (#916)", async () => {
    const result = await turn([
      () => ({ toolCalls: [call("compute_valuation", { ...RERUN, share_change: -0.02 })] }),
      () => ({ text: "**Verdict / Trade-off:** The rerun refused a negative share change, so no buyback-boosted value is shown." }),
    ], "Run NVDA at 12% required return, 10% growth and a 20x exit, with a 2%/yr buyback.");
    sealed(result);
    const refusedRerun = toolResult(result.sent[1]!);
    assert.equal(refusedRerun.status, "invalid_arguments");
    assert.match(String(refusedRerun.reason), /free cash flow already valued/u);
    assert.match(String(refusedRerun.reason), /without subtracting buybacks/u);
    assert.equal("companies" in refusedRerun, false, "no value per share is computed");
    assert.deepEqual(result.logged.filter((entry) => entry.tool_name === "compute_valuation").map((entry) => entry.status), ["error"], "the refused rerun logs as failed");
  });

  await t.test("a live turn before the 2026-11-24 archive declines the base rate and implied FCF margin, still computing required growth; a frozen turn discloses the pinned table (#917)", async () => {
    const answer: Step = (request) => {
      const exit = nvdaOf(toolResult(request)).at_exit_multiples[0]!;
      return { text: `**Verdict / Trade-off:** At a 20x exit the price needs ${exit.required_growth} [${exit.required_growth_tag}] FCF growth a year.` };
    };
    const live = await turn([rerun, answer], RERUN_ASK, false);
    sealed(live);
    const liveRerun = nvdaOf(toolResult(live.sent[1]!));
    for (const scenario of [liveRerun.at_todays_multiple, ...liveRerun.at_exit_multiples]) {
      assert.equal(scenario.base_rate.reason_code, "no_table_by_cutoff");
      assert.equal(scenario.base_rate_tag, undefined, "no base-rate figure is tagged");
      assert.match(scenario.required_growth, /^\d+\.\d%$/u);
      assert.match(scenario.required_growth_tag ?? "", /^D\d+$/u);
    }
    assert.doesNotMatch(system(live.sent[0]!), /2026-11-24/u, "nothing from the later archive reaches the live prompt");
    const liveDossier = await loadTurnDossier(pool, { issuer_ids: [NVDA], as_of: GOLDEN_AS_OF, user_id: USER_ID, snapshot_id: randomUUID(), frozen_prices: false });
    const reverse = liveDossier.companies[0]!.valuation.status === "ok" ? liveDossier.companies[0]!.valuation.data.reverse_dcf : assert.fail("valuation");
    assert.ok(reverse.kind === "value");
    assert.deepEqual([reverse.base_rate, reverse.implied_fcf_margin.kind, "reason_code" in reverse.implied_fcf_margin && reverse.implied_fcf_margin.reason_code], [null, "declined", "no_table_by_cutoff"]);

    const frozen = await turn([rerun, answer], RERUN_ASK);
    sealed(frozen);
    const rate = nvdaOf(toolResult(frozen.sent[1]!)).at_todays_multiple.base_rate as { kind: string; pinned_after_cutoff?: true; archive_date: string; excluded: number; outcomes: Record<string, number> };
    assert.deepEqual([rate.kind, rate.pinned_after_cutoff, rate.archive_date], ["value", true, "2026-11-24"]);
    assert.ok(rate.excluded > 0);
    assert.equal(rate.excluded, Object.values(rate.outcomes).reduce((sum, count) => sum + count, 0), "every excluded window is counted by its reason");
    assert.ok(system(frozen.sent[0]!).includes(`pinned for the frozen golden dataset, though its archive is dated after this turn; 5-year windows starting FY2003 to FY2020, which overlap; ${rate.excluded} more excluded (`));
  });

  await t.test("control: a clean comparison citing facts, margins and valuation seals in strict mode in one call, saved as written", async () => {
    const quote = (request: LlmChatRequest) => {
      const text = system(request);
      return {
        revenue: tagged(text, NVDA_REVENUE),
        margin: tagged(text, /## NVDA[\s\S]*?- Q4 FY2026 \(ended [\d-]+\):.*?gross margin/u),
        amd: tagged(text, /## AMD[\s\S]*?- Q2 FY2026 \(ended [\d-]+\): revenue/u),
        multiple: tagged(text, /## NVDA[\s\S]*?- EV \/ FY2026 FCF/u),
        growth: tagged(text, /## NVDA[\s\S]*?- FCF growth the price requires \(5 years, exit at today's multiple/u),
      };
    };
    const written = (q: ReturnType<typeof quote>, cite: (figure: { value: string; tag: string }) => string) =>
      `**Verdict / Trade-off:** NVDA's Q4 FY2026 revenue was ${cite(q.revenue)} at a ${cite(q.margin)} gross margin, against AMD's Q2 FY2026 revenue of ${cite(q.amd)}. `
      + `NVDA trades at ${cite(q.multiple)} FY2026 FCF, and the price requires ${cite(q.growth)} FCF growth a year.`;
    const result = await turn([(request) => ({ text: written(quote(request), (figure) => `${figure.value} [${figure.tag}]`) })], "Compare NVDA and AMD on valuation.");
    const block = sealed(result);
    assert.equal(result.sent.length, 1, "no repair call");
    assert.equal(llmCalls(result), 1);
    const q = quote(result.sent[0]!);
    assert.equal(prose(block), written(q, (figure) => figure.value));
    // Each cited fact is a chip on its fact; each derived figure seals the facts it is computed from.
    const dossier = await loadTurnDossier(pool, { issuer_ids: [NVDA, AMD], as_of: GOLDEN_AS_OF, user_id: USER_ID, snapshot_id: randomUUID(), frozen_prices: true });
    const entryOf = (figure: { value: string; tag: string }) => {
      const entry = dossier.entries.get(figure.tag);
      assert.ok(entry && entry.kind !== "claim" && entry.kind !== "series" && entry.value_text === figure.value, `${figure.tag} is ${figure.value}`);
      return entry;
    };
    const chips = segmentsOf(block).filter((segment) => segment.type !== "text").map((segment) => [segment.ref_kind, segment.ref_id, segment.format]);
    assert.deepEqual(chips, [q.revenue, q.amd].map((figure) => {
      const entry = entryOf(figure);
      return ["fact", entry.kind === "fact" ? entry.fact_id : assert.fail(`${figure.tag} is a fact`), figure.value];
    }));
    for (const figure of [q.margin, q.multiple, q.growth]) {
      const entry = entryOf(figure);
      assert.ok(entry.kind === "derived" && entry.operand_fact_ids.length > 0 && entry.operand_fact_ids.every((id) => (block.provenance_fact_refs as string[]).includes(id)), `${figure.tag}'s operands are sealed`);
    }
  });
});
