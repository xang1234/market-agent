// Approximate debt and cash when the certified sums are withheld (spec 2026-12-21, ADR 0006 "Approximate
// net cash"). Each end is a sum of stated, stored amounts: the low end leaves out every line whose
// placement the store can't prove, the high end counts each in full. An end that needs an amount not on
// file is null, never zero and never estimated. Never certified, never a fact ref.

import { FINANCE_LEASE_KEYS, type FinanceLeaseKey } from "../../financial-core/src/definitions.ts";
import { addRationals, compareRationals, rationalSign, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { US_GAAP_TO_METRIC_KEY } from "../../fundamentals/src/sec-edgar.ts";
import { balanceSum, componentSum, newestFaceRead, rational, type BalanceComponentPresence, type BalanceFaceRead, type FactRow } from "./dossier.ts";
import { financeLeasesAt } from "./finance-leases.ts";

type IsoDate = string;

export type RangeLine = Readonly<{
  // "us-gaap:ShortTermBorrowings", a company concept, a finance_lease* key, or a missing component's key.
  concept: string;
  // null: no stored amount on the date.
  amount: ExactRational | null;
  // "low_and_high" only for the smaller of disagreeing lease figures.
  counted_at: "high" | "low_and_high";
  why: "off_face" | "unread_face" | "lease_placement" | "lease_disagreement" | "lease_unread" | "missing_component";
}>;

export type DebtRange = Readonly<{
  low: ExactRational | null;
  high: ExactRational | null;
  // Every line that differs between the ends, by concept.
  lines: ReadonlyArray<RangeLine>;
  // Every fact summed at either end, for provenance.
  rows: ReadonlyArray<FactRow>;
  // The read that withheld the certified sum.
  face: BalanceFaceRead;
}>;

export type CashRange = Readonly<{ low: ExactRational; high: ExactRational | null; rows: ReadonlyArray<FactRow>; missing: ReadonlyArray<string> }>;

type RangeInput = Readonly<{
  end: IsoDate;
  balances: ReadonlyMap<string, FactRow>;
  rows: ReadonlyArray<FactRow>;
  presence: BalanceComponentPresence | undefined;
}>;

const ZERO = rational("0")!;
const sum = (values: ReadonlyArray<ExactRational>) => values.reduce((total, value) => addRationals(total, value)!, ZERO);
const valueOf = (row: FactRow | undefined) => (row === undefined ? null : rational(row.value));
const qualified = (concept: string) => (concept.includes(":") ? concept : `us-gaap:${concept}`);
const byConcept = (a: RangeLine, b: RangeLine) => a.concept.localeCompare(b.concept) || a.why.localeCompare(b.why);

/** The debt range at `end`, or null when certified debt is not withheld, or the face read that withheld it read nothing. */
export function debtRange(input: RangeInput & Readonly<{ faces: ReadonlyArray<BalanceFaceRead> }>): DebtRange | null {
  const { end, balances, rows, presence, faces } = input;
  const strict = balanceSum(balances, "debt", rows, end, presence === undefined ? undefined : { status: "ok", data: presence }, { status: "ok", data: faces });
  if (strict.status !== "unverified" || strict.reason !== "debt_withheld") return null;
  const face = newestFaceRead(faces, end);
  // A face not read can't show the base is a lower bound: no range, the certified decline stands.
  if (face === undefined || face.failure !== null || face.unread_debt_lines === null) return null;

  const leaseRows = FINANCE_LEASE_KEYS.flatMap((key) => balances.get(key) ?? []);
  const base = componentSum(balances, "debt", rows, end, presence, leaseRows);
  if (base.status !== "ok" && !(base.status === "unverified" && base.reason === "missing")) return null;
  const summed = new Map(base.present);
  const lines: RangeLine[] = [];
  let open = false;
  if (base.status === "unverified") {
    open = true;
    for (const key of base.missing) lines.push({ concept: key, amount: null, counted_at: "high", why: "missing_component" });
  }
  const baseValue = sum([...summed.values()].map((row) => valueOf(row)!));
  const used: FactRow[] = [...summed.values()];

  // A line stated off the face that the base sums may sit inside a presented line already.
  let lowLess = ZERO;
  for (const concept of face.off_face_debt_lines ?? []) {
    const row = summed.get(US_GAAP_TO_METRIC_KEY[concept] ?? "");
    if (row === undefined) continue;
    lowLess = addRationals(lowLess, valueOf(row)!)!;
    lines.push({ concept: qualified(concept), amount: valueOf(row), counted_at: "high", why: "off_face" });
  }

  // A presented line nothing reads may hold debt. Every mapped line is a debt component, so one stored on the date is
  // in the base already, summed itself or held by the total summed in its place: it adds nothing, and no amount counts
  // twice. One not stored has no amount, and leaves the high end open.
  for (const concept of face.unread_debt_lines) {
    const key = concept.includes(":") ? undefined : US_GAAP_TO_METRIC_KEY[concept];
    if (key !== undefined && balances.has(key)) continue;
    open = true;
    lines.push({ concept: qualified(concept), amount: null, counted_at: "high", why: "unread_face" });
  }

  // Finance leases, debt by owner policy (#949): placed as the certified sum places them where it can.
  const leases = financeLeasesAt({ end, balances, rows, face, faces, presence, debt: base.status === "ok" ? base.reported : new Map() });
  let leaseLow = ZERO;
  let leaseHigh = ZERO;
  if (leases.status === "ok") {
    const counted = leases.leases.filter((lease) => lease.placed === "counted").map((lease) => balances.get(lease.metric_key)!);
    leaseLow = leaseHigh = sum(counted.map((row) => valueOf(row)!));
    used.push(...counted);
  } else if (leases.status === "unverified" && leases.reason === "missing") {
    // A lease reported before, disputed or ineligible on the date: no figure to count, and named so the open end says why.
    open = true;
    lines.push({ concept: "finance_lease", amount: null, counted_at: "high", why: "missing_component" });
  } else {
    const stored = new Map(FINANCE_LEASE_KEYS.flatMap((key) => {
      const value = valueOf(balances.get(key));
      return value !== null && rationalSign(value) > 0 ? [[key, value] as const] : [];
    }));
    const stated = FINANCE_LEASE_KEYS.filter((key) => balances.has(key));
    const undivided = stored.get("finance_lease");
    const parts = stored.has("finance_lease_current") && stored.has("finance_lease_noncurrent")
      ? addRationals(stored.get("finance_lease_current")!, stored.get("finance_lease_noncurrent")!)!
      : undefined;
    const why = face.finance_lease_lines === null ? "lease_unread" : "lease_placement";
    if (stated.length > stored.size) {
      // A lease stated with no usable figure: the high end can't be summed.
      open = true;
      for (const key of stated) lines.push({ concept: key, amount: stored.get(key) ?? null, counted_at: "high", why });
    } else if (undivided !== undefined && parts !== undefined && compareRationals(undivided, parts) !== 0) {
      const undividedSmaller = compareRationals(undivided, parts) < 0;
      leaseLow = undividedSmaller ? undivided : parts;
      leaseHigh = undividedSmaller ? parts : undivided;
      lines.push(
        { concept: "finance_lease", amount: undivided, counted_at: undividedSmaller ? "low_and_high" : "high", why: "lease_disagreement" },
        { concept: "finance_lease_current+finance_lease_noncurrent", amount: parts, counted_at: undividedSmaller ? "high" : "low_and_high", why: "lease_disagreement" },
      );
    } else if (stored.size > 0) {
      leaseHigh = undivided ?? sum([...stored.values()]);
      const keys: ReadonlyArray<FinanceLeaseKey> = undivided !== undefined ? ["finance_lease"] : [...stored.keys()];
      for (const key of keys) lines.push({ concept: key, amount: stored.get(key)!, counted_at: "high", why });
    }
    used.push(...stated.map((key) => balances.get(key)!));
  }

  const low = addRationals(subtractRationals(baseValue, lowLess)!, leaseLow)!;
  const high = open ? null : addRationals(baseValue, leaseHigh)!;
  return { low, high, lines: lines.sort(byConcept), rows: [...new Set(used)], face };
}

/** Cash with a component reported before and missing now: its floor is what is present, its ceiling open. */
export function cashRange(input: RangeInput): CashRange | null {
  const { end, balances, rows, presence } = input;
  const strict = balanceSum(balances, "cash", rows, end, presence === undefined ? undefined : { status: "ok", data: presence });
  if (strict.status !== "unverified" || strict.reason !== "missing") return null;
  const base = componentSum(balances, "cash", rows, end, presence);
  if (base.status !== "unverified" || base.reason !== "missing" || !base.present.has("cash_and_equivalents")) return null;
  const present = [...base.present.values()];
  return { low: sum(present.map((row) => valueOf(row)!)), high: null, rows: present, missing: [...base.missing].sort() };
}
