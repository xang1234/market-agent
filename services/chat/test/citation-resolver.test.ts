import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { buildDossierRichTextBlock, chartSeriesRefs, claimCitation, materialDrifts, resolveDossierCitations, writtenMatches, writtenNumber } from "../src/citation-resolver.ts";
import { buildTurnDossier, extendTurnDossier, type DossierEntry, type TurnDossier } from "../src/dossier.ts";
import { AS_OF, companyRead, ok, PRICE_SOURCE as PERF_SOURCE, quarter, SOURCE as FILED_SOURCE } from "./dossier-fixtures.ts";

const FACT_ID = "a1111111-1111-4111-8111-111111111111";
const OTHER_FACT = "a2222222-2222-4222-8222-222222222222";
const CLAIM_ID = "c1111111-1111-4111-8111-111111111111";
const DOC_ID = "d1111111-1111-4111-8111-111111111111";
const SERIES_REF = "e1111111-1111-4111-8111-111111111111";
const SRC = "f1111111-1111-4111-8111-111111111111";
const CLAIM_SRC = "f2222222-2222-4222-8222-222222222222";
const PRICE_SRC = "f3333333-3333-4333-8333-333333333333";

const binding = (fact_id: string) => ({ fact_id, unit: "currency", period_kind: "fiscal_q" as const, period_start: "2025-10-27", period_end: "2026-01-25", as_of: "2026-09-01T00:00:00.000Z", fiscal_year: 2026, fiscal_period: "Q4" });
const base = { company: "NVDA", issuer_id: "b1111111-1111-4111-8111-111111111111" };

const ENTRIES: ReadonlyArray<DossierEntry> = [
  { kind: "fact", id: "F1", fact_id: FACT_ID, source_id: SRC, binding: binding(FACT_ID), ...base, metric_key: "revenue", label: "Revenue", period: "Q4 FY2026", period_end: "2026-01-25", value_text: "$62.10B", numeric_value: "62100000000", unit: "currency", currency: "USD" },
  { kind: "fact", id: "F2", fact_id: OTHER_FACT, source_id: SRC, binding: binding(OTHER_FACT), ...base, metric_key: "gross_profit", label: "Gross profit", period: "Q4 FY2026", period_end: "2026-01-25", value_text: "$46.20B", numeric_value: "46200000000", unit: "currency", currency: "USD" },
  { kind: "derived", id: "D1", ...base, label: "Gross margin", period: "Q4 FY2026", value_text: "74.40%", numeric_value: "74.3961352657", unit: "percent", formula: "gross profit / revenue", primary_fact_id: OTHER_FACT, operand_fact_ids: [OTHER_FACT, FACT_ID], source_ids: [SRC], bindings: [binding(OTHER_FACT), binding(FACT_ID)] },
  { kind: "derived", id: "D2", ...base, label: "Market cap", period: "at the 2026-08-31 price", value_text: "$4.34T", numeric_value: "4335120000000", unit: "currency", formula: "price × shares", primary_fact_id: null, operand_fact_ids: [], source_ids: [PRICE_SRC], bindings: [] },
  { kind: "derived", id: "D3", ...base, label: "Operating loss", period: "Q2 2025", value_text: "-$134.00M", numeric_value: "-134000000", unit: "currency", formula: "reported", primary_fact_id: null, operand_fact_ids: [], source_ids: [SRC], bindings: [] },
  { kind: "claim", id: "C1", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID, category: "management.explanation.gross_margin", ...base, period: "quarter ended 2025-06-28", published_at: "2025-08-05T00:00:00.000Z", text: "Export controls led to approximately $800 million in inventory charges." },
  { kind: "claim", id: "C2", claim_id: "c2222222-2222-4222-8222-222222222222", source_id: CLAIM_SRC, document_id: DOC_ID, category: "risk.factor", ...base, period: "10-K", published_at: null, text: "We depend on third-party foundries" },
  { kind: "series", id: "P1", series_ref: SERIES_REF, source_ids: [PRICE_SRC], series_spec: { series_ref: SERIES_REF, source_id: PRICE_SRC, end_close: 178.4, currency: "USD" }, ...base, label: "Year-to-date price return", period: "the year to date", value_text: "12.5%", numeric_value: "12.5", unit: "percent" },
];

const DOSSIER: TurnDossier = { as_of: "2026-09-01T00:00:00.000Z", companies: [], entries: new Map(ENTRIES.map((entry) => [entry.id, entry])), chart_blocks: [] };
const refs = (segments: ReadonlyArray<{ type: string }>) => segments.filter((segment) => segment.type === "ref");
const plain = (segments: ReadonlyArray<{ type: string; text?: string; format?: string }>) => segments.map((segment) => segment.text ?? (segment.format === undefined ? "[cite]" : `{${segment.format}}`)).join("");

test("a fact tag binds the number before it as a fact chip, keeping the writer's rounding", () => {
  const resolved = resolveDossierCitations("Revenue reached $62.1B [F1] in the quarter.", DOSSIER);
  assert.deepEqual(resolved.segments, [
    { type: "text", text: "Revenue reached " },
    { type: "ref", ref_kind: "fact", ref_id: FACT_ID, format: "$62.1B" },
    { type: "text", text: " in the quarter." },
  ]);
  assert.deepEqual(resolved.provenance_fact_refs, [FACT_ID]);
  assert.deepEqual(resolved.fact_bindings, [binding(FACT_ID)]);
  assert.deepEqual(resolved.source_refs, [SRC]);
  assert.deepEqual(resolved.warnings, []);
});

test("a derived tag renders verified plain text and seals every operand; a price-based one keeps its source", () => {
  const resolved = resolveDossierCitations("Gross margin was 74.4% [D1], on a market cap of $4.3 trillion [D2].", DOSSIER);
  assert.deepEqual(refs(resolved.segments), []);
  assert.equal(plain(resolved.segments), "Gross margin was 74.4%, on a market cap of $4.3 trillion.");
  assert.deepEqual(resolved.provenance_fact_refs, [OTHER_FACT, FACT_ID]);
  assert.deepEqual(resolved.fact_bindings.map((entry) => entry.fact_id), [OTHER_FACT, FACT_ID]);
  assert.deepEqual(resolved.source_refs, [SRC, PRICE_SRC]);
});

test("a number that contradicts its entry never keeps a verified chip: the chip shows the dossier's value and a warning names it", () => {
  const resolved = resolveDossierCitations("Revenue reached $71.4B [F1]; margin 64% [D1]; loss $134M [D3].", DOSSIER);
  assert.deepEqual(refs(resolved.segments), [
    { type: "ref", ref_kind: "fact", ref_id: FACT_ID, format: "$62.10B" },
  ]);
  // A sign is part of the figure: a loss written as a gain is wrong.
  assert.equal(plain(resolved.segments), "Revenue reached {$62.10B}; margin 74.40%; loss -$134.00M.");
  assert.deepEqual(resolved.warnings.map((warning) => [warning.kind, warning.id]), [["corrected", "F1"], ["corrected", "D1"], ["corrected", "D3"]]);
});

