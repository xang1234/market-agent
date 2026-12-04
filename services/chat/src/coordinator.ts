import { answerMessageId, contentHashForText, financialMessageId, stableUuid } from "./chat-ids.ts";
import { ANALYST_AGENT_BUNDLE_ID, DEFAULT_BUNDLE_ID, chooseBundleIdForSubjectKind } from "./bundle-routing.ts";
import { companyKey, extractSubjectMentions } from "./subject-extraction.ts";
import {
  createChatSseSequencer,
  type ChatSseEvent,
  type ChatSseWireEventType,
} from "./sse.ts";
import type {
  ChatResolvedSubjectPreResolution,
  ChatSubjectPreResolution,
  ChatSubjectPreResolver,
} from "./subjects.ts";
import type {
  RunActivityInput,
  RunActivityScope,
  RunActivityStage,
  SubjectRefJson,
} from "../../observability/src/run-activity.ts";
import {
  createTurnToolPolicy,
  interceptToolCall,
  loadToolRegistry,
  type JsonValue,
  type ToolCallBudgetDecision,
  type ToolDefinition,
  type ToolRegistry,
} from "../../tools/src/index.ts";

import type { ChatClarificationAnswer, ChatFinancialRuntime } from "./financial-runtime.ts";
import {
  ChatMessageUnreadError,
  ChatSnapshotSealError,
  logUnreadMessage,
  sealedCompletion,
  type ChatCommittedMessage,
  type ChatReadMessage,
} from "./messages.ts";
import { financialAwareRunner, offeredChoicesRunner } from "./financial-turn.ts";
import { workSummaryRunner, type ChatWorkSummarySave } from "./work-summary.ts";
import { companyNameIn, companyWordsIn, type CompanyChange, type ResearchScope, type ScopeProposal } from "./research-scope.ts";
import type { AssertionReport } from "./assertions.ts";
import type { BlockProof } from "../../snapshot/src/block-proof.ts";
import { ChatTurnStoppedError, claimAnswerSave, TurnStop } from "./turn-stop.ts";

// The claims an answer quoted that its seal left out, by claim id (#557):
// withdrawn, no longer citable; unchecked, being changed by another session,
// so they could not be checked.
// Here, not in llm-runtime.ts: the engine typecheck reaches this file and must not
// reach services/llm.
export type DroppedClaims = Readonly<{ withdrawn: ReadonlyArray<string>; unchecked: ReadonlyArray<string> }>;

export type ChatTurnInput = {
  threadId: string;
  runId: string;
  turnId?: string;
  subjectText?: string;
  userIntent?: string;
  userId?: string;
  /** The user's pick for a financial clarification offered by an earlier turn. */
  clarificationAnswer?: ChatClarificationAnswer;
};

export type ChatTurnEmit = (
  type: ChatSseWireEventType,
  payload?: Record<string, unknown>,
) => ChatSseEvent;

export type ChatTurnRunContext = ChatTurnInput & {
  // The turn's primary company (the first of subjectPreResolutions).
  subjectPreResolution?: ChatResolvedSubjectPreResolution;
  // Every company the turn covers, primary first (see resolveTurnSubjects).
  subjectPreResolutions?: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  // Companies a comparison named that could not be found; the answer says so.
  unresolvedMentions?: ReadonlyArray<string>;
  // The turn's one reading of its question (scope-proposal.ts), shared by every caller; null when there is none.
  reading?: (beforeModelCall?: () => void) => Promise<ScopeProposal | null>;
  // When that reading started (performance.now()), or undefined before any caller started it.
  readingStartedAt?: () => number | undefined;
  // Set when the analyst agent hands the financial lane a company to pick, so the lane reads its companies as the agent did.
  companiesByReading?: true;
  // Set when the analyst agent hands the turn on because its model failed before it read anything, so an answer with nothing to show says so (#695).
  modelFailed?: true;
  // Analyst prompt-template bundle selected for this turn. Derived from the
  // resolved subject's kind via chooseBundleIdForSubjectKind; falls back to
  // DEFAULT_BUNDLE_ID when no subject was provided. Same routing function
  // for ticker, theme, screen, and macro subjects — no per-kind branch
  // (fra-95e contract).
  bundleId: string;
  emit: ChatTurnEmit;
};

export type ChatTurnRunner = (context: ChatTurnRunContext) => Promise<void> | void;

export type ChatAnalystToolRuntimeInput = ChatTurnRunContext;

export type ChatAnalystToolRuntimeToolCall = {
  tool_call_id: string;
  tool_name: string;
  status: string;
  bundle_id: string;
  arguments?: JsonValue;
  result?: JsonValue;
  approval_required?: boolean;
  pending_action?: JsonValue;
};

export type ChatAnalystToolRuntimeVerification = {
  ok: boolean;
  failures?: ReadonlyArray<Record<string, unknown>>;
};

export type ChatAnalystToolRuntimeResult = {
  snapshot_id: string;
  blocks: ReadonlyArray<Record<string, unknown>>;
  verification: ChatAnalystToolRuntimeVerification;
  tool_calls?: ReadonlyArray<ChatAnalystToolRuntimeToolCall>;
  // The check of the answer's assertion list, which the answer is rendered from (#208).
  assertion_report?: AssertionReport;
  // Present while a judge reads the answer's analyst inferences, or one repair
  // round rewrites those it hid (answer-trace.ts): `blocks` show a line in each
  // judged one's place. watch calls its listener at once with the blocks as the
  // verdicts so far leave them, then again as each later verdict settles; done
  // settles, never rejecting, with the blocks to save and the report of what
  // the judge left out.
  judging?: {
    watch(listener: (blocks: ReadonlyArray<Record<string, unknown>>) => void): void;
    done: Promise<{ blocks: ReadonlyArray<Record<string, unknown>>; assertion_report?: AssertionReport }>;
  };
  // The deployment (channel/model) that wrote the narrative; absent when no
  // model answered (#183).
  answered_by?: string;
  // The research scope the answer covered (research-scope.ts), saved with it so
  // a follow-up keeps what it does not change (#206).
  research_scope?: ResearchScope;
  // The answer without claims its seal left out (#557), rendered again from
  // what is left: its blocks and, while a judge reads it, its judging.
  without?: (dropped: DroppedClaims) => Pick<ChatAnalystToolRuntimeResult, "blocks" | "judging">;
  // The answer call's token usage, reported on turn.completed so evals can
  // measure it (#181); not saved. A multi-call answer sums its calls, with
  // the prompt cache's reads and writes when the provider reports them.
  answer_usage?: {
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens?: number;
    cache_read_tokens?: number;
    cache_write_tokens?: number;
    llm_calls?: number;
  };
};

export type ChatAnalystToolRuntime = (
  input: ChatAnalystToolRuntimeInput,
) => Promise<ChatAnalystToolRuntimeResult> | ChatAnalystToolRuntimeResult;

// The analyst agent's answer to a turn (analyst-agent.ts); "pick_company" when a company the turn
// names is still to be picked, which the financial lane asks; null for a turn it reads nothing for,
// and "model_failed" for one its model failed before it read anything.
export type ChatAnalystAgent = (context: ChatTurnRunContext) => Promise<ChatAnalystToolRuntimeResult | "pick_company" | "model_failed" | null>;

export type ChatAnalystToolExecutor = (input: {
  tool: ToolDefinition;
  bundleId: string;
  toolCallId: string;
  toolName: string;
  arguments: Record<string, JsonValue>;
  idempotencyKey: string;
}) => Promise<JsonValue> | JsonValue;

export type ChatRunActivityReporter = {
  agentId: string;
  report(input: RunActivityInput, scope: RunActivityScope): Promise<void> | void;
  onError?: (error: unknown, input: RunActivityInput, scope: RunActivityScope) => void;
};

export type ChatThreadTitleGenerationInput = {
  threadId: string;
  runId: string;
  turnId: string;
  userId?: string;
  userIntent?: string;
  assistantText: string;
};

export type ChatThreadTitleGenerator = (
  input: ChatThreadTitleGenerationInput,
) => Promise<void> | void;

export type ChatSubjectClarificationRenderInput = {
  threadId: string;
  runId: string;
  turnId: string;
  preResolution: Exclude<ChatSubjectPreResolution, ChatResolvedSubjectPreResolution>;
};

export type ChatSubjectClarificationRenderResult = {
  blocks: ReadonlyArray<Record<string, unknown>>;
  content_hash: string;
  text: string;
  block_id?: string;
  block_kind?: string;
};

export type ChatSubjectClarificationRenderer = (
  input: ChatSubjectClarificationRenderInput,
) => Promise<ChatSubjectClarificationRenderResult> | ChatSubjectClarificationRenderResult;

export type ChatAssistantMessagePersistenceInput = {
  // Saves the message under this id: answerMessageId, or the financial lane's financialMessageId for a gap.
  message_id: string;
  threadId: string;
  runId: string;
  turnId: string;
  role: "assistant";
  blocks: ReadonlyArray<Record<string, unknown>>;
  content_hash: string;
  answered_by?: string;
  research_scope?: ResearchScope;
  // The blocks to seal and save in place of `blocks` when the seal leaves out
  // claims they quote that are no longer citable or cannot be checked (#557).
  // Without it, a seal that would leave one out is refused.
  without?: (dropped: DroppedClaims) => ReadonlyArray<Record<string, unknown>>;
  // Called once, after a verified seal of `blocks` and before the message is
  // saved, with the sealed snapshot and its blocks' proofs; the blocks it
  // returns are saved in place of `blocks`. They may differ from them only in
  // rich_text text segments, which neither the seal nor a proof reads.
  reveal?: (sealed: { snapshot_id: string; block_proofs: Readonly<Record<string, BlockProof>> }) =>
    Promise<{ blocks: ReadonlyArray<Record<string, unknown>>; content_hash: string }>;
};

// Resolves to the saved message as the thread's messages GET returns it.
export type ChatAssistantMessagePersistence = (
  input: ChatAssistantMessagePersistenceInput,
) => Promise<ChatReadMessage>;

