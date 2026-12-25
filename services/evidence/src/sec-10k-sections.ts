import { canonicalText } from "./canonical-text.ts";
import { blockText, type ReleaseExhibit } from "./sec-earnings-release-extraction.ts";

export const TEN_K_ITEMS = ["1", "1A"] as const;
export type TenKItem = (typeof TEN_K_ITEMS)[number];

// The items an analyst reads in a 10-K and a 10-Q, with the titles shown for them.
const TEN_K_ANALYST_TITLES = {
  "1": "Business",
  "1A": "Risk Factors",
  "7": "Management's Discussion and Analysis of Financial Condition and Results of Operations",
  "7A": "Quantitative and Qualitative Disclosures About Market Risk",
  "8": "Financial Statements and Supplementary Data",
} as const;
export type TenKAnalystItem = keyof typeof TEN_K_ANALYST_TITLES;
export const TEN_K_ANALYST_ITEMS = Object.keys(TEN_K_ANALYST_TITLES) as TenKAnalystItem[];

const TEN_Q_TITLES = {
  part1_item2: "Part I, Item 2. Management's Discussion and Analysis of Financial Condition and Results of Operations",
  part2_item1: "Part II, Item 1. Legal Proceedings",
  part2_item1a: "Part II, Item 1A. Risk Factors",
} as const;
export type TenQItem = keyof typeof TEN_Q_TITLES;
export const TEN_Q_ITEMS = Object.keys(TEN_Q_TITLES) as TenQItem[];

// Each Form 10-K item's title and the variants filers print, matched on a
// block's letters and digits in lower case, so case, spacing, punctuation and
// a word split by markup ("B usiness", "1<span>A</span>") do not matter.
const TITLES: ReadonlyArray<readonly [item: string, title: string]> = [
  ["1", "(description of)? business (and properties)?"],
  ["1A", "risk factors"],
  ["1B", "unresolved staff comments"],
  ["1C", "cybersecurity (risk management and strategy)?"],
  ["2", "(description of)? propert(y|ies)"],
  ["3", "legal proceedings"],
  ["4", "mine safety disclosures? | removed and reserved | submission of matters to a vote of security holders"],
  ["5", "market for registrants? common equity related stockholder matters (and)? issuer purchases of equity securities"],
  ["6", "reserved | selected financial data"],
  ["7", "managements discussion and analysis (of financial condition and results of operations)?"],
  ["7A", "quantitative and qualitative disclosures? about market risks?"],
  ["8", "financial statements and supplementary data"],
  ["9", "changes in and disagreements with accountants on accounting and financial disclosures?"],
  ["9A", "controls and procedures"],
  ["9B", "other information"],
  ["9C", "disclosure regarding foreign jurisdictions that prevent inspections"],
  ["10", "directors executive officers (and)? corporate governance"],
  ["11", "executive compensation"],
  ["12", "security ownership of certain beneficial owners and management and related stockholder matters"],
  ["13", "certain relationships and related transactions (and)? director independence"],
  ["14", "principal account(ant|ing) fees and services"],
  ["15", "exhibits? (and)? financial statement schedules?"],
  ["16", "form 10k summary"],
];
// "PART I ITEM 1." shares a block in some filings, some filers type "ltem",
// and some write "Item No. 1".
const PART = "(?:part[iv]+)?";
const LABEL = "[il]tems?(?:no)?";
const HEADINGS = TITLES.map(([item, title]) => ({
  item,
  // "Items 1 and 2. Business and Properties" heads Item 1, and so does "ITEM 1.
  // I Business", whose "I" is a typeset separator.
  labeled: new RegExp(`^${PART}${LABEL}${item.toLowerCase()}(?:and\\d{1,2}[a-c]?)?i?(?:${title.replace(/\s+/g, "")})`),
  bare: new RegExp(`^(?:${title.replace(/\s+/g, "")})`),
}));
const LABEL_ONLY = new RegExp(`^${PART}${LABEL}\\d{1,2}[a-c]?(?:and\\d{1,2}[a-c]?)?$`);
const PART_PREFIX = new RegExp(`^part[iv]+(?=${LABEL}\\d)`);

