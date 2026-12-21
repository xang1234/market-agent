// The finance leases a balance date's total debt counts (#949): financial-core places each by where its filing puts it,
// and this reads what the store holds of that, the leases stated and the 10-K balance sheet lines that hold them.
import {
  BALANCE_COMPONENTS,
  FINANCE_LEASE_KEYS,
  placeFinanceLeases,
  type FinanceLeaseKey,
  type FinanceLeaseLine,
  type FinanceLeasePlacement,
} from "../../financial-core/src/definitions.ts";
import { rationalSign, type ExactRational } from "../../financial-core/src/rational.ts";
import { US_GAAP_TO_METRIC_KEY } from "../../fundamentals/src/sec-edgar.ts";
import { displayValue, rational, type BalanceComponentPresence, type BalanceFaceRead, type FactRow } from "./dossier.ts";

const DEBT_KEYS: ReadonlySet<string> = new Set(BALANCE_COMPONENTS.filter(({ side }) => side === "debt").map(({ metric_key }) => metric_key));
const LEASE_KEYS: ReadonlySet<string> = new Set(FINANCE_LEASE_KEYS);
const ZERO = rational("0")!;

export type PlacedLease = Exclude<FinanceLeasePlacement, { placed: "unplaced" }>;

export type FinanceLeases =
  | Readonly<{ status: "ok"; leases: ReadonlyArray<PlacedLease> }>
  | Readonly<{ status: "unverified"; reason: "missing" }>
  | Readonly<{ status: "unverified"; reason: "debt_withheld"; text: string }>;

type LeaseInput = Readonly<{
  end: string;
  balances: ReadonlyMap<string, FactRow>;
  /** Every stored row, at any date. */
  rows: ReadonlyArray<FactRow>;
  /** Each debt component stored at `end`. */
  debt: ReadonlyMap<string, ExactRational>;
  face: BalanceFaceRead | undefined;
  faces: ReadonlyArray<BalanceFaceRead>;
  presence: BalanceComponentPresence | undefined;
}>;

/**
 * Each lease term as the filing places it (`placed`), the figure read for each (`leases`, null where none is usable), the
 * terms nothing states on the date (`unstated`), and why a read made before leases were recorded can't say whether any is stated.
 */
export type LeasesRead = Readonly<{
  placed: ReadonlyArray<FinanceLeasePlacement>;
  leases: ReadonlyMap<FinanceLeaseKey, ExactRational | null>;
  unstated: ReadonlySet<FinanceLeaseKey>;
  unread: string | null;
}>;

export function financeLeasesAt(input: LeaseInput): FinanceLeases {
  const { end, balances } = input;
  const withheld = (why: string): FinanceLeases => ({ status: "unverified", reason: "debt_withheld", text: `total debt at ${end} is withheld: finance leases count as debt, and ${why}` });
  const { placed, leases, unstated, unread } = readFinanceLeases(input);
  if (unread !== null) return withheld(unread);
  const money = (key: FinanceLeaseKey, value: ExactRational) => displayValue(value, "currency", balances.get(key)!.currency ?? undefined);
  const apart = placed.find((lease) => lease.placed === "unplaced" && lease.parts !== undefined) as { parts: ExactRational } | undefined;
  if (apart !== undefined) return withheld(`the finance lease parts the filing states come to ${money("finance_lease", apart.parts)} where its undivided figure is ${money("finance_lease", leases.get("finance_lease")!)}`);
  const unplaced = placed.filter((lease) => lease.placed === "unplaced").map(({ metric_key }) => metric_key);
  if (unplaced.length === 0) return { status: "ok", leases: placed.filter((lease) => lease.placed !== "unplaced") };
  // A part nothing states leaves the undivided figure unplaced for that reason alone.
  const stating = unplaced.filter((key) => !unstated.has(key) && !(key === "finance_lease" && unstated.size > 0));
  if (stating.length === 0) return { status: "unverified", reason: "missing" };
  const figures = stating.flatMap((key) => {
    const value = leases.get(key);
    const term = key === "finance_lease" ? "" : key === "finance_lease_current" ? "current " : "noncurrent ";
    return value && rationalSign(value) > 0 ? [`a ${term}finance lease liability of ${money(key, value)}`] : [];
  });
  if (figures.length === 0) return withheld("the filing states finance leases with no usable liability figure on file for them, so the sum would leave them out");
  const them = figures.length === 1 ? "it" : "them";
  return withheld(`the filing states ${figures.join(" and ")}, and what was read of it does not settle whether a debt line already holds ${them}`);
}

