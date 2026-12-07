// The figure check's core (#781, #800): each numeral's verdict against the values its label
// points at, its numerals read by figure-numerals.ts. Generic over the pointer R: the eval
// points at the golden dataset, and chat is to point at its evidence packet. A labeller
// decides what each numeral is; this module only reads numerals and compares.
//
// ponytail: float arithmetic with a precision tolerance. It judges prose against data and
// publishes no value, so it stays off rational.ts.

import { enumerateNumerals, NUMBER, stepOf, type Numeral, type NumeralUnit } from "./figure-numerals.ts";

// The reader is its own module, registered with its corpus (#808); its exports stay here too.
export { enumerateNumerals, statedFigures, type Numeral, type NumeralId, type NumeralUnit } from "./figure-numerals.ts";

// --- labels ------------------------------------------------------------------------

// A value as the data holds it: an amount (dollars, shares), a fraction (a margin, a
// growth rate, a share), points (a change between two fractions, as a fraction: a margin
// up 3.3 points is 0.033, never a percent) or a ratio (a multiple). An amount may name its
// ISO 4217 currency; one that names none compares by value with any (#826).
export type Quantity = Readonly<{ kind: "amount" | "fraction" | "points" | "ratio"; value: number; currency?: string }>;

export const DERIVATIONS = ["margin", "growth", "difference", "ratio", "share_of_total", "sum", "lowest", "highest", "floor", "ceiling"] as const;
export type Derivation = (typeof DERIVATIONS)[number];
// The values in add, less those in subtract, over the sum of those in over when it is
// given. One value is add [it]; a trailing four-quarter total adds four quarters; operating
// expenses are add [gross profit] subtract [operating income]; a margin, as an operand of
// a margin change, has its revenue in over. lowest and highest state the least or greatest
// operand; a floor or a ceiling bounds them all ("above 53% in each quarter").
export type Operand<R> = Readonly<{ add: ReadonlyArray<R>; subtract: ReadonlyArray<R>; over: ReadonlyArray<R> | null }>;
export type Sign = "+" | "-" | null;
export type Scale = "thousands" | "millions" | "billions" | null;
export type FigureLabel<R> =
  | Readonly<{ basis: "reported"; source: R; sign: Sign; scale: Scale }>
  | Readonly<{ basis: "derived"; derivation: Derivation; operands: ReadonlyArray<Operand<R>>; sign: Sign; scale: Scale }>
  // About a value the data does not hold: another metric, period or company.
  | Readonly<{ basis: "off_file"; what: string }>;
export type ValueOf<R> = (ref: R) => Quantity | undefined;

// --- verdicts ------------------------------------------------------------------------

export type Verdict =
  | Readonly<{ kind: "matched" }>
  | Readonly<{ kind: "derived_ok" }>
  // Within one and a half units of the last digit as written and off in it, or hedged
  // ("about 25%") and otherwise matched: linked, never sent back for a rewrite.
  | Readonly<{ kind: "near"; expected: Quantity }>
  | Readonly<{ kind: "wrong"; expected: Quantity }>
  | Readonly<{ kind: "not_checkable"; reason: string }>;

// The numbers a quantity reads as in a unit. A fraction (margin, growth, share) or points
// read as percent, points or basis points (verdictFor refuses points as a percent); a
// ratio as a multiple; an amount only as an amount. A bare table number may be a percent or
// a plain fraction, so it's read both ways.
export function writtenAs({ kind, value }: Quantity, unit: NumeralUnit): number[] {
  if (kind === "amount") return unit === "amount" ? [value] : [];
  if (unit === "percent" || unit === "points") return [value * 100];
  if (unit === "bps") return [value * 10_000];
  if (unit === "multiple") return kind === "ratio" ? [value] : [];
  return [value * 100, value];
}

// The quantity a numeral states, as writtenAs would write it: a percent, points or basis
// points as a fraction, a multiple as a ratio, anything else as an amount. A date states none.
export function statedQuantity({ unit, value, currency }: Numeral): Quantity | undefined {
  switch (unit) {
    case "date":
      return undefined;
    case "percent":
      return { kind: "fraction", value: value / 100 };
    case "points":
      return { kind: "points", value: value / 100 };
    // ponytail: basis points state a level as often as a change (a 150 bps spread), so they
    // stay a fraction; a percent on a claim's bps change then matches.
    case "bps":
      return { kind: "fraction", value: value / 10_000 };
    case "multiple":
      return { kind: "ratio", value };
    case "amount":
      return inCurrency({ kind: "amount", value }, currency);
  }
}

