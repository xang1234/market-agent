// The evidence an answer is written from (#207): the turn's route and cutoff,
// each figure shown with a short packet id bound to its source, which
// companies have figures and which do not, what could not be shown, and the
// price window asked for. Never built from raw tool results.
//
// The model sees short ids ("F1", "C1"); the fact, claim and source ids stay
// here, so the prompt stays compact (#181) and an assertion citing one can be
// bound back to its record (#208).
//
// Claims are the route's selection (claimSelection, loaded with the turn's
// cutoff): repeats already counted once, each placed by its stored polarity,
// with any stored contradiction between them named.

import { dependencyClosure, type FinancialAnswerContent, type FinancialPlan } from "../../financial-core/src/index.ts";
import { presentedQuantity, statedFigures, statedQuantity, type Numeral, type Quantity } from "../../financial-core/src/figure-check.ts";
import { parseExactDecimal } from "../../financial-core/src/exact-decimal.ts";
import { formatValue } from "../../financial-core/src/value-text.ts";
import { returnLabel } from "../../market/src/perf-points.ts";
import { QUARTERS_SHOWN, type ResearchScope, type ScopeQuarter } from "./research-scope.ts";
import { isRecord } from "../../shared/src/http.ts";
import type { AnalystToolResult, SegmentRevenue } from "./analyst-tools.ts";
import { HISTORY_QUARTERS, RECURRING_QUARTERS, type NonGaapQuarter, type SbcBasis, type TableScale } from "../../evidence/src/non-gaap-history.ts";
import type { FilingItemRead, TenKFiling } from "../../evidence/src/local-runtime-evidence.ts";

type Block = Record<string, unknown>;

export type PacketFigure = {
  id: string;
  company?: string;
  segment?: string;
  metric: string;
  period?: string;
  period_end?: string;
  value: string;
  // An engine amount shown at its scale ("$12.9B") in full, so two that read alike still compare; never sent to the model.
  exact?: string;
  // The value exactly, for the figure check (#800); never sent to the model. Absent for a
  // gap, a ranking sentence, and a figure read from blocks (perfFigures).
  quantity?: Quantity;
  shown_in?: string;
  fact_id?: string;
  series_ref?: string;
  // The engine result it shows (enginePacket); never sent to the model.
  result_id?: string;
  // Why the engine computed no value: the figure is unavailable, never a number.
  gap?: string;
  // An engine ranking, whose value is its sentence ("Q4 FY2026 has the highest revenue of the 8 quarters ranked").
  ranking?: true;
  source_ids: ReadonlyArray<string>;
  // A figure computed from two others: their ids, [current, prior].
  derived_from?: readonly [string, string];
  // A lead's two companies, [left, right]: it is the difference of their figures.
  lead_of?: readonly [string, string];
};

/** A price return the chart shows: one line's last point, credited to its company. */
export type PerfFigure = {
  company: string;
  metric: "Price return";
  period?: string;
  value: string;
  shown_in?: string;
  block_id?: string;
  series_ref?: string;
};

/** Each price chart line's return over the window drawn, so the answer can cite it as a figure of the chart. */
export function perfFigures(blocks: ReadonlyArray<Block>): PerfFigure[] {
  return blocks.flatMap((block): PerfFigure[] => {
    if (block.kind !== "perf_comparison") return [];
    const series = (block.series ?? []) as ReadonlyArray<{ name?: string; points?: ReadonlyArray<{ y?: number }> }>;
    const seriesRefs = (block.data_ref as { params?: { series_refs?: unknown } } | undefined)?.params?.series_refs;
    const period = typeof block.default_range === "string" ? { period: block.default_range } : {};
    const shownIn = {
      ...(typeof block.title === "string" ? { shown_in: block.title } : {}),
      ...(typeof block.id === "string" ? { block_id: block.id } : {}),
    };
    return series.flatMap((line, index) => {
      const last = line.points?.at(-1)?.y;
      // Line i is drawn from series_refs[i].
      const seriesRef = Array.isArray(seriesRefs) && typeof seriesRefs[index] === "string" ? { series_ref: seriesRefs[index] as string } : {};
      return line.name && typeof last === "number" ? [{ company: line.name, metric: "Price return" as const, ...period, value: returnLabel(last), ...shownIn, ...seriesRef }] : [];
    });
  });
}

// The companies a figure is about: a lead's two, a derived figure's sides', else its own, else the only company's.
export function figureCompanies(figure: PacketFigure, packet: EvidencePacket): Array<string | undefined> {
  if (figure.lead_of) return [...figure.lead_of];
  const sides = figure.derived_from ? packet.figures.filter((side) => figure.derived_from!.includes(side.id)) : [];
  return sides.length > 0 ? sides.map((side) => side.company ?? packet.companies[0]) : [figure.company ?? packet.companies[0]];
}

// A claim as the evidence loader returns it (local-runtime-evidence.ts).
export type ClaimRecord = {
  claim_id: string;
  source_id: string;
  text_canonical: string;
  predicate: string;
  polarity: string;
  effective_time: string | null;
  published_at: string | null;
  subject_id?: string;
};

export type ClaimEvidence = {
  claims: ReadonlyArray<ClaimRecord>;
  truncated?: boolean;
  contradictions?: ReadonlyArray<readonly [string, string]>;
  // The claims read failed: they are unavailable, never "none on file".
  unavailable?: boolean;
};

export type PacketClaim = {
  id: string;
  text: string;
  predicate: string;
  // Placed only by the claim's stored polarity: positive supports the
  // company's case, negative challenges it, mixed is unclassified.
  stance: "supporting" | "challenging" | "neutral" | "unclassified";
  company?: string;
  effective_time?: string;
  published_at?: string;
  claim_id: string;
  source_id: string;
  // Every source a claim with no claim row rests on, when more than source_id:
  // an industry peer rests on its company's industry, its own, and its market cap.
  sources?: ReadonlyArray<ClaimSource>;
};

