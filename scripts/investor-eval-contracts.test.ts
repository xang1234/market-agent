import assert from "node:assert/strict";
import test from "node:test";

import { stableUuid } from "../services/chat/src/chat-ids.ts";
import { buildDossierRichTextBlock } from "../services/chat/src/citation-resolver.ts";
import { buildTurnDossier, extendTurnDossier, renderDossierMarkdown, type CompanyRead, type DossierEntry, type FactRow, type TurnDossier } from "../services/chat/src/dossier.ts";
import { companyRead } from "../services/chat/test/dossier-fixtures.ts";
import { AMD_Q2_2025_RELEASE, GOLDEN_AS_OF, GOLDEN_COMPANIES, GOLDEN_ISSUER_FACTS } from "../services/chat/test/golden/dataset.ts";
import { endsStepsApart } from "../services/financial-core/src/periods.ts";
import { MODEL_PRICING_PER_M, RUNS_DIR, blankScores, computeRunMetrics, readRuns, summarize, type AnsweredTurn } from "./research-quality-eval.ts";
import { QUESTIONS } from "./research-quality-questions.ts";

const SOURCE = stableUuid("investor-eval:source");
const company = (ticker: string) => GOLDEN_COMPANIES.find((c) => c.ticker === ticker)!;

function goldenRead(ticker: string): CompanyRead {
  const c = company(ticker);
  const facts: FactRow[] = GOLDEN_ISSUER_FACTS.filter((fact) => fact.issuer_id === c.issuer_id).map((fact) => ({
    fact_id: stableUuid(`investor-eval:${fact.key}`),
    source_id: SOURCE,
    metric_key: fact.metric_key,
    period_kind: fact.period_kind,
    period_start: fact.period_start,
    period_end: fact.period_end,
    fiscal_year: fact.fiscal_year,
    fiscal_period: fact.fiscal_period,
    value: String(fact.value_usd),
    unit: "currency",
    currency: "USD",
    as_of: GOLDEN_AS_OF,
    reported_at: null,
  }));
  return companyRead(facts, {
    issuer_id: c.issuer_id,
    company: ticker,
    profile: { status: "ok", data: { ticker, legal_name: c.legal_name, cik: c.cik, sector: c.sector, industry: c.industry, listing_id: c.listing_id, exchange: "XNAS", listing_timezone: "America/New_York" } },
  });
}

const entry = (dossier: TurnDossier, match: (entry: DossierEntry) => boolean) => {
  const found = [...dossier.entries.values()].filter(match);
  assert.equal(found.length, 1, "exactly one entry matches");
  return found[0]!;
};
const fy2025Revenue = (dossier: TurnDossier, ticker: string) =>
  entry(dossier, (e) => e.kind === "fact" && e.company === ticker && e.metric_key === "revenue" && e.period === "FY2025") as Extract<DossierEntry, { kind: "fact" }>;

test("NVDA's and AAPL's fiscal 2025 share a label but end eight months apart, and the dossier shows each end date beside it", () => {
  const ends = Object.fromEntries(["NVDA", "AAPL"].map((ticker) => [ticker, company(ticker).years.find(([year]) => year === 2025)![2]]));
  assert.deepEqual(ends, { NVDA: "2025-01-26", AAPL: "2025-09-27" });
  assert.ok(endsStepsApart(ends.AAPL!, ends.NVDA!, 8), "eight months apart by end date");
  assert.ok(!endsStepsApart(ends.AAPL!, ends.NVDA!, 12), "not a year apart: the same label names different years");

  const dossier = buildTurnDossier({ as_of: GOLDEN_AS_OF, companies: [goldenRead("NVDA"), goldenRead("AAPL")] });
  const [nvda, aapl] = [fy2025Revenue(dossier, "NVDA"), fy2025Revenue(dossier, "AAPL")];
  assert.deepEqual([nvda.period_end, aapl.period_end], [ends.NVDA, ends.AAPL]);
  assert.deepEqual([nvda.binding.fiscal_year, aapl.binding.fiscal_year], [2025, 2025]);
  const markdown = renderDossierMarkdown(dossier);
  const section = (ticker: string) => {
    const start = markdown.indexOf(`## ${ticker}\n`);
    const end = markdown.indexOf("\n## ", start + 1);
    return markdown.slice(start, end === -1 ? undefined : end);
  };
  assert.match(section("NVDA"), new RegExp(`- FY2025 \\(ended 2025-01-26\\): revenue \\$130\\.50B \\[${nvda.id}\\]`, "u"));
  assert.match(section("AAPL"), new RegExp(`- FY2025 \\(ended 2025-09-27\\): revenue \\$416\\.16B \\[${aapl.id}\\]`, "u"));

  const { expect } = QUESTIONS.find((q) => q.id === "fiscal-calendar-tradeoff")!;
  assert.ok(expect.includes(`NVDA FY2025 ended ${ends.NVDA}`) && expect.includes(`AAPL FY2025 ended ${ends.AAPL}`), expect);
});

