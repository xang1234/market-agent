import { assertRawBlobId, type ObjectStore } from "./object-store.ts";
import type { QueryExecutor } from "./types.ts";
import { assertUuidV4 } from "./validators.ts";
import { deleteSnapshotIfUnreachable } from "./snapshot-reachability.ts";
import { deleteUnreferencedCampaignExactQuoteClaims } from "./campaign-quote-lifecycle.ts";
import { errorMessage } from "../../shared/src/http.ts";
import { withPoolClient } from "../../shared/src/pool-client.ts";

type DiscoveryLifecycleRows = { snapshot_ids: string[]; tool_call_ids: string[]; quote_claim_ids: string[] };

const OBJECT_BLOB_GC_TRANSACTION_CLIENT: unique symbol = Symbol("evidence.objectBlobGcTransactionClient");
const DEFAULT_REFERENCED_RETRY_AFTER_MS = 60_000;
const DEFAULT_FAILURE_RETRY_AFTER_MS = 60_000;

type ObjectBlobGcTransactionClientBrand = {
  readonly [OBJECT_BLOB_GC_TRANSACTION_CLIENT]: true;
};

export type ObjectBlobGcPoolClient = QueryExecutor & {
  release(destroy?: boolean): void;
};

export type ObjectBlobGcTransactionClient = ObjectBlobGcPoolClient & ObjectBlobGcTransactionClientBrand;

export type ObjectBlobGcClientPool = {
  connect(): Promise<ObjectBlobGcPoolClient>;
};

export type DeleteUserBlobQueueResult = Readonly<{
  queued_raw_blob_ids: readonly string[];
  deleted_user: boolean;
}>;

export type ObjectBlobGcBatchResult = Readonly<{
  deleted_raw_blob_ids: readonly string[];
  skipped_referenced_raw_blob_ids: readonly string[];
  failed_raw_blob_ids: readonly string[];
}>;

export type ObjectBlobGcBatchOptions = Readonly<{
  limit?: number;
  referencedRetryAfterMs?: number;
  failureRetryAfterMs?: number;
  // Queued blobs this batch leaves alone, such as ones a caller already tried.
  skipRawBlobIds?: readonly string[];
}>;

export type ObjectBlobGcWorker = Readonly<{
  runOnce(): Promise<ObjectBlobGcBatchResult>;
  start(): void;
  stop(): void;
}>;

export type ObjectBlobGcWorkerConfig = Readonly<{
  pool: ObjectBlobGcClientPool;
  objectStore: ObjectStore;
  intervalMs?: number;
  limit?: number;
  referencedRetryAfterMs?: number;
  failureRetryAfterMs?: number;
  onError?(error: unknown): void;
}>;

type RawBlobRow = { raw_blob_id: string };
type ReferencedRow = { referenced: boolean };

export function objectBlobGcTransactionClient<T extends QueryExecutor>(
  client: T,
): T & ObjectBlobGcTransactionClient {
  if ((client as Partial<ObjectBlobGcTransactionClientBrand>)[OBJECT_BLOB_GC_TRANSACTION_CLIENT] === true) {
    return client as T & ObjectBlobGcTransactionClient;
  }
  if (isPoolLike(client)) {
    throw new Error("object blob GC requires a pinned transaction client; use the WithPool helpers for pools");
  }
  Object.defineProperty(client, OBJECT_BLOB_GC_TRANSACTION_CLIENT, {
    value: true,
    enumerable: false,
    configurable: false,
  });
  return client as T & ObjectBlobGcTransactionClient;
}

