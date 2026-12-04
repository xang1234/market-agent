import { createHash, randomUUID } from "node:crypto";

import type { FinancialRuntimeAuthority, FinancialSubjectRef } from "../../financial-core/src/index.ts";
import { CLARIFICATION_FIGURES, planningModelFromRouter, type Clarification, type PlanningModel, type RequestedSubject } from "../../financial-engine/src/planner.ts";
import { createDefaultPiLlmChatClient, createLlmRouterFromEnv, LlmClientError, LlmProviderError, LlmRouterError, withLlmAbortSignal, type LlmChatClient, type LlmPurpose, type LlmSettingsLoaderEnv } from "../../llm/src/index.ts";
import { createReplayLlmChatClient } from "../../llm/src/replay-client.ts";
import type { ControlledRouter, LlmToolCall } from "../../llm/src/router.ts";
import { runToolLoop, type ToolLoopOutput, type ToolLoopResult } from "../../llm/src/tool-loop.ts";
import type { JsonObject, JsonValue } from "../../shared/src/json.ts";
import { isRecord } from "../../shared/src/http.ts";
import type { FinancialAnswerBlock } from "../../snapshot/src/financial-verifier.ts";
import { createTurnToolPolicy, loadToolRegistry, type ToolRegistry } from "../../tools/src/index.ts";
import { isPricePeriod, PERIOD_WORDS, PRICE_PERIODS, type PricePeriod } from "../../market/src/ytd-window.ts";
import { CLAIM_PREDICATES, factBinding, isAnalystToolName, isUnavailableRead, type AnalystToolName, type AnalystToolResult } from "./analyst-tools.ts";
import { answerPath, answerTurn, writeTurnTrace, type AnsweredTurn, type AnswerTraceInput, type TurnTrace } from "./answer-trace.ts";
import { isUuid, noteBlock } from "./chat-ids.ts";
import { COMMENTARY_UNAVAILABLE } from "./engine-commentary.ts";
import { ANALYST_AGENT_BUNDLE_ID } from "./bundle-routing.ts";
import { labelList, MAX_TURN_SUBJECTS, type ChatAnalystAgent, type ChatAnalystToolRuntimeResult, type ChatAnalystToolRuntimeToolCall, type ChatTurnEmit, type ChatTurnRunContext } from "./coordinator.ts";
import { checkedProse, proseSegments, quotedClaims, type CheckedProseModels, type ProseStep } from "./checked-prose.ts";
import type { LocalRuntimeClaimEvidence, LocalRuntimeEvidence } from "../../evidence/src/local-runtime-evidence.ts";
import { buildEvidencePacket, mergePackets, type EvidencePacket, type PacketFigure } from "./evidence-packet.ts";
import { quarterExplanations } from "./filed-cause.ts";
import {
  certifiedFinancials,
  chatAuthority,
  chatGapText,
  leftOutNotes,
  requestedSubjects,
  requestKeyFor,
  UncommittedAnswer,
  type CertifiedFinancials,
  type ChatFinancialRuntimeDeps,
  type ChatFinancialTurnContext,
} from "./financial-runtime.ts";
import { perfDisclosureBlocks, requestedListingsOf } from "./perf-block.ts";
import { QUARTERS_SHOWN } from "./research-scope.ts";
import { PRICE_RULES, PRICE_TOOL, readPrices, type Priced } from "./price-tool.ts";
import { claimSources } from "./render-assertions.ts";
import { createSealer } from "./prose-refs.ts";
import { segmentRefs } from "../../snapshot/src/figure-segments.ts";
import { ANSWER_DEADLINES, renderedAnswer, withDeadlines, type AnswerInput, type DroppedClaims } from "./llm-runtime.ts";
import { ENGINE_READS_BY_CATALOG_METRIC, INCOME_LINE_READS, LATEST, type PlanChoice, type ReadPeriod } from "./scope-figures.ts";
import { turnStopSignal } from "./turn-stop.ts";
import { isFinding, noFindingNote, runDetectors, type DetectorOutcome } from "./standout-findings.ts";
import { shownAs } from "./verdicts.ts";
import { statesStance } from "./stance.ts";
import type { AssertionReport } from "./assertions.ts";

const MAX_STEPS = 4;
const TURN_CALLS = 8;
const ANSWER_CALLS = 3;
const SECTION_CALLS = MAX_STEPS + ANSWER_CALLS;
const DEADLINES = { readMs: 75_000, turnMs: 120_000 };
// Checked prose (#800) makes up to six calls, the draft, two checks, the rewrite and its two checks, so
// its turn reserves six where an assertion answer reserves three, and runs to 180 s.
const PROSE_CALLS = 6;
const PROSE_DEADLINES = { ...DEADLINES, turnMs: 180_000 };

type AgentModels = Readonly<{
  // Each model-facing dep calls beforeModelCall before every model attempt it makes; it throws once the turn has made its calls.
  router: (beforeModelCall: () => void) => Promise<ControlledRouter | null>;
  planner?: (beforeModelCall: () => void) => PlanningModel;
  read: (name: AnalystToolName, args: Readonly<Record<string, JsonValue>>, turn: { as_of: string; user_id: string | null }) => Promise<AnalystToolResult>;
  compose: (input: AnswerTraceInput, turn: Pick<TurnTrace, "thread_id" | "run_id" | "turn_id" | "question">, onAnswered: (deployment: string) => void, beforeModelCall: () => void) => Promise<AnsweredTurn>;
  // With it, the answer is written as checked prose (checked-prose.ts) instead of an assertion list.
  prose?: (beforeModelCall: () => void) => CheckedProseModels & Readonly<{ traceDir?: string }>;
  registry?: ToolRegistry;
  deadlines?: Readonly<{ readMs: number; turnMs: number }>;
}>;

type AgentCore = AgentModels & Readonly<{ financial: Pick<ChatFinancialRuntimeDeps, "pool" | "evidence" | "hydrate"> }>;

export type AnalystAgentDeps = AgentModels & Readonly<{
  financial: Pick<ChatFinancialRuntimeDeps, "pool" | "evidence" | "resolveMention" | "priorSubjects" | "researchScope" | "hydrate">;
  asOf: () => string;
  // The frozen data modes' prices, charted whatever their age (perf-block.ts).
  frozenPrices?: boolean;
  conversation?: (threadId: string) => Promise<ReadonlyArray<{ role: string; text: string }>>;
  logToolCalls?: (threadId: string, calls: ReadonlyArray<ChatAnalystToolRuntimeToolCall>) => Promise<void>;
}>;

export type AnalystSectionDeps = AgentModels & Readonly<{
  financial: Pick<ChatFinancialRuntimeDeps, "pool" | "evidence">;
  logToolCalls?: (calls: ReadonlyArray<ChatAnalystToolRuntimeToolCall>) => Promise<void>;
}>;

export class TurnDeadline extends Error {
  constructor() {
    super("the turn ran out of time");
    this.name = "TurnDeadline";
  }
}

export async function analystAgentRouter(
  env: LlmSettingsLoaderEnv,
  options: { createClient?: () => Promise<LlmChatClient> | LlmChatClient; purpose?: Extract<LlmPurpose, "agent" | "analyze"> } = {},
): Promise<ControlledRouter | null> {
  const router = await createLlmRouterFromEnv(env, { purpose: "agent", ...options });
  return router && perStepDeadlines(router);
}

function perStepDeadlines(router: ControlledRouter): ControlledRouter {
  return { complete: (request) => router.complete(request, withDeadlines(ANSWER_DEADLINES)) };
}

export function meteredModels(
  env: NodeJS.ProcessEnv,
  base: () => Promise<LlmChatClient> | LlmChatClient = () => (env.LLM_REPLAY_FILE?.trim() ? createReplayLlmChatClient(env.LLM_REPLAY_FILE.trim()) : createDefaultPiLlmChatClient()),
  purpose: Extract<LlmPurpose, "agent" | "analyze"> = "agent",
): Pick<AgentModels, "router" | "planner" | "compose"> {
  const guarded = (beforeModelCall: () => void) => async (): Promise<LlmChatClient> => {
    const client = await base();
    return (deployment, request, options) => {
      beforeModelCall();
      return client(deployment, request, options);
    };
  };
  return {
    router: (beforeModelCall) => analystAgentRouter(env, { createClient: guarded(beforeModelCall), purpose }),
    planner: (beforeModelCall) => async (request) => {
      const router = await createLlmRouterFromEnv(env, { createClient: guarded(beforeModelCall) });
      if (!router) throw new Error("LLM router is not configured");
      return planningModelFromRouter(router)(request);
    },
    compose: (input, turn, onAnswered, beforeModelCall) =>
      answerTurn(input, turn, { env, traceDir: env.CHAT_TRACE_DIR?.trim(), onAnswered, createClient: guarded(beforeModelCall) }),
  };
}

type Certified = Readonly<{ block: FinancialAnswerBlock; packet: EvidencePacket; subjects: ReadonlyArray<string> }>;

type Meter = ReturnType<typeof callMeter>;

