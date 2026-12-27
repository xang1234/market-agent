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
import { LlmProviderError, LlmRouterError, type ControlledRouter, type LlmChatRequest, type LlmMessage, type LlmReasoningLevel, type LlmRouterResult, type LlmTool, type LlmToolCall } from "../../llm/src/router.ts";
import { runToolLoop, type ToolLoopPolicy, type ToolLoopResult } from "../../llm/src/tool-loop.ts";
import { isPricePeriod, PERIOD_WORDS, PRICE_PERIODS, type PricePeriod } from "../../market/src/ytd-window.ts";
import type { HydratedSubjectHandoff } from "../../resolver/src/flow.ts";
import { isDatabaseError } from "../../shared/src/database-error.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import type { JsonObject, JsonValue } from "../../shared/src/json.ts";
import { isUuid } from "./chat-ids.ts";
import { buildDossierRichTextBlock, chartSeriesRefs, dossierAnswerBlockId, materialDrifts, resolveDossierCitations, type MaterialDrift } from "./citation-resolver.ts";
import {
  ANALYST_AGENT_BUNDLE_ID,
  labelList,
  MAX_TURN_SUBJECTS,
  type ChatAnalystAgent,
  type ChatAnalystAnswer,
  type ChatAnalystToolCall,
  type ChatTurnEmit,
  type ChatTurnRunContext,
  type DroppedClaims,
} from "./coordinator.ts";
import { buildDossierVisualBlocks } from "./dossier-visuals.ts";
import { extendTurnDossier, numericOf, renderComparisonMarkdown, renderDossierMarkdown, type ClaimRow, type CompanyDossier, type DerivedEntry, type DerivedProvenance, type DossierUnit, type SegmentFactRow, type TurnDossier, type Unnumbered } from "./dossier.ts";
import {
  CATALYST_LIMIT,
  CATALYST_LOOKBACK_DAYS,
  loadCompanyReads,
  loadIssuerEvents,
  loadIssuerGuidance,
  loadIssuerHolders,
  loadIssuerInsiders,
  loadIssuerProfiles,
  loadIssuerSegments,
  loadRecentCatalysts,
  loadStoredFilings,
  loadTurnDossier,
  searchFilingClaims,
  searchIssuerDocuments,
  type IssuerRead,
} from "./dossier-loaders.ts";
import type { ObjectStore } from "../../evidence/src/object-store.ts";
import { FILING_FORMS, FILING_SECTION_NAMES, FILING_SECTIONS, filingDisclosures, readFilingText, searchFilingTexts, type FilingForm, type FilingSectionName, type FilingText, type StoredFiling } from "./filing-text.ts";
import { liveProse } from "./live-prose.ts";
import { auditAnswerProse, knownFigures, type AuditFailure } from "./prose-audit.ts";
import { structuredRefsFromHandoff } from "./local-runtime-structured.ts";
import { loadPricePerformance, perfDisclosureBlocks, priceFigures, requestedListingsOf } from "./perf-block.ts";
import type { ResearchScope } from "./research-scope.ts";
import type { ChatResolvedSubjectPreResolution, ChatSubjectPreResolution } from "./subjects.ts";
import type { ConversationMessage } from "./thread-context.ts";
import type { TurnHydrator } from "./turn-hydration.ts";
import { TurnDeadline, withTurnDeadline } from "./turn-deadline.ts";
import { baseRateDisclosure, computeValuation, REQUIRED_RETURN, VALUATION_MODEL_VERSION, VALUATION_TOOL, type DeclinedScenario, type Scenario, type ValuationRequest, type ValuationToolResult } from "./valuation-tool.ts";
import { DRIVER_MODEL_TOOL, runDriverModelTool, tagDriverModel, type DossierDriverModelRequest } from "./driver-model.ts";
import { buildPeerCompSheet, PEER_COMP_SHEET_TOOL, renderPeerCompSheetMarkdown, tagPeerCompSheet, type PeerCompSheetOptions } from "./peer-comp-sheet.ts";
import { POD_IC_INSTRUCTIONS, POD_IC_MAX_STEPS, POD_IC_TOOLS_EXTRA, POD_IC_TURN_MS } from "./pod-ic-mode.ts";

export type CachedAnalystDeps = Readonly<{
  // The dossier's and the tools' reads: a pg Pool reads a turn's sections in parallel (dossier-loaders.ts).
  db: () => QueryExecutor;
  resolveMention: (mention: string) => Promise<ChatSubjectPreResolution>;
  researchScope?: (context: ChatTurnRunContext) => Promise<ResearchScope>;
  hydrate?: TurnHydrator;
  router: () => Promise<ControlledRouter | null>;
  asOf: () => string;
  // The frozen data modes' prices, charted whatever their age (perf-block.ts).
  frozenPrices?: boolean;
  conversation?: (threadId: string) => Promise<ReadonlyArray<ConversationMessage>>;
  logToolCalls?: (threadId: string, calls: ReadonlyArray<ChatAnalystToolCall>) => Promise<void>;
  reasoning?: () => LlmReasoningLevel;
  turnMs?: number;
  // The evidence object store holding stored filings' bytes; null when chat has none, so filing text is unread and says so.
  objectStore?: ObjectStore | null;
}>;

export const ANALYST_REASONING_LEVELS: ReadonlyArray<LlmReasoningLevel> = Object.freeze(["off", "minimal", "low", "medium", "high"]);

export function resolveAnalystReasoning(env: Record<string, string | undefined> = process.env): LlmReasoningLevel {
  const raw = env.CHAT_ANALYST_REASONING?.trim().toLowerCase();
  if (!raw) return "medium";
  if ((ANALYST_REASONING_LEVELS as ReadonlyArray<string>).includes(raw)) return raw as LlmReasoningLevel;
  throw new Error(`CHAT_ANALYST_REASONING must be one of ${ANALYST_REASONING_LEVELS.join(", ")} (got ${JSON.stringify(env.CHAT_ANALYST_REASONING)})`);
}

const MAX_STEPS = 5;
const LOCAL_READS = 24;
const TURN_MS = 90_000;
const CLAIM_PREDICATES = ["business.description", "business.products", "business.customers", "business.competition", "risk.factor"];
// The turn's companies plus the ones the model adds, so a peer read stays bounded.
const MAX_DOSSIER_COMPANIES = 8;
const PEERS_SHOWN = 5;
const DOSSIER_TOOL = "load_company_dossier";

