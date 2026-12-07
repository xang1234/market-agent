import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { addBackCategory, loadNonGaapHistory, nonGaapHistory, type StoredRelease } from "../src/non-gaap-history.ts";
import { MemoryObjectStore, rawBlobIdFromBytes } from "../src/object-store.ts";
import { readTables } from "../src/reader/non-gaap-reconciliation-extractor.ts";
import { clearReconciliationsForReread, quarterEndOf, readReleaseReconciliations, releaseReconciliations, runReconciliationDrain } from "../src/sec-non-gaap-reconciliations.ts";
import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { AMD_SHAPED_FILED_ON, AMD_SHAPED_SUBMISSION, EXAMPLE_ACCESSION, EXAMPLE_FILED_ON, RELEASE_SUBMISSION, submissionOf } from "./fixtures/sec-8k-release.ts";

test("a release keeps the quarter it reports: the latest three-month column ended by its filing", () => {
  const read = releaseReconciliations(RELEASE_SUBMISSION, EXAMPLE_FILED_ON);
  assert.equal(read.quarter_end, "2025-10-26");
  assert.deepEqual(read.revenue, { exhibit: "EX-99.1", label: "Revenue", value_num: 57_006, scale: "millions" });
  assert.deepEqual(read.reconciliations.map((line) => [line.measure_key, line.gaap.value_num, line.non_gaap.value_num]), [
    ["gross_profit", 41_849, 42_147],
    ["operating_expenses", 5_839, 4_325],
    ["operating_income", 36_010, 37_822],
    ["net_income", 31_910, 33_366],
    ["eps_diluted", 1.3, 1.36],
  ]);
  assert.ok(read.reconciliations.every((line) => line.exhibit === "EX-99.1" && line.scale === "millions"));
  // Filed before the quarter ended, or long after, it dates nothing.
  assert.equal(releaseReconciliations(RELEASE_SUBMISSION, "2025-10-20").quarter_end, "2025-07-27");
  assert.equal(releaseReconciliations(RELEASE_SUBMISSION, "2026-06-01").quarter_end, null);
  assert.deepEqual(releaseReconciliations(RELEASE_SUBMISSION, "2026-06-01").reconciliations, []);
});

test("a release laid out as AMD's keeps its quarter, its revenue's scale, an add-back in a $ cell's column and its EPS", () => {
  const read = releaseReconciliations(AMD_SHAPED_SUBMISSION, AMD_SHAPED_FILED_ON);
  // The outlook footnote's as-of date heads no column of figures.
  assert.equal(read.quarter_end, "2025-09-27");
  // The statement's "(In millions ...)" sits above its table.
  assert.deepEqual(read.revenue, { exhibit: "EX-99.1", label: "Net revenue", value_num: 9_246, scale: "millions" });
  assert.deepEqual(read.reconciliations.map((line) => [line.measure_key, line.gaap.value_num, line.non_gaap.value_num, line.adjustments.map((adjustment) => adjustment.value_num)]), [
    ["operating_income", 1_270, 2_256, [419, 567]],
    ["net_income", 1_243, 1_965, [419, 567, -264]],
    ["eps_diluted", 0.75, 1.2, [0.26, 0.35, -0.16]],
  ]);
  const [quarter] = nonGaapHistory([{ document_id: "d", source_id: "s", accession: null, form: "8-K", filed_on: AMD_SHAPED_FILED_ON, ...read }]).quarters;
  assert.deepEqual(quarter!.operating_margin, { revenue: 9_246, gaap_pct: 13.7, non_gaap_pct: 24.4, spread: { value: 10.7, unit: { kind: "percentage_points" } } });
});

test("a release's revenue is the first revenue row with a figure in its quarter, past a heading row", () => {
  const read = releaseReconciliations(submissionOf(`<table>
    <tr><td>(In millions)</td><td>Three Months Ended September 30, 2025</td></tr>
    <tr><td>Revenue:</td><td></td></tr>
    <tr><td>Product</td><td>$100</td></tr>
    <tr><td>Services</td><td>50</td></tr>
    <tr><td>Total revenue</td><td>$150</td></tr>
    <tr><td>GAAP operating income</td><td>$30</td></tr>
    <tr><td>Stock-based compensation</td><td>6</td></tr>
    <tr><td>Non-GAAP operating income</td><td>$36</td></tr>
  </table>`), "2025-10-28");
  assert.deepEqual(read.revenue, { exhibit: "EX-99.1", label: "Total revenue", value_num: 150, scale: "millions" });
});

