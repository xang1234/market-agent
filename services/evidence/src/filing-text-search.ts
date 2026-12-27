import { sentenceStarts } from "./canonical-text.ts";

export type SearchFilingPassagesInput = Readonly<{
  text: string;
  query: string;
  section?: string;
  // Where the text's headings start: no passage reads across one.
  headingStarts?: Iterable<number>;
  maxResults?: number;
  contextChars?: number;
}>;

export type FilingPassageMatch = Readonly<{
  section: string | null;
  startOffset: number;
  endOffset: number;
  quote: string;
  matchedTerms: ReadonlyArray<string>;
  score: number;
}>;

export const FOOTNOTE_TOPICS = [
  "debt_maturities",
  "leases",
  "revenue_disaggregation",
  "customer_concentration",
  "contingencies_litigation",
  "acquisitions_goodwill",
  "stock_compensation",
  "income_taxes",
] as const;

export type FootnoteTopic = (typeof FOOTNOTE_TOPICS)[number];

export type ExtractFootnoteTopicsOptions = Readonly<{
  // Where the text's blocks start, as a FilingSection's `edges`. Without them each line is a block.
  blockStarts?: Iterable<number>;
  maxPassagesPerTopic?: number;
  contextChars?: number;
}>;

export type FootnoteTopicMatch = Readonly<{
  topic: FootnoteTopic;
  noteHeading: string | null;
  startOffset: number;
  endOffset: number;
  quote: string;
  matchedTerms: ReadonlyArray<string>;
  score: number;
}>;

export type ParagraphDiff = Readonly<{
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  text: string;
}>;

export type ChangedParagraphDiff = Readonly<{
  prior: ParagraphDiff;
  current: ParagraphDiff;
  similarity: number;
  addedTerms: ReadonlyArray<string>;
  removedTerms: ReadonlyArray<string>;
}>;

// A Risk Factors section: its text alone, or with where its blocks start (a FilingSection).
export type RiskFactorsText = string | Readonly<{ text: string; edges: Iterable<number> }>;

export type DiffRiskFactorsOptions = Readonly<{
  matchThreshold?: number;
  unchangedThreshold?: number;
}>;

export type RiskFactorDiffResult = Readonly<{
  added: ParagraphDiff[];
  removed: ParagraphDiff[];
  materiallyChanged: ChangedParagraphDiff[];
  unchangedCount: number;
}>;

const DEFAULT_MAX_RESULTS = 5;
const DEFAULT_CONTEXT_CHARS = 600;
const MIN_CONTEXT_CHARS = 120;
const DEFAULT_FOOTNOTE_CONTEXT_CHARS = 750;
const DEFAULT_RISK_MATCH_THRESHOLD = 0.28;
const DEFAULT_RISK_UNCHANGED_THRESHOLD = 0.95;
// A size a caller left out or gave as NaN or Infinity reads as its default.
const finiteOr = (value: number | undefined, fallback: number) => (value !== undefined && Number.isFinite(value) ? value : fallback);

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
  "can", "could", "did", "do", "does", "for", "from", "had", "has", "have",
  "how", "if", "in", "into", "is", "it", "its", "may", "might", "must",
  "no", "nor", "not", "of", "on", "or", "our", "out", "over", "shall",
  "should", "so", "such", "than", "that", "the", "their", "them", "then",
  "there", "these", "they", "this", "those", "through", "to", "under", "up",
  "us", "was", "we", "were", "what", "when", "where", "which", "while",
  "who", "whom", "why", "will", "with", "within", "without", "would",
]);

const RISK_BOILERPLATE_WORDS = new Set([
  ...STOP_WORDS,
  "adverse", "adversely", "affect", "affected", "affecting", "any", "business",
  "company", "condition", "continue", "continued", "effect", "effects",
  "experience", "fail", "failure", "financial", "future", "harm", "harmed",
  "impact", "impacted", "including", "material", "materially", "negative",
  "negatively", "operating", "operation", "operations", "other", "period",
  "periods", "result", "resulting", "results", "risk", "risks", "significant",
  "significantly", "subject", "unable",
]);

const TOKEN_RE = /[a-z0-9]+(?:'[a-z]+|\.[0-9]+)?/gi;

type DocToken = Readonly<{
  lower: string;
  stem: string;
  start: number;
  end: number;
}>;

type QueryTerm = Readonly<{
  term: string;
  stem: string;
}>;

// A light suffix stripper, so "obligations" meets "obligation" and "leasing" meets "lease".
function stemToken(raw: string): string {
  let word = raw.toLowerCase().replace(/'s$/, "");
  if (word.length < 4 || /\d/.test(word)) return word;
  if (word.endsWith("ies") && word.length >= 5) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.endsWith("ing") && word.length >= 6) {
    word = word.slice(0, -3);
  } else if (word.endsWith("ed") && word.length >= 5) {
    word = word.slice(0, -2);
  } else if (word.endsWith("es") && word.length >= 5 && /(?:s|x|z|ch|sh)es$/.test(word)) {
    word = word.slice(0, -2);
  } else if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") && word.length >= 4) {
    word = word.slice(0, -1);
  }
  if (word.endsWith("e") && word.length >= 4) {
    word = word.slice(0, -1);
  }
  return word;
}

