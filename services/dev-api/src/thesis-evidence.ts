import { randomUUID } from 'node:crypto';
import type { QueryExecutor } from '../../agents/src/agent-repo.ts';
import type { ThesisEvidence, ThesisRef } from '../../agents/src/thesis-evaluator.ts';
import type { JsonObject } from '../../observability/src/types.ts';
import type { ThesisVersion, ConditionAssessment } from '../../agents/src/thesis-types.ts';
import { createRuntimeAuthority, type FinancialAnswerContent } from '../../financial-core/src/index.ts';
import { buildDeterministicPlan } from '../../financial-engine/src/planner.ts';
import { publishRequest } from '../../financial-engine/src/request.ts';
import type { SavedRuleDeps } from '../../financial-engine/src/saved-rule.ts';
import { issuerLabels, loadLatestFilingClaims, loadLocalRuntimeEvidence, type FilingClaimRead, type FilingItemRead, type LocalRuntimeClaimEvidence, type TenKFiling } from '../../evidence/src/local-runtime-evidence.ts';
import { buildClaimBackedSealInput, buildFactBackedSealInput, toSealFactRow, type ClaimSealDocument } from '../../snapshot/src/seal-input.ts';
import { sealSnapshotInTransaction, snapshotTransactionClient } from '../../snapshot/src/snapshot-sealer.ts';
import { mergeSealInputs } from '../../snapshot/src/seal-input-merge.ts';
import { writeToolCallLog } from '../../observability/src/tool-call.ts';
type PacketFact = {
  fact_id: string;
  metric_key: string;
  value_num: string;
  scale: string;
  unit: string;
  period_kind: string;
  period_end: string | null;
  as_of: string;
  source_id: string;
  confidence: number;
  trust_tier: string;
  fiscal_year: number | null;
  fiscal_period: string | null;
  period_start: string | null;
};
export type ThesisPacket = {
  claims: LocalRuntimeClaimEvidence[];
  documents: ClaimSealDocument[];
  facts: PacketFact[];
  /** What the narrative conditions are assessed over: the analyst agent's packet of certified figures and claims. */
  evidence: ThesisEvidence;
};
const NO_EVIDENCE: ThesisEvidence = { packet: {}, refs: {} };
const NO_FIGURES = 'No certified figures were computed for this run.';
const TEN_K_PREDICATES = ['business.description', 'business.products', 'business.customers', 'business.competition', 'risk.factor'];

export async function loadThesisPacket(db: QueryExecutor, input: {
  thesis: ThesisVersion;
  userId: string;
  asOf: string;
  runId: string;
  financial: SavedRuleDeps;
}): Promise<ThesisPacket> {
  const subject = input.thesis.subject_ref;
  const narrative = input.thesis.conditions.some(condition => !condition.metric);
  const filings = narrative ? await loadLatestFilingClaims(db, { issuer_ids: [subject.id], role: 'subject', predicates: TEN_K_PREDICATES, as_of: input.asOf, user_id: input.userId }) : null;
  const evidence = await loadLocalRuntimeEvidence(db, {
    subject_refs: [subject], user_id: input.userId,
    source_categories: ['filings', 'transcripts', 'news', 'issuer_ir'],
    limit: 100, as_of: input.asOf,
    first_claim_ids: filings?.claims.map(claim => claim.claim_id) ?? [],
  });
  const claims = [...evidence.claims];
  const documents = [...evidence.verifier_documents];
  const analyst = filings ? await analystEvidence(db, input, claims, filings) : NO_EVIDENCE;
  const metrics = [...new Map(input.thesis.conditions.flatMap(condition => condition.metric
      ? [[JSON.stringify([condition.metric.metric_key, condition.metric.unit, condition.metric.period_kind]), condition.metric] as const]
      : [])).values()];
  if (!metrics.length)
    return { claims, documents, facts: [], evidence: analyst };
  // Bound each requested metric separately. Another unit or a dense history for
  // one condition must not displace the current evidence for another condition.
  const { rows } = await db.query<PacketFact>(`select packet.*
  from jsonb_to_recordset($2::jsonb) requested(metric_key text,unit text,period_kind text)
  cross join lateral (
   select f.fact_id::text,m.metric_key,f.value_num::text as value_num,f.scale::text as scale,f.unit,f.period_kind,
    f.period_end::text,f.period_start::text,f.fiscal_year,f.fiscal_period,f.as_of::text,f.source_id::text,f.confidence::float8,s.trust_tier
   from facts f join metrics m on m.metric_id=f.metric_id join sources s on s.source_id=f.source_id
   where f.subject_kind='issuer' and f.subject_id=$1::uuid and m.metric_key=requested.metric_key
    and f.unit=requested.unit and f.period_kind=requested.period_kind
    and f.invalidated_at is null and f.superseded_by is null and f.method<>'restated' and f.value_num is not null
    and f.value_num not in ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)
    and f.verification_status='authoritative' and f.entitlement_channels ? 'app'
    and (f.period_kind='point' or (f.period_end is not null and f.period_end <= $3::timestamptz::date))
    and (f.period_kind not in ('fiscal_q','fiscal_y') or f.fiscal_year is not null)
    and (f.period_kind <> 'fiscal_q' or f.fiscal_period is not null)
    and (f.period_kind <> 'ttm' or f.period_start is not null)
    and f.as_of <= $3::timestamptz and f.observed_at <= $3::timestamptz
    and (f.reported_at is null or f.reported_at <= $3::timestamptz)
    and (s.user_id is null or s.user_id=$4::uuid)
   order by case when f.period_kind='point' then f.as_of else f.period_end::timestamptz end desc,
    f.as_of desc,f.fact_id limit 50
  ) packet
  order by packet.metric_key,packet.unit,packet.period_kind,packet.period_end desc,packet.as_of desc,packet.fact_id`, [input.thesis.subject_ref.id, JSON.stringify(metrics), input.asOf, input.userId]);
  return { claims, documents, facts: rows, evidence: analyst };
}

