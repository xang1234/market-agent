import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { BALANCE_COMPONENTS, FINANCE_LEASE_KEYS } from "../../financial-core/src/definitions.ts";
import { CASH_SIDE_ONLY_UNMAPPED, HOLDS_NO_COMPONENT, liabilitiesCeiling, readSecBalanceFace, secStatedValue, unreadDebtAmounts, recordSecBalanceAbsences, recordSecBalanceFaceRead, resolveSecLaterBalanceLines, secBalanceSheetFace, secLaterBalanceLines, secMetaLinksUrl, secStatedConcepts, unreadBalanceLines, unreadBalanceSides, type SecBalanceSheetFace } from "../src/sec-balance-absence.ts";
import { BALANCE_KEYS, sourceIdForAccession, US_GAAP_TO_METRIC_KEY, type SecCompanyFacts, type SecConceptValue } from "../src/sec-edgar.ts";
import { secFetched } from "./fakes.ts";

// The FY2026 10-Ks' MetaLinks.json, cut to their statement roles: MSFT's and
// COST's balance sheets present only us-gaap lines; NVDA's presents
// nvda:MarketableSecuritiesAndEquitySecuritiesFVNI.
const METALINKS = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks.json", import.meta.url), "utf8")) as Record<"MSFT" | "COST" | "NVDA", unknown>;
const MSFT_FACTS = JSON.parse(await readFile(new URL("./msft-fy2026.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const K26 = "0001193125-26-323660";
const MSFT_ROLE = "http://www.microsoft.com/20260630/taxonomy/role/Role_StatementBALANCESHEETS";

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

test("a balance sheet lists the monetary lines it presents with their balance, a company line by its prefix; a line with no balance, or no single balance sheet, proves nothing", () => {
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
  const nvda = secBalanceSheetFace(METALINKS.NVDA);
  assert.equal(nvda?.concepts.get("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"), "debit");
  assert.deepEqual([...unreadBalanceSides(nvda, { cik: 1045810, lines: new Set(), stated: new Set() })].sort(), ["cash", "debt"], "every mapped line the store lacks is unread");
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

  // A company line may be any line, unless the balance sheet's calculation adds it into Assets (#886).
  const investments = (calculation?: unknown) => withLine(METALINKS.MSFT, "msft_OtherInvestments", {
    nsuri: "http://www.microsoft.com/20260630", localname: "OtherInvestments", crdr: "debit", ...(calculation === undefined ? {} : { calculation }),
  });
  const extension = await record({ metaLinks: investments() });
  assert.equal(extension.requests.length, 1);
  assert.deepEqual(extension.queries, [], "a company monetary line on the balance sheet proves nothing");
  assert.deepEqual((await record({ metaLinks: investments({ [MSFT_ROLE]: { parentTag: "us-gaap_AssetsCurrent", weight: 1, order: 3 } }) })).queries.map((values) => values[1]), [["commercial_paper"]],
    "an asset may hold securities, never the commercial paper");

  // The 10-K states a line for its balance date: a copy of MSFT's download with one more fact in its column.
  const stating = (concept: string): SecCompanyFacts => {
    const copy = structuredClone(MSFT_FACTS);
    copy.facts["us-gaap"]![concept] = {
      label: concept, description: "",
      units: { USD: [{ end: "2026-06-30", val: 1_000_000, accn: K26, fy: 2026, fp: "FY", form: "10-K", filed: "2026-07-29" }] },
    };
    return copy;
  };
  // A borrowing re-tagged under a us-gaap concept the store does not map could be the commercial paper.
  for (const concept of ["ShortTermBankLoansAndNotesPayable", "NotesPayableCurrent", "LinesOfCreditCurrent"]) {
    const retagged = await record({ metaLinks: withLine(METALINKS.MSFT, `us-gaap_${concept}`, { localname: concept, crdr: "credit" }), facts: stating(concept) });
    assert.equal(retagged.requests.length, 1);
    assert.deepEqual(retagged.queries, [], `${concept}: an unmapped credit line proves no debt line absent`);
  }
  // The same line with no value on the balance date (a prior-year column alone) holds nothing.
  const empty = await record({ metaLinks: withLine(METALINKS.MSFT, "us-gaap_NotesPayableCurrent", { localname: "NotesPayableCurrent", crdr: "credit" }) });
  assert.deepEqual(empty.queries.map((values) => values[1]), [["commercial_paper"]]);
  // Contra-accounts carry the opposite crdr (e.g. debit contra-liability or credit contra-asset) and must fail closed on both sides,
  // as a debt discount does with no calculation, or with the one that subtracts it from long-term debt.
  for (const calculation of [undefined, { [MSFT_ROLE]: { parentTag: "us-gaap_LongTermDebtNoncurrent", weight: -1, order: 2 } }]) {
    assert.deepEqual(
      (await record({
        metaLinks: withLine(METALINKS.MSFT, "us-gaap_DebtInstrumentUnamortizedDiscount", { localname: "DebtInstrumentUnamortizedDiscount", crdr: "debit", ...(calculation === undefined ? {} : { calculation }) }),
        facts: stating("DebtInstrumentUnamortizedDiscount"),
      })).queries,
      [],
      "a debit-balance contra-liability must not bypass the debt side",
    );
  }
  // A custom monetary subtype (non-standard xbrltype with crdr set) must still be caught as a company line.
  const customDebt = secBalanceSheetFace(withLine(METALINKS.MSFT, "msft_CustomDebt", { nsuri: "http://www.microsoft.com/20260630", localname: "CustomDebt", xbrltype: "customMonetaryItemType", crdr: "credit" }));
  assert.deepEqual([...unreadBalanceSides(customDebt, { cik: 789019, lines: new Set(), stated: new Set() })].sort(), ["cash", "debt"]);
  assert.deepEqual((await record({ metaLinks: withLine(METALINKS.MSFT, "msft_CustomDebt", { nsuri: "http://www.microsoft.com/20260630", localname: "CustomDebt", crdr: "credit" }) })).queries, []);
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

  // A component recovered by a same-year 10-K/A is neither proven absent nor fetched.
  const recovered = await record({ lines: onFile });
  assert.equal(recovered.queries.length, 1);
  const recoveredSkip = await (async () => {
    const requests: string[] = [];
    const queries: unknown[][] = [];
    await recordSecBalanceAbsences(
      { query: async (_text: string, values: unknown[] = []) => { queries.push(values); return { rows: [] }; } },
      async (path) => { requests.push(path); return secFetched(METALINKS.MSFT, { url: path, completed_at: "2026-12-07T10:00:00.000Z" }); },
      {
        issuerId: "11111111-1111-4111-8111-111111111111",
        cik: 789019,
        accessionNumber: K26,
        sourceId: sourceIdForAccession(K26),
        balanceDate: "2026-06-30",
        filed: "2026-07-29",
        lines: new Set(onFile),
        recoveredLines: new Set(["commercial_paper"]),
        facts: MSFT_FACTS,
        logger: { warn: () => {} },
      },
    );
    return { requests, queries };
  })();
  assert.deepEqual([recoveredSkip.requests, recoveredSkip.queries], [[], []], "a recovered line is never simultaneously proven absent");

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

// NVDA's own download, cut to the concepts read here: its FY2026 10-K tags its
// marketable securities with a company concept, and its FY2027 10-Qs state the
// debt securities alone for the same date (#807).
const NVDA_FACTS = JSON.parse(await readFile(new URL("./nvda-fy2026.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const NVDA_K26 = {
  date: "2026-01-25",
  fiscalYear: 2026,
  accessionNumber: "0001045810-26-000021",
  filed: "2026-02-25",
  tokens: new Map([
    ["cash_and_equivalents", "10605000000"],
    ["long_term_debt_current", "999000000"],
    ["long_term_debt_noncurrent", "7469000000"],
    ["debt_current", "999000000"],
  ]),
  unreadSides: unreadBalanceSides(secBalanceSheetFace(METALINKS.NVDA), {
    cik: 1045810,
    lines: new Set(),
    stated: secStatedConcepts(NVDA_FACTS, "0001045810-26-000021", "2026-01-25"),
  }),
};
const NVDA_K26_LINES = new Set(["total_assets", "total_liabilities", "total_equity", "cash_and_equivalents", "long_term_debt_current", "long_term_debt_noncurrent", "debt_current"]);

test("a line the 10-K lacks comes from the first later filing that states the 10-K's own balance date, dated and located by that filing (#807)", async () => {
  assert.deepEqual(secLaterBalanceLines(NVDA_FACTS, { ...NVDA_K26, lines: NVDA_K26_LINES }), [{
    metric_key: "debt_securities_current",
    token: { token: "39065000000", concept: "DebtSecuritiesCurrent", unit: "USD", accn: "0001045810-26-000052", form: "10-Q", filed: "2026-05-20", start: null, end: "2026-01-25" },
  }], "the FY2027 Q1 10-Q, not the Q2 one that repeats it; equity securities are no component");
  assert.deepEqual(secLaterBalanceLines(NVDA_FACTS, { ...NVDA_K26, lines: NVDA_K26_LINES, unreadSides: undefined }), [],
    "without a MetaLinks proof of an unread side, comparative 10-Q recovery fails closed");
  assert.deepEqual(secLaterBalanceLines(NVDA_FACTS, { ...NVDA_K26, lines: NVDA_K26_LINES, unreadSides: new Set(["debt"]) }), [],
    "a cash-side comparative is blocked when only the debt side is unread");
  assert.deepEqual(secLaterBalanceLines(NVDA_FACTS, { ...NVDA_K26, lines: new Set([...NVDA_K26_LINES, "debt_securities_current"]) }), [], "a line the 10-K reports stays the 10-K's");
  assert.deepEqual(secLaterBalanceLines(NVDA_FACTS, { ...NVDA_K26, lines: new Set([...NVDA_K26_LINES, "marketable_securities_current"]) }), [],
    "a line the 10-K's own line excludes would read the same balance twice");
  const k25Lines = new Set([...NVDA_K26_LINES, "marketable_securities_current", "commercial_paper"]);
  assert.deepEqual(secLaterBalanceLines(NVDA_FACTS, {
    date: "2025-01-26", fiscalYear: 2025, accessionNumber: "0001045810-25-000023", filed: "2025-02-26",
    lines: k25Lines, tokens: new Map(), unreadSides: new Set(["cash", "debt"]),
  }), [], "FY2025's 10-K tagged its marketable securities, so no later filing adds a line");

  // resolveSecLaterBalanceLines fetches MetaLinks once when a comparative exists, and fails closed on fetch error.
  const requests: string[] = [];
  const resolved = await resolveSecLaterBalanceLines(
    NVDA_FACTS,
    async (path) => { requests.push(path); return secFetched(METALINKS.NVDA, { url: path, completed_at: "2026-06-15T15:00:00.000Z" }); },
    { cik: 1045810, date: NVDA_K26.date, fiscalYear: 2026, accessionNumber: NVDA_K26.accessionNumber, filed: NVDA_K26.filed, lines: NVDA_K26_LINES, tokens: NVDA_K26.tokens, logger: { warn: () => {} } },
  );
  assert.equal(requests.length, 1);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0]!.token.token, "39065000000");

  const warnings: unknown[] = [];
  const failed = await resolveSecLaterBalanceLines(
    NVDA_FACTS,
    async () => { throw new Error("sec_edgar: HTTP 503"); },
    { cik: 1045810, date: NVDA_K26.date, fiscalYear: 2026, accessionNumber: NVDA_K26.accessionNumber, filed: NVDA_K26.filed, lines: NVDA_K26_LINES, tokens: NVDA_K26.tokens, logger: { warn: (...e: unknown[]) => warnings.push(e) } },
  );
  assert.deepEqual(failed, [], "a failed MetaLinks fetch fails closed for comparative recovery");
  assert.equal(warnings.length, 1);
});

// Multi-concept facts helper for a December year: the FY2025 10-K and whatever later filings state.
function multiFactsOf(concepts: Record<string, ReadonlyArray<Omit<SecConceptValue, "val">>>): SecCompanyFacts {
  return {
    cik: 1,
    entityName: "Recovery Corp",
    facts: {
      "us-gaap": Object.fromEntries(Object.entries(concepts).map(([concept, values]) => [
        concept,
        { label: "", description: "", units: { USD: values.map((value) => ({ ...value, val: Number(value.val_token) })) } },
      ])),
    },
  };
}
const K25 = { accn: "0000000001-26-000010", fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-20" };
const K25A = { accn: "0000000001-26-000030", fy: 2025, fp: "FY", form: "10-K/A", filed: "2026-04-15" };
const Q1 = { accn: "0000000001-26-000040", fy: 2026, fp: "Q1", form: "10-Q", filed: "2026-05-05" };
const Q2 = { accn: "0000000001-26-000050", fy: 2026, fp: "Q2", form: "10-Q", filed: "2026-08-05" };
const K26_NEXT = { accn: "0000000001-27-000010", fy: 2026, fp: "FY", form: "10-K", filed: "2027-02-20" };
const K26A_NEXT = { accn: "0000000001-27-000030", fy: 2026, fp: "FY", form: "10-K/A", filed: "2027-04-15" };
const DEC = {
  date: "2025-12-31",
  fiscalYear: 2025,
  accessionNumber: K25.accn,
  filed: K25.filed,
  lines: new Set(["cash_and_equivalents", "long_term_debt_noncurrent"]),
  tokens: new Map([["cash_and_equivalents", "120000000"], ["long_term_debt_noncurrent", "180000000"]]),
  unreadSides: new Set<"cash" | "debt">(["cash", "debt"]),
};
const LTD_UNCHANGED = [
  { ...K25, end: "2025-12-31", val_token: "180000000" },
  { ...Q1, end: "2025-12-31", val_token: "180000000" },
  { ...Q2, end: "2025-12-31", val_token: "180000000" },
];

test("a balance first reported in a 10-K/A is that amendment's, before any 10-Q repeats it; recasts, dropped lines, and fully-read sides are blocked (#807)", async () => {
  const paper = [
    { ...K25A, end: "2025-12-31", val_token: "750000000" },
    { ...Q1, end: "2025-12-31", val_token: "750000000" },
    { ...Q1, end: "2026-03-31", val_token: "500000000" },
  ];
  const expected = [{ metric_key: "commercial_paper", token: { token: "750000000", concept: "CommercialPaper", unit: "USD", accn: K25A.accn, form: "10-K/A", filed: K25A.filed, start: null, end: "2025-12-31" } }];
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({ CommercialPaper: paper, LongTermDebtNoncurrent: LTD_UNCHANGED }), DEC), expected);
  // Same-year 10-K/A works even with no unreadSides and makes zero MetaLinks requests.
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({ CommercialPaper: [{ ...K25A, end: "2025-12-31", val_token: "750000000" }] }), { ...DEC, unreadSides: new Set() }), expected);
  const amendmentRequests: string[] = [];
  const amendmentResolved = await resolveSecLaterBalanceLines(
    multiFactsOf({ CommercialPaper: [{ ...K25A, end: "2025-12-31", val_token: "750000000" }] }),
    async (path) => { amendmentRequests.push(path); return secFetched(METALINKS.MSFT, { url: path, completed_at: "2026-05-01T00:00:00.000Z" }); },
    { cik: 1, date: DEC.date, fiscalYear: 2025, accessionNumber: DEC.accessionNumber, filed: DEC.filed, lines: DEC.lines, tokens: DEC.tokens, logger: { warn: () => {} } },
  );
  assert.deepEqual([amendmentRequests, amendmentResolved], [[], expected], "a same-year 10-K/A needs no MetaLinks fetch");
  // Arrival order never changes the filing chosen.
  for (const order of [[...paper].reverse(), [paper[1]!, paper[0]!, paper[2]!], [paper[2]!, paper[0]!, paper[1]!]]) {
    assert.deepEqual(secLaterBalanceLines(multiFactsOf({ CommercialPaper: order, LongTermDebtNoncurrent: LTD_UNCHANGED }), DEC), expected);
  }
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({ CommercialPaper: [{ ...Q1, end: "2026-03-31", val_token: "500000000" }], LongTermDebtNoncurrent: LTD_UNCHANGED }), DEC), [],
    "a 10-Q's own quarter is not the year's balance");
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({
    CommercialPaper: [
      { ...Q1, end: "2025-12-31", val_token: "750000000" },
      { ...Q1, end: "2025-12-31", val_token: "760000000" },
      { ...Q2, end: "2025-12-31", val_token: "750000000" },
    ],
    LongTermDebtNoncurrent: LTD_UNCHANGED,
  }), DEC).map((line) => line.token.accn), [Q2.accn], "a filing that states two figures is skipped, as the restatement walk skips it");
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({ CommercialPaper: [{ ...Q1, end: "2025-12-31", val_token: "750000000" }], LongTermDebtNoncurrent: LTD_UNCHANGED }), { ...DEC, lines: new Set([...DEC.lines, "debt_current"]) }), [],
    "a part of a total the 10-K reports is inside it");
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({ DebtCurrent: [{ ...Q1, end: "2025-12-31", val_token: "900000000" }], LongTermDebtNoncurrent: LTD_UNCHANGED }), { ...DEC, lines: new Set([...DEC.lines, "commercial_paper"]) }), [],
    "a total around a line the 10-K reports may hold lines the 10-K presented apart");
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({ Assets: [{ ...Q1, end: "2025-12-31", val_token: "9000000000" }] }), { ...DEC, lines: new Set(), tokens: new Map() }), [], "only optional components are recovered");

  // Genuine Parts pattern (blocking #1): Q1 10-Q moves 41.705M from LongTermDebtCurrent (541.705M -> 500M) into ShortTermBorrowings.
  const gpcTarget = {
    ...DEC,
    lines: new Set(["cash_and_equivalents", "long_term_debt_current", "long_term_debt_noncurrent"]),
    tokens: new Map([["cash_and_equivalents", "120000000"], ["long_term_debt_current", "541705000"], ["long_term_debt_noncurrent", "3742640000"]]),
  };
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({
    LongTermDebtCurrent: [{ ...K25, end: "2025-12-31", val_token: "541705000" }, { ...Q1, end: "2025-12-31", val_token: "500000000" }],
    LongTermDebtNoncurrent: [{ ...K25, end: "2025-12-31", val_token: "3742640000" }, { ...Q1, end: "2025-12-31", val_token: "3742640000" }],
    ShortTermBorrowings: [{ ...Q1, end: "2025-12-31", val_token: "41705000" }],
  }), gpcTarget), [], "a 10-Q that recasts a same-side 10-K line is skipped to avoid double-counting");

  // Retagging/drop pattern: Q1 10-Q omits a same-side 10-K line while introducing a new one.
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({
    LongTermDebtCurrent: [{ ...K25, end: "2025-12-31", val_token: "541705000" }],
    LongTermDebtNoncurrent: [{ ...K25, end: "2025-12-31", val_token: "3742640000" }, { ...Q1, end: "2025-12-31", val_token: "3742640000" }],
    ShortTermBorrowings: [{ ...Q1, end: "2025-12-31", val_token: "541705000" }],
  }), gpcTarget), [], "a comparative filing that drops a same-side 10-K line is skipped");

  // Analog Devices pattern (blocking #2): next 10-K adds ShortTermBorrowings totaling existing parts on a fully-read debt side.
  const adiLines = new Set(["total_assets", "cash_and_equivalents", "short_term_investments", "long_term_debt_current", "long_term_debt_noncurrent", "commercial_paper"]);
  const adiUnread = unreadBalanceSides(secBalanceSheetFace(METALINKS.MSFT), { cik: 789019, lines: adiLines, stated: secStatedConcepts(MSFT_FACTS, K26, "2026-06-30") });
  assert.ok(!adiUnread.has("debt"), "MSFT-style all-us-gaap balance sheet reads the debt side in full");
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({
    LongTermDebtCurrent: [{ ...K25, end: "2025-12-31", val_token: "399636000" }, { ...K26_NEXT, end: "2025-12-31", val_token: "399636000" }],
    CommercialPaper: [{ ...K25, end: "2025-12-31", val_token: "547738000" }, { ...K26_NEXT, end: "2025-12-31", val_token: "547738000" }],
    LongTermDebtNoncurrent: [{ ...K25, end: "2025-12-31", val_token: "6634626000" }, { ...K26_NEXT, end: "2025-12-31", val_token: "6634626000" }],
    ShortTermBorrowings: [{ ...K26_NEXT, end: "2025-12-31", val_token: "947374000" }],
  }), {
    ...DEC,
    lines: adiLines,
    tokens: new Map([["cash_and_equivalents", "2363000000"], ["long_term_debt_current", "399636000"], ["commercial_paper", "547738000"], ["long_term_debt_noncurrent", "6634626000"]]),
    unreadSides: adiUnread,
  }), [], "a next 10-K cannot recover into a fully-read debt side");

  // A later year's 10-K/A (fy: 2026 !== 2025) is treated as a comparative, not a same-year amendment.
  assert.deepEqual(secLaterBalanceLines(multiFactsOf({
    LongTermDebtNoncurrent: [{ ...K25, end: "2025-12-31", val_token: "180000000" }, { ...K26A_NEXT, end: "2025-12-31", val_token: "180000000" }],
    CommercialPaper: [{ ...K26A_NEXT, end: "2025-12-31", val_token: "25000000" }],
  }), { ...DEC, unreadSides: new Set() }), [], "a later fiscal year's 10-K/A obeys the comparative unread-side gate");
});

