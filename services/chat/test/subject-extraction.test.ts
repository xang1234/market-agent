import assert from "node:assert/strict";
import test from "node:test";

import { extractSubjectMentions, subjectMentionsIn } from "../src/subject-extraction.ts";

test("a bare ticker is one mention", () => {
  assert.deepEqual(extractSubjectMentions("MU"), ["MU"]);
  assert.deepEqual(extractSubjectMentions("  AAPL "), ["AAPL"]);
});

test("a conversational message yields the embedded ticker", () => {
  assert.deepEqual(extractSubjectMentions("tell me about MU"), ["MU"]);
});

test("every ticker is returned once, in the order written", () => {
  assert.deepEqual(extractSubjectMentions("compare SNDK and AXTI"), ["SNDK", "AXTI"]);
  assert.deepEqual(extractSubjectMentions("NVDA vs AMD vs NVDA"), ["NVDA", "AMD"]);
});

test("lowercase words and finance acronyms are not treated as tickers", () => {
  // Tickers are written in caps; matching 'is'/'a' against single-letter tickers
  // would mis-ground the turn, and EPS/FY never name a company.
  assert.deepEqual(extractSubjectMentions("what is a good stock?"), []);
  assert.deepEqual(extractSubjectMentions("tell me about mu"), []);
  assert.deepEqual(extractSubjectMentions("EPS for AAPL in FY2023"), ["AAPL"]);
});

test("empty or whitespace input yields no mentions", () => {
  assert.deepEqual(extractSubjectMentions(""), []);
  assert.deepEqual(extractSubjectMentions("   "), []);
  assert.deepEqual(extractSubjectMentions(null), []);
  assert.deepEqual(extractSubjectMentions(undefined), []);
});

test("a benchmark index is not a company mention (#206)", () => {
  assert.deepEqual(extractSubjectMentions("Compare NVDA and AMD YTD against the S&P 500"), ["NVDA", "AMD"]);
  assert.deepEqual(extractSubjectMentions("How did AAPL do vs the s&p?"), ["AAPL"]);
});

test("no benchmark name, in any case, is a company mention (#206)", () => {
  assert.deepEqual(extractSubjectMentions("Compare NVDA against DOW JONES"), ["NVDA"]);
  assert.deepEqual(extractSubjectMentions("NVDA vs the NASDAQ-100 and RUSSELL 2000"), ["NVDA"]);
  // Dow Inc. named on its own is still a company.
  assert.deepEqual(extractSubjectMentions("Compare NVDA and DOW"), ["NVDA", "DOW"]);
});

test("an SEC form is not a ticker (#852)", () => {
  assert.deepEqual(
    extractSubjectMentions("Break down META's revenue by segment and flag any recent 8-K or earnings catalysts."),
    ["META"],
  );
  for (const form of ["8-K", "10-K", "10-Q", "6-K", "20-F", "40-F", "S-1", "S-8", "F-1", "13F", "13F-HR", "SC 13D", "13G", "DEF 14A", "8-K/A", "10-Ks", "Form 10-K", "Form 4", "Forms 3"]) {
    assert.deepEqual(subjectMentionsIn(`Compare AAPL's latest ${form} filings`), [{ text: "AAPL", name: false }], form);
  }
});

test("a one-letter ticker written as one still is one (#852)", () => {
  assert.deepEqual(extractSubjectMentions("Compare F and GM"), ["F", "GM"]);
  assert.deepEqual(extractSubjectMentions("Analyze K"), ["K"]);
  assert.deepEqual(extractSubjectMentions("Compare V and MA"), ["V", "MA"]);
  assert.deepEqual(extractSubjectMentions("Did K file its 10-K?"), ["K"]);
  assert.deepEqual(subjectMentionsIn("How is Q2 looking?"), []);
});

test("a name is written with its possessive dropped (#852)", () => {
  assert.deepEqual(
    subjectMentionsIn("How durable are Costco's margins and earnings quality, and what would break the bull case?"),
    [{ text: "Costco", name: true }],
  );
  assert.deepEqual(
    subjectMentionsIn("How does JPMorgan's profitability and valuation look right now?"),
    [{ text: "JPMorgan", name: true }],
  );
});
