import assert from "node:assert/strict";
import test from "node:test";
import { BALANCE_COMPONENTS, explainsAbsence, selectBalanceComponents, type BalanceComponent } from "../src/definitions.ts";

type Line = Readonly<{ component: BalanceComponent; value: number }>;
const COMPONENT = new Map<string, BalanceComponent>(BALANCE_COMPONENTS.map((component) => [component.metric_key, component]));
const exceeds = (parts: ReadonlyArray<Line>, total: Line) => parts.reduce((sum, part) => sum + part.value, 0) > total.value;
const samePositive = (a: Line, b: Line) => a.value > 0 && a.value === b.value;
const select = (lines: ReadonlyArray<Line>) => selectBalanceComponents(lines, exceeds, samePositive);
const selected = (figures: Readonly<Record<string, number>>) => {
  const selection = select(Object.entries(figures).map(([key, value]) => ({ component: COMPONENT.get(key)!, value })));
  return selection.ok ? Object.fromEntries(selection.selected.map(({ component, value }) => [component.metric_key, value])) : selection.reason;
};

test("short-term borrowings at the figure of current debt and leases that hold current maturities at another figure would hold them and sit beside them (#895)", () => {
  // The face presents 10 of current maturities beside 20 of short-term borrowings; a note states the same 20 as current debt and leases.
  const triple = { long_term_debt_current: 10, short_term_borrowings: 20, long_term_debt_and_lease_current: 20 };
  assert.equal(selected(triple), "overlapping");
  assert.equal(selected({ ...triple, debt_current: 20 }), "overlapping", "a current debt total at the same figure");
  assert.equal(selected({ ...triple, long_term_debt_current: 0 }), "overlapping", "zero current maturities are a line of their own too");
  assert.deepEqual(selected({ ...triple, long_term_debt_current: 20 }), { short_term_borrowings: 20 }, "at one figure all three are one line");
});

test("each line a sum leaves out is counted in exactly one line it keeps (#895)", () => {
  // Every set of short-term borrowings and the lines it may hold or sit inside, at 0, 10 and 20 each.
  const family = ["short_term_borrowings", "other_short_term_borrowings", "commercial_paper", "long_term_debt_current", "long_term_debt_and_lease_current", "convertible_debt_current", "debt_current"];
  // explainsAbsence is containment here, since a selection that holds a line beside one it excludes fails.
  const holds = (total: Line, part: Line) => explainsAbsence(total.component, part.component) || Boolean(total.component.mayHold?.includes(part.component.metric_key) && samePositive(total, part));
  let certified = 0;
  for (let mask = 1; mask < 1 << family.length; mask++) {
    const keys = family.filter((_, bit) => mask & (1 << bit));
    for (let n = 0; n < 3 ** keys.length; n++) {
      const lines = keys.map((key, i) => ({ component: COMPONENT.get(key)!, value: [0, 10, 20][Math.floor(n / 3 ** i) % 3]! }));
      const selection = select(lines);
      if (!selection.ok) continue;
      certified++;
      for (const part of lines.filter((line) => !selection.selected.includes(line))) {
        assert.equal(selection.selected.filter((total) => holds(total, part)).length, 1,
          `${lines.map(({ component, value }) => `${component.metric_key}=${value}`).join(", ")}: ${part.component.metric_key}`);
      }
    }
  }
  assert.ok(certified > 0);
});
