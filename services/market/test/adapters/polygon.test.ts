import test from "node:test";
import assert from "node:assert/strict";
import { createPolygonAdapter, createPolygonHttpFetcher, fetchPolygonSplits, PolygonFetchError } from "../../src/adapters/polygon.ts";
import { quoteMove } from "../../src/quote.ts";
import {
  assertUnavailableContract,
  isAvailable,
  isUnavailable,
} from "../../src/availability.ts";
import {
  aaplBarRange,
  aaplCtx,
  aaplListing,
  aaplSnapshotPayload,
  makeRouteFetcher,
  POLYGON_DELAY_CLASS,
  POLYGON_SOURCE_ID,
  SNAPSHOT_PATH,
} from "../fixtures.ts";

const FIXED_NOW = "2026-04-22T20:00:00.000Z";
const fixedClock = () => new Date(FIXED_NOW);

test("polygon HTTP fetcher appends apiKey and maps non-OK responses to PolygonFetchError", async () => {
  const urls: string[] = [];
  const fetcher = createPolygonHttpFetcher({
    apiKey: "market-test-key",
    baseUrl: "https://polygon.test",
    fetchImpl: async (url) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ status: "OK" }), { status: 200 });
    },
  });

  assert.deepEqual(await fetcher("/v2/snapshot/locale/us/markets/stocks/tickers/AMD"), { status: "OK" });
  assert.equal(
    urls[0],
    "https://polygon.test/v2/snapshot/locale/us/markets/stocks/tickers/AMD?apiKey=market-test-key",
  );

  const failingFetcher = createPolygonHttpFetcher({
    apiKey: "market-test-key",
    baseUrl: "https://polygon.test",
    maxRetries429: 0,
    fetchImpl: async () => new Response("nope", { status: 429 }),
  });
  await assert.rejects(
    () => failingFetcher("/v2/snapshot/locale/us/markets/stocks/tickers/AMD"),
    (error: unknown) => error instanceof PolygonFetchError && error.status === 429,
  );
});

test("polygon HTTP fetcher retries HTTP 429 with backoff, honors Retry-After, and paces concurrent requests", async () => {
  const sleeps: number[] = [];
  let attempts = 0;
  const retrying = createPolygonHttpFetcher({
    apiKey: "market-test-key",
    baseUrl: "https://polygon.test",
    maxRetries429: 2,
    retryDelayMs: 300,
    sleep: async (ms) => { sleeps.push(ms); },
    fetchImpl: async () => {
      attempts += 1;
      if (attempts === 1) return new Response("slow down", { status: 429 });
      if (attempts === 2) return new Response("still busy", { status: 429, headers: { "retry-after": "2" } });
      return new Response(JSON.stringify({ status: "OK", results: [] }), { status: 200 });
    },
  });
  assert.deepEqual(await retrying("/v3/reference/splits?ticker=S"), { status: "OK", results: [] });
  assert.equal(attempts, 3);
  assert.deepEqual(sleeps, [300, 2000], "first retry uses base backoff; second honors Retry-After");

  let exhaustedAttempts = 0;
  const exhausted = createPolygonHttpFetcher({
    apiKey: "market-test-key",
    baseUrl: "https://polygon.test",
    maxRetries429: 2,
    retryDelayMs: 100,
    sleep: async () => {},
    fetchImpl: async () => {
      exhaustedAttempts += 1;
      return new Response("busy", { status: 429 });
    },
  });
  await assert.rejects(
    () => exhausted("/v3/reference/splits?ticker=S"),
    (error: unknown) => error instanceof PolygonFetchError && error.status === 429,
  );
  assert.equal(exhaustedAttempts, 3, "initial call plus 2 retries");

  let clock = 1000;
  const paceSleeps: number[] = [];
  const startTimes: number[] = [];
  const paced = createPolygonHttpFetcher({
    apiKey: "market-test-key",
    baseUrl: "https://polygon.test",
    minIntervalMs: 200,
    now: () => clock,
    sleep: async (ms) => {
      await new Promise((resolve) => setImmediate(resolve));
      paceSleeps.push(ms);
      clock += ms;
    },
    fetchImpl: async () => {
      startTimes.push(clock);
      return new Response(JSON.stringify({ status: "OK" }), { status: 200 });
    },
  });
  await Promise.all([paced("/a"), paced("/b"), paced("/c")]);
  assert.deepEqual(paceSleeps, [200, 200]);
  assert.deepEqual(startTimes, [1000, 1200, 1400]);
});

