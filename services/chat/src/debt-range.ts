// Approximate debt and cash when the certified sums are withheld (spec 2026-12-21, ADR 0006 "Approximate
// net cash"). Each end is a sum of stated, stored amounts: the low end leaves out every line whose
// placement the store can't prove, the high end counts each in full. An end that needs an amount not on
// file is null, never zero and never estimated. Never certified, never a fact ref.

import { BALANCE_COMPONENTS, FINANCE_LEASE_KEYS, type FinanceLeaseKey } from "../../financial-core/src/definitions.ts";
import { addRationals, compareRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { US_GAAP_TO_METRIC_KEY } from "../../fundamentals/src/sec-edgar.ts";
import { balanceSum, componentSum, newestFaceRead, rational, type BalanceComponentPresence, type BalanceFaceRead, type FactRow } from "./dossier.ts";
import { readFinanceLeases } from "./finance-leases.ts";

type IsoDate = string;

export type RangeLine = Readonly<{
  // "us-gaap:ShortTermBorrowings", a company concept, a finance_lease* key, or a missing component's key.
  concept: string;
  // null: no stored amount on the date.
  amount: ExactRational | null;
  counted_at: "high";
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
const DEBT_KEYS = BALANCE_COMPONENTS.filter(({ side }) => side === "debt").map(({ metric_key }) => metric_key);
const byConcept = (a: RangeLine, b: RangeLine) => a.concept.localeCompare(b.concept) || a.why.localeCompare(b.why);

/** The debt range at `end`, or null when certified debt is not withheld, or the face read that withheld it read nothing. */
export function debtRange(input: RangeInput & Readonly<{ faces: ReadonlyArray<BalanceFaceRead> }>): DebtRange | null {
  const { end, balances, rows, presence, faces } = input;
  const strict = balanceSum(balances, "debt", rows, end, presence === undefined ? undefined : { status: "ok", data: presence }, { status: "ok", data: faces });
  if (strict.status !== "unverified" || strict.reason !== "debt_withheld") return null;
  const face = newestFaceRead(faces, end);
  // A face not read can't show the base is a lower bound: no range, the certified decline stands.
  if (face === undefined || face.failure !== null || face.unread_debt_lines === null || face.off_face_debt_lines === null) return null;

  const leaseRows = FINANCE_LEASE_KEYS.flatMap((key) => balances.get(key) ?? []);
  const offFace = new Set(face.off_face_debt_lines.flatMap((concept) => US_GAAP_TO_METRIC_KEY[concept] ?? []));
  // The high end sums every stored line; the low end the same without the lines stated off the face, so a presented
  // line an off-face total held counts there in its place.
  const high = componentSum(balances, "debt", rows, end, presence, leaseRows);
  const low = componentSum(balances, "debt", rows, end, presence, leaseRows, offFace);
  const present = (sum: typeof high) => (sum.status === "ok" || (sum.status === "unverified" && sum.reason === "missing") ? sum.present : null);
  // Every stored line off the face leaves nothing presented to count at the low end.
  const [highRows, lowRows] = [present(high), low.status === "missing" ? new Map<string, FactRow>() : present(low)];
  if (highRows === null || lowRows === null) return null;
  const lines: RangeLine[] = [];
  let open = false;
  if (high.status === "unverified") {
    open = true;
    for (const key of high.reason === "missing" ? high.missing : []) lines.push({ concept: key, amount: null, counted_at: "high", why: "missing_component" });
  }
  const highAdd: FactRow[] = [];
  const used = new Set<FactRow>([...highRows.values(), ...lowRows.values()]);

  for (const concept of face.off_face_debt_lines) {
    const row = highRows.get(US_GAAP_TO_METRIC_KEY[concept] ?? "");
    if (row !== undefined) lines.push({ concept: qualified(concept), amount: valueOf(row), counted_at: "high", why: "off_face" });
  }

  // A presented line nothing reads may hold debt. One the sum takes is counted already. One stored but left out, as a
  // part its total holds, is presented beside that total on the face (#900), so it counts at the high end. One not
  // stored has no amount, and leaves the high end open. Leases are placed below.
  // A lease the face presents on its own line, which no debt line can hold.
  const presented = new Set<string>();
  for (const concept of face.unread_debt_lines) {
    const key = concept.includes(":") ? undefined : US_GAAP_TO_METRIC_KEY[concept];
    const lease = key !== undefined && (FINANCE_LEASE_KEYS as ReadonlyArray<string>).includes(key);
    if (lease) presented.add(key!);
    // A lease line stored is placed below; one not stored has no figure, as any other line.
    if (key !== undefined && (highRows.has(key) || (lease && balances.has(key)))) continue;
    const row = key === undefined ? undefined : balances.get(key);
    if (row === undefined) open = true;
    else highAdd.push(row);
    lines.push({ concept: qualified(concept), amount: valueOf(row), counted_at: "high", why: "unread_face" });
  }

  // Finance leases, debt by owner policy (#949), each term as the certified sum places it. A lease with no usable figure
  // leaves the high end open. One proven counted is at both ends, one a debt line holds at neither, and any other at the
  // high end only, at the largest figure stated for it: an undivided lease and its parts may disagree (Caesars: 13.096B
  // noncurrent beside 147M), and which a debt line already holds is not known, so the low end takes none of them.
  const debt = new Map(DEBT_KEYS.flatMap((key) => {
    const value = valueOf(balances.get(key));
    return value === null ? [] : [[key, value] as const];
  }));
  const read = readFinanceLeases({ end, balances, rows, face, faces, presence, debt });
  const placement = face.finance_lease_lines === null ? "lease_unread" : "lease_placement";
  // A debt line that holds a lease holds it whatever its figure; an undivided lease held is held in both terms.
  const held = new Set(read.placed.flatMap((lease) => (lease.placed !== "held" ? [] : lease.metric_key === "finance_lease" ? FINANCE_LEASE_KEYS : [lease.metric_key])));
  const unknown = FINANCE_LEASE_KEYS.filter((key) => !held.has(key) && (read.unstated.has(key) || (read.leases.has(key) && read.leases.get(key) === null)));
  // An unread line already names a lease the face presents with no row.
  for (const key of unknown) if (!(presented.has(key) && !balances.has(key))) lines.push({ concept: key, amount: null, counted_at: "high", why: read.unstated.has(key) ? "missing_component" : placement });
  if (unknown.length > 0) open = true;
  // Two lines of their own, an undivided lease and a part, may each be a lease: the high end counts both.
  const named = face.finance_lease_lines ?? {};
  const apart = named.finance_lease != null && (["finance_lease_current", "finance_lease_noncurrent"] as const).some((key) => named[key] != null && named[key] !== named.finance_lease);
  let leaseLow = ZERO;
  let leaseHigh = ZERO;
  for (const lease of read.placed) {
    if (lease.placed === "held" && !presented.has(lease.metric_key)) continue;
    const value = read.leases.get(lease.metric_key) ?? null;
    if (lease.placed === "counted") {
      leaseLow = addRationals(leaseLow, value!)!;
      leaseHigh = addRationals(leaseHigh, value!)!;
      if (balances.has(lease.metric_key)) used.add(balances.get(lease.metric_key)!);
      continue;
    }
    // One with no figure is named above, and leaves the high end open.
    if (value === null) continue;
    // The figures stated for this lease: itself, and for an undivided one each part and the parts together.
    const parts = lease.metric_key === "finance_lease" ? (["finance_lease_current", "finance_lease_noncurrent"] as const).filter((key) => (read.leases.get(key) ?? null) !== null) : [];
    const candidates: Array<Readonly<{ keys: ReadonlyArray<FinanceLeaseKey>; value: ExactRational }>> = [
      { keys: [lease.metric_key], value: value! },
      ...parts.map((key) => ({ keys: [key], value: read.leases.get(key)! })),
      ...(parts.length === 2 ? [{ keys: parts, value: addRationals(read.leases.get(parts[0]!)!, read.leases.get(parts[1]!)!)! }] : []),
    ];
    const widest = apart && parts.length > 0
      ? { keys: [lease.metric_key, ...parts], value: sum(candidates.slice(0, 1 + parts.length).map((each) => each.value)) }
      : candidates.reduce((max, each) => (compareRationals(each.value, max.value) > 0 ? each : max));
    leaseHigh = addRationals(leaseHigh, widest.value)!;
    lines.push({ concept: widest.keys.join("+"), amount: widest.value, counted_at: "high", why: lease.placed === "unplaced" && lease.parts !== undefined ? "lease_disagreement" : placement });
    for (const key of widest.keys) used.add(balances.get(key)!);
  }

  const lowValue = addRationals(sum([...lowRows.values()].map((row) => valueOf(row)!)), leaseLow)!;
  const highValue = open ? null : addRationals(sum([...highRows.values(), ...highAdd].map((row) => valueOf(row)!)), leaseHigh)!;
  for (const row of highAdd) used.add(row);
  return { low: lowValue, high: highValue, lines: lines.sort(byConcept), rows: [...used], face };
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
