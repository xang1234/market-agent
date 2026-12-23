// What counting finance leases as debt (#949) changes for every issuer a database stores: total debt, net cash and EV
// with the base ref's code on the database as it is, then with this checkout's after migration 0096 and a re-read of
// each issuer's filings. It writes only to a copy of the database, and reaches no network: companyfacts comes from SEC's bulk zip.
// usage: node --experimental-strip-types lease-blast-radius.ts BASE_CHECKOUT CHECKOUT PG_URL DATABASE COMPANYFACTS_ZIP AS_OF
//   BASE_CHECKOUT: `git archive origin/main services spec db` unpacked, each node_modules linked (as `verify debt-e2e` does).
//   DATABASE: a restored backup on PG_URL with no open connection. AS_OF: an instant after its newest row.
// A 10-K's index is not on hand, so each stored balance sheet read is brought forward instead of taken again: every line it
// left unread is listed on it, and only the lease lines among those change. A lease's reviewed line is one the old read read,
// so it counts as presented when the 10-K states it for the date. The control run is the base code on the copy
// after the re-read, so any change the re-read itself makes shows apart from the rule's: the newest fiscal year compares the
// database as it is, and earlier ones the control. An earlier balance date has a read only where the database holds one.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const [baseDir, headDir, pgUrl, database, zip, asOf] = process.argv.slice(2);
if (!baseDir || !headDir || !pgUrl || !database || !zip || !asOf) throw new Error("usage: lease-blast-radius.ts BASE_CHECKOUT CHECKOUT PG_URL DATABASE COMPANYFACTS_ZIP AS_OF");
const { Client, Pool } = createRequire(`${headDir}/services/fundamentals/package.json`)("pg");
const load = async (dir: string) => ({
  ...(await import(`${dir}/services/chat/src/dossier-loaders.ts`)),
  ...(await import(`${dir}/services/chat/src/dossier.ts`)),
  ...(await import(`${dir}/services/chat/test/dossier-fixtures.ts`)),
  ...(await import(`${dir}/services/fundamentals/src/sec-edgar.ts`)),
});
const base = await load(baseDir);
const head = await load(headDir);
const { backfillSecCompanionStatements } = await import(`${headDir}/services/fundamentals/src/sec-facts-repository.ts`);
const { createSecCompanyFactsHttpFetcher } = await import(`${headDir}/services/fundamentals/src/sec-edgar-http.ts`);
const { financeLeaseLines, secStatedConcepts, unreadBalanceLines } = await import(`${headDir}/services/fundamentals/src/sec-balance-absence.ts`);
const { FINANCE_LEASE_KEYS } = await import(`${headDir}/services/financial-core/src/definitions.ts`);

const companyFacts = (cik: number) => execFileSync("unzip", ["-p", zip, `CIK${String(cik).padStart(10, "0")}.json`], { maxBuffer: 1 << 28 });
// Read an hour before AS_OF, so a run at AS_OF sees what it stored.
const readAt = new Date(Date.parse(asOf) - 3_600_000);
const fetcher = createSecCompanyFactsHttpFetcher({
  userAgent: "no network", clock: () => readAt,
  fetchImpl: (async (input: URL | string) => {
    const cik = /\/companyfacts\/CIK(\d{10})\.json$/u.exec(input.toString())?.[1];
    if (cik === undefined) throw new Error(`${input} is not on hand`);
    return new Response(companyFacts(Number(cik)));
  }) as typeof fetch,
});

