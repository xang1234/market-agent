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

type MetaLinksTags = { instance: Record<string, { tag: Record<string, Record<string, unknown>> }> };
// A copy of a fixture's balance sheet that also presents a line, or with one of its lines changed.
function withLine(metaLinks: unknown, name: string, tag: Record<string, unknown> | null): unknown {
  const copy = structuredClone(metaLinks) as MetaLinksTags;
  const [instance] = Object.values(copy.instance);
  const role = secBalanceSheetFace(metaLinks)!.role;
  if (tag === null) delete instance!.tag[name];
  else instance!.tag[name] = { xbrltype: "monetaryItemType", nsuri: "http://fasb.org/us-gaap/2025", presentation: [role], ...tag };
  return copy;
}

test("a balance sheet of us-gaap lines lists the monetary concepts it presents with their balance; one with a company monetary line, a line with no balance, or no single balance sheet, proves nothing", () => {
  const msft = secBalanceSheetFace(METALINKS.MSFT);
  assert.ok(msft);
  assert.equal(msft.role, "http://www.microsoft.com/20260630/taxonomy/role/Role_StatementBALANCESHEETS");
  assert.equal(msft.concepts.get("LongTermDebtCurrent"), "credit");
  assert.equal(msft.concepts.get("ShortTermInvestments"), "debit");
  assert.ok(!msft.concepts.has("CommercialPaper") && !msft.concepts.has("ShortTermBorrowings"));
  assert.ok(!msft.concepts.has("AssetsAbstract"), "a heading is no line");
  const cost = secBalanceSheetFace(METALINKS.COST);
  assert.ok(cost);
  assert.equal(cost.role, "http://www.costco.com/role/ConsolidatedBalanceSheets");
  assert.ok(cost.concepts.has("LongTermDebtNoncurrent") && !cost.concepts.has("OtherShortTermBorrowings"));
  assert.equal(secBalanceSheetFace(METALINKS.NVDA), null);
  assert.equal(secBalanceSheetFace(withLine(METALINKS.MSFT, "us-gaap_NotesPayableCurrent", { localname: "NotesPayableCurrent" })), null, "a monetary line with no debit or credit balance has no side");
  assert.equal(secBalanceSheetFace(withLine(METALINKS.MSFT, "us-gaap_NotesPayableCurrent", { localname: "NotesPayableCurrent", crdr: "both" })), null);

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
  const record = async (options: { metaLinks?: unknown; lines?: ReadonlyArray<string>; facts?: SecCompanyFacts; fail?: boolean }) => {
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
        facts: options.facts ?? MSFT_FACTS,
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

  // A borrowing re-tagged under a us-gaap concept the store does not map could be the commercial paper.
  for (const concept of ["ShortTermBankLoansAndNotesPayable", "NotesPayableCurrent", "LinesOfCreditCurrent"]) {
    const retagged = await record({ metaLinks: withLine(METALINKS.MSFT, `us-gaap_${concept}`, { localname: concept, crdr: "credit" }) });
    assert.equal(retagged.requests.length, 1);
    assert.deepEqual(retagged.queries, [], `${concept}: an unmapped credit line proves no debt line absent`);
  }
  // Contra-accounts carry the opposite crdr (e.g. debit contra-liability or credit contra-asset) and must fail closed on both sides.
  assert.deepEqual(
    (await record({ metaLinks: withLine(METALINKS.MSFT, "us-gaap_DebtInstrumentUnamortizedDiscount", { localname: "DebtInstrumentUnamortizedDiscount", crdr: "debit" }) })).queries,
    [],
    "a debit-balance contra-liability must not bypass the debt side",
  );
  // A custom monetary subtype (non-standard xbrltype with crdr set) must still be caught as a non-us-gaap line.
  assert.equal(
    secBalanceSheetFace(withLine(METALINKS.MSFT, "msft_CustomDebt", { nsuri: "http://www.microsoft.com/20260630", localname: "CustomDebt", xbrltype: "customMonetaryItemType", crdr: "credit" })),
    null,
  );
  // A debt line the balance sheet presents that the stored statement lacks (a dimensional line companyfacts cannot read).
  const unstored = await record({ lines: ["total_assets", "cash_and_equivalents", "short_term_investments", "long_term_debt_noncurrent"] });
  assert.equal(unstored.requests.length, 1);
  assert.deepEqual(unstored.queries, [], "LongTermDebtCurrent is on the balance sheet but not stored");

  // Sides are read apart. MSFT's LongTermInvestments and its cash and short-term investments subtotal (debit)
  // may hold the noncurrent marketable securities an earlier 10-K reported, so its cash side proves nothing;
  // its debt side still proves the commercial paper. COST's balance sheet has no such line, so both certify.
  const marketable = structuredClone(MSFT_FACTS);
  marketable.facts["us-gaap"]!.MarketableSecuritiesNoncurrent = {
    label: "Marketable Securities, Noncurrent", description: "",
    units: { USD: [{ end: "2024-06-30", val: 1_000_000_000, accn: "0000950170-24-087843", fy: 2024, fp: "FY", form: "10-K", filed: "2024-07-30" }] },
  } as never;
  const metricsOf = (result: { queries: unknown[][] }) => result.queries.map((values) => values[1]);
  assert.deepEqual(metricsOf(await record({ facts: marketable })), [["commercial_paper"]]);
  assert.deepEqual(metricsOf(await record({ facts: marketable, metaLinks: METALINKS.COST })), [["marketable_securities_noncurrent", "commercial_paper"]]);
  const noLongTermInvestments = withLine(METALINKS.MSFT, "us-gaap_LongTermInvestments", null);
  assert.deepEqual(metricsOf(await record({ facts: marketable, metaLinks: noLongTermInvestments })), [["commercial_paper"]], "a cash subtotal may hold a line it does not break out");
  const noCashSubtotal = withLine(noLongTermInvestments, "us-gaap_CashCashEquivalentsAndShortTermInvestments", null);
  assert.deepEqual(metricsOf(await record({ facts: marketable, metaLinks: noCashSubtotal })), [["marketable_securities_noncurrent", "commercial_paper"]]);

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
