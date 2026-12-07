// A balance-sheet line a 10-K's own XBRL proves absent (#807). Companyfacts
// cannot: a line tagged with a company concept is missing from it just as a
// line the filer dropped is, so net cash and total debt read a component an
// earlier filing reported as unknown, never zero (ADR 0006). The EDGAR
// renderer's index of the filing (MetaLinks.json) lists every element each
// statement presents. A balance sheet whose monetary lines are all us-gaap
// concepts, none of them the component's, has no line for it.

import { BALANCE_COMPONENTS, explainsAbsence } from "../../financial-core/src/definitions.ts";
import { US_GAAP_TO_METRIC_KEY, type SecCompanyFacts, type SecEdgarFetcher } from "./sec-edgar.ts";
import type { FundamentalsQueryExecutor } from "./sec-facts-repository.ts";
import type { UUID } from "./subject-ref.ts";

export type SecBalanceSheetFace = Readonly<{ role: string; concepts: ReadonlySet<string> }>;

const US_GAAP_NAMESPACE = /^http:\/\/fasb\.org\/us-gaap\/\d{4}$/u;

export function secMetaLinksUrl(cik: number, accessionNumber: string): string {
  return `https://www.sec.gov/Archives/edgar/data/${cik}/${accessionNumber.replaceAll("-", "")}/MetaLinks.json`;
}

/**
 * The us-gaap concepts a filing's balance sheet presents: its one statement
 * role that presents both Assets and LiabilitiesAndStockholdersEquity. Null
 * when there is not exactly one, or when it presents a monetary line from
 * another taxonomy, since a company concept may be any line.
 */
export function secBalanceSheetFace(metaLinks: unknown): SecBalanceSheetFace | null {
  const instances = isRecord(metaLinks) && isRecord(metaLinks.instance) ? Object.values(metaLinks.instance) : [];
  const [instance] = instances;
  if (instances.length !== 1 || !isRecord(instance) || !isRecord(instance.report) || !isRecord(instance.tag)) return null;
  const tags = Object.values(instance.tag).filter(isRecord);
  const presented = (role: string) => tags.filter((tag) => Array.isArray(tag.presentation) && tag.presentation.includes(role));
  const usGaap = (tag: Record<string, unknown>) => typeof tag.nsuri === "string" && US_GAAP_NAMESPACE.test(tag.nsuri) && typeof tag.localname === "string";
  const roles = Object.values(instance.report).filter(isRecord).flatMap((report) => {
    if (report.groupType !== "statement" || typeof report.role !== "string") return [];
    const roleLines = presented(report.role);
    const hasAssets = roleLines.some((tag) => usGaap(tag) && tag.localname === "Assets");
    const hasLiabilitiesAndEquity = roleLines.some((tag) => usGaap(tag) && tag.localname === "LiabilitiesAndStockholdersEquity");
    return hasAssets && hasLiabilitiesAndEquity ? [report.role] : [];
  });
  const [role] = roles;
  if (roles.length !== 1 || role === undefined) return null;
  const lines = presented(role);
  if (lines.some((tag) => tag.xbrltype === "monetaryItemType" && !usGaap(tag))) return null;
  return { role, concepts: new Set(lines.flatMap((tag) => (usGaap(tag) ? [tag.localname as string] : []))) };
}

const OPTIONAL_COMPONENTS = BALANCE_COMPONENTS.filter((component) => !component.required);

/**
 * Records the optional balance components a 10-K's balance sheet proves absent
 * on its balance date: each one the download reports before that date, that the
 * 10-K's balance statement lacks, and that no line on it explains. One request,
 * made only when there is such a component; a failed or unreadable one proves
 * nothing and records nothing.
 */
export async function recordSecBalanceAbsences(
  db: FundamentalsQueryExecutor,
  fetcher: SecEdgarFetcher,
  input: Readonly<{
    issuerId: UUID;
    cik: number;
    accessionNumber: string;
    sourceId: UUID;
    balanceDate: string;
    filed: string;
    lines: ReadonlySet<string>;
    facts: SecCompanyFacts;
    logger: Pick<Console, "warn">;
  }>,
): Promise<void> {
  const reportedBefore = (metricKey: string) => Object.entries(US_GAAP_TO_METRIC_KEY).some(([concept, key]) =>
    key === metricKey && (input.facts.facts["us-gaap"]?.[concept]?.units.USD ?? []).some((value) => value.start === undefined && value.end < input.balanceDate));
  const candidates = OPTIONAL_COMPONENTS.filter((component) =>
    !input.lines.has(component.metric_key)
    && !BALANCE_COMPONENTS.some((other) => input.lines.has(other.metric_key) && explainsAbsence(other, component))
    && reportedBefore(component.metric_key));
  if (candidates.length === 0) return;
  let fetched;
  try {
    fetched = await fetcher(secMetaLinksUrl(input.cik, input.accessionNumber));
  } catch (error) {
    input.logger.warn("sec_edgar balance sheet index fetch failed", { cik: input.cik, accession: input.accessionNumber, error: error instanceof Error ? error.message : String(error) });
    return;
  }
  const face = secBalanceSheetFace(fetched.json);
  if (face === null) return;
  const absent = candidates.filter((component) =>
    !Object.entries(US_GAAP_TO_METRIC_KEY).some(([concept, key]) => key === component.metric_key && face.concepts.has(concept)));
  if (absent.length === 0) return;
  try {
    await db.query(
      `insert into balance_line_absences
         (issuer_id, metric_id, period_end, source_id, statement_role, evidence_ref, evidence_hash, reported_at, observed_at)
       select $1::uuid, m.metric_id, $3::date, $4::uuid, $5, $6, $7, $8::timestamptz, $9::timestamptz
         from metrics m
        where m.metric_key = any($2::text[])
       on conflict do nothing`,
      [
        input.issuerId,
        absent.map((component) => component.metric_key),
        input.balanceDate,
        input.sourceId,
        face.role,
        fetched.url,
        fetched.body_sha256,
        // Midnight UTC, so the stored instant's date is the filing date wherever it is read.
        `${input.filed}T00:00:00.000Z`,
        fetched.completed_at,
      ],
    );
  } catch (error) {
    // An issuer merge running after storeFiling committed can remove issuerId;
    // the proof is optional and must not fail the already-stored filing.
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23503") {
      input.logger.warn("sec_edgar balance line absence write skipped after concurrent issuer change", { cik: input.cik, accession: input.accessionNumber });
      return;
    }
    throw error;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