function tokenizeText(text: string): DocToken[] {
  const tokens: DocToken[] = [];
  for (const match of text.matchAll(TOKEN_RE)) {
    const raw = match[0];
    const start = match.index;
    const lower = raw.toLowerCase();
    tokens.push({
      lower,
      stem: stemToken(lower),
      start,
      end: start + raw.length,
    });
  }
  return tokens;
}

function parseQueryTerms(query: string): QueryTerm[] {
  const rawTokens: QueryTerm[] = [];
  for (const match of query.matchAll(TOKEN_RE)) {
    const lower = match[0].toLowerCase();
    rawTokens.push({ term: lower, stem: stemToken(lower) });
  }
  const filtered = rawTokens.filter((t) => !STOP_WORDS.has(t.term) && t.term.length >= 2);
  const chosen = filtered.length > 0 ? filtered : rawTokens.filter((t) => t.term.length >= 2);
  const seen = new Set<string>();
  const unique: QueryTerm[] = [];
  for (const item of chosen) {
    if (!seen.has(item.stem)) {
      seen.add(item.stem);
      unique.push(item);
    }
  }
  return unique;
}

function trimOffsets(text: string, from: number, to: number): { start: number; end: number } {
  let start = Math.max(0, Math.min(text.length, from));
  let end = Math.max(start, Math.min(text.length, to));
  while (start < end && /\s/.test(text[start]!)) start++;
  while (end > start && /\s/.test(text[end - 1]!)) end--;
  return { start, end };
}

function collectBoundaries(text: string): number[] {
  const set = new Set<number>([0, text.length]);
  for (const match of text.matchAll(/\n+/g)) {
    set.add(match.index);
    set.add(match.index + match[0].length);
  }
  for (const match of text.matchAll(/•\s+/g)) {
    set.add(match.index);
  }
  for (const at of sentenceStarts(text)) {
    set.add(at);
  }
  return [...set].sort((a, b) => a - b);
}

