import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { tenKAnalystSections, tenKSections, tenQSections, type TenKSection } from "../src/sec-10k-sections.ts";
import { verifyStatement } from "../src/sec-earnings-release-extraction.ts";

const fixture = (ticker: string) => readFileSync(new URL(`./fixtures/sec-10k/${ticker}.htm`, import.meta.url), "utf8");

for (const [ticker, business, risks] of [
  ["nvda", "Item 1. Business Our Company NVIDIA pioneered", "Item 1A. Risk Factors The following risk factors"],
  ["mu", "ITEM 1. BUSINESS Overview We are a global leader", "ITEM 1A. RISK FACTORS In addition to the factors"],
  ["aapl", "Item 1. Business Company Background The Company", "Item 1A. Risk Factors The following summarizes"],
] as const) {
  test(`${ticker}.htm: Item 1 and Item 1A open with their headings, past the table of contents`, () => {
    const sections = tenKSections(fixture(ticker));
    const item1 = sections["1"] as TenKSection;
    const item1a = sections["1A"] as TenKSection;
    assert.equal(item1.text.slice(0, business.length), business);
    assert.equal(item1a.text.slice(0, risks.length), risks);
    assert.ok(!item1.text.includes(risks), "Item 1 ends where Item 1A starts");
    assert.ok(!/Item 1B\. Unresolved Staff Comments None/i.test(item1a.text), "Item 1A ends where Item 1B starts");
  });
}

test("a 10-K with Item 1A removed returns section_not_found for 1A, and Item 1 still", () => {
  const html = fixture("mu");
  const cut = (heading: string) => html.lastIndexOf("<div", html.indexOf(heading));
  const without1a = html.slice(0, cut("ITEM 1A. RISK FACTORS")) + html.slice(cut("ITEM 1B. UNRESOLVED"));
  const sections = tenKSections(without1a);
  assert.deepEqual(sections["1A"], { type: "1A", error: "section_not_found" });
  assert.equal((sections["1"] as TenKSection).text.slice(0, 16), "ITEM 1. BUSINESS");
});

test("a heading reads through a word markup split, and Item 1 may be the Description of Business", () => {
  const body = "<div>We make things that people use every day in many places.</div>".repeat(30);
  const html = [
    "<div>Item 1. Business 1</div><div>Item 1A. Risk Factors 9</div><div>Item 2. Properties 20</div>",
    `<div>Item 1. <span>Description of B</span><span>usiness</span>.</div>${body}`,
    `<div>ITEM 1A. R<span>ISK FACTORS</span></div>${body}`,
    `<div>Item 2. Properties</div>${body}`,
  ].join("");
  const sections = tenKSections(html);
  assert.equal((sections["1"] as TenKSection).text.slice(0, 34), "Item 1. Description of B usiness .");
  assert.equal((sections["1A"] as TenKSection).text.slice(0, 22), "ITEM 1A. R ISK FACTORS");
  assert.ok(!(sections["1A"] as TenKSection).text.includes("Properties"));
});

test("an item ends at the next heading however its title is cased, and at Item 2 when Item 1B is absent", () => {
  const body = "<div>We make things that people use every day in many places.</div>".repeat(30);
  for (const next of ["Item 1B. unresolved staff comments", "ITEM 1B: UNRESOLVED STAFF COMMENTS", "Item 1B.unresolved staff comments", "Item 2. properties", "ITEM 2 - PROPERTIES", "Item 6. [Reserved]"]) {
    const sections = tenKSections(`<div>Item 1. Business</div>${body}<div>Item 1a. risk factors</div>${body}<div>${next}</div>${body}`);
    const item1 = sections["1"] as TenKSection;
    const item1a = sections["1A"] as TenKSection;
    assert.ok(!item1.text.includes("risk factors"), `Item 1 ends at a lower-case 1A heading, before ${next}`);
    assert.equal(item1a.text.slice(0, 22), "Item 1a. risk factors ", next);
    assert.ok(!item1a.text.includes(next), `Item 1A ends at ${next}`);
  }
});

test("an ltem typo, as 1-800-Flowers' 10-K writes Item 1A, still heads an item", () => {
  const body = "<div>We make things that people use every day in many places.</div>".repeat(30);
  const sections = tenKSections(`<div>Item 1. Business</div>${body}<div>ltem 1A. Risk Factors</div>${body}<div>Item 1B. Unresolved Staff Comments</div>`);
  assert.equal((sections["1A"] as TenKSection).text.slice(0, 21), "ltem 1A. Risk Factors");
  assert.ok(!(sections["1"] as TenKSection).text.includes("Risk Factors"));
});

