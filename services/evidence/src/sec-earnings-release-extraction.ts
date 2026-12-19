// Management's own explanations and guidance from earnings releases (#205: the
// analyst could only say "the data does not show why"). An 8-K Item 2.02
// ("Results of Operations") files the earnings release and CFO commentary as
// EX-99 exhibits. A model picks the sentences in which management explains a
// result ("...a $4.5 billion charge associated with H20 excess inventory") or
// gives guidance, and each one is kept only if it is a verbatim quote of the
// exhibit text: the stored claim is the document's own words, never the model's.
//
// A batch step like 8-K enrichment (sec-8k-enrichment.ts), never the atomic
// crawl: candidates are Item 2.02 claims (material_event.guidance_update) not
// yet read, and figures_read_at marks them read. (High-severity enrichment
// reads other predicates, so the two never share a claim.) A release whose
// model reply could not be read is tried again at growing gaps, after those
// never tried (findReleaseCandidates).
//
// Each verified quote becomes a claim:
// - predicate management.explanation.<metric> or guidance.<metric>, metric from
//   a closed list;
// - text the exhibit's own sentence, modality "quoted", attributed to the
//   issuer, dated by the filing;
// - the fiscal period an explanation explains (#542), when the release's own
//   dates give it;
// - a claim_evidence row locating it (exhibit, character span, quote hash).
// Chat reads these as management attributions: the only causes an answer may
// state (llm-runtime.ts). A rebind binds explanations stored with no period
// (rebindRelease).
//
// The figures of a guide for the next quarter, and of the quarter's reported
// actuals, are stored as release figures (release-figures.ts, #733), never as
// claims, since no answer may take an actual for a certified figure.

import { createHash } from "node:crypto";

import type { IsoDate } from "../../financial-core/src/contracts.ts";
import type { LlmChatMessage, LlmChatRequest, LlmRouterResult } from "../../llm/src/router.ts";
import { runLoggedToolCall, writeToolCallLog } from "../../observability/src/tool-call.ts";
import type { JsonObject } from "../../observability/src/types.ts";
import { createClaimArgument } from "./claim-argument-repo.ts";
import { createClaimEvidence } from "./claim-evidence-repo.ts";
import { createClaim, type ClaimPeriod } from "./claim-repo.ts";
import type { SecFilingFetcher } from "./sec-edgar.ts";
import { withTransaction } from "./transaction.ts";
import { canonicalText, endMarkBefore, SENTENCE_START, storedText } from "./canonical-text.ts";
import { readFigure, RELEASE_METRICS, storeReleaseFigures, type RawFigure, type ReleaseMetric } from "./release-figures.ts";
import type { QueryExecutor } from "./types.ts";
import { isIsoDate } from "./validators.ts";

export const RELEASE_STATEMENT_KINDS = ["explanation", "guidance", "result"] as const;
export type ReleaseStatementKind = (typeof RELEASE_STATEMENT_KINDS)[number];

// The period a statement is about, in the release's terms, and the claim period
// it binds to at the reported quarter's end. Only a fourth-quarter release has
// a "year" sentence; anything else (year to date, a prior period) binds none.
const PERIOD_KIND_OF = { quarter: "fiscal_q", year: "fiscal_y", other: null } as const;
export type ReleaseStatementAbout = keyof typeof PERIOD_KIND_OF;
const RELEASE_STATEMENT_ABOUTS = Object.keys(PERIOD_KIND_OF) as ReadonlyArray<ReleaseStatementAbout>;


// The claim's confidence: the words are verified, their reading as an
// explanation or guidance is the model's (as for enriched 8-K narratives).
const RELEASE_CONFIDENCE = 0.8;
// Explanations and guidance, and the quarter's actuals beside them.
const MAX_STATEMENTS = 16;
export const MIN_QUOTE_CHARS = 20;
export const MAX_QUOTE_CHARS = 600;
// The release and the CFO commentary together run to ~40k characters.
const MAX_PROMPT_CHARS = 60_000;
// A release reports a quarter ended at most this long before it is filed. A
// later end is not yet reported, and an earlier one is a year-ago comparison.
const MAX_REPORT_LAG_DAYS = 92;
const ZERO_UUID = "00000000-0000-0000-0000-000000000000";
// A stored claim c the extractor treats as live: citable, and not superseded.
const CURRENT_CLAIM_SQL = "c.status in ('extracted', 'corroborated') and c.superseded_at is null";

export type ExtractReleaseLlm = { complete(request: LlmChatRequest): Promise<LlmRouterResult> };

export type ExtractReleaseDeps = {
  db: QueryExecutor;
  llm: ExtractReleaseLlm;
  secClient: SecFilingFetcher;
};

export type ReleaseCandidate = {
  claimId: string;
  accession: string;
  issuerCik: number;
  issuerId: string;
  documentId: string;
  sourceId: string;
  effectiveTime: string | null;
};

// An exhibit's text, and where its HTML blocks (paragraphs, list items, table
// cells, headings) start and end in it: a heading has no full stop, so a block
// edge is a sentence edge too.
export type ReleaseExhibit = { type: string; text: string; edges: ReadonlySet<number> };
// A guide for the next quarter has target next_quarter; a guide or an actual
// may give its figures as the sentence states them.
export type ReleaseStatement = {
  kind: ReleaseStatementKind;
  metric: ReleaseMetric;
  about: ReleaseStatementAbout;
  quote: string;
  target?: "next_quarter";
  figures?: RawFigure[];
};
export type VerifiedStatement = ReleaseStatement & { exhibit: string; start: number; end: number };
// One prompt's reply: the end of the quarter the release reports, as its text
// dates it, and the statements picked from it.
export type ReleaseReply = { quarterEnd: IsoDate | null; statements: ReleaseStatement[] };