export type ChatAssistantMessageCommit = (
  input: Omit<ChatAssistantMessagePersistenceInput, "message_id"> & { message_id?: string },
) => Promise<ChatCommittedMessage>;

export class ChatPersistenceContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChatPersistenceContractError";
  }
}

function committing(persist: ChatAssistantMessagePersistence): ChatAssistantMessageCommit {
  return async (input) => {
    if (!claimAnswerSave()) throw new ChatTurnStoppedError();
    let message: ChatReadMessage;
    try {
      message = await persist({ ...input, message_id: input.message_id ?? answerMessageId(input.threadId, input.runId, input.turnId) });
    } catch (error) {
      if (!(error instanceof ChatMessageUnreadError)) throw error;
      logUnreadMessage(error.message_id, error.cause);
      return { message_id: error.message_id, snapshot_id: error.snapshot_id, message: null };
    }
    if (message.thread_id !== input.threadId || message.role !== "assistant") {
      throw new ChatPersistenceContractError(
        `persistAssistantMessage must resolve to the assistant message it saved in thread ${input.threadId}; ` +
          `it returned role ${JSON.stringify(message.role)} in thread ${message.thread_id}`,
      );
    }
    return { message_id: message.message_id, snapshot_id: message.snapshot_id, message };
  };
}

export type ChatTurnHandle = {
  readonly input: ChatTurnInput;
  readonly completed: Promise<void>;
  readonly events: ReadonlyArray<ChatSseEvent>;
  currentSeq(): number;
  waitForEventCount(count: number): Promise<void>;
  subscribe(listener: (event: ChatSseEvent) => void): () => void;
};

/** Names one turn the way the stream route keys it. */
export type ChatTurnIds = { userId?: string; threadId: string; runId: string; turnId: string };

/** The caller's turn on a thread that is still in flight. */
export type ChatActiveRun = { runId: string; turnId: string };

/**
 * A retained turn of the caller's and where it stands: queued or running; ended
 * with turn.completed (naming its saved answer when it has one); ended with
 * turn.stopped, having saved nothing; or ended with turn.error, or with no
 * terminal event at all.
 */
export type ChatRunStatus =
  | { runId: string; turnId: string; status: "in_flight" }
  | { runId: string; turnId: string; status: "completed"; messageId?: string }
  | { runId: string; turnId: string; status: "stopped" }
  | { runId: string; turnId: string; status: "failed" };

/**
 * What a stop request did: stopped the turn (now or earlier); found it saving
 * its answer, so it ends as that save does; or found it already ended otherwise.
 */
export type ChatStopOutcome = "stopped" | "saving" | "ended";

export type ChatCoordinator = {
  getOrCreateTurn(input: ChatTurnInput): ChatTurnHandle;
  getTurn(input: ChatTurnInput): ChatTurnHandle | null;
  /** The turn with these ids, whatever input started it; never creates one. */
  findTurn(ids: ChatTurnIds): ChatTurnHandle | null;
  /** Stops the turn with these ids; null when there is none. Repeating it changes nothing. */
  stopTurn(ids: ChatTurnIds): ChatStopOutcome | null;
  /**
   * Runs `read` (the thread's messages, or null when the caller doesn't own the
   * thread) and pairs it with the caller's turns on the thread that this process
   * still retains (`runs`, oldest first, each one's status after the read), and
   * with the oldest of them still in flight: queued or running, with no
   * turn.completed or turn.error. A turn that ended during the read is reported
   * in flight only when the read lacks its answer, since the read may predate
   * the answer's commit; attaching replays its outcome. A turn whose saved answer
   * (answerMessageId or financialMessageId) the read holds is reported completed, though its runner
   * has not yet emitted turn.completed.
   */
  readThread<M extends { message_id: string }>(
    scope: { userId: string; threadId: string },
    read: () => Promise<ReadonlyArray<M> | null>,
  ): Promise<{ messages: ReadonlyArray<M>; activeRun: ChatActiveRun | null; runs: ReadonlyArray<ChatRunStatus> } | null>;
  stats(): ChatCoordinatorStats;
};

// strict (default): an answer that fails verification is a turn.error and nothing
// is shown. display_unverified (development only): the blocks are shown, labelled
// unverified with the failure reasons, and never persisted.
export type ChatVerificationMode = "strict" | "display_unverified";

// The companies the thread's previous answer covered, re-hydrated, so a
// follow-up ("compare it with AMD") can refer back to them.
export type ChatPriorSubjectsLoader = (input: {
  threadId: string;
  userId?: string;
}) => Promise<ReadonlyArray<ChatResolvedSubjectPreResolution>>;

export type ChatCoordinatorOptions = {
  runner?: ChatTurnRunner;
  loadPriorSubjects?: ChatPriorSubjectsLoader;
  // What a model reads the question to ask for (scope-proposal.ts proposeScope); absent, no turn has a reading.
  readQuestion?: (question: string, beforeModelCall?: () => void) => Promise<ScopeProposal | null>;
  verificationMode?: ChatVerificationMode;
  financialRuntime?: ChatFinancialRuntime;
  analystAgent?: ChatAnalystAgent;
  analystToolRuntime?: ChatAnalystToolRuntime;
  persistAssistantMessage?: ChatAssistantMessagePersistence;
  // Records how a saved answer's turn worked; absent, no answer keeps a "Worked for" line.
  saveWorkSummary?: ChatWorkSummarySave;
  preResolveSubject?: ChatSubjectPreResolver;
  renderSubjectClarification?: ChatSubjectClarificationRenderer;
  runActivity?: ChatRunActivityReporter;
  generateThreadTitle?: ChatThreadTitleGenerator;
  onThreadTitleGenerationError?: (
    error: unknown,
    input: ChatThreadTitleGenerationInput,
  ) => void;
  completedTurnRetentionMs?: number;
  maxCompletedTurns?: number;
  completedTurnTombstoneRetentionMs?: number;
  maxCompletedTurnTombstones?: number;
  now?: () => number;
};

export type ChatCoordinatorStats = {
  queuedThreadCount: number;
  retainedTurnCount: number;
  completedTurnCount: number;
  completedTurnTombstoneCount: number;
};

type EventCountWaiter = {
  count: number;
  resolve(): void;
  reject(error: Error): void;
};

type TurnRecord = {
  handle: MutableChatTurnHandle;
  completedAt: number | null;
};

type NormalizedChatTurnInput = ChatTurnInput & {
  turnId: string;
};

const DEFAULT_COMPLETED_TURN_RETENTION_MS = 5 * 60 * 1000;
const DEFAULT_MAX_COMPLETED_TURNS = 1000;
const DEFAULT_COMPLETED_TURN_TOMBSTONE_RETENTION_MS = 60 * 60 * 1000;
const DEFAULT_MAX_COMPLETED_TURN_TOMBSTONES = 10000;

export class ChatTurnUnavailableError extends Error {
  constructor(message = "chat turn history is not available") {
    super(message);
    this.name = "ChatTurnUnavailableError";
  }
}

export class ChatTurnInputMismatchError extends Error {
  constructor(message = "chat turn input does not match the existing turn") {
    super(message);
    this.name = "ChatTurnInputMismatchError";
  }
}