test("a column is a quarter only when the lowest header cell naming a duration names three months and nothing longer", () => {
  assert.equal(quarterEndOf(["Three Months Ended October 26, 2025"]), "2025-10-26");
  assert.equal(quarterEndOf(["Fourth Quarter and Fiscal Year Ended", "Three Months Ended", "December 31, 2025"]), "2025-12-31");
  assert.equal(quarterEndOf(["Fourth Quarter and Fiscal Year Ended", "Fiscal Year Ended", "December 31, 2025"]), null);
  assert.equal(quarterEndOf(["Third Quarter Year-to-Date Ended September 30, 2025"]), null);
  assert.equal(quarterEndOf(["Nine Months Ended October 26, 2025"]), null);
  // A banner over quarter and year columns alike dates neither, whatever its word order.
  assert.equal(quarterEndOf(["Fourth Quarter and Full Year", "December 31, 2025"]), null);
  assert.equal(quarterEndOf(["Fourth Quarter and Fiscal Year Ended December 31", "FY 2026"]), null);
  assert.equal(quarterEndOf(["Fiscal Year and Fourth Quarter Ended", "December 31, 2025"]), null);
  assert.equal(quarterEndOf(["Annual", "December 31, 2025"]), null);
  assert.equal(quarterEndOf(["Fourth Quarter FY26 Ended December 31, 2025"]), null);
});

test("a release's quarter comes from a column's own header cell under a banner naming quarter and year", () => {
  const read = releaseReconciliations(submissionOf(`<table>
    <tr><td></td><td colspan="2">Fourth Quarter and Fiscal Year Ended</td></tr>
    <tr><td></td><td>Three Months Ended</td><td>Twelve Months Ended</td></tr>
    <tr><td></td><td>December 31, 2025</td><td>December 31, 2025</td></tr>
    <tr><td>GAAP operating income</td><td>$30</td><td>$120</td></tr>
    <tr><td>Stock-based compensation</td><td>6</td><td>24</td></tr>
    <tr><td>Non-GAAP operating income</td><td>$36</td><td>$144</td></tr>
  </table>`), "2026-01-28");
  assert.equal(read.quarter_end, "2025-12-31");
  assert.deepEqual(read.reconciliations.map((line) => [line.measure_key, line.gaap.value_num, line.non_gaap.value_num]), [["operating_income", 30, 36]]);
});

test("a table's scale is the first its nearest note names, never an exception's: AAPL's real 10-K is in millions", () => {
  const html = readFileSync(new URL("./fixtures/sec-10k/aapl.htm", import.meta.url), "utf8");
  const tables = readTables(html);
  const tableWith = (label: string) => tables.find((table) => table.rows.some((row) => row.label === label))!;
  // "(In millions, except number of shares, which are reflected in thousands, and per-share amounts)"
  assert.equal(tableWith("Total net sales").scale, "millions");
  // "(In millions, except number of shares, which are reflected in thousands, and par value)"
  assert.equal(tableWith("Total assets").scale, "millions");
  // "(net income in millions and shares in thousands)"
  assert.equal(tableWith("Numerator:").scale, "millions");
});

test("the reader lays out NVIDIA's real 10-K income statement: its scale above the table, a $ cell and its figure one column", () => {
  const html = readFileSync(new URL("./fixtures/sec-10k/nvda.htm", import.meta.url), "utf8");
  const statement = readTables(html).find((table) => table.rows.some((row) => row.label === "Net income per share:"))!;
  assert.equal(statement.scale, "millions");
  const row = (label: string) => statement.rows.find((candidate) => candidate.label === label)!.values.map(([slot, value]) => [statement.periods[slot]!.join(" "), value.value_num]);
  assert.deepEqual(row("Revenue"), [["Year Ended Jan 25, 2026", 215_938], ["Year Ended Jan 26, 2025", 130_497], ["Year Ended Jan 28, 2024", 60_922]]);
  assert.deepEqual(row("Cost of revenue"), [["Year Ended Jan 25, 2026", 62_475], ["Year Ended Jan 26, 2025", 32_639], ["Year Ended Jan 28, 2024", 16_621]]);
  assert.deepEqual(row("Interest expense"), [["Year Ended Jan 25, 2026", -259], ["Year Ended Jan 26, 2025", -247], ["Year Ended Jan 28, 2024", -257]]);
});

