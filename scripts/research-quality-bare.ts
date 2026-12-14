// The research-quality eval's bare and web arms (#781): the same questions to the same
// model with no chat pipeline. The bare arm gets the frozen golden dataset written into the
// request, so a blinded pair against an app run measures what the pipeline adds. The web
// arm gets Anthropic's web search tool and no data, so a pair measures whether a user gets
// the same answer from Claude directly.
//
//   node --experimental-strip-types scripts/research-quality-bare.ts run [--web [--max-uses N]] [--model anthropic/<model>] [--suite investor-v1|legacy-v0]
//   node --experimental-strip-types scripts/research-quality-pairs.ts pair <app.run.json> <bare.run.json>
//   node --experimental-strip-types scripts/research-quality-figures.ts check <run.json>... [--companyfacts <dir>]
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { FROZEN_AS_OF } from "../services/chat/src/ytd-hydration.ts";
import {
  AMD_Q2_2025_RELEASE,
  GOLDEN_AS_OF,
  GOLDEN_COMPANIES,
  GOLDEN_ISSUER_FACTS,
  goldenDailyBars,
  type GoldenIssuerFact,
} from "../services/chat/test/golden/dataset.ts";
import {
  BLIND_RUNS_DIR,
  ROOT,
  Refusal,
  blankScores,
  cacheCostSummary,
  computeRunMetrics,
  latencySummary,
  parseSuite,
  renderReport,
  runCli,
  runProvenance,
  runStamp,
  serializeRun,
  type AnsweredQuestion,
  type AnsweredTurn,
  type RunRecord,
} from "./research-quality-eval.ts";
import { DEFAULT_EVAL_SUITE, EVAL_SUITES, getEvalSuite, type EvalQuestion, type EvalSuite, type EvalSuiteId } from "./research-quality-questions.ts";

// --- data brief -------------------------------------------------------------------

const day = (instant: string) => instant.slice(0, 10);
const millions = (usd: number) => (usd / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });
const fiscalLabel = (fact: Pick<GoldenIssuerFact, "fiscal_year" | "fiscal_period">) =>
  fact.fiscal_period === "FY" ? `FY${fact.fiscal_year}` : `${fact.fiscal_period} FY${fact.fiscal_year}`;
const row = (cells: ReadonlyArray<string | number>) => `| ${cells.join(" | ")} |`;
const table = (header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string | number>>) =>
  [row(header), `|${header.map(() => "---").join("|")}|`, ...rows.map(row)];

const STATEMENT_COLUMNS = { revenue: "Revenue", gross_profit: "Gross profit", operating_income: "Operating income", net_income: "Net income" } as const;