// A block's first letters and digits in lower case, each with its index in
// the block. The longest heading, Item 5's with "PART II", takes 104.
const HEADING_LETTERS = 200;
function letters(block: string): { key: string; at: number[] } {
  let key = "";
  const at: number[] = [];
  for (const { 0: char, index } of block.matchAll(/[a-z0-9&]/gi)) {
    if (key.length >= HEADING_LETTERS) break;
    const kept = char === "&" ? "and" : char.toLowerCase();
    key += kept;
    for (const _ of kept) at.push(index);
  }
  return { key, at };
}

// A block heads an item when it opens with the item's label and title, and
// the title ends the block or a new sentence follows it ("Item 1B.
// Unresolved Staff Comments None."). A sentence that cites the item runs on
// past the title ("Item 1A. Risk Factors, above, describes") or names no
// title ("Item 7 for details"), so it heads nothing. A note in parentheses
// may close the heading ("ITEM 1. BUSINESS (dollars in millions)"), but a
// page, bare or in parentheses, is a contents entry's ("Item 1A. Risk Factors
// 9", "Item 1A. Risk Factors (F-1)").
// A title with no label heads its item when it ends the block, or when it
// is in capitals and a full stop ends it ("RISK FACTORS. The following").
// A run-in subheading is in sentence case ("Properties. The Company owns",
// inside a Business section) or runs on ("Cybersecurity - Increased").
// ponytail: a title printed in none of TITLES' wordings heads nothing, so the
// item before it runs on to the next heading. Add the wording when a filing shows it.
const TITLE_ENDS_BLOCK = /^[\s.:\-–—\])]*$/;
const SENTENCE_FOLLOWS = /^\s*[.:\-–—]*\s+[\p{Lu}\p{N}]/u;
const RUN_IN_SENTENCE_FOLLOWS = /^\s*[.:]\s+[\p{Lu}\p{N}]/u;
// A contents page reads "9", "9-21", "F-1 - F-40" or "IV", alone or after
// "Page", "p." or "pp.", and may be in parentheses. A styled "F" reads "F -1".
// ponytail: a 10-K contents page number has at most three digits; four reads as a year ("Risk Factors 2025").
const PAGE = String.raw`(?:[a-z]\s*-\s*)?\d{1,3}|[ivx]+`;
const PAGES = String.raw`(?:(?:pages?|pp?\.)\s*)?(?:${PAGE})(?:\s*-\s*(?:${PAGE}))?`;
const HEADING_NOTE = new RegExp(String.raw`^\s*\((?!\s*(?:(?:pages?|pp?\.?)\s*)?\d|\s*${PAGES}\s*\))[^)]*\)`, "i");
const CONTENTS_PAGE = new RegExp(String.raw`^[\s.:-]*(?:${PAGES}|\(\s*${PAGES}\s*\))\s*$`, "i");
function headedItem(block: string): Heading | null {
  const { key, at } = letters(block);
  for (const { item, labeled, bare } of HEADINGS) {
    const label = labeled.exec(key);
    const heading = label ?? bare.exec(key);
    if (heading === null) continue;
    const titleEnd = at[heading[0].length - 1]! + 1;
    const after = block.slice(titleEnd).replace(HEADING_NOTE, "");
    if (CONTENTS_PAGE.test(after)) return null;
    const runIn = label !== null
      ? SENTENCE_FOLLOWS.test(after)
      : !/\p{Ll}/u.test(block.slice(0, titleEnd)) && RUN_IN_SENTENCE_FOLLOWS.test(after);
    if (!TITLE_ENDS_BLOCK.test(after) && !runIn) return null;
    return { item, at: at[label === null ? 0 : PART_PREFIX.exec(key)?.[0].length ?? 0]!, labeled: label !== null };
  }
  return null;
}

