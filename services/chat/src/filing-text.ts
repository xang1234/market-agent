// The full text of a company's stored 10-K and 10-Q filings, for the analyst's
// search_filings and get_filing_disclosures tools: passages that answer a query,
// the notes that disclose each footnote topic, and how the latest 10-K's risk
// factors changed from the one before. Only filings already stored are read
// (their bytes from the evidence object store), never fetched from SEC. Every
// quote is a slice of its section's text, with the section offsets it sits at.

import { diffRiskFactors, extractFootnoteTopics, searchFilingPassages, type ParagraphDiff } from "../../evidence/src/filing-text-search.ts";
import { isEphemeralRawBlobId, type StoredBlob } from "../../evidence/src/object-store.ts";
import { ObjectTooLargeError } from "../../evidence/src/s3-object-store.ts";
import { tenKAnalystSections, tenQSections, type FilingSection } from "../../evidence/src/sec-10k-sections.ts";

type IsoDate = string;

export const FILING_FORMS = ["10-K", "10-Q"] as const;
export type FilingForm = (typeof FILING_FORMS)[number];

/** A 10-K or 10-Q stored by the cutoff and mentioning the company (dossier-loaders.ts loadStoredFilings). */
export type StoredFiling = Readonly<{
  document_id: string;
  source_id: string;
  form: FilingForm;
  filed_on: IsoDate;
  accession: string | null;
  url: string | null;
  raw_blob_id: string;
}>;

// The sections an analyst searches, by the item each form prints them under.
export const FILING_SECTIONS = {
  business: { "10-K": "1" },
  risk_factors: { "10-K": "1A", "10-Q": "part2_item1a" },
  mdna: { "10-K": "7", "10-Q": "part1_item2" },
  market_risk: { "10-K": "7A" },
  financial_statements: { "10-K": "8" },
  legal_proceedings: { "10-Q": "part2_item1" },
} as const satisfies Record<string, Partial<Record<FilingForm, string>>>;
export type FilingSectionName = keyof typeof FILING_SECTIONS;
export const FILING_SECTION_NAMES = Object.keys(FILING_SECTIONS) as FilingSectionName[];

type Section = Readonly<{ name: FilingSectionName; title: string; text: string; edges: ReadonlySet<number> }>;
export type FilingText =
  | Readonly<{ kind: "text"; filing: StoredFiling; sections: ReadonlyArray<Section> }>
  // failed: the read failed (the store threw, or the bytes are missing); else a known limit kept no text to read.
  | Readonly<{ kind: "unreadable"; filing: StoredFiling; reason: string; failed: boolean }>;

// The read the store needs: S3ObjectStore honours maxBytes before downloading; a store that ignores it is checked after.
type FilingStore = Readonly<{ get(rawBlobId: string, options?: { maxBytes?: number }): Promise<StoredBlob | null> }>;

// One filing's bytes are decoded and run through whole-document regex passes, so a larger one is not read
// (the ceiling sec-segment-revenue.ts puts on an XBRL instance).
const MAX_FILING_BYTES = 25_000_000;
const TOO_LARGE = `its stored text is over the ${MAX_FILING_BYTES.toLocaleString("en-US")}-byte ceiling for one filing read, so it was not read`;

const NO_STORE = "chat has no object store configured (S3_BUCKET and S3_REGION are unset), so no stored filing text can be read";

/** A stored filing's sections, or why its text cannot be read: a failed read keeps its cause. */
export async function readFilingText(store: FilingStore | null, filing: StoredFiling): Promise<FilingText> {
  const unreadable = (reason: string, failed = false): FilingText => ({ kind: "unreadable", filing, reason, failed });
  if (store === null) return unreadable(NO_STORE);
  if (isEphemeralRawBlobId(filing.raw_blob_id)) return unreadable("its license kept no copy of its text");
  let bytes: Uint8Array | null;
  try {
    bytes = (await store.get(filing.raw_blob_id, { maxBytes: MAX_FILING_BYTES }))?.bytes ?? null;
  } catch (error) {
    if (error instanceof ObjectTooLargeError) return unreadable(TOO_LARGE);
    // The object store is a network boundary: its failure is this filing's, told with its cause, never "not on file".
    return unreadable(`the object store read failed (${error instanceof Error ? error.message : String(error)}), so nothing is known of its text`, true);
  }
  if (bytes === null) return unreadable("its stored bytes are missing from the object store", true);
  if (bytes.byteLength > MAX_FILING_BYTES) return unreadable(TOO_LARGE);
  const html = new TextDecoder("utf-8").decode(bytes);
  const found: Record<string, FilingSection<string> | { error: string }> = filing.form === "10-K" ? tenKAnalystSections(html) : tenQSections(html);
  const sections = FILING_SECTION_NAMES.flatMap((name): Section[] => {
    const item = (FILING_SECTIONS[name] as Partial<Record<FilingForm, string>>)[filing.form];
    const section = item === undefined ? undefined : found[item];
    return section === undefined || "error" in section ? [] : [{ name, title: section.title, text: section.text, edges: section.edges }];
  });
  return { kind: "text", filing, sections };
}

const filingFields = (filing: StoredFiling) => ({
  document_id: filing.document_id, source_id: filing.source_id, form: filing.form, filed_on: filing.filed_on, accession: filing.accession, url: filing.url,
});

export type Passage = ReturnType<typeof filingFields> & Readonly<{
  section: FilingSectionName;
  section_title: string;
  start_offset: number;
  end_offset: number;
  quote: string;
  matched_terms: ReadonlyArray<string>;
}>;

export const PASSAGES_SHOWN = 6;

