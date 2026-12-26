import { Fragment, useContext, type ReactElement } from 'react'
import { InspectableRef } from '../evidence/InspectableRef.tsx'
import { LinkedFigure, REF_CLASS, SourceLink } from '../evidence/SourceLink.tsx'
import type { CitationRef, CommentaryPart, RefSegment, RichTextBlock, RichTextSegment, StruckSegment, TextSegmentTone } from './types.ts'
import { citationNumbers, citesQuoteBefore, commentaryCard, isCitationRef, isRefSegment, refSegmentText, sourceLabel, sourceText, textBefore, type Takeaway } from './richText.ts'
import { Markdown } from './Markdown.tsx'
import { OpenClarificationContext } from './openClarification.ts'
import { CARD_CLASS } from '../symbol/surfaceStyles.ts'
import { PILL_CLASS, VERIFICATION_CLASSES } from './verification.ts'

// streaming: the text is still arriving, so its finished paragraphs are kept parsed.
type RichTextProps = { block: RichTextBlock; unverified?: boolean; streaming?: boolean }

// Inline emphasis for toned text runs (the video's green "+127% YoY" deltas).
// Neutral tone is intentionally unstyled: it exists so emitters can be
// explicit without changing rendering.
const TONE_CLASS: Readonly<Record<Exclude<TextSegmentTone, 'neutral'>, string>> = {
  positive: 'font-medium text-positive',
  negative: 'font-medium text-negative',
}

// The block is one Markdown document. Plain text runs are Markdown source,
// concatenated verbatim; refs and toned runs are embedded inline, so a ref's
// format and a toned delta render literally wherever the Markdown puts them.
export function RichText({ block, unverified, streaming }: RichTextProps): ReactElement {
  if (block.commentary) return <Commentary block={block} parts={block.commentary} />
  return (
    <div
      data-testid={`block-rich-text-${block.id}`}
      data-block-kind="rich_text"
      className="text-sm leading-6 text-fg-soft"
    >
      {/* Its figures are the answer's; its words are not verified. */}
      {block.analyst_commentary ? <p data-analyst-commentary className="text-xs font-medium text-muted">Analyst commentary</p> : null}
      {/* The agent's opinion (ADR 0007): its filing figures keep their chips; its stance, IRR and skew are judgment. */}
      {block.agent_opinion ? (
        <p data-agent-opinion className="text-xs font-medium text-muted">
          Agent opinion · as of {block.as_of.slice(0, 10)}
          <span className="font-normal"> · stance, scenarios, IRR and skew are judgment, not verified facts</span>
        </p>
      ) : null}
      {block.analyst_mode === 'pod_ic' ? <PodIcPill /> : null}
      <Markdown text={markdownParts(block, block.segments, citationNumbers(block.segments))} unverified={unverified} streaming={streaming} />
      {block.clarification_choices ? <OfferedChoices blockId={block.id} choices={block.clarification_choices} /> : null}
    </div>
  )
}

// A question asked in Pod IC mode.
export function PodIcPill(): ReactElement {
  return <span data-analyst-mode="pod_ic" className={`${PILL_CLASS} mb-1 border-line-strong bg-surface-2 text-fg-soft`}>Pod IC</span>
}

// Segments as Markdown source, each ref an inspectable value. key keeps the
// refs of several runs in one block apart.
function markdownParts(block: RichTextBlock, segments: ReadonlyArray<RichTextSegment>, numbers: ReadonlyMap<string, number>, key = '') {
  return segments.map((segment, index) => {
    if (isRefSegment(segment)) {
      if (segment.ref_kind === 'result') return refSegmentText(segment)
      if (isCitationRef(segment)) {
        return (
          <>
            {citesQuoteBefore(segments, index) || !segment.format ? null : <span data-claim-quote>{`“${refSegmentText(segment)}”`}</span>}
            <Citation snapshotId={block.snapshot_id} blockId={block.id} index={`${key}${index}`} segment={segment} number={numbers.get(segment.ref_id)!} />
          </>
        )
      }
      return (
        <RefSegmentSpan
          snapshotId={block.snapshot_id}
          blockId={block.id}
          index={`${key}${index}`}
          segment={segment}
        />
      )
    }
    if (segment.type === 'figure') return <LinkedFigure snapshotId={block.snapshot_id} figure={segment} before={textBefore(segments, index)} />
    if (segment.type === 'struck') return <Struck snapshotId={block.snapshot_id} segment={segment} />
    if (segment.tone === undefined || segment.tone === 'neutral') return segment.text
    return { inline: <span data-tone={segment.tone} className={TONE_CLASS[segment.tone]}>{segment.text}</span> }
  })
}