type Figure = { result_id: string; metric: string; period: string; value: string };

async function analystEvidence(
  db: QueryExecutor,
  input: { thesis: ThesisVersion; userId: string; asOf: string; runId: string; financial: SavedRuleDeps },
  claims: ReadonlyArray<LocalRuntimeClaimEvidence>,
  filings: FilingClaimRead,
): Promise<ThesisEvidence> {
  const issuer = input.thesis.subject_ref.id.toLowerCase();
  const label = (await issuerLabels(db, [issuer], input.asOf))[0]?.label;
  if (label === undefined)
    throw new Error(`The thesis company ${issuer} is not on file.`);
  const figures = await certifiedFigures(input, issuer, label);
  const factsOf = await figureFacts(db, figures.map(figure => figure.result_id));
  const cited = figures.filter(figure => factsOf.has(figure.result_id)).map((figure, index) => ({ ...figure, id: `F${index + 1}` }));
  const numbered = claims.map((claim, index) => ({ claim, id: `C${index + 1}` }));
  const gaps = [...(cited.length ? [] : [NO_FIGURES]), ...filingGaps(filings, issuer, label)];
  const packet = {
    route: cited.length ? 'financial_engine' : 'analyst_agent',
    figures: cited.map(({ id, metric, period, value }) => ({ company: label, id, metric, period, value })),
    coverage: [{ company: label, status: cited.length ? 'shown' : 'not_shown' }],
    ...(gaps.length ? { gaps } : {}),
    ...(numbered.length ? {
      claims: numbered.map(({ claim, id }) => ({
        id, text: claim.text_canonical, predicate: claim.predicate, stance: STANCE[claim.polarity] ?? 'unclassified',
        ...(claim.effective_time ? { effective_time: claim.effective_time } : {}),
        ...(claim.published_at ? { published_at: claim.published_at } : {}),
      })),
    } : {}),
    ...(filings.truncated ? { claims_truncated: true } : {}),
  };
  const refs: Record<string, ThesisRef> = Object.fromEntries([
    ...cited.map(figure => [figure.id, {
      claim_refs: [],
      fact_refs: factsOf.get(figure.result_id)!,
      figure_refs: [{ result_id: figure.result_id, measure: figure.metric.trim(), period: figure.period.trim() || null, value: figure.value.trim() }],
    }] as const),
    ...numbered.map(({ claim, id }) => [id, { claim_refs: [claim.claim_id], fact_refs: [], figure_refs: [] }] as const),
  ]);
  return { packet: packet as JsonObject, refs };
}

const STANCE: Readonly<Record<string, string>> = { positive: 'supporting', negative: 'challenging', neutral: 'neutral' };

const MARGINS = [['gross_margin', 'gross_profit'], ['operating_margin', 'operating_income'], ['net_margin', 'net_income']] as const;
const LATEST_FY = { kind: 'latest', period_type: 'annual', offset: 0 } as const;
const reported = (metric: string) => ({ node_id: `${metric}_latest_fy`, operation: 'reported_metric', subject_slot: 'a', metric_key: metric, period: LATEST_FY });
const INCOME_STATEMENT = [
  ...['revenue', ...MARGINS.map(([, numerator]) => numerator)].map(reported),
  ...MARGINS.map(([metric, numerator]) => ({ node_id: `${metric}_latest_fy`, operation: metric, numerator: `${numerator}_latest_fy`, revenue: 'revenue_latest_fy' })),
];

