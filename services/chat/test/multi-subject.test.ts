import assert from "node:assert/strict";
import test from "node:test";

import {
  createChatCoordinator,
  type ChatAnalystAgent,
  type ChatCoordinatorOptions,
  type ChatTurnRunContext,
} from "../src/coordinator.ts";
import type { ChatResolvedSubjectPreResolution, ChatSubjectPreResolution } from "../src/subjects.ts";
import { lastAnswerAskedForCompanies } from "../src/thread-context.ts";
import { fakeQuery } from "./fake-query.ts";
import { readMessage } from "./read-message-fixture.ts";

const LISTING_IDS: Record<string, string> = {
  NVDA: "62000000-0000-4000-8000-000000000001",
  AMD: "62000000-0000-4000-8000-000000000002",
  AAPL: "62000000-0000-4000-8000-000000000003",
  MSFT: "62000000-0000-4000-8000-000000000004",
  GOOG: "62000000-0000-4000-8000-000000000005",
  META: "62000000-0000-4000-8000-000000000006",
  TSLA: "62000000-0000-4000-8000-000000000007",
  NOW: "62000000-0000-4000-8000-000000000008",
};

function resolved(ticker: string): ChatResolvedSubjectPreResolution {
  const subjectRef = { kind: "listing" as const, id: LISTING_IDS[ticker] };
  return {
    status: "resolved",
    input_text: ticker,
    normalized_input: ticker,
    subject_ref: subjectRef,
    identity_level: "listing",
    display_label: ticker,
    resolution_path: "auto_advanced",
    confidence: 0.95,
    handoff: {
      subject_ref: subjectRef,
      identity_level: "listing",
      display_label: ticker,
      display_labels: { primary: ticker },
      normalized_input: ticker,
      resolution_path: "auto_advanced",
      confidence: 0.95,
      context: {},
    },
  } as ChatResolvedSubjectPreResolution;
}

async function preResolveSubject({ text }: { text: string }): Promise<ChatSubjectPreResolution> {
  if (LISTING_IDS[text]) return resolved(text);
  if (text === "GOOGL") {
    return {
      status: "needs_clarification",
      input_text: text,
      normalized_input: text,
      candidates: [],
      message: "Which Alphabet share class do you mean?",
    } as ChatSubjectPreResolution;
  }
  return { status: "not_found", input_text: text, normalized_input: text, message: `no ${text}` };
}

async function subjectsForTurn(
  userIntent: string,
  options: Partial<ChatCoordinatorOptions> = {},
  subjectText?: string,
): Promise<{ tickers: string[]; primary: string | undefined; context: ChatTurnRunContext | null }> {
  let observed = null as ChatTurnRunContext | null;
  const coordinator = createChatCoordinator({
    preResolveSubject,
    runner: (context) => {
      observed = context;
      context.emit("turn.completed", { message_id: "message-1" });
    },
    ...options,
  });
  const turn = coordinator.getOrCreateTurn({
    threadId: "thread-1",
    runId: "run-1",
    userIntent,
    ...(subjectText ? { subjectText } : {}),
  });
  await turn.completed;
  return {
    tickers: (observed?.subjectPreResolutions ?? []).map((subject) => subject.input_text),
    primary: observed?.subjectPreResolution?.input_text,
    context: observed,
  };
}

const priorOf = (...tickers: string[]) => async () => ({ subjects: tickers.map(resolved), askedForCompanies: false });

test("a message naming two companies resolves both, in the order written", async () => {
  const { tickers, primary } = await subjectsForTurn("Compare NVDA and AMD");
  assert.deepEqual(tickers, ["NVDA", "AMD"]);
  assert.equal(primary, "NVDA");
});

test("a comparative follow-up keeps the previous answer's companies and adds the new one", async () => {
  const { tickers, primary } = await subjectsForTurn("Compare it with AMD", { loadPriorSubjects: priorOf("NVDA") });
  assert.deepEqual(tickers, ["NVDA", "AMD"]);
  assert.equal(primary, "NVDA");
});

test("a follow-up that names no company carries the previous companies forward", async () => {
  const { tickers } = await subjectsForTurn("Explain the differences and show the evidence", {
    loadPriorSubjects: priorOf("NVDA", "AMD"),
  });
  assert.deepEqual(tickers, ["NVDA", "AMD"]);
});