test("a paragraph that opens by citing an item is no heading", () => {
  const body = "<div>We make things that people use every day in many places.</div>".repeat(30);
  const sections = tenKSections(`<div>Item 1A. Risk Factors</div>${body}<div>Item 7 of this report discusses these risks further.</div>${body}<div>Item 1B. Unresolved Staff Comments</div>`);
  assert.ok((sections["1A"] as TenKSection).text.includes("Item 7 of this report"));
});

test("a combined Items 1 and 2 heading opens Item 1", () => {
  const body = "<div>We make things that people use every day in many places.</div>".repeat(30);
  for (const heading of ["Items 1 and 2. Business and Properties", "ITEMS 1 AND 2. BUSINESS AND PROPERTIES", "Items 1 & 2. Business", "Items 1 And 2. Business And Properties"]) {
    const sections = tenKSections(`<div>${heading}</div>${body}<div>Item 1A. Risk Factors</div>${body}`);
    assert.equal((sections["1"] as TenKSection).text.slice(0, heading.length), heading, heading);
  }
});

test("an HTML list item, whose bullet the browser draws, reads as a bulleted block", () => {
  const body = "<div>We make things that people use every day in many places.</div>".repeat(30);
  const sections = tenKSections(`<div>Item 1. Business</div><p>Our competitors include:<ul><li>suppliers of GPUs, such as AMD;</li></ul></p>${body}<div>Item 1A. Risk Factors</div>${body}`);
  const item1 = sections["1"] as TenKSection;
  const at = item1.text.indexOf("• suppliers of GPUs, such as AMD;");
  assert.ok(at > 0 && item1.edges.has(at), "the item starts its own block, after a paragraph it sits inside");
});

const paragraphs = (tag: string, n: number) =>
  Array.from({ length: n }, (_, i) => `<p>${tag} paragraph ${i}: we make things that people use every day in many places.</p>`).join("");

test("a smaller reporting company's omitted Item 1A is not found, though Item 7 opens by citing it", () => {
  for (const cite of ["Item 1A. Risk Factors and forward-looking statements are described above.", "Item 1A. Risk Factors, above, describes forward-looking risks."]) {
    const html = [
      `<div>Item 1. Business</div>${paragraphs("business", 30)}`,
      "<div>Item 1A. Risk Factors</div><p>Not required for smaller reporting companies.</p>",
      "<div>Item 1B. Unresolved Staff Comments</div><p>None.</p>",
      `<div>Item 7. Management's Discussion and Analysis</div><p>${cite}</p>${paragraphs("liquidity", 30)}`,
      "<div>Item 8. Financial Statements</div>",
    ].join("");
    assert.deepEqual(tenKSections(html)["1A"], { type: "1A", error: "section_not_found" }, cite);
  }
});

test("a page header that repeats the item's heading stays inside the item", () => {
  for (const header of ["Item 1A. Risk Factors (continued)", "Item 1A. Risk Factors"]) {
    const pages = [1, 2, 3].map((page) => `<div>${header}</div>${paragraphs(`page ${page}`, 25)}`).join("");
    const html = `<div>Item 1. Business</div>${paragraphs("business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("page 0", 25)}${pages}<div>Item 1B. Unresolved Staff Comments</div>`;
    const item1a = tenKSections(html)["1A"] as TenKSection;
    assert.ok(item1a.text.startsWith("Item 1A. Risk Factors page 0 paragraph 0"), header);
    assert.ok(item1a.text.endsWith("page 3 paragraph 24: we make things that people use every day in many places."), header);
  }
});

test("a paragraph that opens with an item's title and runs on cites the item, so the section continues", () => {
  const html = [
    `<div>Item 1. Business</div>${paragraphs("early", 15)}<p>Item 1A. Risk Factors describes the risks we face in more detail.</p>${paragraphs("competition", 15)}`,
    `<div>Item 1A. Risk Factors</div>${paragraphs("supply", 15)}<p>Item 7. Management's Discussion and Analysis describes our liquidity in more detail.</p>${paragraphs("demand", 15)}`,
    "<div>Item 1B. Unresolved Staff Comments</div>",
  ].join("");
  const sections = tenKSections(html);
  assert.ok((sections["1"] as TenKSection).text.endsWith("competition paragraph 14: we make things that people use every day in many places."));
  assert.ok((sections["1A"] as TenKSection).text.endsWith("demand paragraph 14: we make things that people use every day in many places."));
});

