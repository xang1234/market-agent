import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom'

import { persistUserChatTurn } from '../chat/persistUserChatTurn.ts'
import { ChatLayout } from './ChatPage.tsx'
import { BlockRegistryProvider, createDefaultBlockRegistry, type Block } from '../blocks'
import { openChatTurnStream } from '../chat/openChatTurnStream.ts'
import { CHAT_SSE_EVENT_TYPES, type ChatSseEvent } from '../chat/sseEventTypes.ts'
import { AuthContext } from '../shell/authTypes.ts'
import { ThemeProvider } from '../shell/ThemeProvider.tsx'
import { WorkspaceShell } from '../shell/WorkspaceShell.tsx'
import { resetResourcesForTests } from '../fetch/resource.ts'
import { WithSidebarSlot } from './chatPageHarness.tsx'

afterEach(resetResourcesForTests)

const USER_ID = '00000000-0000-4000-8000-000000000001'
const SNAPSHOT_ID = '11111111-1111-4111-8111-111111111111'

const IMPORTED_MEMO_BLOCK: Block = {
  id: 'memo-block',
  kind: 'rich_text',
  snapshot_id: SNAPSHOT_ID,
  data_ref: { kind: 'analyze_run', id: 'memo-block' },
  source_refs: [],
  as_of: '2026-05-06T00:00:00.000Z',
  segments: [{ type: 'text', text: 'Imported memo content' }],
}

function wrapWithAuth(element: React.ReactElement): React.ReactElement {
  return (
    <AuthContext.Provider
      value={{
        session: { userId: USER_ID, displayName: 'Mock User' },
        signIn: () => undefined,
        signOut: () => undefined,
      }}
    >
      {element}
    </AuthContext.Provider>
  )
}

function renderWithAuth(element: React.ReactElement): string {
  return renderToString(wrapWithAuth(element))
}

test('the workspace shell frames a workflow surface with its skip link and main landmark', () => {
  const router = createMemoryRouter([
    {
      element: <WorkspaceShell />,
      children: [{ index: true, element: <p>Workflow surface</p> }],
    },
  ])
  const html = renderWithAuth(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  )

  assert.match(html, /Finance Research/)
  assert.match(html, /href="#workspace-main"/)
  assert.match(html, /id="workspace-main"/)
  assert.doesNotMatch(html, /raw provider payload/i)
})

// The chat list portals into the shell sidebar, which server rendering never attaches;
// ChatPage.sidebar.test.tsx covers it in a DOM.
test('Chat surface renders composer workflow copy without phase placeholders', () => {
  const html = renderWithAuth(
    <WithSidebarSlot><MemoryRouter initialEntries={['/chat']}>
      <Routes>
        <Route path="/chat" element={<ChatLayout />} />
      </Routes>
    </MemoryRouter></WithSidebarSlot>,
  )

  assert.match(html, /Start research/)
  assert.doesNotMatch(html, /ships with P2\.1/i)
})

test('Chat thread route renders message stream and composer workflow copy', () => {
  const html = renderWithAuth(
    <WithSidebarSlot><MemoryRouter initialEntries={['/chat/thread-123']}>
      <Routes>
        <Route path="/chat" element={<ChatLayout />}>
          <Route path=":threadId" />
        </Route>
      </Routes>
    </MemoryRouter></WithSidebarSlot>,
  )

  assert.match(html, /Ask the analyst/)
  assert.doesNotMatch(html, /ships with P2\.1/i)
})

test('Chat thread route does not render imported Analyze memo from Router state', () => {
  const html = renderWithAuth(
    <BlockRegistryProvider registry={createDefaultBlockRegistry()}>
      <WithSidebarSlot><MemoryRouter
        initialEntries={[
          {
            pathname: '/chat/thread-123',
            state: {
              importedMemo: {
                run_id: 'run-123',
                snapshot_id: SNAPSHOT_ID,
                blocks: [IMPORTED_MEMO_BLOCK],
              },
            },
          },
        ]}
      >
        <Routes>
          <Route path="/chat" element={<ChatLayout />}>
            <Route path=":threadId" />
          </Route>
        </Routes>
      </MemoryRouter></WithSidebarSlot>
    </BlockRegistryProvider>,
  )

  assert.doesNotMatch(html, /Imported analyze memo/)
  assert.doesNotMatch(html, /Imported memo content/)
})