export function createChatCoordinator(
  options: ChatCoordinatorOptions = {},
): ChatCoordinator {
  const persistAssistantMessage = options.persistAssistantMessage && committing(options.persistAssistantMessage);
  const preResolveSubject = options.preResolveSubject;
  const analystToolRuntime = options.analystToolRuntime;
  const baseRunner = options.runner ?? (analystToolRuntime
    ? ((context) => toolBackedAnalystTurnRunner(context, {
      persistAssistantMessage,
      runtime: analystToolRuntime,
      verificationMode: options.verificationMode ?? "strict",
    }))
    : missingAnalystToolRuntimeRunner);
  const subjectAware = subjectAwareRunner(baseRunner, {
    persistAssistantMessage,
    preResolveSubject,
    loadPriorSubjects: options.loadPriorSubjects,
    renderSubjectClarification: options.renderSubjectClarification,
  });
  const { financialRuntime } = options;
  // Without the analyst agent the financial lane takes its turns and hands the rest to subjectAware. With it, the lane first
  // claims the fixed asks it answers with no model (#715, #803), and every other turn is the agent's, a fixed ask the lane
  // gives back included. A company the agent leaves to be picked goes to the lane's take, which hands on to subjectAware, never back.
  const financialLane = financialAwareRunner(subjectAware, { take: financialRuntime?.take, persistAssistantMessage });
  const agentSeat = options.analystAgent
    && analystAgentSeat({ next: subjectAware, picking: financialLane }, options.analystAgent, { persistAssistantMessage, verificationMode: options.verificationMode ?? "strict" });
  const seat: ChatTurnRunner = agentSeat ? financialAwareRunner(agentSeat, { take: financialRuntime?.claim, persistAssistantMessage }) : financialLane;
  const runner = workSummaryRunner(threadTitleGenerationRunner(runActivityReportingRunner(offeredChoicesRunner(readingRunner(seat, options.readQuestion), options.financialRuntime), options.runActivity), {
    generateThreadTitle: options.generateThreadTitle,
    onThreadTitleGenerationError: options.onThreadTitleGenerationError,
  }), { save: options.saveWorkSummary, now: options.now ?? Date.now });
  const completedTurnRetentionMs = nonNegativeFiniteNumber(
    options.completedTurnRetentionMs ?? DEFAULT_COMPLETED_TURN_RETENTION_MS,
    "completedTurnRetentionMs",
  );
  const maxCompletedTurns = nonNegativeInteger(
    options.maxCompletedTurns ?? DEFAULT_MAX_COMPLETED_TURNS,
    "maxCompletedTurns",
  );
  const completedTurnTombstoneRetentionMs = nonNegativeFiniteNumber(
    options.completedTurnTombstoneRetentionMs ?? DEFAULT_COMPLETED_TURN_TOMBSTONE_RETENTION_MS,
    "completedTurnTombstoneRetentionMs",
  );
  const maxCompletedTurnTombstones = nonNegativeInteger(
    options.maxCompletedTurnTombstones ?? DEFAULT_MAX_COMPLETED_TURN_TOMBSTONES,
    "maxCompletedTurnTombstones",
  );
  const now = options.now ?? Date.now;
  const threadQueues = new Map<string, Promise<void>>();
  const turns = new Map<string, TurnRecord>();
  const completedTurnTombstones = new Map<string, number>();

  const pruneCompletedTurnTombstones = (currentTime = now()) => {
    const cutoff = currentTime - completedTurnTombstoneRetentionMs;
    for (const [key, tombstonedAt] of completedTurnTombstones) {
      if (tombstonedAt < cutoff) {
        completedTurnTombstones.delete(key);
      }
    }

    const tombstones = [...completedTurnTombstones.entries()].sort((left, right) => left[1] - right[1]);
    while (tombstones.length > maxCompletedTurnTombstones) {
      const [oldestKey] = tombstones.shift()!;
      completedTurnTombstones.delete(oldestKey);
    }
  };

  const rememberEvictedCompletedTurn = (key: string, currentTime = now()) => {
    completedTurnTombstones.set(key, currentTime);
    pruneCompletedTurnTombstones(currentTime);
  };

  const pruneCompletedTurns = () => {
    const currentTime = now();
    pruneCompletedTurnTombstones(currentTime);
    const cutoff = currentTime - completedTurnRetentionMs;
    for (const [key, record] of turns) {
      if (record.completedAt !== null && record.completedAt < cutoff) {
        rememberEvictedCompletedTurn(key, currentTime);
        turns.delete(key);
      }
    }

    const completed = [...turns.entries()]
      .filter((entry): entry is [string, TurnRecord & { completedAt: number }] => entry[1].completedAt !== null)
      .sort((left, right) => left[1].completedAt - right[1].completedAt);

    while (completed.length > maxCompletedTurns) {
      const [oldestKey] = completed.shift()!;
      rememberEvictedCompletedTurn(oldestKey);
      turns.delete(oldestKey);
    }
  };

  return {
    getOrCreateTurn(input) {
      pruneCompletedTurns();
      const normalizedInput = normalizeTurnInput(input);
      const key = turnKey(normalizedInput);
      if (completedTurnTombstones.has(key)) {
        throw new ChatTurnUnavailableError();
      }
      const existing = turns.get(key)?.handle;
      if (existing) {
        assertSameTurnInput(existing.input, normalizedInput);
        return existing;
      }

      const handle = new MutableChatTurnHandle(normalizedInput, runner);
      const record: TurnRecord = { handle, completedAt: null };
      turns.set(key, record);
      void handle.completed.then(() => {
        record.completedAt = now();
        pruneCompletedTurns();
      });

      const previous = threadQueues.get(normalizedInput.threadId) ?? Promise.resolve();
      const queued = previous
        .catch(() => undefined)
        .then(() => handle.run());

      let queueEntry!: Promise<void>;
      queueEntry = queued.finally(() => {
        if (threadQueues.get(normalizedInput.threadId) === queueEntry) {
          threadQueues.delete(normalizedInput.threadId);
        }
      });
      threadQueues.set(normalizedInput.threadId, queueEntry);

      return handle;
    },
    getTurn(input) {
      pruneCompletedTurns();
      const normalizedInput = normalizeTurnInput(input);
      const handle = turns.get(turnKey(normalizedInput))?.handle ?? null;
      if (handle) {
        assertSameTurnInput(handle.input, normalizedInput);
      }
      return handle;
    },
    findTurn(ids) {
      pruneCompletedTurns();
      return turns.get(turnKey(normalizeTurnInput(ids)))?.handle ?? null;
    },
    stopTurn(ids) {
      pruneCompletedTurns();
      return turns.get(turnKey(normalizeTurnInput(ids)))?.handle.stop() ?? null;
    },
    async readThread(scope, read) {
      // Map order is creation order, which is the thread's queue order.
      const retained = () => [...turns.values()].filter((record) =>
        record.handle.input.userId === scope.userId && record.handle.input.threadId === scope.threadId
      );
      pruneCompletedTurns();
      const before = retained().filter((record) => record.completedAt === null && record.handle.terminal === null);
      const messages = await read();
      if (messages === null) return null;
      pruneCompletedTurns();
      const after = retained();
      const readIds = new Set(messages.map((message) => message.message_id));
      const runs = after.map((record) => runStatus(record, readIds));
      for (const record of new Set([...before, ...after.filter((r) => r.completedAt === null && r.handle.terminal === null)])) {
        const status = runStatus(record, readIds);
        const answered = status.status === "completed" && readIds.has(status.messageId as string);
        if (answered || (record.handle.terminal === null && record.completedAt !== null)) continue;
        const { runId, turnId } = record.handle.input as NormalizedChatTurnInput;
        return { messages, activeRun: { runId, turnId }, runs };
      }
      return { messages, activeRun: null, runs };
    },
    stats() {
      pruneCompletedTurns();
      let completedTurnCount = 0;
      for (const record of turns.values()) {
        if (record.completedAt !== null) {
          completedTurnCount += 1;
        }
      }
      return {
        queuedThreadCount: threadQueues.size,
        retainedTurnCount: turns.size,
        completedTurnCount,
        completedTurnTombstoneCount: completedTurnTombstones.size,
      };
    },
  };
}

// A run whose saved answer is in the read is completed, even before its runner
// emits turn.completed.
function runStatus(record: TurnRecord, readIds: ReadonlySet<string>): ChatRunStatus {
  const { threadId, runId, turnId } = record.handle.input as NormalizedChatTurnInput;
  const terminal = record.handle.terminal;
  const answerId = [financialMessageId(threadId, turnId), answerMessageId(threadId, runId, turnId)].find((id) => readIds.has(id));
  if (terminal === null && answerId !== undefined) return { runId, turnId, status: "completed", messageId: answerId };
  if (terminal?.type === "turn.completed") {
    return typeof terminal.message_id === "string"
      ? { runId, turnId, status: "completed", messageId: terminal.message_id }
      : { runId, turnId, status: "completed" };
  }
  if (terminal?.type === "turn.stopped") return { runId, turnId, status: "stopped" };
  if (terminal !== null || record.completedAt !== null) return { runId, turnId, status: "failed" };
  return { runId, turnId, status: "in_flight" };
}

function runActivityReportingRunner(
  runner: ChatTurnRunner,
  reporter: ChatRunActivityReporter | undefined,
): ChatTurnRunner {
  if (!reporter) return runner;

  return async (context) => {
    const scope = context.userId ? { userId: context.userId } : null;
    const report = (
      stage: RunActivityStage,
      summary: string,
      payload: Record<string, unknown>,
    ) => {
      if (!scope) return;
      const input = {
        agent_id: reporter.agentId,
        stage,
        subject_refs: subjectRefsFromPayload(context, payload),
        source_refs: sourceRefsFromPayload(payload),
        summary,
      };
      try {
        const result = reporter.report(input, scope);
        if (result && typeof result.then === "function") {
          result.catch((error) => {
            reporter.onError?.(error, input, scope);
          });
        }
      } catch (error) {
        // Run activity is user-facing telemetry; reporter failures must not
        // fail the chat turn itself.
        reporter.onError?.(error, input, scope);
      }
    };
    const emit: ChatTurnEmit = (type, payload = {}) => {
      const event = context.emit(type, payload);
      switch (type) {
        case "turn.started":
          report("reading", "Reading run inputs.", payload);
          break;
        case "tool.started":
          report("investigating", `Running ${toolNameFromPayload(payload)}.`, payload);
          break;
        case "turn.completed":
          report("found", "Completed run output.", payload);
          break;
        case "turn.error":
          report("dismissed", "Dismissed failed run output.", payload);
          break;
        default:
          break;
      }
      return event;
    };

    try {
      await runner({ ...context, emit });
    } catch (error) {
      report("dismissed", "Dismissed failed run output.", {});
      throw error;
    }
  };
}

function threadTitleGenerationRunner(
  runner: ChatTurnRunner,
  options: {
    generateThreadTitle?: ChatThreadTitleGenerator;
    onThreadTitleGenerationError?: (
      error: unknown,
      input: ChatThreadTitleGenerationInput,
    ) => void;
  },
): ChatTurnRunner {
  const generateThreadTitle = options.generateThreadTitle;
  if (!generateThreadTitle) return runner;

  return async (context) => {
    const assistantTextParts: string[] = [];
    let completed = false;
    let clarification = false;
    const emit: ChatTurnEmit = (type, payload = {}) => {
      if (type === "block.delta") {
        const text = textFromBlockDeltaPayload(payload);
        if (text) assistantTextParts.push(text);
      }
      if (type === "turn.completed") {
        completed = true;
        // Unverified answers (display_unverified mode) are not saved, so they don't title the thread.
        clarification = payload.clarification === true || payload.unverified !== undefined;
        // An answer shown before its turn completed (answer.shown) streams
        // no deltas; its saved message holds its text.
        if (assistantTextParts.length === 0) assistantTextParts.push(...messageTexts(payload.message));
      }
      return context.emit(type, payload);
    };

    await runner({ ...context, emit });

    const assistantText = assistantTextParts.join("").trim();
    if (!completed || clarification || assistantText.length === 0) return;

    const input: ChatThreadTitleGenerationInput = {
      threadId: context.threadId,
      runId: context.runId,
      turnId: context.turnId ?? context.runId,
      ...(context.userId ? { userId: context.userId } : {}),
      ...(context.userIntent ? { userIntent: context.userIntent } : {}),
      assistantText,
    };

    try {
      const result = generateThreadTitle(input);
      if (result && typeof result.then === "function") {
        result.catch((error) => {
          options.onThreadTitleGenerationError?.(error, input);
        });
      }
    } catch (error) {
      options.onThreadTitleGenerationError?.(error, input);
    }
  };
}