// #983: undici's default waits 300 s on a hung call, and a /splits refresh shares that wait.
test("polygon HTTP fetcher gives up on a call that hangs, and the quote reads as a retryable failure", async () => {
  let calls = 0;
  const hanging: typeof fetch = (_url, init) => {
    calls += 1;
    return new Promise((_resolve, reject) => {
      // Fails the test, rather than hanging it, when nothing aborts the call.
      const guard = setTimeout(() => reject(new Error("never aborted")), 2_000);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(guard);
        reject(init.signal?.reason);
      });
    });
  };
  const fetcher = createPolygonHttpFetcher({ apiKey: "k", baseUrl: "https://polygon.test", timeoutMs: 20, fetchImpl: hanging });
  await assert.rejects(() => fetcher("/v3/reference/splits?ticker=S"), (error: unknown) => error instanceof Error && error.name === "TimeoutError");
  assert.equal(calls, 1, "a timeout is not retried in place like a 429");

  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher,
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });
  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.ok(isUnavailable(outcome), "a timed-out quote is never served");
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, true);
});

test("polygon adapter normalizes a snapshot payload into a NormalizedQuote with move math", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({ [SNAPSHOT_PATH]: aaplSnapshotPayload({ marketStatus: null }) }),
    resolveListing: async () => aaplCtx,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  const quote = outcome.data;

  assert.equal(quote.listing.id, aaplListing.id);
  assert.equal(quote.price, 187.42);
  assert.equal(quote.prev_close, 185.0);
  const move = quoteMove(quote);
  assert.ok(Math.abs(move.change_abs - 2.42) < 1e-9);
  assert.ok(Math.abs(move.change_pct - (2.42 / 185.0)) < 1e-12);
  assert.equal(quote.currency, "USD");
  assert.equal(quote.delay_class, POLYGON_DELAY_CLASS);
  assert.equal(quote.session_state, "regular");
  assert.equal(quote.source_id, POLYGON_SOURCE_ID);
  assert.equal(quote.as_of, "2026-04-22T14:00:00.000Z");
});

test("polygon adapter uses configured recency instead of response status", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      [SNAPSHOT_PATH]: aaplSnapshotPayload({ status: "OK", price: 100, prevClose: 99 }),
    }),
    resolveListing: async () => aaplCtx,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  assert.equal(outcome.data.delay_class, "delayed_15m");
});

test("polygon adapter derives session state from last trade timestamp when snapshot has no session field", async () => {
  const cases: Array<[string, "regular" | "pre_market" | "post_market" | "closed"]> = [
    ["2026-04-22T14:00:00.000Z", "regular"],
    ["2026-04-22T12:00:00.000Z", "pre_market"],
    ["2026-04-22T21:00:00.000Z", "post_market"],
    ["2026-04-23T01:30:00.000Z", "closed"],
    ["2026-04-25T14:00:00.000Z", "closed"],
  ];

  for (const [timestamp, expected] of cases) {
    const adapter = createPolygonAdapter({
      sourceId: POLYGON_SOURCE_ID,
      delayClass: POLYGON_DELAY_CLASS,
      fetcher: makeRouteFetcher({
        [SNAPSHOT_PATH]: aaplSnapshotPayload({
          price: 100,
          prevClose: 99,
          marketStatus: null,
          tNs: Date.parse(timestamp) * 1_000_000,
        }),
      }),
      resolveListing: async () => aaplCtx,
    });

    const outcome = await adapter.getQuote({ listing: aaplListing });
    assert.equal(isAvailable(outcome), true);
    if (!isAvailable(outcome)) continue;
    assert.equal(outcome.data.session_state, expected, `timestamp=${timestamp}`);
  }
});

