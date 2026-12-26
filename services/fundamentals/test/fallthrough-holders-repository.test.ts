import { test } from "node:test";
import assert from "node:assert/strict";
import { FundamentalsDataUnavailableError } from "../src/availability.ts";
import { createFallthroughHoldersRepository } from "../src/fallthrough-holders-repository.ts";
import { freezeInstitutionalHoldersEnvelope } from "../src/holders.ts";
import type { HoldersRepository } from "../src/holders-repository.ts";
import { SEC_INSTITUTIONAL_HOLDERS_LIMIT } from "../src/sec-holders-repository.ts";

const ISSUER_ID = "11111111-1111-4111-8111-111111111111";
const SEC_SOURCE = "22222222-2222-4222-8222-222222222222";
const DEV_SOURCE = "33333333-3333-4333-8333-333333333333";
const INSIDER_ENV = { kind: "insider", family: "holders" } as never;
const DEV_ENV = { kind: "institutional", family: "holders" } as never;

test("fallthrough serves primary when it has coverage (fallback not consulted)", async () => {
  const calls: string[] = [];
  const primary: HoldersRepository = { find: async () => { calls.push("primary"); return INSIDER_ENV; } };
  const fallback: HoldersRepository = { find: async () => { calls.push("fallback"); return DEV_ENV; } };
  const composed = createFallthroughHoldersRepository(primary, fallback);
  const result = await composed.find(ISSUER_ID, "insider");
  assert.equal(result, INSIDER_ENV);
  assert.deepEqual(calls, ["primary"]);
});

test("fallthrough falls back when primary returns null", async () => {
  const primary: HoldersRepository = { find: async () => null };
  const fallback: HoldersRepository = { find: async () => DEV_ENV };
  const composed = createFallthroughHoldersRepository(primary, fallback);
  assert.equal(await composed.find(ISSUER_ID, "institutional"), DEV_ENV);
});

test("a short SEC 13F list gives way to the fallback's whole envelope, never its rows under SEC provenance, and a full one is served as is", async () => {
  const secEnvelope = freezeInstitutionalHoldersEnvelope({
    subject: { kind: "issuer", id: ISSUER_ID },
    currency: "USD",
    as_of: "2026-03-31T00:00:00.000Z",
    source_id: SEC_SOURCE,
    provider: "sec",
    holders: [
      {
        holder_name: "Berkshire Hathaway Inc",
        shares_held: 300_000_000,
        market_value: 67_800_000_000,
        percent_of_shares_outstanding: null,
        shares_change: -100_000_000,
        filing_date: "2026-05-15",
      },
      {
        holder_name: "The Baupost Group, L.L.C.",
        shares_held: 12_000_000,
        market_value: 2_712_000_000,
        percent_of_shares_outstanding: null,
        shares_change: 1_500_000,
        filing_date: "2026-05-14",
      },
    ],
  });
  const devEnvelope = freezeInstitutionalHoldersEnvelope({
    subject: { kind: "issuer", id: ISSUER_ID },
    currency: "USD",
    as_of: "2026-05-31T12:00:00.000Z",
    source_id: DEV_SOURCE,
    provider: "yfinance",
    holders: [
      {
        holder_name: "The Vanguard Group, Inc.",
        shares_held: 1_350_000_000,
        market_value: 305_100_000_000,
        percent_of_shares_outstanding: 8.94,
        shares_change: 12_000_000,
        filing_date: "2026-03-31",
      },
      {
        holder_name: "BlackRock Inc.",
        shares_held: 1_055_000_000,
        market_value: 238_430_000_000,
        percent_of_shares_outstanding: 6.99,
        shares_change: 8_500_000,
        filing_date: "2026-03-31",
      },
      {
        holder_name: "State Street Corporation",
        shares_held: 580_000_000,
        market_value: 131_080_000_000,
        percent_of_shares_outstanding: 3.84,
        shares_change: 3_200_000,
        filing_date: "2026-03-31",
      },
      {
        holder_name: "Berkshire Hathaway, Inc.",
        shares_held: 400_000_000,
        market_value: 90_400_000_000,
        percent_of_shares_outstanding: 2.65,
        shares_change: 0,
        filing_date: "2026-03-31",
      },
      {
        holder_name: "Baupost Group, LLC (The)",
        shares_held: 10_500_000,
        market_value: 2_373_000_000,
        percent_of_shares_outstanding: 0.07,
        shares_change: 0,
        filing_date: "2026-03-31",
      },
    ],
  });

  const composed = createFallthroughHoldersRepository(
    { find: async () => secEnvelope },
    { find: async () => devEnvelope },
  );
  const result = await composed.find(ISSUER_ID, "institutional");
  assert.equal(result, devEnvelope, "the yfinance envelope, its own source_id, as_of and rows");

  const fullSec = freezeInstitutionalHoldersEnvelope({
    ...secEnvelope,
    holders: Array.from({ length: SEC_INSTITUTIONAL_HOLDERS_LIMIT }, (_, i) => ({ ...secEnvelope.holders[0]!, holder_name: `Filer ${i}`, shares_held: 1_000 + i })),
  });
  const full = createFallthroughHoldersRepository({ find: async () => fullSec }, { find: async () => devEnvelope });
  assert.equal(await full.find(ISSUER_ID, "institutional"), fullSec);

  const emptyFallback = createFallthroughHoldersRepository({ find: async () => secEnvelope }, { find: async () => ({ ...devEnvelope, holders: [] }) });
  assert.equal(await emptyFallback.find(ISSUER_ID, "institutional"), secEnvelope);
});

test("institutional fallthrough serves SEC 13F rows when fallback is unsupported or unavailable, and propagates errors when primary is null", async () => {
  const secEnvelope = freezeInstitutionalHoldersEnvelope({
    subject: { kind: "issuer", id: ISSUER_ID },
    currency: "USD",
    as_of: "2026-03-31T00:00:00.000Z",
    source_id: SEC_SOURCE,
    provider: "sec",
    holders: [
      {
        holder_name: "Pershing Square Capital Management, L.P.",
        shares_held: 25_000_000,
        market_value: 4_500_000_000,
        percent_of_shares_outstanding: null,
        shares_change: 5_000_000,
        filing_date: "2026-05-15",
      },
    ],
  });

  const withNullFallback = createFallthroughHoldersRepository(
    { find: async () => secEnvelope },
    { find: async () => null },
  );
  assert.equal(await withNullFallback.find(ISSUER_ID, "institutional"), secEnvelope);

  const unavailableFallback: HoldersRepository = {
    find: async () => {
      throw new FundamentalsDataUnavailableError("provider_error", "sidecar timeout", true);
    },
  };
  const withDownFallback = createFallthroughHoldersRepository(
    { find: async () => secEnvelope },
    unavailableFallback,
  );
  assert.equal(await withDownFallback.find(ISSUER_ID, "institutional"), secEnvelope);

  const withoutPrimary = createFallthroughHoldersRepository(
    { find: async () => null },
    unavailableFallback,
  );
  await assert.rejects(
    withoutPrimary.find(ISSUER_ID, "institutional"),
    (err: unknown) => err instanceof FundamentalsDataUnavailableError && err.reason === "provider_error",
  );
});
