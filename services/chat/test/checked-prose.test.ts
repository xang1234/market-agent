// The checked-prose lane (#800) on scripted models: every call's reply is given here,
// keyed by its prompt's opening sentence, and every request is kept for the tests to read.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { FinancialAnswerContent } from "../../financial-core/src/index.ts";
import type { LlmChatRequest, LlmChatResult } from "../../llm/src/index.ts";
import { checkedProse, checkedProseModels, proseSegments, settle, type CheckedProse, type ProseSegment } from "../src/checked-prose.ts";
import type { AnalystToolResult } from "../src/analyst-tools.ts";
import { enginePacket, mergePackets, parsePacketRef, type EvidencePacket, type PacketClaim, type PacketFigure } from "../src/evidence-packet.ts";
import { enumerateNumerals, statedFigures } from "../../financial-core/src/figure-check.ts";
import { createSealer } from "../src/prose-refs.ts";

// NVIDIA's latest-quarter answer on the golden data, recorded from a real stack with
// DEV_CAPTURE_FILE (services/app/src/dev.ts).
type Message = { blocks?: Array<{ kind: string; financial?: FinancialAnswerContent }> };
const REPLAY = JSON.parse(readFileSync(new URL("../../app/fixtures/golden-conversation.replay.json", import.meta.url), "utf8")) as { exchanges: Array<{ body: string }> };
const ANSWER = REPLAY.exchanges
  .flatMap(({ body }) => (body.startsWith("{") ? ((JSON.parse(body) as { messages?: Message[] }).messages ?? []) : []))
  .flatMap((message) => message.blocks ?? [])
  .find((block) => block.kind === "financial_answer")!.financial!;

const CLAIM: PacketClaim = {
  id: "C1",
  text: "Data center revenue was a record $51.2 billion, up 66% from a year ago.",
  predicate: "business.products",
  stance: "neutral",
  claim_id: "5c000000-0000-4000-8000-000000000001",
  source_id: "5c000000-0000-4000-8000-000000000002",
};
const PACKET: EvidencePacket = { ...enginePacket(ANSWER, new Map(), null), claims: [CLAIM] };
const idOf = (metric: string, period: string) => PACKET.figures.find((figure) => figure.metric === metric && figure.period?.startsWith(period))!.id;
const REVENUE = idOf("Revenue", "Q4 FY2026");
const YEAR_AGO = idOf("Revenue", "Q4 FY2025");
const GROSS_MARGIN = idOf("Gross margin (gross profit / revenue)", "Q4 FY2026");
const resultSource = (id: string) => {
  const figure = PACKET.figures.find((entry) => entry.id === id)!;
  return { ref_kind: "result", ref_id: figure.result_id, format: figure.value, period: figure.period };
};

const ENV = {
  LLM_CHANNELS: "anthropic",
  LLM_ANTHROPIC_PROTOCOL: "anthropic",
  LLM_ANTHROPIC_API_KEY: "sk-test",
  LLM_ANTHROPIC_MODELS: "claude-sonnet-5-5,claude-opus-5-5",
  LITELLM_MODEL: "anthropic/claude-sonnet-5-5",
  CHECK_LITELLM_MODEL: "anthropic/claude-opus-5-5",
};

const reported = (source: string) => ({ basis: "reported", source, sign: null, scale: null });
const derived = (derivation: string, ...operands: string[][]) => ({ basis: "derived", derivation, operands: operands.map((add) => ({ add, subtract: [], over: null })), sign: null, scale: null });

type RewriteSentence = { id: string; text: string; problems: string[] };
type Script = {
  draft: string;
  // The draft stopped at its length limit.
  truncated?: boolean;
  // Each figure's label by the text it is marked with; any other marked number is a name.
  labels?: Readonly<Record<string, object>> | Error | "omitted";
  findings?: ReadonlyArray<object> | Error;
  edits?: ((sentences: RewriteSentence[]) => ReadonlyArray<object>) | Error;
  // The replies to the second label and relation calls, when they differ from the first.
  recheck?: Pick<Script, "labels" | "findings">;
  // The labeller writes a block with no figures first, then corrects it.
  relabelled?: true;
};
type Call = { kind: "draft" | "label" | "relation" | "rewrite"; model: string; request: LlmChatRequest };

const OPENINGS = {
  draft: "Write a concise investment research answer for the chat user in Markdown",
  label: "You label every marked number in an equity research answer",
  relation: "You check the comparisons, trends and causes an equity research answer states",
  rewrite: "You correct the listed sentences of an equity research answer",
} as const;

const fence = (name: string, value: unknown) => `\`\`\`${name}\n${JSON.stringify(value)}\n\`\`\``;
const marked = (request: LlmChatRequest) => [...request.messages[1]!.content.matchAll(/⟦(n\d+):([^⟧]*)⟧/gu)].map((match) => [match[1]!, match[2]!] as const);

function scripted(script: Script) {
  const calls: Call[] = [];
  const createClient = () => async (deployment: { channel: string; model: string }, request: LlmChatRequest): Promise<LlmChatResult> => {
    const kind = (Object.keys(OPENINGS) as Array<keyof typeof OPENINGS>).find((name) => request.messages[0]!.content.startsWith(OPENINGS[name]));
    assert.ok(kind, `no script for ${request.messages[0]!.content.slice(0, 80)}`);
    const again = calls.some((call) => call.kind === kind);
    calls.push({ kind, model: deployment.model, request });
    const { labels, findings } = again && script.recheck ? { ...script, ...script.recheck } : script;
    const failed = (reply: unknown) => {
      if (reply instanceof Error) throw reply;
    };
    switch (kind) {
      case "draft":
        return { text: script.draft, ...(script.truncated ? { truncated: true } : {}) };
      case "label": {
        failed(labels);
        if (labels === "omitted") return { text: fence("labels", { labels: [], figures: [] }) };
        const table = (labels ?? {}) as Record<string, object>;
        const numbers = marked(request);
        const reply = fence("labels", {
          labels: numbers.filter(([, text]) => !(text in table)).map(([id]) => id),
          figures: numbers.filter(([, text]) => text in table).map(([id, text]) => ({ id, ...table[text] })),
        });
        // As the 2026-12-04 eval's labeller did once: a block with no figures, then the reply.
        const relabelled = `${fence("labels", { labels: numbers.map(([id]) => id), figures: [] })}\n\nCorrection: the block above is malformed, so here is the correct reply.\n\n${reply}`;
        return { text: script.relabelled ? relabelled : reply };
      }
      case "relation":
        failed(findings);
        return { text: fence("findings", findings ?? []) };
      case "rewrite": {
        failed(script.edits);
        const sentences = (JSON.parse(request.messages[1]!.content) as { sentences: RewriteSentence[] }).sentences;
        return { text: fence("edits", (script.edits as (sentences: RewriteSentence[]) => ReadonlyArray<object>)(sentences)) };
      }
    }
  };
  return { calls, kinds: () => calls.map((call) => call.kind), models: checkedProseModels(ENV, createClient) };
}

async function lane(script: Script, options: { remainingMs?: number; packet?: EvidencePacket } = {}) {
  const packet = options.packet ?? PACKET;
  const { calls, kinds, models } = scripted(script);
  const steps: string[] = [];
  const checked = await checkedProse(
    { question: "How did NVIDIA do last quarter?", conversation: [], packet, remainingMs: () => options.remainingMs ?? 120_000 },
    models,
    async (_tool, label, run) => {
      steps.push(label);
      return run();
    },
  );
  assert.ok(checked, "the draft was written");
  return { checked, calls, kinds, steps, segments: proseSegments(checked, packet, createSealer([])) };
}

