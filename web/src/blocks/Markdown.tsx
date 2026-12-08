import { createContext, isValidElement, memo, useContext, useMemo, useState, type ReactElement } from 'react'
import ReactMarkdown, { type Components, type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { splitFinishedBlocks, type MarkdownPart } from './markdownBlocks.ts'
import { MarkdownTable } from './MarkdownTable.tsx'
import { BODY_CELL_CLASS, HEAD_CELL_CLASS } from './table.ts'
import type { Element, ElementContent, Root, RootContent } from 'hast'

// Markdown source: text runs are Markdown, elements are embedded inline exactly
// where they sit between runs and never pass through the parser.
// An element is interactive (a ref chip) unless wrapped as { inline }: a
// styled run that may sit inside a link.
type MarkdownSource = string | ReadonlyArray<MarkdownPart>

const REMARK_PLUGINS = [remarkGfm]
const NO_PLUGINS: never[] = []

const EMBED_TAG = 'md-embed'

const EmbedsContext = createContext<ReadonlyArray<ReactElement>>([])

function Embed({ node }: ExtraProps): ReactElement | null {
  const embeds = useContext(EmbedsContext)
  return embeds[Number(node?.properties.index)] ?? null
}

// Figures align right; the first column holds the row's name and stays pinned while the rest scroll.
const FIRST_COLUMN_CLASS = 'text-right first:sticky first:left-0 first:z-10 first:bg-surface first:text-left'

const COMPONENTS: Components = {
  h1: ({ children }) => <h1 className="mb-2 mt-4 text-base font-semibold text-fg">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-2 mt-4 text-sm font-semibold text-fg">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-muted">{children}</h3>,
  p: ({ children }) => <p className="my-2">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal pl-5">{children}</ol>,
  li: ({ children }) => <li className="my-0.5">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
  // An analyst's unverified hypothesis (#261), set apart for the reader to check.
  blockquote: ({ children }) => <blockquote className="my-2 border-l-2 border-line pl-3 italic text-muted">{children}</blockquote>,
  a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer" className="text-accent-ink underline">{children}</a>,
  // react-markdown v9 no longer passes an `inline` flag: fenced blocks
  // arrive here too (wrapped by `pre`, carrying a `language-*` class).
  // Only inline code gets the rounded/background pill; fenced code keeps
  // its class and inherits the `pre` block styling.
  code: ({ children, className }) =>
    className
      ? <code className={className}>{children}</code>
      : <code className="rounded bg-surface-2 px-1 py-0.5 text-[0.85em]">{children}</code>,
  pre: ({ children }) => <pre className="my-2 overflow-x-auto rounded-md bg-surface-2 p-3 text-xs">{children}</pre>,
  table: MarkdownTable,
  th: ({ children }) => <th className={`${HEAD_CELL_CLASS} ${FIRST_COLUMN_CLASS}`}>{children}</th>,
  td: ({ children }) => <td className={`num ${BODY_CELL_CLASS} ${FIRST_COLUMN_CLASS}`}>{children}</td>,
  ...({ [EMBED_TAG]: Embed } as Components),
}

const UNVERIFIED_COMPONENTS: Components = { ...COMPONENTS, img: ({ alt }) => <>{alt}</> }

// A random per-mount token, so text runs (model-written) cannot spell an
// embed's placeholder and forge or move one.
function newPlaceholderToken(): string {
  const bytes = new Uint8Array(8)
  if (typeof globalThis.crypto?.getRandomValues === 'function') globalThis.crypto.getRandomValues(bytes)
  else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256) })
  return `mdembed${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}i`
}

function embedNode(index: number): Element {
  return { type: 'element', tagName: EMBED_TAG, properties: { index }, children: [] }
}

const hasInteractive = (node: Element, interactive: ReadonlySet<number>): boolean =>
  node.children.some((child) => child.type === 'element' &&
    (child.tagName === EMBED_TAG ? interactive.has(Number(child.properties.index)) : hasInteractive(child, interactive)))