// "extracted": at least one verified statement stored. "noop": a concurrent
// run already processed the claim.
export type ExtractReleaseOutcome = "extracted" | "empty" | "unparseable" | "no_exhibits" | "noop";
// Why a prompt's text counts as unread: its reply was cut off at the token limit,
// was not the expected shape, or quoted no whole sentence of text that has some
// to store (readsUnstorable).
export type UnreadCause = "truncated" | "malformed" | "misquoted";
// dropped counts the model's quotes that were not stored: not in the filing,
// or not a whole sentence of it (verifyStatement).
export type ExtractReleaseResult =
  | { outcome: "unparseable"; cause: UnreadCause }
  | { outcome: Exclude<ExtractReleaseOutcome, "unparseable">; dropped: number };

// The days a release whose read failed waits for its next try: 1, 2, 4, 8, 16,
// then 32 each time, so none is given up for good. Days, not hours, so a daily
// run that starts a little earlier than the last one still finds it due.
const RETRY_DUE_SQL = `(c.figures_tried_at at time zone 'UTC')::date + (1 << least(c.figures_tries - 1, 5)) <= ($1::timestamptz at time zone 'UTC')::date`;

// Item 2.02 claims whose release is not yet read for figures and is due at
// `now`, with what is needed to fetch the filing. One read before figures
// existed is read again. Those never tried come first, the newest filing first,
// so a release filed today never waits behind a backlog or a failed one. Then
// those whose reads failed, the longest since its last try first.
export async function findReleaseCandidates(
  db: QueryExecutor,
  opts: { now: Date; limit?: number },
): Promise<ReleaseCandidate[]> {
  const { rows } = await db.query<{
    claim_id: string;
    accession: string;
    cik: string;
    issuer_id: string;
    document_id: string;
    source_id: string;
    effective_time: Date | string | null;
  }>(
    `select claim_id, accession, cik, issuer_id, document_id, source_id, effective_time
       from (select distinct on (c.claim_id)
                    c.claim_id::text as claim_id,
                    d.provider_doc_id as accession,
                    i.cik,
                    ca.subject_id::text as issuer_id,
                    c.document_id::text as document_id,
                    c.reported_by_source_id::text as source_id,
                    c.effective_time,
                    c.figures_tried_at
               from claims c
               join claim_arguments ca on ca.claim_id = c.claim_id and ca.subject_kind = 'issuer'
               join documents d on d.document_id = c.document_id
               join issuers i on i.issuer_id = ca.subject_id
              where c.predicate = 'material_event.guidance_update'
                and c.figures_read_at is null
                and i.cik ~ '^0*[1-9][0-9]*$'
                and (c.figures_tried_at is null or ${RETRY_DUE_SQL})
              order by c.claim_id, ca.subject_id) due
      order by figures_tried_at nulls first, effective_time desc nulls last, accession desc, claim_id
      limit $2`,
    [opts.now, opts.limit ?? null],
  );
  return rows.map((row) => ({
    claimId: row.claim_id,
    accession: row.accession,
    issuerCik: Number(row.cik),
    issuerId: row.issuer_id,
    documentId: row.document_id,
    sourceId: row.source_id,
    effectiveTime: row.effective_time == null ? null : new Date(row.effective_time).toISOString(),
  }));
}

// The EX-99 exhibits of a full EDGAR submission (.txt), each as plain text.
export function releaseExhibits(submission: string): ReleaseExhibit[] {
  const exhibits: ReleaseExhibit[] = [];
  for (const [, document] of submission.matchAll(/<DOCUMENT>([\s\S]*?)<\/DOCUMENT>/g)) {
    const type = /<TYPE>([^\n<]+)/.exec(document!)?.[1]?.trim() ?? "";
    if (!/^EX-99(?:\.\d+)?$/i.test(type)) continue;
    const { text, edges } = blockText(/<TEXT>([\s\S]*)<\/TEXT>/.exec(document!)?.[1] ?? "");
    if (text !== "") exhibits.push({ type: type.toUpperCase(), text, edges });
  }
  return exhibits;
}

// HTML (or plain text) as canonical text, its blocks joined by a space, with
// where each block starts and ends in it.
export function blockText(body: string): Omit<ReleaseExhibit, "type"> {
  const blocks = (MARKUP.test(body) ? body.split(BLOCK_BREAK) : plainTextBlocks(body))
    .map(canonicalText)
    .filter((block) => block !== "");
  const edges = new Set<number>();
  let at = 0;
  for (const block of blocks) {
    edges.add(at);
    at += block.length;
    edges.add(at);
    at += BLOCK_JOIN.length;
  }
  return { text: blocks.join(BLOCK_JOIN), edges };
}

const BLOCK_JOIN = " ";
// A closing block tag, or a line break (with any attributes).
const BLOCK_BREAK = /<(?:\/(?:div|p|li|tr|td|th|h[1-6]|table|ul|ol)\s*|br\b[^>]*)>/i;
const MARKUP = /<\/?(?:html|body|div|p|br|table|font|span)\b/i;

// A plain-text exhibit's blocks: its paragraphs (between blank lines), with a
// heading line ("OUTLOOK": letters, none lower-case) a block of its own. A
// sentence wrapped across lines stays one block. ponytail: a mixed-case
// heading line ("Outlook") is read as the start of its paragraph.
function plainTextBlocks(body: string): string[] {
  return body.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/).flatMap((paragraph) => {
    const blocks: string[] = [];
    let lines: string[] = [];
    for (const line of paragraph.split("\n")) {
      if (!/[A-Z]/.test(line) || /[a-z]/.test(line)) {
        lines.push(line);
        continue;
      }
      blocks.push(lines.join("\n"), line);
      lines = [];
    }
    return [...blocks, lines.join("\n")];
  });
}