test("NVDA vs AMD: the comparison follows both sections, so NVDA's prompt prefix is unchanged, opens with the five-month quarter offset, and its spreads seal both sides' facts", () => {
  const alone = renderDossierMarkdown(buildTurnDossier({ as_of: GOLDEN_AS_OF, companies: [goldenRead("NVDA")] }));
  const pair = buildTurnDossier({ as_of: GOLDEN_AS_OF, companies: [goldenRead("NVDA"), goldenRead("AMD")] });
  const markdown = renderDossierMarkdown(pair);
  assert.ok(markdown.startsWith(alone), "the NVDA-only dossier is a byte prefix of the NVDA and AMD dossier");
  assert.equal(renderDossierMarkdown(extendTurnDossier(buildTurnDossier({ as_of: GOLDEN_AS_OF, companies: [goldenRead("NVDA")] }), { companies: [goldenRead("AMD")] }).dossier), markdown, "AMD added mid-turn gives the same dossier");

  const comparison = markdown.slice(markdown.indexOf("\n## Side-by-side comparison\n"));
  assert.ok(markdown.indexOf("\n## AMD\n") < markdown.indexOf("\n## Side-by-side comparison\n"));
  assert.equal(comparison.split("\n")[2], "- Fiscal calendars differ: NVDA latest fiscal year FY2026 ended 2026-01-25, latest quarter Q4 FY2026 ended 2026-01-25; AMD latest fiscal year FY2025 ended 2025-12-27, latest quarter Q2 FY2026 ended 2026-06-27. The latest quarters end about 5 months apart, so compare periods by end date, never by label.");
  assert.match(comparison, /\n\| Latest quarter \| Q4 FY2026 \(2026-01-25\) \| Q2 FY2026 \(2026-06-27\) \|\n/u);
  assert.match(comparison, /\n\| Latest FY operating margin \| 60\.21% \[D\d+\] \| 9\.78% \[D\d+\] \|\n/u);
  assert.doesNotMatch(comparison, /\| Market cap \|/u, "no price is on file for either, so no valuation rows");

  const spread = entry(pair, (e) => e.kind === "derived" && e.label === "Operating margin spread (NVDA minus AMD, latest FY)") as Extract<DossierEntry, { kind: "derived" }>;
  assert.equal(spread.numeric_value, "50.4263227456", "60.2102795947 − 9.7839568491, the two recorded margins, exactly");
  assert.equal(spread.period, "NVDA FY2026 (ended 2026-01-25) vs AMD FY2025 (ended 2025-12-27)");
  assert.match(comparison, new RegExp(`\\n- Operating margin spread \\(NVDA minus AMD, latest FY\\): 50\\.43 pp \\[${spread.id}\\] \\(NVDA FY2026 \\(ended 2026-01-25\\) vs AMD FY2025 \\(ended 2025-12-27\\)\\)\\n`, "u"));
  assert.doesNotMatch(comparison, /latest quarter\):/u, "quarters five months apart do not emit a spread");
  const operands = ["NVDA.2026.FY.operating_income", "NVDA.2026.FY.revenue", "AMD.2025.FY.operating_income", "AMD.2025.FY.revenue"].map((key) => stableUuid(`investor-eval:${key}`));
  assert.deepEqual(new Set(spread.bindings.map((binding) => binding.fact_id)), new Set(operands));
  const { block, warnings } = buildDossierRichTextBlock({ snapshot_id: "snapshot", as_of: GOLDEN_AS_OF, markdown: `NVDA's operating margin is 50.4 pp [${spread.id}] above AMD's.`, dossier: pair });
  assert.deepEqual(warnings, []);
  assert.deepEqual(new Set(block.provenance_fact_refs as string[]), new Set(operands));
});