// The FY2025 10-Ks reviewed for #876, cut to their balance sheets (MetaLinks.json).
const REVIEWED = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-876.json", import.meta.url), "utf8")) as Record<"ZVIA" | "PEP" | "KO" | "KDP" | "MNST", unknown>;
// MNST's and KDP's downloads, cut to their balance concepts: each us-gaap line the FY2025 10-K's balance sheet
// presents (that 10-K's values) and each balance component (each filing's value at the balance date, every 10-K
// value before it, or the newest earlier value when no 10-K reported one).
const REVIEWED_FACTS = JSON.parse(await readFile(new URL("./sec-balance-876.companyfacts.json", import.meta.url), "utf8")) as Record<"MNST" | "KDP", SecCompanyFacts>;
const CIK_876 = { ZVIA: 1854139, PEP: 77476, KO: 21344, KDP: 1418135, MNST: 865752 } as const;
const K_876 = { KDP: { accn: "0001418135-26-000016", filed: "2026-02-24" }, MNST: { accn: "0001104659-26-020831", filed: "2026-02-27" } } as const;
const TOTALS = ["total_assets", "total_liabilities", "total_equity"];
const DEBT_COMPONENTS = BALANCE_COMPONENTS.filter((component) => component.side === "debt").map((component) => component.metric_key);
// Each 10-K's stored lines: the mapped components and totals its FY2025 column states.
const STORED_876 = {
  ZVIA: ["cash_and_equivalents"],
  PEP: ["cash_and_equivalents", "short_term_investments", "debt_current", "long_term_debt_noncurrent"],
  KO: ["cash_and_equivalents", "marketable_securities", "other_short_term_investments", "commercial_paper", "other_short_term_borrowings", "long_term_debt_and_lease_current", "long_term_debt_and_lease_noncurrent"],
  KDP: ["cash_and_equivalents", "debt_current", "long_term_debt_current", "long_term_debt_noncurrent"],
  MNST: ["cash_and_equivalents", "short_term_investments"],
} as const;
// The 10-K's own column, where the cut download holds it (MNST, KDP); none for the others.
const statedOf = (name: keyof typeof REVIEWED) =>
  name === "MNST" || name === "KDP" ? secStatedConcepts(REVIEWED_FACTS[name], K_876[name].accn, "2025-12-31") : new Set<string>();
