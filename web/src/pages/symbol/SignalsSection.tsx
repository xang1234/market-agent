import { useMemo } from 'react'
import { webDevFlags } from '../../devFlags.ts'
import { useResource, type VisibleFetchState } from '../../fetch/resource.ts'
import { useSubjectDetailContext } from '../../shell/subjectDetailOutletContext.ts'
import { Card } from '../../symbol/Card.tsx'
import { FetchStateView, ISSUER_NOT_LINKED_MESSAGE } from '../../symbol/FetchStateView.tsx'
import {
  formatCompactCurrency,
  formatCompactDollars,
  formatCompactNumber,
  formatCurrency2,
} from '../../symbol/format.ts'
import {
  insiderHolders,
  insiderTransactionLabel,
  institutionalHolders,
  type InsiderTransaction,
  type InsiderTransactionType,
  type HoldersProvider,
  type InstitutionalHolder,
} from '../../symbol/holders.ts'
import { isFilingKind, recentIssuerNews, type IssuerNewsItem } from '../../symbol/issuerNews.ts'
import { issuerIdFromSubject } from '../../symbol/profile.ts'
import {
  EVIDENCE_SOURCE_KINDS,
  SIGNALS_FIXTURE_AS_OF,
  loadSignalsFixture,
  sourceKindLabel,
  stanceLabel,
  totalEvidenceCount,
  type ClaimCluster,
  type ClaimClustersBlock,
  type ClaimStance,
  type EvidenceSourceKind,
  type SentimentTrendBlock,
} from '../../symbol/signals.ts'
import {
  NEGATIVE_CLASS,
  NEUTRAL_CLASS,
  POSITIVE_CLASS,
  signedDirection,
  signedTextClass,
  type SignedDirection,
} from '../../symbol/signedColor.ts'
import { Sparkline } from '../../symbol/Sparkline.tsx'
import { CARD_CLASS, SECTION_STACK_CLASS } from '../../symbol/surfaceStyles.ts'
import { VerticalBars } from '../../symbol/VerticalBars.tsx'
import { formatRelativeTime } from '../../ui/relativeTime.ts'

const PLACEHOLDER_CLASS = 'text-sm text-muted'

// Sentiment scores in (-NEUTRAL_BAND, +NEUTRAL_BAND) read as effectively flat.
const NEUTRAL_BAND = 0.05
const MAX_LIVE_ITEMS = 6

const SCORE_TEXT_CLASS: Readonly<Record<SignedDirection, string>> = {
  positive: POSITIVE_CLASS,
  negative: NEGATIVE_CLASS,
  neutral: NEUTRAL_CLASS,
}

const SCORE_STROKE_CLASS: Readonly<Record<SignedDirection, string>> = {
  positive: 'stroke-positive',
  negative: 'stroke-negative',
  neutral: 'stroke-muted',
}

const SCORE_FILL_CLASS: Readonly<Record<SignedDirection, string>> = {
  positive: 'fill-positive/15',
  negative: 'fill-negative/15',
  neutral: 'fill-muted/10',
}

const STANCE_BADGE_CLASS: Readonly<Record<ClaimStance, string>> = {
  bullish: 'bg-positive-soft text-positive border-positive/40',
  bearish: 'bg-negative-soft text-negative border-negative/40',
  neutral: 'bg-surface-2 text-fg border-line',
}

const SOURCE_KIND_DOT_CLASS: Readonly<Record<EvidenceSourceKind, string>> = {
  community: 'bg-violet-500',
  news: 'bg-accent',
  filing: 'bg-warning',
}

const INSIDER_DIRECTION_CLASS: Readonly<Record<InsiderTransactionType, string>> = {
  buy: POSITIVE_CLASS,
  sell: NEGATIVE_CLASS,
  option_exercise: NEUTRAL_CLASS,
  gift: NEUTRAL_CLASS,
  other: NEUTRAL_CLASS,
}

export function SignalsSection({ demoMode = webDevFlags.demo }: { demoMode?: boolean }) {
  const { subject } = useSubjectDetailContext()
  const issuerId = issuerIdFromSubject(subject)

  if (demoMode) {
    return <FixtureSignalsView issuerId={issuerId} />
  }
  return <LiveSignalsView issuerId={issuerId} />
}