/** A source a claim rests on, and what it is to the claim. */
export type ClaimSource = { source_id: string; company?: string; what: "source" | "industry source" | "market cap source" };

export type AnalystPacketEntry =
  | (PacketClaim & { kind: "claim"; filing: string })
  | { kind: "consensus"; id: string; text: string; predicate: string; company: string; captured_on: string; capture_id: string; source_id: string }
  | { kind: "non_gaap"; id: string; text: string; predicate: "non_gaap.quarter" | "non_gaap.add_back"; company: string; key: string; source_id: string; sources?: ReadonlyArray<ClaimSource> }
  | { kind: "peer"; id: string; text: string; predicate: "peer_set.industry"; company: string; peer_issuer_id: string; sources: ReadonlyArray<ClaimSource> }
  // The chosen filing's item state, and the newer 10-K that left the item unread.
  | {
    kind: "filing_read"; id: string; text: string; predicate: "filing.item_read"; company: string; item: FilingItemRead["item"]; state: FilingItemRead["state"];
    document_id: string; source_id: string; newer_unread: { document_id: string; source_id: string; state: NonNullable<FilingItemRead["newer_unread"]>["state"] } | null;
  }
  // An issuer read as the subject with no 10-K on file at the cutoff.
  | { kind: "no_filing"; id: string; text: string; predicate: "filing.none"; company: string; issuer_id: string };

type UnnumberedEntry<E = AnalystPacketEntry> = E extends unknown ? Omit<E, "id"> : never;

/**
 * The analyst tools' results as packet entries, numbered C1 on in the order
 * read: the same results give the same ids. A row two results both return is
 * one entry, as the first gave it.
 */
export function analystPacketEntries(results: ReadonlyArray<AnalystToolResult>): AnalystPacketEntry[] {
  const entries = new Map<string, UnnumberedEntry>();
  for (const result of results) {
    for (const [key, entry] of resultEntries(result)) if (!entries.has(key)) entries.set(key, entry);
  }
  return [...entries.values()].map((entry, index) => ({ ...entry, id: `C${index + 1}` }) as AnalystPacketEntry);
}

function resultEntries(result: AnalystToolResult): Array<readonly [string, UnnumberedEntry]> {
  const reads = "reads" in result ? [...result.reads.flatMap(readEntry), ...result.no_filing.map(noFilingEntry)] : [];
  if (result.status !== "ok") return reads;
  switch (result.tool) {
    case "get_company_profile":
    case "get_claims":
      return [...result.claims.map((claim) => [`claim:${claim.claim_id}`, {
        kind: "claim",
        text: claim.text_canonical,
        predicate: claim.predicate,
        stance: STANCE[claim.polarity] ?? "unclassified",
        company: claim.filer_label,
        ...(claim.effective_time ? { effective_time: claim.effective_time } : {}),
        ...(claim.published_at ? { published_at: claim.published_at } : {}),
        filing: filingLabel({ title: claim.document_title, accession: claim.accession, published_at: claim.published_at, link: claim.link }),
        claim_id: claim.claim_id,
        source_id: claim.source_id,
      }] as const), ...reads];
    case "get_analyst_consensus":
      return result.values.map((value) => [`consensus:${value.capture_id}`, {
        kind: "consensus",
        text: `attributed consensus: ${value.provider} ${value.label}${value.fiscal_period ? ` (${value.fiscal_period})` : ""}, captured ${result.captured_on}: ${value.raw_value}${CONSENSUS_UNIT_TEXT[value.unit]}`,
        predicate: `consensus.${value.field_key}`,
        company: result.company,
        captured_on: result.captured_on,
        capture_id: value.capture_id,
        source_id: value.source_id,
      }] as const);
    case "get_non_gaap_history": {
      const quarters = result.quarters.map((quarter) => [`non_gaap:${quarter.document_id}`, {
        kind: "non_gaap",
        text: nonGaapQuarterText(quarter),
        predicate: "non_gaap.quarter",
        company: result.company,
        key: `non_gaap:${quarter.document_id}`,
        source_id: quarter.source_id,
      }] as const);
      const sourceOf = new Map(result.quarters.map((quarter) => [quarter.quarter_end, quarter.source_id]));
      const categories = result.categories.map((category) => [`non_gaap:${result.company}:${category.key}`, {
        kind: "non_gaap",
        text: `non-GAAP add-back "${category.label}": in ${category.quarters} of the ${category.of} latest quarters on file (${category.quarter_ends.join(", ")}); `
          + `recurring means in ${RECURRING_QUARTERS} or more of the last ${HISTORY_QUARTERS} quarters, which this is${category.recurring ? "" : " not"}`,
        predicate: "non_gaap.add_back",
        company: result.company,
        key: `non_gaap:${result.company}:${category.key}`,
        source_id: sourceOf.get(category.quarter_ends[0]!)!,
        sources: category.quarter_ends.map((end) => ({ source_id: sourceOf.get(end)!, company: result.company, what: "source" as const })),
      }] as const);
      return [...quarters, ...categories];
    }
    case "get_peer_set":
      return result.peers.map((peer) => [`peer:${result.company}:${peer.issuer_id}`, {
        kind: "peer",
        text: `${peer.label} shares ${result.company}'s industry (${result.industry})`,
        predicate: "peer_set.industry",
        company: result.company,
        peer_issuer_id: peer.issuer_id,
        sources: [
          { source_id: result.industry_source_id, company: result.company, what: "industry source" },
          { source_id: peer.industry_source_id, company: peer.label, what: "industry source" },
          ...(peer.market_cap_source_id === null ? [] : [{ source_id: peer.market_cap_source_id, company: peer.label, what: "market cap source" as const }]),
        ],
      }] as const);
    // Figures, which mergePackets numbers (segmentFigures).
    case "get_segments":
      return [];
  }
}