async function certifiedFigures(
  input: { thesis: ThesisVersion; userId: string; asOf: string; runId: string; financial: SavedRuleDeps },
  issuer: string,
  label: string,
): Promise<Figure[]> {
  const authority = createRuntimeAuthority({
    owner_user_id: input.userId,
    egress_channel: 'thesis',
    parent: { kind: 'thesis_version', id: input.thesis.thesis_version_id, version: `v${input.thesis.version}` },
    allowed_source_classes: ['sec_filing'],
    feature: { surface: 'thesis', capability: 'thesis-evidence', mode: 'enforce' },
    approval_state: 'not_required',
    lease: null,
  });
  const outcome = await publishRequest(input.financial.pool, {
    authority,
    request_key: `thesis:${input.runId}:figures`,
    plan: async () => buildDeterministicPlan({
      plan_id: randomUUID(),
      origin: { kind: 'chat_request', ref: `chat:${input.runId}:thesis` },
      knowledge_cutoff: new Date(input.asOf).toISOString(),
      cutoff_timezone: 'UTC',
      reporting_basis: 'as_restated',
      freshness_max_age_days: null,
      authority,
      parent_limits: {},
      max_model_calls: 0,
      requested_subjects: [{ mention: label, resolution: { status: 'resolved', subject_ref: { kind: 'issuer', id: issuer }, label } }],
      publication_unit_kind: 'chat_section',
    }, {
      subjects: [{ slot_id: 'a', mention: label }],
      operations: INCOME_STATEMENT,
      outputs: INCOME_STATEMENT.map(node => ({ output_id: `out_${node.node_id}`, node_id: node.node_id })),
      thresholds: [],
    }),
    evidence: input.financial.evidence,
    persistParent: async () => {},
  });
  const [unit] = outcome.status === 'driven' ? outcome.report?.finalized ?? [] : [];
  if (unit?.result.status !== 'published') {
    const status = outcome.status !== 'driven' ? `${outcome.status}${'reason' in outcome ? `: ${outcome.reason}` : ''}`
      : outcome.report === null || unit?.result.status === 'existing' || (!unit && outcome.report.existing > 0) ? 'existing'
      : unit?.result.status ?? outcome.report.execution;
    throw new Error(`Certified figures were not computed (${status}).`);
  }
  return engineFigures(unit.result.publication.block.financial);
}

function engineFigures(content: FinancialAnswerContent): Figure[] {
  return content.results.flatMap(({ result_id, measure_label_id, period_label_id, presented }) => presented.kind === 'value'
    ? [{ result_id, metric: content.labels[measure_label_id]!.text, period: content.labels[period_label_id]!.text, value: presented.text }]
    : []);
}

function filingGaps(filings: FilingClaimRead, issuer: string, label: string): string[] {
  const named = (id: string, fallback: string) => (id.toLowerCase() === issuer ? label : fallback);
  return [
    ...filings.reads.filter(read => read.state !== 'read' || read.newer_unread !== null).map(read => `${readText({ ...read, filer_label: named(read.filer_issuer_id, read.filer_label) })}.`),
    ...filings.no_filing.map(company => `${named(company.issuer_id, company.label)} has no 10-K on file, so no business or risk factor claims from one.`),
  ];
}

const TEN_K_ITEM_NAMES: Readonly<Record<FilingItemRead['item'], string>> = { '1': 'Item 1 (business)', '1A': 'Item 1A (risk factors)' };
const UNREAD_TEXT: Readonly<Record<Exclude<FilingItemRead['state'], 'read' | 'cut'>, string>> = {
  unread: 'was not read',
  not_found: 'was not found in the filing',
  not_sectioned: 'has not been read yet',
  not_yet_extracted: 'was not read by the cutoff',
};

function filingLabel(filing: Pick<TenKFiling, 'title' | 'accession' | 'published_at' | 'link'>): string {
  return [filing.title ?? 'filing', filing.accession && `accession ${filing.accession}`, filing.published_at && `filed ${filing.published_at.slice(0, 10)}`, filing.link]
    .filter(Boolean).join(', ');
}

function readText(read: FilingItemRead): string {
  const item = TEN_K_ITEM_NAMES[read.item];
  const chosen = read.state === 'read' ? ''
    : read.state === 'cut' ? `${item} was read in part, ${read.cut!.prompts} of ${read.cut!.of} prompts, so claims from the rest of it are missing`
    : `${item} ${UNREAD_TEXT[read.state]}, so no claims from it are on file`;
  if (read.newer_unread === null) return `${read.filer_label}'s ${filingLabel(read.filing)}: ${chosen}`;
  const from = `${read.filer_label}'s ${item} claims come from its ${filingLabel(read.filing)}${chosen && `, where ${chosen}`}`;
  return `${from}. In its newer ${filingLabel(read.newer_unread)}, ${item} ${UNREAD_TEXT[read.newer_unread.state]}`;
}