test("a heading that shares its block with PART I opens the item at its label", () => {
  const html = `<div>Item 1. Business 3</div><div>Item 1A. Risk Factors 9</div><p><b>PART I</b> <b>ITEM 1. BUSINESS</b></p>${paragraphs("business", 30)}<p><b>ITEM 1A. RISK FACTORS</b></p>${paragraphs("risk", 30)}`;
  assert.equal((tenKSections(html)["1"] as TenKSection).text.slice(0, 36), "ITEM 1. BUSINESS business paragraph ");
});

test("a table of contents in one block is no Item 1 when the real heading follows it", () => {
  const html = `<p>Item 1. Business 3 Item 1A. Risk Factors 9 Item 2. Properties 21</p><div>PART I</div><div>Item 1. Business</div>${paragraphs("business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 30)}`;
  assert.equal((tenKSections(html)["1"] as TenKSection).text.slice(0, 26), "Item 1. Business business ");
});

test("a title split by markup still heads the next item, so the one before it ends", () => {
  const html = `<div>Item 1A. Risk Factors</div>${paragraphs("risk", 30)}<div>Item 7A. Quantitative and Qualitat<span>ive</span> Disclosures About Market Risk.</div>${paragraphs("rates", 30)}`;
  assert.ok(!(tenKSections(html)["1A"] as TenKSection).text.includes("rates paragraph"));
});

test("a paragraph that cites a lettered item by number is no heading", () => {
  for (const cite of ["Item 1A of this report discusses the risks of our business.", "Item 1A, Risk Factors, of this report describes the risks we face."]) {
    const html = `<div>Item 1. Business</div>${paragraphs("early", 15)}<p>${cite}</p>${paragraphs("late", 15)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 20)}`;
    const sections = tenKSections(html);
    assert.ok((sections["1"] as TenKSection).text.endsWith("late paragraph 14: we make things that people use every day in many places."), cite);
    assert.equal((sections["1A"] as TenKSection).text.slice(0, 26), "Item 1A. Risk Factors risk", cite);
  }
});

test("a short lower-case title heads the next item, so the one before it ends", () => {
  for (const next of ["Item 1B. unresolved staff comments", "Item 2. properties"]) {
    const sections = tenKSections(`<div>Item 1A. Risk Factors</div>${paragraphs("risk", 30)}<div>${next}</div>${paragraphs("after", 5)}`);
    assert.ok(!(sections["1A"] as TenKSection).text.includes("after paragraph"), next);
  }
});

const tenK = (heading1a: string, heading1b: string, heading1c = "<div>Item 1C. Cybersecurity</div>") =>
  `<div>Item 1. Business</div>${paragraphs("business", 25)}${heading1a}${paragraphs("risk", 25)}${heading1b}${paragraphs("unresolved", 3)}` +
  `${heading1c}${paragraphs("cyber", 25)}<div>Item 2. Properties</div>${paragraphs("property", 25)}`;

test("a title in sentence case heads its item", () => {
  const cybersecurity = "<div>Item 1C. Cybersecurity risk management and strategy</div>";
  for (const [heading1b, lastParagraph] of [["<div>Item 1B. Unresolved staff comments</div>", "risk paragraph 24"], ["", "unresolved paragraph 2"]]) {
    const item1a = tenKSections(tenK("<div>Item 1A. Risk factors</div>", heading1b, cybersecurity))["1A"] as TenKSection;
    assert.ok(item1a.text.startsWith("Item 1A. Risk factors risk paragraph 0"));
    assert.ok(item1a.text.endsWith(`${lastParagraph}: we make things that people use every day in many places.`), `Item 1A ends at ${heading1b || cybersecurity}`);
  }
});

test("a heading whose label and title sit in two table cells heads its item", () => {
  const sections = tenKSections(tenK("<table><tr><td>Item 1A.</td><td>Risk Factors</td></tr></table>", "<div>Item 1B. Unresolved Staff Comments</div>"));
  assert.ok(!(sections["1"] as TenKSection).text.includes("risk paragraph"));
  assert.equal((sections["1A"] as TenKSection).text.slice(0, 26), "Item 1A. Risk Factors risk");
});

test("a heading that a sentence follows in its own block heads the item", () => {
  for (const heading1b of ["<p>Item 1B. Unresolved Staff Comments We have no unresolved comments.</p>", "<p>Item 1B. Unresolved Staff Comments None.</p>", "<p>ITEM 1B — UNRESOLVED STAFF COMMENTS</p>"]) {
    const item1a = tenKSections(tenK("<p>Item 1A. Risk Factors Investing in our stock involves risk.</p>", heading1b))["1A"] as TenKSection;
    assert.ok(item1a.text.startsWith("Item 1A. Risk Factors Investing in our stock"), heading1b);
    assert.ok(!item1a.text.includes("unresolved paragraph"), `Item 1A ends at ${heading1b}`);
  }
});