type Block = Record<string, unknown>;
type Named = Readonly<{ issuer_id: string; label: string; listing_id?: string }>;
// A tool's answer to the model, and the status its logged call keeps; `logged`, when given, is the whole result the log hashes.
type ToolAnswer = Readonly<{ status: string; content: string; logged?: JsonObject }>;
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
  return (context) => {
    const deadlineMs = deps.turnMs ?? (context.mode === "pod_ic" ? POD_IC_TURN_MS : TURN_MS);
    return withTurnDeadline(deadlineMs, (signal) => analystTurn(deps, context, signal));
  };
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
  // The turn's mode is what the user asked for (ADR 0007): the question's words never switch it.
  const podIc = context.mode === "pod_ic";
  const question = context.userIntent ?? "";
  const routing = deps.router();
  void routing.catch(() => {});
  const companies = await raceSignal(signal, turnCompanies(deps, context));
  if (companies.named.length === 0) return null;
  // The conversation and the prior scope are read while the filings load and the model answers.
  const conversation = deps.conversation?.(context.threadId) ?? Promise.resolve([]);
  void conversation.catch(() => {});
  const scoping = deps.researchScope?.(context);
  void scoping?.catch(() => {});
  checkSignal(signal);
  const router = await raceSignal(signal, routing);
  if (!router) throw new Error("no analyst model is configured (AGENT_LITELLM_MODEL, else LITELLM_MODEL)");

  const turnId = context.turnId ?? context.runId;
  const listings = requestedListingsOf(companies.resolved);
  const listingIds: Record<string, string> = {};
  for (const [issuerId, entry] of listings) listingIds[issuerId] = entry.listing_id;
  const loading = deps.hydrate
    ? await raceSignal(signal, deps.hydrate(companies.named.map((company) => ({ ...company, listing_id: listings.get(company.issuer_id)?.listing_id })), { emit: context.emit, turnId }))
      .catch((reason: unknown) => {
        if (reason instanceof TurnDeadline || signal.aborted) throw reason;
        console.warn("[chat] fetching a company's filings failed; the analyst answers from what is on file", reason);
        return new Set<string>();
      })
    : new Set<string>();
  const stillLoading = companies.named.filter((company) => loading.has(company.issuer_id)).map((company) => company.label);
  const notes = [
    ...(companies.notFound.length === 0 ? [] : [`No company matched ${labelList(companies.notFound)}.`]),
    ...(stillLoading.length === 0 ? [] : [`Filings for ${labelList(stillLoading)} are still loading; ask again in a minute.`]),
  ];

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
    conversation,
  ]));

  checkSignal(signal);
  const turn = turnTools(deps, db, { dossier: initial, read, notes, emit: context.emit, turnId }, signal);
  const answerBlockId = dossierAnswerBlockId(snapshotId);
  // A Pod IC memo streams under its opinion header, dated as the saved block is.
  const prose = context.liveProse ? liveProse(context.emit, answerBlockId, podIc ? () => ({ agent_opinion: true, as_of: turn.asOf() }) : undefined) : null;
  const reasoning = deps.reasoning?.() ?? "medium";
  const maxTokens = reasoning === "medium" || reasoning === "high" ? 16384 : 8192;
  const dossierText = renderDossierMarkdown(initial);
  const instructions = podIc ? POD_IC_INSTRUCTIONS : INSTRUCTIONS;
  const tools = podIc ? POD_IC_TOOLS : TOOLS;
  const maxSteps = podIc ? POD_IC_MAX_STEPS : MAX_STEPS;
  const request = {
    messages: [
      { role: "system", content: `${instructions}\n\n${dossierText}` },
      ...history(earlier, question),
      { role: "user", content: notes.length > 0 ? `${question}\n\nNote for this turn: ${notes.join(" ")}` : question },
    ],
    tools,
    reasoning,
    maxTokens,
    cacheRetention: "short",
  } satisfies LlmChatRequest;
  let loop: ToolLoopResult;
  try {
    loop = await runToolLoop({
      router,
      policy: localReads(LOCAL_READS),
      maxSteps,
      ...(prose ? { onTextDelta: prose.onTextDelta, onTextReset: prose.onTextReset } : {}),
      execute: (call) => step(call.name, stepLabel(call, turn.live()), call.arguments, async () => {
        checkSignal(signal);
        const answer = await raceSignal(signal, turn.run(call));
        return { value: { content: answer.content, ...(ERROR_STATUSES.has(answer.status) ? { isError: true } : {}) }, status: answer.status, result: answer.logged ?? { status: answer.status } };
      }),
      request,
    });
  } catch (reason) {
    if (!(reason instanceof LlmRouterError || reason instanceof LlmProviderError || reason instanceof TurnDeadline)) throw reason;
    console.warn("[chat] the analyst's model failed; the turn is handed on", reason);
    return "model_failed";
  }

  checkSignal(signal);
  const dossier = turn.live();
  // A figure the model restates from what it read this turn is not made up: its dossier, the
  // conversation, and each tool call's arguments and result. An earlier Pod IC memo's figures are
  // the agent's opinion (ADR 0007): only another Pod IC turn may restate them.
  const known = knownFigures([
    dossierText, question, ...earlier.map((message) => (podIc ? message.text : message.withoutOpinion ?? message.text)),
    ...loop.steps.flatMap((taken) => [
      JSON.stringify((taken.reply.toolCalls ?? []).map((item) => ({ name: item.name, arguments: item.arguments }))),
      ...taken.results.map((result) => result.content),
    ]),
  ]);
  const audit = (draft: string): AnswerFailure[] => {
    if (!draft) return [];
    const resolved = resolveDossierCitations(draft, dossier);
    return [...auditAnswerProse({ markdown: draft, dossier, resolved, known }), ...materialDrifts(draft, resolved, dossier)];
  };
  // A loop stopped at its step cap last asked for tools, so its text is no answer.
  const draft = loop.stop === "step_cap" ? "" : loop.steps.at(-1)?.reply.text.trim() ?? "";
  let answer = { written: draft, truncated: loop.stop === "truncated", failures: audit(draft), by: loop.steps.at(-1)?.reply.deployment, steps: loop.steps };
  if (answer.failures.length > 0) {
    // Clear the failed draft from the live stream immediately, buffer the repair response,
    // and only emit repaired prose once the audit passes with zero failures.
    prose?.onTextReset();
    const reply = await repairDraft(router, { ...request, messages: loop.messages }, answer.failures, signal);
    if (reply !== null) {
      const steps = [...loop.steps, { reply, results: [] }];
      const text = reply.text.trim();
      if (text && !reply.truncated && !reply.toolCalls?.length) {
        const failures = audit(text);
        answer = { written: text, truncated: false, failures, by: reply.deployment, steps };
        if (failures.length === 0) prose?.onTextDelta(text);
      } else {
        answer = { ...answer, steps };
      }
    }
  }

  checkSignal(signal);
  const toolCalls = logged();
  const allLoading = [...new Set([...stillLoading, ...turn.stillLoading()])];
  const finalNotes = [
    ...(companies.notFound.length === 0 ? [] : [`No company matched ${labelList(companies.notFound)}.`]),
    ...(allLoading.length === 0 ? [] : [`Filings for ${labelList(allLoading)} are still loading; ask again in a minute.`]),
  ];
  const finalAsOf = turn.asOf();
  const { written } = answer;
  const fallback = answer.truncated ? TRUNCATED_EMPTY : UNFINISHED;
  const markdown = [written || fallback, ...(answer.truncated && written ? [CUT_OFF] : []), ...finalNotes.map((note) => `_${note}_`)].join("\n\n");
  const charts = shippedCharts(dossier, turn.charts(), markdown, question);
  const readCalls = toolCalls.filter((entry) => entry.status === "ok").map((entry) => entry.tool_call_id);
  const charted = chartSeriesRefs(charts);
  const namedIssuerIds = new Set(companies.named.map((company) => company.issuer_id));
  const primarySubjectRefs = companies.named.map((company) => ({ kind: "issuer", id: company.issuer_id }));
  const blocksOf = (dropped?: DroppedClaims) => {
    const built = buildDossierRichTextBlock({ snapshot_id: snapshotId, as_of: finalAsOf, markdown, dossier, subject_refs: primarySubjectRefs, ...(dropped ? { dropped } : {}), includeSeriesRefs: charted, tool_call_ids: readCalls });
    if (dropped === undefined && built.warnings.length > 0) {
      console.warn("[chat] citation resolver warnings", { turn_id: turnId, snapshot_id: snapshotId, warnings: built.warnings });
    }
    // A Pod IC memo is the agent's opinion (ADR 0007): its own block, never labelled verified.
    const prose = podIc ? { ...built.block, agent_opinion: true } : built.block;
    // An unfinished turn shows its notice alone, and non-financial answers (no cited fact/series and no chart) omit KPI strips.
    const citesNumeric = charted.size > 0 || (Array.isArray(prose.segments) && prose.segments.some((segment) => {
      const s = segment as Record<string, unknown>;
      return s.type === "ref" && (s.ref_kind === "fact" || s.ref_kind === "series");
    }));
    const visuals = written && citesNumeric
      ? buildDossierVisualBlocks({ dossier, snapshot_id: snapshotId, as_of: finalAsOf, prose, charted, namedIssuerIds })
      : [];
    return [prose, ...visuals, ...charts, ...perfDisclosureBlocks(...charts)];
  };
  if (deps.logToolCalls) await raceSignal(signal, deps.logToolCalls(context.threadId, toolCalls));

  checkSignal(signal);
  const scope = scoping
    ? await raceSignal(signal, scoping)
      .catch((reason: unknown) => {
        if (reason instanceof TurnDeadline || signal.aborted || !isDatabaseError(reason)) throw reason;
        console.warn("[chat] research scope unavailable; saving the analyst's answer without it", reason);
        return undefined;
      })
    : undefined;
  checkSignal(signal);
  const last = answer.by;
  return {
    snapshot_id: snapshotId,
    // A figure the audit still flags after the one repair fails the turn: strict mode saves nothing.
    verification: answer.failures.length === 0 ? { ok: true } : { ok: false, failures: answer.failures },
    tool_calls: toolCalls,
    blocks: blocksOf(),
    without: (dropped) => ({ blocks: blocksOf(dropped) }),
    ...(prose?.began() ? { streamed_block_id: answerBlockId } : {}),
    ...(last ? { answered_by: `${last.channel}/${last.model}` } : {}),
    answer_usage: answerUsage(answer.steps),
    // Keep research_scope.companies focused on the primary companies the user asked about,
    // so mid-turn auto-fetched peers do not leak into subsequent turns.
    ...(scope ? { research_scope: { ...scope, companies: companies.named.map((company) => ({ issuer_id: company.issuer_id, label: company.label })) } } : {}),
  };
}

