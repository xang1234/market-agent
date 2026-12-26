import { REF_SEGMENT_KINDS, type Block, type RichTextSegment } from '../blocks/types.ts'
import { parseSealedMessage, parseShownAnswer, type SealedChatMessage, type ShownAnswer } from './messageTypes.ts'
import type { ChatSseEvent } from './sseEventTypes.ts'
import {
  markPlanStepDone,
  markRunningPlanStepsError,
  planStepsForBlockBegan,
  planStepsForSnapshotSealed,
  planStepsForSnapshotStaged,
  planStepsForToolCompleted,
  planStepsForToolStarted,
  planStepsForTurnStarted,
  type StreamPlanStep,
} from './streamPlan.ts'

export type StreamingBlockStatus = 'pending' | 'streaming' | 'completed'

export type StreamingRichTextBlock = {
  block_id: string
  kind: 'rich_text'
  status: StreamingBlockStatus
  segments: ReadonlyArray<RichTextSegment>
  draft?: true
  // A Pod IC memo (ADR 0007) streams under its opinion header from block.began.
  opinion?: { as_of: string }
}

export type StreamingOpaqueBlock = {
  block_id: string
  kind: string
  status: StreamingBlockStatus
  draft?: true
}

export type StreamingBlock = StreamingRichTextBlock | StreamingOpaqueBlock

export function isStreamingRichText(block: StreamingBlock): block is StreamingRichTextBlock {
  return block.kind === 'rich_text'
}

export type StreamingTurnStatus = StreamState['turn_status']

// A turn that failed verification but was shown anyway (development only,
// CHAT_VERIFICATION_MODE=display_unverified). It was not saved, so the full
// blocks arrive on turn.completed instead of via the thread's messages.
export type UnverifiedTurn = {
  failures: ReadonlyArray<Record<string, unknown>>
  blocks: ReadonlyArray<Block>
}

export type StreamState = {
  blocks_by_id: ReadonlyMap<string, StreamingBlock>
  block_order: ReadonlyArray<string>
  plan_steps: ReadonlyArray<StreamPlanStep>
  snapshot_id: string | null
  // Captured from turn.error.
  error: string | null
  unverified?: UnverifiedTurn | null
  // The sealed answer shown before the turn completes (answer.shown): while
  // the judge reads its inferences, or, on the engine lane, while commentary is
  // written on the saved answer. The saved message replaces it on
  // turn.completed. A failed turn saved nothing, so it drops it.
  shown?: ShownAnswer | null
} & (
  | { turn_status: 'idle' | 'started' | 'error' | 'unverified' | 'stopped' }
  | { turn_status: 'completed'; sealed: SealedChatMessage }
  // Completed without a sealed message the client could accept, so there is
  // nothing to hand off to; message_id names the saved answer when the event did.
  | { turn_status: 'unsealed'; message_id: string | null }
)

export const INITIAL_STREAM_STATE: StreamState = Object.freeze({
  turn_status: 'idle',
  blocks_by_id: new Map<string, StreamingBlock>(),
  block_order: [],
  plan_steps: [],
  snapshot_id: null,
  error: null,
})

