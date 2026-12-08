import type { QueryExecutor } from "./types.ts";

// Resolve a 13F holding's CUSIP to a tracked issuer. Matches an explicit
// instruments.cusip, or derives the CUSIP from a US ISIN (US + 9-char CUSIP +
// check digit). Returns null when no tracked instrument carries the identifier —
// the 13F handler then skips + logs the holding (Q8). Coverage grows as OpenFIGI
// enrichment (fra-ajvd.7) populates instrument identifiers.
export async function resolveIssuerByCusip(db: QueryExecutor, cusip: string): Promise<string | null> {
  return (await resolveIssuersByCusip(db, [cusip])).get(cusip) ?? null;
}

// Every CUSIP's issuer, as resolveIssuerByCusip resolves one, in two queries
// for the whole list. Keyed by each CUSIP as given.
export async function resolveIssuersByCusip(db: QueryExecutor, cusips: ReadonlyArray<string>): Promise<Map<string, string | null>> {
  // A CUSIP is exactly 9 characters; anything else can't match (and avoids a
  // substr() false-positive against an unrelated ISIN).
  const normalized = new Map(cusips.map((cusip) => [cusip, cusip.trim().toUpperCase()]));
  const candidates = [...new Set([...normalized.values()].filter((cusip) => cusip.length === 9))];

  // Resolve in deterministic phases — an explicit cusip first, then a US-ISIN
  // derivation for a CUSIP no instrument carries explicitly. Within a phase, >1
  // distinct issuer is ambiguous → null rather than an arbitrary row (which
  // could misattribute holdings).
  const direct = await matchIssuers(
    db,
    `select upper(cusip) as cusip, array_agg(distinct issuer_id::text) as issuer_ids
       from instruments where upper(cusip) = any($1::text[]) group by upper(cusip)`,
    candidates,
  );
  const derived = await matchIssuers(
    db,
    `select upper(substr(isin, 3, 9)) as cusip, array_agg(distinct issuer_id::text) as issuer_ids
       from instruments
      where isin like 'US%' and upper(substr(isin, 3, 9)) = any($1::text[])
      group by upper(substr(isin, 3, 9))`,
    candidates.filter((cusip) => !direct.has(cusip)),
  );
  return new Map([...normalized].map(([cusip, key]) => {
    const issuers = direct.get(key) ?? derived.get(key) ?? [];
    return [cusip, issuers.length === 1 ? issuers[0]! : null]; // none, or ambiguous → null
  }));
}

async function matchIssuers(db: QueryExecutor, sql: string, cusips: ReadonlyArray<string>): Promise<Map<string, string[]>> {
  if (cusips.length === 0) return new Map();
  const { rows } = await db.query<{ cusip: string; issuer_ids: string[] }>(sql, [cusips]);
  return new Map(rows.map((row) => [row.cusip, row.issuer_ids]));
}