// The segments as a reader sees them: a figure in braces, a struck one with its reason.
const shown = (segments: ReadonlyArray<ProseSegment>) => segments.map((segment) => {
  switch (segment.type) {
    case "text":
      return segment.text;
    case "ref":
      return `“${segment.format}”`;
    case "figure":
      return `{${segment.text}${segment.near ? "~" : ""}}`;
    case "struck":
      return `~~${segment.text}~~ (${segment.reason})`;
  }
}).join("");
const figures = (segments: ReadonlyArray<ProseSegment>) => segments.filter((segment) => segment.type === "figure");
const sentenceTexts = (checked: CheckedProse) => checked.final.map((version) => version.text);
const UNCHECKED = "\n\n_Figures in this text that are not linked could not be checked against the sources just now._";

test("a figure labelled at its result links to that result, and the labeller never sees an entry's value", async () => {
  const { segments, kinds, calls, steps } = await lane({ draft: "Revenue reached $62.1B in the quarter.", labels: { "$62.1B": reported(REVENUE) } });
  assert.equal(shown(segments), "Revenue reached {$62.1B} in the quarter.");
  assert.deepEqual(figures(segments), [{ type: "figure", text: "$62.1B", sources: [resultSource(REVENUE)] }]);
  assert.deepEqual(kinds(), ["draft", "label", "relation"]);
  assert.deepEqual(calls.map((call) => [call.kind, call.model]), [["draft", "claude-sonnet-5-5"], ["label", "claude-opus-5-5"], ["relation", "claude-opus-5-5"]]);
  const entries = calls[1]!.request.messages[1]!.content.split("Evidence entries")[1]!;
  assert.match(entries, new RegExp(`${REVENUE}: NVIDIA Corporation, Revenue, Q4 FY2026`, "u"));
  assert.doesNotMatch(entries, /\$62\.1B|\$46\.2B|74\.40%/u, "no figure's value");
  assert.match(entries, /C1: "Data center revenue was a record \$51\.2 billion, up 66% from a year ago\." Its figures: C1\.1 "\$51\.2 billion", C1\.2 "66%"/u);
  assert.deepEqual(steps, ["Writing the answer", "Checking 1 figure and the comparisons"]);
});

test("a wrong figure goes back once, naming the data at the answer's precision, and its corrected sentence links", async () => {
  const { segments, kinds, calls, steps } = await lane({
    draft: "Revenue reached $72.1B in the quarter. Demand stayed strong.",
    labels: { "$72.1B": reported(REVENUE), "$62.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Revenue reached $62.1B in the quarter." }],
  });
  assert.deepEqual(kinds(), ["draft", "label", "relation", "rewrite", "label", "relation"]);
  const sent = JSON.parse(calls[3]!.request.messages[1]!.content) as { sentences: RewriteSentence[] };
  assert.deepEqual(sent.sentences, [{ id: "s1", text: "Revenue reached $72.1B in the quarter.", problems: ["$72.1B is not what the sources give: they give $62.1B."] }]);
  assert.deepEqual(marked(calls[4]!.request), [["n1", "$62.1B"]], "only the corrected sentence is labelled again");
  assert.equal(shown(segments), "Revenue reached {$62.1B} in the quarter. Demand stayed strong.");
  assert.deepEqual(steps, ["Writing the answer", "Checking 1 figure and the comparisons", "Correcting 1 sentence", "Checking the corrections"]);
});

// #812: a change between two percents is in points, so a percent there goes back named in
// points; a share of revenue labelled as a margin over amounts stays a percent and links.
test("a gap between two margins stated as a percent goes back in points, and a share of revenue links", async () => {
  const OPERATING_MARGIN = idOf("Operating margin (operating income / revenue)", "Q4 FY2026");
  const [GROSS_PROFIT, OPERATING_INCOME] = [idOf("Gross profit", "Q4 FY2026"), idOf("Operating income", "Q4 FY2026")];
  const costs = { basis: "derived", derivation: "margin", operands: [{ add: [GROSS_PROFIT], subtract: [OPERATING_INCOME], over: null }, { add: [REVENUE], subtract: [], over: null }], sign: null, scale: null };
  const { segments, calls } = await lane({
    draft: "Gross margin ran 9.5% above operating margin.",
    labels: { "9.5%": derived("difference", [GROSS_MARGIN], [OPERATING_MARGIN]), "9.5 percentage points": derived("difference", [GROSS_MARGIN], [OPERATING_MARGIN]) },
    edits: () => [{ sentence: "s1", text: "Gross margin ran 9.5 percentage points above operating margin." }],
  });
  const sent = JSON.parse(calls[3]!.request.messages[1]!.content) as { sentences: RewriteSentence[] };
  assert.deepEqual(sent.sentences.map((sentence) => [sentence.id, sentence.problems]), [["s1", ["9.5% is not what the sources give: they give 9.5 percentage points."]]]);
  assert.equal(shown(segments), "Gross margin ran {9.5 percentage points} above operating margin.");
  const share = await lane({ draft: "Operating costs were 9.5% of revenue.", labels: { "9.5%": costs } });
  assert.equal(shown(share.segments), "Operating costs were {9.5%} of revenue.");
});

test("a near figure, a last digit off or hedged, is linked as near and never sent back", async () => {
  const { segments, kinds } = await lane({ draft: "Revenue reached $62.2B, or about $62B.", labels: { "$62.2B": reported(REVENUE), "$62B": reported(REVENUE) } });
  assert.deepEqual(kinds(), ["draft", "label", "relation"]);
  assert.equal(shown(segments), "Revenue reached {$62.2B~}, or about {$62B~}.");
});

// #816: a round figure far off the data matched it, or was near it, so it linked unchecked.
test("a round figure more than a tenth off the data goes back, and is struck naming the data at its last digit", async () => {
  const { segments, calls } = await lane({
    draft: "Revenue was $100B, or $200B.",
    labels: { "$100B": reported(REVENUE), "$200B": reported(REVENUE) },
    edits: new Error("rewrite down"),
  });
  assert.equal(shown(segments), "Revenue was ~~$100B~~ (the sources give $62B), or ~~$200B~~ (the sources give $62B).");
  const sent = JSON.parse(calls[3]!.request.messages[1]!.content) as { sentences: RewriteSentence[] };
  assert.deepEqual(sent.sentences[0]!.problems, ["$100B is not what the sources give: they give $62B.", "$200B is not what the sources give: they give $62B."]);
});

// #817: the rewrite was told "they give 58%" for a rise of 58% stated as a fall.
test("a figure wrong only by the sign its words give goes back, and is struck, naming the data's sign", async () => {
  const { segments, calls } = await lane({
    draft: "Revenue fell 58%.",
    labels: { "58%": { ...derived("growth", [YEAR_AGO], [REVENUE]), sign: "-" } },
    edits: new Error("rewrite down"),
  });
  assert.equal(shown(segments), "Revenue fell ~~58%~~ (the sources give +58%).");
  const sent = JSON.parse(calls[3]!.request.messages[1]!.content) as { sentences: RewriteSentence[] };
  assert.deepEqual(sent.sentences[0]!.problems, ["58% is not what the sources give: they give +58%."]);
});