// A 10-Q's items, each by its Part and title, since Part I and Part II both
// number from Item 1. The Part may share the heading's block ("PART II -
// OTHER INFORMATION Item 1. Legal Proceedings") or head a block of its own,
// which ends the item before it, as "SIGNATURES" ends the last. Commas drop
// out of the matched letters, so "Securities, Use of Proceeds, and Issuer
// Purchases" reads with its "and"s optional.
const PART_I = "(?:parti(?:financialinformation)?)?";
const PART_II = "(?:partii(?:otherinformation)?)?";
const TEN_Q_HEADINGS = ([
  ["part1_item1", PART_I, "1", "(?:unaudited)?(?:condensed)?(?:consolidated)?financialstatements(?:and(?:notes|supplementarydata)|unaudited)?"],
  ["part1_item2", PART_I, "2", "managementsdiscussionandanalysis(?:offinancialconditionandresultsofoperations)?"],
  ["part1_item3", PART_I, "3", "quantitativeandqualitativedisclosures?aboutmarketrisks?"],
  ["part1_item4", PART_I, "4", "controlsandprocedures"],
  ["part2_item1", PART_II, "1", "legalproceedings"],
  ["part2_item1a", PART_II, "1a", "riskfactors"],
  ["part2_item2", PART_II, "2", "(?:unregisteredsalesofequitysecurities(?:(?:and)?useofproceeds)?(?:(?:and)?issuerpurchasesofequitysecurities)?|issuerpurchasesofequitysecurities)"],
  ["part2_item3", PART_II, "3", "defaultsuponseniorsecurities"],
  ["part2_item4", PART_II, "4", "(?:minesafetydisclosures?|removedandreserved)"],
  ["part2_item5", PART_II, "5", "otherinformation"],
  ["part2_item6", PART_II, "6", "exhibits?(?:andfinancialstatementschedules?)?"],
] as const).map(([item, part, number, title]) => ({
  item,
  part: new RegExp(`^${part}(?=${LABEL}\\d)`),
  labeled: new RegExp(`^${part}${LABEL}${number}i?(?:${title})`),
}));
const TEN_Q_DIVISION = /^(?:partii(?:otherinformation)?|signatures?)$/;
const DIVISION = "division";

function headedTenQItem(block: string): Heading | null {
  const { key, at } = letters(block);
  if (block.length <= 60 && TEN_Q_DIVISION.test(key)) return { item: DIVISION, at: at[0]!, labeled: true };
  for (const { item, part, labeled } of TEN_Q_HEADINGS) {
    const heading = labeled.exec(key);
    if (heading === null) continue;
    const after = block.slice(at[heading[0].length - 1]! + 1).replace(HEADING_NOTE, "");
    if (CONTENTS_PAGE.test(after) || (!TITLE_ENDS_BLOCK.test(after) && !SENTENCE_FOLLOWS.test(after))) return null;
    return { item, at: at[part.exec(key)?.[0].length ?? 0]!, labeled: true };
  }
  return null;
}

// An HTML list item is one block, its bullet the browser's: a paragraph
// inside it is no item of its own. ponytail: a nested list merges into its
// parent item.
const LIST_ITEM = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
const listItemBlock = (_: string, inner: string) => `<br><li>• ${inner.replace(/<\/?(?:p|div|br)\b[^>]*>/gi, " ")}</li>`;
// A table row is a contents entry ("Item 1A. | Risk Factors | 9") when its
// cells but the last head an item and, with the last cell's page, head
// nothing. It is read as one block, so it heads nothing. Any other row keeps
// its blocks: quotes start and end at them, and a layout row whose heading a
// sentence follows ("Item 1. Business | Our company... | 12") keeps its
// headings. A page footer's number under a real heading sits in a row of its
// own. HTML may leave </tr> and </td> unwritten, so a row ends at the next row
// or table tag. The pattern steps a run of text at a time, since a step per
// character overflows V8's stack on a row that holds a whole filing.
const TABLE_ROW = /<tr\b[^>]*>[^<]*(?:<(?!\/?(?:tr|table)\b)[^<]*)*/gi;
const contentsRowBlock = (heads: HeadingReader) => (row: string): string => {
  const cells = row.split(/<t[dh]\b[^>]*>/i).map(canonicalText).filter((cell) => cell !== "");
  const page = cells.pop() ?? "";
  const title = cells.join(" ");
  const entry = CONTENTS_PAGE.test(page) && heads(title) !== null && heads(`${title} ${page}`) === null;
  return entry ? `<br>${row.replace(/<[^>]*>/g, " ")}<br>` : row;
};

