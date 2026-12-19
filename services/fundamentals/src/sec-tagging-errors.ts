// Values a filer tags wrong, read as the same filing's own figures prove them
// (#932). Applied once to every companyfacts download, before extraction and
// the restatement walk read it, so every reader sees one reading.
//
// - A share count filed without its scale: from its FY2023 10-K on, MCD tags
//   716.4 diluted shares where it means 716.4 million. The filing's own net
//   income over its EPS for the same period ties only to the count at a power of
//   1,000 times what is filed, so the value keeps its token and gains that scale.
// - A D&A line its own filing refutes: MCD tags 457M as
//   DepreciationDepletionAndAmortization beside 2,199M of
//   DepreciationAndAmortization for the same year. A broader concept can never
//   be smaller than a narrower one of the same filing and period, so a broad
//   figure below a narrower one, past both figures' printed digits, is a part
//   tagged as the whole and is left out, kept aside as refuted so a repair can
//   retire what was stored from it. Within them it is rounding: Toll Brothers'
//   82,085,000 beside a note's 82,100,000 stands.

import { parseFinancialDecimal, type ExactDecimal } from "../../financial-core/src/exact-decimal.ts";
import { addRationals, compareRationals, multiplyRationals, rationalFromDecimal, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import type { SecCompanyFacts, SecConcept, SecConceptValue, SecShareScale } from "./sec-edgar.ts";

// Each share count with the EPS that divides the same net income.
const SHARE_COUNT_TIES = [
  { shares: "WeightedAverageNumberOfDilutedSharesOutstanding", eps: "EarningsPerShareDiluted" },
  { shares: "WeightedAverageNumberOfSharesOutstandingBasic", eps: "EarningsPerShareBasic" },
] as const;
const NET_INCOME = "NetIncomeLoss";
// ponytail: thousands, millions and billions; a filer's scale is one of these.
const SCALES = [3, 6, 9] as const;

// Broadest first: each concept includes every one after it.
const DA_FAMILY = ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization", "Depreciation"] as const;

export function correctSecTaggingErrors(facts: SecCompanyFacts): SecCompanyFacts {
  const usGaap = facts.facts["us-gaap"];
  if (!usGaap) return facts;
  const corrected: Record<string, SecConcept> = { ...usGaap };
  for (const { shares, eps } of SHARE_COUNT_TIES) {
    const concept = usGaap[shares];
    const counts = concept?.units?.shares;
    if (!concept || !Array.isArray(counts)) continue;
    const perShare = usGaap[eps]?.units?.["USD/shares"] ?? [];
    const income = usGaap[NET_INCOME]?.units?.USD ?? [];
    corrected[shares] = { ...concept, units: { ...concept.units, shares: counts.map((count) => withScale(count, eps, perShare, income)) } };
  }
  DA_FAMILY.forEach((name, index) => {
    const concept = usGaap[name];
    if (!concept?.units) return;
    const narrower = DA_FAMILY.slice(index + 1).flatMap((other) => usGaap[other]?.units?.USD ?? []);
    const filed = concept.units.USD ?? [];
    const refuted = filed.filter((value) => narrower.some((part) => samePlace(part, value) && exceeds(part, value)));
    if (refuted.length > 0) corrected[name] = { ...concept, units: { ...concept.units, USD: filed.filter((value) => !refuted.includes(value)) }, refuted };
  });
  return { ...facts, facts: { ...facts.facts, "us-gaap": corrected } };
}

// Whether a part's figure is above the whole's even at the edges of both figures' printed digits.
function exceeds(part: SecConceptValue, whole: SecConceptValue): boolean {
  const [low, high] = [part.val_token, whole.val_token].map((token) => (token === undefined ? null : read(token)));
  if (!low || !high) return false;
  return compareRationals(subtractRationals(low.value, low.half)!, addRationals(high.value, high.half)!) > 0;
}

function samePlace(a: SecConceptValue, b: SecConceptValue): boolean {
  return a.accn === b.accn && (a.start ?? null) === (b.start ?? null) && a.end === b.end;
}

// The count's scale when the same filing's net income over its EPS for the
// period ties to it, within the printed digits of all three, at one power of
// 1,000 and not as filed. The tie only picks the power of ten, and the
// candidates are 1,000 apart, so the figure stays the filed token.
function withScale(count: SecConceptValue, epsConcept: string, perShare: ReadonlyArray<SecConceptValue>, income: ReadonlyArray<SecConceptValue>): SecConceptValue {
  const eps = onlyToken(perShare.filter((value) => samePlace(value, count)));
  const netIncome = onlyToken(income.filter((value) => samePlace(value, count)));
  if (count.val_token === undefined || eps === null || netIncome === null) return count;
  const fits = (power: number) => ties(count.val_token!, power, netIncome, eps);
  if (fits(0)) return count;
  const powers = SCALES.filter(fits);
  if (powers.length !== 1) return count;
  const scale: SecShareScale = { factor: `1${"0".repeat(powers[0]!)}`, eps_concept: epsConcept, eps, net_income: netIncome };
  return { ...count, scale };
}

// The filing's one token for the place, or null when it states none, two, or one without its token.
function onlyToken(values: ReadonlyArray<SecConceptValue>): string | null {
  const tokens = new Set(values.map((value) => value.val_token ?? null));
  const [token] = tokens;
  return tokens.size === 1 && typeof token === "string" ? token : null;
}

/**
 * Whether count × 10^power lies within net income / EPS, each figure read to
 * half a unit of its printed digits: (N − n) / (E + e) ≤ (S + s) × 10^power and
 * (S − s) × 10^power ≤ (N + n) / (E − e), over magnitudes of a net income and
 * EPS of one sign, cross-multiplied so nothing is divided.
 */
function ties(countToken: string, power: number, netIncomeToken: string, epsToken: string): boolean {
  const [count, netIncome, eps] = [countToken, netIncomeToken, epsToken].map(read);
  if (!count || !netIncome || !eps) return false;
  const signs = [compareRationals(netIncome.value, ZERO), compareRationals(eps.value, ZERO)];
  if (compareRationals(count.value, ZERO) <= 0 || signs[0] === 0 || signs[0] !== signs[1]) return false;
  const n = magnitude(netIncome.value), e = magnitude(eps.value);
  const scale = rationalFromDecimal({ coefficient: 10n ** BigInt(power), scale: 0 })!;
  const high = multiplyRationals(addRationals(count.value, count.half)!, scale)!;
  const low = multiplyRationals(subtractRationals(count.value, count.half)!, scale)!;
  const lowerBound = compareRationals(multiplyRationals(high, addRationals(e, eps.half)!)!, subtractRationals(n, netIncome.half)!) >= 0;
  const epsLow = subtractRationals(e, eps.half)!;
  const upperBound = compareRationals(epsLow, ZERO) <= 0 || compareRationals(multiplyRationals(low, epsLow)!, addRationals(n, netIncome.half)!) <= 0;
  return lowerBound && upperBound;
}

const ZERO = rationalFromDecimal({ coefficient: 0n, scale: 0 })!;

function magnitude(value: ExactRational): ExactRational {
  return compareRationals(value, ZERO) < 0 ? subtractRationals(ZERO, value)! : value;
}

// A token's value and half a unit of its last printed digit: a decimal's last
// place, or for a whole number its lowest nonzero digit, the coarsest rounding
// its zeros allow.
function read(token: string): { value: ExactRational; half: ExactRational } | null {
  const parsed = parseFinancialDecimal(token);
  if (!parsed.ok) return null;
  const value = rationalFromDecimal(parsed.value);
  const half = rationalFromDecimal(halfUnit(parsed.value));
  return value && half ? { value, half } : null;
}

function halfUnit({ coefficient, scale }: ExactDecimal): ExactDecimal {
  let exponent = -scale;
  for (let rest = coefficient < 0n ? -coefficient : coefficient; scale <= 0 && rest !== 0n && rest % 10n === 0n; rest /= 10n) exponent += 1;
  // Half of 10^exponent is 5 × 10^(exponent − 1).
  return { coefficient: 5n, scale: 1 - exponent };
}
