// The answer's visuals, built from the turn's dossier with no model call: one
// company gets a KPI strip, two or more get comparison bars. Every figure shown
// is a sealed fact, or a price return whose chart ships in the same message, so
// each opens in the Evidence Inspector. A derived value (a margin, a growth
// rate) has no ref the seal can check (citation-resolver.ts keeps it plain
// text too), so it appears only as a KPI subtitle, with its operand facts
// sealed on the block. Badge text, group scope, KPI subtitles, and bar numeric
// widths are display-only projections derived deterministically from those
// sealed values; the snapshot seal verifies each cited value_ref and its format.

import { compareRationals, divideRationals, rationalSign, subtractRationals } from "../../financial-core/src/rational.ts";
import { dayNumber } from "../../financial-core/src/periods.ts";
import { isUuid } from "../../shared/src/subject-ref.ts";
import { stableUuid } from "./chat-ids.ts";
import { displayValue, rational, type CompanyDossier, type DossierEntry, type FactBinding, type PeriodMetric, type TurnDossier } from "./dossier.ts";

type Numeric = Exclude<DossierEntry, { kind: "claim" }>;
type Block = Record<string, unknown>;

export type DossierVisualInput = Readonly<{
  dossier: TurnDossier;
  snapshot_id: string;
  as_of: string;
  // The answer's rich_text block: a fact its prose cites is shown as its chip shows it (snapshot-verifier.ts verifyFactRefFormats).
  prose: Readonly<Block>;
  // The series whose price chart ships in this message: only those show as the chart labels them.
  charted: ReadonlySet<string>;
  // Issuers the user asked about; when present, mid-turn peer lookups do not turn a single-company KPI strip into comparison bars.
  namedIssuerIds?: ReadonlySet<string>;
}>;

// A value a visual shows: its sealed ref and the exact text it shows.
type Shown = Readonly<{ entry: Numeric; ref_kind: "fact" | "series"; value_ref: string; format: string }>;

const MAX_COMPANIES = 4;
// Fiscal years that end further apart than this are not one period (dossier.ts CALENDAR_DAYS_APART).
const CALENDAR_DAYS_APART = 45;
const TONES = ["primary", "secondary"] as const;

type Picker = (company: CompanyDossier) => string | undefined;
const latestYear = (company: CompanyDossier) => (company.annual_financials.status === "ok" ? company.annual_financials.data[0] : undefined);
const yearly = (metric: PeriodMetric): Picker => (company) => latestYear(company)?.values[metric];
const ytdReturn: Picker = (company) => (company.price_performance.status === "ok" ? company.price_performance.data.ytd_return ?? undefined : undefined);

// A KPI cell's tone: by the sign of its subtitle's value (growth), its own sign (a return), or red only for a loss.
type ToneBy = "subtitle" | "sign" | "loss";
const KPIS: ReadonlyArray<Readonly<{ label: string; pick: Picker; tone: ToneBy; subtitle?: Readonly<{ pick: Picker; suffix: string; signed?: true }> }>> = [
  { label: "Revenue", pick: yearly("revenue"), tone: "subtitle", subtitle: { pick: yearly("revenue_growth_yoy"), suffix: "YoY", signed: true } },
  { label: "Operating income", pick: yearly("operating_income"), tone: "loss", subtitle: { pick: yearly("operating_margin"), suffix: "margin" } },
  { label: "Net income", pick: yearly("net_income"), tone: "loss", subtitle: { pick: yearly("net_margin"), suffix: "margin" } },
  { label: "YTD return", pick: ytdReturn, tone: "sign" },
  { label: "Diluted EPS", pick: yearly("eps_diluted"), tone: "loss" },
];

const BAR_GROUPS: ReadonlyArray<Readonly<{ label: string; pick: Picker }>> = [
  { label: "Revenue", pick: yearly("revenue") },
  { label: "Operating income", pick: yearly("operating_income") },
  { label: "Net income", pick: yearly("net_income") },
  { label: "YTD return", pick: ytdReturn },
];

export function buildDossierVisualBlocks(input: DossierVisualInput): Block[] {
  const shown = shownValues(input);
  const named = input.namedIssuerIds;
  const companies = named && named.size > 0
    ? input.dossier.companies.filter((company) => named.has(company.issuer_id))
    : input.dossier.companies;
  if (companies.length === 1) return kpiStrip(input, companies[0]!, shown);
  return companies.length >= 2 ? comparisonBars(input, companies.slice(0, MAX_COMPANIES), shown) : [];
}