export type TenKSection = ReleaseExhibit & { type: TenKItem };
export type SectionNotFound<Item extends string = TenKItem> = { type: Item; error: "section_not_found" };
// A section with its title and its span in the filing's text.
export type FilingSection<Item extends string> = ReleaseExhibit & { type: Item; title: string; startOffset: number; endOffset: number };
type Heading = { at: number; item: string; labeled: boolean };
type HeadingReader = (block: string) => Heading | null;
type Span = { start: number; end: number };
type HeadedText = { text: string; edges: number[]; headings: Heading[] };
const MIN_ITEM_BODY_CHARS = 1_000;
// ponytail: an unlabeled item ends at another item's title, so a subheading
// printed as one (Cardinal Health's "Other Information" inside its Business)
// ends the item early, and an item that runs on through sections no Form 10-K
// title names (Citi's Risk Factors into Sustainability) is not found. The
// longest real one seen is 105,000 characters. In the filings seen, neither the
// Form's order, the contents' order, nor capitals tell such a subheading from an
// item heading. Its typeset style would, if blockText kept it.
const MAX_UNLABELED_ITEM_CHARS = 300_000;
// A 10-Q's MD&A runs pages; its Part II items may be a sentence ("There have
// been no material changes to our risk factors."). One that reads "None." is
// not found.
const TEN_Q_MIN_CHARS: Readonly<Record<TenQItem, number>> = { part1_item2: 400, part2_item1: 80, part2_item1a: 80 };

function headedText(html: string, heads: HeadingReader): HeadedText {
  const { text, edges } = blockText(html.replace(LIST_ITEM, listItemBlock).replace(TABLE_ROW, contentsRowBlock(heads)));
  const sorted = [...edges].sort((a, b) => a - b);
  const blockEnd = (n: number) => sorted[n + 1] ?? text.length;
  const headings: Heading[] = [];
  for (const [n, start] of sorted.entries()) {
    const block = text.slice(start, blockEnd(n));
    // A label alone in its block (a table cell) takes the next block's title.
    const heading = heads(LABEL_ONLY.test(letters(block).key) ? text.slice(start, blockEnd(n + 2)) : block);
    if (heading !== null) headings.push({ ...heading, at: start + heading.at });
  }
  return { text, edges: sorted, headings };
}

// An item runs from its heading to the next heading of another item, so a
// page header that repeats its own heading stays inside it. A repeat closer
// than an item body restarts it, as after a table of contents written as one
// block. Of an item's headings, the one with the longest span is the item,
// since the table of contents' entry spans one line.
function longestHeadedSpan(item: string, headings: ReadonlyArray<Heading>, textLength: number, minChars: number, maxChars: number): Span | null {
  let best: Span | null = null;
  for (const [n, heading] of headings.entries()) {
    if (heading.item !== item) continue;
    let next = n + 1;
    while (headings[next]?.item === item && headings[next]!.at - heading.at >= minChars) next++;
    const end = headings[next]?.at ?? textLength;
    if (best === null || end - heading.at > best.end - best.start) best = { start: heading.at, end };
  }
  const chars = best === null ? 0 : best.end - best.start;
  return best === null || chars < minChars || chars > maxChars ? null : best;
}

// A 10-K that heads none of the wanted items by label (an annual report's
// order, with the labels only in a cross-reference index) is read by its
// titles alone.
// ponytail: a heading inside a block ("Employees: 100. Item 1A. Risk
// Factors") heads nothing, so that 10-K's Item 1 runs through its Item 1A.
function tenKItemSpans<Item extends string>(headed: HeadedText, items: ReadonlyArray<Item>): Record<Item, Span | null> {
  const spans = (headings: Heading[], maxChars: number) => Object.fromEntries(items.map((item) =>
    [item, longestHeadedSpan(item, headings, headed.text.length, MIN_ITEM_BODY_CHARS, maxChars)])) as Record<Item, Span | null>;
  const byLabel = spans(headed.headings.filter((heading) => heading.labeled), Infinity);
  return items.some((item) => byLabel[item] !== null) ? byLabel : spans(headed.headings, MAX_UNLABELED_ITEM_CHARS);
}

function sectionText({ text, edges }: HeadedText, { start, end }: Span): Omit<ReleaseExhibit, "type"> {
  const section = text.slice(start, end).trimEnd();
  return { text: section, edges: new Set([0, ...edges.filter((at) => at >= start && at - start <= section.length).map((at) => at - start)]) };
}