// #817: a reconciliation's amounts "in millions" were read as dollars, so a correct "$11.0B"
// was struck "(the sources give $0.0B)".
test("a non-GAAP claim's amounts are read at their table's scale", async () => {
  const history: AnalystToolResult = {
    tool: "get_non_gaap_history",
    status: "ok",
    company: "NVDA",
    undated: 0,
    categories: [],
    quarters: [{
      document_id: "d0000000-0000-4000-8000-000000000001",
      source_id: "d0000000-0000-4000-8000-000000000002",
      accession: "0001045810-25-000230",
      form: "8-K",
      filed_on: "2025-11-19",
      quarter_end: "2025-10-26",
      superseded: [],
      eps: null,
      operating_income: { gaap: 10_000, non_gaap: 11_000, scale: "millions" },
      operating_margin: { revenue: 57_006, gaap_pct: 17.5, non_gaap_pct: 19.3, spread: { value: 1.8, unit: { kind: "percentage_points" } } },
      sbc: { value: 1_652, basis: "net_income", scale: "millions", non_gaap_net_income: 33_366, share_pct: 5 },
      categories: [],
      reconciled: true,
    }],
  };
  const packet = mergePackets({ engine: [], analyst: [history], figuresAskedFor: [], notes: [], labels: new Map(), cutoff: "2026-11-14T00:00:00.000Z" });
  const [claim] = packet.claims;
  const at = (digits: string) => `${claim!.id}.${statedFigures(claim!.text).findIndex((numeral) => numeral.text.startsWith(digits)) + 1}`;
  const draft = "Non-GAAP operating income was $11.0B on revenue of $57.0B, and stock-based compensation of $1.7B was 5.0% of non-GAAP net income of $33.4B.";
  const { checked, kinds, segments, calls } = await lane({
    draft,
    labels: { "$11.0B": reported(at("11,000")), "$57.0B": reported(at("57,006")), "$1.7B": reported(at("1,652")), "5.0%": reported(at("5.0%")), "$33.4B": reported(at("33,366")) },
  }, { packet });
  assert.equal(shown(segments), `${draft}\n\n_5 figures could not be traced to the sources read._`, "matched, and plain since a reconciliation is no sealed claim");
  assert.deepEqual(checked.final[0]!.numerals.map((entry) => [entry.numeral.text, entry.verdict?.kind]), [["$11.0B", "matched"], ["$57.0B", "matched"], ["$1.7B", "matched"], ["5.0%", "matched"], ["$33.4B", "matched"]]);
  assert.deepEqual(kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.match(calls[1]!.request.messages[1]!.content, /C1\.\d+ "11,000 million"/u, "the labeller sees each figure at its scale");
});

test("a figure still wrong after the rewrite is struck, naming the data and linking it", async () => {
  const { segments, kinds } = await lane({
    draft: "Revenue reached $72.1B.",
    labels: { "$72.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Revenue reached $72.1B." }],
  });
  assert.equal(kinds().filter((kind) => kind === "rewrite").length, 1);
  assert.equal(shown(segments), "Revenue reached ~~$72.1B~~ (the sources give $62.1B).");
  assert.deepEqual(segments.find((segment) => segment.type === "struck"), { type: "struck", text: "$72.1B", reason: "the sources give $62.1B", sources: [resultSource(REVENUE)] });
});

test("a rewritten sentence worse than the draft's is reverted, and a tie keeps the rewrite", async () => {
  const worse = await lane({
    draft: "Revenue reached $72.1B.",
    labels: { "$72.1B": reported(REVENUE), "$82.1B": reported(REVENUE), "99%": derived("growth", [YEAR_AGO], [REVENUE]) },
    edits: () => [{ sentence: "s1", text: "Revenue reached $82.1B, up 99%." }],
  });
  assert.equal(shown(worse.segments), "Revenue reached ~~$72.1B~~ (the sources give $62.1B).");
  const tie = await lane({
    draft: "Revenue reached $72.1B.",
    labels: { "$72.1B": reported(REVENUE), "$82.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Revenue came to $82.1B." }],
  });
  assert.equal(shown(tie.segments), "Revenue came to ~~$82.1B~~ (the sources give $62.1B).");
});

test("unedited sentences stay byte for byte, their figures linked as first labelled", async () => {
  const draft = "Revenue reached $62.1B, up 58% from $39.3B a year ago.\n\n- Gross margin was 84.4%.";
  const { checked, segments, calls } = await lane({
    draft,
    labels: { "$62.1B": reported(REVENUE), "58%": derived("growth", [YEAR_AGO], [REVENUE]), "$39.3B": reported(YEAR_AGO), "84.4%": reported(GROSS_MARGIN), "74.4%": reported(GROSS_MARGIN) },
    edits: (sentences) => sentences.map((sentence) => ({ sentence: sentence.id, text: "- Gross margin was 74.4%." })),
  });
  assert.deepEqual(sentenceTexts(checked), ["Revenue reached $62.1B, up 58% from $39.3B a year ago.", "- Gross margin was 74.4%."]);
  assert.deepEqual(marked(calls[4]!.request), [["n1", "74.4%"]]);
  assert.equal(shown(segments), "Revenue reached {$62.1B}, up {58%} from {$39.3B} a year ago.\n\n- Gross margin was {74.4%}.");
  assert.deepEqual(figures(segments)[1], {
    type: "figure",
    text: "58%",
    sources: [resultSource(YEAR_AGO), resultSource(REVENUE)],
    derivation: "growth",
    operands: [{ add: [0], subtract: [], over: null }, { add: [1], subtract: [], over: null }],
  });
});

test("a labeller failure leaves every figure plain under a note, and relation findings still go back", async () => {
  const { segments, kinds } = await lane({
    draft: "Revenue reached $62.1B and fell from a year ago.",
    labels: new Error("labeller down"),
    findings: [{ quote: "fell from a year ago", problem: "revenue rose 58% from a year ago", correction: "rose from a year ago" }],
    edits: () => [{ sentence: "s1", text: "Revenue reached $62.1B and rose from a year ago." }],
  });
  assert.deepEqual(kinds(), ["draft", "label", "relation", "rewrite", "relation"]);
  assert.equal(shown(segments), `Revenue reached $62.1B and rose from a year ago.${UNCHECKED}`);
});

test("a relation failure leaves figures linked under a note", async () => {
  const { segments } = await lane({ draft: "Revenue reached $62.1B.", labels: { "$62.1B": reported(REVENUE) }, findings: new Error("relation down") });
  assert.equal(shown(segments), "Revenue reached {$62.1B}.\n\n_Comparisons in this text were not checked._");
});

test("a relation quote the text does not hold is dropped; one it holds goes back, and is struck with its correction if it stands", async () => {
  const absent = await lane({ draft: "Revenue reached $62.1B.", labels: { "$62.1B": reported(REVENUE) }, findings: [{ quote: "revenue fell", problem: "it rose", correction: "revenue rose" }] });
  assert.deepEqual(absent.kinds(), ["draft", "label", "relation"]);
  const standing = await lane({
    draft: "Revenue reached $62.1B, below a year ago.",
    labels: { "$62.1B": reported(REVENUE) },
    findings: [{ quote: "below a year ago", problem: "revenue was higher than a year ago", correction: "above a year ago" }],
    edits: new Error("rewrite down"),
  });
  assert.equal(JSON.parse(standing.calls[3]!.request.messages[1]!.content).sentences[0].problems[0], "below a year ago: revenue was higher than a year ago. Say instead: above a year ago.");
  assert.equal(shown(standing.segments), "Revenue reached {$62.1B}, ~~below a year ago~~ (above a year ago).");
});

