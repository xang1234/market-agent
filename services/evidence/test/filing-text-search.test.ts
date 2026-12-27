import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  diffRiskFactors,
  extractFootnoteTopics,
  FOOTNOTE_TOPICS,
  searchFilingPassages,
  type FootnoteTopic,
} from "../src/filing-text-search.ts";
import { tenKAnalystSections, type FilingSection, type TenKAnalystItem } from "../src/sec-10k-sections.ts";

const fixture = (ticker: string) => readFileSync(new URL(`./fixtures/sec-10k/${ticker}.htm`, import.meta.url), "utf8");

test("searchFilingPassages returns exact verbatim slices and ranks tight multi-term proximity above scattered single-term mentions", () => {
  const filler = "General corporate operations continued across regional offices during the fiscal period. ".repeat(12);
  const scattered =
    "Our customer base spans cloud providers and enterprises worldwide. " +
    filler +
    "Revenue grew across multiple product families during the fourth quarter.";
  const filler2 = "Capital expenditures were funded primarily through operating cash flows and existing liquidity. ".repeat(12);
  const tightMatch =
    "Remaining performance obligations represent contracted revenue not yet recognized, totaling $18.4 billion, of which 62% is expected to be recognized as revenue over the next twelve months.";

  const text = `${scattered}\n\n${filler2}\n\n${tightMatch}`;
  const results = searchFilingPassages({
    text,
    query: "remaining performance obligations contracted revenue",
    section: "Item 7",
    maxResults: 3,
    contextChars: 350,
  });

  assert.ok(results.length >= 1);
  for (const match of results) {
    assert.equal(match.section, "Item 7");
    assert.ok(match.startOffset >= 0 && match.endOffset > match.startOffset && match.endOffset <= text.length);
    assert.equal(match.quote, text.slice(match.startOffset, match.endOffset), "quote must equal exact text slice");
    assert.ok(match.score > 0);
  }

  // Top hit must capture the tight cluster with remaining performance obligations
  assert.ok(results[0]!.quote.includes("Remaining performance obligations"));
  assert.ok(results[0]!.quote.includes("$18.4 billion"));
  assert.ok(results[0]!.matchedTerms.includes("remaining"));
  assert.ok(results[0]!.matchedTerms.includes("obligations"));

  // Non-overlapping guarantee across all returned passages
  for (let i = 0; i < results.length; i++) {
    for (let j = i + 1; j < results.length; j++) {
      const a = results[i]!;
      const b = results[j]!;
      assert.ok(a.endOffset <= b.startOffset || b.endOffset <= a.startOffset, "returned passages must not overlap");
    }
  }
});

test("searchFilingPassages works on real blockText-formatted 10-K MD&A sections without newlines and handles empty queries", () => {
  const aaplSections = tenKAnalystSections(fixture("aapl"));
  const mda = aaplSections["7"] as FilingSection<TenKAnalystItem>;

  const results = searchFilingPassages({
    text: mda.text,
    query: "gross margin products services percentage",
    section: "10-K Item 7",
    maxResults: 4,
    contextChars: 500,
  });

  assert.ok(results.length > 0 && results.length <= 4);
  for (const match of results) {
    assert.equal(match.quote, mda.text.slice(match.startOffset, match.endOffset));
    assert.ok(match.quote.length <= 750);
    assert.ok(match.matchedTerms.length >= 2);
  }

  assert.deepEqual(searchFilingPassages({ text: mda.text, query: "   " }), []);
  assert.deepEqual(searchFilingPassages({ text: "", query: "gross margin" }), []);
  assert.deepEqual(searchFilingPassages({ text: mda.text, query: "xylophonequasarblorgon999" }), []);
});

