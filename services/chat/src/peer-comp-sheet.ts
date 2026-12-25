// Calendarized LTM Peer Comp Sheet in exact rational arithmetic.
// Operates over loaded CompanyDossier objects in a TurnDossier, explicitly
// recording each company's LTM end date and calendar offset in months to solve
// the >45-day fiscal-year-end spread blackout.

import { canonicalDecimalString } from "../../financial-core/src/exact-decimal.ts";
import { dayNumber } from "../../financial-core/src/periods.ts";
import {
  addRationals,
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalFromDecimal,
  rationalSign,
  roundRational,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import {
  decimalText,
  displayValue,
  extendTurnDossier,
  percentOf,
  rational,
  type CompanyDossier,
  type DerivedEntry,
  type DerivedProvenance,
  type DossierEntry,
  type DossierUnit,
  type PeriodMetric,
  type TurnDossier,
  type Unnumbered,
  type ValuationMetric,
} from "./dossier.ts";
import type { LineKey } from "./change-grid.ts";

export const PEER_COMP_SHEET_TOOL = "get_peer_comp_sheet";
export const PEER_COMP_SHEET_VERSION = "peer_comp_sheet.v1";

const CALENDAR_DAYS_APART = 45;
const ZERO = rational("0")!;
const ONE = rational("1")!;
const TWO = rational("2")!;
const HALF = divideRationals(ONE, TWO)!;
const HUNDRED = rational("100")!;

export const PEER_COMP_METRICS = [
  { key: "ltm_revenue", label: "LTM Revenue", unit: "currency", kind: "currency" },
  { key: "ltm_revenue_growth_yoy", label: "LTM Revenue Growth YoY", unit: "percent", kind: "percent" },
  { key: "ltm_gross_margin", label: "LTM Gross Margin", unit: "percent", kind: "percent" },
  { key: "ltm_operating_margin", label: "LTM Operating Margin", unit: "percent", kind: "percent" },
  { key: "ltm_fcf_margin", label: "LTM FCF Margin", unit: "percent", kind: "percent" },
  { key: "roic", label: "ROIC", unit: "percent", kind: "percent" },
  { key: "ev_to_ltm_revenue", label: "EV / LTM Revenue", unit: "multiple", kind: "multiple" },
  { key: "ev_to_ltm_ebitda", label: "EV / LTM EBITDA", unit: "multiple", kind: "multiple" },
  { key: "ev_to_ltm_ebit", label: "EV / LTM EBIT", unit: "multiple", kind: "multiple" },
  { key: "ev_to_ltm_fcf", label: "EV / LTM FCF", unit: "multiple", kind: "multiple" },
  { key: "ltm_pe", label: "LTM P/E", unit: "multiple", kind: "multiple" },
  { key: "fcf_yield", label: "FCF Yield", unit: "percent", kind: "percent" },
] as const;

export type PeerCompMetricKey = (typeof PEER_COMP_METRICS)[number]["key"];
type MetricKind = (typeof PEER_COMP_METRICS)[number]["kind"];

export type CompStatValue = Readonly<{
  value_text: string;
  numeric_value: string;
  unit: DossierUnit;
  currency?: string;
  provenance: DerivedProvenance;
}>;

export type CompCell =
  | Readonly<{
    company: string;
    issuer_id: string;
    status: "ok";
    value: CompStatValue;
    // Existing dossier tag ([F#]/[D#]), or undefined when newly derived (tagged by tagPeerCompSheet).
    tag?: string;
    period: string;
    formula?: string;
  }>
  | Readonly<{
    company: string;
    issuer_id: string;
    status: "missing";
    value: null;
    reason: string;
  }>;

export type SubjectVsPeerSpread = Readonly<{
  spread_pp?: CompStatValue;
  spread_turns?: CompStatValue;
  premium_discount_pct?: CompStatValue;
}>;

export type PeerCompMetricRow = Readonly<{
  key: PeerCompMetricKey;
  label: string;
  unit: DossierUnit;
  cells: ReadonlyArray<CompCell>;
  peer_median: CompStatValue | null;
  all_group_median: CompStatValue | null;
  peer_mean: CompStatValue | null;
  all_group_mean: CompStatValue | null;
  subject_vs_peer_median: SubjectVsPeerSpread | null;
  subject_percentile_rank: CompStatValue | null;
  note?: string;
}>;

export type PeerCompanyMeta = Readonly<{
  company: string;
  issuer_id: string;
  ltm_end_date: string | null;
  calendar_offset_months: number | null;
}>;

export type PeerCompSheet = Readonly<{
  status: "ok";
  version: typeof PEER_COMP_SHEET_VERSION;
  as_of: string;
  target: string | null;
  reference_ltm_end_date: string | null;
  calendar_disclosure: string | null;
  companies: ReadonlyArray<PeerCompanyMeta>;
  metrics: ReadonlyArray<PeerCompMetricRow>;
}>;

export type PeerCompSheetResult =
  | PeerCompSheet
  | Readonly<{ status: "invalid_arguments"; reason: string }>;

export type PeerCompSheetOptions = Readonly<{
  target?: string;
  companies?: ReadonlyArray<string>;
}>;

// ---------------------------------------------------------------------------
// Extraction helpers

type NumericEntry = Exclude<DossierEntry, { kind: "claim" }>;

function findCompany(dossier: TurnDossier, name: string): CompanyDossier | undefined {
  const wanted = name.trim().toLowerCase();
  return dossier.companies.find((entry) => {
    const profile = entry.profile.status === "ok" ? entry.profile.data : null;
    return [entry.company, entry.issuer_id, profile?.ticker, profile?.legal_name].some((known) => known?.toLowerCase() === wanted);
  });
}

function numericEntry(dossier: TurnDossier, id: string | undefined): NumericEntry | undefined {
  if (!id) return undefined;
  const entry = dossier.entries.get(id);
  return entry && entry.kind !== "claim" ? entry : undefined;
}

function entryCurrency(entry: NumericEntry): string {
  if (entry.kind === "fact") return (entry.currency ?? "USD").trim().toUpperCase();
  // Derived currency entries format non-USD with a trailing currency code ("100.00 EUR").
  const match = /\s([A-Z]{3})$/u.exec(entry.value_text);
  return match ? match[1]! : "USD";
}

function provenanceOfEntries(entries: ReadonlyArray<NumericEntry>): DerivedProvenance {
  const factIds = new Set<string>();
  const sourceIds = new Set<string>();
  const bindings = new Map<string, DerivedEntry["bindings"][number]>();
  for (const entry of entries) {
    if (entry.kind === "fact") {
      factIds.add(entry.fact_id);
      sourceIds.add(entry.source_id);
      bindings.set(entry.binding.fact_id, entry.binding);
    } else if (entry.kind === "derived") {
      for (const fid of entry.operand_fact_ids) factIds.add(fid);
      for (const sid of entry.source_ids) sourceIds.add(sid);
      for (const binding of entry.bindings) bindings.set(binding.fact_id, binding);
    } else if (entry.kind === "series") {
      for (const sid of entry.source_ids) sourceIds.add(sid);
    }
  }
  return { operand_fact_ids: [...factIds], source_ids: [...sourceIds], bindings: [...bindings.values()] };
}

function mergeProvenance(list: ReadonlyArray<DerivedProvenance>): DerivedProvenance {
  const factIds = new Set<string>();
  const sourceIds = new Set<string>();
  const bindings = new Map<string, DerivedEntry["bindings"][number]>();
  for (const item of list) {
    for (const fid of item.operand_fact_ids) factIds.add(fid);
    for (const sid of item.source_ids) sourceIds.add(sid);
    for (const binding of item.bindings) bindings.set(binding.fact_id, binding);
  }
  return { operand_fact_ids: [...factIds], source_ids: [...sourceIds], bindings: [...bindings.values()] };
}

function ltmGridId(company: CompanyDossier, line: LineKey, column: "ltm" | "ltm_yoy"): { id?: string; reason?: string } {
  if (company.change_grid.status !== "ok") return { reason: "LTM change grid is not on file" };
  const row = company.change_grid.data.rows.find((r) => r.line === line);
  if (!row) return { reason: `${line} is not in the change grid` };
  const cell = row.cells[column];
  const value = cell.find((part): part is { kind: "value"; id: string } => part.kind === "value");
  if (value) return { id: value.id };
  const declined = cell.find((part) => part.kind === "declined");
  return { reason: declined?.kind === "declined" ? declined.text : `${line} ${column} is not formed` };
}

function annualId(company: CompanyDossier, metric: PeriodMetric): string | undefined {
  return company.annual_financials.status === "ok" ? company.annual_financials.data[0]?.values[metric] : undefined;
}

function latestFyEnd(company: CompanyDossier): string | null {
  return company.annual_financials.status === "ok" ? company.annual_financials.data[0]?.period_end ?? null : null;
}

function ltmEndDateOf(company: CompanyDossier, dossier: TurnDossier): string | null {
  const fyEnd = latestFyEnd(company);
  const qEnd = company.change_grid.status === "ok" ? company.change_grid.data.quarter?.end ?? null : null;
  if (qEnd !== null && (fyEnd === null || qEnd >= fyEnd)) return qEnd;
  const revId = ltmGridId(company, "revenue", "ltm").id;
  const revEntry = numericEntry(dossier, revId);
  if (revEntry && revEntry.kind !== "series" && revEntry.period_end) return revEntry.period_end;
  return fyEnd;
}

type ResolvedCellInput =
  | Readonly<{ ok: true; value: ExactRational; entry: NumericEntry; tag: string }>
  | Readonly<{ ok: false; reason: string }>;

function pickLtmOrFy(dossier: TurnDossier, company: CompanyDossier, line: LineKey, column: "ltm" | "ltm_yoy", fyMetric: PeriodMetric): ResolvedCellInput {
  const grid = ltmGridId(company, line, column);
  const gridEntry = numericEntry(dossier, grid.id);
  if (gridEntry) {
    const val = rational(gridEntry.numeric_value);
    if (val !== null) return { ok: true, value: val, entry: gridEntry, tag: gridEntry.id };
  }
  const fyId = annualId(company, fyMetric);
  const fyEntry = numericEntry(dossier, fyId);
  if (fyEntry) {
    const val = rational(fyEntry.numeric_value);
    if (val !== null) return { ok: true, value: val, entry: fyEntry, tag: fyEntry.id };
  }
  return { ok: false, reason: grid.reason ?? `${fyMetric} is not on file` };
}

function pickValuation(dossier: TurnDossier, company: CompanyDossier, ltmKey: ValuationMetric, fyFallback: ValuationMetric | null, ltmEnd: string | null): ResolvedCellInput {
  if (company.valuation.status !== "ok") return { ok: false, reason: "valuation section is not on file" };
  const ltmId = company.valuation.data.values[ltmKey];
  const ltmEntry = numericEntry(dossier, ltmId);
  if (ltmEntry) {
    const val = rational(ltmEntry.numeric_value);
    if (val !== null) return { ok: true, value: val, entry: ltmEntry, tag: ltmEntry.id };
  }
  const fyEnd = latestFyEnd(company);
  if (fyFallback !== null && ltmEnd !== null && fyEnd !== null && ltmEnd === fyEnd) {
    const fyId = company.valuation.data.values[fyFallback];
    const fyEntry = numericEntry(dossier, fyId);
    if (fyEntry) {
      const val = rational(fyEntry.numeric_value);
      if (val !== null) return { ok: true, value: val, entry: fyEntry, tag: fyEntry.id };
    }
  }
  return { ok: false, reason: `${ltmKey.replaceAll("_", " ")} is not on file` };
}

function statValue(value: ExactRational, unit: DossierUnit, provenance: DerivedProvenance, currency = "USD"): CompStatValue {
  return {
    value_text: displayValue(value, unit, currency),
    numeric_value: unit === "percent" || unit === "percentage_points"
      ? canonicalDecimalString(roundRational(value, 10))
      : decimalText(value),
    unit,
    ...(unit === "currency" ? { currency } : {}),
    provenance,
  };
}

// ---------------------------------------------------------------------------
// Exact-rational statistics

function exactMedian(values: ReadonlyArray<ExactRational>): ExactRational | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort(compareRationals);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  const sum = addRationals(sorted[mid - 1]!, sorted[mid]!);
  return sum === null ? null : divideRationals(sum, TWO);
}