// Every value seedGoldenDataset loads, as the document the bare arm reads, built from the
// dataset module's own exports so it can't drift from the seed. Ids and the provider
// rows the seed also writes carry nothing an analyst reads, so they're left out.
export function dataBrief(): string {
  const lines = [
    `# Company data on file as of ${day(GOLDEN_AS_OF)}`,
    "",
    `Statement figures are as reported (consolidated, unadjusted), in USD millions, each filed by ${day(GOLDEN_AS_OF)}.`,
    "Prices are in USD; daily bars are split-adjusted end-of-day bars and exclude dividends.",
  ];
  for (const company of GOLDEN_COMPANIES) {
    const facts = GOLDEN_ISSUER_FACTS.filter((fact) => fact.issuer_id === company.issuer_id);
    const statement = (kind: GoldenIssuerFact["period_kind"]) => {
      const periods = [...new Map(facts.filter((fact) => fact.period_kind === kind).map((fact) => [fact.key.split(".").slice(0, 3).join("."), fact])).values()];
      return table(
        ["Fiscal period", "Period start", "Period end", ...Object.values(STATEMENT_COLUMNS)],
        periods.map((period) => [
          fiscalLabel(period),
          period.period_start,
          period.period_end,
          ...Object.keys(STATEMENT_COLUMNS).map((metric) => millions(facts.find((fact) => fact.fiscal_year === period.fiscal_year && fact.fiscal_period === period.fiscal_period && fact.metric_key === metric)!.value_usd)),
        ]),
      );
    };
    lines.push(
      "",
      `## ${company.ticker}: ${company.legal_name}`,
      "",
      `CIK ${company.cik}. Sector: ${company.sector}. Industry: ${company.industry}. Listed on XNAS as ${company.ticker}, trading in USD.`,
      "",
      "### Quarterly income statement (USD millions)",
      "",
      ...statement("fiscal_q"),
      "",
      "### Annual income statement (USD millions)",
      "",
      ...statement("fiscal_y"),
    );
    if (company.segments) {
      const { fiscal_year, fiscal_period, revenue } = company.segments;
      const quarter = company.quarters.find((q) => q.fiscal_year === fiscal_year && q.fiscal_period === fiscal_period)!;
      lines.push(
        "",
        `### Revenue by business segment, ${fiscalLabel({ fiscal_year, fiscal_period })} (${quarter.period_start} to ${quarter.period_end}), USD millions`,
        "",
        ...table(["Segment", "Revenue"], revenue.map(([name, value]) => [name, millions(value * 1e6)])),
      );
    }
    lines.push(
      "",
      `### Quote as of ${day(GOLDEN_AS_OF)} (end of day, USD)`,
      "",
      `Last price ${company.quote.price.toFixed(2)}; previous close ${company.quote.prev_close.toFixed(2)}.`,
      "",
      "### Daily bars (split-adjusted, end of day, USD; volume in shares)",
      "",
      ...table(
        ["Session", "Open", "High", "Low", "Close", "Volume"],
        goldenDailyBars(company).map((bar) => [day(bar.ts), bar.open.toFixed(2), bar.high.toFixed(2), bar.low.toFixed(2), bar.close.toFixed(2), bar.volume.toLocaleString("en-US")]),
      ),
    );
  }
  const release = AMD_Q2_2025_RELEASE;
  const amd = GOLDEN_COMPANIES.find((company) => company.ticker === "AMD")!;
  const quarter = amd.quarters.find((q) => q.period_end === release.period.end)!;
  lines.push(
    "",
    "## Filed explanations",
    "",
    `AMD, on its ${fiscalLabel(quarter)} (quarter ended ${release.period.end}), in "${release.title}", published ${day(release.published_at)} (${release.url}):`,
    "",
    `> ${release.text}`,
  );
  return `${lines.join("\n")}\n`;
}

const ON_FILE = `Use only the company data below. It is everything on file as of ${day(FROZEN_AS_OF)}. When the data does not cover something the question asks, say so plainly. Do not add facts or figures from outside the data.`;
// The web arm's in its place: it has no data, so it searches.
const ON_WEB = "Search the web for the figures you need, and name the source of each. When you cannot find something the question asks, say so plainly. Do not state a figure you did not find.";

// Each arm's instructions per suite: legacy-v0's as decided for #781, investor-v1's (and
// adversarial-v1's, scored on its rubric) the app analyst's framing
// (services/chat/src/cached-analyst.ts INSTRUCTIONS) less its dossier tags and tools. The web
// arm's say "find" where the bare arm's say "on file". None names an eval, test, score or
// comparison, so the model answers as it would for anyone.
const INVESTOR = {
  intro: (web: boolean) => [
    "You are a buy-side equity analyst answering an individual investor deciding what to do with a stock, in chat.",
    "Lead with a clear verdict and the trade-off behind it. When the question weighs two companies, say what has to be true to choose one over the other: \"Choose A over B if you believe X; choose B if you believe Y.\" State your conviction and why.",
    `Ground valuation in what the price implies against the company's own base rates, naming any input you would need that ${web ? "you cannot find" : "is not on file"}. Weigh earnings and capital quality from what ${web ? "you find" : "is on file"}, and name each signal that ${web ? "you cannot find" : "is not"}. Give the bull case, the bear case, and the concrete metric, margin or filing event that would break each.`,
    `When companies' fiscal years or quarters end months apart, say so wherever you set their periods side by side. Keep the figures from ${web ? "your sources" : "the data"} apart from your own judgment, and label assumptions as yours.`,
    web ? ON_WEB : ON_FILE,
  ].join(" "),
  reader: "investor",
};
const INSTRUCTIONS: Readonly<Record<EvalSuiteId, { intro: (web: boolean) => string; reader: string }>> = {
  "investor-v1": INVESTOR,
  "adversarial-v1": INVESTOR,
  "legacy-v0": {
    intro: (web) => `You are an equity research analyst at a long-only fund, answering a portfolio manager in chat. ${web ? ON_WEB : ON_FILE}`,
    reader: "portfolio manager",
  },
};

