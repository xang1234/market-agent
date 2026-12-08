import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react'

import { JumpToLatestButton } from './JumpToLatestButton.tsx'
import { MessageItem } from './MessageItem.tsx'
import { THREAD_COLUMN_CLASS } from './turnLayout.tsx'
import type { ChatMessage } from './messageTypes.ts'
import { isAtBottom } from './scrollTailing.ts'
import { computeVirtualWindow } from './virtualWindow.ts'

const DEFAULT_ESTIMATED_ITEM_HEIGHT = 200
const DEFAULT_OVERSCAN = 4
// Space kept above a question pinned to the top of the view.
const ANCHOR_MARGIN = 16
const QUESTION_SELECTOR = '[data-role="user"], [data-role="pending-user"]'

// What the view holds still while messages render and grow:
// bottom: the newest content (a thread opening, or the reader asking to follow).
// question: the question the reader just asked, at the top, its answer filling in below.
// null: wherever the reader scrolled; nothing moves on its own.
type Pin = 'bottom' | 'question' | null

// The view sits somewhere this code did not put it: the reader moved it, by
// wheel, keys, focus, find in page, or a screen reader, and the pin lets go. A
// view the browser lowered because the content above shrank is not their doing.
function letGoIfReaderMoved(el: HTMLElement, pin: RefObject<Pin>, placedTop: RefObject<number | null>): void {
  const placed = placedTop.current
  if (pin.current === null || placed === null || Math.abs(el.scrollTop - placed) <= 1) return
  const lowestTop = el.scrollHeight - el.clientHeight
  if (placed > lowestTop && Math.abs(el.scrollTop - lowestTop) <= 1) return
  pin.current = null
}

// The first message the reader can see, and where it sits in the thread.
type Anchor = { id: string; top: number }

function readAnchor(el: HTMLElement): Anchor | null {
  const viewTop = el.getBoundingClientRect().top
  for (const message of el.querySelectorAll<HTMLElement>('[data-message-id]')) {
    const box = message.getBoundingClientRect()
    if (box.bottom > viewTop) return { id: message.dataset.messageId ?? '', top: box.top - viewTop + el.scrollTop }
  }
  return null
}

// Unpinned, what the reader is looking at holds still as messages above it
// mount and swap their estimated height for their real one. The browser's own
// scroll anchoring lets go whenever the list's padding changes, and Safari has
// none, so the list does it.
function holdAnchor(el: HTMLElement, anchor: Anchor | null): void {
  if (anchor === null) return
  const now = el.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(anchor.id)}"]`)
  if (now === null) return
  const moved = now.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - anchor.top
  if (Math.abs(moved) > 0.5) el.scrollTop += moved
}

// Each list's resize handler, by its observer, which the browser passes to the callback.
const resizeHandlers = new WeakMap<ResizeObserver, (entries: ReadonlyArray<ResizeObserverEntry>) => void>()

function withHeights(prev: ReadonlyMap<string, number>, heights: ReadonlyArray<[string, number]>): ReadonlyMap<string, number> {
  if (heights.every(([id, height]) => prev.get(id) === height)) return prev
  const next = new Map(prev)
  for (const [id, height] of heights) next.set(id, height)
  return next
}

export type VirtualizedMessageListProps = {
  messages: ReadonlyArray<ChatMessage>
  estimatedItemHeight?: number
  overscan?: number
  // Rendered after the messages in the same scroller and column, so a pending
  // turn sits exactly where its sealed message will appear.
  tail?: ReactNode
  // The run of a question the reader is sending now; each new one pins that
  // question to the top, a resend included.
  askedRun?: string | null
}

