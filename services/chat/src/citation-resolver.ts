// The dossier's inline citations as sealed refs, with no
// model call. A writer cites a figure as "$62.10B [F1]", quotes a claim as
// "said: [C3]" and cites one after its paraphrase as "charges [C3]."; this
// turns each tag into a rich_text ref segment the snapshot seal verifies
// (fact, claim and series refs, Path A), and collects what the seal
// needs: the facts and their bindings, sources, claims, documents and price
// series. A figure the writer got wrong never keeps a verified chip: it shows
// the dossier's value instead, and the warning says so. A tag the dossier does
// not hold is dropped, never shown.

import { parseDerivedDecimalText } from "../../financial-core/src/exact-decimal.ts";
import { addRationals, compareRationals, divideRationals, multiplyRationals, rationalFromDecimal, rationalSign, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { stableUuid } from "./chat-ids.ts";
import type { DroppedClaims } from "./coordinator.ts";
import type { DossierEntry, DossierUnit, FactBinding, TurnDossier } from "./dossier.ts";

export type TextSegment = Readonly<{ type: "text"; text: string }>;
// Only the keys blockSchema.json's RefSegment allows.
export type RefSegment = Readonly<{ type: "ref"; ref_kind: "fact" | "claim" | "series"; ref_id: string; format?: string; source_label?: string }>;
export type CitationSegment = TextSegment | RefSegment;

export type CitationWarning = Readonly<{
  kind: "unknown_id" | "corrected" | "dropped_claim" | "unsealable";
  id: string;
  detail: string;
  // An unknown id's tag, by its offset in the writer's Markdown.
  at?: number;
}>;

// A figure in the writer's Markdown that a tag bound to its entry, at its offsets there.
// "unit_changed": the writer's unit was not the entry's, so the corrected chip changed what the sentence states.
// "same_unit" with material=true: the written figure's size drifted materially from the dossier's (>5% relative, a percent past one unit of its last printed decimal, >1x multiple).
export type BoundFigure = Readonly<{
  start: number;
  end: number;
  id: string;
  correction: "none" | "same_unit" | "unit_changed";
  material?: boolean;
  expected?: string;
}>;

export type ResolvedCitations = Readonly<{
  segments: ReadonlyArray<CitationSegment>;
  figures: ReadonlyArray<BoundFigure>;
  provenance_fact_refs: ReadonlyArray<string>;
  fact_bindings: ReadonlyArray<FactBinding>;
  source_refs: ReadonlyArray<string>;
  claim_refs: ReadonlyArray<string>;
  document_refs: ReadonlyArray<string>;
  provenance_series_specs: ReadonlyArray<Readonly<Record<string, unknown>>>;
  warnings: ReadonlyArray<CitationWarning>;
}>;

export type ResolveOptions = Readonly<{
  dropped?: DroppedClaims;
  // The series whose perf_comparison chart ships in the same message: only their chips can match what a chart shows.
  includeSeriesRefs?: ReadonlySet<string>;
}>;

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const NUMERIC_TAG = String.raw`\[\s*[FDP]\d+(?:\s*,\s*[FDP]\d+)*\s*\]`;
const CLAIM_TAG = String.raw`\[\s*C\d+(?:\s*,\s*C\d+)*\s*\]`;
const TAG = new RegExp(`${NUMERIC_TAG}(?:[ \\t]*${NUMERIC_TAG})+|${CLAIM_TAG}(?:[ \\t]*${CLAIM_TAG})+|\\[\\s*[FDCP]\\d+(?:\\s*,\\s*[FDCP]\\d+)*\\s*\\]`, "gu");
const TAG_ID = /[FDCP]\d+/gu;
const ABSENCE = /\b(?:not\s+(?:shown|on\s+file|available|reported|provided|computed|disclosed|derived|known|applicable)|no\s+[\w\s-]{1,32}\bon\s+file|unavailable|missing|absent|omitted|n\/a)\b/iu;
const EXPECTS_VALUE = /(?:[:=]|(?:\b(?:of|at|was|is|were|are|to|by|from|versus|vs\.?|against|near|around|about|above|below|under|over|exceeded|reached)))\s*$/iu;
// A number as a writer states one, right before its tag: -$1,234.5M, +5.81%, ($134.5M), **$62.1B**, 74.4%, 35.1x, 1.2 pp, $62.1 billion.
// Accounting parentheses only match when balanced around the number, never eating an opening "(" of "(74.4% [D1] vs ...)".
// Optional whitespace only follows "$" (never bare digits), so table pipes and colons keep their space.
// Not the second end of a range ("46.88%-47.18%"): a sign right after a digit or % is a dash.
const SUFFIX = String.raw`%|x\b|×|pp\b|percentage points?\b|[Bb][Pp][Ss]\b|[Bb][Aa][Ss][Ii][Ss]\s+[Pp][Oo][Ii][Nn][Tt][Ss]?\b|[KMBT]\b|thousand\b|million\b|billion\b|trillion\b|bn\b|mn\b`;
const DIGITS = String.raw`\d+(?:,\d{3})*(?:\.\d+)?`;
const NUMBER_CORE = String.raw`(?<![\w.%)])(?<token>(?:(?<paren>\((?:(?:US)?(?<p_dollar>\$)\s?)?(?<p_digits>${DIGITS})(?:\s?(?<p_suffix>${SUFFIX}))?\))|(?<sign>[+\-−])?(?:(?:US)?(?<dollar>\$)\s?)?(?<digits>${DIGITS})(?:\s?(?<suffix>${SUFFIX}))?))(?![\w%]|-[A-Za-z])(?<trail>\*{1,2}|_{1,2}|` + "`" + String.raw`)?`;
const NUMBER = new RegExp(`${NUMBER_CORE}\\s*$`, "u");
const NUMBER_ANY = new RegExp(NUMBER_CORE, "gu");
const ASIDE_HOST = new RegExp(`${NUMBER_CORE}(?<rest>\\s*(?:shares?|sh)\\b)?\\s*$`, "u");
const BRACKET = /\[[^\]]*\]/gu;
const SHARE_WORD = /^\s*(?:shares?|sh)\b/iu;
const HOLDING_VERB = /\b(?:holds?|holding|held|owns?|owned|owning)\s+$/iu;
const PER_SHARE_WORD = /^\s*(?:\/\s*sh(?:are)?|per\s+share|a\s+share)\b/iu;
const PRICE_AT = /\b(?:sold|bought|purchased|acquired|disposed|exercised|priced|traded)(?:\s+[\d,.]+[KMBT]?\s*(?:shares?|sh))?\s+at\s+$/iu;
const ATTRIBUTION = /^\s*(?:per|according\s+to|from|in|as\s+of|as\s+reported|based\s+on)\b/iu;
const LABEL_CONTEXT: Readonly<Partial<Record<DossierUnit, (lead: string, rest: string) => boolean>>> = {
  shares: (lead, rest) => SHARE_WORD.test(rest) || HOLDING_VERB.test(lead),
  per_share: (lead, rest) => PER_SHARE_WORD.test(rest) || PRICE_AT.test(lead),
};
const MONTH = String.raw`(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)`;
const DATE_OR_PERIOD_CORE = String.raw`(?:\b\d{4}-\d{2}(?:-\d{2})?|\b(?:FY\s*\d{4}|Q[1-4]\s*(?:FY\s*)?\d{4})|\b${MONTH}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?|\b${MONTH}\.?\s+\d{4}|\b\d{1,2}\s+${MONTH}\.?\s+\d{4})`;
const DATE_OR_PERIOD_ANY = new RegExp(DATE_OR_PERIOD_CORE, "giu");
const ENDS_WITH_DATE_OR_PERIOD = new RegExp(
  `${DATE_OR_PERIOD_CORE}(?:\\*{1,2}|_{1,2}|` + "`" + String.raw`|\))?\s*$`,
  "iu",
);
const CALENDAR_YEAR = /^(?:19|20)\d{2}$/u;
const OPEN_QUOTES = /["“'‘]\s*$/u;
const CLOSE_QUOTES = /^\s*["”'’]/u;
const QUOTED_COPY = /["“]([^"”\n]+)["”]\s*$/u;
const QUOTE_INTRO = /(?::(?:\*{1,2}|_{1,2})?|\b(?:said|says|stated|warned|warns|noted|wrote|writes|added|explained|explains|disclosed|discloses|reported|commented)\s)\s*$|(?:^|\n)\s*(?:(?:[-*+>]|\d+[.)])\s+)?$/iu;
const LINE_LIST_PREFIX = /^(\s*(?:[-*+>]|\d+[.)])\s+)/u;
const CLAUSE_BREAK = /\n|\|\s*|;\s*|(?<!\.[A-Za-z])[.!?]\s+/gu;
const SINGLE_CAP_BREAK = /\b[A-Z][.!?]\s+$/u;
const LABEL_NUMBER_PREFIX = /\b(?:Form|Item|Note|Part|Section|Rule|ASC|Topic|Tier|Class|Series|Phase|Step|Chapter|Quarter|FY|Q)\s*$/iu;