test("extractFootnoteTopics locates all 8 canonical pod footnote topics with exact verbatim offsets and omits absent topics", () => {
  const syntheticItem8 = [
    "Consolidated Balance Sheets as of December 31, 2025. Goodwill $4,200. Long-term debt $8,500.",
    "Notes to Consolidated Financial Statements",
    "Note 1 - Summary of Significant Accounting Policies. We prepare consolidated financial statements in accordance with U.S. GAAP.",
    "Note 2 - Revenue Recognition and Disaggregation. Disaggregated revenue by product category and geography totaled $24.6 billion. Remaining performance obligations and deferred revenue contract liabilities were $3.1 billion at year-end.",
    "Note 3 - Business Combinations and Goodwill. In May 2025, we completed the acquisition of Acme Silicon for $1.8 billion in cash. The preliminary purchase price allocation recorded $1.1 billion of goodwill and $420 million of acquired intangible assets, with no goodwill impairment.",
    "Note 4 - Leases. We lease data center facilities and corporate offices under non-cancelable operating leases. Operating lease right-of-use assets were $940 million and total operating lease liabilities were $1,015 million, with a weighted-average remaining lease term of 6.4 years and weighted-average discount rate of 4.6%.",
    "Note 5 - Debt. As of December 31, 2025, we had $8.5 billion of senior unsecured notes outstanding. Future principal maturities of long-term debt are $1.0 billion in 2026, $1.5 billion in 2027, $2.0 billion in 2028, and $4.0 billion thereafter.",
    "Note 6 - Share-Based Compensation. Stock-based compensation expense recognized for restricted stock units and performance stock units under our 2020 Equity Incentive Plan was $1,420 million, with $2,850 million of unrecognized compensation cost remaining.",
    "Note 7 - Income Taxes. The provision for income taxes was $1,680 million, representing an effective tax rate of 16.4%. Gross deferred tax assets were $1,920 million net of a valuation allowance of $310 million, and unrecognized tax benefits were $440 million.",
    "Note 8 - Commitments and Contingencies. We are defending putative securities class action lawsuits and patent infringement litigation. Management believes reasonably possible losses in excess of accrued litigation reserves are immaterial.",
    "Note 9 - Segment Information and Customer Concentration. One cloud hyperscaler customer accounted for 18% of total revenue and two major customers represented 14% and 11% of accounts receivable as of year-end.",
  ].join("\n\n");

  const located = extractFootnoteTopics(syntheticItem8);
  const foundTopics = new Set<FootnoteTopic>(located.map((entry) => entry.topic));
  assert.deepEqual([...foundTopics].sort((a, b) => a.localeCompare(b)), [...FOOTNOTE_TOPICS].sort((a, b) => a.localeCompare(b)));

  for (const entry of located) {
    assert.equal(entry.quote, syntheticItem8.slice(entry.startOffset, entry.endOffset), `verbatim quote for ${entry.topic}`);
    assert.ok(entry.startOffset >= syntheticItem8.indexOf("Notes to Consolidated Financial Statements"), `${entry.topic} comes from Notes, not primary balance sheet`);
  }

  const byTopic = new Map(located.map((e) => [e.topic, e]));
  assert.ok(byTopic.get("debt_maturities")!.quote.includes("Future principal maturities"));
  assert.ok(byTopic.get("leases")!.quote.includes("Operating lease right-of-use assets"));
  assert.ok(byTopic.get("revenue_disaggregation")!.quote.includes("Disaggregated revenue"));
  assert.ok(byTopic.get("customer_concentration")!.quote.includes("18% of total revenue"));
  assert.ok(byTopic.get("contingencies_litigation")!.quote.includes("patent infringement litigation"));
  assert.ok(byTopic.get("acquisitions_goodwill")!.quote.includes("acquisition of Acme Silicon"));
  assert.ok(byTopic.get("stock_compensation")!.quote.includes("Stock-based compensation expense"));
  assert.ok(byTopic.get("income_taxes")!.quote.includes("effective tax rate of 16.4%"));

  // Partial footnote snippet mentioning ONLY debt should NOT fabricate other topics
  const debtOnly = "Notes to Consolidated Financial Statements\n\nNote 4 - Debt. Scheduled maturities of senior notes are $500 million due in 2027 and $750 million due in 2029.";
  const partial = extractFootnoteTopics(debtOnly);
  assert.deepEqual(partial.map((p) => p.topic), ["debt_maturities"]);
  assert.equal(partial[0]!.quote, debtOnly.slice(partial[0]!.startOffset, partial[0]!.endOffset));
});