test("polygon adapter maps market_status values onto SessionState", async () => {
  const cases: Array<[string, "regular" | "pre_market" | "post_market" | "closed"]> = [
    ["open", "regular"],
    ["early_hours", "pre_market"],
    ["late_hours", "post_market"],
    ["extended-hours", "post_market"],
    ["closed", "closed"],
  ];
  for (const [vendor, expected] of cases) {
    const adapter = createPolygonAdapter({
      sourceId: POLYGON_SOURCE_ID,
      delayClass: POLYGON_DELAY_CLASS,
      fetcher: makeRouteFetcher({
        [SNAPSHOT_PATH]: aaplSnapshotPayload({ price: 100, prevClose: 99, marketStatus: vendor }),
      }),
      resolveListing: async () => aaplCtx,
    });
    const outcome = await adapter.getQuote({ listing: aaplListing });
    assert.equal(isAvailable(outcome), true);
    if (!isAvailable(outcome)) continue;
    assert.equal(outcome.data.session_state, expected, `vendor market_status=${vendor}`);
  }
});

test("polygon adapter returns unavailable(provider_error) when prev_close is missing", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      [SNAPSHOT_PATH]: {
        status: "OK",
        ticker: {
          lastTrade: { p: 100, t: 1_700_000_000_000_000_000 },
          prevDay: {},
        },
      },
    }),
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.doesNotThrow(() => assertUnavailableContract(outcome));
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, false, "malformed payload won't fix on retry");
  assert.equal(outcome.listing.id, aaplListing.id);
  assert.equal(outcome.source_id, POLYGON_SOURCE_ID);
  assert.equal(outcome.as_of, FIXED_NOW);
  assert.match(outcome.detail ?? "", /prevDay\.c missing/);
});

test("polygon adapter returns unavailable when last trade is malformed", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      [SNAPSHOT_PATH]: { status: "OK", ticker: { lastTrade: {}, prevDay: { c: 99 } } },
    }),
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "provider_error");
  assert.match(outcome.detail ?? "", /lastTrade missing price or timestamp/);
});

test("polygon adapter classifies a 503 from the fetcher as a retryable provider_error", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      throw new PolygonFetchError(503, "503 Service Unavailable");
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.doesNotThrow(() => assertUnavailableContract(outcome));
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, true);
  assert.equal(outcome.source_id, POLYGON_SOURCE_ID);
  assert.equal(outcome.as_of, FIXED_NOW);
});

test("polygon adapter classifies a 404 from the fetcher as missing_coverage", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      throw new PolygonFetchError(404, "ticker not found");
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "missing_coverage");
  assert.equal(outcome.retryable, false, "404 won't resolve by retrying");
});

test("polygon adapter classifies a 429 from the fetcher as rate_limited", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      throw new PolygonFetchError(429, "rate limit exceeded");
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "rate_limited");
  assert.equal(outcome.retryable, true);
});

test("polygon adapter classifies a 401 from the fetcher as non-retryable provider_error", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      throw new PolygonFetchError(401, "unauthorized");
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, false);
});

