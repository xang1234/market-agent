import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { offFaceDebtLines, readSecBalanceFace, recordSecBalanceFaceRead, secBalanceSheetFace, secComparativeBalanceSheet, unreadBalanceLines, type SecBalanceSheetFace, type SecBalanceSheetFiling } from "../src/sec-balance-absence.ts";
import { sourceIdForAccession, US_GAAP_TO_METRIC_KEY, type SecCompanyFacts } from "../src/sec-edgar.ts";
import { secFetched } from "./fakes.ts";

// The newest 10-Ks of large caps (2026-12-10, #890), each MetaLinks.json cut to its balance-sheet role, beside
// the debt concepts its companyfacts column states for the balance date with their figures.
type OffFaceFiling = Readonly<{ cik: number; accn: string; date: string; stated: ReadonlyArray<string>; debt: Readonly<Record<string, number>>; metaLinks: unknown }>;
const FILINGS = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-890.json", import.meta.url), "utf8")) as Record<string, OffFaceFiling>;

const figuresOf = (debt: Readonly<Record<string, number | null>>) => new Map(Object.entries(debt).map(([concept, figure]) => [US_GAAP_TO_METRIC_KEY[concept]!, figure]));
const offFaceOf = (ticker: string, debt: Readonly<Record<string, number | null>> = FILINGS[ticker]!.debt) =>
  offFaceDebtLines(secBalanceSheetFace(FILINGS[ticker]!.metaLinks)!, figuresOf(debt));

test("a debt line the 10-K states on no line of its balance sheet, that no presented line accounts for, is named (#890)", () => {
  // Each figure is a note's, and a presented line holds it, so main's sum counts it twice.
  assert.deepEqual(offFaceOf("LIN"), ["CommercialPaper"], "LIN: its short-term debt's calculation adds in its 4.226B of commercial paper");
  assert.deepEqual(offFaceOf("MKC"), ["CommercialPaper"], "MKC: its short-term borrowings' calculation adds in its 351.8M of commercial paper");
  assert.deepEqual(offFaceOf("GPC"), ["CommercialPaper"], "GPC: its 943.5M of short-term borrowings are 343M of commercial paper and 600M of revolver");
  assert.deepEqual(offFaceOf("ADI"), ["ShortTermBorrowings"], "ADI: its note's 1.681B of short-term debt is its face commercial paper and current debt");
  assert.deepEqual(offFaceOf("OTIS"), ["LongTermDebtAndCapitalLeaseObligations"], "OTIS: its note's 7.785B of long-term debt includes the current portion in its DebtCurrent line");
  // A figure in a catch-all line reads the same as one inside a debt line, so it fails closed too.
  assert.deepEqual(offFaceOf("AMZN"), ["LongTermDebtCurrent", "ShortTermBorrowings"], "AMZN: both sit in its accrued expenses and other");
});

test("a presented debt line accounts for an off-face line it holds, or states at one figure under a related concept (#890)", () => {
  for (const [ticker, why] of [
    ["IBM", "its 6.424B of current maturities is its short-term debt line, and its long-term debt one figure under two concepts"],
    ["OKE", "its 820M of commercial paper is its short-term borrowings line"],
    ["AMD", "its 874M of current maturities is its short-term borrowings line"],
    ["AVGO", "its current long-term debt sits inside its face current debt and leases"],
    ["EMR", "its commercial paper and current maturities sit inside its face DebtCurrent"],
    ["T", "its current debt and leases sit inside its face DebtCurrent"],
    ["AMAT", "a zero current maturities adds nothing"],
    ["AMGN", "a zero commercial paper adds nothing"],
    ["HON", "both its short-term lines are on its face"],
    ["MSFT", "every debt line is on its face"], ["COST", "every debt line is on its face"], ["AAPL", "every debt line is on its face"], ["NVDA", "every debt line is on its face"],
  ] as const) assert.deepEqual(offFaceOf(ticker), [], `${ticker}: ${why}`);
});