const MULTIPLIERS: Readonly<Record<string, bigint>> = {
  K: 10n ** 3n, thousand: 10n ** 3n, M: 10n ** 6n, million: 10n ** 6n, mn: 10n ** 6n,
  B: 10n ** 9n, billion: 10n ** 9n, bn: 10n ** 9n, T: 10n ** 12n, trillion: 10n ** 12n,
};

const DROPPED_TEXT = {
  withdrawn: "(a quote is left out here: it is no longer citable)",
  unchecked: "(a quote is left out here: it was being updated, so it could not be checked)",
} as const;

const DROPPED_INLINE_TEXT = {
  withdrawn: "(unverified: cited source was withdrawn)",
  unchecked: "(unverified: cited source could not be checked)",
} as const;

type ClaimCitation = Readonly<{ mode: "quote" | "inline"; before: string }>;

/**
 * How a claim tag reads: a quote when it is wrapped in quotation marks, set off by a colon, a
 * quote-introducing verb or a line start, or follows a verbatim quoted copy of the claim, which
 * gives way to the quote itself; else an inline citation of the clause before it.
 */
export function claimCitation(lead: string, before: string, rest: string, claim: string): ClaimCitation {
  if (OPEN_QUOTES.test(before) && CLOSE_QUOTES.test(rest)) return { mode: "quote", before };
  const copy = QUOTED_COPY.exec(before);
  if (copy) return quotesVerbatim(copy[1]!, claim) ? { mode: "quote", before: before.slice(0, copy.index) } : { mode: "inline", before };
  return { mode: QUOTE_INTRO.test(lead) ? "quote" : "inline", before };
}

function normQuote(text: string): string {
  return text.trim().toLowerCase().replace(/^[.,;:!?]+|[.,;:!?]+$/gu, "").replace(/\s+/gu, " ");
}

function quotesVerbatim(copy: string, claim: string): boolean {
  const stored = normQuote(claim);
  return stored.length > 0 && normQuote(copy) === stored;
}