type AgentAsk = Readonly<{
  question: string;
  named: ReadonlyArray<RequestedSubject>;
  labels: ReadonlyMap<string, string>;
  carried: ReadonlyArray<string>;
  notes: ReadonlyArray<string>;
  planningContext: ChatFinancialTurnContext;
  authority: FinancialRuntimeAuthority;
  requestKey: (ask: string) => string;
  incomeLines: ReadonlyArray<string>;
  conversation: () => Promise<ReadonlyArray<{ role: string; text: string }>>;
  asOf: string;
  // A certified call's cutoff, read when it is made, so a company's filings fetched earlier in the turn are in it.
  clock: () => string;
  meter: Meter;
  // The model calls the answer reserves: gather may not take them.
  answerCalls: number;
  // What is left of the turn's time, in ms.
  remainingMs: () => number;
  snapshotId: string;
  scopedKey: (name: string) => string;
  noFilingAsOfCutoff: boolean;
  writing: keyof typeof WRITING;
  // A chat turn's price reads (#678): the listing each company was named by,
  // and whether prices are frozen. Without it the price tool is not offered.
  prices?: Readonly<{ listings: ReadonlyMap<string, { listing_id: string; label: string }>; frozen: boolean }>;
  trace: Pick<TurnTrace, "thread_id" | "run_id" | "turn_id">;
  logToolCalls?: (calls: ReadonlyArray<ChatAnalystToolRuntimeToolCall>) => Promise<void>;
}>;

type Gathered = Readonly<{
  conversation: ReadonlyArray<{ role: string; text: string }>;
  toolCalls: ChatAnalystToolRuntimeToolCall[];
  // Whether the turn read enough to answer: an ok tool call, or a fact sheet beside a reading that finished.
  answerable: boolean;
  // The logged reads the answer rests on: the loop's ok tool calls and each fact sheet's read.
  readCalls: ReadonlyArray<string>;
  // The filed explanations the fact sheets read, which the answer may quote.
  explanations: ReadonlyArray<LocalRuntimeClaimEvidence>;
  certified: ReadonlyArray<Certified>;
  priced: ReadonlyArray<Priced>;
  analyst: ReadonlyArray<AnalystToolResult>;
  packet: EvidencePacket;
  covered: ReadonlyArray<string>;
  labelOf: (issuer: string) => string;
  // Reading stopped because the model failed, not for time or the turn's limit of calls.
  modelFailed: boolean;
}>;

type Answered = Pick<ChatAnalystToolRuntimeResult, "blocks"> & Readonly<{
  without: (dropped: DroppedClaims) => Pick<ChatAnalystToolRuntimeResult, "blocks">;
  answeredBy?: string;
  assertions: AnsweredTurn["assertions"];
  failed: boolean;
}>;

export function analystAgentRunner(deps: AnalystAgentDeps): ChatAnalystAgent {
  const answerCalls = deps.prose ? PROSE_CALLS : ANSWER_CALLS;
  const agentTurn = async (context: ChatTurnRunContext, signal: AbortSignal, remainingMs: () => number): ReturnType<ChatAnalystAgent> => {
    if (!context.userId || !isUuid(context.threadId)) return null;
    const question = context.userIntent ?? "";
    const meter = callMeter(TURN_CALLS - ANSWER_CALLS + answerCalls);
    const reading = context.reading?.(meter(answerCalls)) ?? Promise.resolve(null);
    const companies = await requestedSubjects(deps.financial, context, question, true);
    const named = companies.subjects.flatMap((subject) => subject.resolution.status === "resolved" ? [subject] : []);
    if (companies.clarify || companies.subjects.some((subject) => subject.resolution.status === "ambiguous")) return "pick_company";
    if (named.length === 0) return null;
    context.emit("turn.started", { bundle_id: ANALYST_AGENT_BUNDLE_ID });
    const read = await reading;
    const turnId = context.turnId ?? context.runId;
    const unmatched = companies.subjects.flatMap((subject) => (subject.resolution.status === "not_found" ? [subject.mention] : []));
    const logToolCalls = deps.logToolCalls;
    const job: AgentAsk = {
      question,
      named,
      labels: companies.labels,
      carried: companies.carried,
      notes: [
        ...leftOutNotes({ notFound: unmatched }),
        ...companies.notFound.map((name) => `"${name}" did not match a company name or ticker on file; try the ticker.`),
      ],
      planningContext: context,
      authority: chatAuthority(context.userId, context.threadId, turnId),
      requestKey: (ask) => requestKeyFor(turnId, context.runId, ask),
      incomeLines: read?.income_items ?? [],
      conversation: async () => await deps.conversation?.(context.threadId) ?? [],
      asOf: deps.asOf(),
      clock: deps.asOf,
      meter,
      answerCalls,
      remainingMs,
      snapshotId: randomUUID(),
      scopedKey: (name) => name,
      noFilingAsOfCutoff: false,
      writing: "chat",
      prices: { listings: requestedListingsOf(companies.resolved), frozen: deps.frozenPrices ?? false },
      trace: { thread_id: context.threadId, run_id: context.runId, ...(context.turnId ? { turn_id: context.turnId } : {}) },
      ...(logToolCalls ? { logToolCalls: (calls: ReadonlyArray<ChatAnalystToolRuntimeToolCall>) => logToolCalls(context.threadId, calls) } : {}),
    };
    const gathered = await gather(deps, job, signal);
    if (!gathered?.answerable) return gathered?.modelFailed ? "model_failed" : null;
    const answered = await write(deps, job, gathered);
    const namedIds = new Set(named.map(issuerOf));
    const scope = await deps.financial.researchScope?.({ ...context, subjectPreResolutions: companies.resolved, subjectPreResolution: companies.resolved[0] }, reading)
      .catch((reason: unknown) => {
        console.warn("[chat] research scope unavailable; saving the analyst agent's answer without it", reason);
        return undefined;
      });
    return {
      snapshot_id: job.snapshotId,
      verification: { ok: true },
      tool_calls: gathered.toolCalls,
      blocks: answered.blocks,
      without: answered.without,
      ...(answered.answeredBy ? { answered_by: answered.answeredBy } : {}),
      ...(answered.assertions ? { assertion_report: answered.assertions } : {}),
      ...(scope ? { research_scope: { ...scope, companies: gathered.covered.map((id) => (namedIds.has(id) ? { issuer_id: id, label: gathered.labelOf(id) } : { issuer_id: id })) } } : {}),
    };
  };
  // A reading started before the agent, by the financial lane's claim, spent the turn's time from when it started.
  return (context) => withTurnDeadline(deps, (signal, remainingMs) => agentTurn(context, signal, remainingMs), context.readingStartedAt?.());
}

export type AnalystSectionInput = Readonly<{
  subject: Readonly<{ issuer_id: string; label: string }>;
  goal: string;
  claimsRequired?: boolean;
  sectionId: string;
  userId: string;
  // The memo run the section's certified figures belong to, under its authority.
  runId: string;
  authority: FinancialRuntimeAuthority;
  snapshotId: string;
  asOf: string;
}>;

export type AnalystSection = Readonly<{
  // empty: no stored source covers the section. unwritten: nothing could be read, or no answer written. The blocks say which.
  status: "written" | "empty" | "unwritten";
  blocks: ReadonlyArray<Record<string, unknown>>;
  packet: EvidencePacket | null;
  assertions: AnsweredTurn["assertions"];
}>;

export function analystSectionRunner(deps: AnalystSectionDeps): (input: AnalystSectionInput) => Promise<AnalystSection> {
  const section = async (input: AnalystSectionInput, signal: AbortSignal, remainingMs: () => number): Promise<AnalystSection> => {
    const issuer = input.subject.issuer_id.toLowerCase();
    const job: AgentAsk = {
      question: input.goal,
      named: [{ mention: input.subject.label, resolution: { status: "resolved", subject_ref: { kind: "issuer", id: issuer }, label: input.subject.label } }],
      labels: new Map([[issuer, input.subject.label]]),
      carried: [],
      notes: [],
      planningContext: { threadId: input.runId, runId: input.runId, turnId: input.sectionId, userId: input.userId, userIntent: input.goal, bundleId: ANALYST_AGENT_BUNDLE_ID, emit: QUIET },
      authority: input.authority,
      requestKey: (ask) => `agent:${input.sectionId}:${ask}`,
      incomeLines: [],
      conversation: async () => [],
      asOf: input.asOf,
      clock: () => input.asOf,
      meter: callMeter(SECTION_CALLS),
      answerCalls: ANSWER_CALLS,
      remainingMs,
      snapshotId: input.snapshotId,
      scopedKey: (name) => `${input.sectionId}:${name}`,
      noFilingAsOfCutoff: true,
      writing: "themes",
      trace: { thread_id: input.runId, run_id: input.runId, turn_id: input.sectionId },
      ...(deps.logToolCalls ? { logToolCalls: deps.logToolCalls } : {}),
    };
    const gathered = await gather(deps, job, signal);
    const noted = (status: "empty" | "unwritten", text: string): AnalystSection => ({
      status,
      blocks: [{ ...noteBlock({ snapshotId: input.snapshotId, asOf: input.asOf }, job.scopedKey("agent:empty"), [text, ...(gathered?.packet.gaps ?? [])].join(" ")), subject_refs: [{ kind: "issuer", id: issuer }] }],
      packet: gathered?.packet ?? null,
      assertions: null,
    });
    if (!gathered?.answerable) return noted("unwritten", SECTION_UNREAD);
    const { figures, claims } = gathered.packet;
    if (claims.length === 0 && (input.claimsRequired || figures.every((figure) => figure.gap !== undefined))) return noted("empty", NO_SOURCES);
    const answered = await write(deps, job, gathered);
    return { status: answered.failed ? "unwritten" : "written", blocks: answered.blocks, packet: gathered.packet, assertions: answered.assertions };
  };
  return (input) => withTurnDeadline(deps, (signal, remainingMs) => section(input, signal, remainingMs));
}