// brief is the data brief, or for the web arm, which has none, the day it asks on, as a
// user's Claude knows it.
export function systemPrompt(question: EvalQuestion, brief: string | { today: string } = dataBrief(), suite: EvalSuiteId = DEFAULT_EVAL_SUITE): string {
  const subject = question.turns.find((turn) => turn.subjectText)?.subjectText;
  const { intro, reader } = INSTRUCTIONS[suite];
  const web = typeof brief !== "string";
  return [
    intro(web),
    ...(subject ? [`The ${reader} opened this conversation from the ${subject} page.`] : []),
    web ? `Today is ${brief.today}.` : brief,
  ].join("\n\n");
}

// --- Messages API -------------------------------------------------------------------

// Raw HTTP rather than the SDK, since scripts/ has no dependency tree and CI installs none for it.
export const MESSAGES_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_VERSION = "2026-10-21";

export type ContentBlock = Record<string, unknown> & { type: string };
// input_tokens includes the cache reads and writes, as chat counts them (services/llm pi-adapter).
// web_search_requests is the searches the API billed, when the request had the tool.
export type Usage = { input_tokens: number; output_tokens: number; cache_read_tokens?: number; cache_write_tokens?: number; web_search_requests?: number };
export type MessagesResult =
  | { ok: true; model: string; content: ContentBlock[]; text: string; stopReason: string | null; usage: Usage }
  | { ok: false; outcome: "provider_error" | "timeout"; error: string; status?: number };
type Attempt = MessagesResult | (Extract<MessagesResult, { ok: false }> & { transient: boolean; retryAfterMs?: number });
export type CallOptions = { apiKey: string; fetch?: typeof fetch; timeoutMs?: number; retryDelayMs?: number };
export type CallMessages = (body: Record<string, unknown>) => Promise<MessagesResult>;

// Stream errors a retry may clear, like a 429 or 5xx status before the stream starts.
const TRANSIENT_STREAM_ERRORS = new Set(["overloaded_error", "api_error", "rate_limit_error"]);

// One streamed request (streaming keeps a long answer under fetch's header timeout),
// retried once on 429, 5xx, an overloaded or server error mid-stream, a dropped
// connection before or during the stream, or a stream that ends before message_stop;
// anything else, or a second failure, is the turn's provider error.
export async function callMessages(body: Record<string, unknown>, options: CallOptions): Promise<MessagesResult> {
  const first = await attempt(body, options);
  if (first.ok || !("transient" in first) || !first.transient) return strip(first);
  await new Promise((done) => setTimeout(done, first.retryAfterMs ?? options.retryDelayMs ?? 10_000));
  return strip(await attempt(body, options));
}

function strip(result: Attempt): MessagesResult {
  if (result.ok) return result;
  const { outcome, error, status } = result;
  return { ok: false, outcome, error, ...(status === undefined ? {} : { status }) };
}

async function attempt(body: Record<string, unknown>, { apiKey, fetch: send = fetch, timeoutMs = 600_000 }: CallOptions): Promise<Attempt> {
  try {
    const response = await send(MESSAGES_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION },
      body: JSON.stringify({ ...body, stream: true }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const retryAfter = Number(response.headers.get("retry-after"));
      // A body that breaks mid-read still leaves the status, which decides the retry.
      const detail = await response.text().then((text) => text.slice(0, 500), (error: Error) => `(body unreadable: ${String(error.cause ?? error)})`);
      return {
        ok: false,
        outcome: "provider_error",
        status: response.status,
        error: `HTTP ${response.status}: ${detail}`,
        transient: response.status === 429 || response.status >= 500,
        ...(retryAfter > 0 ? { retryAfterMs: Math.min(retryAfter, 60) * 1000 } : {}),
      };
    }
    return await readStream(response);
  } catch (error) {
    if ((error as Error).name === "TimeoutError") return { ok: false, outcome: "timeout", error: `no answer within ${timeoutMs / 1000}s`, transient: false };
    // fetch's own network failure; any other error is a bug and keeps its stack.
    if (error instanceof TypeError && error.message === "fetch failed") return { ok: false, outcome: "provider_error", error: String(error.cause ?? error), transient: true };
    throw error;
  }
}