function LiveSignalsView({ issuerId }: { issuerId: string | null }) {
  const news = useResource(recentIssuerNews, issuerId)
  const insider = useResource(insiderHolders, issuerId)
  const institutional = useResource(institutionalHolders, issuerId)

  return (
    <div data-testid="section-signals" className={SECTION_STACK_CLASS}>
      <Card
        testId="signals-recent-documents"
        headingId="signals-recent-documents-heading"
        heading="Recent filings & news"
      >
        <FetchStateView
          state={news}
          noun="recent filings and news"
          skeletonClassName="h-32"
        >
          {(items) => <LiveDocumentsBody items={items} />}
        </FetchStateView>
      </Card>
      <Card
        testId="signals-insider-activity"
        headingId="signals-insider-activity-heading"
        heading={`Recent insider activity${sourceSuffix(insider, 'Form 4')}`}
      >
        <FetchStateView
          state={insider}
          noun="insider transactions"
          skeletonClassName="h-32"
        >
          {(envelope) => (
            <LiveInsiderBody
              transactions={envelope.holders}
              currency={envelope.currency}
            />
          )}
        </FetchStateView>
      </Card>
      <Card
        testId="signals-institutional-positioning"
        headingId="signals-institutional-positioning-heading"
        heading={`Institutional positioning${sourceSuffix(institutional, '13F')}`}
      >
        <FetchStateView
          state={institutional}
          noun="institutional holders"
          skeletonClassName="h-32"
        >
          {(envelope) => (
            <LiveInstitutionalBody
              holders={envelope.holders}
              currency={envelope.currency}
            />
          )}
        </FetchStateView>
      </Card>
    </div>
  )
}

const PROVIDER_LABEL: Readonly<Record<Exclude<HoldersProvider, 'sec'>, string>> = {
  yfinance: 'yfinance',
  fixture: 'dev fixture',
}

// The card names the source its envelope came from: the SEC form, or the provider that stood in.
function sourceSuffix(state: VisibleFetchState<{ provider: HoldersProvider }>, secForm: string): string {
  if (state.status !== 'ready') return ''
  const { provider } = state.data
  return ` (${provider === 'sec' ? secForm : PROVIDER_LABEL[provider]})`
}

