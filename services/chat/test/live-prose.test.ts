import assert from "node:assert/strict";
import test from "node:test";

import type { ChatTurnEmit } from "../src/coordinator.ts";
import { liveProse } from "../src/live-prose.ts";
import { analystAgentRouter } from "../src/turn-deadline.ts";

function recorder() {
  const events: Array<{ type: string; payload: Record<string, unknown> }> = [];
  const emit: ChatTurnEmit = (type, payload = {}) => {
    events.push({ type, payload });
    return {} as never;
  };
  const shown = () => {
    let text = "";
    for (const { type, payload } of events) {
      if (type !== "block.delta") continue;
      const delta = payload.delta as { reset?: true; segment?: { text: string } };
      text = delta.reset ? "" : text + delta.segment!.text;
    }
    return text;
  };
  return { emit, events, shown };
}

const streamed = (chunks: ReadonlyArray<string>) => {
  const { emit, shown } = recorder();
  const prose = liveProse(emit, "answer");
  for (const chunk of chunks) prose.onTextDelta(chunk);
  return shown();
};

test("dossier tags never show while the answer streams, however the chunks split them", () => {
  const cases: ReadonlyArray<[ReadonlyArray<string>, string]> = [
    [["NVDA revenue was $62.1B [F1]. Margins held."], "NVDA revenue was $62.1B. Margins held."],
    [["Revenue was $62.1B [", "F", "1", "] and gross margin 74.4% [D4", "], up [P1, ", "D2]", " a lot."], "Revenue was $62.1B and gross margin 74.4%, up a lot."],
    [["Management said: [C1]\n\nNext"], "Management said:\n\nNext"],
    [["Returns were +5.8% [ P1 ,D12 ]; ", "costs rose."], "Returns were +5.8%; costs rose."],
    [["Growth [F12, F13, D14, D15, P16, P17, C18] slowed."], "Growth slowed."],
    [["Growth [F1,\n", "D2] slowed."], "Growth slowed."],
    [["Margins [\nF1", "\n]", " held."], "Margins held."],
    [["Growth [F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12", ", D13] slowed."], "Growth slowed."],
  ];
  for (const [chunks, expected] of cases) assert.equal(streamed(chunks), expected, JSON.stringify(chunks));
});

test("brackets that are not dossier tags stream verbatim, without waiting for their close", () => {
  assert.equal(streamed(["See [the 10-K](https://www.sec.gov/x) and [note] or [F1 restated]."]), "See [the 10-K](https://www.sec.gov/x) and [note] or [F1 restated].");
  const { emit: emitEach, shown: shownEach } = recorder();
  const each = liveProse(emitEach, "answer");
  assert.deepEqual(["Rates [F ", "1] and [1", "0] and [F1,,", " D2]."].map((chunk) => (each.onTextDelta(chunk), shownEach())), [
    "Rates [F",
    "Rates [F 1] and [1",
    "Rates [F 1] and [10] and [F1,,",
    "Rates [F 1] and [10] and [F1,, D2].",
  ]);
  const { emit, shown } = recorder();
  const prose = liveProse(emit, "answer");
  prose.onTextDelta("See [the");
  assert.equal(shown(), "See [the", "a link's label shows as it arrives");
  prose.onTextDelta(" 10-K](u)");
  assert.equal(shown(), "See [the 10-K](u)");
});

test("the answer's block begins with its first visible words, a reset clears what showed and any half-read tag, and a reset before any words emits nothing", () => {
  const { emit, events, shown } = recorder();
  const prose = liveProse(emit, "answer");
  prose.onTextReset();
  prose.onTextDelta("\n\n");
  assert.equal(events.length, 0);
  assert.equal(prose.began(), false);

  prose.onTextDelta("Let me read AMD's filings [F");
  prose.onTextReset();
  prose.onTextDelta("1] is not a tag here; AMD grew 4% [F9].");

  assert.equal(prose.began(), true);
  assert.deepEqual(events.map(({ type, payload }) => [type, payload.block_id, (payload.delta as { reset?: true } | undefined)?.reset ?? null]), [
    ["block.began", "answer", null],
    ["block.delta", "answer", null],
    ["block.delta", "answer", true],
    ["block.delta", "answer", null],
  ]);
  assert.equal(events[0]!.payload.kind, "rich_text");
  assert.equal(shown(), "1] is not a tag here; AMD grew 4%.");
});

test("the analyst's router hands the text hooks to the model call, under the answer's deadlines", async () => {
  const router = await analystAgentRouter(
    { LLM_CHANNELS: "openai", LLM_OPENAI_PROTOCOL: "openai", LLM_OPENAI_API_KEY: "sk-test", LLM_OPENAI_MODELS: "gpt-4.1", LITELLM_MODEL: "openai/gpt-4.1" },
    {
      createClient: () => async (_deployment, _request, options) => {
        assert.ok(options?.signal, "the attempt still runs under its deadline");
        options?.onTextDelta?.("streamed");
        return { text: "streamed" };
      },
    },
  );
  const seen: string[] = [];
  const reply = await router!.complete({ messages: [{ role: "user", content: "hi" }] }, { onTextDelta: (delta) => seen.push(delta) });
  assert.equal(reply.text, "streamed");
  assert.deepEqual(seen, ["streamed"]);
});

test("a block begins with the heading it is given, read when its first words arrive, and with none by default", () => {
  const { emit, events } = recorder();
  let asOf = "2026-09-01";
  const prose = liveProse(emit, "memo", () => ({ agent_opinion: true, as_of: asOf }));
  prose.onTextDelta("  ");
  asOf = "2026-09-02";
  prose.onTextDelta("My stance");
  prose.onTextDelta(" is Long.");
  assert.deepEqual(events.filter(({ type }) => type === "block.began").map(({ payload }) => payload), [{ block_id: "memo", kind: "rich_text", agent_opinion: true, as_of: "2026-09-02" }]);
  const plain = recorder();
  liveProse(plain.emit, "answer").onTextDelta("Revenue rose.");
  assert.deepEqual(plain.events[0]!.payload, { block_id: "answer", kind: "rich_text" });
});
