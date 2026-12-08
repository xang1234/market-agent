import assert from "node:assert/strict";
import test from "node:test";

import { deriveBlockProof, UNPROVEN, type SealedSnapshotRecord } from "../src/block-proof.ts";

const SNAPSHOT: SealedSnapshotRecord = {
  fact_refs: ["00000000-0000-4000-8000-0000000000f1", "00000000-0000-4000-8000-0000000000f2"],
  claim_refs: ["00000000-0000-4000-8000-0000000000c1"],
  event_refs: [],
  document_refs: [],
  source_ids: ["00000000-0000-4000-8000-0000000000a1"],
  series_refs: ["00000000-0000-4000-8000-0000000000e1", "00000000-0000-4000-8000-0000000000e2"],
  checked_series_refs: ["00000000-0000-4000-8000-0000000000e1", "00000000-0000-4000-8000-0000000000e2"],
};

const table = {
  kind: "metrics_comparison",
  data_ref: { kind: "metrics_comparison", id: "t", params: { fact_bindings: [{ fact_id: "00000000-0000-4000-8000-0000000000f1" }] } },
  cells: [[{ value_ref: "00000000-0000-4000-8000-0000000000f1", format: "$1B" }, { value_ref: "00000000-0000-4000-8000-0000000000f2", format: "2%" }]],
};
const narrative = { kind: "rich_text", segments: [{ type: "text", text: "NVDA leads on margin." }] };

test("an ordinary source-linked table is linked but not a verified calculation (#193)", () => {
  assert.deepEqual(deriveBlockProof(table, SNAPSHOT), { evidence: "linked", calculation: "not_verified", public_by_cutoff: "unknown" });
});

test("a chart of literal points is never source-linked: nothing ties its points to the sealed series (#193)", () => {
  const SEALED = "00000000-0000-4000-8000-0000000000e1";
  const FACT = "00000000-0000-4000-8000-0000000000f1";
  const drawn = [{ name: "NVDA", points: [{ x: "2026-01-02", y: 999 }] }];
  for (const kind of ["line_chart", "segment_trajectory", "sentiment_trend", "mention_volume"]) {
    for (const params of [{ series_ref: SEALED }, { series_refs: [SEALED] }, { fact_bindings: [{ fact_id: FACT }] }]) {
      const chart = { kind, data_ref: { kind, id: "c", params }, series: drawn };
      assert.equal(deriveBlockProof(chart, SNAPSHOT).evidence, "unknown", `${kind} ${JSON.stringify(params)}`);
    }
  }
});

test("a price chart is source-linked when each drawn line has its own sealed series (#236)", () => {
  const [NVDA, AMD] = SNAPSHOT.series_refs;
  const line = (name: string) => ({ name, unit: "%", points: [{ x: "2026-01-02", y: 10 }] });
  const perf = (seriesRefs: string[], series?: unknown[]) => ({
    kind: "perf_comparison",
    data_ref: { kind: "perf_comparison", id: "p", params: { series_refs: seriesRefs } },
    source_refs: [SNAPSHOT.source_ids[0]],
    ...(series === undefined ? {} : { series }),
  });
  assert.deepEqual(deriveBlockProof(perf([NVDA, AMD], [line("NVDA"), line("AMD")]), SNAPSHOT), {
    evidence: "linked",
    calculation: "not_verified",
    public_by_cutoff: "unknown",
  });
  assert.equal(deriveBlockProof(perf([NVDA, NVDA], [line("NVDA"), line("AMD")]), SNAPSHOT).evidence, "unknown", "two lines, one series");
  assert.equal(deriveBlockProof(perf([NVDA], [line("NVDA"), line("AMD")]), SNAPSHOT).evidence, "unknown", "a line with no series");
  assert.equal(deriveBlockProof(perf([NVDA, "00000000-0000-4000-8000-0000000000e9"], [line("NVDA"), line("AMD")]), SNAPSHOT).evidence, "unknown", "an unsealed series");
  assert.equal(deriveBlockProof(perf([NVDA, AMD]), SNAPSHOT).evidence, "unknown", "live-rendered: no points");
  assert.equal(deriveBlockProof(perf([], []), SNAPSHOT).evidence, "unknown", "nothing drawn");
  assert.equal(
    deriveBlockProof(perf([NVDA, AMD], [line("NVDA"), line("AMD")]), { ...SNAPSHOT, checked_series_refs: [NVDA] }).evidence,
    "unknown",
    "a series sealed before the point check",
  );
});