test("extract:non-gaap runs with no SEC user agent, reading stored bytes alone", () => {
  const cli = fileURLToPath(new URL("../src/sec-non-gaap-cli.ts", import.meta.url));
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", cli], {
    env: { PATH: process.env.PATH, DATABASE_URL: "postgres://127.0.0.1:9/none", S3_BUCKET: "none", S3_REGION: "us-east-1" },
    encoding: "utf8",
  });
  assert.equal(run.status, 1);
  assert.doesNotMatch(run.stderr, /SEC_EDGAR_USER_AGENT/);
  assert.match(run.stderr, /ECONNREFUSED/, "it gets as far as the database");
});

test("an add-back's category comes from its label, else the label is its own", () => {
  assert.equal(addBackCategory("Stock-based compensation expense (B)").key, "stock_based_compensation");
  assert.equal(addBackCategory("Share-based compensation").key, "stock_based_compensation");
  assert.equal(addBackCategory("Amortization of acquisition-related intangibles").key, "amortization_of_intangibles");
  assert.equal(addBackCategory("Income tax impact of non-GAAP adjustments (D)").key, "income_tax_effect");
  assert.equal(addBackCategory("Restructuring charges").key, "restructuring");
  assert.deepEqual(addBackCategory("Other (C)"), { key: "other:other", label: "Other" });
  // An add-back stated after its tax is that add-back, and only a tax effect is a tax line.
  assert.equal(addBackCategory("Stock-based compensation, net of tax").key, "stock_based_compensation");
  assert.equal(addBackCategory("Amortization of intangibles, net of income taxes").key, "amortization_of_intangibles");
  assert.equal(addBackCategory("After-tax restructuring charges").key, "restructuring");
  assert.deepEqual(addBackCategory("(Gains)/Charges, net of tax"), { key: "other:gains_charges_net_of_tax", label: "(Gains)/Charges, net of tax" });
  assert.equal(addBackCategory("Income tax effect of stock-based compensation").key, "income_tax_effect");
  assert.equal(addBackCategory("Tax effect of non-GAAP adjustments").key, "income_tax_effect");
  assert.equal(addBackCategory("Provision for income taxes").key, "income_tax_effect");
});

test("a rollup of the non-GAAP adjustments is no category, unless it names a kind such as their tax", () => {
  const categories = (label: string) => nonGaapHistory([release("2025-10-26", 1, [[label, 5]])]).quarters[0]!.categories;
  assert.deepEqual(categories("Total income tax impact of non-GAAP adjustments"), ["income_tax_effect"]);
  assert.deepEqual(categories("Total impact of non‑GAAP adjustments to operating income"), []);
});

test("a total of the non-GAAP adjustments is no category, as NVIDIA's real release rolls them up", () => {
  const html = readFileSync(new URL("./fixtures/sec-8k-nvda-reconciliation.htm", import.meta.url), "utf8");
  const read = releaseReconciliations(submissionOf(html), "2025-11-19");
  assert.equal(read.quarter_end, "2025-10-26");
  const [quarter] = nonGaapHistory([{ document_id: "d", source_id: "s", accession: null, form: "8-K", filed_on: "2025-11-19", ...read }]).quarters;
  // The rollups stay their reconciliations' add-backs, each the only line it is printed as.
  assert.deepEqual(read.reconciliations.find((line) => line.measure_key === "operating_income")!.adjustments, [{ label: "Total impact of non-GAAP adjustments to operating income", value_num: 1_742 }]);
  assert.deepEqual(quarter!.categories.filter((key) => key.startsWith("other:")), []);
  assert.ok(["acquisition_related", "stock_based_compensation", "investment_gains_losses", "income_tax_effect"].every((key) => quarter!.categories.includes(key)));
  assert.deepEqual(quarter!.sbc, { value: 1_655, basis: "gross_profit_and_operating_expenses", scale: "millions", non_gaap_net_income: 31_767, share_pct: 5.2 });
});