// The data's value in the figure's unit. A bare number reads a fraction two ways ("41",
// "0.41"), so this keeps the one nearer the figure's size.
export function writtenLike(numeral: Numeral, expected: Quantity): number | undefined {
  const size = (option: number) => Math.abs(Math.abs(option) - Math.abs(numeral.value));
  return writtenAs(expected, numeral.unit).sort((a, b) => size(a) - size(b))[0];
}

// Equal at the precision shown: within half the last digit's place.
export const withinPrecision = (shown: number, actual: number, step: number) =>
  Math.abs(shown - actual) <= step / 2 + 1e-9 * Math.max(Math.abs(shown), Math.abs(actual), step);

const oneKind = (values: ReadonlyArray<Quantity>) => new Set(values.map((value) => value.kind)).size <= 1;

// The currency the amounts among values name: undefined when none names one, null when two
// name different ones, which no derivation combines (#826).
function currencyOf(values: ReadonlyArray<Quantity>): string | undefined | null {
  const named = new Set(values.flatMap((value) => (value.kind === "amount" && value.currency !== undefined ? [value.currency] : [])));
  return named.size > 1 ? null : [...named][0];
}
const inCurrency = (quantity: Quantity, currency: string | null | undefined): Quantity =>
  quantity.kind === "amount" && currency ? { ...quantity, currency } : quantity;

function operandValue<R>(operand: Operand<R>, valueOf: ValueOf<R>): Quantity | string {
  const read = (refs: ReadonlyArray<R>) => refs.map(valueOf);
  const [add, subtract, over] = [read(operand.add), read(operand.subtract), read(operand.over ?? [])];
  const known = (values: ReadonlyArray<Quantity | undefined>): values is Quantity[] => values.every((value) => value !== undefined);
  if (add.length === 0 || !known(add) || !known(subtract) || !known(over)) return "an operand isn't in the data";
  if (!oneKind([...add, ...subtract]) || !oneKind(over)) return "an operand mixes amounts and ratios";
  const currency = currencyOf([...add, ...subtract, ...over]);
  if (currency === null) return "an operand mixes currencies";
  const value = add.reduce((sum, term) => sum + term.value, 0) - subtract.reduce((sum, term) => sum + term.value, 0);
  if (operand.over === null) return inCurrency({ kind: add[0]!.kind, value }, currency);
  const denominator = over.reduce((sum, term) => sum + term.value, 0);
  return denominator === 0 ? "it divides by zero" : { kind: "fraction", value: value / denominator };
}

// A derived figure recomputed from its operands: two, in their order; any number for a sum,
// a floor or a ceiling, and two or more for lowest and highest, each of one kind; one for a
// margin, share or ratio whose operand already has its denominator in over. A floor is its
// least operand and a ceiling its greatest, which verdictFor reads as bounds. A
// difference written as one operand ({add: [A], subtract: [B]}) is the two, A and B, once
// it reads as one operand (no mix of amounts and ratios).
export function derive<R>(label: Extract<FigureLabel<R>, { basis: "derived" }>, valueOf: ValueOf<R>): Quantity | string {
  const { derivation } = label;
  const [only] = label.operands;
  const split = derivation === "difference" && label.operands.length === 1 && only!.subtract.length > 0;
  const whole = split ? operandValue(only!, valueOf) : null;
  if (typeof whole === "string") return whole;
  const operands = split
    ? [{ add: only!.add, subtract: [], over: only!.over }, { add: only!.subtract, subtract: [], over: only!.over }]
    : label.operands;
  const values = operands.map((operand) => operandValue(operand, valueOf));
  const failed = values.find((value) => typeof value === "string");
  const quantities = values.filter((value): value is Quantity => typeof value !== "string");
  if (derivation === "sum" || isExtreme(derivation)) {
    const least = derivation === "lowest" || derivation === "highest" ? 2 : 1;
    if (operands.length < least) return least === 1 ? `${derivation} needs an operand` : `${derivation} needs two operands or more, got ${operands.length}`;
    if (failed !== undefined) return failed;
    const read = isExtreme(derivation) ? quantities.map((quantity, i) => asRanged(operands[i]!, quantity)) : quantities;
    if (!oneKind(read)) return `a ${derivation} of ratios and amounts`;
    const currency = currencyOf(read);
    if (currency === null) return `a ${derivation} of amounts in different currencies`;
    const terms = read.map((term) => term.value);
    return inCurrency({ kind: read[0]!.kind, value: derivation === "sum" ? terms.reduce((sum, term) => sum + term, 0) : EXTREMES[derivation](...terms) }, currency);
  }
  const level = derivation === "margin" || derivation === "share_of_total" || derivation === "ratio";
  if (level && operands.length === 1 && operands[0]!.over?.length) {
    return failed ?? { kind: derivation === "ratio" ? "ratio" : "fraction", value: quantities[0]!.value };
  }
  if (operands.length !== 2) return `${derivation} needs two operands, got ${operands.length}`;
  if (failed !== undefined) return failed;
  const [a, b] = quantities as [Quantity, Quantity];
  if (derivation === "difference" && a.kind !== b.kind) return "a difference between a ratio and an amount";
  const currency = currencyOf([a, b]);
  if (currency === null) return `a ${derivation} of amounts in different currencies`;
  // A difference between two fractions is a change, in points, unless both are shares of one
  // total: gross margin less operating margin is operating costs' share of revenue.
  const total = (operand: Operand<R>) => operand.over?.reduce((sum, ref) => sum + valueOf(ref)!.value, 0);
  const [over0, over1] = [total(operands[0]!), total(operands[1]!)];
  const share = over0 !== undefined && over1 !== undefined && withinPrecision(over0, over1, 0);
  const result: Quantity = {
    margin: { kind: "fraction", value: a.value / b.value },
    share_of_total: { kind: "fraction", value: a.value / b.value },
    growth: { kind: "fraction", value: (b.value - a.value) / Math.abs(a.value) },
    ratio: { kind: "ratio", value: a.value / b.value },
    difference: inCurrency({ kind: a.kind === "fraction" && !share ? "points" : a.kind, value: a.value - b.value }, currency),
  }[derivation] as Quantity;
  return Number.isFinite(result.value) ? result : "it divides by zero";
}