/** The passages best answering `query` across the filings' sections (or the one asked for), best first, newest filing first on a tie. */
export function searchFilingTexts(texts: ReadonlyArray<FilingText>, query: string, section?: FilingSectionName): { passages: Passage[]; notes: string[] } {
  const notes: string[] = [];
  const scored: Array<Passage & { score: number }> = [];
  for (const text of texts) {
    const name = `the ${text.filing.form} filed ${text.filing.filed_on}`;
    if (text.kind === "unreadable") {
      notes.push(`${name} was not read: ${text.reason}.`);
      continue;
    }
    const searched = section === undefined ? text.sections : text.sections.filter((each) => each.name === section);
    if (searched.length === 0) {
      notes.push(section === undefined ? `${name}: none of its sections was found in its text.` : `${name}: its ${section.replaceAll("_", " ")} section was not found${(FILING_SECTIONS[section] as Partial<Record<FilingForm, string>>)[text.filing.form] === undefined ? `, as a ${text.filing.form} has none` : " in its text"}.`);
      continue;
    }
    for (const each of searched) {
      for (const hit of searchFilingPassages({ text: each.text, query, section: each.name, maxResults: PASSAGES_SHOWN })) {
        scored.push({ ...filingFields(text.filing), section: each.name, section_title: each.title, start_offset: hit.startOffset, end_offset: hit.endOffset, quote: hit.quote, matched_terms: hit.matchedTerms, score: hit.score });
      }
    }
  }
  scored.sort((a, b) => b.score - a.score || b.filed_on.localeCompare(a.filed_on) || a.document_id.localeCompare(b.document_id) || a.section.localeCompare(b.section) || a.start_offset - b.start_offset);
  return { passages: scored.slice(0, PASSAGES_SHOWN).map(({ score: _, ...passage }) => passage), notes };
}

const RISK_ITEMS_SHOWN = 6;

export type FilingDisclosures = Readonly<{
  footnotes: Readonly<{ filing: ReturnType<typeof filingFields>; topics: ReadonlyArray<Readonly<{ topic: string; note_heading: string | null; start_offset: number; end_offset: number; quote: string }>> }> | Readonly<{ unavailable: string }>;
  risk_factors: Readonly<{
    prior: ReturnType<typeof filingFields>;
    current: ReturnType<typeof filingFields>;
    counts: Readonly<{ added: number; removed: number; materially_changed: number; unchanged: number }>;
    added: ReadonlyArray<ParagraphDiff>;
    removed: ReadonlyArray<ParagraphDiff>;
    materially_changed: ReadonlyArray<Readonly<{ prior_text: string; current_text: string; similarity: number; added_terms: ReadonlyArray<string>; removed_terms: ReadonlyArray<string> }>>;
    shown: string;
  }> | Readonly<{ unavailable: string }>;
}>;

/** The latest 10-K's footnote topics (Item 8) and its risk factors (Item 1A) against the 10-K before it; `tenKs` newest first. */
export function filingDisclosures(tenKs: ReadonlyArray<FilingText>): FilingDisclosures {
  const [latest, prior] = tenKs;
  const sectionOf = (text: FilingText | undefined, name: FilingSectionName) => (text?.kind === "text" ? text.sections.find((each) => each.name === name) : undefined);
  const why = (text: FilingText, name: string) => (text.kind === "unreadable" ? `the 10-K filed ${text.filing.filed_on} was not read: ${text.reason}` : `the 10-K filed ${text.filing.filed_on} has no ${name} section found in its text`);
  if (latest === undefined) return { footnotes: { unavailable: "no 10-K is stored for the company" }, risk_factors: { unavailable: "no 10-K is stored for the company" } };

  const item8 = sectionOf(latest, "financial_statements");
  const footnotes = item8 === undefined
    ? { unavailable: why(latest, "Item 8") }
    : {
      filing: filingFields(latest.filing),
      topics: extractFootnoteTopics(item8.text, { blockStarts: item8.edges }).map((match) => ({
        topic: match.topic, note_heading: match.noteHeading, start_offset: match.startOffset, end_offset: match.endOffset, quote: match.quote,
      })),
    };

  const currentRisks = sectionOf(latest, "risk_factors");
  const priorRisks = sectionOf(prior, "risk_factors");
  const risk_factors = prior === undefined
    ? { unavailable: `only one 10-K is stored (filed ${latest.filing.filed_on}), so there is no earlier risk factors section to compare` }
    : currentRisks === undefined ? { unavailable: why(latest, "Item 1A") }
    : priorRisks === undefined ? { unavailable: why(prior, "Item 1A") }
    : (() => {
      const diff = diffRiskFactors({ text: priorRisks.text, edges: priorRisks.edges }, { text: currentRisks.text, edges: currentRisks.edges });
      return {
        prior: filingFields(prior.filing),
        current: filingFields(latest.filing),
        counts: { added: diff.added.length, removed: diff.removed.length, materially_changed: diff.materiallyChanged.length, unchanged: diff.unchangedCount },
        added: diff.added.slice(0, RISK_ITEMS_SHOWN),
        removed: diff.removed.slice(0, RISK_ITEMS_SHOWN),
        materially_changed: diff.materiallyChanged.slice(0, RISK_ITEMS_SHOWN).map((change) => ({
          prior_text: change.prior.text, current_text: change.current.text, similarity: change.similarity, added_terms: change.addedTerms, removed_terms: change.removedTerms,
        })),
        shown: `at most ${RISK_ITEMS_SHOWN} of each kind; added and materially changed paragraphs in the order the current 10-K prints them, removed ones in the order the prior 10-K printed them`,
      };
    })();
  return { footnotes, risk_factors };
}