const sides = (name: keyof typeof REVIEWED, options: Readonly<{ metaLinks?: unknown; cik?: number; stated?: ReadonlySet<string> }> = {}) => [...unreadBalanceSides(
  secBalanceSheetFace(options.metaLinks ?? REVIEWED[name]),
  { cik: options.cik ?? CIK_876[name], lines: new Set([...TOTALS, ...STORED_876[name]]), stated: options.stated ?? statedOf(name) },
)].sort();

test("the reviewed 10-Ks read the sides their balance sheets present in full, and an unreviewed line still proves nothing (#876)", () => {
  assert.deepEqual(sides("ZVIA"), [], "every ZVIA line is reviewed or mapped");
  assert.deepEqual(sides("PEP"), ["cash"], "PEP's equity-method and other investments may hold securities");
  assert.deepEqual(sides("KO"), ["cash", "debt"],
    "KO's NotesAndLoansPayable is unmapped, and its liabilities held for sale hold 1.435B of borrowings in KO's own concepts");
  assert.deepEqual(sides("KDP"), [], "KDP's structured payables, equity-method investees and restricted cash are reviewed");
  assert.deepEqual(sides("MNST"), ["cash"], "MNST's long-term investments may hold securities; its debt side reads");

  // NotesAndLoansPayable may total current and noncurrent notes (Weyerhaeuser), so it stays an unread line.
  for (const concept of ["NotesPayableCurrent", "LinesOfCreditCurrent", "NotesAndLoansPayable", "LiabilitiesOfDisposalGroupIncludingDiscontinuedOperation"]) {
    const added = withLine(REVIEWED.ZVIA, `us-gaap_${concept}`, { localname: concept, crdr: "credit" });
    assert.deepEqual(sides("ZVIA", { metaLinks: added }), ["cash", "debt"], concept);
  }
  for (const concept of ["EquityMethodInvestments", "OtherInvestments"]) {
    const added = withLine(REVIEWED.ZVIA, `us-gaap_${concept}`, { localname: concept, crdr: "debit" });
    assert.deepEqual(sides("ZVIA", { metaLinks: added }), ["cash"], `${concept} may hold investments, never borrowings`);
  }
  const company = withLine(REVIEWED.ZVIA, "zvia_AccruedPromotions", { nsuri: "http://www.zevia.com/20251231", localname: "AccruedPromotions", crdr: "credit" });
  assert.deepEqual(sides("ZVIA", { metaLinks: company }), ["cash", "debt"], "an unreviewed company line may be any line");
});

test("a company line reads only for the issuer and balance it was reviewed with (#876)", () => {
  assert.deepEqual(sides("KDP", { cik: CIK_876.PEP }), ["cash", "debt"], "kdp:StructuredPayablesCurrent on another CIK");
  assert.deepEqual(sides("MNST", { cik: CIK_876.KDP }), ["cash", "debt"], "mnst:AccruedPromotionalAllowancesLiabilitiesCurrent on another CIK");
  const flipped = withLine(REVIEWED.MNST, "mnst_AccruedPromotionalAllowancesLiabilitiesCurrent", {
    nsuri: "http://www.monsterbevcorp.com/20251231", localname: "AccruedPromotionalAllowancesLiabilitiesCurrent", crdr: "debit",
  });
  assert.deepEqual(sides("MNST", { metaLinks: flipped }), ["cash", "debt"], "a reviewed line with another balance is no reviewed line");
  const another = withLine(REVIEWED.KDP, "kdp_SupplierFinanceLoans", { nsuri: "http://www.keurigdrpepper.com/20251231", localname: "SupplierFinanceLoans", crdr: "credit" });
  assert.deepEqual(sides("KDP", { metaLinks: another }), ["cash", "debt"], "an unreviewed line of a reviewed issuer");
  // KDP's equity-method investees are reviewed for KDP alone: the same us-gaap line still blocks another issuer's cash side.
  assert.deepEqual(sides("PEP"), ["cash"]);
});

test("a line the 10-K leaves empty on its balance date holds nothing, only where companyfacts holds every cell (#876)", () => {
  // MNST's balance sheet presents long-term debt for 2024 alone (373.951M, repaid in April 2025): its 2025 cell is empty.
  const stated = statedOf("MNST");
  assert.ok(stated.has("Assets") && !stated.has("LongTermDebtNoncurrent"));
  assert.deepEqual(sides("MNST", { stated: new Set() }), ["cash", "debt"], "without the 10-K's column the stored statement's lack proves nothing");
  assert.deepEqual(sides("MNST", { stated: new Set([...stated, "LongTermDebtNoncurrent"]) }), ["cash", "debt"],
    "a cell the 10-K states that the store lacks stays unread");
  const dimensional = withLine(REVIEWED.MNST, "us-gaap_DebtInstrumentAxis", { localname: "DebtInstrumentAxis", xbrltype: "stringItemType" });
  assert.equal(secBalanceSheetFace(dimensional)?.dimensional, true);
  assert.deepEqual(sides("MNST", { metaLinks: dimensional }), ["cash", "debt"], "on a statement with an axis a cell may be a dimensional fact companyfacts lacks");
  const member = withLine(REVIEWED.MNST, "us-gaap_RelatedPartyMember", { localname: "RelatedPartyMember", xbrltype: "domainItemType" });
  assert.deepEqual(sides("MNST", { metaLinks: member }), ["cash", "debt"]);
  const table = withLine(REVIEWED.MNST, "us-gaap_StatementTable", { localname: "StatementTable", xbrltype: "stringItemType" });
  assert.equal(secBalanceSheetFace(table)?.dimensional, true);
  assert.deepEqual(sides("MNST", { metaLinks: table }), ["cash", "debt"], "a presented hypercube table marks the statement dimensional");
  const otherFiling = multiFactsOf({ Assets: [{ ...Q1, end: "2025-12-31", val_token: "1" }] });
  assert.deepEqual([...secStatedConcepts(otherFiling, K25.accn, "2025-12-31")], [], "another filing's Assets for the same date never satisfies the 10-K's column");
  assert.deepEqual(sides("MNST", { stated: secStatedConcepts(otherFiling, K25.accn, "2025-12-31") }), ["cash", "debt"]);
  // An empty unmapped line holds nothing either; one with a balance-date value is read as before.
  const notes = withLine(REVIEWED.MNST, "us-gaap_NotesPayableCurrent", { localname: "NotesPayableCurrent", crdr: "credit" });
  assert.deepEqual(sides("MNST", { metaLinks: notes }), ["cash"]);
  assert.deepEqual(sides("MNST", { metaLinks: notes, stated: new Set([...stated, "NotesPayableCurrent"]) }), ["cash", "debt"]);
  assert.equal(secBalanceSheetFace(REVIEWED.KO)?.dimensional, true, "KO's balance sheet presents a scenario axis");
});

test("MNST's and KDP's FY2025 10-Ks prove their dropped lines absent; another issuer's CIK proves nothing (#876)", async () => {
  const record = async (name: "MNST" | "KDP", cik: number = CIK_876[name]) => {
    const queries: unknown[][] = [];
    const { accn, filed } = K_876[name];
    await recordSecBalanceAbsences(
      { query: async (_text: string, values: unknown[] = []) => { queries.push(values); return { rows: [] }; } },
      async (path) => secFetched(REVIEWED[name], { url: path, completed_at: "2026-12-08T10:00:00.000Z" }),
      {
        issuerId: "33333333-3333-4333-8333-333333333333", cik, accessionNumber: accn, sourceId: sourceIdForAccession(accn),
        balanceDate: "2025-12-31", filed, lines: new Set([...TOTALS, ...STORED_876[name]]), facts: REVIEWED_FACTS[name], logger: { warn: () => {} },
      },
    );
    return queries.map((values) => values[1]);
  };
  assert.deepEqual(await record("MNST"), [DEBT_COMPONENTS], "a debt-free balance sheet whose debt side reads proves every debt component absent");
  assert.deepEqual(await record("KDP"), [["marketable_securities_noncurrent", "long_term_debt_and_lease_noncurrent"]],
    "the 2017 noncurrent securities and long-term obligations with leases");
  assert.deepEqual(await record("MNST", CIK_876.ZVIA), []);
  assert.deepEqual(await record("KDP", CIK_876.PEP), []);
});

test("a 10-K balance sheet with no debt line proves every debt component absent once its debt side reads in full; a dropped investment line beside it too (#876)", async () => {
  const ZVIA_K = "0001437749-26-005601";
  const concept = (values: ReadonlyArray<Partial<SecConceptValue> & { end: string }>) => ({
    label: "", description: "",
    units: { USD: values.map((value) => ({ val: 1, accn: "0000950170-23-007267", fy: 2022, fp: "FY", form: "10-K", filed: "2023-03-10", ...value })) },
  });
  // ZVIA's download: cash each year, short-term investments last at 2022, no debt line ever.
  const facts = {
    cik: 1854139, entityName: "Zevia PBC",
    facts: { "us-gaap": {
      CashAndCashEquivalentsAtCarryingValue: concept([{ end: "2022-12-31" }, { end: "2025-12-31", accn: ZVIA_K, fy: 2025, filed: "2026-02-25" }]),
      ShortTermInvestments: concept([{ end: "2022-12-31" }]),
    } },
  } as unknown as SecCompanyFacts;
  const record = async (options: { metaLinks?: unknown; lines?: ReadonlyArray<string>; facts?: SecCompanyFacts } = {}) => {
    const requests: string[] = [];
    const queries: unknown[][] = [];
    await recordSecBalanceAbsences(
      { query: async (_text: string, values: unknown[] = []) => { queries.push(values); return { rows: [] }; } },
      async (path) => { requests.push(path); return secFetched(options.metaLinks ?? REVIEWED.ZVIA, { url: path, completed_at: "2026-12-08T10:00:00.000Z" }); },
      {
        issuerId: "22222222-2222-4222-8222-222222222222",
        cik: 1854139,
        accessionNumber: ZVIA_K,
        sourceId: sourceIdForAccession(ZVIA_K),
        balanceDate: "2025-12-31",
        filed: "2026-02-25",
        lines: new Set(options.lines ?? [...TOTALS, "cash_and_equivalents"]),
        facts: options.facts ?? facts,
        logger: { warn: () => {} },
      },
    );
    return { requests, metrics: queries.map((values) => values[1]) };
  };

  const proven = await record();
  assert.deepEqual(proven.requests, [secMetaLinksUrl(1854139, ZVIA_K)]);
  assert.deepEqual(proven.metrics, [["short_term_investments", ...DEBT_COMPONENTS]]);
  const neverHeld = await record({ facts: { ...facts, facts: { "us-gaap": { CashAndCashEquivalentsAtCarryingValue: facts.facts["us-gaap"]!.CashAndCashEquivalentsAtCarryingValue! } } } });
  assert.deepEqual(neverHeld.metrics, [DEBT_COMPONENTS], "no debt line ever reported: still one request, every debt component proven");

  const borrowing = await record({ metaLinks: withLine(REVIEWED.ZVIA, "us-gaap_NotesPayableCurrent", { localname: "NotesPayableCurrent", crdr: "credit" }) });
  assert.deepEqual(borrowing.metrics, [], "an unreviewed line may be borrowings: neither side proves anything");
  const paidOff = await record({ metaLinks: withLine(REVIEWED.ZVIA, "us-gaap_LongTermDebtNoncurrent", { localname: "LongTermDebtNoncurrent", crdr: "credit" }) });
  assert.deepEqual(paidOff.metrics, [["short_term_investments"]], "a debt line the balance sheet presents but the stored statement lacks, with no cell companyfacts shows empty, leaves the debt side unread");
  assert.deepEqual((await record({ metaLinks: REVIEWED.MNST })).metrics, [], "a company line reviewed for another issuer proves nothing");

  const indebted = await record({ lines: [...TOTALS, "cash_and_equivalents", "long_term_debt_noncurrent"], metaLinks: withLine(REVIEWED.ZVIA, "us-gaap_LongTermDebtNoncurrent", { localname: "LongTermDebtNoncurrent", crdr: "credit" }) });
  assert.deepEqual(indebted.metrics, [["short_term_investments"]], "with a debt line, only components reported before are candidates");
  const nothingDropped = await record({ lines: [...TOTALS, "cash_and_equivalents", "long_term_debt_noncurrent"], facts: { ...facts, facts: { "us-gaap": {} } } });
  assert.deepEqual([nothingDropped.requests, nothingDropped.metrics], [[], []], "nothing dropped and a debt line on file: no request");
});