function lowerBoundNumber(sorted: ReadonlyArray<number>, target: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid]! < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function lowerBoundTokenStart(tokens: ReadonlyArray<DocToken>, charPos: number): number {
  let lo = 0;
  let hi = tokens.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (tokens[mid]!.start < charPos) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function snapWordStart(text: string, pos: number): number {
  let at = Math.max(0, Math.min(text.length, pos));
  if (at > 0 && /\S/.test(text[at - 1]!) && /\S/.test(text[at] ?? "")) {
    while (at < text.length && /\S/.test(text[at]!)) at++;
  }
  while (at < text.length && /\s/.test(text[at]!)) at++;
  return at;
}

function snapWordEnd(text: string, pos: number, minPos: number): number {
  let at = Math.max(minPos, Math.min(text.length, pos));
  if (at < text.length && at > 0 && /\S/.test(text[at - 1]!) && /\S/.test(text[at]!)) {
    let back = at;
    while (back > minPos && /\S/.test(text[back - 1]!)) back--;
    if (back > minPos) at = back;
    else while (at < text.length && /\S/.test(text[at]!)) at++;
  }
  return at;
}

function buildPassageWindow(
  text: string,
  boundaries: ReadonlyArray<number>,
  anchorStart: number,
  anchorEnd: number,
  targetChars: number,
): { start: number; end: number } {
  const minStart = Math.max(0, anchorStart - Math.floor(targetChars * 0.35));
  const bIdx = lowerBoundNumber(boundaries, minStart);
  let start = anchorStart;
  if (bIdx < boundaries.length && boundaries[bIdx]! <= anchorStart) {
    start = boundaries[bIdx]!;
  } else {
    start = snapWordStart(text, Math.max(0, anchorStart - Math.floor(targetChars * 0.25)));
  }

  const maxEnd = Math.min(text.length, start + targetChars);
  let end = Math.max(anchorEnd, maxEnd);
  if (anchorEnd <= maxEnd) {
    const endIdx = lowerBoundNumber(boundaries, maxEnd + 1) - 1;
    if (endIdx >= 0 && boundaries[endIdx]! >= anchorEnd) {
      end = boundaries[endIdx]!;
    } else {
      end = snapWordEnd(text, maxEnd, anchorEnd);
    }
  } else {
    end = snapWordEnd(text, anchorEnd, anchorEnd);
  }

  return trimOffsets(text, start, end);
}

function minCoveringTokenSpan(
  hitOffsets: ReadonlyArray<{ idx: number; stem: string }>,
  targetDistinctCount: number,
): number {
  if (targetDistinctCount <= 1 || hitOffsets.length < targetDistinctCount) return 1;
  const counts = new Map<string, number>();
  let have = 0;
  let left = 0;
  let best = Infinity;
  for (let right = 0; right < hitOffsets.length; right++) {
    const rStem = hitOffsets[right]!.stem;
    const prev = counts.get(rStem) ?? 0;
    counts.set(rStem, prev + 1);
    if (prev === 0) have++;
    while (have === targetDistinctCount && left <= right) {
      const span = hitOffsets[right]!.idx - hitOffsets[left]!.idx + 1;
      if (span < best) best = span;
      const lStem = hitOffsets[left]!.stem;
      const nextCount = (counts.get(lStem) ?? 1) - 1;
      if (nextCount === 0) {
        counts.delete(lStem);
        have--;
      } else {
        counts.set(lStem, nextCount);
      }
      left++;
    }
  }
  return Number.isFinite(best) ? best : hitOffsets.length;
}

// The passages of a filing's text that best answer a query, best first and
// never overlapping. Each candidate is a window of about `contextChars` cut at
// sentence, line or bullet edges around a cluster of query-term hits, scored
// by BM25 over the text's `contextChars` chunks (k1 1.5, b 0.75), times one
// plus the share of query terms it holds, plus a bonus for terms close
// together and one for the query printed whole. Ties go to the earlier
// passage. No passage reads across one of `headingStarts`. Every quote is
// text.slice(startOffset, endOffset).
export function searchFilingPassages(
  input: SearchFilingPassagesInput,
): FilingPassageMatch[] {
  const maxResults = finiteOr(input.maxResults, DEFAULT_MAX_RESULTS);
  if (maxResults <= 0 || input.text.length === 0) return [];

  const targetChars = Math.max(MIN_CONTEXT_CHARS, finiteOr(input.contextChars, DEFAULT_CONTEXT_CHARS));
  const queryTerms = parseQueryTerms(input.query);
  if (queryTerms.length === 0) return [];

  const tokens = tokenizeText(input.text);
  if (tokens.length === 0) return [];

  const queryByStem = new Map<string, QueryTerm>();
  for (const qt of queryTerms) queryByStem.set(qt.stem, qt);

  const hitTokenIndices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (queryByStem.has(tokens[i]!.stem)) {
      hitTokenIndices.push(i);
    }
  }
  if (hitTokenIndices.length === 0) return [];

  const numChunks = Math.max(1, Math.ceil(input.text.length / targetChars));
  const avgChunkTokens = Math.max(1, tokens.length / numChunks);
  const dfByStem = new Map<string, Set<number>>();
  for (const idx of hitTokenIndices) {
    const tok = tokens[idx]!;
    const chunkId = Math.floor(tok.start / targetChars);
    let bucket = dfByStem.get(tok.stem);
    if (bucket === undefined) {
      bucket = new Set<number>();
      dfByStem.set(tok.stem, bucket);
    }
    bucket.add(chunkId);
  }

  const idfByStem = new Map<string, number>();
  for (const qt of queryTerms) {
    const df = dfByStem.get(qt.stem)?.size ?? 0;
    const idf = Math.log(1 + (numChunks - df + 0.5) / (df + 0.5));
    idfByStem.set(qt.stem, Math.max(0.05, idf));
  }

  const boundaries = collectBoundaries(input.text);
  const headingStarts = [...new Set(input.headingStarts ?? [])].sort((a, b) => a - b);
  const candidateWindows = new Map<string, { start: number; end: number }>();

  for (let h = 0; h < hitTokenIndices.length; h++) {
    const firstTok = tokens[hitTokenIndices[h]!]!;
    const nextHeading = lowerBoundNumber(headingStarts, firstTok.start + 1);
    const sectionStart = headingStarts[nextHeading - 1] ?? 0;
    const sectionEnd = headingStarts[nextHeading] ?? input.text.length;
    let clusterEnd = firstTok.end;
    const maxClusterSpan = Math.floor(targetChars * 0.65);
    for (let k = h + 1; k < hitTokenIndices.length; k++) {
      const nextTok = tokens[hitTokenIndices[k]!]!;
      if (nextTok.end - firstTok.start > maxClusterSpan || nextTok.end > sectionEnd) break;
      clusterEnd = nextTok.end;
    }
    // ponytail: a window clipped to its heading's section is not refilled, so it can run short of contextChars.
    const built = buildPassageWindow(input.text, boundaries, firstTok.start, clusterEnd, targetChars);
    const win = trimOffsets(input.text, Math.max(built.start, sectionStart), Math.min(built.end, sectionEnd));
    if (win.end > win.start) {
      candidateWindows.set(`${win.start}:${win.end}`, win);
    }
  }

  const k1 = 1.5;
  const bParam = 0.75;
  const normalizedQueryPhrase = queryTerms.map((q) => q.term).join(" ");

  const scored: FilingPassageMatch[] = [];
  for (const { start, end } of candidateWindows.values()) {
    const firstIdx = lowerBoundTokenStart(tokens, start);
    const tfByStem = new Map<string, number>();
    const windowHits: Array<{ idx: number; stem: string }> = [];
    let dl = 0;
    for (let i = firstIdx; i < tokens.length; i++) {
      const tok = tokens[i]!;
      if (tok.start >= end) break;
      if (tok.end > end) continue;
      dl++;
      if (queryByStem.has(tok.stem)) {
        tfByStem.set(tok.stem, (tfByStem.get(tok.stem) ?? 0) + 1);
        windowHits.push({ idx: i, stem: tok.stem });
      }
    }
    if (tfByStem.size === 0 || dl === 0) continue;

    let bm25 = 0;
    let sumMatchedIdf = 0;
    const matchedTerms: string[] = [];
    for (const qt of queryTerms) {
      const tf = tfByStem.get(qt.stem) ?? 0;
      if (tf === 0) continue;
      const idf = idfByStem.get(qt.stem) ?? 0.1;
      const normDenom = tf + k1 * (1 - bParam + bParam * (dl / avgChunkTokens));
      bm25 += idf * ((tf * (k1 + 1)) / normDenom);
      sumMatchedIdf += idf;
      matchedTerms.push(qt.term);
    }

    const coverageRatio = matchedTerms.length / queryTerms.length;
    let totalScore = bm25 * (1 + coverageRatio);

    if (matchedTerms.length >= 2) {
      const minSpan = minCoveringTokenSpan(windowHits, matchedTerms.length);
      const proximityDensity = matchedTerms.length / Math.max(matchedTerms.length, minSpan);
      totalScore += proximityDensity * sumMatchedIdf * 1.25;
    }

    const quote = input.text.slice(start, end);
    if (queryTerms.length >= 2 && quote.toLowerCase().includes(normalizedQueryPhrase)) {
      totalScore += sumMatchedIdf * 0.75;
    }

    scored.push({
      section: input.section ?? null,
      startOffset: start,
      endOffset: end,
      quote,
      matchedTerms,
      score: Math.round(totalScore * 1_000_000) / 1_000_000,
    });
  }

  scored.sort((a, b) => (b.score - a.score) || (a.startOffset - b.startOffset) || (a.endOffset - b.endOffset));

  const selected: FilingPassageMatch[] = [];
  for (const candidate of scored) {
    if (selected.length >= maxResults) break;
    const overlaps = selected.some(
      (existing) => !(candidate.endOffset <= existing.startOffset || candidate.startOffset >= existing.endOffset),
    );
    if (!overlaps) {
      selected.push(candidate);
    }
  }

  return selected;
}