function textFromBlockDeltaPayload(payload: Record<string, unknown>): string | null {
  const delta = payload.delta;
  if (delta === null || typeof delta !== "object") return null;
  return segmentText((delta as { segment?: unknown }).segment);
}

// A segment as the reader sees it: a ref as its displayed value.
function segmentText(segment: unknown): string | null {
  if (segment === null || typeof segment !== "object") return null;
  const { text, format } = segment as { text?: unknown; format?: unknown };
  return typeof text === "string" ? text : typeof format === "string" ? format : null;
}

function messageTexts(message: unknown): string[] {
  const blocks = message !== null && typeof message === "object" ? (message as { blocks?: unknown }).blocks : undefined;
  return (Array.isArray(blocks) ? blocks : []).flatMap((block) => {
    // Commentary appended after the answer was shown does not title the thread.
    if (block?.analyst_commentary === true) return [];
    const segments = block !== null && typeof block === "object" ? (block as { segments?: unknown }).segments : undefined;
    return (Array.isArray(segments) ? segments : []).flatMap((segment) => segmentText(segment) ?? []);
  });
}

function toolNameFromPayload(payload: Record<string, unknown>): string {
  return typeof payload.tool_name === "string" && payload.tool_name.trim() !== ""
    ? payload.tool_name
    : "tool";
}

function sourceRefsFromPayload(payload: Record<string, unknown>): string[] {
  const sourceRefs = payload.source_refs;
  if (!Array.isArray(sourceRefs)) return [];
  return sourceRefs.filter((sourceRef): sourceRef is string =>
    typeof sourceRef === "string" && sourceRef.trim() !== ""
  );
}

function subjectRefsFromPayload(
  context: ChatTurnRunContext,
  payload: Record<string, unknown>,
): SubjectRefJson[] {
  const payloadSubjectRefs = payload.subject_refs;
  if (Array.isArray(payloadSubjectRefs)) {
    return payloadSubjectRefs.filter(isSubjectRefJson);
  }
  if (isSubjectRefJson(payload.subject_ref)) {
    return [payload.subject_ref];
  }
  const preResolution = context.subjectPreResolution;
  return preResolution?.status === "resolved" ? [preResolution.subject_ref] : [];
}

function isSubjectRefJson(value: unknown): value is SubjectRefJson {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as { kind?: unknown }).kind === "string" &&
    typeof (value as { id?: unknown }).id === "string" &&
    (value as { kind: string }).kind.trim() !== "" &&
    (value as { id: string }).id.trim() !== ""
  );
}

function normalizeTurnInput(input: ChatTurnInput): NormalizedChatTurnInput {
  const subjectText = nonEmptySubjectText(input.subjectText);
  const userIntent = nonEmptySubjectText(input.userIntent);
  return {
    threadId: input.threadId,
    runId: input.runId,
    turnId: input.turnId ?? input.runId,
    ...(subjectText ? { subjectText } : {}),
    ...(userIntent ? { userIntent } : {}),
    ...(input.userId ? { userId: input.userId } : {}),
    ...(input.clarificationAnswer ? { clarificationAnswer: { ...input.clarificationAnswer } } : {}),
  };
}

function turnKey(input: NormalizedChatTurnInput): string {
  return JSON.stringify([input.userId ?? null, input.threadId, input.runId, input.turnId]);
}

function assertSameTurnInput(existing: ChatTurnInput, incoming: ChatTurnInput) {
  if (
    existing.threadId !== incoming.threadId ||
    existing.runId !== incoming.runId ||
    existing.turnId !== incoming.turnId ||
    existing.subjectText !== incoming.subjectText ||
    existing.userIntent !== incoming.userIntent ||
    existing.userId !== incoming.userId ||
    existing.clarificationAnswer?.clarification_id !== incoming.clarificationAnswer?.clarification_id ||
    existing.clarificationAnswer?.choice_id !== incoming.clarificationAnswer?.choice_id
  ) {
    throw new ChatTurnInputMismatchError();
  }
}

class MutableChatTurnHandle implements ChatTurnHandle {
  readonly input: ChatTurnInput;
  readonly completed: Promise<void>;

  #events: ChatSseEvent[] = [];
  #terminal: ChatSseEvent | null = null;
  #listeners = new Set<(event: ChatSseEvent) => void>();
  #waiters: EventCountWaiter[] = [];
  #completedResolve!: () => void;
  #settled = false;
  #runner: ChatTurnRunner;
  #sequencer: ReturnType<typeof createChatSseSequencer>;
  #startedEvent: ChatSseEvent | null = null;
  #stop = new TurnStop();
  #stopped = Promise.withResolvers<void>();

