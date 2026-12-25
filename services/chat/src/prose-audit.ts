// The answer's figures that no check backs (#915, #918), read with no model call: a figure
// written without a tag that nothing the model read states, a tag beside a figure the
// dossier does not hold, a correction that changed a figure's unit, a tag whose sentence
// gives its figure to another company, and a quarter's figure called trailing or annual.
// It reads prose with regexes, so a change here moves the readings in
// test/prose-audit-corpus.txt (CLAUDE.md, "prose read by regex or keyword rules").

import { enumerateNumerals, type Numeral } from "../../financial-core/src/figure-numerals.ts";
import type { BoundFigure, CitationWarning } from "./citation-resolver.ts";
import type { DossierEntry, TurnDossier } from "./dossier.ts";

export type AuditFailure = Readonly<{
  kind: "untagged_figure" | "unknown_tag" | "unit_changed" | "material_figure_mismatch" | "cross_company_tag" | "period_kind_mismatch";
  figure: string;
  detail: string;
}>;

type Kind = "percent" | "multiple" | "amount";
// Each kind's absolute values, sorted, each with half its last written digit, and the largest such half.
type Known = Readonly<{ values: ReadonlyArray<readonly [value: number, half: number]>; widest: number }>;
export type KnownFigures = Readonly<Record<Kind, Known>>;

export type AuditInput = Readonly<{
  markdown: string;
  dossier: TurnDossier;
  resolved: Readonly<{ figures: ReadonlyArray<BoundFigure>; warnings: ReadonlyArray<CitationWarning> }>;
  known: KnownFigures;
}>;

const kindOf = (numeral: Numeral): Kind | null =>
  numeral.unit === "percent" || numeral.unit === "points" || numeral.unit === "bps" ? "percent"
    : numeral.unit === "multiple" ? "multiple"
      : numeral.unit === "amount" ? "amount" : null;
const bps = (numeral: Numeral) => (numeral.unit === "bps" ? 100 : 1);

// Identifiers whose embedded digits are never financial figures: URLs, UUIDs, SEC accessions,
// and hex hashes (8+ lowercase hex chars containing both digits and a-f, excluding bare "<digits>b").
const NON_FIGURE_URLS_AND_UUIDS = /https?:\/\/[^\s"'<>)]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b\d{10}-\d{2}-\d{6}\b/giu;
const NON_FIGURE_HEX_DIGESTS = /(?:sha256:)?\b(?!(?:\d+b)\b)(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{8,}\b/gu;

// Every figure in the texts the model read this turn (its dossier, the conversation, and tool
// call arguments and results). A figure stated there was not made up, whatever it is.
export function knownFigures(texts: ReadonlyArray<string>): KnownFigures {
  const lists: Record<Kind, Array<readonly [number, number]>> = { percent: [], multiple: [], amount: [] };
  for (const numeral of texts.flatMap((text) => enumerateNumerals(text.replace(NON_FIGURE_URLS_AND_UUIDS, " ").replace(NON_FIGURE_HEX_DIGESTS, " ")))) {
    const kind = kindOf(numeral);
    if (kind === null) continue;
    const value = Math.abs(numeral.value) / bps(numeral);
    const half = numeral.place / bps(numeral) / 2;
    lists[kind].push([value, half]);
    // A fraction a tool takes or returns ("required_return": 0.12) is a percent written out.
    if (kind === "amount" && value > 0 && value < 1) lists.percent.push([value * 100, half * 100]);
  }
  const known = (values: Array<readonly [number, number]>): Known => ({
    values: values.sort((a, b) => a[0] - b[0]),
    widest: values.reduce((widest, [, half]) => Math.max(widest, half), 0),
  });
  return { percent: known(lists.percent), multiple: known(lists.multiple), amount: known(lists.amount) };
}

// Whether a known value states this numeral: the range its rounding allows (a writer rounds
// "$209.91B" to "$210B") meets the range the known value's last digit allows ("1.45%" for 1.449%
// is a "1.4%" too).
function isKnown(numeral: Numeral, known: KnownFigures): boolean {
  const kind = kindOf(numeral)!;
  const value = Math.abs(numeral.value) / bps(numeral);
  const half = numeral.step / bps(numeral) / 2;
  // A multiple is often given bare ("exit_multiples": [20]).
  return (kind === "multiple" ? [known.multiple, known.amount] : [known[kind]]).some(({ values, widest }) => {
    let low = 0;
    let high = values.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (values[mid]![0] < value - half - widest) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < values.length && values[i]![0] <= value + half + widest; i += 1) {
      if (Math.abs(values[i]![0] - value) <= (half + values[i]![1]) * (1 + 1e-9)) return true;
    }
    return false;
  });
}

// A figure a sentence states as a fact: a currency or scaled amount, a percent, points or a multiple.
const material = (numeral: Numeral) =>
  numeral.unit === "percent" || numeral.unit === "points" || numeral.unit === "bps" || numeral.unit === "multiple"
  || (numeral.unit === "amount" && (numeral.currency !== undefined || numeral.scaled));

// Where each clause and sentence starts, to find the one an offset sits in.
const CLAUSE_BREAK = /[\n;|]|[.!?:,](?=[\s*_])/gu;
const SENTENCE_BREAK = /\n|[.!?](?=\s)/gu;
const startsOf = (text: string, breaks: RegExp) => [0, ...[...text.matchAll(breaks)].map((match) => match.index + match[0].length)];
function startBefore(starts: ReadonlyArray<number>, index: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid]! <= index) low = mid;
    else high = mid - 1;
  }
  return starts[low]!;
}

