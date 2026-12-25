import { answerMessageId, contentHashForText, scopeClarificationBlockId, stableUuid } from "./chat-ids.ts";
import { companyKey, subjectMentionsIn } from "./subject-extraction.ts";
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
import type { JsonValue } from "../../shared/src/json.ts";
import {
  ChatMessageUnreadError,
  ChatSnapshotSealError,
  logUnreadMessage,
  sealedCompletion,
  type ChatCommittedMessage,
  type ChatReadMessage,
} from "./messages.ts";
import { workSummaryRecorder, type ChatWorkSummarySave } from "./work-summary.ts";
import type { ResearchScope } from "./research-scope.ts";
import { ChatTurnStoppedError, claimAnswerSave, TurnStop } from "./turn-stop.ts";
import { stripPodIcPrefix, type AnalystMode } from "./pod-ic-mode.ts";

// The claims an answer quoted that its seal left out, by claim id (#557):
// withdrawn, no longer citable; unchecked, being changed by another session,
// so they could not be checked.
export type DroppedClaims = Readonly<{ withdrawn: ReadonlyArray<string>; unchecked: ReadonlyArray<string> }>;

export type ChatTurnInput = {
  threadId: string;
  runId: string;
  turnId?: string;
  subjectText?: string;
  userIntent?: string;
  userId?: string;
  liveProse?: boolean;
  mode?: AnalystMode;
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
  unresolvedMentions?: ReadonlyArray<string>;
  emit: ChatTurnEmit;
};

export type ChatTurnRunner = (context: ChatTurnRunContext) => Promise<void> | void;

export type ChatAnalystToolCall = {
  tool_call_id: string;
  tool_name: string;
  status: string;
  bundle_id: string;
  arguments?: JsonValue;
  result?: JsonValue;
  approval_required?: boolean;
  pending_action?: JsonValue;
};

export type ChatAnalystAnswer = {
  snapshot_id: string;
  blocks: ReadonlyArray<Record<string, unknown>>;
  verification: { ok: boolean; failures?: ReadonlyArray<Record<string, unknown>> };
  tool_calls?: ReadonlyArray<ChatAnalystToolCall>;
  answered_by?: string;
  streamed_block_id?: string;
  // The research scope the answer covered (research-scope.ts), saved with it so
  // a follow-up keeps what it does not change (#206).
  research_scope?: ResearchScope;
  without?: (dropped: DroppedClaims) => Pick<ChatAnalystAnswer, "blocks">;
  answer_usage?: {
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens?: number;
    cache_read_tokens?: number;
    cache_write_tokens?: number;
    llm_calls?: number;
    by_model?: Record<string, {
      input_tokens: number;
      output_tokens: number;
      reasoning_tokens?: number;
      cache_read_tokens?: number;
      cache_write_tokens?: number;
      llm_calls?: number;
    }>;
  };
};

export type ChatAnalystAgent = (context: ChatTurnRunContext) => Promise<ChatAnalystAnswer | "model_failed" | null>;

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
  message_id: string;
  threadId: string;
  runId: string;
  turnId: string;
  role: "assistant";
  blocks: ReadonlyArray<Record<string, unknown>>;
  content_hash: string;
  answered_by?: string;
  research_scope?: ResearchScope;
  // The turn's user and logged tool calls, which the seal would otherwise read again.
  userId?: string;
  tool_calls?: ReadonlyArray<ChatAnalystToolCall>;
  // The blocks to seal and save in place of `blocks` when the seal leaves out
  // claims they quote that are no longer citable or cannot be checked (#557).
  // Without it, a seal that would leave one out is refused.
  without?: (dropped: DroppedClaims) => ReadonlyArray<Record<string, unknown>>;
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
   * (answerMessageId) the read holds is reported completed, though its runner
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
// follow-up ("compare it with AMD") can refer back to them, and whether the
// last answer asked which companies to look at, so a reply naming some
// replaces them.
export type ChatPriorSubjectsLoader = (input: {
  threadId: string;
  userId?: string;
}) => Promise<ChatPriorSubjects>;