export function readFinanceLeases(input: LeaseInput): LeasesRead {
  const { end, balances, rows, face, faces, presence } = input;
  const stored = rows.filter((row) => LEASE_KEYS.has(row.metric_key));
  // A 10-K read before leases were (migration 0096) may state one that nothing stored. A turn reads the newest again, not every year's.
  const unread = face !== undefined && face.failure === null && face.finance_lease_lines === null && !FINANCE_LEASE_KEYS.some((key) => balances.has(key))
    ? "the 10-K for this date was read before they did, so whether it states any is not known"
    : stored.length === 0 && faces.some((read) => read.failure === null) && faces.every((read) => read.finance_lease_lines === null)
      ? "this company's 10-Ks were read before they did, so whether one states any is not known"
      : null;

  const stated = face?.finance_lease_lines ?? null;
  const leases = new Map<FinanceLeaseKey, ExactRational | null>();
  const unstated = new Set<FinanceLeaseKey>();
  for (const key of FINANCE_LEASE_KEYS) {
    const row = balances.get(key);
    if (row !== undefined) {
      // A zero beside a lease the 10-K's balance sheet read states, such as one with payments still due, is no figure for it.
      const value = rational(row.value);
      const sign = value === null ? -1 : rationalSign(value);
      const usable = sign > 0 || (sign === 0 && !(stated !== null && Object.hasOwn(stated, key)));
      leases.set(key, usable ? value : null);
    } else {
      // The two parts explain an undivided figure left out, and it a part. At zero they do not explain one the 10-K states.
      const others = (key === "finance_lease" ? ["finance_lease_current", "finance_lease_noncurrent"] : ["finance_lease"]).map((other) => balances.get(other));
      const explained = others.every((other) => other !== undefined);
      const positive = explained && others.some((other) => rationalSign(rational(other!.value) ?? ZERO) > 0);
      const reported = presence?.[key];
      // A figure on file for the date that cannot be used, such as two filings' that differ, is unknown whatever else is stated.
      const disputed = reported?.ineligible_ends.includes(end) || stored.some((other) => other.metric_key === key && other.period_end === end);
      // With no read of the date's balance sheet, a lease an earlier filing reported is unknown here, never zero, as a debt line is.
      const earlier = stated === null && ((reported?.earliest_end != null && reported.earliest_end <= end)
        || stored.some((other) => other.metric_key === key && other.period_end !== null && other.period_end <= end));
      if (disputed || (earlier && !explained)) {
        leases.set(key, null);
        unstated.add(key);
      } else if (stated !== null && Object.hasOwn(stated, key) && !positive) leases.set(key, null);
    }
  }

  return { placed: placeFinanceLeases(leases, input.debt, namedLines(stated)), leases, unstated, unread };
}

/** How total debt reads each finance lease, for its formula and notes. */
export function financeLeaseText(lease: PlacedLease): string {
  const name = lease.metric_key.replaceAll("_", " ");
  if (lease.placed === "held") return `${name} not added, since ${lineName(lease.by)} already holds it`;
  if (lease.line === null) return `${name} counted as debt at its own stated figure, since no debt line reported could hold it`;
  if (lease.line.kind === "own") return `${name} counted as debt, from its own balance sheet line`;
  return `${name} counted as debt at its own stated figure, which the filing puts in ${lineName(lease.line.line)}`;
}

// A metric key reads as words, a us-gaap concept with its prefix, and a company's line as filed.
const lineName = (lines: string) => lines.split(" and ").map((line) => (line.includes(":") ? line : /^[a-z]/u.test(line) ? line.replaceAll("_", " ") : `us-gaap:${line}`)).join(" and ");

function namedLines(stated: BalanceFaceRead["finance_lease_lines"]): ReadonlyMap<FinanceLeaseKey, FinanceLeaseLine> {
  return new Map(FINANCE_LEASE_KEYS.flatMap((key): Array<[FinanceLeaseKey, FinanceLeaseLine]> => {
    const line = stated?.[key];
    if (line == null) return [];
    const metrics = line.split(" and ").map((each) => US_GAAP_TO_METRIC_KEY[each] ?? each);
    const debt = metrics.filter((metric) => DEBT_KEYS.has(metric));
    // Split between a debt line and another, how much of it the debt line holds is not stated.
    if (debt.length > 0) return [[key, debt.length === metrics.length ? { line, kind: "debt", metric_keys: debt } : { line, kind: "split" }]];
    return [[key, { line, kind: metrics.every((metric) => LEASE_KEYS.has(metric)) ? "own" : "other" }]];
  }));
}
