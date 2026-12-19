import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { listFinancialInputCandidates, type FinancialInputCandidate } from "../../evidence/src/financial-input-repo.ts";
import { backfillSecCompanionStatements, createSecBackedStatementRepository } from "../src/sec-facts-repository.ts";
import { secCompanyFetcher } from "./fakes.ts";

const ISSUER = "46900000-0000-4000-8000-000000000001";
const FALLBACK_SOURCE_ID = "46900000-0000-4000-8000-000000000009";
const OWNER = "46900000-0000-4000-8000-000000000011";
const CIK = 1234567;

type Filing = { accn: string; fy: number; fp: string; form: string; filed: string };
type Period = "Q1" | "Q2" | "Q3" | "FY";

const PERIODS: ReadonlyArray<readonly [fy: number, fp: Period, filed: string, start: string, end: string]> = [
  [2023, "Q1", "2023-05-01", "2023-01-01", "2023-03-31"],
  [2023, "Q2", "2023-08-01", "2023-04-01", "2023-06-30"],
  [2023, "Q3", "2023-11-01", "2023-07-01", "2023-09-30"],
  [2023, "FY", "2024-02-15", "2023-01-01", "2023-12-31"],
  [2024, "Q1", "2024-05-01", "2024-01-01", "2024-03-31"],
  [2024, "Q2", "2024-08-01", "2024-04-01", "2024-06-30"],
  [2024, "Q3", "2024-11-01", "2024-07-01", "2024-09-30"],
  [2024, "FY", "2025-02-15", "2024-01-01", "2024-12-31"],
  [2025, "Q1", "2025-05-01", "2025-01-01", "2025-03-31"],
];

type Quirks = { untokened?: string; filed?: Readonly<Record<string, string>> };

const filing = (cik: number, fy: number, fp: Period, filed: string): Filing =>
  ({ accn: `${String(cik).padStart(10, "0")}-${String(fy).slice(2)}-00000${fp === "FY" ? "4" : fp[1]}`, fy, fp, form: fp === "FY" ? "10-K" : "10-Q", filed });

function filings(cik: number, quirks: Quirks) {
  return PERIODS.map(([fy, fp, filed, start, end]) => [filing(cik, fy, fp, quirks.filed?.[`${fp} FY${fy}`] ?? filed), start, end] as const);
}

function companyFacts(cik: number, filed: ReadonlyArray<string>, quirks: Quirks) {
  const concept = (tokens: ReadonlyArray<string | null>, options: { unit?: string; instant?: boolean; yearToDate?: boolean } = {}) => ({
    label: "",
    description: "",
    units: {
      [options.unit ?? "USD"]: filings(cik, quirks).flatMap(([filing, start, end], index) => {
        const token = tokens[index];
        if (!filed.includes(filing.accn) || token === null) return [];
        const value = { ...(options.instant ? {} : { start: options.yearToDate ? `${filing.fy}-01-01` : start }), end, val: Number(token), ...filing };
        return [quirks.untokened === `${filing.fp} FY${filing.fy}` ? value : { ...value, val_token: token }];
      }),
    },
  });
  return {
    cik,
    entityName: "ACME CORP",
    facts: {
      "us-gaap": {
        Revenues: concept(["100", "110", "120", "460", "140", "150", "160", "620", "180"]),
        NetIncomeLoss: concept(["10", "11", "12", "46", "14", "15", "16", "62", "18"]),
        // Derived like revenue, but outside the engine's catalog: never attempted, so never refused.
        CostOfRevenue: concept(["60", "66", "72", "276", "84", "90", "96", "372", "108"]),
        EarningsPerShareDiluted: concept(["0.1", "0.11", "0.12", "0.46", "0.14", "0.15", "0.16", "0.62", "0.18"], { unit: "USD/shares" }),
        Assets: concept([null, null, null, "1000", null, null, null, "1100", "1150"], { instant: true }),
        // A 10-Q states cash flows from the start of the fiscal year: FY2024's quarters are 40, 45, 50 and 55.
        NetCashProvidedByUsedInOperatingActivities: concept(["30", "65", "105", "150", "40", "85", "135", "190", "50"], { yearToDate: true }),
      },
    },
  };
}


const UNPROVEN = "sec_edgar derived value left unproven";

function terms(candidate: FinancialInputCandidate | undefined): string[] {
  const proof = candidate?.precision?.derivation;
  return (proof?.version === "period_difference.v1" ? proof.terms : []).map((term) =>
    `${term.sign} ${term.span} ${term.fiscal_period} FY${term.fiscal_year} ${term.start}..${term.end} ${term.raw_token} ${term.source.form} filed ${term.source.filed}`);
}