test("a valuation rerun's tagged value per share is corrected in place, with or without words before its tag, and seals the facts and sources its inputs rest on (#918)", () => {
  const cell = {
    kind: "derived" as const, ...base, label: "Value per share at 10.00% FCF growth a year and a 20.00x exit (5 years, 12.00% required return, 0.00% a year share change)",
    period: "at the 2026-08-31 price", value_text: "$93.21", numeric_value: "93.2134", unit: "per_share" as const, formula: "valuation_model.v1: five years of FCF per share",
    primary_fact_id: null, operand_fact_ids: [FACT_ID, OTHER_FACT], source_ids: [SRC, PRICE_SRC], bindings: [binding(FACT_ID), binding(OTHER_FACT)],
  };
  const { dossier, derived: [tag] } = extendTurnDossier(DOSSIER, { derived: [cell] });
  assert.equal(tag, "D4", "numbered after the dossier's derived entries");
  const lead = "At 12% required return, 10% growth and 20x exit the model gives";
  for (const [written, shown] of [["$999.99 per share", "$93.21 per share"], ["$999.99", "$93.21"], ["$93.21 per share", "$93.21 per share"]]) {
    const resolved = resolveDossierCitations(`${lead} ${written} [${tag}].`, dossier);
    assert.equal(plain(resolved.segments), `${lead} ${shown}.`, written);
    assert.deepEqual(resolved.warnings.map((warning) => [warning.kind, warning.id, warning.detail]), written.startsWith("$999.99")
      ? [["corrected", tag, `wrote $999.99 for ${cell.label}, ${cell.period}; the dossier holds $93.21`]]
      : []);
    assert.deepEqual([resolved.provenance_fact_refs, resolved.source_refs], [[FACT_ID, OTHER_FACT], [SRC, PRICE_SRC]]);
  }
});

test("written numbers parse exactly, and match within display rounding but not past it", () => {
  assert.deepEqual(writtenNumber("loss of ($134.5M) ")?.token, "($134.5M)");
  assert.equal(writtenNumber("FY2026 "), null, "a fiscal label is not a figure");
  assert.equal(writtenNumber("from 46.88%-47.18%")?.token, "47.18%", "a range's dash is no minus sign");
  const revenue = ENTRIES[0] as Extract<DossierEntry, { kind: "fact" }>;
  for (const [text, holds] of [["$62B ", true], ["$62.1 billion ", true], ["62,100 million ", true], ["$63B ", false], ["$62.14B ", false], ["-$62.1B ", false], ["62.1% ", false]] as const) {
    assert.equal(writtenMatches(writtenNumber(text)!, revenue), holds, text);
  }
});

test("a bracket of several ids binds the number for the one it states and seals the rest", () => {
  const resolved = resolveDossierCitations("Margin hit 74.40% [F1, D1].", DOSSIER);
  assert.deepEqual(refs(resolved.segments), []);
  assert.equal(plain(resolved.segments), "Margin hit 74.40%.");
  assert.deepEqual(resolved.warnings, []);
  assert.deepEqual(new Set(resolved.provenance_fact_refs), new Set([OTHER_FACT, FACT_ID]));
  const mixed = resolveDossierCitations("Margin fell to 74.4% [D1, C1]", DOSSIER);
  assert.equal(plain(mixed.segments), "Margin fell to 74.4%[cite]", "a claim beside a figure cites it inline");
});

const C1_LABEL = "NVDA, quarter ended 2025-06-28: Export controls led to approximately $800 million in inventory charges.";

test("a claim tag after a paraphrase cites it inline, against the clause, with its provenance as the label", () => {
  const resolved = resolveDossierCitations("Export-control exposure has already cost it about $800 million in charges [C1].", DOSSIER);
  assert.deepEqual(resolved.segments, [
    { type: "text", text: "Export-control exposure has already cost it about $800 million in charges" },
    { type: "ref", ref_kind: "claim", ref_id: CLAIM_ID, source_label: C1_LABEL },
    { type: "text", text: "." },
  ]);
  assert.deepEqual(resolved.claim_refs, [CLAIM_ID]);
  assert.deepEqual(resolved.warnings, []);
  assert.equal(plain(resolveDossierCitations("Risks: export controls and foundry dependence [C1, C2].", DOSSIER).segments), "Risks: export controls and foundry dependence[cite][cite].", "several inline citations sit side by side");
  assert.equal(plain(resolveDossierCitations('Management called it "approximately $800 million" [C1].', DOSSIER).segments), 'Management called it "approximately $800 million"[cite].', "a short quoted phrase is the writer's own and stays");
});

