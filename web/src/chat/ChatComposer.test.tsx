import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'

import { formatOutgoingPrompt, turnRequest } from './composer.ts'
import { openChatTurnStream } from './openChatTurnStream.ts'
import { persistUserChatTurn } from './persistUserChatTurn.ts'

function installDomGlobals(domWindow: Window): () => void {
  const globals = globalThis as unknown as {
    IS_REACT_ACT_ENVIRONMENT?: boolean
    document?: Document
    window?: Window
  }
  const hadAct = Object.prototype.hasOwnProperty.call(globals, 'IS_REACT_ACT_ENVIRONMENT')
  const hadDoc = Object.prototype.hasOwnProperty.call(globals, 'document')
  const hadWin = Object.prototype.hasOwnProperty.call(globals, 'window')
  const prevAct = globals.IS_REACT_ACT_ENVIRONMENT
  const prevDoc = globals.document
  const prevWin = globals.window
  globals.IS_REACT_ACT_ENVIRONMENT = true
  globals.document = domWindow.document
  globals.window = domWindow
  return () => {
    if (hadAct) globals.IS_REACT_ACT_ENVIRONMENT = prevAct
    else delete globals.IS_REACT_ACT_ENVIRONMENT
    if (hadDoc) globals.document = prevDoc
    else delete globals.document
    if (hadWin) globals.window = prevWin
    else delete globals.window
  }
}

test('formatOutgoingPrompt prefixes Pod IC idempotently, and turnRequest sends it as the mode, never a word of the question', () => {
  assert.equal(formatOutgoingPrompt('Analyze NVDA', 'factual'), 'Analyze NVDA')
  assert.deepEqual(turnRequest('Analyze NVDA'), { content: 'Analyze NVDA', mode: 'factual' })

  assert.equal(formatOutgoingPrompt('Analyze NVDA', 'pod_ic'), '/ic Analyze NVDA')
  assert.equal(formatOutgoingPrompt('/ic Analyze NVDA', 'pod_ic'), '/ic Analyze NVDA')
  assert.equal(formatOutgoingPrompt('  /IC pitch AMD  ', 'pod_ic'), '/IC pitch AMD')
  assert.equal(formatOutgoingPrompt('   ', 'pod_ic'), '   ')
  assert.deepEqual(turnRequest('/ic Analyze NVDA'), { content: 'Analyze NVDA', mode: 'pod_ic' })
  assert.deepEqual(turnRequest('/IC pitch AMD'), { content: 'pitch AMD', mode: 'pod_ic' })
  assert.deepEqual(turnRequest('/iconography'), { content: '/iconography', mode: 'factual' })
  for (const question of ["What did AMD's 10-K say about the short thesis risk from export controls?", 'Is the NVDA/AMD pair trade crowded? Just the facts']) {
    assert.deepEqual(turnRequest(question), { content: question, mode: 'factual' })
  }
})

test('openChatTurnStream sends the question without /ic and its mode on every turn it starts', () => {
  const urls: string[] = []
  class FakeEventSource {
    onopen: (() => void) | null = null
    onmessage: ((event: MessageEvent) => void) | null = null
    onerror: (() => void) | null = null
    constructor(url: string) {
      urls.push(url)
    }
    addEventListener() {}
    close() {}
  }
  const callbacks = { onEvent: () => {}, onError: () => {} }
  const ctor = FakeEventSource as unknown as typeof EventSource
  openChatTurnStream({ threadId: 't1', runId: 'r1', userId: 'u1', userIntent: '/ic Pitch NVDA' }, callbacks, ctor)
  openChatTurnStream({ threadId: 't1', runId: 'r2', userId: 'u1', userIntent: 'Is the NVDA/AMD pair trade crowded? Just the facts' }, callbacks, ctor)
  openChatTurnStream({ threadId: 't1', runId: 'r3', userId: 'u1', attach: true }, callbacks, ctor)
  const params = urls.map((url) => new URL(url, 'http://localhost').searchParams)
  assert.deepEqual([params[0]!.get('user_intent'), params[0]!.get('mode')], ['Pitch NVDA', 'pod_ic'])
  assert.deepEqual([params[1]!.get('user_intent'), params[1]!.get('mode')], ['Is the NVDA/AMD pair trade crowded? Just the facts', 'factual'])
  assert.deepEqual([params[2]!.get('user_intent'), params[2]!.get('mode')], [null, null], 'an attach starts no turn')
})

test('persistUserChatTurn sends the mode on every turn, and the question without /ic', async () => {
  const bodies: Array<Record<string, unknown>> = []
  const origFetch = globalThis.fetch
  globalThis.fetch = async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
    return new Response(
      JSON.stringify({
        message: {
          message_id: 'm1',
          thread_id: 't1',
          snapshot_id: 's1',
          role: 'user',
          blocks: [],
          content_hash: 'h1',
          created_at: '2026-12-25T00:00:00.000Z',
        },
      }),
      { status: 201, headers: { 'content-type': 'application/json' } },
    )
  }
  try {
    await persistUserChatTurn({ threadId: 't1', userId: 'u1', content: 'Analyze NVDA' })
    await persistUserChatTurn({ threadId: 't1', userId: 'u1', content: '/ic Analyze NVDA' })
    assert.deepEqual(bodies, [
      { content: 'Analyze NVDA', mode: 'factual' },
      { content: 'Analyze NVDA', mode: 'pod_ic' },
    ])
  } finally {
    globalThis.fetch = origFetch
  }
})

test('ChatComposer defaults to Factual and toggles to Pod IC via accessible radiogroup', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restore = installDomGlobals(dom.window as unknown as Window)
  // react-dom evaluates canUseDOM at module load time, so import after setting window/document.
  const { createRoot } = await import('react-dom/client')
  const { ChatComposer } = await import('./ChatComposer.tsx')
  const asked: string[] = []
  const root = createRoot(dom.window.document.getElementById('root')!)

  try {
    await act(async () => {
      root.render(
        <ChatComposer
          draftScope="u1:new"
          canAsk={true}
          onAsk={(text) => {
            asked.push(text)
            return true
          }}
          stop="none"
          onStop={() => {}}
          queued={null}
          onSendQueued={() => {}}
          onRemoveQueued={() => {}}
        />,
      )
    })

    const doc = dom.window.document
    const group = doc.querySelector('[role="radiogroup"]')
    assert.ok(group, 'expected accessible radiogroup for mode toggle')
    const factual = doc.querySelector<HTMLButtonElement>('[data-testid="chat-mode-factual"]')
    const podIc = doc.querySelector<HTMLButtonElement>('[data-testid="chat-mode-pod_ic"]')
    assert.ok(factual && podIc)
    assert.equal(factual.getAttribute('aria-checked'), 'true')
    assert.equal(podIc.getAttribute('aria-checked'), 'false')

    const textarea = doc.querySelector<HTMLTextAreaElement>('#chat-composer')!
    const form = doc.querySelector('form')!
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!

    // Default factual send leaves text untouched
    await act(async () => {
      setter.call(textarea, 'Pitch NVDA')
      textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
    })
    assert.deepEqual(asked, ['Pitch NVDA'])

    // Toggle to Pod IC and send
    await act(async () => {
      podIc.click()
    })
    assert.equal(factual.getAttribute('aria-checked'), 'false')
    assert.equal(podIc.getAttribute('aria-checked'), 'true')

    await act(async () => {
      setter.call(textarea, 'Pitch NVDA')
      textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
    })
    assert.deepEqual(asked, ['Pitch NVDA', '/ic Pitch NVDA'])
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
    restore()
  }
})
