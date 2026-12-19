import assert from "node:assert/strict";
import test from "node:test";
import { FINANCE_LEASE_KEYS, placeFinanceLeases, type FinanceLeaseKey, type FinanceLeaseLine, type FinanceLeasePlacement } from "../src/definitions.ts";
import { rationalFromDecimal, type ExactRational } from "../src/rational.ts";

// Whether total debt counts each finance lease once (#949), over every mix of stated figures, debt lines and named lines.
const money = (value: number): ExactRational => rationalFromDecimal({ coefficient: BigInt(value), scale: 0 })!;
// Undefined: not stated. Null: stated with no usable figure. No trailing zeros, so a printed unit is one dollar.
type Figure = number | null | undefined;
const FIGURES: ReadonlyArray<Figure> = [undefined, null, 0, 1001, 2002, 3003];
const [CURRENT, NONCURRENT, WHOLE] = FINANCE_LEASE_KEYS;
const DEBTS: ReadonlyArray<Readonly<Record<string, number>>> = [
  {}, { debt_current: 2002, long_term_debt_noncurrent: 9009 }, { long_term_debt_noncurrent: 1001 },
  { long_term_debt_and_lease_current: 1001, long_term_debt_and_lease_noncurrent: 9009 }, { long_term_debt_and_lease_current: 0, long_term_debt_and_lease_noncurrent: 9009 },
  { long_term_debt_and_lease_current: 9009, long_term_debt_and_lease_noncurrent: 0 }, { debt_current: 9009, long_term_debt_and_lease_noncurrent: 9009 }, { debt_current: 0, long_term_debt_and_lease_noncurrent: 9009 },
];
const LINES: ReadonlyArray<FinanceLeaseLine["kind"] | undefined> = [undefined, "own", "other", "debt", "split"];
const DEBT_LINE: Readonly<Record<FinanceLeaseKey, ReadonlyArray<string>>> = { [CURRENT]: ["debt_current"], [NONCURRENT]: ["long_term_debt_noncurrent"], [WHOLE]: ["debt_current", "long_term_debt_noncurrent"] };

type Case = Readonly<{ figures: Readonly<Record<FinanceLeaseKey, Figure>>; debt: Readonly<Record<string, number>>; kinds: Readonly<Record<FinanceLeaseKey, FinanceLeaseLine["kind"] | undefined>> }>;
function place({ figures, debt, kinds }: Case): FinanceLeasePlacement[] {
  return placeFinanceLeases(
    new Map(FINANCE_LEASE_KEYS.flatMap((key) => (figures[key] === undefined ? [] : [[key, figures[key] === null ? null : money(figures[key]!)] as const]))),
    new Map(Object.entries(debt).map(([key, value]) => [key, money(value)])),
    new Map(FINANCE_LEASE_KEYS.flatMap((key): Array<[FinanceLeaseKey, FinanceLeaseLine]> => {
      const kind = kinds[key];
      return kind === undefined || figures[key] === undefined ? [] : [[key, kind === "debt" ? { line: key, kind, metric_keys: DEBT_LINE[key] } : { line: key, kind }]];
    })),
  );
}

/**
 * What each certified reading must satisfy, or why it does not. A figure that cannot be used may still be held: a debt and
 * lease line holds its term's lease by definition, whatever that lease comes to, so the sum does not need it.
 */