// The model's reply, or null when it is not the expected shape. A malformed
// statement makes the whole reply unparseable, so the filing is read again
// rather than marked done without it. A quarter_end that is no date, or an
// about that is none of the three, only binds nothing: a date-format slip
// would otherwise cost the release its statements on every drain. So does a
// figure of the wrong shape, which is no figure (release-figures.ts reads the
// rest).
export function parseReleaseReply(text: string): ReleaseReply | null {
  const { quarter_end: quarterEnd, statements: items } = replyObject(text) ?? {};
  if (!Array.isArray(items)) return null;
  const statements: ReleaseStatement[] = [];
  for (const item of items.slice(0, MAX_STATEMENTS)) {
    const { kind, metric, about, quote, target, figures } = (item ?? {}) as Record<string, unknown>;
    if (
      typeof quote !== "string" ||
      !(RELEASE_STATEMENT_KINDS as ReadonlyArray<unknown>).includes(kind) ||
      !(RELEASE_METRICS as ReadonlyArray<unknown>).includes(metric)
    ) {
      return null;
    }
    const given = Array.isArray(figures) ? figures.filter(isObject) : [];
    statements.push({
      kind: kind as ReleaseStatementKind,
      metric: metric as ReleaseMetric,
      about: statementAbout(about),
      quote,
      ...(target === "next_quarter" ? { target } : {}),
      ...(given.length > 0 ? { figures: given } : {}),
    });
  }
  return { quarterEnd: isIsoDate(quarterEnd) ? quarterEnd : null, statements };
}

// A rebind reply: the quarter's end, and what each of `count` listed
// statements is about, by its number. Stricter than parseReleaseReply: a
// rebind marks every sentence it reads, so a reply whose about is no object
// (a list, a misspelled key) or whose quarter_end is neither a date nor null
// is null, and the release is read again. A number it does not give is other.
export function parseRebindReply(text: string, count: number): { quarterEnd: IsoDate | null; abouts: ReleaseStatementAbout[] } | null {
  const reply = replyObject(text);
  if (reply === null || !isObject(reply.about)) return null;
  const { quarter_end: quarterEnd, about } = reply;
  if (quarterEnd !== undefined && quarterEnd !== null && !isIsoDate(quarterEnd)) return null;
  return {
    quarterEnd: quarterEnd ?? null,
    abouts: Array.from({ length: count }, (_, n) => statementAbout(about[String(n + 1)])),
  };
}

