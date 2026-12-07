// The GAAP to non-GAAP reconciliations of stored earnings releases (#734).
// An Item 2.02 8-K files the release as an EX-99 exhibit, and the 8-K crawl and
// backfill store the whole submission, so this reads the stored bytes, or
// EDGAR's copy of a release stored without them as a chat turn stores one
// (#860), and calls no model: each line is a cell of the release's own tables
// (reader/non-gaap-reconciliation-extractor.ts). Only the quarter the release
// reports is kept, as its earlier columns were reported by earlier releases.
// non-gaap-history.ts reads what this stores.

import type { IsoDate } from "../../financial-core/src/contracts.ts";
import type { ReleaseRevenue, StoredReconciliation } from "./non-gaap-history.ts";
import { isEphemeralRawBlobId, type ObjectStore } from "./object-store.ts";
import { extractNonGaapReconciliations, readTables, type Period } from "./reader/non-gaap-reconciliation-extractor.ts";
import { ACCESSION_PATTERN, type SecFilingFetcher } from "./sec-edgar.ts";
import type { QueryExecutor } from "./types.ts";

export type ReleaseReconciliations = {
  quarter_end: IsoDate | null;
  revenue: ReleaseRevenue | null;
  reconciliations: StoredReconciliation[];
};

export type ReconciliationCandidate = { documentId: string; rawBlobId: string; accession: string | null; filedAt: string | null; cik: number | null };

// Without secClient a release stored without its bytes is "no_bytes".
// Without objectStore a release with stored bytes fails when read, while
// ephemeral releases can still be read from EDGAR (#860).
export type ReconciliationDeps = { db: QueryExecutor; objectStore?: ObjectStore | null; secClient?: SecFilingFetcher };

// "read": stored, "undated": stored with no quarter, "no_bytes": the release's
// bytes were never kept and no EDGAR copy can be fetched (no SEC client, or no
// CIK), "noop": a concurrent read stored it first.
export type ReconciliationOutcome = "read" | "undated" | "no_bytes" | "noop";
export type ReconciliationDrainResult = Record<ReconciliationOutcome | "failed", number>;

// A release reports a quarter ended at most this long before it is filed, as
// sec-earnings-release-extraction.ts reads it.
const MAX_REPORT_LAG_DAYS = 92;
const DAY_MS = 86_400_000;
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/i;
const QUARTER = /\b(?:three|3)[\s-]+months?\b|\bquarter\b|\b(?:13|thirteen)[\s-]+weeks?\b/i;
const LONGER = /\byears?[\s-]+(?:ended|to[\s-]+date)\b|\b(?:full|fiscal)[\s-]+years?\b|\bannual\b|\bFY\s*'?\d{2,4}\b|\bytd\b|\b(?:six|nine|twelve|6|9|12)[\s-]+months?\b|\b(?:26|39|52|53)[\s-]+weeks?\b/i;
const DURATION = new RegExp(`${QUARTER.source}|${LONGER.source}`, "i");
const REVENUE = /^(?:total\s+)?(?:net\s+)?(?:revenues?|sales)$/i;

// The end of the three months a column header names, if it names one. A
// column's own heading is its lowest cell, so the lowest cell naming a
// duration decides, as "Three Months Ended" under a "Fourth Quarter and
// Fiscal Year Ended" banner. A cell naming a longer one is no quarter in any
// word order, so a banner over quarter and year columns alike dates neither.
export function quarterEndOf(header: Period | undefined): IsoDate | null {
  const own = header?.filter((cell) => DURATION.test(cell)).at(-1);
  if (own === undefined || LONGER.test(own)) return null;
  const match = DATE.exec(header!.join(" "));
  if (!match) return null;
  const [, month, day, year] = match;
  const date = new Date(Date.UTC(Number(year), MONTHS.indexOf(month!.toLowerCase()), Number(day)));
  if (date.getUTCDate() !== Number(day)) return null;
  return date.toISOString().slice(0, 10) as IsoDate;
}