// Codex on #814: a correction whose check failed is unchecked, not clean, so the draft stays.
test("a correction whose labelling or relation check fails keeps the checked draft", async () => {
  for (const recheck of [{ labels: new Error("labeller down") }, { findings: new Error("relation down") }]) {
    const { segments, kinds } = await lane({
      draft: "Revenue reached $72.1B.",
      labels: { "$72.1B": reported(REVENUE), "$62.1B": reported(REVENUE) },
      edits: () => [{ sentence: "s1", text: "Revenue reached $62.1B." }],
      recheck,
    });
    assert.deepEqual(kinds(), ["draft", "label", "relation", "rewrite", "label", "relation"]);
    assert.equal(shown(segments), "Revenue reached ~~$72.1B~~ (the sources give $62.1B).", Object.keys(recheck)[0]);
  }
});

// Codex on #814: a numeral the labeller leaves out of the corrections is unchecked, not clean.
test("a correction whose labels leave a numeral out keeps the checked draft", async () => {
  const { segments } = await lane({
    draft: "Revenue reached $72.1B.",
    labels: { "$72.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Revenue came to $72.1B." }],
    recheck: { labels: "omitted" },
  });
  assert.equal(shown(segments), "Revenue reached ~~$72.1B~~ (the sources give $62.1B).");
});

// Codex on #814: a label the figure check cannot evaluate settles nothing either.
test("a correction whose figure cannot be checked keeps the checked draft", async () => {
  const { checked, segments } = await lane({
    draft: "Revenue reached $72.1B.",
    labels: { "$72.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Revenue came to $72.1B." }],
    recheck: { labels: { "$72.1B": derived("growth", [REVENUE]) } },
  });
  assert.equal(checked.rewrite?.recheck?.versions.s1?.numerals[0]?.verdict?.kind, "not_checkable");
  assert.equal(shown(segments), "Revenue reached ~~$72.1B~~ (the sources give $62.1B).");
});

// Codex on #814: a contradicted comparison is struck whole, over a figure inside its quote.
test("a standing relation quote that holds a linked figure is still struck with its correction", async () => {
  const { segments } = await lane({
    draft: "Revenue reached $62.1B, below a year ago.",
    labels: { "$62.1B": reported(REVENUE) },
    findings: [{ quote: "Revenue reached $62.1B, below a year ago", problem: "revenue was higher than a year ago", correction: "Revenue reached $62.1B, above a year ago" }],
    edits: new Error("rewrite down"),
  });
  assert.equal(shown(segments), "~~Revenue reached $62.1B, below a year ago~~ (Revenue reached $62.1B, above a year ago).");
});

test("a sentence stating a stance goes back, and one still stating it after the rewrite is left out", async () => {
  const { segments, calls } = await lane({
    draft: "Revenue reached $62.1B. We rate the shares a buy.",
    labels: { "$62.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s2", text: "It is a strong buy." }],
  });
  assert.deepEqual(JSON.parse(calls[3]!.request.messages[1]!.content).sentences.map((sentence: RewriteSentence) => sentence.problems), [["It states a rating or recommendation, which the answer never gives."]]);
  assert.equal(shown(segments), "Revenue reached {$62.1B}.");
});

test("the rewrite is skipped when less than 35 s of the turn remain, and a wrong figure is struck", async () => {
  const { segments, kinds } = await lane({ draft: "Revenue reached $72.1B.", labels: { "$72.1B": reported(REVENUE) } }, { remainingMs: 30_000 });
  assert.deepEqual(kinds(), ["draft", "label", "relation"]);
  assert.equal(shown(segments), "Revenue reached ~~$72.1B~~ (the sources give $62.1B).");
});

test("a claim marker quotes the claim, a figure it states links to it, and the digits of a marker are never labelled", async () => {
  const { segments, calls } = await lane({
    draft: "Management said [C1] So data center revenue was $51.2B.",
    labels: { "$51.2B": reported("C1.1") },
  });
  assert.deepEqual(marked(calls[1]!.request).map(([, text]) => text), ["$51.2B"]);
  assert.equal(shown(segments), `Management said “${CLAIM.text}” So data center revenue was {$51.2B}.`);
  assert.deepEqual(figures(segments), [{ type: "figure", text: "$51.2B", sources: [{ ref_kind: "claim", ref_id: CLAIM.claim_id, format: CLAIM.text, numeral: 1 }] }]);
});

test("a loss a claim states in words links at its size, though the labeller signs it", async () => {
  const loss: PacketClaim = { ...CLAIM, id: "C2", text: "Operating loss was $134 million.", claim_id: "5c000000-0000-4000-8000-000000000003" };
  const { segments, kinds } = await lane(
    { draft: "Operating loss was $134M.", labels: { "$134M": { ...reported("C2.1"), sign: "-" } } },
    { packet: { ...PACKET, claims: [CLAIM, loss] } },
  );
  assert.deepEqual(kinds(), ["draft", "label", "relation"], "it matched, so nothing goes back");
  assert.deepEqual(figures(segments), [{ type: "figure", text: "$134M", sources: [{ ref_kind: "claim", ref_id: loss.claim_id, format: loss.text, numeral: 1 }] }]);
  const wrong = await lane(
    { draft: "Operating loss was $150M.", labels: { "$150M": { ...reported("C2.1"), sign: "-" } }, edits: new Error("rewrite down") },
    { packet: { ...PACKET, claims: [CLAIM, loss] } },
  );
  assert.equal(shown(wrong.segments), "Operating loss was ~~$150M~~ (the sources give $130M).", "compared by size, so corrected by size (#817)");
});

test("a draft cut off at its length limit says so in a note", async () => {
  const { segments } = await lane({ draft: "Revenue reached $62.1B, and", truncated: true, labels: { "$62.1B": reported(REVENUE) } });
  assert.equal(shown(segments), "Revenue reached {$62.1B}, and\n\n_The answer was cut off at its length limit, so it may end early._");
});

test("a figure the sources do not hold, or that no sealed ref can show, stays plain and is counted in one note", async () => {
  const { segments, calls } = await lane({
    draft: "Revenue reached $62.1B, and the backlog was $500B.",
    labels: { "$62.1B": reported(REVENUE), "$500B": { basis: "reported", source: null, what: "backlog" } },
    edits: () => [{ sentence: "s1", text: "Revenue reached $62.1B, and the backlog was $500B." }],
  });
  assert.equal(JSON.parse(calls[3]!.request.messages[1]!.content).sentences[0].problems[0], "$500B is not in the sources read (backlog): state only what they give, or leave it out.");
  assert.equal(shown(segments), "Revenue reached {$62.1B}, and the backlog was $500B.\n\n_1 figure could not be traced to the sources read._");
});

test("the sealer seals only the refs the shown segments cite, a fact by the binding it was given (#783)", () => {
  const [A, B, SOURCE_A, SOURCE_B] = ["fa000000-0000-4000-8000-000000000001", "fb000000-0000-4000-8000-000000000002", "5a000000-0000-4000-8000-000000000001", "5b000000-0000-4000-8000-000000000002"];
  const segment = (fact_id: string, source: string): PacketFigure => ({ id: "F1", company: "NVDA", segment: "Gaming", metric: "Revenue", value: "$2.5B", fact_id, source_ids: [source] });
  const sealer = createSealer([], [{ fact_id: A, unit: "currency" }, { fact_id: B, unit: "currency" }]);
  const shown = [sealer.value(segment(A, SOURCE_A))];
  sealer.value(segment(B, SOURCE_B));
  assert.deepEqual(shown, [{ type: "ref", ref_kind: "fact", ref_id: A, format: "$2.5B" }]);
  assert.deepEqual(sealer.sealed(shown), { fact_bindings: [{ fact_id: A, unit: "currency" }], source_refs: [SOURCE_A] }, "a fact asked for and not shown is not sealed");
  assert.deepEqual(sealer.sealed().fact_bindings, [{ fact_id: A, unit: "currency" }, { fact_id: B, unit: "currency" }], "without the segments, every ref written");
  assert.deepEqual(createSealer([]).value(segment(A, SOURCE_A)), { type: "text", text: "$2.5B" }, "an unbound fact stays plain");
});