  constructor(
    input: ChatTurnInput,
    runner: ChatTurnRunner,
  ) {
    this.input = Object.freeze({ ...input });
    this.#runner = runner;
    this.#sequencer = createChatSseSequencer({
      threadId: this.input.threadId,
      runId: this.input.runId,
      turnId: this.input.turnId,
    });
    this.completed = new Promise<void>((resolve) => {
      this.#completedResolve = resolve;
    });
  }

  get events(): ReadonlyArray<ChatSseEvent> {
    return [...this.#events];
  }

  currentSeq(): number {
    return this.#events.at(-1)?.seq ?? 0;
  }

  /** The turn's first turn.completed, turn.error or turn.stopped. */
  get terminal(): ChatSseEvent | null {
    return this.#terminal;
  }

  stop(): ChatStopOutcome {
    if (this.#terminal !== null) return this.#terminal.type === "turn.stopped" ? "stopped" : "ended";
    if (this.#stop.stop() === "saving") return "saving";
    this.#emit("turn.stopped");
    // The thread's next turn starts once the stopped work's calculation is released: asked again, it finds the run free.
    void this.#stop.released.then(() => this.#stopped.resolve());
    return "stopped";
  }

  async run(): Promise<void> {
    try {
      // A turn stopped while queued never starts.
      if (this.#stop.state !== "stopped") {
        // bundleId is a placeholder here — subjectAwareRunner (always the
        // outermost wrapper, see createChatCoordinator) overwrites it on
        // every path before invoking the inner runner.
        const work = Promise.resolve(this.#stop.run(() => this.#runner({ ...this.input, emit: this.#emit, bundleId: DEFAULT_BUNDLE_ID })));
        // A stopped turn's work ends at its next model call, save or fenced write; the thread's next turn waits only for the stop's releases.
        work.catch((error: unknown) => {
          if (this.#stop.state === "stopped" && !(error instanceof ChatTurnStoppedError)) console.error("[chat] a stopped turn's work failed", error);
        });
        await Promise.race([work, this.#stopped.promise]);
      }
    } catch (error) {
      this.#emit("turn.error", {
        error_code: errorCode(error),
        message: errorMessage(error),
      });
    } finally {
      this.#settled = true;
      this.rejectUnsatisfiedWaiters();
      this.#completedResolve();
    }
  }

  #emit: ChatTurnEmit = (type, payload = {}) => {
    if (type === "turn.started" && this.#startedEvent) {
      if (Object.keys(payload).length === 0) {
        return this.#startedEvent;
      }
      const event = this.#sequencer.next(type, payload);
      this.#startedEvent = event;
      return this.append(event);
    }
    if (type !== "turn.started" && this.#startedEvent === null) {
      this.#startedEvent = this.append(this.#sequencer.next("turn.started"));
    }
    const event = this.#sequencer.next(type, payload);
    if (type === "turn.started") {
      this.#startedEvent = event;
    }
    return this.append(event);
  };

  waitForEventCount(count: number): Promise<void> {
    if (!Number.isInteger(count) || count < 0) {
      return Promise.reject(new Error("waitForEventCount requires a non-negative integer"));
    }
    if (this.#events.length >= count) {
      return Promise.resolve();
    }
    if (this.#settled) {
      return Promise.reject(new Error(`turn completed before ${count} events were emitted`));
    }

    return new Promise<void>((resolve, reject) => {
      this.#waiters.push({ count, resolve, reject });
    });
  }

  subscribe(listener: (event: ChatSseEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  private append(event: ChatSseEvent): ChatSseEvent {
    const immutableEvent = deepFreeze(cloneEvent(event));
    // Nothing a stopped turn's work goes on to emit reaches its stream.
    if (this.#terminal?.type === "turn.stopped") return immutableEvent;
    this.#events.push(immutableEvent);
    if (this.#terminal === null && (event.type === "turn.completed" || event.type === "turn.error" || event.type === "turn.stopped")) {
      this.#terminal = immutableEvent;
    }
    for (const listener of [...this.#listeners]) {
      try {
        listener(immutableEvent);
      } catch {
        this.#listeners.delete(listener);
      }
    }
    this.resolveReadyWaiters();
    return immutableEvent;
  }

  private resolveReadyWaiters() {
    const pending: EventCountWaiter[] = [];
    for (const waiter of this.#waiters) {
      if (this.#events.length >= waiter.count) {
        waiter.resolve();
      } else {
        pending.push(waiter);
      }
    }
    this.#waiters = pending;
  }

  private rejectUnsatisfiedWaiters() {
    const pending = this.#waiters;
    this.#waiters = [];
    for (const waiter of pending) {
      waiter.reject(new Error(`turn completed before ${waiter.count} events were emitted`));
    }
  }
}

function subjectAwareRunner(
  runner: ChatTurnRunner,
  options: {
    persistAssistantMessage?: ChatAssistantMessageCommit;
    preResolveSubject?: ChatSubjectPreResolver;
    loadPriorSubjects?: ChatPriorSubjectsLoader;
    renderSubjectClarification?: ChatSubjectClarificationRenderer;
  } = {},
): ChatTurnRunner {
  return async (context) => {
    const explicitSubject = nonEmptySubjectText(context.subjectText);

    // An explicit subject (e.g. a thread opened from a ticker page) must resolve;
    // an unresolved one is a clarification, not a silent fallback.
    if (explicitSubject) {
      if (!options.preResolveSubject) {
        throw new Error("subject pre-resolver is not configured");
      }
      const preResolution = await options.preResolveSubject({ text: explicitSubject });
      if (preResolution.status !== "resolved") {
        await emitSubjectClarificationTurn(context, preResolution, {
          persistAssistantMessage: options.persistAssistantMessage,
          renderSubjectClarification: options.renderSubjectClarification,
        });
        return;
      }
      const added = comparedAdditions(await context.reading?.() ?? null);
      if (added.length > 0) {
        const named = await resolveNames(added, options.preResolveSubject);
        const [ambiguous] = named.ambiguous;
        if (ambiguous) {
          await emitSubjectClarificationTurn(context, ambiguous, {
            persistAssistantMessage: options.persistAssistantMessage,
            renderSubjectClarification: options.renderSubjectClarification,
          });
          return;
        }
        const subjects = distinctCompanies([preResolution, ...named.resolved]).slice(0, MAX_TURN_SUBJECTS);
        await runResolvedSubjectTurn(runner, { ...context, unresolvedMentions: named.notFound }, subjects);
        return;
      }
      await runResolvedSubjectTurn(runner, context, [preResolution]);
      return;
    }

    // The chat UI attaches no subject, so ground the turn in the companies the
    // message names ("compare NVDA and AMD"), or the ones a follow-up refers
    // back to ("compare it with AMD"). Messages with no company fall through to
    // the default analyst bundle, without nagging for clarification.
    if (options.preResolveSubject) {
      const turn = await resolveTurnSubjects(context, options.preResolveSubject, options.loadPriorSubjects);
      // A comparison must cover every company it names: ask about an ambiguous one
      // rather than answering about the rest.
      if (turn.ambiguous) {
        await emitSubjectClarificationTurn(context, turn.ambiguous, {
          persistAssistantMessage: options.persistAssistantMessage,
          renderSubjectClarification: options.renderSubjectClarification,
        });
        return;
      }
      if (turn.clarify) {
        await emitClarificationTurn(context, turn.clarify, options.persistAssistantMessage);
        return;
      }
      if (turn.subjects.length > 0) {
        await runResolvedSubjectTurn(runner, { ...context, unresolvedMentions: turn.notFound }, turn.subjects);
        return;
      }
    }

    await runner({ ...context, bundleId: DEFAULT_BUNDLE_ID });
  };
}

export const MAX_TURN_SUBJECTS = 5;

type Unresolved = Exclude<ChatSubjectPreResolution, ChatResolvedSubjectPreResolution>;

export type TurnSubjects = {
  subjects: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  // Those carried from the previous answer that the turn does not name.
  carried?: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  // A company the turn names to ask about. With named, which lists in the
  // order written every company it names beside the carried ones, it is asked
  // about beside them; without, it is a company to drop, asked about alone.
  ambiguous?: Unresolved;
  named?: ReadonlyArray<ChatSubjectPreResolution>;
  notFound: ReadonlyArray<string>;
  // A follow-up whose change to the compared companies is unclear: the question
  // to ask instead of answering (#206).
  clarify?: string;
};

// What some names resolve to: each company once, the ones to ask about and
// the ones not found, and the companies and names to ask about as written.
type Names = {
  resolved: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  ambiguous: ReadonlyArray<Unresolved>;
  notFound: ReadonlyArray<string>;
  named: ReadonlyArray<ChatSubjectPreResolution>;
};

// The turn reads its question once, whoever asks first. Its model calls are
// charged to the first caller that brings a meter, those made before it
// included, and the time it started is the turn's to count against a deadline.
function readingRunner(runner: ChatTurnRunner, readQuestion: ChatCoordinatorOptions["readQuestion"]): ChatTurnRunner {
  return (context) => {
    let reading: Promise<ScopeProposal | null> | undefined;
    let startedAt: number | undefined;
    let meter: (() => void) | undefined;
    let unmetered = 0;
    const unread = (reason: unknown) => {
      console.warn("[chat] no reading of the question; the turn takes it as unread", reason);
      return null;
    };
    const read = (beforeModelCall?: () => void) => {
      if (beforeModelCall && !meter) {
        meter = beforeModelCall;
        try {
          for (; unmetered > 0; unmetered -= 1) meter();
        } catch (reason) {
          // More calls than the caller's meter allows: the reading is unread for it, as when its own call is refused.
          return Promise.resolve(unread(reason));
        }
      }
      if (reading || !readQuestion) return reading ??= Promise.resolve(null);
      startedAt = performance.now();
      return reading = Promise.resolve().then(() => readQuestion(context.userIntent ?? "", () => (meter ? meter() : void (unmetered += 1)))).catch(unread);
    };
    return runner({ ...context, reading: read, readingStartedAt: () => startedAt });
  };
}

export function comparedAdditions(reading: ScopeProposal | null): ReadonlyArray<string> {
  return reading?.companies.kind === "compare" ? reading.companies.add : [];
}

// A follow-up changes the previous answer's companies only as its reading says
// (#206): adding keeps them, dropping keeps the rest, and naming a new one
// without saying add or switch ("what about AAPL?") after a comparison asks.
export async function resolveTurnSubjects(
  context: ChatTurnRunContext,
  preResolve: ChatSubjectPreResolver,
  loadPriorSubjects: ChatPriorSubjectsLoader | undefined,
  byReading = false,
): Promise<TurnSubjects> {
  const text = nonEmptySubjectText(context.userIntent);
  const loadingPrior = loadPriorSubjects
    ? loadPriorSubjects({ threadId: context.threadId, ...(context.userId ? { userId: context.userId } : {}) }).then(distinctCompanies)
    : Promise.resolve([]);
  const [mentioned, prior] = await Promise.all([
    text ? resolveNamedSubjects(text, preResolve, loadingPrior) : namesOf([]),
    loadingPrior,
  ]);
  // A name written in a sentence ("how is Apple doing") is found only by the
  // reading, which names only a capitalized word (#686).
  const readingDecides = byReading || prior.length > 0 || mentioned.ambiguous.length > 0 || mentioned.notFound.length > 0
    || (mentioned.named.length === 0 && companyWordsIn(text ?? "").length > 0);
  const change = readingDecides ? (await context.reading?.())?.companies : undefined;
  if (!change) return unreadChange(mentioned, prior);
  if (change.kind === "drop") return dropped(prior, change, preResolve);
  const read = await resolveNames(change.kind === "compare" ? change.add : change.names, preResolve);
  const names = byReading && prior.length === 0 ? inWrittenOrder(read, mentioned, text ?? "") : read;
  if (change.kind === "compare" || names.named.length === 0) return listed(prior, names);
  if (change.kind === "unclear" && prior.length >= 2) {
    const added = newNames(names, prior);
    if (added.length > 0) return addOrAlone(added, prior);
  }
  return listed([], names);
}

// With no reading, a follow-up naming no new company keeps the previous ones,
// and one naming a new company asks whether to add it or switch to it.
function unreadChange(named: Names, prior: ReadonlyArray<ChatResolvedSubjectPreResolution>): TurnSubjects {
  if (prior.length === 0) return listed([], named);
  const added = newNames(named, prior);
  return added.length > 0 ? addOrAlone(added, prior) : listed(prior, { ...named, resolved: [], named: [] });
}

// The names that are not the previous answer's companies, as a question writes them.
function newNames(names: Names, prior: ReadonlyArray<ChatResolvedSubjectPreResolution>): string[] {
  const priorKeys = new Set(prior.map(companyKey));
  return [
    ...names.resolved.filter((subject) => !priorKeys.has(companyKey(subject))).map(tickerLabel),
    ...names.ambiguous.map((resolution) => resolution.input_text),
  ];
}

// The previous answer's companies the turn keeps, listed first, and the ones
// it names. Past the cap it asks rather than drop a kept one.
function listed(prior: ReadonlyArray<ChatResolvedSubjectPreResolution>, names: Names): TurnSubjects {
  const namedKeys = new Set(names.resolved.map(companyKey));
  const carried = prior.filter((subject) => !namedKeys.has(companyKey(subject)));
  if (carried.length > 0 && carried.length + names.resolved.length + names.ambiguous.length > MAX_TURN_SUBJECTS) {
    const all = [...carried.map(tickerLabel), ...names.resolved.map(tickerLabel), ...names.ambiguous.map((resolution) => resolution.input_text)];
    return {
      subjects: [],
      notFound: [],
      clarify: `An answer covers at most ${MAX_TURN_SUBJECTS} companies, and ${labelList(all)} are ${all.length}. Name the ones to look at.`,
    };
  }
  const [ambiguous] = names.ambiguous;
  return {
    subjects: [...carried, ...names.resolved.slice(0, MAX_TURN_SUBJECTS)],
    carried,
    notFound: names.notFound,
    ...(ambiguous ? { ambiguous, named: names.named } : {}),
  };
}

function addOrAlone(adding: ReadonlyArray<string>, prior: ReadonlyArray<ChatResolvedSubjectPreResolution>): TurnSubjects {
  const added = labelList(adding);
  const compared = labelList(prior.map(tickerLabel));
  return {
    subjects: [],
    notFound: [],
    clarify: `Add ${added} to ${prior.length > 1 ? `the ${compared} comparison` : compared}, or look at ${added} alone? Say "add ${added}" or "just ${added}".`,
  };
}

// Only companies the previous answer covered can be dropped, and not all of
// them unless others are added: otherwise ask, rather than answer about the
// company named.
async function dropped(
  prior: ReadonlyArray<ChatResolvedSubjectPreResolution>,
  change: Extract<CompanyChange, { kind: "drop" }>,
  preResolve: ChatSubjectPreResolver,
): Promise<TurnSubjects> {
  if (prior.length === 0) {
    return { subjects: [], notFound: [], clarify: `There is no previous answer to drop ${labelList(change.drop)} from. Name the companies to look at.` };
  }
  const [removing, adding] = await Promise.all([resolveNames(change.drop, preResolve), resolveNames(change.add, preResolve)]);
  const [unclear] = removing.ambiguous;
  if (unclear) return { subjects: [], ambiguous: unclear, notFound: [] };
  const compared = labelList(prior.map(tickerLabel));
  if (removing.notFound.length > 0) {
    const missing = labelList(removing.notFound);
    return {
      subjects: [],
      notFound: [],
      clarify: `${missing} ${removing.notFound.length > 1 ? "were" : "was"} not found, so nothing was dropped from the ${compared} comparison.`,
    };
  }
  const priorKeys = new Set(prior.map(companyKey));
  const absent = removing.resolved.filter((subject) => !priorKeys.has(companyKey(subject)));
  if (absent.length > 0) {
    const missing = labelList(absent.map(tickerLabel));
    return {
      subjects: [],
      notFound: [],
      clarify: `${missing} ${absent.length > 1 ? "are" : "is"} not in the ${compared} comparison, so there is nothing to drop. Say "add ${missing}" to add ${absent.length > 1 ? "them" : "it"}, or "just ${missing}" to look at ${absent.length > 1 ? "them" : "it"} alone.`,
    };
  }
  const removed = new Set(removing.resolved.map(companyKey));
  const both = adding.resolved.filter((subject) => removed.has(companyKey(subject)));
  if (both.length > 0) {
    const named = labelList(both.map(tickerLabel));
    return { subjects: [], notFound: [], clarify: `${named} ${both.length > 1 ? "are" : "is"} both dropped and added, so nothing was changed. Say "drop ${named}" to drop ${both.length > 1 ? "them" : "it"}.` };
  }
  const kept = prior.filter((subject) => !removed.has(companyKey(subject)));
  if (kept.length === 0 && adding.named.length === 0) {
    return { subjects: [], notFound: [], clarify: `Dropping ${compared} leaves no company to compare. Name the company to look at.` };
  }
  return listed(kept, adding);
}

function inWrittenOrder(names: Names, written: Names, text: string): Names {
  const words = new Set(companyWordsIn(text).flatMap((word) => word.split(/[/,]/)));
  const typed = written.resolved.filter((subject) => words.has(tickerLabel(subject)));
  const keys = new Set(typed.map(companyKey));
  const at = (subject: ChatSubjectPreResolution) => {
    const index = subject.status === "resolved" && keys.has(companyKey(subject))
      ? text.indexOf(tickerLabel(subject))
      : text.toLowerCase().indexOf(subject.input_text.toLowerCase());
    return index < 0 ? Infinity : index;
  };
  const merged = <T extends ChatSubjectPreResolution>(list: ReadonlyArray<T>) =>
    [...typed, ...list.filter((subject) => subject.status !== "resolved" || !keys.has(companyKey(subject)))].sort((a, b) => at(a) - at(b));
  return { ...names, resolved: merged(names.resolved), named: merged(names.named) };
}

async function resolveNames(names: ReadonlyArray<string>, preResolve: ChatSubjectPreResolver): Promise<Names> {
  return namesOf(await Promise.all(names.map((name) => preResolve({ text: name }))));
}

function namesOf(resolutions: ReadonlyArray<ChatSubjectPreResolution>): Names {
  const named = resolutions.filter((resolution) => resolution.status !== "not_found");
  return {
    resolved: distinctCompanies(named.filter((resolution) => resolution.status === "resolved")),
    ambiguous: named.filter((resolution) => resolution.status !== "resolved"),
    notFound: resolutions.flatMap((resolution) => resolution.status === "not_found" ? [resolution.input_text] : []),
    named,
  };
}

// A company as the user would type it: its ticker, as answers label it.
function tickerLabel(subject: ChatResolvedSubjectPreResolution): string {
  return subject.handoff.display_labels?.ticker ?? subject.display_label;
}

export function labelList(labels: ReadonlyArray<string>): string {
  return labels.length < 2 ? labels.join("") : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}

// The resolver upper-cases any one word into a ticker, so a lowercase word
// that matched only as a ticker ("all" is ALL, "it" is IT) names a company
// only as the thread's first: after one, it is a reply to it (#623). A whole
// legal name ("nvidia corporation") or a word typed in capitals ("MSFT",
// "All") still names a company, and adding it to the thread's is asked as before.
async function isReplyAfterCompany(
  text: string,
  whole: ChatResolvedSubjectPreResolution,
  prior: Promise<ReadonlyArray<ChatResolvedSubjectPreResolution>>,
): Promise<boolean> {
  return text === text.toLowerCase() && whole.handoff.display_labels.ticker === text.toUpperCase() && (await prior).length > 0;
}

async function resolveNamedSubjects(
  text: string,
  preResolve: ChatSubjectPreResolver,
  prior: Promise<ReadonlyArray<ChatResolvedSubjectPreResolution>>,
): Promise<Names> {
  // The whole message first, so a bare ticker, a company name, or a theme
  // resolves exactly as before; otherwise every ticker it mentions, in order,
  // but one written only inside a metric's or facet's name ("FREE CASH FLOW").
  const whole = await preResolve({ text, exactOnly: true });
  if (whole.status === "resolved" && !(await isReplyAfterCompany(text, whole, prior))) return namesOf([whole]);
  const named = companyNameIn(text);
  return namesOf(await Promise.all(extractSubjectMentions(text).filter((mention) => named(mention)).map((mention) => preResolve({ text: mention, exactOnly: true }))));
}

// One entry per company: two listings of the same issuer collapse.
function distinctCompanies(
  subjects: ReadonlyArray<ChatResolvedSubjectPreResolution>,
): ChatResolvedSubjectPreResolution[] {
  const seen = new Set<string>();
  return subjects.filter((subject) => {
    const key = companyKey(subject);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}


async function runResolvedSubjectTurn(
  runner: ChatTurnRunner,
  context: ChatTurnRunContext,
  subjects: ReadonlyArray<ChatResolvedSubjectPreResolution>,
): Promise<void> {
  const preResolution = subjects[0];
  const bundleId = chooseBundleIdForSubjectKind(preResolution.subject_ref.kind);
  // Emit turn.started with the resolved bundle_id BEFORE any tool events. The
  // runner's emit wrapper auto-fabricates an empty turn.started on the first
  // non-turn.started emit; if tool events fired first, that fabricated event
  // would land on the SSE stream without a bundle_id, breaking consumers that
  // key setup off turn.started.
  context.emit("turn.started", { bundle_id: bundleId });

  const toolCallId = subjectResolutionToolCallId(context);
  emitSubjectResolutionToolEvents(context.emit, preResolution, toolCallId);

  await runner({
    ...context,
    subjectPreResolution: preResolution,
    subjectPreResolutions: subjects,
    bundleId,
  });
}

async function emitSubjectClarificationTurn(
  context: ChatTurnRunContext,
  preResolution: Exclude<ChatSubjectPreResolution, ChatResolvedSubjectPreResolution>,
  options: {
    persistAssistantMessage?: ChatAssistantMessageCommit;
    renderSubjectClarification?: ChatSubjectClarificationRenderer;
  } = {},
) {
  const { emit } = context;
  const turnId = context.turnId ?? context.runId;
  emit("turn.started", { subject_resolution: true });
  emitSubjectResolutionToolEvents(emit, preResolution, subjectResolutionToolCallId(context));

  const rendered = await renderSubjectClarification({
    threadId: context.threadId,
    runId: context.runId,
    turnId,
    preResolution,
  }, options.renderSubjectClarification);
  await emitClarification(context, rendered, options.persistAssistantMessage);
}

// A question asked about the request rather than an answer to it (#206): one
// text block, saved with no research scope, so the reply continues the
// previous answer's.
async function emitClarificationTurn(
  context: ChatTurnRunContext,
  text: string,
  persistAssistantMessage: ChatAssistantMessageCommit | undefined,
) {
  const turnId = context.turnId ?? context.runId;
  const blockId = stableUuid(`scope-clarification:${context.threadId}:${turnId}`);
  context.emit("turn.started", {});
  await emitClarification(context, {
    blocks: [createRichTextBlock({
      id: blockId,
      snapshotId: stableUuid(`scope-snapshot:${context.threadId}:${turnId}`),
      text,
      title: "Clarify request",
    })],
    content_hash: contentHashForText(text),
    text,
    block_id: blockId,
  }, persistAssistantMessage);
}

async function emitClarification(
  context: ChatTurnRunContext,
  rendered: ChatSubjectClarificationRenderResult,
  persistAssistantMessage: ChatAssistantMessageCommit | undefined,
) {
  const { emit } = context;
  const turnId = context.turnId ?? context.runId;
  const assistantBlocks = rendered.blocks;
  const contentHash = rendered.content_hash;
  const blockId = rendered.block_id ?? `subject-clarification-${turnId}`;
  const persisted = persistAssistantMessage
    ? await persistAssistantMessage({
        threadId: context.threadId,
        runId: context.runId,
        turnId,
        role: "assistant",
        blocks: assistantBlocks,
        content_hash: contentHash,
      })
    : null;
  const snapshotId = persisted?.snapshot_id ?? `subject-snapshot-${turnId}`;
  emit("snapshot.staged", {
    snapshot_id: snapshotId,
    status: "staged",
  });
  emit("snapshot.sealed", {
    snapshot_id: snapshotId,
    status: "sealed",
  });
  emit("block.began", {
    block_id: blockId,
    kind: rendered.block_kind ?? "rich_text",
  });
  emit("block.delta", {
    block_id: blockId,
    delta: {
      segment: {
        type: "text",
        text: rendered.text,
      },
    },
  });
  emit("block.completed", {
    block_id: blockId,
    content_hash: contentHash,
  });
  emit("turn.completed", {
    ...sealedCompletion(persisted, `subject-message-${turnId}`),
    clarification: true,
  });
}

function emitSubjectResolutionToolEvents(
  emit: ChatTurnEmit,
  preResolution: ChatSubjectPreResolution,
  toolCallId: string,
) {
  emit("tool.started", {
    tool_call_id: toolCallId,
    tool_name: "resolve_subjects",
  });
  emit("tool.completed", subjectToolCompletedPayload(preResolution, toolCallId));
}

function analystAgentSeat(
  { next, picking }: { next: ChatTurnRunner; picking: ChatTurnRunner },
  agent: ChatAnalystAgent,
  options: { persistAssistantMessage?: ChatAssistantMessageCommit; verificationMode: ChatVerificationMode },
): ChatTurnRunner {
  return async (context) => {
    let started = false;
    const turn = {
      ...context,
      bundleId: ANALYST_AGENT_BUNDLE_ID,
      emit: ((type, payload) => {
        started ||= type === "turn.started";
        return context.emit(type, payload);
      }) satisfies ChatTurnEmit,
    };
    let answer: Awaited<ReturnType<ChatAnalystAgent>>;
    try {
      answer = await agent(turn);
    } catch (error) {
      if (error instanceof ChatTurnStoppedError) throw error;
      // Nothing about an unfinished turn leaves the server, as in the financial lane's seat.
      console.error("[chat] the analyst agent failed", error);
      context.emit("turn.error", { error_code: "analyst_agent_failed", message: "The answer could not be completed." });
      return;
    }
    if (answer === null || answer === "model_failed") {
      // The agent streamed steps for a turn it gives back: the plan starts over, even
      // for a lane whose own turn.started is empty and would be dropped as a repeat.
      if (started) context.emit("turn.started", { bundle_id: context.bundleId });
      return next(answer === null ? context : { ...context, modelFailed: true });
    }
    if (answer === "pick_company") return picking({ ...context, companiesByReading: true });
    await emitAnalystAnswer(turn, answer, options);
  };
}

// The tool runtime answers whole, so its steps are shown once it returns.
async function toolBackedAnalystTurnRunner(
  context: ChatTurnRunContext,
  options: {
    persistAssistantMessage?: ChatAssistantMessageCommit;
    runtime: ChatAnalystToolRuntime;
    verificationMode: ChatVerificationMode;
  },
) {
  const { emit } = context;
  if (!context.subjectPreResolution) {
    emit("turn.started", { bundle_id: context.bundleId });
  }

  const result = await options.runtime(context);
  for (const toolCall of result.tool_calls ?? []) {
    emit("tool.started", {
      tool_call_id: toolCall.tool_call_id,
      tool_name: toolCall.tool_name,
      bundle_id: toolCall.bundle_id,
      ...(toolCall.arguments === undefined ? {} : { arguments: toolCall.arguments }),
    });
    emit("tool.completed", {
      ...toolCall,
    });
  }
  await emitAnalystAnswer(context, result, options);
}

async function emitAnalystAnswer(
  context: ChatTurnRunContext,
  result: ChatAnalystToolRuntimeResult,
  options: { persistAssistantMessage?: ChatAssistantMessageCommit; verificationMode: ChatVerificationMode },
) {
  const { emit } = context;
  const preResolution = context.subjectPreResolution ?? null;
  const coveredRefs = context.subjectPreResolutions?.map((subject) => subject.subject_ref) ?? [];
  const subjectRef = {
    ...(preResolution?.status === "resolved" ? { subject_ref: preResolution.subject_ref } : {}),
    ...(coveredRefs.length > 0 ? { subject_refs: coveredRefs } : {}),
  };
  const turnId = context.turnId ?? context.runId;

  const freeze = (blocks: ReadonlyArray<Record<string, unknown>>) => Object.freeze(
    withUnresolvedNote(blocks, context.unresolvedMentions ?? []).map((block) => Object.freeze({ ...block })),
  );
  // What the reader is shown first, and what the turn saves: the same blocks,
  // unless the judge reads the answer's inferences in between (result.judging),
  // or the seal leaves out claims they quote (result.without).
  const { judging } = result;
  let answer: Pick<ChatAnalystToolRuntimeResult, "blocks" | "judging"> = result;
  const shown = freeze(result.blocks);
  const saved = {
    blocks: shown,
    content_hash: contentHashForText(JSON.stringify(shown)),
    report: result.assertion_report ? { assertion_report: result.assertion_report } : {},
  };
  const judged = async () => {
    const done = await answer.judging!.done;
    saved.blocks = freeze(done.blocks);
    saved.content_hash = contentHashForText(JSON.stringify(saved.blocks));
    if (done.assertion_report) saved.report = { assertion_report: done.assertion_report };
  };
  // Which model answered, on the completion and the saved message (#183).
  const answeredBy = result.answered_by ? { answered_by: result.answered_by } : {};
  const answerUsage = result.answer_usage ? { answer_usage: result.answer_usage } : {};

  // display_unverified: show what failed verification, labelled, and save nothing.
  // turn.completed carries the full blocks because there is no message to reload.
  // An answer whose inferences the judge reads shows them as they would be saved.
  const showUnverified = async (failures: ReadonlyArray<unknown>) => {
    if (judging) await judged();
    emit("snapshot.staged", {
      snapshot_id: result.snapshot_id,
      status: "staged",
      verification: { ok: false, failures },
    });
    emitAssistantBlocks(emit, saved.blocks, saved.content_hash);
    emit("turn.completed", {
      bundle_id: context.bundleId,
      ...subjectRef,
      ...answeredBy,
      ...answerUsage,
      ...saved.report,
      unverified: { persisted: false, failures, blocks: saved.blocks },
    });
  };

  if (!result.verification.ok) {
    const failures = result.verification.failures ?? [];
    if (options.verificationMode === "display_unverified") {
      await showUnverified(failures);
      return;
    }
    emit("snapshot.staged", {
      snapshot_id: result.snapshot_id,
      status: "staged",
      verification: result.verification,
    });
    emit("turn.error", {
      error_code: "snapshot_verification_failed",
      message: "snapshot verification failed",
      failures,
    });
    return;
  }

  const emitSealed = (snapshotId: string) => {
    emit("snapshot.staged", {
      snapshot_id: snapshotId,
      status: "staged",
      verification: result.verification,
    });
    emit("snapshot.sealed", {
      snapshot_id: snapshotId,
      status: "sealed",
      verification: result.verification,
    });
  };
  let persisted: ChatCommittedMessage | null = null;
  // An answer whose inferences the judge reads is sealed and shown as soon as
  // it is composed, a line in each inference's place; each inference then
  // shows, or its line goes, as its own verdict settles (#376), and the answer
  // is saved once the judge is done, with the inferences it shows (#302).
  // It shows only blocks the seal verified, and is the message a reload reads
  // once the turn completes.
  let revealed = false;
  if (options.persistAssistantMessage) {
    try {
      persisted = await options.persistAssistantMessage({
        threadId: context.threadId,
        runId: context.runId,
        turnId,
        role: "assistant",
        blocks: shown,
        content_hash: saved.content_hash,
        ...answeredBy,
        ...(result.research_scope ? { research_scope: result.research_scope } : {}),
        ...(result.without
          ? {
            without: (dropped: DroppedClaims) => {
              answer = result.without!(dropped);
              saved.blocks = freeze(answer.blocks);
              saved.content_hash = contentHashForText(JSON.stringify(saved.blocks));
              return saved.blocks;
            },
          }
          : {}),
        ...(judging
          ? {
            reveal: async ({ snapshot_id, block_proofs }) => {
              emitSealed(snapshot_id);
              const message_id = answerMessageId(context.threadId, context.runId, turnId);
              // A verdict changes only text, which the seal and its proofs do
              // not read (messages.ts revealed).
              answer.judging!.watch((blocks) => emit("answer.shown", { message_id, snapshot_id, blocks: freeze(blocks), block_proofs }));
              revealed = true;
              await judged();
              return { blocks: saved.blocks, content_hash: saved.content_hash };
            },
          }
          : {}),
      });
    } catch (error) {
      if (options.verificationMode === "display_unverified" && error instanceof ChatSnapshotSealError) {
        await showUnverified(error.failures);
        return;
      }
      throw error;
    }
  } else if (judging) {
    await judged();
  }
  if (!revealed) {
    emitSealed(persisted?.snapshot_id ?? result.snapshot_id);
    emitAssistantBlocks(emit, saved.blocks, saved.content_hash);
  }
  emit("turn.completed", {
    ...sealedCompletion(persisted, stableUuid(`message:${context.threadId}:${context.runId}:${turnId}`)),
    bundle_id: context.bundleId,
    ...subjectRef,
    ...answeredBy,
    ...answerUsage,
    ...saved.report,
  });
}

// Names the companies a comparison asked for but that could not be found, at
// the start of the narrative, so a partial answer never looks complete.
function withUnresolvedNote(
  blocks: ReadonlyArray<Record<string, unknown>>,
  mentions: ReadonlyArray<string>,
): ReadonlyArray<Record<string, unknown>> {
  if (mentions.length === 0) return blocks;
  // A paragraph of its own: an answer may open with a quoted inference.
  const note = `I could not find ${mentions.join(", ")}, so this answer leaves ${mentions.length === 1 ? "it" : "them"} out.\n\n`;
  const index = blocks.findIndex((block) => block.kind === "rich_text" && Array.isArray(block.segments));
  if (index === -1) return blocks;
  const block = blocks[index];
  const segments = [{ type: "text", text: note }, ...(block.segments as ReadonlyArray<unknown>)];
  return blocks.map((candidate, i) => (i === index ? { ...block, segments } : candidate));
}

function emitAssistantBlocks(
  emit: ChatTurnEmit,
  blocks: ReadonlyArray<Record<string, unknown>>,
  contentHash: string,
): void {
  for (const block of blocks) {
    const blockId = nonEmptyString((block as { id?: unknown }).id) ?? stableUuid(`block:${contentHash}`);
    emit("block.began", {
      block_id: blockId,
      kind: nonEmptyString((block as { kind?: unknown }).kind) ?? "rich_text",
    });
    // Each segment as written: a ref keeps its id and displayed value.
    for (const segment of Array.isArray(block.segments) ? block.segments : []) {
      emit("block.delta", { block_id: blockId, delta: { segment } });
    }
    emit("block.completed", {
      block_id: blockId,
      content_hash: contentHash,
    });
  }
}

async function missingAnalystToolRuntimeRunner(context: ChatTurnRunContext) {
  if (!context.subjectPreResolution) {
    context.emit("turn.started", { bundle_id: context.bundleId });
  }
  context.emit("turn.error", {
    error_code: "analyst_tool_runtime_not_configured",
    message: "analyst tool runtime is not configured",
  });
}

export function createRegistryBackedAnalystToolRuntime(options: {
  registry?: ToolRegistry;
  preferredToolName?: string;
  executeTool?: ChatAnalystToolExecutor;
} = {}): ChatAnalystToolRuntime {
  const registry = options.registry ?? loadToolRegistry();
  return async (context) => {
    const turnId = context.turnId ?? context.runId;
    const policy = createTurnToolPolicy({
      registry,
      audience: "analyst",
      classification: {
        bundle_id: context.bundleId,
        reason: "chat_coordinator",
      },
      resolved_context: context.subjectPreResolution
        ? context.subjectPreResolution.handoff as JsonValue
        : undefined,
      user_turn: context.userIntent,
    });
    if (!policy.ok) {
      throw new Error(policy.message);
    }

    const selectedTool = options.preferredToolName
      ? registry.getTool(options.preferredToolName)
      : policy.selection.tools.find((tool) =>
        !tool.name.startsWith("resolve_") && tool.read_only && !tool.approval_required
      )
        ?? policy.selection.tools[0];
    if (!selectedTool) {
      throw new Error(`No analyst tools are registered for bundle "${context.bundleId}"`);
    }

    const toolArguments = {
      query: nonEmptyString(context.userIntent) ?? "Start a research thread",
      ...(context.subjectPreResolution
        ? { subject_ref: context.subjectPreResolution.subject_ref }
        : {}),
    } satisfies Record<string, JsonValue>;
    const decision = policy.checkToolCall({
      tool_name: selectedTool.name,
      arguments: toolArguments,
    });
    const toolCallId = stableUuid(`tool:${context.threadId}:${turnId}:${selectedTool.name}`);
    const toolCall = await runtimeToolCallFromDecision({
      registry,
      bundleId: policy.bundle_id,
      toolCallId,
      toolName: selectedTool.name,
      arguments: toolArguments,
      decision,
      idempotencyKey: `${context.threadId}:${turnId}:${selectedTool.name}`,
      executeTool: options.executeTool,
    });
    const snapshotId = stableUuid(`snapshot:${context.threadId}:${turnId}:${context.bundleId}:${toolCall.status}`);
    const noteText = toolCall.status === "pending_approval"
      ? `Approval is required before ${selectedTool.name} can run.`
      : toolCall.status === "skipped"
      ? `${selectedTool.name} was selected for the ${context.bundleId} bundle, but no executor is configured for this registry-backed runtime.`
      : `${toolArguments.query}. Used ${selectedTool.name} from the ${context.bundleId} bundle and produced snapshot-backed research blocks.`;
    const verification = toolCall.status === "ok" || toolCall.status === "pending_approval"
      ? { ok: true, failures: [] }
      : {
          ok: false,
          failures: [
            {
              reason_code: "tool_execution_unavailable",
              tool_name: selectedTool.name,
              status: toolCall.status,
            },
          ],
        };
    return {
      snapshot_id: snapshotId,
      verification,
      tool_calls: [toolCall],
      blocks: [
        createRichTextBlock({
          id: stableUuid(`block:${context.threadId}:${turnId}:${selectedTool.name}`),
          snapshotId,
          title: policy.selection.prompt_template.bundle_id,
          text: noteText,
        }),
      ],
    };
  };
}

async function runtimeToolCallFromDecision(input: {
  registry: ToolRegistry;
  bundleId: string;
  toolCallId: string;
  toolName: string;
  arguments: Record<string, JsonValue>;
  decision: ToolCallBudgetDecision;
  idempotencyKey: string;
  executeTool?: ChatAnalystToolExecutor;
}): Promise<ChatAnalystToolRuntimeToolCall> {
  if (!input.decision.ok) {
    return {
      tool_call_id: input.toolCallId,
      tool_name: input.toolName,
      status: "action" in input.decision && input.decision.action === "partial_answer" ? "skipped" : "rejected",
      bundle_id: input.bundleId,
      arguments: input.arguments,
      result: input.decision as unknown as JsonValue,
    };
  }

  const approval = interceptToolCall({
    registry: input.registry,
    bundle_id: input.bundleId,
    audience: "analyst",
    tool_name: input.toolName,
    arguments: input.arguments,
    idempotency_key: input.idempotencyKey,
  });
  if (!approval.ok) {
    return {
      tool_call_id: input.toolCallId,
      tool_name: input.toolName,
      status: "rejected",
      bundle_id: input.bundleId,
      arguments: input.arguments,
      result: approval as unknown as JsonValue,
    };
  }
  if (approval.action === "pending_approval") {
    return {
      tool_call_id: input.toolCallId,
      tool_name: input.toolName,
      status: "pending_approval",
      bundle_id: input.bundleId,
      arguments: input.arguments,
      approval_required: true,
      pending_action: approval.pending_action as unknown as JsonValue,
    };
  }
  if (!input.executeTool) {
    return {
      tool_call_id: input.toolCallId,
      tool_name: input.toolName,
      status: "skipped",
      bundle_id: input.bundleId,
      arguments: input.arguments,
      result: {
        kind: "tool_execution_unavailable",
        tool_name: input.toolName,
        status: "skipped",
        note: "Tool runtime selected and authorized this call, but no executor was configured.",
      },
    };
  }
  return {
    tool_call_id: input.toolCallId,
    tool_name: input.toolName,
    status: "ok",
    bundle_id: input.bundleId,
    arguments: input.arguments,
    result: await input.executeTool({
      tool: approval.tool,
      bundleId: input.bundleId,
      toolCallId: input.toolCallId,
      toolName: input.toolName,
      arguments: input.arguments,
      idempotencyKey: input.idempotencyKey,
    }),
  };
}

function subjectToolCompletedPayload(
  preResolution: ChatSubjectPreResolution,
  toolCallId = "tool-call-1",
): Record<string, unknown> {
  const base = {
    tool_call_id: toolCallId,
    tool_name: "resolve_subjects",
    status: preResolution.status === "resolved" ? "ok" : preResolution.status,
    resolution_status: preResolution.status,
    normalized_input: preResolution.normalized_input,
  };

  if (preResolution.status === "resolved") {
    return {
      ...base,
      subject_ref: preResolution.subject_ref,
      identity_level: preResolution.identity_level,
      display_label: preResolution.display_label,
      display_labels: preResolution.handoff.display_labels,
      context: preResolution.handoff.context,
      handoff: preResolution.handoff,
      resolution_path: preResolution.resolution_path,
      confidence: preResolution.confidence,
    };
  }

  if (preResolution.status === "needs_clarification") {
    return {
      ...base,
      candidates: preResolution.candidates,
      ...(preResolution.ambiguity_axis ? { ambiguity_axis: preResolution.ambiguity_axis } : {}),
    };
  }

  return {
    ...base,
    ...(preResolution.reason ? { reason: preResolution.reason } : {}),
  };
}

function subjectResolutionToolCallId(context: ChatTurnInput): string {
  return `resolve-subjects-${context.turnId ?? context.runId}`;
}

function nonEmptySubjectText(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function renderSubjectClarification(
  input: ChatSubjectClarificationRenderInput,
  renderer?: ChatSubjectClarificationRenderer,
): Promise<ChatSubjectClarificationRenderResult> {
  const rendered = renderer ? await renderer(input) : defaultSubjectClarificationRenderer(input);
  if (rendered.blocks.length === 0) {
    throw new Error("subject clarification renderer must return at least one block");
  }
  return Object.freeze({
    ...rendered,
    blocks: Object.freeze([...rendered.blocks]),
  });
}

function defaultSubjectClarificationRenderer(
  input: ChatSubjectClarificationRenderInput,
): ChatSubjectClarificationRenderResult {
  const snapshotId = stableUuid(`subject-snapshot:${input.threadId}:${input.turnId}`);
  const blockId = stableUuid(`subject-clarification:${input.threadId}:${input.turnId}`);
  return {
    blocks: Object.freeze([
      createRichTextBlock({
        id: blockId,
        snapshotId,
        text: input.preResolution.message,
        title: "Clarify subject",
      }),
    ]),
    content_hash: contentHashForText(input.preResolution.message),
    text: input.preResolution.message,
    block_id: blockId,
  };
}

function createRichTextBlock(input: {
  id: string;
  snapshotId: string;
  text: string;
  title: string;
}): Readonly<Record<string, unknown>> {
  return Object.freeze({
    id: input.id,
    kind: "rich_text",
    snapshot_id: input.snapshotId,
    // A saved answer's text block is bound to itself; the snapshot verifier
    // rejects any other binding (a user message's "chat_turn" is never sealed).
    data_ref: Object.freeze({
      kind: "rich_text",
      id: input.id,
    }),
    source_refs: Object.freeze([]),
    as_of: new Date(0).toISOString(),
    title: input.title,
    segments: Object.freeze([
      Object.freeze({
        type: "text",
        text: input.text,
      }),
    ]),
  });
}

function errorCode(error: unknown): string {
  if (error instanceof Error && error.name.length > 0) {
    return error.name;
  }
  return "TURN_ERROR";
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "turn failed";
}

function nonNegativeInteger(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer`);
  }
  return value;
}

function nonNegativeFiniteNumber(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a non-negative finite number`);
  }
  return value;
}

function cloneEvent(event: ChatSseEvent): ChatSseEvent {
  return structuredClone(event) as ChatSseEvent;
}

function deepFreeze<T>(value: T, seen = new Set<object>()): T {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (seen.has(value)) {
    return value;
  }
  seen.add(value);

  for (const child of Object.values(value)) {
    deepFreeze(child, seen);
  }

  return Object.freeze(value);
}
