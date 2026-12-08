// Fetch a YTD request's daily bars before the snapshot cutoff (#232).
//
// Chat charts only stored bars (perf-block.ts). For a live YTD request it first
// asks the market service for the required window, from a year back (before
// the prior year's last sessions) to the last completed session, which
// fetches through the cached adapter and persists the bars. The turn captures
// its cutoff only afterwards, so the stored bars are inside it. Charting and its named gaps are
// unchanged: a fetch that fails or times out rejects, its callers carry on
// without it, and the chart says what is missing; a stored window that is no
// longer current is a gap too (#256).
//
// Frozen data modes (no-keys, analyst) never hydrate: the golden dataset
// answers from seeded bars, and live bars must not mix into it.

import { completedSessionsEnd, isCurrentEnd, selectYtdWindow, type DailyClose } from "../../market/src/ytd-window.ts";
import { isNonEmpty, type NonEmpty, type Outcome } from "../../shared/src/outcome.ts";

const DEFAULT_TIMEOUT_MS = 15_000;
// The bases the chart can use, in its order of preference (perf-block.ts).
const BASES = ["split_adjusted", "split_and_div_adjusted"] as const;

export type HydrationListing = { id: string; timeZone: string };

// The frozen data modes answer from the seeded golden dataset: nothing refreshes
// its prices, so their YTD window is charted whatever its age (#256).
export function frozenDataMode(env: NodeJS.ProcessEnv): boolean {
  return env.DEV_NO_KEYS === "true" || env.DEV_MODE === "analyst";
}

// The golden dataset's cutoff (test/golden/dataset.ts seeds at it). The frozen
// modes answer at it rather than the wall clock, so the frozen conversation is
// a fixed point in time: from 2027 a wall-clock "YTD" would ask for 2027 bars
// the dataset never has (#259).
export const FROZEN_AS_OF = "2026-09-01T00:00:00.000Z";

// A turn's cutoff: the golden dataset's in a frozen mode, otherwise now.
export function turnNow(env: NodeJS.ProcessEnv): string {
  return frozenDataMode(env) ? FROZEN_AS_OF : new Date().toISOString();
}

export function marketHydrationOrigin(env: NodeJS.ProcessEnv): string | null {
  if (frozenDataMode(env)) return null;
  // The chat profile serves market in-process from the one-process app, on its
  // own host and port (services/app/src/dev.ts); MARKET_ORIGIN then names the
  // standalone market server, which is not running.
  if (env.DEV_PROFILE === "chat") {
    return `http://${selfHost(env.APP_HOST ?? "127.0.0.1")}:${env.APP_PORT ?? env.WEB_PORT ?? "5173"}`;
  }
  return env.MARKET_ORIGIN?.trim() || null;
}

// The host to reach a server bound to `bindHost`: loopback for a wildcard bind,
// and an IPv6 literal in brackets.
function selfHost(bindHost: string): string {
  const host = bindHost === "0.0.0.0" ? "127.0.0.1" : bindHost === "::" ? "::1" : bindHost;
  return host.includes(":") ? `[${host}]` : host;
}