type NoteSpan = Readonly<{
  heading: string;
  start: number;
  end: number;
}>;

type TopicRule = Readonly<{
  topic: FootnoteTopic;
  headingRe: RegExp;
  anchorRes: ReadonlyArray<RegExp>;
  // Anchors that tell the topic only inside a note its heading names: a line
  // item other notes and the balance sheet also print ("Deferred revenue" in a
  // deferred tax table).
  noteAnchorRes?: ReadonlyArray<RegExp>;
  query: string;
}>;

const FOOTNOTE_TOPIC_RULES: ReadonlyArray<TopicRule> = [
  {
    topic: "debt_maturities",
    headingRe: /\b(?:debt|borrowings?|credit\s+facilit(?:y|ies)|senior\s+notes|financing\s+arrangements?)\b/i,
    anchorRes: [
      /\b(?:maturit(?:y|ies)|future\s+(?:minimum\s+)?principal\s+payments?|scheduled\s+principal|senior\s+(?:unsecured\s+)?notes|long-term\s+debt|term\s+debt|revolving\s+credit|commercial\s+paper)\b/i,
    ],
    query: "debt maturities future principal payments senior notes due credit facility",
  },
  {
    topic: "leases",
    headingRe: /\bleas(?:es?|ing)\b/i,
    anchorRes: [
      /\b(?:operating\s+leases?|finance\s+leases?|right-of-use|lease\s+liabilit(?:y|ies)|future\s+(?:minimum\s+)?lease\s+payments?|weighted-average\s+remaining\s+lease\s+term)\b/i,
    ],
    query: "operating lease liabilities right-of-use assets future lease payments remaining lease term discount rate",
  },
  {
    topic: "revenue_disaggregation",
    headingRe: /\b(?:revenues?|net\s+sales|segment\s+information)\b/i,
    anchorRes: [
      /\b(?:disaggregat(?:ed|ion)|remaining\s+performance\s+obligations?|contract\s+liabilit(?:y|ies)|revenue\s+recognition|(?:revenues?|net\s+sales)\s+by)\b/i,
    ],
    noteAnchorRes: [/\b(?:deferred\s+revenues?|unearned\s+revenue)\b/i],
    // "disaggregated" and "disaggregation" stem apart.
    query: "disaggregated disaggregation revenue remaining performance obligations deferred revenue contract liabilities geography category",
  },
  {
    topic: "customer_concentration",
        // A customer's share of revenue or receivables, not the credit-risk policy
    // every filer prints. Filers may set the percent sign apart ("17 %").
    headingRe: /\b(?:concentrations?|segment\s+information)\b/i,
    anchorRes: [
      /\b(?:customer\s+concentrations?|significant\s+customers?|major\s+customers?|customers?\s+(?:accounted\s+for|represented)\s+\d+(?:\.\d+)?\s?%|\d+(?:\.\d+)?\s?%\s+(?:or\s+more\s+)?of\s+(?:(?:our\s+)?total\s+|consolidated\s+)?(?:revenues?|net\s+sales|accounts\s+receivable))/i,
    ],
    query: "customer concentration accounted for represented percent total revenue accounts receivable significant customers",
  },
  {
    topic: "contingencies_litigation",
    headingRe: /\b(?:contingenc(?:y|ies)|commitments?\s+and\s+contingenc(?:y|ies)|legal\s+proceedings?|litigation)\b/i,
    anchorRes: [
      /\b(?:contingenc(?:y|ies)|legal\s+proceedings?|litigation|lawsuits?|claims?\s+and\s+proceedings?|reasonably\s+possible|indemnification|unconditional\s+purchase\s+obligations?)\b/i,
    ],
    query: "contingencies legal proceedings litigation lawsuits claims loss reasonably possible commitments",
  },
  {
    topic: "acquisitions_goodwill",
    headingRe: /\b(?:acquisitions?|business\s+combinations?|goodwill|intangible\s+assets)\b/i,
    anchorRes: [
      /\b(?:business\s+combinations?|purchase\s+price\s+allocation|goodwill|impairment\s+of\s+goodwill|carrying\s+amount\s+of\s+goodwill|acquisitions?,?\s+net\s+of\s+cash|completed\s+the\s+acquisition)\b/i,
    ],
    query: "acquisitions business combinations goodwill purchase price allocation carrying amount impairment",
  },
  {
    topic: "stock_compensation",
    headingRe: /\b(?:(?:stock|share)-based\s+compensation|equity\s+(?:compensation|incentive)\s+plans?|employee\s+benefit\s+plans?|stock\s+options?)\b/i,
    anchorRes: [
      /\b(?:(?:stock|share)-based\s+compensation|restricted\s+stock\s+units?|unrecognized\s+(?:stock-based\s+)?compensation\s+(?:cost|expense)|equity\s+incentive\s+plans?|employee\s+stock\s+purchase\s+plan)\b/i,
    ],
    query: "stock-based share-based compensation expense restricted stock units unrecognized compensation cost equity incentive plan",
  },
  {
    topic: "income_taxes",
    headingRe: /\bincome\s+taxes\b/i,
    anchorRes: [
      /\b(?:provision\s+for\s+income\s+taxes|effective\s+tax\s+rate|deferred\s+tax\s+assets?|deferred\s+tax\s+liabilit(?:y|ies)|valuation\s+allowance|unrecognized\s+tax\s+benefits?)\b/i,
    ],
    query: "provision for income taxes effective tax rate deferred tax assets valuation allowance unrecognized tax benefits",
  },
];