test("the same company named twice or also carried forward is covered once", async () => {
  const { tickers } = await subjectsForTurn("Compare NVDA vs NVDA and AMD", { loadPriorSubjects: priorOf("NVDA") });
  assert.deepEqual(tickers, ["NVDA", "AMD"]);
});

test("a turn covers at most five companies", async () => {
  const { tickers } = await subjectsForTurn("Compare NVDA AMD AAPL MSFT GOOG META TSLA");
  assert.deepEqual(tickers, ["NVDA", "AMD", "AAPL", "MSFT", "GOOG"]);
});

test("with no company named and no previous answer, the turn is ungrounded as before", async () => {
  const { tickers, context } = await subjectsForTurn("What is happening in markets?", { loadPriorSubjects: priorOf() });
  assert.deepEqual(tickers, []);
  assert.equal(context?.subjectPreResolution, undefined);
});

test("turn.completed lists every company the answer covers", async () => {
  const runtime: ChatAnalystAgent = async (context) => ({
    snapshot_id: "11111111-1111-4111-a111-111111111111",
    verification: { ok: true, failures: [] },
    tool_calls: [],
    blocks: [{ id: "b1", kind: "rich_text", segments: [{ type: "text", text: "ok" }] }],
  });
  const turn = createChatCoordinator({ preResolveSubject, analystAgent: runtime })
    .getOrCreateTurn({ threadId: "thread-1", runId: "run-1", userIntent: "Compare NVDA and AMD" });
  await turn.completed;
  const completed = turn.events.find((event) => event.type === "turn.completed") as Record<string, unknown> | undefined;
  assert.deepEqual(completed?.subject_ref, { kind: "listing", id: LISTING_IDS.NVDA });
  assert.deepEqual(completed?.subject_refs, [
    { kind: "listing", id: LISTING_IDS.NVDA },
    { kind: "listing", id: LISTING_IDS.AMD },
  ]);
});

test("a follow-up after a five-company answer asks which to keep before adding one", async () => {
  const { tickers, context } = await subjectsForTurn("Compare it with AAPL", {
    loadPriorSubjects: priorOf("NVDA", "AMD", "MSFT", "GOOG", "META"),
  });
  assert.deepEqual([tickers, context], [[], null]);
});

test("an ambiguous company in a comparison asks which one instead of answering partially", async () => {
  let ran = false;
  const turn = createChatCoordinator({
    preResolveSubject,
    runner: () => {
      ran = true;
    },
  }).getOrCreateTurn({ threadId: "thread-1", runId: "run-1", userIntent: "Compare GOOGL and NVDA" });
  await turn.completed;

  assert.equal(ran, false, "the analyst must not answer about NVDA alone");
  const completed = turn.events.find((event) => event.type === "turn.completed") as Record<string, unknown> | undefined;
  assert.equal(completed?.clarification, true);
  assert.match(JSON.stringify(turn.events), /Which Alphabet share class do you mean\?/);
});

test("a company that cannot be found in a comparison reaches the analyst, which names it in its answer", async () => {
  let unresolved: ReadonlyArray<string> | undefined;
  const runtime: ChatAnalystAgent = async (context) => {
    unresolved = context.unresolvedMentions;
    return {
      snapshot_id: "11111111-1111-4111-a111-111111111111",
      verification: { ok: true, failures: [] },
      blocks: [{ id: "b1", kind: "rich_text", segments: [{ type: "text", text: "NVIDIA leads." }] }],
    };
  };
  const turn = createChatCoordinator({ preResolveSubject, analystAgent: runtime })
    .getOrCreateTurn({ threadId: "thread-1", runId: "run-1", userIntent: "Compare NVDA and XYZQ" });
  await turn.completed;

  const completed = turn.events.find((event) => event.type === "turn.completed") as Record<string, unknown> | undefined;
  assert.deepEqual(completed?.subject_refs, [{ kind: "listing", id: LISTING_IDS.NVDA }]);
  assert.deepEqual(unresolved, ["XYZQ"]);
});


// A thread opened from a ticker page arrives with an explicit subject (#138).
test("an explicit subject with a non-comparative message covers that subject only", async () => {
  const { tickers } = await subjectsForTurn("Summarize the quarter for AMD", {}, "NVDA");
  assert.deepEqual(tickers, ["NVDA"]);
});