// The 2025-2026 10-Ks of the review that widened HOLDS_NO_COMPONENT and CASH_SIDE_ONLY_UNMAPPED (ADR 0006,
// 2026-12-09), each MetaLinks.json cut to its balance-sheet role, beside the face concepts its companyfacts
// column states for the balance date. DOCU's FY2026 10-K joined them with the AFS debt securities excluding
// accrued interest, which it presents current and noncurrent.
type CutFiling = Readonly<{ cik: number; accn: string; date: string; stated: ReadonlyArray<string>; metaLinks: unknown }>;
const SURVEYED = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-2026-survey.json", import.meta.url), "utf8")) as Record<string, CutFiling>;
// The stored statement: each mapped face line the 10-K states for the date.
const storedOf = (face: SecBalanceSheetFace, stated: ReadonlySet<string>) =>
  new Set([...face.concepts.keys()].flatMap((concept) => stated.has(concept) && US_GAAP_TO_METRIC_KEY[concept] ? [US_GAAP_TO_METRIC_KEY[concept]!] : []));
// A cut filing's unread lines by side, under its own CIK and index unless another is given.
const unreadOf = (filing: CutFiling, options: Readonly<{ cik?: number; metaLinks?: unknown }> = {}) => {
  const face = secBalanceSheetFace(options.metaLinks ?? filing.metaLinks)!;
  const stated = new Set(filing.stated);
  const { cash, debt } = unreadBalanceLines(face, { cik: options.cik ?? filing.cik, lines: storedOf(face, stated), stated });
  return { cash: [...cash].sort(), debt: [...debt].sort() };
};
const surveyedSides = (ticker: string) => Object.entries(unreadOf(SURVEYED[ticker]!)).flatMap(([side, lines]) => lines.length > 0 ? [side] : []);

test("the surveyed 2025-2026 10-Ks read the sides the widened lists cover; borrowings and bank lines still prove nothing", () => {
  for (const ticker of ["HD", "MRK", "TXN", "TJX", "NKE", "DOCU"]) assert.deepEqual(surveyedSides(ticker), [], `${ticker}: every line is listed or mapped`);
  assert.deepEqual(surveyedSides("ABBV"), ["cash"], "ABBV: long-term investments, and prepaid expenses and other, an unclassified catch-all");
  assert.deepEqual(surveyedSides("CRM"), ["cash"], "CRM: 7.591B of strategic investments; its payables line holds a finance lease, no borrowing");
  assert.deepEqual(surveyedSides("AMAT"), ["cash"], "AMAT: long-term investments");
  assert.deepEqual(surveyedSides("TGT"), ["cash"], "TGT: a cash and short-term investments subtotal");
  assert.deepEqual(surveyedSides("DHR"), ["cash"], "DHR: its cash line includes restricted cash");
  assert.deepEqual(surveyedSides("WMT"), [], "WMT: finance lease liabilities on lines of their own, debt it states (#949)");
  // A borrowing adds into Liabilities, so it holds no cash (#965).
  assert.deepEqual(surveyedSides("ORCL"), ["debt"], "ORCL: NotesPayableCurrent");
  assert.deepEqual(surveyedSides("QCOM"), ["cash", "debt"], "QCOM: RestrictedCashCurrent; LongTermDebt, and OtherLiabilities, which AXP's 10-K shows can hold bank overdrafts");
  assert.deepEqual(surveyedSides("ADBE"), ["debt"], "ADBE: LongTermDebt");
  assert.deepEqual(surveyedSides("JPM"), ["cash", "debt"], "JPM: its trading and company lines keep cash unread; its deposits, liabilities, keep only debt unread (#965)");
});

// unreadBalanceLines reads a mapped concept by its metric, so a balance concept mapped for another use (working capital, the EV
// bridge) skips the unmapped lines' fail-closed rule: each one is reviewed and listed, never read as holding nothing by default.
test("every mapped balance concept that is not a cash or debt component is listed in HOLDS_NO_COMPONENT", () => {
  const componentKeys = new Set<string>([...BALANCE_COMPONENTS.map((component) => component.metric_key), ...FINANCE_LEASE_KEYS]);
  const unlisted = Object.entries(US_GAAP_TO_METRIC_KEY)
    .filter(([concept, key]) => BALANCE_KEYS.has(key) && !componentKeys.has(key) && !HOLDS_NO_COMPONENT.has(concept))
    .map(([concept]) => concept);
  assert.deepEqual(unlisted, []);
});

test("no line sits in two lists, a cash-side line never blocks debt, and the lines left out fail closed on both sides", () => {
  const mapped = new Set(Object.keys(US_GAAP_TO_METRIC_KEY));
  const componentKeys = new Set<string>([...BALANCE_COMPONENTS.map((component) => component.metric_key), ...FINANCE_LEASE_KEYS]);
  const mappedComponents = new Set(Object.entries(US_GAAP_TO_METRIC_KEY).filter(([, key]) => componentKeys.has(key)).map(([concept]) => concept));
  for (const concept of HOLDS_NO_COMPONENT) assert.ok(!CASH_SIDE_ONLY_UNMAPPED.has(concept) && !mappedComponents.has(concept), concept);
  for (const concept of CASH_SIDE_ONLY_UNMAPPED) assert.ok(!mapped.has(concept), concept);
  const lone = (concept: string, crdr: "debit" | "credit") =>
    [...unreadBalanceSides({ role: "r", concepts: new Map([[concept, crdr]]), assets: new Set(), outsideLiabilities: new Set(), outsideAssets: new Set(), lseChildren: new Map(), dimensional: false }, { cik: 1, lines: new Set(), stated: new Set() })].sort();
  for (const concept of CASH_SIDE_ONLY_UNMAPPED) assert.deepEqual(lone(concept, "debit"), ["cash"], concept);
  // A cash component the stored statement lacks leaves the cash side alone unread.
  for (const concept of ["DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent", "DebtSecuritiesAvailableForSaleExcludingAccruedInterestNoncurrent"]) {
    assert.ok(mapped.has(concept), concept);
    assert.deepEqual(lone(concept, "debit"), ["cash"], concept);
  }
  // A debt component the stored statement lacks leaves the debt side alone unread (#887).
  for (const concept of ["LongTermNotesAndLoans", "ConvertibleLongTermNotesPayable"]) {
    assert.ok(mapped.has(concept), concept);
    assert.deepEqual(lone(concept, "credit"), ["debt"], concept);
  }
  // So does a finance lease, which is debt (#949); a capital lease obligation is the same liability before ASC 842.
  for (const concept of ["FinanceLeaseLiabilityCurrent", "FinanceLeaseLiabilityNoncurrent", "FinanceLeaseLiability", "CapitalLeaseObligationsCurrent", "CapitalLeaseObligationsNoncurrent", "CapitalLeaseObligations"]) {
    assert.ok(mapped.has(concept), concept);
    assert.deepEqual(lone(concept, "credit"), ["debt"], concept);
  }
  // Pin unclassified "other assets" catch-alls by name so moving either into HOLDS_NO_COMPONENT fails this test.
  for (const concept of ["PrepaidExpenseAndOtherAssets", "OtherAssets"]) assert.deepEqual(lone(concept, "debit"), ["cash"], concept);
  const leftOut: ReadonlyArray<readonly [string, "debit" | "credit"]> = [
    ["NotesAndLoansReceivableNetCurrent", "debit"], ["NotesAndLoansReceivableNetNoncurrent", "debit"],
    ["LiabilitiesOfDisposalGroupIncludingDiscontinuedOperation", "credit"], ["LiabilitiesOfDisposalGroupIncludingDiscontinuedOperationCurrent", "credit"],
    ["LiabilitiesOfDisposalGroupIncludingDiscontinuedOperationNoncurrent", "credit"], ["LongTermDebt", "credit"], ["NotesPayable", "credit"],
    ["NotesPayableCurrent", "credit"], ["SecuredDebt", "credit"], ["ShortTermBankLoansAndNotesPayable", "credit"], ["NotesAndLoansPayable", "credit"],
    ["LongTermNotesPayable", "credit"], ["BankOverdrafts", "credit"],
    ["OtherLiabilities", "credit"], ["LiabilityForClaimsAndClaimsAdjustmentExpense", "credit"], ["UnearnedPremiums", "credit"],
    ["SeparateAccountsLiability", "credit"], ["DepositLiabilityCurrent", "credit"], ["FundsHeldForClients", "debit"],
  ];
  for (const [concept, crdr] of leftOut) assert.deepEqual(lone(concept, crdr), ["cash", "debt"], concept);
});

// The debt-side lines each surveyed 10-K presents that nothing reads (#886): what total debt would leave out.
const surveyedDebtLines = (ticker: string) => unreadOf(SURVEYED[ticker]!).debt;

test("a debit line the balance sheet's calculation adds into Assets may hold cash-side securities, never debt (#886)", () => {
  const nvda = secBalanceSheetFace(METALINKS.NVDA)!;
  assert.ok(nvda.assets.has("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"), "NVDA's marketable securities add into its current assets");
  assert.ok(!nvda.assets.has("LongTermDebtNoncurrent") && !nvda.assets.has("AccountsPayableCurrent"), "a credit line is no asset line");
  const nvdaLines = unreadBalanceLines(nvda, { cik: 1045810, lines: NVDA_K26_LINES, stated: secStatedConcepts(NVDA_FACTS, NVDA_K26.accessionNumber, NVDA_K26.date) });
  assert.deepEqual(nvdaLines.debt, [], "NVDA's debt side reads, so its 8.468B of debt stays certified");
  assert.ok(nvdaLines.cash.includes("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"), "its cash side stays unread, so its 10-Q's debt securities still fill it");
  // The same line with no calculation, adding into a liability, or subtracted, may be any line.
  const nvdaRole = nvda.role;
  const line = "nvda_MarketableSecuritiesAndEquitySecuritiesFVNI";
  for (const calculation of [undefined, { [nvdaRole]: { parentTag: "us-gaap_LiabilitiesCurrent", weight: 1 } }, { [nvdaRole]: { parentTag: "us-gaap_AssetsCurrent", weight: -1 } }, { "another-role": { parentTag: "us-gaap_AssetsCurrent", weight: 1 } }]) {
    const moved = secBalanceSheetFace(withLine(METALINKS.NVDA, line, {
      nsuri: "http://www.nvidia.com/20260125", localname: "MarketableSecuritiesAndEquitySecuritiesFVNI", crdr: "debit", ...(calculation === undefined ? {} : { calculation }),
    }))!;
    assert.ok(!moved.assets.has("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"), JSON.stringify(calculation));
  }
  // A credit line is never an asset line, even where a calculation adds it into Assets.
  const credit = secBalanceSheetFace(withLine(METALINKS.NVDA, line, {
    nsuri: "http://www.nvidia.com/20260125", localname: "MarketableSecuritiesAndEquitySecuritiesFVNI", crdr: "credit", calculation: { [nvdaRole]: { parentTag: "us-gaap_AssetsCurrent", weight: 1 } },
  }))!;
  assert.ok(!credit.assets.has("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"));
  // Each parent on the way is a debit line the index lists: a debit subtotal passes the line on, a credit one never does.
  const through = (crdr: "debit" | "credit") => withLine(withLine(METALINKS.NVDA, line, {
    nsuri: "http://www.nvidia.com/20260125", localname: "MarketableSecuritiesAndEquitySecuritiesFVNI", crdr: "debit", calculation: { [nvdaRole]: { parentTag: "nvda_Subtotal", weight: 1 } },
  }), "nvda_Subtotal", { nsuri: "http://www.nvidia.com/20260125", localname: "Subtotal", crdr, calculation: { [nvdaRole]: { parentTag: "us-gaap_AssetsCurrent", weight: 1 } } });
  assert.ok(secBalanceSheetFace(through("debit"))!.assets.has("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"));
  assert.ok(!secBalanceSheetFace(through("credit"))!.assets.has("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"), "a credit subtotal is no asset, whatever it adds into");
  // A calculation that loops never reaches Assets.
  const looped = withLine(withLine(METALINKS.NVDA, line, { nsuri: "x", localname: "MarketableSecuritiesAndEquitySecuritiesFVNI", crdr: "debit", calculation: { [nvdaRole]: { parentTag: "nvda_Other", weight: 1 } } }),
    "nvda_Other", { nsuri: "x", localname: "Other", crdr: "debit", calculation: { [nvdaRole]: { parentTag: line, weight: 1 } } });
  assert.ok(!secBalanceSheetFace(looped)!.assets.has("nvda:MarketableSecuritiesAndEquitySecuritiesFVNI"));
});