function claimClauseSlice(text: string): string {
  const breaks = [...text.matchAll(CLAUSE_BREAK)].map((match) => ({
    end: match.index + match[0].length,
    singleCap: SINGLE_CAP_BREAK.test(text.slice(Math.max(0, match.index - 2), match.index + match[0].length)),
  }));
  for (let i = breaks.length - 1; i >= 0; i -= 1) {
    const brk = breaks[i]!;
    if (!brk.singleCap || extractFigures(text.slice(brk.end)).length > 0) return text.slice(brk.end);
  }
  return text;
}

function extractFigures(text: string): Written[] {
  const listLead = LINE_LIST_PREFIX.exec(text)?.[0].length ?? 0;
  const dateSpans = [...text.matchAll(DATE_OR_PERIOD_ANY)].map((span) => [span.index, span.index + span[0].length] as const);
  const figures: Written[] = [];
  for (const match of text.matchAll(NUMBER_ANY)) {
    const start = match.index;
    const end = start + match[0].length;
    if (start < listLead) continue;
    if (dateSpans.some(([spanStart, spanEnd]) => start >= spanStart && end <= spanEnd)) continue;
    if (ENDS_WITH_DATE_OR_PERIOD.test(text.slice(0, end))) continue;
    const written = match.groups ? parseWrittenGroups(match.groups) : null;
    if (!written) continue;
    if (written.kind === "plain") {
      if (CALENDAR_YEAR.test(written.token) || LABEL_NUMBER_PREFIX.test(text.slice(0, start))) continue;
    }
    figures.push(written);
  }
  return figures;
}

function figuresMatch(written: Written, stored: Written): boolean {
  const sameUnit = written.kind === stored.kind
    || (!written.dollar && !stored.dollar && (written.kind === "money" || written.kind === "plain") && (stored.kind === "money" || stored.kind === "plain"));
  if (!sameUnit || rationalSign(written.value) !== rationalSign(stored.value)) return false;
  return compareRationals(abs(subtractRationals(written.value, stored.value)!), written.halfUnit) <= 0;
}

function unsupportedClaimFigure(clauseText: string, claims: ReadonlyArray<Readonly<{ text: string }>>, numeric: ReadonlyArray<Numeric>): Written | null {
  const clauseFigures = extractFigures(claimClauseSlice(clauseText));
  if (clauseFigures.length === 0) return null;
  const claimFigures = claims.flatMap((claim) => extractFigures(claim.text));
  return clauseFigures.find((figure) =>
    !numeric.some((entry) => writtenMatches(figure, entry))
    && !claimFigures.some((stored) => figuresMatch(figure, stored)),
  ) ?? null;
}

function exact(text: string): ExactRational | null {
  const parsed = parseDerivedDecimalText(text);
  return parsed.ok ? rationalFromDecimal(parsed.value) : null;
}

const HUNDRED = exact("100")!;
const ONE = exact("1")!;
const TWENTY = exact("20")!;

type Written = Readonly<{ token: string; trail: string; value: ExactRational; halfUnit: ExactRational; kind: "percent" | "pp" | "multiple" | "money" | "plain"; paren: boolean; dollar: boolean }>;

function parseWrittenGroups(groups: Record<string, string | undefined>): Written | null {
  const rawDigits = groups.p_digits ?? groups.digits;
  if (!rawDigits) return null;
  const digits = rawDigits.replaceAll(",", "");
  const base = exact(digits);
  if (base === null) return null;
  const suffix = groups.p_suffix ?? groups.suffix ?? "";
  const dollar = Boolean(groups.p_dollar ?? groups.dollar);
  const multiplier = MULTIPLIERS[suffix] ?? 1n;
  const scale = exact(multiplier.toString())!;
  const negative = Boolean(groups.paren) || groups.sign === "-" || groups.sign === "−";
  const lowerSuffix = suffix.toLowerCase();
  const isBps = lowerSuffix === "bps" || lowerSuffix.startsWith("basis");
  const rawMagnitude = multiplyRationals(base, scale)!;
  const magnitude = isBps ? divideRationals(rawMagnitude, HUNDRED)! : rawMagnitude;
  const places = digits.includes(".") ? digits.length - digits.indexOf(".") - 1 : 0;
  const rawHalfUnit = multiplyRationals(exact(`0.${"0".repeat(places)}5`)!, scale)!;
  const halfUnit = isBps ? divideRationals(rawHalfUnit, HUNDRED)! : rawHalfUnit;
  const kind = suffix === "%" ? "percent" : lowerSuffix.startsWith("p") || isBps ? "pp" : suffix === "x" || suffix === "×" ? "multiple" : dollar || multiplier !== 1n ? "money" : "plain";
  return { token: groups.token!, trail: groups.trail ?? "", value: negative ? subtractRationals(exact("0")!, magnitude)! : magnitude, halfUnit, kind, paren: Boolean(groups.paren), dollar };
}

/** The number a writer put right before a tag, exactly, with half its last written place, or null. */
export function writtenNumber(before: string): Written | null {
  if (ENDS_WITH_DATE_OR_PERIOD.test(before)) return null;
  const match = NUMBER.exec(before);
  return match?.groups ? parseWrittenGroups(match.groups) : null;
}

// When a tag sits at the end of a short clause ("up 57.89% YoY [D1]", "a 64.9% operating margin [D4]",
// or "$130M in FY2025 [F1]"), scan numbers in that same clause, ignoring dates and calendar years.
type ClauseHit = Readonly<{ start: number; end: number; written: Written }>;

