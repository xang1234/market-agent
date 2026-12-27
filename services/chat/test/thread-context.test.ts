import assert from "node:assert/strict";
import test from "node:test";

import type { HydratedSubjectHandoff } from "../../resolver/src/flow.ts";
import { noteBlock, scopeClarificationBlockId } from "../src/chat-ids.ts";
import { AGENT_OPINION, lastAnswerAskedForCompanies, loadPriorScope, loadPriorSubjects, loadRecentConversation } from "../src/thread-context.ts";
import { fakeQuery } from "./fake-query.ts";

const THREAD_ID = "11111111-1111-4111-a111-111111111111";
const NVDA = { kind: "listing" as const, id: "62000000-0000-4000-8000-000000000001" };
const AMD = { kind: "listing" as const, id: "62000000-0000-4000-8000-000000000002" };

function handoffFor(ref: { kind: "listing"; id: string }, ticker: string): HydratedSubjectHandoff {
  return {
    subject_ref: ref,
    identity_level: "listing",
    display_label: `${ticker} · XNAS`,
    display_labels: { primary: `${ticker} · XNAS`, ticker },
    normalized_input: ticker,
    resolution_path: "direct_ref",
    confidence: 1,
    context: {},
  };
}

test("prior subjects are the previous answer's companies, re-hydrated, in order", async () => {
  const queries: string[] = [];
  const db = {
    query: fakeQuery((text) => {
      queries.push(text);
      return { rows: [{ subject_refs: [NVDA, { kind: "screen", id: THREAD_ID }, AMD] }] };
    }),
  };
  const hydrate = async (_db: unknown, ref: { kind: string; id: string }) =>
    handoffFor(ref as typeof NVDA, ref.id === NVDA.id ? "NVDA" : "AMD");

  const subjects = await loadPriorSubjects(db, { threadId: THREAD_ID }, hydrate);

  assert.deepEqual(subjects.map((subject) => subject.input_text), ["NVDA", "AMD"]);
  assert.equal(subjects[0].status, "resolved");
  assert.deepEqual(subjects[0].subject_ref, NVDA);
  assert.match(queries[0], /role = 'assistant'/);
  // Answers about no company are skipped, not read as having none.
  assert.match(queries[0], /ref->>'kind' in \('issuer', 'instrument', 'listing'\)/);
});

test("an issuer an engine answer sealed is named by its listing's ticker, not its legal name (#425)", async () => {
  const issuer = { kind: "issuer" as const, id: "62000000-0000-4000-8000-0000000000a1" };
  const db = { query: fakeQuery(() => ({ rows: [{ subject_refs: [issuer] }] })) };
  const listing = (ticker: string, mic: string) => ({
    subject_ref: { kind: "listing" as const, id: NVDA.id },
    instrument_ref: { kind: "instrument" as const, id: NVDA.id },
    issuer_ref: issuer,
    mic,
    ticker,
    trading_currency: "USD",
    timezone: "America/New_York",
  });
  const hydrate = async (): Promise<HydratedSubjectHandoff> => ({
    subject_ref: issuer,
    identity_level: "issuer",
    display_label: "NVIDIA Corporation",
    display_labels: { primary: "NVIDIA Corporation", legal_name: "NVIDIA Corporation" },
    normalized_input: `issuer:${issuer.id}`,
    resolution_path: "direct_ref",
    confidence: 1,
    // Ordered by market, as the resolver loads them; the company is named by its first ticker.
    context: { active_listings: [listing("NVDX", "XETR"), listing("NVDA", "XNAS")] },
  });
  const [subject] = await loadPriorSubjects(db, { threadId: THREAD_ID }, hydrate);
  assert.deepEqual([subject!.input_text, subject!.handoff.display_labels.ticker, subject!.subject_ref], ["NVDA", "NVDA", issuer]);
});