function filingSection<Item extends string>(headed: HeadedText, item: Item, title: string, span: Span | null): FilingSection<Item> | SectionNotFound<Item> {
  if (span === null) return { type: item, error: "section_not_found" };
  const section = sectionText(headed, span);
  return { type: item, title, ...section, startOffset: span.start, endOffset: span.start + section.text.length };
}

export function tenKSections(html: string): Record<TenKItem, TenKSection | SectionNotFound> {
  const headed = headedText(html, headedItem);
  const spans = tenKItemSpans(headed, TEN_K_ITEMS);
  const section = (item: TenKItem): TenKSection | SectionNotFound =>
    spans[item] === null ? { type: item, error: "section_not_found" } : { type: item, ...sectionText(headed, spans[item]) };
  return { "1": section("1"), "1A": section("1A") };
}

// Items 1, 1A, 7, 7A and 8 of a 10-K. An Item 8 that only points elsewhere
// ("The information required by this item is included in Item 15") is read
// where its statements are printed.
export function tenKAnalystSections(html: string): { [Item in TenKAnalystItem]: FilingSection<Item> | SectionNotFound<Item> } {
  const headed = headedText(html, headedItem);
  const spans = tenKItemSpans(headed, TEN_K_ANALYST_ITEMS);
  spans["8"] ??= financialStatementsSpan(headed);
  const section = <Item extends TenKAnalystItem>(item: Item) => filingSection(headed, item, TEN_K_ANALYST_TITLES[item], spans[item]);
  return { "1": section("1"), "1A": section("1A"), "7": section("7"), "7A": section("7A"), "8": section("8") };
}

// Part I Item 2 (MD&A) and Part II Items 1 and 1A of a 10-Q.
export function tenQSections(html: string): { [Item in TenQItem]: FilingSection<Item> | SectionNotFound<Item> } {
  const headed = headedText(html, headedTenQItem);
  const section = <Item extends TenQItem>(item: Item) => filingSection(headed, item, TEN_Q_TITLES[item],
    longestHeadedSpan(item, headed.headings, headed.text.length, TEN_Q_MIN_CHARS[item], Infinity));
  return { part1_item2: section("part1_item2"), part2_item1: section("part2_item1"), part2_item1a: section("part2_item1a") };
}

// Statements printed after Item 8 (NVIDIA prints them under Item 15) start at
// the auditor's report or the notes' heading in a block of their own, and end
// at the exhibit index, Item 16 or the signatures. An index of the statements
// prints their titles too, each with its page in the same block or the next
// ("Report of Independent Registered Public Accounting Firm (PCAOB ID: 238 )" then "49").
// ponytail: statements printed before the Item 8 heading are not found.
const STATEMENTS_START = /^(?:Report of Independent Registered Public Accounting Firm|Notes to (?:the )?Consolidated Financial Statements)/i;
const STATEMENTS_END = /^(?:Exhibit Index|Index to Exhibits|(?:Part\s+IV\s+)?[il]tems?\s*16\b|Signatures?\b)/i;
function financialStatementsSpan({ text, edges, headings }: HeadedText): Span | null {
  const after = headings.find((heading) => heading.labeled && heading.item === "8")?.at ?? 0;
  const blocks = edges.map((start, n) => ({ start, block: text.slice(start, edges[n + 1] ?? text.length).trim() })).filter(({ block }) => block !== "");
  const start = blocks.find(({ start, block }, n) => {
    if (start <= after || block.length > 140) return false;
    const title = STATEMENTS_START.exec(block);
    return title !== null && !CONTENTS_PAGE.test(block.slice(title[0].length).replace(HEADING_NOTE, "")) && !CONTENTS_PAGE.test(blocks[n + 1]?.block ?? "");
  })?.start;
  if (start === undefined) return null;
  const end = blocks.find((entry) => entry.start > start + MIN_ITEM_BODY_CHARS && entry.block.length <= 80 && STATEMENTS_END.test(entry.block))?.start ?? text.length;
  return end - start >= MIN_ITEM_BODY_CHARS ? { start, end } : null;
}