test("a writer's tags resolve deterministically: facts and claims link, a series links only beside its chart, derived values check to half their last place, and unknown or wrong tags never keep a link", () => {
  const amd = company("AMD");
  const claimId = stableUuid("investor-eval:claim");
  const seriesRef = stableUuid("investor-eval:series");
  const { dossier, claims: [claimTag], series: [seriesTag] } = extendTurnDossier(
    buildTurnDossier({ as_of: GOLDEN_AS_OF, companies: [goldenRead("NVDA"), goldenRead("AAPL")] }),
    {
      claims: [{
        row: { claim_id: claimId, source_id: SOURCE, document_id: stableUuid("investor-eval:document"), predicate: "management.explanation.operating_margin", text: AMD_Q2_2025_RELEASE.text, published_at: AMD_Q2_2025_RELEASE.published_at, period: `quarter ended ${AMD_Q2_2025_RELEASE.period.end}` },
        company: { issuer_id: amd.issuer_id, label: "AMD" },
        category: "management.explanation.operating_margin",
      }],
      series: [{
        kind: "series", series_ref: seriesRef, source_ids: [SOURCE], series_spec: { series_ref: seriesRef, source_id: SOURCE },
        company: "NVDA", issuer_id: company("NVDA").issuer_id, label: "Year-to-date price return", period: "the year to date", value_text: "12.5%", numeric_value: "12.5", unit: "percent",
      }],
    },
  );
  const nvda = fy2025Revenue(dossier, "NVDA");
  const aapl = fy2025Revenue(dossier, "AAPL");
  const margin = entry(dossier, (e) => e.kind === "derived" && e.company === "NVDA" && e.label === "Gross margin" && e.period === "FY2026") as Extract<DossierEntry, { kind: "derived" }>;
  const resolve = (markdown: string, chartedSeries?: ReadonlySet<string>) => buildDossierRichTextBlock({
    snapshot_id: "snapshot", as_of: GOLDEN_AS_OF, markdown, dossier, ...(chartedSeries ? { includeSeriesRefs: chartedSeries } : {}),
  });
  type Segment = { type: string; text?: string; format?: string; ref_kind?: string; ref_id?: string };
  const segmentsOf = (block: Record<string, unknown>) => block.segments as Segment[];
  const shown = (block: Record<string, unknown>) => segmentsOf(block).map((s) => (s.type === "ref" ? `{${s.ref_kind}:${s.format}}` : s.text)).join("");

  const answer = `NVDA's FY2025 revenue was $130.5B [${nvda.id}] against AAPL's $416.2B [${aapl.id}]. NVDA's FY2026 gross margin was 70.8% [${margin.id}]. AMD said: [${claimTag}] NVDA returned 12.5% [${seriesTag}] this year.`;
  const { block, warnings } = resolve(answer, new Set([seriesRef]));
  assert.equal(shown(block), `NVDA's FY2025 revenue was {fact:$130.5B} against AAPL's {fact:$416.2B}. NVDA's FY2026 gross margin was 70.8%. AMD said: {claim:${AMD_Q2_2025_RELEASE.text}} NVDA returned {series:12.5%} this year.`);
  assert.deepEqual(warnings, []);
  assert.deepEqual(segmentsOf(block).filter((s) => s.type === "ref").map((s) => s.ref_id), [nvda.fact_id, aapl.fact_id, claimId, seriesRef]);
  assert.deepEqual(block.claim_refs, [claimId]);
  assert.ok(margin.operand_fact_ids.length === 2 && margin.operand_fact_ids.every((id) => (block.provenance_fact_refs as string[]).includes(id)));
  assert.deepEqual(resolve(answer).block, resolve(answer).block, "the same answer resolves to the same block");

  const uncharted = resolve(answer, new Set());
  assert.match(shown(uncharted.block), /NVDA returned 12\.5% this year\.$/u);
  assert.deepEqual(uncharted.warnings.map((w) => [w.kind, w.id]), [["unsealable", seriesTag]]);

  for (const [written, holds] of [["71%", true], ["70.8%", true], ["70.78%", true], ["70.7%", false]] as const) {
    const { block: checked, warnings: flagged } = resolve(`Gross margin was ${written} [${margin.id}].`);
    assert.equal(shown(checked), `Gross margin was ${holds ? written : margin.value_text}.`, written);
    assert.deepEqual(flagged.map((w) => w.kind), holds ? [] : ["corrected"], written);
  }

  const wrong = resolve(`Revenue was $130.5B [F999]. AAPL's FY2025 revenue was $130.5B [${aapl.id}].`);
  assert.equal(shown(wrong.block), "Revenue was $130.5B. AAPL's FY2025 revenue was {fact:$416.16B}.");
  assert.deepEqual(wrong.warnings.map((w) => [w.kind, w.id]), [["unknown_id", "F999"], ["corrected", aapl.id]]);
});

