// Per-issuer 8-K backfill: the on-demand counterpart to the daily crawl. Lists an
// issuer's recent 8-K filings via the submissions API and persists each accession
// not already stored. Item codes come from the feed's `recent.items` (clean
// numeric codes) — no header parsing needed on this path — and the rows are
// written by the shared persist8kFiling, so crawl and backfill produce identical
// events/claims. Idempotent: accessions with a live documents row are skipped.
import { persist8kFiling, type Form8kFilingRef } from "./sec-8k-handler.ts";
import { classify8kItems } from "./sec-8k-item-taxonomy.ts";
import { resolveIssuerIdByCik } from "./sec-issuer-resolve.ts";
import { findLiveDocumentIdByAccession } from "./document-repo.ts";
import { withTransaction } from "./transaction.ts";
import { recentSubmissionRows, type SecFilingFetcher, type SecSubmissions } from "./sec-edgar.ts";
import type { ObjectStore } from "./object-store.ts";
import type { QueryExecutor } from "./types.ts";
import { FROZEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import type { Outcome } from "../../shared/src/outcome.ts";

const FORM8K_FORMS: ReadonlySet<string> = new Set(["8-K", "8-K/A"]);
const DAY_MS = 24 * 60 * 60 * 1000;

export type Form8kBackfillClient = SecFilingFetcher & {
  fetchSubmissions(cik: number): Promise<SecSubmissions>;
};

export type Form8kBackfillDeps = {
  db: QueryExecutor;
  // Null keeps each filing without its raw bytes (ingest.ts).
  objectStore: ObjectStore | null;
  secClient: Form8kBackfillClient;
};

export type BackfillIssuer8kInput = {
  cik: number;
  // Defaults match the reader's document-selection window (180 days).
  sinceDays?: number;
  maxFilings?: number;
  now?: () => Date;
};

export type BackfillIssuer8kResult = {
  ingested: number;
  skipped: number;
};

export async function backfillIssuer8k(
  deps: Form8kBackfillDeps,
  input: BackfillIssuer8kInput,
): Promise<BackfillIssuer8kResult> {
  const sinceDays = input.sinceDays ?? 180;
  const maxFilings = input.maxFilings ?? 50;
  const now = input.now ?? (() => new Date());
  // SEC filing dates parse as midnight UTC, so the window starts at midnight on
  // its oldest day: --since-days 1 at any hour still takes yesterday's filings.
  const cutoffMs = Math.floor(now().getTime() / DAY_MS) * DAY_MS - sinceDays * DAY_MS;

  // One issuer per call; resolve once up front (skip the whole issuer if untracked).
  const issuerId = await resolveIssuerIdByCik(deps.db, input.cik);
  if (issuerId === null) {
    console.warn(`[sec-8k-backfill] skip CIK ${input.cik}: not tracked`);
    return { ingested: 0, skipped: 0 };
  }

  const submissions = await deps.secClient.fetchSubmissions(input.cik);
  const inWindow = recentSubmissionRows(submissions.filings.recent)
    .filter((row) => FORM8K_FORMS.has(row.form))
    .filter((row) => row.filedAtMs >= cutoffMs);

  if (inWindow.length > maxFilings) {
    console.warn(
      `[sec-8k-backfill] CIK ${input.cik}: ${inWindow.length} 8-K filings in the last ${sinceDays}d ` +
        `exceed the cap of ${maxFilings}; processing the most recent ${maxFilings}.`,
    );
  }
  const candidates = inWindow.slice(0, maxFilings);

  let ingested = 0;
  let skipped = 0;
  for (const candidate of candidates) {
    if ((await findLiveDocumentIdByAccession(deps.db, candidate.accession)) !== null) {
      skipped += 1;
      continue;
    }
    const items = classify8kItems(
      candidate.items.split(",").map((code) => code.trim()).filter((code) => code !== ""),
    );
    // An 8-K with no item codes in the feed has nothing to record; skip without
    // fetching (no orphan document), mirroring the crawl handler's empty guard.
    if (items.length === 0) {
      skipped += 1;
      continue;
    }
    const fetched = await deps.secClient.fetchFiling({
      cik: input.cik,
      accession_number: candidate.accession,
      document: `${candidate.accession}.txt`,
    });
    const entry: Form8kFilingRef = {
      cik: input.cik,
      accession: candidate.accession,
      form: candidate.form,
      filedDate: candidate.filedDate,
    };
    const stored = await withTransaction(deps.db, (tx) =>
      persist8kFiling({ tx, objectStore: deps.objectStore }, { issuerId, fetched, entry, items }));
    // The issuer lost the CIK since it was resolved, so no later filing is its.
    if (!stored) break;
    ingested += 1;
  }
  return { ingested, skipped };
}

// A chat turn's company with no recent 8-K on file (#853): its 8-Ks from the
// last two years, the span of chat's daily bars, so the lookback can measure
// each release's move (#940). KO, NVDA and JPM filed 21 to 27 in the two
// years to 2026-12-16; the cap of 32 keeps the newest of any more. Stored
// when one is ingested; empty for a frozen golden issuer, one with no usable
// CIK, or one with no new 8-K in the window.
export async function hydrateIssuerRecent8k(
  deps: Form8kBackfillDeps,
  issuerId: string,
  now?: () => Date,
): Promise<Outcome<BackfillIssuer8kResult>> {
  if (FROZEN_ISSUER_IDS.has(issuerId)) return { status: "empty", reason: "frozen_issuer" };
  const { rows: [issuer] } = await deps.db.query<{ cik: string | null }>(`select cik from issuers where issuer_id = $1`, [issuerId]);
  const cik = Number(issuer?.cik);
  if (!Number.isInteger(cik) || cik <= 0) return { status: "empty", reason: "no_cik" };
  const result = await backfillIssuer8k(deps, { cik, sinceDays: 730, maxFilings: 32, now });
  return result.ingested > 0 ? { status: "stored", rows: [result] } : { status: "empty", reason: "no_new_8k" };
}
