// Research-quality eval runner (#124): sends every question of a suite in
// research-quality-questions.ts through a running analyst-mode stack (live model, frozen
// data), then writes a dated report for the owner to score and a scores file beside it.
//
//   DEV_PROFILE=chat DEV_MODE=analyst ./scripts/dev-shell.sh up
//   node --experimental-strip-types scripts/research-quality-eval.ts run [base URL] [--stack-dir <checkout>] [--blind] [--suite investor-v1|legacy-v0]
//   (score: fill in <run>.scores.json)
//   node --experimental-strip-types scripts/research-quality-eval.ts summary
//   (pair two runs blind: scripts/research-quality-pairs.ts)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { api, runTurn } from "../services/chat/scripts/golden-live-check.ts";
import {
  EVAL_SUITES,
  QUESTIONS,
  RUBRIC,
  detectSuiteForScores,
  getEvalSuite,
  isEvalSuiteId,
  type Criterion,
  type CriterionId,
  type EvalQuestion,
  type EvalSuite,
  type EvalSuiteId,
} from "./research-quality-questions.ts";

export const RUNS_DIR = fileURLToPath(new URL("../docs/eval-runs/research-quality/", import.meta.url));
export const ROOT = fileURLToPath(new URL("..", import.meta.url));
// A run meant for pairing (#222) stays out of the repo (.dev/ is ignored), so its report
// can't show the scorer which arm wrote which answer.
export const BLIND_RUNS_DIR = join(ROOT, ".dev", "eval-runs", "research-quality");

// An expected refusal (bad input, a mismatched run): printed as its message, exit 1.
// Any other error is a bug and keeps its stack.
export class Refusal extends Error {}

export async function runCli(main: () => void | Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error) {
    const badArgs = typeof (error as { code?: unknown })?.code === "string" && (error as { code: string }).code.startsWith("ERR_PARSE_ARGS");
    if (!(error instanceof Refusal) && !badArgs) throw error;
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}

export type Block = Record<string, unknown> & { kind?: string; title?: string };
type Message = { role: string; blocks: Block[]; answered_by?: string | null };
// As chat reports it on turn.completed (services/chat/src/coordinator.ts answer_usage),
// summed over the answer's calls. input_tokens already includes the cache reads and
// writes (services/llm/src/pi-adapter.ts), so the uncached input is what's left of it.
export type ModelTokenUsage = {
  input_tokens: number;
  output_tokens: number;
  reasoning_tokens?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
  llm_calls?: number;
};
export type AnswerUsage = ModelTokenUsage & {
  by_model?: Record<string, ModelTokenUsage>;
};
export type Score = 0 | 1 | 2 | "n/a" | null;
// suite is absent from files written before suites (all legacy-v0); detectSuiteForScores reads those by their ids.
export type ScoresFile = {
  run: string;
  model: string;
  suite?: EvalSuiteId;
  scores: Record<string, Partial<Record<CriterionId, Score>> & { notes: string }>;
};
export type TurnOutcome = "completed" | "timeout" | "provider_error" | "missing_answer" | "skipped";

// runTurn's outcome, or the runner's "skipped" for a turn it didn't send.
type RawOutcome = Awaited<ReturnType<typeof runTurn>> | "skipped";
const OUTCOMES: Record<RawOutcome, TurnOutcome> = {
  "turn.completed": "completed",
  "turn.error": "provider_error",
  timeout: "timeout",
  skipped: "skipped",
};

// A turn that completed without saving an answer has nothing to score.
export function turnOutcome(raw: RawOutcome, saved: boolean): TurnOutcome {
  const outcome = OUTCOMES[raw];
  return outcome === "completed" && !saved ? "missing_answer" : outcome;
}

// A field missing from a turn (a run recorded before it existed) renders unknown;
// null means recorded as none.
export type AnsweredTurn = {
  message: string;
  outcome: TurnOutcome;
  blocks: Block[];
  elapsedMs?: number | null;
  // The deployment that wrote the turn's answer, as chat recorded it (#183). Chat omits it
  // when no model wrote the answer (an engine answer or a fixed reply), so on a completed
  // turn null is "no model"; only a field absent from an older record is unknown.
  answeredBy?: string | null;
  // The answer call's tokens, from turn.completed (#181).
  usage?: AnswerUsage | null;
  // The check of the answer's assertion list, which the answer is rendered from (#208).
  assertions?: AssertionReport | null;
};
export type AnsweredQuestion = {
  question: EvalQuestion;
  threadId: string;
  traces?: string[];
  turns: AnsweredTurn[];
};

type Rejection = { index: number; text?: string; check: string; reason: string };
type AssertionReport = {
  status: "missing" | "malformed" | "checked" | "skipped";
  accepted: Array<{ kind: string; text: string; evidence: string[] }>;
  rejected: Rejection[];
  // The answer was written from the accepted assertions; otherwise it is the fallback sentence.
  rendered?: boolean;
};

// --- provenance ------------------------------------------------------------------

// What a run was measured against: the evaluated stack's checkout (its commit, whether
// tracked files differ from it, and its frozen dataset), the runner's commit, and the
// runner's question set.
export type RunProvenance = { revision: string; runnerRevision: string; dirty: boolean; questionSetDigest: string; datasetRevision: string };

// The machine-readable run, <run>.run.json: the answers and their per-turn facts. It
// holds no environment values, headers, prompts or provider payloads. planned is every
// question the run meant to ask; complete is set only once the last one was asked, so a
// run that stopped early says so. blind: written under .dev/ for pairing. suite is absent
// from records made before suites, which all ran legacy-v0.
export type RunRecord = { run: string; model: string; suite?: EvalSuiteId; blind: boolean; provenance: RunProvenance; planned: string[]; complete: boolean; questions: AnsweredQuestion[] };

export const runSuite = (record: Pick<RunRecord, "suite">): EvalSuite => getEvalSuite(record.suite ?? "legacy-v0");

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export const questionSetDigest = (questions: ReadonlyArray<EvalQuestion> = QUESTIONS, rubric: ReadonlyArray<Criterion> = RUBRIC) =>
  sha256(JSON.stringify({ questions, rubric }));

export function parseSuite(text: string | undefined): EvalSuite {
  if (text === undefined) return getEvalSuite();
  if (!isEvalSuiteId(text)) throw new Refusal(`--suite ${text} isn't one of ${Object.keys(EVAL_SUITES).join(", ")}`);
  return getEvalSuite(text);
}