function scanClause(before: string, numeric: ReadonlyArray<Numeric>): { matched: (ClauseHit & { entry: Numeric }) | null; unmatched: ClauseHit | null; labelled: boolean; absent: boolean } {
  if (EXPECTS_VALUE.test(before)) return { matched: null, unmatched: null, labelled: false, absent: false };
  const boundary = Math.max(before.lastIndexOf("\n"), before.lastIndexOf("|"), before.lastIndexOf(";"), before.lastIndexOf(". "));
  const clauseStart = Math.max(boundary === -1 ? 0 : boundary + 1, before.length - 80);
  const clause = before.slice(clauseStart);
  const dateSpans = [...clause.matchAll(DATE_OR_PERIOD_ANY)].map((span) => [clauseStart + span.index, clauseStart + span.index + span[0].length] as const);
  const comma = [...clause.matchAll(/,/gu)]
    .map((hit) => hit.index)
    .filter((index) => !dateSpans.some(([spanStart, spanEnd]) => clauseStart + index >= spanStart && clauseStart + index < spanEnd))
    .at(-1) ?? -1;
  const phraseOffset = comma === -1 || ATTRIBUTION.test(clause.slice(comma + 1)) ? 0 : comma + 1;
  const phrase = clause.slice(phraseOffset);
  const phraseAbsent = ABSENCE.test(phrase);
  const scanStart = phraseAbsent ? clauseStart + phraseOffset : clauseStart;
  const scanText = phraseAbsent ? phrase : clause;
  let matched: (ClauseHit & { entry: Numeric }) | null = null;
  let unmatched: ClauseHit | null = null;
  let labelled = false;
  for (const match of scanText.matchAll(NUMBER_ANY)) {
    const start = scanStart + match.index;
    const end = start + match[0].length;
    if (dateSpans.some(([spanStart, spanEnd]) => start >= spanStart && end <= spanEnd)) continue;
    if (ENDS_WITH_DATE_OR_PERIOD.test(before.slice(0, end))) continue;
    const written = match.groups ? parseWrittenGroups(match.groups) : null;
    if (!written || isUnmatchedCalendarYear(written, numeric)) continue;
    const entry = numeric.find((candidate) => writtenMatches(written, candidate, isParentheticalAside(before.slice(0, end), written, candidate)));
    if (entry) matched = { start, end, written, entry };
    else if (labelStates(written, numeric, before.slice(0, start), before.slice(end))) labelled = true;
    else if (written.kind !== "plain" || written.token.includes(".") || written.token.includes(",") || numeric.some((candidate) => candidate.unit === "number")) {
      unmatched = { start, end, written };
    }
  }
  return { matched, unmatched, labelled, absent: phraseAbsent && matched === null && unmatched === null && !labelled };
}

function labelStates(written: Written, numeric: ReadonlyArray<Numeric>, lead: string, rest: string): boolean {
  return numeric.some((entry) => entry.kind === "derived" && (entry.label_figures ?? []).some((figure) =>
    writtenMatches(written, figure) && LABEL_CONTEXT[figure.unit]?.(lead, rest) === true));
}

function labelTarget(entry: Numeric, written: Written, lead: string, rest: string): { value_text: string; numeric_value: string; unit: DossierUnit } | null {
  if (entry.kind !== "derived") return null;
  const hit = (entry.label_figures ?? []).find((figure) =>
    figure.value_text !== undefined &&
    !(figure.unit === "shares" && written.dollar) &&
    LABEL_CONTEXT[figure.unit]?.(lead, rest) === true);
  if (!hit?.value_text) return null;
  const value_text = hit.unit === "shares" && SHARE_WORD.test(rest) ? hit.value_text.replace(/\s+shares$/iu, "") : hit.value_text;
  return { value_text, numeric_value: hit.numeric_value, unit: hit.unit };
}

// Sizes compare without sign: "an operating loss of $134M" for −134M states it, and the chip shows the sign.
// A percent drifts materially past one unit of its last printed decimal (74.3% for 74.396% is a slip, 1.2% for 0.4% is not).
function isMaterialMismatch(written: Written, actual: ExactRational, unit: DossierUnit): boolean {
  const size = abs(actual);
  const diff = abs(subtractRationals(abs(written.value), size)!);
  if (unit === "percent" || unit === "percentage_points") return compareRationals(diff, addRationals(written.halfUnit, written.halfUnit)!) > 0;
  if (unit === "multiple" && compareRationals(diff, ONE) > 0) return true;
  return rationalSign(size) === 0 ? rationalSign(written.value) !== 0 : compareRationals(multiplyRationals(diff, TWENTY)!, size) > 0;
}

function sameUnitMaterial(written: Written, target: Readonly<{ numeric_value: string; unit: DossierUnit }>): boolean {
  const actual = exact(target.numeric_value);
  return actual !== null && isMaterialMismatch(written, actual, target.unit);
}

function leadOf(before: string, written: Written): string {
  return before.trimEnd().slice(0, -(written.token.length + written.trail.length));
}

function isParentheticalAside(before: string, written: Written, entry: Numeric): boolean {
  if (!written.paren || entry.kind !== "derived" || !entry.label_figures?.length) return false;
  const prefix = leadOf(before, written);
  const host = ASIDE_HOST.exec(prefix);
  if (!host?.groups) return false;
  const figure = parseWrittenGroups(host.groups);
  return figure !== null && labelStates(figure, [entry], prefix.slice(0, host.index), host.groups.rest ?? "");
}