test("only a nonzero figure under a related concept, the same to the unit, makes an off-face line the presented one (#890)", () => {
  const ibm = FILINGS.IBM!.debt;
  assert.deepEqual(offFaceOf("IBM", { ...ibm, LongTermDebtAndCapitalLeaseObligationsCurrent: 6_424_000_001 }), ["LongTermDebtAndCapitalLeaseObligationsCurrent"],
    "IBM's FY2024 shape: short-term debt beside current maturities at another figure");
  assert.deepEqual(offFaceOf("IBM", { ...ibm, LongTermDebtAndCapitalLeaseObligationsCurrent: null }), ["LongTermDebtAndCapitalLeaseObligationsCurrent"], "two figures stated for the date");
  assert.deepEqual(offFaceOf("IBM", { ...ibm, ShortTermBorrowings: 0, LongTermDebtAndCapitalLeaseObligationsCurrent: 0 }), [], "zero beside zero adds nothing");
  assert.deepEqual(offFaceOf("IBM", { ...ibm, ShortTermBorrowings: -5, LongTermDebtAndCapitalLeaseObligationsCurrent: -5 }), ["LongTermDebtAndCapitalLeaseObligationsCurrent"],
    "the sum counts a pair at one figure once only where it is positive");
  assert.deepEqual(offFaceOf("AMAT", { ...FILINGS.AMAT!.debt, LongTermDebtCurrent: 1 }), ["LongTermDebtCurrent"], "a figure other than zero");
  // Commercial paper at long-term debt's figure is no relation the definitions know.
  assert.deepEqual(offFaceOf("COST", { ...FILINGS.COST!.debt, CommercialPaper: FILINGS.COST!.debt.LongTermDebtCurrent! }), ["CommercialPaper"]);
  // A presented line whose cell the 10-K leaves empty accounts for nothing.
  const { DebtCurrent: _, ...emr } = FILINGS.EMR!.debt;
  assert.deepEqual(offFaceOf("EMR", emr), ["CommercialPaper", "LongTermDebtCurrent"]);
  // A line the definitions exclude beside a presented one is conflicting evidence in the sum, not an off-face line.
  const convertible: SecBalanceSheetFace = { role: "r", concepts: new Map([["ConvertibleDebtCurrent", "credit"]]), assets: new Set(), outsideLiabilities: new Set(), outsideAssets: new Set(), lseChildren: new Map(), dimensional: false };
  assert.deepEqual(offFaceDebtLines(convertible, figuresOf({ ConvertibleDebtCurrent: 4, LongTermDebtCurrent: 4 })), []);
  assert.deepEqual(offFaceDebtLines(convertible, figuresOf({ ConvertibleDebtCurrent: 4, CashAndCashEquivalentsAtCarryingValue: 9 })), [], "a cash line is never a debt line");
});

// The newest 10-Ks of four issuers that state notes and loans, or convertible notes, due after a year (#887), cut the same way.
const BORROWINGS = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-887-borrowings.json", import.meta.url), "utf8")) as Record<string, OffFaceFiling>;

test("notes and loans, and convertible notes, due after a year read on the face, and a presented noncurrent line accounts for them in a note (#887)", () => {
  const read = (ticker: string) => {
    const filing = BORROWINGS[ticker]!;
    const face = secBalanceSheetFace(filing.metaLinks)!;
    const figures = figuresOf(Object.fromEntries(Object.entries(filing.debt).filter(([concept]) => US_GAAP_TO_METRIC_KEY[concept] !== undefined)));
    const lines = new Set([...figures.keys(), ...filing.stated.flatMap((concept) => US_GAAP_TO_METRIC_KEY[concept] ?? [])]);
    return { unread: [...unreadBalanceLines(face, { cik: filing.cik, lines, stated: new Set(filing.stated) }).debt].sort(), offFace: offFaceDebtLines(face, figures) };
  };
  assert.deepEqual(read("NOW"), { unread: [], offFace: [] }, "NOW: 1.491B of convertible notes, its only debt line");
  assert.deepEqual(read("BRKR"), { unread: [], offFace: [] }, "BRKR: its note's 1.850B of notes and loans sit inside its 1.853B of noncurrent debt");
  assert.deepEqual(read("VRNS"), { unread: [], offFace: [] }, "VRNS: its note states its 452M of convertible debt again as convertible notes");
  // Planet Fitness's note states its 2.458B of notes and loans again as noncurrent long-term debt; three company lines keep its debt side unread.
  assert.deepEqual(read("PLNT"), {
    unread: ["plnt:EquipmentDepositsCurrent", "plnt:TaxBenefitArrangementPayableCurrent", "plnt:TaxBenefitArrangementPayableNoncurrent"], offFace: [],
  });
});