// A release's EX-99 exhibits, as markup. Check <TYPE> before scanning <TEXT>
// so multi-MB binary attachments in unstripped EDGAR .txt submissions are skipped.
function exhibitsOf(submission: string): Array<{ type: string; html: string }> {
  const exhibits: Array<{ type: string; html: string }> = [];
  for (const [, document] of submission.matchAll(/<DOCUMENT>([\s\S]*?)<\/DOCUMENT>/g)) {
    const type = /<TYPE>([^\n<]+)/.exec(document!)?.[1]?.trim().toUpperCase() ?? "";
    if (!/^EX-99(?:\.\d+)?$/.test(type)) continue;
    const html = /<TEXT>([\s\S]*)<\/TEXT>/.exec(document!)?.[1] ?? "";
    if (html.trim() !== "") exhibits.push({ type, html });
  }
  return exhibits;
}

export function releaseReconciliations(submission: string, filedOn: IsoDate | null): ReleaseReconciliations {
  const exhibits = exhibitsOf(submission).map((exhibit) => ({ ...exhibit, tables: readTables(exhibit.html) }));
  const filed = filedOn === null ? Number.NaN : Date.parse(filedOn);
  // The latest quarter any table's header names, ended by the filing and not long before it.
  const quarter_end = exhibits
    .flatMap((exhibit) => exhibit.tables.flatMap((table) => table.periods.map(quarterEndOf)))
    .filter((end): end is IsoDate => end !== null && Date.parse(end) <= filed && filed - Date.parse(end) <= MAX_REPORT_LAG_DAYS * DAY_MS)
    .sort()
    .at(-1) ?? null;
  if (quarter_end === null) return { quarter_end, revenue: null, reconciliations: [] };

  let revenue: ReleaseRevenue | null = null;
  const reconciliations: StoredReconciliation[] = [];
  for (const exhibit of exhibits) {
    for (const table of exhibit.tables) {
      for (const row of table.rows) {
        if (revenue !== null || !REVENUE.test(row.label.replace(/:$/, ""))) continue;
        const value = row.values.find(([slot, figure]) => figure.unit !== "percent" && quarterEndOf(table.periods[slot]) === quarter_end);
        if (value) revenue = { exhibit: exhibit.type, label: row.label, value_num: value[1].value_num, scale: table.scale ?? null };
      }
    }
    // An item names its column by the header's text, joined as the extractor joins it.
    const quarterColumns = new Set(exhibit.tables.flatMap((table) => table.periods.filter((period) => quarterEndOf(period) === quarter_end).map((period) => period.join(" "))));
    const { items } = extractNonGaapReconciliations({ html: exhibit.html, source_id: "", as_of: "" });
    for (const item of items) {
      if (!quarterColumns.has(item.period_label ?? "")) continue;
      if (reconciliations.some((line) => line.measure_key === item.measure_key)) continue;
      reconciliations.push({
        exhibit: exhibit.type,
        measure_key: item.measure_key,
        gaap: item.gaap,
        non_gaap: item.non_gaap,
        adjustments: item.adjustments,
        unit: item.unit,
        scale: item.scale ?? null,
      });
    }
  }
  return { quarter_end, revenue, reconciliations };
}

// Stored releases (documents with an Item 2.02 claim) not yet read, by document id.
export async function findReconciliationCandidates(
  db: QueryExecutor,
  opts: { afterDocumentId?: string; limit?: number } = {},
): Promise<ReconciliationCandidate[]> {
  const { rows } = await db.query<{ document_id: string; raw_blob_id: string; accession: string | null; filed_at: Date | string | null; cik: string | null }>(
    `select distinct on (d.document_id)
            d.document_id::text as document_id, d.raw_blob_id, d.provider_doc_id as accession, c.effective_time as filed_at,
            case when s.provider = 'sec_edgar' and s.license_class <> 'ephemeral' then i.cik else null end as cik
       from claims c
       join documents d on d.document_id = c.document_id
       join sources s on s.source_id = d.source_id
       left join claim_arguments ca on ca.claim_id = c.claim_id and ca.subject_kind = 'issuer' and ca.role = 'subject'
       left join issuers i on i.issuer_id = current_issuer_id(ca.subject_id)
      where c.predicate = 'material_event.guidance_update'
        and d.deleted_at is null
        and d.document_id > $1::uuid
        and not exists (select 1 from non_gaap_reconciliations r where r.document_id = d.document_id)
      order by d.document_id, (i.cik is null), c.effective_time, c.claim_id
      limit $2`,
    [opts.afterDocumentId ?? ZERO_UUID, opts.limit ?? 100],
  );
  return rows.map((row) => {
    const cik = Number(row.cik);
    return {
      documentId: row.document_id,
      rawBlobId: row.raw_blob_id,
      accession: row.accession,
      filedAt: row.filed_at == null ? null : new Date(row.filed_at).toISOString(),
      cik: Number.isInteger(cik) && cik > 0 ? cik : null,
    };
  });
}

