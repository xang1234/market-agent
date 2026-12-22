// One side of `verify debt-e2e`: a checkout's own schema, SEC hydrate, dossier loaders and
// buildTurnDossier on real companyfacts and MetaLinks.json, in a fresh database. SEC bytes come
// from the cache directory; a miss is fetched (fair access, SEC_EDGAR_USER_AGENT) and kept there.
// usage: node --experimental-strip-types debt-e2e.ts CHECKOUT CACHE_DIR PG_URL LABEL WINDOW AS_OF TICKER...
// Prints one tab-separated line per ticker: how many balance sheet index requests it made, its fiscal years'
// total debt and net cash, EV (at a stub price of 100 a share), the reverse DCF, the newest face read's
// debt lines, and each balance date's face read verdict. DEBT_E2E_INGEST=backfill ingests as
// `backfill:sec-statements --annual-history-years WINDOW` does.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const [checkout, cacheDir, pgUrl, label, window, asOf, ...tickers] = process.argv.slice(2);
if (!checkout || !cacheDir || !pgUrl || !label || !window || !asOf || tickers.length === 0) {
  throw new Error("usage: debt-e2e.ts CHECKOUT CACHE_DIR PG_URL LABEL WINDOW AS_OF TICKER...");
}
const { Client, Pool } = createRequire(`${checkout}/services/fundamentals/package.json`)("pg");
const { backfillSecCompanionStatements, hydrateSecIssuerLatestYears } = await import(`${checkout}/services/fundamentals/src/sec-facts-repository.ts`);
const { createSecCompanyFactsHttpFetcher, withSecFairAccess } = await import(`${checkout}/services/fundamentals/src/sec-edgar-http.ts`);
const { loadBalanceComponentPresence, loadBalanceFaceReads, loadIssuerFacts } = await import(`${checkout}/services/chat/src/dossier-loaders.ts`);
const { balanceSum, balancesAt, buildTurnDossier } = await import(`${checkout}/services/chat/src/dossier.ts`);
const { companyRead, ok } = await import(`${checkout}/services/chat/test/dossier-fixtures.ts`);

const userAgent = process.env.SEC_EDGAR_USER_AGENT?.trim();
mkdirSync(cacheDir, { recursive: true });
const cached = (async (input: URL | string, init?: RequestInit) => {
  const url = new URL(input.toString());
  // One file per URL; an empty one records a 404.
  const file = `${cacheDir}/${`${url.host}${url.pathname}`.replaceAll("/", "__")}`;
  if (existsSync(file)) {
    const body = readFileSync(file);
    return body.length === 0 ? new Response("", { status: 404 }) : new Response(body);
  }
  if (!userAgent) throw new Error(`${url} is not cached and SEC_EDGAR_USER_AGENT is unset`);
  const response = await fetch(url, init);
  if (response.status === 404) writeFileSync(file, "");
  if (!response.ok) return response;
  const body = new Uint8Array(await response.arrayBuffer());
  writeFileSync(file, body);
  return new Response(body);
}) as typeof fetch;
const indexes: string[] = [];
const fetcher = withSecFairAccess(createSecCompanyFactsHttpFetcher({ userAgent: userAgent || "cache only", clock: () => new Date(asOf), fetchImpl: ((input: URL | string, init?: RequestInit) => {
  if (input.toString().endsWith("/MetaLinks.json")) indexes.push(input.toString());
  return cached(input, init);
}) as typeof fetch }));
const tickersResponse = await cached("https://www.sec.gov/files/company_tickers.json", { headers: { "User-Agent": userAgent || "cache only" } });
if (!tickersResponse.ok) throw new Error(`SEC company_tickers.json returned HTTP ${tickersResponse.status}`);
const ciks = new Map(Object.values(JSON.parse(await tickersResponse.text()) as Record<string, { ticker: string; cik_str: number }>)
  .map((entry) => [entry.ticker, entry.cik_str] as const));

const database = `debt_e2e_${label}_${window}`.replace(/[^a-z0-9_]/giu, "_").toLowerCase();
const admin = new Client({ connectionString: `${pgUrl}/postgres` });
await admin.connect();
await admin.query(`drop database if exists ${database}`);
await admin.query(`create database ${database}`);
await admin.end();
const db = new Pool({ connectionString: `${pgUrl}/${database}`, max: 4 });
await db.query(readFileSync(`${checkout}/spec/finance_research_db_schema.sql`, "utf8"));
await db.query(readFileSync(`${checkout}/db/seed/metrics.sql`, "utf8"));

type Read = { period_end: string; reported_at: string; observed_at: string; source_id: string; evidence_hash: string | null; failure: string | null; unread_debt_lines: string[] | null; off_face_debt_lines: string[] | null };
// The read the dossier takes for a balance date (newestFaceRead).
const readFor = (faces: ReadonlyArray<Read>, end: string) => faces.filter((face) => face.period_end === end).sort((a, b) => b.reported_at.localeCompare(a.reported_at)
  || Number(a.evidence_hash === null) - Number(b.evidence_hash === null) || b.observed_at.localeCompare(a.observed_at) || a.source_id.localeCompare(b.source_id))[0];