test("prose citing a price return is source-linked only when its series was sealed with the point check (#317)", () => {
  const [NVDA, AMD] = SNAPSHOT.series_refs;
  const prose = {
    kind: "rich_text",
    source_refs: [SNAPSHOT.source_ids[0]],
    segments: [
      { type: "text", text: "NVDA returned " },
      { type: "ref", ref_kind: "series", ref_id: NVDA, format: "6.6%" },
      { type: "text", text: " and AMD " },
      { type: "ref", ref_kind: "series", ref_id: AMD, format: "3.58%" },
    ],
  };
  assert.deepEqual(deriveBlockProof(prose, SNAPSHOT), { evidence: "linked", calculation: "not_verified", public_by_cutoff: "unknown" });
  assert.equal(deriveBlockProof(prose, { ...SNAPSHOT, checked_series_refs: [NVDA] }).evidence, "unknown", "a series sealed before the point check");
  assert.equal(deriveBlockProof(prose, { ...SNAPSHOT, series_refs: [NVDA], checked_series_refs: [NVDA, AMD] }).evidence, "unknown", "a series the snapshot did not seal");
});

test("a table of literal cells is not source-linked by one binding elsewhere on it", () => {
  const literal = {
    kind: "table",
    data_ref: { kind: "table", id: "t", params: { fact_bindings: [{ fact_id: "00000000-0000-4000-8000-0000000000f1" }] } },
    columns: ["Metric", "Value"],
    rows: [["Revenue", "$1B"], ["Margin", "99%"]],
  };
  assert.equal(deriveBlockProof(literal, SNAPSHOT).evidence, "unknown");
});

test("narrative that cites nothing claims nothing", () => {
  assert.deepEqual(deriveBlockProof(narrative, SNAPSHOT), UNPROVEN, "no cited values: not even linked");
});

test("a forged status cannot upgrade a block", () => {
  // A status written into the block is ignored.
  const claimed = { ...narrative, proof: { evidence: "linked", calculation: "verified", public_by_cutoff: "proven" } };
  assert.deepEqual(deriveBlockProof(claimed, SNAPSHOT), UNPROVEN);
  // A stored financial answer from the retired engine (#845) is not verified.
  const legacy = { kind: "financial_answer", presentation_hash: "a".repeat(64), financial: { run_id: "run-1", unit_id: "unit-1" } };
  assert.equal(deriveBlockProof(legacy, SNAPSHOT).calculation, "not_verified");
  assert.equal(deriveBlockProof(legacy, SNAPSHOT).public_by_cutoff, "unknown");
  // A cited value outside the sealed manifest, or one the seal cannot read, is not linked.
  assert.equal(deriveBlockProof({ ...table, cells: [[{ value_ref: "not-a-uuid" }]] }, SNAPSHOT).evidence, "unknown");
  const stray = { ...table, cells: [[{ value_ref: "00000000-0000-4000-8000-0000000000f9", format: "$1B" }]] };
  assert.equal(deriveBlockProof(stray, SNAPSHOT).evidence, "unknown");
});

test("a block without a sealed snapshot (legacy) claims nothing", () => {
  assert.deepEqual(deriveBlockProof(narrative, null), UNPROVEN);
  assert.deepEqual(deriveBlockProof(table, null), UNPROVEN);
});

test("comparison bars and KPI cells are source-linked only when every value cites a sealed fact or a point-checked series", () => {
  const [FACT, OTHER_FACT] = SNAPSHOT.fact_refs;
  const [SERIES] = SNAPSHOT.series_refs;
  const bars = (...values: Array<{ value_ref?: string; ref_kind?: string }>) => ({
    kind: "comparison_bars",
    data_ref: { kind: "comparison_bars", id: "b" },
    groups: [{ label: "Revenue", bars: values.map((value) => ({ label: "X", value: 1, format: "1", ...value })) }],
  });
  const kpis = (...values: Array<{ value_ref?: string; ref_kind?: string }>) => ({
    kind: "metric_row",
    data_ref: { kind: "metric_row", id: "k" },
    items: values.map((value) => ({ label: "X", format: "1", ...value })),
  });
  for (const block of [bars, kpis]) {
    assert.equal(deriveBlockProof(block({ value_ref: FACT }, { value_ref: SERIES, ref_kind: "series" }), SNAPSHOT).evidence, "linked", block.name);
    assert.equal(deriveBlockProof(block({ value_ref: FACT }, { value_ref: "00000000-0000-4000-8000-0000000000f9" }), SNAPSHOT).evidence, "unknown", `${block.name}: an unsealed fact`);
    assert.equal(deriveBlockProof(block({ value_ref: SERIES, ref_kind: "series" }), { ...SNAPSHOT, checked_series_refs: [] }).evidence, "unknown", `${block.name}: a series sealed without the point check`);
    assert.equal(deriveBlockProof(block({ value_ref: OTHER_FACT }, {}), SNAPSHOT).evidence, "unknown", `${block.name}: a value citing nothing`);
    assert.equal(deriveBlockProof(block({ value_ref: FACT, ref_kind: "derived" }), SNAPSHOT).evidence, "unknown", `${block.name}: a ref kind the seal cannot check`);
  }
});