test("a sentence that cites an item's title and goes on past it is no heading", () => {
  for (const cite of [
    "Item 1A. Risk Factors, of this report, describes the risks we face.",
    "Item 1A. Risk Factors (below) describes the risks we face.",
    "Item 1A. Risk Factors; see the risks we face.",
    "Item 1A. Risk Factors — discusses the risks we face.",
  ]) {
    const html = `<div>Item 1. Business</div>${paragraphs("early", 15)}<p>${cite}</p>${paragraphs("late", 15)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 25)}<div>Item 1B. Unresolved Staff Comments</div>`;
    const sections = tenKSections(html);
    assert.ok((sections["1"] as TenKSection).text.endsWith("late paragraph 14: we make things that people use every day in many places."), cite);
    assert.equal((sections["1A"] as TenKSection).text.slice(0, 26), "Item 1A. Risk Factors risk", cite);
  }
});

test("a sentence that names an item but not its title is no heading", () => {
  for (const cite of ["Item 7 for details", "Item 8 and the notes", "Item 1A of this report"]) {
    const html = `<div>Item 1. Business</div>${paragraphs("early", 15)}<p>${cite}</p>${paragraphs("late", 15)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 25)}`;
    assert.ok((tenKSections(html)["1"] as TenKSection).text.endsWith("late paragraph 14: we make things that people use every day in many places."), cite);
  }
});

test("a label split by markup still heads its item", () => {
  for (const [heading, opening] of [["Item 1<span>A</span>. Risk Factors", "Item 1 A . Risk Factors risk"], ["It<span>em</span> 1A. Risk Factors", "It em 1A. Risk Factors risk"]]) {
    const sections = tenKSections(tenK(`<div>${heading}</div>`, "<div>Item 1B. Unresolved Staff Comments</div>"));
    assert.ok(!(sections["1"] as TenKSection).text.includes("risk paragraph"), `Item 1 ends at ${heading}`);
    assert.equal((sections["1A"] as TenKSection).text.slice(0, opening.length), opening);
  }
});

test("mcd.htm: a 10-K in its annual report's order heads Risk Factors by title, and labels it only in the cross-reference index", () => {
  const sections = tenKSections(fixture("mcd"));
  const item1a = sections["1A"] as TenKSection;
  assert.equal(item1a.text.slice(0, 70), "RISK FACTORS Cautionary Statement Regarding Forward-Looking Statements");
  assert.ok(item1a.text.endsWith("McDonald's Corporation 2025 Annual Report 33"), "Item 1A ends where Cybersecurity starts");
  assert.deepEqual(sections["1"], { type: "1", error: "section_not_found" });
});

const annualReportOrder = (risks: string, afterRisks: string) => [
  "<div>Table of Contents</div><table><tr><td>Business</td><td>3</td></tr><tr><td>Risk Factors</td><td>9</td></tr><tr><td>Legal Proceedings</td><td>21</td></tr></table>",
  `<div>BUSINESS</div>${paragraphs("business", 30)}`,
  `${risks}${paragraphs("risk", 30)}`,
  `${afterRisks}${paragraphs("legal", 30)}`,
  "<div>Form 10-K Cross-Reference Index</div><table><tr><td>Item 1</td><td>Business</td><td>Page 3</td></tr><tr><td>Item 1A</td><td>Risk Factors</td><td>Page 9</td></tr></table>",
].join("");

test("a 10-K that labels its items only in a cross-reference index is read by their titles", () => {
  const sections = tenKSections(annualReportOrder("<div>Risk Factors</div>", "<div>LEGAL PROCEEDINGS</div>"));
  const item1 = sections["1"] as TenKSection;
  const item1a = sections["1A"] as TenKSection;
  assert.ok(item1.text.startsWith("BUSINESS business paragraph 0"));
  assert.ok(item1.text.endsWith("business paragraph 29: we make things that people use every day in many places."));
  assert.ok(item1a.text.startsWith("Risk Factors risk paragraph 0"));
  assert.ok(item1a.text.endsWith("risk paragraph 29: we make things that people use every day in many places."));
});