// `since` is a performance.now() reading. A turn whose earlier reading spent its time starts aborted, with no timer.
export async function withTurnDeadline<T>(deps: Pick<AgentModels, "deadlines" | "prose">, run: (signal: AbortSignal, remainingMs: () => number) => Promise<T>, since = performance.now()): Promise<T> {
  const deadline = new AbortController();
  const endsAt = since + (deps.deadlines ?? (deps.prose ? PROSE_DEADLINES : DEADLINES)).turnMs;
  const remainingMs = endsAt - performance.now();
  const timer = remainingMs > 0 ? setTimeout(() => deadline.abort(new TurnDeadline()), remainingMs) : undefined;
  if (timer === undefined) deadline.abort(new TurnDeadline());
  const stop = turnStopSignal();
  const signal = stop ? AbortSignal.any([stop, deadline.signal]) : deadline.signal;
  try {
    return await withLlmAbortSignal(signal, () => run(signal, () => endsAt - performance.now()));
  } finally {
    clearTimeout(timer);
  }
}

let defaultRegistry: ToolRegistry | undefined;

async function gather(deps: AgentCore, job: AgentAsk, signal: AbortSignal): Promise<Gathered | null> {
  let loopRefused = false;
  const router = await deps.router(job.meter(job.answerCalls, () => {
    loopRefused = true;
  }));
  if (!router) return null;
  const policy = createTurnToolPolicy({
    registry: deps.registry ?? (defaultRegistry ??= loadToolRegistry()),
    audience: "analyst",
    classification: { bundle_id: ANALYST_AGENT_BUNDLE_ID, reason: "analyst_agent" },
    user_turn: job.question,
  });
  if (!policy.ok) throw new Error(policy.message);

  const conversation = await job.conversation();
  const { planningContext: context, meter, asOf } = job;
  const turnId = context.turnId ?? context.runId;
  const known = new Map(job.named.map((subject) => [issuerOf(subject), subject] as const));
  const labelOf = (issuer: string) => job.labels.get(issuer) ?? known.get(issuer)?.mention ?? issuer;
  const whoOf = (args: JsonObject) => labelList(argIssuers(args).filter((issuer) => known.has(issuer)).map(labelOf));
  const certified: Certified[] = [];
  const found: Array<{ company: string; outcomes: ReadonlyArray<DetectorOutcome> }> = [];
  // Each price read's chart, in the order the model asked for them, so its figures' ids do not depend on which read finished first.
  const priceReads: Array<{ priced?: Priced }> = [];
  const askedFor = new Set<string>();
  const analyst: AnalystToolResult[] = [];
  const notes: string[] = [...job.notes];
  const heldCompetitorNotes: string[] = [];
  let readCompetition = false;
  const toolCalls: ChatAnalystToolRuntimeToolCall[] = [];
  const asked = new Map<string, Promise<ToolLoopOutput>>();
  const fetched = new Map<string, Promise<boolean>>();
  const stillLoading = (issuers: ReadonlyArray<string>) => Promise.all(issuers.map((issuer) => {
    const pending = fetched.get(issuer) ?? (deps.financial.hydrate
      ? deps.financial.hydrate([{ issuer_id: issuer, label: labelOf(issuer), listing_id: job.prices?.listings.get(issuer)?.listing_id }], { emit: context.emit, turnId: `${turnId}:${issuer}` })
        .then((loading) => loading.has(issuer))
        .catch((reason: unknown) => {
          console.warn("[chat] fetching a company's filings failed; the analyst agent answers from what is on file", reason);
          return false;
        })
      : Promise.resolve(false));
    fetched.set(issuer, pending);
    return pending.then((loading) => (loading ? [issuer] : []));
  })).then((lists) => lists.flat());

  // One engine request per ask: what the tool returns of a published one is `read`'s, and its figures join the answer when `read` keeps them.
  // A fact sheet passes its own `said`, so its gap notes never reach the answer; that filings are still loading does.
  const certify = (tool: CertifyingTool | typeof SHEET, ask: CertifiedAsk, read: (published: Published, packet: EvidencePacket) => { fields: JsonObject; kept: boolean }, said = notes): Promise<ToolLoopOutput> => {
    const prior = asked.get(ask.fingerprint);
    if (prior) return prior;
    // Only an ask for figures can say a company has none; a findings run that keeps none says so in its note.
    if (tool === "certified_financials") for (const issuer of ask.subjects) askedFor.add(issuer);
    const answer = (async (): Promise<ToolLoopOutput> => {
      const loading = await stillLoading(ask.subjects);
      if (loading.length > 0) notes.push(`Filings for ${labelList(loading.map(labelOf))} are still loading; ask again in a minute.`);
      const subjects = ask.subjects.map((issuer) => known.get(issuer)!);
      const who = labelList(ask.subjects.map(labelOf));
      const { clarificationAnswer: _picked, ...turn } = context;
      let plannerRefused = false;
      // A planner call leaves one for the loop's next step, beside the answer's.
      const planningModel = deps.planner?.(meter(job.answerCalls + 1, () => {
        plannerRefused = true;
      })) ?? null;
      const outcome = await certifiedFinancials({ ...deps.financial, planningModel, clock: () => new Date(job.clock()) }, {
        context: { ...turn, userIntent: ask.question },
        subjects,
        choice: ask.choice,
        labels: new Map(subjects.map((subject) => [issuerOf(subject), labelOf(issuerOf(subject))])),
        authority: job.authority,
        requestKey: job.requestKey(ask.fingerprint),
        persistParent: async () => {},
      });
      if (outcome.status === "declined" && outcome.reason === "planning_unavailable" && plannerRefused) {
        said.push(`${who}: the figures were not computed, as the turn reached its limit of model calls.`);
        return { content: JSON.stringify({ tool, status: "declined", reason: "turn_call_limit" }) };
      }
      return certifiedOutput(tool, outcome, who, async (published) => {
        const packet = await published.packet();
        const { fields, kept } = read(published, packet);
        if (kept) certified.push({ block: published.block, packet, subjects: ask.subjects });
        return fields;
      }, said);
    })();
    asked.set(ask.fingerprint, answer);
    return answer;
  };

  // A company's fact sheet: its history certified with no model, then the explanations filed for the quarters it bound.
  // The database out of reach leaves the company without one, or without its explanations.
  const sheetFigures = new Set<string>();
  const factSheet = async (issuer: string): Promise<FactSheet | null> => {
    const fingerprint = `history:${issuer}`;
    const sheet: { runId?: string; read?: Certified } = {};
    try {
      await certify(SHEET, { subjects: [issuer], choice: { kind: "history" }, question: "The company's last quarters of income lines and margins", fingerprint }, (published, packet) => {
        sheet.runId = published.run_id;
        sheet.read = { block: published.block, packet, subjects: [issuer] };
        for (const figure of packet.figures) sheetFigures.add(figureKey(figure, packet));
        return { fields: {}, kept: false };
      }, []);
    } catch (reason) {
      // A commit the engine stopped, or the database out of reach by its code; an engine defect, which carries none, throws.
      if (!(reason instanceof UncommittedAnswer) && !(reason instanceof Error && "code" in reason && isUnavailableRead(reason))) throw reason;
      console.warn("[chat] a company's fact sheet could not be read; the analyst agent reads without it", reason);
    }
    if (sheet.runId === undefined || sheet.read === undefined) return null;
    const explained = await quarterExplanations(deps.financial.pool, { authority: job.authority, requestKey: job.requestKey(fingerprint), runId: sheet.runId, issuer, asOf })
      .catch((reason: unknown) => {
        if (!isUnavailableRead(reason)) throw reason;
        console.warn("[chat] a fact sheet's filed explanations could not be read; the analyst agent reads without them", reason);
        return null;
      });
    return { issuer, runId: sheet.runId, read: sheet.read, explained };
  };
  const sheets = deps.prose ? (await Promise.all(job.named.map((subject) => factSheet(issuerOf(subject))))).flatMap((sheet) => sheet ?? []) : [];
  // In the order the turn names its companies, so figure ids do not depend on which sheet finished first.
  certified.push(...sheets.map((sheet) => sheet.read));
  const sheeted = new Map(sheets.map((sheet) => [sheet.issuer, sheet] as const));
  // An explanation read that failed is a gap, never "none filed".
  const unexplained = sheets.filter((sheet) => sheet.explained === null).map((sheet) => labelOf(sheet.issuer));
  if (unexplained.length > 0) notes.push(`${labelList(unexplained)}: management's explanations of the quarters shown could not be read just now.`);

  // The same ask read twice is read once, whatever order it names its companies in.
  const pricing = new Map<string, Promise<ToolLoopOutput>>();
  const readPrice = (args: JsonObject): Promise<ToolLoopOutput> => {
    const ask = priceAsk(args, known);
    if ("invalid" in ask) return Promise.resolve(invalid(PRICE_TOOL, ask.invalid));
    const key = `${ask.period}:${[...ask.issuers].sort().join(",")}`;
    const prior = pricing.get(key);
    if (prior) return prior;
    const slot: { priced?: Priced } = {};
    priceReads.push(slot);
    const read = readPrices(deps.financial, ask, {
      named: job.prices!.listings,
      frozen: job.prices!.frozen,
      asOf,
      clock: job.clock,
      snapshotId: job.snapshotId,
      scope: job.scopedKey(`prices:${key}:`),
      emit: context.emit,
      turnId: `${turnId}:prices:${key}`,
      labelOf,
    }).then(({ output, failed, notes: said, priced }) => {
      notes.push(...said);
      slot.priced = priced;
      return { content: JSON.stringify(output), ...(failed ? { isError: true } : {}) };
    });
    pricing.set(key, read);
    return read;
  };

  const readStored = async (name: AnalystToolName, args: JsonObject): Promise<ToolLoopOutput> => {
    if (argIssuers(args).some((issuer) => !known.has(issuer))) return invalid(name, UNKNOWN_COMPANY);
    const result = await deps.read(name, lowercasedRefs(args), { as_of: asOf, user_id: context.userId ?? null });
    analyst.push(result);
    if (result.tool === "get_peer_set" && result.status === "ok") {
      for (const peer of result.peers) {
        const issuer = peer.issuer_id.toLowerCase();
        if (!known.has(issuer)) known.set(issuer, { mention: peer.label, resolution: { status: "resolved", subject_ref: { kind: "issuer", id: issuer }, label: peer.label } });
      }
    }
    const competitor = args.role === "competitor";
    const predicates: ReadonlyArray<JsonValue> = Array.isArray(args.predicates) ? args.predicates : CLAIM_PREDICATES;
    if (!isFailure(result) && (name === "get_peer_set" || (name === "get_claims" && !competitor && predicates.includes("business.competition")))) readCompetition = true;
    const note = statusNote(result, whoOf(args), competitor);
    if (note) (competitor && result.status === "no_claims" ? heldCompetitorNotes : notes).push(note);
    return { content: JSON.stringify(readSummary(result)), ...(isFailure(result) ? { isError: true } : {}) };
  };

  // The tools read here, beside the stored reads; the price tool only on a chat turn.
  const runners: Readonly<Record<string, (args: JsonObject) => Promise<ToolLoopOutput>>> = {
    certified_financials: async (args) => {
      const ask = certifiedAsk(args, known, job.incomeLines);
      if ("invalid" in ask) return invalid("certified_financials", ask.invalid);
      // A read whose every result a fact sheet already holds is neither shown nor packed again.
      return certify("certified_financials", ask, (published, packet) => ({
        kept: !(packet.figures.length === published.content.results.length && packet.figures.length > 0 && packet.figures.every((figure) => sheetFigures.has(figureKey(figure, packet)))),
        fields: {
          figures: packet.figures.map((figure) => ({
            ...(figure.company ? { company: figure.company } : {}),
            metric: figure.metric,
            period: figure.period ?? "",
            ...(figure.gap === undefined ? { value: figure.value } : { gap: figure.gap }),
          })),
        },
      }));
    },
    get_findings: async (args) => {
      const ask = findingsAsk(args, known);
      if ("invalid" in ask) return invalid("get_findings", ask.invalid);
      // A run with no finding shows no figures, only a note of what each detector declined.
      return certify("get_findings", ask, (published) => {
        const company = labelOf(ask.subjects[0]!);
        const outcomes = runDetectors(published.content, company);
        const none = noFindingNote(company, outcomes);
        if (none === null) found.push({ company, outcomes });
        else notes.push(none);
        return {
          kept: none === null,
          fields: {
            company,
            findings: outcomes.filter(isFinding).map((finding) => ({ detector: finding.detector_id, statement: finding.statement })),
            declined: outcomes.flatMap((outcome) => (isFinding(outcome) ? [] : [{ detector: outcome.detector_id, reason: outcome.reason, detail: outcome.detail }])),
          },
        };
      });
    },
    ...(job.prices ? { [PRICE_TOOL]: readPrice } : {}),
  };
  const inFlight = new Set<Promise<ToolLoopOutput>>();
  const execute = async (call: LlmToolCall): Promise<ToolLoopOutput> => {
    const name = call.name;
    const run = Object.hasOwn(runners, name) ? runners[name as keyof typeof runners] : isAnalystToolName(name) ? (args: JsonObject) => readStored(name, args) : undefined;
    if (!run) return invalid(name, "no such tool");
    const shown = { tool_call_id: randomUUID(), tool_name: name, label: stepLabel(name as AgentTool, call.arguments, whoOf(call.arguments)) };
    // In flight until its step is closed and logged, so a reading that stops early waits for both.
    const step = inStep(context.emit, shown, () => run(call.arguments), (done) => !done.isError)
      .then((output) => {
        toolCalls.push({
          tool_call_id: shown.tool_call_id,
          tool_name: name,
          status: output.isError ? "error" : "ok",
          bundle_id: ANALYST_AGENT_BUNDLE_ID,
          arguments: call.arguments,
          result: { status: statusOf(output.content) },
        });
        return output;
      });
    inFlight.add(step);
    return step.finally(() => inFlight.delete(step));
  };

  const template = policy.selection.prompt_template;
  let modelFailed = false;
  const readingDeadline = new AbortController();
  const readTimer = setTimeout(() => readingDeadline.abort(new TurnDeadline()), (deps.deadlines ?? DEADLINES).readMs);
  const loop = await withLlmAbortSignal(AbortSignal.any([signal, readingDeadline.signal]), () => runToolLoop({
    router,
    policy,
    maxSteps: MAX_STEPS,
    execute,
    request: {
      messages: [
        { role: "system", content: [template.system_prompt, template.policy_prompt, ...GATHER_RULES, ...(job.prices ? PRICE_RULES : [])].join(" ") },
        {
          role: "user",
          content: JSON.stringify({
            question: job.question,
            companies: job.named.map((subject) => {
              const sheet = sheeted.get(issuerOf(subject));
              return { ...companyEntry(subject, job.carried, labelOf), ...(sheet ? { already_read: sheetRead(sheet.explained !== null) } : {}) };
            }),
            conversation,
          }),
        },
      ],
      tools: policy.selection.tools.filter((tool) => job.prices || tool.name !== PRICE_TOOL).map((tool) => ({ name: tool.name, description: tool.description, parameters: tool.input_json_schema as JsonObject })),
      temperature: 0,
      reasoning: "low",
      maxTokens: 4096,
    },
  })).catch(async (reason: unknown) => {
    await Promise.allSettled([...inFlight]);
    if (!isModelFailure(reason)) throw reason;
    console.warn("[chat] the analyst agent's reading stopped early; it answers from what it read", reason);
    const stop = loopRefused ? "calls" : reason instanceof TurnDeadline ? "time" : "model_failed";
    modelFailed = stop === "model_failed";
    notes.push(UNFINISHED[stop]);
    return null;
  }).finally(() => clearTimeout(readTimer));
  if (loop) notes.push(...stopNotes(loop, whoOf));

  const covered = [...new Set([...job.named.map(issuerOf), ...certified.flatMap((entry) => entry.subjects)])];
  const read = job.noFilingAsOfCutoff ? datedNoFiling(analyst, asOf, labelOf) : { analyst, notes: [] };
  const priced = priceReads.flatMap((entry) => entry.priced ?? []);
  const labels = new Map([...known.keys()].map((issuer) => [issuer, labelOf(issuer)]));
  const explained = sheets.flatMap((sheet) => sheet.explained ?? []);
  const explanations = explained.flatMap((evidence) => evidence.claims);
  const merged = mergePackets({
    engine: certified.map((entry) => entry.packet),
    prices: priced.flatMap((entry) => entry.figures),
    ...(explanations.length > 0 || unexplained.length > 0
      ? {
        route: buildEvidencePacket({
          factBlocks: [],
          cutoff: asOf,
          claims: { claims: explanations, truncated: explained.some((evidence) => evidence.truncated), ...(unexplained.length > 0 ? { unavailable: true } : {}) },
          labels,
        }),
      }
      : {}),
    analyst: read.analyst,
    figuresAskedFor: [...askedFor].map(labelOf),
    notes: [...new Set([...notes, ...(readCompetition ? heldCompetitorNotes : []), ...read.notes])],
    labels,
    cutoff: asOf,
  });
  const packet = withFindings(merged, found);
  // A fact sheet's read is logged as a tool call's is, so a snapshot quoting what it read has its provenance.
  const sheetCalls = sheets.map((sheet): ChatAnalystToolRuntimeToolCall => ({
    tool_call_id: randomUUID(),
    tool_name: SHEET,
    status: "ok",
    bundle_id: ANALYST_AGENT_BUNDLE_ID,
    arguments: { subject_ref: { kind: "issuer", id: sheet.issuer } },
    result: { status: "published", run_id: sheet.runId, claim_refs: (sheet.explained ?? []).flatMap((evidence) => evidence.claim_refs) },
  }));
  const logged = [...sheetCalls, ...toolCalls];
  // A reading that failed or was cut off hands the turn on as it did before the sheets: they answer only beside one the model finished.
  const answerable = toolCalls.some((entry) => entry.status === "ok") || (loop?.stop === "final" && sheets.length > 0);
  if (answerable) await job.logToolCalls?.(logged);
  const readCalls = logged.filter((entry) => entry.status === "ok").map((entry) => entry.tool_call_id);
  return { conversation, toolCalls, answerable, readCalls, explanations, certified, priced, analyst, packet, covered, labelOf, modelFailed };
}