// Each stored segment revenue fact read, once, as a figure in the engine's words: its fiscal
// period as the engine names one, and its amount as the engine prints one ("$51.2B").
function segmentFigures(results: ReadonlyArray<AnalystToolResult>): Array<Omit<PacketFigure, "id">> {
  const rows = new Map<string, readonly [string, SegmentRevenue]>();
  for (const result of results) {
    if (result.tool !== "get_segments" || result.status !== "ok") continue;
    for (const row of result.segments) if (!rows.has(row.fact_id)) rows.set(row.fact_id, [result.company, row]);
  }
  return [...rows.values()].flatMap(([company, row]) => {
    // A value no decimal literal states (exponent notation) is no figure the engine would print.
    const exact = parseExactDecimal(String(row.value));
    if (exact === null) return [];
    const { text, full_text } = formatValue(exact, { kind: "currency", currency: row.currency });
    return [{
      company,
      segment: row.segment,
      metric: "Revenue",
      period: row.period_kind === "fiscal_y" ? `FY${row.fiscal_year}` : `${row.fiscal_period} FY${row.fiscal_year}`,
      period_end: row.period_end,
      value: text,
      exact: full_text,
      quantity: { kind: "amount", value: row.value },
      fact_id: row.fact_id,
      source_ids: [row.source_id],
    }];
  });
}

export function mergePackets(input: {
  engine: ReadonlyArray<EvidencePacket>;
  // The figures the analyst agent's price charts show (#678), numbered after the engine's,
  // then the segment revenue its reads returned (#783).
  prices?: ReadonlyArray<Omit<PacketFigure, "id">>;
  route?: EvidencePacket;
  analyst: ReadonlyArray<AnalystToolResult>;
  figuresAskedFor: ReadonlyArray<string>;
  notes: ReadonlyArray<string>;
  labels: ReadonlyMap<string, string>;
  cutoff: string;
}): EvidencePacket {
  let figureCount = 0;
  const read = [...(input.prices ?? []), ...segmentFigures(input.analyst)];
  const figures = input.engine.flatMap((packet) => {
    const ids = new Map(packet.figures.map((figure) => [figure.id, `F${++figureCount}`]));
    const renumbered = (id: string) => ids.get(id) ?? id;
    const company = packet.companies.length === 1 ? packet.companies[0] : undefined;
    return packet.figures.map(({ derived_from, ...figure }) => ({
      ...(company ? { company } : {}),
      ...figure,
      id: renumbered(figure.id),
      ...(derived_from ? { derived_from: [renumbered(derived_from[0]), renumbered(derived_from[1])] as const } : {}),
    }));
  }).concat(read.map((figure) => ({ ...figure, id: `F${++figureCount}` })));
  const entries = analystPacketEntries(input.analyst.map((result) => relabelled(result, input.labels)));
  const routeClaims = input.route?.claims ?? [];
  const claims: PacketClaim[] = [];
  const idOf = new Map<string, string>();
  for (const claim of [...routeClaims, ...entries.flatMap(packetClaim)]) {
    if (idOf.has(claim.claim_id)) continue;
    const id = `C${claims.length + 1}`;
    idOf.set(claim.claim_id, id);
    claims.push({ ...claim, id });
  }
  const routeIds = new Map(routeClaims.map((claim) => [claim.id, idOf.get(claim.claim_id)!]));
  const companies = [...new Set([
    ...input.figuresAskedFor,
    ...input.engine.flatMap((packet) => packet.companies),
    ...read.flatMap((figure) => (figure.company === undefined ? [] : [figure.company])),
    ...(input.route?.companies ?? []),
    ...claims.flatMap((claim) => (claim.company === undefined ? [] : [claim.company])),
  ])];
  const shown = new Set(input.engine.flatMap((packet) => packet.coverage.filter((entry) => entry.status === "shown").map((entry) => entry.company)));
  return {
    route: input.engine.length > 0 ? "financial_engine" : "analyst_agent",
    cutoff: input.cutoff,
    companies,
    figures,
    coverage: [...new Set(input.figuresAskedFor)].map((company) => ({ company, status: shown.has(company) ? "shown" : "not_shown" })),
    gaps: [...input.notes, ...entries.flatMap((entry) => (entry.kind === "filing_read" || entry.kind === "no_filing" ? [`${entry.text}.`] : []))],
    query_bounds: {},
    claims,
    disagreements: (input.route?.disagreements ?? []).map(({ claims: [a, b], basis }) => ({ claims: [routeIds.get(a) ?? a, routeIds.get(b) ?? b] as const, basis })),
    claims_status: input.analyst.some((result) => result.status === "unavailable") || input.route?.claims_status === "unavailable"
      ? "unavailable"
      : claims.length > 0 ? "available" : "none",
    claims_truncated: input.route?.claims_truncated === true || input.analyst.some((result) => "truncated" in result && result.truncated),
    ...(input.engine.some((packet) => packet.periods_shown) ? { periods_shown: true as const } : {}),
  };
}

function packetClaim(entry: AnalystPacketEntry): Omit<PacketClaim, "id">[] {
  switch (entry.kind) {
    case "claim": {
      const { kind: _kind, filing: _filing, id: _id, ...claim } = entry;
      return [claim];
    }
    case "consensus":
      return [{ text: entry.text, predicate: entry.predicate, stance: "neutral", company: entry.company, published_at: entry.captured_on, claim_id: `consensus:${entry.capture_id}`, source_id: entry.source_id }];
    case "peer":
      return [{ text: `Industry peer: ${entry.text}`, predicate: entry.predicate, stance: "neutral", company: entry.company, claim_id: `peer:${entry.company}:${entry.peer_issuer_id}`, source_id: entry.sources[0]!.source_id, sources: entry.sources }];
    // Undated, so a ref opens the release: the text says when it was filed.
    case "non_gaap":
      return [{ text: entry.text, predicate: entry.predicate, stance: "neutral", company: entry.company, claim_id: entry.key, source_id: entry.source_id, ...(entry.sources ? { sources: entry.sources } : {}) }];
    case "filing_read":
    case "no_filing":
      return [];
  }
}