// A figure the sources contradict: struck, then the reason that names what they give (#800).
// One source links the reason to it, showing the value it gives. Several are cited one by
// one, since a struck segment carries no calculation to show them as inputs to.
function Struck({ snapshotId, segment }: { snapshotId: string; segment: StruckSegment }): ReactElement {
  const { text, reason, sources = [] } = segment
  const [only] = sources
  return (
    <>
      <del><span className="sr-only">struck: </span>{text}</del>
      {' ('}
      {sources.length === 1 && only ? <SourceLink snapshotId={snapshotId} source={only} text={sourceText(only)}>{reason}</SourceLink> : reason}
      {sources.length > 1
        ? sources.map((source, index) => (
          <Fragment key={index}>
            {' '}
            <SourceLink snapshotId={snapshotId} source={source} text={sourceText(source)} label={`Source ${index + 1}: ${sourceLabel(source)}`}>[{index + 1}]</SourceLink>
          </Fragment>
        ))
        : null}
      )
    </>
  )
}

// Each takeaway's badge: what the judge found of it.
const BADGES: Readonly<Record<Takeaway['kind'], { text: string; title: string; className: string }>> = {
  inference: { text: 'Inference', title: 'Checked against the figures shown', className: VERIFICATION_CLASSES.verified },
  unverified: { text: 'Unverified', title: 'Not backed by the figures shown', className: 'border-warning/40 bg-warning-soft text-warning' },
  pending: { text: 'Checking', title: 'Being checked against the figures shown', className: VERIFICATION_CLASSES.not_verified },
}

// Commentary as a card continuing the answer above it: the analyst's
// takeaways first, each badged by its verdict, then the figures they rest
// on, then any note. Its words are plain text, as the analyst wrote them.
function Commentary({ block, parts }: { block: RichTextBlock; parts: ReadonlyArray<CommentaryPart> }): ReactElement {
  const { takeaways, figures, quotes, notes, numbers } = commentaryCard(parts)
  const list = (title: string, key: string, items: typeof figures) => (
    <div>
      <h4 className="text-xs font-medium text-muted">{title}</h4>
      <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
        {items.map((part, index) => <li key={index}><Markdown text={markdownParts(block, part.segments, numbers, `${key}-${index}-`)} /></li>)}
      </ul>
    </div>
  )
  return (
    <section
      data-testid={`block-rich-text-${block.id}`}
      data-block-kind="rich_text"
      data-analyst-commentary
      aria-labelledby={`${block.id}-analysis`}
      className={`flex flex-col gap-3 ${CARD_CLASS} p-3 text-sm leading-6 text-fg-soft`}
    >
      <h3 id={`${block.id}-analysis`} className="text-sm font-semibold text-fg">Analysis</h3>
      {takeaways.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {takeaways.map((part, index) => <TakeawayItem key={index} index={index} block={block} part={part} numbers={numbers} />)}
        </ul>
      ) : null}
      {figures.length > 0 ? list('Supporting figures', 'figures', figures) : null}
      {quotes.length > 0 ? list('Quoted sources', 'quotes', quotes) : null}
      {notes.length > 0 ? <p className="text-xs text-muted">{notes.join(' ')}</p> : null}
    </section>
  )
}