// #206: a follow-up changes the compared companies only as it says.
test("an ambiguous company added beside a removal is asked about", async () => {
  let ran = false;
  const turn = createChatCoordinator({
    preResolveSubject,
    loadPriorSubjects: priorOf("NVDA", "AMD", "AAPL"),
    runner: () => {
      ran = true;
    },
  }).getOrCreateTurn({ threadId: "thread-1", runId: "run-1", userIntent: "Drop AMD and add GOOGL" });
  await turn.completed;
  assert.equal(ran, false);
  assert.match(JSON.stringify(turn.events), /Which Alphabet share class do you mean\?/);
});

test("a follow-up past the company cap asks which to keep, saved as a text block with no research scope, and the analyst does not answer", async () => {
  let ran = false;
  const persisted: Array<Record<string, unknown>> = [];
  const turn = createChatCoordinator({
    preResolveSubject,
    loadPriorSubjects: priorOf("NVDA", "AMD", "MSFT", "GOOG", "META"),
    persistAssistantMessage: async (input) => {
      persisted.push(input);
      return readMessage({ snapshot_id: "snapshot-1", message_id: "message-1" });
    },
    runner: () => {
      ran = true;
    },
  }).getOrCreateTurn({ threadId: "thread-1", runId: "run-1", userIntent: "What about AAPL?" });
  await turn.completed;

  assert.equal(ran, false, "the analyst must not answer about six companies or drop one");
  const completed = turn.events.find((event) => event.type === "turn.completed") as Record<string, unknown> | undefined;
  assert.equal(completed?.clarification, true);
  assert.match(JSON.stringify(turn.events), /An answer covers at most 5 companies, and NVDA, AMD, MSFT, GOOG, META and AAPL are 6\./);
  // Saved with no research scope, so the reply continues the comparison.
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0]!.research_scope, undefined);
  // A saved answer's text block is bound to itself, as the snapshot verifier requires.
  assert.deepEqual((persisted[0]!.blocks as Array<{ id: string; data_ref: unknown }>).map((block) => block.data_ref), [
    { kind: "rich_text", id: (persisted[0]!.blocks as Array<{ id: string }>)[0]!.id },
  ]);
});

test("an ambiguous company's question is saved as a text block the verifier accepts", async () => {
  const persisted: Array<Record<string, unknown>> = [];
  const turn = createChatCoordinator({
    preResolveSubject,
    persistAssistantMessage: async (input) => {
      persisted.push(input);
      return readMessage({ snapshot_id: "snapshot-1", message_id: "message-1" });
    },
    runner: () => {},
  }).getOrCreateTurn({ threadId: "thread-1", runId: "run-1", userIntent: "Compare GOOGL and NVDA" });
  await turn.completed;
  const block = (persisted[0]!.blocks as Array<{ id: string; data_ref: unknown }>)[0]!;
  assert.deepEqual(block.data_ref, { kind: "rich_text", id: block.id });
});

test("a metric named in capitals is not a company the turn adds (#378 review)", async () => {
  const comparison = { loadPriorSubjects: priorOf("NVDA", "AMD") };
  assert.deepEqual((await subjectsForTurn("Drop BALANCE SHEET", comparison)).tickers, ["NVDA", "AMD"]);
  assert.deepEqual((await subjectsForTurn("Drop FREE CASH FLOW", comparison)).tickers, ["NVDA", "AMD"]);
});

test("a ticker inside a metric's name is the metric, never a company named or one not found (#382)", async () => {
  // CASH is a real ticker (Pathward), so the production resolver resolves it.
  const withCash = async ({ text }: { text: string }) => (text === "CASH" ? { ...resolved("NOW"), input_text: text } : preResolveSubject({ text }));
  const unread = await subjectsForTurn("Drop FREE CASH FLOW", { preResolveSubject: withCash, loadPriorSubjects: priorOf("NVDA", "AMD") });
  assert.deepEqual([unread.tickers, unread.context?.unresolvedMentions], [["NVDA", "AMD"], []]);
  // With no comparison before, the turn is not about Pathward.
  assert.deepEqual((await subjectsForTurn("Drop FREE CASH FLOW", { preResolveSubject: withCash, loadPriorSubjects: priorOf() })).tickers, []);
});

// The events of a turn that asks instead of answering.
async function askedFor(userIntent: string, options: Partial<ChatCoordinatorOptions> = {}): Promise<string> {
  let ran = false;
  const turn = createChatCoordinator({ preResolveSubject, ...options, runner: () => { ran = true; } })
    .getOrCreateTurn({ threadId: "thread-1", runId: "run-1", userIntent });
  await turn.completed;
  assert.equal(ran, false, `answered: ${userIntent}`);
  return JSON.stringify(turn.events);
}

