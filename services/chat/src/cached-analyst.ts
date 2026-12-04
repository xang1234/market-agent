// The analyst agent as one prompt-cached conversation (Option B). Before any
// model call, the turn resolves its companies and reads their Company Dossier
// (dossier-loaders.ts). Then one to five steps of the same request run: one
// system prompt (instructions, then the dossier) and one tool list, never
// changed between steps, so the provider caches tools, system and dossier after
// the first call. The model answers in Markdown citing dossier tags, and the
// citation resolver seals each tag as a chip the Evidence Inspector opens. No
// tool makes a model call; each reads the database or computes.

import { randomUUID } from "node:crypto";

import { loadLatestFilingClaims } from "../../evidence/src/local-runtime-evidence.ts";
import { loadNonGaapHistory } from "../../evidence/src/non-gaap-history.ts";
import { createSqlPeerSetResolver } from "../../fundamentals/src/peer-set-resolver.ts";
import { LlmProviderError, LlmRouterError, type ControlledRouter, type LlmMessage, type LlmTool, type LlmToolCall } from "../../llm/src/router.ts";
import { runToolLoop, type ToolLoopPolicy, type ToolLoopResult } from "../../llm/src/tool-loop.ts";
import { isPricePeriod, PERIOD_WORDS, PRICE_PERIODS, type PricePeriod } from "../../market/src/ytd-window.ts";
import { isDatabaseError } from "../../shared/src/database-error.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import type { JsonObject, JsonValue } from "../../shared/src/json.ts";
import { TurnDeadline, withTurnDeadline } from "./analyst-agent.ts";
import { CLAIM_PREDICATES } from "./analyst-tools.ts";
import { ANALYST_AGENT_BUNDLE_ID } from "./bundle-routing.ts";
import { isUuid } from "./chat-ids.ts";
import { buildDossierRichTextBlock, chartSeriesRefs } from "./citation-resolver.ts";
import {
  labelList,
  MAX_TURN_SUBJECTS,
  type ChatAnalystAgent,
  type ChatAnalystToolRuntimeResult,
  type ChatAnalystToolRuntimeToolCall,
  type ChatTurnEmit,
  type ChatTurnRunContext,
  type DroppedClaims,
} from "./coordinator.ts";
import { extendTurnDossier, numericOf, renderDossierMarkdown, type ClaimRow, type CompanyDossier, type TurnDossier } from "./dossier.ts";
import {
  loadCompanyReads,
  loadIssuerEvents,
  loadIssuerGuidance,
  loadIssuerHolders,
  loadIssuerInsiders,
  loadIssuerProfile,
  loadIssuerSegments,
  loadTurnDossier,
  searchIssuerDocuments,
  type IssuerRead,
} from "./dossier-loaders.ts";
import { leftOutNotes, requestedSubjects, type ChatFinancialRuntimeDeps } from "./financial-runtime.ts";
import { loadPricePerformance, perfDisclosureBlocks, priceFigures, requestedListingsOf } from "./perf-block.ts";
import type { ChatResolvedSubjectPreResolution } from "./subjects.ts";
import { computeValuation, VALUATION_TOOL, type ValuationRequest } from "./valuation-tool.ts";

export type CachedAnalystDeps = Readonly<{
  // The dossier's and the tools' reads: a pg Pool reads a turn's sections in parallel (dossier-loaders.ts).
  db: () => QueryExecutor;
  financial: Pick<ChatFinancialRuntimeDeps, "pool" | "resolveMention" | "priorSubjects" | "researchScope" | "hydrate">;
  router: () => Promise<ControlledRouter | null>;
  asOf: () => string;
  // The frozen data modes' prices, charted whatever their age (perf-block.ts).
  frozenPrices?: boolean;
  conversation?: (threadId: string) => Promise<ReadonlyArray<{ role: string; text: string }>>;
  logToolCalls?: (threadId: string, calls: ReadonlyArray<ChatAnalystToolRuntimeToolCall>) => Promise<void>;
  deadlines?: Readonly<{ readMs: number; turnMs: number }>;
}>;

const MAX_STEPS = 5;
const LOCAL_READS = 24;
const DEADLINES = { readMs: 90_000, turnMs: 90_000 };
// The turn's companies plus the ones the model adds, so a peer read stays bounded.
const MAX_DOSSIER_COMPANIES = 8;
const PEERS_SHOWN = 5;
const DOSSIER_TOOL = "load_company_dossier";

type Block = Record<string, unknown>;
type Named = Readonly<{ issuer_id: string; label: string; listing_id?: string }>;
// A tool's answer to the model, and the status its logged call keeps.
type ToolAnswer = Readonly<{ status: string; content: string }>;
const ERROR_STATUSES = new Set(["invalid_arguments", "not_found", "read_failed", "limit"]);

function raceSignal<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  if (signal.aborted) {
    void work.catch(() => {});
    return Promise.reject(signal.reason ?? new TurnDeadline());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new TurnDeadline());
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function checkSignal(signal: AbortSignal): void {
  if (signal.aborted) throw signal.reason ?? new TurnDeadline();
}