function shownValues(input: DossierVisualInput): (id: string | undefined) => Shown | null {
  const chips = new Map<string, Set<string>>();
  for (const segment of Array.isArray(input.prose.segments) ? input.prose.segments : []) {
    const { type, ref_kind, ref_id, format } = segment as Record<string, unknown>;
    if (type !== "ref" || ref_kind !== "fact" || typeof ref_id !== "string" || typeof format !== "string") continue;
    chips.set(ref_id, (chips.get(ref_id) ?? new Set()).add(format));
  }
  return (id) => {
    const entry = id === undefined ? undefined : input.dossier.entries.get(id);
    if (entry?.kind === "series" && input.charted.has(entry.series_ref) && isUuid(entry.series_ref)) {
      return { entry, ref_kind: "series", value_ref: entry.series_ref, format: entry.value_text };
    }
    if (entry?.kind !== "fact" || !isUuid(entry.fact_id)) return null;
    // A visual shows one text per fact, so a fact the prose shows two ways cannot match both.
    const cited = [...(chips.get(entry.fact_id) ?? [])];
    return cited.length > 1 ? null : { entry, ref_kind: "fact", value_ref: entry.fact_id, format: cited[0] ?? entry.value_text };
  };
}

const exact = (entry: Numeric) => rational(entry.numeric_value);
const signOf = (entry: Numeric | undefined) => {
  const value = entry ? exact(entry) : null;
  return value ? rationalSign(value) : 0;
};

function kpiStrip(input: DossierVisualInput, company: CompanyDossier, shown: ReturnType<typeof shownValues>): Block[] {
  const cells = KPIS.flatMap(({ label, pick, tone, subtitle }) => {
    const value = shown(pick(company));
    if (value === null) return [];
    const note = subtitle ? input.dossier.entries.get(subtitle.pick(company) ?? "") : undefined;
    const derived = note?.kind === "derived" ? note : undefined;
    const sign = tone === "subtitle" ? signOf(derived) : signOf(value.entry);
    const tileLabel =
      value.entry.kind === "fact" && value.entry.metric_key === "eps_diluted" && value.entry.label.includes("continuing operations")
        ? "Diluted EPS (continuing ops)"
        : label;
    const item = {
      label: tileLabel,
      value_ref: value.value_ref,
      format: value.format,
      ...(value.ref_kind === "series" ? { ref_kind: "series", tag: "YTD" } : { tag: value.entry.period }),
      ...(derived && subtitle ? { subtitle: `${subtitle.signed && signOf(derived) > 0 ? "+" : ""}${derived.value_text} ${subtitle.suffix}` } : {}),
      tone: sign < 0 ? "negative" : sign > 0 && tone !== "loss" ? "positive" : "neutral",
    };
    return [{ item, cited: derived ? [value.entry, derived] : [value.entry] }];
  }).slice(0, 4);
  if (cells.length < 2) return [];
  return [sealedBlock(input, "metric_row", `kpi:${company.issuer_id}`, cells.flatMap((cell) => cell.cited), {
    title: `${company.company} key figures`,
    items: cells.map((cell) => cell.item),
  })];
}

function comparisonBars(input: DossierVisualInput, companies: ReadonlyArray<CompanyDossier>, shown: ReturnType<typeof shownValues>): Block[] {
  const toneOf = (index: number) => TONES[index] ?? "neutral";
  const cited: Numeric[] = [];
  const groups = BAR_GROUPS.flatMap(({ label, pick }) => {
    const sides = companies.flatMap((company, index) => {
      const value = shown(pick(company));
      return value === null ? [] : [{ company, index, value, end: value.entry.kind === "series" ? undefined : value.entry.period_end ?? undefined }];
    });
    if (sides.length < 2) return [];
    const series = sides[0]!.value.ref_kind === "series";
    // Never plot or rank monetary figures reported in different currencies on one axis.
    if (!series) {
      const currencies = new Set(sides.map((side) => (side.value.entry.kind === "fact" ? (side.value.entry.currency ?? "USD").trim().toUpperCase() : "")));
      if (currencies.size > 1) return [];
    }
    cited.push(...sides.map((side) => side.value.entry));
    // Fiscal years compare by end date, never by label; price returns by their window and basis.
    const ends = sides.flatMap((side) => (side.end ? [dayNumber(side.end)] : []));
    const comparable = series
      ? new Set(sides.map((side) => windowOf(side.value.entry))).size === 1 && windowOf(sides[0]!.value.entry) !== null
      : ends.length === sides.length && Math.max(...ends) - Math.min(...ends) <= CALENDAR_DAYS_APART;
    const labels = new Set(sides.map((side) => side.value.entry.period));
    const scope = series ? undefined
      : !comparable ? `fiscal years end ${sides.map((side) => `${side.end ?? "unknown"} (${side.company.company})`).join(", ")}`
      : labels.size === 1 ? [...labels][0]
      : sides.map((side) => `${side.value.entry.period} (${side.company.company})`).join(", ");
    const badge = comparable ? leaderBadge(sides) : null;
    return [{
      label,
      ...(scope ? { scope } : {}),
      ...(badge ? { badge } : {}),
      bars: sides.map(({ company, index, value }) => ({
        label: company.company,
        value: Number(value.entry.numeric_value),
        format: value.format,
        value_ref: value.value_ref,
        ...(value.ref_kind === "series" ? { ref_kind: "series" } : {}),
        tone: toneOf(index),
      })),
    }];
  });
  if (groups.length === 0) return [];
  const shownCompanies = companies.filter((company) => groups.some((group) => group.bars.some((bar) => bar.label === company.company)));
  return [sealedBlock(input, "comparison_bars", "comparison-bars", cited, {
    title: shownCompanies.map((company) => company.company).join(" vs "),
    legend: shownCompanies.map((company) => ({ label: company.company, tone: toneOf(companies.indexOf(company)) })),
    groups,
  })];
}