test("a carried issuer keeps the ticker its answer named, while that listing is active (#425 review)", async () => {
  const issuer = { kind: "issuer" as const, id: "62000000-0000-4000-8000-0000000000a2" };
  const scope = (label: string) => ({ route: "financial_answer", companies: [{ issuer_id: issuer.id, label }], peers: false, segments: false, margin_trend: false, fiscal_year: null, price_window: null, inherited: [] });
  const listing = (ticker: string) => ({
    subject_ref: { kind: "listing" as const, id: AMD.id },
    instrument_ref: { kind: "instrument" as const, id: AMD.id },
    issuer_ref: issuer,
    mic: "XNAS",
    ticker,
    trading_currency: "USD",
    timezone: "America/New_York",
  });
  const hydrate = async (): Promise<HydratedSubjectHandoff> => ({
    subject_ref: issuer,
    identity_level: "issuer",
    display_label: "Alphabet Inc.",
    display_labels: { primary: "Alphabet Inc.", legal_name: "Alphabet Inc." },
    normalized_input: `issuer:${issuer.id}`,
    resolution_path: "direct_ref",
    confidence: 1,
    context: { active_listings: [listing("GOOG"), listing("GOOGL")] },
  });
  const carried = async (label: string) => {
    const db = { query: fakeQuery(() => ({ rows: [{ subject_refs: [issuer], research_scope: scope(label) }] })) };
    const [subject] = await loadPriorSubjects(db, { threadId: THREAD_ID }, hydrate);
    return subject!.input_text;
  };
  assert.equal(await carried("GOOGL"), "GOOGL");
  // A label that is no active ticker (a legal name) gives way to the smallest active one.
  assert.equal(await carried("Alphabet Inc."), "GOOG");
});

test("a thread with no previous answer has no prior subjects", async () => {
  const db = { query: fakeQuery(() => ({ rows: [] })) };
  assert.deepEqual(await loadPriorSubjects(db, { threadId: THREAD_ID }, async () => { throw new Error("unused"); }), []);
});

test("a company that no longer hydrates is dropped rather than failing the turn", async () => {
  const db = { query: fakeQuery(() => ({ rows: [{ subject_refs: [NVDA, AMD] }] })) };
  const hydrate = async (_db: unknown, ref: { kind: string; id: string }) => {
    if (ref.id === AMD.id) throw new Error("subject not found");
    return handoffFor(NVDA, "NVDA");
  };
  const subjects = await loadPriorSubjects(db, { threadId: THREAD_ID }, hydrate);
  assert.deepEqual(subjects.map((subject) => subject.input_text), ["NVDA"]);
});

test("the prior scope is the previous answer's saved research scope; none when it saved none", async () => {
  const saved = {
    route: "comparison",
    companies: [{ issuer_id: NVDA.id, label: "NVDA" }],
    peers: false,
    segments: false,
    margin_trend: false,
    fiscal_year: null,
    price_window: { kind: "ytd", cutoff: "2026-09-01T00:00:00.000Z" },
    inherited: ["price_window"],
  };
  const queries: string[] = [];
  const db = (scope: unknown) => ({
    query: fakeQuery((text, values) => {
      queries.push(text);
      // No company merged away.
      if (text.includes("current_issuer_id")) return { rows: (values![0] as string[]).map((id) => ({ id, current: id })) };
      return { rows: scope === undefined ? [] : [{ research_scope: scope }] };
    }),
  });
  // What it inherited is that answer's business, not the next one's.
  // A scope saved before metrics, benchmarks or quarters were recorded reads back with none.
  assert.deepEqual(await loadPriorScope(db(saved), { threadId: THREAD_ID }), { ...saved, reads: saved.route, margins: false, metrics: [], fiscal_quarter: null, benchmark: false, inherited: [] });
  assert.match(queries[0], /role = 'assistant'/);
  // An answer that saved no scope is skipped, not read as an empty one.
  assert.match(queries[0], /research_scope is not null/);
  assert.equal(await loadPriorScope(db(null), { threadId: THREAD_ID }), null);
  assert.equal(await loadPriorScope(db(undefined), { threadId: THREAD_ID }), null);
});

