import assert from "node:assert/strict";
import test from "node:test";

import { stableUuid } from "../src/chat-ids.ts";
import { buildDossierVisualBlocks } from "../src/dossier-visuals.ts";
import { buildTurnDossier, type CompanyRead, type FactEntry, type FactRow, type TurnDossier } from "../src/dossier.ts";
import { AS_OF, companyRead, ok, PRICE_SOURCE, SOURCE, year, ytdChart } from "./dossier-fixtures.ts";

const SNAPSHOT = stableUuid("visuals-test:snapshot");
type Item = Record<string, unknown>;

// One company's filed years, its facts its own.
function filer(name: string, end: string, values: Record<string, string>, extra: Partial<CompanyRead> = {}): CompanyRead {
  const own = (rows: FactRow[]) => rows.map((row) => ({ ...row, fact_id: stableUuid(`${name}:${row.fact_id}`) }));
  const prior = `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`;
  return companyRead(own([...year(end, 2026, values), ...year(prior, 2025, { revenue: "130000000000" })]), { issuer_id: stableUuid(`visuals-test:${name}`), company: name, ...extra });
}
const ACME = { revenue: "200000000000", operating_income: "120000000000", net_income: "100000000000", eps_diluted: "4.00" };
const PEER = { revenue: "100000000000", operating_income: "-5000000000", net_income: "20000000000", eps_diluted: "1.00" };

const visuals = (dossier: TurnDossier, segments: ReadonlyArray<Item> = [], charted: ReadonlySet<string> = new Set()) =>
  buildDossierVisualBlocks({ dossier, snapshot_id: SNAPSHOT, as_of: AS_OF, prose: { kind: "rich_text", segments }, charted });
const factOf = (dossier: TurnDossier, label: string, company = dossier.companies[0]!.company, period = "FY2026") =>
  [...dossier.entries.values()].find((entry): entry is FactEntry => entry.kind === "fact" && entry.label === label && entry.company === company && entry.period === period)!;

test("one company gets a KPI strip of filed figures, each opening its fact, with derived growth and margins only as subtitles", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [filer("ACME", "2026-01-25", ACME)] });
  const [strip, ...rest] = visuals(dossier);
  assert.equal(rest.length, 0);
  assert.equal(strip!.kind, "metric_row");
  assert.equal(strip!.title, "ACME key figures");
  const facts = ["Revenue", "Operating income", "Net income", "Diluted EPS"].map((label) => factOf(dossier, label));
  assert.deepEqual(strip!.items, [
    { label: "Revenue", value_ref: facts[0]!.fact_id, format: "$200.00B", tag: "FY2026", subtitle: "+53.85% YoY", tone: "positive" },
    { label: "Operating income", value_ref: facts[1]!.fact_id, format: "$120.00B", tag: "FY2026", subtitle: "60.00% margin", tone: "neutral" },
    { label: "Net income", value_ref: facts[2]!.fact_id, format: "$100.00B", tag: "FY2026", subtitle: "50.00% margin", tone: "neutral" },
    { label: "Diluted EPS", value_ref: facts[3]!.fact_id, format: "$4.00", tag: "FY2026", tone: "neutral" },
  ]);
  // Every shown fact is bound, and so are the operands its subtitles rest on (the prior year's revenue).
  const bound = ((strip!.data_ref as { params: { fact_bindings: Array<{ fact_id: string }> } }).params.fact_bindings).map((binding) => binding.fact_id);
  for (const fact of [...facts, factOf(dossier, "Revenue", "ACME", "FY2025")]) assert.ok(bound.includes(fact.fact_id), fact.label);
  assert.deepEqual(strip!.provenance_fact_refs, bound);
  assert.deepEqual(strip!.source_refs, [SOURCE]);
});

test("a KPI shows a fact as the prose's chip shows it, and leaves out a fact the prose shows two ways", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [filer("ACME", "2026-01-25", ACME)] });
  const chip = (format: string) => ({ type: "ref", ref_kind: "fact", ref_id: factOf(dossier, "Revenue").fact_id, format });
  const [once] = visuals(dossier, [chip("$200B")]);
  assert.equal((once!.items as Item[])[0]!.format, "$200B");
  const [twice] = visuals(dossier, [chip("$200B"), chip("$200.0B")]);
  assert.deepEqual((twice!.items as Item[]).map((item) => item.label), ["Operating income", "Net income", "Diluted EPS"]);
});

test("two companies get comparison bars, primary then secondary, with each group's leader and its spread", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [filer("ACME", "2026-01-25", ACME), filer("PEER", "2026-01-31", PEER)] });
  const [bars, ...rest] = visuals(dossier);
  assert.equal(rest.length, 0);
  assert.equal(bars!.kind, "comparison_bars");
  assert.equal(bars!.title, "ACME vs PEER");
  assert.deepEqual(bars!.legend, [{ label: "ACME", tone: "primary" }, { label: "PEER", tone: "secondary" }]);
  const groups = bars!.groups as Array<{ label: string; scope?: string; badge?: Item; bars: Item[] }>;
  assert.deepEqual(groups.map((group) => [group.label, group.scope, group.badge?.text]), [
    ["Revenue", "FY2026", "ACME 2.00x PEER"],
    ["Operating income", "FY2026", "ACME highest"],
    ["Net income", "FY2026", "ACME 5.00x PEER"],
  ]);
  assert.deepEqual(groups[0]!.bars[1], { label: "PEER", value: 100000000000, format: "$100.00B", value_ref: factOf(dossier, "Revenue", "PEER").fact_id, tone: "secondary" });
  assert.deepEqual(groups[1]!.bars.map((bar) => bar.format), ["$120.00B", "-$5.00B"]);
  assert.equal(groups[0]!.badge!.tone, "positive", "green when the first company leads");
});