export type ChatPriorSubjects = {
  subjects: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  // Optional subset of `subjects` explicitly requested by the user (excluding mid-turn auto-fetched peers).
  primarySubjects?: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  askedForCompanies: boolean;
};

export type ChatCoordinatorOptions = {
  runner?: ChatTurnRunner;
  analystAgent?: ChatAnalystAgent;
  loadPriorSubjects?: ChatPriorSubjectsLoader;
  verificationMode?: ChatVerificationMode;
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

type TurnOptions = {
  answer: ChatTurnRunner;
  persistAssistantMessage?: ChatAssistantMessageCommit;
  preResolveSubject?: ChatSubjectPreResolver;
  loadPriorSubjects?: ChatPriorSubjectsLoader;
  renderSubjectClarification?: ChatSubjectClarificationRenderer;
  runActivity?: ChatRunActivityReporter;
  generateThreadTitle?: ChatThreadTitleGenerator;
  onThreadTitleGenerationError?: ChatCoordinatorOptions["onThreadTitleGenerationError"];
  saveWorkSummary?: ChatWorkSummarySave;
  now: () => number;
};

export function createChatCoordinator(
  options: ChatCoordinatorOptions = {},
): ChatCoordinator {
  const persistAssistantMessage = options.persistAssistantMessage && committing(options.persistAssistantMessage);
  const verificationMode = options.verificationMode ?? "strict";
  const { analystAgent } = options;
  const turn: TurnOptions = {
    answer: options.runner ?? ((context) => analystAnswer(context, analystAgent, { persistAssistantMessage, verificationMode })),
    persistAssistantMessage,
    preResolveSubject: options.preResolveSubject,
    loadPriorSubjects: options.loadPriorSubjects,
    renderSubjectClarification: options.renderSubjectClarification,
    runActivity: options.runActivity,
    generateThreadTitle: options.generateThreadTitle,
    onThreadTitleGenerationError: options.onThreadTitleGenerationError,
    saveWorkSummary: options.saveWorkSummary,
    now: options.now ?? Date.now,
  };
  const runner: ChatTurnRunner = (context) => runTurn(context, turn);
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

  // A tombstone is set once, when its turn is evicted, so the map's order is
  // the order they were set in: the oldest go first, with no sort.
  const pruneCompletedTurnTombstones = (currentTime: number) => {
    const cutoff = currentTime - completedTurnTombstoneRetentionMs;
    for (const [key, tombstonedAt] of completedTurnTombstones) {
      if (tombstonedAt < cutoff || completedTurnTombstones.size > maxCompletedTurnTombstones) {
        completedTurnTombstones.delete(key);
      }
    }
  };

  const evictCompletedTurn = (key: string, currentTime: number) => {
    completedTurnTombstones.set(key, currentTime);
    turns.delete(key);
  };

  const pruneCompletedTurns = () => {
    const currentTime = now();
    const cutoff = currentTime - completedTurnRetentionMs;
    let completedCount = 0;
    for (const [key, record] of turns) {
      if (record.completedAt === null) continue;
      if (record.completedAt < cutoff) evictCompletedTurn(key, currentTime);
      else completedCount += 1;
    }

    // Turns complete out of creation order, so only an excess sorts them.
    if (completedCount > maxCompletedTurns) {
      const completed = [...turns.entries()]
        .filter((entry): entry is [string, TurnRecord & { completedAt: number }] => entry[1].completedAt !== null)
        .sort((left, right) => left[1].completedAt - right[1].completedAt);
      for (const [oldestKey] of completed.slice(0, completedCount - maxCompletedTurns)) evictCompletedTurn(oldestKey, currentTime);
    }
    pruneCompletedTurnTombstones(currentTime);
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
  const answerId = answerMessageId(threadId, runId, turnId);
  if (terminal === null && readIds.has(answerId)) return { runId, turnId, status: "completed", messageId: answerId };
  if (terminal?.type === "turn.completed") {
    return typeof terminal.message_id === "string"
      ? { runId, turnId, status: "completed", messageId: terminal.message_id }
      : { runId, turnId, status: "completed" };
  }
  if (terminal?.type === "turn.stopped") return { runId, turnId, status: "stopped" };
  if (terminal !== null || record.completedAt !== null) return { runId, turnId, status: "failed" };
  return { runId, turnId, status: "in_flight" };
}

async function runTurn(context: ChatTurnRunContext, options: TurnOptions): Promise<void> {
  const report = activityReporter(context, options.runActivity);
  const summary = workSummaryRecorder(context.threadId, options.saveWorkSummary, options.now);
  const title = titleText();
  const emit: ChatTurnEmit = (type, payload = {}) => {
    title.observe(type, payload);
    const event = context.emit(type, summary.record(type, payload));
    const activity = ACTIVITY[type]?.(payload);
    if (activity) report(activity[0], activity[1], payload);
    return event;
  };
  try {
    await answerTurn({ ...context, emit }, options);
  } catch (error) {
    report("dismissed", "Dismissed failed run output.", {});
    throw error;
  } finally {
    await summary.saved();
  }
  generateTitle(context, title.text(), options);
}

async function answerTurn(context: ChatTurnRunContext, options: TurnOptions): Promise<void> {
  const explicitSubject = nonEmptySubjectText(context.subjectText);
  if (explicitSubject) {
    if (!options.preResolveSubject) throw new Error("subject pre-resolver is not configured");
    const preResolution = await options.preResolveSubject({ text: explicitSubject });
    if (preResolution.status !== "resolved") return emitSubjectClarificationTurn(context, preResolution, options);
    return runResolvedSubjectTurn(context, [preResolution], options.answer);
  }
  if (options.preResolveSubject) {
    const turn = await resolveTurnSubjects(context, options.preResolveSubject, options.loadPriorSubjects);
    if (turn.ambiguous) return emitSubjectClarificationTurn(context, turn.ambiguous, options);
    if (turn.clarify) return emitClarificationTurn(context, turn.clarify, options.persistAssistantMessage);
    if (turn.subjects.length > 0) return runResolvedSubjectTurn({ ...context, unresolvedMentions: turn.notFound }, turn.subjects, options.answer);
  }
  await options.answer(context);
}

async function runResolvedSubjectTurn(
  context: ChatTurnRunContext,
  subjects: ReadonlyArray<ChatResolvedSubjectPreResolution>,
  answer: ChatTurnRunner,
): Promise<void> {
  const preResolution = subjects[0];
  context.emit("turn.started", { bundle_id: ANALYST_AGENT_BUNDLE_ID });
  emitSubjectResolutionToolEvents(context.emit, preResolution, subjectResolutionToolCallId(context));
  await answer({ ...context, subjectPreResolution: preResolution, subjectPreResolutions: subjects });
}

const NO_COMPANY = "Name a company to look at, by its ticker (such as NVDA) or its name.";

async function analystAnswer(
  context: ChatTurnRunContext,
  agent: ChatAnalystAgent | undefined,
  options: { persistAssistantMessage?: ChatAssistantMessageCommit; verificationMode: ChatVerificationMode },
): Promise<void> {
  const failed = (error_code: string, message: string) => context.emit("turn.error", { error_code, message });
  if (!agent) {
    failed("analyst_not_configured", "the analyst agent is not configured");
    return;
  }
  let answer: Awaited<ReturnType<ChatAnalystAgent>>;
  try {
    answer = await agent(context);
  } catch (error) {
    if (error instanceof ChatTurnStoppedError) throw error;
    console.error("[chat] the analyst agent failed", error);
    failed("analyst_agent_failed", "The answer could not be completed.");
    return;
  }
  if (answer === null) await emitClarificationTurn(context, NO_COMPANY, options.persistAssistantMessage);
  else if (answer === "model_failed") failed("analyst_model_failed", "The answer could not be completed. Ask again in a moment.");
  else await emitAnalystAnswer(context, answer, options);
}

async function emitAnalystAnswer(
  context: ChatTurnRunContext,
  result: ChatAnalystAnswer,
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
  const freeze = (blocks: ReadonlyArray<Record<string, unknown>>) => Object.freeze(blocks.map((block) => Object.freeze({ ...block })));
  const blocks = freeze(result.blocks);
  const saved = { blocks, content_hash: contentHashForText(JSON.stringify(blocks)) };
  // Which model answered, on the completion and the saved message (#183).
  const answeredBy = result.answered_by ? { answered_by: result.answered_by } : {};
  const answerUsage = result.answer_usage ? { answer_usage: result.answer_usage } : {};

  // display_unverified: show what failed verification, labelled, and save nothing.
  // turn.completed carries the full blocks because there is no message to reload.
  const showUnverified = (failures: ReadonlyArray<unknown>) => {
    emit("snapshot.staged", { snapshot_id: result.snapshot_id, status: "staged", verification: { ok: false, failures } });
    emitAssistantBlocks(emit, saved.blocks, saved.content_hash, result.streamed_block_id);
    emit("turn.completed", {
      bundle_id: ANALYST_AGENT_BUNDLE_ID,
      ...subjectRef,
      ...answeredBy,
      ...answerUsage,
      unverified: { persisted: false, failures, blocks: saved.blocks },
    });
  };

  if (!result.verification.ok) {
    const failures = result.verification.failures ?? [];
    if (options.verificationMode === "display_unverified") return showUnverified(failures);
    emit("snapshot.staged", { snapshot_id: result.snapshot_id, status: "staged", verification: result.verification });
    emit("turn.error", { error_code: "snapshot_verification_failed", message: "snapshot verification failed", failures });
    return;
  }

  let persisted: ChatCommittedMessage | null = null;
  if (options.persistAssistantMessage) {
    try {
      persisted = await options.persistAssistantMessage({
        threadId: context.threadId,
        runId: context.runId,
        turnId,
        role: "assistant",
        blocks: saved.blocks,
        content_hash: saved.content_hash,
        ...answeredBy,
        ...(context.userId ? { userId: context.userId } : {}),
        tool_calls: result.tool_calls,
        ...(result.research_scope ? { research_scope: result.research_scope } : {}),
        ...(result.without
          ? {
            without: (dropped: DroppedClaims) => {
              saved.blocks = freeze(result.without!(dropped).blocks);
              saved.content_hash = contentHashForText(JSON.stringify(saved.blocks));
              return saved.blocks;
            },
          }
          : {}),
      });
    } catch (error) {
      if (options.verificationMode === "display_unverified" && error instanceof ChatSnapshotSealError) return showUnverified(error.failures);
      throw error;
    }
  }
  const snapshotId = persisted?.snapshot_id ?? result.snapshot_id;
  emit("snapshot.staged", { snapshot_id: snapshotId, status: "staged", verification: result.verification });
  emit("snapshot.sealed", { snapshot_id: snapshotId, status: "sealed", verification: result.verification });
  emitAssistantBlocks(emit, saved.blocks, saved.content_hash, result.streamed_block_id);
  emit("turn.completed", {
    ...sealedCompletion(persisted, stableUuid(`message:${context.threadId}:${context.runId}:${turnId}`)),
    bundle_id: ANALYST_AGENT_BUNDLE_ID,
    ...subjectRef,
    ...answeredBy,
    ...answerUsage,
  });
}

function emitAssistantBlocks(
  emit: ChatTurnEmit,
  blocks: ReadonlyArray<Record<string, unknown>>,
  contentHash: string,
  streamedBlockId?: string,
): void {
  for (const block of blocks) {
    const blockId = nonEmptyString((block as { id?: unknown }).id) ?? stableUuid(`block:${contentHash}`);
    if (blockId === streamedBlockId) {
      emit("block.completed", { block_id: blockId, content_hash: contentHash, segments: Array.isArray(block.segments) ? block.segments : [] });
      continue;
    }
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

function activityReporter(
  context: ChatTurnRunContext,
  reporter: ChatRunActivityReporter | undefined,
): (stage: RunActivityStage, summary: string, payload: Record<string, unknown>) => void {
  const scope = context.userId ? { userId: context.userId } : null;
  return (stage, summary, payload) => {
    if (!reporter || !scope) return;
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
      reporter.onError?.(error, input, scope);
    }
  };
}

const ACTIVITY: Partial<Record<ChatSseWireEventType, (payload: Record<string, unknown>) => readonly [RunActivityStage, string]>> = {
  "turn.started": () => ["reading", "Reading run inputs."],
  "tool.started": (payload) => ["investigating", `Running ${toolNameFromPayload(payload)}.`],
  "turn.completed": () => ["found", "Completed run output."],
  "turn.error": () => ["dismissed", "Dismissed failed run output."],
};

function titleText(): { observe(type: ChatSseWireEventType, payload: Record<string, unknown>): void; text(): string | null } {
  const blocks = new Map<unknown, string[]>();
  let saved: string[] = [];
  let completed = false;
  let untitled = false;
  return {
    observe(type, payload) {
      if (type === "block.delta") {
        const parts = blocks.get(payload.block_id) ?? [];
        const text = textFromBlockDeltaPayload(payload);
        if (text) parts.push(text);
        blocks.set(payload.block_id, parts);
      }
      if (type === "block.completed" && Array.isArray(payload.segments)) {
        blocks.set(payload.block_id, payload.segments.flatMap((segment) => segmentText(segment) ?? []));
      }
      if (type === "turn.completed") {
        completed = true;
        untitled = payload.clarification === true || payload.unverified !== undefined;
        saved = messageTexts(payload.message);
      }
    },
    text() {
      const streamed = [...blocks.values()].flat();
      const text = (streamed.length === 0 ? saved : streamed).join("").trim();
      return completed && !untitled && text.length > 0 ? text : null;
    },
  };
}

function generateTitle(context: ChatTurnRunContext, assistantText: string | null, options: TurnOptions): void {
  const generate = options.generateThreadTitle;
  if (!generate || assistantText === null) return;
  const input: ChatThreadTitleGenerationInput = {
    threadId: context.threadId,
    runId: context.runId,
    turnId: context.turnId ?? context.runId,
    ...(context.userId ? { userId: context.userId } : {}),
    ...(context.userIntent ? { userIntent: context.userIntent } : {}),
    assistantText,
  };
  try {
    const result = generate(input);
    if (result && typeof result.then === "function") {
      result.catch((error) => {
        options.onThreadTitleGenerationError?.(error, input);
      });
    }
  } catch (error) {
    options.onThreadTitleGenerationError?.(error, input);
  }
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
    ...(input.liveProse ? { liveProse: true } : {}),
    ...(input.mode ? { mode: input.mode } : {}),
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
    existing.mode !== incoming.mode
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
    // A stopped turn holds nothing its stop must free, so the thread's next turn can start at once.
    this.#stopped.resolve();
    return "stopped";
  }

  async run(): Promise<void> {
    try {
      // A turn stopped while queued never starts.
      if (this.#stop.state !== "stopped") {
        const work = Promise.resolve(this.#stop.run(() => this.#runner({ ...this.input, emit: this.#emit })));
        // A stopped turn's work ends at its next model call, save or fenced write; the thread's next turn does not wait for it.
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
    // A delta is plain JSON and comes many times an answer, so it is copied and frozen in one pass.
    const immutableEvent = event.type === "block.delta" ? frozenJsonCopy(event) : deepFreeze(cloneEvent(event));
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

// The bundle_id every chat turn reports on its events and tool calls.
export const ANALYST_AGENT_BUNDLE_ID = "analyst_agent";
export const MAX_TURN_SUBJECTS = 5;

type Unresolved = Exclude<ChatSubjectPreResolution, ChatResolvedSubjectPreResolution>;

type TurnSubjects = {
  subjects: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  ambiguous?: Unresolved;
  notFound: ReadonlyArray<string>;
  clarify?: string;
};

type Names = {
  resolved: ReadonlyArray<ChatResolvedSubjectPreResolution>;
  ambiguous: ReadonlyArray<Unresolved>;
  notFound: ReadonlyArray<string>;
};

async function resolveTurnSubjects(
  context: ChatTurnRunContext,
  preResolve: ChatSubjectPreResolver,
  loadPriorSubjects: ChatPriorSubjectsLoader | undefined,
): Promise<TurnSubjects> {
  const text = nonEmptySubjectText(context.userIntent ? stripPodIcPrefix(context.userIntent) : undefined);
  const loadingPrior: Promise<ChatPriorSubjects> = loadPriorSubjects
    ? loadPriorSubjects({ threadId: context.threadId, ...(context.userId ? { userId: context.userId } : {}) })
    : Promise.resolve({ subjects: [], askedForCompanies: false });
  // A reply to the question of which companies to look at names them; it refers back to none.
  const referable = loadingPrior.then((prior) => (prior.askedForCompanies ? [] : prior.subjects));
  const [named, { subjects, primarySubjects, askedForCompanies }] = await Promise.all([
    text ? resolveNamedSubjects(text, preResolve, referable) : namesOf([]),
    loadingPrior,
  ]);
  if (askedForCompanies && named.resolved.length + named.ambiguous.length > 0) return listed([], named);
  // A peer the analyst added rides in the saved answer's companies after the
  // ones the turn named; carrying them all past the cap would ask on every turn.
  const allPrior = distinctCompanies(subjects).slice(0, MAX_TURN_SUBJECTS);
  const hasNamedCompany = named.resolved.length + named.ambiguous.length > 0;
  const prior = hasNamedCompany && primarySubjects !== undefined
    ? distinctCompanies(primarySubjects).slice(0, MAX_TURN_SUBJECTS)
    : allPrior;
  return listed(prior, newNames(named, prior).length > 0 ? named : { ...named, resolved: [] });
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
    notFound: names.notFound,
    ...(ambiguous ? { ambiguous } : {}),
  };
}

function namesOf(resolutions: ReadonlyArray<ChatSubjectPreResolution>): Names {
  const named = resolutions.filter((resolution) => resolution.status !== "not_found");
  return {
    resolved: distinctCompanies(named.filter((resolution) => resolution.status === "resolved")),
    ambiguous: named.filter((resolution) => resolution.status !== "resolved"),
    notFound: resolutions.flatMap((resolution) => resolution.status === "not_found" ? [resolution.input_text] : []),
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
  return text === text.toLowerCase() && matchedAsTicker(text, whole) && (await prior).length > 0;
}

const matchedAsTicker = (text: string, subject: ChatResolvedSubjectPreResolution) => subject.handoff.display_labels.ticker === text.toUpperCase();

async function resolveNamedSubjects(
  text: string,
  preResolve: ChatSubjectPreResolver,
  prior: Promise<ReadonlyArray<ChatResolvedSubjectPreResolution>>,
): Promise<Names> {
  // The whole message first, so a bare ticker, a company name, or a theme
  // resolves exactly as before; otherwise every ticker and name it mentions,
  // in order, but one written only inside a metric's or facet's name ("FREE
  // CASH FLOW").
  const whole = await preResolve({ text, exactOnly: true });
  if (whole.status === "needs_clarification" || (whole.status === "resolved" && !(await isReplyAfterCompany(text, whole, prior)))) return namesOf([whole]);
  const mentions = subjectMentionsIn(text);
  return namesOf((await Promise.all(mentions.map(async (mention) => {
    if (!mention.name) return [await preResolve({ text: mention.text, exactOnly: true })];
    // A name matches by the names companies go by ("Apple" is Apple Inc.), but
    // a capitalized word that matched only as a ticker ("Now", "Key") is prose.
    const found = await preResolve({ text: mention.text });
    return found.status === "not_found" || (found.status === "resolved" && matchedAsTicker(mention.text, found)) ? [] : [found];
  }))).flat());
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

async function emitSubjectClarificationTurn(
  context: ChatTurnRunContext,
  preResolution: Exclude<ChatSubjectPreResolution, ChatResolvedSubjectPreResolution>,
  options: {
    persistAssistantMessage?: ChatAssistantMessageCommit;
    renderSubjectClarification?: ChatSubjectClarificationRenderer;
  },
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
  const snapshotId = stableUuid(`scope-snapshot:${context.threadId}:${turnId}`);
  const blockId = scopeClarificationBlockId(snapshotId);
  context.emit("turn.started", {});
  await emitClarification(context, {
    blocks: [createRichTextBlock({
      id: blockId,
      snapshotId,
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

function frozenJsonCopy<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return Object.freeze(value.map(frozenJsonCopy)) as T;
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, child]) => [key, frozenJsonCopy(child)]))) as T;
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

