import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { financeLeaseLines, secBalanceSheetFace, unreadBalanceLines, type SecBalanceSheetFace } from "../src/sec-balance-absence.ts";
import { extractStatementWithTokens, type SecCompanyFacts } from "../src/sec-edgar.ts";

// Which balance sheet line holds each finance lease a 10-K states (#949), from the newest 10-Ks of large caps, each
// MetaLinks.json cut to its balance-sheet role, beside the lease figures its companyfacts states for the balance date.
type Filing = Readonly<{ cik: number; accn: string; date: string; metaLinks: unknown }>;
const filings = async (file: string) => JSON.parse(await readFile(new URL(`./sec-balance-sheet-metalinks-${file}.json`, import.meta.url), "utf8")) as Record<string, Filing>;
const [SURVEYED, REVIEWED, BORROWERS, LARGE_CAPS] = [await filings("2026-survey"), await filings("887-liabilities"), await filings("887-borrowings"), await filings("890")];
const KDP = (await filings("876") as Record<string, unknown>).KDP;

type Value = number | Readonly<{ val: number; end?: string; accn?: string; start?: string; filed?: string; form?: string }>;
const factsOf = (filing: Filing, stated: Readonly<Record<string, Value | ReadonlyArray<Value>>>) => ({
  cik: filing.cik, entityName: "",
  facts: { "us-gaap": Object.fromEntries(Object.entries(stated).map(([concept, values]) => [concept, {
    label: concept, description: "",
    units: { USD: [values].flat().map((value) => ({ end: filing.date, accn: filing.accn, fy: 2025, fp: "FY", form: "10-K", filed: "2026-11-20", ...(typeof value === "number" ? { val: value } : value as object) })) },
  }])) },
}) as unknown as SecCompanyFacts;
const linesOf = (filing: Filing, stated: Parameters<typeof factsOf>[1], options: Readonly<{ cik?: number; face?: SecBalanceSheetFace }> = {}) =>
  financeLeaseLines(options.face ?? secBalanceSheetFace(filing.metaLinks)!, {
    cik: options.cik ?? filing.cik, accessionNumber: filing.accn, balanceDate: filing.date, filed: "2026-11-20", facts: factsOf(filing, stated),
  });

test("a finance lease on a balance sheet line of its own is in that line, its undivided figure in none (#949)", () => {
  const wmt = { FinanceLeaseLiabilityCurrent: 856_000_000, FinanceLeaseLiabilityNoncurrent: 5_905_000_000, FinanceLeaseLiability: 6_761_000_000 };
  assert.deepEqual(linesOf(SURVEYED.WMT!, wmt), { finance_lease_current: "FinanceLeaseLiabilityCurrent", finance_lease_noncurrent: "FinanceLeaseLiabilityNoncurrent", finance_lease: null });
  // The line is the concept the balance sheet presents: a capital lease obligation on an older 10-K's.
  const older: SecBalanceSheetFace = { role: "r", concepts: new Map([["CapitalLeaseObligationsNoncurrent", "credit"]]), assets: new Set(), outsideLiabilities: new Set(), outsideAssets: new Set(), lseChildren: new Map(), dimensional: false };
  assert.deepEqual(linesOf(SURVEYED.WMT!, { CapitalLeaseObligationsNoncurrent: 6_000_000_000 }, { face: older }), { finance_lease_noncurrent: "CapitalLeaseObligationsNoncurrent" });
});