test("an SBC reversal nets against its charge, in either sign convention", () => {
  // Net income 100 to 108: SBC 10 less a 2 reversal is 8, 4% of non-GAAP net income 200.
  const charge = release("2025-04-30", 1, [["Stock-based compensation", 10], ["Reversal of stock-based compensation", -2]]);
  assert.equal(nonGaapHistory([charge]).quarters[0]!.sbc!.value, 8);
  // An operating expenses reconciliation states its add-backs as negatives: (10) and a 2 reversal is 8 too.
  const expense = { ...charge.reconciliations[0]!, measure_key: "operating_expenses", adjustments: [{ label: "Stock-based compensation", value_num: -10 }, { label: "Reversal of stock-based compensation", value_num: 2 }] };
  const split = { ...charge, reconciliations: [{ ...charge.reconciliations[0]!, measure_key: "gross_profit", adjustments: [] }, expense, charge.reconciliations[1]!] };
  assert.deepEqual(nonGaapHistory([split]).quarters[0]!.sbc, { value: 8, basis: "gross_profit_and_operating_expenses", scale: "millions", non_gaap_net_income: 200, share_pct: 4 });
});

test("each reconciled figure keeps the scale of its own table", () => {
  const quarter = release("2025-04-30", 1, [["Stock-based compensation", 40]]);
  const thousands = { ...quarter.reconciliations[0]!, gaap: { label: "GAAP operating income", value_num: 200_000 }, non_gaap: { label: "Non-GAAP operating income", value_num: 250_000 }, adjustments: [], scale: "thousands" as const };
  const netIncome = { ...quarter.reconciliations[1]!, adjustments: [{ label: "Stock-based compensation", value_num: 40 }] };
  const [read] = nonGaapHistory([{ ...quarter, reconciliations: [thousands, netIncome] }]).quarters;
  assert.deepEqual(read!.operating_income, { gaap: 200_000, non_gaap: 250_000, scale: "thousands" });
  assert.deepEqual(read!.sbc, { value: 40, basis: "net_income", scale: "millions", non_gaap_net_income: 200, share_pct: 20 });
  // Revenue in millions and operating income in thousands make no margin.
  assert.equal(read!.operating_margin, null);
});

function release(quarterEnd: string | null, n: number, lines: ReadonlyArray<[string, number]>, filedOn = quarterEnd ?? "2025-01-01"): StoredRelease {
  return {
    document_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    source_id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    accession: `0000000000-25-${String(n).padStart(6, "0")}`,
    form: "8-K",
    filed_on: filedOn,
    quarter_end: quarterEnd,
    revenue: { exhibit: "EX-99.1", label: "Revenue", value_num: 1_000, scale: "millions" },
    reconciliations: [
      { exhibit: "EX-99.1", measure_key: "operating_income", gaap: { label: "GAAP operating income", value_num: 200 }, non_gaap: { label: "Non-GAAP operating income", value_num: 250 }, adjustments: lines.map(([label, value_num]) => ({ label, value_num })), unit: "currency", scale: "millions" },
      { exhibit: "EX-99.1", measure_key: "net_income", gaap: { label: "GAAP net income", value_num: 150 }, non_gaap: { label: "Non-GAAP net income", value_num: 200 }, adjustments: [], unit: "currency", scale: "millions" },
      { exhibit: "EX-99.1", measure_key: "eps_diluted", gaap: { label: "GAAP diluted EPS", value_num: 1.3 }, non_gaap: { label: "Non-GAAP diluted EPS", value_num: 1.45 }, adjustments: [], unit: "currency", scale: "millions" },
    ],
  };
}

test("the history reads the last 8 quarters: spreads, each category's quarters, SBC's share", () => {
  const ends = ["2023-07-31", "2023-10-31", "2024-01-31", "2024-04-30", "2024-07-31", "2024-10-31", "2025-01-31", "2025-04-30", "2025-07-31"];
  const rows = ends.map((end, n) => release(end, n, [
    ["Stock-based compensation", 40],
    // In the five latest quarters: recurring.
    ...(n >= 4 ? [["Restructuring charges", 5] as [string, number]] : []),
    // In four of the eight: not.
    ...(n % 2 === 0 ? [["Litigation settlement", 5] as [string, number]] : []),
    // A zero is no add-back.
    ["Impairment", 0],
  ]));
  rows.push(release(null, 99, [["Stock-based compensation", 40]]));
  const history = nonGaapHistory(rows);
  assert.deepEqual(history.quarters.map((quarter) => quarter.quarter_end), ends.slice(1).reverse());
  assert.equal(history.undated, 1);
  const latest = history.quarters[0]!;
  assert.deepEqual(latest.eps, { gaap: 1.3, non_gaap: 1.45, spread: 0.15 });
  assert.deepEqual(latest.operating_margin, { revenue: 1_000, gaap_pct: 20, non_gaap_pct: 25, spread: { value: 5, unit: { kind: "percentage_points" } } });
  assert.deepEqual(latest.sbc, { value: 40, basis: "operating_income", scale: "millions", non_gaap_net_income: 200, share_pct: 20 });
  assert.equal(latest.document_id, rows[8]!.document_id);
  assert.deepEqual(history.categories.map((category) => [category.key, category.quarters, category.of, category.recurring]), [
    ["stock_based_compensation", 8, 8, true],
    ["restructuring", 5, 8, true],
    ["litigation", 4, 8, false],
  ]);
});

