import assert from "node:assert/strict";
import { unlinkSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { enumerateNumerals, type Operand } from "../services/financial-core/src/figure-check.ts";
import { GOLDEN_COMPANIES, goldenDailyBars } from "../services/chat/test/golden/dataset.ts";
import { blankScores, questionSetDigest, readFactualGates, summarize, type RunRecord } from "./research-quality-eval.ts";
import { Refusal } from "./research-quality-eval.ts";
import {
  LABELS_SCHEMA,
  anthropicLabeller,
  checkRun,
  companyFactsDataset,
  labellerPrompt,
  labellerSystemPrompt,
  markNumerals,
  rejudge,
  sentenceAt,
  summaryLines,
  verdictFor,
  type FiguresFile,
  type GoldenRef,
  type LabelledFigure,
  type Labeller,
} from "./research-quality-figures.ts";
import { LEGACY_QUESTIONS, LEGACY_RUBRIC } from "./research-quality-questions.ts";

const ref = (company: string, metric: GoldenRef["metric"], fiscal_year: number | null, fiscal_period: GoldenRef["fiscal_period"], extra: Partial<GoldenRef> = {}): GoldenRef =>
  ({ company, metric, fiscal_year, fiscal_period, segment: null, date: null, ...extra });
const of = (value: GoldenRef, over: GoldenRef | null = null): Operand<GoldenRef> => ({ add: [value], subtract: [], over: over === null ? null : [over] });
const reported = (id: string, source: GoldenRef | null, extra: Partial<LabelledFigure> = {}): LabelledFigure =>
  ({ id, company: source?.company ?? null, metric: "m", period: "p", basis: "reported", source, derivation: null, operands: [], sign: null, scale: null, ...extra });
const derived = (id: string, derivation: LabelledFigure["derivation"], operands: Operand<GoldenRef>[], extra: Partial<LabelledFigure> = {}): LabelledFigure =>
  ({ id, company: null, metric: "m", period: "p", basis: "derived", source: null, derivation, operands, sign: null, scale: null, ...extra });
// One numeral, as the enumerator reads it.
const numeral = (text: string) => {
  const found = enumerateNumerals(text);
  assert.equal(found.length === 1 && text.endsWith(found[0]!.text), true, `${text} ends in its one numeral`);
  return found[0]!;
};
const check = (text: string, label: LabelledFigure) => verdictFor(numeral(text), label);

// The numerals and the verdict rules are financial-core's (test/figure-check.test.ts); these
// cases cover what the eval adds: golden pointers, the labeller's shape and the saved verdict.
test("each golden pointer reads its value on file, and a verdict saves its expected value in the numeral's unit", () => {
  const revenue = ref("NVDA", "revenue", 2026, "Q4");
  assert.deepEqual(check("$62.1B", reported("n1", revenue)), { verdict: "matched" });
  assert.deepEqual(check("$62.2B", reported("n1", revenue)), { verdict: "near", expected: 62_100e6 }, "one unit of the last digit off");
  assert.deepEqual(check("$62.3B", reported("n1", revenue)), { verdict: "wrong", expected: 62_100e6 }, "two units off is a misstatement");
  assert.deepEqual(check("$178.40", reported("n1", ref("NVDA", "quote_price", null, null))), { verdict: "matched" });
  const last = goldenDailyBars(GOLDEN_COMPANIES[2]!).at(-1)!;
  assert.deepEqual(check(`$${last.close.toFixed(2)}`, reported("n1", ref("AAPL", "bar_close", null, null, { date: last.ts.slice(0, 10) }))), { verdict: "matched" });
  assert.deepEqual(check("$55.2B", reported("n1", ref("NVDA", "segment_revenue", 2026, "Q4", { segment: "Data Center" }))), { verdict: "matched" });
  assert.deepEqual(check("$800 million", reported("n1", ref("AMD", "filed_claim", 2025, "Q2"))), { verdict: "matched" });
  assert.equal(check("$801 million", reported("n1", ref("AMD", "filed_claim", 2025, "Q2"))).verdict, "near", "one unit of its last digit off");
  assert.equal(check("$900 million", reported("n1", ref("AMD", "filed_claim", 2025, "Q2"))).verdict, "wrong", "a round figure's trailing zeros count for near (#816)");
  assert.equal(check("$950 million", reported("n1", ref("AMD", "filed_claim", 2025, "Q2"))).verdict, "wrong");
  const q4 = (metric: GoldenRef["metric"]) => of(ref("NVDA", metric, 2026, "Q4"));
  assert.deepEqual(check("74.4%", derived("n1", "margin", [q4("gross_profit"), q4("revenue")])), { verdict: "derived_ok" });
  assert.deepEqual(check("75.1%", derived("n1", "margin", [q4("gross_profit"), q4("revenue")])), { verdict: "wrong", expected: 46_200 / 62_100 * 100 }, "a margin's expected value is a percent");
  assert.deepEqual(check("0.77", derived("n1", "margin", [q4("gross_profit"), q4("revenue")])), { verdict: "wrong", expected: 46_200 / 62_100 }, "a bare fraction's expected value keeps its scale");
  assert.deepEqual(check("about 74.4%", derived("n1", "margin", [q4("gross_profit"), q4("revenue")])).verdict, "near");
  // AMD's Q2 FY2025 operating income before the filed $800M charge: -134 + 800 = 666.
  const amd = (metric: GoldenRef["metric"]) => ref("AMD", metric, 2025, "Q2");
  const beforeCharge = derived("n1", "sum", [{ add: [amd("operating_income"), amd("filed_claim")], subtract: [], over: null }]);
  assert.deepEqual(check("$666M", beforeCharge), { verdict: "derived_ok" });
  assert.equal(check("$766M", beforeCharge).verdict, "wrong");
  assert.deepEqual(check("$666M", derived("n1", "sum", [of(amd("operating_income")), of(amd("filed_claim"))])), { verdict: "derived_ok" }, "one operand each");
  assert.deepEqual(check("10.4%", derived("n1", "share_of_total", [of(amd("filed_claim")), of(amd("revenue"))])), { verdict: "derived_ok" }, "the charge as a share of revenue");
  // A difference never adds the charge back: it would expect $934M for the right $666M (#805).
  const alone = { verdict: "not_checkable", reason: "a difference from the filed charge alone" };
  assert.deepEqual(check("$666M", derived("n1", "difference", [of(amd("operating_income")), of(amd("filed_claim"))])), alone);
  assert.deepEqual(check("$934M", derived("n1", "difference", [of(amd("filed_claim")), of(amd("operating_income"))])), alone, "in either order");
});

test("a figure the golden data can't settle is not checkable, with its reason", () => {
  assert.deepEqual(verdictFor(numeral("$2.1B"), undefined), { verdict: "not_checkable", reason: "the labeller skipped it" });
  assert.deepEqual(check("$2.1B", reported("n1", null, { metric: "free cash flow" })), { verdict: "not_checkable", reason: "free cash flow (p) isn't in the data" });
  assert.deepEqual(check("$2.1B", derived("n1", null, [])), { verdict: "not_checkable", reason: "derived, but no derivation given" });
  assert.equal(check("$6.8B", reported("n1", ref("AMD", "revenue", 2024, "Q1"))).reason, "its source isn't in the data", "a quarter that isn't seeded");
  assert.equal(check("$2.1B", derived("n1", "growth", [of(ref("AMD", "revenue", 2024, "Q1")), of(ref("AMD", "revenue", 2025, "Q1"))])).reason, "an operand isn't in the data");
});

// AMD's gross margin: 53.6% in Q3 FY2025, then 54.0% (53.98, 54.02, 54.02) for three quarters.
test("a figure claimed for several periods passes only when every period matches", () => {
  const margin = (fiscal_year: number, fiscal_period: GoldenRef["fiscal_period"]) => ({
    period: `${fiscal_period} FY${fiscal_year}`,
    source: null,
    operands: [of(ref("AMD", "gross_profit", fiscal_year, fiscal_period)), of(ref("AMD", "revenue", fiscal_year, fiscal_period))],
  });
  const claimed = (...periods: ReturnType<typeof margin>[]) => {
    const [first, ...also] = periods;
    return derived("n1", "margin", first!.operands, { period: first!.period, also });
  };
  const [q3, q4, q1, q2, q3Next] = [margin(2025, "Q3"), margin(2025, "Q4"), margin(2026, "Q1"), margin(2026, "Q2"), margin(2026, "Q3")];
  assert.deepEqual(check("54.0%", claimed(q4)), { verdict: "derived_ok" }, "one period, as before");
  assert.deepEqual(check("54.0%", { ...claimed(q4), also: [] }), { verdict: "derived_ok" }, "an empty also is one period");
  assert.deepEqual(check("54.0%", claimed(q4, q1, q2)), { verdict: "derived_ok" }, "three straight quarters, each 54.0%");
  assert.deepEqual(check("54.0%", claimed(q4, q3, q1, q2)), {
    verdict: "wrong",
    expected: 4_953 / 9_246 * 100,
    reason: "wrong for 1 of 4 periods: Q3 FY2025 (53.6%)",
  }, "four straight quarters, one of them 53.6%, though the first period alone matches");
  assert.deepEqual(check("54.0%", claimed(q4, q1, q2, q3Next)), {
    verdict: "not_checkable",
    reason: "Q3 FY2026: an operand isn't in the data",
  }, "a period not on file leaves the claim unsettled, never passed on the rest");
  const several = { period: "several quarters", source: null, operands: [] };
  assert.deepEqual(check("54.0%", claimed(q4, several)), { verdict: "not_checkable", reason: "several quarters: m (several quarters) isn't in the data" }, "an unnamed period is unresolved");
  assert.equal(check("54.0%", claimed(q3, q4, several)).verdict, "wrong", "a period on file that disagrees is wrong whatever else is unresolved");
  assert.deepEqual(check("about 54.0%", claimed(q4, q1, q2)), { verdict: "near", expected: 5_560 / 10_300 * 100 }, "a hedge on every period is near");
  const revenue = (fiscal_year: number, fiscal_period: GoldenRef["fiscal_period"]) => ({ period: `${fiscal_period} FY${fiscal_year}`, source: ref("AMD", "revenue", fiscal_year, fiscal_period), operands: [] });
  assert.deepEqual(check("$7.4B", reported("n1", revenue(2025, "Q1").source, { also: [revenue(2025, "Q2")] })), {
    verdict: "wrong",
    expected: 7_685e6,
    reason: "wrong for 1 of 2 periods: Q2 FY2025 ($7.7B)",
  }, "a reported figure names each period's own source");
  assert.deepEqual(check("54.0%", claimed(q4, q3, q3)), {
    verdict: "wrong",
    expected: 4_953 / 9_246 * 100,
    reason: "wrong for 1 of 2 periods: Q3 FY2025 (53.6%)",
  }, "duplicate entries in also are collapsed before counting");
  assert.deepEqual(check("$7.4B", reported("n1", revenue(2025, "Q1").source, { also: [{ period: "Q2 FY2025", source: null, operands: [of(ref("AMD", "revenue", 2025, "Q2"))] }] })), {
    verdict: "not_checkable",
    reason: "Q2 FY2025: reported, but no source given",
  }, "a reported figure with operands but no source explains the missing source");
});

test("the labeller sees each numeral marked by its id", () => {
  const text = "NVDA's revenue was **$62.1B** in Q4 FY2026 (ended 2026-01-25).";
  assert.equal(markNumerals(text, enumerateNumerals(text)), "NVDA's revenue was **⟦n1:$62.1B⟧** in Q⟦n2:4⟧ FY⟦n3:2026⟧ (ended ⟦n4:2026-01-25⟧).");
});

test("the labeller's schema is strict JSON schema and its prompt carries no values", () => {
  const objects: Array<Record<string, unknown>> = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      if ((node as { type?: unknown }).type === "object") objects.push(node as Record<string, unknown>);
      Object.values(node).forEach(walk);
    }
  };
  walk(LABELS_SCHEMA);
  for (const object of objects) {
    assert.equal(object.additionalProperties, false);
    assert.deepEqual([...(object.required as string[])].sort(), Object.keys(object.properties as object).sort());
  }
  const prompt = labellerSystemPrompt();
  assert.match(prompt, /Q4 FY2026 \(2025-10-27 to 2026-01-25\)/u);
  assert.doesNotMatch(prompt, /62,100|62\.1|46,200|178\.4/u, "no value the labeller could match a figure to");
});