// Resolves to each listing's outcome (#665): stored with its bars, or empty
// when it has none on any basis because its split-adjusted request was
// answered with none, or with no coverage. That request alone says so, as the
// dividend-adjusted one is a fallback some providers never serve (Polygon
// answers it with no coverage, and may refuse it outright). A listing with no
// bars because the market failed for its split-adjusted request (a rate limit,
// an outage, a refused request) is failed with that cause, so the step reads
// failed, not empty. A market that never answers rejects.
export async function hydrateYtdBars(input: {
  origin: string;
  listings: ReadonlyArray<HydrationListing>;
  now: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ReadonlyMap<string, Outcome<DailyClose>>> {
  if (input.listings.length === 0) return new Map();
  const fetchImpl = input.fetchImpl ?? fetch;
  const signal = AbortSignal.timeout(input.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const priced = new Map<string, NonEmpty<DailyClose>>();
  let failures = new Map<string, string>();
  const outcomes = () => new Map(input.listings.map(({ id }): [string, Outcome<DailyClose>] => {
    const bars = priced.get(id);
    const failure = failures.get(id);
    return [id, bars ? { status: "stored", rows: bars }
      : failure === undefined ? { status: "empty", reason: "no_bars" }
      : { status: "failed", cause: new Error(`the market could not answer for ${id} (${failure}) just now`) }];
  }));
  // Every company on one basis, or the chart cannot compare them. A basis is
  // enough only when what came back makes a full YTD window (an "available"
  // answer can still hold no bars) that reaches the last completed session
  // (all series stopping months ago still agree); otherwise fetch them all on
  // the next.
  for (const [index, basis] of BASES.entries()) {
    const { bars, failed } = await fetchWindows(fetchImpl, input.origin, input.listings, input.now, basis, signal);
    for (const [id, stored] of bars) if (isNonEmpty(stored)) priced.set(id, stored);
    if (index === 0) failures = failed;
    const window = selectYtdWindow(
      input.listings.map((listing) => ({ label: listing.id, timeZone: listing.timeZone, bars: bars.get(listing.id) ?? [] })),
      input.now,
    );
    if (window.ok && input.listings.every((listing) => isCurrentEnd(window.endDate, input.now, listing.timeZone))) return outcomes();
  }
  return outcomes();
}

// The range a listing's window is requested over, to the end of its
// exchange's last completed session, never into a session still trading,
// whose bar would be cached as its close. It starts at the UTC midnight a year
// and two weeks before that end, for the one-year return's start close
// (dossier-loaders.ts ONE_YEAR_LOOKBACK), or at Dec 20 of the prior year for
// the YTD baseline, if earlier (no exchange is more than 14 hours behind UTC,
// so that year is never later than the cutoff's local year). Either way it
// stays well inside Polygon's two years of daily bars. Two cutoffs with the
// same range fetch the same bars.
export function ytdRequestRange(now: string, timeZone: string): { start: string; end: string } {
  const end = completedSessionsEnd(now, timeZone);
  const yearBefore = new Date(end);
  yearBefore.setUTCFullYear(yearBefore.getUTCFullYear() - 1);
  yearBefore.setUTCDate(yearBefore.getUTCDate() - 14);
  const oneYear = `${yearBefore.toISOString().slice(0, 10)}T00:00:00.000Z`;
  const year = new Date(Date.parse(now) - 14 * 60 * 60 * 1000).getUTCFullYear();
  const ytd = `${year - 1}-12-20T00:00:00.000Z`;
  return { start: oneYear < ytd ? oneYear : ytd, end };
}

// One series request per range: each listing's bars, and the reason for each
// the market failed for, a refused request included. Only missing coverage
// says it has no bars.
async function fetchWindows(
  fetchImpl: typeof fetch,
  origin: string,
  listings: ReadonlyArray<HydrationListing>,
  now: string,
  basis: (typeof BASES)[number],
  signal: AbortSignal,
): Promise<{ bars: Map<string, DailyClose[]>; failed: Map<string, string> }> {
  const byRange = new Map<string, { range: { start: string; end: string }; group: HydrationListing[] }>();
  for (const listing of listings) {
    const range = ytdRequestRange(now, listing.timeZone);
    const key = `${range.start}/${range.end}`;
    byRange.set(key, { range, group: [...(byRange.get(key)?.group ?? []), listing] });
  }
  // Each range's request runs at once; their answers apply in range order.
  const answers = await Promise.all([...byRange.values()].map(async ({ range, group }) => {
    const response = await fetchImpl(new URL("/v1/market/series", origin), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        subject_refs: group.map((listing) => ({ kind: "listing", id: listing.id })),
        range,
        interval: "1d",
        basis,
        normalization: "raw",
      }),
      signal,
    });
    if (!response.ok) {
      void response.body?.cancel();
      return { group, status: response.status, results: [] };
    }
    const body = (await response.json()) as {
      results?: Array<{ listing?: { id?: string }; outcome?: { outcome?: string; reason?: string; data?: { bars?: DailyClose[] } } }>;
    };
    return { group, status: null, results: body.results ?? [] };
  }));
  const bars = new Map<string, DailyClose[]>();
  const failed = new Map<string, string>();
  for (const { group, status, results } of answers) {
    if (status !== null) for (const listing of group) failed.set(listing.id, `answered ${status}`);
    for (const result of results) {
      if (!result.listing?.id) continue;
      if (result.outcome?.outcome === "available") bars.set(result.listing.id, result.outcome.data?.bars ?? []);
      else if (result.outcome?.reason !== "missing_coverage") failed.set(result.listing.id, result.outcome?.reason ?? "unavailable");
    }
  }
  return { bars, failed };
}