// The answer as a reader sees it: the text blocks in order. A cited passage splits one
// paragraph into several text blocks, which join as they are; a search between two text
// blocks ends a paragraph.
export function answerText(content: ReadonlyArray<ContentBlock>): string {
  let text = "";
  content.forEach((block, i) => {
    if (block.type === "text") text += `${text !== "" && content[i - 1]!.type !== "text" ? "\n\n" : ""}${block.text as string}`;
  });
  return text.trim();
}

// The server-sent events of one message: its blocks (thinking kept with its signature, a
// server tool's input and a text block's citations whole, so a follow-up can send the turn
// back unchanged), stop reason and token counts.
async function readStream(response: Response): Promise<Attempt> {
  const content: ContentBlock[] = [];
  // A server tool's input streams as JSON text, read when its block stops.
  const inputs = new Map<number, string>();
  let model = "";
  let stopReason: string | null = null;
  let usage: Record<string, any> = {};
  let buffer = "";
  let stopped = false;
  const handle = (event: Record<string, any>): Attempt | undefined => {
    if (event.type === "message_stop") {
      stopped = true;
    } else if (event.type === "message_start") {
      model = event.message.model;
      usage = { ...event.message.usage };
    } else if (event.type === "content_block_start") {
      content[event.index] = { ...event.content_block };
    } else if (event.type === "content_block_delta") {
      const block = content[event.index]!;
      const { type, ...delta } = event.delta as Record<string, unknown>;
      if (type === "input_json_delta") inputs.set(event.index, `${inputs.get(event.index) ?? ""}${delta.partial_json as string}`);
      else if (type === "citations_delta") block.citations = [...((block.citations as unknown[] | null | undefined) ?? []), delta.citation];
      // text_delta, thinking_delta and signature_delta each extend the block's field of that name.
      else for (const [key, value] of Object.entries(delta)) if (typeof value === "string") block[key] = `${(block[key] as string | undefined) ?? ""}${value}`;
    } else if (event.type === "content_block_stop") {
      const input = inputs.get(event.index);
      if (input !== undefined) content[event.index]!.input = JSON.parse(input === "" ? "{}" : input);
    } else if (event.type === "message_delta") {
      stopReason = event.delta.stop_reason ?? stopReason;
      usage = { ...usage, ...event.usage };
    } else if (event.type === "error") {
      return { ok: false, outcome: "provider_error", error: `${event.error.type}: ${event.error.message}`, transient: TRANSIENT_STREAM_ERRORS.has(event.error.type) };
    }
    return undefined;
  };
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      let next: ReadableStreamReadResult<string>;
      // Only the read is caught: a transport failure mid-stream is the provider's, like a
      // dropped connection before it, while a parse or programming error keeps its stack.
      try {
        next = await reader.read();
      } catch (error) {
        if ((error as Error).name === "TimeoutError") return { ok: false, outcome: "timeout", error: "the answer stream timed out", transient: false };
        return { ok: false, outcome: "provider_error", error: `the answer stream broke: ${String((error as Error).cause ?? error)}`, transient: true };
      }
      if (next.done) break;
      buffer += next.value;
      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const data = buffer.slice(0, end).split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("");
        buffer = buffer.slice(end + 2);
        const failed = data === "" ? undefined : handle(JSON.parse(data));
        if (failed) return failed;
      }
    }
  } finally {
    // An early return or a throw leaves the connection open, so close it. Its own failure
    // only means the stream already broke, which the result above reports.
    void reader.cancel().catch(() => undefined);
  }
  if (!stopped) return { ok: false, outcome: "provider_error", error: "the answer stream ended before message_stop", transient: true };
  const searches: unknown = usage.server_tool_use?.web_search_requests;
  return {
    ok: true,
    model,
    content,
    text: answerText(content),
    stopReason,
    usage: {
      input_tokens: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
      output_tokens: usage.output_tokens ?? 0,
      ...(typeof usage.cache_read_input_tokens === "number" ? { cache_read_tokens: usage.cache_read_input_tokens } : {}),
      ...(typeof usage.cache_creation_input_tokens === "number" ? { cache_write_tokens: usage.cache_creation_input_tokens } : {}),
      ...(typeof searches === "number" ? { web_search_requests: searches } : {}),
    },
  };
}