test("with no reading, a follow-up keeps the previous companies unless it names a new one", async () => {
  const two = { loadPriorSubjects: priorOf("NVDA", "AMD") };
  assert.deepEqual((await subjectsForTurn("Why?", two)).tickers, ["NVDA", "AMD"], "naming none");
  assert.deepEqual((await subjectsForTurn("Drop AMD", two)).tickers, ["NVDA", "AMD"], "naming only the previous ones");
  const fresh = await subjectsForTurn("Compare NVDA and XYZQ", { loadPriorSubjects: priorOf() });
  assert.deepEqual([fresh.tickers, fresh.context?.unresolvedMentions], [["NVDA"], ["XYZQ"]], "a fresh question names the one not found");
  assert.deepEqual((await subjectsForTurn("Compare with AMD", {}, "NVDA")).tickers, ["NVDA"], "the page's company alone");
});

test("a new company named after any previous answer is added beside its companies, which the analyst reads the question for", async () => {
  assert.deepEqual((await subjectsForTurn("Compare it with AAPL", { loadPriorSubjects: priorOf("NVDA", "AMD") })).tickers, ["NVDA", "AMD", "AAPL"]);
  const one = { loadPriorSubjects: priorOf("NVDA") };
  for (const [question, named] of [["Compare it with AMD", "AMD"], ["add TSLA", "TSLA"]]) {
    assert.deepEqual((await subjectsForTurn(question!, one)).tickers, ["NVDA", named], question);
  }
  // CASH is a real ticker (Pathward), but written only inside a metric's name it is the metric.
  const withCash = async ({ text }: { text: string }) => (text === "CASH" ? { ...resolved("NOW"), input_text: text } : preResolveSubject({ text }));
  assert.deepEqual((await subjectsForTurn("Drop FREE CASH FLOW", { ...one, preResolveSubject: withCash })).tickers, ["NVDA"]);
});

test("with no reading, an ambiguous company in a fresh question is asked about", async () => {
  assert.match(await askedFor("Compare GOOGL and NVDA", { loadPriorSubjects: priorOf() }), /Which Alphabet share class do you mean\?/);
});

test("adding companies past the cap asks which to keep, instead of dropping one silently", async () => {
  const cap = /An answer covers at most 5 companies/;
  assert.match(await askedFor("Compare it with AAPL MSFT GOOG META TSLA", { loadPriorSubjects: priorOf("NVDA", "AMD") }), cap);
  const five = { loadPriorSubjects: priorOf("NVDA", "AMD", "MSFT", "GOOG", "META") };
  assert.match(await askedFor("Compare it with AAPL", five), /An answer covers at most 5 companies, and NVDA, AMD, MSFT, GOOG, META and AAPL are 6\./);
  assert.deepEqual((await subjectsForTurn("Explain META and NVDA", five)).tickers, ["NVDA", "AMD", "MSFT", "GOOG", "META"]);
});

// The resolver reads any one word as a ticker, upper-casing it: "all" is ALL
// (Allstate), "it" is IT (Gartner) (#623).
// A ticker match carries the ticker in its labels; "nvidia" matches NVDA by
// name.
const byTicker = (ticker: string, read: string): ChatResolvedSubjectPreResolution => {
  const base = resolved(ticker);
  return { ...base, input_text: read, handoff: { ...base.handoff, display_labels: { primary: read, ticker: read } } };
};
const asTheResolverReads = {
  preResolveSubject: async ({ text }: { text: string }) => {
    if (text.toLowerCase() === "nvidia") return { ...resolved("NVDA"), input_text: text };
    const read = /\s/u.test(text) ? text : text.toUpperCase();
    if (read === "ALL" || read === "IT") return byTicker("NOW", read);
    const found = await preResolveSubject({ text: read });
    return found.status === "resolved" ? byTicker(read, read) : found;
  },
};


test("a lowercase word that matches only as a ticker after a company is a reply: the company carries over (#623)", async () => {
  for (const reply of ["all", "it"]) {
    assert.deepEqual((await subjectsForTurn(reply, { ...asTheResolverReads, loadPriorSubjects: priorOf("AAPL") })).tickers, ["AAPL"], reply);
  }
});