const EXTREMES = { lowest: Math.min, floor: Math.min, highest: Math.max, ceiling: Math.max } as const;
const isExtreme = (derivation: Derivation): derivation is keyof typeof EXTREMES => derivation in EXTREMES;

export type Bound<R> = Extract<FigureLabel<R>, { basis: "derived" }> & Readonly<{ derivation: "floor" | "ceiling" }>;
const isBound = <R>(label: FigureLabel<R>): label is Bound<R> => label.basis === "derived" && (label.derivation === "floor" || label.derivation === "ceiling");

// An operand's value as a range or a bound reads it: a difference of two fractions with no
// denominator is a change in points ("the largest step was 0.34 points", "within 0.2 points
// of the peak"), so "10%" for a ten-point change is points shown as a percent.
const asRanged = <R>(operand: Operand<R>, value: Quantity): Quantity =>
  value.kind === "fraction" && operand.subtract.length > 0 && operand.over === null ? { kind: "points", value: value.value } : value;

// A floor or a ceiling's operands as it compares them, once derive has read each.
function boundOperands<R>(label: Bound<R>, valueOf: ValueOf<R>): Quantity[] {
  return label.operands.map((operand) => asRanged(operand, operandValue(operand, valueOf) as Quantity));
}

const SCALE_WORDS = { thousands: 1e3, millions: 1e6, billions: 1e9 } as const;
const tableScale = (numeral: Numeral, scale: Scale) => (numeral.unit === "amount" && !numeral.scaled && scale ? SCALE_WORDS[scale] : 1);

// The sign a figure's words give it, as verdictFor compares it. A margin, share or ratio is
// a level: "fell to 60.5%" says how it moved, not that it is negative. A difference leaves
// its words to the relation check, since "AMD's margin is 12.5 points lower" names the
// operands in either order. A floor or a ceiling compares as boundOperands reads it.
// ponytail: an unsigned negative margin ("an operating loss of 1.7% of revenue") is then
// compared by size.
export const wordSign = (label: FigureLabel<unknown>): Sign =>
  label.basis === "off_file" || (label.basis === "derived" && ["margin", "share_of_total", "ratio", "difference", "floor", "ceiling"].includes(label.derivation)) ? null : label.sign;

// A numeral that names its currency states an amount in it (#826): never a percent, points
// or a multiple ("$74.4" is no 74.4% margin), and never an amount the data holds in another
// currency, which is wrong at any value. null leaves the verdict to the value.
function namedCurrency(numeral: Numeral, expected: Quantity, what: string): Verdict | null {
  if (numeral.currency === undefined) return null;
  if (expected.kind !== "amount") return { kind: "not_checkable", reason: `a ${what} shown as a ${numeral.currency} amount` };
  return expected.currency === undefined || expected.currency === numeral.currency ? null : { kind: "wrong", expected };
}

