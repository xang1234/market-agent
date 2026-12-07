// A balance line a later filing first states for a 10-K's balance date (#807)
// moves a fiscal year's net cash only from the cutoff that filing is read by.
// NVDA's FY2026 10-K tags 51.95B of marketable securities with a company
// concept that holds 12.89B of equity securities (ADR 0006 keeps those out),
// so FY2026 net cash is a gap until its Q1 FY2027 10-Q, filed 2026-05-20,
// states the debt securities alone: 39.065B. A line a 10-Q reports at its own
// quarter only never blocks the year's sums.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { hydrateSecIssuerLatestYears } from "../../fundamentals/src/sec-facts-repository.ts";
import type { SecCompanyFacts } from "../../fundamentals/src/sec-edgar.ts";
import { amendedFacts, balanceRecoveryFetcher, filedBy, NVDA_FACTS } from "../../fundamentals/test/sec-balance-recovery-fixture.ts";
import { buildTurnDossier, type DossierEntry, type TurnDossier } from "../src/dossier.ts";
import { loadBalanceComponentPresence, loadIssuerFacts } from "../src/dossier-loaders.ts";
import { companyRead, ok } from "./dossier-fixtures.ts";

const NVDA = "80700000-0000-4000-8000-0000000000c1";
const AMENDED = "80700000-0000-4000-8000-0000000000c2";
const QUARTER_ONLY = "80700000-0000-4000-8000-0000000000c3";
const FALLBACK_SOURCE_ID = "80700000-0000-4000-8000-0000000000c9";

test("a fiscal year's net cash reads a later filing's balance line only from the cutoff that filing is read by", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for dossier balance recovery coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-dossier-balance-recovery");
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(
    `insert into issuers (issuer_id, legal_name, cik) values ($1, 'NVIDIA CORP', '1045810'), ($2, 'Amended Corp', '807001'), ($3, 'Quarter Only Corp', '807002')`,
    [NVDA, AMENDED, QUARTER_ONLY],
  );
  const hydrate = async (issuerId: string, facts: SecCompanyFacts, completedAt: string) => assert.equal((await hydrateSecIssuerLatestYears(db, {
    issuerId,
    reads: new Map([["revenue", 2]]),
    quarters: 4,
    fetcher: balanceRecoveryFetcher(facts, completedAt),
    sourceId: FALLBACK_SOURCE_ID,
    clock: () => new Date(completedAt),
    logger: { warn: () => {} },
  })).status, "stored");
  // The year's cash, total debt and net cash, as the dossier reads them at the cutoff.
  const yearAt = async (issuerId: string, asOf: string, end: string) => {
    const read = { issuer_id: issuerId, as_of: asOf, user_id: null };
    const facts = await loadIssuerFacts(db, read);
    const presence = await loadBalanceComponentPresence(db, read);
    const dossier = buildTurnDossier({ as_of: asOf, companies: [companyRead(facts, { issuer_id: issuerId, balance_presence: ok(presence) })] });
    const years = dossier.companies[0]!.annual_financials;
    assert.equal(years.status, "ok");
    const year = years.data.find((row) => row.period_end === end);
    assert.ok(year, `no fiscal year ends ${end}`);
    const value = (id: string | undefined) => (id === undefined ? null : (entryOf(dossier, id).numeric_value ?? null));
    return { cash: value(year.values.cash), total_debt: value(year.values.total_debt), net_cash: value(year.values.net_cash) };
  };

  await t.test("NVDA FY2026: a gap before the Q1 FY2027 10-Q is read, 41.202B after", async () => {
    await hydrate(NVDA, filedBy(NVDA_FACTS, "2026-03-01"), "2026-03-01T15:00:00.000Z");
    await hydrate(NVDA, filedBy(NVDA_FACTS, "2026-06-15"), "2026-06-15T15:00:00.000Z");
    // Debt is the 0.999B current total with 7.469B noncurrent; commercial paper (0 at FY2025) sits inside the current total.
    const gap = { cash: null, total_debt: "8468000000", net_cash: null };
    assert.deepEqual(await yearAt(NVDA, "2026-04-01T00:00:00.000Z", "2026-01-25"), gap,
      "FY2025 reported marketable securities, and nothing on file states FY2026's");
    assert.deepEqual(await yearAt(NVDA, "2026-06-15T12:00:00.000Z", "2026-01-25"), gap,
      "the 10-Q was filed, but the download that read it had not completed");
    // 10.605B cash and 39.065B debt securities; the debt securities explain the absent marketable securities lines.
    assert.deepEqual(await yearAt(NVDA, "2026-06-16T00:00:00.000Z", "2026-01-25"), { cash: "49670000000", total_debt: "8468000000", net_cash: "41202000000" });
  });

  await t.test("a balance a 10-K/A first reports counts from the cutoff its download is read by", async () => {
    await hydrate(AMENDED, filedBy(amendedFacts(807001, { amendment: true }), "2026-03-01"), "2026-03-01T15:00:00.000Z");
    await hydrate(AMENDED, amendedFacts(807001, { amendment: true }), "2026-05-01T15:00:00.000Z");
    assert.deepEqual(await yearAt(AMENDED, "2026-04-20T00:00:00.000Z", "2025-12-31"), { cash: "120", total_debt: null, net_cash: null },
      "FY2024 reported commercial paper, and nothing read by then states FY2025's");
    assert.deepEqual(await yearAt(AMENDED, "2026-05-02T00:00:00.000Z", "2025-12-31"), { cash: "120", total_debt: "205", net_cash: "-85" });
  });

  await t.test("a line a 10-Q reports at its own quarter only, and the year's 10-K leaves out, never blocks the year's sums", async () => {
    await hydrate(QUARTER_ONLY, amendedFacts(807002, { amendment: false }), "2026-05-01T15:00:00.000Z");
    assert.deepEqual(await yearAt(QUARTER_ONLY, "2026-05-02T00:00:00.000Z", "2025-12-31"), { cash: "120", total_debt: "180", net_cash: "-60" });
  });
});

function entryOf(dossier: TurnDossier, id: string) {
  return dossier.entries.get(id) as Exclude<DossierEntry, { kind: "claim" }>;
}
