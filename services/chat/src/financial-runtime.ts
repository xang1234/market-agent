// Chat's financial lane. A turn about a company is planned by the engine's
// planner against the server-resolved subject set, executed on evidence, and
// published only through finalization — whose transaction also writes the
// assistant message, so an answer exists exactly when its snapshot and
// certificate do. Nothing in this lane calls the legacy free-text composer:
// when a calculation cannot be planned or verified, the turn gets a structured
// gap, never a model-written number.
//
// A turn's companies are the ones the analyst path would take for it
// (coordinator.ts resolveTurnSubjects): each is resolved, asked about, or
// named in the answer as not found, and one carried from the previous answer
// is named as carried.

import { randomUUID } from "node:crypto";

import {
  boundPeriodText,
  createRuntimeAuthority,
  dependencyClosure,
  figureLabel,
  hashCanonical,
  lowercaseUnlessAcronym,
  operationDependencies,
  SEC_DERIVATION_LOCATOR,
  type BoundFactInputV1,
  type FinancialAnswerContent,
  type FinancialPlan,
  type FinancialRuntimeAuthority,
  type FinancialSubjectRef,
  type OperationNode,
} from "../../financial-core/src/index.ts";
import { cashResilienceDraft, LATEST_FISCAL_YEAR, type CashResiliencePeriod } from "../../financial-engine/src/cash-resilience.ts";
import { ParentRefusedError, type PersistParentArtifact } from "../../financial-engine/src/finalize.ts";
import { claimAnswerSave } from "./turn-stop.ts";
import {
  buildDeterministicPlan,
  CLARIFICATION_FIGURES,
  planFinancialRequest,
  resolveClarification,
  type Clarification,
  type PlanningContext,
  type PlanningModel,
  type PlanningResult,
  type RequestedSubject,
  type UnsupportedReason,
} from "../../financial-engine/src/planner.ts";
import type { FinancialEvidencePort, FinancialPool, SqlExecutor } from "../../financial-engine/src/ports.ts";
import { requireFinancialReadiness } from "../../financial-engine/src/readiness.ts";
import { publishRequest, type RequestGap } from "../../financial-engine/src/request.ts";
import { findPlanForRequest } from "../../financial-engine/src/run-repo.ts";
import { ELIGIBLE_FACT_SQL, PUBLIC_SOURCE_SQL } from "../../evidence/src/financial-input-repo.ts";
import { selectPrice } from "../../financial-engine/src/select-price.ts";
import type { SelectionPolicy } from "../../financial-engine/src/select-inputs.ts";
import type { FinancialAnswerBlock } from "../../snapshot/src/financial-verifier.ts";
import { comparedAdditions, labelList, MAX_TURN_SUBJECTS, resolveTurnSubjects, type ChatTurnRunContext, type TurnSubjects } from "./coordinator.ts";
import { contentHashForText, financialMessageId, noteBlock } from "./chat-ids.ts";
import { enginePacket, type EvidencePacket } from "./evidence-packet.ts";
import { requestedListingsOf } from "./perf-block.ts";
import type { TurnHydrator } from "./turn-hydration.ts";
import { priceComparisonTurn } from "./scenario-price-comparison.ts";
import { findingsDraft } from "./standout-findings.ts";
import { callTurn, readCallAsk } from "./call.ts";
import { mayAskScenario, planEpsScenarios, priorScenario, SCENARIO_DECLINE, SCENARIO_GAP, SCENARIO_INPUTS, scenarioAnswer, turnScenarioAsk, type ScenarioAsk } from "./eps-scenarios.ts";
import { asksCause, filedCauses, namedFigures, NOT_ASKED, type FiledCause } from "./filed-cause.ts";
import { allResolved, overviewOmissions, overviewPeers, planCompanyHistory, planCompanyOverview, planMarginTrend, reportsFiscalYear, UNPLANNED, type PeersOf } from "./company-overview.ts";
import { logUnreadMessage, readChatMessage, type ChatReadMessage } from "./messages.ts";
import { companyKey, extractSubjectMentions } from "./subject-extraction.ts";
import type { ChatResolvedSubjectPreResolution, ChatSubjectPreResolution } from "./subjects.ts";
import { defaultsNote, INCOME_ITEM_FIGURE, periodNote, planPeriod, planScopeFigures, routeTurn, SCOPE_METRICS, type NamedGap, type PlanChoice, type ReadPeriod } from "./scope-figures.ts";
import {
  BALANCE_SHEET_ITEMS,
  companyWordsIn,
  PROPOSABLE_METRICS,
  proposedMetric,
  readingAsks,
  type RequestedMetric,
  type ResearchScope,
  type ScopeFacet,
  type ScopeProposal,
} from "./research-scope.ts";

/** The user's pick for a clarification this lane offered earlier. */
export type ChatClarificationAnswer = Readonly<{ clarification_id: string; choice_id: string }>;

export type ChatFinancialTurn =
  // A metric or request clarification names the companies it asked about, so
  // a typed reply ("all") continues them (#623).
  // Either names, in note, the companies the turn left out (leftOutNotes).
  | Readonly<{ kind: "clarification"; clarification: Clarification; subject_refs?: ReadonlyArray<FinancialSubjectRef>; note?: string }>
  // A gap the turn declined with names the companies it was asked about and
  // saves its scope, so a follow-up continues them (#425). It is saved under
  // the id the turn's answer takes (message_id): an answer saved first keeps
  // it, and an answer saved later replaces it.
  | Readonly<{
    kind: "gap";
    reason_code: string;
    text: string;
    note?: string;
    // A price comparison's decline or refusal (#224), marked in the saved block.
    comparison_gap?: "declined" | "refused";
    message_id?: string;
    subject_refs?: ReadonlyArray<FinancialSubjectRef>;
    research_scope?: ResearchScope;
  }>
  // A company overview's commentary is written once the answer is shown:
  // commentary() saves it and reads the message back.
  | Readonly<{ kind: "published"; run_id: string; message_id: string; message: ChatReadMessage | null; commentary?: () => Promise<ChatReadMessage> }>
  // A gap an earlier attempt of the turn saved, as a retry returns it.
  | Readonly<{ kind: "saved"; message_id: string; message: ChatReadMessage | null }>;

/** What a company overview's commentary is written from. */
export type CommentaryRequest = Readonly<{
  message: ChatReadMessage;
  request: { authority: FinancialRuntimeAuthority; request_key: string };
  // By issuer, the ticker the turn named each company by.
  labels: ReadonlyMap<string, string>;
  turn: { thread_id: string; run_id: string; turn_id?: string; question: string };
}>;

export type ChatFinancialTurnContext = ChatTurnRunContext & { clarificationAnswer?: ChatClarificationAnswer };

export type ChatFinancialRuntime = Readonly<{
  /**
   * The run of a turn about a company (one it names, a follow-up keeps, or a
   * clarification asks about), or null to leave the turn to the analyst path.
   * It reads the question first, so it may wait on a model.
   */
  take(context: ChatFinancialTurnContext): Promise<(() => Promise<ChatFinancialTurn>) | null>;
  /**
   * What take returns, for the fixed asks only: those this lane answers with
   * no model alone (a Call, a P/E scenario, a price comparison, the
   * cash-resilience view) and a retry of a turn it saved. Null for any other
   * turn, which the analyst agent takes.
   */
  claim(context: ChatFinancialTurnContext): Promise<(() => Promise<ChatFinancialTurn>) | null>;
  /**
   * For a reply that takes every option the thread's latest message, a
   * clarification of this lane, offered ("all", "all of the above"): those
   * options as the user would type them. Null for any other message.
   */
  everyOfferedChoice(context: ChatTurnRunContext): Promise<string | null>;
  /** Throws unless verified finance is ready; the server awaits it before serving any turn. */
  assertReady(): Promise<void>;
}>;

export type ChatFinancialRuntimeDeps = Readonly<{
  pool: FinancialPool;
  /** Null when no planning model is configured: financial turns then get a gap, never a guess. */
  planningModel: PlanningModel | null;
  /** With exactOnly the mention is a message's own word, so only a ticker or whole name matches it, never the name a company goes by. */
  resolveMention(mention: string, exactOnly?: true): Promise<ChatSubjectPreResolution>;
  /** The companies the thread's previous answer covered, for a question that names none. */
  priorSubjects?: (threadId: string) => Promise<ReadonlyArray<ChatResolvedSubjectPreResolution>>;
  evidence: (executor: SqlExecutor) => FinancialEvidencePort;
  /** The turn's research scope, saved with a published answer (#206); absent, none is saved. */
  researchScope?: (context: ChatFinancialTurnContext, reading: Promise<ScopeProposal | null>) => Promise<ResearchScope>;
  /** The knowledge cutoff a new turn plans at; the wall clock when absent. */
  clock?: () => Date;
  /**
   * Writes a company overview's analyst commentary onto its saved answer
   * (engine-commentary.ts saveCommentary); absent, none is written. Injected,
   * so the engine's type check, which reaches this file, never reaches the
   * model client.
   */
  commentary?: (db: SqlExecutor, input: CommentaryRequest) => Promise<void>;
  /**
   * Fetches what the turn's companies lack before the run (turn-hydration.ts)
   * and returns the issuers, lowercased, whose filings are still loading (a
   * fetch running at its budget, or one that failed); absent, nothing is
   * fetched. Injected, like commentary.
   */
  hydrate?: TurnHydrator;
}>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const MAX_PLANNING_MODEL_CALLS = 2;

/** A turn's gap: the engine's reason, or a unit the verifier refused. A failed commit is a turn error instead. */
export type ChatGap = Exclude<RequestGap, "publication_failed"> | "verification_failed";

const UNSUPPORTED = "This request asks for a calculation outside the verified financial definitions I can compute";