test("the debt side of each surveyed balance sheet names the lines total debt would leave out (#886)", () => {
  for (const ticker of ["HD", "MRK", "TXN", "TJX", "NKE", "DOCU", "ABBV", "CRM", "AMAT", "TGT", "DHR"]) assert.deepEqual(surveyedDebtLines(ticker), [], ticker);
  assert.deepEqual(surveyedDebtLines("ORCL"), ["NotesPayableCurrent"], "ORCL: its 7.199B of current notes; its 122.342B of noncurrent notes and loans read (#887)");
  assert.deepEqual(surveyedDebtLines("ADBE"), ["LongTermDebt"]);
  assert.deepEqual(surveyedDebtLines("QCOM"), ["LongTermDebt", "OtherLiabilities"], "QCOM: its restricted cash adds into its current assets");
  assert.deepEqual(surveyedDebtLines("WMT"), [], "WMT: its finance leases are debt it states on lines of their own (#949)");
  assert.ok(surveyedDebtLines("JPM").length > 0, "a bank's deposits and company lines");
  const ko = secBalanceSheetFace(REVIEWED.KO)!;
  assert.deepEqual([...unreadBalanceLines(ko, { cik: CIK_876.KO, lines: new Set([...TOTALS, ...STORED_876.KO]), stated: new Set() }).debt].sort(),
    ["LiabilitiesOfDisposalGroupIncludingDiscontinuedOperation", "NotesAndLoansPayable"], "KO: its notes and the borrowings held for sale");
});

test("each 10-K's face read records the debt-side lines nothing reads, or why the face was not read, dated when it was tried (#886)", async () => {
  const record = async (options: Readonly<{ metaLinks?: unknown; fail?: Error; lines?: ReadonlyArray<string>; facts?: SecCompanyFacts; query?: () => Promise<{ rows: never[] }> }> = {}) => {
    const queries: unknown[][] = [];
    const requests: string[] = [];
    const warnings: unknown[] = [];
    await recordSecBalanceFaceRead(
      { query: options.query ?? (async (_text: string, values: unknown[] = []) => { queries.push(values); return { rows: [] }; }) },
      async (path) => {
        requests.push(path);
        if (options.fail) throw options.fail;
        return secFetched(options.metaLinks ?? METALINKS.MSFT, { url: path, completed_at: "2026-12-09T10:00:00.000Z" });
      },
      {
        issuerId: "11111111-1111-4111-8111-111111111111", cik: 789019, accessionNumber: K26, sourceId: sourceIdForAccession(K26), balanceDate: "2026-06-30", filed: "2026-07-29",
        lines: new Set(options.lines ?? ["total_assets", "cash_and_equivalents", "short_term_investments", "long_term_debt_current", "long_term_debt_noncurrent"]),
        facts: options.facts ?? MSFT_FACTS, attemptedAt: "2026-12-09T09:59:00.000Z", logger: { warn: (...entry: unknown[]) => warnings.push(entry) },
      },
    );
    return { queries, requests, warnings };
  };
  const index = secMetaLinksUrl(789019, K26);
  const read = await record();
  assert.deepEqual(read.requests, [index]);
  const [[issuer, period, source, ref, hash, role, unread, failure, filedAt, observed]] = read.queries as [unknown[]];
  assert.deepEqual([issuer, period, source, ref, role, unread, failure, filedAt, observed], [
    "11111111-1111-4111-8111-111111111111", "2026-06-30", sourceIdForAccession(K26), index, MSFT_ROLE, [], null, "2026-07-29T00:00:00.000Z", "2026-12-09T10:00:00.000Z",
  ], "MSFT's debt side reads in full");
  assert.match(String(hash), /^[0-9a-f]{64}$/u);
  // Nothing unread, so no amounts; the ceiling is 758.376B of liabilities and equity less 442.387B of equity, MSFT's stated liabilities.
  assert.deepEqual(read.queries[0]!.slice(12), ["[]", JSON.stringify({ value: "315989000000", subtracted: ["StockholdersEquity"] })]);

  const stating = structuredClone(MSFT_FACTS);
  stating.facts["us-gaap"]!.SecuredDebt = { label: "", description: "", units: { USD: [{ end: "2026-06-30", val: 1, accn: K26, fy: 2026, fp: "FY", form: "10-K", filed: "2026-07-29" }] } } as never;
  const notes = await record({ metaLinks: withLine(METALINKS.MSFT, "us-gaap_SecuredDebt", { localname: "SecuredDebt", crdr: "credit" }), facts: stating });
  assert.deepEqual(notes.queries[0]![6], ["SecuredDebt"], "an unmapped borrowing line");
  const both = structuredClone(stating);
  both.facts["us-gaap"]!.NotesPayableCurrent = structuredClone(stating.facts["us-gaap"]!.SecuredDebt!);
  const credit = (localname: string) => ({ localname, crdr: "credit" });
  const listed = await record({ metaLinks: withLine(withLine(METALINKS.MSFT, "us-gaap_SecuredDebt", credit("SecuredDebt")), "us-gaap_NotesPayableCurrent", credit("NotesPayableCurrent")), facts: both });
  assert.deepEqual(listed.queries[0]![6], ["NotesPayableCurrent", "SecuredDebt"], "by name, whatever order the index lists them in");
  const unstored = await record({ lines: ["total_assets", "cash_and_equivalents", "short_term_investments", "long_term_debt_noncurrent"] });
  assert.deepEqual(unstored.queries[0]![6], ["LongTermDebtCurrent"], "a mapped debt line the store lacks");
  const company = await record({ metaLinks: withLine(METALINKS.MSFT, "msft_Borrowings", { nsuri: "http://www.microsoft.com/20260630", localname: "Borrowings", crdr: "credit" }) });
  assert.deepEqual(company.queries[0]![6], ["msft:Borrowings"], "a company line may be any line");

  const failed = await record({ fail: new Error("sec_edgar: HTTP 503") });
  assert.deepEqual(failed.queries[0], [
    "11111111-1111-4111-8111-111111111111", "2026-06-30", sourceIdForAccession(K26), index, null, null, null,
    "its index could not be fetched (sec_edgar: HTTP 503)", "2026-07-29T00:00:00.000Z", "2026-12-09T09:59:00.000Z", null, null, null, null,
  ], "a failed fetch is a failure, never a balance sheet with nothing unread");
  const twoBalanceSheets = structuredClone(METALINKS.MSFT) as { instance: Record<string, { report: Record<string, { role: string }>; tag: Record<string, { presentation: string[] }> }> };
  const [instance] = Object.values(twoBalanceSheets.instance);
  const income = Object.values(instance!.report).find((report) => report.role.includes("INCOMESTATEMENTS"))!;
  instance!.tag["us-gaap_Assets"]!.presentation.push(income.role);
  instance!.tag["us-gaap_LiabilitiesAndStockholdersEquity"]!.presentation.push(income.role);
  const unreadable = await record({ metaLinks: twoBalanceSheets });
  assert.deepEqual(unreadable.queries[0]!.slice(5, 8), [null, null, "its index presents no single balance sheet whose monetary lines each have a debit or credit balance"]);
  assert.match(String(unreadable.queries[0]![4]), /^[0-9a-f]{64}$/u, "an index read but not understood keeps its hash");

  // Only the fetch's failure is a failed read: a fault reading a fetched index throws.
  const broken = { ...MSFT_FACTS, facts: { "us-gaap": { Assets: { label: "", description: "", units: null } } } } as never;
  await assert.rejects(record({ facts: broken }), TypeError);
  const merged = await record({ query: async () => { throw Object.assign(new Error("insert or update violates fk"), { code: "23503" }); } });
  assert.equal(merged.warnings.length, 1, "a concurrent issuer merge skips the read");
  await assert.rejects(record({ query: async () => { throw new Error("connection reset"); } }), /connection reset/, "any other write failure throws");
});

// The FY2025 10-Ks of PLTR, ISRG, ABT and PM (#887), cut as the survey's are, beside the face concepts each states.
const REVIEWED_887 = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-887.json", import.meta.url), "utf8")) as Record<"PLTR" | "ISRG" | "ABT" | "PM", CutFiling>;
const tagOf = (filing: CutFiling, id: string) => Object.values((filing.metaLinks as MetaLinksTags).instance)[0]!.tag[id]!;

test("PLTR's customer deposits and ABT's long-term liabilities line read for their issuer and balance alone; ISRG's and PM's company lines are assets (#887)", () => {
  assert.deepEqual(unreadOf(REVIEWED_887.PLTR), { cash: [], debt: [] }, "PLTR: refundable customer advances, a contract liability");
  assert.deepEqual(unreadOf(REVIEWED_887.ABT), { cash: ["LongTermInvestments", "abt:PrepaidExpenseAndOtherReceivables"], debt: [] },
    "ABT: pensions, tax, operating leases and other; its debt is its two debt lines");
  // Neither is reviewed: each adds into Assets, so each leaves the cash side alone unread.
  assert.deepEqual(unreadOf(REVIEWED_887.ISRG), { cash: ["isrg:IntangibleAndOtherAssets"], debt: [] });
  assert.deepEqual(unreadOf(REVIEWED_887.PM), { cash: ["LongTermInvestments", "pm:InventoryLeafTobacco"], debt: [] });
  const isrgLine = tagOf(REVIEWED_887.ISRG, "isrg_IntangibleAndOtherAssets");
  assert.deepEqual(unreadOf(REVIEWED_887.ISRG, { metaLinks: withLine(REVIEWED_887.ISRG.metaLinks, "isrg_IntangibleAndOtherAssets", { ...isrgLine, calculation: undefined }) }).debt,
    ["isrg:IntangibleAndOtherAssets"], "without its calculation ISRG's line may be any line");

  const pltrDeposits = ["pltr:CustomerDepositCurrent", "pltr:CustomerDepositNoncurrent"];
  // Each adds into PLTR's liabilities, so it holds no cash on any CIK (#965).
  assert.deepEqual(unreadOf(REVIEWED_887.PLTR, { cik: REVIEWED_887.ABT.cik }), { cash: [], debt: pltrDeposits }, "PLTR's lines on another CIK");
  assert.deepEqual(unreadOf(REVIEWED_887.ABT, { cik: REVIEWED_887.PLTR.cik }).debt, ["abt:PostEmploymentObligationsDeferredIncomeTaxesAndOtherLongTermLiabilities"], "ABT's line on another CIK");
  const flipped = withLine(REVIEWED_887.PLTR.metaLinks, "pltr_CustomerDepositCurrent", { ...tagOf(REVIEWED_887.PLTR, "pltr_CustomerDepositCurrent"), crdr: "debit" });
  // Its place under liabilities already keeps it off the cash side (#965), so only the debt half tests the review's balance.
  assert.deepEqual(unreadOf(REVIEWED_887.PLTR, { metaLinks: flipped }), { cash: [], debt: ["pltr:CustomerDepositCurrent"] }, "a reviewed line with another balance");
  const abtLine = "abt_PostEmploymentObligationsDeferredIncomeTaxesAndOtherLongTermLiabilities";
  const abtFlipped = withLine(REVIEWED_887.ABT.metaLinks, abtLine, { ...tagOf(REVIEWED_887.ABT, abtLine), crdr: "debit" });
  assert.deepEqual(unreadOf(REVIEWED_887.ABT, { metaLinks: abtFlipped }).debt, ["abt:PostEmploymentObligationsDeferredIncomeTaxesAndOtherLongTermLiabilities"]);
  for (const [ticker, id] of [["PLTR", "pltr_CustomerFinancing"], ["ABT", "abt_OtherBorrowings"]] as const) {
    const filing = REVIEWED_887[ticker];
    const added = withLine(filing.metaLinks, id, { nsuri: `http://www.${ticker.toLowerCase()}.com/20251231`, localname: id.split("_")[1], crdr: "credit" });
    assert.deepEqual(unreadOf(filing, { metaLinks: added }).debt, [id.replace("_", ":")], `an unreviewed line of ${ticker}`);
  }
});