test("polygon adapter falls back to aggregate-derived quote when snapshot is forbidden", async () => {
  const endMs = Date.parse(FIXED_NOW);
  const startMs = endMs - 14 * 24 * 60 * 60 * 1000;
  const aggsPath = `/v2/aggs/ticker/AAPL/range/1/day/${startMs}/${endMs}?adjusted=true&sort=asc&limit=50000`;
  const seen: string[] = [];
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async (path) => {
      seen.push(path);
      if (path === SNAPSHOT_PATH) throw new PolygonFetchError(403, "forbidden");
      if (path === aggsPath) {
        return {
          adjusted: true,
          results: [
            { t: Date.parse("2026-04-20T04:00:00.000Z"), o: 90, h: 101, l: 89, c: 100, v: 10_000 },
            { t: Date.parse("2026-04-21T04:00:00.000Z"), o: 100, h: 103, l: 99, c: 102, v: 12_000 },
          ],
        };
      }
      throw new Error(`unexpected fetch: ${path}`);
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });

  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  assert.deepEqual(seen, [SNAPSHOT_PATH, aggsPath]);
  assert.equal(outcome.data.price, 102);
  assert.equal(outcome.data.prev_close, 100);
  assert.equal(outcome.data.session_state, "closed");
});

test("polygon adapter classifies a generic network error as retryable provider_error", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      throw new Error("ECONNRESET: connection reset by peer");
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, true);
  assert.match(outcome.detail ?? "", /ECONNRESET/);
});

test("polygon adapter wraps resolveListing failures as unavailable too", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      throw new Error("should not be reached");
    },
    resolveListing: async () => {
      throw new Error("listing context lookup failed");
    },
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, false);
});

test("polygon adapter unavailable envelope never carries raw provider field names in detail", async () => {
  // Spec §6.2.1: raw provider error payloads must not leak. The detail string
  // is human-readable but must come from our classifier, not be a passthrough
  // of a vendor JSON blob.
  const vendorErr = JSON.stringify({
    request_id: "abc-123",
    error: { ticker: "unknown", lastTrade: null },
  });
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      // Vendor-shaped error body — must not appear verbatim in the envelope.
      throw new PolygonFetchError(503, `polygon api: ${vendorErr}`);
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  // The envelope must not surface vendor field names structurally...
  for (const banned of ["ticker", "lastTrade", "request_id", "results"]) {
    assert.equal(banned in outcome, false, `vendor field "${banned}" leaked into envelope`);
  }
  // ...nor pass them through verbatim in the human-readable detail string.
  assert.ok(typeof outcome.detail === "string");
  assert.equal(outcome.detail.includes(vendorErr), false);
  for (const banned of ["ticker", "lastTrade", "request_id", "results"]) {
    assert.equal(
      outcome.detail.includes(banned),
      false,
      `vendor field "${banned}" leaked into outcome.detail: ${outcome.detail}`,
    );
  }
});

test("polygon adapter rejects malformed listing refs before resolving or fetching", async () => {
  const malformedListing = { kind: "listing", id: 123 } as unknown as typeof aaplListing;
  let resolved = false;
  let fetched = false;
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      fetched = true;
      return aaplSnapshotPayload({ marketStatus: null });
    },
    resolveListing: async () => {
      resolved = true;
      return aaplCtx;
    },
  });

  await assert.rejects(
    adapter.getQuote({ listing: malformedListing }),
    /getQuote\.request\.listing/,
  );
  assert.equal(resolved, false, "quote lookup should not resolve malformed listing refs");
  assert.equal(fetched, false, "quote lookup should not fetch malformed listing refs");

  await assert.rejects(
    adapter.getBars({ adjustment_basis: "split_adjusted",
      listing: malformedListing,
      interval: "1d",
      range: aaplBarRange,
    }),
    /getBars\.request\.listing/,
  );
  assert.equal(resolved, false, "bar lookup should not resolve malformed listing refs");
  assert.equal(fetched, false, "bar lookup should not fetch malformed listing refs");
});

