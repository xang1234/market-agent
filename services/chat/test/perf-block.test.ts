import assert from "node:assert/strict";
import test from "node:test";

import { loadPerfComparisonBlocks, loadPricePerformance, perfDisclosureBlocks, priceFigures, type SealedPriceRange } from "../src/perf-block.ts";
import { fakeQuery } from "./fake-query.ts";

const SNAPSHOT_ID = "11111111-1111-4111-a111-111111111111";
const AS_OF = "2026-09-01T00:00:00.000Z";
const MARKET_SOURCE = "00000000-0000-4000-a000-000000000009";

function range(ticker: string, listingId: string, closes: number[], start = "2026-08-22T00:00:00.000Z"): SealedPriceRange {
  return {
    listing_id: listingId,
    label: ticker,
    bar_range_id: `b${listingId.slice(1)}`,
    source_id: MARKET_SOURCE,
    interval: "1d",
    adjustment_basis: "split_and_div_adjusted",
    delay_class: "eod",
    range_start: start,
    range_end: AS_OF,
    as_of: AS_OF,
    currency: "USD",
    bars: closes.map((close, index) => ({ ts: `2026-08-${String(22 + index).padStart(2, "0")}T00:00:00.000Z`, close })),
  };
}

const NVDA = range("NVDA", "62000000-0000-4000-8000-000000000001", [100, 110, 121]);
const AMD = range("AMD", "62000000-0000-4000-8000-000000000002", [50, 45, 55]);

function storedRow(r: SealedPriceRange) {
  return {
    bar_range_id: r.bar_range_id,
    listing_id: r.listing_id,
    ticker: r.label,
    adjustment_basis: r.adjustment_basis,
    source_id: r.source_id,
    delay_class: r.delay_class,
    range_start: r.range_start,
    range_end: r.range_end,
    as_of: r.as_of,
    currency: r.currency,
    bars: r.bars,
  };
}

const LISTINGS = [{ id: NVDA.listing_id, label: "NVDA" }, { id: AMD.listing_id, label: "AMD" }];

const ytdBar = (date: string, close: number) => ({
  ts: `${date}T${date >= "2026-03-08" ? "04" : "05"}:00:00.000Z`,
  close,
});
function ytdRow(r: SealedPriceRange, bars: Array<{ ts: string; close: number }>) {
  return { ...storedRow(r), adjustment_basis: "split_adjusted", range_start: "2025-12-01T05:00:00.000Z", bars };
}
function ytdDb(rangeRows: Array<Record<string, unknown>>, seen: Array<{ text: string; values?: unknown[] }> = []) {
  return {
    query: fakeQuery((text, values) => {
      seen.push({ text, values });
      if (text.includes("from listings")) {
        return { rows: LISTINGS.map((listing) => ({ listing_id: listing.id, timezone: "America/New_York" })) };
      }
      return { rows: rangeRows };
    }),
  };
}
const asBasis = <T extends { bar_range_id: string }>(row: T, adjustment_basis: string): T =>
  ({ ...row, adjustment_basis, bar_range_id: `${row.bar_range_id.slice(0, -1)}${adjustment_basis.length % 10}` });

const NVDA_YTD = [ytdBar("2025-12-31", 100), ytdBar("2026-01-02", 110), ytdBar("2026-08-31", 121)];
const AMD_YTD = [ytdBar("2025-12-31", 50), ytdBar("2026-01-02", 45), ytdBar("2026-08-31", 55)];
const chartOf = (rows: Array<Record<string, unknown>> = [ytdRow(NVDA, NVDA_YTD), ytdRow(AMD, AMD_YTD)], listings = LISTINGS) =>
  loadPerfComparisonBlocks(ytdDb(rows), { listings, snapshotId: SNAPSHOT_ID, asOf: AS_OF });