// Each placeholder in a text or raw-HTML node becomes its embed, in document
// order. A link around an embed is unwrapped: a chip is a button, and a button
// inside a link is invalid and would sit under a target the text chose.
function replacePlaceholders(parent: Root | Element, pattern: RegExp, placed: number[], interactive: ReadonlySet<number>): void {
  const children: Array<RootContent> = []
  for (const child of parent.children as Array<RootContent | { type: 'raw'; value: string }>) {
    if (child.type === 'element') {
      replacePlaceholders(child, pattern, placed, interactive)
      if (child.tagName === 'a' && hasInteractive(child, interactive)) {
        children.push(...(child.children as Array<RootContent>))
        continue
      }
    }
    if (child.type !== 'text' && child.type !== 'raw') {
      children.push(child as RootContent)
      continue
    }
    child.value.split(pattern).forEach((piece, i) => {
      if (i % 2 === 1) {
        placed.push(Number(piece))
        children.push(embedNode(Number(piece)))
      } else if (piece !== '') {
        children.push({ type: child.type, value: piece } as RootContent)
      }
    })
  }
  parent.children = children as Array<ElementContent>
}

// Swaps each placeholder for its embed. If the text moved, dropped or doubled
// one (it swallowed it into a link URL, say), the block renders as its parts in
// order, text unparsed, so every chip stays where its sentence put it.
function rehypeEmbeds(token: string, parts: ReadonlyArray<string | number>, interactive: ReadonlySet<number>) {
  const pattern = new RegExp(`${token}(\\d+)x`)
  const count = parts.filter((part) => typeof part === 'number').length
  return () => (tree: Root) => {
    const placed: number[] = []
    replacePlaceholders(tree, pattern, placed, interactive)
    if (placed.length === count && placed.every((index, i) => index === i)) return
    tree.children = [{
      type: 'element',
      tagName: 'p',
      properties: {},
      children: parts.map((part) => (typeof part === 'number' ? embedNode(part) : { type: 'text', value: part })),
    }]
  }
}

// Themed GFM renderer for analyst answers. Block-level output (tables, headings)
// means the caller must render this inside a <div>, never a <p>.
// streaming: the text is still growing at its end. Each finished top-level
// block then parses once into a chunk of its own, and a frame re-parses only
// the block being written. The finished text renders as one document.
export function Markdown({ text, unverified = false, streaming = false }: { text: MarkdownSource; unverified?: boolean; streaming?: boolean }): ReactElement {
  const chunks = streaming ? splitFinishedBlocks(typeof text === 'string' ? [text] : text) : null
  return (
    <div className="text-sm leading-6 text-fg-soft [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      {chunks === null
        ? <MarkdownBody text={text} unverified={unverified} />
        : chunks.map((chunk, index) => (
          <MarkdownBody key={index === chunks.length - 1 ? 'writing' : index} text={chunk} unverified={unverified} />
        ))}
    </div>
  )
}

// Re-parses only when its source changed: the same text and embeds with the
// same props, even as new elements.
const MarkdownBody = memo(function MarkdownBody({ text, unverified }: { text: MarkdownSource; unverified: boolean }): ReactElement {
  const [token] = useState(newPlaceholderToken)
  const { embeds, source, rehypePlugins } = useMemo(() => {
    const embeds: ReactElement[] = []
    // Text runs as written and embeds by index, for the in-order fallback.
    const interactive = new Set<number>()
    const parts = typeof text === 'string' ? [text] : text.map((part) => {
      if (typeof part === 'string') return part
      if ('inline' in part) return embeds.push(part.inline) - 1
      interactive.add(embeds.length)
      return embeds.push(part) - 1
    })
    return {
      embeds,
      source: parts.map((part) => (typeof part === 'number' ? `${token}${part}x` : part)).join(''),
      rehypePlugins: embeds.length > 0 ? [rehypeEmbeds(token, parts, interactive)] : NO_PLUGINS,
    }
  }, [text, token])
  return (
    <EmbedsContext.Provider value={embeds}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={rehypePlugins}
        components={unverified ? UNVERIFIED_COMPONENTS : COMPONENTS}
      >
        {source}
      </ReactMarkdown>
    </EmbedsContext.Provider>
  )
}, (prev, next) => prev.unverified === next.unverified && sameNode(prev.text, next.text))

function sameNode(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => sameNode(item, b[i]))
  if (isValidElement(a) || isValidElement(b)) {
    return isValidElement(a) && isValidElement(b) && a.type === b.type && a.key === b.key && sameNode(a.props, b.props)
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Object.getPrototypeOf(a) !== Object.prototype || Object.getPrototypeOf(b) !== Object.prototype) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length
    && keys.every((key) => Object.hasOwn(b, key) && sameNode((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}
