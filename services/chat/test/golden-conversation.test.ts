
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { bootstrapDatabase, connectedClient, dockerAvailable, registerLifoCleanup } from "../../../db/test/docker-pg.ts";
import { loadEvidenceInspection } from "../../evidence/src/inspector.ts";
import { closeLocalRuntimePoolForTests } from "../src/local-runtime.ts";
import { AMD_Q2_2025_RELEASE, GOLDEN_COMPANIES, seedGoldenDataset } from "./golden/dataset.ts";
import { api, completedTurn, GOLDEN_ENV, runTurn, startChatServer, USER_ID, withEnv, type Block, type ChatMessage } from "./golden/harness.ts";
import type { ParsedSseEvent } from "./sse-helpers.ts";

const NVDA = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!;
const AMD = GOLDEN_COMPANIES.find((company) => company.ticker === "AMD")!;
const QUESTIONS = ["Analyze NVDA", "Compare it with AMD YTD", "Explain the differences and show the evidence"] as const;
const YTD_TITLE = "Price return YTD 2026 (split-adjusted, excluding dividends)";
const YTD_RANGE = "YTD 2026: 2025-12-31 close to 2026-08-31 close";

type Segment = { type: string; text?: string; ref_kind?: string; ref_id?: string; format?: string };
type Turn = { question: string; events: ParsedSseEvent[]; completed: ParsedSseEvent; message: ChatMessage };

const narrativeOf = (message: ChatMessage) => message.blocks.find((block) => block.kind === "rich_text")!;
const segmentsOf = (block: Block) => block.segments as Segment[];
const refsOf = (message: ChatMessage) => segmentsOf(narrativeOf(message)).filter((segment) => segment.type === "ref");
const proseOf = (message: ChatMessage) => segmentsOf(narrativeOf(message)).map((segment) => segment.text ?? segment.format ?? "").join("");
const chartOf = (message: ChatMessage) => message.blocks.find((block) => block.kind === "perf_comparison");
const linesOf = (chart: Block | undefined) => (chart?.series ?? []) as Array<{ name: string; points: Array<{ x: string; y: number }> }>;