test("builds a percent-return comparison from sealed daily bars, one series per company", async () => {
  const [block] = await chartOf();
  assert.equal(block?.kind, "perf_comparison");
  assert.equal(block.normalization, "pct_return");
  assert.equal(block.basis, "split_adjusted");
  assert.deepEqual(block.subject_labels, ["NVDA", "AMD"]);
  assert.deepEqual(block.subject_refs, [
    { kind: "listing", id: NVDA.listing_id },
    { kind: "listing", id: AMD.listing_id },
  ]);
  const series = block.series as Array<{ name: string; unit: string; points: Array<{ x: string; y: number }> }>;
  assert.deepEqual(series.map((s) => s.name), ["NVDA", "AMD"]);
  assert.equal(series[0].unit, "%");
  assert.deepEqual(series[0].points.map((p) => p.x), ["2025-12-31", "2026-01-02", "2026-08-31"]);
  assert.deepEqual(series[0].points.map((p) => Number(p.y.toFixed(6))), [0, 10, 21]);
  assert.deepEqual(series[1].points.map((p) => Number(p.y.toFixed(6))), [0, -10, 10]);
});

test("every series is sealed: a spec pins the stored bar range, its source, basis, normalization and delay class, and the block cites it", async () => {
  const [block] = await chartOf();
  const specs = block!.provenance_series_specs as Array<Record<string, unknown>>;
  const seriesRefs = (block!.data_ref as { params: { series_refs: string[] } }).params.series_refs;
  assert.equal(specs.length, 2);
  assert.deepEqual(specs.map((spec) => spec.series_ref), seriesRefs);
  assert.equal(specs[0].bar_range_id, NVDA.bar_range_id);
  assert.equal(specs[0].listing_id, NVDA.listing_id);
  assert.equal(specs[0].source_id, MARKET_SOURCE);
  assert.ok(specs.every((spec) => spec.adjustment_basis === "split_adjusted" && spec.normalization === "pct_return"));
  assert.deepEqual(specs.map((spec) => spec.delay_class), ["eod", "eod"]);
  for (const ref of seriesRefs) assert.match(ref, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepEqual(block!.source_refs, [MARKET_SOURCE]);
  assert.equal((block!.data_ref as { kind: string }).kind, "perf_comparison");
});

// #826: a close in one currency never verifies a figure in another.
test("a line's last close names its range's currency; its return names none", async () => {
  const [block] = await chartOf();
  const quantities = priceFigures(block!, "ytd").map((figure) => figure.quantity);
  assert.deepEqual(quantities.map((quantity) => [quantity?.kind, quantity?.currency]), [["fraction", undefined], ["amount", "USD"], ["fraction", undefined], ["amount", "USD"]]);
});

test("fewer than two companies means no chart", async () => {
  assert.deepEqual(await chartOf(undefined, LISTINGS.slice(0, 1)), []);
});

test("a failed price read omits only the chart", async () => {
  const db = { query: fakeQuery(() => { throw new Error("market cache unavailable"); }) };
  const blocks = await loadPerfComparisonBlocks(db, { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: AS_OF });
  assert.deepEqual(blocks, []);
});

test("end-of-day prices come with the pricing disclosure the verifier requires, covering each series", async () => {
  const [block, disclosure] = await chartOf();
  assert.deepEqual(perfDisclosureBlocks(block!), [disclosure]);
  assert.equal(disclosure?.kind, "disclosure");
  assert.equal(disclosure.snapshot_id, SNAPSHOT_ID);
  assert.deepEqual(disclosure.source_refs, [MARKET_SOURCE]);
  assert.match(JSON.stringify(disclosure.items), /end[- ]of[- ]day|EOD/i);
});

test("lines use only the sessions every company has, and the window says how many it skipped", async () => {
  const [block] = await chartOf([ytdRow(NVDA, NVDA_YTD), ytdRow(AMD, [AMD_YTD[0]!, AMD_YTD[2]!])]);
  const series = block!.series as Array<{ points: Array<{ x: string; y: number }> }>;
  for (const line of series) assert.deepEqual(line.points.map((p) => p.x), ["2025-12-31", "2026-08-31"]);
  assert.equal(block!.default_range, "YTD 2026: 2025-12-31 close to 2026-08-31 close; 1 session not every company traded skipped");
});

test("a stale stored range is disclosed as of its own timestamp, not the answer time", async () => {
  const older = "2026-08-31T20:00:00.000Z";
  const [block, disclosure] = await chartOf([
    { ...ytdRow(NVDA, NVDA_YTD), as_of: "2026-08-31T21:00:00.000Z" },
    { ...ytdRow(AMD, AMD_YTD), as_of: older },
  ]);
  assert.equal(block!.as_of, older);
  const text = JSON.stringify(disclosure!.items);
  assert.ok(text.includes(older), text);
  assert.ok(!text.includes(AS_OF), text);
});

test("only ranges stored by the turn's cutoff are selected, so a mid-turn refresh cannot seal later prices", async () => {
  const seen: Array<{ text: string; values?: unknown[] }> = [];
  await loadPerfComparisonBlocks(ytdDb([], seen), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: AS_OF });
  const ranges = seen.find((query) => query.text.includes("market_bar_ranges"))!;
  assert.match(ranges.text, /as_of <= \$4::timestamptz/);
  assert.equal(ranges.values?.[3], AS_OF);
});