const SBC_BASIS_TEXT: Readonly<Record<SbcBasis, string>> = {
  net_income: "net income line",
  operating_income: "operating income line",
  gross_profit_and_operating_expenses: "gross profit and operating expenses lines",
};

const amount = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 4 });

// An amount with its table's scale on it ("37,822 million"), so the figure check reads each
// one scaled, as it reads an answer's "$37.8B" (#817).
const scaled = (value: number, scale: TableScale | null) => `${amount(value)}${scale ? ` ${scale.slice(0, -1)}` : ""}`;

// Each figure as the release states it, in its own table's scale, or a difference or ratio of its figures.
function nonGaapQuarterText(quarter: NonGaapQuarter): string {
  const head = `non-GAAP reconciliation for the quarter ended ${quarter.quarter_end} (${quarter.form ?? "8-K"} accession ${quarter.accession ?? "unknown"}, filed ${quarter.filed_on})`;
  // The reader's rules found none, which says nothing of what the release discloses.
  if (!quarter.reconciled) return `${head}: no GAAP to non-GAAP reconciliation could be read from the release`;
  const { eps, operating_income: income, operating_margin: margin, sbc } = quarter;
  const parts = [
    eps && `diluted EPS GAAP ${eps.gaap.toFixed(2)}, non-GAAP ${eps.non_gaap.toFixed(2)}, a spread of ${eps.spread.toFixed(2)}`,
    income && `operating income GAAP ${scaled(income.gaap, income.scale)}, non-GAAP ${scaled(income.non_gaap, income.scale)}`,
    // A margin is shown only when revenue is in operating income's scale.
    margin && `operating margin on revenue of ${scaled(margin.revenue, income!.scale)}, GAAP ${margin.gaap_pct.toFixed(1)}%, non-GAAP ${margin.non_gaap_pct.toFixed(1)}%, a spread of ${margin.spread.value.toFixed(1)} percentage points`,
    // Net income is compared only in stock-based compensation's scale (non-gaap-history.ts sbcOf).
    sbc && `stock-based compensation added back ${scaled(sbc.value, sbc.scale)} (${SBC_BASIS_TEXT[sbc.basis]})${sbc.share_pct === null ? "" : `, ${sbc.share_pct.toFixed(1)}% of non-GAAP net income of ${scaled(sbc.non_gaap_net_income!, sbc.scale)}`}`,
  ].filter(Boolean);
  return `${head}: ${parts.join("; ") || "the release reconciles none of diluted EPS, operating income and stock-based compensation"}`;
}

function relabelled(result: AnalystToolResult, labels: ReadonlyMap<string, string>): AnalystToolResult {
  if (!("reads" in result)) return result;
  const label = (issuer: string, fallback: string) => labels.get(issuer.toLowerCase()) ?? fallback;
  return {
    ...result,
    reads: result.reads.map((read) => ({ ...read, filer_label: label(read.filer_issuer_id, read.filer_label) })),
    no_filing: result.no_filing.map((issuer) => ({ ...issuer, label: label(issuer.issuer_id, issuer.label) })),
    ...(result.status === "ok" ? { claims: result.claims.map((claim) => ({ ...claim, filer_label: label(claim.filer_issuer_id, claim.filer_label) })) } : {}),
  } as AnalystToolResult;
}

function filingLabel(filing: Pick<TenKFiling, "title" | "accession" | "published_at" | "link">): string {
  return [filing.title ?? "filing", filing.accession && `accession ${filing.accession}`, filing.published_at && `filed ${filing.published_at.slice(0, 10)}`, filing.link]
    .filter(Boolean).join(", ");
}

const TEN_K_ITEM_NAMES: Readonly<Record<FilingItemRead["item"], string>> = { "1": "Item 1 (business)", "1A": "Item 1A (risk factors)" };

const UNREAD_TEXT: Readonly<Record<Exclude<FilingItemRead["state"], "read" | "cut">, string>> = {
  unread: "was not read",
  not_found: "was not found in the filing",
  not_sectioned: "has not been read yet",
  not_yet_extracted: "was not read by the cutoff",
};

// An item not read in full, or read from an older 10-K than the newest, as an
// entry, so an answer cannot take missing claims for a filing that states none.
function readEntry(read: FilingItemRead): Array<readonly [string, UnnumberedEntry]> {
  if (read.state === "read" && read.newer_unread === null) return [];
  const newer = read.newer_unread;
  return [[`read:${read.filer_issuer_id}:${read.item}:${read.filing.document_id}`, {
    kind: "filing_read",
    text: readText(read),
    predicate: "filing.item_read",
    company: read.filer_label,
    item: read.item,
    state: read.state,
    document_id: read.filing.document_id,
    source_id: read.filing.source_id,
    newer_unread: newer && { document_id: newer.document_id, source_id: newer.source_id, state: newer.state },
  }] as const];
}

function readText(read: FilingItemRead): string {
  const item = TEN_K_ITEM_NAMES[read.item];
  const chosen = read.state === "read" ? ""
    : read.state === "cut" ? `${item} was read in part, ${read.cut!.prompts} of ${read.cut!.of} prompts, so claims from the rest of it are missing`
    : `${item} ${UNREAD_TEXT[read.state]}, so no claims from it are on file`;
  if (read.newer_unread === null) return `${read.filer_label}'s ${filingLabel(read.filing)}: ${chosen}`;
  const from = `${read.filer_label}'s ${item} claims come from its ${filingLabel(read.filing)}${chosen && `, where ${chosen}`}`;
  return `${from}. In its newer ${filingLabel(read.newer_unread)}, ${item} ${UNREAD_TEXT[read.newer_unread.state]}`;
}