test("extractFootnoteTopics extracts verbatim footnote passages from real SEC 10-K filings (nvda.htm and mu.htm)", () => {
  for (const ticker of ["nvda", "mu"] as const) {
    const item8 = tenKAnalystSections(fixture(ticker))["8"] as FilingSection<TenKAnalystItem>;
    const topics = extractFootnoteTopics(item8.text, { blockStarts: item8.edges });
    const topicSet = new Set(topics.map((t) => t.topic));

    assert.ok(topicSet.has("debt_maturities"), `${ticker} has debt_maturities`);
    assert.ok(topicSet.has("income_taxes"), `${ticker} has income_taxes`);
    assert.ok(topicSet.has("stock_compensation"), `${ticker} has stock_compensation`);
    assert.ok(topicSet.has("contingencies_litigation"), `${ticker} has contingencies_litigation`);
    assert.ok(topics.length >= 6, `${ticker} locates at least 6 canonical pod footnote topics (got ${topics.length})`);

    for (const hit of topics) {
      assert.equal(hit.quote, item8.text.slice(hit.startOffset, hit.endOffset), `${ticker} ${hit.topic} quote is exact slice`);
      assert.ok(hit.quote.length >= 60, `${ticker} ${hit.topic} quote has substantive content`);
      assert.ok(hit.noteHeading === null || /^Note \d{1,2}\s*[-.]\s*\S.{0,110}$/.test(hit.noteHeading), `${ticker} ${hit.topic} heading ${hit.noteHeading}`);
    }
  }
});

test("diffRiskFactors detects added, removed, materiallyChanged, and unchanged paragraphs without pairing unrelated boilerplate", () => {
  const prior = [
    "ITEM 1A. RISK FACTORS",
    "We depend on third-party semiconductor foundries in Taiwan to manufacture substantially all of our advanced processors, and geopolitical tensions or natural disasters could disrupt wafer supply.",
    "Our revolving credit agreement requires us to maintain minimum unrestricted liquidity of $250 million and a maximum leverage ratio of 3.5x.",
    "Lingering COVID-19 pandemic office closures and public health restrictions could adversely affect our business, operating results, and financial condition.",
    "Cybersecurity breaches, ransomware attacks, or unauthorized access to our internal networks could compromise proprietary designs and expose us to liability.",
  ].join("\n\n");

  const current = [
    "Item 1A. Risk Factors",
    "We depend on third-party semiconductor foundries in Taiwan to manufacture substantially all of our advanced processors, and geopolitical tensions or natural disasters could disrupt wafer supply.",
    "Our revolving credit agreement requires us to maintain minimum unrestricted liquidity of $600 million and a maximum leverage ratio of 2.75x, and prohibits share repurchases during any covenant cure period.",
    "Cybersecurity breaches, ransomware attacks, or unauthorized access to our internal networks could compromise proprietary designs and expose us to liability.",
    "Newly enacted U.S. export license requirements on artificial intelligence accelerators sold into China and the Middle East could adversely affect our business, operating results, and financial condition.",
  ].join("\n\n");

  const diff = diffRiskFactors(prior, current);

  assert.equal(diff.unchangedCount, 2, "Taiwan foundry and Cybersecurity paragraphs are unchanged");
  assert.equal(diff.removed.length, 1, "COVID-19 risk paragraph was removed");
  assert.ok(diff.removed[0]!.text.includes("COVID-19 pandemic"));
  assert.equal(diff.removed[0]!.text, prior.slice(diff.removed[0]!.startOffset, diff.removed[0]!.endOffset));

  assert.equal(diff.added.length, 1, "New AI export license risk paragraph was added (not paired with COVID-19 boilerplate)");
  assert.ok(diff.added[0]!.text.includes("export license requirements"));
  assert.equal(diff.added[0]!.text, current.slice(diff.added[0]!.startOffset, diff.added[0]!.endOffset));

  assert.equal(diff.materiallyChanged.length, 1, "Credit agreement covenant paragraph materially changed");
  const changed = diff.materiallyChanged[0]!;
  assert.ok(changed.prior.text.includes("$250 million"));
  assert.ok(changed.current.text.includes("$600 million"));
  assert.equal(changed.prior.text, prior.slice(changed.prior.startOffset, changed.prior.endOffset));
  assert.equal(changed.current.text, current.slice(changed.current.startOffset, changed.current.endOffset));
  assert.ok(changed.similarity > 0.3 && changed.similarity < 1);
  assert.ok(changed.addedTerms.includes("600") || changed.addedTerms.includes("repurchases"));
  assert.ok(changed.removedTerms.includes("250"));

  assert.equal(diff.unchangedCount + diff.removed.length + diff.materiallyChanged.length, 4);
  assert.equal(diff.unchangedCount + diff.added.length + diff.materiallyChanged.length, 4);
});