test("range metadata and its bars are read in one statement, so a concurrent refresh cannot mix them", async () => {
  const seen: Array<{ text: string }> = [];
  const [chart] = await loadPerfComparisonBlocks(ytdDb([ytdRow(NVDA, NVDA_YTD), ytdRow(AMD, AMD_YTD)], seen), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: AS_OF });
  assert.equal(seen.filter((query) => query.text.includes("market_bar_ranges")).length, 1);
  assert.equal(chart?.kind, "perf_comparison");
});

test("each line is labelled with its listing's stored ticker, not the turn's display label, as the seal checks (#316)", async () => {
  const [chart] = await chartOf(undefined, [{ id: NVDA.listing_id, label: "NVIDIA Corporation" }, { id: AMD.listing_id, label: "Advanced Micro Devices" }]);
  assert.deepEqual(chart?.subject_labels, ["NVDA", "AMD"]);
  assert.deepEqual((chart?.series as Array<{ name: string }>).map((line) => line.name), ["NVDA", "AMD"]);
});

test("each sealed series pins a digest of the stored bars, so a later refresh of the same range is detectable", async () => {
  const [block] = await chartOf();
  const [refreshed] = await chartOf([ytdRow(NVDA, NVDA_YTD), ytdRow(AMD, AMD_YTD.map((bar) => ({ ...bar, close: bar.close + 1 })))]);
  const digests = (b: typeof block) => (b?.provenance_series_specs as Array<{ bars_sha256: string }>).map((spec) => spec.bars_sha256);
  for (const digest of digests(block)) assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(digests(block)[0], digests(refreshed)[0]);
  assert.notEqual(digests(block)[1], digests(refreshed)[1]);
});

test("prices on one basis are charted on it; split-adjusted returns say they exclude dividends (#191)", async () => {
  const seen: Array<{ text: string; values?: unknown[] }> = [];
  const rows = [ytdRow(NVDA, NVDA_YTD), ytdRow(AMD, AMD_YTD)].flatMap((row) => [row, asBasis(row, "split_and_div_adjusted")]);
  const [chart, disclosure] = await loadPerfComparisonBlocks(ytdDb(rows, seen), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: AS_OF });
  assert.equal(chart?.kind, "perf_comparison");
  assert.equal(chart.basis, "split_adjusted", "split-adjusted first when every company has both");
  assert.equal(chart.title, "Price return YTD 2026 (split-adjusted, excluding dividends)");
  const specs = chart.provenance_series_specs as Array<{ adjustment_basis: string }>;
  assert.ok(specs.every((spec) => spec.adjustment_basis === "split_adjusted"));
  assert.match((disclosure?.items as string[]).join(" "), /dividends are not included/);
  // Polygon ranges stored under the old dividend-adjusted label are never read.
  const ranges = seen.find((query) => query.text.includes("market_bar_ranges"))!;
  assert.match(ranges.text, /not \(r\.source_id = '00000000-0000-4000-a000-000000000009'::uuid and r\.adjustment_basis = 'split_and_div_adjusted'\)/);
  assert.match(ranges.text, /s\.user_id is null or \(\$6::uuid is not null and s\.user_id = \$6::uuid\)/);
  assert.equal(ranges.values?.[5], null);
});