function exactMean(values: ReadonlyArray<ExactRational>): ExactRational | null {
  if (values.length === 0) return null;
  let sum: ExactRational | null = ZERO;
  for (const val of values) {
    sum = sum === null ? null : addRationals(sum, val);
  }
  const count = rationalFromDecimal({ coefficient: BigInt(values.length), scale: 0 });
  return sum === null || count === null ? null : divideRationals(sum, count);
}

// Exact percentile rank in [0, 100]: (count_below + 0.5 * (count_equal - 1)) / (n - 1) * 100.
function exactPercentileRank(subject: ExactRational, group: ReadonlyArray<ExactRational>): ExactRational | null {
  const n = group.length;
  if (n < 2) return null;
  let below = 0n;
  let equal = 0n;
  for (const item of group) {
    const cmp = compareRationals(item, subject);
    if (cmp < 0) below += 1n;
    else if (cmp === 0) equal += 1n;
  }
  const belowR = rationalFromDecimal({ coefficient: below, scale: 0 })!;
  const equalMinusOneR = rationalFromDecimal({ coefficient: equal > 0n ? equal - 1n : 0n, scale: 0 })!;
  const halfTies = multiplyRationals(HALF, equalMinusOneR);
  const num = halfTies === null ? null : addRationals(belowR, halfTies);
  const denom = rationalFromDecimal({ coefficient: BigInt(n - 1), scale: 0 })!;
  const frac = num === null ? null : divideRationals(num, denom);
  return frac === null ? null : multiplyRationals(frac, HUNDRED);
}