test("polygon adapter throws (does NOT wrap) when caller passes a malformed bar range", async () => {
  let fetched = false;
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      fetched = true;
      return {};
    },
    resolveListing: async () => aaplCtx,
  });

  // Pre-fetch validation rejects caller misuse before any network call.
  // Caller bugs (bad range) intentionally throw so they don't masquerade as
  // provider unavailability — that would mask real consumer errors.
  await assert.rejects(
    adapter.getBars({ adjustment_basis: "split_adjusted",
      listing: aaplListing,
      interval: "1d",
      range: { start: "2026-04-22", end: "2026-04-23" },
    }),
    /ISO-8601/,
  );
  assert.equal(fetched, false, "no fetch should have been issued for a malformed range");

  await assert.rejects(
    adapter.getBars({ adjustment_basis: "split_adjusted",
      listing: aaplListing,
      interval: "1d",
      range: {
        start: "2026-04-22T00:00:00.000Z",
        end: "2026-04-22T00:00:00.000Z",
      },
    }),
    /start must be strictly before end/,
  );
  assert.equal(fetched, false, "no fetch should have been issued for a zero-width range");
});

test("polygon adapter normalizes aggs into NormalizedBars and reports adjusted basis", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      "/v2/aggs/ticker/AAPL/range/1/day/1700006400000/1700179200000?adjusted=true&sort=asc&limit=50000": {
        adjusted: true,
        resultsCount: 2,
        results: [
          { t: 1_700_006_400_000, o: 100, h: 101, l: 99, c: 100.5, v: 10_000 },
          { t: 1_700_092_800_000, o: 100.5, h: 102, l: 100.4, c: 101.7, v: 12_000 },
        ],
      },
    }),
    resolveListing: async () => aaplCtx,
  });

  const outcome = await adapter.getBars({ adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: {
      start: new Date(1_700_006_400_000).toISOString(),
      end: new Date(1_700_179_200_000).toISOString(),
    },
  });
  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  const bars = outcome.data;

  assert.equal(bars.bars.length, 2);
  assert.equal(bars.adjustment_basis, "split_adjusted");
  assert.equal(bars.delay_class, POLYGON_DELAY_CLASS);
  assert.equal(bars.currency, "USD");
  assert.equal(bars.source_id, POLYGON_SOURCE_ID);
  assert.equal(bars.bars[0].open, 100);
  assert.equal(bars.bars[1].close, 101.7);
});

test("polygon serves split-adjusted or raw aggregates, and never claims dividend adjustment (#191)", async () => {
  const paths: string[] = [];
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async (path: string) => {
      paths.push(path);
      return { adjusted: false, results: [{ t: 1_700_006_400_000, o: 100, h: 101, l: 99, c: 100.5, v: 10_000 }] };
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });
  const range = { start: new Date(1_700_006_400_000).toISOString(), end: new Date(1_700_179_200_000).toISOString() };

  const raw = await adapter.getBars({ adjustment_basis: "unadjusted", listing: aaplListing, interval: "1d", range });
  assert.equal(isAvailable(raw) && raw.data.adjustment_basis, "unadjusted");
  assert.match(paths[0], /[?&]adjusted=false&/);

  const dividends = await adapter.getBars({ adjustment_basis: "split_and_div_adjusted", listing: aaplListing, interval: "1d", range });
  assert.equal(isUnavailable(dividends) && dividends.reason, "missing_coverage", "a fallback can serve it instead");
  assert.equal(paths.length, 1, "nothing is fetched for a basis Polygon cannot produce");
});

test("polygon adapter filters provider aggregate bars outside the requested range", async () => {
  const requestStart = "2026-04-08T11:56:58.042Z";
  const requestEnd = "2026-05-08T11:56:58.042Z";
  const startMs = Date.parse(requestStart);
  const endMs = Date.parse(requestEnd);
  const inRangeBarTs = Date.parse("2026-04-09T04:00:00.000Z");
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      [`/v2/aggs/ticker/AAPL/range/1/day/${startMs}/${endMs}?adjusted=true&sort=asc&limit=50000`]: {
        adjusted: true,
        results: [
          { t: Date.parse("2026-04-08T04:00:00.000Z"), o: 100, h: 101, l: 99, c: 100.5, v: 10_000 },
          { t: inRangeBarTs, o: 100.5, h: 102, l: 100.4, c: 101.7, v: 12_000 },
          { t: Date.parse(requestEnd), o: 101.7, h: 102, l: 101, c: 101.2, v: 11_000 },
        ],
      },
    }),
    resolveListing: async () => aaplCtx,
  });

  const outcome = await adapter.getBars({ adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: { start: requestStart, end: requestEnd },
  });

  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  assert.deepEqual(outcome.data.bars.map((bar) => bar.ts), [new Date(inRangeBarTs).toISOString()]);
});