export async function deleteUserAndQueueObjectBlobs(
  db: ObjectBlobGcTransactionClient,
  userId: string,
): Promise<DeleteUserBlobQueueResult> {
  assertObjectBlobGcTransactionClient(db);
  assertUuidV4(userId, "user_id");

  await db.query("begin");
  try {
    await lockUserBlobScope(db, userId);
    const queued = await db.query<RawBlobRow>(
      `insert into object_blob_gc_queue (raw_blob_id, reason, source_user_id)
       select distinct documents.raw_blob_id, 'user_erasure', sources.user_id
         from documents
         join sources on sources.source_id = documents.source_id
        where sources.user_id = $1
          and documents.raw_blob_id ~ '^sha256:[0-9a-f]{64}$'
       on conflict (raw_blob_id) do update
             set queued_at = least(object_blob_gc_queue.queued_at, excluded.queued_at),
                 next_attempt_at = least(object_blob_gc_queue.next_attempt_at, excluded.next_attempt_at),
                 source_user_id = coalesce(object_blob_gc_queue.source_user_id, excluded.source_user_id),
                 deleted_at = null,
                 last_checked_at = null,
                 last_error = null,
                 updated_at = now()
       returning raw_blob_id`,
      [userId],
    );
    const discovery = await purgeDiscoveryCampaignsForUser(db, userId);
    const deleted = await db.query<{ user_id: string }>(
      `delete from users where user_id = $1 returning user_id`,
      [userId],
    );
    for (const snapshotId of discovery.snapshot_ids) await deleteSnapshotIfUnreachable(db, snapshotId);
    await deleteUnreferencedCampaignExactQuoteClaims(db, discovery.quote_claim_ids);
    await deleteUnreferencedDiscoveryToolCalls(db, discovery.tool_call_ids);
    await db.query("commit");
    return Object.freeze({
      queued_raw_blob_ids: Object.freeze(queued.rows.map((row) => row.raw_blob_id)),
      deleted_user: deleted.rowCount === 1,
    });
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}

// This sits at the evidence-owned user-erasure transaction boundary. Evidence
// owns quote claims and snapshots; importing discovery here would form a cycle.
async function purgeDiscoveryCampaignsForUser(db: QueryExecutor, userId: string): Promise<DiscoveryLifecycleRows> {
  const snapshots = await db.query<{ snapshot_id: string }>(
    `select c.snapshot_id::text as snapshot_id
       from discovery_candidates c join discovery_runs r using(run_id)
      where r.user_id=$1::uuid and c.snapshot_id is not null for update of c`,
    [userId],
  );
  const toolCalls = await db.query<{ tool_call_id: string }>(
    `select distinct a.tool_call_id::text as tool_call_id
       from discovery_attempts a join discovery_campaigns c on c.campaign_id=a.campaign_id
      where c.user_id=$1::uuid and a.tool_call_id is not null`,
    [userId],
  );
  const quoteClaims = await db.query<{ quote_key: string; claim_id: string }>(
    `select q.quote_key,q.claim_id::text as claim_id
       from discovery_quote_claims q
       join discovery_quote_claim_refs qr on qr.quote_key=q.quote_key
       join discovery_runs r on r.run_id=qr.run_id
       join claims c on c.claim_id=q.claim_id and c.predicate='campaign_exact_quote'
      where r.user_id=$1::uuid
      for update of q,c,qr`,
    [userId],
  );
  await db.query(
    `delete from discovery_quote_claim_refs qr
      using discovery_runs r
      where r.user_id=$1::uuid and qr.run_id=r.run_id`,
    [userId],
  );
  if (quoteClaims.rows.length > 0) {
    await db.query(
      `delete from discovery_quote_claims q
        where q.quote_key=any($1::text[])
          and not exists (select 1 from discovery_quote_claim_refs qr where qr.quote_key=q.quote_key)`,
      [quoteClaims.rows.map((row) => row.quote_key)],
    );
  }
  await db.query(
    "delete from discovery_attempts where campaign_id in (select campaign_id from discovery_campaigns where user_id=$1::uuid)",
    [userId],
  );
  await db.query("delete from discovery_campaigns where user_id=$1::uuid", [userId]);
  return {
    snapshot_ids: [...new Set(snapshots.rows.map((row) => row.snapshot_id))],
    tool_call_ids: toolCalls.rows.map((row) => row.tool_call_id),
    quote_claim_ids: quoteClaims.rows.map((row) => row.claim_id),
  };
}

async function deleteUnreferencedDiscoveryToolCalls(db: QueryExecutor, toolCallIds: readonly string[]): Promise<void> {
  if (toolCallIds.length === 0) return;
  await db.query(
    `delete from tool_call_logs t
      where t.tool_call_id=any($1::uuid[])
        and not exists (select 1 from snapshots s where s.tool_call_ids ? t.tool_call_id::text)`,
    [toolCallIds],
  );
}

export async function deleteUserAndQueueObjectBlobsWithPool(
  pool: ObjectBlobGcClientPool,
  userId: string,
): Promise<DeleteUserBlobQueueResult> {
  return withPoolClient(pool, (client) => deleteUserAndQueueObjectBlobs(objectBlobGcTransactionClient(client), userId), () => true);
}

export async function runObjectBlobGcBatch(
  db: ObjectBlobGcTransactionClient,
  objectStore: ObjectStore,
  options: ObjectBlobGcBatchOptions = {},
): Promise<ObjectBlobGcBatchResult> {
  assertObjectBlobGcTransactionClient(db);
  const limit = options.limit ?? 100;
  assertPositiveInteger(limit, "limit");
  const referencedRetryAfterMs = options.referencedRetryAfterMs ?? DEFAULT_REFERENCED_RETRY_AFTER_MS;
  assertNonNegativeInteger(referencedRetryAfterMs, "referencedRetryAfterMs");
  const failureRetryAfterMs = options.failureRetryAfterMs ?? DEFAULT_FAILURE_RETRY_AFTER_MS;
  assertNonNegativeInteger(failureRetryAfterMs, "failureRetryAfterMs");

  const deleted: string[] = [];
  const skippedReferenced: string[] = [];
  const failed: string[] = [];

  const pending = await db.query<RawBlobRow>(
    `select raw_blob_id
       from object_blob_gc_queue
      where deleted_at is null
        and next_attempt_at <= now()
        and not (raw_blob_id = any($2::text[]))
      order by next_attempt_at, queued_at, raw_blob_id
      limit $1`,
    [limit, options.skipRawBlobIds ?? []],
  );
  const rawBlobIds = pending.rows.map((row) => row.raw_blob_id);
  for (const rawBlobId of rawBlobIds) assertRawBlobId(rawBlobId);
  // A blob a document references now is deferred without another look; any
  // other is checked again under its lock, since an ingest may reference it since.
  const referenced = await referencedRawBlobIds(db, rawBlobIds);

  // Each blob in a transaction of its own: its queue row and advisory lock are
  // held across its one object-store delete, never across the batch's.
  for (const rawBlobId of rawBlobIds) {
    await db.query("begin");
    try {
      const claimed = await db.query<RawBlobRow>(
        `select raw_blob_id
           from object_blob_gc_queue
          where raw_blob_id = $1 and deleted_at is null and next_attempt_at <= now()
          for update skip locked`,
        [rawBlobId],
      );
      // Another worker holds it, or collected it since the batch was read.
      if (claimed.rows.length === 0) {
        await db.query("commit");
        continue;
      }
      await lockRawBlobId(db, rawBlobId);

      if (referenced.has(rawBlobId) || (await blobStillReferenced(db, rawBlobId))) {
        await markReferencedForRetry(db, rawBlobId, referencedRetryAfterMs);
        await db.query("commit");
        skippedReferenced.push(rawBlobId);
        continue;
      }

      try {
        await objectStore.delete(rawBlobId);
        await db.query(
          `update object_blob_gc_queue
              set deleted_at = now(),
                  attempts = attempts + 1,
                  last_checked_at = now(),
                  last_error = null,
                  updated_at = now()
            where raw_blob_id = $1`,
          [rawBlobId],
        );
        await db.query("commit");
        deleted.push(rawBlobId);
      } catch (error) {
        await db.query(
          `update object_blob_gc_queue
              set attempts = attempts + 1,
                  last_checked_at = now(),
                  next_attempt_at = now() + ($2::integer * interval '1 millisecond'),
                  last_error = $3,
                  updated_at = now()
            where raw_blob_id = $1`,
          [rawBlobId, failureRetryAfterMs, errorMessage(error)],
        );
        await db.query("commit");
        failed.push(rawBlobId);
      }
    } catch (error) {
      await db.query("rollback");
      throw error;
    }
  }

  return Object.freeze({
    deleted_raw_blob_ids: Object.freeze(deleted),
    skipped_referenced_raw_blob_ids: Object.freeze(skippedReferenced),
    failed_raw_blob_ids: Object.freeze(failed),
  });
}

export async function runObjectBlobGcBatchWithPool(
  pool: ObjectBlobGcClientPool,
  objectStore: ObjectStore,
  options: ObjectBlobGcBatchOptions = {},
): Promise<ObjectBlobGcBatchResult> {
  return withPoolClient(pool, (client) => runObjectBlobGcBatch(objectBlobGcTransactionClient(client), objectStore, options), () => true);
}

export function createObjectBlobGcWorker(config: ObjectBlobGcWorkerConfig): ObjectBlobGcWorker {
  const intervalMs = config.intervalMs ?? 60_000;
  assertPositiveInteger(intervalMs, "intervalMs");
  let timer: ReturnType<typeof setInterval> | null = null;
  let running = false;

  async function runOnce(): Promise<ObjectBlobGcBatchResult> {
    return runObjectBlobGcBatchWithPool(config.pool, config.objectStore, {
      limit: config.limit,
      referencedRetryAfterMs: config.referencedRetryAfterMs,
      failureRetryAfterMs: config.failureRetryAfterMs,
    });
  }

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      await runOnce();
    } catch (error) {
      config.onError?.(error);
    } finally {
      running = false;
    }
  }

  return Object.freeze({
    runOnce,
    start() {
      if (timer !== null) return;
      timer = setInterval(() => {
        void tick();
      }, intervalMs);
    },
    stop() {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
    },
  });
}

