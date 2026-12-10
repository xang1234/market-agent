// One side of `verify debt-e2e`: a checkout's own schema, SEC hydrate, dossier loaders and
// buildTurnDossier on real companyfacts and MetaLinks.json, in a fresh database. SEC bytes come
// from the cache directory; a miss is fetched (fair access, SEC_EDGAR_USER_AGENT) and kept there.
// usage: node --experimental-strip-types debt-e2e.ts CHECKOUT CACHE_DIR PG_URL LABEL WINDOW AS_OF TICKER...
// Prints one tab-separated line per ticker: its two latest fiscal years' total debt and net cash,
// EV (at a stub price of 100 a share), the reverse DCF, and the newest face read's debt lines.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const [checkout, cacheDir, pgUrl, label, window, asOf, ...tickers] = process.argv.slice(2);
if (!checkout || !cacheDir || !pgUrl || !label || !window || !asOf || tickers.length === 0) {
  throw new Error("usage: debt-e2e.ts CHECKOUT CACHE_DIR PG_URL LABEL WINDOW AS_OF TICKER...");
}
const { Client, Pool } = createRequire(`${checkout}/services/fundamentals/package.json`)("pg");
const { hydrateSecIssuerLatestYears } = await import(`${checkout}/services/fundamentals/src/sec-facts-repository.ts`);
const { createSecCompanyFactsHttpFetcher, withSecFairAccess } = await import(`${checkout}/services/fundamentals/src/sec-edgar-http.ts`);
const { loadBalanceComponentPresence, loadBalanceFaceReads, loadIssuerFacts } = await import(`${checkout}/services/chat/src/dossier-loaders.ts`);
const { buildTurnDossier } = await import(`${checkout}/services/chat/src/dossier.ts`);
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
const fetcher = withSecFairAccess(createSecCompanyFactsHttpFetcher({ userAgent: userAgent || "cache only", clock: () => new Date(asOf), fetchImpl: cached }));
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
  const outcome = await hydrateSecIssuerLatestYears(db, {
    issuerId, reads: new Map([["revenue", Number(window)]]), quarters: 4, fetcher,
    sourceId: id("fallback", "000000000004"), clock: () => new Date(asOf), logger: { warn: () => {} },
  });
  const read = { issuer_id: issuerId, as_of: asOf, user_id: null };
  const faces = await loadBalanceFaceReads(db, read);
  const dossier = buildTurnDossier({ as_of: asOf, companies: [companyRead(await loadIssuerFacts(db, read), {
    issuer_id: issuerId, company: ticker, price, splits, balance_presence: ok(await loadBalanceComponentPresence(db, read)), balance_faces: ok(faces),
  })] });
  const company = dossier.companies[0]!;
  const entry = (key: string | undefined) => (key === undefined ? null : (dossier.entries.get(key) as { numeric_value?: string } | undefined)?.numeric_value ?? null);
  const years = company.annual_financials.status === "ok" ? company.annual_financials.data.slice(0, 2) : [];
  const valuation = company.valuation.status === "ok" ? company.valuation.data : null;
  const face = [...faces].sort((a, b) => b.period_end.localeCompare(a.period_end) || b.observed_at.localeCompare(a.observed_at))[0] as Record<string, unknown> | undefined;
  const lines = (key: string) => (face?.[key] === undefined ? "n/a" : ((face[key] as string[] | null) ?? []).join(","));
  console.log([
    ticker, outcome.status,
    ...years.flatMap((year: { period_end: string; values: Record<string, string | undefined> }) => [year.period_end, amount(entry(year.values.total_debt)), amount(entry(year.values.net_cash))]),
    amount(entry(valuation?.values.enterprise_value)), valuation === null ? "—" : valuation.reverse_dcf.kind === "value" ? "value" : valuation.reverse_dcf.reason_code,
    face === undefined ? "no face read" : `unread=[${lines("unread_debt_lines")}] off_face=[${lines("off_face_debt_lines")}]${face.failure ? " failure" : ""}`,
  ].join("\t"));
}
await db.end();