export function cachedAnalystRunner(deps: CachedAnalystDeps): ChatAnalystAgent {
  // A reading started before the agent spent the turn's time from when it started.
  return (context) => withTurnDeadline({ deadlines: deps.deadlines ?? DEADLINES }, (signal) => analystTurn(deps, context, signal), context.readingStartedAt?.());
}

async function analystTurn(deps: CachedAnalystDeps, context: ChatTurnRunContext, signal: AbortSignal): ReturnType<ChatAnalystAgent> {
  try {
    return await runAnalystTurn(deps, context, signal);
  } catch (reason) {
    if (reason instanceof TurnDeadline) {
      console.warn("[chat] the analyst's turn deadline expired; handing off", reason);
      return "model_failed";
    }
    throw reason;
  }
}

async function runAnalystTurn(deps: CachedAnalystDeps, context: ChatTurnRunContext, signal: AbortSignal): ReturnType<ChatAnalystAgent> {
  if (!context.userId || !isUuid(context.threadId)) return null;
  checkSignal(signal);
  const question = context.userIntent ?? "";
  const companies = await raceSignal(signal, turnCompanies(deps, context, question));
  if (companies === "pick_company") return "pick_company";
  if (companies.named.length === 0) return null;
  checkSignal(signal);
  const router = await raceSignal(signal, deps.router());
  if (!router) return null;
  context.emit("turn.started", { bundle_id: ANALYST_AGENT_BUNDLE_ID });

  const turnId = context.turnId ?? context.runId;
  const listings = requestedListingsOf(companies.resolved);
  const listingIds: Record<string, string> = {};
  for (const [issuerId, entry] of listings) listingIds[issuerId] = entry.listing_id;
  const loading = deps.financial.hydrate
    ? await raceSignal(signal, deps.financial.hydrate(companies.named.map((company) => ({ ...company, listing_id: listings.get(company.issuer_id)?.listing_id })), { emit: context.emit, turnId }))
      .catch((reason: unknown) => {
        if (reason instanceof TurnDeadline || signal.aborted) throw reason;
        console.warn("[chat] fetching a company's filings failed; the analyst answers from what is on file", reason);
        return new Set<string>();
      })
    : new Set<string>();
  const notes = leftOutNotes({ notFound: companies.notFound, loadingFilings: companies.named.filter((company) => loading.has(company.issuer_id)).map((company) => company.label) });

  checkSignal(signal);
  const db = deps.db();
  const snapshotId = randomUUID();
  const asOf = deps.asOf();
  const read = { as_of: asOf, user_id: context.userId, snapshot_id: snapshotId, ...(deps.frozenPrices ? { frozen_prices: true } : {}) };
  const { step, logged } = stepper(context.emit);
  const issuerIds = companies.named.map((company) => company.issuer_id);
  const [initial, earlier] = await raceSignal(signal, Promise.all([
    step(DOSSIER_TOOL, `Reading the company dossier for ${labelList(companies.named.map((company) => company.label))}`, { issuer_ids: issuerIds }, async () => {
      const dossier = await raceSignal(signal, loadTurnDossier(db, { issuer_ids: issuerIds, listing_ids: listingIds, ...read }));
      return { value: dossier, status: "ok", result: { status: "ok", companies: dossier.companies.map((company) => company.company), entry_count: dossier.entries.size } };
    }),
    deps.conversation?.(context.threadId) ?? Promise.resolve([]),
  ]));

  checkSignal(signal);
  const turn = turnTools(deps, db, { dossier: initial, read, notes }, signal);
  let loop: ToolLoopResult;
  try {
    loop = await runToolLoop({
      router,
      policy: localReads(LOCAL_READS),
      maxSteps: MAX_STEPS,
      execute: (call) => step(call.name, stepLabel(call, turn.live()), call.arguments, async () => {
        checkSignal(signal);
        const answer = await raceSignal(signal, turn.run(call));
        return { value: { content: answer.content, ...(ERROR_STATUSES.has(answer.status) ? { isError: true } : {}) }, status: answer.status, result: { status: answer.status } };
      }),
      request: {
        messages: [
          { role: "system", content: systemPrompt(initial, notes) },
          ...history(earlier, question),
          { role: "user", content: question },
        ],
        tools: TOOLS,
        reasoning: "low",
        maxTokens: 4096,
        cacheRetention: "short",
      },
    });
  } catch (reason) {
    if (!(reason instanceof LlmRouterError || reason instanceof LlmProviderError || reason instanceof TurnDeadline)) throw reason;
    console.warn("[chat] the analyst's model failed; the turn is handed on", reason);
    return "model_failed";
  }

  checkSignal(signal);
  const dossier = turn.live();
  const toolCalls = logged();
  // A loop stopped at its step cap last asked for tools, so its text is no answer.
  const written = loop.stop === "step_cap" ? "" : loop.steps.at(-1)?.reply.text.trim() ?? "";
  const markdown = [written || UNFINISHED, ...(loop.stop === "truncated" && written ? [CUT_OFF] : []), ...notes.map((note) => `_${note}_`)].join("\n\n");
  const charts = shippedCharts(dossier, turn.charts(), markdown, question);
  const readCalls = toolCalls.filter((entry) => entry.status === "ok").map((entry) => entry.tool_call_id);
  const blocksOf = (dropped?: DroppedClaims) => [
    buildDossierRichTextBlock({ snapshot_id: snapshotId, as_of: asOf, markdown, dossier, ...(dropped ? { dropped } : {}), includeSeriesRefs: chartSeriesRefs(charts), tool_call_ids: readCalls }).block,
    ...charts,
    ...perfDisclosureBlocks(...charts),
  ];
  if (deps.logToolCalls) await raceSignal(signal, deps.logToolCalls(context.threadId, toolCalls));

  checkSignal(signal);
  const named = new Map(companies.named.map((company) => [company.issuer_id, company.label]));
  // The turn's own reading, if one ran already; none is started for the scope.
  const reading = context.readingStartedAt?.() !== undefined && context.reading ? context.reading() : Promise.resolve(null);
  const scope = deps.financial.researchScope
    ? await raceSignal(signal, deps.financial.researchScope({ ...context, subjectPreResolutions: companies.resolved, subjectPreResolution: companies.resolved[0] }, reading))
      .catch((reason: unknown) => {
        if (reason instanceof TurnDeadline || signal.aborted) throw reason;
        console.warn("[chat] research scope unavailable; saving the analyst's answer without it", reason);
        return undefined;
      })
    : undefined;
  checkSignal(signal);
  const last = loop.steps.at(-1)?.reply.deployment;
  return {
    snapshot_id: snapshotId,
    verification: { ok: true },
    tool_calls: toolCalls,
    blocks: blocksOf(),
    without: (dropped) => ({ blocks: blocksOf(dropped) }),
    ...(last ? { answered_by: `${last.channel}/${last.model}` } : {}),
    answer_usage: answerUsage(loop),
    // A peer the model read is carried as an auto-selected one, with no label (research-scope.ts).
    ...(scope ? { research_scope: { ...scope, companies: dossier.companies.map((company) => (named.has(company.issuer_id) ? { issuer_id: company.issuer_id, label: named.get(company.issuer_id)! } : { issuer_id: company.issuer_id })) } } : {}),
  };
}

