import assert from "node:assert/strict";
import test from "node:test";
import { FundamentalsDataUnavailableError } from "../src/availability.ts";
import { FINVIZ_PACE_MS, pacedConsensusSidecar, type ConsensusSidecar } from "../src/consensus-capture.ts";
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
