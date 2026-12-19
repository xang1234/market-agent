// IBM's FY2024 total debt summed its 5.089B of short-term debt, the 5.059B of
// current maturities that line holds, and its long-term debt: 60.032B (#890).
// Its FY2025 10-K's balance sheet has a 2024-12-31 column, read from the one
// index a cold fetch reads for that 10-K, so FY2024's total debt is withheld
// while FY2025's 61.260B certifies. A comparative column supersedes the earlier
// 10-K's own read from its filing on, and never before.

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
import { companyRead, LISTING, ok, PRICE_SOURCE } from "./dossier-fixtures.ts";

const IBM = "89000000-0000-4000-8000-0000000000c1";
const MSFT = "89000000-0000-4000-8000-0000000000c2";
const WMT = "89000000-0000-4000-8000-0000000000c3";
const fixture = async (name: string) => JSON.parse(await readFile(join(workspaceRoot, "services", "fundamentals", "test", name), "utf8")) as Record<string, unknown>;
const NOT_FOUND = Symbol("HTTP 404");
// A download completed at `at`, each index by its accession, NOT_FOUND answering as SEC does for a 10-K filed before 2019-11.
const secFetcher = (facts: unknown, indexes: Readonly<Record<string, unknown>>, at: string, requests: string[] = []): SecEdgarFetcher => async (path) => {
  requests.push(path);
  if (path.startsWith("/api/xbrl/companyfacts/")) return secFetched(facts, { url: `https://data.sec.gov${path}`, completed_at: at });
  if (path.endsWith("/MetaLinks.json")) {
    const index = indexes[Object.keys(indexes).find((accn) => path.includes(accn.replaceAll("-", ""))) ?? ""];
    if (index === undefined || index === NOT_FOUND) throw new Error("sec_edgar: HTTP 404");
    return secFetched(index, { url: path, completed_at: at });
  }
  return secFetched({ filings: { recent: { accessionNumber: [], acceptanceDateTime: [] } } }, { url: `https://data.sec.gov${path}`, completed_at: at });
};

