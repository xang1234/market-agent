import assert from "node:assert/strict";
import test from "node:test";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { FundamentalsDataUnavailableError } from "../src/availability.ts";
import {
  captureConsensus,
  FINVIZ_PACE_MS,
  hydrateIssuerConsensus,
  pacedConsensusSidecar,
  type ConsensusSidecar,
} from "../src/consensus-capture.ts";
import type { SidecarEnvelope } from "../src/dev-provider-sidecar.ts";

const AVAILABLE: SidecarEnvelope = { status: "available", data: { cells: [] } };
const REFUSED: SidecarEnvelope = { status: "unavailable", reason: "rate_limited", retryable: true, detail: "finviz: HTTP 429" };

// A clock whose sleep moves it on, and a sidecar that records when each request reached it.
function harness(answer: (ticker: string) => Promise<SidecarEnvelope>) {
  let clock = 1_000_000;
  const sent: Array<[ticker: string, at: number]> = [];
  const sidecar: ConsensusSidecar = async ({ ticker }) => {
    sent.push([ticker, clock]);
    return answer(ticker);
  };
  const paced = pacedConsensusSidecar(sidecar, { now: () => clock, sleep: async (ms) => { clock += ms; } });
  return { paced, sent, advance: (ms: number) => { clock += ms; } };
}

test("turns at once send their Finviz requests one at a time, FINVIZ_PACE_MS apart (#876)", async () => {
  const { paced, sent } = harness(async () => AVAILABLE);
  const answers = await Promise.all(["AAA", "BBB", "CCC"].map((ticker) => paced({ ticker, mic: "XNAS" })));
  assert.deepEqual(answers, [AVAILABLE, AVAILABLE, AVAILABLE]);
  assert.deepEqual(sent, [["AAA", 1_000_000], ["BBB", 1_000_000 + FINVIZ_PACE_MS], ["CCC", 1_000_000 + 2 * FINVIZ_PACE_MS]]);
});

test("once Finviz refuses a request, none is sent for fifteen minutes: each answers rate_limited at once (#876)", async () => {
  for (const refusal of [async () => REFUSED, async () => { throw new FundamentalsDataUnavailableError("rate_limited", "finviz: HTTP 403", true); }]) {
    let refuse = true;
    const { paced, sent, advance } = harness(async () => (refuse ? refusal() : AVAILABLE));
    await paced({ ticker: "AAA", mic: "XNAS" }).catch(() => {});
    refuse = false;
    await assert.rejects(paced({ ticker: "BBB", mic: "XNAS" }), (error: unknown) => error instanceof FundamentalsDataUnavailableError && error.reason === "rate_limited");
    advance(15 * 60_000 - 1);
    await assert.rejects(paced({ ticker: "BBB", mic: "XNAS" }));
    assert.deepEqual(sent.map(([ticker]) => ticker), ["AAA"], "nothing reaches Finviz while held");
    advance(1);
    assert.deepEqual(await paced({ ticker: "BBB", mic: "XNAS" }), AVAILABLE);
    assert.deepEqual(sent.map(([ticker]) => ticker), ["AAA", "BBB"]);
  }
});

test("a request that fails otherwise neither holds the rest nor stops the queue (#876)", async () => {
  const { paced, sent } = harness(async (ticker) => {
    if (ticker === "AAA") throw new FundamentalsDataUnavailableError("provider_error", "sidecar down", true);
    return AVAILABLE;
  });
  const [first, second] = await Promise.allSettled([paced({ ticker: "AAA", mic: "XNAS" }), paced({ ticker: "BBB", mic: "XNAS" })]);
  assert.equal(first.status, "rejected");
  assert.deepEqual(second, { status: "fulfilled", value: AVAILABLE });
  assert.deepEqual(sent.map(([ticker]) => ticker), ["AAA", "BBB"]);
});