const GAP_TEXT: Readonly<Record<ChatGap, string>> = {
  planning_unavailable: "I can't verify a calculation for this request right now, so I won't give an unverified number.",
  unsupported: `${UNSUPPORTED}.`,
  configuration_needed: "This request needs a subject or definition I can't resolve to one verified meaning.",
  verification_failed: "The calculation did not pass verification, so no number is shown.",
  run_failed: "The calculation could not be completed, so no number is shown.",
  run_in_progress: "This calculation is already running. Its verified answer will appear when it finishes.",
  run_cancelled: "This calculation was cancelled, so no number is shown.",
  request_conflict: "This turn was already answered with a different calculation.",
  parent_authority_required: "This calculation could not be run for this conversation.",
};

export const chatGapText = (reason: ChatGap): string => GAP_TEXT[reason];

// Whether a request's gap declines the turn, or is a notice about its run:
// running, answered otherwise, cancelled, or not this thread's. A newer
// notice must not hide the turn's answer from the next follow-up.
const DECLINES: Readonly<Record<Exclude<RequestGap, "publication_failed">, boolean>> = {
  planning_unavailable: true,
  unsupported: true,
  configuration_needed: true,
  run_failed: true,
  run_in_progress: false,
  run_cancelled: false,
  request_conflict: false,
  parent_authority_required: false,
};

export function createChatFinancialRuntime(deps: ChatFinancialRuntimeDeps): ChatFinancialRuntime {
  // fixedOnly: claim, which stops wherever the turn shows it is no fixed ask; take, every turn.
  const lane = async (context: ChatFinancialTurnContext, fixedOnly: boolean): Promise<(() => Promise<ChatFinancialTurn>) | null> => {
    if (!context.userId || !UUID.test(context.threadId)) return null;
    const text = context.userIntent ?? "";
    const turnId = context.turnId ?? context.runId;
    const authority = chatAuthority(context.userId, context.threadId, turnId);

    const messageId = financialMessageId(context.threadId, turnId);
    // A retry of a turn whose answer is saved returns that answer: the thread
    // holds it by now, so the turn's companies are not picked again. Before
    // the answer is saved the thread is as the first attempt found it. A gap
    // the turn declined with is returned as saved, with nothing planned again.
    // Another thread's message under the id is no outcome of this turn.
    const { rows: [existing] } = await deps.pool.query<{ kind: string | null }>(
      `select blocks->0->>'kind' as kind from chat_messages where message_id = $1::uuid and thread_id = $2::uuid and role = 'assistant'`,
      [messageId, context.threadId],
    );
    const run = (requested: TurnCompanies, reading: ScopeProposal | null, scope: ResearchScope | null, choice: PlanChoice) => async (): Promise<ChatFinancialTurn> => {
      const note = leftOutNotes(requested).join(" ");
      const noted = note === "" ? {} : { note };
      const refsOf = (subjects: ReadonlyArray<RequestedSubject>) => subjects.flatMap((subject) => subject.resolution.status === "resolved" ? [subject.resolution.subject_ref] : []);
      const declinedGap = ({ reason, planned_subjects, planned }: Extract<CertifiedFinancials, { status: "declined" }>) => {
        const refs = refsOf(planned_subjects);
        // One about no company leaves the previous answer's companies and scope.
        if (refs.length === 0) return { ...gap(reason, planned), ...noted };
        return {
          ...gap(reason, planned),
          ...noted,
          // Another attempt may answer the turn meanwhile (a run it finished
          // reads here as run_failed): the gap never replaces that answer.
          message_id: messageId,
          subject_refs: refs,
          // It keeps the figures its scope kept, and the metrics no definition
          // serves that it declined, so a follow-up is that gap again.
          ...(scope === null ? {} : {
            research_scope: {
              ...scope,
              route: "financial_gap" as const,
              reads: "financial_gap" as const,
              companies: answeredCompanies(refs.map((ref) => ref.id), scope, requested.labels),
              metrics: scope.inherited.includes("metrics")
                ? scope.metrics
                : scope.metrics.filter((metric) => CATALOG.get(metric.metric_key)?.available !== true).map((metric) => ({ ...metric, available: false })),
            },
          }),
        };
      };
      // ponytail: a retry of a saved answer routes no choice, so an answer
      // whose first attempt stopped after its commit gets no commentary.
      const withCommentary = async (answer: ChatFinancialTurn): Promise<ChatFinancialTurn> => {
        const { commentary: save } = deps;
        if (!save || answer.kind !== "published" || !answer.message) return answer;
        const shown = answeredChoice(await findPlanForRequest(deps.pool, { authority, request_key: turnId }), choice);
        if (shown?.kind !== "trend" && shown?.kind !== "overview") return answer;
        const { message } = answer;
        return {
          ...answer,
          commentary: async () => {
            // The answer is committed and shown: nothing after it may fail the turn.
            try {
              await save(deps.pool, {
                message,
                request: { authority, request_key: turnId },
                labels: requested.labels,
                turn: { thread_id: context.threadId, run_id: context.runId, ...(context.turnId ? { turn_id: context.turnId } : {}), question: text },
              });
            } catch (error) {
              // The append may have committed before the error: the turn ends on the row as read back.
              console.error(`[chat] the analyst commentary on message ${messageId} failed; the turn completes with the message as read back`, error);
            }
            return (await readBack(deps.pool, context.threadId, messageId)) ?? message;
          },
        };
      };
      const certified = await certifiedFinancials(deps, {
        context,
        subjects: requested.subjects,
        choice,
        labels: requested.labels,
        authority,
        requestKey: turnId,
        persistParent: persistAssistantMessage(context.threadId, messageId, {
          scope,
          reading,
          evidence: deps.evidence,
          choice,
          carried: requested.carried,
          notFound: requested.notFound,
          noFilings: requested.noFilings ?? [],
          loadingFilings: requested.loadingFilings ?? [],
          labels: requested.labels,
        }, { authority, request_key: turnId }),
      });
      switch (certified.status) {
        case "clarification": {
          // A company choice is answered by replaying the question with the
          // pick; naming its resolved companies would make the replay read
          // the still-ambiguous mention as a new company before the pick
          // applies. Only a metric or request question is answered by typing.
          const refs = certified.clarification.kind === "subject" ? [] : refsOf(certified.planned_subjects);
          const clarification = certified.clarification.kind === "metric" ? await computableChoices(deps.pool, deps.evidence(deps.pool), certified.clarification, refs, (deps.clock?.() ?? new Date()).toISOString(), authority.allowed_source_classes) : certified.clarification;
          return { kind: "clarification", clarification, ...(refs.length > 0 ? { subject_refs: refs } : {}), ...noted };
        }
        case "declined":
          return declinedGap(certified);
        case "gap":
          return gap(certified.reason);
        case "published":
        case "existing":
          return withCommentary(await published(deps.pool, certified.run_id, context.threadId, messageId));
      }
    };
    if (existing) return existing.kind === "financial_answer" ? run(NO_COMPANIES, null, null, PLANNER) : () => savedGap(deps.pool, context.threadId, messageId);
    const comparison = await priceComparisonTurn(deps.pool, {
      text, thread_id: context.threadId, user_id: context.userId, message_id: messageId, now: () => deps.clock?.() ?? new Date(),
    }, () => savedGap(deps.pool, context.threadId, messageId));
    if (comparison) return comparison;
    // A Call is made only on this ask (ADR 0005), before any scope is read.
    const callAsk = readCallAsk(text);
    if (callAsk) {
      return () => callTurn({
        pool: deps.pool,
        evidence: deps.evidence,
        resolveSubject: async (mention) => {
          const resolution = await deps.resolveMention(mention);
          return requestedResolution(resolution, await issuersOf(deps.pool, [resolution]));
        },
      }, {
        subject: callAsk.subject, thread_id: context.threadId, user_id: context.userId!, message_id: messageId, request_key: turnId, authority,
        now: () => deps.clock?.() ?? new Date(),
      }, () => savedGap(deps.pool, context.threadId, messageId));
    }
    // Past here a fixed ask is a P/E scenario or the cash-resilience view, and each needs its wording.
    const cashResilience = CASH_RESILIENCE.test(text);
    if (fixedOnly && !cashResilience && !mayAskScenario(text)) return null;
    // A retry of a turn whose run is reserved resumes it, whatever this attempt's reading says.
    const reserved = await findPlanForRequest(deps.pool, { authority, request_key: turnId }) !== null;
    const requested = await requestedSubjects(deps, context, text, context.companiesByReading === true);
    const { clarify } = requested;
    // A company to ask about is the agent's to ask, which hands it back to take.
    if (clarify && !reserved) return fixedOnly ? null : async () => ({ kind: "clarification", clarification: companyQuestion(clarify) });
    const ask = turnScenarioAsk(text, requested.subjects);
    if (fixedOnly && !cashResilience && !ask) return null;
    // A scenario asked of no company is declined here: the analyst path never values multiples.
    const declined = ask ? async (): Promise<ChatFinancialTurn> => gap("unsupported", SCENARIO_GAP) : null;
    if (requested.subjects.length === 0 && !reserved) return declined;
    const reading = await context.reading?.() ?? null;
    // The scope gets the companies the message resolved, as this lane runs
    // before the analyst path resolves them; the answer saves the ones it
    // answered for (answeredCompanies).
    const { resolved } = requested;
    const { researchScope } = deps;
    const scope = await (async () => researchScope
      ? researchScope({ ...context, subjectPreResolution: resolved[0], subjectPreResolutions: resolved }, Promise.resolve(reading))
      : null)().catch((reason) => {
      console.warn("[chat] research scope unavailable; saving the financial answer without it", reason);
      return null;
    });
    const routed: PlanChoice = ask ? { kind: "scenario", ask } : routeTurn(reading, scope);
    // An explicit cash-resilience request is that view, unless a scenario or the analyst path takes it.
    const choice: PlanChoice = routed.kind !== "scenario" && routed.kind !== "analyst" && cashResilience ? CASH_RESILIENCE_CHOICE : routed;
    if (reserved) return run(requested, reading, scope, choice);
    if (choice.kind === "analyst") return null;
    const inScope = withinScope(requested, scope);
    if (inScope.subjects.length === 0) return declined;
    return async () => {
      // A clarification's pick is applied first, so the company picked is the
      // one fetched and counted; planTurn applies it again, which changes no
      // company already resolved, as a reserved run's retry needs.
      const { clarificationAnswer } = context;
      const kept: TurnCompanies = clarificationAnswer
        ? { ...inScope, subjects: distinctBy(await applyAnswer(inScope.subjects, clarificationAnswer, planningContextAt(deps.planningModel, context, authority, deps.clock?.() ?? new Date()), text), requestedKey) }
        : inScope;
      const refs = kept.subjects.flatMap((subject) => subject.resolution.status === "resolved" ? [subject.resolution.subject_ref] : []);
      // What a company lacks is fetched before its filings are counted, and
      // before the run takes its cutoff, so what the fetch stored is read.
      const named = requestedListingsOf(kept.resolved);
      const companies = refs.map((ref) => ({ issuer_id: ref.id, label: kept.labels.get(ref.id.toLowerCase()) ?? ref.id, listing_id: named.get(ref.id.toLowerCase())?.listing_id }));
      const loading = deps.hydrate ? await deps.hydrate(companies, { emit: context.emit, turnId }).catch((reason: unknown) => {
        console.warn("[chat] fetching the turn's companies failed; answering from what is on file", reason);
        return NOTHING_LOADING;
      }) : NOTHING_LOADING;
      const filed = await withSecFilings(deps.pool, kept, loading);
      if (filed.subjects.length > 0) return run(filed, reading, scope, choice)();
      // Every company has none, so the answer is that line alone, saved with
      // the companies so a follow-up asks about them again.
      return {
        kind: "gap",
        reason_code: "no_sec_filings",
        text: leftOutNotes(filed).join(" "),
        message_id: messageId,
        subject_refs: refs,
        ...(scope === null ? {} : {
          research_scope: { ...scope, route: "financial_gap" as const, reads: "financial_gap" as const, companies: answeredCompanies(refs.map((ref) => ref.id), scope, kept.labels) },
        }),
      };
    };
  };
  const everyOfferedChoice = async (context: ChatTurnRunContext): Promise<string | null> => {
    const words = replyWords(context.userIntent ?? "");
    if (!context.userId || !UUID.test(context.threadId) || !TAKES_EVERY_CHOICE.has(words)) return null;
    const { rows: [latest] } = await deps.pool.query<{ choices: unknown }>(
      `select m.blocks->0->'clarification_choices' as choices
         from chat_messages m
         join chat_threads t on t.thread_id = m.thread_id and t.user_id = $2::uuid
        where m.thread_id = $1::uuid and m.role = 'assistant'
        order by m.created_at desc, m.message_id desc
        limit 1`,
      [context.threadId, context.userId],
    );
    const choices = Array.isArray(latest?.choices) ? latest.choices.filter((choice): choice is string => typeof choice === "string") : [];
    if (choices.length === 0 || (words === "both" && choices.length !== 2)) return null;
    return choices.join("; ");
  };
  const assertReady = () => requireFinancialReadiness(deps.pool, ["chat"]);
  return Object.freeze({ take: (context: ChatFinancialTurnContext) => lane(context, false), claim: (context: ChatFinancialTurnContext) => lane(context, true), everyOfferedChoice, assertReady });
}