// What `npm run seed:golden` loads (services/chat/test/golden/dataset.ts seedGoldenDataset):
// the dataset module, the seed SQL it runs, and the issuer ids it imports.
export const DATASET_INPUTS = [
  "services/chat/test/golden/dataset.ts",
  "db/seed/metrics.sql",
  "db/seed/sources.sql",
  "services/shared/src/golden-issuers.ts",
] as const;

// The cutoff the frozen modes answer at lives beside unrelated code, so only its value
// joins the dataset revision.
const FROZEN_AS_OF_FILE = "services/chat/src/ytd-hydration.ts";

function frozenAsOf(stackDir: string): string {
  const file = join(stackDir, FROZEN_AS_OF_FILE);
  const value = existsSync(file) ? /^export const FROZEN_AS_OF = "([^"\n]+)";$/mu.exec(readFileSync(file, "utf8"))?.[1] : undefined;
  if (value === undefined) throw new Refusal(`can't read FROZEN_AS_OF from ${FROZEN_AS_OF_FILE} in ${stackDir}`);
  return value;
}

export function datasetRevision(stackDir: string): string {
  const inputs = DATASET_INPUTS.map((path) => {
    const file = join(stackDir, path);
    if (!existsSync(file)) throw new Refusal(`${stackDir} has no ${path}, so its frozen dataset can't be named; is it the evaluated stack's checkout?`);
    return `${path}\0${readFileSync(file, "utf8")}`;
  });
  return sha256([...inputs, `FROZEN_AS_OF\0${frozenAsOf(stackDir)}`].join("\0"));
}

const git = (dir: string, ...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

// Refuses anything but the top of a git checkout, so a run that can't name what it
// measured sends nothing.
export function runProvenance(stackDir: string, runnerDir = ROOT, suite = getEvalSuite()): RunProvenance {
  if (!existsSync(stackDir)) throw new Refusal(`--stack-dir ${stackDir} does not exist`);
  let top: string;
  try {
    top = git(stackDir, "rev-parse", "--show-toplevel");
  } catch (error) {
    throw new Refusal(`--stack-dir ${stackDir} is not a git checkout (${String((error as { stderr?: unknown }).stderr ?? error).trim()})`);
  }
  if (realpathSync.native(top) !== realpathSync.native(stackDir)) throw new Refusal(`--stack-dir ${stackDir} is inside the checkout ${top}; pass the checkout's top`);
  return {
    revision: git(stackDir, "rev-parse", "HEAD"),
    runnerRevision: git(runnerDir, "rev-parse", "HEAD"),
    // Untracked files are left out: build output and caches would mark every checkout dirty.
    dirty: git(stackDir, "status", "--porcelain", "--untracked-files=no") !== "",
    questionSetDigest: questionSetDigest(suite.questions, suite.rubric),
    datasetRevision: datasetRevision(stackDir),
  };
}

export const serializeRun = (record: RunRecord) => `${JSON.stringify(record, null, 2)}\n`;
export const readRunRecord = (path: string) => JSON.parse(readFileSync(path, "utf8")) as RunRecord;

// --- report ----------------------------------------------------------------------

// Every displayed figure in a block, with its label where it has one.
function figures(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) figures(item, out);
  } else if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.format === "string") {
      const label = record.label ?? record.name;
      out.push(typeof label === "string" ? `${label} ${record.format}` : record.format);
    }
    for (const [key, child] of Object.entries(record)) if (key !== "data_ref") figures(child, out);
  }
  return out;
}

// The engine's certified answer (spec/finance_research_block_schema.json FinancialAnswer).
// Every string in it is the server's, so it is shown as written, never reformatted.
type EngineResult = {
  result_id: string;
  subject_label_id: string | null;
  measure_label_id: string;
  period_label_id: string;
  presented: { kind: string; text: string; reason_code?: string };
};
type EnginePresentation =
  | { kind: "scalar" | "predicate" | "gap"; result_id: string }
  | { kind: "table"; caption: string; columns: Array<{ measure_label_id: string; period_label_id: string | null }>; rows: Array<{ subject_label_id: string; cells: Array<string | null> }> }
  | { kind: "series"; subject_label_id: string; measure_label_id: string; points: Array<{ period_label_id: string; result_id: string }> }
  | { kind: "scenarios"; earnings_result_id: string | null; rows: Array<{ scenario: string; multiple_text: string; result_id: string }>; disclosure: string };
export type EngineContent = {
  presentation_version: string;
  coverage: { state: string; requested: number; verified: number };
  labels: Record<string, { text: string }>;
  results: EngineResult[];
  presentations: EnginePresentation[];
};

const ENGINE_VERSIONS = new Set(["financial-presentation.v1", "financial-presentation.v2", "financial-presentation.v3", "financial-presentation.v4"]);

function renderEngineAnswer(content: EngineContent): string {
  if (!ENGINE_VERSIONS.has(content.presentation_version)) {
    return `*Engine answer in an unsupported presentation (${content.presentation_version})*`;
  }
  const label = (id: string | null) => (id === null ? null : content.labels[id]?.text ?? id);
  const results = new Map(content.results.map((result) => [result.result_id, result]));
  const shown = (result: EngineResult | undefined) => {
    if (!result) return "—";
    const { kind, text, reason_code } = result.presented;
    return kind === "gap" ? `gap (${reason_code}): ${text}` : text;
  };
  const { state, requested, verified } = content.coverage;
  const lines = [`*Engine answer: ${state === "complete" ? `all ${requested}` : `${verified} of ${requested}`} requested results verified*`];
  for (const presentation of content.presentations) {
    if (presentation.kind === "table") {
      const header = presentation.columns.map((column) => [label(column.measure_label_id), label(column.period_label_id)].filter(Boolean).join(", "));
      lines.push("", `*${presentation.caption}*`, "", `| | ${header.join(" | ")} |`, `|---|${header.map(() => "---").join("|")}|`);
      for (const row of presentation.rows) {
        // A column with no single period names each cell's own.
        const cells = row.cells.map((id, i) => {
          const result = id === null ? undefined : results.get(id);
          return presentation.columns[i]?.period_label_id === null && result ? `${shown(result)} (${label(result.period_label_id)})` : shown(result);
        });
        lines.push(`| ${label(row.subject_label_id)} | ${cells.join(" | ")} |`);
      }
    } else if (presentation.kind === "series") {
      const points = presentation.points.map((point) => `${label(point.period_label_id)} ${shown(results.get(point.result_id))}`);
      lines.push("", `*${label(presentation.subject_label_id)}, ${label(presentation.measure_label_id)}*: ${points.join("; ")}`);
    } else if (presentation.kind === "scenarios") {
      const earnings = presentation.earnings_result_id === null ? undefined : results.get(presentation.earnings_result_id);
      const rows = presentation.rows.map((row) => `${row.scenario} ${row.multiple_text} P/E ${shown(results.get(row.result_id))}`);
      lines.push("", `*P/E scenarios on diluted EPS ${shown(earnings)}*: ${rows.join("; ")}`, `_${presentation.disclosure}_`);
    } else {
      const result = results.get(presentation.result_id);
      if (!lines.at(-1)!.startsWith("- ")) lines.push("");
      const where = result ? [result.subject_label_id, result.measure_label_id, result.period_label_id].map(label).filter(Boolean).join(", ") : "a result not in this answer";
      lines.push(`- ${where}: ${shown(result)}`);
    }
  }
  return lines.join("\n");
}