// A threshold a rule or falsifier sets ("stays above 70%", "below $150"), or a value only
// approached ("near the recent 45%").
const THRESHOLD = /(?:\b(?:above|below|under|over|beyond|exceed(?:s|ed|ing)?|surpass(?:es|ing)?|at least|at most|(?:more|less|fewer|greater|higher|lower) than|toward(?:s)?|north of|south of|beneath|near)\s+(?:(?:the|a|an|its|roughly|about|recent|latest|current)\s+){0,2}|[<>≤≥]\s*)$/iu;
// A condition the figure sits in: a decision rule, a falsifier or a hypothetical.
const CONDITION = /\b(?:if|unless|once|until|assuming|suppose|provided)\b/iu;
const FALSIFIER_LINE = /falsif|kill[- ]switch|thesis breaks|would (?:break|prove|change|falsify|disprove)|disprove/iu;
// A figure the writer says it worked out itself, as the instructions ask an inference to be labelled.
const OWN_CALCULATION = /\b(?:my (?:own )?(?:calculation|arithmetic|math|sums?|estimate|computation)s?|I (?:get|calculate|compute|estimate|derive)|myself)\b/iu;
// An input to a scenario ("At 12% required return, 10% growth and 20x exit").
const ASSUMPTION_OPENER = /\b(?:at|assum\w*|using|under|given|suppose)\b/iu;
const ASSUMPTION_NOUN = /^\s*(?:a\s+year\s+)?(?:required return|hurdle|discount rate|cost of (?:capital|equity)|exit|terminal|(?:annual |yearly |FCF |revenue )?growth|WACC|share (?:change|dilution)|dilution)/iu;