test("the history leaves a margin unshown when revenue is missing or in another scale, and keeps the first release of a quarter", () => {
  const first = release("2025-04-30", 1, [["Stock-based compensation", 40]], "2025-05-20");
  const second = { ...release("2025-04-30", 2, [], "2025-06-01") };
  const noRevenue = { ...release("2025-01-31", 3, []), revenue: null };
  const otherScale = { ...release("2024-10-31", 4, []), revenue: { exhibit: "EX-99.1", label: "Revenue", value_num: 1_000_000, scale: "thousands" as const } };
  const history = nonGaapHistory([second, first, noRevenue, otherScale]);
  assert.deepEqual(history.quarters.map((quarter) => [quarter.quarter_end, quarter.document_id]), [
    ["2025-04-30", first.document_id],
    ["2025-01-31", noRevenue.document_id],
    ["2024-10-31", otherScale.document_id],
  ]);
  assert.equal(history.quarters[1]!.operating_margin, null);
  assert.equal(history.quarters[2]!.operating_margin, null);
  // No SBC line: none.
  assert.equal(history.quarters[1]!.sbc, null);
});

test("a quarter reads its latest 8-K/A, which supersedes its earlier releases, and an original filed after an amendment changes nothing", () => {
  const original = release("2025-04-30", 1, [["Stock-based compensation", 40]], "2025-05-20");
  const firstAmendment = { ...release("2025-04-30", 2, [["Stock-based compensation", 45]], "2025-06-01"), form: "8-K/A" };
  const secondAmendment = { ...release("2025-04-30", 3, [["Stock-based compensation", 50]], "2025-06-15"), form: "8-K/A" };
  const lateOriginal = release("2025-04-30", 4, [], "2025-07-01");
  const history = nonGaapHistory([lateOriginal, secondAmendment, original, firstAmendment]);
  assert.equal(history.quarters.length, 1);
  const [quarter] = history.quarters;
  assert.equal(quarter!.document_id, secondAmendment.document_id);
  assert.equal(quarter!.form, "8-K/A");
  assert.equal(quarter!.sbc!.value, 50);
  assert.deepEqual(quarter!.superseded, [original, firstAmendment].map(({ document_id, accession, filed_on }) => ({ document_id, accession, filed_on })));
  // An unamended quarter supersedes nothing.
  assert.deepEqual(nonGaapHistory([original]).quarters[0]!.superseded, []);
});

test("an 8-K/A with no reconciliation, as one amending only commentary, leaves a reconciled quarter as it was", () => {
  const original = release("2025-04-30", 1, [["Stock-based compensation", 40]], "2025-05-20");
  const commentary = { ...release("2025-04-30", 2, [], "2025-06-01"), form: "8-K/A", reconciliations: [] };
  const [quarter] = nonGaapHistory([original, commentary]).quarters;
  assert.equal(quarter!.document_id, original.document_id);
  assert.equal(quarter!.reconciled, true);
  assert.deepEqual(quarter!.superseded, []);
  // A quarter with no reconciliation of its own still takes the amendment.
  const unread = { ...original, reconciliations: [] };
  assert.equal(nonGaapHistory([unread, commentary]).quarters[0]!.document_id, commentary.document_id);
});

test("releases filed the same day order by form, then accession, never by document id", () => {
  // Document ids that sort the other way round.
  const original = { ...release("2025-04-30", 9, [["Stock-based compensation", 40]], "2025-05-20"), accession: "0000000000-25-000001" };
  const first = { ...release("2025-04-30", 8, [["Stock-based compensation", 45]], "2025-05-20"), form: "8-K/A", accession: "0000000000-25-000002" };
  const second = { ...release("2025-04-30", 7, [["Stock-based compensation", 50]], "2025-05-20"), form: "8-K/A", accession: "0000000000-25-000003" };
  const [quarter] = nonGaapHistory([second, first, original]).quarters;
  assert.equal(quarter!.document_id, second.document_id);
  assert.deepEqual(quarter!.superseded.map((ref) => ref.document_id), [original.document_id, first.document_id]);
  // With no amendment, the first original by accession.
  const later = { ...original, document_id: first.document_id, accession: "0000000000-25-000004" };
  assert.equal(nonGaapHistory([later, original]).quarters[0]!.document_id, original.document_id);
});