test('Chat thread route loads persisted user and assistant messages on direct navigation', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restore = installDomGlobals(dom.window as unknown as Window)
  const originalFetch = globalThis.fetch
  const persistedBlock: Block = {
    id: 'persisted-block',
    kind: 'rich_text',
    snapshot_id: SNAPSHOT_ID,
    data_ref: { kind: 'chat_turn', id: 'persisted-block' },
    source_refs: [],
    as_of: '2026-05-06T00:00:00.000Z',
    segments: [{ type: 'text', text: 'Persisted assistant answer' }],
  }
  try {
    globalThis.fetch = async (input, init) => {
      if (String(input) === '/v1/chat/threads') return new Response(JSON.stringify({ threads: [] }), { status: 200 })
      assert.equal(String(input), '/v1/chat/threads/thread-123/messages')
      assert.equal((init?.headers as Record<string, string>)['x-user-id'], USER_ID)
      return new Response(JSON.stringify({
        messages: [
          {
            message_id: 'message-user',
            thread_id: 'thread-123',
            role: 'user',
            snapshot_id: SNAPSHOT_ID,
            blocks: [
              {
                id: 'user-block',
                kind: 'rich_text',
                snapshot_id: SNAPSHOT_ID,
                data_ref: { kind: 'chat_turn', id: 'message-user' },
                source_refs: [],
                as_of: '2026-05-06T00:00:00.000Z',
                segments: [{ type: 'text', text: 'Persisted user prompt' }],
              },
            ],
            content_hash: 'sha256:user',
            created_at: '2026-05-06T00:00:00.000Z',
          },
          {
            message_id: 'message-1',
            thread_id: 'thread-123',
            role: 'assistant',
            snapshot_id: SNAPSHOT_ID,
            blocks: [persistedBlock],
            content_hash: 'sha256:persisted',
            created_at: '2026-05-06T00:00:00.000Z',
          },
        ],
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(wrapWithAuth(
        <BlockRegistryProvider registry={createDefaultBlockRegistry()}>
          <WithSidebarSlot><MemoryRouter initialEntries={['/chat/thread-123']}>
            <Routes>
              <Route path="/chat" element={<ChatLayout />}>
                <Route path=":threadId" />
              </Route>
            </Routes>
          </MemoryRouter></WithSidebarSlot>
        </BlockRegistryProvider>,
      ))
    })
    await act(async () => undefined)

    assert.match(dom.window.document.body.innerHTML, /Persisted user prompt/)
    assert.match(dom.window.document.body.innerHTML, /Persisted assistant answer/)
    await act(async () => root.unmount())
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('Chat thread route virtualizes long persisted histories while preserving rendered assistant blocks', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restore = installDomGlobals(dom.window as unknown as Window)
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async (input, init) => {
      if (String(input) === '/v1/chat/threads') return new Response(JSON.stringify({ threads: [] }), { status: 200 })
      assert.equal(String(input), '/v1/chat/threads/thread-123/messages')
      assert.equal((init?.headers as Record<string, string>)['x-user-id'], USER_ID)
      return new Response(JSON.stringify({
        messages: Array.from({ length: 80 }, (_, index) => persistedMessage(index)),
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(wrapWithAuth(
        <BlockRegistryProvider registry={createDefaultBlockRegistry()}>
          <WithSidebarSlot><MemoryRouter initialEntries={['/chat/thread-123']}>
            <Routes>
              <Route path="/chat" element={<ChatLayout />}>
                <Route path=":threadId" />
              </Route>
            </Routes>
          </MemoryRouter></WithSidebarSlot>
        </BlockRegistryProvider>,
      ))
    })
    await act(async () => undefined)

    const list = dom.window.document.querySelector('[data-testid="virtualized-message-list"]')
    const renderedRows = dom.window.document.querySelectorAll('[data-testid^="chat-message-"]')
    assert.ok(list)
    assert.ok(renderedRows.length > 0)
    assert.ok(renderedRows.length < 20, `expected a bounded rendered window, got ${renderedRows.length}`)
    // A thread opens at its newest message.
    assert.match(dom.window.document.body.innerHTML, /Persisted assistant answer 79/)
    assert.doesNotMatch(dom.window.document.body.innerHTML, /Persisted assistant answer 0</)
    await act(async () => root.unmount())
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('Chat user turns are posted to durable thread messages before streaming', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ input: string; init?: RequestInit }> = []
  try {
    globalThis.fetch = async (input, init) => {
      calls.push({ input: String(input), init })
      return new Response(JSON.stringify({
        message: {
          message_id: 'message-user',
          thread_id: 'thread-123',
          role: 'user',
          snapshot_id: SNAPSHOT_ID,
          blocks: [IMPORTED_MEMO_BLOCK],
          content_hash: 'sha256:user',
          created_at: '2026-05-06T00:00:00.000Z',
        },
      }), { status: 201, headers: { 'content-type': 'application/json' } })
    }

    const message = await persistUserChatTurn({
      threadId: 'thread-123',
      userId: USER_ID,
      content: 'Review margins',
    })

    assert.equal(message.message_id, 'message-user')
    assert.equal(calls[0].input, '/v1/chat/threads/thread-123/messages')
    assert.equal(calls[0].init?.method, 'POST')
    assert.equal((calls[0].init?.headers as Record<string, string>)['x-user-id'], USER_ID)
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { content: 'Review margins', mode: 'factual' })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Chat stream URL carries dev identity and refreshes history after completion', () => {
  const eventSources: MockEventSource[] = []
  const events: ChatSseEvent[] = []
  let refreshes = 0
  const source = openChatTurnStream({
    threadId: 'thread-123',
    runId: 'run-1',
    turnId: 'message-user',
    userIntent: 'Review margins',
    userId: USER_ID,
  }, {
    onEvent: (event) => events.push(event),
    onCompleted: () => {
      refreshes += 1
    },
    onError: () => {
      throw new Error('unexpected stream error')
    },
  }, class extends MockEventSource {
      constructor(url: string | URL) {
        super(url)
        eventSources.push(this)
      }
    } as unknown as typeof EventSource)

  assert.equal(source, eventSources[0] as unknown as EventSource)
  assert.match(eventSources[0].url, /user_id=00000000-0000-4000-8000-000000000001/)
  assert.match(eventSources[0].url, /user_intent=Review\+margins/)
  assert.match(eventSources[0].url, /turn_id=message-user/)

  eventSources[0].emit('turn.completed', {
    type: 'turn.completed',
    seq: 1,
    thread_id: 'thread-123',
    run_id: 'run-1',
    turn_id: 'run-1',
    message_id: 'message-completed',
  })

  assert.equal(refreshes, 1)
  assert.equal(events.at(-1)?.type, 'turn.completed')
  assert.equal(eventSources[0].closed, true)
})

test('Chat stream delivers every event kind the server sends, a sealed answer shown before it is saved included', () => {
  const eventSources: MockEventSource[] = []
  const events: ChatSseEvent[] = []
  openChatTurnStream({
    threadId: 'thread-123',
    runId: 'run-1',
    turnId: 'message-user',
    userIntent: 'Review margins',
    userId: USER_ID,
  }, {
    onEvent: (event) => events.push(event),
    onError: () => {
      throw new Error('unexpected stream error')
    },
  }, class extends MockEventSource {
      constructor(url: string | URL) {
        super(url)
        eventSources.push(this)
      }
    } as unknown as typeof EventSource)

  const delivered = CHAT_SSE_EVENT_TYPES.filter((type) => type !== 'turn.completed' && type !== 'turn.error')
  delivered.forEach((type, i) => eventSources[0].emit(type, { type, seq: i + 1, thread_id: 'thread-123', run_id: 'run-1', turn_id: 'message-user' }))
  assert.deepEqual(events.map((event) => event.type), delivered)
  assert.ok(delivered.includes('answer.shown'))
})

test('Chat stream delivers a server-signaled turn error as an event, closes, and reports no connection error', () => {
  const eventSources: MockEventSource[] = []
  const events: ChatSseEvent[] = []
  let errors = 0

  openChatTurnStream({
    threadId: 'thread-123',
    runId: 'run-1',
    turnId: 'message-user',
    userIntent: 'Review margins',
    userId: USER_ID,
  }, {
    onEvent: (event) => events.push(event),
    onCompleted: () => {
      throw new Error('unexpected completion')
    },
    onError: () => {
      errors += 1
    },
  }, class extends MockEventSource {
      constructor(url: string | URL) {
        super(url)
        eventSources.push(this)
      }
    } as unknown as typeof EventSource)

  eventSources[0].emit('turn.error', {
    type: 'turn.error',
    seq: 1,
    thread_id: 'thread-123',
    run_id: 'run-1',
    turn_id: 'run-1',
    error: 'upstream_500',
  })

  assert.equal(errors, 0)
  assert.equal(events.at(-1)?.type, 'turn.error')
  assert.equal(eventSources[0].closed, true)
})

function persistedMessage(index: number) {
  return {
    message_id: `message-${index}`,
    thread_id: 'thread-123',
    role: index % 2 === 0 ? 'assistant' : 'user',
    snapshot_id: SNAPSHOT_ID,
    blocks: [
      {
        id: `block-${index}`,
        kind: 'rich_text',
        snapshot_id: SNAPSHOT_ID,
        data_ref: { kind: 'chat_turn', id: `message-${index}` },
        source_refs: [],
        as_of: '2026-05-06T00:00:00.000Z',
        segments: [{ type: 'text', text: `Persisted assistant answer ${index}` }],
      },
    ],
    content_hash: `sha256:${index}`,
    created_at: '2026-05-06T00:00:00.000Z',
  }
}

function installDomGlobals(domWindow: Window): () => void {
  const globals = globalThis as unknown as {
    IS_REACT_ACT_ENVIRONMENT?: boolean
    document?: Document
    window?: Window
    ResizeObserver?: typeof ResizeObserver
  }
  const hadActEnv = Object.prototype.hasOwnProperty.call(globals, 'IS_REACT_ACT_ENVIRONMENT')
  const hadDocument = Object.prototype.hasOwnProperty.call(globals, 'document')
  const hadWindow = Object.prototype.hasOwnProperty.call(globals, 'window')
  const hadResizeObserver = Object.prototype.hasOwnProperty.call(globals, 'ResizeObserver')
  const previousActEnv = globals.IS_REACT_ACT_ENVIRONMENT
  const previousDocument = globals.document
  const previousWindow = globals.window
  const previousResizeObserver = globals.ResizeObserver

  globals.IS_REACT_ACT_ENVIRONMENT = true
  globals.document = domWindow.document
  globals.window = domWindow
  globals.ResizeObserver = class {
    observe() {
      return undefined
    }
    unobserve() {
      return undefined
    }
    disconnect() {
      return undefined
    }
  } as unknown as typeof ResizeObserver

  return () => {
    if (hadActEnv) globals.IS_REACT_ACT_ENVIRONMENT = previousActEnv
    else delete globals.IS_REACT_ACT_ENVIRONMENT
    if (hadDocument) globals.document = previousDocument
    else delete globals.document
    if (hadWindow) globals.window = previousWindow
    else delete globals.window
    if (hadResizeObserver) globals.ResizeObserver = previousResizeObserver
    else delete globals.ResizeObserver
  }
}

class MockEventSource {
  readonly url: string
  onmessage: ((event: MessageEvent) => void) | null = null
  closed = false
  private readonly listeners = new Map<string, Array<(event: MessageEvent) => void>>()

  constructor(url: string | URL) {
    this.url = String(url)
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback = typeof listener === 'function'
      ? listener as (event: MessageEvent) => void
      : (event: MessageEvent) => listener.handleEvent(event)
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), callback])
  }

  close() {
    this.closed = true
  }

  // As an EventSource: onmessage hears only unnamed events, a named one its listeners.
  emit(type: string, payload: Record<string, unknown>) {
    const event = new MessageEvent(type, { data: JSON.stringify(payload) })
    if (type === 'message') this.onmessage?.(event)
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event)
    }
  }
}