// A note opens with a short block of its own: "Note 9. Debt", "Note 2 - Revenue".
const NOTE_HEADING = /^Note\s+\d{1,2}\s*[-–—.:]\s*\S/;
const MAX_NOTE_HEADING_CHARS = 120;

const lineStarts = (text: string) => [...text.matchAll(/\n+/g)].map((match) => match.index + match[0].length);

type Block = Readonly<{ text: string; start: number }>;

// The text's non-empty blocks, trimmed, each with where its text starts.
function parseBlocks(text: string, blockStarts: Iterable<number>): Block[] {
  const starts = [...new Set([0, ...blockStarts])].filter((at) => at >= 0 && at < text.length).sort((a, b) => a - b);
  return starts.flatMap((start, n) => {
    const block = text.slice(start, starts[n + 1] ?? text.length);
    const trimmed = block.trim();
    return trimmed.length === 0 ? [] : [{ text: trimmed, start: start + block.length - block.trimStart().length }];
  });
}

// The numbered notes, each from its heading block to the next note's.
function parseNoteSpans(blocks: ReadonlyArray<Block>, textLength: number): NoteSpan[] {
  const headings = blocks.filter((block) => block.text.length <= MAX_NOTE_HEADING_CHARS && NOTE_HEADING.test(block.text))
    .map((block) => ({ heading: block.text, start: block.start }));
  return headings.map((note, n) => ({ ...note, end: headings[n + 1]?.start ?? textLength }));
}