// A cited figure in prose (spec/finance_research_block_schema.json RefSegment).
export type RefSegment = { type: "ref"; ref_kind: string; ref_id: string; format?: string; source_label?: string; period?: string };

// ponytail: prose in full, tables as tables, any other block as its title and figures;
// charts and sources are one click away on the thread link. cite, when given, marks each
// cited figure (a blinded packet's citation alias), and a linked figure once per source.
export function renderBlock(block: Block, cite?: (segment: RefSegment, block: Block) => string): string {
  if (block.kind === "rich_text") {
    type Segment = { type: string; text?: string; format?: string; reason?: string; sources?: Array<Omit<RefSegment, "type">> };
    const cited = (sources: Segment["sources"]) => (sources ?? []).map((source) => cite?.({ type: "ref", ...source }, block) ?? "").join("");
    const text = (block.segments as Segment[] | undefined ?? []).map((s) => (s.type === "text" ? s.text ?? ""
      : s.type === "ref" ? `${s.format ? `**${s.format}**` : ""}${cite?.(s as RefSegment, block) ?? ""}`
      : s.type === "figure" ? `**${s.text ?? ""}**${cited(s.sources)}`
      : s.type === "struck" ? `~~${s.text ?? ""}~~ (${s.reason ?? ""})`
      : `[${s.type} segment not shown]`)).join("");
    return block.analyst_commentary === true ? `_Analyst commentary:_ ${text}` : text;
  }
  if (block.kind === "financial_answer") return renderEngineAnswer(block.financial as EngineContent);
  if (block.kind === "disclosure") {
    return ((block.items ?? []) as string[]).map((item) => `> ${item}`).join("\n");
  }
  if (block.kind === "metrics_comparison") {
    const metrics = (block.metrics ?? []) as string[];
    const labels = (block.subject_labels ?? []) as string[];
    const cells = (block.cells ?? []) as Array<Array<{ format?: string }>>;
    return [
      `*${block.title ?? "metrics_comparison"}*`,
      "",
      `| | ${metrics.join(" | ")} |`,
      `|---|${metrics.map(() => "---").join("|")}|`,
      ...labels.map((label, i) => `| ${label} | ${metrics.map((_, j) => cells[i]?.[j]?.format ?? "").join(" | ")} |`),
    ].join("\n");
  }
  const shown = figures(block);
  return `*[${block.kind}] ${block.title ?? ""}*${shown.length > 0 ? `: ${shown.join(", ")}` : ""}`;
}

export const short = (digest: string | undefined) => (digest === undefined ? "unknown" : `\`${digest.slice(0, 12)}\``);

export const rubricLines = (rubric: ReadonlyArray<Criterion> = RUBRIC) =>
  rubric.map((c) => `- **${c.id}**: ${c.question} 0 = ${c.anchors[0]}; 1 = ${c.anchors[1]}; 2 = ${c.anchors[2]}.`);