function TakeawayItem({ index, block, part, numbers }: { index: number; block: RichTextBlock; part: Takeaway; numbers: ReadonlyMap<string, number> }): ReactElement {
  const badge = BADGES[part.kind]
  return (
    <li data-commentary-part={part.kind}>
      <p className="text-fg">
        <span title={badge.title} className={`${PILL_CLASS} mr-2 align-[1px] ${badge.className}`}>{badge.text}</span>
        {part.kind !== 'pending' && part.subject ? <span className="mr-1.5 font-semibold">{part.subject}</span> : null}
        {part.kind === 'pending' ? <span className="text-muted">An analyst inference is being checked against the figures it rests on.</span> : part.text}
        {part.kind === 'inference' ? (part.cites ?? []).map((cite, n) => (
          <Citation key={cite.ref_id} snapshotId={block.snapshot_id} blockId={block.id} index={`cite-${index}-${n}`} segment={cite} number={numbers.get(cite.ref_id)!} quoted />
        )) : null}
      </p>
      {part.kind === 'inference' && part.basis ? <p className="text-xs text-muted">Based on {part.basis}.</p> : null}
    </li>
  )
}

function OfferedChoices({ blockId, choices }: { blockId: string; choices: ReadonlyArray<string> }): ReactElement | null {
  if (useContext(OpenClarificationContext) === blockId) return null
  return (
    <ul aria-label="Options offered" className="mt-1 list-disc pl-5 text-muted">
      {choices.map((choice, index) => <li key={index}>{choice}</li>)}
    </ul>
  )
}

const CITATION_CLASS = 'relative -top-[0.45em] ml-0.5 text-[0.7em] font-medium leading-none text-accent-ink hover:underline'

function Citation({ snapshotId, blockId, index, segment, number, quoted = false }: Omit<RefSegmentSpanProps, 'segment'> & {
  segment: CitationRef
  number: number
  quoted?: boolean
}): ReactElement {
  // A citation with no quote of its own links the clause before it to a filing excerpt on the
  // same subject. Nothing checks that the excerpt supports the clause, so it says only that (#915).
  const inline = !segment.format
  const label = inline && segment.ref_kind === 'claim' && segment.source_label ? `Related filing excerpt: ${segment.source_label}` : segment.source_label
  const title = quoted ? [segment.source_label, refSegmentText(segment)].filter(Boolean).join('\n') : inline ? label : undefined
  const spoken = quoted ? refSegmentText(segment) : inline ? label : undefined
  return (
    <span title={title || undefined}>
      <InspectableRef
        snapshotId={snapshotId}
        inspectionRef={{ kind: segment.ref_kind, id: segment.ref_id }}
        testId={`block-rich-text-${blockId}-ref-${index}`}
        dataAttrs={{ 'data-ref-kind': segment.ref_kind, 'data-ref-id': segment.ref_id }}
        className={CITATION_CLASS}
      >
        <span aria-hidden="true">[{number}]</span>
        <span className="sr-only">{spoken ? `Source ${number}: ${spoken}` : `Source ${number}`}</span>
      </InspectableRef>
    </span>
  )
}

type RefSegmentSpanProps = {
  snapshotId: string
  blockId: string
  index: number | string
  segment: Exclude<RefSegment, { ref_kind: 'result' }>
}

function RefSegmentSpan({ snapshotId, blockId, index, segment }: RefSegmentSpanProps): ReactElement {
  return (
    <InspectableRef
      snapshotId={snapshotId}
      inspectionRef={{ kind: segment.ref_kind, id: segment.ref_id }}
      // Other kinds keep the server title, which says more than their prose text.
      shownAs={segment.ref_kind === 'fact' ? segment.format || undefined : undefined}
      testId={`block-rich-text-${blockId}-ref-${index}`}
      dataAttrs={{ 'data-ref-kind': segment.ref_kind, 'data-ref-id': segment.ref_id }}
      className={REF_CLASS}
    >
      {refSegmentText(segment)}
    </InspectableRef>
  )
}