async function write(deps: AgentCore, job: AgentAsk, gathered: Gathered): Promise<Answered> {
  const { conversation, toolCalls, readCalls, explanations, certified, priced, analyst, packet, covered } = gathered;
  // Segment revenue the turn read counts as figures (#783).
  const figured = certified.length > 0 || priced.length > 0 || packet.figures.some((figure) => figure.segment !== undefined);
  const { snapshotId, asOf, question } = job;
  const subjectRefs = covered.map((id) => ({ kind: "issuer" as const, id }));
  const cardId = randomUUID();
  const card = {
    id: cardId, kind: "rich_text", snapshot_id: snapshotId, data_ref: { kind: "rich_text", id: cardId },
    source_refs: [], as_of: asOf, analyst_commentary: true, segments: [], subject_refs: subjectRefs,
  };
  const noted = packet.gaps.length === 0 ? [] : [{ ...noteBlock({ snapshotId, asOf }, job.scopedKey("agent:not-covered"), packet.gaps.join(" ")), subject_refs: subjectRefs, tool_call_ids: readCalls }];
  let answerRefused = false;
  let answeredBy: string | undefined;
  let written: Pick<AnsweredTurn, "assertions" | "blocks" | "judging" | "without">;
  let failed = false;
  const input = {
    context: { userIntent: question, bundleId: ANALYST_AGENT_BUNDLE_ID },
    blocks: [card],
    toolCalls,
    factBlocks: noted,
    conversation,
    packet,
    ...withFindingsRule(WRITING[job.writing](figured), packet),
  };
  const { emit } = job.planningContext;
  let quoted: ReadonlyArray<string> = [];
  try {
    if (deps.prose) {
      const prose = deps.prose(job.meter(0, () => {
        answerRefused = true;
      }));
      const step: ProseStep = (tool, label, run) => inStep(emit, { tool_call_id: randomUUID(), tool_name: tool, label }, run);
      const checked = await checkedProse({ question, conversation, packet, remainingMs: job.remainingMs }, prose, step);
      if (checked === null) {
        console.warn("[chat] the analyst agent's checked prose could not be drafted; the turn answers with what it read alone");
        failed = true;
        written = UNWRITTEN;
      } else {
        // A segment figure links the fact it was checked against (#783): the card binds and cites only the facts its segments do.
        const bindings = analyst.flatMap((result) => (result.tool === "get_segments" && result.status === "ok" ? result.segments.map(factBinding) : []));
        const cardOf = (dropped?: DroppedClaims) => {
          const sealer = createSealer(noted, bindings);
          const segments = proseSegments(checked, packet, sealer, dropped);
          const { fact_bindings, source_refs } = sealer.sealed(segments);
          return {
            ...card, segments, source_refs,
            ...(fact_bindings.length > 0 ? { data_ref: { ...card.data_ref, params: { fact_bindings } }, provenance_fact_refs: fact_bindings.map((binding) => binding.fact_id) } : {}),
          };
        };
        written = { assertions: null, blocks: [cardOf()], without: (dropped) => ({ blocks: [cardOf(dropped)] }) };
        answeredBy = checked.written_by;
        quoted = quotedClaims(checked);
        await writeTurnTrace(prose.traceDir, { version: 2, ...job.trace, question, recorded_at: new Date().toISOString(), input, exchange: null, assertions: null, blocks: written.blocks, checked });
      }
    } else {
      written = await inStep(emit, { tool_call_id: randomUUID(), tool_name: "write_answer", label: "Writing the answer" }, () => deps.compose(input, { ...job.trace, question }, (deployment) => {
        answeredBy = deployment;
      }, job.meter(0, () => {
        answerRefused = true;
      })));
      const { judging } = written;
      if (judging) {
        const judged = await inStep(emit, { tool_call_id: randomUUID(), tool_name: "judge_answer", label: "Checking the answer's inferences" }, () => judging.done);
        written = { ...written, assertions: judged.assertions };
      }
      if (written.assertions) written = withoutStance(input, packet, written.assertions) ?? written;
    }
  } catch (reason) {
    if (!isModelFailure(reason)) throw reason;
    console.warn("[chat] the analyst agent's answer could not be written; the turn answers with what it read alone", reason);
    failed = true;
    written = UNWRITTEN;
  }

  const claims = [...analyst.flatMap((result) => (result.status === "ok" && "claims" in result ? result.claims : [])), ...explanations];
  const cited = citedSources([...(written.assertions?.accepted ?? []).flatMap((entry) => entry.evidence), ...quoted], packet);
  const certifiedBlocks = certified.map((entry, i) => ({ ...entry.block, id: `${entry.block.id}-${job.scopedKey(String(i + 1))}` }) as Record<string, unknown>);
  const charts = priced.map((entry) => entry.chart);
  const priceBlocks = [...charts, ...perfDisclosureBlocks(...charts)];
  const unwritten = [{
    ...noteBlock({ snapshotId, asOf }, job.scopedKey("agent:unwritten"), figured ? COMMENTARY_UNAVAILABLE : failed ? ANSWER_FAILED : NO_ANSWER),
    subject_refs: subjectRefs,
    tool_call_ids: readCalls,
  }];
  const turnBlocks = (blocks: ReadonlyArray<Record<string, unknown>>) => {
    const shown = blocks.filter(deps.prose ? hasSegments : rendered).map((block) => ({ ...withRefs(block, claims, cited), tool_call_ids: readCalls }));
    const spent = answerRefused && shown.length > 0 ? [{ ...noteBlock({ snapshotId, asOf }, job.scopedKey("agent:calls-spent"), ANALYSIS_LEFT_OUT), subject_refs: subjectRefs, tool_call_ids: readCalls }] : [];
    const own = [...shown, ...(failed ? unwritten : []), ...noted, ...spent];
    return [...certifiedBlocks, ...priceBlocks, ...(own.length > 0 ? own : unwritten)];
  };
  const turnAnswer = (shown: Pick<AnsweredTurn, "blocks" | "judging">): Pick<ChatAnalystToolRuntimeResult, "blocks"> => {
    let settled = shown.blocks;
    shown.judging?.watch((blocks) => {
      settled = blocks;
    });
    return { blocks: turnBlocks(settled) };
  };
  return {
    ...turnAnswer(written),
    without: (dropped) => turnAnswer(written.without(dropped)),
    ...(answeredBy ? { answeredBy } : {}),
    assertions: written.assertions,
    failed,
  };
}

