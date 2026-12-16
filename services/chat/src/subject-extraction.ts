import { INCOME_ITEMS, PERIOD_FIELDS, PROPOSABLE_METRICS, SCOPE_FACETS } from "./research-scope.ts";

// The chat UI sends the user's message but no explicit subject, and the resolver
// only matches bare identifiers ("MU"), not sentences ("tell me about MU"). The
// coordinator tries the whole message first (a bare ticker, name, or theme),
// then every ticker-like token it mentions.
//
// TICKER_TOKEN is deliberately STRICTER than the resolver's own notion of a
// ticker (normalize.ts treats any whitespace-free token as a candidate and
// uppercases it). We require 1-5 already-uppercase ASCII letters because the
// resolver's permissiveness is the wrong default for prose: lowercase words like
// "is"/"a" would resolve to single-letter tickers and mis-ground the turn. The
// tradeoff is that this heuristic does NOT recognise lowercase tickers ("mu"),
// symbols with dots/digits or share-class suffixes ("BRK.B"), or names ("Micron")
// — those reach the resolver via the whole-message attempt, and a name written
// with a capital after a message's first word as a name (subjectMentionsIn).
const TICKER_TOKEN = /^[A-Z]{1,5}$/;

// Finance and calendar acronyms that are written in capitals but never name a
// company in a financial request ("EPS for AAPL in FY2023").
const NON_SUBJECT_TOKENS = new Set([
  "A", "I", "H", "Q", "AND", "OR", "VS", "FY", "TTM", "LTM", "YTD", "YOY", "QOQ",
  "EPS", "USD", "GAAP", "SEC", "CEO", "CFO", "IPO", "ETF", "PE",
]);

/**
 * Every company a multi-subject request names, in the order written. A
 * comparison must cover each one or ask about it — never silently drop one —
 * so this returns all ticker-like mentions.
 */
export function extractSubjectMentions(text: string | null | undefined): string[] {
  return subjectMentionsIn(text).flatMap((mention) => (mention.name ? [] : [mention.text]));
}

// A word written with a capital and in lower case after it ("Apple", "McDonald").
const NAME_WORD = /^\p{Lu}\p{L}*\p{Ll}\p{L}*$/u;

// Days and months date a question, though a company goes by one ("on Monday" is not Monday.com).
const CALENDAR_WORDS = new Set([
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
]);

/**
 * Every ticker-like token and every name a message writes, in the order
 * written, but one written only inside a metric's or facet's name ("FREE CASH
 * FLOW"). A name is a run of capitalized words ("Texas Instruments") after
 * the message's first word, which a capital marks by grammar alone: "Hello"
 * opening a message is not Hello Group (#668), but "how is Apple doing" names
 * Apple. A word in capitals is a ticker's, not a name's.
 */
export function subjectMentionsIn(text: string | null | undefined): Array<{ text: string; name: boolean }> {
  const named = companyNameIn(text ?? "");
  return writtenMentions(text).filter((mention) => named(mention.text, { capital: mention.name }));
}

function writtenMentions(text: string | null | undefined): Array<{ text: string; name: boolean }> {
  const mentions: Array<{ text: string; name: boolean }> = [];
  const add = (mention: string, name: boolean) => {
    if (!mentions.some((seen) => seen.text === mention)) mentions.push({ text: mention, name });
  };
  let run: string[] = [];
  const endRun = () => {
    if (run.length > 0) add(run.join(" "), true);
    run = [];
  };
  let opening = true;
  // A benchmark index is not a company: "S&P" would split into "S" and "P", and
  // "DOW JONES" into Dow Inc. and "JONES" (#206). Nor is "P/E" two (#444), or
  // an SEC form one (#852).
  const prose = (text ?? "").replace(new RegExp(BENCHMARK.source, "gi"), " ").replace(/\bP\/E\b/giu, " ").replace(SEC_FORM, " ");
  for (const written of prose.split(/\s+/u)) {
    const word = written.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/u, "");
    if (!NAME_WORD.test(word) || CALENDAR_WORDS.has(word)) {
      endRun();
      for (const token of written.split(/[^A-Za-z]+/)) {
        if (TICKER_TOKEN.test(token) && !NON_SUBJECT_TOKENS.has(token)) add(token, false);
      }
    } else if (!opening) {
      run.push(word);
    }
    // Punctuation or a possessive after a word ends a name ("Apple, Microsoft", "Apple's CEO").
    if (!written.endsWith(word)) endRun();
    if (word.length > 0) opening = false;
  }
  endRun();
  return mentions;
}