export function renderReport(
  run: string,
  model: string,
  base: string,
  answered: ReadonlyArray<AnsweredQuestion>,
  provenance?: RunProvenance,
  record?: Pick<RunRecord, "planned" | "complete" | "suite">,
): string {
  const suite = runSuite({ suite: record?.suite });
  const metrics = computeRunMetrics(answered, model);
  const tree = provenance?.dirty === undefined ? "" : provenance.dirty ? " with uncommitted changes" : ", clean";
  const asked = new Set(answered.map(({ question }) => question.id));
  const notAsked = record?.planned.filter((id) => !asked.has(id)) ?? [];
  const lines = [
    `# Research-quality eval: ${run}`,
    "",
    ...(record && !record.complete ? [`**Incomplete run:** ${asked.size} of ${record.planned.length} planned questions asked${notAsked.length > 0 ? `; not asked: ${notAsked.join(", ")}` : ""}.`, ""] : []),
    `Stack revision: ${short(provenance?.revision)}${tree}. Runner revision: ${short(provenance?.runnerRevision)}. Question set: ${short(provenance?.questionSetDigest)}. Dataset: ${short(provenance?.datasetRevision)}.`,
    "",
    // Which models actually answered, as chat recorded each turn (#183).
    `Answered by: ${answeredBySummary(answered)}.`,
    "",
    `Answer tokens: ${usageSummary(answered)}.`,
    "",
    `Latency: ${latencySummary(metrics)}.`,
    "",
    `Cache and cost: ${cacheCostSummary(metrics)}.`,
    "",
    `Assertions: ${assertionSummary(answered)}.`,
    "",
    `Suite: \`${suite.id}\` (${suite.label}). Model: \`${model}\`. Data: frozen golden dataset. Score each question in \`${run}.scores.json\` (rubric below),`,
    "then run `node --experimental-strip-types scripts/research-quality-eval.ts summary`.",
    "Bold figures are cited (linked to a fact); open the thread link for charts and sources.",
    "",
    "## Rubric (0 / 1 / 2)",
    "",
    ...rubricLines(suite.rubric),
  ];
  for (const { question, threadId, turns, traces } of answered) {
    lines.push("", `## ${question.id} (${question.kind})`);
    // A bare-arm run (research-quality-bare.ts) asks the model directly, with no thread.
    if (threadId) lines.push("", `Thread: ${base}/chat/${threadId}`);
    if (traces?.length) lines.push(...traces.map((trace) => `Trace: ${trace}`));
    lines.push("", `**Expect:** ${question.expect}`);
    if (question.notApplicable?.length) lines.push("", `N/A: ${question.notApplicable.join(", ")}`);
    for (const [i, turn] of turns.entries()) {
      const subject = question.turns[i]?.subjectText;
      lines.push("", `### Q: ${turn.message}${subject ? ` (opened from the ${subject} page)` : ""}`, "");
      if (turn.outcome === "skipped") lines.push("**Not sent: an earlier turn didn't complete.**", "");
      else if (turn.outcome !== "completed") lines.push(`**Turn ended with ${turn.outcome}.**`, "");
      lines.push(`_${turnFacts(turn, model)}._`, "");
      if (turn.assertions) lines.push(...renderAssertions(turn.assertions), "");
      lines.push(...turn.blocks.flatMap((block) => [renderBlock(block), ""]));
    }
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

const recorded = <T>(value: T | null | undefined, show: (value: T) => string) =>
  value === undefined ? "unknown" : value === null ? "none" : show(value);

// Rejections by the check they failed (Rejection.check), so a wrong number or citation
// (binding) reads apart from a wrong ranking or trend (comparative) (#221). An accepted
// assertion passed every check that applied to it, so it has no single check.
function byCheck(rejected: ReadonlyArray<Rejection>): string {
  const counts = new Map<string, number>();
  for (const { check } of rejected) counts.set(check, (counts.get(check) ?? 0) + 1);
  return counts.size > 0 ? ` (${[...counts].sort(([a], [b]) => a.localeCompare(b)).map(([check, n]) => `${check} ${n}`).join(", ")})` : "";
}

export const formatChecks = ({ accepted, rejected }: AssertionReport) => `${accepted.length} accepted, ${rejected.length} rejected${byCheck(rejected)}`;

export const answeredByShown = (turn: Pick<AnsweredTurn, "outcome" | "answeredBy">) =>
  turn.outcome !== "completed" ? "none"
  : turn.answeredBy === undefined ? "unknown"
  : turn.answeredBy === null ? "none (no model wrote it)"
  : `\`${turn.answeredBy}\``;

function turnFacts(turn: AnsweredTurn, fallbackModel: string): string {
  const usage = turn.usage;
  const cached = usage && (usage.cache_read_tokens !== undefined || usage.cache_write_tokens !== undefined)
    ? ` (${usage.cache_read_tokens ?? 0} cache read, ${usage.cache_write_tokens ?? 0} cache write)`
    : "";
  const tokens = usage ? `; ${usage.input_tokens} input${cached} / ${usage.output_tokens} output tokens${usage.reasoning_tokens === undefined ? "" : ` (${usage.reasoning_tokens} reasoning)`}` : "";
  const calls = usage?.llm_calls === undefined ? "" : `; ${usage.llm_calls} LLM call${usage.llm_calls === 1 ? "" : "s"}`;
  const cost = usage ? priceTurn(usage, turn.answeredBy ?? fallbackModel)?.cost ?? null : null;
  const costText = cost ? `; cost ${usd(cost.cacheAdjusted)} (${usd(cost.withoutCacheReads)} with no cache reads)` : "";
  return `Outcome: ${turn.outcome}; time: ${recorded(turn.elapsedMs, seconds)}; answered by: ${answeredByShown(turn)}; checks: ${recorded(turn.assertions, formatChecks)}${tokens}${calls}${costText}`;
}

// A turn's assertion check: each accepted assertion with its evidence, each
// rejected one with the check it failed and its reason (#221).
function renderAssertions(report: AssertionReport): string[] {
  if (report.status !== "checked") return [`_Assertions (fallback): ${report.status}._`];
  return [
    `_Assertions (${report.rendered ? "rendered" : "fallback"}): ${report.accepted.length} accepted, ${report.rejected.length} rejected:_`,
    "",
    ...report.accepted.map((entry) => `- ✓ ${entry.kind} [${entry.evidence.join(", ")}]${entry.kind === "analyst_inference" && report.rendered ? "" : " (text not shown)"}: ${entry.text}`),
    ...report.rejected.map((entry) => `- ✗ [${entry.check}] ${entry.reason}${entry.text ? `: ${entry.text}` : ""}`),
  ];
}

// Assertions accepted and rejected over the answered turns, and the turns whose
// answer listed none or a broken list.
export function assertionSummary(answered: ReadonlyArray<AnsweredQuestion>): string {
  const turns = answered.flatMap((question) => question.turns).filter((turn) => turn.outcome === "completed");
  const reports = turns.flatMap((turn) => (turn.assertions ? [turn.assertions] : []));
  if (reports.length === 0) return "not reported";
  const count = (status: AssertionReport["status"]) => reports.filter((report) => report.status === status).length;
  const accepted = reports.reduce((sum, report) => sum + report.accepted.length, 0);
  const rejected = reports.reduce((sum, report) => sum + report.rejected.length, 0);
  const rendered = reports.filter((report) => report.rendered).length;
  return `${accepted} accepted, ${rejected} rejected${byCheck(reports.flatMap((report) => report.rejected))} over ${turns.length} answered turns; ${count("missing")} missing, ${count("malformed")} malformed, ${count("skipped")} with no figures; ${rendered} rendered`;
}

// Each answering model with its turn count; turns whose answer recorded none (no model
// wrote it, or a turn that didn't complete) are counted apart.
export function answeredBySummary(answered: ReadonlyArray<AnsweredQuestion>): string {
  const counts = new Map<string, number>();
  let noModel = 0;
  let unrecorded = 0;
  for (const turn of answered.flatMap((question) => question.turns)) {
    if (turn.outcome === "skipped") continue;
    if (turn.answeredBy) counts.set(turn.answeredBy, (counts.get(turn.answeredBy) ?? 0) + 1);
    else if (turn.outcome === "completed" && turn.answeredBy === null) noModel += 1;
    else unrecorded += 1;
  }
  const turns = (count: number) => `${count} turn${count === 1 ? "" : "s"}`;
  const parts = [...counts].map(([model, count]) => `\`${model}\` (${turns(count)})`);
  if (noModel > 0) parts.push(`no model (${turns(noModel)})`);
  if (unrecorded > 0) parts.push(`not recorded (${turns(unrecorded)})`);
  return parts.length > 0 ? parts.join(", ") : "no turns yet";
}

// Mean tokens per answer call across the turns that reported usage.
export function usageSummary(answered: ReadonlyArray<AnsweredQuestion>): string {
  const usages = answered.flatMap((question) => question.turns).flatMap((turn) => (turn.usage ? [turn.usage] : []));
  if (usages.length === 0) return "not reported";
  const mean = (pick: (usage: AnswerUsage) => number) => Math.round(usages.reduce((sum, usage) => sum + pick(usage), 0) / usages.length);
  const reasoning = usages.filter((usage) => usage.reasoning_tokens !== undefined);
  return `mean ${mean((usage) => usage.input_tokens)} input / ${mean((usage) => usage.output_tokens)} output per turn`
    + (reasoning.length === usages.length ? ` (${mean((usage) => usage.reasoning_tokens!)} reasoning)` : "")
    + ` over ${usages.length} turn${usages.length === 1 ? "" : "s"}`;
}

type Rates = Readonly<{ input: number; output: number; cacheRead: number; cacheWrite: number }>;

// USD per 1M tokens: input, output, cache read, and cache write at the 5-minute TTL
// (1.25x input on Anthropic; OpenAI bills a cache write as plain input). Anthropic's are
// its list prices as of 2026-11, OpenAI's its list prices for these models.
export const MODEL_PRICING_PER_M: Readonly<Record<string, Rates>> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  // ponytail: the rate for prompts up to 100K tokens; a longer one lists at $0.50/$2.50, so it would be underpriced.
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-sonnet-4-5": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  "claude-sonnet-4": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  "gpt-5": { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 1.25 },
  "gpt-5-mini": { input: 0.25, output: 2, cacheRead: 0.025, cacheWrite: 0.25 },
};

// A dated snapshot (Anthropic's -20250929, OpenAI's -2025-08-07) is priced as its model.
const baseModelId = (label: string) => label.split(" (")[0]!.split("/").at(-1)!.trim().replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/u, "");