// Deletes stored reconciliations before a --reread drain. When EDGAR is not
// configured (includeEphemeral: false), keeps rows whose documents have no
// stored bytes so --reread never silently wipes EDGAR-fetched reconciliations.
export async function clearReconciliationsForReread(
  db: QueryExecutor,
  opts: { includeEphemeral: boolean },
): Promise<number> {
  const res = opts.includeEphemeral
    ? await db.query("delete from non_gaap_reconciliations")
    : await db.query(
        `delete from non_gaap_reconciliations r
          using documents d
          where d.document_id = r.document_id
            and d.raw_blob_id not like 'ephemeral:%'`,
      );
  return res.rowCount ?? 0;
}

// The release's submission: the stored bytes, else EDGAR's .txt, the same
// bytes the 8-K crawl and backfill fetch; null when neither can be had.
async function submissionBytes(deps: ReconciliationDeps, candidate: ReconciliationCandidate): Promise<Uint8Array | null> {
  if (!isEphemeralRawBlobId(candidate.rawBlobId)) {
    if (!deps.objectStore) throw new Error(`object store is required to read stored raw_blob_id "${candidate.rawBlobId}"`);
    const blob = await deps.objectStore.get(candidate.rawBlobId);
    if (!blob) throw new Error(`raw_blob_id "${candidate.rawBlobId}" not found in object store`);
    return blob.bytes;
  }
  // ponytail: such a release stays a candidate and is skipped again each run, by one query.
  if (!deps.secClient || candidate.cik === null || candidate.accession === null || !ACCESSION_PATTERN.test(candidate.accession)) return null;
  const fetched = await deps.secClient.fetchFiling({ cik: candidate.cik, accession_number: candidate.accession, document: `${candidate.accession}.txt` });
  return fetched.bytes;
}

// A store or EDGAR failure, or bytes the store lost, throws, so a drain
// retries the release next time. Idempotent: a release already read is a "noop".
export async function readReleaseReconciliations(
  deps: ReconciliationDeps,
  candidate: ReconciliationCandidate,
): Promise<ReconciliationOutcome> {
  const bytes = await submissionBytes(deps, candidate);
  if (bytes === null) return "no_bytes";
  const read = releaseReconciliations(new TextDecoder("utf-8").decode(bytes), (candidate.filedAt?.slice(0, 10) ?? null) as IsoDate | null);
  const stored = await deps.db.query(
    `insert into non_gaap_reconciliations (document_id, quarter_end, revenue, reconciliations)
     values ($1::uuid, $2::date, $3::jsonb, $4::jsonb)
     on conflict (document_id) do nothing`,
    [candidate.documentId, read.quarter_end, read.revenue === null ? null : JSON.stringify(read.revenue), JSON.stringify(read.reconciliations)],
  );
  if ((stored.rowCount ?? 0) === 0) return "noop";
  return read.quarter_end === null ? "undated" : "read";
}

// The backlog by a document id keyset, past failures, so one bad release never blocks the rest.
export async function runReconciliationDrain(
  deps: ReconciliationDeps,
  opts: { pageSize?: number; onRelease?: (candidate: ReconciliationCandidate, outcome: ReconciliationOutcome | { error: unknown }) => void } = {},
): Promise<ReconciliationDrainResult> {
  const result: ReconciliationDrainResult = { read: 0, undated: 0, no_bytes: 0, noop: 0, failed: 0 };
  let cursor = ZERO_UUID;
  for (;;) {
    const page = await findReconciliationCandidates(deps.db, { afterDocumentId: cursor, limit: opts.pageSize ?? 100 });
    if (page.length === 0) break;
    for (const candidate of page) {
      cursor = candidate.documentId;
      try {
        const outcome = await readReleaseReconciliations(deps, candidate);
        result[outcome] += 1;
        opts.onRelease?.(candidate, outcome);
      } catch (error) {
        result.failed += 1;
        opts.onRelease?.(candidate, { error });
      }
    }
  }
  return result;
}