type TurnCompanies = Readonly<{ named: ReadonlyArray<Named>; resolved: ReadonlyArray<ChatResolvedSubjectPreResolution>; notFound: ReadonlyArray<string> }>;

// The companies a turn names, each by its issuer: the coordinator's when it resolved them, else resolved here, with no model call on a first turn that names them all.
async function turnCompanies(deps: CachedAnalystDeps, context: ChatTurnRunContext, question: string): Promise<TurnCompanies | "pick_company"> {
  const preset = context.subjectPreResolutions ?? [];
  if (preset.length > 0) {
    const named = await Promise.all(preset.map(async (subject) => {
      const issuer = await issuerOf(deps.db(), subject.subject_ref);
      return issuer === null ? [] : [{ issuer_id: issuer, label: subject.handoff?.display_labels?.ticker ?? subject.display_label }];
    }));
    return { named: distinctIssuers(named.flat()), resolved: preset, notFound: context.unresolvedMentions ?? [] };
  }
  const companies = await requestedSubjects(deps.financial, context, question);
  if (companies.clarify || companies.subjects.some((subject) => subject.resolution.status === "ambiguous")) return "pick_company";
  return {
    named: companies.subjects.flatMap((subject) => {
      if (subject.resolution.status !== "resolved") return [];
      const issuer = subject.resolution.subject_ref.id.toLowerCase();
      return [{ issuer_id: issuer, label: companies.labels.get(issuer) ?? subject.mention }];
    }),
    resolved: companies.resolved,
    notFound: [...companies.subjects.flatMap((subject) => (subject.resolution.status === "not_found" ? [subject.mention] : [])), ...companies.notFound],
  };
}

async function issuerOf(db: QueryExecutor, ref: Readonly<{ kind: string; id: string }>): Promise<string | null> {
  if (ref.kind === "issuer") return ref.id.toLowerCase();
  if (ref.kind !== "listing") return null;
  const { rows } = await db.query<{ issuer_id: string }>(
    `select i.issuer_id::text as issuer_id from listings l join instruments i on i.instrument_id = l.instrument_id where l.listing_id = $1::uuid`,
    [ref.id],
  );
  return rows[0]?.issuer_id.toLowerCase() ?? null;
}

const distinctIssuers = (named: ReadonlyArray<Named>) => named.filter((company, index) => named.findIndex((other) => other.issuer_id === company.issuer_id) === index);

// ponytail: one count for every tool, as each is a bounded read or a computation; a budget per tool if one grows costly.
function localReads(limit: number): ToolLoopPolicy<{ ok: true }> {
  let left = limit;
  const policy: ToolLoopPolicy<{ ok: true }> = {
    ok: true,
    checkToolCall: () => (left-- > 0 ? { ok: true } : { ok: false, reason: "budget_exceeded", note: `The turn has made its ${limit} reads; answer from what you hold.` }),
    recordAcceptedToolCall: () => policy,
  };
  return policy;
}