type TurnCompanies = Readonly<{ named: ReadonlyArray<Named>; resolved: ReadonlyArray<ChatResolvedSubjectPreResolution>; notFound: ReadonlyArray<string> }>;

async function turnCompanies(deps: CachedAnalystDeps, context: ChatTurnRunContext): Promise<TurnCompanies> {
  const preset = context.subjectPreResolutions ?? [];
  const named = await Promise.all(preset.map(async (subject) => {
    const issuer = issuerInHandoff(subject.subject_ref, subject.handoff) ?? await issuerOf(deps.db(), subject.subject_ref);
    return issuer === null ? [] : [{ issuer_id: issuer, label: subject.handoff?.display_labels?.ticker ?? subject.display_label }];
  }));
  return { named: distinctIssuers(named.flat()), resolved: preset, notFound: context.unresolvedMentions ?? [] };
}

// A listing's or an instrument's issuer (an ISIN resolves to its instrument).
const ISSUER_OF = new Map([
  ["listing", `select i.issuer_id::text as issuer_id from listings l join instruments i on i.instrument_id = l.instrument_id where l.listing_id = $1::uuid`],
  ["instrument", `select issuer_id::text as issuer_id from instruments where instrument_id = $1::uuid`],
]);

async function issuerOf(db: QueryExecutor, ref: Readonly<{ kind: string; id: string }>): Promise<string | null> {
  if (ref.kind === "issuer") return ref.id.toLowerCase();
  const sql = ISSUER_OF.get(ref.kind);
  if (sql === undefined) return null;
  const { rows } = await db.query<{ issuer_id: string }>(sql, [ref.id]);
  return rows[0]?.issuer_id.toLowerCase() ?? null;
}