const LEAD_LABEL = /^\s*(?:[-*+]|\d+[.)])?\s*(\*\*[^*\n]+\*\*)/u;
const TAGS = /\[\s*([FDCP]\d+(?:\s*,\s*[FDCP]\d+)*)\s*\]/gu;
const EMPHASIS_ONLY = /^[\s*_`]*$/u;

// ---------------------------------------------------------------------------
// Whose figure, and over what period, the words right before a tagged figure say

// Upper-case words that name no company, though one may own a figure ("FCF margin", "ASIC revenue").
const ACRONYMS = new Set([
  "AI", "API", "AR", "ARPU", "ARR", "ASIC", "ASP", "AUM", "CAC", "CAGR", "CAPEX", "CEO", "CFO", "COGS", "CPU", "CUDA", "DCF", "DC", "DRAM",
  "EBIT", "EBITDA", "EPS", "ETF", "EU", "EV", "FCF", "FPGA", "FX", "FY", "GAAP", "GM", "GMV", "GPU", "HBM", "HPC", "IP", "IPO", "IR", "IRR",
  "IT", "LLM", "LTM", "ML", "NAND", "NAV", "NI", "NIM", "NOPAT", "NPV", "NRR", "NTM", "OCF", "OEM", "OI", "OM", "OPEX", "OS", "PC", "PE",
  "PEG", "QOQ", "QTD", "ROA", "ROCE", "ROE", "ROI", "ROIC", "ROIIC", "RPO", "SBC", "SEC", "SG", "SOC", "SSD", "TAM", "TTM", "UK", "US",
  "USA", "USD", "WACC", "YOY", "YTD", "NOT", "AND", "OR", "BUY", "SELL", "PASS", "HOLD", "MD", "NA",
]);
// Explicit comparison boundaries and introductory comparative phrases ("Against AMD, ...").
// Plain "and" or "," does not reset ownership in a single-company compound sentence.
const EXPLICIT_COMPARISON = /\b(?:vs\.?|versus|compared (?:with|to)|against|relative to|unlike)\b(?:[^;\n|.!?]|\.(?!\s))*,|\b(?:vs\.?|versus|compared (?:with|to)|against|relative to|than|while|whereas|unlike)\b|[\n;|:]|[.!?](?=\s)/giu;
const LOCAL_BREAK = /\b(?:and|or)\s|,/giu;
// A ticker the dossier does not hold owns a figure only as a possessive or a metric's subject ("AMD's", "AMD trailing net income").
const UPPER_WORD = /\b[A-Z]{2,5}(?=['’]s\b|\s+(?:trailing|quarterly|annual|full-year|latest|total|net|gross|operating|revenue|sales|income|earnings|EPS|FCF|free|margin|stock|shares)\b)/gu;
const NAME_SUFFIX = /[,.]?\s+(?:inc|corp|corporation|co|company|ltd|plc|holdings|group)\.?$/iu;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

type Named = Readonly<{ issuer_id: string; ticker: string; names: ReadonlyArray<RegExp>; startNames: ReadonlyArray<RegExp> }>;

function companiesOf(dossier: TurnDossier): Named[] {
  return dossier.companies.map((company) => {
    const profile = company.profile.status === "ok" ? company.profile.data : null;
    const ticker = profile?.ticker ?? company.company;
    const legal = profile?.legal_name?.replace(NAME_SUFFIX, "").trim();
    const parts: Array<readonly [string, string]> = [[ticker, "u"], [company.company, "u"], ...(legal ? [[legal, "iu"] as const] : [])];
    return {
      issuer_id: company.issuer_id,
      ticker,
      names: parts.map(([text, flags]) => new RegExp(`\\b${escape(text)}\\b`, `${flags}g`)),
      startNames: parts.map(([text, flags]) => new RegExp(`^${escape(text)}\\b`, flags)),
    };
  });
}

function mentionsIn(words: string, companies: ReadonlyArray<Named>): Array<{ at: number; who: string }> {
  const named = companies.flatMap((company) => company.names.flatMap((name) => [...words.matchAll(name)].map((match) => ({ at: match.index, who: company.issuer_id }))));
  const tickers = [...words.matchAll(UPPER_WORD)]
    .filter((match) => !ACRONYMS.has(match[0]) && !named.some((mention) => mention.at === match.index))
    .map((match) => ({ at: match.index, who: match[0] }));
  return [...named, ...tickers].sort((a, b) => a.at - b.at);
}

// After a figure and its tags, an immediate post-modifier ("5.34% [P3] for AAPL", "$178.40 [P2] at NVDA").
const AFTER_FIGURE_OWNER = /^(?:[*_`]{0,2}(?:\s*\[\s*[FDCP]\d+(?:\s*,\s*[FDCP]\d+)*\s*\])+\s*|\s+)(?:for|at)\s+/iu;
const START_UPPER_TICKER = /^[A-Z]{2,5}\b/u;

function postOwnerNamed(markdown: string, figureEnd: number, companies: ReadonlyArray<Named>): string | null {
  const after = markdown.slice(figureEnd);
  const intro = AFTER_FIGURE_OWNER.exec(after);
  if (!intro) return null;
  const rest = after.slice(intro[0].length);
  for (const company of companies) {
    if (company.startNames.some((re) => re.test(rest))) return company.issuer_id;
  }
  const ticker = START_UPPER_TICKER.exec(rest)?.[0];
  return ticker && !ACRONYMS.has(ticker) ? ticker : null;
}

// The company the sentence before a figure gives it to: the sole company named since the last
// explicit comparison or sentence break, or (when multiple companies appear in the sentence)
// the sole company named after the previous figure in the local clause.
function ownerNamed(sentencePrefix: string, localOffset: number, companies: ReadonlyArray<Named>): string | null {
  let since = 0;
  for (const match of sentencePrefix.matchAll(EXPLICIT_COMPARISON)) since = match.index + match[0].length;
  const all = mentionsIn(sentencePrefix.slice(since), companies);
  if (all.length === 0) return null;
  const distinct = new Set(all.map((mention) => mention.who));
  if (distinct.size === 1) return all[0]!.who;
  if (localOffset <= since) return null;
  const local = sentencePrefix.slice(localOffset);
  let localSince = 0;
  for (const match of local.matchAll(LOCAL_BREAK)) localSince = match.index + match[0].length;
  const localMentions = mentionsIn(local.slice(localSince), companies);
  const localDistinct = new Set(localMentions.map((mention) => mention.who));
  return localDistinct.size === 1 ? localMentions[0]!.who : null;
}