// ---------------------------------------------------------------------------
// Main builder

export function buildPeerCompSheet(dossier: TurnDossier, options: PeerCompSheetOptions = {}): PeerCompSheetResult {
  let selected: ReadonlyArray<CompanyDossier>;
  if (options.companies && options.companies.length > 0) {
    const found: CompanyDossier[] = [];
    const seen = new Set<string>();
    for (const name of options.companies) {
      const company = findCompany(dossier, name);
      if (!company) return { status: "invalid_arguments", reason: `${name} is not in the turn dossier; add it with get_company_dossier first` };
      if (!seen.has(company.issuer_id)) {
        seen.add(company.issuer_id);
        found.push(company);
      }
    }
    selected = found;
  } else {
    selected = dossier.companies;
  }

  if (selected.length === 0) {
    return { status: "invalid_arguments", reason: "no companies are loaded in the dossier" };
  }

  let targetCompany: CompanyDossier | undefined;
  if (options.target !== undefined) {
    targetCompany = findCompany(dossier, options.target);
    if (!targetCompany || !selected.some((c) => c.issuer_id === targetCompany!.issuer_id)) {
      return { status: "invalid_arguments", reason: `target ${options.target} is not among the selected dossier companies` };
    }
  }

  const endDates = new Map<string, string | null>(selected.map((company) => [company.issuer_id, ltmEndDateOf(company, dossier)]));
  const availableEnds = [...endDates.values()].filter((date): date is string => date !== null).sort((a, b) => b.localeCompare(a));
  const referenceEnd = (targetCompany ? endDates.get(targetCompany.issuer_id) : null) ?? availableEnds[0] ?? null;

  const companies: PeerCompanyMeta[] = selected.map((company) => {
    const end = endDates.get(company.issuer_id) ?? null;
    let offsetMonths: number | null = null;
    if (end !== null && referenceEnd !== null) {
      const days = dayNumber(end) - dayNumber(referenceEnd);
      const rounded = Math.round((days * 12) / 365);
      offsetMonths = rounded === 0 ? 0 : rounded;
    }
    return {
      company: company.company,
      issuer_id: company.issuer_id,
      ltm_end_date: end,
      calendar_offset_months: offsetMonths,
    };
  });

  let calendarDisclosure: string | null = null;
  if (availableEnds.length >= 2) {
    const dayNumbers = availableEnds.map(dayNumber);
    const spanDays = Math.max(...dayNumbers) - Math.min(...dayNumbers);
    if (spanDays > CALENDAR_DAYS_APART) {
      const monthsApart = Math.round((spanDays * 12) / 365);
      const listed = companies.map((c) => `${c.company} LTM to ${c.ltm_end_date ?? "unknown"}${c.calendar_offset_months !== null && c.calendar_offset_months !== 0 ? ` (${c.calendar_offset_months > 0 ? "+" : ""}${c.calendar_offset_months}m vs ref)` : ""}`).join("; ");
      calendarDisclosure = `Calendarized LTM comparison: LTM end dates span about ${monthsApart} months apart (${listed}).`;
    }
  }

  const extractCell = (company: CompanyDossier, metricKey: PeerCompMetricKey, unit: DossierUnit): { cell: CompCell; raw: ExactRational | null; currency?: string } => {
    const ltmEnd = endDates.get(company.issuer_id) ?? null;
    const base = { company: company.company, issuer_id: company.issuer_id };
    const missing = (reason: string) => ({ cell: { ...base, status: "missing" as const, value: null, reason }, raw: null });
    const fromExisting = (picked: ResolvedCellInput) => {
      if (!picked.ok) return missing(picked.reason);
      const currency = unit === "currency" ? entryCurrency(picked.entry) : "USD";
      const prov = provenanceOfEntries([picked.entry]);
      return {
        cell: {
          ...base,
          status: "ok" as const,
          value: statValue(picked.value, unit, prov, currency),
          tag: picked.tag,
          period: picked.entry.period,
        },
        raw: picked.value,
        ...(unit === "currency" ? { currency } : {}),
      };
    };

    switch (metricKey) {
      case "ltm_revenue":
        return fromExisting(pickLtmOrFy(dossier, company, "revenue", "ltm", "revenue"));
      case "ltm_revenue_growth_yoy":
        return fromExisting(pickLtmOrFy(dossier, company, "revenue", "ltm_yoy", "revenue_growth_yoy"));
      case "ltm_gross_margin":
        return fromExisting(pickLtmOrFy(dossier, company, "gross_margin", "ltm", "gross_margin"));
      case "ltm_operating_margin":
        return fromExisting(pickLtmOrFy(dossier, company, "operating_margin", "ltm", "operating_margin"));
      case "ltm_fcf_margin": {
        const fcf = pickLtmOrFy(dossier, company, "free_cash_flow", "ltm", "free_cash_flow");
        const rev = pickLtmOrFy(dossier, company, "revenue", "ltm", "revenue");
        if (!fcf.ok) return missing(`LTM FCF missing: ${fcf.reason}`);
        if (!rev.ok) return missing(`LTM revenue missing: ${rev.reason}`);
        if (entryCurrency(fcf.entry) !== entryCurrency(rev.entry)) return missing("LTM FCF and LTM revenue are in different currencies");
        const margin = percentOf(fcf.value, rev.value);
        if (margin === null) return missing("LTM revenue is not positive");
        const prov = provenanceOfEntries([fcf.entry, rev.entry]);
        return {
          cell: {
            ...base,
            status: "ok",
            value: statValue(margin, "percent", prov),
            period: ltmEnd ? `LTM to ${ltmEnd}` : fcf.entry.period,
            formula: `LTM free cash flow / LTM revenue (${fcf.entry.period})`,
          },
          raw: margin,
        };
      }
      case "roic": {
        if (company.returns_on_capital.status !== "ok") return missing("returns on capital not on file");
        const returns = company.returns_on_capital.data.returns;
        if (returns.kind === "declined") return missing(returns.text);
        const entry = numericEntry(dossier, returns.roic);
        if (!entry) return missing("ROIC entry not found");
        const val = rational(entry.numeric_value);
        if (val === null) return missing("ROIC is not a valid decimal");
        return fromExisting({ ok: true, value: val, entry, tag: entry.id });
      }
      case "ev_to_ltm_revenue":
        return fromExisting(pickValuation(dossier, company, "ev_to_ltm_revenue", "ev_to_revenue", ltmEnd));
      case "ev_to_ltm_ebitda":
        return fromExisting(pickValuation(dossier, company, "ev_to_ltm_ebitda", null, ltmEnd));
      case "ev_to_ltm_ebit":
        return fromExisting(pickValuation(dossier, company, "ev_to_ltm_ebit", "ev_to_ebit", ltmEnd));
      case "ev_to_ltm_fcf":
        return fromExisting(pickValuation(dossier, company, "ev_to_ltm_fcf", "ev_to_fcf", ltmEnd));
      case "ltm_pe":
        return fromExisting(pickValuation(dossier, company, "ltm_pe", "pe", ltmEnd));
      case "fcf_yield": {
        const fcf = pickLtmOrFy(dossier, company, "free_cash_flow", "ltm", "free_cash_flow");
        if (!fcf.ok) return missing(`LTM FCF missing: ${fcf.reason}`);
        if (company.valuation.status !== "ok") return missing("valuation section is not on file");
        const mcapEntry = numericEntry(dossier, company.valuation.data.values.market_cap);
        if (!mcapEntry) return missing("market cap is not on file");
        const mcapVal = rational(mcapEntry.numeric_value);
        if (mcapVal === null) return missing("market cap is not a valid decimal");
        if (entryCurrency(fcf.entry) !== entryCurrency(mcapEntry)) return missing("LTM FCF and market cap are in different currencies");
        const yieldPct = percentOf(fcf.value, mcapVal);
        if (yieldPct === null) return missing("market cap is not positive");
        const prov = provenanceOfEntries([fcf.entry, mcapEntry]);
        return {
          cell: {
            ...base,
            status: "ok",
            value: statValue(yieldPct, "percent", prov),
            period: ltmEnd ? `LTM to ${ltmEnd} vs ${mcapEntry.period}` : mcapEntry.period,
            formula: "LTM free cash flow / market cap",
          },
          raw: yieldPct,
        };
      }
    }
  };

  const metrics: PeerCompMetricRow[] = PEER_COMP_METRICS.map((spec) => {
    const extracted = selected.map((company) => extractCell(company, spec.key, spec.unit));
    const validAll = extracted.filter((item): item is { cell: Extract<CompCell, { status: "ok" }>; raw: ExactRational; currency?: string } =>
      item.cell.status === "ok" && item.raw !== null,
    );

    const currencies = spec.kind === "currency" ? new Set(validAll.map((item) => item.currency ?? "USD")) : new Set(["USD"]);
    const currencyCompatible = currencies.size <= 1;
    const sharedCurrency = [...currencies][0] ?? "USD";

    const validPeers = targetCompany
      ? validAll.filter((item) => item.cell.issuer_id !== targetCompany!.issuer_id)
      : validAll;
    const subjectItem = targetCompany
      ? validAll.find((item) => item.cell.issuer_id === targetCompany!.issuer_id)
      : undefined;

    let peerMedian: CompStatValue | null = null;
    let allGroupMedian: CompStatValue | null = null;
    let peerMean: CompStatValue | null = null;
    let allGroupMean: CompStatValue | null = null;
    let subjectSpread: SubjectVsPeerSpread | null = null;
    let subjectPercentile: CompStatValue | null = null;
    let note: string | undefined;

    if (!currencyCompatible) {
      note = "Peer statistics omitted: companies report in different currencies.";
    } else {
      const peerProv = mergeProvenance(validPeers.map((i) => i.cell.value.provenance));
      const allProv = mergeProvenance(validAll.map((i) => i.cell.value.provenance));

      const pMed = exactMedian(validPeers.map((i) => i.raw));
      const aMed = exactMedian(validAll.map((i) => i.raw));
      const pMean = exactMean(validPeers.map((i) => i.raw));
      const aMean = exactMean(validAll.map((i) => i.raw));

      if (pMed !== null) peerMedian = statValue(pMed, spec.unit, peerProv, sharedCurrency);
      if (aMed !== null) allGroupMedian = statValue(aMed, spec.unit, allProv, sharedCurrency);
      if (pMean !== null) peerMean = statValue(pMean, spec.unit, peerProv, sharedCurrency);
      if (aMean !== null) allGroupMean = statValue(aMean, spec.unit, allProv, sharedCurrency);

      if (subjectItem && pMed !== null) {
        const combinedProv = mergeProvenance([subjectItem.cell.value.provenance, peerProv]);
        subjectSpread = computeSubjectSpread(spec.kind, subjectItem.raw, pMed, combinedProv);
      }

      if (subjectItem && validAll.length >= 2) {
        const pct = exactPercentileRank(subjectItem.raw, validAll.map((i) => i.raw));
        if (pct !== null) {
          subjectPercentile = statValue(pct, "percent", allProv);
        }
      }
    }

    return {
      key: spec.key,
      label: spec.label,
      unit: spec.unit,
      cells: extracted.map((item) => item.cell),
      peer_median: peerMedian,
      all_group_median: allGroupMedian,
      peer_mean: peerMean,
      all_group_mean: allGroupMean,
      subject_vs_peer_median: subjectSpread,
      subject_percentile_rank: subjectPercentile,
      ...(note ? { note } : {}),
    };
  });

  return {
    status: "ok",
    version: PEER_COMP_SHEET_VERSION,
    as_of: dossier.as_of,
    target: targetCompany?.company ?? null,
    reference_ltm_end_date: referenceEnd,
    calendar_disclosure: calendarDisclosure,
    companies,
    metrics,
  };
}