// The issuer the resolver's hydrated handoff names for a listing or instrument, which saves reading it again.
function issuerInHandoff(ref: Readonly<{ kind: string }>, handoff: HydratedSubjectHandoff | undefined): string | null {
  if (!ISSUER_OF.has(ref.kind) || handoff?.context === undefined) return null;
  return structuredRefsFromHandoff(handoff).issuer?.id.toLowerCase() ?? null;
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
  const slots: Array<ChatAnalystToolCall | null> = [];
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
  "- On an investment, valuation or comparison question, lead with a clear **Verdict / Trade-off** in the first lines. On a comparison, say what has to be true to choose one company over the other: \"Choose A over B if you believe X; choose B if you believe Y.\" State your conviction and why.",
  "- A pure factual lookup (specific figures, dates or filing disclosures, with no buy/pass decision, valuation stance or comparison asked) gets a direct answer with cited figures: no **Verdict / Trade-off** and no bull or bear case.",
  "- When missing inputs (withheld debt, FCF at or below zero, no share count) leave a multiple or the reverse DCF uncomputed, abstain from a valuation call: name each missing input, never estimate the multiple or treat net income as FCF, and state the decision rule, what would make you buy and what would make you pass, once they arrive.",
  "- When only an approximate valuation is on file, use it, call it approximate, and judge on the end with debt counted at its widest. If that end is not computed, say the valuation is incomplete and name the open line, rather than reading the narrower end as the answer. If that end is marked loose (at most total liabilities), it decides nothing: say the Call is undecided, never PASS on that end, and do not read the narrower end as the answer.",
  "- On every investment, valuation or comparison answer, cite at least one active warning on file: a dossier flag or warning (implied perpetual growth above the 4% long-run cap, a multiple flag, a fiscal-calendar mismatch), a 10-K risk claim, or a guidance miss.",
  "- **What the price implies**: ground valuation in the reverse DCF, the FCF growth today's price requires, set against the base rate of five-year FCF growth at that revenue scale, and in EV/FCF, EV/EBIT and P/E. Call compute_valuation whenever the question asks for custom exit multiples, a hurdle rate, scenario sensitivities, or a Call on one or more stocks.",
  "- **Business & earnings quality**, whenever on file: FCF conversion, SBC as a share of FCF, GAAP versus non-GAAP add-backs, segment concentration, the guidance beat/miss record, net cash or debt, Form 4 insider buys and sells, 13F holders, and 8-K events.",
  "- **Bull case, bear case, and falsifiers**: give each case its own falsifier, the concrete metric, margin or filing event that would prove the bull wrong and, separately, the one that would prove the bear wrong. Never restate a bull risk as the bear's falsifier.",
  "- When companies' fiscal years or quarters end months apart, say so wherever you compare their periods.",
  "",
  "Fact integrity:",
  "- Never invent a figure, date or claim. Every number comes from the dossier or a tool result.",
  "- Put the dossier tag right after every figure you cite: `$62.1B [F1]`, `74.4% [D4]`, `+5.8% [P1]`. Write the figure as the dossier shows it, rounded no further than one decimal place.",
  "- A valuation rerun returns a tag beside each figure it computes (required_growth_tag, base_rate_tag, terminal_growth_tag, value_per_share_tag, margin_of_safety_tag). Cite every scenario figure from a rerun with its own tag, as the rerun shows it: `$93.21 per share [D12]`.",
  "- Cite a stored claim inline at the end of a qualitative paraphrase (\"Export controls drove inventory charges in Q2 FY2025 [C1].\"), or quote it verbatim at a sentence boundary (\"Management said: [C1]\") when the claim's exact wording or figure matters. Never use a claim tag as a noun or the object of a preposition (\"in [C1]\").",
  "- Use only tags the dossier or a tool result gave you. When something is not on file, say so plainly in one sentence instead of estimating it.",
  "- A filing passage carries no tag: quote it verbatim in quotation marks and name its form, filing date and section.",
  "- Keep cited facts apart from your judgment: label assumptions and inferences as yours.",
  "- Never name a tool or function (compute_valuation, get_segments, get_recent_catalysts and the like) or say you ran or did not run one. Name the investor concept instead: the reverse DCF, the segment breakdown, recent filings and catalysts.",
  "",
  "Tools: the dossier below already holds each named company's financials, valuation, segments, price performance, guidance record, non-GAAP history, insider trades, 13F holders, 8-K events, 10-K claims and consensus. When it holds what the question needs, answer at once without calling a tool. Otherwise call tools, several in one step when you can: get_company_dossier adds a company (a peer, a competitor) with its own tags; get_peer_set lists industry peers; get_price_performance charts week, month or year-to-date returns; search_filings finds filings, quotable 10-K claims and verbatim passages of the latest stored 10-K and 10-Q; get_filing_disclosures reads the latest 10-K's footnote topics and risk-factor changes; get_recent_catalysts reads the latest earnings commentary, guidance changes, 10-Q and 8-K claims, corporate events, press releases, transcripts and news, with tags to quote; compute_valuation reruns the reverse DCF and value-per-share grid. You have at most four rounds of tool calls before you must answer.",
].join("\n");

// What fails a draft: a figure its prose misstates (prose-audit.ts), or one whose size drifted from its tag (citation-resolver.ts).
type AnswerFailure = AuditFailure | MaterialDrift;

// How a rerun's tag labels name the share change it applied (valuation-tool.ts, ShareChange).
const SHARE_CHANGE_BASIS = { stated: "as stated", judgment: "last fiscal year's SBC / market cap, judgment", not_on_file: "SBC not on file" } as const;

// One more call on the same cached prefix, the draft and what the audit found in it, for a draft
// without those failures. Buffered completely so unverified repair tokens never stream to the reader.
async function repairDraft(
  router: ControlledRouter,
  request: LlmChatRequest,
  failures: ReadonlyArray<AnswerFailure>,
  signal: AbortSignal,
): Promise<LlmRouterResult | null> {
  const note = [
    "Your answer states figures that no tag or source backs:",
    ...failures.map((failure) => `- ${failure.detail}`),
    "Rewrite the whole answer. Give each figure the exact value and tag of the entry it comes from, with that entry's company, period, and matching prose, or say it is your own estimate, or leave it out. Call no tools.",
  ].join("\n");
  try {
    return await raceSignal(signal, router.complete({ ...request, messages: [...request.messages, { role: "user", content: note }] }));
  } catch (reason) {
    if (!(reason instanceof LlmRouterError || reason instanceof LlmProviderError)) throw reason;
    console.warn("[chat] the analyst's repair call failed; the draft keeps its audit failures", reason);
    return null;
  }
}

const UNFINISHED = "The answer could not be finished within the turn's steps. Ask again, more narrowly, in a moment.";
const TRUNCATED_EMPTY = "The answer hit its length limit before any text could be written. Ask again, more narrowly, or for fewer companies.";
const CUT_OFF = "_The answer was cut off at its length limit._";

// ---------------------------------------------------------------------------
// The tools: one list, the same on every call, so the cached prefix never changes.

const company = { type: "string", description: "The company's ticker or name, as the dossier lists it (e.g. NVDA)." };
const companyOnly = { type: "object", properties: { company }, required: ["company"], additionalProperties: false };
const numbers = (description: string) => ({ type: "array", items: { type: "number" }, maxItems: 8, description });