const GATHER_RULES = [
  "Read stored sources with the tools until you hold what the question needs, then reply DONE and nothing else.",
  "You do not write the answer: it is written later from what the tools returned, and your words are never shown.",
  "Never rely on your own knowledge of a company, not even to choose what to read.",
  "Name only the companies listed, or peers a get_peer_set result returned, by their subject_ref.",
  "Ask certified_financials for the reported figures the question asks for, and never state or compute one yourself;",
  "when it asks different figures of different companies, ask each company's in its own call.",
  "get_company_profile reads what a company does and sells; get_claims reads risk factors (predicate risk.factor), competition",
  "(business.competition, and role competitor for other filers that name it) and customers; get_peer_set reads industry peers;",
  "get_analyst_consensus reads attributed analyst consensus, which is what analysts expect: no certified figure stands in for it.",
  "get_non_gaap_history reads the GAAP to non-GAAP reconciliations of a company's stored earnings releases over its last 8 quarters:",
  "the diluted EPS and operating margin spreads, each add-back's count of quarters, and stock-based compensation's share of non-GAAP net income.",
  "get_segments reads a company's revenue by business segment for the fiscal periods on file.",
  "A question about competitors reads the business.competition claims and the company's industry peers.",
  "get_findings checks one company's own history for standout findings: its operating margin at the highest or lowest of its last 10 fiscal years,",
  "its cash conversion at the lowest of its last 10, and its stock-based compensation as a multiple of free cash flow at the highest of its last 5;",
  "each is certified by the engine or declined with its reason. Read it for what stands out or is unusual about a company, or to analyze one.",
  "Read every company the question is about, in one step when you can.",
];

// Each finding names its figures by their packet ids; one whose figures the packet lacks is left out.
function withFindings(packet: EvidencePacket, found: ReadonlyArray<{ company: string; outcomes: ReadonlyArray<DetectorOutcome> }>): EvidencePacket {
  const idOf = new Map(packet.figures.flatMap((figure) => (figure.result_id === undefined ? [] : [[figure.result_id, figure.id] as const])));
  const findings = found.flatMap(({ company, outcomes }) => outcomes.filter(isFinding).flatMap((finding) => {
    const figures = finding.result_ids.map((id) => idOf.get(id));
    return figures.every((id) => id !== undefined) ? [{ company, detector: finding.detector_id, statement: finding.statement, figures: figures as string[] }] : [];
  }));
  return findings.length === 0 ? packet : { ...packet, findings };
}