test("a title in capitals heads its item when a sentence follows it in its block, and a run-in subheading does not", () => {
  const risks = "<p>RISK FACTORS. The following are certain risk factors that could affect the Company.</p>";
  const subheadings = "<p>Properties. The Company owns or leases its plants.</p><p>Cybersecurity - Increased cybersecurity requirements could hurt us.</p>";
  const html = annualReportOrder(risks, "<p>LEGAL PROCEEDINGS. The Company is a party to several lawsuits.</p>")
    .replace(paragraphs("business", 30), `${paragraphs("business", 3)}${subheadings}${paragraphs("business", 30)}`);
  const sections = tenKSections(html);
  assert.ok((sections["1"] as TenKSection).text.includes("Properties. The Company owns"), "Item 1 runs on past its Properties subheading");
  assert.ok((sections["1"] as TenKSection).text.includes("Cybersecurity - Increased"), "Item 1 runs on past a subheading that runs on");
  assert.ok((sections["1A"] as TenKSection).text.startsWith("RISK FACTORS. The following are certain risk factors"));
  assert.ok(!(sections["1A"] as TenKSection).text.includes("legal paragraph"), "Item 1A ends at LEGAL PROCEEDINGS.");
});

test("a 10-K that labels its items reads no unlabeled title as a heading", () => {
  const html = `<div>Item 1. Business</div>${paragraphs("business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 10)}<div>Legal Proceedings</div>${paragraphs("lawsuit risk", 10)}<div>Item 1B. Unresolved Staff Comments</div>`;
  assert.ok((tenKSections(html)["1A"] as TenKSection).text.includes("lawsuit risk paragraph 9"));
});

test("an unlabeled item that runs on through sections no Form 10-K title names is not found", () => {
  const html = annualReportOrder("<div>RISK FACTORS</div>", `<div>SUSTAINABILITY</div>${paragraphs("sustainability", 3_700)}<div>Legal Proceedings</div>`);
  assert.deepEqual(tenKSections(html)["1A"], { type: "1A", error: "section_not_found" });
});

test("a labeled heading may set its label apart from its title, and close with a note", () => {
  for (const [heading, opening] of [
    ["<span>ITEM 1A.  </span><span>I  </span><span>Risk Factors</span>", "ITEM 1A. I Risk Factors risk"],
    ["Item No. 1A - Risk Factors", "Item No. 1A - Risk Factors risk"],
    ["Item 1A. Risk Factors 2025", "Item 1A. Risk Factors 2025 risk"],
    ["ITEM 1A. RISK FACTORS (dollars in millions, except per share amounts)", "ITEM 1A. RISK FACTORS (dollars in millions, except per share amounts) risk"],
  ]) {
    const sections = tenKSections(tenK(`<div>${heading}</div>`, "<div>Item 1B. Unresolved Staff Comments</div>"));
    assert.ok(!(sections["1"] as TenKSection).text.includes("risk paragraph"), `Item 1 ends at ${heading}`);
    assert.equal((sections["1A"] as TenKSection).text.slice(0, opening.length), opening);
  }
});

test("a contents entry that closes with its page number heads nothing, though a long preface follows it", () => {
  for (const page of [
    "(9)", "(page 9)", "(Pages 9-21)", "(p. 9)", "(pp. 9-21)", "9", "9-21", "........ 9", "Page 9",
    "F-1", "F-1 - F-40", "Page F-1", "(F-1)", "II", "IV", "(IV)", "P. 9", "Pp. 9-21", "<span>F</span>-1",
  ]) {
    const html = [
      `<div>Item 1. Business (3)</div><div>Item 1A. Risk Factors ${page}</div>${paragraphs("preface", 50)}`,
      `<div>Item 1. Business</div>${paragraphs("business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 30)}`,
      "<div>Item 1B. Unresolved Staff Comments</div>",
    ].join("");
    assert.ok((tenKSections(html)["1A"] as TenKSection).text.startsWith("Item 1A. Risk Factors risk paragraph 0"), page);
  }
});

test("a contents table entry with its page number in another cell of its row heads nothing, though a long preface follows it", () => {
  for (const row of [
    "<tr><td>Item 1A.</td><td>Risk Factors</td><td>9</td></tr>",
    "<tr><td><div>Item 1A.</div></td><td><div>Risk Factors</div></td><td><div>&#160;9</div></td><td></td></tr>",
    "<tr><td>Item 1A. Risk Factors</td><td>Page 9</td></tr>",
    "<tr><th>Item 1A.</th><th>Risk Factors</th><th>IV</th></tr>",
    "<tr><td>Item 1A.</td><td>Risk Factors</td><td>(9)</td></tr>",
    "<tr><td>Item 1A.</td><td>Risk Factors</td><td>(F-1)</td></tr>",
    "<tr><td>Item 1A.</td><td>Risk Factors</td><td>(IV)</td></tr>",
    "<tr><td>Item 1A.</td><td>Risk Factors</td><td><span>F</span>-1</td></tr>",
    "<tr><td><h3>Item 1A. Risk Factors</h3></td><td><h3>9</h3></td></tr>",
    "<tr><td><div>Item 1A. Risk Factors</div><td>9</tr>",
  ]) {
    const html = [
      `<table><tr><td>Item 1.</td><td>Business</td><td>3</td></tr>${row}</table>${paragraphs("preface", 50)}`,
      `<div>Item 1. Business</div>${paragraphs("business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 30)}`,
      "<div>Item 1B. Unresolved Staff Comments</div>",
    ].join("");
    assert.ok((tenKSections(html)["1A"] as TenKSection).text.startsWith("Item 1A. Risk Factors risk paragraph 0"), row);
  }
});