export function VirtualizedMessageList({
  messages,
  estimatedItemHeight = DEFAULT_ESTIMATED_ITEM_HEIGHT,
  overscan = DEFAULT_OVERSCAN,
  tail,
  askedRun = null,
}: VirtualizedMessageListProps): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const tailRef = useRef<HTMLDivElement>(null)
  const spacerRef = useRef<HTMLDivElement>(null)
  const scrollRafRef = useRef<number | null>(null)
  const pinRef = useRef<Pin>('bottom')
  // Where this code last put the view; any other position is the reader's doing.
  const placedTopRef = useRef<number | null>(null)
  // Read only unpinned: one read under a pin was taken at a view the reader left.
  const anchorRef = useRef<Anchor | null>(null)
  // Room below the newest question, kept from the moment it is pinned until the
  // reader follows the bottom again, so the answer never shifts under them.
  const questionRoomRef = useRef(false)
  const pinnedRunRef = useRef<string | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  // The window's scroll position, readable from holdPin without re-running it.
  const windowTopRef = useRef(0)
  useLayoutEffect(() => {
    windowTopRef.current = scrollTop
  }, [scrollTop])
  const [viewportHeight, setViewportHeight] = useState(0)
  const [measuredHeights, setMeasuredHeights] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  )
  const [showJumpButton, setShowJumpButton] = useState(false)
  // The spacer's height as last written, so an unchanged one is not written again.
  const spacerHeightRef = useRef('')
  // The newest question on screen, found once per change to what the list renders.
  const questionRef = useRef<HTMLElement | null>(null)

  const itemHeights = useMemo(
    () => messages.map((m) => measuredHeights.get(m.message_id) ?? estimatedItemHeight),
    [messages, measuredHeights, estimatedItemHeight],
  )

  const view = useMemo(
    () => computeVirtualWindow({ itemHeights, scrollTop, viewportHeight, overscan }),
    [itemHeights, scrollTop, viewportHeight, overscan],
  )

  // Sizes the room below the newest question, then moves the view to the pin.
  const holdPin = useCallback(() => {
    const el = containerRef.current
    const spacer = spacerRef.current
    if (el === null || spacer === null) return
    // A move the reader made before this pass is theirs to keep.
    letGoIfReaderMoved(el, pinRef, placedTopRef)
    const writeSpacer = (height: string) => {
      if (spacerHeightRef.current === height) return
      spacerHeightRef.current = height
      spacer.style.height = height
    }
    if (!questionRoomRef.current) {
      writeSpacer('0px')
    } else {
      if (!questionRef.current?.isConnected) {
        const questions = el.querySelectorAll<HTMLElement>(QUESTION_SELECTOR)
        questionRef.current = questions[questions.length - 1] ?? null
      }
      const question = questionRef.current
      if (question !== null) {
        // Every read before any write, so the pass lays the page out once.
        const viewTop = el.getBoundingClientRect().top - el.scrollTop
        const questionTop = question.getBoundingClientRect().top - viewTop
        // Where the thread really ends: scrollHeight never drops below the
        // viewport, so it overstates a thread shorter than the view.
        const contentHeight = spacer.getBoundingClientRect().top - viewTop
        const viewHeight = el.clientHeight
        writeSpacer(`${Math.max(0, viewHeight - ANCHOR_MARGIN - (contentHeight - questionTop))}px`)
        if (pinRef.current === 'question') el.scrollTop = Math.max(0, questionTop - ANCHOR_MARGIN)
      }
    }
    if (pinRef.current === 'bottom') el.scrollTop = el.scrollHeight
    const readerTop = el.scrollTop
    if (pinRef.current === null) holdAnchor(el, anchorRef.current)
    anchorRef.current = pinRef.current === null ? readAnchor(el) : null
    if (pinRef.current !== null) placedTopRef.current = el.scrollTop
    if (pinRef.current !== null || el.scrollTop !== readerTop) {
      // The virtual window follows the view in this same commit, so a moved
      // view never paints a frame of the window it left.
      // Only a real change: an update on every layout pass would never settle.
      if (windowTopRef.current !== el.scrollTop) {
        windowTopRef.current = el.scrollTop
        setScrollTop(el.scrollTop)
      }
    }
  }, [])

  const followLatest = useCallback(() => {
    pinRef.current = 'bottom'
    // A new pin starts fresh: where the view sat before is not the reader moving it.
    placedTopRef.current = null
    questionRoomRef.current = false
    holdPin()
  }, [holdPin])

  // One observer for the view, the thread, the streaming tail and every
  // rendered message: the browser reports all of a frame's resizes in one
  // callback, before paint, so the heights land in one update and the pin is
  // re-applied once. Created in render because each message registers in its
  // own layout effect, which runs before this list's.
  const [observer] = useState(() => typeof ResizeObserver === 'function'
    ? new ResizeObserver((entries, self) => resizeHandlers.get(self)?.(entries))
    : null)
  useLayoutEffect(() => {
    if (observer === null) return
    resizeHandlers.set(observer, (entries) => {
      const el = containerRef.current
      const heights: Array<[string, number]> = []
      for (const entry of entries) {
        const target = entry.target as HTMLElement
        if (target === el) setViewportHeight(target.clientHeight)
        const id = target.dataset.messageId
        if (id !== undefined && target.isConnected) {
          heights.push([id, entry.borderBoxSize?.[0]?.blockSize ?? target.getBoundingClientRect().height])
        }
      }
      if (heights.length > 0) setMeasuredHeights((prev) => withHeights(prev, heights))
      holdPin()
    })
  }, [observer, holdPin])

  useLayoutEffect(() => {
    const el = containerRef.current
    if (el !== null) setViewportHeight(el.clientHeight)
    if (observer === null) return
    for (const target of [el, contentRef.current, tailRef.current]) if (target !== null) observer.observe(target)
    return () => observer.disconnect()
  }, [observer])

  // What the list renders changed: a question asked, a message added, the
  // window moved. Streaming text only grows the tail, which the observer sees.
  useLayoutEffect(() => {
    if (askedRun !== null && askedRun !== pinnedRunRef.current) {
      pinnedRunRef.current = askedRun
      pinRef.current = 'question'
      placedTopRef.current = null
      questionRoomRef.current = true
    }
    questionRef.current = null
    holdPin()
  }, [askedRun, messages, view, holdPin])

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current)
      }
    }
  }, [])

  const handleScroll = useCallback(() => {
    // Now, not on the next frame: a streaming render in between would put the
    // view back and erase the reader's move. The anchor taken before the move
    // is dropped with it, and read again on the frame.
    if (containerRef.current !== null) {
      letGoIfReaderMoved(containerRef.current, pinRef, placedTopRef)
      anchorRef.current = null
    }
    if (scrollRafRef.current !== null) return
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null
      const el = containerRef.current
      if (el === null) return
      if (pinRef.current === null) anchorRef.current = readAnchor(el)
      setScrollTop(el.scrollTop)
      const atBottom = isAtBottom({
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      })
      // A reader who scrolls to the end by hand follows it again, from a pinned
      // question too: its room below goes, and new content stays in view.
      if (atBottom && pinRef.current === null) {
        pinRef.current = 'bottom'
        questionRoomRef.current = false
        placedTopRef.current = null
        holdPin()
      }
      setShowJumpButton(!atBottom)
    })
  }, [holdPin])

  const handleItemMeasure = useCallback((messageId: string, height: number) => {
    setMeasuredHeights((prev) => withHeights(prev, [[messageId, height]]))
  }, [])

  const visibleMessages = messages.slice(view.startIndex, view.endIndex + 1)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        data-testid="virtualized-message-list"
        className="flex-1 overflow-auto [overflow-anchor:none]"
      >
        <div
          ref={contentRef}
          style={{ paddingTop: view.paddingTop, paddingBottom: view.paddingBottom }}
          data-testid="virtualized-message-list-content"
          className={THREAD_COLUMN_CLASS}
        >
          {visibleMessages.map((message) => (
            <MessageItem
              key={message.message_id}
              message={message}
              onMeasure={handleItemMeasure}
              resizeObserver={observer}
            />
          ))}
        </div>
        <div ref={tailRef} data-testid="virtualized-message-list-tail" className={THREAD_COLUMN_CLASS}>
          {tail}
        </div>
        <div ref={spacerRef} aria-hidden="true" data-testid="virtualized-message-list-spacer" />
      </div>
      {showJumpButton ? <JumpToLatestButton onClick={followLatest} /> : null}
    </div>
  )
}