test("polygon adapter follows aggregate next_url pages", async () => {
  const firstPath = "/v2/aggs/ticker/AAPL/range/1/day/1700006400000/1700179200000?adjusted=true&sort=asc&limit=50000";
  const nextUrl = "https://api.polygon.io/v2/aggs/ticker/AAPL/range/1/day/next?cursor=abc";
  const fetched: string[] = [];
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async (path) => {
      fetched.push(path);
      if (path === firstPath) {
        return {
          adjusted: true,
          next_url: nextUrl,
          results: [{ t: 1_700_006_400_000, o: 100, h: 101, l: 99, c: 100.5, v: 10_000 }],
        };
      }
      if (path === nextUrl) {
        return {
          adjusted: true,
          results: [{ t: 1_700_092_800_000, o: 100.5, h: 102, l: 100.4, c: 101.7, v: 12_000 }],
        };
      }
      throw new Error(`unexpected fetch: ${path}`);
    },
    resolveListing: async () => aaplCtx,
  });

  const outcome = await adapter.getBars({ adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: {
      start: new Date(1_700_006_400_000).toISOString(),
      end: new Date(1_700_179_200_000).toISOString(),
    },
  });

  assert.deepEqual(fetched, [firstPath, nextUrl]);
  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  assert.equal(outcome.data.bars.length, 2);
});

test("polygon adapter reports unadjusted basis when provider response is unadjusted", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      "/v2/aggs/ticker/AAPL/range/1/day/1700006400000/1700092800000?adjusted=true&sort=asc&limit=50000": {
        adjusted: false,
        resultsCount: 1,
        results: [{ t: 1_700_006_400_000, o: 1, h: 1, l: 1, c: 1, v: 1 }],
      },
    }),
    resolveListing: async () => aaplCtx,
  });

  const outcome = await adapter.getBars({ adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: {
      start: new Date(1_700_006_400_000).toISOString(),
      end: new Date(1_700_092_800_000).toISOString(),
    },
  });

  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  assert.equal(outcome.data.adjustment_basis, "unadjusted");
});

test("polygon adapter does not leak vendor field names into normalized quote output", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      [SNAPSHOT_PATH]: {
        ...(aaplSnapshotPayload() as object),
        request_id: "abc-123",
        results_meta: { ratelimit_remaining: 4 },
      },
    }),
    resolveListing: async () => aaplCtx,
  });

  const outcome = await adapter.getQuote({ listing: aaplListing });
  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  const quote = outcome.data;

  for (const banned of [
    "ticker",
    "lastTrade",
    "prevDay",
    "market_status",
    "p",
    "t",
    "request_id",
    "results",
    "results_meta",
    "status",
  ]) {
    assert.equal(banned in quote, false, `vendor field "${banned}" leaked into quote`);
  }
});

test("polygon adapter classifies bar fetch failures (5xx) as unavailable", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async () => {
      throw new PolygonFetchError(502, "bad gateway");
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getBars({ adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: aaplBarRange,
  });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, true);
});

test("polygon adapter classifies a response missing the adjusted flag as unavailable", async () => {
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      "/v2/aggs/ticker/AAPL/range/1/day/1700006400000/1700092800000?adjusted=true&sort=asc&limit=50000": {
        // adjusted flag deliberately omitted — we requested adjusted=true so
        // its absence means we can't classify the basis.
        resultsCount: 1,
        results: [{ t: 1_700_006_400_000, o: 1, h: 1, l: 1, c: 1, v: 1 }],
      },
    }),
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getBars({ adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: {
      start: new Date(1_700_006_400_000).toISOString(),
      end: new Date(1_700_092_800_000).toISOString(),
    },
  });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, false);
  assert.match(outcome.detail ?? "", /missing adjusted flag/);
});