test("dual-class issuers select one canonical primary US listing regardless of row order, while multi-issuer tickers stay rejected", async () => {
  const SAMPLE_CELLS = [
    { field_key: "target_price", raw_label: "Target Price", raw_value: "210.00", value: "210.00", unit: "usd", period: null },
  ];
  type FakeListingRow = {
    issuer_id: string;
    listing_id: string;
    ticker: string;
    mic: string;
    asset_type: string;
    share_class: string | null;
  };
  const GOOG_ISSUER = "10000000-0000-4000-8000-000000000001";
  const BRK_ISSUER = "10000000-0000-4000-8000-000000000002";
  const FOX_ISSUER = "10000000-0000-4000-8000-000000000003";
  const ADR_ISSUER = "10000000-0000-4000-8000-000000000004";
  const DUP_A = "10000000-0000-4000-8000-000000000005";
  const DUP_B = "10000000-0000-4000-8000-000000000006";

  const baseListings: FakeListingRow[] = [
    { issuer_id: GOOG_ISSUER, listing_id: "20000000-0000-4000-8000-000000000001", ticker: "GOOG", mic: "XNAS", asset_type: "common_stock", share_class: "Class C" },
    { issuer_id: GOOG_ISSUER, listing_id: "20000000-0000-4000-8000-000000000002", ticker: "GOOGL", mic: "XNAS", asset_type: "common_stock", share_class: "Class A" },
    { issuer_id: BRK_ISSUER, listing_id: "20000000-0000-4000-8000-000000000003", ticker: "BRK.B", mic: "XNYS", asset_type: "common_stock", share_class: null },
    { issuer_id: BRK_ISSUER, listing_id: "20000000-0000-4000-8000-000000000004", ticker: "BRK.A", mic: "XNYS", asset_type: "common_stock", share_class: null },
    { issuer_id: FOX_ISSUER, listing_id: "20000000-0000-4000-8000-000000000005", ticker: "FOXA", mic: "XNAS", asset_type: "common_stock", share_class: null },
    { issuer_id: FOX_ISSUER, listing_id: "20000000-0000-4000-8000-000000000006", ticker: "FOX", mic: "XNAS", asset_type: "common_stock", share_class: null },
    { issuer_id: ADR_ISSUER, listing_id: "20000000-0000-4000-8000-000000000007", ticker: "ACMEY", mic: "XNYS", asset_type: "adr", share_class: null },
    { issuer_id: ADR_ISSUER, listing_id: "20000000-0000-4000-8000-000000000008", ticker: "ACME", mic: "XNAS", asset_type: "common_stock", share_class: null },
    { issuer_id: DUP_A, listing_id: "20000000-0000-4000-8000-000000000009", ticker: "DUP", mic: "XNAS", asset_type: "common_stock", share_class: null },
    { issuer_id: DUP_B, listing_id: "20000000-0000-4000-8000-000000000010", ticker: "DUP", mic: "XNYS", asset_type: "common_stock", share_class: null },
  ];

  const fakeDb = (rows: ReadonlyArray<FakeListingRow>) => {
    const written: Array<{ issuer_id: string; listing_id: string }> = [];
    const db: QueryExecutor = {
      async query(text: string, values?: unknown[]) {
        if (text.includes("from listings")) {
          const targetIssuer = (values?.[1] as string | null) ?? null;
          if (!targetIssuer) return { rows: [...rows] } as never;
          const ownTickers = new Set(rows.filter((r) => r.issuer_id === targetIssuer).map((r) => r.ticker));
          return { rows: rows.filter((r) => r.issuer_id === targetIssuer || ownTickers.has(r.ticker)) } as never;
        }
        if (text.includes("from facts")) return { rows: [] } as never;
        if (text.includes("insert into consensus_captures")) {
          written.push({ issuer_id: String(values?.[0]), listing_id: String(values?.[1]) });
          return { rows: [{ capture_id: `cap-${written.length}` }] } as never;
        }
        throw new Error(`unexpected query: ${text}`);
      },
    };
    return { db, written };
  };

  for (const rows of [baseListings, [...baseListings].reverse()]) {
    const { db, written } = fakeDb(rows);
    const fetched: string[] = [];
    const errors: string[] = [];
    const sidecar: ConsensusSidecar = async ({ ticker, mic }) => {
      fetched.push(`${ticker}:${mic}`);
      return { status: "available", data: { cells: SAMPLE_CELLS } };
    };
    const outcome = await captureConsensus(db, sidecar, {
      tickers: null,
      now: () => new Date("2026-11-09T06:00:00Z"),
      sleep: async () => {},
      log: { log: () => {}, warn: () => {}, error: (msg: string) => errors.push(msg) },
    });
    assert.deepEqual(fetched, ["ACME:XNAS", "BRK.A:XNYS", "FOX:XNAS", "GOOGL:XNAS"]);
    assert.deepEqual(outcome, { inserted: 4, failures: 1, blocked: false });
    assert.equal(errors.length, 1);
    assert.match(errors[0]!, /^DUP: active US listings belong to more than one issuer/);
    assert.deepEqual(written.map((w) => w.listing_id), [
      "20000000-0000-4000-8000-000000000008",
      "20000000-0000-4000-8000-000000000004",
      "20000000-0000-4000-8000-000000000006",
      "20000000-0000-4000-8000-000000000002",
    ]);

    const bySecondary: string[] = [];
    const { db: db2 } = fakeDb(rows);
    const secondaryOutcome = await captureConsensus(
      db2,
      async ({ ticker, mic }) => {
        bySecondary.push(`${ticker}:${mic}`);
        return { status: "available", data: { cells: SAMPLE_CELLS } };
      },
      {
        tickers: ["GOOG", "BRK.B", "BRK.A"],
        now: () => new Date("2026-11-09T06:00:00Z"),
        sleep: async () => {},
        log: { log: () => {}, warn: () => {}, error: () => {} },
      },
    );
    assert.deepEqual(bySecondary, ["BRK.A:XNYS", "GOOGL:XNAS"]);
    assert.deepEqual(secondaryOutcome, { inserted: 2, failures: 0, blocked: false });

    const hydratedTickers: string[] = [];
    const { db: db3 } = fakeDb(rows);
    const hydrated = await hydrateIssuerConsensus(
      db3,
      async ({ ticker }) => {
        hydratedTickers.push(ticker);
        return { status: "available", data: { cells: SAMPLE_CELLS } };
      },
      { issuerId: GOOG_ISSUER, now: () => new Date("2026-11-09T06:00:00Z") },
    );
    assert.equal(hydrated.status, "stored");
    assert.deepEqual(hydratedTickers, ["GOOGL"]);
  }
});
