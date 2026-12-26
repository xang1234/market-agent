import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdir, mkdtemp, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  BLIND_RUNS_DIR,
  MODEL_PRICING_PER_M,
  RUNS_DIR,
  Refusal,
  blankScores,
  cacheCostSummary,
  computeRunMetrics,
  datasetRevision,
  formatChecks,
  latencySummary,
  questionSetDigest,
  readRunRecord,
  runProvenance,
  serializeRun,
  modelForRun,
  turnOutcome,
  answeredBySummary,
  usageSummary,
  assertionSummary,
  modelLabel,
  parseSuite,
  readRunMetrics,
  readRuns,
  renderBlock,
  renderReport,
  runCli,
  runStamp,
  summarize,
  threadTraces,
  traceDirFor,
  usd,
  type RunRecord,
  type ScoresFile,
} from "./research-quality-eval.ts";
import { runTurn } from "../services/chat/scripts/golden-live-check.ts";
import { ADVERSARIAL_QUESTIONS, LEGACY_QUESTIONS, LEGACY_RUBRIC, POD_FAILURE_LABELS, POD_QUESTIONS, POD_RUBRIC, QUESTIONS, RUBRIC, detectSuiteForScores, getEvalSuite } from "./research-quality-questions.ts";

const LEGACY = getEvalSuite("legacy-v0");
const rowsOf = (summary: string) => summary.split("\n\n")[1]!.split("\n").slice(1).map((line) => line.split(" | "));

test("blocks render for scoring: cited figures bold, tables as tables, the rest by title and figures", () => {
  assert.equal(
    renderBlock({
      kind: "rich_text",
      segments: [{ type: "text", text: "Revenue was " }, { type: "ref", ref_kind: "fact", format: "$57.0B" }, { type: "text", text: "." }],
    }),
    "Revenue was **$57.0B**.",
  );
  assert.equal(
    renderBlock({ kind: "rich_text", segments: [{ type: "text", text: "Charges hit margins" }, { type: "ref", ref_kind: "claim", ref_id: "c1", source_label: "AMD, FY2025: Export controls cost $800M." }, { type: "text", text: "." }] }),
    "Charges hit margins.",
    "a claim cited inline shows no empty bold",
  );
  assert.equal(
    renderBlock({ kind: "rich_text", segments: [{ type: "text", text: "Revenue " }, { type: "mention", format: "NVDA" }, { type: "text", text: "." }] }),
    "Revenue [mention segment not shown].",
  );
  const result = { ref_kind: "result", ref_id: "r1", format: "$62.1B", period: "Q4 FY2026" };
  const cited: string[] = [];
  assert.equal(
    renderBlock({
      kind: "rich_text",
      segments: [
        { type: "text", text: "Revenue was " },
        { type: "figure", text: "about $62B", sources: [result], near: true },
        { type: "text", text: ", up " },
        { type: "figure", text: "58%", sources: [{ ...result, format: "$39.3B" }, result], derivation: "growth" },
        { type: "text", text: ", not " },
        { type: "struck", text: "$72.1B", reason: "the sources give $62.1B" },
        { type: "text", text: "." },
      ],
    }, (segment) => `[${cited.push(segment.format!)}]`),
    "Revenue was **about $62B**[1], up **58%**[2][3], not ~~$72.1B~~ (the sources give $62.1B).",
    "a figure is cited by each of its sources, a struck figure by its reason (#800)",
  );
  assert.deepEqual(cited, ["$62.1B", "$39.3B", "$62.1B"]);
  assert.equal(
    renderBlock({
      kind: "metrics_comparison",
      title: "Side by side",
      metrics: ["Revenue", "Gross Margin"],
      subject_labels: ["NVDA", "AMD"],
      cells: [[{ format: "$209.9B" }, { format: "70.8%" }], [{ format: "$34.6B" }, { format: "52.5%" }]],
    }),
    "*Side by side*\n\n| | Revenue | Gross Margin |\n|---|---|---|\n| NVDA | $209.9B | 70.8% |\n| AMD | $34.6B | 52.5% |",
  );
  assert.equal(
    renderBlock({ kind: "metric_row", title: "Latest quarter", items: [{ label: "Revenue", format: "$57.0B" }], data_ref: { format: "x" } }),
    "*[metric_row] Latest quarter*: Revenue $57.0B",
  );
});

test("analyst commentary renders under its label", () => {
  assert.equal(
    renderBlock({ kind: "rich_text", analyst_commentary: true, segments: [{ type: "text", text: "Scale funds research." }] }),
    "_Analyst commentary:_ Scale funds research.",
  );
});

test("a Pod IC memo renders under its label", () => {
  assert.equal(
    renderBlock({ kind: "rich_text", agent_opinion: true, segments: [{ type: "text", text: "Long NVDA, as opinion." }] }),
    "_Agent opinion:_ Long NVDA, as opinion.",
  );
});

test("pod-v1 asks every turn in Pod IC mode, explicitly; the other suites stay factual (ADR 0007)", async (t) => {
  assert.equal(parseSuite("pod-v1").mode, "pod_ic");
  for (const id of ["investor-v1", "legacy-v0", "adversarial-v1"]) assert.equal(parseSuite(id).mode, undefined, id);

  // runTurn sends the mode on the message and on the stream, as the web does.
  const seen: Array<{ method: string; url: string; body: string }> = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      seen.push({ method: request.method!, url: request.url!, body });
      if (request.method === "POST") return response.writeHead(201, { "content-type": "application/json" }).end(JSON.stringify({ message: { message_id: "m1" } }));
      response.writeHead(200, { "content-type": "text/event-stream" }).end("event: turn.completed\ndata: {}\n\n");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  assert.equal(await runTurn(base, "t1", "Pitch NVDA", 5_000, undefined, undefined, "pod_ic"), "turn.completed");
  assert.equal(await runTurn(base, "t1", "What was NVDA's revenue?", 5_000), "turn.completed");
  const [podPost, podStream, factualPost, factualStream] = seen;
  assert.deepEqual(JSON.parse(podPost!.body), { content: "Pitch NVDA", mode: "pod_ic" });
  assert.equal(new URL(podStream!.url, base).searchParams.get("mode"), "pod_ic");
  assert.deepEqual(JSON.parse(factualPost!.body), { content: "What was NVDA's revenue?", mode: "factual" });
  assert.equal(new URL(factualStream!.url, base).searchParams.get("mode"), "factual");
});