export const requestKeyFor = (turnId: string, runId: string, ask: string): string => `turn:${turnId}:${runId}:${ask}`;

/** One engine request for certified figures, published to the parent artifact `persistParent` saves. */
export type CertifiedFinancialsRequest = Readonly<{
  context: ChatFinancialTurnContext;
  subjects: ReadonlyArray<RequestedSubject>;
  choice: PlanChoice;
  // By issuer, the name the packet gives each company.
  labels: ReadonlyMap<string, string>;
  authority: FinancialRuntimeAuthority;
  // One run per key, and a later call under it resumes that run's plan, whatever it asks now.
  requestKey: string;
  persistParent: PersistParentArtifact;
}>;

// ponytail: a call that resumes a reserved run does not plan, so its planned
// subjects are the ones requested, without a clarification pick or peers.
type PlannedSubjects = Readonly<{ planned_subjects: ReadonlyArray<RequestedSubject> }>;

export type CertifiedFinancials =
  // The packet is built when called, so a caller that never reads it does no work after the commit.
  | Readonly<{ status: "published"; run_id: string; content: FinancialAnswerContent; block: FinancialAnswerBlock; packet: () => Promise<EvidencePacket> }>
  // An earlier attempt published the run, so only its parent holds the block:
  // a caller that needs the figures on a retry keeps them in its parent.
  | Readonly<{ status: "existing"; run_id: string }>
  | Readonly<{ status: "clarification"; clarification: Clarification } & PlannedSubjects>
  | Readonly<{ status: "declined"; reason: ChatGap; planned: PlanningResult | undefined } & PlannedSubjects>
  // A notice about the run: running, answered otherwise, cancelled, or not this parent's.
  | Readonly<{ status: "gap"; reason: ChatGap }>;

/** A commit the engine stopped for a routine fault (publishRequest's publication_failed); a retry under the request key publishes it. */
export class UncommittedAnswer extends Error {
  constructor() {
    super("the financial answer could not be committed");
    this.name = "UncommittedAnswer";
  }
}

/** Plans the request on the engine and publishes it, or says why not. A failed commit throws UncommittedAnswer, and a retry under the key publishes it. */
export async function certifiedFinancials(
  deps: Pick<ChatFinancialRuntimeDeps, "pool" | "planningModel" | "evidence" | "clock">,
  request: CertifiedFinancialsRequest,
): Promise<CertifiedFinancials> {
  const { context, authority, requestKey: request_key } = request;
  let planned_subjects = request.subjects;
  let planned: PlanningResult | undefined;
  const outcome = await publishRequest(deps.pool, {
    authority,
    request_key,
    plan: async (db) => {
      const received = deps.clock?.() ?? new Date();
      planned = await planTurn(deps.planningModel, context, context.userIntent ?? "", request.subjects, authority, received, (subjects) => {
        planned_subjects = subjects;
      }, {
        choice: request.choice,
        evidence: deps.evidence(db),
        peersOf: (issuer) => overviewPeers(db, issuer),
        planScenario: async (planning, ask) => planEpsScenarios(planning, ask, await priorScenario(db, context.threadId, context.userId!), received.toISOString()),
      });
      return planned;
    },
    evidence: deps.evidence,
    persistParent: request.persistParent,
  });
  const declined = (reason: ChatGap) => ({ status: "declined" as const, reason, planned, planned_subjects });
  switch (outcome.status) {
    case "clarification":
      return { status: "clarification", clarification: outcome.clarification, planned_subjects };
    case "gap":
      if (outcome.reason === "publication_failed") throw new UncommittedAnswer();
      return DECLINES[outcome.reason] ? declined(outcome.reason) : { status: "gap", reason: outcome.reason };
    case "driven": {
      const [unit] = outcome.report?.finalized ?? [];
      if (unit?.result.status === "published") {
        const { block } = unit.result.publication;
        const content = block.financial;
        const packet = async () => {
          const plan = await findPlanForRequest(deps.pool, { authority, request_key });
          const labels = new Map([...request.labels].map(([issuer, label]) => [issuer.toLowerCase(), label]));
          const tickers = new Map((plan?.subjects.members ?? []).flatMap((member) => {
            const label = labels.get(member.subject_ref.id.toLowerCase());
            return label === undefined ? [] : [[member.slot_id, label] as const];
          }));
          return enginePacket(content, tickers, plan);
        };
        return { status: "published", run_id: outcome.run_id, content, block, packet };
      }
      if (outcome.report === null || unit?.result.status === "existing" || (!unit && outcome.report.existing > 0)) return { status: "existing", run_id: outcome.run_id };
      // A drive cancelled midway is a notice, as a cancelled run is.
      if (outcome.report.execution === "cancelled") return { status: "gap", reason: "run_failed" };
      return declined(unit?.result.status === "rejected" ? "verification_failed" : "run_failed");
    }
  }
}

// The replies that take every option a clarification offered, compared as
// lowercase words. One that names an option or adds a word ("All three
// margins") is read as written.
const TAKES_EVERY_CHOICE: ReadonlySet<string> = new Set([
  "all", "all of them", "all of the above", "all the above", "all of those", "all of these", "all options", "all of the options", "everything", "both",
]);
// Digits are words too, so a reply that adds a period ("all 2024") is read as written.
const replyWords = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ");

// The mentions a turn's plan requests: an explicit subject (a thread opened
// from a ticker page) first; like the analyst path, the companies a
// comparison's reading adds join it ("Compare revenue with AMD" from the NVDA
// page plans both, "Revenue for AMD" plans NVDA). A company the reading adds
// is written with a capital letter outside the catalogs (companyNameIn), so a
// message that writes no such word but the page's plans the page's company
// without waiting on the reading.
async function requestedMentions(context: ChatFinancialTurnContext, text: string): Promise<string[]> {
  const explicit = context.subjectText?.trim();
  const mentions = extractSubjectMentions(text);
  if (!explicit) return mentions;
  const page = explicit.toLowerCase();
  if ([...mentions, ...companyWordsIn(text)].every((name) => name.toLowerCase() === page)) return [explicit];
  return [explicit, ...comparedAdditions(await context.reading?.() ?? null)];
}

type TurnCompanies = Readonly<{
  // One per company, primary first, as the planner takes them.
  subjects: ReadonlyArray<RequestedSubject>;
  resolved: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  // Labels of the companies carried from the previous answer.
  carried: ReadonlyArray<string>;
  // Names a comparison gave that match no company.
  notFound: ReadonlyArray<string>;
  // Labels of the companies left out for having no fiscal-period facts on file (withSecFilings).
  noFilings?: ReadonlyArray<string>;
  // Labels of the companies whose filings are still loading: left out when none are stored, else answered from what is.
  loadingFilings?: ReadonlyArray<string>;
  // By issuer, the label each company the turn may answer for takes in its saved scope.
  labels: ReadonlyMap<string, string>;
  // A change to the compared companies too unclear to plan: the question to ask.
  clarify?: string;
}>;