// A step the reader watches: started, then completed with its status, and logged as a tool call.
// Logged in the order the steps started, never the order they finished in.
function stepper(emit: ChatTurnEmit) {
  const slots: Array<ChatAnalystToolRuntimeToolCall | null> = [];
  const step = async <T>(tool: string, label: string, args: JsonValue, run: () => Promise<{ value: T; status: string; result: JsonObject }>): Promise<T> => {
    const shown = { tool_call_id: randomUUID(), tool_name: tool, label };
    const slot = slots.push(null) - 1;
    emit("tool.started", shown);
    let done: Awaited<ReturnType<typeof run>>;
    try {
      done = await run();
    } catch (reason) {
      emit("tool.completed", { ...shown, status: "error" });
      throw reason;
    }
    const status = ERROR_STATUSES.has(done.status) ? "error" : "ok";
    emit("tool.completed", { ...shown, status });
    slots[slot] = { tool_call_id: shown.tool_call_id, tool_name: tool, status, bundle_id: ANALYST_AGENT_BUNDLE_ID, arguments: args, result: done.result };
    return done.value;
  };
  return { step, logged: () => slots.flatMap((entry) => (entry === null ? [] : [entry])) };
}

// The conversation before this question, as user and assistant turns; the question itself is sent last.
function history(conversation: ReadonlyArray<{ role: string; text: string }>, question: string): LlmMessage[] {
  const turns = conversation.filter((message) => message.role === "user" || message.role === "assistant");
  const prior = turns.at(-1)?.role === "user" && turns.at(-1)!.text.trim() === question.trim() ? turns.slice(0, -1) : turns;
  return prior.map((message) => ({ role: message.role as "user" | "assistant", content: message.text }));
}

// ---------------------------------------------------------------------------
// The prompt

const INSTRUCTIONS = [
  "You are a buy-side equity analyst writing for an individual investor deciding what to do with a stock. Answer in Markdown.",
  "",
  "How to answer:",
  "- Lead with a clear **Verdict / Trade-off** in the first lines. On a comparison, say what has to be true to choose one company over the other: \"Choose A over B if you believe X; choose B if you believe Y.\" State your conviction and why.",
  "- **What the price implies**: ground valuation in the reverse DCF, the FCF growth today's price requires, set against the base rate of five-year FCF growth at that revenue scale, and in EV/FCF, EV/EBIT and P/E. Call compute_valuation whenever the question asks for custom exit multiples, a hurdle rate, scenario sensitivities, or a Call on one or more stocks.",
  "- **Business & earnings quality**, whenever on file: FCF conversion, SBC as a share of FCF, GAAP versus non-GAAP add-backs, segment concentration, the guidance beat/miss record, net cash or debt, Form 4 insider buys and sells, 13F holders, and 8-K events.",
  "- **Bull case, bear case, and falsifiers**: name the concrete metric, margin or filing event that would break each thesis.",
  "- When companies' fiscal years or quarters end months apart, say so wherever you compare their periods.",
  "",
  "Fact integrity:",
  "- Never invent a figure, date or claim. Every number comes from the dossier or a tool result.",
  "- Put the dossier tag right after every figure you cite: `$62.1B [F1]`, `74.4% [D4]`, `+5.8% [P1]`. Write the figure as the dossier shows it, rounded no further than one decimal place.",
  "- Quote a stored claim by its tag alone, `[C1]`, at a clean sentence boundary (\"Management said: [C1]\"), never mid-clause where the quoted sentence would break the grammar.",
  "- Use only tags the dossier or a tool result gave you. When something is not on file, say so plainly in one sentence instead of estimating it.",
  "- Keep cited facts apart from your judgment: label assumptions and inferences as yours.",
  "",
  "Tools: the dossier below already holds each named company's financials, valuation, segments, price performance, guidance record, non-GAAP history, insider trades, 13F holders, 8-K events, 10-K claims and consensus. When it holds what the question needs, answer at once without calling a tool. Otherwise call tools, several in one step when you can: get_company_dossier adds a company (a peer, a competitor) with its own tags; get_peer_set lists industry peers; get_price_performance charts week, month or year-to-date returns; search_filings finds filings and quotable 10-K claims; compute_valuation reruns the reverse DCF and value-per-share grid. You have at most four rounds of tool calls before you must answer.",
].join("\n");

function systemPrompt(dossier: TurnDossier, notes: ReadonlyArray<string>): string {
  return [INSTRUCTIONS, ...(notes.length > 0 ? ["", `Note for this turn: ${notes.join(" ")}`] : []), "", renderDossierMarkdown(dossier)].join("\n");
}

const UNFINISHED = "The answer could not be finished within the turn's steps. Ask again, more narrowly, in a moment.";
const CUT_OFF = "_The answer was cut off at its length limit._";

// ---------------------------------------------------------------------------
// The tools: one list, the same on every call, so the cached prefix never changes.

const company = { type: "string", description: "The company's ticker or name, as the dossier lists it (e.g. NVDA)." };
const companyOnly = { type: "object", properties: { company }, required: ["company"], additionalProperties: false };
const numbers = (description: string) => ({ type: "array", items: { type: "number" }, maxItems: 8, description });