test("an issuer's reviewed 10-K names the line that holds its finance lease, while its balance sheet presents that line (#949)", () => {
  assert.deepEqual(linesOf(SURVEYED.CRM!, { FinanceLeaseLiabilityCurrent: 275_000_000, FinanceLeaseLiabilityNoncurrent: 260_000_000 }),
    { finance_lease_current: "AccountsPayableAndOtherAccruedLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent" }, "CRM: two liabilities that are no debt");
  assert.deepEqual(linesOf(REVIEWED.HCA!, { FinanceLeaseLiabilityCurrent: 133_000_000, FinanceLeaseLiabilityNoncurrent: 625_000_000 }),
    { finance_lease_current: "DebtCurrent", finance_lease_noncurrent: "LongTermDebtNoncurrent" }, "HCA: its debt lines");
  assert.deepEqual(linesOf(REVIEWED.NEE!, { FinanceLeaseLiability: 1_143_000_000 }), { finance_lease: "OtherLiabilitiesNoncurrent" });
  assert.deepEqual(linesOf(REVIEWED.BKNG!, { FinanceLeaseLiabilityCurrent: 6_000_000, FinanceLeaseLiability: 6_000_000 }), { finance_lease_current: "AccruedLiabilitiesCurrent", finance_lease: null });
  assert.deepEqual(linesOf(LARGE_CAPS.AAPL!, { FinanceLeaseLiabilityCurrent: 700_000_000, FinanceLeaseLiabilityNoncurrent: 756_000_000 }),
    { finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent" });
  assert.deepEqual(linesOf(LARGE_CAPS.COST!, { FinanceLeaseLiabilityCurrent: 94_000_000, FinanceLeaseLiabilityNoncurrent: 1_319_000_000 }),
    { finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent" });
  // The reviewed 10-K's prior column is the earliest date it speaks for: KDP's FY2013 to FY2017 10-Ks put their capital leases in debt and lease lines.
  const at = (filing: Filing, date: string) => linesOf({ ...filing, date }, { FinanceLeaseLiabilityCurrent: 10_000_000 });
  assert.deepEqual([at(LARGE_CAPS.COST!, "2025-08-31"), at(LARGE_CAPS.COST!, "2024-09-01")], [{ finance_lease_current: "OtherLiabilitiesCurrent" }, { finance_lease_current: null }]);
  const kdp: Filing = { cik: 1418135, accn: "0001418135-26-000016", date: "2025-12-31", metaLinks: KDP };
  assert.deepEqual([at(kdp, "2024-12-31"), at(kdp, "2017-12-31")], [{ finance_lease_current: "OtherLiabilitiesCurrent" }, { finance_lease_current: null }]);
  // A later 10-K whose balance sheet drops the line, and another issuer, name nothing.
  const crm = secBalanceSheetFace(SURVEYED.CRM!.metaLinks)!;
  const dropped = { ...crm, concepts: new Map([...crm.concepts].filter(([concept]) => concept !== "OtherLiabilitiesNoncurrent")) };
  assert.deepEqual(linesOf(SURVEYED.CRM!, { FinanceLeaseLiabilityNoncurrent: 260_000_000 }, { face: dropped }), { finance_lease_noncurrent: null });
  assert.deepEqual(linesOf(SURVEYED.CRM!, { FinanceLeaseLiabilityNoncurrent: 260_000_000 }, { cik: 1 }), { finance_lease_noncurrent: null });
});

test("an undivided finance lease a 10-K splits between two lines names both, while its balance sheet presents both (#949)", () => {
  // MSFT tags its 4.290B current part, its 62.304B long-term part and their total with the one undivided concept.
  const msft = LARGE_CAPS.MSFT!;
  assert.deepEqual(linesOf(msft, { FinanceLeaseLiability: 66_594_000_000 }), { finance_lease: "OtherLiabilitiesCurrent and OtherLiabilitiesNoncurrent" });
  const face = secBalanceSheetFace(msft.metaLinks)!;
  const dropped = { ...face, concepts: new Map([...face.concepts].filter(([concept]) => concept !== "OtherLiabilitiesCurrent")) };
  assert.deepEqual(linesOf(msft, { FinanceLeaseLiability: 66_594_000_000 }, { face: dropped }), { finance_lease: null });
});

test("KDP's and BJ's 10-Ks put their finance leases in liabilities that are no debt (#949)", () => {
  const kdp: Filing = { cik: 1418135, accn: "0001418135-26-000016", date: "2025-12-31", metaLinks: KDP };
  assert.deepEqual(linesOf(kdp, { FinanceLeaseLiabilityCurrent: 179_000_000, FinanceLeaseLiabilityNoncurrent: 745_000_000, FinanceLeaseLiability: 924_000_000 }),
    { finance_lease_current: "OtherLiabilitiesCurrent", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent", finance_lease: null });
  const face: SecBalanceSheetFace = { role: "r", concepts: new Map([["AccruedLiabilitiesAndOtherLiabilities", "credit"], ["OtherLiabilitiesNoncurrent", "credit"]]), assets: new Set(), outsideLiabilities: new Set(), outsideAssets: new Set(), lseChildren: new Map(), dimensional: false };
  const bj: Filing = { cik: 1531152, accn: "0001531152-26-000007", date: "2026-01-31", metaLinks: null };
  assert.deepEqual(linesOf(bj, { FinanceLeaseLiabilityCurrent: 12_291_000, FinanceLeaseLiabilityNoncurrent: 37_748_000, FinanceLeaseLiability: 50_039_000 }, { face }),
    { finance_lease_current: "AccruedLiabilitiesAndOtherLiabilities", finance_lease_noncurrent: "OtherLiabilitiesNoncurrent", finance_lease: null });
});

test("McDonald's two lease lines read as lines that hold no debt, and its finance leases are in them (#949)", () => {
  const concepts = new Map<string, "debit" | "credit">([["LongTermDebtNoncurrent", "credit"], ["mcd:CurrentLeaseLiabilityNet", "credit"], ["mcd:LongTermLeaseLiabilityNoncurrentNet", "credit"], ["mcd:AccruedExpensesAndOtherCurrentLiabilities", "credit"]]);
  const face: SecBalanceSheetFace = { role: "r", concepts, assets: new Set(), outsideLiabilities: new Set(), outsideAssets: new Set(), lseChildren: new Map(), dimensional: false };
  const mcd: Filing = { cik: 63908, accn: "0000063908-26-000035", date: "2025-12-31", metaLinks: null };
  assert.deepEqual(linesOf(mcd, { FinanceLeaseLiabilityCurrent: 23_000_000, FinanceLeaseLiabilityNoncurrent: 2_329_000_000, FinanceLeaseLiability: 2_352_000_000 }, { face }),
    { finance_lease_current: "mcd:CurrentLeaseLiabilityNet", finance_lease_noncurrent: "mcd:LongTermLeaseLiabilityNoncurrentNet", finance_lease: null });
  const unread = (cik: number) => unreadBalanceLines(face, { cik, lines: new Set(["long_term_debt_noncurrent"]), stated: new Set(["Assets", "LongTermDebtNoncurrent"]) }).debt;
  assert.deepEqual(unread(63908), ["mcd:AccruedExpensesAndOtherCurrentLiabilities"], "its accrued expenses are no lease, and stay unread");
  assert.equal(unread(1).length, 3, "on another issuer's balance sheet each may be any line");
});

test("a finance lease no line is known to hold is named with none; one stated at zero, or by another filing, is not stated (#949)", () => {
  const brkr = BORROWERS.BRKR!;
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiabilityCurrent: 94_000_000, FinanceLeaseLiabilityNoncurrent: 1_319_000_000 }), { finance_lease_current: null, finance_lease_noncurrent: null });
  assert.deepEqual(linesOf(brkr, {}), {}, "a 10-K that states none");
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiability: 0 }), {});
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiability: [{ val: 5, accn: "0001109354-27-000001", filed: "2027-02-20" }, { val: 5, end: "2024-12-31" }] }), {});
  // INTC states lease payments due and no liability; FCX, payments made in the year and no liability.
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiabilityPaymentsDue: 133_000_000 }), { finance_lease: null });
  assert.deepEqual(linesOf(REVIEWED.FCX!, { FinanceLeasePrincipalPayments: { val: 37_000_000, start: "2025-01-01" } }), { finance_lease: null });
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiabilityPaymentsDue: 0, FinanceLeasePrincipalPayments: 0 }), {});
  // Cytokinetics FY2025 paid its last finance lease off in the year and states zero due.
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiabilityPaymentsDue: 0, FinanceLeasePrincipalPayments: { val: 204_000, start: "2025-01-01" } }), {});
  // A liability at zero settles it too: Aon FY2025 and Ovintiv FY2025 state both parts at zero, VF FY2026 the undivided figure, Benchmark FY2025 the current part alone.
  const paid = { FinanceLeasePrincipalPayments: { val: 15_000_000, start: "2025-01-01" } };
  const zeros: ReadonlyArray<Readonly<Record<string, number>>> = [{ FinanceLeaseLiabilityCurrent: 0, FinanceLeaseLiabilityNoncurrent: 0 }, { FinanceLeaseLiability: 0 }, { FinanceLeaseLiabilityCurrent: 0 }];
  for (const zero of zeros) assert.deepEqual(linesOf(brkr, { ...zero, ...paid }), {});
  // A lease in its last year has no noncurrent part: CleanSpark FY2024 states that part alone at zero.
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiabilityNoncurrent: 0, ...paid }), { finance_lease: null });
  // Payments still due outweigh a zero liability: Tallgrass FY2019 states 19.566M due, Core Scientific FY2022 80.649M.
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiability: 0, FinanceLeaseLiabilityPaymentsDue: 19_566_000 }), { finance_lease: null });
  assert.deepEqual(linesOf(brkr, { FinanceLeaseLiabilityPaymentsDue: 150_000_000, FinanceLeaseLiabilityNoncurrent: 94_000_000 }), { finance_lease_noncurrent: null }, "payments beside a liability add no second lease");
});