function noFilingEntry(issuer: { issuer_id: string; label: string }): readonly [string, UnnumberedEntry] {
  return [`no_filing:${issuer.issuer_id}`, {
    kind: "no_filing",
    text: `${issuer.label} has no 10-K on file, so no business or risk factor claims from one`,
    predicate: "filing.none",
    company: issuer.label,
    issuer_id: issuer.issuer_id,
  }] as const;
}

export type EvidencePacket = {
  route: string;
  cutoff: string;
  companies: ReadonlyArray<string>;
  figures: ReadonlyArray<PacketFigure>;
  // Each company the turn covers: shown when the answer has a figure for it.
  coverage: ReadonlyArray<{ company: string; status: "shown" | "not_shown" }>;
  // What could not be shown, as the gap notes say it.
  gaps: ReadonlyArray<string>;
  query_bounds: Readonly<Record<string, string>>;
  claims: ReadonlyArray<PacketClaim>;
  // Claims that may disagree, by packet id, and why.
  disagreements: ReadonlyArray<{ claims: readonly [string, string]; basis: string }>;
  claims_status: "available" | "none" | "unavailable";
  claims_truncated: boolean;
  // Metrics the question asked for that no reader serves (#206): named gaps
  // no other figure may stand in for (#208).
  unavailable_metrics?: ReadonlyArray<string>;
  // The answer the figures come from presents them in a table, whose header
  // and footnote name every company's period, so commentary beside it need
  // not say them again.
  periods_shown?: true;
  // Standout findings (standout-findings.ts): each a sentence filled from the
  // engine figures it names, and how unusual it is in the company's own history.
  findings?: ReadonlyArray<PacketFinding>;
};

export type PacketFinding = Readonly<{ company: string; detector: string; statement: string; figures: ReadonlyArray<string> }>;

// The claims a route reads first (#207): its predicate families, from the
// start of the period it covers. Others still fill any room left, newest first.
// Management's own explanations (management.explanation.*, verbatim from
// earnings releases) come first on every route: they are the only causes an
// answer may state. Not management's other claims (management.tone, from IR
// pages), which are no explanation.
const ROUTE_PREDICATES: Partial<Record<ResearchScope["reads"], ReadonlyArray<string>>> = {
  latest_quarter: ["management.explanation.", "guidance.", "kpi."],
  trend: ["management.explanation.", "guidance.", "kpi."],
  derived_margin: ["management.explanation.", "guidance.", "kpi."],
  comparison: ["management.explanation.", "guidance.", "kpi."],
  segments: ["management.explanation.", "segment.", "guidance."],
  statements: ["management.explanation.", "guidance.", "kpi."],
};
const PRICE_PREDICATES = ["material_event.", "guidance."];

export function claimSelection(
  scope: ResearchScope | undefined,
  cutoff: string,
): ClaimSelection {
  if (!scope) return { predicate_prefixes: [], effective_from: null, effective_until: null, fiscal_year: null, fiscal_period: null };
  const route = ROUTE_PREDICATES[scope.reads] ?? [];
  // Management's explanation of what the question asks about comes before its
  // other explanations: one release can hold more of them than the claim limit.
  const metrics = explainedMetrics(scope);
  const family = (prefix: string) => (entry: string | ReadonlyArray<string>) =>
    typeof entry === "string" ? `${prefix}${entry}` : entry.map((metric) => `${prefix}${metric}`);
  // Whatever the figures' route: management's explanation is how a metric no
  // reader serves is answered.
  // A route without predicates of its own (a metric no reader serves) reads
  // every explanation next: one a release files as "other" (EBITDA) too.
  let explained: Array<string | ReadonlyArray<string>> = [
    ...metrics.map(family("management.explanation.")),
    ...(route.length === 0 && scope.metrics.length > 0 ? ["management.explanation."] : []),
  ];
  // A question asking for guidance reads it first, before any other
  // explanation: for the metrics it names, then any; whatever the figures'
  // route (a metric no reader serves included). A turn asking why as well
  // ("why did revenue fall, and what guidance?") reads management's
  // explanation of those metrics at the same priority, so it gets both.
  let asked: Array<string | ReadonlyArray<string>> = scope.guidance ? [...metrics.map(family("guidance.")), "guidance."] : [];
  if (scope.guidance && scope.explains && metrics.length > 0) {
    const [guidance, ...guidanceRest] = asked;
    const [explanation, ...explanationRest] = explained;
    asked = [[guidance!, explanation!].flat(), ...guidanceRest];
    explained = explanationRest;
  }
  // A price window adds the events that move a price, whatever else is read.
  const prefixes = [...new Set([...asked, ...explained, ...route, ...(scope.price_window ? PRICE_PREDICATES : [])])];
  return {
    predicate_prefixes: prefixes,
    effective_from: periodStart(scope, cutoff, route.length > 0),
    // A fiscal year's window ends a quarter after it (its last release); a
    // later release's explanation is of another period. The loader dates it by
    // the issuer's own fiscal year where its facts do; these calendar bounds
    // are the fallback.
    effective_until: scope.fiscal_year !== null ? `${scope.fiscal_year + 1}-04-01T00:00:00.000Z` : null,
    fiscal_year: scope.fiscal_year,
    // A named quarter of that year is read in the issuer's quarter after it,
    // so a later quarter's release does not rank with its own (#558).
    fiscal_period: scope.fiscal_year !== null && scope.fiscal_quarter?.fiscal_year === scope.fiscal_year ? scope.fiscal_quarter.fiscal_period : null,
  };
}

type ClaimSelection = {
  // In priority order; a group's prefixes share one.
  predicate_prefixes: ReadonlyArray<string | ReadonlyArray<string>>;
  effective_from: string | null;
  effective_until: string | null;
  fiscal_year: number | null;
  fiscal_period: ScopeQuarter["fiscal_period"] | null;
};