export function modelRates(label: string | null | undefined): { id: string; rates: Rates } | null {
  if (!label) return null;
  const id = baseModelId(label);
  return Object.hasOwn(MODEL_PRICING_PER_M, id) ? { id, rates: MODEL_PRICING_PER_M[id]! } : null;
}

// Output is billed as reported (a provider's reasoning tokens are part of it).
export function turnCost(usage: ModelTokenUsage, rates: Rates | undefined): { cacheAdjusted: number; withoutCacheReads: number } | null {
  if (!rates) return null;
  const read = usage.cache_read_tokens ?? 0;
  const write = usage.cache_write_tokens ?? 0;
  const uncached = Math.max(0, usage.input_tokens - read - write);
  const rest = write * rates.cacheWrite + usage.output_tokens * rates.output;
  return {
    cacheAdjusted: (uncached * rates.input + read * rates.cacheRead + rest) / 1e6,
    withoutCacheReads: ((uncached + read) * rates.input + rest) / 1e6,
  };
}

function priceTurn(usage: AnswerUsage, fallbackModel: string | null | undefined): { cost: { cacheAdjusted: number; withoutCacheReads: number }; rates: Array<{ id: string; rates: Rates }> } | null {
  const buckets = usage.by_model ? Object.entries(usage.by_model) : [];
  if (buckets.length === 0) {
    const found = modelRates(fallbackModel);
    return found ? { cost: turnCost(usage, found.rates)!, rates: [found] } : null;
  }
  let cacheAdjusted = 0;
  let withoutCacheReads = 0;
  const rates: Array<{ id: string; rates: Rates }> = [];
  for (const [model, bucket] of buckets) {
    const found = modelRates(model);
    if (!found) return null;
    const part = turnCost(bucket, found.rates)!;
    cacheAdjusted += part.cacheAdjusted;
    withoutCacheReads += part.withoutCacheReads;
    rates.push(found);
  }
  return { cost: { cacheAdjusted, withoutCacheReads }, rates };
}

export type RunMetrics = Readonly<{
  completedTurns: number;
  // Every recorded turn, those skipped after a failure included.
  totalTurns: number;
  failedTurns: number;
  // Over completed turns with a recorded time: p50 is the exact median, p90 the nearest rank.
  latencyMs: Readonly<{ n: number; p50: number | null; p90: number | null; mean: number | null }>;
  // Over turns that reported usage. cacheHitRate: cache reads over input, on the turns that report cache reads.
  usage: Readonly<{
    n: number;
    totalInput: number;
    totalOutput: number;
    totalCacheRead: number;
    totalCacheWrite: number;
    totalLlmCalls: number;
    cacheReportedTurns: number;
    cacheHitRate: number | null;
    meanCallsPerTurn: number | null;
  }>;
  // Over the turns whose model has rates; null when none has. billableTurns: the completed
  // turns and any other that reported usage, which a full-run cost would cover.
  costUsd: Readonly<{
    totalWithoutCacheReads: number;
    meanWithoutCacheReads: number;
    totalCacheAdjusted: number;
    meanCacheAdjusted: number;
    pricedTurns: number;
    billableTurns: number;
    rateLabel: string;
  }> | null;
}>;

const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0);