// The JSON object in a model's reply, which may fence it; null if none.
function replyObject(text: string): Record<string, unknown> | null {
  try {
    const reply: unknown = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return isObject(reply) ? reply : null;
  } catch {
    return null;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function statementAbout(about: unknown): ReleaseStatementAbout {
  return (RELEASE_STATEMENT_ABOUTS as ReadonlyArray<unknown>).includes(about) ? about as ReleaseStatementAbout : "other";
}

// Note one reading of what a sentence is about: readings that disagree leave
// it about none.
function noteAbout(abouts: Map<string, ReleaseStatementAbout | null>, sentence: string, about: ReleaseStatementAbout): void {
  const prior = abouts.get(sentence);
  abouts.set(sentence, prior === undefined || prior === about ? about : null);
}

// The end of the quarter a release reports: the one every prompt that names an
// end agrees on, before the filing date and at most MAX_REPORT_LAG_DAYS before
// it. Otherwise null, and no claim from the release is bound. A check on the
// model's reading, never a lookup: it can only unbind.
export function reportedQuarterEnd(ends: ReadonlyArray<IsoDate | null>, filedOn: IsoDate | null): IsoDate | null {
  const [end, ...others] = new Set(ends.filter((named) => named !== null));
  if (end === undefined || others.length > 0 || filedOn === null) return null;
  const lagDays = (Date.parse(filedOn) - Date.parse(end)) / 86_400_000;
  return lagDays > 0 && lagDays <= MAX_REPORT_LAG_DAYS ? end : null;
}

// The period an explanation explains: its quarter or, in a fourth-quarter
// release, its year, both ending at the reported quarter's end. Guidance, and
// anything about another period, explains none.
export function explainedPeriod(quarterEnd: IsoDate | null, statement: Pick<ReleaseStatement, "kind" | "about">): ClaimPeriod | null {
  const kind = PERIOD_KIND_OF[statement.about];
  return quarterEnd === null || kind === null || statement.kind !== "explanation" ? null : { kind, end: quarterEnd };
}

// A statement whose quote is in an exhibit, verbatim (in canonical form) and
// as whole sentences, with where it is; null for a quote the exhibits do not
// hold, a clause cut from a sentence ("decline due to weaker demand" out of
// "Revenue did not decline due to weaker demand"), or one too short or long.
// The stored text is the exhibit's, not the model's.
export function verifyStatement<S extends { quote: string }>(
  statement: S,
  exhibits: ReadonlyArray<ReleaseExhibit>,
): (S & { exhibit: string; start: number; end: number }) | null {
  const quote = canonicalText(statement.quote);
  if (quote.length < MIN_QUOTE_CHARS || quote.length > MAX_QUOTE_CHARS) return null;
  for (const exhibit of exhibits) {
    for (let start = exhibit.text.indexOf(quote); start >= 0; start = exhibit.text.indexOf(quote, start + 1)) {
      const end = start + quote.length;
      if (startsSentence(exhibit, start) && endsSentence(exhibit, end)) {
        return { ...statement, quote: exhibit.text.slice(start, end), exhibit: exhibit.type, start, end };
      }
    }
  }
  return null;
}

// Whether a prompt none of whose quotes can be stored was read all the same: it
// holds one word for word, in text with nothing to store there. A slide deck
// files a slide's text as one run of bullets, so the sentence around a quote of
// it is longer than a stored one may be (#948). A clause of an ordinary
// sentence shows no such thing: the sentence could have been stored, and
// another read may quote it whole.
function readsUnstorable(statements: ReadonlyArray<{ quote: string }>, prompt: string, exhibits: ReadonlyArray<ReleaseExhibit>): boolean {
  return statements.some((statement) => {
    const quote = canonicalText(statement.quote);
    if (quote.length < MIN_QUOTE_CHARS || !prompt.includes(quote)) return false;
    return !exhibits.some((exhibit) => {
      for (let at = exhibit.text.indexOf(quote); at >= 0; at = exhibit.text.indexOf(quote, at + 1)) {
        if (inStorableSentence(exhibit, at)) return true;
      }
      return false;
    });
  });
}

// Whether the sentence that holds the character at `at` is short enough to store.
function inStorableSentence(exhibit: ReleaseExhibit, at: number): boolean {
  let start = at;
  while (start > 0 && at - start <= MAX_QUOTE_CHARS && !startsSentence(exhibit, start)) start -= 1;
  let end = at + 1;
  while (end < exhibit.text.length && end - start <= MAX_QUOTE_CHARS && !endsSentence(exhibit, end)) end += 1;
  return end - start <= MAX_QUOTE_CHARS;
}

// A block ending in a colon, semicolon, comma or dash, or in a word that joins
// it to more ("but", "and", "of"), runs on into the next ("This is not company
// guidance -", "due to stronger demand,", "This is not company guidance but"):
// no sentence ends at it, or starts after it.
const CONTINUES = /(?:[:;,-]|\b(?:and|but|or|nor|yet|so|while|whereas|although|though|because|as|than|that|which|with|without|of|to|for|from|in|on|at|by|the|a|an))\s*$/i;

// Whether a block edge (the block before ending at `before`, the next starting
// at `after`) is between sentences: not after a block that runs on, nor before
// one that starts as no sentence does ("... guidance but" / "revenue is ...").
function blockBreak(text: string, before: number, after: number): boolean {
  return !CONTINUES.test(text.slice(Math.max(0, before - 16), before)) &&
    (after >= text.length || SENTENCE_START.test(text.slice(after)));
}

// A sentence starts where a block starts, or after a sentence's end (a full
// stop, question or exclamation mark, or a bullet) with what a sentence starts
// with. Not after a colon or semicolon: what follows one is part of a sentence
// ("This is not company guidance: Revenue is expected to...").
function startsSentence(exhibit: ReleaseExhibit, start: number): boolean {
  if (exhibit.edges.has(start)) return start === 0 || blockBreak(exhibit.text, start, start);
  return /\s/.test(exhibit.text[start - 1] ?? "") &&
    endMarkBefore(exhibit.text, start - 1, /[.!?•]["')]?$/) &&
    SENTENCE_START.test(exhibit.text.slice(start));
}

// A sentence ends where a block ends, or with its own end mark (and a closing
// quote or bracket), at the end of the text or before the next sentence.
function endsSentence(exhibit: ReleaseExhibit, end: number): boolean {
  if (exhibit.edges.has(end)) return blockBreak(exhibit.text, end, end + 1);
  if (!endMarkBefore(exhibit.text, end, /[.!?]["')]?$/)) return false;
  return end === exhibit.text.length || (exhibit.text[end] === " " && SENTENCE_START.test(exhibit.text.slice(end + 1)));
}

// The exhibits as prompts of at most MAX_PROMPT_CHARS each, so a long release
// is read whole across several calls rather than losing its tail. An exhibit
// longer than one is split between blocks, or sentences (ponytail: a single
// sentence longer than a prompt is cut where the prompt ends).
export function releasePrompts(exhibits: ReadonlyArray<ReleaseExhibit>): string[] {
  const pieces = exhibits.flatMap((exhibit) => {
    const label = `[${exhibit.type}]\n`;
    const budget = MAX_PROMPT_CHARS - label.length;
    const edges = [...exhibit.edges].sort((a, b) => a - b);
    const parts: string[] = [];
    for (let from = 0; from < exhibit.text.length;) {
      let to = Math.min(exhibit.text.length, from + budget);
      if (to < exhibit.text.length) {
        // Between blocks; else, in one block longer than a prompt, after the
        // last sentence that ends within it.
        const edge = edges.findLast((at) => at > from && at <= to && endsSentence(exhibit, at));
        if (edge !== undefined) to = edge;
        else for (let at = to; at > from; at--) if (endsSentence(exhibit, at)) { to = at; break; }
      }
      parts.push(label + exhibit.text.slice(from, to).trim());
      from = to;
    }
    return parts;
  });
  const prompts: string[] = [];
  for (const piece of pieces) {
    const last = prompts.length - 1;
    if (last >= 0 && prompts[last]!.length + 2 + piece.length <= MAX_PROMPT_CHARS) prompts[last] += `\n\n${piece}`;
    else prompts.push(piece);
  }
  return prompts;
}

// How a reply names the release's quarter and what a statement is about, in
// the extraction prompt and the rebind prompt alike.
const QUARTER_END_RULE = [
  "quarter_end is the last day of the quarter whose results the release reports, as the release's own dated headings or tables give it",
  '("three months ended June 28, 2025" gives 2025-06-28). It is null when the text gives no such date.',
];
const ABOUT_RULE = [
  'about is the period a statement is about: "quarter" for that quarter\'s result; "year" for the fiscal year that quarter ends,',
  'which only a fourth-quarter release reports; "other" for anything else, such as year to date or a prior period. Guidance is always "other".',
  'If a statement does not make clear whether it is about the quarter or the year, use "other".',
];

function buildMessages(text: string): LlmChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You read a company's earnings release and CFO commentary from an SEC 8-K, and pick the sentences in which",
        "management (1) explains why a reported result changed, (2) gives guidance for a coming period, or (3) states the quarter's reported result.",
        'Reply with minified JSON only: {"quarter_end":"<YYYY-MM-DD>"|null,"statements":[{"kind":"explanation"|"guidance"|"result","metric":"<metric>","about":"quarter"|"year"|"other","quote":"<sentence>","target":"next_quarter"|"other","figures":[<figure>]}]}',
        ...QUARTER_END_RULE,
        `metric is one of: ${RELEASE_METRICS.join(", ")} (other when the subject is none of these).`,
        ...ABOUT_RULE,
        "quote is copied EXACTLY from the text, character for character: one or two whole sentences, no paraphrase,",
        "no ellipsis, nothing added. A quote that is not in the text is discarded.",
        "An explanation names a cause (a charge, a product, a mix shift, pricing, a ramp), not just the figure.",
        'A result states the reported quarter\'s figure for a metric ("Revenue for the quarter was $44.1 billion"); its about is "quarter".',
        'target, for guidance: "next_quarter" when it guides the quarter after the one reported, else "other" (a full year, a later period).',
        'figures, for guidance and results: each figure the sentence states, as {"metric":"<metric>","basis":"gaap"|"non_gaap","value":"<phrase>","plus_minus":"<phrase>"}',
        'or {"metric":"<metric>","basis":"gaap"|"non_gaap","low":"<phrase>","high":"<phrase>"}, plus_minus left out when the sentence gives none.',
        "A sentence stating several metrics gives one figure for each, with that figure's own metric.",
        "Give a result for each metric the release states for the quarter in a sentence, revenue first.",
        'Each phrase is copied EXACTLY from the sentence, the whole amount with its minus sign or parentheses and its scale word',
        '("$45.0 billion", "2%", "50 basis points", "approximately 54%", "($0.05)"), never computed or rounded.',
        'basis is "non_gaap" for a non-GAAP or adjusted figure, else "gaap". A sentence stating a GAAP and a non-GAAP figure',
        '("71.8% and 72.0%, respectively") gives one figure for each. A figure in no unit of its metric, such as a growth rate, is left out.',
        "Skip boilerplate: forward-looking-statement disclaimers, non-GAAP definitions, table rows.",
        `At most ${MAX_STATEMENTS} statements, the most informative first. If there are none, reply with "statements":[] and quarter_end as above.`,
      ].join("\n"),
    },
    { role: "user", content: text },
  ];
}

function buildRebindMessages(text: string, statements: ReadonlyArray<string>): LlmChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You read a company's earnings release and CFO commentary from an SEC 8-K, and a numbered list of statements quoted from it",
        "in which management explains why a reported result changed.",
        'Reply with minified JSON only: {"quarter_end":"<YYYY-MM-DD>"|null,"about":{"<number>":"quarter"|"year"|"other"}}, with an about for each listed statement.',
        ...QUARTER_END_RULE,
        ...ABOUT_RULE,
      ].join("\n"),
    },
    // A prompt that lists no statement is still sent: a quarter_end it names
    // must agree with the others' for the release to bind (reportedQuarterEnd).
    { role: "user", content: `Statements:\n${statements.map((statement, n) => `${n + 1}. ${statement}`).join("\n") || "none"}\n\n${text}` },
  ];
}