// One numeral's verdict. It matches within half its step: a round figure ("$200B") rounds at
// its last nonzero digit, but never further than a tenth of the data ("$100B" is not 62.1B)
// nor finer than its last digit as written. It is near within one and a half units of its
// last digit as written, trailing zeros counted, so "$62.2B" is near 62.1B and "$70B" is
// wrong; a hedged figure that would match is near (#816). The text's own sign wins; failing
// that the sign its words give (wordSign); with neither, only the size is compared ("a loss
// of $134M" against -134M). A difference's operands are [first, the value subtracted from
// it]. A change in points shown as a percent is wrong at any value, so its correction names
// points. A floor or ceiling compares each operand as boundOperands reads it, in the
// numeral's one written form, and is wrong with the operand that breaks it most as expected.
export function verdictFor<R>(numeral: Numeral, label: FigureLabel<R>, valueOf: ValueOf<R>): Verdict {
  if (numeral.unit === "date") return { kind: "not_checkable", reason: "a date labelled as a figure" };
  if (label.basis === "off_file") return { kind: "not_checkable", reason: `${label.what} isn't in the data` };
  const scale = tableScale(numeral, label.scale);
  const [step, place] = [numeral.step * scale, numeral.place * scale];
  const sign = wordSign(label);
  const shown = numeral.value * scale * (!numeral.signed && sign === "-" ? -1 : 1);
  const bySign = numeral.signed || sign !== null;
  const fits = (actual: number, places: number) => withinPrecision(bySign ? shown : Math.abs(shown), bySign ? actual : Math.abs(actual), places);
  const judged = (expected: Quantity, what: string, ok: "matched" | "derived_ok"): Verdict => {
    const named = namedCurrency(numeral, expected, what);
    if (named !== null) return named;
    const options = writtenAs(expected, numeral.unit);
    if (options.length === 0) return { kind: "not_checkable", reason: `a ${what} shown as ${numeral.unit}` };
    if (expected.kind === "points" && numeral.unit === "percent") return { kind: "wrong", expected };
    // A step of a fifth of the data is a window of a tenth.
    const equal = (actual: number) => fits(actual, Math.max(place, Math.min(step, Math.abs(actual) / 5)));
    if (!numeral.hedged && options.some(equal)) return { kind: ok };
    return options.some((actual) => fits(actual, place * 3) || (numeral.hedged && equal(actual))) ? { kind: "near", expected } : { kind: "wrong", expected };
  };
  if (label.basis === "reported") {
    const actual = valueOf(label.source);
    return actual === undefined ? { kind: "not_checkable", reason: "its source isn't in the data" } : judged(actual, `reported ${actual.kind}`, "matched");
  }
  const result = derive(label, valueOf);
  if (typeof result === "string") return { kind: "not_checkable", reason: result };
  if (!isBound(label)) return judged(result, label.derivation, "derived_ok");
  const values = boundOperands(label, valueOf);
  const [{ kind }] = values as [Quantity];
  if (!oneKind(values)) return { kind: "not_checkable", reason: `a ${label.derivation} over changes and levels` };
  const what = `${label.derivation} over ${kind === "points" ? kind : `${kind}s`}`;
  const named = namedCurrency(numeral, result, what);
  if (named !== null) return named;
  // An unsigned bound over amounts that are losses, or break even, reads two ways: "losses
  // stayed under $200M" bounds their size, "operating income stayed above $100M" their value.
  // It reads no word, so it judges neither; a bound otherwise compares signed, as "above 5%"
  // over -6% fails.
  const losses = values.every((value) => value.value <= 0) && values.some((value) => value.value < 0);
  if (!numeral.signed && kind === "amount" && losses) return { kind: "not_checkable", reason: `a ${label.derivation} over losses, unsigned` };
  // One written form for every operand: a bare number bounds only amounts, since "10" may be
  // 10% or 0.10.
  const written = values.map((value) => writtenAs(value, numeral.unit));
  if (written.some((options) => options.length !== 1)) return { kind: "not_checkable", reason: `a ${what} shown as ${numeral.unit}` };
  const bound = numeral.value * scale;
  // How far each operand passes the bound: below a floor, above a ceiling.
  const past = written.map(([value]) => (label.derivation === "floor" ? bound - value! : value! - bound));
  const worst = past.indexOf(Math.max(...past));
  if (kind === "points" && numeral.unit === "percent") return { kind: "wrong", expected: values[worst]! };
  // ponytail: a bound holds within a hundredth of its last place as written, so "above 53%"
  // holds on 52.996% and fails on 52.96%. It reads no word, so "above" and "at least" are
  // one bound; read the word when a strict bound matters.
  return past[worst]! <= place / 100 + 1e-9 * Math.max(Math.abs(bound), place) ? { kind: "derived_ok" } : { kind: "wrong", expected: values[worst]! };
}

