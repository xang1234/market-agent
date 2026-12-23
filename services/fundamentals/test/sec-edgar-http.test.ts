import assert from "node:assert/strict";
import test from "node:test";

import { isSourceNumber } from "../src/lossless-financial-json.ts";
import { createSecCompanyFactsHttpFetcher, withSecResponseCache } from "../src/sec-edgar-http.ts";
import { fetchCompanyFacts, type SecFetchResult } from "../src/sec-edgar.ts";

test("a stalled SEC request is aborted after timeoutMs", async () => {
  // Holds the event loop open as a real socket would; AbortSignal.timeout's timer does not.
  const stalled: typeof fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      const socket = setTimeout(() => {}, 60_000);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(socket);
        reject(init.signal!.reason);
      });
    });
  const fetcher = createSecCompanyFactsHttpFetcher({ userAgent: "test test@example.test", fetchImpl: stalled, timeoutMs: 20 });
  await assert.rejects(fetcher("/api/xbrl/companyfacts/CIK0000320193.json"), { name: "TimeoutError" });
});

test("companyfacts parses losslessly; a filing index and a presentation map parse natively", async () => {
  const fetcher = createSecCompanyFactsHttpFetcher({
    userAgent: "test test@example.test",
    fetchImpl: async () => new Response(JSON.stringify({ value: 12 })),
  });
  const value = async (path: string) => ((await fetcher(path)).json as { value: unknown }).value;
  assert.equal(isSourceNumber(await value("/api/xbrl/companyfacts/CIK0000320193.json")), true);
  assert.equal(isSourceNumber(await value("https://www.sec.gov/files/company_tickers.json")), true);
  assert.equal(await value("/submissions/CIK0000320193.json"), 12);
  assert.equal(await value("https://www.sec.gov/Archives/edgar/data/320193/000032019324000123/MetaLinks.json"), 12);
});

test("the response cache coalesces concurrent fetches, answers repeats within its ttl, and never holds a failure", async () => {
  let clock = 0;
  const calls: string[] = [];
  let fail = false;
  const cached = withSecResponseCache(async (path) => {
    calls.push(path);
    await new Promise((resolve) => setImmediate(resolve));
    if (fail) throw new Error("sec down");
    return { url: path, body_sha256: "", completed_at: "2026-01-01T00:00:00.000Z", json: { path } } satisfies SecFetchResult;
  }, { ttlMs: 1_000, maxEntries: 2, now: () => clock });

  const [first, second] = await Promise.all([cached("/a"), cached("/a")]);
  assert.equal(first, second);
  assert.deepEqual(calls, ["/a"], "two concurrent reads, one request");
  clock = 999;
  await cached("/a");
  assert.deepEqual(calls, ["/a"], "a repeat within the ttl is answered from the cache");
  clock = 1_000;
  await cached("/a");
  assert.deepEqual(calls, ["/a", "/a"], "an expired entry is fetched again");

  await cached("/b");
  await cached("/c");
  await cached("/a");
  assert.deepEqual(calls, ["/a", "/a", "/b", "/c", "/a"], "the oldest entry goes once maxEntries are held");

  fail = true;
  await assert.rejects(cached("/d"), /sec down/);
  fail = false;
  await cached("/d");
  assert.deepEqual(calls.slice(-2), ["/d", "/d"], "a failure is fetched again");

  // Expired entries are swept before capacity eviction so a later burst doesn't retain stale payloads.
  clock = 5_000;
  await cached("/e");
  clock = 5_500;
  await cached("/f");
  clock = 6_001;
  await cached("/g");
  assert.equal(calls.at(-1), "/g");
  await cached("/f");
  assert.deepEqual(calls.slice(-2), ["/f", "/g"], "/e was swept on expiry so /f stayed cached");
});

// #961: SEC serves fy 0 on some points from old 8-Ks and 10-Qs (ECL, LHX, MCHP, BAX), which failed the whole issuer.
test("a companyfacts point with a fiscal year out of range is dropped, and the issuer's other points kept", async () => {
  const point = (fy: number, end: string) => `{"end":"${end}","val":5,"accn":"0000031462-20-000001","fy":${fy},"fp":"FY","form":"8-K","filed":"2020-09-25"}`;
  const fetcher = createSecCompanyFactsHttpFetcher({
    userAgent: "test test@example.test",
    fetchImpl: async () => new Response(`{"cik":31462,"entityName":"Example","facts":{"us-gaap":{"AccountsPayableCurrent":{"label":"","description":"","units":{"USD":[${point(0, "2020-06-30")},${point(2024, "2024-12-31")}]}}}}}`),
  });
  const { facts } = await fetchCompanyFacts(fetcher, 31462);
  assert.deepEqual(facts.facts["us-gaap"]!.AccountsPayableCurrent!.units.USD!.map((value) => [value.end, value.fy]), [["2024-12-31", 2024]]);
});