const label = (resolution: ChatResolvedSubjectPreResolution) => resolution.handoff?.display_labels?.ticker ?? resolution.display_label;

export async function requestedSubjects(
  deps: Pick<ChatFinancialRuntimeDeps, "pool" | "resolveMention" | "priorSubjects">,
  context: ChatFinancialTurnContext,
  text: string,
  byReading = false,
): Promise<TurnCompanies> {
  // Each name is resolved once, though the analyst path's rules read the message again.
  const resolutions = new Map<string, Promise<ChatSubjectPreResolution>>();
  const resolve = (mention: string, exactOnly?: true) => {
    const key = `${exactOnly ? "exact" : "name"}:${mention}`;
    return resolutions.get(key) ?? resolutions.set(key, deps.resolveMention(mention, exactOnly)).get(key)!;
  };
  const explicit = Boolean(context.subjectText?.trim());
  // Without the page's company, the mentions are the message's own words.
  const mentioned = await Promise.all((await requestedMentions(context, text)).map(async (mention) => ({ mention, resolution: await resolve(mention, explicit ? undefined : true) })));
  // A carried company is named to the planner by its ticker, unless the
  // message gives that name to another company ("the other AMB"): then by its
  // legal name, so the two stay apart.
  const typed = new Set(mentioned.map(({ mention }) => mention));
  const carriedName = (resolution: ChatResolvedSubjectPreResolution) => typed.has(label(resolution)) ? resolution.display_label : label(resolution);
  let entries: ReadonlyArray<Readonly<{ mention: string; resolution: ChatSubjectPreResolution }>> = mentioned;
  let turn: TurnSubjects | null = null;
  let notFound: ReadonlyArray<string> = [];
  if (explicit) {
    // The page's company first; a compared name that matches no company is named in the answer.
    const [page, ...compared] = mentioned;
    notFound = compared.filter(({ resolution }) => resolution.status === "not_found").map(({ mention }) => mention);
    entries = [page!, ...compared.filter(({ resolution }) => resolution.status !== "not_found")];
  } else {
    turn = await resolveTurnSubjects(
      context,
      (request) => resolve(request.text, request.exactOnly),
      deps.priorSubjects && ((input) => deps.priorSubjects!(input.threadId)),
      byReading,
    );
    const clarify = turn.clarify ?? (turn.ambiguous && !turn.named ? turn.ambiguous.message : undefined);
    if (clarify) return { subjects: [], resolved: [], carried: [], notFound: [], labels: new Map(), clarify };
    // A company keeps the mention that first named it; one carried takes its ticker.
    // A name to ask about is asked about beside every company the turn covers.
    const mentionOf = new Map(mentioned.flatMap(({ mention, resolution }) => resolution.status === "resolved" ? [[companyKey(resolution), mention] as const] : []).reverse());
    entries = (turn.named ? [...turn.carried ?? [], ...turn.named] : turn.subjects).map((resolution) => ({
      mention: resolution.status === "resolved" ? mentionOf.get(companyKey(resolution)) ?? carriedName(resolution) : resolution.input_text,
      resolution,
    }));
  }
  const issuers = await issuersOf(deps.pool, entries.map(({ resolution }) => resolution));
  // One entry per company ("NVIDIA" the page and "NVDA" the message are one),
  // as many as the analyst path takes (resolveTurnSubjects caps its own). A
  // name to ask about is always asked about, as the analyst path asks before
  // it caps; resolved companies take the slots left, in order.
  const distinct = distinctBy(
    entries.map((entry) => ({ entry, subject: { mention: entry.mention, resolution: requestedResolution(entry.resolution, issuers) } satisfies RequestedSubject })),
    ({ subject }) => requestedKey(subject),
  );
  const toAsk = distinct.filter(({ subject }) => subject.resolution.status !== "resolved");
  const fitting = distinct.filter(({ subject }) => subject.resolution.status === "resolved").slice(0, Math.max(0, MAX_TURN_SUBJECTS - toAsk.length));
  const kept = distinct.filter((item) => toAsk.includes(item) || fitting.includes(item));
  return {
    subjects: kept.map(({ subject }) => subject),
    resolved: kept.flatMap(({ entry }) => entry.resolution.status === "resolved" ? [entry.resolution] : []),
    carried: (turn?.carried ?? []).map(carriedName),
    notFound: turn?.notFound ?? notFound,
    labels: companyLabels(kept.map(({ entry }) => entry.resolution), issuers),
  };
}

// A company's label: its ticker, else the name it was resolved or offered
// under. A listing offered in a clarification names its company by ticker.
function companyLabels(resolutions: ReadonlyArray<ChatSubjectPreResolution>, issuers: IssuerOf): Map<string, string> {
  const labels = new Map<string, string>();
  const add = (ref: { kind: string; id: string }, text: string) => {
    const id = issuers(ref)?.id.toLowerCase();
    if (id !== undefined && !labels.has(id)) labels.set(id, text);
  };
  for (const resolution of resolutions) {
    if (resolution.status === "resolved") add(resolution.subject_ref, label(resolution));
    if (resolution.status !== "needs_clarification") continue;
    for (const candidate of resolution.candidates) if (candidate.display_labels?.ticker) add(candidate.subject_ref, candidate.display_labels.ticker);
    for (const candidate of resolution.candidates) add(candidate.subject_ref, candidate.display_name);
  }
  return labels;
}

// A question about the companies to compare, which only a new message answers.
function companyQuestion(question: string): Clarification {
  return { clarification_id: hashCanonical("clarification", { kind: "request", question, choices: [] }), kind: "request", question, choices: [] };
}

// A carried company the scope dropped (an auto-selected peer turned off) is
// not planned, as the analyst path does not cover it.
function withinScope(requested: TurnCompanies, scope: ResearchScope | null): TurnCompanies {
  const scoped = new Set(scope?.companies.map((company) => company.issuer_id.toLowerCase()));
  if (scoped.size === 0) return requested;
  const carried = new Set(requested.carried);
  const dropped = new Set(requested.subjects.filter((subject) =>
    subject.resolution.status === "resolved" && carried.has(subject.mention) && !scoped.has(subject.resolution.subject_ref.id.toLowerCase())).map((subject) => subject.mention));
  if (dropped.size === 0) return requested;
  return {
    ...requested,
    subjects: requested.subjects.filter((subject) => !dropped.has(subject.mention)),
    carried: requested.carried.filter((name) => !dropped.has(name)),
  };
}

// A company with no fiscal-period fact on file (no CIK yet, or a filer with
// no 10-K facts, such as an ETF) would show every figure as a gap with no
// eligible input: the engine binds only public facts with a fiscal period
// (evidence-adapter.ts), and the reference import's are points in time. It is
// left out of the plan, and the answer names it in one line. Only public
// sources count, so another user's upload neither changes nor reveals this.
// The hydrator's word overrides the count: a company whose filings are still
// loading (`loading`, lowercased: a fetch running or failed) is named so,
// left out if nothing is stored yet, and otherwise answered from the years
// stored so far.
async function withSecFilings(db: SqlExecutor, requested: TurnCompanies, loading: ReadonlySet<string>): Promise<TurnCompanies> {
  const issuerOf = (subject: RequestedSubject) => subject.resolution.status === "resolved" ? subject.resolution.subject_ref.id.toLowerCase() : "";
  const unfiled = await issuersWithoutFilings(db, requested.subjects.flatMap((subject) => issuerOf(subject) || []));
  const without = requested.subjects.filter((subject) => unfiled.has(issuerOf(subject)));
  const stillLoading = requested.subjects.filter((subject) => loading.has(issuerOf(subject)));
  if (without.length === 0 && stillLoading.length === 0) return requested;
  const labelOf = (subject: RequestedSubject) => requested.labels.get(issuerOf(subject)) ?? subject.mention;
  return {
    ...requested,
    subjects: requested.subjects.filter((subject) => !without.includes(subject)),
    noFilings: without.filter((subject) => !stillLoading.includes(subject)).map(labelOf),
    loadingFilings: stillLoading.map(labelOf),
  };
}

const NOTHING_LOADING: ReadonlySet<string> = new Set();

/** Of these issuers, the ones with no fiscal-period fact from a public source, lowercased. */
export async function issuersWithoutFilings(db: Pick<SqlExecutor, "query">, issuerIds: ReadonlyArray<string>): Promise<Set<string>> {
  if (issuerIds.length === 0) return new Set();
  const { rows } = await db.query<{ issuer_id: string }>(
    `select issuer.id::text as issuer_id
       from unnest($1::uuid[]) as issuer(id)
      where not exists (select 1 from facts f join sources s on s.source_id = f.source_id
                         where f.subject_kind = 'issuer' and f.subject_id = issuer.id and f.fiscal_year is not null and ${PUBLIC_SOURCE_SQL})`,
    [issuerIds],
  );
  return new Set(rows.map((row) => row.issuer_id.toLowerCase()));
}

const noFilingsLine = (labels: ReadonlyArray<string>): string => `No SEC filings are on file for ${labelList(labels)} yet.`;

/** What a turn says of the companies it left out or answered in part: names that matched none, companies with no filings, and ones whose filings are still loading. */
export const leftOutNotes = ({ notFound, noFilings = [], loadingFilings = [] }: Pick<TurnCompanies, "notFound" | "noFilings" | "loadingFilings">): string[] => [
  ...(notFound.length === 0 ? [] : [`No company matched ${labelList(notFound)}.`]),
  ...(noFilings.length === 0 ? [] : [noFilingsLine(noFilings)]),
  ...(loadingFilings.length === 0 ? [] : [`Filings for ${labelList(loadingFilings)} are still loading; ask again in a minute.`]),
];

/**
 * A figure clarification's options that some asked company's public filings
 * compute: one with a fact for every metric the figure reads, all in one fiscal period
 * (CLARIFICATION_FIGURES), so the user is never offered what no company can
 * answer (#643). A clarification offering anything else is left as it is.
 */