const FINDINGS_RULE = [
  "evidence_packet.findings are standout findings the engine certified, each over the F ids it lists: to use one, state its figures in an observation citing those F ids",
  "(its ranking figure says how unusual the year is, and a ranking is cited in an observation, never a comparison), and rest any inference about it on that observation.",
  "Such an inference names the extreme in words (\"its lowest of the years ranked\") and never their count (\"decade\", \"ten-year\"), as an inference states no amount.",
].join(" ");

function withFindingsRule<W extends { instructions: ReadonlyArray<string> }>(writing: W, packet: EvidencePacket): W {
  return packet.findings ? { ...writing, instructions: [...writing.instructions, FINDINGS_RULE] } : writing;
}

const QUIET = (() => undefined) as unknown as ChatTurnRunContext["emit"];

export { statesStance } from "./stance.ts";

function withoutStance(input: AnswerInput & Pick<AnswerTraceInput, "context">, packet: EvidencePacket, report: AssertionReport): Pick<AnsweredTurn, "assertions" | "blocks" | "without"> | null {
  const stance = report.accepted.filter((entry) => entry.kind === "analyst_inference" && statesStance(entry.text));
  if (stance.length === 0) return null;
  const rendering = renderedAnswer(input, packet, {
    ...report,
    accepted: report.accepted.filter((entry) => !stance.includes(entry)),
    rejected: [...report.rejected, ...stance.map((entry) => ({ index: entry.index, text: entry.text, check: "limit" as const, reason: "states a stance" }))].sort((a, b) => a.index - b.index),
  });
  const shown = new Map((report.judged ?? []).flatMap((verdict) => {
    const as = shownAs(verdict, answerPath({ ...input, packet }));
    return as === "hidden" ? [] : [[verdict.index, as] as const];
  }));
  return { assertions: rendering.report, blocks: rendering.blocks(shown), without: (dropped) => ({ blocks: rendering.blocks(shown, dropped) }) };
}

function datedNoFiling(analyst: ReadonlyArray<AnalystToolResult>, asOf: string, labelOf: (issuer: string) => string): { analyst: ReadonlyArray<AnalystToolResult>; notes: ReadonlyArray<string> } {
  const issuers = new Set(analyst.flatMap((result) => ("reads" in result ? result.no_filing.map((issuer) => issuer.issuer_id.toLowerCase()) : [])));
  return {
    analyst: analyst.map((result) => ("reads" in result ? { ...result, no_filing: [] } : result)),
    notes: [...issuers].map((issuer) => `${labelOf(issuer)} had no 10-K on file as of ${asOf.slice(0, 10)}, so no business or risk factor claims from one.`),
  };
}

const UNKNOWN_COMPANY = "name each company by a subject_ref the prompt or a peer read gave";

const isModelFailure = (reason: unknown) => reason instanceof LlmRouterError || reason instanceof LlmProviderError || reason instanceof TurnDeadline;

// A turn's model calls: each guard takes one while more than `reserved` are left, and else throws as a client failure.
function callMeter(total: number) {
  let made = 0;
  return (reserved: number, refused?: () => void) => () => {
    if (made < total - reserved) {
      made += 1;
      return;
    }
    refused?.();
    throw new LlmClientError("the turn has made its model calls");
  };
}

const NO_ANSWER = "No answer could be written from the stored sources read for this question.";
const NO_SOURCES = "No stored source covers this section.";
const SECTION_UNREAD = "This section was not written, as nothing could be read for it just now.";
const ANSWER_FAILED = "The answer could not be written, as the model failed or ran out of time; ask again in a minute.";

const ANSWER_RULES = [
  "evidence_packet.claims also hold what a company's 10-K states (its business, products, customers, competition and risk factors),",
  "attributed analyst consensus values, industry peers, and the GAAP to non-GAAP reconciliations of its earnings releases:",
  "cite each as a management_attribution with its C id, which quotes it as stored.",
  "Say what a company does or faces only as a claim states it, never from your own knowledge, and never write Buy, Hold, Sell or any recommendation.",
  "A price return or last close is a figure: state it in an observation citing its F id, and set companies' price returns side by side in a comparison.",
];
const ANALYSIS_RULE = "Write at most two analyst_inference entries: the takeaway and the counterpoint.";
const DESCRIPTION_SHAPE = [
  "Answer with what the stored sources say: list management_attribution entries alone, each citing a claim that answers the question as asked,",
  "and write no analyst_inference, neither a takeaway nor a counterpoint.",
];
const THEME_SHAPE = [
  "Write the section as two or three themes, each grouping the claims, and the figures where one bears on it, that speak to one subject",
  "(for risk factors, themes such as customer concentration, supply chain, regulation and export controls, or competition), the themes that matter most first.",
  "For each theme, in this order: one management_attribution whose evidence lists the C id of every claim in the theme; an observation of the figures",
  "that bear on the theme, when one does; then one analyst_inference of one or two sentences that opens with the theme's name and a colon, sums up the theme,",
  "and weighs it in its claims' own terms: what the filing says is at stake and, when a figure bears on it, what that figure shows, set beside the claims",
  "without saying they caused it, since the filing does not say why its figures moved",
  "({\"kind\":\"analyst_inference\",\"text\":\"Pricing: the filing warns that price swings may hurt its business and gross margins, and its gross margin moved widely between the two years shown.\",\"supports\":[0,1]}).",
  "Its supports are the indexes of that management_attribution and those observations, and it says nothing they do not state or clearly imply.",
  "It names the rivals, peers, customers or markets its claims name, and calls a filing \"the filing\", never by its form, since an inference writes no digit.",
  "Industry peers on file share its industry and nothing more is known of them: a theme of peers names them and says only that.",
  "Its words never include rating, upgrade, downgrade, upside, conviction, buy, sell or hold, even where a claim does (\"its credit standing\", not \"its credit rating\").",
  "Leave out a claim that fits no theme.",
];

const WRITING = {
  chat: (askedFigures: boolean) => (askedFigures
    ? { instructions: [...ANSWER_RULES, ANALYSIS_RULE] }
    : { instructions: ANSWER_RULES, answerShape: DESCRIPTION_SHAPE, inferences: false as const }),
  themes: () => ({ instructions: ANSWER_RULES, answerShape: THEME_SHAPE }),
};

const ANALYSIS_LEFT_OUT = "Some of the analysis was left out, as the turn reached its limit of model calls.";

const UNFINISHED = {
  calls: "Reading stopped at the turn's limit of model calls, so part of the question may be unanswered.",
  time: "Reading stopped at the turn's time limit, so part of the question may be unanswered.",
  model_failed: "Reading stopped early, as the model failed, so part of the question may be unanswered.",
  step_cap: "Reading stopped at its step limit, so part of the question may be unanswered.",
  truncated: "Reading was cut off, so part of the question may be unanswered.",
} as const;

const TOPIC: Readonly<Record<string, string>> = {
  certified_financials: "Certified figures",
  get_company_profile: "The business profile",
  get_claims: "10-K claims",
  get_peer_set: "Industry peers",
  get_analyst_consensus: "Analyst consensus",
  get_non_gaap_history: "Non-GAAP reconciliations",
  get_segments: "Segment revenue",
  get_price_performance: "Price returns",
  get_findings: "Standout findings",
};

type CertifyingTool = "certified_financials" | "get_findings";
// Not a tool the model calls: the read a checked prose turn makes of each named company before its loop.
const SHEET = "fact_sheet";
const sheetRead = (explained: boolean) => `its last ${QUARTERS_SHOWN} quarters of revenue, gross profit, operating income, net income and gross, operating and net margins`
  + `${explained ? ", with management's filed explanations of them," : ""} are read: spend your reads on other figures, periods and claims`;
// explained is null when its read failed, as against none filed.
type FactSheet = Readonly<{ issuer: string; runId: string; read: Certified; explained: ReadonlyArray<LocalRuntimeEvidence> | null }>;
const figureKey = (figure: PacketFigure, packet: EvidencePacket) => JSON.stringify([figure.company ?? packet.companies[0], figure.metric, figure.period, figure.value]);
type AgentTool = AnalystToolName | CertifyingTool | typeof PRICE_TOOL;
type Published = Extract<CertifiedFinancials, { status: "published" }>;
type PlanStep = Readonly<{ tool_call_id: string; tool_name: string; label: string }>;

const PREDICATE_WORDS: Readonly<Record<(typeof CLAIM_PREDICATES)[number], string>> = {
  "business.description": "business",
  "business.products": "products",
  "business.customers": "customers",
  "business.competition": "competition",
  "risk.factor": "risk factors",
};