// The words that say what period a figure covers; the last one before it says what it is.
// A fiscal-year label alone ("Q4 of FY2026") names which year a quarter sits in, not a year's figure.
const PERIOD_WORDS = new RegExp([
  String.raw`(?<trailing>\b(?:TTM|LTM|trailing[- ](?:12|twelve)[- ]months?|trailing[- ](?:four|4)[- ]quarters?|(?:four|4)[- ]quarter[- ](?:trailing|sum|total)|(?:last|past) (?:four|4) quarters|trailing (?:net income|revenue|sales|FCF|free cash flow|operating income|earnings|EPS|profit)|twelve[- ]month)\b)`,
  String.raw`(?<quarter>\bQ[1-4](?:\s*(?:FY\s*)?'?\d{2,4})?\b|\b(?:single|one|latest|last|this|that|fourth|third|second|first|same|year-ago|prior)[- ]quarter\b|\bquarter (?:ended|ending)\b)`,
  // "My sums of the quarterly figures" describes a trailing sum's inputs, so it overrides no trailing word.
  String.raw`(?<quarterly>\bquarterly\b)`,
  String.raw`(?<annual>\b(?:full[- ]year|annual|fiscal year)\b)`,
  String.raw`(?<label>(?<!Q[1-4]\s*)\bFY\s*'?\d{2,4}\b)`,
].join("|"), "giu");
type PeriodWord = "trailing" | "quarter" | "quarterly" | "annual" | "label";

function lastPeriodWord(phrase: string, counted: ReadonlyArray<PeriodWord>): PeriodWord | null {
  let last: PeriodWord | null = null;
  for (const match of phrase.matchAll(PERIOD_WORDS)) {
    const word = (Object.keys(match.groups!) as PeriodWord[]).find((group) => match.groups![group] !== undefined)!;
    if (counted.includes(word)) last = word;
  }
  return last;
}

type Numeric = Exclude<DossierEntry, { kind: "claim" }>;

