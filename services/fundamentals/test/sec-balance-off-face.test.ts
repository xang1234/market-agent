import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { offFaceDebtLines, recordSecBalanceFaceRead, secBalanceSheetFace, unreadBalanceLines, type SecBalanceSheetFace } from "../src/sec-balance-absence.ts";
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
  const convertible: SecBalanceSheetFace = { role: "r", concepts: new Map([["ConvertibleDebtCurrent", "credit"]]), assets: new Set(), dimensional: false };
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