function computeSubjectSpread(
  kind: MetricKind,
  subject: ExactRational,
  peerMedian: ExactRational,
  provenance: DerivedProvenance,
): SubjectVsPeerSpread | null {
  const diff = subtractRationals(subject, peerMedian);
  if (diff === null) return null;
  switch (kind) {
    case "percent":
      return { spread_pp: statValue(diff, "percentage_points", provenance) };
    case "multiple": {
      const pct = rationalSign(peerMedian) > 0
        ? multiplyRationals(divideRationals(diff, peerMedian)!, HUNDRED)
        : null;
      return {
        spread_turns: statValue(diff, "multiple", provenance),
        ...(pct !== null ? { premium_discount_pct: statValue(pct, "percent", provenance) } : {}),
      };
    }
    case "currency": {
      const pct = rationalSign(peerMedian) > 0
        ? multiplyRationals(divideRationals(diff, peerMedian)!, HUNDRED)
        : null;
      return pct !== null ? { premium_discount_pct: statValue(pct, "percent", provenance) } : null;
    }
  }
}

// ---------------------------------------------------------------------------
// Tagging into TurnDossier & Markdown rendering

export type TaggedPeerCompMetricRow = PeerCompMetricRow & Readonly<{
  peer_median_tag?: string;
  all_group_median_tag?: string;
  peer_mean_tag?: string;
  all_group_mean_tag?: string;
  subject_vs_peer_median_pp_tag?: string;
  subject_vs_peer_median_turns_tag?: string;
  subject_vs_peer_median_pct_tag?: string;
  subject_percentile_rank_tag?: string;
}>;