// Where a heading printed without a number starts (McDonald's "Contingencies",
// Micron's "Goodwill" policy in Note 1): a run of short title blocks, with no
// digits or closing punctuation, that a sentence follows. A table's row labels
// are followed by figures (or a "U.S." cell), so they head nothing.
// ponytail: a page's running header with no digits ("Table of Contents")
// before a sentence reads as a heading too, so a passage can stop at a page break.
const TITLE_BLOCK = /^[A-Za-z][^\d]*[^\d.:;,]$/;
function unnumberedHeadingStarts(blocks: ReadonlyArray<Block>): number[] {
  const isTitle = (block: string) => block.length <= MAX_NOTE_HEADING_CHARS && TITLE_BLOCK.test(block);
  const isSentence = (block: string) => block.length > MAX_NOTE_HEADING_CHARS || /\s.*[.:]$/.test(block);
  const starts: number[] = [];
  for (let first = 0; first < blocks.length; first++) {
    if (!isTitle(blocks[first]!.text)) continue;
    let last = first;
    while (last + 1 < blocks.length && isTitle(blocks[last + 1]!.text)) last++;
    const next = blocks[last + 1];
    if (next !== undefined && isSentence(next.text)) starts.push(blocks[first]!.start);
    first = last;
  }
  return starts;
}

// The anchor phrases' words are one piece of evidence: "reasonably possible"
// alone is not two terms of the query, so a fallback passage needs a query
// term outside its anchors as well.
function hasTermOutsideAnchors(quote: string, anchorRes: ReadonlyArray<RegExp>, query: string): boolean {
  const rest = anchorRes.reduce((text, re) => text.replace(new RegExp(re.source, "gi"), " "), quote);
  const queryStems = new Set(parseQueryTerms(query).map((term) => term.stem));
  return tokenizeText(rest).some((token) => queryStems.has(token.stem));
}

// Passages of an Item 8 that disclose each footnote topic, quoted verbatim with
// their offsets in `item8Text`. A topic is read from the numbered notes whose
// heading names it ("Note 5 - Debt"), else from all the notes (from the first
// note heading on, or the whole text when it has none), and a passage counts
// only when it holds one of the topic's anchor phrases, so a topic the notes
// never disclose is left out rather than filled with a near miss. A passage
// read from all the notes stays under one heading, numbered or not, and holds
// a query term besides its anchor phrases.
export function extractFootnoteTopics(
  item8Text: string,
  options?: ExtractFootnoteTopicsOptions,
): FootnoteTopicMatch[] {
  if (item8Text.trim().length === 0) return [];

  const maxPerTopic = Math.max(1, finiteOr(options?.maxPassagesPerTopic, 1));
  const contextChars = Math.max(MIN_CONTEXT_CHARS, finiteOr(options?.contextChars, DEFAULT_FOOTNOTE_CONTEXT_CHARS));
  const blocks = parseBlocks(item8Text, options?.blockStarts ?? lineStarts(item8Text));
  const noteSpans = parseNoteSpans(blocks, item8Text.length);
  const notesStart = noteSpans[0]?.start ?? 0;
  // The fallback's passages stay under one heading, numbered or not.
  const headingStarts = [...noteSpans.map((note) => note.start), ...unnumberedHeadingStarts(blocks)]
    .filter((at) => at > notesStart).map((at) => at - notesStart);

  const results: FootnoteTopicMatch[] = [];

  for (const rule of FOOTNOTE_TOPIC_RULES) {
    const matchingNotes = noteSpans.filter((span) => rule.headingRe.test(span.heading));
    const candidates: FootnoteTopicMatch[] = [];

    for (const note of matchingNotes) {
      const noteBody = item8Text.slice(note.start, note.end);
      const hits = searchFilingPassages({
        text: noteBody,
        query: rule.query,
        // ponytail: a note's best passages for the query may hold no anchor, so read past them.
        maxResults: maxPerTopic * 10,
        contextChars,
      });
      for (const hit of hits) {
        if (![...rule.anchorRes, ...(rule.noteAnchorRes ?? [])].some((re) => re.test(hit.quote))) continue;
        const absStart = note.start + hit.startOffset;
        const absEnd = note.start + hit.endOffset;
        candidates.push({
          topic: rule.topic,
          noteHeading: note.heading,
          startOffset: absStart,
          endOffset: absEnd,
          quote: item8Text.slice(absStart, absEnd),
          matchedTerms: hit.matchedTerms,
          score: hit.score,
        });
      }
    }

    if (candidates.length === 0) {
      const fallbackHits = searchFilingPassages({
        text: item8Text.slice(notesStart),
        headingStarts,
        query: rule.query,
        maxResults: maxPerTopic * 3,
        contextChars,
      });
      for (const hit of fallbackHits) {
        if (hit.matchedTerms.length < 2) continue;
        if (!rule.anchorRes.some((re) => re.test(hit.quote))) continue;
        if (!hasTermOutsideAnchors(hit.quote, rule.anchorRes, rule.query)) continue;
        const absStart = notesStart + hit.startOffset;
        const absEnd = notesStart + hit.endOffset;
        const enclosingNote = noteSpans.find((n) => absStart >= n.start && absStart < n.end);
        candidates.push({
          topic: rule.topic,
          noteHeading: enclosingNote?.heading ?? null,
          startOffset: absStart,
          endOffset: absEnd,
          quote: item8Text.slice(absStart, absEnd),
          matchedTerms: hit.matchedTerms,
          score: hit.score,
        });
      }
    }

    candidates.sort((a, b) => (b.score - a.score) || (a.startOffset - b.startOffset));
    for (const chosen of candidates.slice(0, maxPerTopic)) {
      results.push(chosen);
    }
  }

  return results;
}