test("recent conversation is the last messages' text, oldest first", async () => {
  const text = (value: string) => [{ kind: "rich_text", segments: [{ type: "text", text: value }] }];
  const db = {
    query: fakeQuery(() => ({
      rows: [
        { role: "assistant", blocks: [...text("NVIDIA revenue rose."), { kind: "revenue_bars", bars: [] }] },
        { role: "user", blocks: text("Analyze NVDA") },
      ],
    })),
  };
  assert.deepEqual(await loadRecentConversation(db, { threadId: THREAD_ID, limit: 6 }), [
    { role: "user", text: "Analyze NVDA" },
    { role: "assistant", text: "NVIDIA revenue rose." },
  ]);
});

test("an answer's cited figures and quotes read as they show when includeRefs is enabled, while default narrativeText keeps legacy traces stable", async () => {
  const blocks = [{ kind: "rich_text", segments: [
    { type: "text", text: "Revenue was " },
    { type: "ref", ref_kind: "fact", ref_id: "f", format: "$62.10B" },
    { type: "text", text: ". Its 10-K says: " },
    { type: "ref", ref_kind: "claim", ref_id: "c", format: "We compete with AMD." },
  ] }];
  const db = { query: fakeQuery(() => ({ rows: [{ role: "assistant", blocks }] })) };
  assert.deepEqual(await loadRecentConversation(db, { threadId: THREAD_ID, limit: 6, includeRefs: true }), [
    { role: "assistant", text: "Revenue was $62.10B. Its 10-K says: We compete with AMD." },
  ]);
  assert.deepEqual(await loadRecentConversation(db, { threadId: THREAD_ID, limit: 6 }), [
    { role: "assistant", text: "Revenue was   . Its 10-K says:" },
  ]);
});

test("a later turn reads a Pod IC answer as the agent's opinion, and a factual answer as it was", async () => {
  const answer = (text: string, opinion: boolean) => [{ kind: "rich_text", segments: [{ type: "text", text }], ...(opinion ? { agent_opinion: true } : {}) }];
  const db = {
    query: fakeQuery(() => ({
      rows: [
        { role: "assistant", blocks: answer("Revenue was $10B.", false) },
        { role: "assistant", blocks: answer("Long NVDA; implied IRR 18%.", true) },
      ],
    })),
  };
  assert.deepEqual(await loadRecentConversation(db, { threadId: THREAD_ID, limit: 6, includeRefs: true }), [
    { role: "assistant", text: `${AGENT_OPINION} Long NVDA; implied IRR 18%.`, withoutOpinion: "" },
    { role: "assistant", text: "Revenue was $10B." },
  ]);
});

test("a clarification saved as its question reads with the options it offered, from its saved choices", async () => {
  const clarification = [{
    kind: "rich_text",
    segments: [{ type: "text", text: "Which margin would you like?" }],
    clarification_choices: ["Gross margin", "Operating margin"],
  }];
  const db = { query: fakeQuery(() => ({ rows: [{ role: "assistant", blocks: clarification }] })) };
  assert.deepEqual(await loadRecentConversation(db, { threadId: THREAD_ID, limit: 6 }), [
    { role: "assistant", text: "Which margin would you like? Gross margin; Operating margin" },
  ]);
});

test("the last answer asked which companies to look at only when it is the coordinator's scope question", async () => {
  const lastAnswer = (blocks?: unknown) => ({ query: fakeQuery(() => ({ rows: blocks === undefined ? [] : [{ blocks }] })) });
  const snapshotId = "22222222-2222-4222-a222-222222222222";
  const asked = { id: scopeClarificationBlockId(snapshotId), kind: "rich_text", snapshot_id: snapshotId, segments: [] };
  assert.equal(await lastAnswerAskedForCompanies(lastAnswer([asked]), { threadId: THREAD_ID }), true);
  assert.equal(await lastAnswerAskedForCompanies(lastAnswer([noteBlock({ snapshotId, asOf: "2026-01-01T00:00:00.000Z" }, "note", "A note.")]), { threadId: THREAD_ID }), false);
  assert.equal(await lastAnswerAskedForCompanies(lastAnswer(), { threadId: THREAD_ID }), false);
});