const turn = (elapsedMs: number | null, outcome: AnsweredTurn["outcome"] = "completed", extra: Partial<AnsweredTurn> = {}): AnsweredTurn =>
  ({ message: "m", outcome, blocks: [], elapsedMs, ...extra });

test("latency is the exact median and nearest-rank p90 over completed turns only", () => {
  const latency = (turns: AnsweredTurn[]) => computeRunMetrics([{ turns }]).latencyMs;
  assert.deepEqual(latency([turn(5000), turn(1000), turn(180_000, "timeout"), turn(3000), turn(null, "skipped"), turn(2000), turn(4000)]), { n: 5, p50: 3000, p90: 5000, mean: 3000 });
  assert.deepEqual(latency([turn(1000), turn(10_000), turn(2000), turn(3000)]), { n: 4, p50: 2500, p90: 10_000, mean: 4000 });
  assert.equal(latency(Array.from({ length: 10 }, (_, i) => turn((i + 1) * 1000))).p90, 9000);
  assert.deepEqual(latency([turn(null), turn(180_000, "provider_error")]), { n: 0, p50: null, p90: null, mean: null });
  const counts = computeRunMetrics([{ turns: [turn(1), turn(2, "timeout"), turn(null, "skipped")] }]);
  assert.deepEqual([counts.completedTurns, counts.failedTurns, counts.totalTurns], [1, 1, 3]);
});