test("the next 10-K's comparative column knows a year's finance leases from that year's own 10-K too (#949)", () => {
  const brkr = BORROWERS.BRKR!;
  const [end, own] = ["2024-12-31", { accn: "0001109354-25-000045", filed: "2025-03-03" }];
  const paid = { val: 30_319_000, start: "2024-01-01", end };
  // The next 10-K repeats the principal paid in the year, in its cash flow statement, and nothing else of the year's leases.
  const read = (stated: Readonly<Record<string, number>>, repeated: Readonly<Record<string, Value>> = { FinanceLeasePrincipalPayments: paid }) =>
    linesOf({ ...brkr, date: end }, { ...repeated, ...Object.fromEntries(Object.entries(stated).map(([concept, val]) => [concept, { val, end, ...own }])) });
  assert.deepEqual(read({ FinanceLeaseLiability: 0, FinanceLeaseLiabilityPaymentsDue: 80_649_000 }), { finance_lease: null }, "Core Scientific FY2022: payments due beside a zero liability");
  assert.deepEqual(read({ FinanceLeaseLiabilityPaymentsDue: 235_000_000 }, {}), { finance_lease: null }, "Intel FY2024: payments due and no liability");
  assert.deepEqual(read({ FinanceLeaseLiabilityPaymentsDue: 0 }), {}, "Cytokinetics FY2025: nothing due");
  assert.deepEqual(read({ FinanceLeaseLiabilityCurrent: 0, FinanceLeaseLiabilityNoncurrent: 0 }), {}, "Aon FY2025: both parts at zero");
  assert.deepEqual(read({}), { finance_lease: null }, "principal paid, and no 10-K gives a liability");
  // A figure stays stated, in no line this 10-K's column presents it on.
  assert.deepEqual(read({ FinanceLeaseLiabilityCurrent: 4_000_000 }), { finance_lease_current: null });
  assert.deepEqual(read({}, { FinanceLeaseLiabilityCurrent: { val: 4_000_000, end, form: "10-Q" } }), {}, "a 10-Q's figure is no 10-K's");
});