test("fiscal years that end months apart are labelled with their ends and get no leader badge", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [filer("ACME", "2026-01-25", ACME), filer("PEER", "2025-09-30", PEER)] });
  const [bars] = visuals(dossier);
  const [revenue] = bars!.groups as Array<{ scope?: string; badge?: Item }>;
  assert.equal(revenue!.scope, "fiscal years end 2026-01-25 (ACME), 2025-09-30 (PEER)");
  assert.equal(revenue!.badge, undefined);
});

test("a price return shows as a series bar only when its chart ships, in percentage points between the leaders", () => {
  const [acmeRef, peerRef] = [stableUuid("visuals-test:acme-series"), stableUuid("visuals-test:peer-series")];
  const spec = (series_ref: string) => ({ series_ref, baseline_date: "2025-12-31", end_date: "2026-08-31", adjustment_basis: "split_adjusted" });
  const chart = ytdChart([spec(acmeRef), spec(peerRef)]);
  const perf = (seriesRef: string, percent: string, charts: ReadonlyArray<Record<string, unknown>>) => ok({
    chart_blocks: charts,
    figures: [{ metric: "Price return", period: "the year to date", value: `${percent}%`, quantity: { kind: "fraction", value: Number(percent) / 100 }, series_ref: seriesRef, source_ids: [PRICE_SOURCE] }],
    gap: null,
    one_year: null,
  });
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [
    filer("ACME", "2026-01-25", ACME, { perf: perf(acmeRef, "5", [chart]) }),
    filer("PEER", "2026-01-31", PEER, { perf: perf(peerRef, "12.5", []) }),
  ] });
  const groupsOf = (charted: ReadonlySet<string>) => visuals(dossier, [], charted)[0]!.groups as Array<{ label: string; badge?: Item; bars: Item[] }>;
  assert.ok(!groupsOf(new Set()).some((group) => group.label === "YTD return"), "no chart, no price return");
  const ytd = groupsOf(new Set([acmeRef, peerRef])).find((group) => group.label === "YTD return")!;
  assert.deepEqual(ytd.bars.map((bar) => [bar.value_ref, bar.ref_kind, bar.format]), [[acmeRef, "series", "5%"], [peerRef, "series", "12.5%"]]);
  assert.deepEqual(ytd.badge, { text: "PEER leads by 7.50 pp", tone: "neutral" });
});

test("mixed reporting currencies drop fact bar groups instead of ranking raw numbers across currencies", () => {
  const twdRows = year("2026-01-31", 2026, { revenue: "2890000000000", net_income: "1150000000000" })
    .map((row) => ({ ...row, fact_id: stableUuid(`TSMC:${row.fact_id}`), currency: "TWD", unit: "TWD" }));
  const tsmc = companyRead(twdRows, { issuer_id: stableUuid("visuals-test:TSMC"), company: "TSMC" });
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [filer("NVDA", "2026-01-25", ACME), tsmc] });
  assert.deepEqual(visuals(dossier), [], "mixed TWD vs USD monetary groups are dropped rather than producing a bogus 22x ratio");
});

test("namedIssuerIds keeps a single-company KPI strip when the model also reads a peer mid-turn", () => {
  const acme = filer("ACME", "2026-01-25", ACME);
  const peer = filer("PEER", "2026-01-31", PEER);
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [acme, peer] });
  const [strip, ...rest] = buildDossierVisualBlocks({
    dossier,
    snapshot_id: SNAPSHOT,
    as_of: AS_OF,
    prose: { kind: "rich_text", segments: [] },
    charted: new Set(),
    namedIssuerIds: new Set([acme.issuer_id]),
  });
  assert.equal(rest.length, 0);
  assert.equal(strip!.kind, "metric_row");
  assert.equal(strip!.title, "ACME key figures");
});

test("near-equal (<1.05x) and extreme (>100x) multiples fall back to a plain leader badge", () => {
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [
      filer("ACME", "2026-01-25", { revenue: "102000000000", net_income: "500000000000" }),
      filer("PEER", "2026-01-31", { revenue: "100000000000", net_income: "1000000000" }),
    ],
  });
  const [bars] = visuals(dossier);
  const groups = bars!.groups as Array<{ label: string; badge?: Item }>;
  assert.deepEqual(groups.map((group) => [group.label, group.badge?.text]), [
    ["Revenue", "ACME highest"],
    ["Net income", "ACME highest"],
  ]);
});

test("a continuing-operations diluted EPS fact labels its KPI tile with its scope (#875)", () => {
  const rows = year("2026-01-25", 2026, ACME).map((row) => ({
    ...row,
    fact_id: stableUuid(`MNST:${row.fact_id}`),
    ...(row.metric_key === "eps_diluted" ? { concept_scopes: ["continuing_operations_eps" as const] } : {}),
  }));
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { issuer_id: stableUuid("visuals-test:MNST"), company: "MNST" })] });
  const [strip] = visuals(dossier);
  const items = strip!.items as Array<{ label: string; format: string }>;
  assert.deepEqual(items.find((item) => item.format === "$4.00"), {
    label: "Diluted EPS (continuing ops)",
    value_ref: factOf(dossier, "EPS (diluted, continuing operations, excludes discontinued operations)").fact_id,
    format: "$4.00",
    tag: "FY2026",
    tone: "neutral",
  });
});

test("nothing is drawn without a figure to show: no filed figures, or one company with a single one", () => {
  assert.deepEqual(visuals(buildTurnDossier({ as_of: AS_OF, companies: [companyRead([])] })), []);
  assert.deepEqual(visuals(buildTurnDossier({ as_of: AS_OF, companies: [filer("ACME", "2026-01-25", { revenue: "1000000000" })] })), []);
});