export const TOOLS: ReadonlyArray<LlmTool> = [
  {
    name: VALUATION_TOOL,
    description: "Reruns the reverse DCF and a value-per-share grid on a company's dossier inputs: the FCF growth the price requires at each exit multiple, its base rate, and value per share with margin of safety over growth rates and exit multiples. Defaults: 10% required return, exits 10x-25x, growth 0%-20%.",
    parameters: {
      type: "object",
      properties: {
        tickers_or_issuers: { type: "array", items: { type: "string" }, minItems: 1, maxItems: MAX_DOSSIER_COMPANIES, description: "Companies in the dossier, by ticker." },
        exit_multiples: numbers("Year-5 exit multiples of FCF, e.g. [15, 20]."),
        required_return: { type: "number", description: "Annual hurdle rate as a fraction: 0.1 is 10%." },
        share_change: { type: "number", description: "Annual change in diluted share count as a fraction (compounded over five years): -0.02 is a 2%/yr net buyback, 0.02 is 2%/yr net dilution." },
        growth_rates: numbers("Annual FCF growth rates as fractions for the grid, e.g. [0, 0.1, 0.2]."),
      },
      required: ["tickers_or_issuers"],
      additionalProperties: false,
    },
  },
  { name: "get_company_dossier", description: "Adds a company (a peer, competitor or other named company) to the dossier and returns its section, with new tags to cite.", parameters: companyOnly },
  {
    name: "get_peer_set",
    description: "Lists a dossier company's industry peers, largest first. Add one with get_company_dossier to compare it.",
    parameters: { type: "object", properties: { company, limit: { type: "integer", minimum: 1, maximum: PEERS_SHOWN } }, required: ["company"], additionalProperties: false },
  },
  { name: "get_segments", description: "A company's business-segment revenue facts known at the cutoff.", parameters: companyOnly },
  { name: "get_guidance_record", description: "A company's guidance against what it then reported, and its hit rate per metric.", parameters: companyOnly },
  { name: "get_non_gaap_history", description: "A company's GAAP to non-GAAP reconciliations over its last 8 quarters: EPS and margin spreads, SBC share, recurring add-backs.", parameters: companyOnly },
  { name: "get_insider_trades", description: "Officers' and directors' open-market buys and sells of $100k or more in the 365 days to the cutoff (Form 4).", parameters: companyOnly },
  { name: "get_institutional_holders", description: "The largest 13F positions of the latest period filed by the cutoff.", parameters: companyOnly },
  { name: "get_material_events", description: "Material events 8-Ks reported in the 365 days to the cutoff, as quotable claims with tags.", parameters: companyOnly },
  {
    name: "search_filings",
    description: "A company's filings and releases published by the cutoff, newest first, optionally by title words, and its latest 10-K's business, competition, customer and risk claims, each with a tag to quote.",
    parameters: {
      type: "object",
      properties: { company, query: { type: "string", description: "Words in the filing's title, e.g. 10-K or 8-K." }, limit: { type: "integer", minimum: 1, maximum: 20 } },
      required: ["company"],
      additionalProperties: false,
    },
  },
  {
    name: "get_price_performance",
    description: "Charts the price return over the week, month or year to date of one or more dossier companies on one comparable basis, and returns each line's return and last close with a [P] tag to cite.",
    parameters: {
      type: "object",
      properties: { companies: { type: "array", items: { type: "string" }, minItems: 1, maxItems: MAX_TURN_SUBJECTS }, period: { type: "string", enum: [...PRICE_PERIODS] } },
      required: ["companies", "period"],
      additionalProperties: false,
    },
  },
];

type TurnState = Readonly<{ dossier: TurnDossier; read: Readonly<{ as_of: string; user_id: string; snapshot_id: string; frozen_prices?: boolean }>; notes: ReadonlyArray<string> }>;

const json = (status: string, body: JsonObject = {}): ToolAnswer => ({ status, content: JSON.stringify({ status, ...body }) });
const invalid = (reason: string) => json("invalid_arguments", { reason });

// A dossier company by ticker, label, legal name or issuer id.
function companyIn(dossier: TurnDossier, name: unknown): CompanyDossier | undefined {
  if (typeof name !== "string") return undefined;
  const wanted = name.trim().toLowerCase();
  return dossier.companies.find((entry) => {
    const profile = entry.profile.status === "ok" ? entry.profile.data : null;
    return [entry.company, entry.issuer_id, profile?.ticker, profile?.legal_name].some((known) => known?.toLowerCase() === wanted);
  });
}

const labelOf = (entry: CompanyDossier) => (entry.profile.status === "ok" ? entry.profile.data.ticker : null) ?? entry.company;