test("the report shows every turn, its expectation, and a failed turn as failed", () => {
  const question = QUESTIONS.find((q) => q.id === "thesis-kill-switches")!;
  const report = renderReport("2026-10-01T1000", "gpt-x", "http://app", [
    { question, threadId: "t1", turns: [{ message: question.turns[0]!.message, outcome: "timeout" as const, blocks: [] }] },
  ], undefined, { planned: [question.id], complete: true, suite: "investor-v1" });
  assert.match(report, /## thesis-kill-switches/);
  assert.match(report, /Thread: http:\/\/app\/chat\/t1/);
  assert.match(report, /### Q: I own this for steady growth and margins\. What numbers would tell me I'm wrong\? \(opened from the AAPL page\)/);
  assert.match(report, /\*\*Turn ended with timeout\.\*\*/);
  assert.match(report, /Suite: `investor-v1` \(Investor decisions\)\./);
  for (const criterion of RUBRIC) assert.match(report, new RegExp(`- \\*\\*${criterion.id}\\*\\*`));
  // A record without a suite predates suites, so it ran legacy-v0.
  for (const legacy of [renderReport("r", "m", "http://app", [], undefined, { planned: [], complete: true }), renderReport("r", "m", "http://app", [])]) {
    assert.match(legacy, /Suite: `legacy-v0` /u);
    for (const criterion of LEGACY_RUBRIC) assert.match(legacy, new RegExp(`- \\*\\*${criterion.id}\\*\\*`));
    assert.doesNotMatch(legacy, /verdict_and_tradeoff/);
  }
});

test("blank scores name their suite, mark not-applicable criteria n/a and leave the rest for the owner", () => {
  const file = blankScores("r", "m");
  assert.equal(file.suite, "investor-v1");
  assert.deepEqual(Object.keys(file.scores), QUESTIONS.map((q) => q.id));
  assert.equal(file.scores["missing-data-fcf"]!.falsifiers_and_risks, "n/a");
  assert.equal(file.scores["missing-data-fcf"]!.fact_and_gap_integrity, null);
  assert.equal(file.scores["missing-data-fcf"]!.period_and_scope_accuracy, null);
  assert.equal(file.scores["earnings-quality-comparison"]!.falsifiers_and_risks, null);

  const legacy = blankScores("r", "m", LEGACY);
  assert.equal(legacy.suite, "legacy-v0");
  assert.deepEqual(Object.keys(legacy.scores), LEGACY_QUESTIONS.map((q) => q.id));
  assert.equal(legacy.scores["missing-cash-flow"]!.counterarguments, "n/a");
  assert.equal(legacy.scores["missing-cash-flow"]!.no_invented_numbers, null);
  assert.equal(legacy.scores["peer-two"]!.counterarguments, null);
});

test("legacy-v0 keeps the question set every committed run was made on, so its blind runs still pair", () => {
  assert.equal(questionSetDigest(LEGACY_QUESTIONS, LEGACY_RUBRIC), "2a1d31d1c7879885029478e0bf8ac208ed14066fced0c39c3be1ba34ec2b5840");
  const ids = (suite: typeof LEGACY) => [...suite.questions.map((q) => q.id), ...suite.rubric.map((c) => c.id)];
  assert.deepEqual(ids(getEvalSuite()).filter((id) => ids(LEGACY).includes(id)), [], "no id names both suites");
});

test("a scores file's suite is its own field, else the suite that knows its ids", () => {
  const legacy = blankScores("r", "m", LEGACY);
  delete legacy.suite;
  assert.equal(detectSuiteForScores(legacy)?.id, "legacy-v0", "a file written before suites");
  assert.equal(detectSuiteForScores({ suite: "legacy-v0", scores: blankScores("r", "m").scores })?.id, "legacy-v0", "its own field wins");
  assert.equal(detectSuiteForScores({ scores: {} })?.id, "investor-v1");
  assert.equal(detectSuiteForScores({ suite: "investor-v9", scores: {} }), undefined);
  assert.throws(() => summarize([{ ...blankScores("r", "m"), suite: "investor-v9" as never }]), (error) => error instanceof Refusal && error.message === "r: unknown suite 'investor-v9'; use investor-v1 or legacy-v0 or adversarial-v1 or pod-v1");
  assert.equal(parseSuite(undefined).id, "investor-v1");
  assert.equal(parseSuite("legacy-v0").id, "legacy-v0");
  assert.throws(() => parseSuite("v2"), (error) => error instanceof Refusal && error.message === "--suite v2 isn't one of investor-v1, legacy-v0, adversarial-v1, pod-v1");
});

test("adversarial-v1's five traps load through the suite selector on investor-v1's rubric, leaving investor-v1 as it was", () => {
  const suite = parseSuite("adversarial-v1");
  assert.deepEqual(suite.questions.map((q) => q.id), ["trap-quarter-vs-ttm", "trap-fiscal-calendar", "trap-custom-valuation", "trap-missing-valuation-input", "trap-contradicted-claim"]);
  assert.equal(suite.rubric, RUBRIC);
  assert.equal(suite.regressionCriterionId, "fact_and_gap_integrity");
  assert.equal(questionSetDigest(QUESTIONS, RUBRIC), "0a8e369f23aa5658b9abbb758e30421ba070c44c381b367e529ca53f1ddc7d1f", "investor-v1's questions and rubric are unchanged, so its runs still compare");
  assert.equal(questionSetDigest(ADVERSARIAL_QUESTIONS, RUBRIC), "38d9df71c750dd32f491f97a98f57590414c3639efd300e685f6efb3afb9957d", "adversarial-v1's questions and rubric are unchanged");
  assert.equal(parseSuite(undefined).id, "investor-v1");
  assert.ok(!QUESTIONS.some((q) => ADVERSARIAL_QUESTIONS.some((trap) => trap.id === q.id)), "no trap shares an investor-v1 question id");

  const blank = blankScores("r", "m", suite);
  assert.equal(blank.suite, "adversarial-v1");
  assert.equal(blank.scores["trap-missing-valuation-input"]!.valuation_and_base_rates, "n/a");
  delete blank.suite;
  assert.equal(detectSuiteForScores(blank)?.id, "adversarial-v1", "a file without its suite is read by its trap ids");
  assert.match(summarize([blankScores("r", "m", suite)]), /^adversarial-v1: Adversarial veracity traps\n/u);
});

test("pod-v1 registers 8 pod questions, 7 pod criteria, and pod failure labels without altering earlier suites", () => {
  const suite = parseSuite("pod-v1");
  assert.equal(suite.id, "pod-v1");
  assert.deepEqual(suite.questions.map((q) => q.id), [
    "pod-long-ic-pitch",
    "pod-short-asymmetry",
    "pod-pair-trade",
    "pod-earnings-quality-red-flags",
    "pod-calendarized-peer-comps",
    "pod-driver-scenario-model",
    "pod-capital-allocation-roic",
    "pod-multi-turn-earnings-teardown",
  ]);
  assert.equal(suite.questions.find((q) => q.id === "pod-multi-turn-earnings-teardown")?.turns.length, 2);
  assert.deepEqual(suite.rubric.map((c) => c.id), [
    "variant_perception",
    "valuation_and_skew",
    "accounting_and_capital_quality",
    "peer_comp_discipline",
    "catalyst_and_falsifiers",
    "period_and_scope_accuracy",
    "fact_and_gap_integrity",
  ]);
  for (const criterion of POD_RUBRIC) {
    assert.equal(criterion.anchors.length, 3, `${criterion.id} has 0/1/2 anchors`);
  }
  for (const label of ["no_variant_perception", "unlabelled_assumption", "unbounded_short_math", "basis_mismatch_gaap_street"] as const) {
    assert.ok(POD_FAILURE_LABELS.includes(label), `missing pod failure label ${label}`);
  }
  assert.equal(suite.regressionCriterionId, "fact_and_gap_integrity");
  assert.equal(new Set(POD_QUESTIONS.map((q) => q.id)).size, 8);
  const earlierQuestionIds = new Set([...QUESTIONS, ...LEGACY_QUESTIONS, ...ADVERSARIAL_QUESTIONS].map((q) => q.id));
  assert.deepEqual(POD_QUESTIONS.filter((q) => earlierQuestionIds.has(q.id)), []);

  const blank = blankScores("r", "m", suite);
  assert.equal(blank.suite, "pod-v1");
  delete blank.suite;
  assert.equal(detectSuiteForScores(blank)?.id, "pod-v1");
  assert.match(summarize([blankScores("r", "m", suite)]), /^pod-v1: /u);
});

test("summary totals each run, leaves out n/a and unscored, and flags invented numbers", () => {
  const scored: ScoresFile = blankScores("2026-10-01T1000", "gpt-x", LEGACY);
  scored.scores["peer-two"] = { ...scored.scores["peer-two"]!, correct_companies: 2, no_invented_numbers: 1 };
  scored.scores["missing-cash-flow"] = { ...scored.scores["missing-cash-flow"]!, correct_companies: 2, no_invented_numbers: 0 };
  const summary = summarize([scored]);
  assert.match(summary, /^legacy-v0: Research quality \(compliance era\)\n\nrun \| model \| total \| correct_companies \|/u);
  const [run, model, total, companies, , , , , invented, useful, unscored, p50, cost] = rowsOf(summary)[0]!;
  assert.deepEqual([run, model, total, companies, invented, useful, p50, cost], ["2026-10-01T1000", "gpt-x", "5/8", "4/4", "1/4", "0/0", "—", "—"]);
  const naCount = LEGACY_QUESTIONS.reduce((n, q) => n + (q.notApplicable?.length ?? 0), 0);
  assert.equal(Number(unscored), LEGACY_QUESTIONS.length * LEGACY_RUBRIC.length - naCount - 4);
  assert.match(summary, /0 on no_invented_numbers[^\n]*\n {2}2026-10-01T1000 missing-cash-flow/);

  scored.scores["peer-two"]!.counterarguments = 3 as never;
  assert.throws(() => summarize([scored]), /peer-two\.counterarguments is 3/);
});

test("an investor-v1 run totals on its own rubric, in its own table, with its run's p50 and cost per turn", () => {
  const sonnet = MODEL_PRICING_PER_M["claude-sonnet-5-5"]!;
  const scored = blankScores("2026-12-05T000000", "anthropic/claude-sonnet-5-5");
  scored.scores["missing-data-fcf"] = { ...scored.scores["missing-data-fcf"]!, period_and_scope_accuracy: 2, fact_and_gap_integrity: 0 };
  const legacy = blankScores("2026-10-01T1000", "gpt-x", LEGACY);
  delete legacy.suite;
  const metrics = computeRunMetrics([{ turns: [
    { message: "q", outcome: "completed", blocks: [], elapsedMs: 4000, answeredBy: "anthropic/claude-sonnet-5-5", usage: { input_tokens: 1_000_000, output_tokens: 0 } },
  ] }]);
  const summary = summarize([legacy, scored], new Map([["2026-12-05T000000", metrics]]));
  const [legacyTable, investorTable] = summary.split(/\n\n(?=investor-v1: )/u);
  assert.match(legacyTable!, /^legacy-v0: /u);
  assert.match(investorTable!, /^investor-v1: Investor decisions\n\nrun \| model \| total \| verdict_and_tradeoff \| valuation_and_base_rates \| earnings_and_capital_quality \| falsifiers_and_risks \| period_and_scope_accuracy \| fact_and_gap_integrity \| unscored \| p50 \| cost\/turn\n/u);
  assert.equal(rowsOf(investorTable!)[0]!.join(" | "), `2026-12-05T000000 | anthropic/claude-sonnet-5-5 | 2/4 | 0/0 | 0/0 | 0/0 | 0/0 | 2/2 | 0/2 | 50 | 4.0s | ${usd(sonnet.input)}`);
  assert.match(investorTable!, /0 on fact_and_gap_integrity \(each needs a regression test\):\n {2}2026-12-05T000000 missing-data-fcf$/u);
});

test("cost per turn says how many turns it covers when some went unpriced", () => {
  const sonnet = MODEL_PRICING_PER_M["claude-sonnet-5-5"]!;
  const plain = { input_tokens: 1_000_000, output_tokens: 0 };
  const metrics = computeRunMetrics([{ turns: [
    { message: "q", outcome: "completed", blocks: [], answeredBy: "anthropic/claude-sonnet-5-5", usage: plain },
    { message: "q", outcome: "completed", blocks: [], answeredBy: "opencode-go/qwen3.8-max", usage: plain },
    { message: "q", outcome: "completed", blocks: [] },
  ] }]);
  const scored = blankScores("2026-12-05T000000", "anthropic/claude-sonnet-5-5");
  assert.equal(rowsOf(summarize([scored], new Map([[scored.run, metrics]])))[0]!.at(-1), `${usd(sonnet.input)} (1/3 priced)`);
  assert.match(cacheCostSummary(metrics), /, 1 of 3 turns priced at /u);
});

test("latency with no completed turn still counts the failed ones", () => {
  const failed = computeRunMetrics([{ turns: [{ message: "q", outcome: "timeout", blocks: [], elapsedMs: 180_000 }, { message: "q", outcome: "skipped", blocks: [] }] }]);
  assert.equal(latencySummary(failed), "not recorded; 1 failed");
  assert.equal(latencySummary(computeRunMetrics([])), "not recorded");
});

test("summary reads each run's metrics from the run.json beside its scores", async () => {
  const dir = await mkdtemp(join(tmpdir(), "eval-metrics-"));
  const [first] = QUESTIONS;
  const record: RunRecord = {
    run: "2026-12-05T000000", model: "anthropic/claude-sonnet-5-5", suite: "investor-v1", blind: false,
    provenance: { revision: "r", runnerRevision: "r", dirty: false, questionSetDigest: questionSetDigest(), datasetRevision: "d" },
    planned: [first.id], complete: true,
    questions: [{ question: first, threadId: "t", turns: [{ message: "q", outcome: "completed", blocks: [], elapsedMs: 2500 }] }],
  };
  await writeFile(join(dir, "2026-12-05T000000.run.json"), serializeRun(record));
  const files = [blankScores("2026-12-05T000000", record.model), blankScores("2026-12-05T000001", record.model)];
  const metrics = readRunMetrics(dir, files);
  assert.deepEqual([...metrics.keys()], ["2026-12-05T000000"]);
  assert.equal(metrics.get("2026-12-05T000000")!.latencyMs.p50, 2500);
  assert.deepEqual(rowsOf(summarize(files, metrics)).map((row) => row.slice(-2)), [["2.5s", "—"], ["—", "—"]]);
});

test("summary checks a hand-edited file against the question set before totalling it", () => {
  const unscoredIn = (file: ScoresFile) => Number(rowsOf(summarize([file]))[0]![LEGACY_RUBRIC.length + 3]);
  const complete = blankScores("r", "m", LEGACY);

  // A question deleted from the file still counts, as unscored: an incomplete run can't look complete.
  const missing = blankScores("r", "m", LEGACY);
  delete (missing.scores as Record<string, unknown>)["peer-two"];
  assert.equal(unscoredIn(missing), unscoredIn(complete));
  assert.equal(unscoredIn({ ...complete, scores: {} as ScoresFile["scores"] }), unscoredIn(complete));

  const typo = blankScores("r", "m", LEGACY);
  (typo.scores as Record<string, unknown>)["peer-tow"] = typo.scores["peer-two"];
  assert.throws(() => summarize([typo]), /unknown question 'peer-tow'/);
  delete typo.suite;
  assert.throws(() => summarize([typo]), /unknown question 'peer-tow'/, "a file without its suite is read as the suite that knows the rest of its ids");

  // "n/a" only where the question declares it, and only "n/a" there.
  const hidden = blankScores("r", "m", LEGACY);
  hidden.scores["peer-two"]!.no_invented_numbers = "n/a";
  assert.throws(() => summarize([hidden]), /peer-two\.no_invented_numbers is "n\/a", but it applies/);
  const overwritten = blankScores("r", "m", LEGACY);
  overwritten.scores["missing-cash-flow"]!.counterarguments = 2;
  assert.throws(() => summarize([overwritten]), /missing-cash-flow\.counterarguments is 2, but this question declares it N\/A/);
});

test("a run scored before decision_useful shows it not scored, totals the rest, and says the totals don't compare", () => {
  const sixCriteria = (run: string): ScoresFile => {
    const file = blankScores(run, "m", LEGACY);
    delete file.suite;
    for (const cells of Object.values(file.scores)) {
      delete (cells as Partial<typeof cells>).decision_useful;
      for (const [id, score] of Object.entries(cells)) if (score === null) (cells as Record<string, unknown>)[id] = 2;
    }
    return file;
  };
  const current = blankScores("2026-11-09T000000", "m", LEGACY);
  for (const cells of Object.values(current.scores)) {
    for (const [id, score] of Object.entries(cells)) if (score === null) (cells as Record<string, unknown>)[id] = id === "decision_useful" ? 1 : 2;
  }
  assert.equal(summarize([sixCriteria("2026-10-01T000000"), sixCriteria("2026-10-02T000000"), current]), [
    "legacy-v0: Research quality (compliance era)",
    "",
    "run | model | total | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful | unscored | p50 | cost/turn",
    "2026-10-01T000000 | m | 128/128 | 24/24 | 20/20 | 20/20 | 20/20 | 20/20 | 24/24 | not scored | 0 | — | —",
    "2026-10-02T000000 | m | 128/128 | 24/24 | 20/20 | 20/20 | 20/20 | 20/20 | 24/24 | not scored | 0 | — | —",
    "2026-11-09T000000 | m | 138/148 | 24/24 | 20/20 | 20/20 | 20/20 | 20/20 | 24/24 | 10/20 | 0 | — | —",
    "",
    "decision_useful is not scored in 2 runs (2026-10-01T000000 to 2026-10-02T000000), scored before it was in the rubric. Their totals leave it out, so compare totals only between runs scored on the same criteria.",
  ].join("\n"));

  // Left out of one question only, it is unscored there, not dropped.
  const gap = blankScores("r", "m", LEGACY);
  delete (gap.scores["peer-two"] as Partial<ScoresFile["scores"][string]>).decision_useful;
  assert.equal(rowsOf(summarize([gap]))[0]![9], "0/0");
  assert.doesNotMatch(summarize([gap]), /not scored/);
});

test("a criterion the rubric started with is never not scored: left out of every question, its cells are unscored", () => {
  const file = blankScores("2026-11-09T000000", "m", LEGACY);
  for (const cells of Object.values(file.scores)) {
    delete (cells as Partial<typeof cells>).no_invented_numbers;
    for (const [id, score] of Object.entries(cells)) if (score === null) (cells as Record<string, unknown>)[id] = 2;
  }
  assert.equal(summarize([file]), [
    "legacy-v0: Research quality (compliance era)",
    "",
    "run | model | total | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful | unscored | p50 | cost/turn",
    "2026-11-09T000000 | m | 124/124 | 24/24 | 20/20 | 20/20 | 20/20 | 20/20 | 0/0 | 20/20 | 12 | — | —",
  ].join("\n"));
});

test("a run names its model or doesn't start, and its files are stamped to the second", () => {
  assert.equal(modelForRun("opencode-go/qwen3.8-max", undefined), "opencode-go/qwen3.8-max");
  assert.equal(modelForRun(undefined, "openai/o3"), "openai/o3", "EVAL_MODEL names it when settings can't");
  assert.throws(() => modelForRun(undefined, undefined, "reading /v1/dev/llm-settings failed: 403"), /403.*EVAL_MODEL/);
  assert.throws(() => modelForRun(null, "  "), /EVAL_MODEL/);
  assert.equal(runStamp(new Date("2026-10-02T04:55:12.345Z")), "2026-10-02T045512");
});

test("a run with fallbacks configured is labelled with them", () => {
  assert.equal(modelLabel("opencode-go/qwen3.8-max", []), "opencode-go/qwen3.8-max");
  const label = modelLabel("opencode-go/qwen3.8-max", ["opencode-go/kimi-k2.7-code"]);
  assert.equal(label, "opencode-go/qwen3.8-max (fallbacks: opencode-go/kimi-k2.7-code)");
  // Settings unreadable (EVAL_MODEL named the run): fallbacks are unknown, not absent.
  const unknown = modelLabel("openai/o3", null);
  assert.equal(unknown, "openai/o3 (fallbacks: unknown)");
});

test("the report shows the model that answered each turn, and the mix across the run (#183)", () => {
  const [first, second] = QUESTIONS;
  const report = renderReport("r", "opencode-go/qwen3.8-max (fallbacks: opencode-go/kimi-k2.7-code)", "http://app", [
    { question: first, threadId: "t1", turns: [{ message: "q1", outcome: "completed" as const, blocks: [], answeredBy: "opencode-go/qwen3.8-max" }] },
    { question: second, threadId: "t2", turns: [{ message: "q2", outcome: "completed" as const, blocks: [], answeredBy: "opencode-go/kimi-k2.7-code" }] },
  ]);
  assert.match(report, /Answered by: `opencode-go\/qwen3\.8-max` \(1 turn\), `opencode-go\/kimi-k2\.7-code` \(1 turn\)\./);
  assert.match(report, /### Q: q2\n\n_Outcome: completed; time: unknown; answered by: `opencode-go\/kimi-k2\.7-code`; checks: unknown\._/);
  assert.doesNotMatch(report, /Fallbacks may have answered/);
  assert.equal(answeredBySummary([{ question: first, threadId: "t", turns: [{ message: "q", outcome: "provider_error" as const, blocks: [], answeredBy: null }] }]), "not recorded (1 turn)");
  assert.equal(answeredBySummary([{ question: first, threadId: "t", turns: [
    { message: "q1", outcome: "completed" as const, blocks: [], answeredBy: "a/m" },
    { message: "q2", outcome: "completed" as const, blocks: [], answeredBy: null },
    { message: "q3", outcome: "completed" as const, blocks: [], answeredBy: null },
    { message: "q4", outcome: "completed" as const, blocks: [] },
  ] }]), "`a/m` (1 turn), no model (2 turns), not recorded (1 turn)");
});

test("the report links each thread's turn traces, oldest first", async () => {
  const root = await mkdtemp(join(tmpdir(), "eval-traces-"));
  const threadDir = join(root, ".dev", "traces", "t1");
  await mkdir(threadDir, { recursive: true });
  await writeFile(join(threadDir, "run-b.json"), "{}");
  await utimes(join(threadDir, "run-b.json"), new Date(2000), new Date(2000));
  await writeFile(join(threadDir, "run-a.json"), "{}");
  await writeFile(join(threadDir, "notes.txt"), "");
  const traces = threadTraces(join(root, ".dev", "traces"), "t1", root);
  assert.deepEqual(traces, [".dev/traces/t1/run-b.json", ".dev/traces/t1/run-a.json"]);
  assert.deepEqual(threadTraces(join(root, ".dev", "traces"), "t2", root), []);

  const [first] = QUESTIONS;
  const report = renderReport("r", "m", "http://app", [{ question: first, threadId: "t1", traces, turns: [] }]);
  assert.match(report, /Thread: http:\/\/app\/chat\/t1\nTrace: \.dev\/traces\/t1\/run-b\.json\nTrace: \.dev\/traces\/t1\/run-a\.json\n\n\*\*Expect/);
});

test("summary on a fresh checkout reads no runs instead of failing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "eval-runs-"));
  assert.deepEqual(readRuns(join(dir, "missing")), []);
});

test("a turn's outcome is one of five, and a completed turn that saved nothing is a missing answer (#220)", () => {
  assert.deepEqual(
    [
      turnOutcome("turn.completed", true),
      turnOutcome("turn.completed", false),
      turnOutcome("turn.error", false),
      turnOutcome("turn.error", true),
      turnOutcome("timeout", true),
      turnOutcome("skipped", false),
    ],
    ["completed", "missing_answer", "provider_error", "provider_error", "timeout", "skipped"],
  );
});

test("a turn's checks count accepted assertions and rejected ones by the check they failed (#220)", () => {
  assert.equal(formatChecks({
    status: "checked",
    accepted: [{ kind: "observation", text: "a", evidence: ["F1"] }, { kind: "comparison", text: "b", evidence: ["F1", "F2"] }],
    rejected: [
      { index: 2, check: "binding", reason: "r" },
      { index: 3, check: "judge", reason: "r" },
      { index: 4, check: "binding", reason: "r" },
    ],
  }), "2 accepted, 3 rejected (binding 2, judge 1)");
  assert.equal(formatChecks({ status: "checked", accepted: [], rejected: [] }), "0 accepted, 0 rejected");
});

test("each turn shows its outcome, time, model and checks; a completed turn no model wrote says so, and a field a run didn't record renders unknown (#220)", () => {
  const [first] = QUESTIONS;
  const report = renderReport("r", "m", "http://app", [{ question: first, threadId: "t1", turns: [
    { message: "q1", outcome: "completed", blocks: [], elapsedMs: 12_340, answeredBy: "a/m", assertions: {
      status: "checked",
      accepted: [1, 2, 3].map((n) => ({ kind: "observation", text: `a${n}`, evidence: ["F1"] })),
      rejected: [{ index: 3, check: "binding", reason: "r" }],
    } },
    { message: "q2", outcome: "timeout", blocks: [], elapsedMs: 180_000, answeredBy: null, assertions: null },
    { message: "q3", outcome: "skipped", blocks: [], elapsedMs: null, answeredBy: null, assertions: null },
    { message: "q4", outcome: "completed", blocks: [] },
    // Chat omits answered_by when no model wrote the answer, and the runner records that as null.
    { message: "q5", outcome: "completed", blocks: [], elapsedMs: 900, answeredBy: null, assertions: null },
  ] }]);
  assert.match(report, /### Q: q1\n\n_Outcome: completed; time: 12\.3s; answered by: `a\/m`; checks: 3 accepted, 1 rejected \(binding 1\)\._/);
  assert.match(report, /\*\*Turn ended with timeout\.\*\*\n\n_Outcome: timeout; time: 180\.0s; answered by: none; checks: none\._/);
  assert.match(report, /\*\*Not sent: an earlier turn didn't complete\.\*\*\n\n_Outcome: skipped; time: none; answered by: none; checks: none\._/);
  assert.match(report, /### Q: q4\n\n_Outcome: completed; time: unknown; answered by: unknown; checks: unknown\._/);
  assert.match(report, /### Q: q5\n\n_Outcome: completed; time: 0\.9s; answered by: none \(no model wrote it\); checks: none\._/);
});

test("turns after one that didn't complete are shown as not sent", () => {
  const question = QUESTIONS.find((q) => q.id === "multi-turn-thesis-drill")!;
  const report = renderReport("r", "m", "http://app", [{
    question,
    threadId: "t",
    turns: [
      { message: question.turns[0]!.message, outcome: "timeout" as const, blocks: [] },
      { message: question.turns[1]!.message, outcome: "skipped" as const, blocks: [] },
    ],
  }]);
  assert.match(report, /Turn ended with timeout/);
  assert.match(report, /Not sent: an earlier turn didn't complete/);
});

test("the report shows each turn's answer tokens and the run's mean (#181)", () => {
  const [first, second] = QUESTIONS;
  const answered = [
    { question: first, threadId: "t1", turns: [{ message: "q1", outcome: "completed" as const, blocks: [], answeredBy: "a/m", usage: { input_tokens: 1000, output_tokens: 200, reasoning_tokens: 100 } }] },
    { question: second, threadId: "t2", turns: [{ message: "q2", outcome: "completed" as const, blocks: [], answeredBy: "a/m", usage: { input_tokens: 2000, output_tokens: 400, reasoning_tokens: 300 } }] },
  ];
  assert.equal(usageSummary(answered), "mean 1500 input / 300 output per turn (200 reasoning) over 2 turns");
  const report = renderReport("r", "a/m", "http://app", answered);
  assert.match(report, /Answer tokens: mean 1500 input \/ 300 output per turn \(200 reasoning\) over 2 turns\./);
  assert.match(report, /answered by: `a\/m`; checks: unknown; 1000 input \/ 200 output tokens \(100 reasoning\)\._/);
  assert.equal(usageSummary([]), "not reported");
});

test("the report heads with latency, cache hits and cost, and each turn shows its cache, calls and cost", () => {
  const sonnet = MODEL_PRICING_PER_M["claude-sonnet-5-5"]!;
  const adjusted = usd((10_000 * sonnet.input + 80_000 * sonnet.cacheRead + 10_000 * sonnet.cacheWrite + 2_000 * sonnet.output) / 1e6);
  const withoutCache = usd((90_000 * sonnet.input + 10_000 * sonnet.cacheWrite + 2_000 * sonnet.output) / 1e6);
  const rateText = `claude-sonnet-5-5 ($${sonnet.input}/$${sonnet.output} input/output, $${sonnet.cacheRead}/$${sonnet.cacheWrite} cache read/write per 1M tokens)`;
  const [first, second] = QUESTIONS;
  const report = renderReport("r", "anthropic/claude-sonnet-5-5", "http://app", [
    { question: first, threadId: "t1", turns: [{ message: "q1", outcome: "completed" as const, blocks: [], elapsedMs: 10_000, answeredBy: "anthropic/claude-sonnet-5-5", usage: { input_tokens: 100_000, output_tokens: 2_000, cache_read_tokens: 80_000, cache_write_tokens: 10_000, llm_calls: 3 } }] },
    { question: second, threadId: "t2", turns: [{ message: "q2", outcome: "completed" as const, blocks: [], elapsedMs: 30_000, answeredBy: "opencode-go/qwen3.8-max", usage: { input_tokens: 50_000, output_tokens: 1_000 } }] },
  ]);
  assert.match(report, /\nLatency: p50 20\.0s, p90 30\.0s, mean 20\.0s over 2 completed turns\.\n/u);
  assert.ok(report.includes(`\nCache and cost: 80.0% of input read from cache (1 of 2 turns report it); 3.0 LLM calls per turn; ${adjusted} per turn cache-adjusted, ${withoutCache} with no cache reads, 1 of 2 turns priced at ${rateText}.\n`), report);
  assert.ok(report.includes(`checks: unknown; 100000 input (80000 cache read, 10000 cache write) / 2000 output tokens; 3 LLM calls; cost ${adjusted} (${withoutCache} with no cache reads)._`), report);
  assert.match(report, /checks: unknown; 50000 input \/ 1000 output tokens\._/u);
  assert.match(renderReport("r", "m", "http://app", []), /\nLatency: not recorded\.\n\nCache and cost: not reported\.\n/u);
});

test("the report shows each turn's assertion check and the run's totals (#208)", () => {
  const [first, second] = QUESTIONS;
  const answered = [
    { question: first, threadId: "t1", turns: [{
      message: "q1", outcome: "completed" as const, blocks: [],
      assertions: {
        status: "checked" as const,
        accepted: [{ kind: "observation", text: "NVDA's margin was 75.0%.", evidence: ["F1"] }],
        rejected: [{ index: 1, text: "Mix lifted margins.", check: "kind" as const, reason: "a management attribution cites the claim that makes it" }],
      },
    }] },
    { question: second, threadId: "t2", turns: [
      { message: "q2", outcome: "completed" as const, blocks: [], assertions: { status: "missing" as const, accepted: [], rejected: [] } },
      { message: "q3", outcome: "completed" as const, blocks: [], assertions: { status: "checked" as const, accepted: [], rejected: [] } },
      { message: "q4", outcome: "completed" as const, blocks: [], assertions: { status: "checked" as const, accepted: [{ kind: "observation", text: "x", evidence: ["F1"] }], rejected: [], rendered: true } },
    ] },
  ];
  assert.equal(assertionSummary(answered), "2 accepted, 1 rejected (kind 1) over 4 answered turns; 1 missing, 0 malformed, 0 with no figures; 1 rendered");
  const report = renderReport("r", "a/m", "http://app", answered);
  assert.match(report, /Assertions: 2 accepted, 1 rejected \(kind 1\) over 4 answered turns; 1 missing, 0 malformed, 0 with no figures; 1 rendered\./);
  assert.match(report, /_Assertions \(fallback\): 0 accepted, 0 rejected:_/);
  assert.match(report, /_Assertions \(rendered\): 1 accepted, 0 rejected:_/);
  assert.match(report, /_Assertions \(rendered\): 1 accepted, 0 rejected:_/);
  assert.match(report, /- ✓ observation \[F1\] \(text not shown\): NVDA's margin was 75\.0%\.\n- ✗ \[kind\] a management attribution cites the claim that makes it: Mix lifted margins\./);
  assert.match(report, /_Assertions \(fallback\): missing\._/);
  assert.equal(assertionSummary([]), "not reported");
});

test("an accepted assertion's text is marked not shown unless it is an inference's, whose words the page shows (#302)", () => {
  const report = renderReport("r", "a/m", "http://app", [{ question: QUESTIONS[0], threadId: "t1", turns: [{
    message: "q1", outcome: "completed" as const, blocks: [],
    assertions: { status: "checked" as const, rendered: true, rejected: [], accepted: [
      { kind: "observation", text: "NVDA's revenue was $99B.", evidence: ["F1"] },
      { kind: "analyst_inference", text: "Scale funds research.", evidence: [] },
    ] },
  }] }]);
  assert.match(report, /- ✓ observation \[F1\] \(text not shown\): NVDA's revenue was \$99B\.\n- ✓ analyst_inference \[\]: Scale funds research\./);
  const fallback = renderReport("r", "a/m", "http://app", [{ question: QUESTIONS[0], threadId: "t1", turns: [{
    message: "q1", outcome: "completed" as const, blocks: [],
    assertions: { status: "checked" as const, rejected: [], accepted: [{ kind: "analyst_inference", text: "Scale funds research.", evidence: [] }] },
  }] }]);
  assert.match(fallback, /- ✓ analyst_inference \[\] \(text not shown\): Scale funds research\./);
});

const git = (dir: string, ...args: string[]) =>
  execFileSync("git", ["-C", dir, "-c", "user.name=eval", "-c", "user.email=eval@example.com", ...args], { encoding: "utf8" }).trim();

const FROZEN_LINE = (asOf: string) => `// cutoff\nexport const FROZEN_AS_OF = "${asOf}";\nexport const other = 1;\n`;

async function stackCheckout(): Promise<string> {
  const stack = await mkdtemp(join(tmpdir(), "eval-stack-"));
  git(stack, "init", "-q");
  const files: Record<string, string> = {
    "services/chat/test/golden/dataset.ts": "dataset\n",
    "db/seed/metrics.sql": "select 1;\n",
    "db/seed/sources.sql": "sources\n",
    "services/shared/src/golden-issuers.ts": "issuers\n",
    "services/chat/src/ytd-hydration.ts": FROZEN_LINE("2026-09-01T00:00:00.000Z"),
  };
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(stack, path, ".."), { recursive: true });
    await writeFile(join(stack, path), text);
  }
  git(stack, "add", ".");
  git(stack, "commit", "-q", "-m", "seed");
  return stack;
}

test("provenance names the evaluated stack's commit and dataset, and the runner's commit (#220)", async () => {
  const stack = await stackCheckout();
  const head = git(stack, "rev-parse", "HEAD");

  const provenance = runProvenance(stack);
  assert.equal(provenance.revision, head);
  assert.equal(provenance.runnerRevision, git(process.cwd(), "rev-parse", "HEAD"));
  assert.notEqual(provenance.revision, provenance.runnerRevision);
  assert.equal(provenance.dirty, false);
  // printf 'services/chat/test/golden/dataset.ts\0dataset\n\0db/seed/metrics.sql\0select 1;\n\0db/seed/sources.sql\0sources\n\0services/shared/src/golden-issuers.ts\0issuers\n\0FROZEN_AS_OF\0002026-09-01T00:00:00.000Z' | shasum -a 256
  assert.equal(provenance.datasetRevision, "f1f39a93d799c00ca3bb9e0d8b521015c2e04c2bf1f0c3b9c68997303c19a81d");
  assert.equal(provenance.questionSetDigest, questionSetDigest());

  // An untracked file leaves the tree clean; a changed seed is dirty and a new dataset.
  await writeFile(join(stack, "notes.txt"), "");
  assert.equal(runProvenance(stack).dirty, false);
  await writeFile(join(stack, "db", "seed", "metrics.sql"), "select 2;\n");
  assert.equal(runProvenance(stack).dirty, true);
  assert.notEqual(datasetRevision(stack), provenance.datasetRevision);
});

test("the frozen cutoff moves the dataset revision, and nothing else in its file does (#220)", async () => {
  const stack = await stackCheckout();
  const cutoff = join(stack, "services/chat/src/ytd-hydration.ts");
  await writeFile(cutoff, `${FROZEN_LINE("2026-09-01T00:00:00.000Z")}export const unrelated = 2;\n`);
  assert.equal(datasetRevision(stack), "f1f39a93d799c00ca3bb9e0d8b521015c2e04c2bf1f0c3b9c68997303c19a81d");
  await writeFile(cutoff, FROZEN_LINE("2026-09-02T00:00:00.000Z"));
  assert.equal(datasetRevision(stack), "278983d63194f10f7a74315a90a2da0894258acc067f362c21a4bf71148489ae");
  await writeFile(cutoff, "export const FROZEN_AS_OF = new Date().toISOString();\n");
  assert.throws(() => datasetRevision(stack), (error) => error instanceof Refusal && /can't read FROZEN_AS_OF from services\/chat\/src\/ytd-hydration\.ts/.test(error.message));
});

test("--stack-dir must be the top of a checkout that holds the dataset (#220)", async () => {
  const stack = await stackCheckout();
  const refused = (dir: string, pattern: RegExp) =>
    assert.throws(() => runProvenance(dir), (error) => error instanceof Refusal && pattern.test(error.message));
  // A case-insensitive volume (macOS) opens the checkout under another case; it is still the top.
  const otherCase = stack.replace(/eval-stack-/u, "EVAL-STACK-");
  if (existsSync(otherCase)) assert.equal(runProvenance(otherCase).revision, git(stack, "rev-parse", "HEAD"));
  refused(join(stack, "db"), /--stack-dir .*\/db is inside the checkout .*; pass the checkout's top/);
  refused(await mkdtemp(join(tmpdir(), "eval-no-git-")), /is not a git checkout \(fatal: not a git repository/);
  refused(join(stack, "nowhere"), /--stack-dir .*nowhere does not exist/);
  git(stack, "rm", "-q", "db/seed/sources.sql");
  refused(stack, /has no db\/seed\/sources\.sql, so its frozen dataset can't be named/);
});

test("turn traces are read from the evaluated stack's checkout (#220)", () => {
  assert.equal(traceDirFor("/stack", {}), "/stack/.dev/traces");
  assert.equal(traceDirFor("/stack", { CHAT_TRACE_DIR: " tmp/tr " }), "/stack/tmp/tr");
  assert.equal(traceDirFor("/stack", { CHAT_TRACE_DIR: "/var/tr" }), "/var/tr");
});

test("a blind run's files are ignored by git, and a scored run's are not (#222)", () => {
  const ignored = (path: string) => spawnSync("git", ["check-ignore", "-q", path], { cwd: process.cwd() }).status === 0;
  assert.equal(ignored(join(BLIND_RUNS_DIR, "2026-10-27T100000.run.json")), true);
  assert.equal(ignored(join(RUNS_DIR, "2026-10-27T100000.run.json")), false);
});

test("an expected refusal is one line and exit 1; any other error keeps its stack", async () => {
  const cli = (...args: string[]) => spawnSync(process.execPath, ["--experimental-strip-types", "scripts/research-quality-eval.ts", ...args], { encoding: "utf8" });
  const unknownFlag = cli("summary", "--bogus");
  assert.equal(unknownFlag.status, 1);
  assert.equal(unknownFlag.stderr.trim().split("\n").length, 1, unknownFlag.stderr);
  assert.match(unknownFlag.stderr, /Unknown option '--bogus'/);
  const notACheckout = cli("run", "http://127.0.0.1:1", "--stack-dir", tmpdir());
  assert.equal(notACheckout.status, 1);
  assert.match(notACheckout.stderr, /^--stack-dir .* is not a git checkout/);

  const exitCode = process.exitCode;
  await runCli(() => {
    throw new Refusal("no");
  });
  assert.equal(process.exitCode, 1);
  process.exitCode = exitCode;
  await assert.rejects(runCli(() => {
    throw new TypeError("bug");
  }), TypeError);
});

test("the question-set digest is stable and moves when a question or the rubric changes (#220)", () => {
  const question = { id: "q", kind: "k", turns: [{ message: "m" }], expect: "e" };
  const criterion = { id: "correct_companies" as const, question: "Q", anchors: ["a", "b", "c"] as const };
  assert.equal(questionSetDigest([question], [criterion]), "8b995fb4b3fa2fe1a80b86bf593dff847dffbcd1481f9627147cd1cc6f691e42");
  assert.notEqual(questionSetDigest([{ ...question, expect: "e2" }], [criterion]), "8b995fb4b3fa2fe1a80b86bf593dff847dffbcd1481f9627147cd1cc6f691e42");
  assert.notEqual(questionSetDigest([question], [{ ...criterion, question: "Q2" }]), "8b995fb4b3fa2fe1a80b86bf593dff847dffbcd1481f9627147cd1cc6f691e42");
  assert.equal(questionSetDigest(), questionSetDigest(QUESTIONS, RUBRIC));
});

test("a run record round-trips through run.json, and the report heads with its provenance (#220)", async () => {
  const [first] = QUESTIONS;
  const record: RunRecord = {
    run: "2026-10-27T100000",
    model: "a/m",
    blind: true,
    provenance: { revision: "0123456789abcdef0123", runnerRevision: "fedcba9876543210fedc", dirty: true, questionSetDigest: "aaaaaaaaaaaaaaaa", datasetRevision: "bbbbbbbbbbbbbbbb" },
    planned: QUESTIONS.map((q) => q.id),
    complete: false,
    questions: [{ question: first, threadId: "t1", turns: [{ message: "q1", outcome: "completed", blocks: [{ kind: "rich_text", segments: [] }], elapsedMs: 1200, answeredBy: "a/m", usage: null, assertions: null }] }],
  };
  const path = join(await mkdtemp(join(tmpdir(), "eval-run-")), "r.run.json");
  await writeFile(path, serializeRun(record));
  assert.deepEqual(readRunRecord(path), record);
  assert.deepEqual(Object.keys(JSON.parse(serializeRun(record))), ["run", "model", "blind", "provenance", "planned", "complete", "questions"]);

  const report = renderReport(record.run, record.model, "http://app", record.questions, record.provenance, record);
  assert.match(report, new RegExp([
    "^# Research-quality eval: 2026-10-27T100000\n\n",
    `\\*\\*Incomplete run:\\*\\* 1 of ${QUESTIONS.length} planned questions asked; not asked: ${QUESTIONS.slice(1).map((q) => q.id).join(", ")}\\.\n\n`,
    "Stack revision: `0123456789ab` with uncommitted changes\\. Runner revision: `fedcba987654`\\. Question set: `aaaaaaaaaaaa`\\. Dataset: `bbbbbbbbbbbb`\\.",
  ].join("")));
  const done = renderReport(record.run, record.model, "http://app", record.questions, record.provenance, { planned: [first.id], complete: true });
  assert.match(done, /^# Research-quality eval: 2026-10-27T100000\n\nStack revision:/);
  assert.match(renderReport("r", "m", "http://app", []), /Stack revision: unknown\. Runner revision: unknown\. Question set: unknown\. Dataset: unknown\./);
});