const MIN_RATIO_BADGE = rational("1.05")!;
const MAX_RATIO_BADGE = rational("100")!;

// The leader and its spread over the runner-up: percentage points between two
// returns, or how many times the runner-up a positive amount is. Green when the
// first company leads; neutral when another company leads.
function leaderBadge(sides: ReadonlyArray<Readonly<{ company: CompanyDossier; index: number; value: Shown }>>) {
  const ranked = sides.flatMap((side) => {
    const value = exact(side.value.entry);
    return value ? [{ ...side, exact: value }] : [];
  }).sort((a, b) => compareRationals(b.exact, a.exact) || a.index - b.index);
  const [high, next] = ranked;
  if (high === undefined || next === undefined || ranked.length < sides.length || compareRationals(high.exact, next.exact) === 0) return null;
  const unit = high.value.entry.unit;
  let text: string;
  if (unit === "percent") {
    text = `${high.company.company} leads by ${displayValue(subtractRationals(high.exact, next.exact)!, "percentage_points")}`;
  } else if (rationalSign(next.exact) > 0) {
    const ratio = divideRationals(high.exact, next.exact)!;
    text = compareRationals(ratio, MIN_RATIO_BADGE) >= 0 && compareRationals(ratio, MAX_RATIO_BADGE) <= 0
      ? `${high.company.company} ${displayValue(ratio, "multiple")} ${next.company.company}`
      : `${high.company.company} highest`;
  } else {
    text = `${high.company.company} highest`;
  }
  return { text, tone: high.index === 0 ? "positive" : "neutral" };
}

// A price return's window and price basis, as dossier.ts comparableBasis reads them.
function windowOf(entry: Numeric): string | null {
  if (entry.kind !== "series") return null;
  const window = entry.series_spec.window as Readonly<Record<string, unknown>> | undefined;
  const basis = [window?.baseline_date, window?.end_date, entry.series_spec.adjustment_basis];
  return basis.every((part) => typeof part === "string") ? basis.join(" ") : null;
}

// A visual block as the chat seal reads it (local-runtime.ts manifestFromBlockRefs):
// each cited fact's binding in data_ref.params, its sources, and provenance_fact_refs.
function sealedBlock(input: DossierVisualInput, kind: string, name: string, cited: ReadonlyArray<Numeric>, body: Block): Block {
  const id = stableUuid(`block:${input.snapshot_id}:${name}`);
  const bindings = new Map<string, FactBinding>();
  const sources = new Set<string>();
  for (const entry of cited) {
    for (const binding of entry.kind === "fact" ? [entry.binding] : entry.kind === "derived" ? entry.bindings : []) {
      if (isUuid(binding.fact_id)) bindings.set(binding.fact_id, binding);
    }
    for (const source of entry.kind === "fact" ? [entry.source_id] : entry.source_ids) sources.add(source);
  }
  return {
    id,
    kind,
    snapshot_id: input.snapshot_id,
    data_ref: { kind, id, ...(bindings.size > 0 ? { params: { fact_bindings: [...bindings.values()] } } : {}) },
    source_refs: [...sources],
    as_of: input.as_of,
    provenance_fact_refs: [...bindings.keys()],
    ...body,
  };
}