type PreparedRiskParagraph = Readonly<{
  diff: ParagraphDiff;
  normalizedFull: string;
  contentStemToWord: ReadonlyMap<string, string>;
  contentStems: ReadonlySet<string>;
  numberTokens: ReadonlySet<string>;
}>;

const BARE_RISK_HEADING_RE = /^(?:part\s+[iv]+\s*[-–—.:]?\s*)?[il]tems?\s*(?:no\.?\s*)?1a\.?\s*[-–—.:]?\s*risk\s+factors\.?$/i;
const BARE_PAGE_OR_TOC_RE = /^(?:(?:page\s+)?\d{1,3}|table\s+of\s+contents)$/i;

// A section's paragraphs are its blocks when their edges are given, else its
// lines, else (a section read as one line) its sentences and bullets.
function segmentRiskParagraphs(source: RiskFactorsText): PreparedRiskParagraph[] {
  const sourceText = typeof source === "string" ? source : source.text;
  const rawSpans: Array<{ start: number; end: number }> = [];

  if (typeof source !== "string") {
    const cuts = [...new Set([0, sourceText.length, ...source.edges])].filter((at) => at >= 0 && at <= sourceText.length).sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) rawSpans.push({ start: cuts[i]!, end: cuts[i + 1]! });
  } else if (sourceText.includes("\n")) {
    let cursor = 0;
    for (const match of sourceText.matchAll(/\r?\n(?:\s*\r?\n)*/g)) {
      rawSpans.push({ start: cursor, end: match.index });
      cursor = match.index + match[0].length;
    }
    rawSpans.push({ start: cursor, end: sourceText.length });
  } else {
    const leadingHeading = /^(?:part\s+[iv]+\s*[-–—.:]?\s*)?[il]tems?\s*(?:no\.?\s*)?1a\.?\s*[-–—.:]?\s*risk\s+factors[\s.:\-–—]*/i.exec(sourceText);
    const bodyStart = leadingHeading !== null ? leadingHeading[0].length : 0;
    const cutSet = new Set<number>([bodyStart, sourceText.length]);
    for (const at of sentenceStarts(sourceText)) {
      if (at >= bodyStart) cutSet.add(at);
    }
    for (const bullet of sourceText.matchAll(/•\s+/g)) {
      if (bullet.index >= bodyStart) cutSet.add(bullet.index);
    }
    const cuts = [...cutSet].sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) {
      rawSpans.push({ start: cuts[i]!, end: cuts[i + 1]! });
    }
  }

  const prepared: PreparedRiskParagraph[] = [];
  for (const span of rawSpans) {
    const { start, end } = trimOffsets(sourceText, span.start, span.end);
    if (end <= start) continue;
    const text = sourceText.slice(start, end);
    if (BARE_RISK_HEADING_RE.test(text) || BARE_PAGE_OR_TOC_RE.test(text)) continue;

    const allWords: string[] = [];
    const contentStemToWord = new Map<string, string>();
    const allStemToWord = new Map<string, string>();
    const numberTokens = new Set<string>();

    for (const match of text.matchAll(TOKEN_RE)) {
      const lower = match[0].toLowerCase();
      allWords.push(lower);
      if (/\d/.test(lower)) {
        numberTokens.add(lower);
      }
      const stem = stemToken(lower);
      if (!allStemToWord.has(stem)) allStemToWord.set(stem, lower);
      if (!RISK_BOILERPLATE_WORDS.has(lower) && (lower.length >= 2 || /\d/.test(lower))) {
        if (!contentStemToWord.has(stem)) {
          contentStemToWord.set(stem, lower);
        }
      }
    }

    if (allWords.length === 0) continue;
    const effectiveMap = contentStemToWord.size >= 3 ? contentStemToWord : allStemToWord;
    const paragraphIndex = prepared.length;

    prepared.push({
      diff: {
        paragraphIndex,
        startOffset: start,
        endOffset: end,
        text,
      },
      normalizedFull: allWords.join(" "),
      contentStemToWord: effectiveMap,
      contentStems: new Set(effectiveMap.keys()),
      numberTokens,
    });
  }

  return prepared;
}

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

// Jaccard similarity of two paragraphs' content-word stems, capped below
// unchanged when their numbers differ.
function computeParagraphSimilarity(
  prior: PreparedRiskParagraph,
  current: PreparedRiskParagraph,
  unchangedThreshold: number,
): number {
  if (prior.normalizedFull === current.normalizedFull) return 1;
  let shared = 0;
  for (const stem of prior.contentStems) if (current.contentStems.has(stem)) shared++;
  const union = prior.contentStems.size + current.contentStems.size - shared;
  if (union === 0) return 0;
  let sim = shared / union;
  if (!setsEqual(prior.numberTokens, current.numberTokens)) sim = Math.min(sim, unchangedThreshold - 0.01);
  return Math.round(sim * 1_000_000) / 1_000_000;
}

