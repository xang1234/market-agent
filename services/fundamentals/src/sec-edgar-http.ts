import { createHash } from "node:crypto";
import { parseFinancialJson } from "./lossless-financial-json.ts";
import {
  SecEdgarFetchError,
  type SecEdgarFetcher,
  type SecFetchResult,
} from "./sec-edgar.ts";

export type SecCompanyFactsHttpOptions = {
  userAgent: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  clock?: () => Date;
  // Aborts a request, body included, that takes longer.
  timeoutMs?: number;
};

const SEC_FETCH_TIMEOUT_MS = 30_000;

export function createSecCompanyFactsHttpFetcher(
  options: SecCompanyFactsHttpOptions,
): SecEdgarFetcher {
  const baseUrl = options.baseUrl ?? "https://data.sec.gov";
  const fetchImpl = options.fetchImpl ?? fetch;
  const userAgent = options.userAgent.trim();
  const clock = options.clock ?? (() => new Date());

  if (userAgent.length === 0) {
    throw new Error("SEC_EDGAR_USER_AGENT must be non-empty when SEC EDGAR fetching is enabled");
  }

  return async (path: string): Promise<SecFetchResult> => {
    const url = new URL(path, baseUrl);
    const response = await fetchImpl(url, {
      headers: {
        "accept": "application/json",
        "user-agent": userAgent,
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? SEC_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new SecEdgarFetchError(response.status, `sec_edgar: HTTP ${response.status}`);
    }

    const body = new Uint8Array(await response.arrayBuffer());
    // Taken after the whole body has arrived: the fetch proves its content
    // was public by this instant, never by an earlier one.
    const completed_at = clock().toISOString();
    const text = new TextDecoder().decode(body);
    return {
      url: url.toString(),
      body_sha256: createHash("sha256").update(body).digest("hex"),
      completed_at,
      // Parse financial payloads losslessly: response.json() would already
      // have rounded their values through JavaScript numbers. A filing index
      // or presentation map holds no figure, so it parses natively.
      json: holdsNoFigures(url) ? JSON.parse(text) : parseFinancialJson(text),
    };
  };
}

// MetaLinks.json (a filing's presentation map) and /submissions/ (a filer's
// filing index) carry dates, names and accessions, never a financial value.
function holdsNoFigures(url: URL): boolean {
  return url.pathname.endsWith("/MetaLinks.json") || url.pathname.startsWith("/submissions/");
}

export type SecFairAccessOptions = {
  // Minimum time between request starts. SEC allows 10 requests a second.
  minIntervalMs?: number;
  // Retries of an HTTP 429, waiting backoffMs, then twice that, and so on.
  retries?: number;
  backoffMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  // The schedule to start requests on, when another client shares it.
  slots?: SecRequestSlots;
};

// Request starts spaced minIntervalMs apart in call order. `acquire` waits for
// the next free start and resolves to how long it waited.
export type SecRequestSlots = { acquire(): Promise<number> };

export function secRequestSlots(options: Pick<SecFairAccessOptions, "minIntervalMs" | "now" | "sleep"> = {}): SecRequestSlots {
  const minIntervalMs = options.minIntervalMs ?? 150;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let nextStart = -Infinity;
  return {
    acquire: async () => {
      // Reserve this request's slot before waiting, so concurrent callers queue
      // behind it instead of starting together.
      const start = Math.max(now(), nextStart);
      nextStart = start + minIntervalMs;
      const wait = start - now();
      if (wait > 0) await sleep(wait);
      return Math.max(0, wait);
    },
  };
}

// For bulk callers (backfills): spaces requests to stay under SEC's
// fair-access rate and backs off on a 429. Any other failure is thrown as is.
// ponytail: one limiter per wrapper, not shared across processes; run one
// backfill at a time.
export function withSecFairAccess(fetcher: SecEdgarFetcher, options: SecFairAccessOptions = {}): SecEdgarFetcher {
  const retries = options.retries ?? 3;
  const backoffMs = options.backoffMs ?? 1_000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const slots = options.slots ?? secRequestSlots(options);
  return async (path: string): Promise<SecFetchResult> => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await slots.acquire();
        return await fetcher(path);
      } catch (error) {
        if (!(error instanceof SecEdgarFetchError) || error.status !== 429 || attempt >= retries) throw error;
        await sleep(backoffMs * 2 ** attempt);
      }
    }
  };
}

export type SecResponseCacheOptions = {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
};

// Coalesces concurrent fetches of one path into one request, and answers a
// repeat within ttlMs from the first response, so a turn or memo that reads
// one issuer's companyfacts several times downloads and parses it once. A
// failure is never cached. The oldest entry goes first once maxEntries are held.
export function withSecResponseCache(fetcher: SecEdgarFetcher, options: SecResponseCacheOptions = {}): SecEdgarFetcher {
  const ttlMs = options.ttlMs ?? 60_000;
  const maxEntries = options.maxEntries ?? 16;
  const now = options.now ?? Date.now;
  const useRealClock = options.now === undefined;
  const entries = new Map<string, { at: number; result: Promise<SecFetchResult> }>();
  let sweepTimer: ReturnType<typeof setTimeout> | null = null;

  const sweep = (at: number) => {
    // Map order is insertion order, so expired entries sit at the front.
    for (const [key, entry] of entries) {
      if (at - entry.at < ttlMs) break;
      entries.delete(key);
    }
  };

  const scheduleSweep = () => {
    if (!useRealClock || sweepTimer !== null || entries.size === 0) return;
    const oldest = entries.values().next().value!;
    const delay = Math.max(1, ttlMs - (Date.now() - oldest.at));
    sweepTimer = setTimeout(() => {
      sweepTimer = null;
      sweep(Date.now());
      scheduleSweep();
    }, delay);
    sweepTimer.unref();
  };

  return (path) => {
    const at = now();
    sweep(at);
    const held = entries.get(path);
    if (held) return held.result;
    const result = fetcher(path);
    entries.set(path, { at, result });
    if (entries.size > maxEntries) entries.delete(entries.keys().next().value!);
    scheduleSweep();
    result.catch(() => {
      if (entries.get(path)?.result === result) entries.delete(path);
    });
    return result;
  };
}

// The process's one fair-access schedule: processSecFetcher's requests and
// those of the process's other SEC clients (chat's 8-K and XBRL reads) wait
// for their slots on it, so together they stay under SEC's rate.
export const processSecSlots = secRequestSlots();
let processFetcher: SecEdgarFetcher | null | undefined;

// The process's one SEC fetcher, null without a user agent. SEC's fair-access
// rate limits the client, so every lane in the process (Analyze's memos,
// chat's turns) queues behind one limiter.
export function processSecFetcher(env: NodeJS.ProcessEnv): SecEdgarFetcher | null {
  const userAgent = env.SEC_EDGAR_USER_AGENT?.trim();
  processFetcher ??= userAgent
    ? withSecResponseCache(withSecFairAccess(createSecCompanyFactsHttpFetcher({ userAgent, baseUrl: env.SEC_EDGAR_BASE_URL }), { slots: processSecSlots }))
    : null;
  return processFetcher;
}