test("polygon adapter classifies an inconsistent multi-page adjusted flag as unavailable", async () => {
  const firstPath = "/v2/aggs/ticker/AAPL/range/1/day/1700006400000/1700179200000?adjusted=true&sort=asc&limit=50000";
  const nextUrl = "https://api.polygon.io/v2/aggs/ticker/AAPL/range/1/day/next?cursor=mismatch";
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: async (path) => {
      if (path === firstPath) {
        return {
          adjusted: true,
          next_url: nextUrl,
          results: [{ t: 1_700_006_400_000, o: 100, h: 101, l: 99, c: 100.5, v: 10_000 }],
        };
      }
      if (path === nextUrl) {
        return {
          adjusted: false,
          results: [{ t: 1_700_092_800_000, o: 100.5, h: 102, l: 100.4, c: 101.7, v: 12_000 }],
        };
      }
      throw new Error(`unexpected fetch: ${path}`);
    },
    resolveListing: async () => aaplCtx,
    clock: fixedClock,
  });

  const outcome = await adapter.getBars({ adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: {
      start: new Date(1_700_006_400_000).toISOString(),
      end: new Date(1_700_179_200_000).toISOString(),
    },
  });
  assert.equal(isUnavailable(outcome), true);
  if (!isUnavailable(outcome)) return;
  assert.equal(outcome.reason, "provider_error");
  assert.equal(outcome.retryable, false);
});

const NVDA_SPLITS_PATH = "/v3/reference/splits?ticker=NVDA&limit=1000";
const NVDA_SPLITS_NEXT = "https://api.polygon.io/v3/reference/splits?cursor=YXA9Mg";

function splitsFetcher(pages: Record<string, unknown>) {
  const fetched: string[] = [];
  const fetcher = async (path: string) => {
    fetched.push(path);
    if (!(path in pages)) throw new Error(`unexpected fetch: ${path}`);
    return pages[path];
  };
  return { fetched, fetcher };
}

test("polygon splits follow next_url and come back oldest first", async () => {
  const { fetched, fetcher } = splitsFetcher({
    [NVDA_SPLITS_PATH]: {
      status: "OK",
      next_url: NVDA_SPLITS_NEXT,
      results: [
        { execution_date: "2024-06-10", id: "E-2024", split_from: 1, split_to: 10, ticker: "NVDA" },
        { execution_date: "2021-07-20", id: "E-2021", split_from: 1, split_to: 4, ticker: "NVDA" },
      ],
    },
    [NVDA_SPLITS_NEXT]: {
      status: "OK",
      results: [
        { execution_date: "2021-07-20", id: "E-2021-dup", split_from: 1, split_to: 4, ticker: "NVDA" },
        { execution_date: "2007-09-11", id: "E-2007", split_from: 2, split_to: 3, ticker: "NVDA" },
      ],
    },
  });

  assert.deepEqual(await fetchPolygonSplits(fetcher, "NVDA"), [
    { execution_date: "2007-09-11", split_from: 2, split_to: 3, provider_ref: "E-2007" },
    { execution_date: "2021-07-20", split_from: 1, split_to: 4, provider_ref: "E-2021" },
    { execution_date: "2024-06-10", split_from: 1, split_to: 10, provider_ref: "E-2024" },
  ]);
  assert.deepEqual(fetched, [NVDA_SPLITS_PATH, NVDA_SPLITS_NEXT]);
});

test("polygon splits for a ticker that never split are an empty list", async () => {
  const { fetcher } = splitsFetcher({
    "/v3/reference/splits?ticker=META&limit=1000": { status: "OK", results: [] },
  });
  assert.deepEqual(await fetchPolygonSplits(fetcher, "META"), []);
});

