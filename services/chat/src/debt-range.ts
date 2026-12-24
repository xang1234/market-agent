// Approximate debt and cash when the certified sums are withheld (spec 2026-12-21, ADR 0006 "Approximate
// net cash"). Each end is a sum of stated, stored amounts: the low end leaves out every line whose
// placement the store can't prove, the high end counts each in full. An end that needs an amount not on
// file is null, never zero and never estimated. Never certified, never a fact ref.

import { BALANCE_COMPONENTS, FINANCE_LEASE_KEYS, type FinanceLeaseKey } from "../../financial-core/src/definitions.ts";
import { addRationals, compareRationals, rationalSign, type ExactRational } from "../../financial-core/src/rational.ts";
import { US_GAAP_TO_METRIC_KEY } from "../../fundamentals/src/sec-edgar.ts";
import { balanceSum, componentSum, newestFaceRead, rational, type BalanceComponentPresence, type BalanceFaceRead, type FactRow } from "./dossier.ts";
import { readFinanceLeases } from "./finance-leases.ts";

type IsoDate = string;

export type RangeLine = Readonly<{
  // "us-gaap:ShortTermBorrowings", a company concept, a finance_lease* key, or a missing component's key.
  concept: string;
  // null: no stored amount on the date.
  amount: ExactRational | null;
  // "under_ceiling": the liabilities ceiling caps the widest end, so it bounds the line there in its place (#966).
  counted_at: "high" | "under_ceiling";
  why: "off_face" | "unread_face" | "lease_placement" | "lease_disagreement" | "lease_unread" | "missing_component" | "liabilities_ceiling";
  // The liabilities ceiling's line alone: the equity totals it takes from LiabilitiesAndStockholdersEquity, as the read names them.
  subtracted?: ReadonlyArray<string>;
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
  // What closes the high end: the lines summed, or the liabilities ceiling below them (spec 2026-12-22); null while open.
  high_basis: "lines" | "liabilities_ceiling" | null;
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
  // A negative debt line counted at one end and not the other would put the low end above the high: no bound stands on it.
  if (DEBT_KEYS.some((key) => { const value = valueOf(balances.get(key)); return value !== null && rationalSign(value) < 0; })) return null;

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
  // Amounts the 10-K states for unread lines the store doesn't hold: no fact row, so they are summed apart. Only for an
  // unmapped line: a mapped one the store lacks is disputed, or a lease placed below. A negative amount would lower the end.
  // The face read takes USD alone, so it bounds only USD lines.
  const stated: ExactRational[] = [];
  const usd = [...highRows.values(), ...balances.values()].every((row) => row.unit !== "currency" || row.currency?.trim().toUpperCase() === "USD");
  const statedAmount = (concept: string, key: string | undefined) => {
    const entry = key !== undefined || !usd ? undefined : face.unread_debt_amounts?.find((amount) => amount.concept === concept);
    const amount = entry === undefined ? null : rational(entry.value);
    return amount !== null && rationalSign(amount) >= 0 ? amount : null;
  };
  const used = new Set<FactRow>([...highRows.values(), ...lowRows.values()]);

  for (const concept of face.off_face_debt_lines) {
    const row = highRows.get(US_GAAP_TO_METRIC_KEY[concept] ?? "");
    if (row !== undefined) lines.push({ concept: qualified(concept), amount: valueOf(row), counted_at: "high", why: "off_face" });
  }

  // A presented line nothing reads may hold debt. One the sum takes is counted already. One stored but left out, as a
  // part its total holds, is presented beside that total on the face (#900), so it counts at the high end. One not
  // stored has no amount, and leaves the high end open. Leases are placed below.
  // A lease the face presents on its own line, which no debt line can hold.
  const presented = new Set<FinanceLeaseKey>();
  for (const concept of face.unread_debt_lines) {
    const key = concept.includes(":") ? undefined : US_GAAP_TO_METRIC_KEY[concept];
    const lease = key !== undefined && (FINANCE_LEASE_KEYS as ReadonlyArray<string>).includes(key);
    if (lease) presented.add(key as FinanceLeaseKey);
    // A lease line stored is placed below; one not stored has no figure, as any other line.
    if (key !== undefined && (highRows.has(key) || (lease && balances.has(key)))) continue;
    const row = key === undefined ? undefined : balances.get(key);
    const amount = row === undefined ? statedAmount(concept, key) : valueOf(row);
    if (row !== undefined) highAdd.push(row);
    else if (amount !== null) stated.push(amount);
    else open = true;
    lines.push({ concept: qualified(concept), amount, counted_at: "high", why: "unread_face" });
  }

  // Finance leases, debt by owner policy (#949). Where the certified placement settles every lease, and the face presents
  // none on a line of its own, the range counts them as the certified sum would: counted at both ends, held at neither.
  // Otherwise the low end takes only leases proven counted, and the high end the widest figure stated for every lease not
  // proven held: the larger of the undivided figure and its parts, or both where the face puts them on lines of their
  // own. A lease figure unknown and not proven held leaves the high end open. Per-term placement is not trusted beyond
  // that: it may name the undivided figure for a part or the parts for the undivided figure (Gemini review of #955).
  const debt = new Map(DEBT_KEYS.flatMap((key) => {
    const value = valueOf(balances.get(key));
    return value === null ? [] : [[key, value] as const];
  }));
  const read = readFinanceLeases({ end, balances, rows, face, faces, presence, debt });
  const placement = face.finance_lease_lines === null ? "lease_unread" : "lease_placement";
  const figure = (key: FinanceLeaseKey) => read.leases.get(key) ?? null;
  let leaseLow = ZERO;
  for (const lease of read.placed) {
    if (lease.placed !== "counted") continue;
    leaseLow = addRationals(leaseLow, figure(lease.metric_key)!)!;
    if (balances.has(lease.metric_key)) used.add(balances.get(lease.metric_key)!);
  }
  let leaseHigh = leaseLow;
  const settled = presented.size === 0 && read.placed.every((lease) => lease.placed !== "unplaced");
  if (!settled) {
    // A debt line holds what its placement says it holds, but nothing once the face presents a lease on its own line:
    // that lease is a part or the whole of every other, so no placement of a related key settles it (Gemini review of #959).
    const held = new Set(presented.size > 0 ? [] : read.placed.flatMap((lease) => (lease.placed !== "held" ? [] : lease.metric_key === "finance_lease" ? FINANCE_LEASE_KEYS : [lease.metric_key])));
    const open_ = (key: FinanceLeaseKey) => !held.has(key) && (read.unstated.has(key) || (read.leases.has(key) && figure(key) === null));
    for (const key of FINANCE_LEASE_KEYS) {
      if (!open_(key)) continue;
      open = true;
      // An unread line already names a lease the face presents with no row.
      if (!(presented.has(key) && !balances.has(key))) lines.push({ concept: key, amount: null, counted_at: "high", why: read.unstated.has(key) ? "missing_component" : placement });
    }
    const known = (key: FinanceLeaseKey) => !held.has(key) && figure(key) !== null && rationalSign(figure(key)!) > 0;
    const parts = (["finance_lease_current", "finance_lease_noncurrent"] as const).filter(known);
    const undivided = known("finance_lease") ? figure("finance_lease")! : null;
    const partsValue = parts.length > 0 ? sum(parts.map(figure).map((value) => value!)) : null;
    const named = face.finance_lease_lines ?? {};
    const ownLine = (key: FinanceLeaseKey) => presented.has(key) || named[key] != null;
    const apart = undivided !== null && partsValue !== null && ownLine("finance_lease") && parts.some((key) => ownLine(key) && (presented.has(key) || named[key] !== named.finance_lease));
    const widest = apart
      ? { keys: ["finance_lease", ...parts], value: addRationals(undivided, partsValue)! }
      : undivided !== null && (partsValue === null || compareRationals(undivided, partsValue) >= 0)
        ? { keys: ["finance_lease"], value: undivided }
        : partsValue !== null ? { keys: parts, value: partsValue } : null;
    if (widest !== null && compareRationals(widest.value, leaseLow) > 0) {
      leaseHigh = widest.value;
      const disagree = read.placed.some((lease) => lease.placed === "unplaced" && lease.parts !== undefined);
      lines.push({ concept: widest.keys.join("+"), amount: widest.value, counted_at: "high", why: disagree ? "lease_disagreement" : placement });
      for (const key of widest.keys) used.add(balances.get(key)!);
    }
  }

  const lowValue = addRationals(sum([...lowRows.values()].map((row) => valueOf(row)!)), leaseLow)!;
  const linesHigh = open ? null : addRationals(addRationals(sum([...highRows.values(), ...highAdd].map((row) => valueOf(row)!)), leaseHigh)!, sum(stated))!;
  // Every debt line and finance lease is a liability, so the ceiling bounds the sum whatever is unread, unplaced or off the face.
  // One below the low end can't bound it: the filing disagrees with itself, and the end stays as the lines leave it.
  const ceiling = face.liabilities_ceiling === null || !usd ? null : rational(face.liabilities_ceiling.value);
  const capped = ceiling !== null && compareRationals(ceiling, lowValue) >= 0 && (linesHigh === null || compareRationals(ceiling, linesHigh) < 0);
  const ranged: RangeLine[] = capped
    ? [...lines.map((line) => ({ ...line, counted_at: "under_ceiling" as const })), { concept: "us-gaap:LiabilitiesAndStockholdersEquity", amount: ceiling, counted_at: "high", why: "liabilities_ceiling", subtracted: face.liabilities_ceiling!.subtracted }]
    : lines;
  const highValue = capped ? ceiling : linesHigh;
  for (const row of highAdd) used.add(row);
  return { low: lowValue, high: highValue, lines: ranged.sort(byConcept), rows: [...used], face, high_basis: capped ? "liabilities_ceiling" : linesHigh === null ? null : "lines" };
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