// --- Against Postgres -------------------------------------------------------

async function seedRelease(
  client: { query: (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, string>> }> },
  store: MemoryObjectStore,
  input: { cik: number; accession: string; filedOn: string; bytes: Uint8Array | null; userId?: string; issuerId?: string; form?: string },
): Promise<{ issuerId: string; documentId: string }> {
  const issuer = input.issuerId
    ?? (await client.query(`insert into issuers (legal_name, cik) values ('Example Corp', $1) returning issuer_id::text as id`, [String(input.cik).padStart(10, "0")])).rows[0]!.id!;
  const source = (await client.query(
    `insert into sources (provider, kind, trust_tier, license_class, retrieved_at, user_id)
     values ('sec_edgar', 'filing', 'primary', 'public', now(), $1::uuid) returning source_id::text as id`,
    [input.userId ?? null],
  )).rows[0]!.id!;
  let blobId = `ephemeral:${source}`;
  if (input.bytes) {
    blobId = (await store.put(input.bytes)).blob.raw_blob_id;
  }
  const document = (await client.query(
    `insert into documents (source_id, kind, provider_doc_id, content_hash, raw_blob_id, title)
     values ($1, 'filing', $2, $3, $3, $4) returning document_id::text as id`,
    [source, input.accession, blobId, input.form ?? "8-K"],
  )).rows[0]!.id!;
  const claim = (await client.query(
    `insert into claims
       (document_id, predicate, text_canonical, polarity, modality, reported_by_source_id,
        attributed_to_type, attributed_to_id, effective_time, confidence, status)
     values ($1, 'material_event.guidance_update', 'Material event reported via 8-K: guidance update (2.02).',
             'neutral', 'asserted', $2, 'issuer', $3, $4::timestamptz, 0.9, 'extracted')
     returning claim_id::text as id`,
    [document, source, issuer, `${input.filedOn}T00:00:00Z`],
  )).rows[0]!.id!;
  await client.query(`insert into claim_arguments (claim_id, subject_kind, subject_id, role) values ($1, 'issuer', $2, 'subject')`, [claim, issuer]);
  return { issuerId: issuer, documentId: document };
}