test("diffRiskFactors remains shift-invariant on single-line blockText risk sections without newlines", () => {
  const s1 = "We rely on sole-source optical component suppliers in Asia for high-speed transceiver assemblies.";
  const s2 = "Customer capital expenditure pauses in cloud data centers could reduce near-term demand for our switches.";
  const s3Prior = "Our senior credit facility limits total secured leverage to 3.0x trailing twelve-month EBITDA.";
  const s3Curr = "Our senior credit facility limits total secured leverage to 2.25x trailing twelve-month EBITDA and restricts cash dividends.";
  const sNew = "Newly proposed semiconductor import tariffs could increase component landed costs across North America.";

  const priorSingleLine = `ITEM 1A. RISK FACTORS ${s1} ${s2} ${s3Prior}`;
  const currentSingleLine = `Item 1A. Risk Factors ${sNew} ${s1} ${s3Curr}`;

  const diff = diffRiskFactors(priorSingleLine, currentSingleLine);
  assert.equal(diff.unchangedCount, 1);
  assert.equal(diff.added.length, 1);
  assert.equal(diff.added[0]!.text, sNew);
  assert.equal(diff.added[0]!.text, currentSingleLine.slice(diff.added[0]!.startOffset, diff.added[0]!.endOffset));
  assert.equal(diff.removed.length, 1);
  assert.equal(diff.removed[0]!.text, s2);
  assert.equal(diff.removed[0]!.text, priorSingleLine.slice(diff.removed[0]!.startOffset, diff.removed[0]!.endOffset));
  assert.equal(diff.materiallyChanged.length, 1);
  assert.equal(diff.materiallyChanged[0]!.prior.text, s3Prior);
  assert.equal(diff.materiallyChanged[0]!.current.text, s3Curr);
});

test("searchFilingPassages breaks a score tie toward the earlier passage, the same on every call", () => {
  const passage = "Our revolving credit facility matures in 2029 and carries a commitment fee.";
  const filler = "Store traffic rose in every region as new formats opened. ".repeat(20);
  // Each passage sits between the same filler, so the two windows score alike.
  const text = `${filler}${passage} ${filler}${passage} ${filler}`;
  const input = { text, query: "revolving credit facility matures", maxResults: 2, contextChars: 150 };
  const results = searchFilingPassages(input);
  assert.equal(results.length, 2);
  assert.equal(results[0]!.score, results[1]!.score);
  assert.equal(results[0]!.quote.includes(passage) && results[1]!.quote.includes(passage), true);
  assert.ok(results[0]!.startOffset < text.indexOf(passage, filler.length + passage.length));
  assert.ok(results[1]!.startOffset > results[0]!.endOffset);
  assert.deepEqual(searchFilingPassages(input), results);
});

test("extractFootnoteTopics takes a note heading only from a block of its own, not from a sentence that cites the note", () => {
  const blocks = [
    "Notes to Consolidated Financial Statements",
    "Note 4 - Income Taxes",
    "The provision for income taxes was $900 million, an effective tax rate of 15.2%. See Note 5 - Debt for interest expense.",
    "Note 5 - Debt",
    "Future principal maturities of long-term debt are $1.0 billion in 2026 and $2.0 billion thereafter.",
  ];
  const text = blocks.join(" ");
  const blockStarts = blocks.map((_, n) => blocks.slice(0, n).join(" ").length + (n === 0 ? 0 : 1));
  const topics = extractFootnoteTopics(text, { blockStarts });
  assert.deepEqual(topics.map(({ topic, noteHeading }) => [topic, noteHeading]), [["debt_maturities", "Note 5 - Debt"], ["income_taxes", "Note 4 - Income Taxes"]]);
  for (const hit of topics) assert.equal(hit.quote, text.slice(hit.startOffset, hit.endOffset));
});

test("diffRiskFactors reads a section with block edges paragraph by paragraph, though its text is one line", () => {
  const block = (sentences: string[]) => sentences.join(" ");
  const supply = block(["We depend on a single foundry in Taiwan for our advanced processors.", "A disruption there would halt our shipments for months."]);
  const exportRule = block(["Export rules limit our accelerator sales into China.", "New license requirements could widen those limits."]);
  const debtPrior = block(["Our credit agreement caps leverage at 3.5x.", "A breach would let lenders accelerate our notes."]);
  const debtCurrent = block(["Our credit agreement caps leverage at 2.75x.", "A breach would let lenders accelerate our notes."]);
  const section = (paragraphs: string[]) => {
    const all = ["Item 1A. Risk Factors", ...paragraphs];
    return { text: all.join(" "), edges: all.map((_, n) => all.slice(0, n).join(" ").length + (n === 0 ? 0 : 1)) };
  };
  const prior = section([supply, debtPrior]);
  const current = section([exportRule, supply, debtCurrent]);
  const diff = diffRiskFactors(prior, current);
  assert.equal(diff.unchangedCount, 1);
  assert.deepEqual(diff.added.map((p) => p.text), [exportRule]);
  assert.deepEqual(diff.removed, []);
  assert.deepEqual(diff.materiallyChanged.map((c) => [c.prior.text, c.current.text]), [[debtPrior, debtCurrent]]);
  assert.equal(diff.added[0]!.text, current.text.slice(diff.added[0]!.startOffset, diff.added[0]!.endOffset));
});

