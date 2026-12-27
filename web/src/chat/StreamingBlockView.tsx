import { memo, useMemo, type ReactElement } from 'react'

import { RichText } from '../blocks/RichText.tsx'
import { STREAMING_DATA_REF_KIND, type RichTextBlock } from '../blocks/types.ts'
import { BlockSkeleton } from './BlockSkeleton.tsx'
import { isStreamingRichText, type StreamingBlock } from './streamReducer.ts'

type StreamingBlockViewProps = {
  block: StreamingBlock
  // Null when the turn streams without a seal. Of those, only display_unverified
  // answers (development only) hold figures, and those inspect nothing.
  snapshotId: string | null
}

// Skeleton until content arrives, then progressive rendering for rich_text
// (the only kind that streams via deltas; other kinds hold the skeleton
// until block.completed lands and the canonical block arrives via the
// message channel).
function StreamingBlockViewInner({ block, snapshotId }: StreamingBlockViewProps): ReactElement {
  if (isStreamingRichText(block)) {
    if (block.segments.length === 0) {
      return <BlockSkeleton blockId={block.block_id} kind="rich_text" />
    }
    return <StreamingRichTextBlock blockId={block.block_id} snapshotId={snapshotId ?? ''} segments={block.segments} status={block.status} opinion={block.opinion} />
  }
  return <BlockSkeleton blockId={block.block_id} kind={block.kind} />
}

// memo bailout: applyBlockDelta only allocates a new StreamingBlock for the
// delta'd block_id, so unchanged siblings keep stable references — without
// memo, every delta re-renders all streaming blocks because the parent's
// `state` is always a new object.
export const StreamingBlockView = memo(StreamingBlockViewInner)

type StreamingRichTextBlockProps = {
  blockId: string
  snapshotId: string
  segments: RichTextBlock['segments']
  status: string
  opinion?: { as_of: string }
}

// Memoizes the synthetic RichTextBlock envelope so RichText sees a stable
// reference across renders that don't change segments — pairs with the memo
// on StreamingBlockView to keep RichText off the hot path during deltas to
// other blocks.
function StreamingRichTextBlock({ blockId, snapshotId, segments, status, opinion }: StreamingRichTextBlockProps): ReactElement {
  const richTextBlock = useMemo<RichTextBlock>(
    () => ({
      id: blockId,
      kind: 'rich_text',
      snapshot_id: snapshotId,
      data_ref: { kind: STREAMING_DATA_REF_KIND, id: blockId },
      source_refs: [],
      as_of: opinion?.as_of ?? '',
      segments,
      ...(opinion ? { agent_opinion: true as const } : {}),
    }),
    [blockId, snapshotId, segments, opinion],
  )
  return (
    <div data-testid={`streaming-block-${blockId}`} data-block-status={status}>
      <RichText block={richTextBlock} unverified={status !== 'completed'} streaming={status === 'streaming'} />
    </div>
  )
}