test("companies whose prices share no basis get a named gap instead of a chart (#191)", async () => {
  const blocks = await chartOf([ytdRow(NVDA, NVDA_YTD), asBasis(ytdRow(AMD, AMD_YTD), "split_and_div_adjusted")]);
  assert.deepEqual(blocks.map((block) => block.kind), ["rich_text"]);
  assert.equal(
    (blocks[0].segments as Array<{ text: string }>)[0].text,
    "Price performance is not shown: the stored prices are on different bases (NVDA's are split-adjusted only; AMD's are split- and dividend-adjusted), so their returns would not be comparable.",
  );
});

test("a YTD request charts from the last close before January 1 to the latest common session (#192)", async () => {
  const seen: Array<{ text: string; values?: unknown[] }> = [];
  const nvda = [ytdBar("2025-12-31", 100), ytdBar("2026-01-02", 110), ytdBar("2026-08-31", 120)];
  const amd = [ytdBar("2025-12-31", 50), ytdBar("2026-01-02", 45), ytdBar("2026-08-31", 60)];
  const [chart, disclosure] = await loadPerfComparisonBlocks(
    ytdDb([ytdRow(NVDA, nvda), ytdRow(AMD, amd)], seen),
    { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: AS_OF },
  );
  assert.equal(chart?.kind, "perf_comparison");
  assert.equal(chart.title, "Price return YTD 2026 (split-adjusted, excluding dividends)");
  assert.equal(chart.default_range, "YTD 2026: 2025-12-31 close to 2026-08-31 close");
  const series = chart.series as Array<{ name: string; points: Array<{ x: string; y: number }> }>;
  assert.deepEqual(series[0].points.map((point) => point.x), ["2025-12-31", "2026-01-02", "2026-08-31"]);
  assert.equal(series[0].points.at(-1)?.y, 20, "from the 100 baseline, not the 110 January close");
  assert.equal(series[1].points.at(-1)?.y, 20);
  const specs = chart.provenance_series_specs as Array<{ window: unknown; bars_sha256: string }>;
  assert.deepEqual(specs[0].window, { kind: "ytd", year: 2026, baseline_date: "2025-12-31", end_date: "2026-08-31" });
  assert.equal(disclosure?.kind, "disclosure");
  // Only ranges reaching back over the year-end are read: by the start of Dec 25
  // UTC, so a New York range from Dec 24 (05:00Z) qualifies.
  const rangesQuery = seen.find((query) => query.text.includes("market_bar_ranges"))!;
  assert.equal(rangesQuery.values?.[4], "2025-12-25T00:00:00.000Z");
});

// AMD's only stored range starts after the year-end.
const amdSince = (month: string) => ({ ...ytdRow(AMD, [ytdBar(`2026-${month}-02`, 50), ytdBar("2026-08-31", 55)]), range_start: `2026-${month}-01T04:00:00.000Z` });

test("a YTD request that can't be met is a named gap, not a shorter window (#192)", async () => {
  const blocks = await loadPerfComparisonBlocks(
    ytdDb([ytdRow(NVDA, [ytdBar("2025-12-31", 100), ytdBar("2026-08-31", 120)]), amdSince("03")]),
    { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: AS_OF },
  );
  assert.deepEqual(blocks.map((block) => block.kind), ["rich_text"]);
  assert.equal(
    (blocks[0].segments as Array<{ text: string }>)[0].text,
    "Year-to-date price performance is not shown: AMD has no prices from before 2026.",
  );
});

test("the YTD gap names the company without pre-year prices, whatever basis the others have (#192)", async () => {
  // NVDA's only range is dividend-adjusted; AMD has none from before the year.
  const nvda = { ...ytdRow(NVDA, [ytdBar("2025-12-31", 100), ytdBar("2026-08-31", 120)]), adjustment_basis: "split_and_div_adjusted" };
  const blocks = await loadPerfComparisonBlocks(ytdDb([nvda, amdSince("03")]), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: AS_OF });
  assert.equal(
    (blocks[0].segments as Array<{ text: string }>)[0].text,
    "Year-to-date price performance is not shown: AMD has no prices from before 2026.",
  );
});