async function computableChoices(
  db: SqlExecutor,
  evidence: FinancialEvidencePort,
  clarification: Clarification,
  refs: ReadonlyArray<FinancialSubjectRef>,
  asOf: string,
  allowed: SelectionPolicy["allowed_source_classes"],
): Promise<Clarification> {
  const figure = (choiceId: string) => Object.hasOwn(CLARIFICATION_FIGURES, choiceId) ? CLARIFICATION_FIGURES[choiceId]! : null;
  const reads = (choiceId: string) => figure(choiceId)?.reads ?? null;
  if (refs.length === 0 || clarification.choices.some((choice) => reads(choice.choice_id) === null)) return clarification;
  const { rows } = await db.query<{ issuer_id: string; metric_keys: string[] }>(
    `select f.subject_id::text as issuer_id, array_agg(distinct m.metric_key) as metric_keys
       from facts f join metrics m on m.metric_id = f.metric_id join sources s on s.source_id = f.source_id
      where f.subject_kind = 'issuer' and f.subject_id = any($1::uuid[]) and m.metric_key = any($2::text[])
        and f.fiscal_year is not null and ${PUBLIC_SOURCE_SQL}
        -- The facts input binding can read: eligible and entitled to the app, as the engine's evidence adapter asks.
        and ${ELIGIBLE_FACT_SQL} and f.entitlement_channels ? 'app'
      group by f.subject_id, f.fiscal_year, f.fiscal_period`,
    [refs.map((ref) => ref.id), [...new Set(clarification.choices.flatMap((choice) => reads(choice.choice_id)!.flat()))]],
  );
  // By company and fiscal period: a derived figure needs its inputs in one period, as the operation does.
  const filed = rows.map((row) => ({ issuer: row.issuer_id, keys: new Set(row.metric_keys) }));
  // A valuation also needs the price binding would select for that company (bindPriceSlot).
  const priced = clarification.choices.some((choice) => figure(choice.choice_id)!.priced) ? await pricedIssuers(evidence, refs, asOf, allowed) : new Set<string>();
  const positives = [...new Set(clarification.choices.flatMap((choice) => figure(choice.choice_id)!.positive ?? []))];
  // ponytail: the latest fiscal year's most recently reported fact stands in for the value selection binds; selectInput if they ever disagree.
  const positive = positives.length === 0 ? new Set<string>() : new Set((await db.query<{ key: string }>(
    `select key from (
       select distinct on (f.subject_id, m.metric_key) f.subject_id::text || ':' || m.metric_key as key, f.value_num > 0 as above_zero
         from facts f join metrics m on m.metric_id = f.metric_id join sources s on s.source_id = f.source_id
        where f.subject_kind = 'issuer' and f.subject_id = any($1::uuid[]) and m.metric_key = any($2::text[])
          and f.fiscal_period = 'FY' and ${PUBLIC_SOURCE_SQL} and ${ELIGIBLE_FACT_SQL} and f.entitlement_channels ? 'app'
        order by f.subject_id, m.metric_key, f.fiscal_year desc, f.reported_at desc nulls last
     ) latest where above_zero`,
    [refs.map((ref) => ref.id), positives],
  )).rows.map((row) => row.key));
  // ponytail: with none left the question stands alone and the user types a figure; a named "none on file" line if that shows up.
  const choices = clarification.choices.filter((choice) => filed.some(({ issuer, keys }) =>
    (!figure(choice.choice_id)!.priced || priced.has(issuer))
    && (figure(choice.choice_id)!.positive === undefined || positive.has(`${issuer}:${figure(choice.choice_id)!.positive}`))
    && reads(choice.choice_id)!.every((read) => typeof read === "string" ? keys.has(read) : read.some((key) => keys.has(key)))));
  const { kind, question } = clarification;
  return { clarification_id: hashCanonical("clarification", { kind, question, choices: choices.map((choice) => choice.choice_id) }), kind, question, choices };
}

/** The companies whose listing has a share price selectPrice takes at `asOf`, as bindPriceSlot reads it. */
async function pricedIssuers(evidence: FinancialEvidencePort, refs: ReadonlyArray<FinancialSubjectRef>, asOf: string, allowed: SelectionPolicy["allowed_source_classes"]): Promise<Set<string>> {
  const priced = new Set<string>();
  for (const ref of refs) {
    const history = await evidence.readSplitHistory({ subject: ref, as_of: asOf });
    if (history.status === "gap") continue;
    const page = await evidence.readPriceObservations({ listing_id: history.listing_id, as_of: asOf });
    if (page.status === "ok" && selectPrice(page, history, { knowledge_cutoff: asOf, allowed_source_classes: allowed }).status === "selected") priced.add(ref.id.toLowerCase());
  }
  return priced;
}

const NO_COMPANIES: TurnCompanies = { subjects: [], resolved: [], carried: [], notFound: [], labels: new Map() };
const PLANNER: PlanChoice = { kind: "planner" };

function planningContextAt(
  model: PlanningModel | null,
  context: ChatFinancialTurnContext,
  authority: FinancialRuntimeAuthority,
  cutoff: Date,
): (subjects: ReadonlyArray<RequestedSubject>) => PlanningContext {
  return (subjects) => ({
    plan_id: randomUUID(),
    origin: { kind: "chat_request", ref: `chat:${context.threadId}:${context.turnId ?? context.runId}` },
    knowledge_cutoff: cutoff.toISOString(),
    cutoff_timezone: "UTC",
    reporting_basis: "as_restated",
    freshness_max_age_days: null,
    authority,
    parent_limits: {},
    max_model_calls: model ? MAX_PLANNING_MODEL_CALLS : 0,
    requested_subjects: subjects,
    publication_unit_kind: "chat_section",
  });
}

async function planTurn(
  model: PlanningModel | null,
  context: ChatFinancialTurnContext,
  text: string,
  requested: ReadonlyArray<RequestedSubject>,
  authority: FinancialRuntimeAuthority,
  cutoff: Date,
  // Called with the companies to plan once a clarification pick is applied,
  // before the model is, and with the overview's once it replaces the planner.
  onSubjects: (subjects: ReadonlyArray<RequestedSubject>) => void,
  turn: Readonly<{
    choice: PlanChoice;
    evidence: FinancialEvidencePort;
    peersOf: PeersOf;
    planScenario: (context: PlanningContext, ask: ScenarioAsk) => Promise<PlanningResult>;
  }>,
): Promise<PlanningResult> {
  const planningContext = planningContextAt(model, context, authority, cutoff);

  let subjects = requested;
  if (context.clarificationAnswer) {
    // The chosen company may already be requested (the explicit subject), so
    // de-duplicate again once the answer resolves the ambiguous mention.
    subjects = distinctBy(await applyAnswer(subjects, context.clarificationAnswer, planningContext, text), requestedKey);
  }
  onSubjects(subjects);
  const { choice } = turn;
  // A company a clarification resolved now reads as the company, not an unknown word.
  if (choice.kind === "scenario") return turn.planScenario(planningContext(subjects), turnScenarioAsk(text, subjects) ?? choice.ask);
  if (choice.kind === "cash_resilience") return planCashResilience(planningContext(subjects), text);
  if (choice.kind === "findings") return planFindings(planningContext(subjects));
  if (choice.kind === "history") {
    return (subjects.length === 1 && allResolved(subjects) && await planCompanyHistory(planningContext(subjects), turn.evidence)) || UNQUARTERED_TREND;
  }
  if (choice.kind === "segments_gap" || choice.kind === "named_gap") {
    return { outcome: "unsupported", reason: choice.kind === "segments_gap" ? "segments" : choice.reason, issues: [], model_calls: 0 };
  }
  const deterministic = async (): Promise<PlanningResult | null> => {
    if (!allResolved(subjects)) return null;
    switch (choice.kind) {
      // A trend is the company's reported quarters to a period its scope
      // holds. With none to chart, it is the income statement of the fiscal
      // year named, or of a named quarter's year, or the latest, and a gap when
      // the company reported no such year: a model would offer periods no scope
      // carries back, so a typed choice of one is refused (#628).
      case "trend": {
        if (subjects.length !== 1) return null;
        const planning = planningContext(subjects);
        const year = choice.period.kind === "latest" ? null : choice.period.fiscal_year;
        return (await planMarginTrend(planning, turn.evidence, choice.period))
          ?? (await reportsFiscalYear(planning, turn.evidence, year)
            ? await planScopeFigures(planning, turn.evidence, ["income_statement"], year === null ? LATEST_FISCAL_YEAR_READ : { kind: "fiscal_year", fiscal_year: year })
            : null)
          ?? UNQUARTERED_TREND;
      }
      case "overview": {
        const companies = choice.peers ? await withPeers(subjects, turn.peersOf) : subjects;
        if (!companies) return null;
        const planning = planningContext(companies);
        // Asked for no figure, a company that reports no quarter is compared
        // with the others at each one's latest fiscal year, as a margin trend
        // falls back (#639), rather than leaving the model only a menu to offer (#643).
        const overview = await planCompanyOverview(planning, turn.evidence, choice.period) ??
          (choice.byYear && choice.period.kind === "latest" && await everyReportsFiscalYear(planning, turn.evidence)
            ? await planScopeFigures(planning, turn.evidence, ["income_statement"], LATEST_FISCAL_YEAR_READ)
            : null);
        if (overview) onSubjects(companies);
        return overview;
      }
      case "kept_figures":
        return planScopeFigures(planningContext(subjects), turn.evidence, choice.metrics, choice.period);
      default:
        return null;
    }
  };
  const plan = await deterministic();
  if (plan) return plan;
  // A failing or unreachable model is a planning gap (publishRequest); the narrative composer is never a fallback for numbers.
  return planFinancialRequest(planningContext(subjects), text, model ?? noModel);
}

const LATEST_FISCAL_YEAR_READ: ReadPeriod = { kind: "latest", period: "fiscal_year" };

