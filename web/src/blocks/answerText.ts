// An answer as Markdown, for pasting into notes: prose verbatim, figures as the
// answer shows them, tables as Markdown tables. A chart or other visual names
// itself rather than vanishing, so the reader knows the note leaves it out.
import { labelText, resultLabel, resultsById, supportedFinancialContent } from './financialAnswer.ts'
import { citationNumbers, citesQuoteBefore, commentaryCard, isCitationRef, isRefSegment, refSegmentText, textBefore } from './richText.ts'
import { figureText } from '../evidence/readable.ts'
import { formatTableCell } from './table.ts'
import type {
  Block,
  DisclosureBlock,
  FinancialAnswerBlock,
  FinancialPresentedResult,
  FindingCardBlock,
  CommentaryPart,
  RichTextBlock,
  RichTextSegment,
  SectionBlock,
  SourcesBlock,
  TableBlock,
} from './types.ts'

// Text the app shows literally (a ref's figure, a toned run, a table cell) keeps
// its characters when pasted into Markdown. Only marks that change inline
// meaning are escaped, so figures like $85.8B stay readable as plain text. A
// tilde strikes text through, so a struck "~$72B" keeps its strike whole.
const literal = (text: string) => text.replace(/[\\`*_~[\]<>]/g, '\\$&')

function markdownTable(header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string {
  const line = (cells: ReadonlyArray<string>) => `| ${cells.map((cell) => literal(cell).replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ')} |`
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n')
}

function shown(result: FinancialPresentedResult | undefined): string {
  return result ? literal(result.presented.text) : ''
}

function financialAnswerText(block: FinancialAnswerBlock): string {
  const content = supportedFinancialContent(block)
  if (content === null) return ''
  const results = resultsById(content)
  return content.presentations
    .map((presentation) => {
      if (presentation.kind === 'table') {
        const header = ['Company', ...presentation.columns.map((column) => {
          const measure = labelText(content, column.measure_label_id)
          return column.period_label_id === null ? measure : `${measure}, ${labelText(content, column.period_label_id)}`
        })]
        const rows = presentation.rows.map((row) => [
          labelText(content, row.subject_label_id),
          ...row.cells.map((id, index) => {
            const result = id == null ? undefined : results.get(id)
            const ownPeriod = presentation.columns[index]?.period_label_id === null && result ? ` (${labelText(content, result.period_label_id)})` : ''
            return shown(result) + ownPeriod
          }),
        ])
        return [presentation.caption, markdownTable(header, rows)].filter(Boolean).join('\n\n')
      }
      if (presentation.kind === 'series') {
        const heading = `${labelText(content, presentation.subject_label_id)}: ${labelText(content, presentation.measure_label_id)}`
        const rows = presentation.points.map((point) => [labelText(content, point.period_label_id), shown(results.get(point.result_id))])
        return `${heading}\n\n${markdownTable(['Period', 'Value'], rows)}`
      }
      if (presentation.kind === 'scenarios') {
        const earnings = presentation.earnings_result_id === null ? undefined : results.get(presentation.earnings_result_id)
        const rows = presentation.rows.map((row) => [`${row.scenario[0]!.toUpperCase()}${row.scenario.slice(1)}`, `${row.multiple_text} (${row.attribution_text})`, shown(results.get(row.result_id))])
        return [
          earnings ? `${resultLabel(content, earnings)}: ${shown(earnings)}` : '',
          markdownTable(['Scenario', 'P/E (your assumption)', 'Value per share'], rows),
          presentation.disclosure,
        ].filter(Boolean).join('\n\n')
      }
      const result = results.get(presentation.result_id)
      if (!result) return ''
      return result.presented.kind === 'value' || result.presented.kind === 'gap'
        ? `${resultLabel(content, result)}: ${shown(result)}`
        : shown(result)
    })
    .filter(Boolean)
    .join('\n\n')
}

// Plain runs are the answer's Markdown source; refs and toned runs render
// literally, a quote in quotation marks with its citation's number, and an
// inline citation as its number alone.
function segmentText(segments: ReadonlyArray<RichTextSegment>, numbers: ReadonlyMap<string, number>): string {
  return segments.map((segment, index) => {
    if (isCitationRef(segment)) {
      const n = numbers.get(segment.ref_id)
      if (citesQuoteBefore(segments, index)) return ` [${n}]`
      return segment.format ? `“${literal(refSegmentText(segment))}” [${n}]` : `[${n}]`
    }
    if (isRefSegment(segment)) return literal(refSegmentText(segment))
    if (segment.type === 'figure') return literal(figureText(segment, textBefore(segments, index)))
    if (segment.type === 'struck') return `~~${literal(segment.text)}~~ (${literal(segment.reason)})`
    return segment.tone === undefined || segment.tone === 'neutral' ? segment.text : literal(segment.text)
  }).join('')
}

// The text, then the source each citation number opens, so a pasted quote keeps its date and source.
function withSources(segments: ReadonlyArray<RichTextSegment>, numbers: ReadonlyMap<string, number>, text: string): string {
  const labels = new Map<number, string>()
  for (const segment of segments) {
    if (!isCitationRef(segment)) continue
    const n = numbers.get(segment.ref_id)!
    if (!labels.has(n)) labels.set(n, segment.source_label ?? 'Source')
  }
  const list = [...labels].sort(([a], [b]) => a - b).map(([n, label]) => `[${n}] ${literal(label)}`)
  return list.length === 0 ? text : `${text}\n\nSources\n\n${list.join('\n')}`
}

const TAKEAWAY_BADGES = { inference: 'Inference', unverified: 'Unverified', pending: 'Checking' } as const

// Commentary as its card shows it: the takeaways, each by its badge, then the
// figures and the quotes. A hidden takeaway is no part, so it is never copied.
function commentaryText(parts: ReadonlyArray<CommentaryPart>): string {
  const { takeaways, figures, quotes, notes, numbers } = commentaryCard(parts)
  const takeaway = takeaways.map((part) => {
    if (part.kind === 'pending') return `- ${TAKEAWAY_BADGES.pending}: An analyst inference is being checked against the figures it rests on.`
    const words = `- ${TAKEAWAY_BADGES[part.kind]}: ${part.subject ? `${literal(part.subject)} ` : ''}${literal(part.text)}`
    if (part.kind === 'unverified') return words
    return `${words}${(part.cites ?? []).map((cite) => ` [${numbers.get(cite.ref_id)}]`).join('')}${part.basis ? `\n  Based on ${literal(part.basis)}.` : ''}`
  })
  const list = (title: string, items: typeof figures) => (items.length === 0 ? '' : `${title}\n\n${items.map((part) => `- ${segmentText(part.segments, numbers)}`).join('\n')}`)
  const text = ['Analysis', takeaway.join('\n'), list('Supporting figures', figures), list('Quoted sources', quotes), notes.join(' ')].filter(Boolean).join('\n\n')
  const cited = [...takeaways.flatMap((part) => (part.kind === 'inference' ? part.cites ?? [] : [])), ...[...figures, ...quotes].flatMap((part) => part.segments)]
  return withSources(cited, numbers, text)
}

type TextBlocks = {
  rich_text: RichTextBlock
  financial_answer: FinancialAnswerBlock
  table: TableBlock
  section: SectionBlock
  finding_card: FindingCardBlock
  disclosure: DisclosureBlock
  sources: SourcesBlock
}

const BLOCK_TEXT: { readonly [K in keyof TextBlocks]: (block: TextBlocks[K]) => string } = {
  rich_text: ({ segments, analyst_commentary, clarification_choices, commentary }) => {
    const text = commentary ? commentaryText(commentary) : withSources(segments, citationNumbers(segments), segmentText(segments, citationNumbers(segments)))
    // A clarification's text is its question; the app shows its options as buttons.
    const choices = clarification_choices?.map((choice) => `- ${literal(choice)}`) ?? []
    return [analyst_commentary && !commentary ? `Analyst commentary\n\n${text}` : text, choices.join('\n')].filter(Boolean).join('\n\n')
  },
  financial_answer: financialAnswerText,
  table: ({ title, columns, rows }) => {
    const table = markdownTable(columns, rows.map((row) => row.map(formatTableCell)))
    return title ? `${title}\n\n${table}` : table
  },
  section: ({ title, children }) => [title ? `## ${title}` : '', answerText(children)].filter(Boolean).join('\n\n'),
  finding_card: ({ headline }) => headline,
  disclosure: ({ items }) => items.map((item) => `- ${item}`).join('\n'),
  sources: ({ items }) => ['Sources', ...items.map((item) => `- ${item.label}${item.url ? ` (${item.url})` : ''}`)].join('\n'),
}

const hasText = (block: Block): block is TextBlocks[keyof TextBlocks] => Object.hasOwn(BLOCK_TEXT, block.kind)

function blockText(block: Block): string {
  if (!hasText(block)) return `[In the app: ${block.title ?? block.kind.replaceAll('_', ' ')}]`
  return (BLOCK_TEXT[block.kind as keyof TextBlocks] as (block: TextBlocks[keyof TextBlocks]) => string)(block)
}

export function answerText(blocks: ReadonlyArray<Block>): string {
  return blocks
    .map(blockText)
    .map((text) => text.trim())
    .filter(Boolean)
    .join('\n\n')
}

// A copied answer, closed with the date of its data and the snapshot it came
// from, as a copied table is, so a pasted figure keeps its provenance.
export function answerCopy(message: { blocks: ReadonlyArray<Block>; snapshot_id: string }): string {
  const asOf = message.blocks.map((block) => block.as_of).sort().at(-1)
  const source = [asOf ? `As of ${asOf}` : '', `Snapshot ${message.snapshot_id}`].filter(Boolean).join(' · ')
  return [answerText(message.blocks), source].filter(Boolean).join('\n\n')
}