test("a claim tag set off as a quote shows the claim once, in full", () => {
  const quote = `{Export controls led to approximately $800 million in inventory charges.}`;
  for (const [markdown, shown] of [
    ['Management said "Export controls led to approximately $800 million in inventory charges." [C1]', `Management said ${quote}`],
    ["**Management said:** [C1]", `**Management said:** ${quote}`],
    ["Management said: [C1]", `Management said: ${quote}`],
    ["NVDA warned [C2].", "NVDA warned {We depend on third-party foundries}."],
    ["Key risks:\n- [C2]\n> [C1]\n1. [C2]\n2) [C2]", `Key risks:\n- {We depend on third-party foundries}\n> ${quote}\n1. {We depend on third-party foundries}\n2) {We depend on third-party foundries}`],
    ["Management said: [C1, C2]", `Management said: ${quote}; {We depend on third-party foundries}`],
  ] as const) {
    const resolved = resolveDossierCitations(markdown, DOSSIER);
    assert.equal(plain(resolved.segments), shown, markdown);
    assert.ok(refs(resolved.segments).every((segment) => "source_label" in segment), markdown);
  }
  // A noun homonym like "reports" is not a quote introducer, and an altered quote is never silently rewritten.
  assert.equal(plain(resolveDossierCitations("The cost appears in the earnings reports [C1].", DOSSIER).segments), "The cost appears in the earnings reports[cite].");
  const disputed = resolveDossierCitations('The CFO disputed the report that "export controls led to approximately $80 million in inventory charges" [C1].', DOSSIER);
  assert.equal(plain(disputed.segments), 'The CFO disputed the report that "export controls led to approximately $80 million in inventory charges".');
  assert.deepEqual(disputed.claim_refs, []);
  assert.deepEqual(disputed.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C1"]]);
  // Signed quotes, coarse billion claims, basis points, and mixed [D1, C1] brackets are all checked strictly.
  const signedClaim: DossierEntry = { ...(ENTRIES[5] as Extract<DossierEntry, { kind: "claim" }>), id: "C3", text: "Operating cash flow was -$800M." };
  const bpsClaim: DossierEntry = { ...(ENTRIES[5] as Extract<DossierEntry, { kind: "claim" }>), id: "C4", text: "Margins expanded 150 basis points on $1 billion of cost cuts." };
  const extraDossier: TurnDossier = { ...DOSSIER, entries: new Map([...DOSSIER.entries, [signedClaim.id, signedClaim], [bpsClaim.id, bpsClaim]]) };
  const flippedSign = resolveDossierCitations('Management disputed the statement "Operating cash flow was +$800M." [C3].', extraDossier);
  assert.equal(plain(flippedSign.segments), 'Management disputed the statement "Operating cash flow was +$800M.".');
  assert.deepEqual(flippedSign.claim_refs, []);
  for (const wrongBpsInput of ["Cost cuts lifted margins by 15 basis points [C4].", "Cost cuts lifted margins by 15 BPS [C4].", "Cost cuts lifted margins by 15 Basis Points [C4]."]) {
    const wrongBps = resolveDossierCitations(wrongBpsInput, extraDossier);
    assert.deepEqual(wrongBps.claim_refs, [], wrongBpsInput);
    assert.deepEqual(wrongBps.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C4"]], wrongBpsInput);
  }
  const equivalentPp = resolveDossierCitations("Cost cuts lifted margins by 1.5 percentage points [C4].", extraDossier);
  assert.deepEqual(equivalentPp.claim_refs, [CLAIM_ID]);
  assert.deepEqual(equivalentPp.warnings, []);
  const regionASentence = resolveDossierCitations("Sales rose $10M in region A. Export controls drove $800M in inventory charges [C1].", DOSSIER);
  assert.deepEqual(regionASentence.claim_refs, [CLAIM_ID]);
  assert.deepEqual(regionASentence.warnings, []);
  const wrongBeforeVerifiedFact = resolveDossierCitations("Export controls caused $80M in charges and revenue was $62.1B [F1] [C1].", DOSSIER);
  assert.deepEqual(wrongBeforeVerifiedFact.claim_refs, []);
  assert.deepEqual(wrongBeforeVerifiedFact.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C1"]]);
  const coarseBillion = resolveDossierCitations("Charges were $501 million [C4].", extraDossier);
  assert.deepEqual(coarseBillion.claim_refs, []);
  assert.deepEqual(coarseBillion.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C4"]]);
  const mixedWrong = resolveDossierCitations("Export controls led to $80M in charges, while margin fell to 74.4% [D1, C1].", DOSSIER);
  assert.equal(plain(mixedWrong.segments), "Export controls led to $80M in charges, while margin fell to 74.4%.");
  assert.deepEqual(mixedWrong.claim_refs, []);
  assert.deepEqual(mixedWrong.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C1"]]);
  const mixedAfterNum = resolveDossierCitations("Margin was 74.4% and export controls drove $80M in inventory charges [D1, C1].", DOSSIER);
  assert.equal(plain(mixedAfterNum.segments), "Margin was 74.4% and export controls drove $80M in inventory charges.");
  assert.deepEqual(mixedAfterNum.claim_refs, []);
  assert.deepEqual(mixedAfterNum.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C1"]]);
  const mixedCorrected = resolveDossierCitations("Export controls drove $800M in charges and margin was 64% [D1, C1].", DOSSIER);
  assert.equal(plain(mixedCorrected.segments), "Export controls drove $800M in charges and margin was 74.40%[cite].");
  assert.deepEqual(mixedCorrected.claim_refs, [CLAIM_ID]);
  assert.deepEqual(mixedCorrected.warnings.map((w) => [w.kind, w.id]), [["corrected", "D1"]]);
  const priorVerifiedDerived = resolveDossierCitations("Gross margin was 74.4% [D1] and export controls drove inventory charges [C1].", DOSSIER);
  assert.equal(plain(priorVerifiedDerived.segments), "Gross margin was 74.4% and export controls drove inventory charges[cite].");
  assert.deepEqual(priorVerifiedDerived.claim_refs, [CLAIM_ID]);
  const mixedIncompatible = resolveDossierCitations("Export controls drove $80M in inventory charges [D1, C1].", DOSSIER);
  assert.deepEqual(mixedIncompatible.claim_refs, []);
  assert.deepEqual(mixedIncompatible.warnings.map((w) => [w.kind, w.id]), [["corrected", "D1"], ["unsealable", "C1"]]);
  const initialWrong = resolveDossierCitations("Export controls drove $80M in charges, according to J. Smith on the call [C1].", DOSSIER);
  assert.deepEqual(initialWrong.claim_refs, []);
  assert.deepEqual(initialWrong.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C1"]]);
  const adjacentWrong = resolveDossierCitations("Charges totaled $80M [C1] [C2].", DOSSIER);
  assert.deepEqual(adjacentWrong.claim_refs, []);
  const unknownThenClaim = resolveDossierCitations("Charges totaled $80M [F999] [C1].", DOSSIER);
  assert.deepEqual(unknownThenClaim.claim_refs, []);
  const countClaim: DossierEntry = { ...(ENTRIES[5] as Extract<DossierEntry, { kind: "claim" }>), id: "C5", text: "We operate 10 data centers." };
  const countDossier: TurnDossier = { ...DOSSIER, entries: new Map([...DOSSIER.entries, [countClaim.id, countClaim]]) };
  const wrongCount = resolveDossierCitations("It operates 100 data centers [C5].", countDossier);
  assert.deepEqual(wrongCount.claim_refs, []);
  assert.deepEqual(wrongCount.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C5"]]);
  const rightCount = resolveDossierCitations("It operates 10 data centers [C5].", countDossier);
  assert.deepEqual(rightCount.claim_refs, [CLAIM_ID]);
  // A contradicted figure in a paraphrased clause never keeps a verified inline claim chip.
  const wrongFigure = resolveDossierCitations("Export controls drove roughly $80M in inventory charges [C1].", DOSSIER);
  assert.equal(plain(wrongFigure.segments), "Export controls drove roughly $80M in inventory charges.");
  assert.deepEqual(wrongFigure.claim_refs, []);
  assert.deepEqual(wrongFigure.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C1"]]);
});

test("a dropped inline claim marks its clause unverified without erasing surrounding prose, and keeps surviving co-citations", () => {
  const dropped = resolveDossierCitations("Revenue grew. Acme took roughly $800M in inventory charges [C1].", DOSSIER, { dropped: { withdrawn: [CLAIM_ID], unchecked: [] } });
  assert.equal(plain(dropped.segments), "Revenue grew. Acme took roughly $800M in inventory charges (unverified: cited source was withdrawn).");
  assert.deepEqual(dropped.claim_refs, []);
  const droppedSeparateClause = resolveDossierCitations("Foundry dependence creates supply risk [C2], and export controls drove $800M in inventory charges [C1].", DOSSIER, { dropped: { withdrawn: [CLAIM_ID], unchecked: [] } });
  assert.equal(plain(droppedSeparateClause.segments), "Foundry dependence creates supply risk[cite], and export controls drove $800M in inventory charges (unverified: cited source was withdrawn).");
  assert.deepEqual(droppedSeparateClause.claim_refs, ["c2222222-2222-4222-8222-222222222222"]);
  const droppedAdjacent = resolveDossierCitations("Foundry dependence creates supply risk [C1] [C2].", DOSSIER, { dropped: { withdrawn: ["c2222222-2222-4222-8222-222222222222"], unchecked: [] } });
  assert.equal(plain(droppedAdjacent.segments), "Foundry dependence creates supply risk[cite].");
  assert.deepEqual(droppedAdjacent.claim_refs, [CLAIM_ID]);
  assert.deepEqual(droppedAdjacent.warnings.map((w) => [w.kind, w.id]), [["dropped_claim", "C2"]]);
  const droppedRejectedCoCite = resolveDossierCitations("Export controls drove $800M in inventory charges [C1] [C2].", DOSSIER, { dropped: { withdrawn: [CLAIM_ID], unchecked: [] } });
  assert.equal(plain(droppedRejectedCoCite.segments), "Export controls drove $800M in inventory charges (unverified: cited source was withdrawn).");
  assert.deepEqual(droppedRejectedCoCite.claim_refs, []);
  const droppedRegionA = resolveDossierCitations("Sales shifted to region A. Q4 charges reached $800M [C1].", DOSSIER, { dropped: { withdrawn: [CLAIM_ID], unchecked: [] } });
  assert.equal(plain(droppedRegionA.segments), "Sales shifted to region A. Q4 charges reached $800M (unverified: cited source was withdrawn).");
  const droppedMixed = resolveDossierCitations("Export controls caused charges of $62.1B [F1, C1].", DOSSIER, { dropped: { withdrawn: [CLAIM_ID], unchecked: [] } });
  assert.equal(plain(droppedMixed.segments), "Export controls caused charges of {$62.1B} (unverified: cited source was withdrawn).");
  const loose: DossierEntry = { ...(ENTRIES[5] as Extract<DossierEntry, { kind: "claim" }>), id: "C9", claim_id: "not-a-uuid" };
  const dossier: TurnDossier = { ...DOSSIER, entries: new Map([...DOSSIER.entries, [loose.id, loose]]) };
  assert.equal(plain(resolveDossierCitations("It took inventory charges [C9].", dossier).segments), "It took inventory charges.");
  assert.equal(plain(resolveDossierCitations("Management said: [C9]", dossier).segments), "Management said: Export controls led to approximately $800 million in inventory charges.");
});

test("claimCitation reads a quote from its boundary or quotation marks, and an inline citation otherwise", () => {
  const claim = "We depend on third-party foundries";
  assert.deepEqual(claimCitation('He said "', 'He said "', '"', claim), { mode: "quote", before: 'He said "' });
  assert.equal(claimCitation("Revenue $62.1B [F1] ", " ", ".", claim).mode, "inline", "a tag after another tag is not at a line start");
  assert.equal(claimCitation("as disclosed in ", "as disclosed in ", ".", claim).mode, "inline");
  assert.equal(claimCitation('It said "we depend on third-party suppliers" ', 'It said "we depend on third-party suppliers" ', "", claim).mode, "inline", "a non-verbatim quote is not rewritten");
  assert.deepEqual(claimCitation('It said "we depend on third-party foundries" ', 'It said "we depend on third-party foundries" ', "", claim), { mode: "quote", before: "It said " });
});

test("a claim tag quotes the claim, without doubled quotation marks or a doubled period", () => {
  const resolved = resolveDossierCitations('Management said "[C1]". It also warned [C2].', DOSSIER);
  assert.equal(plain(resolved.segments), "Management said {Export controls led to approximately $800 million in inventory charges.} It also warned {We depend on third-party foundries}.");
  assert.deepEqual(resolved.claim_refs, [CLAIM_ID, "c2222222-2222-4222-8222-222222222222"]);
  assert.deepEqual(resolved.document_refs, [DOC_ID]);
  assert.deepEqual(resolved.source_refs, [CLAIM_SRC]);
});

test("a claim the seal dropped becomes plain wording, and seals nothing", () => {
  const dropped = { withdrawn: [CLAIM_ID], unchecked: ["c2222222-2222-4222-8222-222222222222"] };
  const resolved = resolveDossierCitations("Management said [C1]. It also warned [C2]", DOSSIER, { dropped });
  assert.equal(plain(resolved.segments), "Management said (a quote is left out here: it is no longer citable). It also warned (a quote is left out here: it was being updated, so it could not be checked)");
  assert.deepEqual(resolved.claim_refs, []);
  assert.deepEqual(resolved.source_refs, []);
  assert.deepEqual(resolved.warnings.map((warning) => warning.kind), ["dropped_claim", "dropped_claim"]);
});

test("an id the dossier does not hold is stripped, never shown", () => {
  const resolved = resolveDossierCitations("Revenue grew fast [F999]. Margin 74.4% [D1, F404].", DOSSIER);
  assert.equal(plain(resolved.segments), "Revenue grew fast. Margin 74.4%.");
  assert.deepEqual(resolved.warnings.map((warning) => [warning.kind, warning.id]), [["unknown_id", "F999"], ["unknown_id", "F404"]]);
  assert.doesNotMatch(plain(resolved.segments), /\[/u);
});

test("a series tag is a series chip in the chart's own label only when its chart ships in the message", () => {
  const withChart = resolveDossierCitations("The stock is up 12.50% [P1] this year.", DOSSIER, { includeSeriesRefs: new Set([SERIES_REF]) });
  assert.deepEqual(refs(withChart.segments), [{ type: "ref", ref_kind: "series", ref_id: SERIES_REF, format: "12.5%" }]);
  assert.deepEqual(withChart.provenance_series_specs, [ENTRIES[7]!.kind === "series" && ENTRIES[7]!.series_spec]);
  assert.deepEqual(withChart.source_refs, [PRICE_SRC]);
  const without = resolveDossierCitations("The stock is up 12.50% [P1] this year.", DOSSIER, { includeSeriesRefs: new Set() });
  assert.deepEqual(refs(without.segments), []);
  assert.equal(plain(without.segments), "The stock is up 12.50% this year.");
  assert.deepEqual(without.provenance_series_specs, []);
  assert.deepEqual(without.source_refs, [PRICE_SRC]);
});

test("the block carries only RefSegment keys the block schema allows, and the seal's provenance fields", () => {
  const schema = JSON.parse(readFileSync(new URL("../../../web/src/blocks/blockSchema.json", import.meta.url), "utf8"));
  const allowed = new Set(Object.keys(schema.$defs.RefSegment.properties));
  const { block } = buildDossierRichTextBlock({
    snapshot_id: "5a111111-1111-4111-8111-111111111111", as_of: DOSSIER.as_of, dossier: DOSSIER,
    markdown: "Revenue $62.1B [F1], margin 74.4% [D1]; management said [C1] Up 12.5% [P1] on foundry supply [C2].", includeSeriesRefs: new Set([SERIES_REF]),
  });
  for (const segment of block.segments as Array<Record<string, unknown>>) {
    if (segment.type === "ref") for (const key of Object.keys(segment)) assert.ok(allowed.has(key), key);
  }
  assert.deepEqual(Object.keys(block).sort((a, b) => a.localeCompare(b)), ["as_of", "claim_refs", "data_ref", "document_refs", "id", "kind", "provenance_fact_refs", "provenance_series_specs", "segments", "snapshot_id", "source_refs", "subject_refs", "tool_call_ids"]);
  assert.deepEqual((block.data_ref as { params: { fact_bindings: unknown[] } }).params.fact_bindings.length, 2);
  assert.deepEqual(chartSeriesRefs([{ kind: "perf_comparison", data_ref: { kind: "perf_comparison", id: "x", params: { series_refs: [SERIES_REF] } } }]), new Set([SERIES_REF]));
});

test("bolded figures, leading plus signs, and parenthetical comparisons preserve surrounding Markdown cleanly", () => {
  const bold = resolveDossierCitations("Revenue reached **$62.1B** [F1] in the quarter.", DOSSIER);
  assert.equal(plain(bold.segments), "Revenue reached **{$62.1B}** in the quarter.");
  assert.deepEqual(bold.warnings, []);

  const plus = resolveDossierCitations("Shares are up +12.5% [P1] YTD.", DOSSIER, { includeSeriesRefs: new Set([SERIES_REF]) });
  assert.equal(plain(plus.segments), "Shares are up {12.5%} YTD.");
  assert.deepEqual(plus.warnings, []);

  const parens = resolveDossierCitations("Margins led peers (74.4% [D1] on $62.1B [F1]).", DOSSIER);
  assert.equal(plain(parens.segments), "Margins led peers (74.4% on {$62.1B}).");
  assert.deepEqual(parens.warnings, []);
});

test("bare numbers keep table/colon spaces, ISO dates never get overwritten, and clause-end tags bind in place", () => {
  const table = resolveDossierCitations("| Q4 FY2026 | 74.4% [D1] | $62.1B [F1] |", DOSSIER);
  assert.equal(plain(table.segments), "| Q4 FY2026 | 74.4% | {$62.1B} |");
  assert.deepEqual(table.warnings, []);

  const colon = resolveDossierCitations("Margin: 74.4% [D1].", DOSSIER);
  assert.equal(plain(colon.segments), "Margin: 74.4%.");

  const dateTag = resolveDossierCitations("NVDA Q4 ended 2026-01-25 [F1].", DOSSIER);
  assert.equal(plain(dateTag.segments), "NVDA Q4 ended 2026-01-25.");
  assert.deepEqual(dateTag.provenance_fact_refs, [FACT_ID]);
  assert.deepEqual(dateTag.warnings, []);

  const clauseEnd = resolveDossierCitations("With a 74.4% gross margin [D1], revenue hit $62.1B [F1].", DOSSIER);
  assert.equal(plain(clauseEnd.segments), "With a 74.4% gross margin, revenue hit {$62.1B}.");
  assert.deepEqual(clauseEnd.warnings, []);

  const spelledDate = resolveDossierCitations("NVDA's fiscal year ended Jan 25, 2026 [F1].", DOSSIER);
  assert.equal(plain(spelledDate.segments), "NVDA's fiscal year ended Jan 25, 2026.");
  assert.deepEqual(spelledDate.provenance_fact_refs, [FACT_ID]);
  assert.deepEqual(spelledDate.warnings, []);

  const bareYear = resolveDossierCitations("Fiscal year ended in 2026 [F1].", DOSSIER);
  assert.equal(plain(bareYear.segments), "Fiscal year ended in 2026.");
  assert.deepEqual(bareYear.provenance_fact_refs, [FACT_ID]);
  assert.deepEqual(bareYear.warnings, []);

  const figureThenDate = resolveDossierCitations("Revenue reached $62.1B for the period ended Jan 25, 2026 [F1].", DOSSIER);
  assert.equal(plain(figureThenDate.segments), "Revenue reached {$62.1B} for the period ended Jan 25, 2026.");
  assert.deepEqual(figureThenDate.warnings, []);
});

test("tight precision rejects near-miss numbers, corrects wrong clause figures before fiscal labels, and drops inline copies of withdrawn claims", () => {
  const hundredMillion: DossierEntry = {
    kind: "fact", id: "F10", fact_id: FACT_ID, source_id: SRC, binding: binding(FACT_ID), ...base,
    metric_key: "revenue", label: "Revenue", period: "FY2025", period_end: "2025-12-31", value_text: "$100.00M", numeric_value: "100000000", unit: "currency", currency: "USD",
  };
  const docSource = "f4444444-4444-4444-8444-444444444444";
  const splitSourceClaim: DossierEntry = {
    kind: "claim", id: "C10", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_source_id: docSource, document_id: DOC_ID,
    category: "risk.factor", ...base, period: "10-K", published_at: null, text: "Export controls cut margins.",
  };
  const custom: TurnDossier = {
    as_of: DOSSIER.as_of, companies: [], chart_blocks: [],
    entries: new Map([...DOSSIER.entries, [hundredMillion.id, hundredMillion], [splitSourceClaim.id, splitSourceClaim]]),
  };

  // 1.4% off at two decimal places must be corrected rather than keeping a verified chip.
  const nearMiss = resolveDossierCitations("Revenue was $101.40M [F10].", custom);
  assert.equal(plain(nearMiss.segments), "Revenue was {$100.00M}.");
  assert.deepEqual(nearMiss.warnings.map((w) => [w.kind, w.id]), [["corrected", "F10"]]);

  // A wrong figure before a trailing fiscal label or descriptive text must be corrected in place.
  const wrongBeforePeriod = resolveDossierCitations("Revenue was $130M in FY2025 [F10].", custom);
  assert.equal(plain(wrongBeforePeriod.segments), "Revenue was {$100.00M} in FY2025.");
  assert.deepEqual(wrongBeforePeriod.warnings.map((w) => [w.kind, w.id]), [["corrected", "F10"]]);

  const wrongBeforeWords = resolveDossierCitations("Revenue was $130M last quarter [F10].", custom);
  assert.equal(plain(wrongBeforeWords.segments), "Revenue was {$100.00M} last quarter.");
  assert.deepEqual(wrongBeforeWords.warnings.map((w) => [w.kind, w.id]), [["corrected", "F10"]]);

  const wrongMarginBeforeWords = resolveDossierCitations("Margin was 64% last quarter [D1].", custom);
  assert.equal(plain(wrongMarginBeforeWords.segments), "Margin was 74.40% last quarter.");
  assert.deepEqual(wrongMarginBeforeWords.warnings.map((w) => [w.kind, w.id]), [["corrected", "D1"]]);

  // Filing names and bare counts in the clause must not be treated as wrong financial figures.
  const filingName = resolveDossierCitations("Its 10-K reported revenue of [F1].", custom);
  assert.equal(plain(filingName.segments), "Its 10-K reported revenue of {$62.10B}.");
  assert.deepEqual(filingName.warnings, []);

  const bareCount = resolveDossierCitations("Over 5 years, revenue reached [F1].", custom);
  assert.equal(plain(bareCount.segments), "Over 5 years, revenue reached {$62.10B}.");
  assert.deepEqual(bareCount.warnings, []);

  // A trailing date that does not match the entry's period attaches no provenance.
  const mismatchedDate = resolveDossierCitations("Period ended 2024-01-01 [F10].", custom);
  assert.deepEqual(mismatchedDate.provenance_fact_refs, []);

  // A dropped claim strips an inline quoted copy placed right before the tag.
  const droppedInline = resolveDossierCitations('Management said "Export controls cut margins." [C10].', custom, { dropped: { withdrawn: [CLAIM_ID], unchecked: [] } });
  assert.equal(plain(droppedInline.segments), "Management said (a quote is left out here: it is no longer citable).");
  assert.doesNotMatch(plain(droppedInline.segments), /Export controls/u);

  // A kept claim whose document has its own source_id seals both source_ids.
  const bothSources = resolveDossierCitations("Risk: [C10]", custom);
  assert.deepEqual(bothSources.source_refs, [CLAIM_SRC, docSource]);
});

test("Step 1.3's garbled readings: a tag run backs one figure, a sentence saying a figure is absent gets none, and figures an entry's own label states are kept", () => {
  const seriesRef = "e2222222-2222-4222-8222-222222222222";
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([
      ...quarter("2026-06-27", 2026, "Q3", { revenue: "97100000000", gross_profit: "45700000000" }),
      ...quarter("2026-03-28", 2026, "Q2", { revenue: "98700000000", gross_profit: "46600000000" }),
      ...quarter("2025-12-27", 2026, "Q1", { revenue: "128000000000", gross_profit: "60200000000" }),
    ], {
      insiders: ok([{ insider_name: "Jensen Huang", insider_role: "President and CEO", transaction_date: "2026-06-15", transaction_type: "sell", shares: "100000", price: "180", value: "18000000", source_id: FILED_SOURCE }]),
      holders: ok([
        { filer_name: "Vanguard Group", shares: "2100000000", value_usd: "378000000000", filing_period: "2026-06-30", filing_date: "2026-08-14", source_id: FILED_SOURCE },
        { filer_name: "BlackRock", shares: "1800000000", value_usd: "324000000000", filing_period: "2026-06-30", filing_date: "2026-08-14", source_id: FILED_SOURCE },
      ]),
      perf: ok({
        chart_blocks: [],
        figures: [
          { metric: "Price return", period: "the year to date", value: "5.81%", quantity: { kind: "fraction", value: 0.0581 }, series_ref: seriesRef, source_ids: [PERF_SOURCE] },
          { metric: "Last close", period: "the Aug 31, 2026 session", value: "$178.40", quantity: { kind: "amount", value: 178.4 }, series_ref: seriesRef, source_ids: [PERF_SOURCE] },
        ],
        gap: null,
        one_year: null,
      }),
    })],
  });
  const id = (label: string, period?: string) => [...dossier.entries.values()].find((entry) => entry.kind !== "claim" && entry.label === label && (period === undefined || entry.period === period))!.id;
  const [q3, q2, q1] = ["Q3 FY2026", "Q2 FY2026", "Q1 FY2026"].map((period) => id("Gross margin", period));
  const close = id("Last close");
  const trade = id("Jensen Huang (President and CEO) sold 100,000 shares at $180");
  const vanguard = id("Vanguard Group: 2.10B shares");
  const blackrock = id("BlackRock: 1.80B shares");
  const read = (markdown: string) => {
    const resolved = resolveDossierCitations(markdown, dossier);
    return [plain(resolved.segments), resolved.warnings.map((warning) => [warning.kind, warning.id])] as const;
  };

  assert.deepEqual(read(`Gross margin has held at about 47% [${q3}][${q2}][${q1}].`), ["Gross margin has held at about 47%.", []], "was: about 47%47.21%47.03%");
  assert.equal(resolveDossierCitations(`about 47% [${q3}][${q2}][${q1}]`, dossier).provenance_fact_refs.length, 6, "all three quarters' operands seal");
  assert.deepEqual(read(`Gross margin has held at about 47% [${q3}] [${q2}].`), ["Gross margin has held at about 47%.", []]);
  assert.deepEqual(read(`Gross margin has held at about 45% [${q3}][${q2}]`)[1], [["corrected", q3]], "a run's figure is still checked");

  const absent = `The dossier has no share count for NVDA. Market cap, enterprise value and the reverse DCF are therefore not shown [${close}].`;
  assert.deepEqual(read(absent), ["The dossier has no share count for NVDA. Market cap, enterprise value and the reverse DCF are therefore not shown.", []], "was: not shown $178.40");
  assert.deepEqual(resolveDossierCitations(absent, dossier).source_refs, [PERF_SOURCE]);
  assert.deepEqual(read(`The stock last closed at [${close}].`), ["The stock last closed at $178.40.", []], "a tag standing for its figure still shows it");
  assert.deepEqual(read(`The company is not cheap at a close of [${close}].`), ["The company is not cheap at a close of $178.40.", []], "a negated assessment still substitutes a bare tag");
  assert.deepEqual(read(`The dossier says: "no share count is on file" [${close}].`), [`The dossier says: "no share count is on file".`, []]);

  assert.deepEqual(read(`Jensen Huang sold 100,000 shares at $180 [${trade}], worth $18.0M.`), ["Jensen Huang sold 100,000 shares at $180, worth $18.0M.", []], "was: at $18.00M, worth $18.0M");
  assert.deepEqual(read(`CEO Jensen Huang sold 100,000 shares at $180 for $18.00M [${trade}] on 2026-06-15.`), ["CEO Jensen Huang sold 100,000 shares at $180 for $18.00M on 2026-06-15.", []]);
  assert.deepEqual(read(`He sold 100,000 shares for $25M [${trade}].`), ["He sold 100,000 shares for $18.00M.", [["corrected", trade]]], "a wrong value is still corrected");

  assert.deepEqual(read(`Vanguard holds 2.10B shares ($378.00B) [${vanguard}]. BlackRock holds 1.80B ($324.00B) [${blackrock}].`),
    ["Vanguard holds 2.10B shares ($378.00B). BlackRock holds 1.80B ($324.00B).", []], "was: 2.10B shares $378.00B");
  assert.deepEqual(read(`- Holders: Vanguard holds 2.10B shares [${vanguard}] and BlackRock 1.80B [${blackrock}].`),
    ["- Holders: Vanguard holds 2.10B shares and BlackRock $324.00B.", [["corrected", blackrock]]], "a share count with no share word or holding verb beside it reads as the position's value");
  assert.deepEqual(read(`Vanguard's position is worth $2.10B [${vanguard}].`),
    ["Vanguard's position is worth $378.00B.", [["corrected", vanguard]]], "dollar amounts never match share-count label figures");
  assert.deepEqual(read(`Vanguard holds ($400.00B) [${vanguard}].`)[1], [["corrected", vanguard]], "a parenthesized figure is still checked");
  assert.deepEqual(read(`Operating margin was (47.06%) [${q3}].`), ["Operating margin was 47.06%.", [["corrected", q3]]], "accounting parentheses on a positive non-aside entry are corrected");
  assert.deepEqual(read(`Vanguard holds ($378.00B) [${vanguard}].`), ["Vanguard holds $378.00B.", [["corrected", vanguard]]], "parentheses without a preceding label figure are corrected");
  const loss = resolveDossierCitations("An operating loss of ($134M) [D3].", DOSSIER);
  assert.deepEqual([plain(loss.segments), loss.warnings], ["An operating loss of ($134M).", []], "accounting parentheses still state a loss");
});

test("a label figure counts only beside its unit's words, an aside qualifies only the figure right before it, an absence binds to its own phrase, and bare adjacent tags each show their value", () => {
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [companyRead([], {
      insiders: ok([{ insider_name: "Jensen Huang", insider_role: "President and CEO", transaction_date: "2026-06-15", transaction_type: "sell", shares: "100000", price: "180", value: "18000000", source_id: FILED_SOURCE }]),
      holders: ok([{ filer_name: "Vanguard Group", shares: "2094900000", value_usd: "378000000000", filing_period: "2026-06-30", filing_date: "2026-08-14", source_id: FILED_SOURCE }]),
      perf: ok({
        chart_blocks: [],
        figures: [{ metric: "Last close", period: "the Aug 31, 2026 session", value: "$178.40", quantity: { kind: "amount", value: 178.4 }, series_ref: "e3333333-3333-4333-8333-333333333333", source_ids: [PERF_SOURCE] }],
        gap: null,
        one_year: null,
      }),
    })],
  });
  const id = (label: string) => [...dossier.entries.values()].find((entry) => entry.kind !== "claim" && entry.label === label)!.id;
  const vanguard = id("Vanguard Group: 2.09B shares");
  const trade = id("Jensen Huang (President and CEO) sold 100,000 shares at $180");
  const close = id("Last close");
  const read = (markdown: string) => {
    const resolved = resolveDossierCitations(markdown, dossier);
    return [plain(resolved.segments), resolved.warnings.map((warning) => [warning.kind, warning.id])] as const;
  };

  assert.deepEqual(read(`Vanguard's position is worth 2.0949B [${vanguard}].`), ["Vanguard's position is worth $378.00B.", [["corrected", vanguard]]], "was: worth 2.0949B, unchecked");
  assert.deepEqual(read(`Vanguard holds 2.0949B shares ($378.00B) [${vanguard}].`), ["Vanguard holds 2.0949B shares ($378.00B).", []]);
  assert.deepEqual(read(`Jensen Huang sold 100k shares at $180 [${trade}].`), ["Jensen Huang sold 100k shares at $180.", []]);
  assert.deepEqual(read(`He sold at $180 per share [${trade}].`), ["He sold at $180 per share.", []]);
  assert.deepEqual(read(`The trade was worth $180 [${trade}].`), ["The trade was worth $18.00M.", [["corrected", trade]]], "a price needs per-share words beside it");
  assert.deepEqual(read(`The transaction was valued at $180 [${trade}].`), ["The transaction was valued at $18.00M.", [["corrected", trade]]], "valued at is a transaction total, not a per-share price");
  assert.deepEqual(read(`Sold 100,000 shares valued at $180 [${trade}].`), ["Sold 100,000 shares valued at $18.00M.", [["corrected", trade]]], "valued at after a trade verb is still a transaction total");
  assert.deepEqual(read(`Sold 100,000 shares in a transaction estimated at $17M [${trade}].`), ["Sold 100,000 shares in a transaction estimated at $18.00M.", [["corrected", trade]]], "estimated at is a transaction total, not a per-share price");
  assert.deepEqual(read(`Sold 100,000 shares at $200 [${trade}].`), ["Sold 100,000 shares at $180.00.", [["corrected", trade]]], "wrong direct per-share price corrects to the per-share figure");
  assert.deepEqual(read(`He sold at $200 per share [${trade}].`), ["He sold at $180.00 per share.", [["corrected", trade]]], "wrong per-share price corrects to the per-share figure, not the transaction total");
  assert.deepEqual(read(`Vanguard holds 1.80B shares [${vanguard}].`), ["Vanguard holds 2.09B shares.", [["corrected", vanguard]]], "share-count correction does not duplicate shares");

  assert.deepEqual(read(`Vanguard reported 2.09B shares, but position value was ($378.00B) [${vanguard}].`),
    ["Vanguard reported 2.09B shares, but position value was $378.00B.", [["corrected", vanguard]]], "was: ($378.00B), unchecked");

  assert.deepEqual(read(`With forecasts unavailable, the last close: [${close}].`), ["With forecasts unavailable, the last close: $178.40.", []], "was: the last close:.");
  assert.deepEqual(read(`FCF is unavailable, per the filing [${close}].`), ["FCF is unavailable, per the filing.", []], "an attribution after a comma does not cancel an absence phrase");
  assert.deepEqual(read(`FCF is unavailable, per the August 31, 2026 filing [${close}].`), ["FCF is unavailable, per the August 31, 2026 filing.", []], "a comma inside a date does not hide an absence phrase");
  assert.deepEqual(read(`whose FCF grew at least 7.99% a year: [${close}].`), ["whose FCF grew at least 7.99% a year: $178.40.", []], "a bare tag after a colon does not overwrite an earlier hurdle");

  const colonAttr = resolveDossierCitations("Revenue was $71.4B (source: FY2026 filing) [F1].", DOSSIER);
  assert.deepEqual([plain(colonAttr.segments), colonAttr.warnings.map((w) => [w.kind, w.id])], ["Revenue was {$62.10B} (source: FY2026 filing).", [["corrected", "F1"]]]);
  const absentAfterComma = resolveDossierCitations("Revenue reached $62.1B, gross profit: unavailable [F2].", DOSSIER);
  assert.deepEqual([plain(absentAfterComma.segments), absentAfterComma.warnings], ["Revenue reached $62.1B, gross profit: unavailable.", []]);
  const wrongWithAbsence = resolveDossierCitations("Revenue of $71.4B was not reported by segment [F1].", DOSSIER);
  assert.deepEqual([plain(wrongWithAbsence.segments), wrongWithAbsence.warnings.map((w) => [w.kind, w.id])], ["Revenue of {$62.10B} was not reported by segment.", [["corrected", "F1"]]]);
  const rightWithAbsence = resolveDossierCitations("Revenue of $62.1B was not reported by segment [F1].", DOSSIER);
  assert.deepEqual([plain(rightWithAbsence.segments), rightWithAbsence.warnings], ["Revenue of {$62.1B} was not reported by segment.", []]);

  const bare = resolveDossierCitations("Revenue and gross profit: [F1] [F2].", DOSSIER);
  assert.deepEqual([plain(bare.segments), bare.warnings], ["Revenue and gross profit: {$62.10B} {$46.20B}.", []], "was: {$62.10B}.");
  assert.deepEqual(bare.provenance_fact_refs, [FACT_ID, OTHER_FACT]);
  const reordered = resolveDossierCitations("Values: [F1] [F2,F1].", DOSSIER);
  assert.deepEqual([plain(reordered.segments), reordered.warnings], ["Values: {$62.10B} {$46.20B}.", []]);
});

test("scaled non-dollar counts match expanded plain counts in inline claim checks, without blurring dollar amounts (#840)", () => {
  const scaledClaim: DossierEntry = {
    kind: "claim", id: "C20", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID,
    category: "business.customers", ...base, period: "10-K", published_at: null, text: "We serve 10 million customers worldwide.",
  };
  const plainClaim: DossierEntry = {
    kind: "claim", id: "C21", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID,
    category: "business.customers", ...base, period: "10-K", published_at: null, text: "We serve 10,000,000 customers worldwide.",
  };
  const dollarClaim: DossierEntry = {
    kind: "claim", id: "C22", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID,
    category: "risk.factor", ...base, period: "10-K", published_at: null, text: "We recorded $10 million in restructuring charges.",
  };
  const custom: TurnDossier = {
    as_of: DOSSIER.as_of, companies: [], chart_blocks: [],
    entries: new Map([...DOSSIER.entries, [scaledClaim.id, scaledClaim], [plainClaim.id, plainClaim], [dollarClaim.id, dollarClaim]]),
  };

  const expanded = resolveDossierCitations("It serves 10,000,000 customers [C20].", custom);
  assert.deepEqual(expanded.warnings, []);
  assert.deepEqual(expanded.claim_refs, [CLAIM_ID]);

  const compressed = resolveDossierCitations("It serves 10 million customers [C21].", custom);
  assert.deepEqual(compressed.warnings, []);
  assert.deepEqual(compressed.claim_refs, [CLAIM_ID]);

  const wrongCount = resolveDossierCitations("It serves 1,000,000 customers [C20].", custom);
  assert.deepEqual(wrongCount.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C20"]]);
  assert.deepEqual(wrongCount.claim_refs, []);

  const dollarToCount = resolveDossierCitations("It serves 10,000,000 customers [C22].", custom);
  assert.deepEqual(dollarToCount.warnings.map((w) => [w.kind, w.id]), [["unsealable", "C22"]]);
  assert.deepEqual(dollarToCount.claim_refs, []);

  // Currency word paraphrases, ranges, adjacent counts, and calendar years keep matching cleanly.
  const wordDollarClaim: DossierEntry = {
    kind: "claim", id: "C23", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID,
    category: "risk.factor", ...base, period: "10-K", published_at: null, text: "Export controls led to approximately 800 million dollars in charges.",
  };
  const usdRangeClaim: DossierEntry = {
    kind: "claim", id: "C24", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID,
    category: "risk.factor", ...base, period: "20-F", published_at: null, text: "Charges were USD 10 million to 20 million and 500 employees were affected.",
  };
  const trailingDollarRangeClaim: DossierEntry = {
    kind: "claim", id: "C25", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID,
    category: "risk.factor", ...base, period: "10-K", published_at: null, text: "Charges were 800 million to 900 million dollars.",
  };
  const roundingPlainClaim: DossierEntry = {
    kind: "claim", id: "C26", claim_id: CLAIM_ID, source_id: CLAIM_SRC, document_id: DOC_ID,
    category: "business.customers", ...base, period: "10-K", published_at: null, text: "We serve 10,400,000 customers worldwide.",
  };
  const extended: TurnDossier = {
    as_of: DOSSIER.as_of, companies: [], chart_blocks: [],
    entries: new Map([
      ...custom.entries,
      [wordDollarClaim.id, wordDollarClaim],
      [usdRangeClaim.id, usdRangeClaim],
      [trailingDollarRangeClaim.id, trailingDollarRangeClaim],
      [roundingPlainClaim.id, roundingPlainClaim],
    ]),
  };

  assert.deepEqual(resolveDossierCitations("Charges were 10 million dollars [C22].", extended).warnings, []);
  assert.deepEqual(resolveDossierCitations("Charges were 10 million USD [C22].", extended).warnings, []);
  assert.deepEqual(resolveDossierCitations("Export controls cost $800M in charges [C23].", extended).warnings, []);
  assert.deepEqual(resolveDossierCitations("Charges reached $20M and 500 employees were affected [C24].", extended).warnings, []);
  assert.deepEqual(resolveDossierCitations("Charges started at $800M — 2025 guidance remains intact [C25].", extended).warnings, []);
  assert.deepEqual(resolveDossierCitations("It serves 10 million customers [C26].", extended).warnings, []);
  assert.deepEqual(resolveDossierCitations("It serves 10.4 million customers [C26].", extended).warnings, []);
  assert.deepEqual(resolveDossierCitations("It serves 10,400,000 customers [C20].", extended).warnings.map((w) => [w.kind, w.id]), [["unsealable", "C20"]]);
});

test("same_unit corrections mark material drift separately from tiny rounding slips", () => {
  const multiple: DossierEntry = {
    kind: "derived", id: "D9", ...base, label: "EV / FCF", period: "FY2026",
    value_text: "20.00x", numeric_value: "20", unit: "multiple", formula: "EV / FCF",
    primary_fact_id: null, operand_fact_ids: [], source_ids: [SRC], bindings: [],
  };
  const pct = (id: string, label: string, value: string): DossierEntry => ({
    kind: "derived", id, ...base, label, period: "FY2026", value_text: `${value}%`, numeric_value: value, unit: "percent", formula: "reported",
    primary_fact_id: null, operand_fact_ids: [], source_ids: [SRC], bindings: [],
  });
  const extra = [multiple, pct("D10", "Revenue growth", "-5"), pct("D11", "Buyback yield", "0.4")];
  const custom: TurnDossier = { ...DOSSIER, entries: new Map([...DOSSIER.entries, ...extra.map((entry) => [entry.id, entry] as const)]) };
  const fig = (markdown: string) => resolveDossierCitations(markdown, custom).figures[0]!;

  // Tiny rounding slips stay benign (same_unit, material not true).
  assert.deepEqual([fig("Revenue was $62.5B [F1].").correction, Boolean(fig("Revenue was $62.5B [F1].").material)], ["same_unit", false]);
  // 74.3% for 74.396% is off by no more than one unit of its last printed decimal.
  assert.deepEqual([fig("Gross margin was 74.3% [D1].").correction, Boolean(fig("Gross margin was 74.3% [D1].").material)], ["same_unit", false]);
  // A figure written without its entry's sign states the same size: the chip shows the sign.
  assert.deepEqual([fig("Operating loss was $134M [D3].").correction, Boolean(fig("Operating loss was $134M [D3].").material)], ["same_unit", false]);
  assert.deepEqual([fig("Revenue fell 5% [D10].").correction, Boolean(fig("Revenue fell 5% [D10].").material)], ["same_unit", false]);
  assert.deepEqual([fig("Multiple was 20.5x [D9].").correction, Boolean(fig("Multiple was 20.5x [D9].").material)], ["same_unit", false]);

  // Material same_unit drift (>5% amount, a percent past one unit of its last printed decimal, >1x or >5% multiple) is marked material.
  assert.deepEqual([fig("Revenue was $71.4B [F1].").correction, fig("Revenue was $71.4B [F1].").material], ["same_unit", true]);
  assert.deepEqual([fig("Gross margin was 45% [D1].").correction, fig("Gross margin was 45% [D1].").material], ["same_unit", true]);
  assert.deepEqual([fig("Multiple was 25.0x [D9].").correction, fig("Multiple was 25.0x [D9].").material], ["same_unit", true]);
  // A percent's tolerance comes from its printed decimals, not a fixed 1 pp: 1.2% for 0.4% and 74.9% for 74.396% are material.
  assert.deepEqual([fig("Buyback yield was 1.2% [D11].").correction, fig("Buyback yield was 1.2% [D11].").material], ["same_unit", true]);
  assert.deepEqual([fig("Gross margin was 74.9% [D1].").correction, fig("Gross margin was 74.9% [D1].").material], ["same_unit", true]);
  assert.deepEqual([fig("Revenue was $71.4B in Q4 FY2026 [F1].").correction, fig("Revenue was $71.4B in Q4 FY2026 [F1].").material], ["same_unit", true]);
});

test("materialDrifts fails each figure whose size drifted materially from its entry in the entry's unit", () => {
  const pct = (id: string, label: string, value: string): DossierEntry => ({
    kind: "derived", id, ...base, label, period: "FY2026", value_text: `${value}%`, numeric_value: value, unit: "percent", formula: "reported",
    primary_fact_id: null, operand_fact_ids: [], source_ids: [SRC], bindings: [],
  });
  const extra = [pct("D11", "Buyback yield", "0.4"), pct("D12", "Gross margin", "74.30")];
  const custom: TurnDossier = { ...DOSSIER, entries: new Map([...DOSSIER.entries, ...extra.map((entry) => [entry.id, entry] as const)]) };
  const drifts = (markdown: string) => materialDrifts(markdown, resolveDossierCitations(markdown, custom), custom);
  const kinds = (markdown: string) => drifts(markdown).map((failure) => [failure.kind, failure.figure]);

  assert.deepEqual(kinds("Operating loss was $134M [D3]."), [], "a figure that differs only in sign states the same size; the chip shows the sign");
  assert.deepEqual(kinds("Gross margin was 74.3% [D12]."), [], "74.3% states a 74.30% entry");
  assert.deepEqual(kinds("Gross margin was 74.9% [D12]."), [["material_figure_mismatch", "74.9%"]], "past one unit of its last printed decimal, a percent drifts materially");
  assert.deepEqual(kinds("Buyback yield was 1.2% [D11]."), [["material_figure_mismatch", "1.2%"]], "1.2% for 0.4% is no rounding slip");
  assert.deepEqual(kinds("Revenue was 71.4% [F1]."), [], "a unit change is the prose audit's to fail");
  assert.deepEqual(drifts("Gross margin was 74.9% [D12].").map((failure) => failure.detail), [`74.9% [D12] is ${base.issuer_id}'s Gross margin (FY2026), 74.30%; wrote 74.9%, which differs materially.`]);
});