async function everyReportsFiscalYear(context: PlanningContext, evidence: FinancialEvidencePort): Promise<boolean> {
  for (const subject of context.requested_subjects) {
    if (!await reportsFiscalYear({ ...context, requested_subjects: [subject] }, evidence, null, UNPLANNED)) return false;
  }
  return true;
}
const UNQUARTERED_TREND: PlanningResult = { outcome: "unsupported", reason: "unquartered_trend", issues: [], model_calls: 0 };

// One company and its peers; null for several companies, or one with none.
async function withPeers(subjects: ReadonlyArray<RequestedSubject>, peersOf: PeersOf): Promise<ReadonlyArray<RequestedSubject> | null> {
  const [company] = subjects;
  if (subjects.length !== 1 || company?.resolution.status !== "resolved") return null;
  const peers = await peersOf(company.resolution.subject_ref);
  return peers.length === 0 ? null : [company, ...peers];
}

const CASH_RESILIENCE = /\bcash[- ]resilience\b/iu;
const CASH_RESILIENCE_CHOICE: PlanChoice = { kind: "cash_resilience" };
const CASH_RESILIENCE_VIEW = "cash_resilience_view";
// The view is annual and has no score, rank, or cash/debt measure; a request
// for one is unsupported rather than answered with the annual view.
const OUTSIDE_CASH_RESILIENCE = /\b(?:quarters?|quarterly|Q[1-4]|TTM|LTM|trailing|scores?|scoring|rank|ranks|ranking|peers?|debt|net cash)\b/iu;
const FISCAL_YEAR = /\b(?:FY\s?)?(20\d{2})\b/u;

/**
 * An explicit cash-resilience request is planned deterministically, with no
 * model: the fixed annual view for each requested company, for the fiscal
 * year the message names or the latest one. An unresolved company is asked
 * about first, exactly as the model path asks before planning.
 */
async function planCashResilience(context: PlanningContext, text: string): Promise<PlanningResult> {
  if (OUTSIDE_CASH_RESILIENCE.test(text)) {
    return { outcome: "unsupported", reason: CASH_RESILIENCE_VIEW, issues: [], model_calls: 0 };
  }
  if (context.requested_subjects.some((subject) => subject.resolution.status !== "resolved")) return planFinancialRequest(context, text, noModel);
  const year = FISCAL_YEAR.exec(text)?.[1];
  const period: CashResiliencePeriod = year ? { kind: "fiscal_period", fiscal_year: Number(year), fiscal_period: "FY" } : LATEST_FISCAL_YEAR;
  const slots = context.requested_subjects.map((subject, index) => ({ slot_id: `s${index}`, mention: subject.mention }));
  const parts = slots.map((slot) => cashResilienceDraft(slot.slot_id, period, ""));
  return buildDeterministicPlan(context, {
    subjects: slots,
    operations: parts.flatMap((part) => part.operations),
    outputs: parts.flatMap((part) => part.outputs),
    thresholds: [],
  });
}

/** One company's standout-finding detectors as one deterministic plan, with no model; a second company is unplanned, so the plan is refused. */
function planFindings(context: PlanningContext): PlanningResult {
  const subjects = context.requested_subjects.map((subject, index) => ({ slot_id: `s${index}`, mention: subject.mention }));
  return buildDeterministicPlan(context, { subjects, ...findingsDraft("s0"), thresholds: [] });
}

/**
 * Applies the user's pick to the mention it was offered for. The clarification
 * is regenerated from the same request and must match the answered one
 * exactly; a stale or foreign answer changes nothing and the question is
 * asked again. With no mention left ambiguous there is nothing to pick, and
 * the request is not replayed, which would reach the planning model.
 */
async function applyAnswer(
  subjects: ReadonlyArray<RequestedSubject>,
  answer: ChatClarificationAnswer,
  planningContext: (subjects: ReadonlyArray<RequestedSubject>) => PlanningContext,
  text: string,
): Promise<ReadonlyArray<RequestedSubject>> {
  if (!subjects.some((subject) => subject.resolution.status === "ambiguous")) return subjects;
  const pending = await planFinancialRequest(planningContext(subjects), text, noModel);
  if (pending.outcome !== "needs_clarification" || pending.clarification.clarification_id !== answer.clarification_id) return subjects;
  let choice;
  try {
    choice = resolveClarification(pending.clarification, answer);
  } catch {
    return subjects;
  }
  const picked = choice.subject_ref;
  if (!picked) return subjects;
  return subjects.map((subject) =>
    subject.resolution.status === "ambiguous" && subject.resolution.options.some((option) => sameRef(option.subject_ref, picked))
      ? { mention: subject.mention, resolution: { status: "resolved", subject_ref: picked, label: choice.label } }
      : subject);
}

const noModel: PlanningModel = async () => {
  throw new Error("no planning model is configured");
};

function requestedResolution(resolution: ChatSubjectPreResolution, issuers: IssuerOf): RequestedSubject["resolution"] {
  if (resolution.status === "resolved") {
    const ref = issuers(resolution.subject_ref);
    return ref ? { status: "resolved", subject_ref: ref, label: resolution.display_label } : { status: "not_found" };
  }
  if (resolution.status === "needs_clarification") {
    const offeredIssuers = new Set<string>();
    const refs = resolution.candidates.map((candidate) => ({ candidate, ref: issuers(candidate.subject_ref) }));
    const options = refs.flatMap(({ candidate, ref }) => {
      if (!ref || offeredIssuers.has(ref.id.toLowerCase())) return [];
      offeredIssuers.add(ref.id.toLowerCase());
      return [{ subject_ref: ref, label: candidate.display_name }];
    });
    // Candidates that are all one company need no question; one that maps to none still does.
    if (options.length === 1 && refs.every(({ ref }) => ref !== null)) return { status: "resolved", ...options[0]! };
    return options.length > 0 ? { status: "ambiguous", options } : { status: "not_found" };
  }
  return { status: "not_found" };
}

type IssuerOf = (ref: { kind: string; id: string }) => FinancialSubjectRef | null;

// The engine reads a company's facts under its issuer, and the resolver
// offers a listing for a ticker (#154): each listing is planned on its issuer,
// so a clarification offers issuers too.
async function issuersOf(db: SqlExecutor, resolutions: ReadonlyArray<ChatSubjectPreResolution>): Promise<IssuerOf> {
  const refs = resolutions.flatMap((resolution) => resolution.status === "resolved"
    ? [resolution.subject_ref]
    : resolution.status === "needs_clarification" ? resolution.candidates.map((candidate) => candidate.subject_ref) : []);
  const listingIds = refs.flatMap((ref) => ref.kind === "listing" ? [ref.id] : []);
  const { rows } = listingIds.length === 0 ? { rows: [] } : await db.query<{ listing_id: string; issuer_id: string }>(
    `select l.listing_id::text as listing_id, i.issuer_id::text as issuer_id
       from listings l join instruments i on i.instrument_id = l.instrument_id
      where l.listing_id = any($1::uuid[])`,
    [listingIds],
  );
  const issuerOf = new Map(rows.map((row) => [row.listing_id, row.issuer_id]));
  return (ref) => {
    const id = ref.kind === "issuer" ? ref.id : ref.kind === "listing" ? issuerOf.get(ref.id.toLowerCase()) : undefined;
    return id === undefined ? null : { kind: "issuer", id };
  };
}

const requestedKey = (subject: RequestedSubject) => subject.resolution.status === "resolved"
  ? `${subject.resolution.subject_ref.kind}:${subject.resolution.subject_ref.id.toLowerCase()}`
  : `mention:${subject.mention}`;

// One item per key, the earlier one kept.
function distinctBy<T>(items: ReadonlyArray<T>, key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(key(item))) return false;
    seen.add(key(item));
    return true;
  });
}

function sameRef(left: FinancialSubjectRef, right: FinancialSubjectRef): boolean {
  return left.kind === right.kind && left.id === right.id;
}

export function chatAuthority(userId: string, threadId: string, turnId: string): FinancialRuntimeAuthority {
  return createRuntimeAuthority({
    owner_user_id: userId,
    egress_channel: "chat",
    // Each turn is its own request; a later turn never edits an earlier answer.
    parent: { kind: "chat_thread", id: threadId, version: `turn:${turnId}` },
    // Market data is Polygon's prices only (sourceClassOf): the operator
    // allowed figures derived from them in chat, from the user's own key (#444).
    allowed_source_classes: ["sec_filing", "market_data"],
    feature: { surface: "chat", capability: "financial-answer", mode: "enforce" },
    approval_state: "not_required",
    lease: null,
  });
}

/**
 * The choice a saved plan answers: the turn's, when it was planned with no
 * model, as only the turn's choice plans so (planTurn); null when a model
 * planned it. A retry that resumes a reserved run reads it as its first attempt did.
 */
const answeredChoice = (plan: FinancialPlan | null, choice: PlanChoice): PlanChoice | null =>
  plan?.planner.kind === "deterministic" ? choice : null;

const UNCHECKED = "It was not checked whether this answer covers everything the question asks for.";