type Issuer = { issuer_id: string; name: string; cik: string };
type Year = { debt: string | null; netCash: string | null };
type Figures = { ev: string | null; years: ReadonlyMap<string, Year>; why: (end: string) => string };
const id = (seed: string, tail: string) => `${createHash("sha256").update(seed).digest("hex").slice(0, 8)}-0000-4000-8000-${tail}`;
const nyDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(asOf));
async function figures(code: typeof head, db: unknown, issuer: Issuer): Promise<Figures> {
  const read = { issuer_id: issuer.issuer_id, as_of: asOf, user_id: null };
  const facts = await code.loadIssuerFacts(db, read);
  const presence = code.ok(await code.loadBalanceComponentPresence(db, read));
  const faces = code.ok(await code.loadBalanceFaceReads(db, read));
  const dossier = code.buildTurnDossier({ as_of: asOf, companies: [code.companyRead(facts, {
    issuer_id: issuer.issuer_id, company: issuer.name,
    // A stub price and no split: EV moves only by what net cash moves.
    price: code.ok({ value: "100.00", trade_date: nyDate, source_id: id("price", "000000000001"), kind: "market_bar", as_filed_on: nyDate, currency: "USD" }),
    splits: { status: "ok", listing_id: id("listing", "000000000002"), timezone: "America/New_York", checked_at: asOf, splits: [] },
    balance_presence: presence, balance_faces: faces,
  })] });
  const company = dossier.companies[0]!;
  const value = (key: string | undefined): string | null => (key === undefined ? null : dossier.entries.get(key)?.numeric_value ?? null);
  const years = company.annual_financials.status === "ok" ? company.annual_financials.data : [];
  const valuation = company.valuation.status === "ok" ? company.valuation.data : null;
  return {
    ev: value(valuation?.values.enterprise_value),
    years: new Map(years.map((year: { period_end: string; values: Record<string, string | undefined> }) => [year.period_end, { debt: value(year.values.total_debt), netCash: value(year.values.net_cash) }])),
    why: (end) => {
      const sum = code.balanceSum(code.balancesAt(facts, end), "debt", facts, end, presence, faces);
      return sum.status === "ok" ? "" : sum.status === "missing" ? "no debt line on file" : sum.text ?? sum.reason;
    },
  };
}

const copy = "lease_blast_radius";
const admin = new Client({ connectionString: `${pgUrl}/postgres` });
await admin.connect();
await admin.query(`drop database if exists ${copy}`);
await admin.query(`create database ${copy} template ${database}`);
await admin.end();
const stored = new Pool({ connectionString: `${pgUrl}/${database}`, max: 4, options: "-c default_transaction_read_only=on" });
const after = new Pool({ connectionString: `${pgUrl}/${copy}`, max: 4 });
const issuers: Issuer[] = (await stored.query(
  `select i.issuer_id::text, i.legal_name as name, i.cik from issuers i
    where exists (select 1 from facts f join metrics m using (metric_id) join sources s using (source_id)
                   where f.subject_kind = 'issuer' and f.subject_id = i.issuer_id and s.provider = 'sec_edgar' and m.metric_key = 'total_assets')
    order by i.legal_name, i.issuer_id`)).rows;

await after.query(readFileSync(`${headDir}/db/migrations/0096_balance_sheet_finance_lease_lines.up.sql`, "utf8"));
await after.query(readFileSync(`${headDir}/db/seed/metrics.sql`, "utf8"));

// The newest stored read of each 10-K and balance date, with the lease lines this checkout reads on it, in place of the
// failed attempt at each index the re-read stored.
async function bringReadsForward(issuer: Issuer): Promise<void> {
  const cik = Number(issuer.cik);
  const { rows } = await after.query(
    `select distinct on (period_end, source_id) period_end::text, source_id::text, evidence_ref, unread_debt_lines, (reported_at at time zone 'UTC')::date::text as filed
       from balance_sheet_face_reads where issuer_id = $1 and failure is null order by period_end, source_id, observed_at desc`, [issuer.issuer_id]);
  if (rows.length === 0) return;
  const facts = JSON.parse(companyFacts(cik).toString("utf8"));
  for (const read of rows as Array<{ period_end: string; source_id: string; evidence_ref: string; unread_debt_lines: string[]; filed: string }>) {
    const digits = /\/(\d{10})(\d{2})(\d{6})\/MetaLinks\.json$/u.exec(read.evidence_ref);
    if (digits === null) throw new Error(`${read.evidence_ref} names no accession`);
    const lines = new Set((await after.query(
      `select distinct m.metric_key from facts f join metrics m using (metric_id)
        where f.subject_kind = 'issuer' and f.subject_id = $1 and f.period_end = $2 and f.invalidated_at is null and f.superseded_by is null`, [issuer.issuer_id, read.period_end],
    )).rows.map((row: { metric_key: string }) => row.metric_key));
    const face = (concepts: string[]) => ({ role: "stored read", concepts: new Map(concepts.map((concept) => [concept, "credit" as const])), assets: new Set<string>(), outsideLiabilities: new Set<string>(), outsideAssets: new Set<string>(), lseChildren: new Map<string, number>(), dimensional: false });
    const filing = { issuerId: issuer.issuer_id, cik, accessionNumber: digits.slice(1).join("-"), balanceDate: read.period_end, filed: read.filed, lines, facts };
    // A lease concept is stated in a note as often as on the balance sheet, so the stored read alone says it is on a line of its own.
    const presented = [...secStatedConcepts(facts, filing.accessionNumber, read.period_end) as Set<string>].filter((concept) => !FINANCE_LEASE_KEYS.includes(head.US_GAAP_TO_METRIC_KEY[concept]));
    const nowRead = (concept: string) => !(concept in base.US_GAAP_TO_METRIC_KEY)
      && unreadBalanceLines(face([concept]), { cik, lines, stated: new Set([concept]) }).debt.length === 0;
    await after.query(
      `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, off_face_debt_lines, finance_lease_lines, reported_at, observed_at)
       select issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, $4::text[], off_face_debt_lines, $5::jsonb, reported_at, $6::timestamptz
         from balance_sheet_face_reads where issuer_id = $1 and period_end = $2 and source_id = $3 and failure is null order by observed_at desc limit 1`,
      [issuer.issuer_id, read.period_end, read.source_id, read.unread_debt_lines.filter((line) => !nowRead(line)), JSON.stringify(financeLeaseLines(face([...read.unread_debt_lines, ...presented]), filing)), readAt.toISOString()]);
  }
}