// The components a cut FY2025 10-K proves absent, from each face concept it states for the date beside an earlier 10-K value its download holds.
const recordCut = async (filing: CutFiling, filed: string, earlier: readonly [string, SecConceptValue], cik = filing.cik) => {
  const usGaap = new Map<string, SecConceptValue[]>(filing.stated.map((concept) => [concept, [{ end: filing.date, val: 1, accn: filing.accn, fy: 2025, fp: "FY", form: "10-K", filed }]]));
  usGaap.set(earlier[0], [...usGaap.get(earlier[0]) ?? [], earlier[1]]);
  const facts = { cik, entityName: "", facts: { "us-gaap": Object.fromEntries([...usGaap].map(([concept, USD]) => [concept, { label: "", description: "", units: { USD } }])) } } as SecCompanyFacts;
  const queries: unknown[][] = [];
  await recordSecBalanceAbsences(
    { query: async (_text: string, values: unknown[] = []) => { queries.push(values); return { rows: [] }; } },
    async (path) => secFetched(filing.metaLinks, { url: path, completed_at: "2026-12-10T10:00:00.000Z" }),
    {
      issuerId: "44444444-4444-4444-8444-444444444444", cik, accessionNumber: filing.accn, sourceId: sourceIdForAccession(filing.accn), balanceDate: filing.date,
      filed, lines: storedOf(secBalanceSheetFace(filing.metaLinks)!, new Set(filing.stated)), facts, logger: { warn: () => {} },
    },
  );
  return queries.map((values) => values[1]);
};

test("each #887 10-K proves what its read sides allow: PLTR and ISRG debt-free, PLTR's 2021 marketable securities, ABT's and PM's dropped borrowings; another CIK proves nothing", async () => {
  const filed = { PLTR: "2026-02-17", ISRG: "2026-02-03", ABT: "2026-02-20", PM: "2026-02-06" } as const;
  const record = (ticker: keyof typeof REVIEWED_887, earlier: readonly [string, SecConceptValue], cik?: number) => recordCut(REVIEWED_887[ticker], filed[ticker], earlier, cik);
  // The newest earlier 10-K value of a component each balance sheet no longer presents.
  const earlier = {
    PLTR: ["MarketableSecurities", { end: "2021-12-31", val: 234_153_000, accn: "0001193125-22-050913", fy: 2021, fp: "FY", form: "10-K", filed: "2022-02-24" }],
    ISRG: ["OtherShortTermInvestments", { end: "2009-12-31", val: 7_600_000, accn: "0001193125-11-020229", fy: 2010, fp: "FY", form: "10-K", filed: "2011-02-01" }],
    ABT: ["ShortTermBorrowings", { end: "2021-12-31", val: 0, accn: "0001104659-22-025141", fy: 2021, fp: "FY", form: "10-K", filed: "2022-02-18" }],
    PM: ["CommercialPaper", { end: "2019-12-31", val: 0, accn: "0001413329-20-000007", fy: 2019, fp: "FY", form: "10-K", filed: "2020-02-07" }],
  } as const;
  assert.deepEqual(await record("PLTR", earlier.PLTR), [["marketable_securities", ...DEBT_COMPONENTS]]);
  assert.deepEqual(await record("ISRG", earlier.ISRG), [DEBT_COMPONENTS], "ISRG's debt side reads by the asset rule; its cash side stays unread");
  assert.deepEqual(await record("ABT", earlier.ABT), [["short_term_borrowings"]], "its cash side stays unread: long-term investments");
  assert.deepEqual(await record("PM", earlier.PM), [["commercial_paper"]]);
  assert.deepEqual(await record("PLTR", earlier.PLTR, REVIEWED_887.ABT.cik), [["marketable_securities"]], "its deposits, liabilities, hold no cash on any CIK (#965); they still withhold debt");
  assert.deepEqual(await record("ABT", earlier.ABT, REVIEWED_887.PLTR.cik), []);
});

// The FY2025 10-Ks of the other 17 issuers #886 withheld only for liabilities likely to hold no borrowing (#887), cut as the others are.
const LIABILITIES_887 = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-887-liabilities.json", import.meta.url), "utf8")) as Record<string, CutFiling>;
// Each issuer's lines in REVIEWED_ISSUER_LINES, all credits; the others' lines are us-gaap ones in HOLDS_NO_COMPONENT.
const REVIEWED_887_LINES: Readonly<Record<string, ReadonlyArray<string>>> = {
  BKNG: ["bkng:DeferredMerchantBookings"], CMCSA: ["cmcsa:AdvanceOnSaleOfInvestment"], COP: ["cop:AssetRetirementObligationsAndAccruedEnvironmentalCostNonCurrent"],
  FCX: ["fcx:EnvironmentalAndAssetRetirementObligationsCurrent", "fcx:EnvironmentalAndAssetRetirementObligationsNoncurrent"], GILD: ["gild:AccruedRebates"],
  HCA: ["hca:IncomeTaxesAndOtherLiabilities", "hca:ProfessionalLiabilityRisks"], IBM: ["ibm:AccruedLiabilitiesAndOtherLiabilitiesCurrent"],
  LLY: ["lly:SalesRebatesAndDiscounts"], MO: ["mo:AccruedSettlementLiabilityCurrent"], NEE: ["nee:AccruedInterestAndTaxes"],
  NFLX: ["nflx:ContentLiabilitiesCurrent", "nflx:ContentLiabilitiesNoncurrent"], UPS: ["ups:AccruedGroupWelfareAndRetirementPlanContributions"],
};
const UBER_UNREAD = ["uber:AccruedLiabilitiesAndOtherLiabilitiesCurrent", "uber:InsuranceReserveCurrent", "uber:InsuranceReserveNoncurrent"];

test("16 of the 17 #887 balance sheets read their debt side; UBER's accrued liabilities, which held its current debt at 2024, and its insurance reserves keep it unread", () => {
  // The cash side's unread lines, which nothing gates: investments, restricted cash, and asset lines the calculation adds into Assets.
  const cash: Record<string, ReadonlyArray<string>> = {
    AMT: ["DeferredRentReceivablesNetNoncurrent", "RestrictedCashAndCashEquivalentsAtCarryingValue"], BKNG: ["LongTermInvestments"],
    CMCSA: ["LongTermInvestments", "cmcsa:FilmMonetizedOnItsOwnAndEntertainmentLicenseAgreementForProgramMaterialIncludingSportsRightsAdvancesCapitalizedCostsNoncurrent"],
    COP: ["LongTermInvestmentsAndReceivablesNet"], ETN: ["etn:LandAndBuildings"],
    FCX: ["IncomeTaxesReceivableNoncurrent", "InventoryNoncurrent", "RestrictedCashAndCashEquivalentsAtCarryingValue", "ValueAddedTaxReceivableCurrent", "fcx:InventoryMillandStockpilesonLeachPadsCurrent", "fcx:Product"],
    GILD: ["CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"], HCA: ["EquityMethodInvestments"],
    IBM: ["InvestmentsAndOtherNoncurrentAssets", "NotesAndLoansReceivableNetNoncurrent", "RestrictedCash", "TradeAndLoansReceivablesHeldForSaleNetNotPartOfDisposalGroup", "ibm:NotesAndLoansReceivableAndNetInvestmentInLeaseHeldForInvestmentNetCurrent"],
    LLY: ["LongTermInvestments"], MDLZ: ["CashAndCashEquivalentsAtCarryingValueIncludingDiscontinuedOperations", "EquityMethodInvestments"],
    MO: ["Investments", "mo:InventoryRawMaterialsPlantMaterialNetofReserves", "mo:OtherInventoryRawMaterialsNetofReserves"],
    NEE: ["DecommissioningFundInvestments", "DerivativeAssetsCurrent", "DerivativeAssetsNoncurrent", "EquityMethodInvestments", "PublicUtilitiesPropertyPlantAndEquipmentNet", "RegulatoryAssetsCurrent", "RegulatoryAssetsNoncurrent"],
    NFLX: ["nflx:ContentAssetsNetNoncurrent"], UPS: [], WM: ["InvestmentsInAffiliatesSubsidiariesAssociatesAndJointVentures", "RestrictedCashAndInvestmentsNoncurrent", "Supplies"],
    // UBER's accrued liabilities and insurance reserves add into its liabilities, so they hold no cash (#965).
    UBER: ["EquityMethodInvestments", "RestrictedCashAndCashEquivalentsAtCarryingValue", "RestrictedCashAndCashEquivalentsNoncurrent", "RestrictedInvestments", "uber:MarketableAndNonMarketableInvestments"],
  };
  assert.equal(Object.keys(LIABILITIES_887).length, 17);
  for (const [ticker, filing] of Object.entries(LIABILITIES_887)) {
    assert.deepEqual(unreadOf(filing), { cash: cash[ticker], debt: ticker === "UBER" ? UBER_UNREAD : [] }, ticker);
  }
});

test("the #887 company lines read for their issuer and balance alone; an unreviewed line beside them still withholds debt", () => {
  for (const [ticker, lines] of Object.entries(REVIEWED_887_LINES)) {
    const filing = LIABILITIES_887[ticker]!;
    assert.deepEqual(unreadOf(filing, { cik: LIABILITIES_887.UBER!.cik }).debt, lines, `${ticker}'s lines on UBER's CIK`);
    for (const line of lines) {
      const id = line.replace(":", "_");
      assert.deepEqual(unreadOf(filing, { metaLinks: withLine(filing.metaLinks, id, { ...tagOf(filing, id), crdr: "debit" }) }).debt, [line], `${line} as a debit`);
    }
  }
  for (const [ticker, filing] of Object.entries(LIABILITIES_887)) {
    const prefix = ticker.toLowerCase();
    const added = withLine(filing.metaLinks, `${prefix}_OtherBorrowings`, { nsuri: `http://www.${prefix}.com/20251231`, localname: "OtherBorrowings", crdr: "credit" });
    assert.deepEqual(unreadOf(filing, { metaLinks: added }).debt, [...ticker === "UBER" ? UBER_UNREAD : [], `${prefix}:OtherBorrowings`].sort(), `an unreviewed line of ${ticker}`);
  }
});