// The turn's tools over its live dossier. Each addition is merged in one synchronous step after its
// reads, onto the dossier as it is then, so calls running side by side never number an id twice.
function turnTools(deps: CachedAnalystDeps, db: QueryExecutor, state: TurnState, signal: AbortSignal) {
  let live = state.dossier;
  const charts: Block[] = [];
  const adding = new Map<string, Promise<ToolAnswer>>();
  const issuerRead = (issuer_id: string): IssuerRead => ({ issuer_id, as_of: state.read.as_of, user_id: state.read.user_id });
  const section = (dossier: TurnDossier, entry: CompanyDossier) => renderDossierMarkdown({ ...dossier, companies: [entry] });

  // A company the dossier holds, else one the resolver finds by ticker or name.
  const findIssuer = async (name: unknown): Promise<Named | null> => {
    const held = companyIn(live, name);
    if (held) return { issuer_id: held.issuer_id, label: labelOf(held) };
    if (typeof name !== "string" || name.trim() === "") return null;
    const resolution = await deps.financial.resolveMention(name.trim());
    if (resolution.status !== "resolved") return null;
    const issuer = await issuerOf(db, resolution.subject_ref);
    if (issuer === null) return null;
    const listingId = resolution.subject_ref.kind === "listing"
      ? resolution.subject_ref.id.toLowerCase()
      : resolution.handoff?.subject_ref?.kind === "listing"
        ? resolution.handoff.subject_ref.id.toLowerCase()
        : undefined;
    return { issuer_id: issuer, label: resolution.handoff?.display_labels?.ticker ?? resolution.display_label, ...(listingId ? { listing_id: listingId } : {}) };
  };
  const forCompany = (run: (company: Named, args: JsonObject) => Promise<ToolAnswer>) => async (args: JsonObject): Promise<ToolAnswer> => {
    const found = await findIssuer(args.company);
    return found === null ? json("not_found", { reason: `no company on file matches ${JSON.stringify(args.company ?? "")}` }) : run(found, args);
  };
  const rows = (company: Named, list: ReadonlyArray<unknown>, key: string): ToolAnswer =>
    list.length === 0 ? json("not_on_file", { company: company.label }) : json("ok", { company: company.label, [key]: list as JsonValue });
  // Claims a read returns become dossier entries, so the model can quote them by tag.
  const quotable = (company: Named, claims: ReadonlyArray<ClaimRow>, category: (predicate: string) => string) => {
    const extended = extendTurnDossier(live, { claims: claims.map((row) => ({ row, company, category: category(row.predicate) })) });
    live = extended.dossier;
    return claims.map((row, index) => ({ tag: extended.claims[index]!, period: row.period, text: row.text }));
  };

  const addCompany = async (found: Named): Promise<ToolAnswer> => {
    const reads = await loadCompanyReads(db, {
      issuer_ids: [found.issuer_id],
      ...(found.listing_id ? { listing_ids: { [found.issuer_id]: found.listing_id } } : {}),
      ...state.read,
    });
    checkSignal(signal);
    const held = companyIn(live, found.issuer_id);
    if (held) return { status: "ok", content: section(live, held) };
    if (live.companies.length >= MAX_DOSSIER_COMPANIES) return json("limit", { reason: `the dossier holds its ${MAX_DOSSIER_COMPANIES} companies` });
    live = extendTurnDossier(live, { companies: reads }).dossier;
    return { status: "ok", content: section(live, live.companies.at(-1)!) };
  };

  const handlers: Readonly<Record<string, (args: JsonObject) => Promise<ToolAnswer>>> = {
    [VALUATION_TOOL]: async (args) => {
      const result = computeValuation(live, args as unknown as ValuationRequest);
      return json(result.status, result as unknown as JsonObject);
    },
    get_company_dossier: forCompany(async (found) => {
      const held = companyIn(live, found.issuer_id);
      if (held) return { status: "ok", content: section(live, held) };
      if (live.companies.length >= MAX_DOSSIER_COMPANIES) return json("limit", { reason: `the dossier holds its ${MAX_DOSSIER_COMPANIES} companies` });
      let pending = adding.get(found.issuer_id);
      if (!pending) {
        pending = addCompany(found).finally(() => {
          adding.delete(found.issuer_id);
        });
        adding.set(found.issuer_id, pending);
      }
      return pending;
    }),
    get_peer_set: forCompany(async (found, args) => {
      const limit = typeof args.limit === "number" && Number.isInteger(args.limit) ? Math.min(Math.max(args.limit, 1), PEERS_SHOWN) : PEERS_SHOWN;
      const peers = await createSqlPeerSetResolver(db).resolvePeers(found.issuer_id, { limit });
      const profiles = await Promise.all(peers.map(async (peer) => ({ peer, profile: await loadIssuerProfile(db, issuerRead(peer.id)) })));
      return rows(found, profiles.map(({ peer, profile }) => ({
        company: profile.status === "ok" ? profile.data.ticker ?? profile.data.legal_name : peer.id,
        name: profile.status === "ok" ? profile.data.legal_name : null,
        in_dossier: companyIn(live, peer.id) !== undefined,
      })), "peers");
    }),
    get_segments: forCompany(async (found) => rows(found, (await loadIssuerSegments(db, issuerRead(found.issuer_id))).map((row) => ({ segment: row.segment_name, period_end: row.period_end, period_kind: row.period_kind, revenue: row.value })), "segments")),
    get_guidance_record: forCompany(async (found) => {
      const guidance = await loadIssuerGuidance(db, issuerRead(found.issuer_id));
      return guidance.status === "ok"
        ? json("ok", { company: found.label, rows: guidance.data.record.rows as unknown as JsonValue, hit_rates: guidance.data.record.hit_rates as unknown as JsonValue })
        : json(guidance.status, { company: found.label });
    }),
    get_non_gaap_history: forCompany(async (found) => {
      const history = await loadNonGaapHistory(db, issuerRead(found.issuer_id));
      return history.quarters.length === 0 ? json("not_on_file", { company: found.label }) : json("ok", { company: found.label, ...(history as unknown as JsonObject) });
    }),
    get_insider_trades: forCompany(async (found) => rows(found, await loadIssuerInsiders(db, issuerRead(found.issuer_id)), "trades")),
    get_institutional_holders: forCompany(async (found) => rows(found, await loadIssuerHolders(db, issuerRead(found.issuer_id)), "holders")),
    get_material_events: forCompany(async (found) => rows(found, quotable(found, await loadIssuerEvents(db, issuerRead(found.issuer_id)), () => "event"), "events")),
    search_filings: forCompany(async (found, args) => {
      const [documents, tenK] = await Promise.all([
        searchIssuerDocuments(db, { ...issuerRead(found.issuer_id), ...(typeof args.query === "string" ? { query: args.query } : {}), ...(typeof args.limit === "number" ? { limit: args.limit } : {}) }),
        loadLatestFilingClaims(db, { issuer_ids: [found.issuer_id], role: "subject", predicates: CLAIM_PREDICATES, as_of: state.read.as_of, user_id: state.read.user_id, limit: 12 }),
      ]);
      const docSources = new Map(tenK.reads.map((item) => [item.filing.document_id, item.filing.source_id]));
      const claims = quotable(found, tenK.claims.map((claim) => ({
        claim_id: claim.claim_id, source_id: claim.source_id,
        ...(docSources.has(claim.document_id) ? { document_source_id: docSources.get(claim.document_id)! } : {}),
        document_id: claim.document_id, predicate: claim.predicate, text: claim.text_canonical,
        published_at: claim.published_at, period: `10-K filed ${claim.published_at?.slice(0, 10) ?? "undated"}`,
      })), (predicate) => predicate);
      return documents.length + claims.length === 0
        ? json("not_on_file", { company: found.label })
        : json("ok", { company: found.label, documents: documents.map(({ title, kind, published_at, accession, url }) => ({ title, kind, published_at, accession, url })), claims });
    }),
    get_price_performance: async (args) => {
      if (!isPricePeriod(args.period)) return invalid(`period is one of ${PRICE_PERIODS.join(", ")}`);
      const period: PricePeriod = args.period;
      const asked = Array.isArray(args.companies) ? args.companies.map((name) => companyIn(live, name)) : [];
      if (asked.length === 0 || asked.length > MAX_TURN_SUBJECTS || asked.some((entry) => entry === undefined)) {
        return invalid(`companies names one to ${MAX_TURN_SUBJECTS} dossier companies; add another with get_company_dossier first`);
      }
      const seenListings = new Set<string>();
      const rawListings = (asked as CompanyDossier[]).flatMap((entry) => (entry.profile.status === "ok" && entry.profile.data.listing_id ? [{ id: entry.profile.data.listing_id, label: labelOf(entry), issuer_id: entry.issuer_id }] : []));
      if (rawListings.length < asked.length) return json("not_on_file", { reason: "a company asked for has no listing on file" });
      const listings = rawListings.filter((listing) => {
        if (seenListings.has(listing.id)) return false;
        seenListings.add(listing.id);
        return true;
      });
      const chart = await loadPricePerformance(db, {
        listings, snapshotId: state.read.snapshot_id, asOf: state.read.as_of, userId: state.read.user_id, period,
        scope: `tool:${period}:${listings.map((listing) => listing.issuer_id).join(",")}:`,
        ...(deps.frozenPrices ? { frozenPrices: true } : {}),
      });
      if (chart.kind !== "perf_comparison") {
        const segments = Array.isArray(chart.segments) ? chart.segments as Array<{ text?: unknown }> : [];
        return json("not_on_file", { reason: segments.map((segment) => (typeof segment.text === "string" ? segment.text : "")).join("") || "no chart could be drawn" });
      }
      const specs = Array.isArray(chart.provenance_series_specs) ? chart.provenance_series_specs as Array<Record<string, unknown>> : [];
      const figures = priceFigures(chart, period).filter((figure) => figure.series_ref !== undefined);
      const issuerOfLine = new Map(listings.map((listing) => [listing.label, listing.issuer_id]));
      const extended = extendTurnDossier(live, {
        series: figures.map((figure) => {
          const percent = figure.metric === "Price return";
          return {
            kind: "series" as const, series_ref: figure.series_ref!, source_ids: figure.source_ids, series_spec: specs.find((spec) => spec.series_ref === figure.series_ref) ?? {},
            company: figure.company ?? "", issuer_id: issuerOfLine.get(figure.company ?? "") ?? "", label: percent ? `${PERIOD_WORDS[period].gap} price return` : "Last close",
            period: figure.period ?? PERIOD_WORDS[period].phrase, value_text: figure.value, numeric_value: numericOf(figure, percent), unit: percent ? "percent" as const : "per_share" as const,
            ...(percent ? {} : { end_close_text: figure.value }),
          };
        }),
      });
      live = extended.dossier;
      charts.push(chart);
      return json("ok", { period, figures: figures.map((figure, index) => ({ company: figure.company ?? "", metric: figure.metric, period: figure.period ?? "", value: figure.value, tag: extended.series[index]! })) });
    },
  };

  return {
    live: () => live,
    charts: (): ReadonlyArray<Block> => charts,
    run: async (call: LlmToolCall): Promise<ToolAnswer> => {
      const handler = Object.hasOwn(handlers, call.name) ? handlers[call.name] : undefined;
      if (!handler) return invalid(`no tool named ${call.name}`);
      try {
        return await handler(call.arguments);
      } catch (reason) {
        // A failed read is the model's to hear about, never "none on file"; a bug still throws.
        if (!isDatabaseError(reason)) throw reason;
        console.warn(`[chat] the analyst's ${call.name} read failed`, reason);
        return json("read_failed", { reason: "the read failed just now, so nothing is known of it" });
      }
    },
  };
}