export const TOOLS: ReadonlyArray<LlmTool> = [
  {
    name: VALUATION_TOOL,
    description: `Reruns the reverse DCF and a value-per-share grid on a company's dossier inputs: the FCF growth the price requires at each exit multiple, its base rate, the perpetual growth each exit implies, and value per share with margin of safety over growth rates and exit multiples. Defaults: ${Number(REQUIRED_RETURN) * 100}% required return (the owner's), exits 10x-25x, growth 0%-20%. When total debt is withheld it runs each end of the approximate range, debt at its widest first; each run says its basis and approximate_note.`,
    parameters: {
      type: "object",
      properties: {
        tickers_or_issuers: { type: "array", items: { type: "string" }, minItems: 1, maxItems: MAX_DOSSIER_COMPANIES, description: "Companies in the dossier, by ticker." },
        exit_multiples: numbers("Year-5 exit multiples of FCF, e.g. [15, 20]."),
        required_return: { type: "number", description: "Annual hurdle rate as a fraction: 0.1 is 10%." },
        share_change: { type: "number", minimum: 0, description: "Annual gross share dilution from issuance (such as stock-based compensation) as a fraction compounded over five years, before subtracting any buybacks: 0 is none, 0.02 is 2%/yr issuance. Omitted, it is last fiscal year's stock-based compensation / market cap at the price date (ADR 0006, judgment), or none when that is not on file; each run says the share change it applied and why. Buybacks are paid from the FCF already valued, so never net buybacks against issuance and never pass a negative value." },
        growth_rates: numbers("Annual FCF growth rates as fractions for the grid, e.g. [0, 0.1, 0.2]."),
      },
      required: ["tickers_or_issuers"],
      additionalProperties: false,
    },
  },
  { name: "get_company_dossier", description: "Adds a company (a peer, competitor or other named company) to the dossier and returns its section, with new tags to cite.", parameters: companyOnly },
  {
    name: "get_peer_set",
    description: "Lists a dossier company's industry peers, largest annual revenue first. Add one with get_company_dossier to compare it.",
    parameters: { type: "object", properties: { company, limit: { type: "integer", minimum: 1, maximum: PEERS_SHOWN } }, required: ["company"], additionalProperties: false },
  },
  { name: "get_segments", description: "A company's business-segment revenue and operating income, and its revenue by geographic region, as filed facts known at the cutoff.", parameters: companyOnly },
  { name: "get_guidance_record", description: "A company's guidance against what it then reported, and its hit rate per metric.", parameters: companyOnly },
  { name: "get_non_gaap_history", description: "A company's GAAP to non-GAAP reconciliations over its last 8 quarters: EPS and margin spreads, SBC share, recurring add-backs.", parameters: companyOnly },
  { name: "get_insider_trades", description: "Officers' and directors' open-market buys and sells of $100k or more in the 365 days to the cutoff (Form 4).", parameters: companyOnly },
  { name: "get_institutional_holders", description: "The largest 13F positions of the latest period filed by the cutoff.", parameters: companyOnly },
  { name: "get_material_events", description: "Material events 8-Ks reported in the 365 days to the cutoff, as quotable claims with tags.", parameters: companyOnly },
  {
    name: "get_recent_catalysts",
    description: "A company's catalysts in the days before the cutoff, newest first: earnings-release and management commentary, guidance changes, 10-Q and 8-K claims, corporate events (M&A, product launches, lawsuits, guidance updates), and stored press releases, transcripts and news articles, each quotable claim with a tag and each source with its URL.",
    parameters: {
      type: "object",
      properties: {
        company,
        lookback_days: { type: "integer", minimum: CATALYST_LOOKBACK_DAYS.min, maximum: CATALYST_LOOKBACK_DAYS.max, description: `Days before the cutoff to read; default ${CATALYST_LOOKBACK_DAYS.fallback}.` },
        limit: { type: "integer", minimum: CATALYST_LIMIT.min, maximum: CATALYST_LIMIT.max },
      },
      required: ["company"],
      additionalProperties: false,
    },
  },
  {
    name: "search_filings",
    description: "Searches a company's filings and releases published by the cutoff. With a query: documents whose title holds it, the stored claims from its 10-K, 10-Q and 8-K filings and press releases holding every query word (each with a tag to quote), and passages of the full text of its latest stored 10-K and 10-Q that best answer the query, each quoted verbatim with its form, filing date, section and document id. Without one: its latest filings and its latest 10-K's business, competition, customer and risk claims.",
    parameters: {
      type: "object",
      properties: {
        company,
        query: { type: "string", description: "Words in the filing's title, claim text or full text, e.g. 8-K, customer concentration, debt maturities." },
        section: { type: "string", enum: [...FILING_SECTION_NAMES], description: "With a query: search only this section of the full text." },
        form: { type: "string", enum: [...FILING_FORMS], description: "With a query: search only the latest stored filing of this form; default both." },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
      required: ["company"],
      additionalProperties: false,
    },
  },
  {
    name: "get_filing_disclosures",
    description: "From a company's latest stored 10-K: the footnote passages disclosing debt maturities, leases, revenue disaggregation, customer concentration, contingencies, acquisitions and goodwill, stock compensation and income taxes; and its risk factors against the 10-K before it, as added, removed and materially changed paragraphs. Each quoted verbatim with its form, filing date and document id.",
    parameters: companyOnly,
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

// Pod IC's tools: the factual ones but the valuation rerun, whose grid capitalizes at multiples nothing anchors
// (ADR 0007), then the driver model and the peer comp sheet.
export const POD_IC_TOOLS: ReadonlyArray<LlmTool> = [
  ...TOOLS.filter((tool) => tool.name !== VALUATION_TOOL),
  ...POD_IC_TOOLS_EXTRA,
];

type TurnState = Readonly<{
  dossier: TurnDossier;
  read: Readonly<{ as_of: string; user_id: string; snapshot_id: string; frozen_prices?: boolean }>;
  notes: ReadonlyArray<string>;
  emit: ChatTurnEmit;
  turnId: string;
}>;

const json = (status: string, body: JsonObject = {}): ToolAnswer => ({ status, content: JSON.stringify({ status, ...body }) });
const invalid = (reason: string) => json("invalid_arguments", { reason });
// The filings whose text read failed, each with its cause: what they hold is unknown, never absent.
const readFailures = (texts: ReadonlyArray<FilingText>) => texts.flatMap((text) => (text.kind === "unreadable" && text.failed
  ? [{ form: text.filing.form, filed_on: text.filing.filed_on, document_id: text.filing.document_id, reason: text.reason }]
  : []));
const isOptionalInteger = (value: unknown): value is number | undefined => value === undefined || Number.isInteger(value);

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

// Each figure a valuation rerun shows becomes a [D#] entry on the facts and sources its company's inputs rest on,
// its tag set beside it. The walk runs twice in one order: once to collect the entries, once to place the ids they get.
export function tagValuation(dossier: TurnDossier, result: Extract<ValuationToolResult, { status: "ok" }>): { dossier: TurnDossier; result: JsonObject } {
  const walk = (tag: (entry: Unnumbered<DerivedEntry>) => string) => result.companies.map((company) => {
    const held = companyIn(dossier, company.issuer_id);
    if (company.status !== "ok" || held?.valuation.status !== "ok") return company;
    // An approximate run's figures rest on the approximate inputs, and say which end they are (spec 2026-12-21).
    const certified = company.basis === "certified";
    const provenance = certified ? held.valuation.data.provenance : held.valuation.data.approximate?.provenance;
    if (provenance === undefined) return company;
    const baseRateProvenance = certified ? held.valuation.data.base_rate_provenance ?? provenance : provenance;
    const ends = held.valuation.data.approximate?.end_labels;
    const suffix = certified || !ends ? "" : `, approximate (${company.basis === "approximate_conservative" ? ends.conservative : ends.optimistic})`;
    const period = `at the ${company.price_date} price`;
    const assumptions = `5 years, ${company.required_return} required return, ${company.share_change} a year share change, ${SHARE_CHANGE_BASIS[company.share_change_from.basis]}`;
    const entry = (label: string, entryPeriod: string, value_text: string, numeric_value: string, unit: DossierUnit, formula: string, restsOn: DerivedProvenance = provenance) => tag({
      kind: "derived", company: company.company, issuer_id: company.issuer_id, label: `${label}${suffix}`, period: entryPeriod, value_text, numeric_value, unit,
      formula: `${VALUATION_MODEL_VERSION}: ${formula}`, primary_fact_id: null, ...restsOn,
    });
    const scenario = (row: Scenario | DeclinedScenario, exit: string) => {
      const terminalTag = row.terminal_growth !== undefined && row.terminal_growth_exact !== undefined
        ? {
          terminal_growth_tag: entry(`Perpetual FCF growth the exit multiple implies (exit at ${exit}, ${company.required_return} required return)`, period, row.terminal_growth, row.terminal_growth_exact, "percent",
            `g = (r × X − 1) / (X + 1), X the ${exit} exit multiple and r the ${company.required_return} required return: X = (1 + g) / (r − g) solved for g`),
        }
        : {};
      if ("status" in row) return { ...row, ...terminalTag };
      const rate = row.base_rate;
      return {
        ...row,
        required_growth_tag: entry(`FCF growth the price requires (exit at ${exit}, ${assumptions})`, period, row.required_growth, row.required_growth_exact, "percent", "growth g where value per share at g equals the price"),
        ...(rate.kind === "value"
          ? { base_rate_tag: entry(`Share of ${rate.n} five-year windows (${rate.bucket}) whose FCF grew at least ${rate.growth} a year (exit at ${exit}, ${assumptions})`, `SEC filers' history, ${rate.archive_date} archive`, rate.share, rate.share_exact, "percent", `${rate.at_or_above} of ${rate.n} windows in base-rate table ${rate.table_sha256}; ${baseRateDisclosure(rate)}`, baseRateProvenance) }
          : {}),
        ...terminalTag,
      };
    };
    const { growth_rates: growths, exit_multiples: exits } = company.sensitivity;
    return {
      ...company,
      at_todays_multiple: scenario(company.at_todays_multiple, `today's ${company.todays_multiple}`),
      at_exit_multiples: company.at_exit_multiples.map((row) => scenario(row, row.exit_multiple)),
      sensitivity: {
        ...company.sensitivity,
        cells: company.sensitivity.cells.map((row, g) => row.map((cell, x) => {
          if ("declined" in cell) return cell;
          const at = `at ${growths[g]} FCF growth a year and a ${exits[x]} exit (${assumptions})`;
          return {
            ...cell,
            value_per_share_tag: entry(`Value per share ${at}`, period, cell.value_per_share, cell.value_per_share_exact, "per_share", "five years of FCF per share grown at g and a year-5 exit at the multiple, discounted at the required return, plus net cash per share"),
            ...(cell.margin_of_safety !== null && cell.margin_of_safety_exact !== null
              ? { margin_of_safety_tag: entry(`Margin of safety ${at}`, period, cell.margin_of_safety, cell.margin_of_safety_exact, "percent", "(value per share − price) / value per share") }
              : {}),
          };
        })),
      },
    };
  });
  const entries: Array<Unnumbered<DerivedEntry>> = [];
  walk((entry) => {
    entries.push(entry);
    return "";
  });
  const extended = extendTurnDossier(dossier, { derived: entries });
  const ids = extended.derived.values();
  return { dossier: extended.dossier, result: { ...result, companies: walk(() => ids.next().value!) } as unknown as JsonObject };
}

// The turn's tools over its live dossier. Each addition is merged in one synchronous step after its
// reads, onto the dossier as it is then, so calls running side by side never number an id twice.
function turnTools(deps: CachedAnalystDeps, db: QueryExecutor, state: TurnState, signal: AbortSignal) {
  let live = state.dossier;
  let currentAsOf = state.read.as_of;
  const charts: Block[] = [];
  const adding = new Map<string, Promise<ToolAnswer>>();
  const lateLoading = new Set<string>();
  // One read of a filing a turn, shared by every call that needs it. readFilingText never rejects: a failed read is its answer.
  // Keyed by document: a read carries its filing's form, date and sections, and two filings can share one blob.
  const filingTexts = new Map<string, Promise<FilingText>>();
  const readText = (filing: StoredFiling): Promise<FilingText> => {
    if (!filingTexts.has(filing.document_id)) filingTexts.set(filing.document_id, readFilingText(deps.objectStore ?? null, filing));
    return filingTexts.get(filing.document_id)!;
  };
  const advanceAsOf = () => {
    const next = deps.asOf();
    if (Date.parse(next) > Date.parse(currentAsOf)) currentAsOf = next;
  };
  const issuerRead = (issuer_id: string): IssuerRead => ({ issuer_id, as_of: currentAsOf, user_id: state.read.user_id });
  const section = (dossier: TurnDossier, entry: CompanyDossier) => renderDossierMarkdown({ ...dossier, companies: [entry] });

  // A company the dossier holds, else one the resolver finds by ticker or name.
  const findIssuer = async (name: unknown): Promise<Named | null> => {
    const held = companyIn(live, name);
    if (held) return { issuer_id: held.issuer_id, label: labelOf(held) };
    if (typeof name !== "string" || name.trim() === "") return null;
    const resolution = await deps.resolveMention(name.trim());
    if (resolution.status !== "resolved") return null;
    const issuer = issuerInHandoff(resolution.subject_ref, resolution.handoff) ?? await issuerOf(db, resolution.subject_ref);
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
    let stillLoading = false;
    if (deps.hydrate) {
      // Pull missing SEC filings, 8-Ks, segments, prices and splits for a company
      // added mid-turn (e.g. a peer from get_peer_set) before reading Postgres, then
      // advance the turn cutoff so freshly stored rows are visible and seal cleanly.
      const loading = await raceSignal(
        signal,
        deps.hydrate([found], { emit: state.emit, turnId: `${state.turnId}-${found.issuer_id.slice(0, 8)}` }),
      ).catch((reason: unknown) => {
        if (reason instanceof TurnDeadline || signal.aborted) throw reason;
        console.warn("[chat] fetching a company's filings failed; the analyst answers from what is on file", reason);
        return new Set<string>();
      });
      stillLoading = loading.has(found.issuer_id.toLowerCase());
      if (stillLoading) lateLoading.add(found.label);
      advanceAsOf();
    }
    checkSignal(signal);
    const reads = await loadCompanyReads(db, {
      issuer_ids: [found.issuer_id],
      ...(found.listing_id ? { listing_ids: { [found.issuer_id]: found.listing_id } } : {}),
      ...state.read,
      as_of: currentAsOf,
    });
    checkSignal(signal);
    const held = companyIn(live, found.issuer_id);
    if (held) return { status: "ok", content: section(live, held) };
    if (live.companies.length >= MAX_DOSSIER_COMPANIES) return json("limit", { reason: `the dossier holds its ${MAX_DOSSIER_COMPANIES} companies` });
    live = extendTurnDossier({ ...live, as_of: currentAsOf }, { companies: reads }).dossier;
    const added = section(live, live.companies.at(-1)!);
    const compared = renderComparisonMarkdown(live);
    const loadingNote = stillLoading ? `\nNote: Filings for ${found.label} are still loading; ask again in a minute.` : "";
    return { status: "ok", content: `${compared ? `${added}\n${compared}` : added}${loadingNote}` };
  };

  const handlers: Readonly<Record<string, (args: JsonObject) => Promise<ToolAnswer>>> = {
    [VALUATION_TOOL]: async (args) => {
      const result = computeValuation(live, args as unknown as ValuationRequest);
      if (result.status !== "ok") return json(result.status, result as unknown as JsonObject);
      const tagged = tagValuation(live, result);
      live = tagged.dossier;
      // Log the deterministic computeValuation payload (without ephemeral [D#] tag numbers)
      // so identical reruns in one turn hash identically while any cell or input change alters the hash.
      return { status: "ok", content: JSON.stringify({ status: "ok", ...tagged.result }), logged: result as unknown as JsonObject };
    },
    [DRIVER_MODEL_TOOL]: async (args) => {
      const output = runDriverModelTool(live, args as unknown as DossierDriverModelRequest);
      // A decline is logged with its reason, as the model reads it.
      if (output.status !== "ok") return { ...json(output.status, output as unknown as JsonObject), logged: output as unknown as JsonObject };
      const tagged = tagDriverModel(live, output);
      live = tagged.dossier;
      return { status: "ok", content: JSON.stringify({ status: "ok", ...tagged.result }), logged: output.result as unknown as JsonObject };
    },
    [PEER_COMP_SHEET_TOOL]: async (args) => {
      const opts: PeerCompSheetOptions = {
        ...(typeof args.target === "string" && args.target.trim() !== "" ? { target: args.target.trim() } : {}),
        ...(Array.isArray(args.companies) ? { companies: args.companies.filter((c): c is string => typeof c === "string") } : {}),
      };
      const sheet = buildPeerCompSheet(live, opts);
      if (sheet.status !== "ok") return json(sheet.status, sheet as unknown as JsonObject);
      const tagged = tagPeerCompSheet(live, sheet);
      live = tagged.dossier;
      const markdown = renderPeerCompSheetMarkdown(tagged.sheet);
      return { status: "ok", content: JSON.stringify({ ...tagged.sheet, markdown }), logged: sheet as unknown as JsonObject };
    },
    get_company_dossier: forCompany(async (found) => {
      const held = companyIn(live, found.issuer_id);
      if (held) return { status: "ok", content: section(live, held) };
      let pending = adding.get(found.issuer_id);
      if (!pending) {
        if (live.companies.length + adding.size >= MAX_DOSSIER_COMPANIES) {
          return json("limit", { reason: `the dossier holds its ${MAX_DOSSIER_COMPANIES} companies` });
        }
        pending = addCompany(found).finally(() => {
          adding.delete(found.issuer_id);
        });
        adding.set(found.issuer_id, pending);
      }
      return pending;
    }),
    get_peer_set: forCompany(async (found, args) => {
      const limit = typeof args.limit === "number" && Number.isInteger(args.limit) ? Math.min(Math.max(args.limit, 1), PEERS_SHOWN) : PEERS_SHOWN;
      const peers = await createSqlPeerSetResolver(db).resolvePeers(found.issuer_id, { limit, asOf: currentAsOf });
      const profiles = await loadIssuerProfiles(db, peers.map((peer) => issuerRead(peer.id)));
      return rows(found, peers.map((peer, index) => ({ peer, profile: profiles[index]! })).map(({ peer, profile }) => ({
        company: profile.status === "ok" ? profile.data.ticker ?? profile.data.legal_name : peer.id,
        name: profile.status === "ok" ? profile.data.legal_name : null,
        in_dossier: companyIn(live, peer.id) !== undefined,
      })), "peers");
    }),
    get_segments: forCompany(async (found) => {
      const reads = await loadIssuerSegments(db, issuerRead(found.issuer_id));
      const at = (row: SegmentFactRow) => ({ period_end: row.period_end, period_kind: row.period_kind });
      // Each row's keys say what it is: a segment's revenue or operating income, or a region's revenue.
      return rows(found, [
        ...reads.revenue.map((row) => ({ segment: row.segment_name, ...at(row), revenue: row.value })),
        ...reads.operating_income.map((row) => ({ segment: row.segment_name, ...at(row), operating_income: row.value })),
        ...reads.geographic_revenue.map((row) => ({ region: row.segment_name, ...at(row), revenue: row.value })),
      ], "segments");
    }),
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
    get_recent_catalysts: forCompany(async (found, args) => {
      const { lookback_days: lookbackDays, limit } = args;
      if (!isOptionalInteger(lookbackDays) || !isOptionalInteger(limit)) return invalid("lookback_days and limit are whole numbers when given");
      const recent = await loadRecentCatalysts(db, { ...issuerRead(found.issuer_id), lookback_days: lookbackDays, limit });
      const header = { company: found.label, lookback_days: recent.lookback_days, as_of: currentAsOf };
      if (recent.claims.length + recent.events.length + recent.documents.length === 0) return json("not_on_file", header);
      const claims = [...new Map([...recent.claims, ...recent.events.flatMap((event) => event.claims)].map((row) => [row.claim_id, row])).values()];
      const quoted = quotable(found, claims, (predicate) => predicate);
      const tagOf = new Map(claims.map((row, index) => [row.claim_id, quoted[index]!.tag]));
      const disclosed = (disclosure: string | null): JsonObject => (disclosure ? { source_disclosure: disclosure } : {});
      return json("ok", {
        ...header,
        claims: claims.map((row, index) => ({ ...quoted[index]!, predicate: row.predicate, title: row.document_title, url: row.url, ...disclosed(row.source_disclosure) })),
        events: recent.events.map((event) => ({
          event_type: event.event_type, occurred_at: event.occurred_at, form: event.form, item_code: event.item_code,
          sources: event.sources.map((source) => ({ url: source.url, ...disclosed(source.source_disclosure) })),
          tags: event.claims.map((row) => tagOf.get(row.claim_id)!),
        })),
        documents: recent.documents.map((doc) => ({ title: doc.title, kind: doc.kind, published_at: doc.published_at, provider: doc.provider, accession: doc.accession, url: doc.url, ...disclosed(doc.source_disclosure) })),
      });
    }),
    search_filings: forCompany(async (found, args) => {
      const trimmed = typeof args.query === "string" ? args.query.trim() : "";
      const query = trimmed !== "" ? trimmed : undefined;
      const limit = typeof args.limit === "number" ? args.limit : undefined;
      if (args.section !== undefined && !FILING_SECTION_NAMES.includes(args.section as FilingSectionName)) return invalid(`section is one of ${FILING_SECTION_NAMES.join(", ")}`);
      if (args.form !== undefined && !FILING_FORMS.includes(args.form as FilingForm)) return invalid(`form is one of ${FILING_FORMS.join(", ")}`);
      if (query === undefined && (args.section !== undefined || args.form !== undefined)) return invalid("section and form filter a full-text query, so they need a query");
      const read = { ...issuerRead(found.issuer_id), ...(limit === undefined ? {} : { limit }) };
      if (query !== undefined) {
        // With a section and no form, only the forms that hold that section are read: a 10-Q's read never decides a business section.
        const section = args.section as FilingSectionName | undefined;
        const forms = args.form !== undefined ? [args.form as FilingForm] : FILING_FORMS.filter((form) => section === undefined || form in FILING_SECTIONS[section]);
        const [documents, matched, stored] = await Promise.all([
          searchIssuerDocuments(db, { ...read, query }),
          searchFilingClaims(db, { ...read, query }),
          Promise.all(forms.map((form) => loadStoredFilings(db, read, form, 1))),
        ]);
        const filings = stored.flat();
        const texts = await Promise.all(filings.map(readText));
        const { passages, notes } = searchFilingTexts(texts, query, section);
        const fullText = filings.length === 0
          ? [`no ${forms.join(" or ")} of ${found.label} is stored, so no full text was searched; filings are not fetched from SEC here`]
          : passages.length === 0 && texts.some((text) => text.kind === "text") ? [...notes, "no passage of the stored full text read holds a query word"] : notes;
        if (documents.length + matched.length + passages.length === 0) {
          const failed = readFailures(texts);
          if (failed.length > 0) return json("read_failed", { company: found.label, query, reason: "no stored filing title or extracted claim matches, and a filing's full text could not be read, so whether it holds the query is unknown", filings: failed });
          return json("not_on_file", { company: found.label, query, reason: `no stored filing title matches the query phrase and no extracted claim holds every query word. ${fullText.join(" ")}` });
        }
        const quoted = quotable(found, matched, (predicate) => predicate);
        return json("ok", {
          company: found.label,
          query,
          documents: documents.map(({ title, kind, published_at, accession, url }) => ({ title, kind, published_at, accession, url })),
          claims: matched.map((row, index) => ({ ...quoted[index]!, predicate: row.predicate, title: row.document_title, url: row.url, ...(row.source_disclosure ? { source_disclosure: row.source_disclosure } : {}) })),
          // Passages carry no tag: quote one verbatim in quotation marks and name its form, filing date and section.
          passages: passages as unknown as JsonValue,
          ...(fullText.length > 0 ? { full_text_notes: fullText } : {}),
        });
      }
      const [documents, tenK] = await Promise.all([
        searchIssuerDocuments(db, read),
        loadLatestFilingClaims(db, { issuer_ids: [found.issuer_id], role: "subject", predicates: CLAIM_PREDICATES, as_of: currentAsOf, user_id: state.read.user_id, limit: 12 }),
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
    get_filing_disclosures: forCompany(async (found) => {
      const tenKs = await loadStoredFilings(db, issuerRead(found.issuer_id), "10-K", 2);
      if (tenKs.length === 0) return json("not_on_file", { company: found.label, reason: `no 10-K of ${found.label} is stored; filings are not fetched from SEC here` });
      const texts = await Promise.all(tenKs.map(readText));
      const disclosures = filingDisclosures(texts);
      const failed = readFailures(texts);
      if (failed.length > 0 && "unavailable" in disclosures.footnotes && "unavailable" in disclosures.risk_factors) {
        return json("read_failed", { company: found.label, reason: "a 10-K's text could not be read, so its footnotes and risk factors are unknown", filings: failed });
      }
      return json("ok", { company: found.label, ...(disclosures as unknown as JsonObject), how_to_cite: "Quote a passage verbatim in quotation marks and name its form, filing date and section; these quotes carry no tag." });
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
        listings, snapshotId: state.read.snapshot_id, asOf: currentAsOf, userId: state.read.user_id, period,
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
    asOf: () => currentAsOf,
    stillLoading: (): ReadonlyArray<string> => [...lateLoading],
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
  [DRIVER_MODEL_TOOL]: (who) => `Running the driver model for ${who}`,
  [PEER_COMP_SHEET_TOOL]: (who) => `Building the peer comp sheet for ${who}`,
  get_company_dossier: () => "Reading another company's dossier",
  get_peer_set: (who) => `Finding ${who}'s industry peers`,
  get_segments: (who) => `Reading ${who}'s segments`,
  get_guidance_record: (who) => `Reading ${who}'s guidance record`,
  get_non_gaap_history: (who) => `Reading ${who}'s non-GAAP reconciliations`,
  get_insider_trades: (who) => `Reading ${who}'s insider trades`,
  get_institutional_holders: (who) => `Reading ${who}'s 13F holders`,
  get_material_events: (who) => `Reading ${who}'s 8-K events`,
  get_recent_catalysts: (who) => `Reading ${who}'s recent catalysts`,
  search_filings: (who) => `Searching ${who}'s filings`,
  get_filing_disclosures: (who) => `Reading ${who}'s 10-K notes and risk factors`,
  get_price_performance: (who) => `Charting ${who}'s price returns`,
};

function stepLabel(call: LlmToolCall, dossier: TurnDossier): string {
  const names = [call.arguments.company, call.arguments.target, ...(Array.isArray(call.arguments.companies) ? call.arguments.companies : []), ...(Array.isArray(call.arguments.tickers_or_issuers) ? call.arguments.tickers_or_issuers : [])];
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
    return entry?.kind === "series" ? [entry.series_ref] : entry?.kind === "derived" ? entry.series_refs ?? [] : [];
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

function summarizeStepUsage(entries: ReadonlyArray<ToolLoopResult["steps"][number]>) {
  const usages = entries.flatMap((entry) => (entry.reply.usage ? [entry.reply.usage] : []));
  const sum = (key: "inputTokens" | "outputTokens" | "reasoningTokens" | "cacheReadTokens" | "cacheWriteTokens") => usages.reduce((total, usage) => total + (usage[key] ?? 0), 0);
  const reported = (key: "cacheReadTokens" | "cacheWriteTokens") => usages.some((usage) => usage[key] !== undefined);
  const reasoning = sum("reasoningTokens");
  return {
    input_tokens: sum("inputTokens"),
    output_tokens: sum("outputTokens"),
    ...(reasoning ? { reasoning_tokens: reasoning } : {}),
    ...(reported("cacheReadTokens") ? { cache_read_tokens: sum("cacheReadTokens") } : {}),
    ...(reported("cacheWriteTokens") ? { cache_write_tokens: sum("cacheWriteTokens") } : {}),
    llm_calls: entries.length,
  };
}

function answerUsage(steps: ToolLoopResult["steps"]): NonNullable<ChatAnalystAnswer["answer_usage"]> {
  const groups = new Map<string, Array<ToolLoopResult["steps"][number]>>();
  for (const step of steps) {
    const deployment = `${step.reply.deployment.channel}/${step.reply.deployment.model}`;
    const list = groups.get(deployment) ?? [];
    list.push(step);
    groups.set(deployment, list);
  }
  return {
    ...summarizeStepUsage(steps),
    ...(groups.size > 1
      ? { by_model: Object.fromEntries([...groups].map(([model, steps]) => [model, summarizeStepUsage(steps)])) }
      : {}),
  };
}