test("the newly read #887 sides prove what their 10-Ks dropped: NEE's 2019 short-term borrowings, IBM's 2019 commercial paper, UPS's 2024 marketable securities; another CIK proves nothing", async () => {
  const { NEE, IBM, UPS } = LIABILITIES_887;
  const earlier = {
    NEE: ["ShortTermBorrowings", { end: "2019-12-31", val: 400_000_000, accn: "0000753308-20-000021", fy: 2019, fp: "FY", form: "10-K", filed: "2020-02-14" }],
    IBM: ["CommercialPaper", { end: "2019-12-31", val: 304_000_000, accn: "0001558370-21-001489", fy: 2020, fp: "FY", form: "10-K", filed: "2021-02-23" }],
    UPS: ["MarketableSecuritiesCurrent", { end: "2024-12-31", val: 206_000_000, accn: "0001090727-25-000019", fy: 2024, fp: "FY", form: "10-K", filed: "2025-02-18" }],
  } as const;
  assert.deepEqual(await recordCut(NEE!, "2026-02-13", earlier.NEE), [["short_term_borrowings"]], "beside its commercial paper and other short-term debt");
  assert.deepEqual(await recordCut(IBM!, "2026-02-24", earlier.IBM), [["commercial_paper"]]);
  assert.deepEqual(await recordCut(UPS!, "2026-02-17", earlier.UPS), [["marketable_securities_current"]], "its cash side reads too: 2025's 3M are equity securities");
  assert.deepEqual(await recordCut(NEE!, "2026-02-13", earlier.NEE, UPS!.cik), []);
  assert.deepEqual(await recordCut(UPS!, "2026-02-17", earlier.UPS, NEE!.cik), [["marketable_securities_current"]], "UPS's reviewed line adds into its liabilities, so it holds no cash on any CIK (#965)");
});

// Unread debt bound (spec 2026-12-22, part 1): a line the face's calculation puts inside Assets or equity, at any weight, is no debt.
const msftWith = (id: string, tag: Record<string, unknown>) => secBalanceSheetFace(withLine(METALINKS.MSFT, id, tag))!;
const unreadDebtOf = (face: SecBalanceSheetFace) => unreadBalanceLines(face, { cik: 789019, lines: new Set(), stated: new Set() }).debt;

test("a contra-asset at weight -1 under Assets is not unread debt", () => {
  const face = msftWith("us-gaap_FinancingReceivableAllowanceForCreditLossExcludingAccruedInterest", {
    localname: "FinancingReceivableAllowanceForCreditLossExcludingAccruedInterest", crdr: "credit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_AssetsCurrent", weight: -1 } },
  });
  assert.ok(!unreadDebtOf(face).includes("FinancingReceivableAllowanceForCreditLossExcludingAccruedInterest"));
});

test("an equity line under StockholdersEquity is not unread debt", () => {
  const face = msftWith("acme_CommonStockHeldInTrust", {
    nsuri: "http://acme.example/2026", localname: "CommonStockHeldInTrust", crdr: "credit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_StockholdersEquity", weight: -1 } },
  });
  assert.ok(!unreadDebtOf(face).includes("acme:CommonStockHeldInTrust"));
});

test("an extension line under Liabilities stays unread debt", () => {
  const face = msftWith("acme_FloorPlanPayable", {
    nsuri: "http://acme.example/2026", localname: "FloorPlanPayable", crdr: "credit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_LiabilitiesCurrent", weight: 1 } },
  });
  assert.ok(unreadDebtOf(face).includes("acme:FloorPlanPayable"));
});

// The cash side's mirror (#965): a line the face's calculation puts inside liabilities or equity, at any weight, holds no cash.
const unreadCashOf = (face: SecBalanceSheetFace) => unreadBalanceLines(face, { cik: 789019, lines: new Set(), stated: new Set() }).cash;

test("a liability or equity line is not unread cash, at any weight (#965)", () => {
  // GRMN's product warranty accrual, under current liabilities.
  const warranty = msftWith("us-gaap_ProductWarrantyAccrualClassifiedCurrent", {
    localname: "ProductWarrantyAccrualClassifiedCurrent", crdr: "credit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_LiabilitiesCurrent", weight: 1 } },
  });
  assert.ok(!unreadCashOf(warranty).includes("ProductWarrantyAccrualClassifiedCurrent"));
  // An AOCI loss is a debit, subtracted from equity.
  const aoci = msftWith("acme_AccumulatedTranslationAdjustment", {
    nsuri: "http://acme.example/2026", localname: "AccumulatedTranslationAdjustment", crdr: "debit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_StockholdersEquity", weight: -1 } },
  });
  assert.ok(!unreadCashOf(aoci).includes("acme:AccumulatedTranslationAdjustment"));
  // A debt discount subtracts from long-term debt: no cash, still unread debt.
  const discount = msftWith("us-gaap_DebtInstrumentUnamortizedDiscount", {
    localname: "DebtInstrumentUnamortizedDiscount", crdr: "debit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_LongTermDebtNoncurrent", weight: -1 } },
  });
  assert.ok(!unreadCashOf(discount).includes("DebtInstrumentUnamortizedDiscount"));
  assert.ok(unreadDebtOf(discount).includes("DebtInstrumentUnamortizedDiscount"));
  // A line straight under L&SE, beside Liabilities and equity.
  const mezzanine = msftWith("acme_RedeemableUnits", {
    nsuri: "http://acme.example/2026", localname: "RedeemableUnits", crdr: "credit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_LiabilitiesAndStockholdersEquity", weight: 1 } },
  });
  assert.ok(!unreadCashOf(mezzanine).includes("acme:RedeemableUnits"));
});

test("a line with no calculation path, or one under Assets, stays unread cash (#965)", () => {
  for (const crdr of ["debit", "credit"] as const) {
    const lone = msftWith("acme_FundsHeld", { nsuri: "http://acme.example/2026", localname: "FundsHeld", crdr });
    assert.ok(unreadCashOf(lone).includes("acme:FundsHeld"), crdr);
    assert.ok(unreadDebtOf(lone).includes("acme:FundsHeld"), crdr);
  }
  const investments = msftWith("acme_Investments", {
    nsuri: "http://acme.example/2026", localname: "Investments", crdr: "debit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_AssetsCurrent", weight: 1 } },
  });
  assert.ok(investments.assets.has("acme:Investments"));
  assert.ok(unreadCashOf(investments).includes("acme:Investments"));
  assert.ok(!unreadDebtOf(investments).includes("acme:Investments"));
});

test("a net-assets face (Assets and Liabilities under equity) hides neither side's lines (#967)", () => {
  // A fund or trust may compute equity as assets less liabilities. A line under Assets is still an asset line,
  // and a line under Liabilities still a liability line: the walk stops at the other side's total.
  const copy = structuredClone(withLine(METALINKS.MSFT, "acme_FundsHeldInTrust", {
    nsuri: "http://acme.example/2026", localname: "FundsHeldInTrust", crdr: "debit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_AssetsCurrent", weight: 1 } },
  })) as MetaLinksTags;
  const tags = Object.values(copy.instance)[0]!.tag;
  (tags["us-gaap_Assets"]!.calculation as Record<string, unknown>)[MSFT_ROLE] = { parentTag: "us-gaap_StockholdersEquity", weight: 1 };
  (tags["us-gaap_Liabilities"]!.calculation as Record<string, unknown>)[MSFT_ROLE] = { parentTag: "us-gaap_StockholdersEquity", weight: -1 };
  tags.acme_LoanPayable = { xbrltype: "monetaryItemType", nsuri: "http://acme.example/2026", presentation: [MSFT_ROLE], localname: "LoanPayable", crdr: "credit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_LiabilitiesCurrent", weight: 1 } } };
  // Lines straight under the side totals and the noncurrent subtotals stop there too.
  for (const [id, parent, crdr] of [["acme_Vault", "us-gaap_Assets", "debit"], ["acme_Escrow", "us-gaap_AssetsNoncurrent", "debit"],
    ["acme_Bonds", "us-gaap_Liabilities", "credit"], ["acme_TermLoan", "us-gaap_LiabilitiesNoncurrent", "credit"]] as const) {
    tags[id] = { xbrltype: "monetaryItemType", nsuri: "http://acme.example/2026", presentation: [MSFT_ROLE], localname: id.slice(5), crdr, calculation: { [MSFT_ROLE]: { parentTag: parent, weight: 1 } } };
  }
  for (const [id, parent] of [["us-gaap_AssetsNoncurrent", "us-gaap_Assets"], ["us-gaap_LiabilitiesNoncurrent", "us-gaap_Liabilities"]] as const) {
    tags[id] = { xbrltype: "monetaryItemType", nsuri: "http://fasb.org/us-gaap/2025", presentation: [MSFT_ROLE], localname: id.slice(8), crdr: parent.endsWith("Assets") ? "debit" : "credit", calculation: { [MSFT_ROLE]: { parentTag: parent, weight: 1 } } };
  }
  const face = secBalanceSheetFace(copy)!;
  for (const line of ["acme:FundsHeldInTrust", "acme:Vault", "acme:Escrow"]) assert.ok(unreadCashOf(face).includes(line), line);
  for (const line of ["acme:LoanPayable", "acme:Bonds", "acme:TermLoan"]) assert.ok(unreadDebtOf(face).includes(line), line);
});

test("lseChildren lists the direct calculation children of LiabilitiesAndStockholdersEquity", () => {
  assert.deepEqual([...secBalanceSheetFace(METALINKS.MSFT)!.lseChildren], [["CommitmentsAndContingencies", 1], ["Liabilities", 1], ["StockholdersEquity", 1]]);
});

// Unread debt bound (spec 2026-12-22, parts 2 and 3): amounts the 10-K states, and the liabilities ceiling.
const D25 = "2025-12-31";
const at = (val_token: string, accn = K25) => ({ ...accn, end: D25, val_token });
const lseFace = (extra: Readonly<Record<string, Record<string, unknown>>> = {}) => {
  let metaLinks: unknown = METALINKS.MSFT;
  for (const [id, tag] of Object.entries(extra)) metaLinks = withLine(metaLinks, id, { crdr: "credit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_LiabilitiesAndStockholdersEquity", weight: 1 } }, ...tag });
  return secBalanceSheetFace(metaLinks)!;
};
const msftTotals = { LiabilitiesAndStockholdersEquity: [at("1000")], StockholdersEquity: [at("-200")], Liabilities: [at("1200")] };

test("secStatedValue returns null when two points for the date disagree", () => {
  const facts = multiFactsOf({ Liabilities: [at("100"), { ...at("101"), filed: "2026-02-21" }] });
  assert.equal(secStatedValue(facts, "Liabilities", K25.accn, D25), null);
  assert.equal(secStatedValue(multiFactsOf({ Liabilities: [at("100"), at("100")] }), "Liabilities", K25.accn, D25), "100");
});

test("liabilitiesCeiling subtracts the equity totals that add into L&SE, a negative one too", () => {
  assert.deepEqual(liabilitiesCeiling(lseFace(), multiFactsOf(msftTotals), K25.accn, D25), { value: "1200", subtracted: ["StockholdersEquity"] });
  // The same in the original and reversed arrival orders of the points.
  const later = { ...K25, accn: "0000000001-27-000010", filed: "2027-02-20" };
  const points = { LiabilitiesAndStockholdersEquity: [at("1000"), at("990", later)], StockholdersEquity: [at("-200"), at("-210", later)], Liabilities: [at("1200")] };
  const reversed = Object.fromEntries(Object.entries(points).map(([concept, values]) => [concept, [...values].reverse()]));
  assert.deepEqual(liabilitiesCeiling(lseFace(), multiFactsOf(reversed), K25.accn, D25), liabilitiesCeiling(lseFace(), multiFactsOf(points), K25.accn, D25));
  assert.equal(liabilitiesCeiling(lseFace(), multiFactsOf(points), K25.accn, D25)?.value, "1200");
});