// Paragraph-level diff of two Risk Factors sections. Identical paragraphs
// (same words in order) pair first, then the rest pair greedily by the Jaccard
// similarity of their content-word stems, boilerplate ("adversely affect our
// business") left out so it cannot pair unrelated risks. A pair at or above `unchangedThreshold` with the same
// numbers is unchanged; a changed number always marks it changed. Pairs below
// `matchThreshold` stay apart, as one removed and one added.
export function diffRiskFactors(
  priorRiskText: RiskFactorsText,
  currentRiskText: RiskFactorsText,
  options?: DiffRiskFactorsOptions,
): RiskFactorDiffResult {
  const matchThreshold = options?.matchThreshold ?? DEFAULT_RISK_MATCH_THRESHOLD;
  const unchangedThreshold = options?.unchangedThreshold ?? DEFAULT_RISK_UNCHANGED_THRESHOLD;

  const priorParagraphs = segmentRiskParagraphs(priorRiskText);
  const currentParagraphs = segmentRiskParagraphs(currentRiskText);

  if (priorParagraphs.length === 0 && currentParagraphs.length === 0) {
    return { added: [], removed: [], materiallyChanged: [], unchangedCount: 0 };
  }

  const matchedPrior = new Set<number>();
  const matchedCurrent = new Set<number>();
  let unchangedCount = 0;

  for (let c = 0; c < currentParagraphs.length; c++) {
    const curr = currentParagraphs[c]!;
    let bestPrior = -1;
    let bestDist = Infinity;
    for (let p = 0; p < priorParagraphs.length; p++) {
      if (matchedPrior.has(p)) continue;
      if (priorParagraphs[p]!.normalizedFull === curr.normalizedFull) {
        const dist = Math.abs(p - c);
        if (dist < bestDist) {
          bestDist = dist;
          bestPrior = p;
        }
      }
    }
    if (bestPrior >= 0) {
      matchedPrior.add(bestPrior);
      matchedCurrent.add(c);
      unchangedCount++;
    }
  }

  type CandidatePair = { p: number; c: number; similarity: number };
  const candidatePairs: CandidatePair[] = [];
  for (let p = 0; p < priorParagraphs.length; p++) {
    if (matchedPrior.has(p)) continue;
    for (let c = 0; c < currentParagraphs.length; c++) {
      if (matchedCurrent.has(c)) continue;
      const similarity = computeParagraphSimilarity(
        priorParagraphs[p]!,
        currentParagraphs[c]!,
        unchangedThreshold,
      );
      if (similarity >= matchThreshold) {
        candidatePairs.push({ p, c, similarity });
      }
    }
  }

  candidatePairs.sort(
    (a, b) =>
      (b.similarity - a.similarity) ||
      (Math.abs(a.p - a.c) - Math.abs(b.p - b.c)) ||
      (a.p - b.p) ||
      (a.c - b.c),
  );

  const materiallyChanged: ChangedParagraphDiff[] = [];
  for (const pair of candidatePairs) {
    if (matchedPrior.has(pair.p) || matchedCurrent.has(pair.c)) continue;
    matchedPrior.add(pair.p);
    matchedCurrent.add(pair.c);

    const priorP = priorParagraphs[pair.p]!;
    const currP = currentParagraphs[pair.c]!;
    if (pair.similarity >= unchangedThreshold && setsEqual(priorP.numberTokens, currP.numberTokens)) {
      unchangedCount++;
      continue;
    }

    const addedTerms: string[] = [];
    for (const [stem, word] of currP.contentStemToWord.entries()) {
      if (!priorP.contentStems.has(stem)) addedTerms.push(word);
    }
    const removedTerms: string[] = [];
    for (const [stem, word] of priorP.contentStemToWord.entries()) {
      if (!currP.contentStems.has(stem)) removedTerms.push(word);
    }

    materiallyChanged.push({
      prior: priorP.diff,
      current: currP.diff,
      similarity: pair.similarity,
      addedTerms,
      removedTerms,
    });
  }

  materiallyChanged.sort((a, b) => a.current.paragraphIndex - b.current.paragraphIndex);

  const removed: ParagraphDiff[] = [];
  for (let p = 0; p < priorParagraphs.length; p++) {
    if (!matchedPrior.has(p)) removed.push(priorParagraphs[p]!.diff);
  }

  const added: ParagraphDiff[] = [];
  for (let c = 0; c < currentParagraphs.length; c++) {
    if (!matchedCurrent.has(c)) added.push(currentParagraphs[c]!.diff);
  }

  return {
    added,
    removed,
    materiallyChanged,
    unchangedCount,
  };
}