test("a part presented on its own line beside a total that includes it leaves its side unread (#900)", () => {
  const read = (concepts: ReadonlyArray<string>, side: "cash" | "debt" = "debt") => {
    const face: SecBalanceSheetFace = { role: "r", concepts: new Map(concepts.map((concept) => [concept, side === "debt" ? "credit" : "debit"])), assets: new Set(), outsideLiabilities: new Set(), outsideAssets: new Set(), lseChildren: new Map(), dimensional: false };
    return [...unreadBalanceLines(face, { cik: 1, lines: new Set(concepts.map((concept) => US_GAAP_TO_METRIC_KEY[concept]!)), stated: new Set(["Assets", ...concepts]) })[side]];
  };
  // Grown Rogue, VolitionRx, ZICIX and Nexera present convertible notes on a line of their own beside noncurrent or convertible debt:
  // each line adds into total liabilities, so counting the notes inside the larger line drops them.
  assert.deepEqual(read(["LongTermDebtNoncurrent", "ConvertibleLongTermNotesPayable"]), ["ConvertibleLongTermNotesPayable"]);
  assert.deepEqual(read(["ConvertibleDebtNoncurrent", "ConvertibleLongTermNotesPayable"]), ["ConvertibleLongTermNotesPayable"]);
  assert.deepEqual(read(["ShortTermInvestments", "OtherShortTermInvestments"], "cash"), ["OtherShortTermInvestments"]);
  assert.deepEqual(read(["ConvertibleLongTermNotesPayable"]), [], "a part alone is read");
});

test("each 10-K's face read records the debt lines its 10-K states on no line of the balance sheet, from the same request (#890)", async () => {
  const msft = FILINGS.MSFT!;
  type UnitEntry = Readonly<{ end: string; val: number; accn?: string; start?: string }>;
  const factsWith = (stated: Readonly<Record<string, ReadonlyArray<number | UnitEntry>>>): SecCompanyFacts => ({
    cik: msft.cik, entityName: "MICROSOFT CORP",
    facts: { "us-gaap": Object.fromEntries(Object.entries({ ...msft.debt, ...stated }).map(([concept, figures]) => [concept, {
      label: concept, description: "",
      units: {
        USD: [figures].flat().map((entry) => (typeof entry === "number"
          ? { end: msft.date, val: entry, accn: msft.accn, fy: 2026, fp: "FY", form: "10-K", filed: "2026-07-29" }
          : { accn: msft.accn, fy: 2026, fp: "FY", form: "10-K", filed: "2026-07-29", ...entry })),
      },
    }])) },
  } as never);
  const record = async (stated: Readonly<Record<string, ReadonlyArray<number | UnitEntry>>>) => {
    const queries: unknown[][] = [];
    const requests: string[] = [];
    await recordSecBalanceFaceRead(
      { query: async (_text: string, values: unknown[] = []) => { queries.push(values); return { rows: [] }; } },
      async (path) => { requests.push(path); return secFetched(msft.metaLinks, { url: path, completed_at: "2026-12-10T10:00:00.000Z" }); },
      {
        issuerId: "11111111-1111-4111-8111-111111111111", cik: msft.cik, accessionNumber: msft.accn, sourceId: sourceIdForAccession(msft.accn), balanceDate: msft.date,
        filed: "2026-07-29", lines: new Set(["total_assets", "cash_and_equivalents", "long_term_debt_current", "long_term_debt_noncurrent", ...Object.keys(stated).map((concept) => US_GAAP_TO_METRIC_KEY[concept]!)]),
        facts: factsWith(stated), attemptedAt: "2026-12-10T09:59:00.000Z", logger: { warn: () => {} },
      },
    );
    assert.equal(requests.length, 1, "the index the face read already fetches");
    return queries[0]!;
  };
  const paper = await record({ CommercialPaper: [2_000_000_000] });
  assert.deepEqual(paper[10], ["CommercialPaper"], "commercial paper stated in a note beside MSFT's face");
  assert.deepEqual(paper[6], [], "its face lines still read in full");
  assert.deepEqual((await record({ CommercialPaper: [0] }))[10], [], "a zero figure adds nothing");
  assert.deepEqual((await record({ ShortTermBorrowings: [9_227_000_000] }))[10], [], "short-term borrowings at the figure of the current maturities MSFT presents");
  assert.deepEqual((await record({ ShortTermBorrowings: [9_227_000_000, 1] }))[10], ["ShortTermBorrowings"], "two figures for the date compare with nothing");
  assert.deepEqual(
    (await record({
      ShortTermBorrowings: [
        9_227_000_000,
        { start: "2025-07-01", end: msft.date, val: 1 },
      ],
    }))[10],
    [],
    "duration facts ending on the balance date do not pollute this 10-K's balance-sheet instant",
  );
  assert.deepEqual(
    (await record({
      ShortTermBorrowings: [
        9_227_000_000,
        { end: msft.date, val: 1, accn: "0000789019-27-000001" },
      ],
    }))[10],
    [],
    "another filing's comparative entry for the same date does not pollute this 10-K's figure",
  );
});