async function referencedRawBlobIds(db: QueryExecutor, rawBlobIds: readonly string[]): Promise<Set<string>> {
  if (rawBlobIds.length === 0) return new Set();
  const result = await db.query<RawBlobRow>(
    `select distinct raw_blob_id from documents where raw_blob_id = any($1::text[])`,
    [rawBlobIds],
  );
  return new Set(result.rows.map((row) => row.raw_blob_id));
}

async function blobStillReferenced(db: QueryExecutor, rawBlobId: string): Promise<boolean> {
  const result = await db.query<ReferencedRow>(
    `select exists (
       select 1
         from documents
        where raw_blob_id = $1
     ) as referenced`,
    [rawBlobId],
  );
  return result.rows[0]?.referenced === true;
}

async function lockUserBlobScope(db: QueryExecutor, userId: string): Promise<void> {
  await db.query(`select user_id from users where user_id = $1 for update`, [userId]);
  await db.query(`select source_id from sources where user_id = $1 for update`, [userId]);
}

async function lockRawBlobId(db: QueryExecutor, rawBlobId: string): Promise<void> {
  await db.query("select pg_advisory_xact_lock(hashtext($1))", [rawBlobId]);
}

async function markReferencedForRetry(
  db: QueryExecutor,
  rawBlobId: string,
  referencedRetryAfterMs: number,
): Promise<void> {
  await db.query(
    `update object_blob_gc_queue
        set attempts = attempts + 1,
            last_checked_at = now(),
            next_attempt_at = now() + ($2::integer * interval '1 millisecond'),
            updated_at = now()
      where raw_blob_id = $1`,
    [rawBlobId, referencedRetryAfterMs],
  );
}

function assertObjectBlobGcTransactionClient(
  db: QueryExecutor,
): asserts db is ObjectBlobGcTransactionClient {
  if ((db as Partial<ObjectBlobGcTransactionClientBrand>)[OBJECT_BLOB_GC_TRANSACTION_CLIENT] !== true) {
    throw new Error("object blob GC requires a pinned transaction client");
  }
}

function assertPositiveInteger(value: unknown, label: string): asserts value is number {
  if (!Number.isInteger(value) || (value as number) <= 0) {
    throw new Error(`${label}: must be a positive integer`);
  }
}

function assertNonNegativeInteger(value: unknown, label: string): asserts value is number {
  if (!Number.isInteger(value) || (value as number) < 0) {
    throw new Error(`${label}: must be a non-negative integer`);
  }
}

function isPoolLike(db: QueryExecutor): boolean {
  return typeof (db as { connect?: unknown }).connect === "function" && typeof (db as { release?: unknown }).release !== "function";
}