function wrong(input: Case, placed: ReadonlyArray<FinanceLeasePlacement>): string | null {
  const { figures, debt, kinds } = input;
  const [current, noncurrent, whole] = FINANCE_LEASE_KEYS.map((key) => figures[key]);
  if (placed.some((lease) => lease === undefined)) return "an undefined placement";
  if (placed.some((lease) => lease.placed === "unplaced")) return null;
  if (placed.some((lease) => lease.placed === "held" && lease.by === "")) return "a lease held by no line";
  const stated = FINANCE_LEASE_KEYS.filter((key) => figures[key] !== undefined);
  const counted = placed.filter((lease) => lease.placed === "counted");
  if (stated.some((key) => figures[key] === null) && (counted.some((lease) => figures[lease.metric_key] == null) || !placed.some((lease) => lease.placed === "held"))) return "a figure that cannot be used is certified";
  if (stated.some((key) => figures[key] === null && !placed.some((lease) => lease.metric_key === key || lease.metric_key === WHOLE))) return "a figure that cannot be used is left out";
  const parts = [current, noncurrent];
  if (whole != null && parts.every((part) => part != null) && Math.abs(parts[0]! + parts[1]! - whole) > 1.5) return "parts and an undivided figure that disagree";
  if (whole != null && parts.some((part) => part != null && part > whole + 1)) return "a part above the undivided figure";
  // Each term's amount, the rest of an undivided figure where only one part is stated.
  const rest = (part: Figure, other: Figure): Figure => (part !== undefined ? part : whole != null && other != null ? whole - other : undefined);
  const terms = { [CURRENT]: rest(current, noncurrent), [NONCURRENT]: rest(noncurrent, current) };
  if (stated.every((key) => figures[key] !== null)) {
    const amount = whole ?? (current ?? 0) + (noncurrent ?? 0);
    if (Math.abs(placed.reduce((sum, lease) => sum + figures[lease.metric_key]!, 0) - amount) > 1.5) return "leases that do not come to the amount stated";
  }
  const holders = { [CURRENT]: debt.long_term_debt_and_lease_current ?? debt.debt_current ?? 0, [NONCURRENT]: debt.long_term_debt_and_lease_noncurrent ?? 0 };
  for (const lease of placed) {
    const covers = lease.metric_key === WHOLE ? [CURRENT, NONCURRENT] as const : [lease.metric_key as typeof CURRENT];
    for (const term of covers) {
      const value = terms[term];
      if (value === 0) continue;
      const namer = kinds[term] !== undefined && figures[term] !== undefined ? term : WHOLE;
      const kind = figures[namer] === undefined ? undefined : kinds[namer];
      const ofTerm = Object.entries(debt).filter(([key]) => key.endsWith("_noncurrent") === (term === NONCURRENT)).map(([, amount]) => amount);
      if (kind === "split") return `${term} is in a line shared with debt`;
      if (lease.placed === "counted" && kind === "debt") return `${term} is in a debt line and counted again`;
      if (lease.placed === "counted" && kind === undefined && ofTerm.some((amount) => amount > 0 && amount >= (value ?? 0))) return `${term} is counted beside a debt line that may hold it`;
      if (lease.placed === "held" && kind === "debt") {
        const lines = DEBT_LINE[namer].map((key) => debt[key] ?? 0);
        if (lines.some((amount) => amount <= 0) || lines.reduce((sum, amount) => sum + amount, 0) < (value ?? 0)) return `${term} is left out, and the debt line named cannot hold it`;
      }
      if (lease.placed === "held" && (kind === "own" || kind === "other")) return `${term} is in no debt line and left out`;
      if (lease.placed === "held" && kind === undefined && (holders[term] <= 0 || (value != null && holders[term] < value))) return `${term} is left out, and its debt and lease line cannot hold it`;
    }
  }
  if (kinds[WHOLE] === "own" && whole !== undefined && counted.some((lease) => lease.metric_key === WHOLE)
    && [CURRENT, NONCURRENT].some((key) => kinds[key] === "own" && figures[key] !== undefined && figures[key] !== 0)) return "two lines of their own, one counted";
  return null;
}

