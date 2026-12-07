// The figure check's prose reader (#781, #800, #808): every numeral a text states, and the
// figures a claim's text states. It reads prose with regexes, so a change here moves the
// readings in services/evidence/test/reader-corpus/figure-numeral-readings.txt
// (scripts/reader-corpus-check.ts). Verdicts live in figure-check.ts.

import { endsInHedge } from "./hedge.ts";

export type NumeralId = string & { readonly brand: "NumeralId" };
// amount: a plain number, a currency amount or one with a B/M/K scale; points:
// percentage points; bps: basis points; multiple: 3.2x.
export type NumeralUnit = "amount" | "percent" | "points" | "bps" | "multiple" | "date";
export type Numeral = Readonly<{
  // n1, n2... in the order the text states them.
  id: NumeralId;
  text: string;
  start: number;
  end: number;
  // As written, its own scale applied; negative only when the text gives it a sign.
  value: number;
  // The precision the text claims, scaled like value: one unit of its last digit, a whole
  // number's trailing zeros not counted ("$200B": $100B).
  step: number;
  // One unit of the last digit as written, trailing zeros counted ("$200B": $1B).
  place: number;
  unit: NumeralUnit;
  // The text carries a sign, minus or plus. Parentheses don't sign a number: in prose they
  // hold an aside ("previous close ($176.10)") far more often than an accounting negative.
  signed: boolean;
  // The text carries its own B/M/K scale, so a table's "in millions" doesn't apply.
  scaled: boolean;
  // A hedge right before it ("about", "roughly", "nearly", "~"): it claims no exact value.
  hedged: boolean;
  // The ISO 4217 code its symbol or code names ("$": USD, "HK$": HKD, "€": EUR); none on a
  // bare number, which takes its data's currency (#826).
  currency?: string;
}>;