test("a 10-K's comparative column reads the year before from its filing on (#890)", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for dossier face read coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-dossier-comparative-face");
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'INTERNATIONAL BUSINESS MACHINES CORP', '51143'), ($2, 'MICROSOFT CORP', '789019'), ($3, 'WALMART INC', '104169')`, [IBM, MSFT, WMT]);
  const hydrate = async (issuerId: string, fetcher: SecEdgarFetcher, now: string) => assert.equal((await hydrateSecIssuerLatestYears(db, {
    issuerId, reads: new Map([["revenue", 2]]), fetcher, sourceId: "89000000-0000-4000-8000-0000000000c9", clock: () => new Date(now), logger: { warn: () => {} },
  })).status, "stored");
  // Each fiscal year's total debt, and the valuation's notes, as the dossier reads them at the cutoff.
  const dossierAt = async (issuerId: string, asOf: string) => {
    const read = { issuer_id: issuerId, as_of: asOf, user_id: null };
    const dossier = buildTurnDossier({ as_of: asOf, companies: [companyRead(await loadIssuerFacts(db, read), {
      issuer_id: issuerId,
      price: ok({ value: "100.00", trade_date: asOf.slice(0, 10), source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: asOf.slice(0, 10), currency: "USD" }),
      splits: { status: "ok", listing_id: LISTING, timezone: "America/New_York", checked_at: asOf, splits: [] },
      balance_presence: ok(await loadBalanceComponentPresence(db, read)), balance_faces: ok(await loadBalanceFaceReads(db, read)),
    })] });
    const company = dossier.companies[0]!;
    assert.equal(company.annual_financials.status, "ok");
    const value = (id: string | undefined) => (id === undefined ? null : (dossier.entries.get(id) as Exclude<DossierEntry, { kind: "claim" }>).numeric_value ?? null);
    return {
      totalDebt: Object.fromEntries(company.annual_financials.data.map((year) => [year.period_end, value(year.values.total_debt)])),
      netCash: Object.fromEntries(company.annual_financials.data.map((year) => [year.period_end, value(year.values.net_cash)])),
      notes: company.valuation.status === "ok" ? company.valuation.data.notes : [],
    };
  };

  await t.test("a cold fetch withholds IBM's FY2024 total debt from its FY2025 10-K's column, from the one index it reads, and certifies FY2025's", async () => {
    const requests: string[] = [];
    const [facts, indexes] = [await fixture("ibm-fy2025.companyfacts.json"), await fixture("ibm-balance-sheet-metalinks.json")];
    await hydrate(IBM, secFetcher(facts, indexes, "2026-12-10T10:00:00.000Z", requests), "2026-12-10T12:00:00.000Z");
    assert.deepEqual(requests.filter((path) => path.endsWith("/MetaLinks.json")), ["https://www.sec.gov/Archives/edgar/data/51143/000005114326000010/MetaLinks.json"]);
    // 6.424B of short-term debt and 54.836B of long-term debt.
    assert.deepEqual((await dossierAt(IBM, "2026-12-10T12:00:00.000Z")).totalDebt, { "2025-12-31": "61260000000", "2024-12-31": null });
  });

  await t.test("MSFT's FY2025 balance sheet, its own 10-K's index not found, is withheld until its FY2026 10-K's column reads it", async () => {
    const facts = await fixture("msft-fy2026.companyfacts.json") as { facts: { "us-gaap": Record<string, { units: { USD: Array<{ filed: string }> } }> } };
    // SEC's figure for the FY2026 10-K's 2025-06-30 column, which the fixture was cut without.
    const usGaap = { ...facts.facts["us-gaap"], LiabilitiesAndStockholdersEquity: { label: "", description: "", units: { USD: [
      ...facts.facts["us-gaap"].LiabilitiesAndStockholdersEquity!.units.USD,
      { end: "2025-06-30", val: 619003000000, val_token: "619003000000", accn: "0001193125-26-323660", fy: 2026, fp: "FY", form: "10-K", filed: "2026-07-29" },
    ] } } };
    const full = { ...facts, facts: { ...facts.facts, "us-gaap": usGaap } };
    // The download as SEC served it the day after the FY2025 10-K was filed.
    const filedBy = (date: string) => ({ ...full, facts: { ...full.facts, "us-gaap": Object.fromEntries(Object.entries(usGaap)
      .map(([concept, entry]) => [concept, { ...entry, units: { USD: entry.units.USD.filter((value) => value.filed <= date) } }])) } });
    const msftIndex = (await fixture("sec-balance-sheet-metalinks.json")).MSFT;
    await hydrate(MSFT, secFetcher(filedBy("2025-07-31"), { "0000950170-25-100235": NOT_FOUND }, "2025-07-31T10:00:00.000Z"), "2025-07-31T12:00:00.000Z");
    const before = await dossierAt(MSFT, "2025-08-01T18:00:00.000Z");
    assert.equal(before.totalDebt["2025-06-30"], null);
    assert.match(before.notes.join(" "), /the balance sheet of the 10-K filed 2025-07-30 was not read for lines that may hold debt, since its index could not be fetched \(sec_edgar: HTTP 404\)/u);

    await hydrate(MSFT, secFetcher(full, { "0001193125-26-323660": msftIndex }, "2026-12-07T10:00:00.000Z"), "2026-12-07T12:00:00.000Z");
    // 2.999B of current and 40.152B of long-term debt; its FY2025 10-K's zero commercial paper, which FY2026's column leaves out, adds nothing.
    // The fixture holds no total liabilities and equity for 2024-06-30, so no column reads FY2024, which certifies as before.
    assert.deepEqual((await dossierAt(MSFT, "2026-12-08T18:00:00.000Z")).totalDebt, { "2026-06-30": "40294000000", "2025-06-30": "43151000000", "2024-06-30": "51630000000" });
    assert.deepEqual(await dossierAt(MSFT, "2025-08-01T18:00:00.000Z"), before, "a cutoff before the FY2026 10-K reads the FY2025 10-K's own read");
  });

  // WMT's companyfacts cut to its FY2026 and FY2025 10-Ks (bulk file of 2026-11-24), and its FY2026 10-K's index.
  await t.test("Walmart's finance leases, on balance sheet lines of their own, are debt in both columns of its FY2026 10-K; a store read before they counted is withheld (#949)", async () => {
    const [facts, survey] = [await fixture("wmt-fy2026.companyfacts.json"), await fixture("sec-balance-sheet-metalinks-2026-survey.json")];
    await hydrate(WMT, secFetcher(facts, { "0000104169-26-000055": (survey.WMT as { metaLinks: unknown }).metaLinks }, "2026-03-20T10:00:00.000Z"), "2026-03-20T12:00:00.000Z");
    const { rows: reads } = await db.query(`select period_end::text as period_end, unread_debt_lines, finance_lease_lines from balance_sheet_face_reads where issuer_id = $1 order by 1`, [WMT]);
    const lines = { finance_lease_current: "FinanceLeaseLiabilityCurrent", finance_lease_noncurrent: "FinanceLeaseLiabilityNoncurrent", finance_lease: null };
    assert.deepEqual(reads, [{ period_end: "2025-01-31", unread_debt_lines: [], finance_lease_lines: lines }, { period_end: "2026-01-31", unread_debt_lines: [], finance_lease_lines: lines }]);
    const read = await dossierAt(WMT, "2026-03-20T18:00:00.000Z");
    // FY2026: 6.596B + 3.542B + 34.624B of debt and 0.856B + 5.905B of finance leases, less 10.727B of cash.
    // FY2025: 3.068B + 2.598B + 33.401B and 0.800B + 5.923B, less 9.037B.
    assert.deepEqual(read.totalDebt, { "2026-01-31": "51523000000", "2025-01-31": "45790000000" });
    assert.deepEqual(read.netCash, { "2026-01-31": "-40796000000", "2025-01-31": "-36753000000" });

    // The same store as main left it: no lease row, and reads that never looked for one.
    await db.query(`delete from facts where subject_id = $1 and metric_id in (select metric_id from metrics where metric_key like 'finance_lease%')`, [WMT]);
    await db.query(`create table before_leases as select issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, off_face_debt_lines, reported_at, observed_at from balance_sheet_face_reads where issuer_id = '${WMT}'`);
    await db.query(`delete from balance_sheet_face_reads where issuer_id = $1`, [WMT]);
    await db.query(`insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, off_face_debt_lines, reported_at, observed_at) select * from before_leases`);
    const before = await dossierAt(WMT, "2026-03-20T18:00:00.000Z");
    assert.deepEqual(before.totalDebt, { "2026-01-31": null, "2025-01-31": null });
    assert.ok(before.notes.some((note) => note.includes("this company's 10-Ks were read before they did, so whether one states any is not known")), before.notes.join(" | "));
  });
});