test("a figure that holds only by its table's scale stays plain, since the seal reads no scale and would refuse it", async () => {
  const { segments, kinds } = await lane({ draft: "| Revenue ($M) | 62,100 |", labels: { "62,100": { ...reported(REVENUE), scale: "millions" } } });
  assert.deepEqual(kinds(), ["draft", "label", "relation"], "it matched, so nothing goes back");
  assert.equal(shown(segments), "| Revenue ($M) | 62,100 |\n\n_1 figure could not be traced to the sources read._");
});

test("a sentence quoting a claim the seal left out is left out, and a figure on that claim is plain", async () => {
  const { checked } = await lane({ draft: "Management said: [C1]\nRevenue reached $62.1B.", labels: { "$62.1B": reported(REVENUE) } });
  const dropped = proseSegments(checked, PACKET, createSealer([]), { withdrawn: [CLAIM.claim_id], unchecked: [] });
  assert.equal(shown(dropped), "Revenue reached {$62.1B}.\n\n_A claim this answer quoted is no longer citable, so it is left out._");
});

// Four quarters' operating margins and the engine's ranking of them, which holds no number.
const quarter = (id: string, period: string, value: number): PacketFigure =>
  ({ id, metric: "Operating margin", period, value: `${(value * 100).toFixed(2)}%`, quantity: { kind: "fraction", value }, result_id: `r-${id}`, source_ids: [] });
const QUARTERLY: EvidencePacket = {
  ...PACKET,
  figures: [
    quarter("F1", "Q1 FY2026", 0.4649), quarter("F2", "Q2 FY2026", 0.4688), quarter("F3", "Q3 FY2026", 0.4718), quarter("F4", "Q4 FY2026", 0.47),
    { id: "F5", metric: "Operating margin", period: "Q3 FY2026", value: "Q3 FY2026 has the highest operating margin of the 4 quarters ranked", ranking: true, result_id: "r-F5", source_ids: [] },
  ],
};
const EACH_QUARTER = [["F1"], ["F2"], ["F3"], ["F4"]];

test("a band over quarters that hold a lower margin goes back naming it, and its high end links", async () => {
  const { segments, calls } = await lane({
    draft: "Operating margin ranged from 46.88% to 47.18%.",
    labels: { "46.88%": derived("lowest", ...EACH_QUARTER), "47.18%": derived("highest", ...EACH_QUARTER) },
    edits: new Error("rewrite down"),
  }, { packet: QUARTERLY });
  const sent = JSON.parse(calls[3]!.request.messages[1]!.content) as { sentences: RewriteSentence[] };
  assert.deepEqual(sent.sentences[0]!.problems, ["46.88% is not what the sources give: they give 46.49%."]);
  assert.equal(shown(segments), "Operating margin ranged from ~~46.88%~~ (the sources give 46.49%) to {47.18%}.");
  assert.deepEqual(figures(segments)[0], {
    type: "figure",
    text: "47.18%",
    sources: ["F1", "F2", "F3", "F4"].map((id) => ({ ref_kind: "result", ref_id: `r-${id}`, format: QUARTERLY.figures.find((figure) => figure.id === id)!.value, period: QUARTERLY.figures.find((figure) => figure.id === id)!.period })),
    derivation: "highest",
    operands: [0, 1, 2, 3].map((index) => ({ add: [index], subtract: [], over: null })),
  });
});

test("a broken bound goes back and is struck saying what breaks it, and one that holds links", async () => {
  const { segments, calls } = await lane({
    draft: "Operating margin stayed above 47% in every quarter, and never above 48%.",
    labels: { "47%": derived("floor", ...EACH_QUARTER), "48%": derived("ceiling", ...EACH_QUARTER) },
    edits: new Error("rewrite down"),
  }, { packet: QUARTERLY });
  const sent = JSON.parse(calls[3]!.request.messages[1]!.content) as { sentences: RewriteSentence[] };
  assert.deepEqual(sent.sentences[0]!.problems, ["47% is not below every value it bounds: the lowest is 46.49%."]);
  assert.equal(shown(segments), "Operating margin stayed above ~~47%~~ (not below every value it bounds: the lowest is 46.49%) in every quarter, and never above {48%}.");
  const ceiling = await lane({ draft: "It stayed under 47.1%.", labels: { "47.1%": derived("ceiling", ...EACH_QUARTER) }, edits: new Error("rewrite down") }, { packet: QUARTERLY });
  assert.equal(shown(ceiling.segments), "It stayed under ~~47.1%~~ (not above every value it bounds: the highest is 47.180%).");
});

test("the labeller is told the four range derivations and sees no ranking entry, which the writer still sees", async () => {
  const { calls } = await lane({ draft: "Q3 had the highest margin, 47.18%.", labels: { "47.18%": derived("highest", ...EACH_QUARTER) } }, { packet: QUARTERLY });
  const label = calls.find((call) => call.kind === "label")!.request;
  const entries = label.messages[1]!.content.split("Evidence entries")[1]!;
  assert.match(entries, /F4: NVIDIA Corporation, Operating margin, Q4 FY2026/u);
  assert.doesNotMatch(entries, /F5/u, "a ranking holds no number to point at");
  for (const derivation of ["lowest", "highest", "floor", "ceiling"]) assert.match(label.messages[0]!.content, new RegExp(`\\b${derivation}\\b`, "u"));
  assert.match(calls[0]!.request.messages[1]!.content, /Q3 FY2026 has the highest operating margin of the 4 quarters ranked/u);
});

// The #800 eval's one false correction: "rose from 10.62% [F41]" was struck as 11.37%,
// since the labeller pointed at F42.
const SPREAD: EvidencePacket = { ...PACKET, figures: [...PACKET.figures, quarter("F41", "Q1 FY2026", 0.1062), quarter("F42", "Q2 FY2026", 0.1137)] };