test("a heading printed above a page footer's number heads its item, the number in a block or table row of its own", () => {
  for (const heading of [
    "<div>Item 1A. Risk Factors</div><div>12</div>",
    "<table><tr><td>Item 1A.</td><td>Risk Factors</td></tr><tr><td></td><td>12</td></tr></table>",
  ]) {
    const sections = tenKSections(tenK(heading, "<div>Item 1B. Unresolved Staff Comments</div>"));
    assert.ok(!(sections["1"] as TenKSection).text.includes("risk paragraph"), heading);
    assert.ok((sections["1A"] as TenKSection).text.startsWith("Item 1A. Risk Factors 12 risk paragraph 0"), heading);
  }
});

test("a contents table whose rows omit </tr> is read row by row", () => {
  const html = [
    `<table><tr><td>Item 1. Business</td><td>3</td><tr><td>Item 1A. Risk Factors</td><td>9</td></table>${paragraphs("preface", 50)}`,
    `<div>Item 1. Business</div>${paragraphs("business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 30)}`,
    "<div>Item 1B. Unresolved Staff Comments</div>",
  ].join("");
  const sections = tenKSections(html);
  assert.ok((sections["1"] as TenKSection).text.startsWith("Item 1. Business business paragraph 0"));
  assert.ok((sections["1A"] as TenKSection).text.startsWith("Item 1A. Risk Factors risk paragraph 0"));
});

test("headings in a layout table's cell head their items though the cell holds a table or the row ends in a page number, and so do headings after a table that omits </tr>", () => {
  const items = `<div>Item 1. Business</div>${paragraphs("business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("risk", 30)}`;
  for (const html of [
    `<table><tr><td>${items}<table><tr><td>Store count</td><td>42</td></tr></table><div>Item 1B. Unresolved Staff Comments</div></td></tr></table>`,
    `<table><tr><td>Header</td><td>Value</td></table>${items}<table><tr><td>Store count</td><td>12</td></tr></table><div>Item 1B. Unresolved Staff Comments</div>`,
  ]) {
    const sections = tenKSections(html);
    assert.ok((sections["1"] as TenKSection).text.startsWith("Item 1. Business business paragraph 0"), html.slice(0, 40));
    assert.ok((sections["1A"] as TenKSection).text.startsWith("Item 1A. Risk Factors risk paragraph 0"), html.slice(0, 40));
  }
  const page = `<div>Item 1. Business</div>${paragraphs("Business", 30)}<div>Item 1A. Risk Factors</div>${paragraphs("Risk", 30)}`;
  const sections = tenKSections(`<table><tr><td>${page}<div>Item 1B. Unresolved Staff Comments</div></td><td>12</td></tr></table>`);
  assert.ok((sections["1"] as TenKSection).text.startsWith("Item 1. Business Business paragraph 0"));
  assert.ok((sections["1A"] as TenKSection).text.startsWith("Item 1A. Risk Factors Risk paragraph 0"));
});

test("a quote in a table row that is no contents entry starts and ends at its cell, though the row ends in a number", () => {
  const quote = "We operate retail stores across North America and Canada.";
  const row = `<table><tr><td>North America</td><td>${quote}</td><td>125</td></tr></table>`;
  const item1 = tenKSections(tenK(`${row}<div>Item 1A. Risk Factors</div>`, "<div>Item 1B. Unresolved Staff Comments</div>"))["1"] as TenKSection;
  assert.equal(verifyStatement({ quote }, [item1])?.quote, quote);
});