export function computeRunMetrics(answered: ReadonlyArray<Pick<AnsweredQuestion, "turns">>, fallbackModel?: string): RunMetrics {
  const turns = answered.flatMap((question) => question.turns);
  const completed = turns.filter((turn) => turn.outcome === "completed");
  const times = completed.flatMap((turn) => (typeof turn.elapsedMs === "number" && Number.isFinite(turn.elapsedMs) ? [turn.elapsedMs] : [])).sort((a, b) => a - b);
  const n = times.length;
  const used = turns.flatMap((turn) => (turn.usage ? [{ usage: turn.usage, model: turn.answeredBy ?? fallbackModel }] : []));
  const total = (rows: typeof used, pick: (usage: AnswerUsage) => number | undefined) => sum(rows.map(({ usage }) => pick(usage) ?? 0));
  const cacheReported = used.filter(({ usage }) => usage.cache_read_tokens !== undefined);
  const callsReported = used.filter(({ usage }) => usage.llm_calls !== undefined);
  const cacheInput = total(cacheReported, (usage) => usage.input_tokens);
  const priced = used.flatMap(({ usage, model }) => {
    const found = priceTurn(usage, model);
    return found ? [found] : [];
  });
  const rateLabel = [...new Map(priced.flatMap(({ rates }) => rates).map(({ id, rates }) => [id, rates]))]
    .map(([id, r]) => `${id} ($${r.input}/$${r.output} input/output, $${r.cacheRead}/$${r.cacheWrite} cache read/write per 1M tokens)`)
    .join("; ");
  const costs = {
    withoutCacheReads: sum(priced.map(({ cost }) => cost.withoutCacheReads)),
    adjusted: sum(priced.map(({ cost }) => cost.cacheAdjusted)),
  };
  return {
    completedTurns: completed.length,
    totalTurns: turns.length,
    failedTurns: turns.filter((turn) => turn.outcome !== "completed" && turn.outcome !== "skipped").length,
    latencyMs: n === 0
      ? { n, p50: null, p90: null, mean: null }
      : { n, p50: n % 2 === 1 ? times[(n - 1) / 2]! : (times[n / 2 - 1]! + times[n / 2]!) / 2, p90: times[Math.ceil(0.9 * n) - 1]!, mean: sum(times) / n },
    usage: {
      n: used.length,
      totalInput: total(used, (usage) => usage.input_tokens),
      totalOutput: total(used, (usage) => usage.output_tokens),
      totalCacheRead: total(used, (usage) => usage.cache_read_tokens),
      totalCacheWrite: total(used, (usage) => usage.cache_write_tokens),
      totalLlmCalls: total(callsReported, (usage) => usage.llm_calls),
      cacheReportedTurns: cacheReported.length,
      cacheHitRate: cacheInput > 0 ? total(cacheReported, (usage) => usage.cache_read_tokens) / cacheInput : null,
      meanCallsPerTurn: callsReported.length > 0 ? total(callsReported, (usage) => usage.llm_calls) / callsReported.length : null,
    },
    costUsd: priced.length === 0 ? null : {
      totalWithoutCacheReads: costs.withoutCacheReads,
      meanWithoutCacheReads: costs.withoutCacheReads / priced.length,
      totalCacheAdjusted: costs.adjusted,
      meanCacheAdjusted: costs.adjusted / priced.length,
      pricedTurns: priced.length,
      billableTurns: turns.filter((turn) => turn.outcome === "completed" || turn.usage).length,
      rateLabel,
    },
  };
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
export const usd = (value: number) => `$${value.toFixed(4)}`;
export const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;

// A mean over the priced turns only, so a partly priced run says how many it covers.
export const costPerTurn = (cost: NonNullable<RunMetrics["costUsd"]>, mean: number) =>
  `${usd(mean)}${cost.pricedTurns < cost.billableTurns ? ` (${cost.pricedTurns}/${cost.billableTurns} priced)` : ""}`;

export function latencySummary({ latencyMs, failedTurns }: RunMetrics): string {
  const { n, p50, p90, mean } = latencyMs;
  const failed = failedTurns > 0 ? `; ${failedTurns} failed` : "";
  if (p50 === null || p90 === null || mean === null) return `not recorded${failed}`;
  return `p50 ${seconds(p50)}, p90 ${seconds(p90)}, mean ${seconds(mean)} over ${n} completed turn${n === 1 ? "" : "s"}${failed}`;
}

export function cacheCostSummary({ usage, costUsd }: RunMetrics): string {
  if (usage.n === 0) return "not reported";
  return [
    usage.cacheHitRate === null ? "cache reads not reported" : `${percent(usage.cacheHitRate)} of input read from cache (${usage.cacheReportedTurns} of ${usage.n} turns report it)`,
    usage.meanCallsPerTurn === null ? "LLM calls not reported" : `${usage.meanCallsPerTurn.toFixed(1)} LLM calls per turn`,
    costUsd === null
      ? "no turn priced (no rates for its model)"
      : `${usd(costUsd.meanCacheAdjusted)} per turn cache-adjusted, ${usd(costUsd.meanWithoutCacheReads)} with no cache reads, ${costUsd.pricedTurns} of ${costUsd.billableTurns} turns priced at ${costUsd.rateLabel}`,
  ].join("; ");
}

export function blankScores(run: string, model: string, suite: EvalSuite = getEvalSuite()): ScoresFile {
  return {
    run,
    model,
    suite: suite.id,
    scores: Object.fromEntries(suite.questions.map((q) => [
      q.id,
      {
        ...Object.fromEntries(suite.rubric.map((c) => [c.id, q.notApplicable?.includes(c.id) ? "n/a" : null])),
        notes: "",
      },
    ])) as ScoresFile["scores"],
  };
}

// --- summary ---------------------------------------------------------------------

// A hand-edited cell, checked: its score, null when unscored, or undefined when it
// doesn't apply (notApplicable names why). "n/a" belongs exactly where it doesn't apply.
export function readCell(where: string, score: unknown, notApplicable: string | null): 0 | 1 | 2 | null | undefined {
  if (notApplicable !== null) {
    if (score !== undefined && score !== null && score !== "n/a") {
      throw new Refusal(`${where} is ${JSON.stringify(score)}, but ${notApplicable}; leave it "n/a"`);
    }
    return undefined;
  }
  if (score === "n/a") throw new Refusal(`${where} is "n/a", but it applies to this question; score it 0, 1 or 2`);
  if (score === null || score === undefined) return null;
  if (score !== 0 && score !== 1 && score !== 2) throw new Refusal(`${where} is ${JSON.stringify(score)}; use 0, 1, 2 or null`);
  return score;
}

// The criteria a scores file was written with. Only a criterion marked addedLater may be
// missing from a file that predates it: in none of its cells, it reads as not scored there,
// never as unscored or 0. Any other missing cell is unscored. A file known to postdate the
// rubric, or with no cells at all, is held to the whole rubric, so it can't look complete.
export function criteriaIn(rubric: ReadonlyArray<Criterion>, cells: ReadonlyArray<object | undefined>, mayPredate = true): Set<CriterionId> {
  const present = cells.filter((cell) => cell !== undefined);
  const scored = (c: Criterion) => !c.addedLater || !mayPredate || present.length === 0 || present.some((cell) => c.id in cell);
  return new Set(rubric.filter(scored).map((c) => c.id));
}

// One table per suite, one line per run, so trends show run to run. Scores are
// hand-edited, so each file is checked against its suite's questions before anything is
// totalled, and every mistake is an error naming where it is: an unknown suite or
// question, a score other than 0, 1, 2 or null (unscored), or "n/a" anywhere but where
// the question declares it (and only there). A question missing from the file counts as
// unscored, so an incomplete run can't look complete. p50 and cost/turn come from the
// run's run.json when metricsByRun has it. ponytail: a question later removed from a
// suite makes older runs error; drop it from those files too.
export function summarize(files: ReadonlyArray<ScoresFile>, metricsByRun: ReadonlyMap<string, RunMetrics> = new Map()): string {
  const bySuite = new Map<EvalSuite, ScoresFile[]>();
  for (const file of files) {
    const suite = detectSuiteForScores(file);
    if (!suite) throw new Refusal(`${file.run}: unknown suite '${String(file.suite)}'; use ${Object.keys(EVAL_SUITES).join(" or ")}`);
    bySuite.set(suite, [...(bySuite.get(suite) ?? []), file]);
  }
  return [...bySuite].map(([suite, group]) => summarizeSuite(suite, group, metricsByRun)).join("\n\n");
}

function summarizeSuite({ id, label, rubric, questions, regressionCriterionId }: EvalSuite, files: ReadonlyArray<ScoresFile>, metricsByRun: ReadonlyMap<string, RunMetrics>): string {
  const lines = [`${id}: ${label}`, "", `run | model | total | ${rubric.map((c) => c.id).join(" | ")} | unscored | p50 | cost/turn`];
  const regressions: string[] = [];
  const notScored = new Map(rubric.map((c) => [c.id, [] as string[]]));
  const known = new Set(questions.map((q) => q.id));
  for (const file of files) {
    for (const questionId of Object.keys(file.scores)) {
      if (!known.has(questionId)) throw new Refusal(`${file.run}: unknown question '${questionId}'`);
    }
    let total = 0;
    let max = 0;
    let unscored = 0;
    const perCriterion = rubric.map(() => ({ total: 0, max: 0 }));
    const scoredOn = criteriaIn(rubric, Object.values(file.scores));
    rubric.forEach((criterion) => {
      if (!scoredOn.has(criterion.id)) notScored.get(criterion.id)!.push(file.run);
    });
    for (const question of questions) {
      const questionId = question.id;
      const scores = file.scores[questionId];
      rubric.forEach((criterion, i) => {
        if (!scoredOn.has(criterion.id)) return;
        const score = readCell(`${file.run}: ${questionId}.${criterion.id}`, scores?.[criterion.id], question.notApplicable?.includes(criterion.id) ? "this question declares it N/A" : null);
        if (score === undefined) return;
        if (score === null) {
          unscored += 1;
          return;
        }
        total += score;
        max += 2;
        perCriterion[i]!.total += score;
        perCriterion[i]!.max += 2;
        if (criterion.id === regressionCriterionId && score === 0) regressions.push(`${file.run} ${questionId}`);
      });
    }
    const p50 = metricsByRun.get(file.run)?.latencyMs.p50 ?? null;
    const cost = metricsByRun.get(file.run)?.costUsd ?? null;
    lines.push([
      file.run,
      file.model,
      `${total}/${max}`,
      ...perCriterion.map((c, i) => (scoredOn.has(rubric[i]!.id) ? `${c.total}/${c.max}` : "not scored")),
      String(unscored),
      p50 === null ? "—" : seconds(p50),
      cost === null ? "—" : costPerTurn(cost, cost.meanCacheAdjusted),
    ].join(" | "));
  }
  for (const [criterionId, runs] of notScored) {
    if (runs.length === 0) continue;
    lines.push("", `${criterionId} is not scored in ${runs.length} run${runs.length === 1 ? "" : "s"} (${runs[0]}${runs.length > 1 ? ` to ${runs.at(-1)}` : ""}), scored before it was in the rubric. Their totals leave it out, so compare totals only between runs scored on the same criteria.`);
  }
  if (regressions.length > 0) {
    lines.push("", `0 on ${regressionCriterionId} (each needs a regression test):`, ...regressions.map((r) => `  ${r}`));
  }
  return lines.join("\n");
}

// --- run -------------------------------------------------------------------------

// Scores only compare across runs whose model is known, so a run that can't record it
// stops before any (billed) turn; EVAL_MODEL names it when the settings route can't.
export function modelForRun(primaryModel: string | null | undefined, override: string | undefined, why = "no primary model is set"): string {
  const model = override?.trim() || primaryModel?.trim();
  if (!model) throw new Refusal(`can't record which model answers (${why}); set EVAL_MODEL=<channel/model> to name it`);
  return model;
}

// UTC to the second, e.g. 2026-10-02T045512; files are created exclusively, so a run can
// never overwrite another.
export const runStamp = (date: Date) => date.toISOString().slice(0, 19).replace(/[:]/gu, "");

async function run(base: string, stackDir: string, blind: boolean, suite: EvalSuite): Promise<void> {
  const provenance = runProvenance(stackDir, ROOT, suite);
  type Settings = { primaryModel?: string | null; fallbackModels?: string[] };
  const settings = await api<{ settings?: Settings }>(base, "GET", "/v1/dev/llm-settings")
    .then((read) => ({ primaryModel: read.settings?.primaryModel, fallbackModels: read.settings?.fallbackModels ?? [], why: "no primary model is set" }))
    // Unreadable settings: the fallbacks are unknown (null), not absent.
    .catch((error: unknown) => ({ primaryModel: undefined, fallbackModels: null, why: `reading /v1/dev/llm-settings failed: ${error instanceof Error ? error.message : error}` }));
  // EVAL_MODEL only names the run; the running stack still falls back as configured.
  const model = modelLabel(modelForRun(settings.primaryModel, process.env.EVAL_MODEL, settings.why), settings.fallbackModels);
  const stamp = runStamp(new Date());
  const answered: AnsweredQuestion[] = [];
  const planned = suite.questions.map((question) => question.id);
  const traceDir = traceDirFor(stackDir, process.env);
  // Both files exist from the start, created exclusively (a run never overwrites
  // another); the report is rewritten after each question, so an error late in the run
  // keeps every billed answer before it.
  const dir = blind ? BLIND_RUNS_DIR : RUNS_DIR;
  mkdirSync(dir, { recursive: true });
  const report = join(dir, `${stamp}.md`);
  const scores = join(dir, `${stamp}.scores.json`);
  const record = join(dir, `${stamp}.run.json`);
  const save = (complete: boolean, flag?: "wx") => {
    writeFileSync(report, renderReport(stamp, model, base, answered, provenance, { planned, complete, suite: suite.id }), { flag });
    writeFileSync(record, serializeRun({ run: stamp, model, suite: suite.id, blind, provenance, planned, complete, questions: answered }), { flag });
  };
  writeFileSync(scores, `${JSON.stringify(blankScores(stamp, model, suite), null, 2)}\n`, { flag: "wx" });
  save(false, "wx");
  console.log(`report: ${report}\nscore:  ${scores}\nrun:    ${record}\n`);
  for (const question of suite.questions) {
    const { thread_id: threadId } = await api<{ thread_id: string }>(base, "POST", "/v1/chat/threads", { title: `Eval: ${question.id}` });
    const turns: AnsweredQuestion["turns"] = [];
    let answersSoFar = 0;
    for (const turn of question.turns) {
      // A turn that timed out may still be running on the server and save its answer
      // during the next one, which would then be read as the next answer; don't send it.
      if (turns.some((t) => t.outcome !== "completed")) {
        turns.push({ message: turn.message, outcome: "skipped", blocks: [], elapsedMs: null, answeredBy: null, usage: null, assertions: null });
        continue;
      }
      const startedAt = Date.now();
      let usage: AnswerUsage | null = null;
      let assertions: AssertionReport | null = null;
      const raw = await runTurn(base, threadId, turn.message, 180_000, turn.subjectText, (data) => {
        usage = (data.answer_usage as AnswerUsage | undefined) ?? null;
        const report = data.assertion_report as AssertionReport | undefined;
        assertions = report ? { status: report.status, accepted: report.accepted, rejected: report.rejected, ...(report.rendered === undefined ? {} : { rendered: report.rendered }) } : null;
      });
      const elapsedMs = Date.now() - startedAt;
      const { messages } = await api<{ messages: Message[] }>(base, "GET", `/v1/chat/threads/${threadId}/messages`);
      const answers = messages.filter((m) => m.role === "assistant");
      // A failed turn may have saved no answer: show none rather than the previous one.
      const answer = answers.length > answersSoFar ? answers.at(-1)! : null;
      const outcome = turnOutcome(raw, answer !== null);
      console.log(`${outcome}  ${question.id}: ${turn.message}  (${(elapsedMs / 1000).toFixed(1)}s)`);
      turns.push({
        message: turn.message,
        outcome,
        blocks: answer?.blocks ?? [],
        elapsedMs,
        answeredBy: outcome === "completed" ? answer?.answered_by ?? null : null,
        usage,
        assertions,
      });
      answersSoFar = answers.length;
    }
    answered.push({ question, threadId, turns, traces: threadTraces(traceDir, threadId, stackDir) });
    save(answered.length === planned.length);
  }
  const metrics = computeRunMetrics(answered, model);
  console.log(`\ndone: ${answered.length} questions in ${report}\nlatency: ${latencySummary(metrics)}\ncache and cost: ${cacheCostSummary(metrics)}`);
}

// Where the evaluated stack's chat service writes turn traces: dev-shell's default
// unless overridden, relative to the stack's checkout.
export const traceDirFor = (stackDir: string, env: NodeJS.ProcessEnv) => resolve(stackDir, env.CHAT_TRACE_DIR?.trim() || ".dev/traces");

// A thread's trace files, oldest first, relative to root; none when tracing is off.
export function threadTraces(dir: string, threadId: string, root: string): string[] {
  const threadDir = join(dir, threadId);
  if (!existsSync(threadDir)) return [];
  return readdirSync(threadDir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => join(threadDir, name))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)
    .map((path) => relative(root, path));
}