test("a citation and a label settle a figure by one table: struck or sent back only when uncited or agreed", () => {
  const ref = (id: string) => parsePacketRef(id, SPREAD)!;
  const at = (text: string) => enumerateNumerals(text)[0]!;
  const asReported = (id: string, extra: object = {}) => ({ kind: "figure", label: { basis: "reported", source: ref(id), sign: null, scale: null, ...extra } }) as const;
  const gap = { kind: "figure", label: { basis: "derived", derivation: "difference", operands: [["F42"], ["F41"]].map(([id]) => ({ add: [ref(id!)], subtract: [], over: null })), sign: null, scale: null } } as const;
  const offFile = { kind: "figure", label: { basis: "off_file", what: "a later quarter" } } as const;
  const name = { kind: "name" } as const;
  const settled = (text: string, label: Parameters<typeof settle>[1], cited: string[]) => {
    const { label: kept, verdict } = settle(at(text), label, cited.map(ref), SPREAD);
    return kept === null ? "unsettled" : kept.kind === "name" ? "name" : `${kept.label.basis === "reported" ? JSON.stringify(kept.label.source) : kept.label.basis} ${verdict?.kind}`;
  };
  const F41 = JSON.stringify(ref("F41"));
  const F42 = JSON.stringify(ref("F42"));
  // No citation: the label, as before.
  assert.equal(settled("10.62%", asReported("F42"), []), `${F42} wrong`);
  assert.equal(settled("10.62%", offFile, []), "off_file not_checkable");
  // A name stays a name.
  assert.equal(settled("10.62%", name, ["F41"]), "name");
  // Agreement: the label, so a wrong figure is still wrong.
  assert.equal(settled("12.00%", asReported("F41"), ["F41"]), `${F41} wrong`);
  assert.equal(settled("0.75 points", gap, ["F41", "F42"]), "derived derived_ok");
  // Disagreement: whichever reading holds, the cited entry first; else unsettled.
  assert.equal(settled("10.62%", asReported("F42"), ["F41"]), `${F41} matched`);
  assert.equal(settled("11.37%", asReported("F42"), ["F41"]), `${F42} matched`);
  assert.equal(settled("12.00%", asReported("F42"), ["F41"]), "unsettled");
  assert.equal(settled("0.75 points", gap, ["F41"]), "derived derived_ok", "the label holds though the citation names one operand");
  // No label, or off file, while cited: the cited entry, read as reported.
  assert.equal(settled("10.62%", null, ["F41"]), `${F41} matched`);
  assert.equal(settled("10.6%", offFile, ["F41"]), `${F41} matched`);
  assert.equal(settled("13%", offFile, ["F41"]), "unsettled");
  assert.equal(settled("10.62%", null, ["F41", "F42"]), "unsettled", "two cited entries are no one reported value");
  assert.equal(settled("12.00%", asReported("F41"), ["F41", "F42"]), "unsettled", "a citation naming more entries than the label disagrees");
  // The cited reading takes the labeller's scale: 62,100 in a table in millions.
  assert.equal(settled("62,100", asReported(idOf("Revenue", "Q3 FY2026"), { scale: "millions" }), [REVENUE]), `${JSON.stringify(ref(REVENUE))} matched`);
  // The invariant, over every label and citation: struck or sent back only uncited or agreed.
  for (const label of [asReported("F41"), asReported("F42"), gap, offFile, name, null]) {
    for (const cited of [[], ["F41"], ["F42"], ["F41", "F42"]]) {
      for (const text of ["10.62%", "11.37%", "12.00%", "0.75 points"]) {
        const { label: kept, verdict } = settle(at(text), label, cited.map(ref), SPREAD);
        if (verdict?.kind !== "wrong" && !(kept?.kind === "figure" && kept.label.basis === "off_file")) continue;
        const named = label?.kind !== "figure" ? null : label.label.basis === "reported" ? [label.label.source] : label.label.basis === "derived" ? label.label.operands.flatMap((operand) => operand.add) : null;
        assert.ok(cited.length === 0 || (named?.length === cited.length && named.every((entry) => cited.some((id) => JSON.stringify(ref(id)) === JSON.stringify(entry)))), `${text} ${JSON.stringify(label)} cited ${cited}`);
      }
    }
  }
});

test("a figure the writer cited links to that entry, though the labeller pointed at its neighbour", async () => {
  const { segments, kinds } = await lane({ draft: "Operating margin rose from 10.62% [F41] to 11.37% [F42].", labels: { "10.62%": reported("F42"), "11.37%": reported("F42") } }, { packet: SPREAD });
  assert.deepEqual(kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(segments), "Operating margin rose from {10.62%} to {11.37%}.");
  assert.deepEqual(figures(segments).map((figure) => figure.sources.map((source) => source.ref_id)), [["r-F41"], ["r-F42"]]);
});

test("a cited figure neither reading holds stays plain, counted in the note, and never goes back", async () => {
  const { segments, calls } = await lane({
    draft: "Operating margin reached 12.00% [F41]. Revenue reached $72.1B.",
    labels: { "12.00%": reported("F42"), "$72.1B": reported(REVENUE) },
    edits: new Error("rewrite down"),
  }, { packet: SPREAD });
  const sent = JSON.parse(calls[3]!.request.messages[1]!.content) as { sentences: RewriteSentence[] };
  assert.deepEqual(sent.sentences.map((sentence) => [sentence.id, sentence.problems]), [["s2", ["$72.1B is not what the sources give: they give $62.1B."]]]);
  assert.equal(shown(segments), "Operating margin reached 12.00%. Revenue reached ~~$72.1B~~ (the sources give $62.1B).\n\n_1 figure could not be traced to the sources read._");
});

test("citation markers never show, bind to the figure before them, and are never labelled", async () => {
  const draft = "Revenue reached $62.1B [F8], up 58% [F4, F8] from $39.3B [F4][F999] a year ago.\n\n"
    + "- Quarterly revenue ran from $26.0B [F1] to $62.1B [F1–F8].\n- Gross margin was 74.40% [F9-F12].";
  const { segments, calls } = await lane({
    draft,
    labels: { "$62.1B": reported(REVENUE), "58%": derived("growth", [YEAR_AGO], [REVENUE]), "$39.3B": reported(YEAR_AGO), "$26.0B": reported("F1"), "74.40%": reported(GROSS_MARGIN) },
  });
  assert.equal(shown(segments), "Revenue reached {$62.1B}, up {58%} from {$39.3B} a year ago.\n\n- Quarterly revenue ran from {$26.0B} to {$62.1B}.\n- Gross margin was {74.40%}.");
  assert.deepEqual(marked(calls[1]!.request).map(([, text]) => text), ["$62.1B", "58%", "$39.3B", "$26.0B", "$62.1B", "74.40%"]);
  for (const call of calls.filter((entry) => entry.kind === "label" || entry.kind === "relation")) assert.match(call.request.messages[1]!.content, /\[F4, F8\]/u, `${call.kind} sees the markers`);
  assert.match(calls[0]!.request.messages[0]!.content, /"74\.40% \[F40\]", "\+58% \[F4, F8\]"/u, "the writer is asked for them");
});

test("a labeller failure still links the cited figures that hold, and strikes none", async () => {
  const { segments, kinds } = await lane({ draft: "Revenue reached $62.1B [F8], up from $39.3B, and gross margin was 75.0% [F12].", labels: new Error("labeller down") });
  assert.deepEqual(kinds(), ["draft", "label", "relation"]);
  assert.equal(shown(segments), `Revenue reached {$62.1B}, up from $39.3B, and gross margin was 75.0%.${UNCHECKED}`);
});

test("a labeller failure leaves no note when every figure in the text links", async () => {
  const { segments } = await lane({ draft: "Revenue reached $62.1B [F8] in Q4 FY2026.", labels: new Error("labeller down") });
  assert.equal(shown(segments), "Revenue reached {$62.1B} in Q4 FY2026.");
});