// A filing's EX-99 exhibits, fetched from EDGAR.
async function fetchReleaseExhibits(secClient: SecFilingFetcher, cik: number, accession: string): Promise<ReleaseExhibit[]> {
  const fetched = await secClient.fetchFiling({ cik, accession_number: accession, document: `${accession}.txt` });
  return releaseExhibits(new TextDecoder("utf-8").decode(fetched.bytes));
}

// One model call, recorded for audit, a failed one too (as digests: that it
// ran, not what it said). Low reasoning: it picks sentences, and the quote
// check does the rest; a large model's default reasoning took 4 minutes on one
// release in a probe.
export async function completeLogged(
  deps: Pick<ExtractReleaseDeps, "db" | "llm">,
  toolName: string,
  args: JsonObject,
  messages: LlmChatMessage[],
  maxTokens = 3_000,
): Promise<{ model: string; text: string; truncated: boolean }> {
  return runLoggedToolCall(deps.db, {
    tool_name: toolName,
    args,
    invoke: async () => {
      const reply = await deps.llm.complete({ messages, temperature: 0, maxTokens, reasoning: "low" });
      return { model: reply.deployment.model, text: reply.text, truncated: reply.truncated === true };
    },
  });
}

// Extract one candidate's statements and store the verified ones. A reply that
// cannot be read is a failed try of the filing, dated `now`. A transport error
// propagates and is no try, so the next run reads the filing again. The stored
// claims, the figures_read_at stamp and the audit row are one transaction, and
// the stamp is rowCount-guarded: a concurrent run makes this one a "noop".
export async function extractReleaseStatements(
  deps: ExtractReleaseDeps,
  candidate: ReleaseCandidate,
  now: Date,
): Promise<ExtractReleaseResult> {
  const exhibits = await fetchReleaseExhibits(deps.secClient, candidate.issuerCik, candidate.accession);
  let model: string | null = null;
  // Every prompt is read.
  const proposed: ReleaseStatement[] = [];
  const ends: Array<IsoDate | null> = [];
  let unread: UnreadCause | null = null;
  const prompts = releasePrompts(exhibits);
  for (const [index, prompt] of prompts.entries()) {
    const completion = await completeLogged(
      deps,
      "extract_earnings_release.prompt",
      { claim_id: candidate.claimId, accession: candidate.accession, prompt: index + 1, prompts: prompts.length },
      buildMessages(prompt),
      // Up to MAX_STATEMENTS quotes of up to MAX_QUOTE_CHARS, and their figures.
      6_000,
    );
    model = completion.model;
    const reply = parseReleaseReply(completion.text);
    // A prompt none of whose quotes can be stored has its text unread, as one
    // answered badly does, whatever the others found, unless its text has
    // nothing to store.
    if (reply === null) unread ??= completion.truncated ? "truncated" : "malformed";
    else if (
      reply.statements.length > 0 &&
      !reply.statements.some((statement) => verifyStatement(statement, exhibits)) &&
      !readsUnstorable(reply.statements, prompt, exhibits)
    ) unread ??= "misquoted";
    proposed.push(...(reply?.statements ?? []));
    ends.push(reply?.quarterEnd ?? null);
  }
  const quarterEnd = reportedQuarterEnd(ends, candidate.effectiveTime?.slice(0, 10) ?? null);
  // A claim is its natural key: the document, predicate and sentence. A
  // sentence picked twice for the same metric is one claim; for two metrics, a
  // claim for each. Its period is the sentence's: explanation picks of it that
  // disagree on what it is about bind none of its claims.
  const found = proposed.flatMap((statement) => verifyStatement(statement, exhibits) ?? []);
  const abouts = new Map<string, ReleaseStatementAbout | null>();
  for (const pick of found) if (pick.kind === "explanation") noteAbout(abouts, pick.quote, pick.about);
  const verified = new Map<string, VerifiedStatement & { predicate: string; period: ClaimPeriod | null }>();
  for (const pick of found) {
    if (pick.kind === "result") continue;
    const predicate = `${pick.kind === "explanation" ? "management.explanation" : "guidance"}.${pick.metric}`;
    const key = JSON.stringify([predicate, pick.quote]);
    if (verified.has(key)) continue;
    const period = explainedPeriod(quarterEnd, { kind: pick.kind, about: abouts.get(pick.quote) ?? "other" });
    verified.set(key, { ...pick, predicate, period });
  }
  // A prompt left unread leaves the release so: no statement is stored and the
  // release is not marked read, but the try is counted, so a later drain reads
  // it again (RETRY_DUE_SQL). It is recorded for audit too.
  if (unread !== null) {
    const tried = await deps.db.query(
      `update claims set figures_tries = figures_tries + 1, figures_tried_at = $2 where claim_id = $1 and figures_read_at is null`,
      [candidate.claimId, now],
    );
    if ((tried.rowCount ?? 0) === 0) return { outcome: "noop", dropped: 0 };
    await writeToolCallLog(deps.db, {
      tool_name: "extract_earnings_release",
      args: { claim_id: candidate.claimId, accession: candidate.accession, model },
      result: { outcome: "unparseable", cause: unread, exhibits: exhibits.map((exhibit) => exhibit.type), proposed: proposed.length },
      status: "partial",
    });
    return { outcome: "unparseable", cause: unread };
  }
  // The figures of each guide for the next quarter and of each of the
  // quarter's actuals, read only once the release's quarter is known. Without
  // it no guide has a quarter to compare with, nor an actual its period.
  const filedOn = candidate.effectiveTime?.slice(0, 10) ?? null;
  const figured = quarterEnd === null || filedOn === null ? [] : found.filter((pick) =>
    pick.kind === "guidance" ? pick.target === "next_quarter" : pick.kind === "result" && pick.about === "quarter");
  const outcome = exhibits.length === 0
    ? "no_exhibits"
    : verified.size > 0 || figured.length > 0
    ? "extracted"
    : "empty";

  let applied = false;
  await withTransaction(deps.db, async (tx) => {
    const stamped = await tx.db.query(
      `update claims set enriched_at = coalesce(enriched_at, now()), figures_read_at = now() where claim_id = $1 and figures_read_at is null`,
      [candidate.claimId],
    );
    if ((stamped.rowCount ?? 0) === 0) return;
    applied = true;
    // Another Item 2.02 claim of the same document, read at once, waits here
    // until this one commits, so its lookups below see the claims stored now.
    await tx.db.query(`select 1 from documents where document_id = $1 for no key update`, [candidate.documentId]);
    const claimIds: string[] = [];
    const claimOf = new Map<string, string>();
    for (const [key, statement] of verified) {
      const { rows: stored } = await tx.db.query<{ claim_id: string; text_canonical: string }>(
        `select c.claim_id::text as claim_id, c.text_canonical from claims c
          where c.document_id = $1 and c.predicate = $2 and ${CURRENT_CLAIM_SQL}`,
        [candidate.documentId, statement.predicate],
      );
      // Stored by an earlier read of the document (another of its Item 2.02
      // claims, or a read in the form before #733): its period is filled if
      // unbound, bound now and never backdated, and its id stays, so citations
      // of it do.
      const existing = stored.filter((row) => row.text_canonical === statement.quote || storedText(row.text_canonical) === statement.quote);
      if (existing.length > 0) {
        if (statement.period) {
          await tx.db.query(
            `update claims set period_kind = $2, period_end = $3::date, period_bound_at = now()
              where claim_id = any($1::uuid[]) and period_end is null`,
            [existing.map((row) => row.claim_id), statement.period.kind, statement.period.end],
          );
        }
        claimIds.push(...existing.map((row) => row.claim_id));
        claimOf.set(key, existing[0]!.claim_id);
        continue;
      }
      const claim = await createClaim(tx.db, {
        document_id: candidate.documentId,
        predicate: statement.predicate,
        text_canonical: statement.quote,
        polarity: "neutral",
        modality: "quoted",
        reported_by_source_id: candidate.sourceId,
        attributed_to_type: "issuer",
        attributed_to_id: candidate.issuerId,
        effective_time: candidate.effectiveTime,
        confidence: RELEASE_CONFIDENCE,
        status: "extracted",
        period: statement.period,
      });
      await createClaimArgument(tx.db, { claim_id: claim.claim_id, subject_kind: "issuer", subject_id: candidate.issuerId, role: "subject" });
      await createClaimEvidence(tx.db, {
        claim_id: claim.claim_id,
        document_id: candidate.documentId,
        locator: { exhibit: statement.exhibit, start: statement.start, end: statement.end, text_basis: "sec_exhibit_canonical_text.v1" },
        excerpt_hash: createHash("sha256").update(statement.quote).digest("hex"),
        confidence: 1,
      });
      claimIds.push(claim.claim_id);
      claimOf.set(key, claim.claim_id);
    }
    // A figure names its own metric when its sentence states several ("gross
    // margin was 55%, operating income was $2.5 billion"); a guide binds its
    // sentence's claim whatever the figure's metric.
    const figures = figured.flatMap((pick) => (pick.figures ?? []).flatMap((raw) => {
      const kind = pick.kind as "guidance" | "result";
      const metric = (RELEASE_METRICS as ReadonlyArray<unknown>).includes(raw.metric) ? raw.metric as ReleaseMetric : pick.metric;
      if (metric === "other") return [];
      const claimId = kind === "guidance" ? claimOf.get(JSON.stringify([`guidance.${pick.metric}`, pick.quote]))! : null;
      return [{ kind, metric, quote: pick.quote, claimId, raw, read: readFigure({ kind, metric, quote: pick.quote }, raw) }];
    }));
    const stored = quarterEnd === null || filedOn === null
      ? { stored: 0, queued: 0 }
      : await storeReleaseFigures(tx.db, { documentId: candidate.documentId, issuerId: candidate.issuerId, sourceId: candidate.sourceId, quarterEnd, filedOn }, figures);
    // An audit row, as for 8-K enrichment: tool_call_logs stores digests of
    // args and result, so it records that the call ran, not what it said.
    await writeToolCallLog(tx.db, {
      tool_name: "extract_earnings_release",
      args: { claim_id: candidate.claimId, accession: candidate.accession, model },
      result: {
        outcome,
        exhibits: exhibits.map((exhibit) => exhibit.type),
        proposed: proposed.length,
        verified: verified.size,
        quarter_end: quarterEnd,
        claim_ids: claimIds,
        figures: stored.stored,
        figures_queued: stored.queued,
      },
      status: outcome === "extracted" ? "ok" : "skipped",
    });
  });
  return applied ? { outcome, dropped: proposed.length - found.length } : { outcome: "noop", dropped: 0 };
}