test("golden conversation", { skip: !dockerAvailable(), timeout: 240_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "chat-golden");
  withEnv(t, { ...GOLDEN_ENV, CHAT_DATABASE_URL: databaseUrl });
  registerLifoCleanup(t, () => closeLocalRuntimePoolForTests());
  const client = await connectedClient(t, databaseUrl);
  await client.query(`insert into users (user_id, email) values ($1::uuid, 'golden@chat.example.test')`, [USER_ID]);
  await seedGoldenDataset(client);

  const base = await startChatServer(t, databaseUrl);
  const thread = await api<{ thread_id: string }>(base, "POST", "/v1/chat/threads", {});
  const turns: Turn[] = [];
  for (const question of QUESTIONS) {
    const events = await runTurn(base, thread.thread_id, question);
    const completed = completedTurn(events);
    const { messages } = await api<{ messages: ChatMessage[] }>(base, "GET", `/v1/chat/threads/${thread.thread_id}/messages`);
    turns.push({ question, events, completed, message: messages.filter((message) => message.role === "assistant").at(-1)! });
  }
  const [analyze, compare, explain] = turns as [Turn, Turn, Turn];
  const scopeOf = async (message: ChatMessage) =>
    (await client.query<{ research_scope: { companies: unknown } }>(`select research_scope from chat_messages where message_id = $1::uuid`, [message.message_id])).rows[0]?.research_scope.companies;

  await t.test("each turn is the analyst agent's, sealed strictly and saved, and written by the recorded model", () => {
    for (const turn of turns) {
      assert.equal(turn.completed.data.bundle_id, "analyst_agent", turn.question);
      assert.equal(turn.completed.data.answered_by, "fixture/recorded", turn.question);
      assert.equal(turn.message.message_id, turn.completed.data.message_id, turn.question);
      const sealed = turn.events.find((event) => event.event === "snapshot.sealed");
      assert.deepEqual([sealed?.data.snapshot_id, (sealed?.data.verification as { ok?: boolean } | undefined)?.ok], [turn.message.snapshot_id, true], turn.question);
      assert.deepEqual(turn.events.filter((event) => event.event === "turn.started").map((event) => event.data.bundle_id), ["analyst_agent"], `${turn.question}: one plan, the analyst's`);
    }
  });

  await t.test("'Analyze NVDA' resolves NVDA and answers from its dossier: each cited figure a sealed fact or price-series chip, no raw tag left", async () => {
    assert.deepEqual(await scopeOf(analyze.message), [{ issuer_id: NVDA.issuer_id, label: "NVDA" }]);
    assert.deepEqual(refsOf(analyze.message).map((ref) => [ref.ref_kind, ref.format]), [["fact", "$62.1B"], ["series", "5.81%"], ["series", "$178.40"], ["fact", "$55.2B"]]);
    const prose = proseOf(analyze.message);
    assert.match(prose, /^\*\*Verdict \/ Trade-off:\*\* NVIDIA is growing fast/u);
    assert.doesNotMatch(prose, /\[[FDCP]\d+\]/u);
    assert.deepEqual(linesOf(chartOf(analyze.message)).map((line) => line.name), ["NVDA"], "the cited return's chart is shown beside it");
  });

  await t.test("every cited fact resolves to its source in the evidence inspector", async () => {
    for (const turn of turns) {
      const { rows } = await client.query<{ fact_refs: string[] }>(`select fact_refs from snapshots where snapshot_id = $1::uuid`, [turn.message.snapshot_id]);
      const cited = refsOf(turn.message).filter((ref) => ref.ref_kind === "fact").map((ref) => ref.ref_id!);
      assert.ok(cited.length > 0, `${turn.question} cites no fact`);
      for (const factId of cited) {
        assert.ok(rows[0]?.fact_refs.includes(factId), `${turn.question}: fact ${factId} is not sealed in its snapshot`);
        const inspection = await loadEvidenceInspection(client, { user_id: USER_ID, snapshot_id: turn.message.snapshot_id, ref: { kind: "fact", id: factId } });
        assert.ok(inspection.related_refs.some((ref) => ref.kind === "source"), `${turn.question}: fact ${factId} does not link to a source`);
      }
    }
  });

  await t.test("'Compare it with AMD YTD' keeps NVDA, adds AMD, and charts both over the year to date on sealed, disclosed prices", async () => {
    assert.deepEqual(compare.completed.data.subject_refs, [{ kind: "issuer", id: NVDA.issuer_id }, { kind: "listing", id: AMD.listing_id }]);
    assert.deepEqual(await scopeOf(compare.message), [{ issuer_id: NVDA.issuer_id, label: "NVDA" }, { issuer_id: AMD.issuer_id, label: "AMD" }]);
    const chart = chartOf(compare.message);
    assert.equal(chart?.title, YTD_TITLE);
    assert.equal(chart?.default_range, YTD_RANGE);
    assert.deepEqual(linesOf(chart).map((line) => line.name), ["NVDA", "AMD"]);
    assert.ok(linesOf(chart).every((line) => line.points.length > 1 && line.points[0]!.x === "2025-12-31" && line.points[0]!.y === 0), "each company has its own price line from the window's start");
    const seriesRefs = (chart!.data_ref as { params: { series_refs: string[] } }).params.series_refs;
    assert.deepEqual(refsOf(compare.message).filter((ref) => ref.ref_kind === "series").map((ref) => [ref.ref_id, ref.format]), [[seriesRefs[0], "5.81%"], [seriesRefs[1], "3.17%"]]);
    const { rows } = await client.query<{ series_specs: Array<{ series_ref: string; adjustment_basis: string }> }>(`select series_specs from snapshots where snapshot_id = $1::uuid`, [compare.message.snapshot_id]);
    for (const ref of seriesRefs) {
      const spec = rows[0]!.series_specs.find((entry) => entry.series_ref === ref);
      assert.equal(spec?.adjustment_basis, "split_adjusted", `series ${ref} is sealed in the snapshot, split-adjusted`);
    }
    const disclosure = compare.message.blocks.find((block) => block.kind === "disclosure");
    assert.match((disclosure?.items as string[] | undefined)?.join(" ") ?? "", /end-of-day/u, "the pricing basis is disclosed (#191)");
  });

  await t.test("one company's answer carries its KPI strip and two companies' their comparison bars, sealed and source-linked", () => {
    const visualOf = (message: ChatMessage, kind: string) => {
      assert.deepEqual(message.blocks.filter((block) => block.kind === "metric_row" || block.kind === "comparison_bars").map((block) => block.kind), [kind]);
      const block = message.blocks.find((entry) => entry.kind === kind)!;
      const proofs = (message as ChatMessage & { block_proofs: Record<string, { evidence: string }> }).block_proofs;
      assert.equal(proofs[block.id!]?.evidence, "linked", `${kind} cites only sealed refs`);
      return block;
    };
    const strip = visualOf(analyze.message, "metric_row");
    assert.equal((strip.items as Array<{ label: string }>)[0]!.label, "Revenue");
    const bars = visualOf(compare.message, "comparison_bars");
    assert.deepEqual((bars.legend as Array<{ label: string }>).map((entry) => entry.label), ["NVDA", "AMD"]);
    const ytd = (bars.groups as Array<{ label: string; bars: Array<{ format: string; ref_kind?: string }> }>).find((group) => group.label === "YTD return")!;
    assert.deepEqual(ytd.bars.map((bar) => [bar.ref_kind, bar.format]), [["series", "5.81%"], ["series", "3.17%"]], "each price return as its chart labels it");
  });

  await t.test("'Explain the differences and show the evidence' keeps both companies and their chart, and quotes the charge AMD filed with its document", async () => {
    assert.deepEqual(explain.completed.data.subject_refs, [{ kind: "issuer", id: NVDA.issuer_id }, { kind: "issuer", id: AMD.issuer_id }]);
    assert.deepEqual(linesOf(chartOf(explain.message)).map((line) => line.name), ["NVDA", "AMD"]);
    const claim = refsOf(explain.message).find((ref) => ref.ref_kind === "claim");
    assert.ok(claim, "the answer quotes a stored claim");
    assert.match(proseOf(explain.message), /\$800 million in inventory and related charges/u);
    const inspection = await loadEvidenceInspection(client, { user_id: USER_ID, snapshot_id: explain.message.snapshot_id, ref: { kind: "claim", id: claim.ref_id! } });
    assert.equal(inspection.related_refs.find((ref) => ref.kind === "document")?.label, AMD_Q2_2025_RELEASE.title);
  });

  await t.test("a reload returns all three turns, each assistant message as its turn.completed carried it", async () => {
    const { messages } = await api<{ messages: ChatMessage[] }>(base, "GET", `/v1/chat/threads/${thread.thread_id}/messages`);
    assert.deepEqual(messages.map((message) => message.role), ["user", "assistant", "user", "assistant", "user", "assistant"]);
    const reloaded = messages.filter((message) => message.role === "assistant");
    for (const [index, turn] of turns.entries()) {
      const carried = turn.completed.data.message as ChatMessage;
      assert.deepEqual(JSON.parse(JSON.stringify(reloaded[index])), JSON.parse(JSON.stringify(carried)), turn.question);
      const streamed = turn.events.filter((event) => event.event === "block.completed").map((event) => event.data.block_id);
      assert.deepEqual(reloaded[index]!.blocks.map((block) => block.id), streamed, `${turn.question}: the reload shows the streamed blocks`);
      assert.ok(linesOf(chartOf(reloaded[index]!)).every((line) => line.points.length > 1), `${turn.question}: the chart kept its points`);
    }
  });

  await t.test("the first answer titles the thread", async () => {
    for (const deadline = Date.now() + 10_000; ;) {
      const { rows: [saved] } = await client.query<{ title: string | null }>(`select title from chat_threads where thread_id = $1::uuid`, [thread.thread_id]);
      if (saved!.title !== null) {
        assert.equal(saved!.title, "NVIDIA revenue and margins");
        return;
      }
      assert.ok(Date.now() < deadline, "the thread was never titled");
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  });
});

// A tag's number is its place in the dossier, so an entry added before it renumbers it; a reply that wrote one
// would cite another entry the day a section lands. Replies cite by name ({{...}}), resolved against each request.
test("the golden replies cite dossier entries by name, never by a tag's number", async () => {
  const { replies } = JSON.parse(await readFile(GOLDEN_ENV.LLM_REPLAY_FILE!, "utf8")) as { replies: Array<{ match: string; text: string }> };
  for (const reply of replies) assert.doesNotMatch(reply.text, /\[[FDCP]\d+\]/u, reply.match);
});