// IBM's companyfacts cut to its FY2025, FY2024 and FY2023 10-Ks' entries (SEC, 2026-12-10): the mapped concepts, its
// balance sheet's lines, and its cover counts; and each 10-K's MetaLinks.json cut to its balance-sheet role with
// its calculation. The FY2025 10-K's balance sheet has a 2024-12-31 column, where 5.089B of short-term debt sits
// beside the 5.059B of current maturities its note states.
const IBM_FACTS = JSON.parse(await readFile(new URL("./ibm-fy2025.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const IBM_K25 = "0000051143-26-000010";
const IBM_METALINKS = JSON.parse(await readFile(new URL("./ibm-balance-sheet-metalinks.json", import.meta.url), "utf8")) as Record<string, unknown>;
const IBM_FY2025: SecBalanceSheetFiling = {
  issuerId: "11111111-1111-4111-8111-111111111111", cik: 51143, accessionNumber: IBM_K25, sourceId: sourceIdForAccession(IBM_K25),
  balanceDate: "2025-12-31", filed: "2026-02-24", facts: IBM_FACTS, logger: { warn: () => {} },
  lines: new Set(["total_assets", "short_term_borrowings", "long_term_debt_and_lease_current", "long_term_debt_noncurrent", "long_term_debt_and_lease_noncurrent"]),
};
// The FY2024 10-K's statement for 2024-12-31, as the store holds it.
const IBM_2024: ReadonlyMap<string, number | null> = new Map([
  ["total_assets", 137_175_000_000], ["short_term_borrowings", 5_089_000_000], ["long_term_debt_and_lease_current", 5_059_000_000],
  ["long_term_debt_noncurrent", 49_884_000_000], ["long_term_debt_and_lease_noncurrent", 49_884_000_000],
]);
// A 10-K's read, at its own date or a comparative one, from its cut index.
const readFrom = (indexes: Readonly<Record<string, unknown>>) => (filing: SecBalanceSheetFiling) => readSecBalanceFace(
  async (path) => secFetched(indexes[filing.accessionNumber], { url: path, completed_at: "2026-12-10T10:00:00.000Z" }),
  { ...filing, attemptedAt: "2026-12-10T09:59:00.000Z" },
);
const ibmRead = readFrom(IBM_METALINKS);
// The facts with the FY2025 10-K stating `val` for the concept at `end`, or no filing stating any.
const statingAt = (facts: SecCompanyFacts, concept: string, end: string, val?: number): SecCompanyFacts => {
  const usGaap = facts.facts["us-gaap"]!;
  const stated = val === undefined ? [] : [{ end, val, val_token: String(val), accn: IBM_K25, fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-24" }];
  const units = { USD: [...(usGaap[concept]?.units.USD ?? []).filter((value) => value.end !== end), ...stated] };
  return { ...facts, facts: { ...facts.facts, "us-gaap": { ...usGaap, [concept]: { ...(usGaap[concept] ?? { label: concept, description: "" }), units } } } } as SecCompanyFacts;
};

test("a 10-K's comparative column reads the earlier year's stored statement from the same index: IBM's FY2025 10-K names 2024's current maturities (#890)", async () => {
  const comparative = secComparativeBalanceSheet(IBM_FY2025, "2024-12-31", IBM_2024);
  assert.deepEqual(comparative && { ...comparative, lines: [...comparative.lines] }, { ...IBM_FY2025, balanceDate: "2024-12-31", lines: [...IBM_2024.keys()] },
    "the FY2025 10-K, filed 2026-02-24, at 2024-12-31");
  const read = await ibmRead(comparative!);
  assert.deepEqual([read.failure, read.unread_debt_lines, read.off_face_debt_lines], [null, [], ["LongTermDebtAndCapitalLeaseObligationsCurrent"]],
    "5.089B of short-term debt beside 5.059B of current maturities: the face line may hold them");
  assert.deepEqual((await ibmRead(IBM_FY2025)).off_face_debt_lines, [], "2025-12-31: one 6.424B figure under both");
});

test("only a date a 10-K's balance sheet has a column for is read from it: total assets and total liabilities and equity (#890)", () => {
  assert.equal(secComparativeBalanceSheet(IBM_FY2025, "2025-12-31", IBM_2024), null, "its own date");
  assert.equal(secComparativeBalanceSheet(IBM_FY2025, "2023-12-31", IBM_2024), null, "a date it states no balance for");
  assert.equal(secComparativeBalanceSheet({ ...IBM_FY2025, facts: statingAt(IBM_FACTS, "LiabilitiesAndStockholdersEquity", "2024-12-31") }, "2024-12-31", IBM_2024), null,
    "total assets alone, as a note states an earlier year's (MKC's, COST's and OKE's third year)");
  assert.equal(secComparativeBalanceSheet({ ...IBM_FY2025, facts: statingAt(IBM_FACTS, "Assets", "2024-12-31") }, "2024-12-31", IBM_2024), null,
    "total liabilities and equity alone");
});

test("a nonzero debt line the store holds that a comparative column leaves out is named off its face; one at zero adds nothing (#890)", async () => {
  const offFace = async (stored: ReadonlyMap<string, number | null>, facts = IBM_FACTS) =>
    (await ibmRead(secComparativeBalanceSheet({ ...IBM_FY2025, facts }, "2024-12-31", stored)!)).off_face_debt_lines;
  assert.deepEqual(await offFace(IBM_2024, statingAt(IBM_FACTS, "LongTermDebtAndCapitalLeaseObligationsCurrent", "2024-12-31")), ["LongTermDebtAndCapitalLeaseObligationsCurrent"],
    "the FY2025 10-K no longer stating FY2024's 5.059B of current maturities keeps the FY2024 10-K's own catch");
  assert.deepEqual(await offFace(new Map([...IBM_2024, ["commercial_paper", 1_000_000]])), ["CommercialPaper", "LongTermDebtAndCapitalLeaseObligationsCurrent"],
    "an earlier filing's figure the column no longer states may sit in a presented line");
  assert.deepEqual(await offFace(new Map([...IBM_2024, ["commercial_paper", 0]])), ["LongTermDebtAndCapitalLeaseObligationsCurrent"],
    "one the store holds at zero adds nothing (MSFT's FY2025 commercial paper)");
  assert.deepEqual(await offFace(IBM_2024, statingAt(IBM_FACTS, "ShortTermBorrowings", "2024-12-31")), ["LongTermDebtAndCapitalLeaseObligationsCurrent", "ShortTermBorrowings"],
    "a face line whose 2024 cell the column leaves empty presents none of the earlier 10-K's 5.089B");
  const zero = secComparativeBalanceSheet({ ...IBM_FY2025, facts: statingAt(IBM_FACTS, "ShortTermBorrowings", "2024-12-31", 0) }, "2024-12-31", new Map([...IBM_2024, ["short_term_borrowings", 0]]))!;
  assert.deepEqual((await ibmRead(zero)).unread_debt_lines, [], "a face line the column states at zero, which the store holds at zero, reads");
});

// COST's and GEHC's companyfacts cut as IBM's: COST's to its FY2022 and FY2023 10-Ks, GEHC's to its FY2023 and
// FY2024 10-Ks and its Q1 2024 10-Q; and each 10-K's MetaLinks.json cut to its balance-sheet role (SEC, 2026-12-10).
const COMPARATIVE_METALINKS = JSON.parse(await readFile(new URL("./sec-balance-sheet-metalinks-comparative.json", import.meta.url), "utf8")) as Record<string, unknown>;
const COST_FACTS = JSON.parse(await readFile(new URL("./cost-fy2023.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const GEHC_FACTS = JSON.parse(await readFile(new URL("./gehc-fy2024.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const tenKOf = (cik: number, accessionNumber: string, balanceDate: string, filed: string, facts: SecCompanyFacts): SecBalanceSheetFiling =>
  ({ issuerId: "11111111-1111-4111-8111-111111111111", cik, accessionNumber, sourceId: sourceIdForAccession(accessionNumber), balanceDate, filed, facts, lines: new Set(), logger: { warn: () => {} } });

test("COST's FY2023 10-K, which no longer states the 88M of other short-term borrowings its FY2022 10-K stated off its face, keeps them named (#890)", async () => {
  const read = readFrom(COMPARATIVE_METALINKS);
  // The FY2022 10-K's statement for 2022-08-28: 73M of current and 6.484B of long-term debt beside them.
  const stored = new Map([["total_assets", 64_166_000_000], ["long_term_debt_current", 73_000_000], ["long_term_debt_noncurrent", 6_484_000_000], ["other_short_term_borrowings", 88_000_000]]);
  const own = await read({ ...tenKOf(909832, "0000909832-22-000021", "2022-08-28", "2022-10-05", COST_FACTS), lines: new Set(stored.keys()) });
  assert.deepEqual(own.off_face_debt_lines, ["OtherShortTermBorrowings"], "the FY2022 10-K's own read");
  const comparative = secComparativeBalanceSheet(tenKOf(909832, "0000909832-23-000042", "2023-09-03", "2023-10-11", COST_FACTS), "2022-08-28", stored)!;
  assert.deepEqual((await read(comparative)).off_face_debt_lines, ["OtherShortTermBorrowings"], "the FY2023 10-K's column, which states the face lines alone");
});

test("a balance sheet with an axis presents a stored line only where its 10-K states it for the date: GEHC's (#890)", async () => {
  const read = readFrom(COMPARATIVE_METALINKS);
  const fy2024 = (facts: SecCompanyFacts) => tenKOf(1932393, "0001932393-25-000005", "2024-12-31", "2025-02-13", facts);
  assert.equal(secBalanceSheetFace(COMPARATIVE_METALINKS["0001932393-25-000005"])?.dimensional, true);
  // The FY2023 10-K's statement for 2023-12-31: 1.006B of short-term borrowings and 8.436B of long-term debt.
  const stored = new Map([["total_assets", 32_454_000_000], ["short_term_borrowings", 1_006_000_000], ["long_term_debt_noncurrent", 8_436_000_000]]);
  const offFace = async (lines: ReadonlyMap<string, number | null>, facts = GEHC_FACTS) => (await read(secComparativeBalanceSheet(fy2024(facts), "2023-12-31", lines)!)).off_face_debt_lines;
  assert.deepEqual(await offFace(stored), [], "both lines on the face, stated for the date");
  assert.deepEqual(await offFace(stored, statingAt(GEHC_FACTS, "ShortTermBorrowings", "2023-12-31")), ["ShortTermBorrowings"], "a face line the 10-K states nothing for on the date");
  // Its Q1 2024 10-Q first states 1.002B of current debt for 2023-12-31, which the FY2024 10-K states on no line of its balance sheet.
  assert.deepEqual(await offFace(new Map([...stored, ["long_term_debt_current", 1_002_000_000]])), ["LongTermDebtCurrent"], "a line a later filing recovered");
});

test("an index on a dated us-gaap namespace reads, as one on the 2021 taxonomy or earlier names it (#887)", () => {
  // IBM's FY2020 10-K (0001558370-21-001489), on http://fasb.org/us-gaap/2020-01-31, which a backfill reads.
  const face = secBalanceSheetFace(IBM_METALINKS["0001558370-21-001489"]);
  assert.equal(face?.role, "http://www.ibm.com/role/StatementConsolidatedBalanceSheet");
  assert.equal(face.concepts.get("ShortTermBorrowings"), "credit", "a us-gaap line by its name");
  assert.equal(face.assets.size, 20, "its debit lines that add into Assets");
  const index = IBM_METALINKS["0001558370-21-001489"] as { instance: Record<string, { tag: Record<string, { nsuri?: string }> }> };
  const [[name, instance]] = Object.entries(index.instance);
  const suffixed = { instance: { [name]: { ...instance, tag: Object.fromEntries(Object.entries(instance.tag).map(([id, tag]) => [id, { ...tag, nsuri: `${tag.nsuri}/extra` }])) } } };
  assert.equal(secBalanceSheetFace(suffixed), null, "a namespace with more after its date is no us-gaap one");
});