// deferred counts every release a failed read has left unread, in this run or
// an earlier one, each to be tried again.
export type ExtractReleaseDrainResult = Record<ExtractReleaseOutcome | "failed" | "dropped" | "deferred", number>;

// Read the releases due at `now`, at most `limit` of them, going on past
// failures so one bad filing never blocks the rest.
export async function runReleaseExtractionDrain(
  deps: ExtractReleaseDeps,
  opts: { now: Date; limit?: number; onClaim?: (candidate: ReleaseCandidate, result: ExtractReleaseResult | { error: unknown }) => void },
): Promise<ExtractReleaseDrainResult> {
  const result: ExtractReleaseDrainResult = { extracted: 0, empty: 0, unparseable: 0, no_exhibits: 0, noop: 0, failed: 0, dropped: 0, deferred: 0 };
  for (const candidate of await findReleaseCandidates(deps.db, opts)) {
    try {
      const read = await extractReleaseStatements(deps, candidate, opts.now);
      result[read.outcome] += 1;
      if (read.outcome !== "unparseable") result.dropped += read.dropped;
      opts.onClaim?.(candidate, read);
    } catch (error) {
      result.failed += 1;
      opts.onClaim?.(candidate, { error });
    }
  }
  const { rows } = await deps.db.query<{ deferred: number }>(
    `select count(*)::int as deferred from claims
      where predicate = 'material_event.guidance_update' and figures_read_at is null and figures_tries > 0`,
  );
  result.deferred = rows[0]!.deferred;
  return result;
}