/** Writes the assistant message inside the finalization transaction, under the thread's owner. */
function persistAssistantMessage(
  threadId: string,
  messageId: string,
  turn: Readonly<{
    scope: ResearchScope | null;
    reading: ScopeProposal | null;
    evidence: ChatFinancialRuntimeDeps["evidence"];
    choice: PlanChoice;
    carried: ReadonlyArray<string>;
    notFound: ReadonlyArray<string>;
    noFilings: ReadonlyArray<string>;
    loadingFilings: ReadonlyArray<string>;
    labels: ReadonlyMap<string, string>;
  }>,
  request: { authority: FinancialRuntimeAuthority; request_key: string },
): PersistParentArtifact {
  return async (tx, publication) => {
    if (!claimAnswerSave()) throw new ParentRefusedError("the chat turn was stopped");
    const { scope, reading } = turn;
    const plan = await findPlanForRequest(tx.client, request);
    // A plan member the turn gave no label is a peer the overview selected. The
    // saved plan says so, as a retry that resumes the run does not plan again.
    const answeredPeers = plan?.subjects.members.some((member) => !turn.labels.has(member.subject_ref.id.toLowerCase())) ?? false;
    const names = (slot: string) => publication.block.financial.labels[`subject:${slot}`]?.text ?? slot;
    // The cause each company filed for the figures shown (#542), by the name the answer gives it, a peer's too.
    const companyNames = new Map(plan?.subjects.members.map((member) => [member.subject_ref.id.toLowerCase(), turn.labels.get(member.subject_ref.id.toLowerCase()) ?? names(member.slot_id)]));
    const cause = reading === null || plan === null || !asksCause(reading, scope)
      ? NOT_ASKED
      : await filedCauses(tx, { threadId, plan, named: namedFigures(reading), names: companyNames, answer: publication });
    const { reading: asked, notes: scenarioNotes } = scenarioAnswer(plan, reading);
    const shownPeriod = plan === null ? null : planPeriod(plan);
    const chosen = answeredChoice(plan, turn.choice);
    // A trend shown for a fiscal year had no quarters to chart (planTurn), which its own line says.
    const unquartered = chosen?.kind === "trend" && shownPeriod === "fiscal_year";
    // So is an overview of the latest quarters a company had none for.
    const annualOverview = chosen?.kind === "overview" && chosen.period.kind === "latest" && shownPeriod === "fiscal_year";
    const missing = asked === null || plan === null ? [] : [
      ...uncoveredAsks(
        withoutAsks(asked, [...(answeredPeers ? ["peers" as const] : []), ...(unquartered ? ["margin_trend" as const] : [])]),
        plan,
        cause,
        turn.labels,
        scope !== null && unquartered ? { ...scope, margin_trend: false } : scope,
      ),
      ...await overviewOmissions(plan, request.authority, inSavepoints(tx.client, turn.evidence(tx.client)), names),
    ];
    const stillShown = reading === null || plan === null ? [] : shownTurnedOff(reading, plan);
    const replaced = scope === null ? null : periodNote(scope, shownPeriod);
    const defaults = chosen === null || reading === null || scope === null || plan === null ? [] : defaultsNote(chosen, reading, scope, shownPeriod, plan.subjects.members.length);
    const later = await laterFigures(tx.client, publication.run_id, companyNames);
    const note = [
      ...leftOutNotes(turn),
      ...(turn.carried.length === 0 ? [] : [`${labelList(turn.carried)} ${turn.carried.length > 1 ? "are" : "is"} carried from the previous answer.`]),
      ...(unquartered ? [`A margin trend is charted over reported quarters, and none could be read for ${labelList([...companyNames.values()])}, so its margins are shown for a fiscal year.`] : []),
      ...(replaced === null ? [] : [replaced]),
      ...(annualOverview && replaced === null
        ? [(plan?.subjects.members.length ?? 0) > 1
          ? "Quarterly figures are not on file for every company, so each company's latest fiscal year is shown."
          : "Quarterly figures are not on file for this company, so its latest fiscal year is shown."]
        : []),
      ...defaults,
      ...scenarioNotes,
      ...(reading === null ? [UNCHECKED] : missing.length === 0 ? [] : [`Not covered by this answer: ${missing.join("; ")}.`]),
      ...(stillShown.length === 0 ? [] : [`Still shown as an input to another figure: ${labelList(stillShown)}.`]),
      ...(later.restated.length === 0 ? [] : [`Restated by a later filing, so not as first reported: ${labelList(later.restated)}.`]),
      ...(later.ownStatements.length === 0 ? [] : [`Taken from the filing's own statement of the quarter: ${labelList(later.ownStatements)}.`]),
    ].join(" ");
    const blocks = [
      publication.block,
      ...(cause.asked && cause.block !== null ? [cause.block] : []),
      ...(note === "" ? [] : [noteBlock({ snapshotId: publication.snapshot_id, asOf: publication.block.as_of }, "uncovered", note)]),
    ];
    // The scope names the companies and figures the published plan answered,
    // so a follow-up ("why did it change?") continues them (#378 review, #425).
    const saved = scope === null || plan === null ? scope : {
      ...scope,
      // Its figures are in this answer, whatever an evidence follow-up re-read.
      reads: "financial_answer" as const,
      companies: answeredCompanies(plan.subjects.members.map((member) => member.subject_ref.id), scope, turn.labels),
      metrics: planMetrics(plan),
      ...(shownPeriod === null ? {} : { latest_period: shownPeriod }),
      ...(reading === null ? { coverage_unchecked: true as const } : {}),
    };
    // It replaces a gap another attempt of the turn saved under its id. A
    // user message a client named before #550 may still hold that id, in any thread.
    const inserted = await tx.client.query(
      `insert into chat_messages (message_id, thread_id, role, snapshot_id, blocks, content_hash, research_scope)
       select $1::uuid, t.thread_id, 'assistant'::chat_role, $3::uuid, $4::jsonb, $5, $7::jsonb
         from chat_threads t where t.thread_id = $2::uuid and t.user_id = $6::uuid
       on conflict (message_id) do update
         set snapshot_id = excluded.snapshot_id, blocks = excluded.blocks, content_hash = excluded.content_hash, research_scope = excluded.research_scope
        where chat_messages.thread_id = excluded.thread_id
          and chat_messages.role = 'assistant'
       returning message_id`,
      [
        messageId,
        threadId,
        publication.snapshot_id,
        JSON.stringify(blocks),
        contentHashForText(JSON.stringify(blocks)),
        tx.run.user_id,
        saved === null ? null : JSON.stringify(saved),
      ],
    );
    if (inserted.rows.length === 0) throw new ParentRefusedError("the chat thread no longer belongs to the run's owner, or another message holds the answer's id");
    // As any saved message does, so the thread never points at a replaced gap's snapshot.
    await tx.client.query(`update chat_threads set latest_snapshot_id = $2::uuid, updated_at = now() where thread_id = $1::uuid`, [threadId, publication.snapshot_id]);
  };
}

// The reported figures an answer took from a later statement. The superseded
// number is not named: a plan has one basis, so the engine has not certified it.
// A derived quarter was never stated, so a filing's line for it restates nothing.
// A figure equal to the first report is as first reported, however it got there.
async function laterFigures(client: SqlExecutor, runId: string, names: ReadonlyMap<string, string>): Promise<{ restated: string[]; ownStatements: string[] }> {
  const { rows } = await client.query<{ bound_payload: BoundFactInputV1; derived: boolean; changed: boolean }>(
    `select i.bound_payload, coalesce(starts_with(c.source_context_ref, $2), false) as derived,
            f.value_num is distinct from o.value_num as changed
       from financial_run_inputs i
       join facts f on f.fact_id = i.fact_id
       left join facts o on o.fact_id = f.supersedes
       left join fact_financial_contexts c on c.fact_id = f.supersedes
      where i.run_id = $1 and f.method = 'restated' order by i.input_slot`,
    [runId, SEC_DERIVATION_LOCATOR],
  );
  const figures = (kept: typeof rows) => [...new Set(kept.map(({ bound_payload: { subject_ref, metric, period, inference } }) => {
    const measure = lowercaseUnlessAcronym(figureLabel(metric.metric_key, inference) ?? metric.metric_key);
    const name = names.get(subject_ref.id.toLowerCase());
    return `${name === undefined ? "" : `${name}'s `}${measure} in ${boundPeriodText(period, period.kind === "instant")}`;
  }))];
  return { restated: figures(rows.filter((row) => !row.derived && row.changed)), ownStatements: figures(rows.filter((row) => row.derived)) };
}

// A read a statement error fails rolls back to its savepoint, so the
// transaction can still save the answer, as bind-inputs.ts reads evidence.
function inSavepoints(client: SqlExecutor, evidence: FinancialEvidencePort): FinancialEvidencePort {
  return {
    ...evidence,
    async listInputCandidates(request) {
      await client.query("savepoint candidate_read");
      const page = await evidence.listInputCandidates(request);
      await client.query(page.status === "error" ? "rollback to savepoint candidate_read" : "release savepoint candidate_read");
      return page;
    },
  };
}

const withoutAsks = (reading: ScopeProposal, facets: ReadonlyArray<ScopeFacet>): ScopeProposal => ({ ...reading, asks: new Set([...reading.asks].filter((facet) => !facets.includes(facet))) });

/**
 * The companies a turn answered for, in its order. A missing label marks an
 * auto-selected peer (local-runtime.ts turnScope), so each keeps the scope's
 * entry; one the scope lacks (a clarification pick, the company two listings
 * name) takes the label the request gave it, and one the request gave none is
 * a peer the overview selected.
 */
function answeredCompanies(issuerIds: ReadonlyArray<string>, scope: ResearchScope, labels: ReadonlyMap<string, string>): ResearchScope["companies"] {
  const kept = new Map(scope.companies.map((company) => [company.issuer_id.toLowerCase(), company]));
  return issuerIds.map((id) => {
    const labelled = labels.get(id.toLowerCase());
    return kept.get(id.toLowerCase()) ?? (labelled === undefined ? { issuer_id: id } : { issuer_id: id, label: labelled });
  });
}

const figureKey = (node: OperationNode) => node.operation === "reported_metric" ? node.metric_key : node.operation;

// The figures a node shows: a change, sum, ratio, threshold or ranking is of
// the figures it reads.
function figuresOf(nodes: ReadonlyMap<string, OperationNode>): (node: OperationNode) => OperationNode[] {
  const figures = (node: OperationNode): OperationNode[] =>
    Object.hasOwn(SCOPE_METRICS, figureKey(node)) ? [node] : operationDependencies(node).flatMap((id) => figures(nodes.get(id)!));
  return figures;
}

function shownFigures(plan: FinancialPlan): OperationNode[] {
  const nodes = new Map(plan.operations.map((node) => [node.node_id, node]));
  const figures = figuresOf(nodes);
  return plan.outputs.flatMap((output) => figures(nodes.get(output.node_id)!));
}