function LiveDocumentsBody({ items }: { items: ReadonlyArray<IssuerNewsItem> }) {
  if (items.length === 0) {
    return (
      <p className={PLACEHOLDER_CLASS} data-testid="signals-documents-empty">
        No recent filings, transcripts, or news signals on file for this issuer.
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-2" data-testid="signals-documents-list">
      {items.slice(0, MAX_LIVE_ITEMS).map((item) => {
        const filing = isFilingKind(item.kind)
        return (
          <li
            key={item.document_id}
            data-testid={`signal-doc-${item.document_id}`}
            className={`flex flex-col gap-1 ${CARD_CLASS} p-3`}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-fg">{item.title ?? 'Untitled document'}</p>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                  filing ? 'bg-warning-soft text-warning' : 'bg-accent-soft text-accent-ink'
                }`}
              >
                {item.kind.replaceAll('_', ' ')}
              </span>
            </div>
            <div className={`flex items-center gap-2 text-xs num ${NEUTRAL_CLASS}`}>
              <span>{item.provider}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeTime(item.published_at)}</span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function LiveInsiderBody({
  transactions,
  currency,
}: {
  transactions: ReadonlyArray<InsiderTransaction>
  currency: string
}) {
  if (transactions.length === 0) {
    return (
      <p className={PLACEHOLDER_CLASS} data-testid="signals-insider-empty">
        No recent Form 4 insider transactions on file for this issuer.
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-2" data-testid="signals-insider-list">
      {transactions.slice(0, MAX_LIVE_ITEMS).map((tx, i) => (
        <li
          key={`${tx.insider_name}-${tx.transaction_date}-${i}`}
          className={`flex flex-wrap items-center justify-between gap-2 ${CARD_CLASS} p-3 text-sm`}
        >
          <div className="min-w-0">
            <div className="truncate font-medium text-fg">{tx.insider_name}</div>
            <div className={`text-xs ${NEUTRAL_CLASS}`}>{tx.insider_role}</div>
          </div>
          <div className="flex items-center gap-3 text-xs num">
            <span className={`font-medium ${INSIDER_DIRECTION_CLASS[tx.transaction_type]}`}>
              {insiderTransactionLabel(tx.transaction_type)}
            </span>
            <span className="text-fg">{formatCompactDollars(tx.shares)} sh</span>
            <span className={NEUTRAL_CLASS}>
              {tx.value !== null
                ? formatCompactCurrency(tx.value, currency)
                : tx.price !== null
                  ? formatCurrency2(tx.price, currency)
                  : '—'}
            </span>
            <span className={NEUTRAL_CLASS}>{tx.transaction_date}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}

function LiveInstitutionalBody({
  holders,
  currency,
}: {
  holders: ReadonlyArray<InstitutionalHolder>
  currency: string
}) {
  if (holders.length === 0) {
    return (
      <p className={PLACEHOLDER_CLASS} data-testid="signals-institutional-empty">
        No recent institutional holder signals on file for this issuer.
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-2" data-testid="signals-institutional-list">
      {holders.slice(0, MAX_LIVE_ITEMS).map((holder) => (
        <li
          key={`${holder.holder_name}-${holder.filing_date}`}
          className={`flex flex-wrap items-center justify-between gap-2 ${CARD_CLASS} p-3 text-sm`}
        >
          <div className="min-w-0">
            <div className="truncate font-medium text-fg">{holder.holder_name}</div>
            <div className={`text-xs num ${NEUTRAL_CLASS}`}>Filed {holder.filing_date}</div>
          </div>
          <div className="flex items-center gap-3 text-xs num">
            <span className="text-fg">{formatCompactCurrency(holder.market_value, currency)}</span>
            <span className={signedTextClass(holder.shares_change)}>
              {holder.shares_change > 0 ? '+' : holder.shares_change < 0 ? '-' : ''}
              {formatCompactDollars(Math.abs(holder.shares_change))} sh
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

function FixtureSignalsView({ issuerId }: { issuerId: string | null }) {
  const envelope = useMemo(
    () => (issuerId === null ? null : loadSignalsFixture(issuerId)),
    [issuerId],
  )

  return (
    <div data-testid="section-signals" className={SECTION_STACK_CLASS}>
      <Card
        testId="signals-sentiment-trend"
        headingId="signals-sentiment-trend-heading"
        heading={`Sentiment trend · ${envelope?.sentiment_trend.window_days ?? 30}d`}
      >
        {envelope ? (
          <SentimentTrendBody block={envelope.sentiment_trend} />
        ) : (
          <p className={PLACEHOLDER_CLASS}>{ISSUER_NOT_LINKED_MESSAGE}</p>
        )}
      </Card>
      <Card
        testId="signals-claim-clusters"
        headingId="signals-claim-clusters-heading"
        heading="Recent claim clusters"
      >
        {envelope ? (
          <ClaimClustersBody block={envelope.claim_clusters} />
        ) : (
          <p className={PLACEHOLDER_CLASS}>{ISSUER_NOT_LINKED_MESSAGE}</p>
        )}
      </Card>
      <p className={`${PLACEHOLDER_CLASS} px-1`} data-testid="signals-provenance-note">
        Static dev signals fixture as of {SIGNALS_FIXTURE_AS_OF}; these sentiment and claim blocks
        are not live market data.
      </p>
    </div>
  )
}

function SentimentTrendBody({ block }: { block: SentimentTrendBlock }) {
  if (block.points.length < 2) {
    return <p className={PLACEHOLDER_CLASS}>Not enough sentiment observations to draw a trend.</p>
  }
  const latest = block.points[block.points.length - 1]
  const earliest = block.points[0]
  const totalMentions = block.points.reduce((sum, p) => sum + p.mention_count, 0)
  const direction = signedDirection(latest.sentiment_score, NEUTRAL_BAND)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex flex-col">
          <span className={`text-xs uppercase tracking-wide ${NEUTRAL_CLASS}`}>
            Latest score
          </span>
          <span className={`text-2xl font-semibold num ${SCORE_TEXT_CLASS[direction]}`}>
            {formatScore(latest.sentiment_score)}
          </span>
        </div>
        <div className="flex flex-col text-right">
          <span className={`text-xs uppercase tracking-wide ${NEUTRAL_CLASS}`}>
            Mentions ({block.window_days}d)
          </span>
          <span className="text-lg font-semibold num text-fg">
            {formatCompactNumber(totalMentions)}
          </span>
        </div>
      </div>
      <Sparkline
        values={block.points.map((p) => p.sentiment_score)}
        ariaLabel={`${block.window_days}-day sentiment trend ending at ${formatScore(latest.sentiment_score)}`}
        trendStrokeClass={SCORE_STROKE_CLASS[direction]}
        areaFillClass={SCORE_FILL_CLASS[direction]}
        domain={[-1, 1]}
        baseline={0}
      />
      <div className={`flex items-center justify-between text-xs num ${NEUTRAL_CLASS}`}>
        <span>{earliest.date}</span>
        <span>{block.points.length} days</span>
        <span>{latest.date}</span>
      </div>
      <MentionVolumeBars points={block.points} />
    </div>
  )
}

// Per-day mention volume as compact vertical bars under the sentiment line —
// the "how loud" beside the "how positive". Heights are normalized to the
// busiest day in the window.
function MentionVolumeBars({ points }: { points: SentimentTrendBlock['points'] }) {
  const bars = points.map((point) => ({
    key: point.date,
    value: point.mention_count,
    className: 'bg-accent/70',
    title: `${point.date}: ${point.mention_count}`,
  }))
  return (
    <div className="flex flex-col gap-1" data-testid="mention-volume-bars">
      <span className={`text-[10px] uppercase tracking-wide ${NEUTRAL_CLASS}`}>Mention volume</span>
      <VerticalBars bars={bars} heightClass="h-8" minBarPct={4} />
    </div>
  )
}

function ClaimClustersBody({ block }: { block: ClaimClustersBlock }) {
  if (block.clusters.length === 0) {
    return <p className={PLACEHOLDER_CLASS}>No active claim clusters in the current window.</p>
  }
  return (
    <ul className="flex flex-col gap-3">
      {block.clusters.map((cluster) => (
        <ClaimClusterRow key={cluster.cluster_id} cluster={cluster} />
      ))}
    </ul>
  )
}

function ClaimClusterRow({ cluster }: { cluster: ClaimCluster }) {
  const evidenceTotal = totalEvidenceCount(cluster.evidence_mix)
  return (
    <li
      data-testid={`claim-cluster-${cluster.cluster_id}`}
      className={`flex flex-col gap-2 ${CARD_CLASS} p-3`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-fg">
          {cluster.representative_claim}
        </p>
        <StanceBadge stance={cluster.stance} />
      </div>
      <div
        className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs num ${NEUTRAL_CLASS}`}
      >
        <span>{cluster.mention_count.toLocaleString()} mentions</span>
        <span aria-hidden="true">·</span>
        <span>{evidenceTotal} evidence</span>
        <span aria-hidden="true">·</span>
        <span>
          {cluster.first_observed} → {cluster.last_observed}
        </span>
      </div>
      <EvidenceMixLegend mix={cluster.evidence_mix} />
    </li>
  )
}

function StanceBadge({ stance }: { stance: ClaimStance }) {
  return (
    <span
      data-testid={`stance-badge-${stance}`}
      className={`shrink-0 rounded border px-2 py-0.5 text-xs font-medium ${STANCE_BADGE_CLASS[stance]}`}
    >
      {stanceLabel(stance)}
    </span>
  )
}

function EvidenceMixLegend({ mix }: { mix: ClaimCluster['evidence_mix'] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {EVIDENCE_SOURCE_KINDS.map((kind) => (
        <li
          key={kind}
          className={`flex items-center gap-1.5 ${mix[kind] === 0 ? 'opacity-50' : ''}`}
        >
          <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-sm ${SOURCE_KIND_DOT_CLASS[kind]}`} />
          <span className={NEUTRAL_CLASS}>{sourceKindLabel(kind)}</span>
          <span className="num text-fg">{mix[kind]}</span>
        </li>
      ))}
    </ul>
  )
}

function formatScore(score: number): string {
  const sign = score > 0 ? '+' : ''
  return `${sign}${score.toFixed(2)}`
}