const same = (left: Year, right: Year) => left.debt === right.debt && left.netCash === right.netCash;
const amount = (value: string | null) => {
  if (value === null) return "withheld";
  const millions = Number(value) / 1e6;
  return `${millions.toLocaleString("en-US", { maximumFractionDigits: 1 })}M`;
};
const verdict = (before: string | null, now: string | null) => (before === now ? (now === null ? "unchanged, withheld" : "unchanged, certified") : before === null ? "newly certified" : now === null ? "newly withheld" : "changed");
const NONE: Year = { debt: null, netCash: null };
const counts = { newest: new Map<string, number>(), earlier: new Map<string, number>() };
const tally = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
const earlierLines: string[] = [];
const reread: string[] = [];

console.log(["issuer", "CIK", "balance date", "total debt before", "after", "net cash before", "after", "EV before", "after", "total debt is", "why, when withheld now"].join("\t"));
for (const issuer of issuers) {
  const before = await figures(base, stored, issuer);
  const outcome = await backfillSecCompanionStatements(after, { issuerId: issuer.issuer_id, fetcher, sourceId: id("fallback", "000000000004"), clock: () => readAt, logger: { warn: () => {} } });
  await after.query(`delete from balance_sheet_face_reads where issuer_id = $1 and failure is not null and observed_at = $2`, [issuer.issuer_id, readAt.toISOString()]);
  const control = await figures(base, after, issuer);
  const ends = [...new Set([...before.years.keys(), ...control.years.keys()])].sort().reverse();
  const moved = ends.filter((end) => !same(before.years.get(end) ?? NONE, control.years.get(end) ?? NONE));
  if (moved.length > 0 || before.ev !== control.ev) reread.push(`${issuer.name} ${moved.join(" ")} (${outcome.status})`);
  await bringReadsForward(issuer);
  const now = await figures(head, after, issuer);
  const [newest, ...earlier] = [...new Set([...before.years.keys(), ...now.years.keys()])].sort().reverse();
  const at = (from: Figures, end: string | undefined) => (end === undefined ? NONE : from.years.get(end) ?? NONE);
  const was = at(before, newest);
  const is = at(now, newest);
  const reads = verdict(was.debt, is.debt);
  tally(counts.newest, reads);
  console.log([issuer.name, issuer.cik, newest ?? "no fiscal year", amount(was.debt), amount(is.debt), amount(was.netCash), amount(is.netCash), amount(before.ev), amount(now.ev), reads, is.debt === null && newest !== undefined ? now.why(newest) : ""].join("\t"));
  for (const end of earlier) {
    const change = verdict(at(control, end).debt, at(now, end).debt);
    tally(counts.earlier, change);
    if (!change.startsWith("unchanged")) earlierLines.push([issuer.name, issuer.cik, end, amount(at(control, end).debt), amount(at(now, end).debt), change, change === "newly withheld" ? now.why(end) : ""].join("\t"));
  }
}
const summary = (map: ReadonlyMap<string, number>) => [...map].sort(([a], [b]) => a.localeCompare(b)).map(([key, count]) => `${count} ${key}`).join("; ");
console.log(`\n${issuers.length} issuers, newest fiscal year: ${summary(counts.newest)}`);
console.log(`earlier fiscal years: ${summary(counts.earlier)}`);
for (const line of earlierLines) console.log(line);
console.log(`re-reading the filings alone moved a figure for: ${reread.length === 0 ? "none" : reread.join(", ")}`);
await stored.end();
await after.end();
