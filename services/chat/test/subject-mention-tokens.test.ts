import assert from "node:assert/strict";
import test from "node:test";
import { createChatCoordinator, type ChatTurnRunContext } from "../src/coordinator.ts";
import type { ChatSubjectPreResolution } from "../src/subjects.ts";

const LISTING: Record<string, string> = {
  NVDA: "62000000-0000-4000-8000-000000000001",
  AMD: "62000000-0000-4000-8000-000000000002",
  AAPL: "62000000-0000-4000-8000-000000000003",
  T: "62000000-0000-4000-8000-000000000004",
  // Dominion Energy, Duke Energy and First Commonwealth Financial, as the production resolver finds them.
  D: "62000000-0000-4000-8000-000000000005",
  DUK: "62000000-0000-4000-8000-000000000006",
  FCF: "62000000-0000-4000-8000-000000000007",
};
const resolved = (ticker: string) => ({
  status: "resolved", input_text: ticker, normalized_input: ticker, subject_ref: { kind: "listing", id: LISTING[ticker] }, identity_level: "listing", display_label: ticker,
  resolution_path: "auto_advanced", confidence: 0.95,
  handoff: { subject_ref: { kind: "listing", id: LISTING[ticker] }, identity_level: "listing", display_label: ticker, display_labels: { primary: ticker }, normalized_input: ticker, resolution_path: "auto_advanced", confidence: 0.95, context: {} },
}) as unknown as ChatSubjectPreResolution;
const preResolveSubject = async ({ text }: { text: string }): Promise<ChatSubjectPreResolution> =>
  LISTING[text] ? resolved(text) : ({ status: "not_found", input_text: text, normalized_input: text, message: "no" } as ChatSubjectPreResolution);

async function covered(userIntent: string, prior: string[] = []) {
  let observed: ChatTurnRunContext | null = null;
  const turn = createChatCoordinator({
    preResolveSubject,
    runner: (context) => {
      observed = context;
      context.emit("turn.completed", { message_id: "m" });
    },
    loadPriorSubjects: async () => ({ subjects: prior.map(resolved) as never, askedForCompanies: false }),
  }).getOrCreateTurn({ threadId: "thread-1", runId: `run-${Math.random()}`, userIntent });
  await turn.completed;
  const context = observed as ChatTurnRunContext | null;
  return { tickers: (context?.subjectPreResolutions ?? []).map((subject) => subject.input_text), notFound: context?.unresolvedMentions ?? [] };
}

test("a ticker written inside a longer token is still a company the message names", async () => {
  for (const question of ["Compare $NVDA and $AMD", "Compare NVDA/AMD revenue", "Compare **NVDA** and **AMD**", "Compare [NVDA] and [AMD]", "Compare NVDA-AMD", "Compare NYSE:NVDA and AMD", "Compare #NVDA and AMD", "Compare NVDA vs.AMD"]) {
    assert.deepEqual((await covered(question)).tickers, ["NVDA", "AMD"], question);
  }
  assert.deepEqual((await covered("Compare NVDA/AMD revenue", ["AAPL"])).tickers, ["AAPL", "NVDA", "AMD"], "after an AAPL answer it adds them beside AAPL, never answers AAPL alone");
});

test("a dotted or ampersand ticker is resolved or noted, never dropped silently", async () => {
  assert.deepEqual(await covered("Compare BRK.B and NVDA"), { tickers: ["NVDA"], notFound: ["BRK", "B"] });
  assert.deepEqual((await covered("Compare AT&T and NVDA")).tickers, ["T", "NVDA"]);
});

test("an abbreviation of a figure the dossier shows is that figure, never a company (#934)", async () => {
  assert.deepEqual(await covered("What is AAPL's ROIC and D&A?"), { tickers: ["AAPL"], notFound: [] });
  assert.deepEqual(await covered("What FCF growth does AMD's current price imply in a reverse DCF, and what's its EV/FCF?"), { tickers: ["AMD"], notFound: [] });
  assert.deepEqual((await covered("Compare D and DUK")).tickers, ["D", "DUK"], "D written as a word is Dominion");
  assert.deepEqual((await covered("What is D's D&A?")).tickers, ["D"], "D outside its D&A is Dominion");
});