// Returns the same reference for events that don't change rendered state, so
// callers using useReducer/useState bail out of re-render via React's
// Object.is shortcut.
export function applyChatStreamEvent(state: StreamState, event: ChatSseEvent): StreamState {
  switch (event.type) {
    case 'turn.started':
      return {
        turn_status: 'started',
        blocks_by_id: new Map(),
        block_order: [],
        plan_steps: planStepsForTurnStarted(event),
        snapshot_id: null,
        error: null,
        unverified: null,
        shown: null,
      }

    case 'answer.shown': {
      const shown = parseShownAnswer(event)
      return shown === null ? state : { ...state, shown }
    }

    case 'turn.completed': {
      const unverified = readUnverified(event.unverified)
      if (unverified !== null) {
        return {
          ...state,
          turn_status: 'unverified',
          blocks_by_id: new Map(),
          block_order: [],
          error: null,
          unverified,
          shown: null,
        }
      }
      const sealed = parseSealedMessage(event.message, { threadId: event.thread_id, messageId: event.message_id })
      // The block graph stays either way: on a hand-off the session drops the
      // stream in the same state that adds the sealed message.
      if (sealed === null) {
        return {
          ...state,
          turn_status: 'unsealed',
          message_id: readString(event.message_id),
          plan_steps: markRunningPlanStepsError(state.plan_steps),
          error: 'turn.completed carried no valid sealed message',
        }
      }
      return { ...state, turn_status: 'completed', sealed, error: null }
    }

    case 'turn.error':
      return {
        ...withoutDrafts(state),
        shown: null,
        turn_status: 'error',
        plan_steps: markRunningPlanStepsError(state.plan_steps),
        error: readString(event.error) ?? readString(event.message) ?? 'unknown stream error',
      }

    // Its owner stopped it before it saved an answer.
    case 'turn.stopped':
      return { ...state, shown: null, turn_status: 'stopped' }

    case 'tool.started':
      return withPlanSteps(state, planStepsForToolStarted(state.plan_steps, event))

    case 'tool.completed':
      return withPlanSteps(state, planStepsForToolCompleted(state.plan_steps, event))

    case 'snapshot.staged':
      return withPlanSteps(state, planStepsForSnapshotStaged(state.plan_steps, event))

    case 'snapshot.sealed': {
      const snapshot_id = readString(event.snapshot_id)
      if (snapshot_id === null) return state
      return { ...state, snapshot_id, plan_steps: planStepsForSnapshotSealed(state.plan_steps, event) }
    }

    case 'block.began':
      return applyBlockBegan(state, event)

    case 'block.delta':
      return applyBlockDelta(state, event)

    case 'block.completed':
      return applyBlockCompleted(state, event)

    default:
      return state
  }
}

function withPlanSteps(state: StreamState, plan_steps: ReadonlyArray<StreamPlanStep>): StreamState {
  return plan_steps === state.plan_steps ? state : { ...state, plan_steps }
}

function applyBlockBegan(state: StreamState, event: ChatSseEvent): StreamState {
  const block_id = readString(event.block_id)
  if (block_id === null) return state
  // Duplicate began for the same block_id is a no-op — keep the first one's
  // status (e.g., if a delta already arrived, don't reset it to pending).
  if (state.blocks_by_id.has(block_id)) return state

  const kind = readString(event.kind) ?? 'unknown'
  const draft = state.snapshot_id === null ? ({ draft: true as const }) : {}
  const block: StreamingBlock =
    kind === 'rich_text'
      ? { block_id, kind: 'rich_text', status: 'pending', segments: [], ...draft, ...opinionOf(event) }
      : { block_id, kind, status: 'pending', ...draft }

  const blocks_by_id = new Map(state.blocks_by_id)
  blocks_by_id.set(block_id, block)
  return {
    ...state,
    blocks_by_id,
    block_order: [...state.block_order, block_id],
    plan_steps: planStepsForBlockBegan(state.plan_steps),
  }
}

function opinionOf(event: ChatSseEvent): { opinion?: { as_of: string } } {
  const as_of = readString(event.as_of)
  return event.agent_opinion === true && as_of !== null ? { opinion: { as_of } } : {}
}

function applyBlockDelta(state: StreamState, event: ChatSseEvent): StreamState {
  const block_id = readString(event.block_id)
  if (block_id === null) return state
  const existing = state.blocks_by_id.get(block_id)
  // Delta for an unknown block (begin event missed/lost) is a no-op rather
  // than silently fabricating a block — the seq gap should be visible to
  // resume logic upstream, not papered over here.
  if (existing === undefined) return state
  if (!isStreamingRichText(existing)) return state
  // A late delta after block.completed would silently undo the seal —
  // ignore. Out-of-order delivery is a wire-level concern, not a render one.
  if (existing.status === 'completed') return state

  const delta = typeof event.delta === 'object' && event.delta !== null ? event.delta as { reset?: unknown; segment?: unknown } : {}
  if (delta.reset === true) return withBlock(state, { ...existing, status: 'pending', segments: [] })
  const segment = readSegment(delta.segment)
  if (segment === null) return state
  return withBlock(state, { ...existing, status: 'streaming', segments: appendSegment(existing.segments, segment) })
}