test("extractFootnoteTopics reads a customer's share printed with a spaced percent sign, and no customer concentration from the credit-risk policy alone", () => {
  const policy = "Note 1 - Summary of Significant Accounting Policies\n\nFinancial instruments that potentially subject us to concentration of credit risk consist of cash equivalents and trade receivables. We perform ongoing credit evaluations of customers.";
  assert.deepEqual(extractFootnoteTopics(policy).filter(({ topic }) => topic === "customer_concentration"), []);

  const text = `${policy}\n\nNote 20 - Certain Concentrations\n\nRevenue from one customer was 17 % of total revenue for 2025, and no other customer accounted for 10 % or more.`;
  const [hit] = extractFootnoteTopics(text).filter(({ topic }) => topic === "customer_concentration");
  assert.equal(hit?.noteHeading, "Note 20 - Certain Concentrations");
  assert.ok(hit.quote.includes("17 % of total revenue"));
  assert.equal(hit.quote, text.slice(hit.startOffset, hit.endOffset));
});

test("extractFootnoteTopics reads McDonald's revenue disaggregation from its franchise note, never from the deferred tax table's \"Deferred revenue\" row", () => {
  // mcd.htm heads its notes without numbers, so every topic is read from all of Item 8.
  const item8 = tenKAnalystSections(fixture("mcd"))["8"] as FilingSection<TenKAnalystItem>;
  const revenue = extractFootnoteTopics(item8.text, { blockStarts: item8.edges, maxPassagesPerTopic: 3 }).filter((match) => match.topic === "revenue_disaggregation");
  assert.ok(revenue.length > 0);
  assert.match(revenue[0]!.quote, /This disaggregation and presentation of revenue/);
  for (const match of revenue) assert.doesNotMatch(match.quote, /deferred tax (?:assets|liabilities)/i, match.quote.slice(0, 120));
});

test("a non-finite maxResults, contextChars or maxPassagesPerTopic reads as its default", () => {
  const text = tenKAnalystSections(fixture("aapl"))["7"] as FilingSection<TenKAnalystItem>;
  const query = "gross margin foreign currency";
  const byDefault = searchFilingPassages({ text: text.text, query });
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(searchFilingPassages({ text: text.text, query, maxResults: bad, contextChars: bad }), byDefault, String(bad));
  }
  const item8 = tenKAnalystSections(fixture("aapl"))["8"] as FilingSection<TenKAnalystItem>;
  assert.deepEqual(
    extractFootnoteTopics(item8.text, { blockStarts: item8.edges, maxPassagesPerTopic: Number.NaN, contextChars: Number.NaN }),
    extractFootnoteTopics(item8.text, { blockStarts: item8.edges }),
  );
});

test("extractFootnoteTopics reads a topic with no numbered note from the section an unnumbered heading names (#974)", () => {
  const read = (ticker: "mcd" | "mu") => {
    const item8 = tenKAnalystSections(fixture(ticker))["8"] as FilingSection<TenKAnalystItem>;
    return extractFootnoteTopics(item8.text, { blockStarts: item8.edges, maxPassagesPerTopic: 3 });
  };
  // McDonald's "Contingencies" note, not the lease note before it or the tax note's "reasonably possible".
  const contingencies = read("mcd").filter((match) => match.topic === "contingencies_litigation");
  assert.ok(contingencies.length > 0);
  for (const match of contingencies) {
    assert.match(match.quote, /^Contingencies In the ordinary course of business/);
    assert.doesNotMatch(match.quote, /lease liability|unrecognized tax benefits/);
  }
  // Micron's Note 1 "Goodwill" policy, not the Financial Instruments paragraph before it.
  const goodwill = read("mu").filter((match) => match.topic === "acquisitions_goodwill");
  assert.ok(goodwill.length > 0);
  for (const match of goodwill) assert.doesNotMatch(match.quote, /Financial Instruments|Cash equivalents/);
  assert.match(goodwill[0]!.quote, /^Goodwill We perform an annual impairment assessment for goodwill/);
});
