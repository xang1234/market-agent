# w2i1 corpus diff: every real input whose reading changed, per fix

Expected files: `services/evidence/test/reader-corpus/ten-k-section-readings.txt` (sec-10k-sections.ts)
and `services/evidence/test/reader-corpus/filing-text-search-readings.txt` (filing-text-search.ts),
recorded first on e346412a4's code (commit 217b9dee9) over the four sec-10k fixtures (aapl, mcd, mu, nvda).
Footnote offsets are in the filing's text, so a section move alone shifts no footnote line.

## Finding 2: NVIDIA Item 8 opened on Item 15's index (aafe1b208)

```diff
-nvda analyst 8 251857..351319 "Report of Independent Registered Public Accounting Firm (PCAOB ID: 238 ) 49 Consolidated Statements of Income for the ye" ... "ents in Part IV, Item 15 of this Annual Report on Form 10-K for additional information. (4) Represents sales returns. 81"
+nvda analyst 8 252944..351319 "Report of Independent Registered Public Accounting Firm To the Board of Directors and Shareholders of NVIDIA Corporation" ... "ents in Part IV, Item 15 of this Annual Report on Form 10-K for additional information. (4) Represents sales returns. 81"
```

No other section or footnote line moved. Taking the last Item 8 heading and the longest statements span were not shipped:
nvda is the only fixture read this way, and with the index row skipped either choice gives the same span.

## Finding 3: McDonald's revenue disaggregation read the deferred tax table (a2e03b5c5)

```diff
-mcd footnote revenue_disaggregation note null 245776..246520 "assets 91 187 Other 25 437 Total deferred tax liabilities 5,237 5,405 Lease liability ( 3,615 ) ( 3,292 ) Intangible assets ( 3,582 ) ( 3,495 ) Property and equipment ( 488 ) ( 469 ) Deferred foreign tax credits ( 69 ) ( 50 ) Employee benefit plans ( 168 ) ( 168 ) Deferred revenue ( 141 ) ( 113 ) Operating loss carryforwards ( 197 ) ( 
-mcd footnote revenue_disaggregation note null 184653..185397 "depreciation and amortization ( 21,049 ) ( 18,882 ) Net property and equipment 28,241 25,295 Total assets $ 59,515 $ 55,182 LIABILITIES AND SHAREHOLDERS' EQUITY (DEFICIT) Current liabilities Accounts payable $ 1,149 $ 1,029 Lease liability 694 636 Income taxes 250 361 Other taxes 247 224 Accrued interest 533 482 Accrued payroll and oth
+mcd footnote revenue_disaggregation note null 228491..229238 "McDonald's has elected to allocate consideration in the franchise contract among lease and non-lease components in the same manner that it has historically: rental income (lease), royalty income (non-lease) and initial fee income (non-lease). This disaggregation and presentation of revenue is based on the nature, amount, timing and cer
```

(quotes cut at 400 characters here; the expected file holds them whole). No other fixture's topics moved:
aapl's "Note 2 - Revenue" still reads its deferred-revenue passage, since note-only anchors still count inside a note the heading names.

The case-insensitive and split "NOTE 9" / "DEBT" note headings were not shipped: all real numbered notes in the
fixtures are Title Case in one block (aapl "Note 10 - Debt", mu "Note 9. Debt", nvda "Note 11 - Debt"; mcd's are
unnumbered), so the rule moves no real reading.

## Finding 4: 10-Q Part II Item 2 and Item 6 long titles (c7712f6fb)

No reading moved. No 10-Q is in the repo's fixtures, so this fix has no real-input corpus line (synthetic-only, unit test only).

## Finding 5: non-finite maxResults / contextChars (77f09250a)

No reading moved; input validation, not a prose rule.