async function secIssuer(db: Awaited<ReturnType<typeof connectedPool>>, id: string, cik: number, quirks: Quirks = {}) {
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'ACME CORP', $2)`, [id, String(cik)]);
  const filed: string[] = [];
  const warnings: unknown[][] = [];
  const ingest = async (fiscalYear: number, periods: ReadonlyArray<Period | "Q4">, completedAt = "2026-10-01T15:00:00.000Z") => {
    filed.push(...filings(cik, quirks).filter(([filing]) => filing.fy === fiscalYear && (periods as ReadonlyArray<string>).includes(filing.fp)).map(([filing]) => filing.accn));
    const fetcher = secCompanyFetcher(() => companyFacts(cik, filed, quirks), { completed_at: completedAt });
    const repository = createSecBackedStatementRepository(db, { fetcher, sourceId: FALLBACK_SOURCE_ID, logger: { warn: (...entry: unknown[]) => warnings.push(entry) } });
    for (const fiscalPeriod of periods) {
      assert.ok(await repository.find({ issuer_id: id, family: "income", basis: "as_reported", fiscal_year: fiscalYear, fiscal_period: fiscalPeriod }), `${fiscalPeriod} FY${fiscalYear}`);
    }
  };
  // Every public candidate the evidence repository lists for a metric, as stored.
  const candidates = async (metric: string): Promise<ReadonlyArray<FinancialInputCandidate>> => {
    const page = await listFinancialInputCandidates(db, {
      user_id: OWNER,
      channel: "app",
      scope: "public_information",
      subject: { kind: "issuer", id },
      metric_key: metric,
      fiscal_year: null,
      fiscal_period: null,
      limit: 100,
    });
    assert.ok(!page.truncated);
    return page.candidates;
  };
  const backfill = () =>
    backfillSecCompanionStatements(db, { issuerId: id, fetcher: secCompanyFetcher(() => companyFacts(cik, filed, quirks)), sourceId: FALLBACK_SOURCE_ID, logger: { warn: () => {} } });
  return { ingest, candidates, backfill, warnings };
}

test("derived quarters on SEC-ingested statements", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for SEC quarter offset coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "fin-sec-derived-quarters");
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  const { ingest, candidates } = await secIssuer(db, ISSUER, CIK);

  await t.test("tokened filings certify each derived Q4 with its derivation (#481)", async () => {
    await ingest(2023, ["Q1", "Q2", "Q3", "FY", "Q4"]);
    await ingest(2024, ["Q1", "Q2", "Q3", "FY", "Q4"]);
    const revenue = await candidates("revenue");
    const fourth = revenue.filter((candidate) => candidate.fiscal_period === "Q4");
    assert.deepEqual(fourth.map((candidate) => [candidate.value_text, candidate.precision?.precision_class, candidate.precision?.raw_token, candidate.context?.disclosure_relation]), [
      ["130", "derived_from_source_tokens", "130", "original"],
      ["170", "derived_from_source_tokens", "170", "original"],
    ]);
    assert.deepEqual(terms(fourth[1]), [
      "+ fiscal_year FY FY2024 2024-01-01..2024-12-31 620 10-K filed 2025-02-15",
      "- quarter Q1 FY2024 2024-01-01..2024-03-31 140 10-Q filed 2024-05-01",
      "- quarter Q2 FY2024 2024-04-01..2024-06-30 150 10-Q filed 2024-08-01",
      "- quarter Q3 FY2024 2024-07-01..2024-09-30 160 10-Q filed 2024-11-01",
    ]);
    const own = fourth[1]!.precision!.derivation!.terms[0]!;
    assert.equal(own.source.source_id, fourth[1]!.source_id, "the 10-K's year is the Q4 fact's own input");
    assert.match(own.source.locator, /^sec_edgar:companyfacts:CIK0001234567#Revenues\|USD\|0001234567-24-000004\|2024-01-01\.\.2024-12-31$/u);
    assert.equal(fourth[1]!.precision!.source_locator, "sec_edgar:derivation:CIK0001234567#Revenues|USD|0001234567-24-000004|2024-10-01..2024-12-31");
    const eps = await candidates("eps_diluted");
    assert.deepEqual(eps.filter((candidate) => candidate.fiscal_period === "Q4"), [], "no EPS Q4 is derived");
  });

  await t.test("a cash-flow quarter certifies from the year-to-date values it is derived from (#481)", async () => {
    const cash = await candidates("operating_cash_flow");
    assert.deepEqual(cash.filter((candidate) => candidate.fiscal_year === 2024 && candidate.fiscal_period !== "FY").map((candidate) => [candidate.fiscal_period, candidate.value_text, candidate.precision?.precision_class]), [
      ["Q1", "40", "source_token_preserved"],
      ["Q2", "45", "derived_from_source_tokens"],
      ["Q3", "50", "derived_from_source_tokens"],
      ["Q4", "55", "derived_from_source_tokens"],
    ]);
    assert.deepEqual(terms(cash.find((candidate) => candidate.fiscal_year === 2024 && candidate.fiscal_period === "Q3")), [
      "+ year_to_date Q3 FY2024 2024-01-01..2024-09-30 135 10-Q filed 2024-11-01",
      "- year_to_date Q2 FY2024 2024-01-01..2024-06-30 85 10-Q filed 2024-08-01",
    ]);
  });

  await t.test("the next Q1 10-Q's balance is stored as FY2025 without a context", async () => {
    await ingest(2025, ["Q1"]);
    assert.ok((await candidates("total_assets")).some((candidate) => candidate.fiscal_year === 2025 && candidate.context === null));
  });

  await t.test("a Q4 derived from an input without its lossless token is stored unproven (#481)", async () => {
    const issuer = await secIssuer(db, "46900000-0000-4000-8000-000000000002", 2234567, { untokened: "Q2 FY2024" });
    await issuer.ingest(2024, ["Q1", "Q2", "Q3", "FY", "Q4"]);
    const revenue = await issuer.candidates("revenue");
    assert.deepEqual(revenue.filter((candidate) => candidate.fiscal_period === "Q4").map((candidate) => [candidate.value_text, candidate.precision]), [["170", null]]);
    assert.deepEqual(issuer.warnings.filter(([message]) => message === UNPROVEN), [], "an input without its token is not a refused proof");
  });

  await t.test("a Q4 whose Q3 10-Q was filed after the 10-K is stored unproven (#481)", async () => {
    const issuer = await secIssuer(db, "46900000-0000-4000-8000-000000000003", 3234567, { filed: { "Q3 FY2024": "2025-03-01" } });
    await issuer.ingest(2024, ["Q1", "Q2", "Q3", "FY", "Q4"]);
    const revenue = await issuer.candidates("revenue");
    assert.deepEqual(revenue.filter((candidate) => candidate.fiscal_period === "Q4").map((candidate) => [candidate.value_text, candidate.precision, candidate.context]), [["170", null, null]]);
    assert.deepEqual(revenue.filter((candidate) => candidate.fiscal_period === "Q3" && candidate.fiscal_year === 2024).map((candidate) => [candidate.value_text, candidate.precision?.precision_class]), [["160", "source_token_preserved"]], "the late 10-Q's own quarter is unaffected");
    const refused = { issuer_id: "46900000-0000-4000-8000-000000000003", accession: "0003234567-24-000004", period_start: "2024-10-01", period_end: "2024-12-31", reason: "own_term_not_last_filed" };
    assert.deepEqual(
      issuer.warnings.filter(([message]) => message === UNPROVEN),
      ["revenue", "net_income", "net_income_consolidated", "operating_cash_flow"].map((metric_key) => [UNPROVEN, { ...refused, metric_key }]),
    );
  });

  await t.test("rerunning the SEC backfill proves a Q4 stored before #481 in place, and replaces one its derivation contradicts (#481)", async () => {
    const issuer = await secIssuer(db, "46900000-0000-4000-8000-000000000005", 5234567);
    await issuer.ingest(2024, ["Q1", "Q2", "Q3", "FY", "Q4"]);
    const fourth = async (metric: string) => (await issuer.candidates(metric)).filter((candidate) => candidate.fiscal_period === "Q4");
    const [revenue] = await fourth("revenue");
    const [netIncome] = await fourth("net_income");
    await db.query(`delete from fact_precision_attestations where fact_id = any($1::uuid[])`, [[revenue!.fact_id, netIncome!.fact_id]]);
    await db.query(`delete from fact_financial_contexts where fact_id = any($1::uuid[])`, [[revenue!.fact_id, netIncome!.fact_id]]);
    await db.query(`update facts set value_num = 17.5 where fact_id = $1`, [netIncome!.fact_id]);
    assert.deepEqual((await fourth("revenue")).map((candidate) => [candidate.fact_id, candidate.precision, candidate.context]), [[revenue!.fact_id, null, null]]);

    await issuer.backfill();
    assert.deepEqual((await fourth("revenue")).map((candidate) => [candidate.fact_id, candidate.value_text, candidate.precision?.precision_class, candidate.context?.disclosure_relation]),
      [[revenue!.fact_id, "170", "derived_from_source_tokens", "original"]]);
    const replaced = await fourth("net_income");
    assert.deepEqual(replaced.map((candidate) => [candidate.fact_id === netIncome!.fact_id, candidate.value_text, candidate.precision?.precision_class]), [[false, "17", "derived_from_source_tokens"]]);
    assert.deepEqual((await db.query(`select invalidated_at is not null as invalidated, superseded_by::text from facts where fact_id = $1`, [netIncome!.fact_id])).rows,
      [{ invalidated: true, superseded_by: replaced[0]!.fact_id }]);
  });
});
