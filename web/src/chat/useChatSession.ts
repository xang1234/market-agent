import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { authenticatedFetch, authenticatedJson, HttpJsonError } from '../http/authFetch.ts'
import {
  INITIAL_CHAT_SESSION,
  MAX_REOPENS,
  reduceChatSession,
  selectThreadView,
  wantedStream,
  type ChatSessionAction,
  type ChatSessionState,
  type ThreadView,
  type TurnIds,
  type StreamTarget,
} from './chatSession.ts'
import { parseThreadMessages, type ChatMessage, type RunRef } from './messageTypes.ts'
import { openChatTurnStream } from './openChatTurnStream.ts'
import type { ChatSseEvent } from './sseEventTypes.ts'
import { detectChatMode } from './composer.ts'
import { persistUserChatTurn } from './persistUserChatTurn.ts'
import { createThread } from './threadActions.ts'
import { cachedThreadHistory, forgetThreadHistory, rememberThreadHistory } from './threadHistoryCache.ts'

const HISTORY_TIMEOUT_MS = 10_000
// A stop the stream hasn't confirmed by then gives the Stop button back.
const STOP_TIMEOUT_MS = 10_000

export type ChatSession = {
  view: ThreadView
  // Claims the turn synchronously against the store, or queues the question
  // behind a streaming run; false means rejected, and the caller keeps its draft.
  ask(text: string): boolean
  sendQueued(): void
  removeQueued(): void
  retry(): void
  // Asks the server to stop the run the session follows.
  stop(): void
  reconnect(): void
  reload(): void
}

type SessionStore = {
  getState(): ChatSessionState
  dispatch(action: ChatSessionAction): void
  // Applies the actions in order and tells listeners once.
  dispatchAll(actions: ReadonlyArray<ChatSessionAction>): void
  subscribe(listener: () => void): () => void
}