test("no mix of stated leases, debt lines and named lines certifies a lease twice, leaves one out, or throws (#949)", () => {
  const failures = new Map<string, string>();
  let certified = 0;
  let cases = 0;
  for (const current of FIGURES) for (const noncurrent of FIGURES) for (const whole of FIGURES) for (const debt of DEBTS) {
    for (const a of LINES) for (const b of LINES) for (const c of LINES) {
      const input: Case = { figures: { [CURRENT]: current, [NONCURRENT]: noncurrent, [WHOLE]: whole } as Case["figures"], debt, kinds: { [CURRENT]: a, [NONCURRENT]: b, [WHOLE]: c } as Case["kinds"] };
      cases += 1;
      let placed: FinanceLeasePlacement[];
      let why: string | null;
      try {
        placed = place(input);
        why = wrong(input, placed);
        if (placed.every((lease) => lease?.placed !== "unplaced")) certified += 1;
      } catch (error) {
        placed = [];
        why = `throws ${String(error)}`;
      }
      if (why !== null && !failures.has(why)) failures.set(why, JSON.stringify({ ...input, placed }, (_, value) => (typeof value === "bigint" ? String(value) : value)));
    }
  }
  assert.deepEqual([...failures], []);
  assert.ok(certified > cases / 20, `${certified} of ${cases} certify: the rule withholds nearly everything`);
});

test("a lease is withheld only for cause (#949)", () => {
  const none = { [CURRENT]: undefined, [NONCURRENT]: undefined, [WHOLE]: undefined };
  const reads = (figures: Partial<Case["figures"]>, debt: Case["debt"], kinds: Partial<Case["kinds"]> = {}) =>
    place({ figures: { ...none, ...figures } as Case["figures"], debt, kinds: { ...none, ...kinds } as Case["kinds"] }).map(({ metric_key, placed }) => `${metric_key} ${placed}`);
  // Publix FY2025: 841M of 875M is noncurrent, beside 2M of noncurrent debt and no current debt.
  assert.deepEqual(reads({ [NONCURRENT]: 841_000_000, [WHOLE]: 875_000_000 }, { long_term_debt_noncurrent: 2_000_000 }), [`${WHOLE} counted`]);
  // Boeing FY2025: each term fits its own debt and lease line. Cadiz FY2018: the 420K left for the current line does not fit its 59K.
  assert.deepEqual(reads({ [CURRENT]: 111_000_000, [WHOLE]: 250_000_000 }, { debt_current: 8_461_000_000, long_term_debt_and_lease_noncurrent: 45_637_000_000 }), [`${WHOLE} held`]);
  assert.deepEqual(reads({ [NONCURRENT]: 14_411_000, [WHOLE]: 14_831_000 }, { long_term_debt_and_lease_current: 59_000, long_term_debt_and_lease_noncurrent: 150_657_000 }), [`${WHOLE} unplaced`]);
  // NXP FY2020 and Halliburton FY2023: an undivided lease beside a current line at zero has a current part in no line read.
  assert.deepEqual(reads({ [WHOLE]: 24_000_000 }, { long_term_debt_and_lease_current: 0, long_term_debt_and_lease_noncurrent: 7_609_000_000 }), [`${WHOLE} unplaced`]);
  assert.deepEqual(reads({ [WHOLE]: 164_000_000 }, { debt_current: 0, long_term_debt_and_lease_noncurrent: 7_636_000_000 }), [`${WHOLE} unplaced`]);
  // Each figure is rounded to its own last digit: Brookdale FY2024, Cel-Sci FY2025, Amkor FY2025, XPO FY2025.
  const other = { [CURRENT]: "other", [NONCURRENT]: "other" } as const;
  const both = [`${CURRENT} counted`, `${NONCURRENT} counted`];
  for (const [current, noncurrent, whole] of [[37_007_000, 266_895_000, 303_900_000], [2_273_797, 5_684_127, 7_958_000], [44_046_000, 105_000_000, 149_081_000], [54_000_000, 195_000_000, 248_000_000]] as const) {
    assert.deepEqual(reads({ [CURRENT]: current, [NONCURRENT]: noncurrent, [WHOLE]: whole }, {}, other), both, `${whole}`);
  }
  // Par Pacific FY2025, AGCO FY2025, and round figures far apart.
  for (const [current, noncurrent, whole] of [[2_303_000, 12_002_000, 14_093_000], [300_000, 5_700_000, 5_800_000], [100_000_000, 200_000_000, 400_000_000]] as const) {
    assert.deepEqual(reads({ [CURRENT]: current, [NONCURRENT]: noncurrent, [WHOLE]: whole }, {}, other), [`${WHOLE} unplaced`], `${whole}`);
  }
});