test("a citation agrees with a label only when both name the same entries", async () => {
  const gap = await lane({ draft: "Revenue rose $22.8B [F4, F8].", labels: { "$22.8B": reported(REVENUE) }, edits: new Error("rewrite down") });
  assert.deepEqual(gap.kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(gap.segments), "Revenue rose $22.8B.\n\n_1 figure could not be traced to the sources read._");
  // The labeller left F1 out of the range the writer cited: the citation's own range holds.
  const band = await lane({ draft: "Operating margin ranged from 46.49% [F1–F4].", labels: { "46.49%": derived("lowest", ["F2"], ["F3"], ["F4"]) }, edits: new Error("rewrite down") }, { packet: QUARTERLY });
  assert.equal(shown(band.segments), "Operating margin ranged from {46.49%}.");
  assert.deepEqual(figures(band.segments)[0]!.sources.map((source) => source.ref_id), ["r-F1", "r-F2", "r-F3", "r-F4"]);
  const neither = await lane({ draft: "Operating margin ranged from 46.60% [F1–F4].", labels: { "46.60%": derived("lowest", ["F2"], ["F3"], ["F4"]) }, edits: new Error("rewrite down") }, { packet: QUARTERLY });
  assert.deepEqual(neither.kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(neither.segments), "Operating margin ranged from 46.60%.\n\n_1 figure could not be traced to the sources read._");
});

test("a bracket cites only the figure right before it, and leaves no double space", async () => {
  const later = await lane({ draft: "Operating margin was 10.62% [F41], below the next quarter [F42].", labels: { "10.62%": reported("F42") }, edits: new Error("rewrite down") }, { packet: SPREAD });
  assert.deepEqual(later.kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(later.segments), "Operating margin was {10.62%}, below the next quarter.");
  assert.deepEqual(figures(later.segments).map((figure) => figure.sources.map((source) => source.ref_id)), [["r-F41"]]);
  // The year is right before the bracket, so the bracket cites the year, and $62.1B goes uncited.
  const year = await lane({ draft: "Revenue reached $62.1B in 2026 [F8].", labels: { "$62.1B": reported(REVENUE) } });
  assert.equal(shown(year.segments), "Revenue reached {$62.1B} in 2026.");
  const leading = await lane({ draft: "Revenue reached $62.1B. [F8] Gross margin was 74.40%[F12] for the quarter.", labels: { "$62.1B": reported(REVENUE), "74.40%": reported(GROSS_MARGIN) } });
  assert.equal(shown(leading.segments), "Revenue reached {$62.1B}. Gross margin was {74.40%} for the quarter.");
  // A bold figure ends before its closing marks, and its bracket still cites it.
  const bold = await lane({ draft: "Operating margin was **10.62%** [F41].", labels: { "10.62%": reported("F42") }, edits: new Error("rewrite down") }, { packet: SPREAD });
  assert.deepEqual(bold.kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.deepEqual(figures(bold.segments).map((figure) => figure.sources.map((source) => source.ref_id)), [["r-F41"]]);
});

test("a citation reads ranges with any dash or a bare end, and lists with commas or semicolons", async () => {
  const { segments, calls } = await lane({
    draft: "Operating margin ranged from 46.49% [F1–4] to 47.18% [F1; F2; F3; F4], stayed above 46% [F1—F4] and under 48% [F1 − F4].",
    labels: { "46.49%": derived("lowest", ...EACH_QUARTER), "47.18%": derived("highest", ...EACH_QUARTER), "46%": derived("floor", ...EACH_QUARTER), "48%": derived("ceiling", ...EACH_QUARTER) },
  }, { packet: QUARTERLY });
  assert.deepEqual(marked(calls[1]!.request).map(([, text]) => text), ["46.49%", "47.18%", "46%", "48%"]);
  assert.equal(shown(segments), "Operating margin ranged from {46.49%} to {47.18%}, stayed above {46%} and under {48%}.");
});

test("the cited reading takes the sign the labelled figure is compared with", async () => {
  const { segments } = await lane({ draft: "Operating margin fell to 10.62% [F41].", labels: { "10.62%": { ...derived("margin", [YEAR_AGO], [REVENUE]), sign: "-" } } }, { packet: SPREAD });
  assert.equal(shown(segments), "Operating margin fell to {10.62%}.");
  assert.deepEqual(figures(segments)[0]!.sources.map((source) => source.ref_id), ["r-F41"]);
});

test("a broken bound is struck naming what breaks it, signed; an unsigned bound over losses stays plain", async () => {
  const loss = (id: string, value: number): PacketFigure =>
    ({ id, metric: "Operating income", period: id, value: `-$${-value / 1e6}M`, quantity: { kind: "amount", value }, result_id: `r-${id}`, source_ids: [] });
  const LOSSES: EvidencePacket = { ...PACKET, figures: [loss("F1", -134e6), loss("F2", -180e6)] };
  const bound = (derivation: string) => ({ ...derived(derivation, ["F1"], ["F2"]), sign: "-" });
  // "Under $200M" may bound the losses' size or the income's value, and the check reads no word.
  const under = await lane({ draft: "Operating losses stayed under $200M.", labels: { "$200M": bound("ceiling") } }, { packet: LOSSES });
  assert.deepEqual(under.kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(under.segments), "Operating losses stayed under $200M.\n\n_1 figure could not be traced to the sources read._");
  const income = await lane({ draft: "Operating income stayed above $100M.", labels: { "$100M": bound("floor") } }, { packet: LOSSES });
  assert.equal(shown(income.segments), "Operating income stayed above $100M.\n\n_1 figure could not be traced to the sources read._", "never linked as holding");
  const MIXED: EvidencePacket = { ...PACKET, figures: [quarter("F1", "Q1 FY2026", -0.2), quarter("F2", "Q2 FY2026", 0.1)] };
  const margin = await lane({ draft: "Operating margin stayed above 5%.", labels: { "5%": derived("floor", ["F1"], ["F2"]) }, edits: new Error("rewrite down") }, { packet: MIXED });
  assert.equal(shown(margin.segments), "Operating margin stayed above ~~5%~~ (not below every value it bounds: the lowest is -20.00%).");
});

test("an edit that fixes one figure and leaves another no less settled than before is kept", async () => {
  const { segments } = await lane({
    draft: "Operating margin was 12.00% [F41] and revenue reached $72.1B [F8].",
    labels: { "12.00%": reported("F42"), "$72.1B": reported(REVENUE), "$62.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Operating margin was 12.00% [F41] and revenue reached $62.1B [F8]." }],
  }, { packet: SPREAD });
  assert.equal(shown(segments), "Operating margin was 12.00% and revenue reached {$62.1B}.\n\n_1 figure could not be traced to the sources read._");
});

test("a relation finding takes in any citation it cuts, shows without markers, and is dropped when only markers are left", async () => {
  const finding = (quote: string, correction: string) => [{ quote, problem: "the sources say otherwise", correction }];
  const marker = await lane({ draft: "Revenue reached $62.1B [F8], below a year ago.", labels: { "$62.1B": reported(REVENUE) }, findings: finding("Revenue reached $62.1B [F8]", "[F4]"), edits: new Error("rewrite down") });
  assert.equal(shown(marker.segments), "Revenue reached {$62.1B}, below a year ago.");
  const leading = await lane({ draft: "Revenue reached $62.1B [F8] and fell.", labels: { "$62.1B": reported(REVENUE) }, findings: finding("[F8] and fell", "and rose [F8]"), edits: new Error("rewrite down") });
  assert.equal(shown(leading.segments), "Revenue reached {$62.1B} ~~and fell~~ (and rose).");
  const cut = await lane({ draft: "Revenue grew 58% [F4, F8], below a year ago.", labels: { "58%": derived("growth", [YEAR_AGO], [REVENUE]) }, findings: finding("F8], below a year ago", "above a year ago"), edits: new Error("rewrite down") });
  assert.equal(shown(cut.segments), "Revenue grew {58%}~~, below a year ago~~ (above a year ago).");
  for (const segment of [marker, leading, cut].flatMap((run) => run.segments)) {
    if (segment.type === "struck") assert.ok(/^\S/u.test(segment.text) && segment.reason !== "", JSON.stringify(segment));
  }
});