// Labels stream to the reader before anything is judged, so they read only the tool, enum arguments and the server's company labels.
const STEP_LABELS: Readonly<Record<AgentTool, (args: JsonObject, who: string) => string>> = {
  certified_financials: (args, who) => {
    const period = readPeriod(args.period);
    const when = period && periodWords(period);
    return `Certifying ${labelList(keysOf(args.metrics, ASKABLE_FIGURES).map(metricWords)) || "figures"} for ${who}${when ? ` in ${when}` : ""}`;
  },
  get_company_profile: (_args, who) => `Reading ${who}'s 10-K`,
  get_claims: (args, who) => {
    if (args.role === "competitor") return `Finding 10-Ks that name ${who} as a competitor`;
    const topic = labelList(keysOf(args.predicates, PREDICATE_WORDS).map((predicate) => PREDICATE_WORDS[predicate]));
    return `Reading ${who}'s 10-K${topic ? ` ${topic}` : ""}`;
  },
  get_peer_set: (_args, who) => `Finding ${who}'s industry peers`,
  get_analyst_consensus: (_args, who) => `Reading analyst consensus for ${who}`,
  get_non_gaap_history: (_args, who) => `Reading ${who}'s non-GAAP reconciliations`,
  get_segments: (_args, who) => `Reading ${who}'s segment revenue`,
  get_findings: (_args, who) => `Checking ${who}'s history for standout findings`,
  get_price_performance: (args, who) =>
    `Reading ${who}'s price ${argIssuers(args).length > 1 ? "returns" : "return"}${isPricePeriod(args.period) ? ` ${PERIOD_WORDS[args.period].step}` : ""}`,
};

// The catalog's name for a figure as a sentence reads it ("diluted EPS"); a statement, which it does not name, keeps its key's words.
const metricWords = (metric: string): string =>
  Object.hasOwn(CLARIFICATION_FIGURES, metric) ? CLARIFICATION_FIGURES[metric]!.label.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase()) : metric.replaceAll("_", " ");

export function stepLabel(name: AgentTool, args: JsonObject, who: string): string {
  return STEP_LABELS[name](args, who || "a company");
}

function keysOf<K extends string>(value: JsonValue | undefined, table: Readonly<Record<K, unknown>>): K[] {
  return Array.isArray(value) ? [...new Set(value.filter((key): key is K => typeof key === "string" && Object.hasOwn(table, key)))] : [];
}

async function inStep<T>(emit: ChatTurnEmit, step: PlanStep, run: () => Promise<T>, ok: (done: T) => boolean = () => true): Promise<T> {
  emit("tool.started", step);
  let done: T;
  try {
    done = await run();
  } catch (reason) {
    emit("tool.completed", { ...step, status: "error" });
    throw reason;
  }
  emit("tool.completed", { ...step, status: ok(done) ? "ok" : "error" });
  return done;
}

export function stopNotes(loop: Pick<ToolLoopResult, "stop" | "steps">, who: (args: JsonObject) => string): string[] {
  const unread = (calls: ReadonlyArray<LlmToolCall>, why: string) => calls.map((call) => {
    const whom = who(call.arguments);
    return `${Object.hasOwn(TOPIC, call.name) ? TOPIC[call.name] : "A read"}${whom ? ` for ${whom}` : ""} went unread, as ${why}.`;
  });
  switch (loop.stop) {
    case "final":
      return [];
    case "step_cap":
      return [UNFINISHED.step_cap];
    case "truncated": {
      const calls = loop.steps.at(-1)?.reply.toolCalls ?? [];
      return calls.length === 0 ? [UNFINISHED.truncated] : unread(calls, "the reading was cut off");
    }
    case "budget":
      return unread(loop.steps.flatMap((step) => step.results).filter((result) => result.outcome === "refused" && result.content.startsWith("refused (budget_exceeded)")).map((result) => result.call), "the turn reached its limit of reads");
  }
}

const issuerOf = (subject: RequestedSubject) => (subject.resolution as { subject_ref: FinancialSubjectRef }).subject_ref.id.toLowerCase();

function companyEntry(subject: RequestedSubject, carried: ReadonlyArray<string>, labelOf: (issuer: string) => string): JsonObject {
  const issuer = issuerOf(subject);
  return { label: labelOf(issuer), subject_ref: { kind: "issuer", id: issuer }, ...(carried.includes(subject.mention) ? { carried_from_previous_answer: true } : {}) };
}

type CertifiedAsk = Readonly<{ subjects: ReadonlyArray<string>; choice: PlanChoice; question: string; fingerprint: string }>;

const PERIOD_KINDS = new Set(["latest", "fiscal_year", "fiscal_quarter"]);
const QUARTERS = new Set(["Q1", "Q2", "Q3", "Q4"]);

const ASKABLE_FIGURES: Readonly<Record<string, unknown>> = { ...ENGINE_READS_BY_CATALOG_METRIC, ...INCOME_LINE_READS };

export function certifiedAsk(args: JsonObject, known: ReadonlyMap<string, RequestedSubject>, incomeLines: ReadonlyArray<string> = []): CertifiedAsk | { invalid: string } {
  const refs = args.subject_refs;
  if (!Array.isArray(refs) || refs.length === 0) return { invalid: "subject_refs names the companies, as the prompt lists them" };
  const subjects = refs.map((ref) => (isRecord(ref) && ref.kind === "issuer" && typeof ref.id === "string" ? ref.id.toLowerCase() : null));
  if (subjects.some((issuer) => issuer === null || !known.has(issuer))) return { invalid: UNKNOWN_COMPANY };
  const question = typeof args.question === "string" ? args.question.trim() : "";
  if (question === "") return { invalid: "question says the ask in one sentence" };
  const metrics = args.metrics;
  if (metrics !== undefined && !(Array.isArray(metrics) && metrics.length > 0 && metrics.every((metric) => typeof metric === "string" && Object.hasOwn(ASKABLE_FIGURES, metric)))) {
    return { invalid: `metrics are among ${Object.keys(ASKABLE_FIGURES).join(", ")}` };
  }
  const period = readPeriod(args.period);
  if (period === null) return { invalid: "period is latest, a fiscal_year with its year, or a fiscal_quarter with its quarter" };
  const companies = [...new Set(subjects as string[])];
  const named = metrics === undefined ? null : [...new Set(metrics as string[])].sort();
  const statement = named?.length === 1 && named[0] === "income_statement";
  const kept = named !== null && !(statement && incomeLines.length > 0) ? named : null;
  const choice: PlanChoice = kept ? { kind: "kept_figures", metrics: kept, period } : { kind: "planner" };
  const plannerMayRead = named === null || statement;
  const asked = plannerMayRead ? { metrics: named, question: question.toLowerCase().replace(/\s+/g, " ") } : { metrics: named };
  const fingerprint = createHash("sha256").update(JSON.stringify({ companies: [...companies].sort(), period, ...asked })).digest("hex").slice(0, 16);
  return { subjects: companies, choice, question: kept ? question : plannerQuestion(question, period), fingerprint };
}

function plannerQuestion(question: string, period: ReadPeriod): string {
  const words = periodWords(period);
  return words === null ? question : `${question} (for ${words})`;
}

function periodWords(period: ReadPeriod): string | null {
  switch (period.kind) {
    case "latest":
      return period.period === null ? null : period.period === "quarter" ? "the latest fiscal quarter" : "the latest fiscal year";
    case "fiscal_year":
      return `fiscal year ${period.fiscal_year}`;
    case "fiscal_quarter":
      return period.fiscal_year === null ? `the latest ${period.fiscal_period}` : `${period.fiscal_period} of fiscal year ${period.fiscal_year}`;
  }
}

function readPeriod(value: JsonValue | undefined): ReadPeriod | null {
  if (value === undefined) return LATEST;
  if (!isRecord(value) || typeof value.kind !== "string" || !PERIOD_KINDS.has(value.kind)) return null;
  const year = typeof value.fiscal_year === "number" && Number.isInteger(value.fiscal_year) ? value.fiscal_year : null;
  if (value.kind === "latest") return value.period === "quarter" || value.period === "fiscal_year" ? { kind: "latest", period: value.period } : LATEST;
  if (value.kind === "fiscal_year") return year === null ? null : { kind: "fiscal_year", fiscal_year: year };
  return typeof value.fiscal_period === "string" && QUARTERS.has(value.fiscal_period)
    ? { kind: "fiscal_quarter", fiscal_period: value.fiscal_period as "Q1" | "Q2" | "Q3" | "Q4", fiscal_year: year }
    : null;
}

async function certifiedOutput(
  tool: CertifyingTool | typeof SHEET,
  outcome: CertifiedFinancials,
  who: string,
  keep: (published: Published) => Promise<JsonObject>,
  notes: string[],
): Promise<ToolLoopOutput> {
  const output = (status: string, fields: JsonObject = {}): ToolLoopOutput => ({ content: JSON.stringify({ tool, status, ...fields }) });
  switch (outcome.status) {
    case "published":
      return output("published", { run_id: outcome.run_id, ...(await keep(outcome)) });
    case "existing":
      notes.push(`${who}: these figures were computed in an earlier attempt of this turn and cannot be shown again.`);
      return output("existing", { run_id: outcome.run_id });
    case "clarification": {
      const figures = catalogChoices(outcome.clarification);
      notes.push(figures.length > 0
        ? `${who}: the figures were not computed, as the request names no one figure; ask again for ${figures.length < 2 ? figures[0] : `${figures.slice(0, -1).join(", ")} or ${figures.at(-1)}`}.`
        : `${who}: the figures were not computed, as the request could not be planned as asked.`);
      return output("clarification", { kind: outcome.clarification.kind, ...(figures.length > 0 ? { choices: figures } : {}) });
    }
    case "declined":
    case "gap":
      notes.push(`${who}: ${chatGapText(outcome.reason)}`);
      return output(outcome.status, { reason: outcome.reason });
  }
}