// The metrics, in earnings-release terms (sec-earnings-release-extraction.ts),
// whose explanations answer the question: margins first when it asks about
// them, then each metric it names (a qualified one, "free cash flow margin",
// by the metric it qualifies).
// A group shares one priority.
const EXPLAINED_BY: Readonly<Record<string, ReadonlyArray<string | ReadonlyArray<string>>>> = {
  // Its own explanations, then either component's alike.
  free_cash_flow: ["free_cash_flow", ["operating_cash_flow", "capex"]],
  operating_cash_flow: ["operating_cash_flow"],
  capex: ["capex"],
  eps_diluted: ["eps"],
  eps_basic: ["eps"],
  // An adjusted income figure names neither by itself.
  non_gaap_income: [["operating_income", "net_income"]],
  // Operating income, net income and expenses are read as the income statement
  // too, so no one of its explanations comes before the others.
  income_statement: [["revenue", "gross_margin", "operating_expenses", "operating_income", "net_income"]],
};

// A release explains an operating or net margin by the income it divides.
const MARGIN_INCOME: Readonly<Record<string, string>> = { operating_margin: "operating_income", net_margin: "net_income" };

function explainedMetrics(scope: ResearchScope): Array<string | ReadonlyArray<string>> {
  const margins = scope.margins || scope.reads === "derived_margin";
  // What the question asks about shares the top priority, so none crowds out
  // another: the income-statement items it names and each metric's own
  // explanations. Then what stands in for them: the margins, a metric's
  // components, and the rest of the income statement.
  const named = (scope.income_items ?? []).map((item) => MARGIN_INCOME[item] ?? item);
  const top: string[] = [...named];
  const after: Array<string | ReadonlyArray<string>> = margins ? [["gross_margin", "operating_income", "net_income"]] : [];
  for (const requested of scope.metrics) {
    // In a margin question, the income statement it names is the margin.
    if (margins && requested.metric_key === "income_statement") continue;
    const base = Object.keys(EXPLAINED_BY).find((key) => requested.metric_key === key || requested.metric_key.startsWith(`${key}_`));
    if (!base) continue;
    const [own, ...components] = EXPLAINED_BY[base]!;
    // The whole income statement stands in for the items the question names.
    if (base === "income_statement" && named.length > 0) after.push(own!, ...components);
    else {
      top.push(...(typeof own === "string" ? [own] : own!));
      after.push(...components);
    }
  }
  // Revenue's explanations include its segments' and products' ("Gaming
  // revenue"), which a release files as "other".
  if (top.includes("revenue")) top.push("other");
  const asked = [...new Set(top)];
  const metrics = [...(asked.length > 1 ? [asked] : asked), ...after];
  // Each once, at its first and highest priority.
  const seen = new Set<string>();
  return metrics.filter((entry) => {
    const members = typeof entry === "string" ? [entry] : entry;
    if (members.every((metric) => seen.has(metric))) return false;
    members.forEach((metric) => seen.add(metric));
    return true;
  });
}

const ROUTE_MONTHS = 3 * QUARTERS_SHOWN;

// ponytail: calendar approximations of the route's periods; a fiscal year is
// widened by a year so one ending mid-year still covers its claims. One window
// for every predicate: the route's period, which covers a year-to-date window.
function periodStart(scope: ResearchScope, cutoff: string, routed: boolean): string | null {
  // A named quarter's claims from the year before it, as a fiscal year's (#290).
  const year = scope.fiscal_quarter?.fiscal_year ?? scope.fiscal_year;
  if (year !== null) return `${year - 1}-01-01T00:00:00.000Z`;
  if (scope.price_window && !routed) return `${cutoff.slice(0, 4)}-01-01T00:00:00.000Z`;
  const start = new Date(cutoff);
  if (Number.isNaN(start.getTime())) return null;
  start.setUTCMonth(start.getUTCMonth() - ROUTE_MONTHS);
  return start.toISOString();
}

export function buildEvidencePacket(input: {
  scope?: ResearchScope;
  factBlocks: ReadonlyArray<Block>;
  cutoff: string;
  claims?: ClaimEvidence;
  // By issuer, the name a claim gives its company when neither the scope nor a block names it.
  labels?: ReadonlyMap<string, string>;
}): EvidencePacket {
  const blockSources = new Map(input.factBlocks.flatMap((block) =>
    typeof block.id === "string" ? [[block.id, sourceIds(block)] as const] : []
  ));
  const figures: PacketFigure[] = perfFigures(input.factBlocks).map(({ block_id, ...figure }, index) => ({
    id: `F${index + 1}`,
    ...figure,
    source_ids: (block_id && blockSources.get(block_id)) || [],
  }));
  // Every company the scope covers, whether or not a block shows it. An
  // auto-selected peer carries no label in the scope: the comparison names it,
  // and without one it is still covered, by issuer.
  const blockLabels = new Map(input.factBlocks.flatMap((block) => {
    const subjects = Array.isArray(block.subjects) ? block.subjects : [];
    const labels = Array.isArray(block.subject_labels) ? block.subject_labels : [];
    return subjects.flatMap((subject, index) =>
      isRecord(subject) && isString(subject.id) && isString(labels[index]) ? [[subject.id, labels[index]] as const] : []
    );
  }));
  const scopeLabels = new Map((input.scope?.companies ?? []).map((company) => [
    company.issuer_id,
    company.label ?? blockLabels.get(company.issuer_id) ?? `issuer:${company.issuer_id.slice(0, 8)}`,
  ]));
  const companies = unique([
    ...scopeLabels.values(),
    ...input.factBlocks.flatMap((block) => Array.isArray(block.subject_labels) ? block.subject_labels.filter(isString) : []),
  ]);
  const shown = (company: string) => figures.some((figure) => figure.company === company);
  return {
    route: input.scope?.route ?? "unknown",
    cutoff: input.cutoff,
    companies,
    figures,
    coverage: companies.map((company) => ({ company, status: shown(company) ? "shown" : "not_shown" })),
    gaps: input.factBlocks.flatMap((block) =>
      block.kind === "rich_text" && Array.isArray(block.segments)
        ? block.segments.flatMap((segment) => (isRecord(segment) && isString(segment.text) ? [segment.text] : []))
        : []
    ),
    query_bounds: {
      ...(input.scope ? priceWindowBound(input.scope) : {}),
      ...(input.claims ? { claims: claimBounds(input.scope, input.cutoff) } : {}),
    },
    // A claim names its company as coverage does; one matched outside the
    // scope by the block's label.
    ...packetClaims(input.claims, (issuer) => scopeLabels.get(issuer) ?? blockLabels.get(issuer) ?? input.labels?.get(issuer)),
    ...(input.scope?.metrics.some((metric) => !metric.available)
      ? { unavailable_metrics: input.scope.metrics.filter((metric) => !metric.available).map((metric) => metric.label) }
      : {}),
  };
}