test("liabilitiesCeiling counts a us-gaap child the 10-K leaves empty as nothing", () => {
  assert.ok(lseFace().lseChildren.has("CommitmentsAndContingencies"));
  assert.deepEqual(liabilitiesCeiling(lseFace(), multiFactsOf(msftTotals), K25.accn, D25)?.value, "1200");
});

test("liabilitiesCeiling is null with a negative child it does not subtract", () => {
  const face = lseFace({ "us-gaap_RetainedEarningsAccumulatedDeficit": { localname: "RetainedEarningsAccumulatedDeficit" } });
  assert.equal(liabilitiesCeiling(face, multiFactsOf({ ...msftTotals, RetainedEarningsAccumulatedDeficit: [at("-50")] }), K25.accn, D25), null);
});

test("liabilitiesCeiling is null with a company-extension child", () => {
  const face = lseFace({ amzn_LeaseLiabilityNoncurrent: { nsuri: "http://amazon.com/20251231", localname: "LeaseLiabilityNoncurrent" } });
  assert.ok(face.lseChildren.has("amzn:LeaseLiabilityNoncurrent"));
  assert.equal(liabilitiesCeiling(face, multiFactsOf(msftTotals), K25.accn, D25), null);
});

test("liabilitiesCeiling is null with no equity total among the children, or a total unstated", () => {
  const { StockholdersEquity: _, ...noEquity } = msftTotals;
  assert.equal(liabilitiesCeiling(lseFace(), multiFactsOf(noEquity), K25.accn, D25), null);
  const face = lseFace({ "us-gaap_StockholdersEquity": { localname: "StockholdersEquity", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_Liabilities", weight: 1 } } } });
  assert.equal(liabilitiesCeiling(face, multiFactsOf(msftTotals), K25.accn, D25), null);
});

test("unreadDebtAmounts takes the stated amount of each us-gaap unread line, and none for an extension line", () => {
  const facts = multiFactsOf({ OtherLiabilitiesNoncurrent: [at("42")], OtherLiabilitiesCurrent: [at("7", { ...K25, accn: "0000000001-26-000099" })] });
  assert.deepEqual(unreadDebtAmounts(facts, K25.accn, D25, ["acme:FloorPlanPayable", "OtherLiabilitiesNoncurrent", "OtherLiabilitiesCurrent"]),
    [{ concept: "OtherLiabilitiesNoncurrent", value: "42" }]);
});

// Each concept's points, and the concepts, in another arrival order (#966): reversed, or odd places before even.
type Arrival = <T>(values: ReadonlyArray<T>) => T[];
const ARRIVALS: ReadonlyArray<Arrival> = [
  (values) => [...values].reverse(),
  (values) => [...values.filter((_, at) => at % 2 === 1), ...values.filter((_, at) => at % 2 === 0)],
];
const arriving = (facts: SecCompanyFacts, order: Arrival): SecCompanyFacts => ({
  ...facts,
  facts: Object.fromEntries(Object.entries(facts.facts).map(([taxonomy, concepts]) => [taxonomy, Object.fromEntries(order(Object.entries(concepts!)).map(([concept, fact]) =>
    [concept, { ...fact, units: Object.fromEntries(Object.entries(fact.units).map(([unit, values]) => [unit, order(values)])) }]))])),
});
const LATER_10K = { ...K25, accn: "0000000001-27-000010", fy: 2026, filed: "2027-02-20" };

test("unreadDebtAmounts is the same in the original, reversed and interleaved arrival orders of the points and the lines (#966)", () => {
  const facts = multiFactsOf({
    OtherLiabilitiesNoncurrent: [at("42"), at("43", LATER_10K), at("42")],
    // The 10-K states two amounts for the date: none stands.
    OtherLiabilitiesCurrent: [at("7"), at("8")],
    SecuredDebt: [at("5", LATER_10K), at("3")],
  });
  const unread = ["acme:FloorPlanPayable", "OtherLiabilitiesNoncurrent", "OtherLiabilitiesCurrent", "SecuredDebt"];
  const expected = [{ concept: "OtherLiabilitiesNoncurrent", value: "42" }, { concept: "SecuredDebt", value: "3" }];
  assert.deepEqual(unreadDebtAmounts(facts, K25.accn, D25, unread), expected);
  for (const order of ARRIVALS) assert.deepEqual(unreadDebtAmounts(arriving(facts, order), K25.accn, D25, order(unread)), expected);
});

test("readSecBalanceFace reads the same in the original, reversed and interleaved arrival orders of the companyfacts points (#966)", async () => {
  // MSFT's FY2026 10-K, with two unread lines it states: one beside a later filing's amount, one twice and differently.
  const filing = { accn: K26, fy: 2026, fp: "FY", form: "10-K", filed: "2026-07-29" };
  const point = (val_token: string, by = filing) => ({ ...by, end: "2026-06-30", val: Number(val_token), val_token });
  const facts = structuredClone(MSFT_FACTS);
  facts.facts["us-gaap"]!.SecuredDebt = { label: "", description: "", units: { USD: [point("5", { ...filing, accn: "0001193125-27-000001", fy: 2027, filed: "2027-07-29" }), point("3")] } };
  facts.facts["us-gaap"]!.NotesPayableCurrent = { label: "", description: "", units: { USD: [point("7"), point("8")] } };
  const metaLinks = withLine(withLine(METALINKS.MSFT, "us-gaap_SecuredDebt", { localname: "SecuredDebt", crdr: "credit" }), "us-gaap_NotesPayableCurrent", { localname: "NotesPayableCurrent", crdr: "credit" });
  const read = (facts: SecCompanyFacts) => readSecBalanceFace(async (path) => secFetched(metaLinks, { url: path, completed_at: "2026-12-09T10:00:00.000Z" }), {
    issuerId: "11111111-1111-4111-8111-111111111111", cik: 789019, accessionNumber: K26, sourceId: sourceIdForAccession(K26), balanceDate: "2026-06-30", filed: "2026-07-29",
    lines: new Set(["total_assets", "cash_and_equivalents", "short_term_investments", "long_term_debt_current", "long_term_debt_noncurrent"]),
    facts, attemptedAt: "2026-12-09T09:59:00.000Z", logger: { warn: () => {} },
  });
  const first = await read(facts);
  assert.deepEqual([first.failure, first.unread_debt_lines, first.off_face_debt_lines, first.unread_debt_amounts, first.liabilities_ceiling],
    [null, ["NotesPayableCurrent", "SecuredDebt"], [], [{ concept: "SecuredDebt", value: "3" }], { value: "315989000000", subtracted: ["StockholdersEquity"] }]);
  for (const order of ARRIVALS) assert.deepEqual(await read(arriving(facts, order)), first);
});

// Final review of the unread debt bound: the ceiling stands only on children that add, with their weights, exactly into L&SE.
test("an equity total presented on its own line is not unread debt (ET's partners' capital)", () => {
  const face = lseFace({ "us-gaap_PartnersCapitalIncludingPortionAttributableToNoncontrollingInterest": { localname: "PartnersCapitalIncludingPortionAttributableToNoncontrollingInterest" } });
  assert.ok(!unreadDebtOf(face).includes("PartnersCapitalIncludingPortionAttributableToNoncontrollingInterest"));
});

test("liabilitiesCeiling is null with a child that subtracts into L&SE (CSL's treasury stock at weight -1)", () => {
  const face = lseFace({ "us-gaap_TreasuryStockCommonValue": { localname: "TreasuryStockCommonValue", crdr: "debit", calculation: { [MSFT_ROLE]: { parentTag: "us-gaap_LiabilitiesAndStockholdersEquity", weight: -1 } } } });
  const facts = multiFactsOf({ LiabilitiesAndStockholdersEquity: [at("1000")], Liabilities: [at("800")], StockholdersEquity: [at("400")], TreasuryStockCommonValue: [at("200")] });
  assert.equal(liabilitiesCeiling(face, facts, K25.accn, D25), null);
});

test("on a face with an axis, an unstated child holds nothing only where the stated ones add up to L&SE", () => {
  const face = lseFace({
    "us-gaap_TemporaryEquityCarryingAmountAttributableToParent": { localname: "TemporaryEquityCarryingAmountAttributableToParent" },
    "us-gaap_StatementClassOfStockAxis": { localname: "StatementClassOfStockAxis", xbrltype: "stringItemType", crdr: undefined, calculation: undefined },
  });
  assert.equal(face.dimensional, true);
  // A temporary equity cell of -100M companyfacts lacks: the stated lines add up to 1,100M, not 1,000M.
  // In millions, as a 10-K prints them: round tokens like "1000" would read as a printed unit of a thousand.
  const hidden = { LiabilitiesAndStockholdersEquity: [at("1000000000")], Liabilities: [at("800000000")], StockholdersEquity: [at("300000000")] };
  assert.equal(liabilitiesCeiling(face, multiFactsOf(hidden), K25.accn, D25), null);
  assert.deepEqual(liabilitiesCeiling(face, multiFactsOf(msftTotals), K25.accn, D25)?.value, "1200", "they add up, so it holds nothing");
});

test("liabilitiesCeiling is null when the children don't add up to L&SE: one missing, or equity counted twice", () => {
  const missing = { LiabilitiesAndStockholdersEquity: [at("1000000000")], Liabilities: [at("800000000")], StockholdersEquity: [at("300000000")] };
  assert.equal(liabilitiesCeiling(lseFace(), multiFactsOf(missing), K25.accn, D25), null, "NEE's redeemable NCI calculated elsewhere");
  const twice = lseFace({ "us-gaap_StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest": { localname: "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest" } });
  const facts = multiFactsOf({ LiabilitiesAndStockholdersEquity: [at("1000000000")], Liabilities: [at("600000000")], StockholdersEquity: [at("350000000")], StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest: [at("400000000")] });
  assert.equal(liabilitiesCeiling(twice, facts, K25.accn, D25), null);
});

// #966 item 7: TMO, BMY, BDX, YUM, BR, CCL and ZBH print L&SE one unit off the lines that add into it.
test("liabilitiesCeiling lets the lines miss L&SE by their printed rounding, and takes the larger reading, so it is never below the liabilities", () => {
  // In millions: liabilities of 1,201 and equity of -200 add up one unit above L&SE of 1,000.
  const over = { LiabilitiesAndStockholdersEquity: [at("1000000000")], Liabilities: [at("1201000000")], StockholdersEquity: [at("-200000000")] };
  assert.deepEqual(liabilitiesCeiling(lseFace(), multiFactsOf(over), K25.accn, D25), { value: "1201000000", subtracted: ["StockholdersEquity"] }, "the liabilities as printed, above L&SE less equity");
  assert.equal(liabilitiesCeiling(lseFace(), multiFactsOf({ ...over, Liabilities: [at("1199000000")] }), K25.accn, D25)?.value, "1200000000", "L&SE less equity, above the liabilities printed");
  // Two units is past three lines' rounding, half a unit each: a line is missing.
  assert.equal(liabilitiesCeiling(lseFace(), multiFactsOf({ ...over, Liabilities: [at("1202000000")] }), K25.accn, D25), null);
  // In thousands, the unit is a thousand.
  const thousands = { LiabilitiesAndStockholdersEquity: [at("1000001000")], Liabilities: [at("1200003000")], StockholdersEquity: [at("-200003000")] };
  assert.equal(liabilitiesCeiling(lseFace(), multiFactsOf(thousands), K25.accn, D25)?.value, "1200004000");
  assert.equal(liabilitiesCeiling(lseFace(), multiFactsOf({ ...thousands, Liabilities: [at("1200006000")] }), K25.accn, D25), null);
});