test("the latest 10-K to state a year's finance lease is the one that counts, and none filed before the date does (#949)", () => {
  const brkr = BORROWERS.BRKR!;
  const [end, own] = ["2024-12-31", { accn: "0001109354-25-000045", filed: "2025-03-03" }];
  const at = (val: number, filing: object = {}) => ({ val, end, ...filing });
  const read = (stated: Parameters<typeof factsOf>[1], onFace: ReadonlyArray<string> = []) =>
    linesOf({ ...brkr, date: end }, stated, { face: { role: "r", concepts: new Map(onFace.map((concept) => [concept, "credit" as const])), assets: new Set(), outsideLiabilities: new Set(), outsideAssets: new Set(), lseChildren: new Map(), dimensional: false } });
  // New Fortress Energy's FY2021 10-K restates FY2020's 1.372M and 7.044M to zero.
  assert.deepEqual(read({ FinanceLeaseLiabilityCurrent: [at(1_372_000, own), at(0)], FinanceLeaseLiabilityNoncurrent: [at(7_044_000, own), at(0)] }), {});
  assert.deepEqual(read({ FinanceLeaseLiabilityCurrent: [at(0, own), at(1_372_000)] }), { finance_lease_current: null }, "and the other way round");
  // Inotiv's FY2020 10-K presents its finance lease lines at zero for FY2019, whose own 10-K states 18K of capital leases: they hold none of it.
  const inotiv = { CapitalLeaseObligationsCurrent: at(18_000, own), FinanceLeaseLiabilityCurrent: at(0) };
  assert.deepEqual(read(inotiv, ["FinanceLeaseLiabilityCurrent"]), {});
  // Portland General's FY2019 10-K states both for FY2018, the finance lease at zero and the capital lease at 2M.
  const pge = { CapitalLeaseObligationsCurrent: at(2_000_000), FinanceLeaseLiabilityCurrent: at(0) };
  assert.deepEqual(read(pge, ["FinanceLeaseLiabilityCurrent"]), { finance_lease_current: null });
  assert.deepEqual(read(pge, ["FinanceLeaseLiabilityCurrent", "CapitalLeaseObligationsCurrent"]), { finance_lease_current: "CapitalLeaseObligationsCurrent" });
  // Galaxy Gaming's FY2013 10-K dates a maturity 2019-12-31, years before that balance sheet.
  assert.deepEqual(read({ CapitalLeaseObligationsNoncurrent: at(125_064, { accn: "0001109354-19-000261", filed: "2019-03-31" }) }), {});
  // Two 10-Ks filed the same day both count, in either order.
  const sameDay = [at(0), at(3_752_000, { accn: "0001109354-26-000046" })];
  for (const order of [sameDay, [...sameDay].reverse()]) assert.deepEqual(read({ FinanceLeaseLiabilityPaymentsDue: order }), { finance_lease: null });
});