test("a stored release is read once from its bytes, and the history reads it at a cutoff the user may see", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "non-gaap-history");
  const client = await connectedClient(t, databaseUrl);
  const store = new MemoryObjectStore();
  const { issuerId, documentId } = await seedRelease(client, store, {
    cik: 9999999, accession: EXAMPLE_ACCESSION, filedOn: EXAMPLE_FILED_ON, bytes: new TextEncoder().encode(RELEASE_SUBMISSION),
  });
  // Bytes never retained: left unread, not stored as reconciling nothing.
  await seedRelease(client, store, { cik: 8888888, accession: "0008888888-25-000001", filedOn: EXAMPLE_FILED_ON, bytes: null });

  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store }), { read: 1, undated: 0, no_bytes: 1, noop: 0, failed: 0 });
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store }), { read: 0, undated: 0, no_bytes: 1, noop: 0, failed: 0 });
  const stored = await client.query(`select quarter_end::text as quarter_end, jsonb_array_length(reconciliations) as lines from non_gaap_reconciliations`);
  assert.deepEqual(stored.rows, [{ quarter_end: "2025-10-26", lines: 5 }]);
  // A second read of the same release stores nothing more.
  assert.equal(await readReleaseReconciliations({ db: client, objectStore: store }, {
    documentId, rawBlobId: rawBlobIdFromBytes(new TextEncoder().encode(RELEASE_SUBMISSION)), accession: EXAMPLE_ACCESSION, filedAt: `${EXAMPLE_FILED_ON}T00:00:00.000Z`, cik: 9999999,
  }), "noop");

  const history = await loadNonGaapHistory(client, { issuer_id: issuerId, as_of: "2025-12-31T00:00:00Z" });
  assert.equal(history.quarters.length, 1);
  const quarter = history.quarters[0]!;
  assert.equal(quarter.accession, EXAMPLE_ACCESSION);
  assert.equal(quarter.filed_on, EXAMPLE_FILED_ON);
  assert.deepEqual(quarter.eps, { gaap: 1.3, non_gaap: 1.36, spread: 0.06 });
  assert.deepEqual(quarter.operating_margin, { revenue: 57_006, gaap_pct: 63.2, non_gaap_pct: 66.3, spread: { value: 3.2, unit: { kind: "percentage_points" } } });
  // No SBC line in net or operating income: the gross profit and operating expense lines together.
  assert.deepEqual(quarter.sbc, { value: 1_652, basis: "gross_profit_and_operating_expenses", scale: "millions", non_gaap_net_income: 33_366, share_pct: 5 });
  // Before the release was filed, nothing.
  assert.equal((await loadNonGaapHistory(client, { issuer_id: issuerId, as_of: "2025-11-18T00:00:00Z" })).quarters.length, 0);

  // A source only another user may see is no release of this one's.
  const other = "22222222-2222-4222-a222-222222222222";
  await client.query(`insert into users (user_id, email) values ($1, 'other@example.com') on conflict do nothing`, [other]);
  const hidden = await seedRelease(client, store, {
    cik: 7777777, accession: "0007777777-25-000001", filedOn: EXAMPLE_FILED_ON, bytes: new TextEncoder().encode(`${RELEASE_SUBMISSION} `), userId: other,
  });
  await runReconciliationDrain({ db: client, objectStore: store });
  assert.equal((await loadNonGaapHistory(client, { issuer_id: hidden.issuerId, as_of: "2025-12-31T00:00:00Z" })).quarters.length, 0);
  assert.equal((await loadNonGaapHistory(client, { issuer_id: hidden.issuerId, as_of: "2025-12-31T00:00:00Z", user_id: other })).quarters.length, 1);

  // Superseded documents, superseded claims, future-published documents, and private claim sources are excluded.
  await client.query(`update documents set published_at = '2026-01-10T00:00:00Z' where document_id = $1::uuid`, [documentId]);
  assert.equal((await loadNonGaapHistory(client, { issuer_id: issuerId, as_of: "2025-12-31T00:00:00Z" })).quarters.length, 0);
  await client.query(`update documents set published_at = '2025-11-19T00:00:00Z', parse_status = 'superseded' where document_id = $1::uuid`, [documentId]);
  assert.equal((await loadNonGaapHistory(client, { issuer_id: issuerId, as_of: "2025-12-31T00:00:00Z" })).quarters.length, 0);
  await client.query(`update documents set parse_status = 'parsed' where document_id = $1::uuid`, [documentId]);
  await client.query(`update claims set superseded_at = '2025-12-01T00:00:00Z' where document_id = $1::uuid`, [documentId]);
  assert.equal((await loadNonGaapHistory(client, { issuer_id: issuerId, as_of: "2025-12-31T00:00:00Z" })).quarters.length, 0);
});