// The figures a plan shows, as the chat scope names them.
function planMetrics(plan: FinancialPlan): RequestedMetric[] {
  const keys = new Set(shownFigures(plan).flatMap((node) => SCOPE_METRICS[figureKey(node)] ?? []));
  return [...keys].map((key) => proposedMetric(key, null, null)!);
}

const NEVER_PLANNED: Partial<Readonly<Record<ScopeFacet, string>>> = {
  segments: "revenue by segment",
  peers: "peers the question did not name",
  price_window: "a stock price return",
  price_history: "a stock price return over a window other than year to date",
  benchmark: "a comparison with a benchmark index",
  guidance: "company guidance",
};
const CATALOG = new Map(PROPOSABLE_METRICS.map((metric) => [metric.metric_key, metric]));

/**
 * What a question asks for, as the model read it, or keeps from its scope,
 * that its plan does not compute, so the answer names it instead of leaving it
 * out. Each company is checked on its own figures: what some companies'
 * figures answer is named for the others, by the label `labels` gives each
 * issuer. A cause asked for is named for each company the answer quotes none
 * for, by the name `cause` gives it.
 */
export function uncoveredAsks(
  reading: ScopeProposal,
  plan: FinancialPlan,
  cause: FiledCause,
  labels: ReadonlyMap<string, string> = new Map(),
  scope: Pick<ResearchScope, "metrics" | "inherited" | "segments" | "margin_trend" | "price_window" | "benchmark" | "guidance"> | null = null,
): string[] {
  const { asks: readAsks, offMetrics } = readingAsks(reading);
  const kept: ScopeFacet[] = scope === null ? [] : [
    ...(scope.segments ? ["segments" as const] : []),
    ...(scope.margin_trend ? ["margin_trend" as const] : []),
    ...(scope.price_window ? ["price_window" as const] : []),
    ...(scope.benchmark ? ["benchmark" as const] : []),
    ...(scope.guidance ? ["guidance" as const] : []),
  ];
  const asks = new Set([...readAsks, ...kept]);
  const nodes = new Map(plan.operations.map((node) => [node.node_id, node]));
  // A figure's period and company are those of its reported inputs.
  const input = (node: OperationNode) => nodes.get(operationDependencies(node)[0]!)!;
  const periodOf = (node: OperationNode): string => node.operation === "reported_metric" ? JSON.stringify(node.period) : periodOf(input(node));
  const slotOf = (node: OperationNode): string => node.operation === "reported_metric" ? node.subject_slot : slotOf(input(node));
  const shown = shownFigures(plan);
  const reached = [...dependencyClosure(plan, plan.outputs.map((output) => output.node_id))].map((id) => nodes.get(id)!);
  const companies = plan.subjects.members.map((member) => {
    const ofCompany = (node: OperationNode) => slotOf(node) === member.slot_id;
    const own = shown.filter(ofCompany);
    const margins = own.filter((node) => node.operation === "gross_margin" || node.operation === "operating_margin" || node.operation === "net_margin");
    return {
      issuer: member.subject_ref.id.toLowerCase(),
      label: labels.get(member.subject_ref.id.toLowerCase()),
      shown: own,
      reached: reached.filter(ofCompany),
      read: new Set(own.flatMap((node) => [figureKey(node), SCOPE_METRICS[figureKey(node)] ?? []].flat())),
      marginPeriods: new Set(margins.map(periodOf)).size,
    };
  });
  type Company = (typeof companies)[number];
  // An engine figure is as filings state it, so a qualified metric is computed
  // only as its base's growth (a change whose two inputs are that figure itself,
  // not a ratio or sum that reads it) or its trend (it over several periods).
  const computes = (metric: RequestedMetric, company: Company) => {
    const ofBase = (node: OperationNode) => SCOPE_METRICS[figureKey(node)] === metric.base;
    if (metric.adjustment !== undefined) return false;
    if (metric.qualifier === "growth") {
      return company.reached.some((node) => (node.operation === "percent_change_positive_base" || node.operation === "absolute_change") &&
        ofBase(nodes.get(node.current)!) && ofBase(nodes.get(node.prior)!));
    }
    return metric.qualifier === "trend" && new Set(company.shown.filter(ofBase).map(periodOf)).size > 1;
  };
  const named = [...reading.metrics, ...(scope?.inherited.includes("metrics") ? scope.metrics : [])];
  const metrics = [...new Map(named
    .filter((metric) => CATALOG.has(metric.metric_key))
    .flatMap((metric) => metric.metric_key === "balance_sheet" ? BALANCE_SHEET_ITEMS.map((key) => CATALOG.get(key)!) : [metric])
    .filter((metric) => !offMetrics.has(metric.metric_key))
    .map((metric) => [metric.metric_key, metric])).values()];
  const items = reading.income_items.map((item) => ({ text: item.replaceAll("_", " "), missing: (company: Company) => !company.read.has(INCOME_ITEM_FIGURE[item] ?? "") }));
  const marginItems = items.filter((item) => item.text.endsWith("margin"));
  // Each ask, in the order the question gives them, and whether a company's figures leave it out.
  const asked: ReadonlyArray<Readonly<{ text: string; missing: (company: Company) => boolean }>> = [
    // The income items name its figures more closely than the whole statement does.
    ...metrics.filter((metric) => !(metric.metric_key === "income_statement" && reading.income_items.length > 0))
      .map((metric) => ({ text: lowercaseUnlessAcronym(metric.label), missing: (company: Company) => !company.read.has(metric.metric_key) })),
    ...named.filter((metric) => metric.base !== undefined && !offMetrics.has(metric.metric_key))
      .map((metric) => ({ text: lowercaseUnlessAcronym(metric.label), missing: (company: Company) => !computes(metric, company) })),
    ...items,
    // A margin item left out names the margin already.
    ...(asks.has("margin_trend") ? [{ text: "a margin over several periods", missing: (company: Company) => company.marginPeriods < 2 }]
      : asks.has("margins") ? [{ text: "a margin", missing: (company: Company) => company.marginPeriods === 0 && !marginItems.some((item) => item.missing(company)) }]
      : []),
  ];
  const lackingIn = (ask: (typeof asked)[number], label = (company: Company) => company.label) => {
    const lacking = companies.filter(ask.missing);
    if (lacking.length === 0) return [];
    const labelled = lacking.flatMap((company) => label(company) ?? []);
    return [lacking.length < companies.length && labelled.length === lacking.length ? `${ask.text} for ${labelList(labelled)}` : ask.text];
  };
  return [
    ...asked.flatMap((ask) => lackingIn(ask)),
    ...Object.entries(NEVER_PLANNED).flatMap(([facet, item]) => asks.has(facet as ScopeFacet) ? [item] : []),
    ...(cause.asked ? lackingIn({ text: "the cause of these figures", missing: (company) => !cause.quoted.has(company.issuer) }, (company) => cause.names.get(company.issuer)) : []),
  ];
}

/** The metrics a question turned off that its answer still shows, as inputs the engine shows beside a figure (#324). */
export function shownTurnedOff(reading: ScopeProposal, plan: FinancialPlan): string[] {
  const { offMetrics } = readingAsks(reading);
  return planMetrics(plan).filter((metric) => offMetrics.has(metric.metric_key)).map((metric) => lowercaseUnlessAcronym(metric.label));
}

// A saved message as the thread reads it; undefined when it cannot be read
// back, so the turn completes without it.
async function readBack(db: SqlExecutor, threadId: string, messageId: string): Promise<ChatReadMessage | null | undefined> {
  try {
    return await readChatMessage(db, { thread_id: threadId, message_id: messageId });
  } catch (error) {
    logUnreadMessage(messageId, error);
    return undefined;
  }
}

// A gap an earlier attempt of the turn saved.
async function savedGap(db: SqlExecutor, threadId: string, messageId: string): Promise<ChatFinancialTurn> {
  return { kind: "saved", message_id: messageId, message: (await readBack(db, threadId, messageId)) ?? null };
}

async function published(db: SqlExecutor, runId: string, threadId: string, messageId: string): Promise<ChatFinancialTurn> {
  const message = await readBack(db, threadId, messageId);
  return message === null ? gap("run_failed") : { kind: "published", run_id: runId, message_id: messageId, message: message ?? null };
}

// What an unsupported request asks for, by the planner's reason (its closed
// list), the cash-resilience view's or a named gap's (scope-figures.ts); any
// other reason gets the plain text, so no model-written words reach the gap.
const REASON_TEXT: Readonly<Record<Exclude<UnsupportedReason, "other"> | typeof CASH_RESILIENCE_VIEW | NamedGap, string>> = {
  segments: "revenue or results by business segment",
  forecast: "guidance, estimates or forecasts",
  adjusted: "adjusted or non-GAAP figures",
  undefined_metric: "a metric with no verified definition",
  cash_resilience_view: "cash resilience is an annual view without scores, peer ranks, or cash and debt measures",
  valuation_period: "a market capitalization or P/E ratio at a fiscal period, as a valuation is calculated only at the current price",
  trailing_twelve_months: "figures for the trailing twelve months",
  range: "figures over a range of periods",
  relative_period: "a period named relative to now, such as last year",
  peers: "peers the question does not name, beside figures other than the income statement",
  unquartered_trend: "a margin trend, which is charted over reported quarters, and none could be read for this company",
};

function gap(reason_code: ChatGap, planned?: PlanningResult): Extract<ChatFinancialTurn, { kind: "gap" }> {
  const asked = reason_code === "unsupported" && planned?.outcome === "unsupported" ? planned.reason : null;
  if (asked === SCENARIO_INPUTS) return { kind: "gap", reason_code, text: SCENARIO_DECLINE };
  const reason = asked !== null && Object.hasOwn(REASON_TEXT, asked) ? REASON_TEXT[asked as keyof typeof REASON_TEXT] : null;
  return { kind: "gap", reason_code, text: reason === null ? GAP_TEXT[reason_code] : `${UNSUPPORTED}: ${reason}.` };
}