// Whether a question writes a name as a company's: as whole words (wordsOf),
// at least once outside a phrase of research-scope.ts's closed catalogs or a
// figure's abbreviation ("CASH" of "FREE CASH FLOW" is the metric, "D" of "D&A"
// the figure), and, with capital, with a capital letter in its first word as
// written ("eBay", not "it"). Without capital, a name no word matches is kept:
// nothing shows it is a metric's.
function companyNameIn(question: string): (name: string, options?: { capital?: boolean }) => boolean {
  const written = wordsOf(question);
  const lower = written.map((word) => word.toLowerCase());
  const inCatalog = lower.map(() => false);
  for (const phrase of CATALOG_PHRASES) {
    for (const start of runsOf(phrase, lower)) phrase.forEach((_, offset) => inCatalog[start + offset] = true);
  }
  return (name, { capital = false } = {}) => {
    const words = wordsOf(name).map((word) => word.toLowerCase());
    const runs = runsOf(words, lower);
    if (!capital && runs.length === 0) return words.length > 0;
    return words.length > 0 && runs.some((start) =>
      (!capital || /\p{Lu}/u.test(written[start]!)) && words.some((_, offset) => !inCatalog[start + offset]));
  };
}

// A text's words: its runs of letters, split where writtenMentions splits a
// ticker, so a term written as one ("D&A", "EV/FCF") is matched over the very
// words its tickers come from (#507).
function wordsOf(text: string): string[] {
  return text.split(/[^\p{L}]+/u).filter(Boolean);
}

// Where the words run, in order, through the question's words.
function runsOf(words: ReadonlyArray<string>, question: ReadonlyArray<string>): number[] {
  const starts: number[] = [];
  for (let start = 0; start + words.length <= question.length; start++) {
    if (words.every((word, offset) => question[start + offset] === word)) starts.push(start);
  }
  return starts;
}

// The abbreviations the dossier labels its figures with ("ROIC", "Capex / D&A",
// "EV / FCF", "reverse DCF"). A question that writes one asks for the figure, so
// a ticker it spells (FCF, or D of D&A) names no company there (#934).
const FIGURE_ABBREVIATIONS = ["ROIC", "ROIIC", "NOPAT", "D&A", "FCF", "OCF", "SBC", "EV", "DCF"];

const CATALOG_PHRASES = [
  ...PROPOSABLE_METRICS.flatMap(({ metric_key, label }) => [metric_key, label]),
  ...SCOPE_FACETS,
  ...PERIOD_FIELDS,
  ...INCOME_ITEMS,
  ...FIGURE_ABBREVIATIONS,
].map((phrase) => wordsOf(phrase.replaceAll("_", " ")).map((word) => word.toLowerCase()));

// An SEC form a question names, which would split into a ticker: "8-K" and
// "10-K" into "K" (Kellanova), "20-F" and "13F" into "F" (Ford), "S-1" into "S".
// "Form 4" and "DEF 14A" would read as a name and a ticker.
const SEC_FORM = /\b(?:(?:Forms?\s+)?(?:(?:6|8|10|20|40)-?[KQF]|[SF]-\d{1,2}|(?:SC\s+)?13[DFG](?:-HR)?|DEF\s*14A)|Forms?\s+[345])(?:\/A)?s?\b/giu;

// A benchmark index a question names (#206). Dow Inc. alone ("DOW") is a
// company; only "Dow Jones" is the index.
export const BENCHMARK = /\b(?:benchmarks?|S&P(?:\s*500)?|Nasdaq(?:[- ]100| composite)?|Dow Jones|Russell \d{4}|(?:market |stock )?index(?:es)?)(?![\w&])/i;

// One key per company: two listings (or names) of the same issuer share it.
export function companyKey(subject: {
  subject_ref: { kind: string; id: string };
  handoff?: { context?: { issuer?: { subject_ref?: { id: string } }; listing?: { issuer_ref?: { id: string } }; instrument?: { issuer_ref?: { id: string } } } };
}): string {
  const context = subject.handoff?.context;
  const issuer = context?.issuer?.subject_ref ?? context?.listing?.issuer_ref ?? context?.instrument?.issuer_ref;
  if (issuer) return `issuer:${issuer.id}`;
  return subject.subject_ref.kind === "issuer" ? `issuer:${subject.subject_ref.id}` : `${subject.subject_ref.kind}:${subject.subject_ref.id}`;
}