function createSessionStore(initial: ChatSessionState): SessionStore {
  let state = initial
  const listeners = new Set<() => void>()
  const dispatchAll = (actions: ReadonlyArray<ChatSessionAction>) => {
    const next = actions.reduce(reduceChatSession, state)
    if (next === state) return
    state = next
    for (const listener of listeners) listener()
  }
  return {
    getState: () => state,
    dispatch: (action) => dispatchAll([action]),
    dispatchAll,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

// A stream handle. A released one dispatches stream events no more. reached:
// the server answered or sent an event, so the run exists or existed.
// discard drops the text deltas still waiting for their frame.
type RunStream = { source: EventSource; live: boolean; reached: boolean; discard: () => void }

// Text deltas wait for the next frame and apply together, so a fast stream
// renders once per frame, not once per token. Any other event applies the
// waiting deltas first, in order, then itself.
export function frameBatcher(apply: (events: ReadonlyArray<ChatSseEvent>) => void) {
  let waiting: ChatSseEvent[] = []
  let frame: number | null = null
  const flush = () => {
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    const events = waiting
    waiting = []
    if (events.length > 0) apply(events)
  }
  return {
    push(event: ChatSseEvent) {
      if (event.type !== 'block.delta' || typeof requestAnimationFrame !== 'function') {
        waiting.push(event)
        flush()
        return
      }
      waiting.push(event)
      frame ??= requestAnimationFrame(flush)
    },
    flush,
    discard() {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
      waiting = []
    },
  }
}

const CONNECTING = 0

// Holds the one stream the state wants (wantedStream) and follows the store:
// a new key releases the held stream and opens the wanted one. A stream that
// hasn't reached the server may not have started its run, so a released one
// without attach stays open until the server answers, and one that fails first
// is opened again (up to MAX_REOPENS times) so its run starts. One that reaches
// the server tells the session released.reached, and its loads decide the rest;
// one that never does is sent again when its thread is next loaded.
function createRunStreams(store: SessionStore) {
  let held: { key: string; stream: RunStream } | null = null
  let unsubscribe: (() => void) | null = null
  let disposed = true
  let userId = ''

  const open = (target: StreamTarget, live: boolean, starts = 0): RunStream => {
    const { threadId, run } = target
    const mode = target.attach ? { attach: true as const, afterSeq: target.afterSeq } : { userIntent: target.userIntent }
    const batch = frameBatcher((events) => {
      if (stream.live) store.dispatchAll(events.map((event) => ({ type: 'stream.event', threadId, event })))
    })
    const stream: RunStream = { source: null as unknown as EventSource, live, reached: false, discard: batch.discard }
    stream.source = openChatTurnStream({ threadId, runId: run.runId, turnId: run.turnId, userId, ...mode }, {
      onOpen: () => {
        stream.reached = true
        if (stream.live) {
          store.dispatch({ type: 'stream.opened', threadId, runId: run.runId })
          return
        }
        stream.source.close()
        if (!target.attach && !disposed) store.dispatch({ type: 'released.reached', threadId, runId: run.runId })
      },
      onEvent: (event) => {
        stream.reached = true
        if (stream.live) batch.push(event)
      },
      onError: () => {
        batch.flush()
        if (stream.live) {
          store.dispatch({ type: 'stream.dropped', threadId, runId: run.runId })
          return
        }
        if (!target.attach && !stream.reached && starts < MAX_REOPENS) open(target, false, starts + 1)
      },
    })
    return stream
  }
  const release = (stream: RunStream) => {
    stream.live = false
    stream.discard()
    if (stream.source.readyState !== CONNECTING) stream.source.close()
  }
  const sync = () => {
    const wanted = disposed ? null : wantedStream(store.getState())
    if (wanted?.key === held?.key) return
    if (held) release(held.stream)
    held = wanted && { key: wanted.key, stream: open(wanted, true) }
  }
  return {
    // A send whose user left its thread mid-POST: opened only to start the run.
    start(threadId: string, run: RunRef, userIntent: string) {
      if (!disposed) {
        store.dispatch({ type: 'run.released', threadId, run, input: { userIntent } })
        // Its thread is on screen and the session follows it: that stream starts the run.
        if (!store.getState().released.some((r) => r.run.runId === run.runId)) return
      }
      open({ threadId, run, attach: false, userIntent }, false)
    },
    get disposed() {
      return disposed
    },
    mount(user: string) {
      userId = user
      disposed = false
      unsubscribe = store.subscribe(sync)
      sync()
    },
    dispose() {
      disposed = true
      unsubscribe?.()
      unsubscribe = null
      sync()
    },
  }
}

type ChatSessionDeps = {
  userId: string
  threadId: string | null
  navigate: (to: string) => void
  // `owned` is false once the reader has left the screen that sent the question.
  onThreadCreated: (threadId: string, owned: boolean) => void
}

export function useChatSession({ userId, threadId, navigate, onThreadCreated }: ChatSessionDeps): ChatSession {
  const [store] = useState(() => createSessionStore(reduceChatSession(
    INITIAL_CHAT_SESSION,
    { type: 'thread.opened', threadId, cached: cachedThreadHistory(userId, threadId) },
  )))
  const [streams] = useState(() => createRunStreams(store))
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState)
  const view = useMemo(() => selectThreadView(state), [state])

  useLayoutEffect(() => {
    // The store ignores a thread it already shows, so the cache is read only to open a new one.
    if (store.getState().threadId === threadId) return
    store.dispatch({ type: 'thread.opened', threadId, cached: cachedThreadHistory(userId, threadId) })
  }, [store, threadId, userId])

  // The thread as last seen, for the next time it opens. A cached list is
  // kept only once its load has confirmed it.
  const { threadId: shownThreadId, history: shownHistory, messages: shownMessages } = view
  const confirmed = !state.history.cached && state.history.refreshError === undefined
  useEffect(() => {
    if (shownThreadId !== null && shownHistory === 'ready' && confirmed) rememberThreadHistory(userId, shownThreadId, shownMessages)
  }, [userId, shownThreadId, shownHistory, shownMessages, confirmed])

  useEffect(() => {
    streams.mount(userId)
    return () => streams.dispose()
  }, [streams, userId])

  // Sends every turn the store starts persisting: an ask, or a queued question
  // the store sent when the turn before it handed off.
  const send = useCallback(async (turn: TurnIds, threadId: string | null) => {
    // A disposed session has no UI left to update or navigate from.
    const owns = () => {
      const current = store.getState().turn
      return !streams.disposed && current.phase === 'persisting' && current.turn.runId === turn.runId
    }
    const fail = (caught: unknown) => {
      if (owns()) store.dispatch({ type: 'ask.failed', error: errorText(caught) })
    }
    let sendThreadId = threadId
    if (sendThreadId === null) {
      let created
      try {
        created = await createThread(userId)
      } catch (caught) {
        fail(caught)
        return
      }
      sendThreadId = created.thread_id
      onThreadCreated(sendThreadId, owns())
      if (owns()) {
        store.dispatch({ type: 'thread.created', threadId: sendThreadId })
        navigate(`/chat/${sendThreadId}`)
      }
    }
    let message: ChatMessage
    try {
      const mode = detectChatMode(turn.text)
      message = await persistUserChatTurn({
        threadId: sendThreadId,
        userId,
        content: turn.text,
        ...(mode === 'pod_ic' ? { mode } : {}),
      })
    } catch (caught) {
      fail(caught)
      return
    }
    // The store wants the turn's stream from here on. A user who left
    // mid-send still gets the run started.
    if (owns() && store.getState().threadId === sendThreadId) store.dispatch({ type: 'message.persisted', threadId: sendThreadId, message })
    else streams.start(sendThreadId, { runId: turn.runId, turnId: message.message_id }, turn.text)
  }, [store, streams, userId, navigate, onThreadCreated])

  const sentRunId = useRef<string | null>(null)
  useEffect(() => {
    const sync = () => {
      const { turn, threadId } = store.getState()
      if (turn.phase !== 'persisting' || turn.turn.runId === sentRunId.current) return
      sentRunId.current = turn.turn.runId
      void send(turn.turn, threadId)
    }
    sync()
    return store.subscribe(sync)
  }, [store, send])

  const ask = useCallback((raw: string): boolean => {
    const text = raw.trim()
    const before = store.getState()
    if (text === '' || !userId) return false
    const turn: TurnIds = { runId: makeId(), text }
    store.dispatch(selectThreadView(before).canAsk ? { type: 'ask.started', turn } : { type: 'question.queued', turn })
    return store.getState() !== before
  }, [store, userId])

  const sendQueued = useCallback(() => {
    const { threadId, queued } = store.getState()
    const turn = threadId === null ? undefined : queued[threadId]?.turn
    if (turn && userId) store.dispatch({ type: 'ask.started', turn })
  }, [store, userId])
  const removeQueued = useCallback(() => store.dispatch({ type: 'queue.removed' }), [store])

  const retry = useCallback(() => store.dispatch({ type: 'turn.retried', runId: makeId() }), [store])
  const reconnect = useCallback(() => store.dispatch({ type: 'link.reconnected' }), [store])

  const stop = useCallback(() => {
    const { threadId, turn } = store.getState()
    if (threadId === null || turn.phase !== 'streaming' || turn.stop === 'requested' || !userId) return
    const { runId, turnId } = turn.run
    store.dispatch({ type: 'stop.requested', runId })
    const lapse = () => store.dispatch({ type: 'stop.lapsed', runId })
    // 200 and 409 both leave the outcome to the stream: turn.stopped, or the
    // answer the run was already saving.
    authenticatedFetch(
      `/v1/chat/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/stop?${new URLSearchParams({ turn_id: turnId })}`,
      { userId, method: 'POST' },
    ).then((response) => {
      if (!response.ok && response.status !== 409) lapse()
    }, lapse)
  }, [store, userId])

  const stoppingRun = view.turn.phase === 'streaming' && view.stop === 'stopping' ? view.turn.run.runId : null
  useEffect(() => {
    if (stoppingRun === null) return
    const timer = setTimeout(() => store.dispatch({ type: 'stop.lapsed', runId: stoppingRun }), STOP_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [store, stoppingRun])

  const reload = useCallback(() => store.dispatch({ type: 'history.requested' }), [store])

  const loadThreadId = view.needsLoad?.threadId ?? null
  const loadGen = view.needsLoad?.gen ?? 0
  useEffect(() => {
    if (loadThreadId === null || !userId) return
    const controller = new AbortController()
    authenticatedJson<unknown>(`/v1/chat/threads/${encodeURIComponent(loadThreadId)}/messages`, {
      userId,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(HISTORY_TIMEOUT_MS)]),
    }).then(
      (body) => store.dispatch({ type: 'history.loaded', threadId: loadThreadId, gen: loadGen, ...parseThreadMessages(body) }),
      (caught: unknown) => {
        if (controller.signal.aborted) return
        const status = caught instanceof HttpJsonError ? caught.status : undefined
        if (status === 403 || status === 404) forgetThreadHistory(userId, loadThreadId)
        store.dispatch({ type: 'history.failed', threadId: loadThreadId, gen: loadGen, message: errorText(caught), status })
      },
    )
    return () => controller.abort()
  }, [store, userId, loadThreadId, loadGen])

  return useMemo(
    () => ({ view, ask, sendQueued, removeQueued, retry, stop, reconnect, reload }),
    [view, ask, sendQueued, removeQueued, retry, stop, reconnect, reload],
  )
}

function errorText(caught: unknown): string {
  return caught instanceof Error ? caught.message : String(caught)
}

function makeId(): string {
  if ('randomUUID' in crypto) return crypto.randomUUID()
  return `00000000-0000-4000-8000-${Math.floor(Math.random() * 1e12).toString().padStart(12, '0')}`
}