// A release read before #542, or by a reply with no usable quarter end, holds
// explanations bound to no period. A rebind reads it again and asks only for
// the quarter's end and what each of those stored sentences is about, then
// fills their periods in place: never a new claim, so citations of them stay.
// Each explanation a rebind reads is stamped period_read_at, bound or not, so
// a release is read once even if it can never bind; clearRebindMarks makes the
// unbound ones candidates again.
export type RebindCandidate = {
  documentId: string;
  accession: string;
  issuerCik: number;
  effectiveTime: string | null;
  // The release's current explanation sentences, unbound and not yet read by
  // a rebind.
  sentences: string[];
};

// "bound": at least one claim bound. "unbound": read, none bound (no quarter
// end, or no statement about the quarter or the year). "unparseable": a reply
// of the wrong shape, so the release is left for the next rebind. "noop": a
// concurrent rebind already read it. "unasked": no prompt's text holds any of
// its stored sentences, so no model call. unlocated counts the stored sentences
// no prompt's text holds (the exhibit changed, or a split cut one), which no
// prompt lists and so the rebind leaves unread.
export type RebindOutcome = "bound" | "unbound" | "unparseable" | "noop" | "unasked";
export type RebindResult = { outcome: RebindOutcome; unlocated: number };
export type RebindDrainResult = Record<RebindOutcome | "failed" | "unlocated", number>;

export async function findRebindCandidates(
  db: QueryExecutor,
  opts: { afterDocumentId?: string; limit?: number } = {},
): Promise<RebindCandidate[]> {
  const { rows } = await db.query<{
    document_id: string;
    accession: string;
    cik: string;
    effective_time: Date | string | null;
    sentences: string[];
  }>(
    `select c.document_id::text as document_id,
            d.provider_doc_id as accession,
            i.cik,
            min(c.effective_time) as effective_time,
            array_agg(distinct c.text_canonical order by c.text_canonical) as sentences
       from claims c
       join claim_arguments ca on ca.claim_id = c.claim_id and ca.subject_kind = 'issuer'
       join documents d on d.document_id = c.document_id
       join issuers i on i.issuer_id = ca.subject_id
      where c.predicate like 'management.explanation.%'
        and ${CURRENT_CLAIM_SQL}
        and c.period_end is null
        and c.period_read_at is null
        and i.cik is not null
        and c.document_id > $1::uuid
      group by c.document_id, d.provider_doc_id, i.cik
      order by c.document_id
      limit $2`,
    [opts.afterDocumentId ?? ZERO_UUID, opts.limit ?? 100],
  );
  return rows.flatMap((row) => {
    const issuerCik = Number(row.cik);
    if (!Number.isInteger(issuerCik) || issuerCik <= 0) return [];
    return [{
      documentId: row.document_id,
      accession: row.accession,
      issuerCik,
      effectiveTime: row.effective_time == null ? null : new Date(row.effective_time).toISOString(),
      sentences: row.sentences,
    }];
  });
}