// Labels stream to the reader before anything is checked, so they show only the tool and the dossier's own company labels.
const TOOL_WORDS: Readonly<Record<string, (who: string) => string>> = {
  [VALUATION_TOOL]: (who) => `Running the valuation for ${who}`,
  get_company_dossier: () => "Reading another company's dossier",
  get_peer_set: (who) => `Finding ${who}'s industry peers`,
  get_segments: (who) => `Reading ${who}'s segments`,
  get_guidance_record: (who) => `Reading ${who}'s guidance record`,
  get_non_gaap_history: (who) => `Reading ${who}'s non-GAAP reconciliations`,
  get_insider_trades: (who) => `Reading ${who}'s insider trades`,
  get_institutional_holders: (who) => `Reading ${who}'s 13F holders`,
  get_material_events: (who) => `Reading ${who}'s 8-K events`,
  search_filings: (who) => `Searching ${who}'s filings`,
  get_price_performance: (who) => `Charting ${who}'s price returns`,
};

function stepLabel(call: LlmToolCall, dossier: TurnDossier): string {
  const names = [call.arguments.company, ...(Array.isArray(call.arguments.companies) ? call.arguments.companies : []), ...(Array.isArray(call.arguments.tickers_or_issuers) ? call.arguments.tickers_or_issuers : [])];
  const who = labelList([...new Set(names.flatMap((name) => {
    const entry = companyIn(dossier, name);
    return entry ? [labelOf(entry)] : [];
  }))]) || "a company";
  return Object.hasOwn(TOOL_WORDS, call.name) ? TOOL_WORDS[call.name]!(who) : "Reading the stored sources";
}