test("polygon splits reject a malformed page or row instead of skipping it", async () => {
  const split = { execution_date: "2024-06-10", id: "E-2024", split_from: 1, split_to: 10, ticker: "NVDA" };
  const cases: Array<[unknown, RegExp]> = [
    [{ status: "ERROR", results: [] }, /splits page for NVDA is not an OK page of results/],
    [{ status: "OK" }, /splits page for NVDA is not an OK page of results/],
    [{ status: "OK", results: [{ ...split, split_from: 0 }] }, /NVDA split 2024-06-10 split_from: must be a finite positive number; received 0/],
    [{ status: "OK", results: [{ ...split, split_to: "10" }] }, /NVDA split 2024-06-10 split_to: must be a finite positive number; received 10/],
    [{ status: "OK", results: [{ ...split, execution_date: "2024-02-30" }] }, /NVDA split has execution_date 2024-02-30/],
    [{ status: "OK", results: [{ ...split, execution_date: "2024-13-01" }] }, /NVDA split has execution_date 2024-13-01/],
    [{ status: "OK", results: [{ ...split, execution_date: "2024-06-10T00:00:00Z" }] }, /NVDA split has execution_date 2024-06-10T00:00:00Z/],
    [{ status: "OK", results: [{ ...split, ticker: "NVDL" }] }, /splits for NVDA include a row for NVDL/],
    [{ status: "OK", results: [{ ...split, id: "" }] }, /NVDA split 2024-06-10 has no id/],
    [{ status: "OK", results: [split, { ...split, id: "E-other", split_to: 4 }] }, /conflicting NVDA splits on 2024-06-10/],
    // A next_url that is not a URL would otherwise end the list early, as complete.
    [{ status: "OK", results: [split], next_url: 42 }, /next_url is not a string: 42/],
  ];
  for (const [page, message] of cases) {
    const { fetcher } = splitsFetcher({ [NVDA_SPLITS_PATH]: page });
    await assert.rejects(() => fetchPolygonSplits(fetcher, "NVDA"), message);
  }
});

test("polygon adapter normalizes overnight-open 1d bar timestamps to exchange-local session start and drops forming bars", async () => {
  const start = "2026-12-04T05:00:00.000Z";
  const end = "2026-12-08T05:00:00.000Z";
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  const adapter = createPolygonAdapter({
    sourceId: POLYGON_SOURCE_ID,
    delayClass: POLYGON_DELAY_CLASS,
    fetcher: makeRouteFetcher({
      [`/v2/aggs/ticker/AAPL/range/1/day/${startMs}/${endMs}?adjusted=true&sort=asc&limit=50000`]: {
        adjusted: true,
        results: [
          { t: Date.parse("2026-12-04T05:00:00.000Z"), o: 95, h: 96, l: 94, c: 95.72, v: 1000 },
          // Monday bar stamped at Sunday 21:00 EST (02:00 UTC Monday)
          { t: Date.parse("2026-12-07T02:00:00.000Z"), o: 95.8, h: 96.5, l: 95.5, c: 96.34, v: 1100 },
          // Forming Tuesday bar stamped at Monday 21:00 EST (02:00 UTC Tuesday) — must be excluded by end = Tuesday 00:00 EST
          { t: Date.parse("2026-12-08T02:00:00.000Z"), o: 96.4, h: 97, l: 96, c: 96.9, v: 500 },
        ],
      },
    }),
    resolveListing: async () => ({ ...aaplCtx, timezone: "America/New_York" }),
  });

  const outcome = await adapter.getBars({
    adjustment_basis: "split_adjusted",
    listing: aaplListing,
    interval: "1d",
    range: { start, end },
  });
  assert.equal(isAvailable(outcome), true);
  if (!isAvailable(outcome)) return;
  assert.deepEqual(
    outcome.data.bars.map((bar) => [bar.ts, bar.close]),
    [
      ["2026-12-04T05:00:00.000Z", 95.72],
      ["2026-12-07T05:00:00.000Z", 96.34],
    ],
  );
});