export function auditAnswerProse({ markdown, dossier, resolved, known }: AuditInput): AuditFailure[] {
  const failures: AuditFailure[] = [];
  const numerals = enumerateNumerals(markdown);
  const clauses = startsOf(markdown, CLAUSE_BREAK);
  const sentences = startsOf(markdown, SENTENCE_BREAK);
  const bound = (numeral: Numeral) => resolved.figures.some((figure) => numeral.start < figure.end && figure.start < numeral.end);
  const sentenceOf = (numeral: Numeral) => markdown.slice(startBefore(sentences, numeral.start), numeral.end).trim();

  // A figure right before a tag the dossier does not hold: the writer cited a source that is not there.
  const unknownAt = Map.groupBy(resolved.warnings.filter((warning) => warning.kind === "unknown_id" && warning.at !== undefined), (warning) => warning.at!);
  const unknownStarts = new Set<number>();
  for (const [at, unknown] of unknownAt) {
    const stated = numerals.findLast((numeral) => numeral.end <= at);
    if (stated && material(stated) && !bound(stated) && EMPHASIS_ONLY.test(markdown.slice(stated.end, at))) {
      unknownStarts.add(stated.start);
      failures.push({ kind: "unknown_tag", figure: stated.text, detail: `${stated.text} is cited as [${unknown.map((warning) => warning.id).join(", ")}], which no dossier entry or tool result holds.` });
    }
  }

  // A condition, threshold or scenario input sets a figure a rule tests, not one it asserts; a
  // hedge ("roughly +3.9% and then +4.7%") or the writer's own labelled sum asserts no exact one.
  const asserted = (numeral: Numeral) => {
    const clauseStart = startBefore(clauses, numeral.start);
    if (numeral.hedged || numerals.some((earlier) => earlier.hedged && earlier.start >= clauseStart && earlier.start < numeral.start)) return false;
    if (THRESHOLD.test(markdown.slice(clauseStart, numeral.start))) return false;
    const sentence = markdown.slice(startBefore(sentences, numeral.start), numeral.start);
    const line = markdown.slice(markdown.lastIndexOf("\n", numeral.start - 1) + 1, numeral.start);
    if (CONDITION.test(sentence) || FALSIFIER_LINE.test(line) || OWN_CALCULATION.test(line)) return false;
    return !(ASSUMPTION_NOUN.test(markdown.slice(numeral.end)) && ASSUMPTION_OPENER.test(sentence));
  };
  for (const numeral of numerals) {
    if (!material(numeral) || bound(numeral) || isKnown(numeral, known) || !asserted(numeral)) continue;
    if (unknownStarts.has(numeral.start)) continue;
    failures.push({ kind: "untagged_figure", figure: numeral.text, detail: `${numeral.text} in "${sentenceOf(numeral)}" has no tag, and no dossier entry or tool result states it.` });
  }

  const companies = companiesOf(dossier);
  const tickerOf = (issuerId: string) => companies.find((company) => company.issuer_id === issuerId)?.ticker ?? issuerId;
  const spreadOwnersOf = (entry: Numeric): ReadonlySet<string> | null => {
    if (!/ vs\.? /u.test(entry.company)) return null;
    const parties = entry.company.split(/ vs\.? /u).map((part) => part.trim());
    return new Set([
      ...parties,
      ...parties.flatMap((part) => companies.filter((company) => company.ticker === part || company.names.some((re) => {
        re.lastIndex = 0;
        return re.test(part);
      })).map((company) => company.issuer_id)),
    ]);
  };
  let previousEnd = 0;
  let previousStart = -1;
  let sharedAfterLast = 0;
  for (const figure of [...resolved.figures].sort((a, b) => a.start - b.start)) {
    const afterLast = figure.start === previousStart ? sharedAfterLast : previousEnd;
    sharedAfterLast = afterLast;
    previousStart = figure.start;
    const entry = dossier.entries.get(figure.id) as Numeric | undefined;
    const lineStart = markdown.lastIndexOf("\n", figure.start - 1) + 1;
    const sentenceStart = Math.max(startBefore(sentences, figure.start), lineStart);
    const sentencePrefix = markdown.slice(sentenceStart, figure.start).replace(TAGS, (match) => " ".repeat(match.length));
    const localOffset = Math.max(0, afterLast - sentenceStart);
    previousEnd = Math.max(previousEnd, figure.end);
    const rawText = markdown.slice(figure.start, figure.end).trim();
    if (entry === undefined) continue;
    const text = rawText.startsWith("[") ? entry.value_text : rawText;
    // The clause right before the figure, after the line's bold lead ("**Trailing four quarters.**").
    const lead = LEAD_LABEL.exec(markdown.slice(lineStart, figure.start))?.[1] ?? "";
    const clause = markdown.slice(Math.max(afterLast, startBefore(clauses, figure.start)), figure.start).replace(TAGS, " ");
    const cited = `${text} [${figure.id}] is ${tickerOf(entry.issuer_id)}'s ${entry.label} (${entry.period})`;
    if (figure.correction === "unit_changed") {
      failures.push({ kind: "unit_changed", figure: text, detail: `${cited}, ${entry.value_text}; ${text} is not in its unit.` });
    } else if (figure.correction === "same_unit" && figure.material) {
      const expected = figure.expected ?? entry.value_text;
      failures.push({ kind: "material_figure_mismatch", figure: text, detail: `${cited}, ${expected}; wrote ${text}, which differs materially.` });
    }
    // A spread between two companies ("NVDA vs AMD") belongs to both parties, not to an unrelated third company.
    const spreadOwners = spreadOwnersOf(entry);
    const owner = postOwnerNamed(markdown, figure.end, companies) ?? ownerNamed(sentencePrefix, localOffset, companies);
    if (owner !== null && (spreadOwners ? !spreadOwners.has(owner) : owner !== entry.issuer_id)) {
      failures.push({ kind: "cross_company_tag", figure: text, detail: `${cited}, but the sentence gives it to ${tickerOf(owner)}.` });
    }
    const kind = entry.kind === "fact"
      ? entry.binding.period_kind
      : entry.kind === "derived"
        ? (/^Q[1-4] FY\d{4}$/u.test(entry.period) ? "fiscal_q" : /^FY\d{4}$/u.test(entry.period) ? "fiscal_y" : null)
        : null;
    if (kind !== "fiscal_q" && kind !== "fiscal_y") continue;
    const words = `${lead} ${clause}`;
    const said = kind === "fiscal_q" ? lastPeriodWord(words, ["trailing", "quarter", "annual"]) : lastPeriodWord(words, ["quarter", "quarterly", "annual", "label"]);
    if ((kind === "fiscal_q" && (said === "trailing" || said === "annual")) || (kind === "fiscal_y" && (said === "quarter" || said === "quarterly"))) {
      failures.push({ kind: "period_kind_mismatch", figure: text, detail: `${cited}, a ${kind === "fiscal_q" ? "single quarter" : "full fiscal year"}, but the sentence calls it ${said === "quarter" || said === "quarterly" ? "a quarter's" : said === "trailing" ? "a trailing figure" : "a full year's"}.` });
    }
  }
  return failures;
}