// A text token joins the plain run before it when their tones match, so a
// streamed paragraph is one segment, not one per token. Markdown concatenates
// text runs verbatim, so the rendered text is the same either way.
function appendSegment(segments: ReadonlyArray<RichTextSegment>, segment: RichTextSegment): ReadonlyArray<RichTextSegment> {
  const last = segments.at(-1)
  if (segment.type !== 'text' || last?.type !== 'text' || last.tone !== segment.tone) return [...segments, segment]
  const merged: RichTextSegment = { type: 'text', text: last.text + segment.text, ...(last.tone === undefined ? {} : { tone: last.tone }) }
  return [...segments.slice(0, -1), merged]
}

export function withoutDrafts(state: StreamState): StreamState {
  const block_order = state.block_order.filter((id) => !state.blocks_by_id.get(id)?.draft)
  if (block_order.length === state.block_order.length) return state
  return { ...state, block_order, blocks_by_id: new Map(block_order.map((id) => [id, state.blocks_by_id.get(id)!])) }
}

function withBlock(state: StreamState, block: StreamingBlock): StreamState {
  const blocks_by_id = new Map(state.blocks_by_id)
  blocks_by_id.set(block.block_id, block)
  return { ...state, blocks_by_id }
}

function applyBlockCompleted(state: StreamState, event: ChatSseEvent): StreamState {
  const block_id = readString(event.block_id)
  if (block_id === null) return state
  const existing = state.blocks_by_id.get(block_id)
  if (existing === undefined) return state
  if (existing.status === 'completed') return state

  const blocks_by_id = new Map(state.blocks_by_id)
  const completed: StreamingBlock = isStreamingRichText(existing)
    ? {
        block_id: existing.block_id,
        kind: 'rich_text',
        status: 'completed',
        segments: Array.isArray(event.segments)
          ? event.segments.flatMap((segment) => readSegment(segment) ?? [])
          : existing.segments,
      }
    : { block_id: existing.block_id, kind: existing.kind, status: 'completed' }
  blocks_by_id.set(block_id, completed)
  const allKnownBlocksCompleted = [...blocks_by_id.values()].every((block) => block.status === 'completed')
  const canCompleteComposer = state.turn_status !== 'error' && allKnownBlocksCompleted
  return {
    ...state,
    blocks_by_id,
    plan_steps: canCompleteComposer
      ? markPlanStepDone(state.plan_steps, 'composer')
      : state.plan_steps,
  }
}

function readUnverified(value: unknown): UnverifiedTurn | null {
  if (value === null || typeof value !== 'object') return null
  const { failures, blocks } = value as { failures?: unknown; blocks?: unknown }
  if (!Array.isArray(failures) || !Array.isArray(blocks)) return null
  return { failures, blocks: blocks as Block[] }
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function readSegment(value: unknown): RichTextSegment | null {
  if (typeof value !== 'object' || value === null) return null
  const segment = value as Record<string, unknown>
  switch (segment.type) {
    case 'text':
      return typeof segment.text === 'string' ? value as RichTextSegment : null
    case 'ref':
      return typeof segment.ref_id === 'string' && (REF_SEGMENT_KINDS as ReadonlyArray<unknown>).includes(segment.ref_kind) ? value as RichTextSegment : null
    case 'figure':
      return typeof segment.text === 'string' && Array.isArray(segment.sources) ? value as RichTextSegment : null
    case 'struck':
      return typeof segment.text === 'string' && typeof segment.reason === 'string' ? value as RichTextSegment : null
    default:
      return null
  }
}