test("a balance statement reads a year's finance leases under either name, and leaves out one dated another day (#949)", () => {
  const filing: Filing = { cik: 909832, accn: "0000909832-18-000013", date: "2018-09-02", metaLinks: null };
  const read = (stated: Parameters<typeof factsOf>[1]) => {
    const facts = factsOf(filing, { Assets: 40_830_000_000, LongTermDebtNoncurrent: 6_487_000_000, ...stated });
    const { statement, tokens } = extractStatementWithTokens({
      facts, subject: { kind: "issuer", id: "11111111-1111-4111-8111-111111111111" }, family: "balance", fiscal_year: 2025, fiscal_period: "FY", accession_number: filing.accn,
      as_of: "2026-12-19T00:00:00.000Z", reported_at: null, source_id: "22222222-2222-4222-8222-222222222222",
    } as never);
    return { lines: Object.fromEntries(statement.lines.filter((line) => line.metric_key.startsWith("finance_lease")).map((line) => [line.metric_key, line.value_num])), end: statement.period_end, tokens };
  };
  assert.deepEqual(read({ CapitalLeaseObligationsCurrent: 7_000_000, CapitalLeaseObligationsNoncurrent: 390_000_000 }).lines, { finance_lease_current: 7_000_000, finance_lease_noncurrent: 390_000_000 });
  assert.deepEqual(read({ CapitalLeaseObligations: 397_000_000, FinanceLeaseLiability: 410_000_000 }).lines, { finance_lease: 410_000_000 }, "the current name over the older one");
  // ASC 842's opening balance, stated in the year's 10-K for its adoption date.
  // RCM Technologies' 10-Q for 2025-03-29 tags the same current lease two days later too: the figure for the balance date is read.
  assert.deepEqual(read({ FinanceLeaseLiabilityCurrent: [{ val: 706_000, end: "2018-09-04" }, 706_000] }).lines, { finance_lease_current: 706_000 });
  const adopted = read({ FinanceLeaseLiability: { val: 410_000_000, end: "2018-09-03" } });
  assert.deepEqual([adopted.lines, adopted.end], [{}, "2018-09-02"]);
});