function catalogChoices(clarification: Clarification): string[] {
  return clarification.kind === "metric" ? clarification.choices.map((choice) => choice.label) : [];
}

const FINDINGS_ARGUMENTS = new Set(["subject_ref", "query"]);

export function findingsAsk(args: JsonObject, known: ReadonlyMap<string, RequestedSubject>): CertifiedAsk | { invalid: string } {
  const unread = Object.keys(args).filter((key) => !FINDINGS_ARGUMENTS.has(key));
  if (unread.length > 0) return { invalid: `${unread.join(", ")} not supported` };
  const ref = args.subject_ref;
  const issuer = isRecord(ref) && ref.kind === "issuer" && typeof ref.id === "string" ? ref.id.toLowerCase() : null;
  if (issuer === null || !known.has(issuer)) return { invalid: UNKNOWN_COMPANY };
  return { subjects: [issuer], choice: { kind: "findings" }, question: "Standout findings in the company's own history", fingerprint: `findings:${issuer}` };
}

const PRICE_ARGUMENTS = new Set(["subject_refs", "period", "query"]);

export function priceAsk(args: JsonObject, known: ReadonlyMap<string, RequestedSubject>): { issuers: string[]; period: PricePeriod } | { invalid: string } {
  const unread = Object.keys(args).filter((key) => !PRICE_ARGUMENTS.has(key));
  if (unread.length > 0) return { invalid: `${unread.join(", ")} not supported` };
  const refs = args.subject_refs;
  if (!Array.isArray(refs) || refs.length === 0 || refs.length > MAX_TURN_SUBJECTS) return { invalid: `subject_refs names one to ${MAX_TURN_SUBJECTS} companies, as the prompt lists them` };
  const issuers = refs.map((ref) => (isRecord(ref) && ref.kind === "issuer" && typeof ref.id === "string" ? ref.id.toLowerCase() : null));
  if (issuers.some((issuer) => issuer === null || !known.has(issuer))) return { invalid: UNKNOWN_COMPANY };
  if (!isPricePeriod(args.period)) return { invalid: `period is ${PRICE_PERIODS.join(", ")}` };
  return { issuers: [...new Set(issuers as string[])], period: args.period };
}

function invalid(tool: string, reason: string): ToolLoopOutput {
  return { content: JSON.stringify({ tool, status: "invalid_arguments", reason }), isError: true };
}

const isFailure = (result: AnalystToolResult) => result.status === "invalid_arguments" || result.status === "no_subject" || result.status === "unavailable";

function readSummary(result: AnalystToolResult): JsonObject {
  const base = { tool: result.tool, status: result.status, ...("reason" in result ? { reason: result.reason } : {}) };
  if ("reads" in result) {
    return {
      ...base,
      truncated: result.truncated,
      ...(result.status === "ok" ? { claims: result.claims.map((claim) => ({ filer: claim.filer_label, predicate: claim.predicate, text: claim.text_canonical })) } : {}),
      unread_items: result.reads.filter((read) => read.state !== "read" || read.newer_unread !== null).map((read) => ({ filer: read.filer_label, item: read.item, state: read.state })),
      no_filing: result.no_filing.map((issuer) => issuer.label),
    };
  }
  if (result.tool === "get_peer_set" && result.status === "ok") {
    return { ...base, company: result.company, industry: result.industry, peers: result.peers.map((peer) => ({ label: peer.label, subject_ref: { kind: "issuer", id: peer.issuer_id.toLowerCase() } })) };
  }
  if (result.tool === "get_analyst_consensus" && result.status === "ok") {
    return { ...base, company: result.company, captured_on: result.captured_on, values: result.values.map((value) => ({ label: value.label, value: value.raw_value, unit: value.unit, fiscal_period: value.fiscal_period })) };
  }
  if (result.tool === "get_non_gaap_history" && result.status === "ok") {
    return {
      ...base,
      company: result.company,
      quarters: result.quarters.map((quarter) => ({
        quarter_end: quarter.quarter_end,
        reconciled: quarter.reconciled,
        eps_spread: quarter.eps?.spread ?? null,
        operating_margin_spread_pp: quarter.operating_margin?.spread.value ?? null,
        sbc_share_of_non_gaap_net_income_pct: quarter.sbc?.share_pct ?? null,
      })),
      add_backs: result.categories.map((category) => ({ label: category.label, quarters: category.quarters, of: category.of, recurring: category.recurring })),
    };
  }
  if (result.tool === "get_segments" && result.status === "ok") {
    return {
      ...base,
      company: result.company,
      segments: result.segments.map(({ segment, fiscal_year, fiscal_period, value, currency }) => ({ segment, fiscal_year, fiscal_period, value, currency })),
    };
  }
  return base;
}

export function statusNote(result: AnalystToolResult, who: string, competitor = false): string | null {
  switch (result.status) {
    case "no_business_claims":
      return `${who}: its latest 10-K's business section (Item 1) was read in full and states no business claims.`;
    case "no_claims":
      return competitor
        ? `${who}: no other company's 10-K on file names it as a competitor.`
        : `${who}: the 10-K items read in full state no claims of the kind asked for.`;
    case "no_peers":
      return `${who}: no industry peers are on file (${result.reason === "no_industry" ? "no source gives its industry" : "no other company shares its industry"}).`;
    case "no_consensus":
      return `${who}: no analyst consensus captured in the 7 days to the cutoff is on file.`;
    case "no_releases":
      return `${who}: no earnings release read for its GAAP to non-GAAP reconciliation is on file.`;
    case "no_segments":
      return `${who}: no segment revenue is on file.`;
    case "unavailable":
      return `${who}: the stored sources could not be read just now, so this says nothing about what is on file.`;
    case "incomplete_read":
    case "ok":
      if (result.tool === "get_non_gaap_history") {
        return result.undated === 0 ? null : `${who}: ${result.undated} stored earnings release${result.undated === 1 ? "" : "s"} could not be dated to a quarter, so ${result.undated === 1 ? "its reconciliation is" : "their reconciliations are"} not shown.`;
      }
      return "truncated" in result && result.truncated ? `${who}: a read limit left some 10-K filers or claims out.` : null;
    default:
      return null;
  }
}

function lowercasedRefs(args: JsonObject): Readonly<Record<string, JsonValue>> {
  const lower = (ref: JsonValue): JsonValue => (isRecord(ref) && typeof ref.id === "string" ? { ...ref, id: ref.id.toLowerCase() } : ref);
  return {
    ...args,
    ...(args.subject_ref === undefined ? {} : { subject_ref: lower(args.subject_ref) }),
    ...(Array.isArray(args.subject_refs) ? { subject_refs: args.subject_refs.map(lower) } : {}),
  };
}

function argIssuers(args: JsonObject): string[] {
  const refs = Array.isArray(args.subject_refs) ? args.subject_refs : [args.subject_ref];
  return refs.flatMap((ref) => (isRecord(ref) && typeof ref.id === "string" ? [ref.id.toLowerCase()] : []));
}

function statusOf(content: string): string {
  try {
    const parsed: unknown = JSON.parse(content);
    return isRecord(parsed) && typeof parsed.status === "string" ? parsed.status : "unknown";
  } catch {
    return "unknown";
  }
}

const UNWRITTEN: Pick<AnsweredTurn, "assertions" | "blocks" | "without"> = { assertions: null, blocks: [], without: () => ({ blocks: [] }) };

const rendered = (block: Record<string, unknown>) => Array.isArray(block.commentary) && block.commentary.length > 0;
// Checked prose is shown as its segments, with no commentary parts.
const hasSegments = (block: Record<string, unknown>) => Array.isArray(block.segments) && block.segments.length > 0;

// The sources of the claims an answer cites by packet id that have no claim row to seal.
function citedSources(ids: ReadonlyArray<string>, packet: EvidencePacket): ReadonlyArray<string> {
  const cited = new Set(ids);
  return packet.claims.filter((claim) => cited.has(claim.id) && !isUuid(claim.claim_id) && isUuid(claim.source_id))
    .flatMap((claim) => claimSources(claim).map((source) => source.source_id).filter(isUuid));
}

function withRefs(
  block: Record<string, unknown>,
  claims: ReadonlyArray<{ claim_id: string; document_id: string; source_id: string }>,
  sources: ReadonlyArray<string>,
): Record<string, unknown> {
  // A claim a figure reads is cited as its quote is (#800).
  const refs = (Array.isArray(block.segments) ? block.segments : []).flatMap(segmentRefs);
  const quoted = new Set(refs.flatMap((segment) => (segment.ref_kind === "claim" && typeof segment.ref_id === "string" ? [segment.ref_id] : [])));
  const used = claims.filter((claim) => quoted.has(claim.claim_id));
  const own = Array.isArray(block.source_refs) ? block.source_refs.filter((id): id is string => typeof id === "string") : [];
  return {
    ...block,
    source_refs: [...new Set([...own, ...used.map((claim) => claim.source_id), ...sources])],
    claim_refs: [...new Set(used.map((claim) => claim.claim_id))],
    document_refs: [...new Set(used.map((claim) => claim.document_id))],
  };
}