/**
 * A published engine answer as the evidence its commentary is written from:
 * each value, ranking or gap result in the answer's order, a gap with its
 * reason, and a lead with the two companies its plan reads it from. Without
 * the plan nothing says what a ranking or a lead is derived from, so neither
 * is in the packet. Only an answer about several companies names each
 * figure's, by the ticker the turn gave its slot, else the engine's label for it.
 */
export function enginePacket(content: FinancialAnswerContent, tickers: ReadonlyMap<string, string>, plan: FinancialPlan | null): EvidencePacket {
  const subjects = Object.values(content.labels).flatMap((label) => label.kind === "subject" ? [label] : []);
  const companyOf = new Map(subjects.map((label) => [`subject:${label.slot_id}`, tickers.get(label.slot_id) ?? label.text]));
  const companies = [...companyOf.values()];
  const leads = leadCompanies(plan, content.unit_id, companyOf);
  // A window's ranking is its company's; a peer ranking, or a value no one company's that is no lead, stays out.
  const shown = content.results.filter(({ output_id, presented, subject_label_id }) => presented.kind === "ranking"
    ? subject_label_id !== null && plan !== null
    : presented.kind !== "predicate" && (subject_label_id !== null || leads.has(output_id)));
  const figures = shown.map(({ result_id, output_id, subject_label_id, measure_label_id, period_label_id, presented }, index) => {
    const company = companies.length > 1 && subject_label_id !== null ? companyOf.get(subject_label_id) : undefined;
    const lead = leads.get(output_id);
    return {
      id: `F${index + 1}`,
      ...(company === undefined ? {} : { company }),
      metric: content.labels[measure_label_id]!.text,
      period: content.labels[period_label_id]!.text,
      value: presented.text,
      ...(presented.kind === "value" && presented.unit.kind === "currency" ? { exact: presented.full_text } : {}),
      ...(presented.kind === "value" ? { quantity: presentedQuantity(presented) } : {}),
      ...(presented.kind === "gap" ? { gap: presented.text } : {}),
      ...(presented.kind === "ranking" ? { ranking: true as const } : {}),
      ...(lead === undefined ? {} : { lead_of: lead }),
      result_id,
      source_ids: [],
    };
  });
  return {
    route: "financial_engine",
    cutoff: content.knowledge_cutoff,
    companies,
    figures,
    coverage: companies.map((company) => ({ company, status: "shown" })),
    gaps: [],
    query_bounds: {},
    claims: [],
    disagreements: [],
    claims_status: "none",
    claims_truncated: false,
    ...(content.presentations.some((presentation) => presentation.kind === "table") ? { periods_shown: true as const } : {}),
  };
}

// Each lead's companies, by its output: the one company each side's inputs are reported for.
function leadCompanies(plan: FinancialPlan | null, unitId: string, companyOf: ReadonlyMap<string, string>): ReadonlyMap<string, readonly [string, string]> {
  if (plan === null) return new Map();
  const nodes = new Map(plan.operations.map((node) => [node.node_id, node]));
  const companyOfSide = (nodeId: string) => {
    const [slot, ...others] = new Set([...dependencyClosure(plan, [nodeId])].flatMap((id) => {
      const node = nodes.get(id);
      return node?.operation === "reported_metric" ? [node.subject_slot] : [];
    }));
    return slot === undefined || others.length > 0 ? undefined : companyOf.get(`subject:${slot}`);
  };
  return new Map(plan.outputs.filter((output) => output.unit_id === unitId).flatMap((output) => {
    const node = nodes.get(output.node_id);
    if (node?.operation !== "spread") return [];
    const [left, right] = [companyOfSide(node.left), companyOfSide(node.right)];
    return left === undefined || right === undefined ? [] : [[output.output_id, [left, right] as const]];
  }));
}

function packetClaims(
  evidence: ClaimEvidence | undefined,
  companyOf: (issuer: string) => string | undefined,
): Pick<EvidencePacket, "claims" | "disagreements" | "claims_status" | "claims_truncated"> {
  const records = evidence?.claims ?? [];
  const label = (issuer: string | undefined) => (issuer === undefined ? undefined : companyOf(issuer));
  const claims: PacketClaim[] = records.map((record, index) => {
    const company = label(record.subject_id);
    return {
      id: `C${index + 1}`,
      text: record.text_canonical,
      predicate: record.predicate,
      stance: STANCE[record.polarity] ?? "unclassified",
      ...(company ? { company } : {}),
      ...(record.effective_time ? { effective_time: record.effective_time } : {}),
      ...(record.published_at ? { published_at: record.published_at } : {}),
      claim_id: record.claim_id,
      source_id: record.source_id,
    };
  });
  const packetId = new Map(claims.map((claim) => [claim.claim_id, claim.id]));
  // Only a stored relation: a claim records no metric or value, so opposite
  // directions ("raised revenue guidance", "lowered EPS guidance") can both be
  // true. Each pair in packet order (C1 before C2), however it is listed.
  const byIndex = (x: string, y: string) => Number(x.slice(1)) - Number(y.slice(1));
  const disagreements = [...new Map((evidence?.contradictions ?? []).flatMap(([a, b]) => {
    const ids = [packetId.get(a), packetId.get(b)];
    if (!ids[0] || !ids[1] || ids[0] === ids[1]) return [];
    const pair = (ids as string[]).sort(byIndex) as [string, string];
    return [[pair.join(), { claims: pair as readonly [string, string], basis: "a stored relation marks them as contradicting" }] as const];
  })).values()];
  return {
    claims,
    disagreements,
    claims_status: evidence?.unavailable ? "unavailable" : claims.length > 0 ? "available" : "none",
    claims_truncated: evidence?.truncated === true,
  };
}