export type TaggedPeerCompSheet = Omit<PeerCompSheet, "metrics"> & Readonly<{
  metrics: ReadonlyArray<TaggedPeerCompMetricRow>;
}>;

/**
 * Registers newly computed per-company ratios (LTM FCF margin, FCF yield) and all
 * peer medians, means, spreads, and percentile ranks as [D#] entries in the TurnDossier.
 * Group-level entries join participating company labels with " vs " so prose-audit
 * recognizes every company in the comp sheet as an owner.
 */
export function tagPeerCompSheet(
  dossier: TurnDossier,
  sheet: PeerCompSheet,
): Readonly<{ dossier: TurnDossier; sheet: TaggedPeerCompSheet }> {
  const entries: Array<Unnumbered<DerivedEntry>> = [];
  const groupLabel = sheet.companies.map((c) => c.company).join(" vs ");
  const groupIssuerId = sheet.companies.find((c) => c.company === sheet.target)?.issuer_id ?? sheet.companies[0]!.issuer_id;
  const groupPeriod = sheet.reference_ltm_end_date ? `calendarized LTM (ref ${sheet.reference_ltm_end_date})` : `as of ${sheet.as_of.slice(0, 10)}`;

  const pushEntry = (
    company: string,
    issuerId: string,
    label: string,
    period: string,
    stat: CompStatValue,
    formula: string,
  ): number => {
    const idx = entries.length;
    entries.push({
      kind: "derived",
      company,
      issuer_id: issuerId,
      label,
      period,
      value_text: stat.value_text,
      numeric_value: stat.numeric_value,
      unit: stat.unit,
      formula: `${PEER_COMP_SHEET_VERSION}: ${formula}`,
      primary_fact_id: null,
      ...stat.provenance,
    });
    return idx;
  };

  type RowSlots = {
    cellIndices: Array<number | null>;
    peerMedian: number | null;
    allMedian: number | null;
    peerMean: number | null;
    allMean: number | null;
    spreadPp: number | null;
    spreadTurns: number | null;
    spreadPct: number | null;
    percentile: number | null;
  };

  const slots: RowSlots[] = sheet.metrics.map((row) => {
    const cellIndices = row.cells.map((cell) => {
      if (cell.status !== "ok" || cell.tag !== undefined) return null;
      return pushEntry(
        cell.company,
        cell.issuer_id,
        row.label,
        cell.period,
        cell.value,
        cell.formula ?? `${row.label} derived for peer comp sheet`,
      );
    });
    const peerDesc = sheet.target ? `peers excluding ${sheet.target}` : "comp group";
    const peerMedian = row.peer_median
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} peer median (${peerDesc})`, groupPeriod, row.peer_median, `exact median of ${row.label} across ${peerDesc}`)
      : null;
    const allMedian = row.all_group_median
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} all-group median`, groupPeriod, row.all_group_median, `exact median of ${row.label} across all companies`)
      : null;
    const peerMean = row.peer_mean
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} peer mean (${peerDesc})`, groupPeriod, row.peer_mean, `exact mean of ${row.label} across ${peerDesc}`)
      : null;
    const allMean = row.all_group_mean
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} all-group mean`, groupPeriod, row.all_group_mean, `exact mean of ${row.label} across all companies`)
      : null;
    const spreadPp = row.subject_vs_peer_median?.spread_pp
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} spread (${sheet.target} vs peer median)`, groupPeriod, row.subject_vs_peer_median.spread_pp, `${sheet.target} ${row.label} − peer median`)
      : null;
    const spreadTurns = row.subject_vs_peer_median?.spread_turns
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} multiple spread (${sheet.target} vs peer median)`, groupPeriod, row.subject_vs_peer_median.spread_turns, `${sheet.target} ${row.label} − peer median`)
      : null;
    const spreadPct = row.subject_vs_peer_median?.premium_discount_pct
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} premium/(discount) (${sheet.target} vs peer median)`, groupPeriod, row.subject_vs_peer_median.premium_discount_pct, `(${sheet.target} ${row.label} − peer median) / peer median`)
      : null;
    const percentile = row.subject_percentile_rank
      ? pushEntry(groupLabel, groupIssuerId, `${row.label} percentile rank (${sheet.target})`, groupPeriod, row.subject_percentile_rank, `exact percentile rank of ${sheet.target} within comp group`)
      : null;

    return { cellIndices, peerMedian, allMedian, peerMean, allMean, spreadPp, spreadTurns, spreadPct, percentile };
  });

  const extended = extendTurnDossier(dossier, { derived: entries });
  const tagOf = (idx: number | null): string | undefined => (idx === null ? undefined : extended.derived[idx]!);

  const taggedMetrics: TaggedPeerCompMetricRow[] = sheet.metrics.map((row, rIdx) => {
    const slot = slots[rIdx]!;
    return {
      ...row,
      cells: row.cells.map((cell, cIdx) => {
        if (cell.status !== "ok") return cell;
        const minted = tagOf(slot.cellIndices[cIdx]!);
        return minted ? { ...cell, tag: minted } : cell;
      }),
      ...(slot.peerMedian !== null ? { peer_median_tag: tagOf(slot.peerMedian)! } : {}),
      ...(slot.allMedian !== null ? { all_group_median_tag: tagOf(slot.allMedian)! } : {}),
      ...(slot.peerMean !== null ? { peer_mean_tag: tagOf(slot.peerMean)! } : {}),
      ...(slot.allMean !== null ? { all_group_mean_tag: tagOf(slot.allMean)! } : {}),
      ...(slot.spreadPp !== null ? { subject_vs_peer_median_pp_tag: tagOf(slot.spreadPp)! } : {}),
      ...(slot.spreadTurns !== null ? { subject_vs_peer_median_turns_tag: tagOf(slot.spreadTurns)! } : {}),
      ...(slot.spreadPct !== null ? { subject_vs_peer_median_pct_tag: tagOf(slot.spreadPct)! } : {}),
      ...(slot.percentile !== null ? { subject_percentile_rank_tag: tagOf(slot.percentile)! } : {}),
    };
  });

  return {
    dossier: extended.dossier,
    sheet: { ...sheet, metrics: taggedMetrics },
  };
}

function fmtStat(stat: CompStatValue | null, tag?: string): string {
  if (!stat) return "—";
  return tag ? `${stat.value_text} [${tag}]` : stat.value_text;
}

export function renderPeerCompSheetMarkdown(sheet: TaggedPeerCompSheet): string {
  const hasTarget = sheet.target !== null;
  const headers = [
    "Metric",
    ...sheet.companies.map((c) => c.company),
    "Peer Median",
    "Peer Mean",
    "All-Group Median",
    ...(hasTarget ? [`${sheet.target} vs Peer Median`, "Pctile"] : []),
  ];

  const lines: string[] = [
    `## Calendarized LTM Peer Comp Sheet (as of ${sheet.as_of.slice(0, 10)})`,
    ...(sheet.calendar_disclosure ? [`- ${sheet.calendar_disclosure}`] : []),
    `- LTM end dates: ${sheet.companies.map((c) => `${c.company}: ${c.ltm_end_date ?? "n/a"}${c.calendar_offset_months !== null && c.calendar_offset_months !== 0 ? ` (${c.calendar_offset_months > 0 ? "+" : ""}${c.calendar_offset_months}m)` : ""}`).join("; ")}.`,
    "",
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
  ];

  const notes: string[] = [];
  for (const row of sheet.metrics) {
    const cellCols = row.cells.map((cell) => (cell.status === "ok" ? fmtStat(cell.value, cell.tag) : "—"));
    const spreadParts: string[] = [];
    if (row.subject_vs_peer_median?.spread_pp) {
      spreadParts.push(fmtStat(row.subject_vs_peer_median.spread_pp, row.subject_vs_peer_median_pp_tag));
    }
    if (row.subject_vs_peer_median?.spread_turns) {
      spreadParts.push(fmtStat(row.subject_vs_peer_median.spread_turns, row.subject_vs_peer_median_turns_tag));
    }
    if (row.subject_vs_peer_median?.premium_discount_pct) {
      spreadParts.push(fmtStat(row.subject_vs_peer_median.premium_discount_pct, row.subject_vs_peer_median_pct_tag));
    }
    const cols = [
      row.label,
      ...cellCols,
      fmtStat(row.peer_median, row.peer_median_tag),
      fmtStat(row.peer_mean, row.peer_mean_tag),
      fmtStat(row.all_group_median, row.all_group_median_tag),
      ...(hasTarget ? [spreadParts.length > 0 ? spreadParts.join(" / ") : "—", fmtStat(row.subject_percentile_rank, row.subject_percentile_rank_tag)] : []),
    ];
    lines.push(`| ${cols.join(" | ")} |`);
    if (row.note) notes.push(`- ${row.label}: ${row.note}`);
  }

  if (notes.length > 0) {
    lines.push("", ...notes);
  }
  return lines.join("\n");
}