// ponytail: one dependency level, which every income statement figure has (a margin reads two reported lines).
// A figure with a computed input is left out rather than cited on part of its facts; a walk would keep it.
async function figureFacts(db: QueryExecutor, resultIds: ReadonlyArray<string>): Promise<Map<string, string[]>> {
  if (!resultIds.length) return new Map();
  const { rows } = await db.query<{ result_id: string; fact_ids: string[] }>(
    `select r.result_id::text as result_id, array_agg(distinct i.fact_id::text order by i.fact_id::text) as fact_ids
       from financial_results r
       join financial_run_inputs i on i.run_id = r.run_id and i.binding_status = 'bound' and i.fact_id is not null
        and (i.input_slot = r.node_id or r.dependencies ? i.input_slot)
      where r.result_id = any($1::uuid[])
        and not exists (
          select 1 from jsonb_array_elements_text(r.dependencies) dependency(slot)
           where not exists (select 1 from financial_run_inputs bound
                              where bound.run_id = r.run_id and bound.input_slot = dependency.slot
                                and bound.binding_status = 'bound' and bound.fact_id is not null))
      group by r.result_id`,
    [resultIds],
  );
  return new Map(rows.map(row => [row.result_id, row.fact_ids]));
}

/**
 * Loads facts a verified condition cited that the packet's own bounded query
 * did not include: current (not superseded or invalidated) and visible to the
 * user, since only those can be sealed into the thesis evidence snapshot.
 */
export async function loadThesisFactsById(db: QueryExecutor, input: { factIds: ReadonlyArray<string>; userId: string }): Promise<ThesisPacket['facts']> {
  if (!input.factIds.length) return [];
  const { rows } = await db.query<ThesisPacket['facts'][number]>(`select f.fact_id::text,m.metric_key,f.value_num::text as value_num,f.scale::text as scale,f.unit,f.period_kind,
    f.period_end::text,f.period_start::text,f.fiscal_year,f.fiscal_period,f.as_of::text,f.source_id::text,f.confidence::float8,s.trust_tier
   from facts f join metrics m on m.metric_id=f.metric_id join sources s on s.source_id=f.source_id
   where f.fact_id=any($1::uuid[]) and (s.user_id is null or s.user_id=$2::uuid)
     and f.superseded_by is null and f.invalidated_at is null
   order by f.fact_id`, [input.factIds, input.userId]);
  return rows;
}
export async function sealThesisPacket(db: QueryExecutor, input: {
  thesis: ThesisVersion;
  packet: ThesisPacket;
  results: ConditionAssessment[];
  asOf: string;
  modelVersion: string | null;
  inputHash: string;
}) {
  const snapshotId = randomUUID();
  const log = await writeToolCallLog(db, {
    agent_id: input.thesis.agent_id, tool_name: 'thesis_assessment', status: 'ok',
    args: { version_id: input.thesis.thesis_version_id, input_hash: input.inputHash },
    result: { results: input.results, model_version: input.modelVersion },
  });
  const claims = input.packet.claims;
  const documents = input.packet.documents;
  const sources = [...new Set([...claims.map(c => c.source_id), ...documents.map(d => d.source_id)])];
  const base = buildClaimBackedSealInput({
    block: { id: randomUUID(), kind: 'rich_text', snapshot_id: snapshotId, as_of: input.asOf,
      data_ref: { kind: 'rich_text', id: input.thesis.thesis_version_id }, source_refs: sources,
      segments: [{ type: 'text', text: 'Evidence considered for the saved thesis conditions.' }] },
    claims: claims.map(c => ({ claim_id: c.claim_id, source_id: c.source_id })),
    documents,
    subjectRefs: [input.thesis.subject_ref], toolCalls: [{ tool_call_id: log.tool_call_id, result_hash: log.result_hash! }],
    modelVersion: input.modelVersion,
  });
  const facts = input.packet.facts;
  const factSeals = facts.length ? [buildFactBackedSealInput({
      block: { id: randomUUID(), snapshot_id: snapshotId, as_of: input.asOf,
        data_ref: { kind: 'metric_row', id: input.thesis.thesis_version_id },
        ...{ kind: 'metric_row', source_refs: [...new Set(facts.map(f => f.source_id))], items: facts.map(f => ({ value_ref: f.fact_id })) } },
      factRefs: facts.map(f => f.fact_id), subjectRefs: [input.thesis.subject_ref], facts: facts.map(toSealFactRow),
    })] : [];
  const seal = await sealSnapshotInTransaction(snapshotTransactionClient(db), mergeSealInputs(base, factSeals));
  if (!seal.ok)
    throw new Error(`Thesis evidence snapshot failed verification: ${JSON.stringify(seal.verification.failures)}`);
  return { snapshot_id: snapshotId, source_ids: [...new Set([...sources, ...facts.map(f => f.source_id)])], as_of: input.asOf };
}
