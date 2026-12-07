import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { recordSecBalanceAbsences, secBalanceSheetFace, secMetaLinksUrl } from "../src/sec-balance-absence.ts";
import { sourceIdForAccession, type SecCompanyFacts } from "../src/sec-edgar.ts";
import { secFetched } from "./fakes.ts";

// The FY2026 10-Ks' MetaLinks.json, cut to their statement roles: MSFT's and
// COST's balance sheets present only us-gaap lines; NVDA's presents
// nvda:MarketableSecuritiesAndEquitySecuritiesFVNI.
const METALINKS = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks.json", import.meta.url), "utf8")) as Record<"MSFT" | "COST" | "NVDA", unknown>;
const MSFT_FACTS = JSON.parse(await readFile(new URL("./msft-fy2026.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const K26 = "0001193125-26-323660";

test("a balance sheet of us-gaap lines lists the concepts it presents; one with a company monetary line, or no single balance sheet, proves nothing", () => {
  const msft = secBalanceSheetFace(METALINKS.MSFT);
  assert.ok(msft);
  assert.equal(msft.role, "http://www.microsoft.com/20260630/taxonomy/role/Role_StatementBALANCESHEETS");
  assert.ok(msft.concepts.has("LongTermDebtCurrent") && msft.concepts.has("ShortTermInvestments"));
  assert.ok(!msft.concepts.has("CommercialPaper") && !msft.concepts.has("ShortTermBorrowings"));
  const cost = secBalanceSheetFace(METALINKS.COST);
  assert.ok(cost);
  assert.equal(cost.role, "http://www.costco.com/role/ConsolidatedBalanceSheets");
  assert.ok(cost.concepts.has("LongTermDebtNoncurrent") && !cost.concepts.has("OtherShortTermBorrowings"));
  assert.equal(secBalanceSheetFace(METALINKS.NVDA), null);

  const twoBalanceSheets = structuredClone(METALINKS.MSFT) as { instance: Record<string, { report: Record<string, { role: string }>; tag: Record<string, { presentation: string[] }> }> };
  const [instance] = Object.values(twoBalanceSheets.instance);
  const income = Object.values(instance!.report).find((report) => report.role.includes("INCOMESTATEMENTS"))!;
  instance!.tag["us-gaap_Assets"]!.presentation.push(income.role);
  instance!.tag["us-gaap_LiabilitiesAndStockholdersEquity"]!.presentation.push(income.role);
  assert.equal(secBalanceSheetFace(twoBalanceSheets), null);

  // A split balance sheet whose role lacks Assets proves nothing (assets could sit in another role with company lines).
  const splitBalanceSheet = structuredClone(METALINKS.MSFT) as { instance: Record<string, { tag: Record<string, { presentation: string[] }> }> };
  delete Object.values(splitBalanceSheet.instance)[0]!.tag["us-gaap_Assets"];
  assert.equal(secBalanceSheetFace(splitBalanceSheet), null);
  assert.equal(secBalanceSheetFace({ filings: [] }), null);
});

test("the newest 10-K's balance sheet proves a line an earlier filing reported absent, with one request made only when one is missing", async () => {
  const record = async (options: { metaLinks?: unknown; lines?: ReadonlyArray<string>; fail?: boolean }) => {
    const requests: string[] = [];
    const queries: unknown[][] = [];
    const warnings: unknown[] = [];
    await recordSecBalanceAbsences(
      { query: async (_text: string, values: unknown[] = []) => { queries.push(values); return { rows: [] }; } },
      async (path) => {
        requests.push(path);
        if (options.fail) throw new Error("sec_edgar: HTTP 503");
        return secFetched(options.metaLinks ?? METALINKS.MSFT, { url: path, completed_at: "2026-12-07T10:00:00.000Z" });
      },
      {
        issuerId: "11111111-1111-4111-8111-111111111111",
        cik: 789019,
        accessionNumber: K26,
        sourceId: sourceIdForAccession(K26),
        balanceDate: "2026-06-30",
        filed: "2026-07-29",
        lines: new Set(options.lines ?? ["total_assets", "cash_and_equivalents", "short_term_investments", "long_term_debt_current", "long_term_debt_noncurrent"]),
        facts: MSFT_FACTS,
        logger: { warn: (...entry: unknown[]) => warnings.push(entry) },
      },
    );
    return { requests, queries, warnings };
  };

  const proven = await record({});
  assert.deepEqual(proven.requests, [secMetaLinksUrl(789019, K26)]);
  assert.equal(proven.requests[0], "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/MetaLinks.json");
  assert.equal(proven.queries.length, 1);
  const [issuer, metrics, period, source, role, ref, hash, filedAt, observed] = proven.queries[0]!;
  assert.deepEqual([issuer, metrics, period, source, role, ref, filedAt, observed], [
    "11111111-1111-4111-8111-111111111111",
    ["commercial_paper"],
    "2026-06-30",
    sourceIdForAccession(K26),
    "http://www.microsoft.com/20260630/taxonomy/role/Role_StatementBALANCESHEETS",
    "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/MetaLinks.json",
    "2026-07-29T00:00:00.000Z",
    "2026-12-07T10:00:00.000Z",
  ]);
  assert.match(String(hash), /^[0-9a-f]{64}$/u);

  const extension = await record({ metaLinks: METALINKS.NVDA });
  assert.equal(extension.requests.length, 1);
  assert.deepEqual(extension.queries, [], "a company monetary line on the balance sheet proves nothing");

  const onFile = ["total_assets", "cash_and_equivalents", "short_term_investments", "long_term_debt_current", "long_term_debt_noncurrent"];
  const reported = await record({ lines: [...onFile, "commercial_paper"] });
  assert.deepEqual([reported.requests, reported.queries], [[], []], "nothing dropped, nothing fetched");
  const explained = await record({ lines: [...onFile, "debt_current"] });
  assert.deepEqual(explained.requests, [], "a debt total on the balance sheet already explains its commercial paper");

  const failed = await record({ fail: true });
  assert.deepEqual(failed.queries, [], "a failed fetch proves nothing");
  assert.equal(failed.warnings.length, 1);

  // Concurrent issuer merge (FK violation 23503) logs a warning instead of failing after committed facts.
  const fkWarnings: unknown[] = [];
  await recordSecBalanceAbsences(
    { query: async () => { throw Object.assign(new Error("insert or update violates fk"), { code: "23503" }); } },
    async (path) => secFetched(METALINKS.MSFT, { url: path, completed_at: "2026-12-07T10:00:00.000Z" }),
    {
      issuerId: "11111111-1111-4111-8111-111111111111",
      cik: 789019,
      accessionNumber: K26,
      sourceId: sourceIdForAccession(K26),
      balanceDate: "2026-06-30",
      filed: "2026-07-29",
      lines: new Set(onFile),
      facts: MSFT_FACTS,
      logger: { warn: (...entry: unknown[]) => fkWarnings.push(entry) },
    },
  );
  assert.equal(fkWarnings.length, 1);
});