// The data's value as the figure would have written it, for a request to correct it: at
// the figure's precision, with its currency sign, scale and unit ("34%" for an answer's
// "41%", not "34.45%"), a round figure rounded as verdictFor reads it ("$70B" for "$60B",
// "$62B" for "$100B"). An unsigned figure gets the size, since its words carry the sign,
// signed only when the data turns them ("+58%" for "fell 58%"; #817). label is the
// figure's: its words' sign, and its scale for a bare amount in a table "in millions".
// Points shown as a percent are written in points ("3.3 percentage points" for "3.3%").
// finer adds decimals past the figure's own: a broken bound's operand is written at a
// hundredth of its last place ("52.80%" under "above 53%"), where it breaks the bound.
// signed writes the data's own minus, as a signed figure or a bound compared signed has it.
export function atPrecisionOf(numeral: Numeral, expected: Quantity, label: FigureLabel<unknown> | null = null, finer = 0, signed = numeral.signed): string {
  const value = writtenLike(numeral, expected);
  const digits = new RegExp(NUMBER, "u").exec(numeral.text);
  if (value === undefined || numeral.unit === "date" || digits === null) return String(expected.value);
  const step = stepOf(digits[0]);
  const own = 10 ** Math.round(Math.log10(numeral.step / step));
  const size = Math.abs(value) / (own * tableScale(numeral, label?.basis === "off_file" ? null : (label?.scale ?? null)));
  const decimals = (digits[0].split(".")[1]?.length ?? 0) + finer;
  const at = (unit: number) => Math.round(size / unit) * unit;
  const rounded = finer === 0 && Math.abs(at(step) - size) <= size / 10 ? at(step) : at(10 ** -decimals);
  const written = rounded.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: digits[0].includes(",") });
  const minus = /^[-−]/u.test(numeral.text) ? numeral.text[0]! : "-";
  const words = signed || label === null ? null : wordSign(label);
  const turned = words !== null && (words === "-") !== (value < 0);
  const sign = rounded === 0 ? "" : value < 0 ? (signed || turned ? minus : "") : numeral.text.startsWith("+") || turned ? "+" : "";
  const unit = expected.kind === "points" && numeral.unit === "percent" ? " percentage points" : numeral.text.slice(digits.index + digits[0].length);
  const other = expected.currency !== undefined && numeral.currency !== undefined && expected.currency !== numeral.currency;
  return `${sign}${other ? `${expected.currency} ` : numeral.text.slice(numeral.signed ? 1 : 0, digits.index)}${written}${unit}`;
}

// --- linked figures ------------------------------------------------------------------

// A figure as a rich_text figure segment links it (#800): its text as the answer wrote it,
// and, when derived, its derivation over its sources by index. Without a derivation it
// reports its one source. Chat links a figure only when this verdict lets it, and the seal
// recomputes it from the values it verifies.
export type LinkedFigure = Readonly<{ text: string; sources: ReadonlyArray<unknown>; derivation?: Derivation; operands?: ReadonlyArray<Operand<number>>; near?: boolean }>;

export function linkedVerdict(figure: LinkedFigure, valueOf: ValueOf<number>): Verdict {
  const numerals = enumerateNumerals(figure.text);
  if (numerals.length !== 1) return { kind: "not_checkable", reason: `its text states ${numerals.length} figures` };
  const { derivation, operands } = figure;
  if (derivation === undefined) {
    if (operands !== undefined) return { kind: "not_checkable", reason: "operands without a derivation" };
    if (figure.sources.length !== 1) return { kind: "not_checkable", reason: `a reported figure has one source, not ${figure.sources.length}` };
    return verdictFor(numerals[0]!, { basis: "reported", source: 0, sign: null, scale: null }, valueOf);
  }
  if (operands === undefined) return { kind: "not_checkable", reason: "a derivation without operands" };
  return verdictFor(numerals[0]!, { basis: "derived", derivation, operands, sign: null, scale: null }, valueOf);
}