const CONSENSUS_UNIT_TEXT: Readonly<Record<string, string>> = {
  usd: " USD",
  usd_per_share: " USD per share",
  percent: "",
  recommendation_1_to_5: "",
};

const STANCE: Readonly<Record<string, PacketClaim["stance"]>> = {
  positive: "supporting",
  negative: "challenging",
  neutral: "neutral",
};

function claimBounds(scope: ResearchScope | undefined, cutoff: string): string {
  const { predicate_prefixes: prefixes, effective_from: from, effective_until: until } = claimSelection(scope, cutoff);
  // Named by family ("management", not each metric's explanation).
  const families = [...new Set(prefixes.flat().map((prefix) => prefix.split(".")[0]!))];
  const route = prefixes.length > 0
    ? `${new Intl.ListFormat("en").format(families)} claims${from ? ` from ${from.slice(0, 10)}` : ""}${until ? ` until ${until.slice(0, 10)}` : ""} first, then the most recent others`
    : "the most recent claims";
  return `${route}, published by the ${cutoff.slice(0, 10)} cutoff; a claim repeated by several sources or copies counts once`;
}

export type FigureId = string & { readonly brand: "FigureId" };
export type ClaimId = string & { readonly brand: "ClaimId" };
// A pointer at one value of the packet (#800): a figure ("F3"), or the k-th figure a
// claim's text states ("C2.1"), counted from 1.
export type PacketRef = Readonly<{ figure: FigureId }> | Readonly<{ claim: ClaimId; numeral: number }>;

/** "F3" or "C2.1" as a pointer at a value this packet holds; null for anything else. */
export function parsePacketRef(text: string, packet: EvidencePacket): PacketRef | null {
  const match = /^(?:(?<figure>F\d+)|(?<claim>C\d+)\.(?<numeral>[1-9]\d*))$/u.exec(text.trim());
  const { figure, claim, numeral } = match?.groups ?? {};
  if (figure !== undefined) return packet.figures.some((entry) => entry.id === figure) ? { figure: figure as FigureId } : null;
  const claimed = packet.claims.find((entry) => entry.id === claim);
  return claimed && Number(numeral) <= statedFigures(claimed.text).length ? { claim: claim as ClaimId, numeral: Number(numeral) } : null;
}

/** The value a pointer names exactly, or undefined when the packet holds none there. */
export function packetValue(packet: EvidencePacket, ref: PacketRef): Quantity | undefined {
  if ("figure" in ref) return packet.figures.find((figure) => figure.id === ref.figure)?.quantity;
  const numeral = claimNumeral(packet, ref);
  return numeral && statedQuantity(numeral);
}

export function claimNumeral(packet: EvidencePacket, ref: Extract<PacketRef, { claim: ClaimId }>): Numeral | undefined {
  const claim = packet.claims.find((entry) => entry.id === ref.claim);
  return claim && statedFigures(claim.text)[ref.numeral - 1];
}

// The packet as the model sees it: short ids only, no fact, series or source ids.
export function packetForModel(packet: EvidencePacket): Record<string, unknown> {
  return {
    route: packet.route,
    cutoff: packet.cutoff,
    figures: packet.figures.map((figure) => {
      const { fact_id: _factId, result_id: _resultId, series_ref: _seriesRef, source_ids: _sourceIds, exact: _exact, quantity: _quantity, ...shown } = figure;
      if (shown.gap === undefined) return shown;
      const { value: _value, ...unavailable } = shown;
      return unavailable;
    }),
    ...(packet.coverage.length > 0 ? { coverage: packet.coverage } : {}),
    ...(packet.gaps.length > 0 ? { gaps: packet.gaps } : {}),
    ...(Object.keys(packet.query_bounds).length > 0 ? { query_bounds: packet.query_bounds } : {}),
    ...(packet.claims.length > 0
      ? { claims: packet.claims.map(({ claim_id: _claimId, source_id: _sourceId, sources: _sources, ...claim }) => claim) }
      : {}),
    ...(packet.disagreements.length > 0 ? { disagreements: packet.disagreements } : {}),
    ...(packet.claims_status === "unavailable" ? { claims_status: "unavailable" } : {}),
    ...(packet.claims_truncated ? { claims_truncated: true } : {}),
    ...(packet.findings?.length ? { findings: packet.findings } : {}),
  };
}

function priceWindowBound(scope: ResearchScope): Record<string, string> {
  return scope.price_window ? { price_window: `year to date, to the ${scope.price_window.cutoff.slice(0, 10)} cutoff` } : {};
}

function sourceIds(block: Block): string[] {
  const refs = Array.isArray(block.source_refs) ? block.source_refs : [];
  return unique(refs.flatMap((ref) => isString(ref) ? [ref] : isRecord(ref) && isString(ref.id) ? [ref.id] : []));
}

function unique(values: ReadonlyArray<string>): string[] {
  return [...new Set(values)];
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}