// The #800 eval had two turns that labelled no figure, and no reply kept to say why.
test("each round keeps the labeller's and the relation check's replies as written", async () => {
  const { checked } = await lane({
    draft: "Revenue reached $72.1B.",
    labels: { "$72.1B": reported(REVENUE), "$62.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Revenue reached $62.1B." }],
    recheck: { labels: new Error("labeller down") },
  });
  assert.equal(checked.draft.replies.labeller, fence("labels", { labels: [], figures: [{ id: "n1", ...reported(REVENUE) }] }));
  assert.equal(checked.draft.replies.relation, fence("findings", []));
  assert.deepEqual(checked.rewrite?.recheck?.replies, { labeller: null, relation: fence("findings", []) }, "a failed call wrote no reply");
});

test("a citation that disagrees with a bound over sums is not read over its entries one by one", async () => {
  // Each quarter's margin is under 50%; their sum is not.
  const summed = { basis: "derived", derivation: "ceiling", operands: [{ add: ["F1", "F2", "F3", "F4"], subtract: [], over: null }], sign: null, scale: null };
  const { segments, kinds } = await lane({ draft: "Operating margin summed under 50% [F1, F2].", labels: { "50%": summed }, edits: new Error("rewrite down") }, { packet: QUARTERLY });
  assert.deepEqual(kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(segments), "Operating margin summed under 50%.\n\n_1 figure could not be traced to the sources read._");
});

test("an edit that trades a draft's unsettled figure for a new unsettled one keeps the draft", async () => {
  const { segments } = await lane({
    draft: "Operating margin was 12.00% [F41] and revenue reached $72.1B [F8].",
    labels: { "12.00%": reported("F42"), "$72.1B": reported(REVENUE), "$82.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: `Revenue reached $82.1B [${YEAR_AGO}].` }],
  }, { packet: SPREAD });
  assert.equal(shown(segments), "Operating margin was 12.00% and revenue reached ~~$72.1B~~ (the sources give $62.1B).\n\n_1 figure could not be traced to the sources read._");
});

test("negative points that break a bound stated as a percent keep their minus sign", async () => {
  const spread = (id: string, value: number): PacketFigure =>
    ({ id, metric: "Margin spread", period: id, value: `${(value * 100).toFixed(1)} pts`, quantity: { kind: "points", value }, result_id: `r-${id}`, source_ids: [] });
  const SPREADS: EvidencePacket = { ...PACKET, figures: [spread("F1", -0.152), spread("F2", 0.164)] };
  const { segments } = await lane({ draft: "The margin spread stayed above 10%.", labels: { "10%": derived("floor", ["F1"], ["F2"]) }, edits: new Error("rewrite down") }, { packet: SPREADS });
  assert.equal(shown(segments), "The margin spread stayed above ~~10%~~ (the sources give -15.20 percentage points).");
});

test("a run of brackets that leads its text, or follows an open parenthesis, leaves no doubled space", async () => {
  const leading = await lane({ draft: `Revenue reached $62.1B. [${YEAR_AGO}][${REVENUE}] Gross margin was 74.40%.`, labels: { "$62.1B": reported(REVENUE), "74.40%": reported(GROSS_MARGIN) } });
  assert.equal(shown(leading.segments), "Revenue reached {$62.1B}. Gross margin was {74.40%}.");
  const opened = await lane({ draft: `Revenue reached $62.1B ([${REVENUE}] the latest quarter).`, labels: { "$62.1B": reported(REVENUE) } });
  assert.equal(shown(opened.segments), "Revenue reached {$62.1B} (the latest quarter).");
});

test("an italic figure keeps its scale and its citation, and a run binds through closing marks", async () => {
  const italic = await lane({ draft: `Revenue reached _$62.1B_ [${REVENUE}].`, labels: { "$62.1B": reported(REVENUE) }, edits: new Error("rewrite down") });
  assert.equal(shown(italic.segments), "Revenue reached _{$62.1B}_.");
  const bold = await lane({ draft: "Operating margin stayed above **46% [F1]** [F2–F4].", labels: { "46%": derived("floor", ...EACH_QUARTER) } }, { packet: QUARTERLY });
  assert.deepEqual(figures(bold.segments).map((figure) => figure.sources.map((source) => source.ref_id)), [["r-F1", "r-F2", "r-F3", "r-F4"]]);
});

test("a relation finding about citations alone sends nothing back", async () => {
  const { segments, kinds } = await lane({
    draft: `Revenue reached $62.1B [${REVENUE}].`,
    labels: { "$62.1B": reported(REVENUE) },
    findings: [{ quote: `Revenue reached $62.1B [${REVENUE}]`, problem: "it cites the wrong entry", correction: `[${YEAR_AGO}]` }],
  });
  assert.deepEqual(kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(segments), "Revenue reached {$62.1B}.");
});

test("a relation finding that strikes nothing a reader sees sends nothing back", async () => {
  // Its quote and correction differ only in citations.
  const recited = await lane({
    draft: `Revenue reached $62.1B [${REVENUE}].`,
    labels: { "$62.1B": reported(REVENUE) },
    findings: [{ quote: `Revenue reached $62.1B [${REVENUE}]`, problem: "it cites the wrong entry", correction: `Revenue reached $62.1B [${YEAR_AGO}]` }],
    edits: new Error("rewrite down"),
  });
  assert.deepEqual(recited.kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(recited.segments), "Revenue reached {$62.1B}.");
  // Its quote cuts inside a citation.
  const cut = await lane({
    draft: `Revenue grew 58% [${YEAR_AGO}, ${REVENUE}].`,
    labels: { "58%": derived("growth", [YEAR_AGO], [REVENUE]) },
    findings: [{ quote: `${REVENUE}]`, problem: "it cites the wrong entry", correction: "F9]" }],
    edits: new Error("rewrite down"),
  });
  assert.deepEqual(cut.kinds(), ["draft", "label", "relation"], "nothing goes back");
  assert.equal(shown(cut.segments), "Revenue grew {58%}.");
});

test("an edit that rewrites an unsettled figure's form, not its value, is kept", async () => {
  const { segments } = await lane({
    draft: "Operating margin was 15.00% [F41] and revenue reached $72.1B [F8].",
    labels: { "15.00%": reported("F42"), "15%": reported("F42"), "$72.1B": reported(REVENUE), "$62.1B": reported(REVENUE) },
    edits: () => [{ sentence: "s1", text: "Operating margin was 15% [F41] and revenue reached $62.1B [F8]." }],
  }, { packet: SPREAD });
  assert.equal(shown(segments), "Operating margin was 15% and revenue reached {$62.1B}.\n\n_1 figure could not be traced to the sources read._");
});

test("a labeller that corrects its own reply is read by its last block", async () => {
  const { segments } = await lane({ draft: "Revenue reached $62.1B, up 58% on the year.", labels: { "$62.1B": reported(REVENUE), "58%": derived("growth", [YEAR_AGO], [REVENUE]) }, relabelled: true });
  assert.equal(shown(segments), "Revenue reached {$62.1B}, up {58%} on the year.");
});

test("a draft the model could not write is no answer", async () => {
  const createClient = () => async (): Promise<LlmChatResult> => {
    throw new Error("down");
  };
  assert.equal(await checkedProse({ question: "q", conversation: [], packet: PACKET, remainingMs: () => 120_000 }, checkedProseModels(ENV, createClient), (_tool, _label, run) => run()), null);
});