test("exchanges in different calendar years at the cutoff are a YTD gap before any range is read (#192)", async () => {
  const seen: Array<{ text: string; values?: unknown[] }> = [];
  const db = {
    query: fakeQuery((text, values) => {
      seen.push({ text, values });
      // At 01:00Z on Jan 1, New York is still in 2025 and Tokyo is in 2026.
      return { rows: [{ listing_id: NVDA.listing_id, timezone: "America/New_York" }, { listing_id: AMD.listing_id, timezone: "Asia/Tokyo" }] };
    }),
  };
  const blocks = await loadPerfComparisonBlocks(db, { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: "2026-01-01T01:00:00.000Z" });
  assert.equal(
    (blocks[0].segments as Array<{ text: string }>)[0].text,
    "Year-to-date price performance is not shown: the companies' exchanges are in different calendar years at the cutoff.",
  );
  assert.ok(seen.every((query) => !query.text.includes("market_bar_ranges")));
});

// #256: cached ranges that stopped in May, stored on May 30.
function staleYtdRows(basis = "split_adjusted") {
  const stale = (r: SealedPriceRange, closes: [number, number]) => ({
    ...ytdRow(r, [ytdBar("2025-12-31", closes[0]), ytdBar("2026-05-29", closes[1])]),
    adjustment_basis: basis,
    as_of: "2026-05-30T04:00:00.000Z",
  });
  return [stale(NVDA, [100, 120]), stale(AMD, [50, 60])];
}
const CURRENT_CUTOFF = "2026-10-06T16:00:00.000Z"; // Tuesday noon in New York

test("a current YTD request whose cached prices stopped months ago is a named gap, not a chart (#256)", async () => {
  const blocks = await loadPerfComparisonBlocks(ytdDb(staleYtdRows()), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: CURRENT_CUTOFF });
  assert.deepEqual(blocks.map((block) => block.kind), ["rich_text"], "no chart, so no stale return reaches the narrative");
  assert.equal(
    (blocks[0].segments as Array<{ text: string }>)[0].text,
    "Year-to-date price performance is not shown: the latest close every company has is 2026-05-29, too old to be current at the 2026-10-06 cutoff.",
  );
});

test("the same cached prices chart at a cutoff they are current for, not judged against today (#256)", async () => {
  // Saturday May 30: Friday May 29 is the last completed session.
  const [chart] = await loadPerfComparisonBlocks(ytdDb(staleYtdRows()), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: "2026-05-30T16:00:00.000Z" });
  assert.equal(chart?.kind, "perf_comparison");
  assert.equal(chart.default_range, "YTD 2026: 2025-12-31 close to 2026-05-29 close");
});

test("a window ending before a long weekend is still current (#256)", async () => {
  // Tuesday after Labor Day (Monday Sep 7, 2026), before the close: Friday is the latest session.
  const rows = [NVDA, AMD].map((r, i) => ytdRow(r, [ytdBar("2025-12-31", 100 + i), ytdBar("2026-09-04", 120 + i)]));
  const [chart] = await loadPerfComparisonBlocks(ytdDb(rows), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: "2026-09-08T14:00:00.000Z" });
  assert.equal(chart?.kind, "perf_comparison");
  assert.equal(chart.default_range, "YTD 2026: 2025-12-31 close to 2026-09-04 close");
});

test("a stale basis gives way to a current one every company has (#256)", async () => {
  const current = [NVDA, AMD].map((r, i) => ({
    ...ytdRow(r, [ytdBar("2025-12-31", 100 + i), ytdBar("2026-10-05", 130 + i)]),
    adjustment_basis: "split_and_div_adjusted",
  }));
  const [chart] = await loadPerfComparisonBlocks(ytdDb([...staleYtdRows(), ...current]), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: CURRENT_CUTOFF });
  assert.equal(chart?.kind, "perf_comparison");
  assert.equal(chart.basis, "split_and_div_adjusted");
  assert.equal(chart.default_range, "YTD 2026: 2025-12-31 close to 2026-10-05 close");
});

