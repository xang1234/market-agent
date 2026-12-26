import { Pool, type PoolClient } from "pg";
import { destroyAfterFailedRollback, logPoolErrors, withPoolClient } from "../../shared/src/pool-client.ts";

import { loadVerifierFactsForRefs, loadVerifierRowsForRefs, lockCitableClaims } from "../../evidence/src/local-runtime-evidence.ts";
import { hydrateIssuerRecent8k } from "../../evidence/src/sec-8k-backfill.ts";
import { createS3Client, S3ObjectStore } from "../../evidence/src/s3-object-store.ts";
import { SecEdgarClient } from "../../evidence/src/sec-edgar.ts";
import { hashJsonValue, toolCallArgsDigest } from "../../observability/src/tool-call.ts";
import { serializeJsonValue, type JsonValue } from "../../observability/src/types.ts";
import type { SnapshotManifestDraft, SnapshotSubjectRef } from "../../snapshot/src/manifest-staging.ts";
import { STAGED_SNAPSHOT_MANIFEST } from "../../snapshot/src/manifest-staging.ts";
import { sealSnapshotInTransaction, snapshotTransactionClient } from "../../snapshot/src/snapshot-sealer.ts";
import type {
  ChatAnalystToolCall,
  ChatAssistantMessagePersistence,
  ChatAssistantMessagePersistenceInput,
  ChatPriorSubjectsLoader,
  ChatThreadTitleGenerator,
  ChatTurnRunContext,
  DroppedClaims,
} from "./coordinator.ts";
import { isUuid } from "./chat-ids.ts";
import { resolveResearchScope, type ResearchScope } from "./research-scope.ts";
import { frozenDataMode, hydrateYtdBars, turnNow } from "./ytd-hydration.ts";
import { lastAnswerAskedForCompanies, loadPriorScope, loadPriorSubjects as loadThreadPriorSubjects, loadRecentConversation } from "./thread-context.ts";
import { structuredRefsFromHandoff } from "./local-runtime-structured.ts";
import { cachedAnalystRunner, resolveAnalystReasoning } from "./cached-analyst.ts";
import { ChatSnapshotSealError, createChatMessagePersistence, saveChatMessageWorkSummary, type ChatSealResult } from "./messages.ts";
import type { ChatWorkSummarySave } from "./work-summary.ts";
import { createChatSubjectPreResolver, type ChatResolvedSubjectPreResolution } from "./subjects.ts";
import { tickerDiscoveryProviderFromEnv } from "../../resolver/src/dev-providers.ts";
import { createCompanyNameDirectory } from "../../resolver/src/company-names.ts";
import { COMPANY_TICKERS_URL } from "../../fundamentals/src/cik-fill.ts";
import { hydrateIssuerConsensus, pacedConsensusSidecar } from "../../fundamentals/src/consensus-capture.ts";
import { postSidecar } from "../../fundamentals/src/dev-provider-sidecar.ts";
import { devProvidersBaseUrlFromEnv } from "../../fundamentals/src/dev-providers.ts";
import { SEC_EDGAR_FILING_SOURCE_ID } from "../../fundamentals/src/provider-sources.ts";
import { hydrateSecIssuerLatestYears } from "../../fundamentals/src/sec-facts-repository.ts";
import { processSecFetcher, processSecSlots } from "../../fundamentals/src/sec-edgar-http.ts";
import { hydrateSecIssuerSegments } from "../../fundamentals/src/sec-segment-revenue.ts";
import { createPolygonHttpFetcher } from "../../market/src/adapters/polygon.ts";
import { syncListingSplits } from "../../market/src/split-repository.ts";
import { FROZEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { createTurnHydrator } from "./turn-hydration.ts";
import { BENCHMARK_SYMBOL } from "./market-structure-section.ts";
import { analystAgentRouter } from "./turn-deadline.ts";
import { createLlmThreadTitleModel, createThreadTitleGenerationJob } from "./thread-title.ts";

let localPool: Pool | null = null;

// Live mode only, as a turn's SEC reads: a name no issuer on file goes by is
// looked up in SEC's company list, downloaded once per process (#852).
const liveSecFetcher = frozenDataMode(process.env) ? null : processSecFetcher(process.env);
export const preResolveSubject = createChatSubjectPreResolver(
  pool,
  tickerDiscoveryProviderFromEnv(process.env),
  liveSecFetcher ? createCompanyNameDirectory(async () => (await liveSecFetcher(COMPANY_TICKERS_URL)).json) : undefined,
);

// Live mode only: SEC's archive (8-Ks, 10-K XBRL instances) on the same
// fair-access schedule as liveSecFetcher, so together they stay under SEC's rate.
const secUserAgent = process.env.SEC_EDGAR_USER_AGENT?.trim();
const liveSecArchive = liveSecFetcher && secUserAgent ? new SecEdgarClient({ userAgent: secUserAgent, rateLimiter: processSecSlots }) : null;
const NO_SEC = { status: "empty", reason: "no_sec_user_agent" } as const;

// Dev only (ENABLE_UNOFFICIAL_DEV_PROVIDERS): Finviz's consensus through the
// dev-providers sidecar, one request at a time across turns (#876). The
// sidecar waits out finvizfinance's own retries (75s) before it answers.
const devProvidersBaseUrl = devProvidersBaseUrlFromEnv(process.env);
const finvizConsensus = devProvidersBaseUrl === null ? null : pacedConsensusSidecar(
  (listing) => postSidecar({ baseUrl: devProvidersBaseUrl, path: "/fundamentals/finviz-consensus", body: listing, fetchImpl: fetch, timeoutMs: 90_000 }),
  { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
);

// The latest fiscal years and quarters a company's filings are fetched for
// when a turn names it with none on file; one companyfacts download stores
// them all, so more quarters cost no SEC request. Sixteen quarters: the floor
// math's own-low P/E reads TTM EPS at closes two years back (#940), each the
// prior fiscal year plus the year's quarters to date less the same quarters a
// year earlier, which reaches back nearly four years.
const TURN_SEC_READS: ReadonlyMap<string, number> = new Map([["revenue", 10]]);
const TURN_SEC_QUARTERS = 16;

// Live mode only, as hydrateYtdBars: the turn-hydration.ts gates.
const hydrateTurn = createTurnHydrator({
  db: { query: (text, values) => pool().query(text, values) },
  env: process.env,
  fetchFilings: async (issuerId) => {
    const fetcher = processSecFetcher(process.env);
    return fetcher
      ? hydrateSecIssuerLatestYears(pool(), { issuerId, reads: TURN_SEC_READS, quarters: TURN_SEC_QUARTERS, fetcher, sourceId: SEC_EDGAR_FILING_SOURCE_ID })
      : NO_SEC;
  },
  // 8-Ks keep no raw bytes here (`objectStore: null`): the chat profile runs no
  // blob store, and release extraction and the non-GAAP reconciliation read
  // fetch a filing from EDGAR again (#860).
  fetchEvents: async (issuerId) => (liveSecArchive ? hydrateIssuerRecent8k({ db: pool(), objectStore: null, secClient: liveSecArchive }, issuerId) : NO_SEC),
  fetchSegments: async (issuerId) => (liveSecArchive ? hydrateSecIssuerSegments(pool(), { issuerId, secClient: liveSecArchive }) : NO_SEC),
  fetchConsensus: async (issuerId) => (finvizConsensus
    ? hydrateIssuerConsensus(pool(), finvizConsensus, { issuerId, now: () => new Date(turnNow(process.env)) })
    : { status: "empty", reason: "no_dev_providers" }),
  // ponytail: an inherited window is fetched to its own cutoff and reread from
  // stored bars, so a provider correction since shows corrected returns;
  // reusing the earlier snapshot's sealed observations is the upgrade if that matters.
  fetchBars: (origin, listings, cutoff) => hydrateYtdBars({ origin, listings, now: cutoff }),
  // Polygon's splits, recorded as `npm run sync:splits` records them and with the
  // golden issuers skipped as there; the hydrator asks only with POLYGON_API_KEY
  // set. One shared paced fetcher prevents multi-company turns from bursting 429s.
  // The coverage row it stamps is stored even when Polygon lists no split.
  fetchSplits: async (listing) => {
    if (FROZEN_ISSUER_IDS.has(listing.issuer_id)) return { status: "empty", reason: "frozen_issuer" };
    const splits = await syncListingSplits(pool(), polygonSplitsFetcher(), listing);
    return { status: "stored", rows: [{ listing_id: listing.listing_id, splits }] };
  },
  // SPY only, for beta: resolved as a ticker named in chat is, so discovery stores its listing.
  resolveBenchmark: () => preResolveSubject({ text: BENCHMARK_SYMBOL }),
});

let cachedSplitsFetcher: { key: string; fetcher: ReturnType<typeof createPolygonHttpFetcher> } | null = null;
function polygonSplitsFetcher() {
  const apiKey = process.env.POLYGON_API_KEY ?? "";
  const baseUrl = process.env.POLYGON_API_BASE_URL ?? "";
  const key = `${apiKey}\0${baseUrl}`;
  if (cachedSplitsFetcher?.key !== key) {
    cachedSplitsFetcher = {
      key,
      fetcher: createPolygonHttpFetcher({ apiKey, baseUrl: baseUrl || undefined, minIntervalMs: 200 }),
    };
  }
  return cachedSplitsFetcher.fetcher;
}

const CONVERSATION_MESSAGES = 6;

export async function researchScope(context: ChatTurnRunContext): Promise<ResearchScope> {
  const covered = context.subjectPreResolutions ?? (context.subjectPreResolution ? [context.subjectPreResolution] : []);
  const question = context.userIntent ?? "";
  const carried = companiesOf(covered);
  const asOf = turnNow(process.env);
  const prior = await continuedScope(context.threadId, carried);
  // Peers turned off: the previous answer's auto-selected peers (saved with no
  // label) go with them, though the follow-up carried them forward.
  const autoPeers = new Set(prior?.peers ? prior.companies.flatMap((company) => company.label === undefined ? [company.issuer_id] : []) : []);
  // An auto-selected peer the follow-up no longer carries was dropped by name
  // ("drop AMD"): it is not selected again. With none left, peers are off.
  const carriedIds = new Set(carried.map((company) => company.issuer_id));
  const dropped = new Set([...autoPeers].filter((id) => !carriedIds.has(id)));
  const allDropped = autoPeers.size > 0 && dropped.size === autoPeers.size;
  const peersOff = autoPeers.size > 0 && (allDropped || !resolveResearchScope({ companies: carried, prior, asOf, served: true, proposal: null }).peers);
  const named = peersOff ? carried.filter((company) => !autoPeers.has(company.issuer_id)) : carried;
  const scope = resolveResearchScope({ companies: named, prior, asOf, served: true, peersOff: allDropped, proposal: null });
  const words = new Set(question.split(/[^A-Za-z0-9.]+/));
  const companies = scope.companies.filter((company) => !dropped.has(company.issuer_id)).map((company) =>
    autoPeers.has(company.issuer_id) && !(company.label !== undefined && words.has(company.label)) ? { issuer_id: company.issuer_id } : company
  );
  return { ...scope, companies };
}

async function continuedScope(threadId: string, companies: ResearchScope["companies"]): Promise<ResearchScope | null> {
  if (companies.length === 0) return null;
  const prior = await loadPriorScope(pool(), { threadId });
  const ids = new Set(companies.map((company) => company.issuer_id));
  return prior !== null && prior.companies.some((company) => ids.has(company.issuer_id)) ? prior : null;
}

// The previous answer's companies, for follow-ups ("compare it with AMD").
export const loadPriorSubjects: ChatPriorSubjectsLoader = async ({ threadId }) => {
  const [subjects, askedForCompanies] = await Promise.all([
    loadThreadPriorSubjects(pool(), { threadId }),
    lastAnswerAskedForCompanies(pool(), { threadId }),
  ]);
  return { subjects, askedForCompanies };
};

// The turn's canonical companies, primary first, as its scope records them.
function companiesOf(subjects: ReadonlyArray<ChatResolvedSubjectPreResolution>): ResearchScope["companies"] {
  const seen = new Set<string>();
  return subjects.flatMap((subject) => {
    const issuer = structuredRefsFromHandoff(subject.handoff).issuer;
    if (issuer === null || seen.has(issuer.id)) return [];
    seen.add(issuer.id);
    // The ticker, as answers name companies ("AMD"), else the display label.
    return [{ issuer_id: issuer.id, label: subject.handoff.display_labels?.ticker ?? subject.display_label }];
  });
}

export const resolveMention = (mention: string) => preResolveSubject({ text: mention });

// One prompt-cached conversation per turn over the Company Dossier (cached-analyst.ts); its router gives each step its own deadline.
// The evidence blob store, where the filings backfills keep each 10-K's and 10-Q's bytes, read-only here for
// the analyst's filing text tools. Configured by the S3_* variables the evidence CLIs read (.env.dev); without
// them chat reads no filing text and its tools say so. The chat dev profile parks MinIO, so there a read fails and says so.
const filingStore = process.env.S3_BUCKET && process.env.S3_REGION
  ? new S3ObjectStore({
    bucket: process.env.S3_BUCKET,
    client: createS3Client({
      region: process.env.S3_REGION,
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      ...(process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
        ? { credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } }
        : {}),
      // A parked or stalled store fails the read within a turn's budget.
      timeouts: { connectionMs: 2_000, requestMs: 10_000 },
    }),
  })
  : null;

export const analystAgent = cachedAnalystRunner({
  db: pool,
  resolveMention,
  researchScope,
  hydrate: hydrateTurn,
  router: () => analystAgentRouter(process.env),
  asOf: () => turnNow(process.env),
  frozenPrices: frozenDataMode(process.env),
  conversation: (threadId) => loadRecentConversation(pool(), { threadId, limit: CONVERSATION_MESSAGES, includeRefs: true }),
  logToolCalls: writeLocalToolCallLogs,
  reasoning: () => resolveAnalystReasoning(process.env),
  objectStore: filingStore,
});

export const persistAssistantMessage: ChatAssistantMessagePersistence = async (message) =>
  createChatMessagePersistence({
    pool: pool(),
    sealSnapshot: sealAssistantMessageSnapshot,
  })(message);

export const saveWorkSummary: ChatWorkSummarySave = (input) => saveChatMessageWorkSummary(pool(), input);

export const generateThreadTitle: ChatThreadTitleGenerator = async (job) =>
  createThreadTitleGenerationJob({
    db: pool(),
    model: createLlmThreadTitleModel(),
  })(job);

async function sealAssistantMessageSnapshot(input: ChatAssistantMessagePersistenceInput): Promise<ChatSealResult> {
  const snapshotId = snapshotIdFromBlocks(input.blocks);
  const asOf = maxBlockAsOf(input.blocks) ?? turnNow(process.env);
  const userId = input.userId ?? await threadUserId(input.threadId);
  return withPoolClient(pool(), async (client: PoolClient) => {
    try {
      await client.query("begin");
      const dropped = await droppedClaims(client, input.blocks, { user_id: userId, as_of: asOf });
      if (dropped && !input.without) throw new ChatSnapshotSealError([{ reason_code: "missing_claim_ref", details: dropped }]);
      const blocks = dropped ? input.without!(dropped) : input.blocks;
      // On this client alone: one waiting for another while it holds its locks
      // would stall the pool once every client did.
      const manifest = await manifestFromBlockRefs(client, {
        loggedHashes: loggedResultHashes(input.tool_calls ?? []),
        subjectRefs: subjectRefsFromBlocks(blocks, input.threadId),
        asOf,
        modelVersion: "chat-local-runtime",
        blocks,
      });
      const verifierRows = await loadVerifierRowsForRefs(client, {
        source_ids: manifest.source_ids,
        document_refs: manifest.document_refs,
        claim_refs: manifest.claim_refs,
        user_id: userId,
      });
      // As of the snapshot, like the readers that chose these facts (#159).
      const facts = await loadVerifierFactsForRefs(client, { fact_refs: manifest.fact_refs, cutoff: asOf });
      const seal = await sealSnapshotInTransaction(snapshotTransactionClient(client), {
        snapshot_id: snapshotId,
        thread_id: input.threadId,
        manifest,
        blocks: blocks as never,
        facts,
        sources: verifierRows.sources,
        documents: verifierRows.documents,
        claims: verifierRows.claims,
      });
      // A refused seal keeps its audit row.
      await client.query("commit");
      return dropped ? { ...seal, blocks } : seal;
    } catch (error) {
      await client.query("rollback").catch((rollbackError: unknown) => {
        (error as { rollback_error?: unknown }).rollback_error = rollbackError;
      });
      throw error;
    }
  }, destroyAfterFailedRollback);
}

// The claims the answer quotes that its seal leaves out (#557): each is
// locked and checked again in the seal's transaction, as a filed cause's are
// (filed-cause.ts). One whose rows another session is changing is passed
// over, not waited for, and left out as unchecked; the rest are still
// checked, so such a writer (an earnings release being extracted, a filing
// superseded) costs the answer only the claims it touches.
async function droppedClaims(
  client: PoolClient,
  blocks: ReadonlyArray<Record<string, unknown>>,
  input: { user_id: string | null; as_of: string },
): Promise<DroppedClaims | undefined> {
  const quoted = uuidRefsFromBlocks(blocks, "claim_refs");
  const { citable, unchecked } = await lockCitableClaims(client, { claim_ids: quoted, ...input, skip_locked: true });
  const dropped = {
    withdrawn: quoted.filter((claimId) => !citable.has(claimId) && !unchecked.has(claimId)),
    unchecked: quoted.filter((claimId) => unchecked.has(claimId)),
  };
  return dropped.withdrawn.length + dropped.unchecked.length === 0 ? undefined : dropped;
}

async function threadUserId(threadId: string): Promise<string | null> {
  const { rows } = await pool().query<{ user_id: string }>(
    `select user_id::text as user_id
       from chat_threads
      where thread_id = $1::uuid`,
    [threadId],
  );
  return rows[0]?.user_id ?? null;
}

async function manifestFromBlockRefs(db: PoolClient, input: {
  loggedHashes: ReadonlyMap<string, string>;
  subjectRefs: ReadonlyArray<SnapshotSubjectRef>;
  asOf: string;
  modelVersion: string;
  blocks: ReadonlyArray<Record<string, unknown>>;
}): Promise<SnapshotManifestDraft> {
  const toolCallIds = uuidRefsFromBlocks(input.blocks, "tool_call_ids");
  const toolCallResultHashes = await loadToolCallResultHashes(db, toolCallIds, input.loggedHashes);
  const seriesSpecs = input.blocks.flatMap((block) =>
    Array.isArray(block.provenance_series_specs) ? block.provenance_series_specs as JsonValue[] : []
  );
  return Object.freeze({
    [STAGED_SNAPSHOT_MANIFEST]: true as const,
    subject_refs: Object.freeze([...input.subjectRefs]),
    fact_refs: Object.freeze(uuidRefsFromBlocks(input.blocks, "provenance_fact_refs")),
    claim_refs: Object.freeze(uuidRefsFromBlocks(input.blocks, "claim_refs")),
    event_refs: Object.freeze(uuidRefsFromBlocks(input.blocks, "event_refs")),
    document_refs: Object.freeze(uuidRefsFromBlocks(input.blocks, "document_refs")),
    // Sealed price series cited by chart blocks (see perf-block.ts).
    series_specs: Object.freeze(seriesSpecs),
    source_ids: Object.freeze(uuidRefsFromBlocks(input.blocks, "source_refs")),
    tool_call_ids: Object.freeze(toolCallIds),
    tool_call_result_hashes: Object.freeze(toolCallResultHashes),
    as_of: input.asOf,
    // Describe the sealed series' data (adjusted percent returns) when there is
    // one; a snapshot with no price series keeps the raw defaults.
    ...seriesSemantics(seriesSpecs),
    coverage_start: null,
    allowed_transforms: Object.freeze({}),
    model_version: input.modelVersion,
    parent_snapshot: null,
  });
}

function seriesSemantics(specs: ReadonlyArray<JsonValue>): {
  basis: SnapshotManifestDraft["basis"];
  normalization: SnapshotManifestDraft["normalization"];
} {
  const bases = new Set(specs.map((spec) => (spec as { adjustment_basis?: unknown }).adjustment_basis));
  const normalizations = new Set(specs.map((spec) => (spec as { normalization?: unknown }).normalization));
  const [basis] = bases;
  const [normalization] = normalizations;
  // One chart, one basis: a mixed set would not describe any single series.
  if (bases.size !== 1 || normalizations.size !== 1) return { basis: "unadjusted", normalization: "raw" };
  return {
    basis: basis as SnapshotManifestDraft["basis"],
    normalization: normalization as SnapshotManifestDraft["normalization"],
  };
}

// What writeLocalToolCallLogs stored for the turn's calls: each ok call with a result, by its hash.
function loggedResultHashes(toolCalls: ReadonlyArray<ChatAnalystToolCall>): Map<string, string> {
  return new Map(toolCalls.flatMap((call) => (call.status === "ok" && call.result !== undefined ? [[call.tool_call_id, hashJsonValue(call.result)] as const] : [])));
}

// The cited calls' logged hashes: this turn's as it logged them, any other's as stored.
async function loadToolCallResultHashes(
  db: PoolClient,
  toolCallIds: ReadonlyArray<string>,
  logged: ReadonlyMap<string, string>,
): Promise<ReadonlyArray<{ tool_call_id: string; result_hash: string }>> {
  if (toolCallIds.length === 0) return Object.freeze([]);
  const unknown = toolCallIds.filter((id) => !logged.has(id));
  const { rows } = unknown.length === 0 ? { rows: [] } : await db.query<{ tool_call_id: string; result_hash: string }>(
    `select tool_call_id::text as tool_call_id,
            result_hash
       from tool_call_logs
      where tool_call_id = any($1::uuid[])
        and status = 'ok'
        and result_hash is not null`,
    [unknown],
  );
  const byId = new Map([...logged, ...rows.map((row) => [row.tool_call_id, row.result_hash] as const)]);
  return Object.freeze(
    toolCallIds.flatMap((tool_call_id) => {
      const result_hash = byId.get(tool_call_id);
      return result_hash === undefined ? [] : [Object.freeze({ tool_call_id, result_hash })];
    }),
  );
}

export async function writeLocalToolCallLogs(
  threadId: string,
  toolCalls: ReadonlyArray<ChatAnalystToolCall>,
): Promise<void> {
  // One row per call, its last report winning as one insert after another did.
  const logged = [...new Map(toolCalls.flatMap((call) => (call.status === "ok" && call.result !== undefined ? [[call.tool_call_id, call] as const] : []))).values()];
  if (logged.length === 0) return;
  await pool().query(
    `insert into tool_call_logs
       (tool_call_id, thread_id, tool_name, args, result_hash, duration_ms, status, error_code)
     select id, $1::uuid, name, args, hash, 0, 'ok', null
       from unnest($2::uuid[], $3::text[], $4::jsonb[], $5::text[]) as t(id, name, args, hash)
     on conflict (tool_call_id) do update
        set result_hash = excluded.result_hash,
            status = excluded.status,
            error_code = excluded.error_code`,
    [
      threadId,
      logged.map((call) => call.tool_call_id),
      logged.map((call) => call.tool_name),
      logged.map((call) => serializeJsonValue(toolCallArgsDigest((call.arguments ?? {}) as JsonValue))),
      logged.map((call) => hashJsonValue(call.result!)),
    ],
  );
}

function uuidRefsFromBlocks(
  blocks: ReadonlyArray<Record<string, unknown>>,
  key: string,
): string[] {
  const seen = new Set<string>();
  const refs: string[] = [];
  for (const block of blocks) {
    const values = block[key];
    if (!Array.isArray(values)) continue;
    for (const value of values) {
      if (typeof value !== "string" || !isUuid(value) || seen.has(value)) continue;
      seen.add(value);
      refs.push(value);
    }
  }
  return refs;
}

function snapshotIdFromBlocks(blocks: ReadonlyArray<Record<string, unknown>>): string {
  const snapshotId = blocks.find((block) => typeof block.snapshot_id === "string")?.snapshot_id;
  if (typeof snapshotId !== "string" || !isUuid(snapshotId)) {
    throw new Error("assistant blocks must carry a UUID snapshot_id before sealing");
  }
  return snapshotId;
}

function subjectRefsFromBlocks(
  blocks: ReadonlyArray<Record<string, unknown>>,
  fallbackId: string,
): ReadonlyArray<SnapshotSubjectRef> {
  const refs: SnapshotSubjectRef[] = [];
  for (const block of blocks) {
    const subjectRefs = block.subject_refs;
    if (!Array.isArray(subjectRefs)) continue;
    for (const subjectRef of subjectRefs) {
      if (isSnapshotSubjectRef(subjectRef)) refs.push(subjectRef);
    }
  }
  if (refs.length > 0) return refs;
  return [{ kind: "screen", id: fallbackId }];
}

function maxBlockAsOf(blocks: ReadonlyArray<Record<string, unknown>>): string | null {
  const values = blocks
    .map((block) => block.as_of)
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .sort();
  return values.at(-1) ?? null;
}

// The dev app's shared pool (services/app), in place of one of its own.
export function useLocalRuntimePool(shared: Pool): void {
  localPool = shared;
}

function pool(): Pool {
  if (localPool) return localPool;
  const databaseUrl = process.env.CHAT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for chat local runtime");
  }
  localPool = logPoolErrors(new Pool({ connectionString: databaseUrl }));
  return localPool;
}

export async function closeLocalRuntimePoolForTests(): Promise<void> {
  const poolToClose = localPool;
  localPool = null;
  await poolToClose?.end();
}

function isSnapshotSubjectRef(value: unknown): value is SnapshotSubjectRef {
  if (!isJsonObject(value)) return false;
  return isSnapshotSubjectKind(value.kind) && typeof value.id === "string" && isUuid(value.id);
}

function isSnapshotSubjectKind(value: unknown): value is SnapshotSubjectRef["kind"] {
  return value === "issuer" ||
    value === "instrument" ||
    value === "listing" ||
    value === "theme" ||
    value === "macro_topic" ||
    value === "portfolio" ||
    value === "screen";
}

function isJsonObject(value: unknown): value is Record<string, JsonValue> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