const MONTH_INDEX: Readonly<Record<string, string>> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

// Whether a trailing date/period/year at the end of `before` actually matches a cited entry's period.
function periodMatchesEntry(before: string, entry: Numeric): boolean {
  const period = entry.period.toLowerCase();
  const periodEnd = entry.kind !== "series" ? (entry.period_end ?? "") : "";
  const iso = /\b(\d{4}-\d{2}-\d{2})\s*\)?\s*$/u.exec(before)?.[1];
  if (iso) return periodEnd === iso || period.includes(iso);
  const spelled = new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s*(\\d{4})\\s*\\)?\\s*$`, "iu").exec(before);
  if (spelled) {
    const mm = MONTH_INDEX[spelled[1]!.slice(0, 3).toLowerCase()];
    const dd = spelled[2]!.padStart(2, "0");
    const date = `${spelled[3]}-${mm}-${dd}`;
    return periodEnd === date || period.includes(date);
  }
  const fiscal = /\b(Q[1-4]\s*(?:FY\s*)?\d{4}|FY\s*\d{4})\s*\)?\s*$/iu.exec(before)?.[1];
  if (fiscal) {
    const norm = fiscal.toLowerCase().replace(/\s+/gu, "");
    return period.replace(/\s+/gu, "").includes(norm);
  }
  const year = /\b((?:19|20)\d{2})\s*\)?\s*$/u.exec(before)?.[1];
  if (year) return periodEnd.startsWith(year) || period.includes(year);
  return false;
}

const COMPATIBLE: Readonly<Record<DossierUnit, ReadonlyArray<Written["kind"]>>> = {
  currency: ["money", "plain"],
  per_share: ["money", "plain"],
  percent: ["percent", "plain"],
  percentage_points: ["pp", "percent", "plain"],
  multiple: ["multiple", "plain"],
  shares: ["money", "plain"],
  number: ["plain"],
};

/** Whether a written number states the dossier's value: same sign and unit, within half its own last written place. */
export function writtenMatches(written: Written, entry: Readonly<{ numeric_value: string; unit: DossierUnit; value_text?: string }>, aside = false): boolean {
  const actual = exact(entry.numeric_value);
  if (actual === null || !COMPATIBLE[entry.unit].includes(written.kind) || (entry.unit === "shares" && written.dollar)) return false;
  const value = aside && written.paren && rationalSign(actual) > 0 ? abs(written.value) : written.value;
  if (rationalSign(value) !== rationalSign(actual)) return false;
  if (compareRationals(abs(subtractRationals(value, actual)!), written.halfUnit) <= 0) return true;
  if (entry.value_text) {
    const shown = writtenNumber(entry.value_text);
    if (shown !== null && rationalSign(shown.value) === rationalSign(actual)
      && compareRationals(abs(subtractRationals(value, shown.value)!), written.halfUnit) <= 0) {
      return true;
    }
  }
  return false;
}

function isUnmatchedCalendarYear(written: Written, numeric: ReadonlyArray<Numeric>): boolean {
  return written.kind === "plain"
    && CALENDAR_YEAR.test(written.token)
    && numeric.every((entry) => entry.unit !== "number" && !writtenMatches(written, entry));
}

function abs(value: ExactRational): ExactRational {
  return rationalSign(value) < 0 ? subtractRationals(exact("0")!, value)! : value;
}

type Numeric = Extract<DossierEntry, { kind: "fact" | "derived" | "series" }>;

/** The writer's Markdown with every dossier tag resolved into ref segments, and what its seal needs. */
export function resolveDossierCitations(markdown: string, dossier: TurnDossier, options: ResolveOptions = {}): ResolvedCitations {
  const segments: CitationSegment[] = [];
  const figures: BoundFigure[] = [];
  const warnings: CitationWarning[] = [];
  const facts = new Set<string>();
  const bindings = new Map<string, FactBinding>();
  const sources = new Set<string>();
  const claims = new Set<string>();
  const documents = new Set<string>();
  const specs = new Map<string, Readonly<Record<string, unknown>>>();
  const withdrawn = new Set(options.dropped?.withdrawn ?? []);
  const unchecked = new Set(options.dropped?.unchecked ?? []);
  const text = (value: string) => {
    if (value === "") return;
    const last = segments.at(-1);
    if (last?.type === "text") segments[segments.length - 1] = { type: "text", text: last.text + value };
    else segments.push({ type: "text", text: value });
  };
  const provenance = (entry: Numeric) => {
    if (entry.kind === "series") {
      entry.source_ids.forEach((id) => sources.add(id));
      return;
    }
    const factBindings = entry.kind === "fact" ? [entry.binding] : entry.bindings;
    for (const binding of factBindings) {
      if (!UUID_V4.test(binding.fact_id)) continue;
      facts.add(binding.fact_id);
      if (!bindings.has(binding.fact_id)) bindings.set(binding.fact_id, binding);
    }
    (entry.kind === "fact" ? [entry.source_id] : entry.source_ids).forEach((id) => sources.add(id));
  };
  // The chip a numeric entry shows, or plain text when it cannot be sealed as one.
  // Derived values stay plain text with full operand provenance sealed on the block so a chip never opens
  // a raw numerator/operand fact whose number disagrees with the derived percentage or ratio shown.
  const numericSegment = (entry: Numeric, shown: string): CitationSegment => {
    provenance(entry);
    if (entry.kind === "fact" && UUID_V4.test(entry.fact_id)) return { type: "ref", ref_kind: "fact", ref_id: entry.fact_id, format: shown };
    if (entry.kind === "series" && options.includeSeriesRefs?.has(entry.series_ref) && UUID_V4.test(entry.series_ref)) {
      specs.set(entry.series_ref, entry.series_spec);
      // A series chip shows exactly the chart's label for it (snapshot-verifier.ts verifySeriesRefFormats).
      return { type: "ref", ref_kind: "series", ref_id: entry.series_ref, format: entry.value_text };
    }
    if (entry.kind === "series" && options.includeSeriesRefs !== undefined && !options.includeSeriesRefs.has(entry.series_ref)) {
      warnings.push({ kind: "unsealable", id: entry.id, detail: "its chart is not in this message, so it is shown as plain text" });
    }
    return { type: "text", text: shown };
  };

  let at = 0;
  let unverifiedClause = "";
  for (const match of markdown.matchAll(TAG)) {
    let before = markdown.slice(at, match.index);
    let after = match.index + match[0].length;
    const ids = match[0].match(TAG_ID)!;
    const known = ids.flatMap((id) => {
      const entry = dossier.entries.get(id);
      if (entry === undefined) warnings.push({ kind: "unknown_id", id, detail: `the dossier holds no ${id}, so the tag was dropped`, at: match.index });
      return entry === undefined ? [] : [entry];
    });
    const numeric = known.filter((entry): entry is Numeric => entry.kind !== "claim");
    const quoted = known.filter((entry): entry is Extract<DossierEntry, { kind: "claim" }> => entry.kind === "claim");
    const out: CitationSegment[] = [];
    let incompatibleNumericCorrection: Written | null = null;
    let unverifiedOut = "";

    if (numeric.length > 0) {
      const rawWritten = writtenNumber(before);
      const calendarYear = rawWritten !== null && isUnmatchedCalendarYear(rawWritten, numeric);
      const written = calendarYear ? null : rawWritten;
      const clause = written === null ? scanClause(before, numeric) : null;
      const inline = clause?.matched ?? null;
      const matchesAtTag = (entry: Numeric) => written !== null && writtenMatches(written, entry, isParentheticalAside(before, written, entry));
      const labelled = clause !== null
        ? clause.labelled
        : written !== null && !numeric.some(matchesAtTag) && labelStates(written, numeric, leadOf(before, written), "");
      const brackets = match[0].match(BRACKET)!;
      if (inline !== null) {
        const prefix = before.slice(0, inline.start);
        const tail = before.slice(inline.end);
        const trimmedTail = /^[\s]*[.,;:!?)]/u.test(markdown.slice(after)) || after === markdown.length || quoted.length === 0 ? tail.trimEnd() : tail;
        figures.push({ start: at + inline.start, end: at + inline.end, id: inline.entry.id, correction: "none" });
        before = prefix;
        out.push(numericSegment(inline.entry, inline.written.token.trim()));
        if (inline.written.trail !== "") out.push({ type: "text", text: inline.written.trail });
        if (trimmedTail !== "") {
          out.push({ type: "text", text: trimmedTail });
          unverifiedOut = trimmedTail;
        }
        numeric.filter((entry) => entry !== inline.entry).forEach(provenance);
      } else if (clause?.unmatched) {
        // A wrong figure earlier in the same clause ("$130M in FY2025 [F1]", "$130M last quarter [F1]")
        // is corrected in place rather than surviving unchecked or being duplicated at the tag.
        const wrong = clause.unmatched;
        const owner = numeric[0]!;
        const prefix = before.slice(0, wrong.start);
        const tail = before.slice(wrong.end);
        const target = labelTarget(owner, wrong.written, prefix, tail) ?? owner;
        if (!COMPATIBLE[target.unit].includes(wrong.written.kind)) incompatibleNumericCorrection = wrong.written;
        const correction = incompatibleNumericCorrection ? "unit_changed" : "same_unit";
        const material = correction === "same_unit" && sameUnitMaterial(wrong.written, target);
        const expected = target.value_text;
        figures.push({ start: at + wrong.start, end: at + wrong.end, id: owner.id, correction, ...(material ? { material: true, expected } : {}) });
        warnings.push({ kind: "corrected", id: owner.id, detail: `wrote ${wrong.written.token} for ${owner.label}, ${owner.period}; the dossier holds ${expected}` });
        const trimmedTail = /^[\s]*[.,;:!?)]/u.test(markdown.slice(after)) || after === markdown.length || quoted.length === 0 ? tail.trimEnd() : tail;
        before = prefix;
        out.push(numericSegment(owner, expected));
        if (wrong.written.trail !== "") out.push({ type: "text", text: wrong.written.trail });
        if (trimmedTail !== "") {
          out.push({ type: "text", text: trimmedTail });
          unverifiedOut = trimmedTail;
        }
        numeric.filter((entry) => entry !== owner).forEach(provenance);
      } else if (written === null && (calendarYear || ENDS_WITH_DATE_OR_PERIOD.test(before))) {
        // A tag right after a date, calendar year, or fiscal period label attaches provenance only when that period matches the entry.
        numeric.filter((entry) => periodMatchesEntry(before, entry)).forEach(provenance);
        if (/^[\s]*[.,;:!?)]/u.test(markdown.slice(after)) || after === markdown.length || quoted.length === 0) before = before.trimEnd();
      } else if (labelled || clause?.absent) {
        numeric.forEach(provenance);
        if (/^[\s]*[.,;:!?)]/u.test(markdown.slice(after)) || after === markdown.length || quoted.length === 0) before = before.trimEnd();
      } else if (written === null && brackets.length > 1) {
        const byId = new Map(numeric.map((entry) => [entry.id, entry]));
        for (const bracket of brackets) {
          const [owner, ...rest] = [...new Set(bracket.match(TAG_ID) ?? [])].flatMap((id) => {
            const entry = byId.get(id);
            return entry ? [entry] : [];
          });
          if (owner === undefined) continue;
          figures.push({ start: match.index, end: after, id: owner.id, correction: "none" });
          if (out.length > 0) out.push({ type: "text", text: " " });
          out.push(numericSegment(owner, owner.value_text));
          rest.forEach(provenance);
        }
      } else {
        // The number belongs to the first entry it states; else to the first entry, which corrects it.
        const owner = (written && numeric.find(matchesAtTag)) ?? numeric[0]!;
        const holds = matchesAtTag(owner);
        const lead = written ? leadOf(before, written) : before;
        const target = written && !holds ? (labelTarget(owner, written, lead, "") ?? owner) : owner;
        const expected = target.value_text;
        if (written) {
          const start = at + lead.length;
          const correction = holds ? "none" : COMPATIBLE[target.unit].includes(written.kind) ? "same_unit" : "unit_changed";
          const material = correction === "same_unit" && sameUnitMaterial(written, target);
          figures.push({ start, end: start + written.token.length, id: owner.id, correction, ...(material ? { material: true, expected } : {}) });
          before = lead;
        } else {
          figures.push({ start: match.index, end: after, id: owner.id, correction: "none" });
        }
        if (written && !holds) {
          if (!COMPATIBLE[target.unit].includes(written.kind)) incompatibleNumericCorrection = written;
          warnings.push({ kind: "corrected", id: owner.id, detail: `wrote ${written.token} for ${owner.label}, ${owner.period}; the dossier holds ${expected}` });
        }
        out.push(numericSegment(owner, holds ? written!.token.trim() : expected));
        if (written && written.trail !== "") out.push({ type: "text", text: written.trail });
        // The rest of the bracket backs the same sentence: sealed as provenance, not shown.
        numeric.filter((entry) => entry !== owner).forEach(provenance);
      }
    } else if (known.length === 0 && quoted.length === 0) {
      // A tag that named nothing: drop it and the space before it when punctuation follows.
      if (/^[\s]*[.,;:!?)]/u.test(markdown.slice(after)) || after === markdown.length) before = before.trimEnd();
    }

    const cite: ClaimCitation | null = quoted.length === 0 ? null
      : numeric.length > 0 ? { mode: "inline", before }
      : claimCitation(markdown.slice(0, match.index), before, markdown.slice(after), quoted[0]!.text);
    const quoting = cite?.mode === "quote";
    if (cite !== null) before = cite.before;
    const isDropped = (claim: Extract<DossierEntry, { kind: "claim" }>) => withdrawn.has(claim.claim_id) || unchecked.has(claim.claim_id);
    if (cite?.mode === "inline" && out.length === 0) before = before.replace(/[ \t]+$/u, "");
    const surviving = quoted.filter((claim) => !isDropped(claim) && UUID_V4.test(claim.claim_id));
    const claimScanText = unverifiedClause + before + (numeric.length > 0 ? ` ${unverifiedOut}` : "");
    const mismatchedFigure = cite?.mode === "inline" && surviving.length > 0
      ? (incompatibleNumericCorrection ?? unsupportedClaimFigure(claimScanText, surviving, numeric))
      : null;
    const emittedSurviving = surviving.length > 0 && mismatchedFigure === null;
    quoted.forEach((claim, index) => {
      if (quoting && index > 0) out.push({ type: "text", text: "; " });
      if (isDropped(claim)) {
        const why = withdrawn.has(claim.claim_id) ? "withdrawn" : "unchecked";
        if (quoting && index === 0 && out.length === 0) {
          before = before.replace(QUOTED_COPY, "");
        }
        warnings.push({ kind: "dropped_claim", id: claim.id, detail: `the seal left the claim out: ${why}` });
        if (!quoting && emittedSurviving) return;
        const last = out.at(-1);
        const lead = last === undefined ? before : last.type === "text" ? last.text : null;
        const notice = quoting ? DROPPED_TEXT[why] : DROPPED_INLINE_TEXT[why];
        out.push({ type: "text", text: `${lead !== null && /(?:^|\s)$/u.test(lead) ? "" : " "}${notice}` });
        return;
      }
      if (!UUID_V4.test(claim.claim_id)) {
        warnings.push({ kind: "unsealable", id: claim.id, detail: quoting ? "its claim id is not a UUIDv4, so it is quoted as plain text" : "its claim id is not a UUIDv4, so its citation was dropped" });
        if (quoting) out.push({ type: "text", text: claim.text });
        return;
      }
      if (mismatchedFigure !== null) {
        warnings.push({ kind: "unsealable", id: claim.id, detail: `wrote ${mismatchedFigure.token} beside ${claim.id}, whose text states no matching figure, so its citation was dropped` });
        return;
      }
      claims.add(claim.claim_id);
      sources.add(claim.source_id);
      if (claim.document_source_id) sources.add(claim.document_source_id);
      if (UUID_V4.test(claim.document_id)) documents.add(claim.document_id);
      const source_label = `${claim.company}, ${claim.period}: ${claim.text}`;
      out.push(quoting
        ? { type: "ref", ref_kind: "claim", ref_id: claim.claim_id, format: claim.text, source_label }
        : { type: "ref", ref_kind: "claim", ref_id: claim.claim_id, source_label });
    });

    if (quoting) {
      // A quote the writer wrapped in quotation marks keeps only the chip's.
      if (OPEN_QUOTES.test(before) && CLOSE_QUOTES.test(markdown.slice(after))) {
        before = before.replace(OPEN_QUOTES, "");
        after += CLOSE_QUOTES.exec(markdown.slice(after))![0].length;
      }
      // A quote that ends its own sentence needs no second period.
      const last = out.at(-1)!;
      if (/[.!?]["”]?$/u.test((last.type === "ref" ? last.format ?? "" : last.text).trim()) && markdown[after] === ".") after += 1;
    }
    text(before);
    for (const segment of out) segment.type === "text" ? text(segment.text) : segments.push(segment);
    const lastOut = out.at(-1);
    const endedQuote = quoting && lastOut !== undefined && /[.!?]["”]?$/u.test((lastOut.type === "ref" ? lastOut.format ?? "" : lastOut.text).trim());
    unverifiedClause = endedQuote || (cite?.mode === "inline" && emittedSurviving)
      ? ""
      : claimClauseSlice(claimScanText);
    at = after;
  }
  text(markdown.slice(at));

  return {
    segments,
    figures,
    provenance_fact_refs: [...facts],
    fact_bindings: [...bindings.values()],
    source_refs: [...sources],
    claim_refs: [...claims],
    document_refs: [...documents],
    provenance_series_specs: [...specs.values()],
    warnings,
  };
}

export type MaterialDrift = Readonly<{ kind: "material_figure_mismatch"; figure: string; detail: string }>;

// Each figure written in its entry's unit whose size drifted materially from the entry (sameUnitMaterial).
// The chip already shows the dossier's value; this fails the answer so repair rewrites the prose too.
export function materialDrifts(markdown: string, resolved: ResolvedCitations, dossier: TurnDossier): MaterialDrift[] {
  return resolved.figures.flatMap((figure) => {
    const entry = dossier.entries.get(figure.id);
    if (figure.correction !== "same_unit" || !figure.material || entry === undefined || entry.kind === "claim") return [];
    const raw = markdown.slice(figure.start, figure.end).trim();
    const text = raw.startsWith("[") ? entry.value_text : raw;
    const company = dossier.companies.find((held) => held.issuer_id === entry.issuer_id);
    const ticker = (company?.profile.status === "ok" ? company.profile.data.ticker : null) ?? company?.company ?? entry.issuer_id;
    const expected = figure.expected ?? entry.value_text;
    return [{ kind: "material_figure_mismatch", figure: text, detail: `${text} [${figure.id}] is ${ticker}'s ${entry.label} (${entry.period}), ${expected}; wrote ${text}, which differs materially.` }];
  });
}