const ends = (faces: ReadonlyArray<Read>) => [...new Set(faces.map((face) => face.period_end))].sort().reverse();
// Each balance date's verdict from that read: ok, unread, off or fail.
const verdicts = (faces: ReadonlyArray<Read>) => ends(faces).map((end) => {
  const read = readFor(faces, end)!;
  return `${end}:${read.failure ? "fail" : read.unread_debt_lines?.length ? "unread" : read.off_face_debt_lines?.length ? "off" : "ok"}`;
}).join(",");
const id = (seed: string, tail: string) => `${createHash("sha256").update(seed).digest("hex").slice(0, 8)}-0000-4000-8000-${tail}`;
const amount = (value: string | null | undefined) =>
  value === null || value === undefined ? "—" : `${(Number(value) / (Math.abs(Number(value)) >= 1e9 ? 1e9 : 1e6)).toFixed(3)}${Math.abs(Number(value)) >= 1e9 ? "B" : "M"}`;
const nyDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(asOf));
const price = ok({ value: "100.00", trade_date: nyDate, source_id: id("price", "000000000001"), kind: "market_bar", as_filed_on: nyDate, currency: "USD" });
const splits = { status: "ok", listing_id: id("listing", "000000000002"), timezone: "America/New_York", checked_at: asOf, splits: [] };
for (const ticker of tickers) {
  const cik = ciks.get(ticker);
  if (cik === undefined) throw new Error(`${ticker} is not in SEC's company_tickers.json`);
  const issuerId = id(ticker, "000000000003");
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, $2, $3)`, [issuerId, ticker, String(cik)]);
  indexes.length = 0;
  const common = { issuerId, fetcher, sourceId: id("fallback", "000000000004"), clock: () => new Date(asOf), logger: { warn: () => {} } };
  const outcome = process.env.DEBT_E2E_INGEST === "backfill"
    ? await backfillSecCompanionStatements(db, { ...common, annualHistoryYears: Number(window), readAllTenKFaces: true })
    : await hydrateSecIssuerLatestYears(db, { ...common, reads: new Map([["revenue", Number(window)]]), quarters: 4 });
  const read = { issuer_id: issuerId, as_of: asOf, user_id: null };
  const faces = await loadBalanceFaceReads(db, read);
  const issuerFacts = await loadIssuerFacts(db, read);
  const presence = await loadBalanceComponentPresence(db, read);
  const dossier = buildTurnDossier({ as_of: asOf, companies: [companyRead(issuerFacts, {
    issuer_id: issuerId, company: ticker, price, splits, balance_presence: ok(presence), balance_faces: ok(faces),
  })] });
  const company = dossier.companies[0]!;
  const entry = (key: string | undefined) => (key === undefined ? null : (dossier.entries.get(key) as { numeric_value?: string } | undefined)?.numeric_value ?? null);
  const years = company.annual_financials.status === "ok" ? company.annual_financials.data : [];
  const valuation = company.valuation.status === "ok" ? company.valuation.data : null;
  const [newestEnd] = ends(faces);
  const face = (newestEnd === undefined ? undefined : readFor(faces, newestEnd)) as Record<string, unknown> | undefined;
  const lines = (key: string) => (face?.[key] === undefined ? "n/a" : ((face[key] as string[] | null) ?? []).join(","));
  // The approximate net cash and reverse DCF at debt's widest / narrowest (spec 2026-12-21); "—" on a ref without them.
  const approximate = (range: { net_cash: Record<string, string | null>; reverse_dcf: Record<string, { kind: string; reason_code?: string } | null> } | undefined) => range === undefined
    ? "approx=—"
    : `approx=${amount(entry(range.net_cash.conservative ?? undefined))}/${amount(entry(range.net_cash.optimistic ?? undefined))} rdcf=${["conservative", "optimistic"].map((end) => (range.reverse_dcf[end]?.kind === "value" ? "value" : range.reverse_dcf[end]?.reason_code ?? "—")).join("/")}`;
  // Why the newest year's total debt is or is not certified, as balanceSum decides it: a survey's reason column.
  const newest = years.map((year: { period_end: string }) => year.period_end).sort().at(-1);
  const debtStatus = (() => {
    if (newest === undefined) return "no_year";
    const rows = issuerFacts;
    const balances = balancesAt(rows, newest);
    if (balances.has("total_debt")) return "stated";
    const result = balanceSum(balances, "debt", rows, newest, ok(presence), ok(faces));
    if (result.status !== "unverified") return result.status === "ok" ? "ok" : "no_debt_lines";
    if (result.reason !== "debt_withheld") return `unverified:${result.reason}`;
    return `withheld:${[/finance leases count as debt/u.test(result.text) && "lease", /was not read/u.test(result.text) && "face_failure",
      /presents /u.test(result.text) && "unread", / on no line of its balance sheet/u.test(result.text) && "off_face"].filter(Boolean).join("+")}`;
  })();
  console.log([
    ticker, outcome.status, `debt=${debtStatus}`, `indexes=${indexes.length}`,
    ...years.flatMap((year: { period_end: string; values: Record<string, string | undefined> }) => [year.period_end, amount(entry(year.values.total_debt)), amount(entry(year.values.net_cash))]),
    amount(entry(valuation?.values.enterprise_value)), valuation === null ? "—" : valuation.reverse_dcf.kind === "value" ? "value" : valuation.reverse_dcf.reason_code,
    approximate(valuation?.approximate),
    face === undefined ? "no face read" : `unread=[${lines("unread_debt_lines")}] off_face=[${lines("off_face_debt_lines")}]${face.failure ? " failure" : ""}`,
    `reads=${verdicts(faces)}`,
  ].join("\t"));
}
await db.end();