test("cost prices input_tokens once: cache reads and writes are part of it, never added on top", () => {
  const sonnet55 = MODEL_PRICING_PER_M["claude-sonnet-5-5"]!;
  const sonnet45 = MODEL_PRICING_PER_M["claude-sonnet-4-5"]!;
  const gpt5 = MODEL_PRICING_PER_M["gpt-5"]!;
  const usage = { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_tokens: 600_000, cache_write_tokens: 100_000, llm_calls: 4 };
  const metrics = computeRunMetrics([{ turns: [turn(1000, "completed", { answeredBy: "anthropic/claude-sonnet-5-5", usage })] }]);
  const expectedCacheAdjusted = (300_000 * sonnet55.input + 600_000 * sonnet55.cacheRead + 100_000 * sonnet55.cacheWrite + 100_000 * sonnet55.output) / 1e6;
  const expectedWithoutCacheReads = (900_000 * sonnet55.input + 100_000 * sonnet55.cacheWrite + 100_000 * sonnet55.output) / 1e6;
  assert.ok(Math.abs(metrics.costUsd!.totalCacheAdjusted - expectedCacheAdjusted) < 1e-9, String(metrics.costUsd!.totalCacheAdjusted));
  assert.ok(Math.abs(metrics.costUsd!.totalWithoutCacheReads - expectedWithoutCacheReads) < 1e-9, String(metrics.costUsd!.totalWithoutCacheReads));
  assert.equal(metrics.usage.cacheHitRate, 0.6);
  assert.equal(metrics.usage.meanCallsPerTurn, 4);
  assert.equal(metrics.costUsd!.rateLabel, `claude-sonnet-5-5 ($${sonnet55.input}/$${sonnet55.output} input/output, $${sonnet55.cacheRead}/$${sonnet55.cacheWrite} cache read/write per 1M tokens)`);

  const plain = { input_tokens: 1_000_000, output_tokens: 0 };
  const priced = (model: string | undefined, answeredBy?: string) => computeRunMetrics([{ turns: [turn(1000, "completed", { usage: plain, ...(answeredBy ? { answeredBy } : {}) })] }], model).costUsd?.totalCacheAdjusted ?? null;
  assert.equal(priced("anthropic/claude-sonnet-5-5 (fallbacks: opencode-go/kimi-k2.7-code)"), sonnet55.input);
  assert.equal(priced(undefined, "anthropic/claude-sonnet-4-5-20250929"), sonnet45.input);
  assert.equal(priced(undefined, "openai/gpt-5-2025-08-07"), gpt5.input);
  assert.equal(priced(undefined, "openai/gpt-5-mini-2025-08-07"), MODEL_PRICING_PER_M["gpt-5-mini"]!.input);
  for (const model of ["opencode-go/qwen3.8-max", "anthropic/claude-sonnet-5", "openai/gpt-5-nano", "openai/gpt-5-nano-2025-08-07", "openai/gpt-5-2025-08", undefined]) assert.equal(priced(model), null, String(model));
  const mixed = computeRunMetrics([{ turns: [turn(1, "completed", { usage: plain, answeredBy: "openai/gpt-5" }), turn(1, "completed", { usage: plain, answeredBy: "opencode-go/qwen3.8-max" })] }]);
  assert.deepEqual([mixed.costUsd!.pricedTurns, mixed.costUsd!.billableTurns, mixed.costUsd!.totalCacheAdjusted], [1, 2, gpt5.input]);
  // A completed turn with no usage (a run before answer_usage) is billable but unpriced; a skipped one is neither.
  const legacy = computeRunMetrics([{ turns: [turn(1, "completed", { usage: plain, answeredBy: "openai/gpt-5" }), turn(1), turn(null, "skipped")] }]);
  assert.deepEqual([legacy.costUsd!.pricedTurns, legacy.costUsd!.billableTurns], [1, 2]);

  const opus55 = MODEL_PRICING_PER_M["claude-opus-5-5"]!;
  const mixedTurn = computeRunMetrics([{
    turns: [turn(1000, "completed", {
      answeredBy: "anthropic/claude-opus-5-5",
      usage: {
        input_tokens: 1_500_000,
        output_tokens: 150_000,
        cache_read_tokens: 500_000,
        cache_write_tokens: 100_000,
        llm_calls: 2,
        by_model: {
          "anthropic/claude-sonnet-5-5": { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_tokens: 500_000, cache_write_tokens: 100_000, llm_calls: 1 },
          "anthropic/claude-opus-5-5": { input_tokens: 500_000, output_tokens: 50_000, cache_read_tokens: 0, cache_write_tokens: 0, llm_calls: 1 },
        },
      },
    })],
  }]);
  const expectedMixedAdjusted = (400_000 * sonnet55.input + 500_000 * sonnet55.cacheRead + 100_000 * sonnet55.cacheWrite + 100_000 * sonnet55.output + 500_000 * opus55.input + 50_000 * opus55.output) / 1e6;
  const expectedMixedWithoutCache = (900_000 * sonnet55.input + 100_000 * sonnet55.cacheWrite + 100_000 * sonnet55.output + 500_000 * opus55.input + 50_000 * opus55.output) / 1e6;
  assert.ok(Math.abs(mixedTurn.costUsd!.totalCacheAdjusted - expectedMixedAdjusted) < 1e-9, String(mixedTurn.costUsd!.totalCacheAdjusted));
  assert.ok(Math.abs(mixedTurn.costUsd!.totalWithoutCacheReads - expectedMixedWithoutCache) < 1e-9, String(mixedTurn.costUsd!.totalWithoutCacheReads));
  assert.ok(mixedTurn.costUsd!.rateLabel.includes("claude-sonnet-5-5") && mixedTurn.costUsd!.rateLabel.includes("claude-opus-5-5"), mixedTurn.costUsd!.rateLabel);

  const mixedWithUnknown = computeRunMetrics([{
    turns: [turn(1000, "completed", {
      answeredBy: "anthropic/claude-opus-5-5",
      usage: {
        input_tokens: 2_000_000,
        output_tokens: 0,
        llm_calls: 2,
        by_model: {
          "opencode-go/qwen3.8-max": { input_tokens: 1_000_000, output_tokens: 0, llm_calls: 1 },
          "anthropic/claude-opus-5-5": { input_tokens: 1_000_000, output_tokens: 0, llm_calls: 1 },
        },
      },
    })],
  }]);
  assert.equal(mixedWithUnknown.costUsd, null, "a mixed-model turn with any unpriced model is left unpriced");
});

test("summary reads every committed legacy-v0 run and an investor-v1 run, each in its own table", () => {
  const committed = readRuns(RUNS_DIR);
  assert.ok(committed.length >= 31, `${committed.length} committed scores files`);
  const summary = summarize([...committed, blankScores("2026-12-05T000000", "anthropic/claude-sonnet-5-5")]);
  const tables = summary.split(/\n\n(?=(?:legacy-v0|investor-v1): )/u);
  assert.deepEqual(tables.map((table) => table.split(":")[0]), ["legacy-v0", "investor-v1"]);
  assert.equal(tables[0]!.split("\n").filter((line) => /^\d{4}-\d{2}-\d{2}T/u.test(line)).length, committed.length);
  assert.match(tables[1]!, /\n2026-12-05T000000 \| anthropic\/claude-sonnet-5-5 \| 0\/0 \|/u);
});
