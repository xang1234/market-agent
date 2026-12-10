// IBM's FY2024 total debt summed its 5.089B of short-term debt, the 5.059B of
// current maturities that line holds, and its long-term debt: 60.032B (#890).
// Its FY2025 10-K's balance sheet has a 2024-12-31 column, read from the one
// index a cold fetch reads for that 10-K, so FY2024's total debt is withheld
// while FY2025's 61.260B certifies.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { hydrateSecIssuerLatestYears } from "../../fundamentals/src/sec-facts-repository.ts";
import type { SecEdgarFetcher } from "../../fundamentals/src/sec-edgar.ts";
import { secFetched } from "../../fundamentals/test/fakes.ts";
import { buildTurnDossier, type DossierEntry } from "../src/dossier.ts";
import { loadBalanceComponentPresence, loadBalanceFaceReads, loadIssuerFacts } from "../src/dossier-loaders.ts";
import { companyRead, ok } from "./dossier-fixtures.ts";

const IBM = "89000000-0000-4000-8000-0000000000c1";

test("a cold fetch withholds IBM's FY2024 total debt from its FY2025 10-K's comparative column, and certifies FY2025's (#890)", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for dossier face read coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-dossier-comparative-face");
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'INTERNATIONAL BUSINESS MACHINES CORP', '51143')`, [IBM]);
  const fixture = async (name: string) => JSON.parse(await readFile(join(workspaceRoot, "services", "fundamentals", "test", name), "utf8")) as Record<string, unknown>;
  const [facts, metaLinks] = [await fixture("ibm-fy2025.companyfacts.json"), await fixture("ibm-balance-sheet-metalinks.json")];
  const requests: string[] = [];
  const fetcher: SecEdgarFetcher = async (path) => {
    requests.push(path);
    const completed_at = "2026-12-10T10:00:00.000Z";
    if (path.startsWith("/api/xbrl/companyfacts/")) return secFetched(facts, { url: `https://data.sec.gov${path}`, completed_at });
    if (path.endsWith("/MetaLinks.json")) return secFetched(metaLinks["0000051143-26-000010"], { url: path, completed_at });
    return secFetched({ filings: { recent: { accessionNumber: [], acceptanceDateTime: [] } } }, { url: `https://data.sec.gov${path}`, completed_at });
  };
  const outcome = await hydrateSecIssuerLatestYears(db, {
    issuerId: IBM, reads: new Map([["revenue", 2]]), fetcher, sourceId: "89000000-0000-4000-8000-0000000000c9",
    clock: () => new Date("2026-12-10T12:00:00.000Z"), logger: { warn: () => {} },
  });
  assert.equal(outcome.status, "stored");
  assert.deepEqual(requests.filter((path) => path.endsWith("/MetaLinks.json")), ["https://www.sec.gov/Archives/edgar/data/51143/000005114326000010/MetaLinks.json"],
    "the FY2025 10-K's index, which the newest year's read fetches anyway");

  const asOf = "2026-12-10T12:00:00.000Z";
  const read = { issuer_id: IBM, as_of: asOf, user_id: null };
  const dossier = buildTurnDossier({ as_of: asOf, companies: [companyRead(await loadIssuerFacts(db, read), {
    issuer_id: IBM, balance_presence: ok(await loadBalanceComponentPresence(db, read)), balance_faces: ok(await loadBalanceFaceReads(db, read)),
  })] });
  const years = dossier.companies[0]!.annual_financials;
  assert.equal(years.status, "ok");
  const value = (id: string | undefined) => (id === undefined ? null : (dossier.entries.get(id) as Exclude<DossierEntry, { kind: "claim" }>).numeric_value ?? null);
  assert.deepEqual(years.data.map((year) => [year.period_end, value(year.values.total_debt)]), [
    ["2025-12-31", "61260000000"], // 6.424B of short-term debt and 54.836B of long-term debt
    ["2024-12-31", null],
  ]);
});