test("6,000 table rows that omit </tr> read about as fast as 6,000 that close it", () => {
  const fastest = (html: string) => Math.min(...[0, 1, 2].map(() => {
    const started = performance.now();
    tenKSections(html);
    return performance.now() - started;
  }));
  const closed = fastest(`<table>${"<tr><td>Region</td><td>12</td></tr>".repeat(6_000)}</table>`);
  const unclosed = fastest(`<table>${"<tr><td>Region</td><td>12</td>".repeat(6_000)}</table>`);
  assert.ok(unclosed < 4 * closed, `unclosed ${Math.round(unclosed)} ms, closed ${Math.round(closed)} ms`);
});

test("tenKAnalystSections reads Items 1, 1A, 7, 7A and 8 of real 10-Ks, Items 1 and 1A as tenKSections reads them", () => {
  for (const ticker of ["aapl", "mu", "nvda"] as const) {
    const html = fixture(ticker);
    const legacy = tenKSections(html);
    const { "1": business, "1A": risks, "7": mdna, "7A": marketRisk, "8": statements } = tenKAnalystSections(html);
    assert.ok(!("error" in business) && !("error" in risks) && !("error" in mdna) && !("error" in marketRisk) && !("error" in statements), ticker);
    assert.equal(business.text, (legacy["1"] as TenKSection).text, `${ticker} Item 1`);
    assert.equal(risks.text, (legacy["1A"] as TenKSection).text, `${ticker} Item 1A`);
    assert.equal(mdna.title, "Management's Discussion and Analysis of Financial Condition and Results of Operations");

    assert.match(mdna.text.slice(0, 120), /^Item 7\.\s*Management's Discussion and Analysis/i, ticker);
    assert.doesNotMatch(mdna.text, /Item 7A\.\s*Quantitative and Qualitative/i, `${ticker} Item 7 stops at Item 7A`);
    assert.match(marketRisk.text.slice(0, 120), /^Item 7A\.\s*Quantitative and Qualitative Disclosures About Market Risk/i, ticker);
    assert.ok(statements.text.length > 40_000, `${ticker} Item 8 holds the statements and notes (${statements.text.length} chars)`);
    assert.match(statements.text, /Note 1\b/i, `${ticker} Item 8 holds the notes`);
    assert.ok(!statements.text.includes("Exhibit Index"), `${ticker} Item 8 stops before the exhibit index`);
    for (const section of [business, risks, mdna, marketRisk, statements]) {
      assert.equal(section.endOffset - section.startOffset, section.text.length, `${ticker} Item ${section.type} span`);
    }
    assert.ok(business.endOffset <= risks.startOffset && risks.endOffset <= mdna.startOffset && mdna.endOffset <= marketRisk.startOffset, `${ticker} items in Form order`);
  }

  // mcd.htm prints its items in its annual report's order, labelled only in a cross-reference index.
  const mcd = tenKAnalystSections(fixture("mcd"));
  assert.ok(!("error" in mcd["7"]) && !("error" in mcd["8"]));
  assert.match(mcd["7"].text.slice(0, 90), /^MANAGEMENT'S DISCUSSION AND ANALYSIS/i);
  assert.match(mcd["8"].text, /DEBT OBLIGATIONS/);
});

test("an Item 8 that points to statements printed under Item 15 is read from the auditor's report to the exhibit index", () => {
  const statements = paragraphs("consolidated statements of income and notes", 12);
  const html = [
    `<p>Item 7. Management's Discussion and Analysis of Financial Condition and Results of Operations</p>${paragraphs("results", 12)}`,
    "<p>Item 8. Financial Statements and Supplementary Data</p><p>The information required by this item is included in Item 15 of this report.</p>",
    "<p>Item 9. Changes in and Disagreements With Accountants on Accounting and Financial Disclosure</p><p>None.</p>",
    `<p>Item 15. Exhibits and Financial Statement Schedules</p><p>Report of Independent Registered Public Accounting Firm</p>${statements}`,
    "<p>Exhibit Index</p><p>3.1 Restated Certificate of Incorporation.</p>",
  ].join("");
  const item8 = tenKAnalystSections(html)["8"];
  assert.ok(!("error" in item8));
  assert.match(item8.text, /^Report of Independent Registered Public Accounting Firm consolidated statements of income and notes paragraph 0/);
  assert.match(item8.text, /notes paragraph 11/);
  assert.ok(!item8.text.includes("Exhibit Index"));
});

test("NVIDIA's Item 8, printed under Item 15, starts at the auditor's report past Item 15's index of the statements", () => {
  // The index row reads "Report of Independent Registered Public Accounting Firm (PCAOB ID: 238 )" with its page, 49, in the next block.
  const item8 = tenKAnalystSections(fixture("nvda"))["8"];
  assert.ok(!("error" in item8));
  assert.match(item8.text.slice(0, 120), /^Report of Independent Registered Public Accounting Firm To the Board of Directors/);
});

test("tenQSections tells Part I Items 1 and 2 from Part II Items 1, 1A and 2, past a contents table", () => {
  const html = [
    "<div>FORM 10-Q TABLE OF CONTENTS</div><table>",
    ...[
      ["PART I. FINANCIAL INFORMATION", ""],
      ["Item 1. Financial Statements (Unaudited)", "3"],
      ["Item 2. Management's Discussion and Analysis of Financial Condition and Results of Operations", "22"],
      ["Item 3. Quantitative and Qualitative Disclosures About Market Risk", "36"],
      ["PART II. OTHER INFORMATION", ""],
      ["Item 1. Legal Proceedings", "38"],
      ["Item 1A. Risk Factors", "39"],
      ["Item 2. Unregistered Sales of Equity Securities and Use of Proceeds", "44"],
    ].map(([title, page]) => `<tr><td>${title}</td><td>${page}</td></tr>`),
    "</table><div>PART I - FINANCIAL INFORMATION</div>",
    `<div>Item 1. Condensed Consolidated Financial Statements (Unaudited)</div>${paragraphs("condensed consolidated balance sheets", 20)}`,
    `<div>Item 2. Management's Discussion and Analysis of Financial Condition and Results of Operations</div>${paragraphs("quarterly revenue discussion", 20)}`,
    "<div>Item 3. Quantitative and Qualitative Disclosures About Market Risk</div><p>There have been no material changes in our market risk exposures.</p>",
    "<div>PART II - OTHER INFORMATION</div>",
    "<div>Item 1. Legal Proceedings</div><p>We are involved in various patent and commercial legal proceedings arising in the ordinary course of business.</p>",
    `<div>Item 1A. Risk Factors</div>${paragraphs("export control risk", 10)}`,
    `<div>Item 2. Unregistered Sales of Equity Securities and Use of Proceeds</div>${paragraphs("share repurchases", 8)}`,
    "<div>SIGNATURES</div><p>Pursuant to the requirements of the Securities Exchange Act of 1934.</p>",
  ].join("");
  const { part1_item2: mdna, part2_item1: legal, part2_item1a: risks } = tenQSections(html);
  assert.ok(!("error" in mdna) && !("error" in legal) && !("error" in risks));
  assert.match(mdna.text, /^Item 2\. Management's Discussion and Analysis .* quarterly revenue discussion paragraph 19: [^:]*\.$/);
  assert.match(legal.text, /^Item 1\. Legal Proceedings We are involved in various patent and commercial legal proceedings arising in the ordinary course of business\.$/);
  assert.match(risks.text, /^Item 1A\. Risk Factors export control risk paragraph 0: .* paragraph 9: [^:]*\.$/);
  assert.equal(risks.title, "Part II, Item 1A. Risk Factors");
});

test("tenQSections ends Part II Item 1A at Item 2 and Item 6 printed in their long titles", () => {
  // Filers print Item 2's title with commas, and Item 6's as Form 10-K's Item 15.
  for (const next of ["Item 2. Unregistered Sales of Equity Securities, Use of Proceeds, and Issuer Purchases of Equity Securities", "Item 6. Exhibits and Financial Statement Schedules"]) {
    const risks = tenQSections(`<div>PART II - OTHER INFORMATION</div><div>Item 1A. Risk Factors</div>${paragraphs("export control risk", 4)}<div>${next}</div>${paragraphs("next item", 4)}`)["part2_item1a"];
    assert.ok(!("error" in risks));
    assert.match(risks.text, /^Item 1A\. Risk Factors export control risk paragraph 0: /, next);
    assert.doesNotMatch(risks.text, /next item/, next);
  }
});

test("tenQSections finds no Part II Item 1 that reads only \"None.\", and no Item 1A the 10-Q omits", () => {
  const sections = tenQSections([
    "<div>PART I</div>",
    `<div>Item 2. Management's Discussion and Analysis of Financial Condition and Results of Operations</div>${paragraphs("mda", 15)}`,
    "<div>PART II</div>",
    "<div>Item 1. Legal Proceedings</div><p>None.</p>",
    "<div>Item 2. Issuer Purchases of Equity Securities</div><p>No shares were repurchased during the third quarter.</p>",
  ].join(""));
  assert.ok(!("error" in sections.part1_item2));
  assert.deepEqual(sections.part2_item1, { type: "part2_item1", error: "section_not_found" });
  assert.deepEqual(sections.part2_item1a, { type: "part2_item1a", error: "section_not_found" });
});