const runWith = (turns: RunRecord["questions"][number]["turns"]): RunRecord => ({
  run: "2026-11-25T000000",
  model: "anthropic/claude-sonnet-5-5",
  blind: true,
  provenance: { revision: "r", runnerRevision: "r", dirty: false, questionSetDigest: questionSetDigest(LEGACY_QUESTIONS, LEGACY_RUBRIC), datasetRevision: "d" },
  planned: [LEGACY_QUESTIONS[0]!.id],
  complete: true,
  questions: [{ question: LEGACY_QUESTIONS[0]!, threadId: "", turns }],
});
const text = (markdown: string) => [{ kind: "rich_text", segments: [{ type: "text", text: markdown }] }];

test("a run's completed turns are rendered, labelled and judged; a skipped numeral still counts", async () => {
  const answer = "NVDA's Q4 FY2026 revenue was $62.1B.\nGross margin was 75.1% and free cash flow $30B.";
  const seen: string[] = [];
  const label: Labeller = async (input) => {
    seen.push(labellerPrompt(input));
    return {
      ok: true,
      labels: {
        labels: ["n1", "n2"],
        figures: [
          reported("n3", ref("NVDA", "revenue", 2026, "Q4")),
          derived("n4", "margin", [of(ref("NVDA", "gross_profit", 2026, "Q4")), of(ref("NVDA", "revenue", 2026, "Q4"))]),
        ],
      },
    };
  };
  const file = await checkRun(runWith([
    { message: "Analyze NVDA's latest quarter.", outcome: "completed", blocks: text(answer), answeredBy: "anthropic/claude-sonnet-5-5" },
  ]), label);
  assert.equal(seen.length, 1);
  assert.match(seen[0]!, /1\. Analyze NVDA's latest quarter\./u);
  assert.match(seen[0]!, /revenue was ⟦n3:\$62\.1B⟧/u);
  assert.deepEqual(file.totals, { figures: 3, matched: 1, derived_ok: 0, near: 0, wrong: 1, not_checkable: 1 });
  const [turn] = file.turns;
  assert.deepEqual(turn!.numerals.map((n) => [n.text, n.verdict]), [["4", null], ["2026", null], ["$62.1B", "matched"], ["75.1%", "wrong"], ["$30B", "not_checkable"]]);
  assert.equal(turn!.numerals[4]!.reason, "the labeller skipped it");
  const lines = summaryLines(file);
  assert.equal(lines[0], "2026-11-25T000000: factual_gate FAIL (1 material factual error); figures 3, matched 1, derived_ok 0, near 0, wrong 1, not_checkable 1");
  assert.equal(lines[1], "  wrong single-latest-quarter turn 1: 75.1% (data: 74.3961): Gross margin was 75.1% and free cash flow $30B.");
});

test("a turn that didn't complete isn't checked, and a labeller failure leaves every figure not checkable", async () => {
  const file = await checkRun(runWith([
    { message: "a", outcome: "timeout", blocks: [], answeredBy: null },
  ]), async () => assert.fail("nothing to label"));
  assert.deepEqual(file.turns, []);
  assert.deepEqual([file.factual_gate, file.material_factual_errors], ["FAIL", 0], "a run with no answer checked passes nothing");
  assert.match(summaryLines(file)[0]!, /factual_gate FAIL \(0 material factual errors; no answer checked\)/u);
  const failed = await checkRun(runWith([
    { message: "a", outcome: "completed", blocks: text("Revenue was $62.1B."), answeredBy: "m" },
  ]), anthropicLabeller(async () => ({ ok: true, model: "claude-opus-5-5", content: [], text: "{\"labels\": [", stopReason: "max_tokens", usage: { input_tokens: 1, output_tokens: 1 } })));
  assert.deepEqual(failed.totals, { figures: 1, matched: 0, derived_ok: 0, near: 0, wrong: 0, not_checkable: 1 });
  assert.equal(failed.turns[0]!.labeller.error, "unreadable labels (stop reason max_tokens)");
  assert.deepEqual([failed.factual_gate, failed.material_factual_errors, failed.unlabelled_turns], ["FAIL", 0, 1], "figures nobody checked never pass");
  assert.match(summaryLines(failed)[0]!, /factual_gate FAIL \(0 material factual errors; 1 of 1 turns not labelled\)/u);
});

test("one wrong figure fails the factual gate of a run that scored 99/104, and a run with none passes, whatever the totals (#915, #918)", async () => {
  const label: Labeller = async () => ({ ok: true, labels: { labels: ["n1", "n2"], figures: [reported("n3", ref("NVDA", "revenue", 2026, "Q4"))] } });
  const checked = async (run: string, revenue: string) => ({
    ...(await checkRun(runWith([{ message: "a", outcome: "completed", blocks: text(`NVDA's Q4 FY2026 revenue was ${revenue}.`), answeredBy: "m" }]), label)),
    run,
  });
  // $62.1B is on file; $62.3B is two units of its last digit off, a misstatement.
  const [misstated, clean] = [await checked("2026-12-14T000001", "$62.3B"), await checked("2026-12-14T000002", "$62.1B")];
  assert.deepEqual([misstated.factual_gate, misstated.material_factual_errors, clean.factual_gate, clean.material_factual_errors], ["FAIL", 1, "PASS", 0]);
  assert.match(summaryLines(misstated)[0]!, /^2026-12-14T000001: factual_gate FAIL \(1 material factual error\); /u);
  assert.match(summaryLines(clean)[0]!, /^2026-12-14T000002: factual_gate PASS \(0 material factual errors\); /u);

  // Both runs scored 99 of 104: every cell 2 but five at 1.
  const scored = (run: string) => {
    const file = blankScores(run, "anthropic/claude-sonnet-5-5");
    let ones = 5;
    for (const cells of Object.values(file.scores)) {
      for (const [id, score] of Object.entries(cells)) if (score === null) (cells as Record<string, unknown>)[id] = ones-- > 0 ? 1 : 2;
    }
    return file;
  };
  const dir = await mkdtemp(join(tmpdir(), "eval-gate-"));
  for (const file of [misstated, clean]) writeFileSync(join(dir, `${file.run}.figures.json`), JSON.stringify(file));
  const files = [scored(misstated.run), scored(clean.run), scored("2026-12-14T000003")];
  const summary = summarize(files, new Map(), readFactualGates(dir, files));
  assert.deepEqual(summary.split("\n").filter((line) => line.startsWith("2026-12-14T")).map((line) => line.split(" | ")[2]), ["99/104", "99/104", "99/104"]);
  assert.ok(summary.endsWith([
    "factual_gate (any figure the figure check finds wrong fails a run, whatever its total):",
    "  2026-12-14T000001 FAIL (1 material factual error)",
    "  2026-12-14T000002 PASS (0 material factual errors)",
    "  2026-12-14T000003 not checked (no figures file)",
  ].join("\n")), summary);
});

test("a checked run is judged again from its saved labels, and refused when its numerals moved", async () => {
  const label: Labeller = async () => ({ ok: true, labels: { labels: [], figures: [reported("n1", ref("NVDA", "revenue", 2026, "Q4"), { sign: "+" })] } });
  const file = await checkRun(runWith([{ message: "a", outcome: "completed", blocks: text("Revenue was $62.1B, and $1B more."), answeredBy: "m" }]), label);
  assert.deepEqual(file.totals, { figures: 2, matched: 1, derived_ok: 0, near: 0, wrong: 0, not_checkable: 1 });
  assert.deepEqual(rejudge(JSON.parse(JSON.stringify(file))), file);
  const fixed = JSON.parse(JSON.stringify(file));
  fixed.turns[0].numerals[0].label.source.fiscal_period = "Q3";
  fixed.turns[0].numerals[0].label.source.fiscal_year = 2026;
  assert.equal(rejudge(fixed).turns[0]!.numerals[0]!.verdict, "wrong", "verdicts come from the saved labels");
  const moved = JSON.parse(JSON.stringify(file));
  moved.turns[0].text = "Revenue was $62.1B.";
  assert.throws(() => rejudge(moved), (error: unknown) => error instanceof Refusal && /run check again/u.test(error.message));
});

test("a wrong figure's sentence is the one it sits in", () => {
  const body = "Revenue rose. Margin was 75.1% in Q4 FY2026, up from 73.0%.\n| x | 4.2 |";
  assert.equal(sentenceAt(body, body.indexOf("75.1"), body.indexOf("75.1") + 5), "Margin was 75.1% in Q4 FY2026, up from 73.0%.");
  assert.equal(sentenceAt(body, body.indexOf("4.2"), body.indexOf("4.2") + 3), "| x | 4.2 |");
});

test("a figures file saved before operands could sum still rejudges, its operands read as one value each", () => {
  const nvda = (metric: GoldenRef["metric"]) => ref("NVDA", metric, 2026, "Q4");
  const old = { value: nvda("gross_profit"), over: nvda("revenue") };
  const saved = {
    run: "2026-11-25T000000",
    checkedAgainst: { datasetRevision: "d", asOf: "a" },
    labeller: { model: "anthropic/claude-opus-5-5", effort: "medium", max_tokens: 32_000 },
    totals: { figures: 1, matched: 0, derived_ok: 1, wrong: 0, not_checkable: 0 },
    turns: [{
      question: "q", turn: 1, message: "m", text: "Gross margin was 74.4%.", labeller: {},
      numerals: [{ id: "n1", text: "74.4%", start: 17, end: 22, label: { ...derived("n1", "share_of_total", []), operands: [old] }, verdict: "derived_ok" }],
    }],
  } as unknown as FiguresFile;
  const rejudged = rejudge(saved);
  assert.deepEqual(rejudged.totals, { figures: 1, matched: 0, derived_ok: 1, near: 0, wrong: 0, not_checkable: 0 });
  const label = rejudged.turns[0]!.numerals[0]!.label as { operands: unknown };
  assert.deepEqual(label.operands, [{ add: [nvda("gross_profit")], subtract: [], over: [nvda("revenue")] }], "saved in the current shape");
});

// Companyfacts as EDGAR serves them: each filing tags its values with its own fy and fp,
// prior periods included, and a 10-K tags no fourth quarter of its own.
const usd = (fy: number, fp: string, form: string, start: string, end: string, millions: number, filed: string) =>
  ({ start, end, val: millions * 1e6, accn: `0001045810-${filed}`, fy, fp, form, filed });
const NVDA_FACTS = {
  cik: 1045810,
  entityName: "NVIDIA CORP",
  facts: {
    "us-gaap": {
      Revenues: {
        label: "Revenues",
        description: "",
        units: {
          USD: [
            usd(2026, "Q1", "10-Q", "2025-01-27", "2025-04-27", 44_062, "2025-05-28"),
            usd(2026, "Q2", "10-Q", "2025-04-28", "2025-07-27", 46_743, "2025-08-27"),
            usd(2026, "Q3", "10-Q", "2025-07-28", "2025-10-26", 57_006, "2025-11-19"),
            usd(2026, "FY", "10-K", "2025-01-27", "2026-01-25", 215_938, "2026-02-25"),
            // FY2027's Q1 10-Q repeats FY2026's Q1 beside its own.
            usd(2027, "Q1", "10-Q", "2025-01-27", "2025-04-27", 44_062, "2026-05-27"),
            usd(2027, "Q1", "10-Q", "2026-01-26", "2026-04-26", 70_000, "2026-05-27"),
          ],
        },
      },
      GrossProfit: {
        label: "Gross Profit",
        description: "",
        units: { USD: [usd(2027, "Q1", "10-Q", "2026-01-26", "2026-04-26", 52_500, "2026-05-27")] },
      },
    },
  },
};
async function companyFactsDir(nvda: object = NVDA_FACTS) {
  const dir = await mkdtemp(join(tmpdir(), "companyfacts-"));
  writeFileSync(join(dir, "CIK0001045810.json"), JSON.stringify(nvda));
  writeFileSync(join(dir, "CIK0000002488.json"), JSON.stringify({ cik: 2488, entityName: "ADVANCED MICRO DEVICES INC", facts: {} }));
  writeFileSync(join(dir, "CIK0000320193.json"), JSON.stringify({ cik: 320193, entityName: "Apple Inc.", facts: { "us-gaap": {} } }));
  return dir;
}

test("a web run's figures are checked against the companies' SEC companyfacts", async () => {
  const facts = companyFactsDataset(await companyFactsDir());
  const nvda = (metric: GoldenRef["metric"], fiscal_year: number, fiscal_period: GoldenRef["fiscal_period"]) => ref("NVDA", metric, fiscal_year, fiscal_period);
  assert.deepEqual(facts.valueOf(nvda("revenue", 2027, "Q1")), { kind: "amount", value: 70_000e6 }, "the filing's own quarter, not the prior year's it repeats");
  assert.deepEqual(facts.valueOf(nvda("revenue", 2026, "Q4")), { kind: "amount", value: 68_127e6 }, "a fourth quarter is the year less its first three");
  assert.equal(facts.valueOf(nvda("revenue", 2025, "Q4")), undefined, "a year not filed");
  assert.equal(facts.valueOf(ref("NVDA", "quote_price", null, null)), undefined, "no prices in companyfacts");
  assert.equal(facts.valueOf(ref("AMD", "revenue", 2026, "Q1")), undefined, "a company with no facts");
  assert.deepEqual(verdictFor(numeral("$70.0B"), reported("n1", nvda("revenue", 2027, "Q1")), facts.valueOf), { verdict: "matched" });
  assert.deepEqual(verdictFor(numeral("75.0%"), derived("n1", "margin", [of(nvda("gross_profit", 2027, "Q1")), of(nvda("revenue", 2027, "Q1"))]), facts.valueOf), { verdict: "derived_ok" });
  assert.equal(verdictFor(numeral("$70.0B"), reported("n1", nvda("revenue", 2027, "Q1"))).verdict, "not_checkable", "the golden data has no FY2027");

  const prompt = labellerSystemPrompt(facts);
  assert.match(prompt, /NVDA \(NVIDIA Corporation\): revenue, gross_profit, operating_income and net_income for the fiscal quarters Q1 FY2026 \(2025-01-27 to 2025-04-27\), Q2 FY2026 \(2025-04-28 to 2025-07-27\), Q3 FY2026 \(2025-07-28 to 2025-10-26\), Q4 FY2026 \(2025-10-27 to 2026-01-25\), Q1 FY2027 \(2026-01-26 to 2026-04-26\), and the fiscal years FY2026 \(2025-01-27 to 2026-01-25\)\./u);
  assert.match(prompt, /filed with the SEC, through 2026-05-27 .*No quote, daily bar, segment revenue or filed_claim is on file\./u);
  assert.doesNotMatch(prompt, /70,000|70000|44,062|215,938|quote_price and quote_prev_close as of/u, "no values, and no golden data");

  const systems: string[] = [];
  const label: Labeller = async () => ({ ok: true, labels: { labels: ["n2", "n3"], figures: [reported("n1", nvda("revenue", 2027, "Q1"))] } });
  const file = await checkRun(runWith([{ message: "a", outcome: "completed", blocks: text("Revenue was $70.0B in Q1 FY2027."), answeredBy: "m" }]), label, facts);
  assert.deepEqual(file.totals, { figures: 1, matched: 1, derived_ok: 0, near: 0, wrong: 0, not_checkable: 0 });
  assert.deepEqual([file.checkedAgainst.source, file.checkedAgainst.asOf, file.checkedAgainst.datasetRevision.length], ["sec-companyfacts", "2026-05-27", 64]);
  await anthropicLabeller(async (body) => (systems.push(body.system as string), { ok: true, model: "m", content: [], text: "{\"labels\":[],\"figures\":[]}", stopReason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }), facts)({ questionId: "q", turn: 1, messages: ["a"], text: "$1B", numerals: enumerateNumerals("$1B") });
  assert.equal(systems[0], prompt, "the labeller is told what companyfacts holds");

  assert.deepEqual(rejudge(JSON.parse(JSON.stringify(file)), facts), file, "rejudged against the same companyfacts");
  assert.throws(() => rejudge(file), (error: unknown) => error instanceof Refusal && /checked against sec-companyfacts, not golden; pass --companyfacts <dir>/u.test(error.message));
});

test("a companyfacts folder missing a company, or holding another company's file, is refused", async () => {
  const dir = await companyFactsDir();
  unlinkSync(join(dir, "CIK0000320193.json"));
  assert.throws(() => companyFactsDataset(dir), (error: unknown) => error instanceof Refusal && /has no CIK0000320193\.json for AAPL/u.test(error.message));
  const [otherCik, noCik] = [await companyFactsDir({ ...NVDA_FACTS, cik: 2488 }), await companyFactsDir({ facts: {} })];
  assert.throws(() => companyFactsDataset(otherCik), (error: unknown) => error instanceof Refusal && /holds CIK 2488, not NVDA's 1045810/u.test(error.message));
  assert.throws(() => companyFactsDataset(noCik), (error: unknown) => error instanceof Refusal && /isn't SEC companyfacts/u.test(error.message));
});