test("a release stored without its bytes, as a chat turn stores one, is read from EDGAR's copy when an SEC client is given (#860)", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "non-gaap-edgar");
  const client = await connectedClient(t, databaseUrl);
  const store = new MemoryObjectStore();
  const { issuerId } = await seedRelease(client, store, { cik: 1045810, accession: EXAMPLE_ACCESSION, filedOn: EXAMPLE_FILED_ON, bytes: null });
  const fetched: unknown[] = [];
  let down = true;
  const secClient = {
    fetchFiling: async (input: { cik: number; accession_number: string; document: string }) => {
      fetched.push(input);
      if (down) throw new Error("SEC EDGAR fetch failed (503)");
      return { bytes: new TextEncoder().encode(RELEASE_SUBMISSION), contentType: "text/plain", retrievedAt: "2025-12-01T00:00:00.000Z", url: "https://www.sec.gov/x.txt" };
    },
  };

  // Without a client it stays unread, and a failed fetch leaves it for the next run.
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store }), { read: 0, undated: 0, no_bytes: 1, noop: 0, failed: 0 });
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store, secClient }), { read: 0, undated: 0, no_bytes: 0, noop: 0, failed: 1 });
  down = false;
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store, secClient }), { read: 1, undated: 0, no_bytes: 0, noop: 0, failed: 0 });
  assert.deepEqual(fetched.at(-1), { cik: 1045810, accession_number: EXAMPLE_ACCESSION, document: `${EXAMPLE_ACCESSION}.txt` });
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store, secClient }), { read: 0, undated: 0, no_bytes: 0, noop: 0, failed: 0 });
  const [quarter] = (await loadNonGaapHistory(client, { issuer_id: issuerId, as_of: "2025-12-31T00:00:00Z" })).quarters;
  assert.deepEqual(quarter!.eps, { gaap: 1.3, non_gaap: 1.36, spread: 0.06 });

  // An issuer with no CIK names no EDGAR copy: unread, with no request.
  const before = fetched.length;
  const nameless = (await client.query(`insert into issuers (legal_name) values ('No CIK Corp') returning issuer_id::text as id`)).rows[0]!.id!;
  await seedRelease(client, store, { cik: 0, accession: "0000000000-25-000001", filedOn: EXAMPLE_FILED_ON, bytes: null, issuerId: nameless });
  // A malformed accession or non-sec_edgar source on an ephemeral doc returns no_bytes without poisoning the drain.
  await seedRelease(client, store, { cik: 1045811, accession: "ir-press-release-2025-q3", filedOn: EXAMPLE_FILED_ON, bytes: null });
  const nonSec = await seedRelease(client, store, { cik: 1045812, accession: "0001045812-25-000001", filedOn: EXAMPLE_FILED_ON, bytes: null });
  await client.query(`update sources set provider = 'issuer_ir' where source_id = (select source_id from documents where document_id = $1::uuid)`, [nonSec.documentId]);
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: null, secClient }), { read: 0, undated: 0, no_bytes: 3, noop: 0, failed: 0 });
  assert.equal(fetched.length, before);

  // --reread without an SEC client keeps EDGAR-fetched ephemeral rows while clearing stored-bytes rows.
  await seedRelease(client, store, { cik: 1045813, accession: "0001045813-25-000001", filedOn: EXAMPLE_FILED_ON, bytes: new TextEncoder().encode(RELEASE_SUBMISSION) });
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store, secClient }), { read: 1, undated: 0, no_bytes: 3, noop: 0, failed: 0 });
  assert.equal(await clearReconciliationsForReread(client, { includeEphemeral: false }), 1, "only the stored-bytes row is cleared without EDGAR");
  assert.equal((await loadNonGaapHistory(client, { issuer_id: issuerId, as_of: "2025-12-31T00:00:00Z" })).quarters.length, 1, "ephemeral row survives");
  assert.equal(await clearReconciliationsForReread(client, { includeEphemeral: true }), 1, "ephemeral row is cleared when EDGAR is enabled");
});

test("an 8-K/A stored after its original was read is read by the next drain and supersedes it, with no reread", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "non-gaap-amended");
  const client = await connectedClient(t, databaseUrl);
  const store = new MemoryObjectStore();
  const original = await seedRelease(client, store, {
    cik: 9999999, accession: EXAMPLE_ACCESSION, filedOn: EXAMPLE_FILED_ON, bytes: new TextEncoder().encode(RELEASE_SUBMISSION),
  });
  assert.equal((await runReconciliationDrain({ db: client, objectStore: store })).read, 1);

  // Filed later and restating the same quarter, as the daily job stores it.
  const amendment = await seedRelease(client, store, {
    cik: 9999999, accession: "0001045810-25-000240", filedOn: "2025-12-01", bytes: new TextEncoder().encode(`${RELEASE_SUBMISSION} `), issuerId: original.issuerId, form: "8-K/A",
  });
  assert.deepEqual(await runReconciliationDrain({ db: client, objectStore: store }), { read: 1, undated: 0, no_bytes: 0, noop: 0, failed: 0 });

  const [quarter] = (await loadNonGaapHistory(client, { issuer_id: original.issuerId, as_of: "2025-12-31T00:00:00Z" })).quarters;
  assert.equal(quarter!.document_id, amendment.documentId);
  assert.equal(quarter!.form, "8-K/A");
  assert.deepEqual(quarter!.superseded, [{ document_id: original.documentId, accession: EXAMPLE_ACCESSION, filed_on: EXAMPLE_FILED_ON }]);
  // Before the amendment was filed, the original.
  const [before] = (await loadNonGaapHistory(client, { issuer_id: original.issuerId, as_of: "2025-11-30T00:00:00Z" })).quarters;
  assert.equal(before!.document_id, original.documentId);
});