export type DossierBlockInput = Readonly<{
  snapshot_id: string;
  as_of: string;
  markdown: string;
  dossier: TurnDossier;
  dropped?: DroppedClaims;
  includeSeriesRefs?: ReadonlySet<string>;
  subject_refs?: ReadonlyArray<Readonly<{ kind: string; id: string }>>;
  tool_call_ids?: ReadonlyArray<string>;
}>;

/**
 * The answer's rich_text block, ready to seal: its segments, its facts'
 * bindings in data_ref.params, and the seal's provenance fields as the chat
 * seal reads them (local-runtime.ts manifestFromBlockRefs): source_refs,
 * claim_refs, document_refs, provenance_fact_refs, provenance_series_specs,
 * subject_refs and tool_call_ids. The same input with `dropped` builds the
 * block without the claims the seal left out.
 */
export function buildDossierRichTextBlock(input: DossierBlockInput): { block: Record<string, unknown>; warnings: ReadonlyArray<CitationWarning> } {
  const resolved = resolveDossierCitations(input.markdown, input.dossier, {
    ...(input.dropped ? { dropped: input.dropped } : {}),
    ...(input.includeSeriesRefs ? { includeSeriesRefs: input.includeSeriesRefs } : {}),
  });
  const id = dossierAnswerBlockId(input.snapshot_id);
  const block = {
    id,
    kind: "rich_text",
    snapshot_id: input.snapshot_id,
    data_ref: { kind: "rich_text", id, ...(resolved.fact_bindings.length > 0 ? { params: { fact_bindings: resolved.fact_bindings } } : {}) },
    source_refs: resolved.source_refs,
    as_of: input.as_of,
    segments: resolved.segments,
    claim_refs: resolved.claim_refs,
    document_refs: resolved.document_refs,
    provenance_fact_refs: resolved.provenance_fact_refs,
    ...(resolved.provenance_series_specs.length > 0 ? { provenance_series_specs: resolved.provenance_series_specs } : {}),
    subject_refs: input.subject_refs ?? input.dossier.companies.map((company) => ({ kind: "issuer", id: company.issuer_id })),
    tool_call_ids: input.tool_call_ids ?? [],
  };
  return { block, warnings: resolved.warnings };
}

export const dossierAnswerBlockId = (snapshotId: string): string => stableUuid(`block:${snapshotId}:dossier-answer`);

/** The series refs the given chart blocks draw, for includeSeriesRefs. */
export function chartSeriesRefs(blocks: ReadonlyArray<Record<string, unknown>>): Set<string> {
  return new Set(blocks.flatMap((block) => {
    const params = (block.data_ref as { params?: { series_refs?: unknown } } | undefined)?.params;
    return block.kind === "perf_comparison" && Array.isArray(params?.series_refs) ? params.series_refs.filter((ref): ref is string => typeof ref === "string") : [];
  }));
}