// ---------------------------------------------------------------------------
// After the loop

const TAG = /\[\s*([FDCP]\d+(?:\s*,\s*[FDCP]\d+)*)\s*\]/gu;
// ponytail: a keyword read of the question, only to choose whether the dossier's own year-to-date chart is shown; a tool's chart always is.
const ASKS_PRICE = /\b(price|prices|stock performance|performance|performed|returns?|ytd|year[- ]to[- ]date|chart|compar(?:e|ed|es|ing|ison))\b/iu;

/**
 * The charts the answer ships: each one a tool drew, and the dossier's own
 * year-to-date chart only when the answer cites one of its series or the
 * question asks about price or a comparison. One chart per set of series.
 */
export function shippedCharts(dossier: TurnDossier, drawn: ReadonlyArray<Block>, markdown: string, question: string): Block[] {
  const cited = new Set([...markdown.matchAll(TAG)].flatMap((match) => match[1]!.split(",").map((id) => id.trim())));
  const citedSeries = new Set([...cited].flatMap((id) => {
    const entry = dossier.entries.get(id);
    return entry?.kind === "series" ? [entry.series_ref] : [];
  }));
  const asked = ASKS_PRICE.test(question);
  const own = dossier.chart_blocks.filter((block) => block.kind === "perf_comparison" && ((asked && drawn.length === 0) || [...chartSeriesRefs([block])].some((ref) => citedSeries.has(ref))));
  const seen = new Set<string>();
  return [...drawn, ...own].filter((block) => {
    const key = [...chartSeriesRefs([block])].sort().join(",");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function answerUsage(loop: ToolLoopResult): NonNullable<ChatAnalystToolRuntimeResult["answer_usage"]> {
  const usages = loop.steps.flatMap((entry) => (entry.reply.usage ? [entry.reply.usage] : []));
  const sum = (key: "inputTokens" | "outputTokens" | "reasoningTokens" | "cacheReadTokens" | "cacheWriteTokens") => usages.reduce((total, usage) => total + (usage[key] ?? 0), 0);
  const reported = (key: "cacheReadTokens" | "cacheWriteTokens") => usages.some((usage) => usage[key] !== undefined);
  const reasoning = sum("reasoningTokens");
  return {
    input_tokens: sum("inputTokens"),
    output_tokens: sum("outputTokens"),
    ...(reasoning ? { reasoning_tokens: reasoning } : {}),
    ...(reported("cacheReadTokens") ? { cache_read_tokens: sum("cacheReadTokens") } : {}),
    ...(reported("cacheWriteTokens") ? { cache_write_tokens: sum("cacheWriteTokens") } : {}),
    llm_calls: loop.steps.length,
  };
}