// The run's configured models, for the scores file; the report shows which of them
// actually answered each turn (#183). null means the settings couldn't be read, so
// whether there are fallbacks is unknown.
export function modelLabel(model: string, fallbackModels: ReadonlyArray<string> | null): string {
  if (fallbackModels === null) return `${model} (fallbacks: unknown)`;
  return fallbackModels.length > 0 ? `${model} (fallbacks: ${fallbackModels.join(", ")})` : model;
}

// Every run's scores, oldest first; none yet (no runs folder on a fresh checkout) is [].
export function readRuns(dir: string): ScoresFile[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".scores.json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")) as ScoresFile);
}

export function readRunMetrics(dir: string, files: ReadonlyArray<ScoresFile>): Map<string, RunMetrics> {
  return new Map(files.flatMap((file) => {
    const path = join(dir, `${file.run}.run.json`);
    if (!existsSync(path)) return [];
    const record = readRunRecord(path);
    return [[file.run, computeRunMetrics(record.questions, record.model)] as const];
  }));
}

function summary(): void {
  const files = readRuns(RUNS_DIR);
  console.log(files.length > 0 ? summarize(files, readRunMetrics(RUNS_DIR, files)) : `no scored runs in ${RUNS_DIR}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await runCli(async () => {
    const { positionals: [command, base], values } = parseArgs({
      allowPositionals: true,
      options: { "stack-dir": { type: "string" }, blind: { type: "boolean", default: false }, suite: { type: "string" } },
    });
    // The checkout the evaluated stack runs from, which may not be the runner's (#222).
    const stackDir = resolve(values["stack-dir"] ?? process.env.EVAL_STACK_DIR ?? ROOT);
    if (command === "run") await run(base ?? process.env.EVAL_BASE_URL ?? "http://127.0.0.1:5173", stackDir, values.blind, parseSuite(values.suite));
    else if (command === "summary") summary();
    else {
      console.error(`usage: research-quality-eval.ts run [base URL] [--stack-dir <checkout>] [--blind] [--suite ${Object.keys(EVAL_SUITES).join("|")}] | summary`);
      process.exitCode = 2;
    }
  });
}