test("a lowercase ticker as a thread's first message is that company (#623)", async () => {
  for (const first of ["aapl", "Aapl"]) {
    assert.deepEqual((await subjectsForTurn(first, { ...asTheResolverReads, loadPriorSubjects: priorOf() })).tickers, ["AAPL"], first);
  }
});

test("a company named by name, or a word in capitals, after a company is added beside it (#623)", async () => {
  const aapl = { ...asTheResolverReads, loadPriorSubjects: priorOf("AAPL") };
  for (const name of ["nvidia", "Nvidia"]) {
    assert.deepEqual((await subjectsForTurn(name, aapl)).tickers, ["AAPL", name], name);
  }
  assert.deepEqual((await subjectsForTurn("All", aapl)).tickers, ["AAPL", "ALL"], "All");
});

// The resolver matches a name by the name a company goes by ("hello" is
// Hello Group Inc) unless the text is a message's own words (#668).
const goesBy = {
  preResolveSubject: async ({ text, exactOnly }: { text: string; exactOnly?: true }) =>
    text.toLowerCase() === "hello" && !exactOnly ? { ...resolved("NOW"), input_text: text } : preResolveSubject({ text }),
};

test("a message's own words name a company only as written, never by the name it goes by (#668)", async () => {
  for (const message of ["hello", "HELLO"]) {
    assert.deepEqual((await subjectsForTurn(message, { ...goesBy, loadPriorSubjects: priorOf() })).tickers, [], message);
  }
});

test("a capitalized ticker after a company is added beside it (#623)", async () => {
  const aapl = { ...asTheResolverReads, loadPriorSubjects: priorOf("AAPL") };
  for (const question of ["and MSFT?", "MSFT"]) {
    assert.deepEqual((await subjectsForTurn(question, aapl)).tickers, ["AAPL", "MSFT"], question);
  }
});

test("a normal follow-up adds the company it names beside the previous ones", async () => {
  assert.deepEqual((await subjectsForTurn("Analyze AAPL", { loadPriorSubjects: priorOf("NVDA") })).tickers, ["NVDA", "AAPL"]);
});

// A thread whose last answer is the one the coordinator saved, read back as
// the local runtime reads it, beside the previous answer's companies.
function thread(...tickers: string[]): Partial<ChatCoordinatorOptions> {
  let saved: unknown;
  const db = { query: fakeQuery(() => ({ rows: saved === undefined ? [] : [{ blocks: saved }] })) };
  return {
    persistAssistantMessage: async (input) => {
      saved = input.blocks;
      return readMessage({ snapshot_id: "snapshot-1", message_id: "message-1" });
    },
    loadPriorSubjects: async ({ threadId }) => ({ subjects: tickers.map(resolved), askedForCompanies: await lastAnswerAskedForCompanies(db, { threadId }) }),
  };
}

test("a reply to the company cap's question looks at the companies it names, never asks again", async () => {
  const cap = /An answer covers at most 5 companies/;
  const five = thread("NVDA", "AMD", "MSFT", "GOOG", "META");
  assert.match(await askedFor("What about AAPL?", five), cap);
  assert.deepEqual((await subjectsForTurn("NVDA and AAPL", five)).tickers, ["NVDA", "AAPL"]);
  assert.deepEqual((await subjectsForTurn("AAPL", five)).tickers, ["AAPL"]);
  assert.deepEqual((await subjectsForTurn("aapl", { ...five, ...asTheResolverReads })).tickers, ["AAPL"], "a lowercase ticker answers it, not replies to the five");
  assert.deepEqual((await subjectsForTurn("Why?", five)).tickers,["NVDA", "AMD", "MSFT", "GOOG", "META"], "naming none keeps them");
  const two = thread("NVDA", "AMD");
  assert.match(await askedFor("Compare it with AAPL MSFT GOOG META", two), cap);
  assert.deepEqual((await subjectsForTurn("AAPL, MSFT, GOOG, META", two)).tickers, ["AAPL", "MSFT", "GOOG", "META"]);
});

test("after an answer that added peers past the cap, a follow-up carries the first five and naming none never asks", async () => {
  const peers = { loadPriorSubjects: priorOf("NVDA", "AMD", "AAPL", "MSFT", "GOOG", "META", "TSLA") };
  assert.deepEqual((await subjectsForTurn("Why?", peers)).tickers, ["NVDA", "AMD", "AAPL", "MSFT", "GOOG"]);
});