test("a frozen dataset charts its stored YTD window whatever its age (#256)", async () => {
  const [chart] = await loadPerfComparisonBlocks(ytdDb(staleYtdRows()), { listings: LISTINGS, snapshotId: SNAPSHOT_ID, asOf: CURRENT_CUTOFF, frozenPrices: true });
  assert.equal(chart?.kind, "perf_comparison");
  assert.equal(chart.default_range, "YTD 2026: 2025-12-31 close to 2026-05-29 close");
});

test("one company's week to date is charted from the prior week's last close, its spec pinning the close it ends on (#678)", async () => {
  // Tuesday Nov 17, 2026 at 00:51 New York: the week began Monday Nov 16.
  const asOf = "2026-11-17T05:51:00.000Z";
  const week = [ytdBar("2026-11-12", 98), { ts: "2026-11-13T05:00:00.000Z", close: 100 }, { ts: "2026-11-16T05:00:00.000Z", close: 103.5 }];
  const seen: Array<{ text: string; values?: unknown[] }> = [];
  const chart = await loadPricePerformance(ytdDb([ytdRow(NVDA, week)], seen), { listings: LISTINGS.slice(0, 1), snapshotId: SNAPSHOT_ID, asOf, period: "week", scope: "w:" });
  assert.equal(chart?.kind, "perf_comparison");
  assert.equal(chart.title, "Price return, week to date (split-adjusted, excluding dividends)");
  assert.equal(chart.default_range, "Week to date: 2026-11-13 close to 2026-11-16 close");
  const [spec] = chart.provenance_series_specs as Array<Record<string, unknown>>;
  assert.deepEqual([spec!.window, spec!.end_close, spec!.currency], [{ kind: "window", period: "week", start: "2026-11-16", baseline_date: "2026-11-13", end_date: "2026-11-16" }, 103.5, "USD"]);
  assert.notEqual(chart.id, (await chartOf())[0]!.id, "a scoped chart's id is its own");
  // The range must reach back over the close before Monday: from Nov 9 UTC.
  assert.equal(seen.find((query) => query.text.includes("market_bar_ranges"))!.values?.[4], "2026-11-09T00:00:00.000Z");
});

test("a company with no prices before the period, or none at all, is a note saying so, never an empty chart (#678)", async () => {
  const noteOf = async (rows: Array<Record<string, unknown>>) => {
    const block = await loadPricePerformance(ytdDb(rows), { listings: LISTINGS.slice(0, 1), snapshotId: SNAPSHOT_ID, asOf: "2026-11-17T05:51:00.000Z", period: "week", scope: "w:" });
    return [[block.kind, (block.segments as Array<{ text: string }>)[0]!.text]];
  };
  const onFile = "Week-to-date price performance is not shown: NVDA has no daily prices on file.";
  assert.deepEqual(await noteOf([]), [["rich_text", onFile]], "no range stored");
  // The provider answered with no bars: the range is stored empty.
  assert.deepEqual(await noteOf([ytdRow(NVDA, [])]), [["rich_text", onFile]]);
  const sinceMonday = { ...ytdRow(NVDA, [{ ts: "2026-11-16T05:00:00.000Z", close: 103.5 }]), range_start: "2026-11-16T05:00:00.000Z" };
  assert.deepEqual(await noteOf([sinceMonday]), [["rich_text", "Week-to-date price performance is not shown: NVDA has no prices from before 2026-11-16."]]);
});

test("a week to date that stops days before the last completed session is a gap, never a shorter week (#678)", async () => {
  // Saturday Nov 21 at noon New York: Friday Nov 20 is the last completed session, but the stored bars stop on Monday.
  const week = [{ ts: "2026-11-13T05:00:00.000Z", close: 100 }, { ts: "2026-11-16T05:00:00.000Z", close: 103.5 }];
  const block = await loadPricePerformance(ytdDb([ytdRow(NVDA, week)]), { listings: LISTINGS.slice(0, 1), snapshotId: SNAPSHOT_ID, asOf: "2026-11-21T17:00:00.000Z", period: "week", scope: "w:" });
  assert.deepEqual([block.kind, (block.segments as Array<{ text: string }>)[0]!.text], [
    "rich_text",
    "Week-to-date price performance is not shown: the latest close every company has is 2026-11-16, too old to be current at the 2026-11-21 cutoff.",
  ]);
});