// Rebind one release. Each prompt lists the stored sentences its text holds,
// so each is read in context; its quarter's end and the sentences' periods
// follow the extraction's rules (reportedQuarterEnd, explainedPeriod, and
// readings of a sentence that disagree bind it to none). Only the sentences
// a prompt listed are updated. Transport errors, and a release with no EX-99
// exhibits, propagate, so a drain fails-and-retries the release later. The
// periods and the marks are one update, guarded by the marks: a concurrent
// rebind makes this one a "noop".
export async function rebindRelease(deps: ExtractReleaseDeps, candidate: RebindCandidate): Promise<RebindResult> {
  const exhibits = await fetchReleaseExhibits(deps.secClient, candidate.issuerCik, candidate.accession);
  if (exhibits.length === 0) throw new Error(`${candidate.accession}: no EX-99 exhibits to rebind from`);
  // A sentence is located as stored, or in the form canonicalText gives now
  // (storedText), and updated by its stored form.
  const formIn = (text: string, sentence: string) => [sentence, storedText(sentence)].find((form) => text.includes(form));
  const prompts = releasePrompts(exhibits).map((text) => ({ text, listed: candidate.sentences.filter((sentence) => formIn(text, sentence) !== undefined) }));
  // ponytail: an unlocated sentence stays a candidate, so each run fetches its
  // release again, asks nothing of it, and reports the drain incomplete; mark
  // it read if that churn ever shows.
  const located = candidate.sentences.filter((sentence) => prompts.some((prompt) => prompt.listed.includes(sentence)));
  const unlocated = candidate.sentences.length - located.length;
  if (located.length === 0) return { outcome: "unasked", unlocated };
  let model: string | null = null;
  const ends: Array<IsoDate | null> = [];
  const abouts = new Map<string, ReleaseStatementAbout | null>();
  let unparseable = false;
  for (const [index, { text: prompt, listed }] of prompts.entries()) {
    const completion = await completeLogged(
      deps,
      "rebind_earnings_release.prompt",
      { document_id: candidate.documentId, accession: candidate.accession, prompt: index + 1, prompts: prompts.length },
      buildRebindMessages(prompt, listed.map((sentence) => formIn(prompt, sentence)!)),
    );
    model = completion.model;
    const reply = parseRebindReply(completion.text, listed.length);
    if (reply === null) {
      unparseable = true;
      continue;
    }
    ends.push(reply.quarterEnd);
    listed.forEach((sentence, n) => noteAbout(abouts, sentence, reply.abouts[n]!));
  }
  const args = { document_id: candidate.documentId, accession: candidate.accession, model };
  if (unparseable) {
    await writeToolCallLog(deps.db, { tool_name: "rebind_earnings_release", args, result: { outcome: "unparseable", unlocated }, status: "partial" });
    return { outcome: "unparseable", unlocated };
  }
  const quarterEnd = reportedQuarterEnd(ends, candidate.effectiveTime?.slice(0, 10) ?? null);
  const periods = located.map((sentence) => explainedPeriod(quarterEnd, { kind: "explanation", about: abouts.get(sentence) ?? "other" }));
  return withTransaction(deps.db, async (tx) => {
    // The lock an extraction takes before it touches the release's
    // explanations, so the two never interleave on those rows.
    await tx.db.query(`select 1 from documents where document_id = $1 for no key update`, [candidate.documentId]);
    const { rows } = await tx.db.query<{ claim_id: string; bound: boolean }>(
      `update claims c
          set period_read_at = now(),
              period_kind = l.kind,
              period_end = l.end_date,
              period_bound_at = case when l.kind is null then null else now() end
         from unnest($2::text[], $3::text[], $4::date[]) as l(sentence, kind, end_date)
        where c.document_id = $1
          and c.text_canonical = l.sentence
          and c.predicate like 'management.explanation.%'
          and ${CURRENT_CLAIM_SQL}
          and c.period_end is null
          and c.period_read_at is null
      returning c.claim_id::text as claim_id, c.period_end is not null as bound`,
      [candidate.documentId, located, periods.map((period) => period?.kind ?? null), periods.map((period) => period?.end ?? null)],
    );
    if (rows.length === 0) return { outcome: "noop", unlocated };
    const outcome = rows.some((row) => row.bound) ? "bound" : "unbound";
    await writeToolCallLog(tx.db, {
      tool_name: "rebind_earnings_release",
      args,
      result: { outcome, quarter_end: quarterEnd, claim_ids: rows.map((row) => row.claim_id), bound: rows.filter((row) => row.bound).length, unlocated },
      status: outcome === "bound" ? "ok" : "skipped",
    });
    return { outcome, unlocated };
  });
}

// Drain the rebind backlog by a document_id keyset, advancing past failures,
// reading at most `limit` releases. An "unasked" release made no model
// call, so it is not one of them: it stays a candidate, and every run starts
// from the first release, so it would otherwise use up each run's limit.
export async function runRebindDrain(
  deps: ExtractReleaseDeps,
  opts: { limit?: number; pageSize?: number; onRelease?: (candidate: RebindCandidate, result: RebindResult | { error: unknown }) => void } = {},
): Promise<RebindDrainResult> {
  const result: RebindDrainResult = { bound: 0, unbound: 0, unparseable: 0, noop: 0, unasked: 0, failed: 0, unlocated: 0 };
  let cursor = ZERO_UUID;
  for (let left = opts.limit ?? Infinity; left > 0;) {
    const page = await findRebindCandidates(deps.db, { afterDocumentId: cursor, limit: Math.min(opts.pageSize ?? 100, left) });
    if (page.length === 0) break;
    for (const candidate of page) {
      cursor = candidate.documentId;
      try {
        const read = await rebindRelease(deps, candidate);
        if (read.outcome !== "unasked") left -= 1;
        result[read.outcome] += 1;
        result.unlocated += read.unlocated;
        opts.onRelease?.(candidate, read);
      } catch (error) {
        left -= 1;
        result.failed += 1;
        opts.onRelease?.(candidate, { error });
      }
    }
  }
  return result;
}

// Clear the marks on current explanations a rebind read but could not bind, so
// the next rebind reads them again (--rebind --retry), as after a prompt
// change. Returns how many.
export async function clearRebindMarks(db: QueryExecutor): Promise<number> {
  const { rowCount } = await db.query(
    `update claims c set period_read_at = null
      where c.predicate like 'management.explanation.%'
        and ${CURRENT_CLAIM_SQL}
        and c.period_end is null
        and c.period_read_at is not null`,
  );
  return rowCount ?? 0;
}