export const NUMBER = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+`;
// A word suffix ends where no letter or digit follows, so an underscore, as in Markdown italics
// ("_$62.1B_"), ends it as a space would.
const END = String.raw`(?![\p{L}\p{N}])`;
// The currency before an amount: a letter-prefixed dollar or an ISO code that starts no word's
// tail, a dollar sign, or a symbol. "$" alone and "US$" are the US dollar (#826).
// ponytail: "¥" reads as the yen; a filer writing yuan as "¥" needs its code.
const CURRENCIES: Readonly<Record<string, string>> = { "$": "USD", "US$": "USD", "HK$": "HKD", "S$": "SGD", "C$": "CAD", "CA$": "CAD", "A$": "AUD", "AU$": "AUD", "NZ$": "NZD", "€": "EUR", "£": "GBP", "¥": "JPY", RMB: "CNY" };
const CURRENCY = String.raw`(?<![\p{L}\p{N}])(?:(?:US|HK|CA|AU|NZ|[SCA])\$|(?:USD|EUR|GBP|JPY|CNY|RMB|HKD|SGD|CAD|AUD|NZD|CHF)\s?)|\$|[€£¥]`;
// A unit word in any case ("Billion", "BPS"), as a currency code is read only in capitals: an
// id's "-cad2" is no Canadian amount.
const anyCase = (word: string) => `${word.replace(/\p{L}/gu, (letter) => `[${letter}${letter.toUpperCase()}]`)}${END}`;
const WORDS = ["percent", "percentage points?", "pp", "ppts?", "points?", "bps", "bp", "basis points?", "trillion", "billion", "million", "thousand", "tn", "bn", "mn", "mm", "t", "b", "m", "k"];
const SUFFIX = String.raw`\s?(?:%|${WORDS.map(anyCase).join("|")})|(?:${anyCase("x")}|×)`;
const NUMERAL = new RegExp(
  String.raw`(?<date>\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?)?)`
  + String.raw`|(?<sign>(?<![\p{L}\p{N}.%×\]])[-−+](?=(?:${CURRENCY})?\.?\d))?(?<currency>${CURRENCY})?(?<number>${NUMBER})(?<suffix>${SUFFIX})?`,
  "gu",
);
const SCALES: Record<string, number> = { t: 1e12, tn: 1e12, trillion: 1e12, b: 1e9, bn: 1e9, billion: 1e9, m: 1e6, mn: 1e6, mm: 1e6, million: 1e6, k: 1e3, thousand: 1e3 };

function unitOf(suffix: string): { unit: NumeralUnit; scale: number } {
  const word = suffix.trim().toLowerCase();
  if (word === "") return { unit: "amount", scale: 1 };
  if (word === "%" || word === "percent") return { unit: "percent", scale: 1 };
  if (word === "x" || word === "×") return { unit: "multiple", scale: 1 };
  if (word === "bps" || word === "bp" || word.startsWith("basis point")) return { unit: "bps", scale: 1 };
  if (word in SCALES) return { unit: "amount", scale: SCALES[word]! };
  return { unit: "points", scale: 1 };
}

// The last digit's place, a whole number's trailing zeros read as not significant ("$60B",
// "60%" round to tens), so "$200B" matches 209.9B; a strict reading would flag every round
// number a model writes. verdictFor caps the rounding at a tenth of the data (#816).
export function stepOf(digits: string): number {
  const [whole, fraction] = digits.replaceAll(",", "").split(".");
  if (fraction !== undefined) return 10 ** -fraction.length;
  const significant = whole!.replace(/0+$/u, "");
  return significant === "" ? 1 : 10 ** (whole!.length - significant.length);
}

// Every numeral in the text, in order, with ids n1, n2... An ISO date or timestamp is one
// numeral; digits inside a word (FY2026, Q4, MI308) are numerals too, for the labeller.
export function enumerateNumerals(text: string): Numeral[] {
  return [...text.matchAll(NUMERAL)].map((match, i) => {
    const groups = match.groups!;
    const base = {
      id: `n${i + 1}` as NumeralId,
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
      hedged: endsInHedge(text.slice(0, match.index)),
    };
    if (groups.date) return { ...base, value: Number.NaN, step: Number.NaN, place: Number.NaN, unit: "date" as const, signed: false, scaled: false };
    const digits = groups.number!;
    const { unit, scale } = unitOf(groups.suffix ?? "");
    const signed = groups.sign !== undefined;
    const magnitude = Number(digits.replaceAll(",", "")) * scale;
    const place = 10 ** -(digits.split(".")[1]?.length ?? 0);
    const named = groups.currency?.trim();
    const currency = named === undefined ? {} : { currency: CURRENCIES[named] ?? named };
    return { ...base, value: signed && groups.sign !== "+" ? -magnitude : magnitude, step: stepOf(digits) * scale, place: place * scale, unit, signed, scaled: scale !== 1, ...currency };
  });
}

const AFTER_MONTH = /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.? $/u;

// A plain whole number that names rather than counts (#811): joined to a word by a hyphen or
// with a letter right after it ("Form 8-K", "COVID-19", "5G", "53rd"), a year ("of 2026"),
// or a day after its month ("April 16").
// ponytail: a plain 1900 to 2099 reads as a year, so "2025 stores" is no figure; prose writes
// a count that size with a comma ("2,025"), and a year with none.
function namesRatherThanCounts(numeral: Numeral, text: string): boolean {
  if (!/^\d+$/u.test(numeral.text)) return false;
  const [before, after] = [text.slice(0, numeral.start), text.slice(numeral.end)];
  return /^(?:19|20)\d\d$/u.test(numeral.text) || /\p{L}[-‑]$/u.test(before) || /^[-‑]?\p{L}/u.test(after) || (numeral.value <= 31 && AFTER_MONTH.test(before));
}

// The figures a source's text states, in order: its numerals but dates and the digits of a
// name ("MI308", "FY2026", "Q2", "Form 8-K") or a date ("April 16, 2025"), which no answer
// cites as a figure. A claim's k-th figure is entry k - 1, in chat's evidence packet and at
// the seal (#800).
export const statedFigures = (text: string): Numeral[] =>
  enumerateNumerals(text).filter((numeral) => numeral.unit !== "date" && !/\p{L}$/u.test(text.slice(0, numeral.start)) && !namesRatherThanCounts(numeral, text));