test("a whole message the resolver finds ambiguous asks which company it means", async () => {
  const twoGoBy = async ({ text }: { text: string }) => text === "Alphabet"
    ? { status: "needs_clarification", input_text: text, normalized_input: text, candidates: [], message: "Which Alphabet do you mean?" } as ChatSubjectPreResolution
    : preResolveSubject({ text });
  assert.match(await askedFor("Alphabet", { preResolveSubject: twoGoBy, loadPriorSubjects: priorOf() }), /Which Alphabet do you mean\?/);
  assert.match(await askedFor("googl", { ...asTheResolverReads, loadPriorSubjects: priorOf() }), /Which Alphabet share class do you mean\?/);
});

// The resolver finds a name by the name a company goes by only for more than
// a message's words as written (#668); a capitalized word may be a ticker.
const GOES_BY: Record<string, string> = { Apple: "AAPL", Alphabet: "GOOG", Microsoft: "MSFT", Nvidia: "NVDA", Hello: "META", Monday: "AMD", "Texas Instruments": "TSLA" };
const byName = {
  preResolveSubject: async ({ text, exactOnly }: { text: string; exactOnly?: true }) =>
    GOES_BY[text] && !exactOnly ? { ...resolved(GOES_BY[text]!), input_text: text } : asTheResolverReads.preResolveSubject({ text }),
};

test("a company named by name in a sentence is that company, beside any ticker, in the order written", async () => {
  const fresh = { ...byName, loadPriorSubjects: priorOf() };
  assert.deepEqual((await subjectsForTurn("How is Apple doing?", fresh)).tickers, ["Apple"]);
  assert.deepEqual((await subjectsForTurn("Compare Alphabet and Microsoft revenue", fresh)).tickers, ["Alphabet", "Microsoft"]);
  assert.deepEqual((await subjectsForTurn("Analyze Nvidia", fresh)).tickers, ["Nvidia"]);
  assert.deepEqual((await subjectsForTurn("Compare Alphabet with MSFT and Texas Instruments", fresh)).tickers, ["Alphabet", "MSFT", "Texas Instruments"]);
  assert.deepEqual((await subjectsForTurn("What about Apple?", { ...byName, loadPriorSubjects: priorOf("NVDA") })).tickers, ["NVDA", "Apple"], "a follow-up adds it");
});

test("a message's opening word, a metric's name, a day, or a capitalized word that matches only as a ticker names no company", async () => {
  const fresh = { ...byName, loadPriorSubjects: priorOf() };
  for (const question of ["Hello", "Hello, how are you?", "Compare Revenue and Net Income", "Show the Operating Margin and Free Cash Flow", "What is happening Now?"]) {
    const { tickers, context } = await subjectsForTurn(question, fresh);
    assert.deepEqual([tickers, context?.unresolvedMentions ?? []], [[], []], question);
  }
  assert.deepEqual((await subjectsForTurn("What is NVDA's revenue?", fresh)).tickers, ["NVDA"]);
  assert.deepEqual((await subjectsForTurn("What happened to NVDA on Monday?", fresh)).tickers, ["NVDA"], "a day is a date");
  assert.deepEqual((await subjectsForTurn("Drop AMD", { ...byName, loadPriorSubjects: priorOf("NVDA", "AMD") })).tickers, ["NVDA", "AMD"]);
});

test("auto-fetched peers in prior subjects do not stick or trigger the 5-company cap when primarySubjects is separated", async () => {
  const withPeers = async () => ({
    subjects: ["NVDA", "AMD", "MSFT", "GOOG", "META"].map(resolved),
    primarySubjects: ["NVDA"].map(resolved),
    askedForCompanies: false,
  });
  assert.deepEqual((await subjectsForTurn("What about AAPL?", { loadPriorSubjects: withPeers })).tickers, ["NVDA", "AAPL"], "a new ticker carries only the primary company, not stale peers or a cap wall");
  assert.deepEqual((await subjectsForTurn("Compare it with AAPL", { loadPriorSubjects: withPeers })).tickers, ["NVDA", "AAPL"]);
  assert.deepEqual((await subjectsForTurn("What about NVDA's margins?", { loadPriorSubjects: withPeers })).tickers, ["NVDA"], "re-asking the primary company drops auto-fetched peers");
  assert.deepEqual((await subjectsForTurn("Why?", { loadPriorSubjects: withPeers })).tickers, ["NVDA", "AMD", "MSFT", "GOOG", "META"], "naming no company still keeps prior context");
});
