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
  // A part with no usable figure is what the other leaves of a known undivided figure; nothing left says only it is unknown.
  const rest = (part: Figure, other: Figure): Figure => (part != null ? part : whole != null && other != null && (part === undefined || whole > other) ? whole - other : part);
  const terms = { [CURRENT]: rest(current, noncurrent), [NONCURRENT]: rest(noncurrent, current) };
  if (stated.every((key) => figures[key] !== null)) {
    const amount = whole ?? (current ?? 0) + (noncurrent ?? 0);
    // A term placed with no row of its own is the rest of the undivided figure.
    const figure = (key: FinanceLeaseKey) => figures[key] ?? (key === WHOLE ? undefined : terms[key]);
    if (Math.abs(placed.reduce((sum, lease) => sum + figure(lease.metric_key)!, 0) - amount) > 1.5) return "leases that do not come to the amount stated";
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
  const subtotal = [current, noncurrent].every((part, i) => part != null && part > 0 && kinds[[CURRENT, NONCURRENT][i]!] === "own");
  if (kinds[WHOLE] === "own" && whole !== undefined && whole !== 0 && !subtotal
    && [CURRENT, NONCURRENT].some((key) => kinds[key] === "own" && figures[key] !== undefined && figures[key] !== 0)) return "two lines of their own, read as one lease";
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

const NONE = { [CURRENT]: undefined, [NONCURRENT]: undefined, [WHOLE]: undefined };
const reads = (figures: Partial<Case["figures"]>, debt: Case["debt"], kinds: Partial<Case["kinds"]> = {}) =>
  place({ figures: { ...NONE, ...figures } as Case["figures"], debt, kinds: { ...NONE, ...kinds } as Case["kinds"] }).map(({ metric_key, placed }) => `${metric_key} ${placed}`);

test("an undivided lease larger than the lines that hold its terms together is unplaced, a part with no figure beside it (#957)", () => {
  assert.deepEqual(reads({ [NONCURRENT]: null, [WHOLE]: 250_000_000 }, { long_term_debt_and_lease_current: 50_000_000, long_term_debt_and_lease_noncurrent: 74_700_000 }), [`${WHOLE} unplaced`]);
});

test("an undivided lease with no usable figure may have a share in a term its part puts at zero (#957)", () => {
  assert.deepEqual(reads({ [CURRENT]: 0, [NONCURRENT]: 200_000_000, [WHOLE]: null }, { long_term_debt_current: 9_000_000, long_term_debt_and_lease_noncurrent: 5_000_000_000 }), [`${CURRENT} unplaced`, `${WHOLE} unplaced`]);
});

test("two lines of their own at one figure are not read as one lease (#957)", () => {
  assert.deepEqual(reads({ [CURRENT]: 111_000_000, [WHOLE]: 111_000_000 }, {}, { [CURRENT]: "own", [WHOLE]: "own" }), [`${WHOLE} unplaced`]);
});

test("one named debt line that holds each term alone but not the lease leaves it unplaced (#957)", () => {
  assert.deepEqual(reads({ [CURRENT]: 150_000_000, [WHOLE]: 250_000_000 }, { debt_current: 50_000_000, long_term_debt_noncurrent: 150_000_000 }, { [WHOLE]: "debt" }), [`${WHOLE} unplaced`]);
});

test("a part counted from its own line beside the rest held is placed term by term (#956)", () => {
  assert.deepEqual(reads({ [CURRENT]: 1001, [WHOLE]: 3003 }, { long_term_debt_and_lease_noncurrent: 9009 }, { [CURRENT]: "own" }), [`${CURRENT} counted`, `${NONCURRENT} held`]);
});

test("a part with no usable figure beside a known undivided figure is the rest, and its line must hold that (#957)", () => {
  // A disputed noncurrent part: the 139M left of 250M is more than the 50M line that would hold it.
  assert.deepEqual(reads({ [CURRENT]: 111_000_000, [NONCURRENT]: null, [WHOLE]: 250_000_000 }, { long_term_debt_and_lease_noncurrent: 50_000_000 }, { [CURRENT]: "own" }), [`${WHOLE} unplaced`]);
  // Cadiz FY2018 with its current part disputed: the 420K left is more than the 59K current line.
  assert.deepEqual(reads({ [CURRENT]: null, [NONCURRENT]: 14_411_000, [WHOLE]: 14_831_000 }, { long_term_debt_and_lease_current: 59_000, long_term_debt_and_lease_noncurrent: 150_657_000 }), [`${WHOLE} unplaced`]);
});

test("a debt line inside another holding line adds nothing to what they hold together (#957)", () => {
  // LongTermDebtNoncurrent is part of the 200M debt and lease line, so the two hold 200M, not 350M, of a 250M lease.
  const placed = placeFinanceLeases(
    new Map([[NONCURRENT, money(150_000_000)], [WHOLE, money(250_000_000)]]),
    new Map([["long_term_debt_and_lease_noncurrent", money(200_000_000)], ["long_term_debt_noncurrent", money(150_000_000)]]),
    new Map<FinanceLeaseKey, FinanceLeaseLine>([
      [NONCURRENT, { line: "LongTermDebtNoncurrent", kind: "debt", metric_keys: ["long_term_debt_noncurrent"] }],
      [WHOLE, { line: "LongTermDebtAndCapitalLeaseObligations", kind: "debt", metric_keys: ["long_term_debt_and_lease_noncurrent"] }],
    ]),
  );
  assert.deepEqual(placed.map(({ metric_key, placed }) => `${metric_key} ${placed}`), [`${WHOLE} unplaced`]);
});

test("two parts one named debt line holds must fit it together (#957)", () => {
  const line: FinanceLeaseLine = { line: "LongTermDebtNoncurrent", kind: "debt", metric_keys: ["long_term_debt_noncurrent"] };
  const placed = placeFinanceLeases(
    new Map([[CURRENT, money(150_000_000)], [NONCURRENT, money(100_000_000)]]),
    new Map([["long_term_debt_noncurrent", money(200_000_000)]]),
    new Map<FinanceLeaseKey, FinanceLeaseLine>([[CURRENT, line], [NONCURRENT, line]]),
  );
  assert.ok(placed.some((lease) => lease.placed === "unplaced"), JSON.stringify(placed));
});

test("both parts on lines of their own that come to the undivided figure count as its parts", () => {
  const own = { [CURRENT]: "own", [NONCURRENT]: "own", [WHOLE]: "own" } as const;
  assert.deepEqual(reads({ [CURRENT]: 1001, [NONCURRENT]: 1001, [WHOLE]: 2002 }, {}, own), [`${CURRENT} counted`, `${NONCURRENT} counted`]);
});

test("a part with no usable figure is never left out because the other part already comes to the undivided figure (#957)", () => {
  // A disputed current lease in another liability line, beside a noncurrent part at the whole undivided figure.
  assert.deepEqual(reads({ [CURRENT]: null, [NONCURRENT]: 100_000_000, [WHOLE]: 100_000_000 }, { long_term_debt_and_lease_noncurrent: 5_000_000_000 }, { [CURRENT]: "other" }).at(-1), `${WHOLE} unplaced`);
});

test("an undivided figure on a line of its own beside one part on its own line is withheld whatever the other part (#957)", () => {
  assert.deepEqual(reads({ [CURRENT]: 111_000_000, [NONCURRENT]: 0, [WHOLE]: 111_000_000 }, { long_term_debt_noncurrent: 1_000_000_000 }, { [CURRENT]: "own", [WHOLE]: "own" }), [`${WHOLE} unplaced`]);
  assert.deepEqual(reads({ [CURRENT]: 111_000_000, [NONCURRENT]: 139_000_000, [WHOLE]: 250_000_000 }, { debt_current: 1, long_term_debt_noncurrent: 1_000_000_000 }, { [CURRENT]: "own", [NONCURRENT]: "debt", [WHOLE]: "own" }), [`${WHOLE} unplaced`]);
});

test("two known parts held beside an undivided figure that cannot be used must fit their lines together (#957)", () => {
  const line: FinanceLeaseLine = { line: "LongTermDebtNoncurrent", kind: "debt", metric_keys: ["long_term_debt_noncurrent"] };
  const placed = placeFinanceLeases(
    new Map([[CURRENT, money(150_000_000)], [NONCURRENT, money(100_000_000)], [WHOLE, null]]),
    new Map([["long_term_debt_noncurrent", money(200_000_000)]]),
    new Map<FinanceLeaseKey, FinanceLeaseLine>([[CURRENT, line], [NONCURRENT, line]]),
  );
  assert.ok(placed.some((lease) => lease.placed === "unplaced"), JSON.stringify(placed));
});

test("one named line of two debt concepts, one inside the other, holds only the outer one's figure (#957)", () => {
  const placed = placeFinanceLeases(
    new Map([[WHOLE, money(250_000_000)]]),
    new Map([["long_term_debt_and_lease_noncurrent", money(200_000_000)], ["long_term_debt_noncurrent", money(150_000_000)]]),
    new Map<FinanceLeaseKey, FinanceLeaseLine>([[WHOLE, { line: "LongTermDebtAndCapitalLeaseObligations and LongTermDebtNoncurrent", kind: "debt", metric_keys: ["long_term_debt_and_lease_noncurrent", "long_term_debt_noncurrent"] }]]),
  );
  assert.deepEqual(placed.map(({ placed }) => placed), ["unplaced"]);
});

test("a part stated at zero stays zero beside a disputed other part (#957)", () => {
  assert.deepEqual(reads({ [CURRENT]: 0, [NONCURRENT]: null, [WHOLE]: 250_000_000 }, { long_term_debt_and_lease_noncurrent: 500_000_000 }), [`${WHOLE} held`]);
});