// --- run --------------------------------------------------------------------------

export const DEFAULT_BARE_MODEL = "anthropic/claude-sonnet-5-5";
export const BARE_MAX_TOKENS = 8192;
// output_config.effort. Unset, the API thinks at its default effort; the app's answer
// model asks for "low" (services/chat/src/llm-runtime.ts), so --effort low matches it.
export const EFFORTS = ["low", "medium", "high", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

// Anthropic's server-side web search, which the web arm's requests carry.
export const WEB_SEARCH_TOOL = { type: "web_search_20250305", name: "web_search" } as const;
export const DEFAULT_MAX_USES = 5;
// A turn the API pauses mid-search (stop reason pause_turn) is sent back as it stands to go
// on, at most this many times; a turn still paused then is recorded as missing_answer
// with stop reason pause_turn so a truncated stub isn't scored or resent. max_uses bounds
// each request, so a turn searches at most (CONTINUATIONS + 1) × max_uses times.
export const CONTINUATIONS = 3;

// A web turn also records the searches the API billed and the pages its answer cites.
export type BareTurn = AnsweredTurn & { stopReason: string | null; thinkingBlocks: number; webSearches?: number; citedUrls?: string[] };
// What was sent, so a later reader knows the arm. The pairing packet shows only
// questions and answer blocks, never these fields.
export type BareRequest = {
  endpoint: string;
  anthropic_version: string;
  model: string;
  max_tokens: number;
  effort: Effort | null;
  stream: true;
  // Left to the API's defaults.
  not_sent: string[];
  // null for the web arm, which gets no data.
  data_brief_sha256: string | null;
  tools?: Array<typeof WEB_SEARCH_TOOL & { max_uses: number }>;
  pause_turn?: string;
  retry: string;
};
export type BareRunRecord = Omit<RunRecord, "questions"> & { arm: "bare" | "web"; request: BareRequest; questions: Array<Omit<AnsweredQuestion, "turns"> & { turns: BareTurn[] }> };

// channel/model as chat records answered_by, so the pair tool compares one model in both arms.
export function bareModel(flag = DEFAULT_BARE_MODEL): { channel: "anthropic"; model: string } {
  const slash = flag.indexOf("/");
  const model = flag.slice(slash + 1);
  if (flag.slice(0, slash) !== "anthropic" || model === "") throw new Refusal(`--model ${flag} isn't anthropic/<model>; the bare arm calls the Anthropic Messages API`);
  return { channel: "anthropic", model };
}

// web: the web arm, with the search tool's max_uses per request.
export type BareRunOptions = { model?: string; effort?: Effort; web?: { maxUses: number }; suite?: EvalSuite; call: CallMessages; dir?: string; now?: Date; log?: (line: string) => void };

const totalUsage = (usages: ReadonlyArray<Usage>): Usage => {
  const total: Record<string, number> = {};
  for (const usage of usages) for (const [key, value] of Object.entries(usage)) total[key] = (total[key] ?? 0) + value;
  return total as Usage;
};
// The pages a web answer's text cites, each once, in order.
const citedUrls = (content: ReadonlyArray<ContentBlock>) => [...new Set(content.flatMap((block) =>
  block.type === "text" ? ((block.citations as Array<{ url?: unknown }> | null | undefined) ?? []).flatMap(({ url }) => (typeof url === "string" ? [url] : [])) : []))];

// US market calendar date (YYYY-MM-DD in America/New_York) so runs after 8 pm ET don't advance a day early.
const tradingDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(date);

// One conversation per question, its turns sent in order. Files are created exclusively
// and rewritten after each question, as the app runner's are, so an error late in the run
// keeps every answer before it. A turn after one that failed isn't sent.
export async function runBare({ model: flag, effort, web, suite = getEvalSuite(), call, dir = BLIND_RUNS_DIR, now = new Date(), log = console.log }: BareRunOptions): Promise<{ record: BareRunRecord; file: string }> {
  const { channel, model } = bareModel(flag);
  const provenance = runProvenance(ROOT, ROOT, suite);
  const brief = web ? { today: tradingDay(now) } : dataBrief();
  const tools = web && [{ ...WEB_SEARCH_TOOL, max_uses: web.maxUses }];
  const stamp = runStamp(now);
  const record: BareRunRecord = {
    run: stamp,
    model: `${channel}/${model}`,
    suite: suite.id,
    blind: true,
    arm: web ? "web" : "bare",
    request: {
      endpoint: MESSAGES_URL,
      anthropic_version: ANTHROPIC_VERSION,
      model,
      max_tokens: BARE_MAX_TOKENS,
      effort: effort ?? null,
      stream: true,
      not_sent: ["thinking", ...(effort ? [] : ["output_config"]), "temperature", "top_p", "top_k", ...(tools ? [] : ["tools"]), "tool_choice", "metadata"],
      data_brief_sha256: typeof brief === "string" ? createHash("sha256").update(brief).digest("hex") : null,
      ...(tools ? { tools, pause_turn: `sent back to continue, up to ${CONTINUATIONS} times` } : {}),
      retry: "once on 429, 5xx, overloaded or a dropped connection",
    },
    provenance,
    planned: suite.questions.map((question) => question.id),
    complete: false,
    questions: [],
  };
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${stamp}.run.json`);
  writeFileSync(join(dir, `${stamp}.scores.json`), `${JSON.stringify(blankScores(stamp, record.model, suite), null, 2)}\n`, { flag: "wx" });
  const save = (flag?: "wx") => {
    writeFileSync(join(dir, `${stamp}.md`), renderReport(stamp, record.model, "", record.questions, provenance, record), { flag });
    writeFileSync(file, serializeRun(record), { flag });
  };
  save("wx");
  log(`report: ${join(dir, `${stamp}.md`)}\nrun:    ${file}\n`);
  for (const question of suite.questions) {
    const system = systemPrompt(question, brief, suite.id);
    const messages: Array<{ role: "user" | "assistant"; content: string | ContentBlock[] }> = [];
    const turns: BareTurn[] = [];
    for (const turn of question.turns) {
      if (turns.some((t) => t.outcome !== "completed")) {
        turns.push({ message: turn.message, outcome: "skipped", blocks: [], elapsedMs: null, answeredBy: null, usage: null, stopReason: null, thinkingBlocks: 0 });
        continue;
      }
      messages.push({ role: "user", content: turn.message });
      const send = (sent: typeof messages) => call({ model, max_tokens: BARE_MAX_TOKENS, ...(effort ? { output_config: { effort } } : {}), system, messages: sent, ...(tools ? { tools } : {}) });
      const startedAt = Date.now();
      let result = await send([...messages]);
      // A paused turn's blocks so far, sent back as the assistant's to go on from.
      const paused: ContentBlock[] = [];
      const usages: Usage[] = [];
      while (result.ok && result.stopReason === "pause_turn" && usages.length < CONTINUATIONS) {
        paused.push(...result.content);
        usages.push(result.usage);
        result = await send([...messages, { role: "assistant", content: [...paused] }]);
      }
      const elapsedMs = Date.now() - startedAt;
      if (!result.ok) {
        // A refused key, model or request fails every turn after it too; stop billing.
        if (result.status !== undefined && result.status >= 400 && result.status < 500 && result.status !== 429) {
          save();
          throw new Refusal(`the Messages API refused the request (${result.error}); ${record.questions.length} questions kept in ${file}`);
        }
        const prior = usages.length > 0 ? totalUsage(usages) : null;
        const priorUsage = prior ? (({ web_search_requests: _searches, ...rest }) => ({ ...rest, llm_calls: usages.length }))(prior) : null;
        log(`${result.outcome}  ${question.id}: ${turn.message}  (${(elapsedMs / 1000).toFixed(1)}s): ${result.error}`);
        turns.push({
          message: turn.message,
          outcome: result.outcome,
          blocks: [],
          elapsedMs,
          answeredBy: null,
          usage: priorUsage,
          stopReason: null,
          thinkingBlocks: 0,
          ...(web && prior ? { webSearches: prior.web_search_requests ?? 0 } : {}),
        });
        continue;
      }
      const content = [...paused, ...result.content];
      const text = answerText(content);
      const { web_search_requests: searches = 0, ...usage } = totalUsage([...usages, result.usage]);
      // A refusal is the model declining, as chat counts it (services/llm pi-adapter).
      // A turn still paused after the last continuation is incomplete, not a finished answer.
      const outcome = result.stopReason === "refusal" ? "provider_error" : result.stopReason === "pause_turn" || text === "" ? "missing_answer" : "completed";
      messages.push({ role: "assistant", content });
      log(`${outcome}  ${question.id}: ${turn.message}  (${(elapsedMs / 1000).toFixed(1)}s, ${usage.input_tokens} in / ${usage.output_tokens} out${web ? `, ${searches} searches` : ""}, ${result.stopReason})`);
      turns.push({
        message: turn.message,
        outcome,
        blocks: text === "" ? [] : [{ kind: "rich_text", segments: [{ type: "text", text }] }],
        elapsedMs,
        answeredBy: outcome === "completed" ? `${channel}/${result.model}` : null,
        usage: { ...usage, llm_calls: usages.length + 1 },
        stopReason: result.stopReason,
        thinkingBlocks: content.filter((block) => block.type === "thinking" || block.type === "redacted_thinking").length,
        ...(web ? { webSearches: searches, citedUrls: citedUrls(content) } : {}),
      });
    }
    record.questions.push({ question, threadId: "", turns });
    record.complete = record.questions.length === record.planned.length;
    save();
  }
  return { record, file };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await runCli(async () => {
    const { positionals: [command], values } = parseArgs({ allowPositionals: true, options: { model: { type: "string" }, effort: { type: "string" }, suite: { type: "string" }, web: { type: "boolean" }, "max-uses": { type: "string" } } });
    if (command !== "run") {
      console.error(`usage: research-quality-bare.ts run [--web [--max-uses N]] [--model anthropic/<model>] [--effort ${EFFORTS.join("|")}] [--suite ${Object.keys(EVAL_SUITES).join("|")}]`);
      process.exitCode = 2;
      return;
    }
    const effort = values.effort as Effort | undefined;
    if (effort !== undefined && !EFFORTS.includes(effort)) throw new Refusal(`--effort ${effort} isn't one of ${EFFORTS.join(", ")}`);
    const maxUses = Number(values["max-uses"] ?? DEFAULT_MAX_USES);
    if (!Number.isInteger(maxUses) || maxUses < 1) throw new Refusal(`--max-uses ${values["max-uses"]} isn't a whole number of searches above 0`);
    if (values["max-uses"] !== undefined && !values.web) throw new Refusal("--max-uses is the web arm's; add --web");
    const suite = parseSuite(values.suite);
    const apiKey = process.env.LLM_ANTHROPIC_API_KEY?.trim();
    if (!apiKey) throw new Refusal(`set LLM_ANTHROPIC_API_KEY (the app's anthropic channel key) to run the ${values.web ? "web" : "bare"} arm`);
    const startedAt = Date.now();
    const { record, file } = await runBare({ model: values.model, effort, ...(values.web ? { web: { maxUses } } : {}), suite, call: (body) => callMessages(body, { apiKey }) });
    const metrics = computeRunMetrics(record.questions, record.model);
    console.log(`\ndone: ${record.questions.length} questions, ${metrics.completedTurns} of ${metrics.totalTurns} turns completed in ${((Date.now() - startedAt) / 1000).toFixed(1)}s; ${metrics.usage.totalInput} input / ${metrics.usage.totalOutput} output tokens\nlatency: ${latencySummary(metrics)}\ncache and cost: ${cacheCostSummary(metrics)}\n${file}`);
  });
}
