import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { AssessmentHistory } from '../agents/ThesisHistory.tsx'
import { EvidenceInspectorContext, type EvidenceInspectorContextValue } from '../evidence/evidenceInspectorContext.ts'
import { BlockRegistryProvider, BlockView, createDefaultBlockRegistry } from './index.ts'
import { financialAnswerFixture, financialAnswerV1Fixture, richTextFixture } from './fixtures.ts'
import type { Block, FinancialAnswerBlock } from './types.ts'

const inspector: EvidenceInspectorContextValue = {
  openInspection() {},
  openBlockInspection() {},
  openFinancialResult() {},
  closeInspection() {},
}

const count = (html: string, text: string) => html.split(text).length - 1

function withInspector(node: React.ReactNode): string {
  return renderToStaticMarkup(
    <BlockRegistryProvider registry={createDefaultBlockRegistry()}>
      <EvidenceInspectorContext.Provider value={inspector}>{node}</EvidenceInspectorContext.Provider>
    </BlockRegistryProvider>,
  )
}

test('chat: model commentary beside certified values never acquires the verified badge', () => {
  const html = withInspector(
    <>
      <BlockView block={richTextFixture as Block} />
      <BlockView block={financialAnswerFixture as Block} />
    </>,
  )
  assert.equal(count(html, 'Verified calculation'), 1, 'one badge, on the certified block only')
  const narrative = html.slice(0, html.indexOf('block-financial-answer'))
  assert.ok(narrative.includes('data-verification="narrative"'), 'cited commentary is labelled narrative')
  assert.ok(!narrative.includes('data-verification="verified"'), 'and never verified')
  assert.ok(html.includes('data-inspect-result='), 'certified values open the shared inspector')
})

test('every block labels its own status: legacy figures, cited narrative, and certified answers', () => {
  const registry = createDefaultBlockRegistry()
  const block = (kind: string, sourceRefs: string[] = []) => ({ ...richTextFixture, kind, source_refs: sourceRefs }) as Block
  const LEGACY = ['metric_row', 'table', 'line_chart', 'revenue_bars', 'perf_comparison', 'segment_donut', 'segment_trajectory', 'metrics_comparison', 'analyst_consensus', 'price_target_range', 'eps_surprise']
  for (const kind of LEGACY) assert.equal(registry.verification(block(kind)), 'legacy', kind)
  assert.equal(registry.verification(block('rich_text', ['00000000-0000-4000-8000-000000000001'])), 'narrative')
  assert.equal(registry.verification(block('rich_text')), null, 'an uncited gap or question makes no sourced claim')
  for (const kind of ['financial_answer', 'section', 'filings_list', 'sources', 'sentiment_trend']) assert.equal(registry.verification(block(kind)), null, kind)
  // Rendered: a legacy block and a certified answer side by side keep their own labels.
  const html = withInspector(
    <>
      <BlockView block={{ ...richTextFixture, id: 'legacy-row', kind: 'metric_row', items: [] } as unknown as Block} />
      <BlockView block={financialAnswerFixture as Block} />
    </>,
  )
  assert.equal(count(html, 'Legacy output'), 1)
  assert.equal(count(html, 'Verified calculation'), 1)
})

test('a stored v1 answer renders byte for byte as it did before presentation v2', () => {
  const html = withInspector(<BlockView block={financialAnswerV1Fixture as Block} />)
  assert.equal(html, readFileSync(new URL('./financialAnswer.v1.golden.html', import.meta.url), 'utf8'), 'captured before the renderer changed')
})

test('an old client meeting a newer answer format shows legacy output and no values', () => {
  const newer = { ...financialAnswerFixture, financial: { presentation_version: 'financial-presentation.v99' } } as FinancialAnswerBlock
  const html = withInspector(<BlockView block={newer as Block} />)
  assert.ok(html.includes('Legacy output') && !html.includes('Verified calculation'))
  assert.ok(!html.includes('data-inspect-result='))
})

test('thesis: each condition is labelled by how it was assessed', () => {
  const conditionId = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
  const html = withInspector(
    <AssessmentHistory
      history={{
        thesis: null,
        versions: [],
        metrics: [],
        assessments: [{
          assessment_id: 'a', thesis_version_id: 'v', run_id: 'r', snapshot_id: 's', input_hash: 'h', model_version: null, prompt_version: 'p', assessed_at: '2026-09-25T00:00:00.000Z',
          results: [
            { condition_id: conditionId(1), status: 'supported', reason: 'Meets the saved threshold.', claim_refs: [], fact_refs: [], method: 'metric', financial: { run_id: 'r', unit_id: 'condition', snapshot_id: 's', certificate_digest: 'd'.repeat(64), result_hash: 'e'.repeat(64) } },
            { condition_id: conditionId(2), status: 'challenged', reason: 'Cited evidence disagrees.', claim_refs: [], fact_refs: [], method: 'model' },
            { condition_id: conditionId(3), status: 'supported', reason: 'Stored fact meets it.', claim_refs: [], fact_refs: [], method: 'metric' },
          ],
        }],
      }}
    />,
  )
  assert.deepEqual(['Verified calculation', 'Source-linked narrative', 'Legacy output'].map((text) => count(html, text)), [1, 1, 1])
  assert.ok(html.includes('certificate dddddddddddd'))
})
