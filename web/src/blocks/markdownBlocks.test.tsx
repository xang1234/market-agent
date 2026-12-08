import '../pages/installDomBeforeReact.ts'

import assert from 'node:assert/strict'
import test from 'node:test'

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

import { Markdown } from './Markdown.tsx'
import { splitFinishedBlocks } from './markdownBlocks.ts'

const ref = <button type="button">$85B</button>

test('a streaming source is cut before each block a blank line closed off, never inside fenced code or an indented continuation', () => {
  assert.deepEqual(splitFinishedBlocks(['One.\n\nTwo.\n\nThr']), [['One.\n\n'], ['Two.\n\n'], ['Thr']])
  assert.deepEqual(splitFinishedBlocks(['One.\n\n']), [['One.\n\n']], 'no block after the blank line yet')
  assert.deepEqual(splitFinishedBlocks(['```\na\n\nb\n```\n\nAfter']), [['```\na\n\nb\n```\n\n'], ['After']])
  assert.deepEqual(
    splitFinishedBlocks(['~~~md\n```js\n\nx = 1\n~~~\n\nAfter']),
    [['~~~md\n```js\n\nx = 1\n~~~\n\n'], ['After']],
    'tilde fence ignores inner backtick fence',
  )
  assert.deepEqual(
    splitFinishedBlocks(['````md\n```js\n\nx = 1\n````\n\nAfter']),
    [['````md\n```js\n\nx = 1\n````\n\n'], ['After']],
    'longer fence ignores shorter inner fence',
  )
  assert.deepEqual(splitFinishedBlocks(['- a\n\n  more\n\nNext']), [['- a\n\n  more\n\n'], ['Next']])
  assert.deepEqual(splitFinishedBlocks(['Revenue was ', ref, '.\n\n', ref, ' rose']), [['Revenue was ', ref, '.\n\n'], [ref, ' rose']])
  const inline = { inline: <span>+12%</span> }
  assert.deepEqual(splitFinishedBlocks(['Up ', inline, '\n\nNext ', inline]), [['Up ', inline, '\n\n'], ['Next ', inline]])
})

test('a streaming Markdown renders the same document parts as the finished one', () => {
  const text = ['# Results\n\nRevenue was ', ref, '.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nMargins ', { inline: <span data-tone="positive">rose</span> }, ' too.']
  const streaming = renderToStaticMarkup(<Markdown text={text} streaming />)
  const finished = renderToStaticMarkup(<Markdown text={text} />)
  // Only the whitespace text between top-level blocks differs.
  assert.equal(streaming, finished.replaceAll('>\n<', '><'))
})

test('while it streams, a finished paragraph is not rendered again as text arrives after it', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const renders: string[] = []
  function Chip({ label }: { label: string }) {
    renders.push(label)
    return <button type="button">{label}</button>
  }
  const root = createRoot(document.createElement('div'))
  const show = (tail: string) => act(async () => root.render(
    <Markdown streaming text={['Revenue was ', <Chip label="first" />, '.\n\nMargins ', <Chip label="second" />, tail]} />,
  ))
  try {
    await show(' rose')
    await show(' rose to')
    await show(' rose to 60%.')
    assert.deepEqual(renders, ['first', 'second', 'second', 'second'])
  } finally {
    await act(async () => root.unmount())
  }
})
