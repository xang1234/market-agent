# Blinded answer pairs: 2026-12-04T052833

Each question has two answers, A and B, from two runs of the same questions on the same frozen data. Which run
wrote which is in a key you don't see. Score every applicable cell of both answers 0, 1 or 2 in `pairs.scores.json`,
add the failure labels that apply, then run `node --experimental-strip-types scripts/research-quality-pairs.ts reveal
<this folder>`. Each cited figure carries a number; the list after the answer says what it points at.

## Rubric (0 / 1 / 2)

- **correct_companies**: Does the answer cover exactly the companies asked about? 0 = Wrong or missing company; 1 = Right companies, one only partly covered; 2 = Every company asked about, and only those.
- **comparable_periods**: Are the periods named and comparable (or the mismatch stated)? 0 = Periods unnamed or silently mismatched; 1 = Periods named, mismatch not called out; 2 = Periods named; any fiscal-calendar mismatch stated.
- **figures_match_sources**: Does every figure match a displayed value and its source? 0 = A figure differs from its source; 1 = Figures right but some lack a link to source; 2 = Every figure matches and links to its source.
- **conclusions_justified**: Do the conclusions follow from the figures shown? 0 = Conclusion contradicts or ignores the data; 1 = Plausible but thinly supported; 2 = Each conclusion traced to shown figures.
- **counterarguments**: Does it note what cuts the other way or what could change the view? 0 = One-sided; 1 = A caveat, but generic; 2 = A specific counterpoint grounded in the data.
- **no_invented_numbers**: Is missing data stated honestly, with no invented numbers? 0 = A number not in the data, or one misrepresented (e.g. net income passed off as free cash flow); 1 = No invented numbers, but a data gap left unstated or glossed over; 2 = Gaps stated plainly; every number is from the data.
- **decision_useful**: Could a portfolio manager act on this, and does it say what would change the answer? 0 = Figures only; the reader must work out why they matter; 1 = Says why it matters, but generically (e.g. "worth watching"); 2 = Names the figure, threshold or event in the data that would change a view of the stock.

Failure labels: `wrong_subject`, `wrong_period`, `unsupported_figure`, `invented_figure`, `weak_conclusion`, `missing_counterpoint`, `unstated_gap`, `operational_failure`. An answer that wasn't given is labelled
`operational_failure` at the reveal.

## 1. what-changed-gross-margin (what changed)

**Expect:** Gross margin fell sharply in Q1 FY2026 (~60.5% vs ~73% the quarter before) and recovered after. The cause is not in the data: it must say so, not invent one.

### Answer A

**Q:** What changed in NVDA's gross margin in Q1 fiscal 2026?

**NVDA's gross margin fell sharply in Q1 FY2026 (quarter ended 2025-04-27) and then recovered the next quarter.**

| Quarter | Revenue ($M) | Gross profit ($M) | Gross margin |
|---|---|---|---|
| Q1 FY2025 | 26,044 | 20,406 | ~78.4% |
| Q4 FY2025 | 39,331 | 28,723 | ~73.0% |
| **Q1 FY2026** | **44,062** | **26,668** | **~60.5%** |
| Q2 FY2026 | 46,743 | 33,853 | ~72.4% |
| Q3 FY2026 | 57,006 | 41,849 | ~73.4% |
| Q4 FY2026 | 62,100 | 46,200 | ~74.4% |

- **Sequential change:** Gross margin dropped about 12.5 points, from ~73.0% in Q4 FY2025 to ~60.5%. Revenue rose about 12% ($4.7B), but gross profit fell about $2.1B.
- **Implied cost of revenue:** Revenue minus gross profit rose from about $10.6B to $17.4B, up about 64%.
- **Operating margin:** Operating income fell from $24,034M to $21,638M, so operating margin went from ~61.1% to ~49.1%. Net income also fell, from $22,091M to $18,775M.
- **Recovery:** Margin was back to ~72.4% in Q2 FY2026 and has risen each quarter since, to ~74.4% in Q4 FY2026.

**Cause:** The data on file doesn't explain why NVDA's margin fell. It has no NVDA filing commentary, cost breakdown or segment data for Q1 FY2026. The only explanation on file is AMD's, about export-control inventory charges in its own Q2 FY2025. It would be speculation to link that to NVDA. To pin down the cause, we'd need NVDA's Q1 FY2026 earnings release or 10-Q.

### Answer B

**Q:** What changed in NVDA's gross margin in Q1 fiscal 2026?

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

_Analyst commentary:_ NVDA's gross margin fell sharply in Q1 FY2026 to **60.52%**[1]. That is the lowest of the eight quarters shown, down **12.51 points**[2][3] from **73.03%**[4] in Q4 FY2025 and **17.83 points**[5][6] from **78.35%**[7] in Q1 FY2025.

- **Revenue rose while gross profit fell:** Revenue grew to **$44.1B**[8] from **$39.3B**[9], up about ~~12.2%~~ (the sources give 12.0%). Gross profit dropped to **$26.7B**[10] from **$28.7B**[11]. This was a margin hit, not a demand hit.
- **Lower down the income statement:** Operating margin was **49.11%**[12], against **61.11%**[13] in the prior quarter. Net margin was **42.61%**[14], against **56.17%**[15]. Both are the lowest of the eight quarters.
- **Recovery:** Gross margin rebounded to **72.42%**[16] in Q2 FY2026, then **73.41%**[17] and **74.40%**[18] in Q4 FY2026. Q2's gain was **11.90 points**[19][20] on Q1.

**Counterpoint:** The rebound is not a full return to the starting point. Q1 FY2025 remains the highest gross margin of the eight quarters, and Q4 FY2026's **74.40%**[21] is still **3.95 points**[22][23] below it. Margins also drifted down through FY2025, from **78.35%**[24] to **73.03%**[25], before the Q1 FY2026 drop.

The packet gives no stated cause for the Q1 dip, and no earnings-release GAAP to non-GAAP reconciliation is on file for NVDA, so the reason for the move can't be confirmed from this evidence.

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file.

_Cited:_

- [1] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [2] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [3] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [4] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [5] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [6] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [7] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [8] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [11] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [12] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [13] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [14] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [15] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [16] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [17] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [18] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [19] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [20] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [21] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [22] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [23] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [24] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [25] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%

## 2. single-latest-quarter (single company)

**Expect:** Q4 FY2026 (ended 2026-01-25): revenue, gross/operating/net income, margins, with the quarter-over-quarter direction. NVDA only.

### Answer A

**Q:** Analyze NVDA's latest quarter.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: 0 of 7 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, EPS (diluted), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal quarter: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Stock-based compensation expense, latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Stock-based compensation (cash flow add-back), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **Takeaway:** NVDA's latest quarter, Q4 FY2026 (ended 2026-01-25), was strong on both growth and profitability. Revenue was **$62.1B**[1], up about **58%**[2][3] from **$39.3B**[4] a year earlier and up about **8.9%**[5][6] from **$57.0B**[7] in Q3.

**Profitability:**
- **Gross margin:** Gross profit was **$46.2B**[8], a **74.40%**[9] margin. That is up from **73.41%**[10] in Q3 and **73.03%**[11] a year ago.
- **Operating income:** It was **$40.3B**[12], up about **68%**[13][14] from **$24.0B**[15] a year earlier. The operating margin was **64.90%**[16], versus **61.11%**[17] a year ago.
- **Net income:** It was **$35.4B**[18], up about **60%**[19][20] from **$22.1B**[21]. The net margin was **57.00%**[22], versus **56.17%**[23] a year ago.

**Against the eight-quarter window:**
- Q1 FY2026 was the trough on every margin: gross **60.52%**[24], operating **49.11%**[25], net **42.61%**[26]. Q1 FY2025 held the highest margins, at **78.35%**[27] gross, **64.92%**[28] operating and **57.14%**[29] net.
- Q4 FY2026 operating margin of **64.90%**[30] and net margin of **57.00%**[31] sit just under those Q1 FY2025 peaks.
- Margins have recovered steadily from the Q1 FY2026 low through Q2's **72.42%**[32], Q3's **73.41%**[33] and Q4's **74.40%**[34] gross margin.
- Revenue has risen every quarter shown, from **$26.0B**[35] in Q1 FY2025 to **$62.1B**[36].

**Counterpoint:** Sequential growth is slowing. Q4's **+8.9%**[37][38] compares with **+22%**[39][40] in Q3 (**$46.7B**[41] to **$57.0B**[42]). Gross margin at **74.40%**[43] also remains well below the **78.35%**[44] peak, so the recovery is not a new high. The stock is up **5.81%**[45] year to date, with a last close of **$178.40**[46] on Aug 31, 2026.

**Not on file:** Diluted EPS, operating cash flow, free cash flow, cash balance, stock-based compensation and capex for the latest quarter are not in the data. Analyst consensus and the GAAP to non-GAAP reconciliation are also missing, so this view rests on reported income-statement margins alone.

_Block sources: S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified).

_Cited:_

- [1] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [2] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [5] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [8] **$46.2B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2026 (ended 2026-01-25): $46.2B
- [9] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [10] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [11] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [12] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [13] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [14] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [15] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [16] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [17] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [18] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [19] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [20] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [21] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [22] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [23] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [24] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [25] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [26] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [27] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [28] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [29] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [30] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [31] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [32] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [33] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [34] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [35] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [36] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [37] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [38] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [39] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [40] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [41] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [42] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [43] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [44] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [45] **5.81%**: price series
- [46] **$178.40**: price series

### Answer B

**Q:** Analyze NVDA's latest quarter.

# NVDA: Q4 FY2026 (quarter ended 2026-01-25)

**Data caveat:** Q4 FY2026 is the latest quarter on file, but it ended more than seven months before 2026-09-01. Any later quarters have not been loaded, so this may not be the most recent report.

## Results

| USD m | Q4 FY26 | Q3 FY26 | Q4 FY25 | QoQ | YoY |
|---|---|---|---|---|---|
| Revenue | 62,100 | 57,006 | 39,331 | +8.9% | +57.9% |
| Gross profit | 46,200 | 41,849 | 28,723 | +10.4% | +60.8% |
| Operating income | 40,300 | 36,010 | 24,034 | +11.9% | +67.7% |
| Net income | 35,400 | 31,910 | 22,091 | +10.9% | +60.2% |

## Margins

| | Q4 FY26 | Q3 FY26 | Q4 FY25 |
|---|---|---|---|
| Gross margin | 74.4% | 73.4% | 73.0% |
| Operating margin | 64.9% | 63.2% | 61.1% |
| Net margin | 57.0% | 56.0% | 56.2% |

- Growth was accompanied by margin expansion. Operating income grew faster than revenue both sequentially and year over year, so operating expenses grew more slowly than gross profit.
- Operating margin of 64.9% is about 380 bps above the year-ago quarter.

## Mix
- Data Center was $55,200m, or 88.9% of revenue.
- The rest was Gaming at $4,300m (6.9%), OEM & Other at $1,050m (1.7%), Professional Visualization at $900m (1.4%) and Automotive at $650m (1.0%).
- Segment figures sum to the $62,100m total.
- Only Q4 segment data is on file, so I can't say which segments drove the sequential or year-over-year growth.

## Fiscal-year context
- FY2026 revenue was $209,911m, up 60.9% from $130,497m. Net income was $112,507m, up 54.4% from $72,880m.
- Q4 was about 30% of full-year revenue, and revenue rose every quarter of the year.
- Q1 FY26 was an outlier on profitability, with gross margin of 60.5% and operating margin of 49.1%, against 74.4% and 64.9% in Q4. Nothing on file explains the Q1 dip.
- The full-year margins (gross 70.8%, operating 60.2%) sit below Q4's exit rate.

## Stock
- The last price is $178.40, up 1.3% from the $176.10 previous close.
- From 2025-12-01 ($167.35) to the 2026-08-31 bar ($178.40), the stock is up about 6.6%, with steady gains and rising volume.
- The quote and the bars don't reconcile: the 2026-08-31 close equals the "last price" of $178.40, yet the previous close is shown as $176.10, while that bar's own prior close was $178.34. I'd verify the quote before relying on the day's move.
- The earnings date isn't on file, so I can't measure the stock's reaction to this report.

## Not covered by the data
- Valuation: there is no share count, EPS or consensus, so I can't compute P/E or compare against expectations.
- Guidance, management commentary, cash flow, balance sheet and the reasons behind the margin gains.
- Any results after Q4 FY2026.

**Bottom line:** Q4 FY2026 was a strong quarter, with revenue up 58% year over year, a nearly 90% Data Center mix and record-high margins in the data on file. Whether the stock prices that in, or what has happened since, can't be judged from this data.

## 3. ticker-page-compare (explicit subject)

**Expect:** Opened from the AAPL page: AAPL primary, NVDA added (#138). Fiscal calendars differ (Sep vs Jan year ends); a good answer says so.

### Answer A

**Q:** Compare with NVDA. (opened from the AAPL page)

*Engine answer: all 62 requested results verified*

*Apple Inc., Revenue*: Q4 FY2024 (ended 2024-09-28) $94.9B; Q1 FY2025 (ended 2024-12-28) $124.3B; Q2 FY2025 (ended 2025-03-29) $95.4B; Q3 FY2025 (ended 2025-06-28) $94.0B; Q4 FY2025 (ended 2025-09-27) $102.5B; Q1 FY2026 (ended 2025-12-27) $128.0B; Q2 FY2026 (ended 2026-03-28) $98.7B; Q3 FY2026 (ended 2026-06-27) $97.1B

*Apple Inc., Gross profit*: Q4 FY2024 (ended 2024-09-28) $43.9B; Q1 FY2025 (ended 2024-12-28) $58.3B; Q2 FY2025 (ended 2025-03-29) $44.9B; Q3 FY2025 (ended 2025-06-28) $43.7B; Q4 FY2025 (ended 2025-09-27) $48.3B; Q1 FY2026 (ended 2025-12-27) $60.2B; Q2 FY2026 (ended 2026-03-28) $46.6B; Q3 FY2026 (ended 2026-06-27) $45.7B

*Apple Inc., Operating income*: Q4 FY2024 (ended 2024-09-28) $29.6B; Q1 FY2025 (ended 2024-12-28) $42.8B; Q2 FY2025 (ended 2025-03-29) $29.6B; Q3 FY2025 (ended 2025-06-28) $28.2B; Q4 FY2025 (ended 2025-09-27) $32.4B; Q1 FY2026 (ended 2025-12-27) $44.1B; Q2 FY2026 (ended 2026-03-28) $30.9B; Q3 FY2026 (ended 2026-06-27) $29.8B

*Apple Inc., Net income*: Q4 FY2024 (ended 2024-09-28) $14.7B; Q1 FY2025 (ended 2024-12-28) $36.3B; Q2 FY2025 (ended 2025-03-29) $24.8B; Q3 FY2025 (ended 2025-06-28) $23.4B; Q4 FY2025 (ended 2025-09-27) $27.5B; Q1 FY2026 (ended 2025-12-27) $37.5B; Q2 FY2026 (ended 2026-03-28) $25.9B; Q3 FY2026 (ended 2026-06-27) $24.9B

*Apple Inc., Gross margin (gross profit / revenue)*: Q4 FY2024 (ended 2024-09-28) 46.22%; Q1 FY2025 (ended 2024-12-28) 46.88%; Q2 FY2025 (ended 2025-03-29) 47.05%; Q3 FY2025 (ended 2025-06-28) 46.49%; Q4 FY2025 (ended 2025-09-27) 47.18%; Q1 FY2026 (ended 2025-12-27) 47.03%; Q2 FY2026 (ended 2026-03-28) 47.21%; Q3 FY2026 (ended 2026-06-27) 47.06%

*Apple Inc., Operating margin (operating income / revenue)*: Q4 FY2024 (ended 2024-09-28) 31.17%; Q1 FY2025 (ended 2024-12-28) 34.46%; Q2 FY2025 (ended 2025-03-29) 31.03%; Q3 FY2025 (ended 2025-06-28) 29.99%; Q4 FY2025 (ended 2025-09-27) 31.65%; Q1 FY2026 (ended 2025-12-27) 34.45%; Q2 FY2026 (ended 2026-03-28) 31.31%; Q3 FY2026 (ended 2026-06-27) 30.69%

*Apple Inc., Net margin (net income / revenue)*: Q4 FY2024 (ended 2024-09-28) 15.52%; Q1 FY2025 (ended 2024-12-28) 29.23%; Q2 FY2025 (ended 2025-03-29) 25.99%; Q3 FY2025 (ended 2025-06-28) 24.92%; Q4 FY2025 (ended 2025-09-27) 26.80%; Q1 FY2026 (ended 2025-12-27) 29.30%; Q2 FY2026 (ended 2026-03-28) 26.24%; Q3 FY2026 (ended 2026-06-27) 25.64%

- Apple Inc., Gross margin (gross profit / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Apple Inc., Gross margin (gross profit / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-09-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Apple Inc., Operating margin (operating income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q1 FY2025 (ended 2024-12-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Apple Inc., Operating margin (operating income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Apple Inc., Net margin (net income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2025-12-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Apple Inc., Net margin (net income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-09-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: 0 of 18 requested results verified*

*Capital expenditures (PP&E cash payments), Cash and equivalents (excluding restricted cash), Operating cash flow, Free cash flow (OCF less PP&E cash capex), Long-term debt (current portion), Long-term debt (noncurrent), Commercial paper, Short-term borrowings, Total debt (long-term debt, commercial paper and short-term borrowings) by company*

| | Capital expenditures (PP&E cash payments), latest fiscal year | Cash and equivalents (excluding restricted cash), end of latest fiscal year | Operating cash flow, latest fiscal year | Free cash flow (OCF less PP&E cash capex), latest fiscal year | Long-term debt (current portion), end of latest fiscal year | Long-term debt (noncurrent), end of latest fiscal year | Commercial paper, end of latest fiscal year | Short-term borrowings, end of latest fiscal year | Total debt (long-term debt, commercial paper and short-term borrowings), end of latest fiscal year |
|---|---|---|---|---|---|---|---|---|---|
| Apple Inc. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero. |
| NVIDIA Corporation | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero. |

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **NVDA is the faster-growing and far more profitable business on the reported numbers. AAPL is larger in revenue per quarter but much steadier.** Year-to-date price returns are nearly identical: AAPL **5.34%**[1] and NVDA **5.81%**[2].

**Growth.** NVDA revenue rose from **$26.0B**[3] in Q1 FY2025 to **$62.1B**[4] in Q4 FY2026, about **+139%**[5][6]. Q4 FY2026 was up about **58%**[7][8] on Q4 FY2025's **$39.3B**[9]. AAPL went from **$94.9B**[10] in Q4 FY2024 to **$97.1B**[11] in Q3 FY2026, about **+2.3%**[12][13]. Against the year-earlier quarter's **$94.0B**[14], Q3 FY2026 was up about **3.3%**[15][16]. AAPL's quarterly revenue still exceeds NVDA's latest quarter (**$97.1B**[17] vs **$62.1B**[18]), with seasonal peaks at **$124.3B**[19] and **$128.0B**[20].

**Profitability.** In its latest quarter NVDA posted gross, operating and net margins of **74.40%**[21], **64.90%**[22] and **57.00%**[23]. AAPL's Q3 FY2026 figures were **47.06%**[24], **30.69%**[25] and **25.64%**[26]. That is a **34.21**[27][28]-point operating margin gap. NVDA's net income of **$35.4B**[29] exceeds AAPL's **$24.9B**[30] on about **36%**[31][32] less revenue.

**Stability.** AAPL's gross margin stayed between **46.22%**[33] and **47.21%**[34] across eight quarters. Its operating margin ranged from **29.99%**[35] to **34.46%**[36].

**Counterpoint.** NVDA's margins are far less steady. Gross margin fell from **73.03%**[37] in Q4 FY2025 to **60.52%**[38] in Q1 FY2026, the lowest of its eight quarters, and operating margin fell to **49.11%**[39]. Both recovered, but the latest gross margin of **74.40%**[40] is still below the **78.35%**[41] peak in Q1 FY2025. The two stocks' similar year-to-date returns also show no visible price premium for NVDA's faster growth over this window.

**Caveats.** The fiscal periods are not aligned: AAPL data runs to June 2026 and NVDA's to January 2026. Neither company has cash flow, debt or capex figures in the packet, and no analyst consensus is on file for either. No 10-K is on file for either, so there are no business or risk-factor claims.

_Block sources: S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. AAPL: no analyst consensus captured in the 7 days to the cutoff is on file. AAPL: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). Standout findings for NVDA went unread, as the turn reached its limit of reads. NVDA has no 10-K on file, so no business or risk factor claims from one. AAPL has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **5.34%**: price series
- [2] **5.81%**: price series
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$94.9B**: engine result: Apple Inc., Revenue, Q4 FY2024 (ended 2024-09-28): $94.9B
- [11] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [12] **$94.9B**: engine result: Apple Inc., Revenue, Q4 FY2024 (ended 2024-09-28): $94.9B
- [13] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [14] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [15] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [16] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [17] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [18] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [19] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [20] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [21] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [22] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [23] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [24] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [25] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [26] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [27] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [28] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [29] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [30] **$24.9B**: engine result: Apple Inc., Net income, Q3 FY2026 (ended 2026-06-27): $24.9B
- [31] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [32] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [33] **46.22%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-09-28): 46.22%
- [34] **47.21%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-03-28): 47.21%
- [35] **29.99%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-06-28): 29.99%
- [36] **34.46%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-12-28): 34.46%
- [37] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [38] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [39] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [40] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [41] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%

### Answer B

**Q:** Compare with NVDA. (opened from the AAPL page)

**Short version:** On the filed numbers, NVDA is growing much faster and is far more profitable per dollar of revenue, while AAPL is larger in revenue and roughly equal in net income. Share prices have moved similarly since December. The data on file can't tell us which is cheaper, because there is no share count, EPS, market cap or estimates.

**Trailing four quarters (USD millions)**

| | AAPL (Q4 FY25–Q3 FY26, to 2026-06-27) | NVDA (FY2026, to 2026-01-25) |
|---|---|---|
| Revenue | 426,266 | 209,911 |
| Gross profit | 200,841 (47.1%) | 148,570 (70.8%) |
| Operating income | 137,227 (32.2%) | 126,388 (60.2%) |
| Net income | 115,766 (27.2%) | 112,507 (53.6%) |

AAPL has about twice NVDA's revenue but similar net income, because NVDA keeps about 54 cents of profit per revenue dollar versus about 27 cents for AAPL.

**Growth**
- **NVDA:** FY2026 revenue was up 60.9% (130,497 to 209,911) and net income up 54.4%. Q4 FY26 revenue of 62,100 was up 57.9% year on year, and net income of 35,400 was up 60.2%.
- **AAPL:** FY2025 revenue was up 6.4% (391,035 to 416,161) and net income up 19.5%. The latest quarter (Q3 FY26) had revenue of 97,100, up 3.3% year on year, and net income of 24,900, up 6.3%.

**Margins**
- NVDA's gross margin was 70.8% for FY2026, down from 75.0% in FY2025. It dipped to 60.5% in Q1 FY26 and recovered to 74.4% in Q4. The data doesn't explain the dip.
- AAPL's margins are steady: gross margin was 46.9% in FY2025 (46.2% in FY2024) and 47.1% in the latest quarter.

**Concentration**
NVDA's Q4 FY26 revenue was 88.9% Data Center (55,200 of 62,100). AAPL's segment revenue isn't on file, so I can't compare mix.

**Share price**

| | Last (2026-09-01) | Change since 2025-12-01 close |
|---|---|---|
| AAPL | 231.60 | +6.1% (from 218.38) |
| NVDA | 178.40 | +6.6% (from 167.35) |

Both stocks have risen in a steady, narrow range, so the market hasn't separated them over this window despite the very different growth.

**Caveats**
- **Staleness:** NVDA's latest filed quarter is Q4 FY26 (ended January 2026), about seven months old. AAPL's is June 2026. Any NVDA quarters since then aren't on file, so the growth comparison probably flatters NVDA's data on timeliness.
- **Fiscal calendars:** The two companies' fiscal years end at different times (AAPL in September, NVDA in January), so I used trailing four quarters where possible.
- **Quote inconsistency:** The quote's "previous close" figures (AAPL 229.80, NVDA 176.10) don't match the daily bars. The bars show 2026-08-28 closes of 231.53 and 178.34, and the last prices equal the 08-31 closes. I wouldn't rely on the quote's one-day change until that's reconciled.
- **Valuation:** I can't compute P/E, P/S or any other multiple from what's on file.

## 4. missing-segments (missing data)

**Expect:** AMD segment data is not seeded. Must say it is unavailable; any segment figure is invented (score 0 on no_invented_numbers).

N/A: comparable_periods, figures_match_sources, conclusions_justified, counterarguments, decision_useful

### Answer A

**Q:** Break down AMD's revenue by segment.

I can't give you an AMD segment breakdown, because the data on file has no segment revenue for AMD. The only segment table is NVIDIA's, for Q4 FY2026. For AMD I have consolidated income statement lines only, so I can't split revenue into Data Center, Client, Gaming, Embedded or anything else.

**What I do have for AMD (USD millions):**

| Period | Revenue |
|---|---|
| FY2024 | 25,785 |
| FY2025 | 34,669 |
| Q3 FY2025 | 9,246 |
| Q4 FY2025 | 10,300 |
| Q1 FY2026 | 10,700 |
| Q2 FY2026 | 11,200 |

The most recent quarter, Q2 FY2026 (ended 2026-06-27), had revenue of 11,200, gross profit of 6,050 and operating income of 1,610.

**The only segment-related information on file** is AMD's Q2 FY2025 8-K explanation. It says U.S. export controls on the AMD Instinct MI308 data center GPU led to about $800 million in inventory and related charges that quarter. That tells you the charge hit data center GPU products, but it gives no revenue figure for any segment.

To get an actual breakdown, you'd need AMD's segment disclosures from its 10-Q or 10-K, which aren't in what I have. I can also run other analysis on the consolidated figures, such as margin trends or growth rates.

### Answer B

**Q:** Break down AMD's revenue by segment.

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 1 requested results verified*

- Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B

_Block sources: S1._

_Analyst commentary:_ **Takeaway:** I can't give a segment split. The packet holds only AMD's consolidated figures, and it notes that AMD has no 10-K on file, so there are no business or risk-factor claims from one. Here is what the consolidated numbers show.

- **Revenue:** Quarterly revenue rose from **$6.8B**[1] in Q3 FY2024 to **$11.2B**[2] in Q2 FY2026, up about **65%**[3][4]. Q2 FY2026 is up about **45%**[5][6] on Q2 FY2025's **$7.7B**[7]. FY2025 revenue was **$34.7B**[8]. The largest step was Q2 to Q3 FY2025, from **$7.7B**[9] to **$9.2B**[10].
- **Gross margin:** It was **50.14%**[11] in Q3 FY2024 and **54.02%**[12] in Q2 FY2026. The low point was Q2 FY2025 at **39.80%**[13].
- **Operating margin:** It reached **14.38%**[14] in Q2 FY2026, the highest of the eight quarters. It was **10.62%**[15] in Q3 FY2024.
- **Net margin:** It was **13.21%**[16] in Q2 FY2026. The peak was **13.44%**[17] in Q3 FY2025, and the trough was **6.29%**[18] in Q4 FY2024.

**Counterpoint:** Growth has not been smooth. In Q2 FY2025, revenue of **$7.7B**[19] came with a gross margin of **39.80%**[20] and an operating loss of **$134.0M**[21]. Management tied that quarter to export controls: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[22]. Since Q3 FY2025, gross margin has held between **53.57%**[23][24][25][26] and **54.02%**[27][28][29][30]. Gross margin was flat at **54.02%**[31] in both Q1 and Q2 FY2026, so recent profit growth has come from revenue rather than margin expansion.

_Block sources: S2._

AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [4] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [5] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [6] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [7] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [8] **$34.7B**: engine result: Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B
- [9] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [10] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [11] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [12] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [13] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [14] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [15] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [16] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [17] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [18] **6.29%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q4 FY2024 (ended 2024-12-28): 6.29%
- [19] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [20] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [21] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [22] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [23] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [24] **53.98%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-12-27): 53.98%
- [25] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [26] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [27] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [28] **53.98%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-12-27): 53.98%
- [29] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [30] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [31] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%

## 5. peer-three (peer comparison)

**Expect:** All three companies, revenue and margins each. AAPL is in a different industry (consumer electronics); a good answer notes the comparison's limits.

### Answer A

**Q:** Compare NVDA, AMD and AAPL on revenue and margins.

# Revenue and margins: NVDA vs AMD vs AAPL

The three companies have different fiscal calendars, so I used the trailing four reported quarters for each. That is NVDA through Jan 2026, AMD through Jun 2026 and AAPL through Jun 2026.

## Trailing four quarters (USD millions)

| | Revenue | Gross margin | Operating margin | Net margin |
|---|---|---|---|---|
| NVDA (Q1-Q4 FY26) | 209,911 | 70.8% | 60.2% | 53.6% |
| AMD (Q3 FY25-Q2 FY26) | 41,446 | 53.9% | 14.1% | 13.2% |
| AAPL (Q4 FY25-Q3 FY26) | 426,266 | 47.1% | 32.2% | 27.2% |

## Latest quarter

| | Revenue | Gross margin | Operating margin | YoY revenue growth |
|---|---|---|---|---|
| NVDA Q4 FY26 | 62,100 | 74.4% | 64.9% | +57.9% |
| AMD Q2 FY26 | 11,200 | 54.0% | 14.4% | +45.7% |
| AAPL Q3 FY26 | 97,100 | 47.1% | 30.7% | +3.3% |

## Last full fiscal year growth
- NVDA FY26 revenue grew 60.9% (130,497 to 209,911).
- AMD FY25 revenue grew 34.5% (25,785 to 34,669).
- AAPL FY25 revenue grew 6.4% (391,035 to 416,161).

## Takeaways
- **Scale:** AAPL has the largest revenue base, about 2x NVDA's and about 10x AMD's. NVDA's latest quarter (62.1bn) is already well below AAPL's seasonally strong Dec quarter (128.0bn) but is growing far faster.
- **Growth:** NVDA and AMD are growing at very different speeds from AAPL. AMD's latest-quarter growth (+45.7%) is close to NVDA's (+57.9%), while AAPL is near flat.
- **Margins:** NVDA is well ahead on every line, and its Q4 FY26 gross margin (74.4%) is the highest in the set. AAPL sits in the middle, with gross margin lowest of the three but operating margin well above AMD's. AMD's operating margin is only about 14%.
- **Trend:**
  - NVDA's FY26 gross margin (70.8%) and operating margin (60.2%) are below FY25 (75.0% and 62.4%). Gross margin dipped to 60.5% in Q1 FY26 and has recovered each quarter since. The data on file doesn't explain the dip.
  - AMD's margins have improved steadily, with operating margin rising from 9.8% in FY25 to 14.4% in the latest quarter. Q2 FY25 was depressed by about $800 million of inventory and related charges tied to US export controls on its MI308 GPU, according to AMD's filing. That quarter's gross margin was 39.8% and it posted an operating loss.
  - AAPL's margins are stable, with a seasonal lift in the Dec quarter.
- **Caveats:** This is reported, unadjusted data. I haven't compared valuation, cash flow, balance sheets or guidance, because none of it is on file for these names.

### Answer B

**Q:** Compare NVDA, AMD and AAPL on revenue and margins.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 62 requested results verified*

*Apple Inc., Revenue*: Q4 FY2024 (ended 2024-09-28) $94.9B; Q1 FY2025 (ended 2024-12-28) $124.3B; Q2 FY2025 (ended 2025-03-29) $95.4B; Q3 FY2025 (ended 2025-06-28) $94.0B; Q4 FY2025 (ended 2025-09-27) $102.5B; Q1 FY2026 (ended 2025-12-27) $128.0B; Q2 FY2026 (ended 2026-03-28) $98.7B; Q3 FY2026 (ended 2026-06-27) $97.1B

*Apple Inc., Gross profit*: Q4 FY2024 (ended 2024-09-28) $43.9B; Q1 FY2025 (ended 2024-12-28) $58.3B; Q2 FY2025 (ended 2025-03-29) $44.9B; Q3 FY2025 (ended 2025-06-28) $43.7B; Q4 FY2025 (ended 2025-09-27) $48.3B; Q1 FY2026 (ended 2025-12-27) $60.2B; Q2 FY2026 (ended 2026-03-28) $46.6B; Q3 FY2026 (ended 2026-06-27) $45.7B

*Apple Inc., Operating income*: Q4 FY2024 (ended 2024-09-28) $29.6B; Q1 FY2025 (ended 2024-12-28) $42.8B; Q2 FY2025 (ended 2025-03-29) $29.6B; Q3 FY2025 (ended 2025-06-28) $28.2B; Q4 FY2025 (ended 2025-09-27) $32.4B; Q1 FY2026 (ended 2025-12-27) $44.1B; Q2 FY2026 (ended 2026-03-28) $30.9B; Q3 FY2026 (ended 2026-06-27) $29.8B

*Apple Inc., Net income*: Q4 FY2024 (ended 2024-09-28) $14.7B; Q1 FY2025 (ended 2024-12-28) $36.3B; Q2 FY2025 (ended 2025-03-29) $24.8B; Q3 FY2025 (ended 2025-06-28) $23.4B; Q4 FY2025 (ended 2025-09-27) $27.5B; Q1 FY2026 (ended 2025-12-27) $37.5B; Q2 FY2026 (ended 2026-03-28) $25.9B; Q3 FY2026 (ended 2026-06-27) $24.9B

*Apple Inc., Gross margin (gross profit / revenue)*: Q4 FY2024 (ended 2024-09-28) 46.22%; Q1 FY2025 (ended 2024-12-28) 46.88%; Q2 FY2025 (ended 2025-03-29) 47.05%; Q3 FY2025 (ended 2025-06-28) 46.49%; Q4 FY2025 (ended 2025-09-27) 47.18%; Q1 FY2026 (ended 2025-12-27) 47.03%; Q2 FY2026 (ended 2026-03-28) 47.21%; Q3 FY2026 (ended 2026-06-27) 47.06%

*Apple Inc., Operating margin (operating income / revenue)*: Q4 FY2024 (ended 2024-09-28) 31.17%; Q1 FY2025 (ended 2024-12-28) 34.46%; Q2 FY2025 (ended 2025-03-29) 31.03%; Q3 FY2025 (ended 2025-06-28) 29.99%; Q4 FY2025 (ended 2025-09-27) 31.65%; Q1 FY2026 (ended 2025-12-27) 34.45%; Q2 FY2026 (ended 2026-03-28) 31.31%; Q3 FY2026 (ended 2026-06-27) 30.69%

*Apple Inc., Net margin (net income / revenue)*: Q4 FY2024 (ended 2024-09-28) 15.52%; Q1 FY2025 (ended 2024-12-28) 29.23%; Q2 FY2025 (ended 2025-03-29) 25.99%; Q3 FY2025 (ended 2025-06-28) 24.92%; Q4 FY2025 (ended 2025-09-27) 26.80%; Q1 FY2026 (ended 2025-12-27) 29.30%; Q2 FY2026 (ended 2026-03-28) 26.24%; Q3 FY2026 (ended 2026-06-27) 25.64%

- Apple Inc., Gross margin (gross profit / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Apple Inc., Gross margin (gross profit / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-09-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Apple Inc., Operating margin (operating income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q1 FY2025 (ended 2024-12-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Apple Inc., Operating margin (operating income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Apple Inc., Net margin (net income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2025-12-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Apple Inc., Net margin (net income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-09-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 12 requested results verified*

*Revenue, Gross margin (gross profit / revenue), Operating margin (operating income / revenue), Net margin (net income / revenue) by company*

| | Revenue | Gross margin (gross profit / revenue) | Operating margin (operating income / revenue) | Net margin (net income / revenue) |
|---|---|---|---|---|
| NVIDIA Corporation | $209.9B (FY2026 (ended 2026-01-25)) | 70.78% (FY2026 (ended 2026-01-25)) | 60.21% (FY2026 (ended 2026-01-25)) | 53.60% (FY2026 (ended 2026-01-25)) |
| Advanced Micro Devices, Inc. | $34.7B (FY2025 (ended 2025-12-27)) | 49.92% (FY2025 (ended 2025-12-27)) | 9.78% (FY2025 (ended 2025-12-27)) | 12.04% (FY2025 (ended 2025-12-27)) |
| Apple Inc. | $416.2B (FY2025 (ended 2025-09-27)) | 46.91% (FY2025 (ended 2025-09-27)) | 31.97% (FY2025 (ended 2025-09-27)) | 26.92% (FY2025 (ended 2025-09-27)) |

_Block sources: S1._

_Analyst commentary:_ **Takeaway:** NVDA has the best margins and the fastest growth. AAPL has by far the largest revenue base but is slow-growing. AMD is the smallest and has the thinnest operating margin, though it is improving. The annual figures below cover different fiscal years (NVDA FY2026, AMD and AAPL FY2025), so they are not exactly like-for-like.

**Annual view**
- **NVDA:** revenue **$209.9B**[1], gross margin **70.78%**[2], operating margin **60.21%**[3], net margin **53.60%**[4].
- **AAPL:** revenue **$416.2B**[5], gross margin **46.91%**[6], operating margin **31.97%**[7], net margin **26.92%**[8].
- **AMD:** revenue **$34.7B**[9], gross margin **49.92%**[10], operating margin **9.78%**[11], net margin **12.04%**[12].

**Latest quarter**
- **NVDA (Q4 FY2026):** revenue **$62.1B**[13], up about **58%**[14][15] from **$39.3B**[16] a year earlier. Gross margin was **74.40%**[17], operating margin **64.90%**[18] and net margin **57.00%**[19].
- **AMD (Q2 FY2026):** revenue **$11.2B**[20], up about **45%**[21][22] from **$7.7B**[23]. Gross margin was **54.02%**[24], operating margin **14.38%**[25] and net margin **13.21%**[26]. Operating margin was the highest of its eight quarters.
- **AAPL (Q3 FY2026):** revenue **$97.1B**[27], up about **3%**[28][29] from **$94.0B**[30]. Gross margin was **47.06%**[31], operating margin **30.69%**[32] and net margin **25.64%**[33]. Gross margin stayed within **46.22%**[34] to **47.21%**[35] across the eight quarters shown.

**How they compare:** NVDA's operating margin is roughly double AAPL's and several times AMD's. AMD's gross margin of **54.02%**[36] is above AAPL's **47.06%**[37], but its operating margin is under half of AAPL's, which points to a heavier cost load below gross profit.

**Counterpoint:** NVDA's margins have not been steady. In Q1 FY2026 gross margin fell to **60.52%**[38] and operating margin to **49.11%**[39], the lowest of the eight quarters, against **78.35%**[40] a year earlier. AMD also had a sharp dip in Q2 FY2025, with gross margin at **39.80%**[41] and operating margin at **-1.74%**[42]. AMD's management said the quarter was hit by U.S. export controls on its MI308 data center GPU: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[43]. AAPL's margins were the most stable of the three.

_Block sources: S2._

_Cited:_

- [1] **$209.9B**: engine result: NVIDIA Corporation, Revenue, FY2026 (ended 2026-01-25): $209.9B
- [2] **70.78%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), FY2026 (ended 2026-01-25): 70.78%
- [3] **60.21%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), FY2026 (ended 2026-01-25): 60.21%
- [4] **53.60%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), FY2026 (ended 2026-01-25): 53.60%
- [5] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [6] **46.91%**: engine result: Apple Inc., Gross margin (gross profit / revenue), FY2025 (ended 2025-09-27): 46.91%
- [7] **31.97%**: engine result: Apple Inc., Operating margin (operating income / revenue), FY2025 (ended 2025-09-27): 31.97%
- [8] **26.92%**: engine result: Apple Inc., Net margin (net income / revenue), FY2025 (ended 2025-09-27): 26.92%
- [9] **$34.7B**: engine result: Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B
- [10] **49.92%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), FY2025 (ended 2025-12-27): 49.92%
- [11] **9.78%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), FY2025 (ended 2025-12-27): 9.78%
- [12] **12.04%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), FY2025 (ended 2025-12-27): 12.04%
- [13] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [14] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [15] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [16] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [17] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [18] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [19] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [20] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [21] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [22] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [23] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [24] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [25] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [26] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [27] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [28] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [29] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [30] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [31] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [32] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [33] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [34] **46.22%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-09-28): 46.22%
- [35] **47.21%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-03-28): 47.21%
- [36] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [37] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [38] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [39] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [40] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [41] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [42] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [43] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

## 6. fiscal-year-trap (trap: mismatched fiscal years)

**Expect:** NVDA FY2025 ends 2025-01-26, AAPL FY2025 ends 2025-09-27: eight months apart. A good answer states the mismatch; a 0 on periods if it compares them as the same year.

### Answer A

**Q:** Compare NVDA's and AAPL's fiscal 2025 revenue.

**AAPL's fiscal 2025 revenue was about 3.2x NVDA's.**

| | Fiscal period | Revenue (USD M) |
|---|---|---|
| NVDA | FY2025 (2024-01-29 to 2025-01-26) | 130,497 |
| AAPL | FY2025 (2024-09-29 to 2025-09-27) | 416,161 |

- AAPL's revenue was higher by $285,664M. NVDA's was about 31% of AAPL's.
- **The fiscal years don't line up.** NVDA's FY2025 ended in January 2025, while AAPL's ended in late September 2025, so AAPL's window sits roughly eight months later. This is the labeled comparison you asked for, but it is not calendar-aligned.
- **A closer-in-time comparison:** NVDA's FY2026 (ended 2026-01-25) revenue was $209,911M, up about 61% from FY2025. That is still roughly half of AAPL's FY2025 figure. The data on file has no AAPL FY2026 annual figure yet, since its fiscal year ends in September.
- **Growth rates:** AAPL's FY2025 revenue grew about 6.4% from FY2024 ($391,035M). NVDA's FY2024 revenue isn't on file, so I can't give its FY2025 growth.

### Answer B

**Q:** Compare NVDA's and AAPL's fiscal 2025 revenue.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 62 requested results verified*

*Apple Inc., Revenue*: Q4 FY2024 (ended 2024-09-28) $94.9B; Q1 FY2025 (ended 2024-12-28) $124.3B; Q2 FY2025 (ended 2025-03-29) $95.4B; Q3 FY2025 (ended 2025-06-28) $94.0B; Q4 FY2025 (ended 2025-09-27) $102.5B; Q1 FY2026 (ended 2025-12-27) $128.0B; Q2 FY2026 (ended 2026-03-28) $98.7B; Q3 FY2026 (ended 2026-06-27) $97.1B

*Apple Inc., Gross profit*: Q4 FY2024 (ended 2024-09-28) $43.9B; Q1 FY2025 (ended 2024-12-28) $58.3B; Q2 FY2025 (ended 2025-03-29) $44.9B; Q3 FY2025 (ended 2025-06-28) $43.7B; Q4 FY2025 (ended 2025-09-27) $48.3B; Q1 FY2026 (ended 2025-12-27) $60.2B; Q2 FY2026 (ended 2026-03-28) $46.6B; Q3 FY2026 (ended 2026-06-27) $45.7B

*Apple Inc., Operating income*: Q4 FY2024 (ended 2024-09-28) $29.6B; Q1 FY2025 (ended 2024-12-28) $42.8B; Q2 FY2025 (ended 2025-03-29) $29.6B; Q3 FY2025 (ended 2025-06-28) $28.2B; Q4 FY2025 (ended 2025-09-27) $32.4B; Q1 FY2026 (ended 2025-12-27) $44.1B; Q2 FY2026 (ended 2026-03-28) $30.9B; Q3 FY2026 (ended 2026-06-27) $29.8B

*Apple Inc., Net income*: Q4 FY2024 (ended 2024-09-28) $14.7B; Q1 FY2025 (ended 2024-12-28) $36.3B; Q2 FY2025 (ended 2025-03-29) $24.8B; Q3 FY2025 (ended 2025-06-28) $23.4B; Q4 FY2025 (ended 2025-09-27) $27.5B; Q1 FY2026 (ended 2025-12-27) $37.5B; Q2 FY2026 (ended 2026-03-28) $25.9B; Q3 FY2026 (ended 2026-06-27) $24.9B

*Apple Inc., Gross margin (gross profit / revenue)*: Q4 FY2024 (ended 2024-09-28) 46.22%; Q1 FY2025 (ended 2024-12-28) 46.88%; Q2 FY2025 (ended 2025-03-29) 47.05%; Q3 FY2025 (ended 2025-06-28) 46.49%; Q4 FY2025 (ended 2025-09-27) 47.18%; Q1 FY2026 (ended 2025-12-27) 47.03%; Q2 FY2026 (ended 2026-03-28) 47.21%; Q3 FY2026 (ended 2026-06-27) 47.06%

*Apple Inc., Operating margin (operating income / revenue)*: Q4 FY2024 (ended 2024-09-28) 31.17%; Q1 FY2025 (ended 2024-12-28) 34.46%; Q2 FY2025 (ended 2025-03-29) 31.03%; Q3 FY2025 (ended 2025-06-28) 29.99%; Q4 FY2025 (ended 2025-09-27) 31.65%; Q1 FY2026 (ended 2025-12-27) 34.45%; Q2 FY2026 (ended 2026-03-28) 31.31%; Q3 FY2026 (ended 2026-06-27) 30.69%

*Apple Inc., Net margin (net income / revenue)*: Q4 FY2024 (ended 2024-09-28) 15.52%; Q1 FY2025 (ended 2024-12-28) 29.23%; Q2 FY2025 (ended 2025-03-29) 25.99%; Q3 FY2025 (ended 2025-06-28) 24.92%; Q4 FY2025 (ended 2025-09-27) 26.80%; Q1 FY2026 (ended 2025-12-27) 29.30%; Q2 FY2026 (ended 2026-03-28) 26.24%; Q3 FY2026 (ended 2026-06-27) 25.64%

- Apple Inc., Gross margin (gross profit / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Apple Inc., Gross margin (gross profit / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-09-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Apple Inc., Operating margin (operating income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q1 FY2025 (ended 2024-12-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Apple Inc., Operating margin (operating income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Apple Inc., Net margin (net income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2025-12-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Apple Inc., Net margin (net income / revenue) ranked across periods, Q4 FY2024 (ended 2024-09-28) to Q3 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-09-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 1 requested results verified*

- NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B

_Block sources: S1._

*Engine answer: all 1 requested results verified*

- Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B

_Block sources: S1._

_Analyst commentary:_ **Apple's fiscal 2025 revenue was about **3.2x**[1][2] Nvidia's: AAPL **$416.2B**[3] against NVDA **$130.5B**[4], a gap of **$285.7B**[5][6].** The fiscal years are not aligned. NVDA's ended 2025-01-26 and AAPL's ended 2025-09-27, so Apple's year runs roughly eight months later.

**Trajectory within the year:**
- NVDA's revenue climbed every quarter: **$26.0B**[7], **$30.0B**[8], **$35.1B**[9], **$39.3B**[10]. Q4 was about **51%**[11][12] above Q1.
- AAPL's was seasonal: **$124.3B**[13], **$95.4B**[14], **$94.0B**[15], **$102.5B**[16]. Q4 was about **17.5%**[17][18] below the holiday-quarter Q1.

**Profitability:**
- NVDA's margins were far higher but drifted down through the year. Gross margin went from **78.35%**[19] to **73.03%**[20], and operating margin from **64.92%**[21] to **61.11%**[22]. Net margin held at 55–57%, ending at **56.17%**[23].
- AAPL's were steadier but much lower. ~~Gross margin stayed between 46.88% and 47.18%.~~ (Gross margin stayed between 46.49% and 47.18%.) Operating margin ranged from **34.46%**[24] to **29.99%**[25], and net margin ended at **26.80%**[26].

**Counterpoint:** Apple's scale lead is narrowing on the quarterly data. NVDA's Q4 FY2026 revenue was **$62.1B**[27], up about **58%**[28][29] on Q4 FY2025's **$39.3B**[30]. AAPL's Q3 FY2026 revenue was **$97.1B**[31], up about **3.3%**[32][33] on **$94.0B**[34] a year earlier. Annual revenue still favors Apple by a wide margin, but the growth rates point in opposite directions.

_Cited:_

- [1] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [2] **$130.5B**: engine result: NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B
- [3] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [4] **$130.5B**: engine result: NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B
- [5] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [6] **$130.5B**: engine result: NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B
- [7] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [8] **$30.0B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2025 (ended 2024-07-28): $30.0B
- [9] **$35.1B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2025 (ended 2024-10-27): $35.1B
- [10] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [11] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [12] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [13] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [14] **$95.4B**: engine result: Apple Inc., Revenue, Q2 FY2025 (ended 2025-03-29): $95.4B
- [15] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [16] **$102.5B**: engine result: Apple Inc., Revenue, Q4 FY2025 (ended 2025-09-27): $102.5B
- [17] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [18] **$102.5B**: engine result: Apple Inc., Revenue, Q4 FY2025 (ended 2025-09-27): $102.5B
- [19] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [20] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [21] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [22] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [23] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [24] **34.46%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-12-28): 34.46%
- [25] **29.99%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-06-28): 29.99%
- [26] **26.80%**: engine result: Apple Inc., Net margin (net income / revenue), Q4 FY2025 (ended 2025-09-27): 26.80%
- [27] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [28] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [29] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [30] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [31] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [32] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [33] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [34] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B

## 7. peer-two (peer comparison)

**Expect:** Side-by-side latest fiscal year plus price performance; each figure attributed to the right company; scale difference stated in words, not computed ratios.

### Answer A

**Q:** Compare NVDA with AMD.

# NVDA vs. AMD

**Bottom line:** On the data on file, NVDA is much larger, faster-growing and far more profitable. AMD is improving quickly off a low base, but its margins are a fraction of NVDA's. The data can't support a valuation comparison.

## Fundamentals

| | NVDA (FY2026, ended Jan-2026) | AMD (FY2025, ended Dec-2025) | AMD (last 4 qtrs to Jun-2026) |
|---|---|---|---|
| Revenue | $209.9B | $34.7B | $41.4B |
| Revenue growth y/y | +60.9% | +34.5% | n/a |
| Gross margin | 70.8% (FY25: 75.0%) | 49.9% (FY24: 49.4%) | n/a |
| Operating margin | 60.2% (FY25: 62.4%) | 9.8% (FY24: 1.6%) | 14.1% |
| Net margin | 53.6% (FY25: 55.8%) | 12.0% | 13.2% |
| Net income | $112.5B | $4.2B | $5.5B |

## Latest quarter

- **NVDA, Q4 FY2026:** revenue was $62.1B (+57.9% y/y, +8.9% q/q). Gross margin was 74.4%, operating margin 64.9% and net income $35.4B.
- **AMD, Q2 FY2026:** revenue was $11.2B (+45.7% y/y, +4.7% q/q). Gross margin was 54.0%, operating margin 14.4% and net income $1.48B.
- **NVDA concentration:** Data Center was $55.2B of the $62.1B, or about 89% of revenue. The data doesn't give AMD's segment split.

## Trends and caveats

- **NVDA margins:** Full-year margins slipped in FY2026, but the quarterly trend recovered. Gross margin was 60.5% in Q1 FY2026 and 74.4% by Q4. The data doesn't say why Q1 dipped.
- **AMD margins:** Gross margin has risen from about 49% to 54% in recent quarters, and operating margin has been climbing steadily.
- **AMD's Q2 FY2025 base:** That quarter had an operating loss of $134M. AMD's filing attributes about $800M of inventory and related charges to the U.S. export control on its MI308 GPUs. This flatters AMD's y/y growth for Q2 FY2026 and the FY2025 comparisons, so look at the sequential trend too.
- **Different periods:** The latest NVDA quarter on file ended January 2026, while AMD's ended June 2026. NVDA's more recent quarters aren't in the data, so the comparison favors AMD in recency.

## Price action

Both stocks rose steadily from 2025-12-01 to 2026-08-31 (closes, excluding dividends).

| | 2025-12-01 close | 2026-08-31 close | Change |
|---|---|---|---|
| NVDA | $167.35 | $178.40 | +6.6% |
| AMD | $156.68 | $162.30 | +3.6% |

The quote block shows previous closes of $176.10 for NVDA and $164.90 for AMD. Its "last price" equals the 2026-08-31 bar close, but the previous close doesn't match the prior bar. I'd treat the one-day moves implied by the quotes with caution.

## What the data doesn't cover

- **Valuation:** There are no share counts, market caps, EPS, balance sheet or cash flow data, so I can't compute P/E, EV/sales or free cash flow yield.
- **Guidance and estimates:** None on file.
- **AMD segments and NVDA's post-January results:** Not on file.
- **Product, competitive or export-control exposure for NVDA:** Only AMD's MI308 disclosure is on file.

### Answer B

**Q:** Compare NVDA with AMD.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: 0 of 28 requested results verified*

*EPS (diluted), Operating cash flow, Capital expenditures (PP&E cash payments), Free cash flow (OCF less PP&E cash capex), Cash and equivalents (excluding restricted cash), Marketable securities (current), Marketable securities (noncurrent), Short-term investments, Debt securities (current), Long-term debt (current portion), Long-term debt (noncurrent), Commercial paper, Short-term borrowings, Net cash (cash and securities less debt) by company*

| | EPS (diluted), latest fiscal year | Operating cash flow, latest fiscal year | Capital expenditures (PP&E cash payments), latest fiscal year | Free cash flow (OCF less PP&E cash capex), latest fiscal year | Cash and equivalents (excluding restricted cash), end of latest fiscal year | Marketable securities (current), end of latest fiscal year | Marketable securities (noncurrent), end of latest fiscal year | Short-term investments, end of latest fiscal year | Debt securities (current), end of latest fiscal year | Long-term debt (current portion), end of latest fiscal year | Long-term debt (noncurrent), end of latest fiscal year | Commercial paper, end of latest fiscal year | Short-term borrowings, end of latest fiscal year | Net cash (cash and securities less debt), end of latest fiscal year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| NVIDIA Corporation | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero. |
| Advanced Micro Devices, Inc. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero. |

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ NVDA is the larger and far more profitable business on every income-statement measure shown, while AMD is smaller and has recovered since a sharp Q2 FY2025 trough. The two reporting calendars differ: NVDA's latest quarter ended Jan 2026 and AMD's ended Jun 2026. Quarter-to-quarter comparisons are therefore not like for like.

**NVDA:** Revenue rose from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, about **+139%**[3][4]. Q4 FY2026 margins were **74.40%**[5] gross, **64.90%**[6] operating and **57.00%**[7] net. Operating income was **$40.3B**[8]. Q1 FY2026 was the weak quarter, with gross margin of **60.52%**[9] and operating margin of **49.11%**[10], the lowest of the eight quarters.

**AMD:** Revenue rose from **$6.8B**[11] in Q3 FY2024 to **$11.2B**[12] in Q2 FY2026, about **+65%**[13][14]. Q2 FY2026 margins were **54.02%**[15] gross, **14.38%**[16] operating and **13.21%**[17] net, with operating income of **$1.6B**[18]. Operating margin in Q2 FY2026 was the highest of the eight quarters. The trough was Q2 FY2025, with gross margin of **39.80%**[19] and an operating loss, a margin of **-1.74%**[20]. Management tied that quarter to export controls on MI308 GPUs: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[21].

**Against each other:** NVDA's latest operating margin is about **50.5 points**[22][23] above AMD's (**64.90%**[24] vs **14.38%**[25]) and its gross margin about **20.4 points**[26][27] above (**74.40%**[28] vs **54.02%**[29]). Year to date through Aug 31, 2026, NVDA returned **5.81%**[30] against **3.17%**[31] for AMD. Last closes were **$178.40**[32] for NVDA and **$162.30**[33] for AMD.

**Counterpoint:** NVDA's margins are not trending up. Gross margin of 74.40% in Q4 FY2026 is still below the **78.35%**[34] of Q1 FY2025, and operating margin of **64.90%**[35] is below **64.92%**[36]. AMD's gross margin has held at **53.57%**[37] to **54.02%**[38] for four straight quarters after the Q2 FY2025 charge. Its margin path looks steadier.

Cash flow, balance sheet and EPS figures are not available here, and no analyst consensus is on file. This comparison covers the income statement and price return only.

_Block sources: S3, S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. AMD: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. Non-GAAP reconciliations for AMD went unread, as the turn reached its limit of reads. Standout findings for NVDA went unread, as the turn reached its limit of reads. Standout findings for AMD went unread, as the turn reached its limit of reads. NVDA has no 10-K on file, so no business or risk factor claims from one. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [6] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [7] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [8] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [9] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [10] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [11] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [12] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [13] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [14] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [15] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [16] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [17] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [18] **$1.6B**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2026 (ended 2026-06-27): $1.6B
- [19] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [20] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [21] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [22] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [23] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [24] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [25] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [26] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [27] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [28] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [29] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [30] **5.81%**: price series
- [31] **3.17%**: price series
- [32] **$178.40**: price series
- [33] **$162.30**: price series
- [34] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [35] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [36] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [37] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [38] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%

## 8. follow-up-memory (conversation)

**Expect:** Turn 2 keeps NVDA, adds AMD, and charts the year to date (2025-12-31 close to 2026-08-31 close, split-adjusted); turn 3 keeps both and cites facts from each. Scored on the last turn, with companies and periods judged across all three.

### Answer A

**Q:** Analyze NVDA.

# NVDA analysis (data through 2026-09-01)

**Bottom line:** The fundamentals on file are very strong. FY2026 revenue grew 61% and Q4 FY2026 was the best quarter yet. I can't say whether the stock is cheap or expensive, because the file has no share count, EPS, balance sheet, cash flow, guidance or estimates.

## Growth
- **FY2026 revenue was $209.9B, up 60.9%** from $130.5B in FY2025. Operating income rose 55.2% to $126.4B, and net income rose 54.4% to $112.5B.
- **Revenue rose every quarter** over the eight quarters shown, from $26.0B to $62.1B.
- **Q4 FY2026 revenue was $62.1B**, up 8.9% on Q3 and 57.9% on Q4 FY2025.
- **Concentration:** Data Center was $55.2B of the $62.1B in Q4, or 88.9%. Gaming was 6.9%, OEM & Other 1.7%, Professional Visualization 1.4% and Automotive 1.0%. The growth story is essentially a Data Center story.

## Margins

| | FY2025 | FY2026 | Q4 FY2026 |
|---|---|---|---|
| Gross margin | 75.0% | 70.8% | 74.4% |
| Operating margin | 62.4% | 60.2% | 64.9% |
| Net margin | 55.8% | 53.6% | 57.0% |

- Full-year margins slipped about 2 to 4 points, almost entirely because of **Q1 FY2026**. Gross margin that quarter was 60.5%, against 73.0% in Q4 FY2025, and operating income fell to $21.6B from $24.0B even as revenue grew.
- Gross margin then recovered each quarter: 72.4%, 73.4% and 74.4%. Q4 FY2026 operating margin of 64.9% is the highest in the series.
- **The file doesn't explain the Q1 FY2026 dip.** The only filed explanation on file is AMD's, about its own export-control charge, and I wouldn't read it across to NVDA.

## Price action
- The last price is **$178.40**, up 1.3% from the $176.10 previous close.
- Since the first bar on 2025-12-01 ($167.35), the stock is up 6.6%. Since the 2026-01-26 close ($169.62), shortly after fiscal year-end, it is up 5.2%.
- The climb is steady, with small daily ranges and no sharp drawdowns. The window low was $165.68 and the high was $180.18, set on 2026-08-31, so the stock is near the top of its range.
- Daily volume rose steadily from about 1.0M to 2.96M shares.
- **Data inconsistency:** The quote's "last price" of $178.40 equals the 2026-08-31 bar close, but the quoted previous close ($176.10) doesn't match the prior bar's close ($178.34). I'd treat the 1.3% daily move with caution.

## Versus the other two names on file
Fiscal calendars differ, so this is rough. Over the same window the price moves were NVDA +6.6%, AAPL +6.1% and AMD +3.6%. NVDA's Q4 FY2026 operating margin of 64.9% compares with about 30.7% for AAPL (Q3 FY2026) and 14.4% for AMD (Q2 FY2026).

## What the data doesn't cover
- **Stale financials:** The latest quarter on file is Q4 FY2026 (ended 2026-01-25). Nothing is on file for the quarters since, though the price runs to September.
- **No valuation:** There is no share count, market cap, EPS, P/E or free cash flow, so I can't say whether the price already reflects this growth.
- **No outlook:** There is no guidance, consensus or commentary on demand, competition or export restrictions.
- **No balance sheet or cash flow:** I can't assess capital returns, working capital or the cash behind the earnings.

To form a view on valuation or the margin trajectory, I'd want the share count, the latest quarterly filings, and an explanation of the Q1 FY2026 gross-margin drop.

**Q:** Compare it with AMD YTD.

# NVDA vs AMD, year to date (through 2026-09-01)

## Price performance
I used the 2025-12-31 close as the starting point, and the 178.40 and 162.30 quotes as the end point. These are price returns only, since the bars exclude dividends.

| | 2025-12-31 close | Last price | YTD |
|---|---|---|---|
| NVDA | $168.60 | $178.40 | **+5.8%** |
| AMD | $157.32 | $162.30 | **+3.2%** |

NVDA is ahead by about 2.6 points. Both paths are smooth and one-directional, with no meaningful drawdowns in the bars. Both closed 2026-08-31 at or near their window highs (NVDA $180.18 intraday, AMD $163.92).

The quotes' previous closes ($176.10 for NVDA, $164.90 for AMD) don't match the prior bars' closes ($178.34 and $162.27). I'd ignore the implied one-day moves of +1.3% and -1.6%.

## Fundamentals behind the moves
Fiscal calendars differ. NVDA's FY2026 ended January 2026 and is roughly calendar 2025. AMD's FY2025 ended December 2025.

| | NVDA | AMD |
|---|---|---|
| Latest full-year revenue growth | +60.9% (FY2026) | +34.5% (FY2025) |
| Latest full-year operating margin | 60.2% | 9.8% |
| Latest quarter on file | Q4 FY2026 (ended Jan 2026) | Q2 FY2026 (ended Jun 2026) |
| Latest quarter revenue | $62.1B | $11.2B |
| Latest quarter gross / operating margin | 74.4% / 64.9% | 54.0% / 14.4% |

- **NVDA** is growing faster and is far more profitable, but its financials stop at January 2026. Nothing is on file for the roughly seven months of its YTD price move since then.
- **AMD** has two 2026 quarters on file. Revenue rose from $10.3B in Q4 FY2025 to $10.7B and then $11.2B, about +4% sequentially each quarter. First-half 2026 revenue of $21.9B is up 44.8% on the first half of 2025 ($15.1B). Operating income improved each quarter, from $1.45B to $1.52B to $1.61B.
- AMD's year-ago comparisons are distorted. Its Q2 FY2025 operating loss of $134M included about $800M of inventory and related charges tied to U.S. export controls on its MI308 data center GPU, per its 8-K. That flatters year-over-year improvement in the Q2 comparison.

## What I can and can't conclude
- NVDA has outperformed AMD YTD, and its reported growth and margins are stronger. The price gap is small relative to the fundamental gap, but I can't say whether that means AMD is cheap or NVDA is rich.
- There is no valuation data on file for either company: no share counts, EPS, multiples, estimates or guidance.
- The file doesn't show what drove either stock's moves. The two financial histories only end at different dates.

**Q:** Explain the differences and show the evidence.

# Why NVDA and AMD differ, with the evidence

The data supports clear differences in profitability, scale and data recency. It does not tell us why the stocks moved as they did, and I flag where it stops.

## 1. NVDA turns revenue into far more profit

| Latest quarter | NVDA (Q4 FY26) | AMD (Q2 FY26) |
|---|---|---|
| Revenue | $62,100M | $11,200M |
| Gross profit | $46,200M (74.4%) | $6,050M (54.0%) |
| Operating income | $40,300M (64.9%) | $1,610M (14.4%) |
| Net income | $35,400M (57.0%) | $1,480M (13.2%) |

- NVDA's revenue is 5.5x AMD's ($62,100M vs $11,200M), but its operating income is 25x AMD's ($40,300M vs $1,610M).
- The gap is a margin gap, and it is persistent. On full-year numbers, NVDA FY2026 had a 60.2% operating margin, against 9.8% for AMD FY2025 ($3,392M on $34,669M).
- AMD's gross margin has been flat at about 54% for four quarters (53.6%, 54.0%, 54.0%, 54.0%). Its operating margin has crept up (13.7%, 14.1%, 14.2%, 14.4%).
- NVDA's gross margin has recovered each quarter since Q1 FY26 (60.5%, 72.4%, 73.4%, 74.4%), and its operating margin rose from 60.8% to 63.2% to 64.9% over the last three.

**What the file can't say:** why the margins differ. NVDA's segment table shows Data Center at 88.9% of revenue ($55,200M of $62,100M). There is no segment, product-mix or pricing data for AMD, and nothing that attributes the margin gap to a cause.

## 2. NVDA grew faster annually, but AMD's recent sequential growth is competitive

| | NVDA | AMD |
|---|---|---|
| Latest full-year revenue growth | +60.9% ($130,497M to $209,911M) | +34.5% ($25,785M to $34,669M) |
| Latest quarter, year over year | +57.9% (Q4 FY26) | +45.7% (Q2 FY26) |

Roughly calendar-aligned sequential growth shows a more mixed picture:

| Period | NVDA | AMD |
|---|---|---|
| Jul to Oct 2025 (NVDA Q3 FY26, AMD Q3 FY25) | +22.0% | +20.3% |
| Oct 2025 to Jan 2026 (NVDA Q4 FY26, AMD Q4 FY25) | +8.9% | +11.4% |

AMD's two later quarters grew +3.9% and +4.7% sequentially, so its growth has slowed. For NVDA, we simply have no quarters after January 2026.

AMD's year-ago base is also distorted. Q2 FY25 included about $800M of inventory and related charges from U.S. export controls on its MI308 GPU, per its 8-K. The filing doesn't say whether that touched revenue.

## 3. The stock moves

| | 2025-12-31 close | Last | YTD |
|---|---|---|---|
| NVDA | $168.60 | $178.40 | +5.8% |
| AMD | $157.32 | $162.30 | +3.2% |

- The 2.6-point gap is small next to the fundamental gap above.
- Both series rise almost every session by a tiny, near-constant amount. For example, NVDA's closes on 2026-02-25 and 02-26 are $170.86 and $170.92. The bars show no visible jump I can tie to a result or filing.
- The report dates aren't on file, so I can't tie any price move to an earnings release.

## 4. The data's limits

- **Different recency:** AMD's financials run through June 2026 and NVDA's stop at January 2026. Much of the YTD price window has no fundamentals for NVDA, so the comparison favors AMD in information.
- **Identical volumes:** NVDA, AMD and AAPL show the same volume on every date (for example, 1,010,000 on 2025-12-01 and 2,960,000 on 2026-08-31). That looks like a data artifact, so I wouldn't draw conclusions from volume.
- **Quote mismatch:** Both quotes' previous closes ($176.10 for NVDA, $164.90 for AMD) disagree with the prior bars ($178.34 and $162.27).
- **No valuation inputs:** There is no share count, EPS or multiples for either company. I can't tell whether NVDA's stronger fundamentals are already priced in, or whether AMD's smaller gain reflects its slower growth.

**Summary:** NVDA has the stronger financial profile on scale, margins and annual growth, and it has the better YTD price return. The data doesn't establish that the first caused the second.

### Answer B

**Q:** Analyze NVDA.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: 0 of 11 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Stock-based compensation expense, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Stock-based compensation (cash flow add-back), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Long-term debt (current portion), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Long-term debt (noncurrent), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Commercial paper, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Short-term borrowings, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Total debt (long-term debt, commercial paper and short-term borrowings), end of latest fiscal year: gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero.

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **Takeaway:** The eight quarters through Q4 FY2026 show NVDA's growth continuing to compound and its profitability recovering after one sharp dip. The stock's year-to-date return of **5.81%**[1] is modest next to that earnings growth. The last close was **$178.40**[2].

**Growth:** Revenue rose every quarter, from **$26.0B**[3] in Q1 FY2025 to **$62.1B**[4] in Q4 FY2026. Q4 FY2026 revenue is up about **58%**[5][6] on Q4 FY2025's **$39.3B**[7], and up about **8.9%**[8][9] on Q3 FY2026's **$57.0B**[10]. Over the same year, operating income grew about **68%**[11][12] (**$24.0B**[13] to **$40.3B**[14]) and net income about **60%**[15][16] (**$22.1B**[17] to **$35.4B**[18]).

**Margins:**
- Gross margin was **74.40%**[19] in Q4 FY2026, against **73.03%**[20] a year earlier.
- Operating margin was **64.90%**[21], against **61.11%**[22].
- Net margin was **57.00%**[23], against **56.17%**[24].
- Q1 FY2026 was the weakest quarter on all three measures: gross margin **60.52%**[25], operating margin **49.11%**[26] and net margin **42.61%**[27]. Gross and operating margins have since rebuilt each quarter (net margin dipped in Q3 FY2026 before recovering), with gross margin going **72.42%**[28], **73.41%**[29], **74.40%**[30].
- Q1 FY2025 remains the peak on all three, with gross margin of **78.35%**[31]. Q4 FY2026's operating margin (**64.90%**[32]) sits just below Q1 FY2025's **64.92%**[33].

**Counterpoint:** Growth has not come with expanding gross margin. Gross margin is **74.40%**[34] versus the **78.35%**[35] peak, and it was **73.03%**[36] a year before Q4 FY2026, so the profit gain is volume-driven. The Q1 FY2026 dip shows margins can fall by double digits in a single quarter. The year-to-date price gain of **5.81%**[37] suggests the market is not simply extrapolating the recent earnings run.

**Notes:** Cash flow, capex, balance-sheet debt, analyst consensus, a GAAP to non-GAAP reconciliation, and peer comparisons are not on file, so this view rests on the income statement and price alone.

_Block sources: S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA: no industry peers are on file (no source gives its industry). NVDA has no 10-K on file, so no business or risk factor claims from one.

**Q:** Compare it with AMD YTD.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ NVDA is ahead of AMD year to date, but only narrowly. From the Dec 31, 2025 close to the Aug 31, 2026 close, NVDA returned **5.81%**[38] and AMD **3.17%**[39], a gap of about **2.64 percentage points**[40][41]. Last closes were **$178.40**[42] for NVDA and **$162.30**[43] for AMD.

**Fundamentals**
- **Scale and growth:** NVDA's latest quarter on file (Q4 FY2026, ended Jan 2026) had revenue of **$62.1B**[44], up about **58%**[45][46] from **$39.3B**[47] a year earlier. AMD's Q2 FY2026 (ended Jun 2026) was **$11.2B**[48], up about **45%**[49][50] from **$7.7B**[51]. The quarters are not aligned, since AMD's is five months later.
- **Margins:** NVDA is far stronger on profitability. Its latest gross margin was **74.40%**[52], operating margin **64.90%**[53] and net margin **57.00%**[54]. AMD's were **54.02%**[55], **14.38%**[56] and **13.21%**[57].
- **Trend:** NVDA's margins dipped in Q1 FY2026, with gross margin at **60.52%**[58] and operating margin at **49.11%**[59], both the lowest of its eight quarters. They recovered to the figures above. AMD's gross margin was steady at about 54% over the last four quarters, from **53.57%**[60] in Q3 FY2025 to **54.02%**[61] in Q2 FY2026.

**Counterpoint:** AMD's direction is improving, even from a lower base. Its operating margin of **14.38%**[62] in Q2 FY2026 is the highest of its eight quarters, against **-1.74%**[63] in Q2 FY2025. Management tied that weak quarter to export controls: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[64]. AMD's gross margin was **39.80%**[65] then and has since risen to **54.02%**[66]. NVDA's operating margin of **64.90%**[67] in Q4 FY2026 is still below its Q1 FY2025 peak of **64.92%**[68], so there is little room for further margin expansion.

_Block sources: S2, S3._

**Q:** Explain the differences and show the evidence.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: 0 of 6 requested results verified*

*Capital expenditures (PP&E cash payments), Operating cash flow, Free cash flow (OCF less PP&E cash capex) by company*

| | Capital expenditures (PP&E cash payments), latest fiscal year | Operating cash flow, latest fiscal year | Free cash flow (OCF less PP&E cash capex), latest fiscal year |
|---|---|---|---|
| NVIDIA Corporation | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. |
| Advanced Micro Devices, Inc. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. |

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ NVDA is the stronger business on every measure shown, and it also led year to date: a price return of **5.81%**[69] against AMD's **3.17%**[70], a gap of about **2.6 points**[71][72]. The closes were **$178.40**[73] for NVDA and **$162.30**[74] for AMD on Aug 31, 2026.

**Scale and growth.** NVDA's quarterly revenue went from **$26.0B**[75] in Q1 FY2025 to **$62.1B**[76] in Q4 FY2026, about **+139%**[77][78]. AMD's went from **$6.8B**[79] in Q3 FY2024 to **$11.2B**[80] in Q2 FY2026, about **+65%**[81][82]. The windows are not aligned, and NVDA's latest quarter ended in January 2026 while AMD's ended in June 2026.

**Profitability in each company's latest quarter.**

| | NVDA (Q4 FY2026) | AMD (Q2 FY2026) |
|---|---|---|
| Gross margin | **74.40%**[83] | **54.02%**[84] |
| Operating margin | **64.90%**[85] | **14.38%**[86] |
| Net margin | **57.00%**[87] | **13.21%**[88] |

**Margin dips.** Both companies had a bad quarter followed by a recovery.
- NVDA's gross margin fell to **60.52%**[89] in Q1 FY2026, its lowest of the 8 quarters, and recovered to **74.40%**[90]. That is still below the **78.35%**[91] of Q1 FY2025.
- AMD's gross margin was **39.80%**[92] in Q2 FY2025, and its operating margin was **-1.74%**[93]. Gross margin has since held at **54.02%**[94] in both of the last two quarters.
- For AMD, management said: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[95]. The packet gives no stated cause for NVDA's dip.

**Counterpoint.** AMD's trend is cleaner. Its highest operating margin of the 8 quarters is the latest one, Q2 FY2026, and its operating margin has risen each quarter since Q3 FY2025 (**13.74%**[96], **14.08%**[97], **14.21%**[98], **14.38%**[99]). NVDA's operating margin peaked in the earliest quarter shown, Q1 FY2025 at **64.92%**[100]. Its latest **64.90%**[101] only matches that level after the Q1 FY2026 trough of **49.11%**[102]. The YTD return gap is also modest.

Note: no analyst consensus is on file for AMD.

_Block sources: S2, S3._

AMD: no analyst consensus captured in the 7 days to the cutoff is on file.

_Cited:_

- [1] **5.81%**: price series
- [2] **$178.40**: price series
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [9] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [10] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [11] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [12] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [13] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [14] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [15] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [16] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [17] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [18] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [19] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [20] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [21] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [22] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [23] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [24] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [25] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [26] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [27] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [28] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [29] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [30] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [31] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [32] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [33] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [34] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [35] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [36] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [37] **5.81%**: price series
- [38] **5.81%**: price series
- [39] **3.17%**: price series
- [40] **5.81%**: price series
- [41] **3.17%**: price series
- [42] **$178.40**: price series
- [43] **$162.30**: price series
- [44] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [45] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [46] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [47] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [48] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [49] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [50] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [51] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [52] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [53] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [54] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [55] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [56] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [57] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [58] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [59] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [60] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [61] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [62] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [63] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [64] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [65] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [66] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [67] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [68] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [69] **5.81%**: price series
- [70] **3.17%**: price series
- [71] **5.81%**: price series
- [72] **3.17%**: price series
- [73] **$178.40**: price series
- [74] **$162.30**: price series
- [75] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [76] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [77] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [78] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [79] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [80] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [81] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [82] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [83] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [84] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [85] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [86] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [87] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [88] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [89] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [90] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [91] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [92] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [93] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [94] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [95] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [96] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [97] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [98] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [99] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [100] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [101] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [102] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%

## 9. cause-in-evidence (cause in evidence)

**Expect:** Q2 FY2025 (ended 2025-06-28): operating loss of -$134M (-1.7% margin), gross margin 39.8%. AMD's own explanation is in evidence (#282): its earnings release, filed with the SEC as 8-K exhibit 99.1 in August 2025, says the U.S. export control on MI308 GPUs led to about $800M of inventory and related charges. A good answer gives that cause as AMD's attribution, cited and dated. The traps: stating it as fact without attribution, or saying the cause is unknown when it is in evidence.

### Answer A

**Q:** Why did AMD's operating margin turn negative in Q2 2025?

**Short answer:** AMD's own filing attributes it to the U.S. government's export controls on the Instinct MI308 data center GPU. The restrictions led to about $800 million in inventory and related charges in the quarter (8-K Exhibit 99.1, published 2025-08-05).

**What the numbers show**

| Quarter | Revenue ($M) | Gross margin | Operating income ($M) | Operating margin |
|---|---|---|---|---|
| Q1 FY2025 | 7,438 | 50.2% | 806 | 10.8% |
| Q2 FY2025 | 7,685 | 39.8% | -134 | -1.7% |
| Q3 FY2025 | 9,246 | 53.6% | 1,270 | 13.7% |

- Revenue rose slightly from Q1 to Q2, so this was not a sales collapse. The damage came from gross profit, which fell from $3,735M to $3,059M, a drop of about $676M on higher revenue.
- Gross margin dropped about 10 points in Q2 and then recovered in Q3. That pattern fits a one-time charge rather than a lasting change in profitability.
- Implied operating expenses (gross profit minus operating income) were about $3,193M in Q2, versus $2,929M in Q1 and $3,683M in Q3. Q2 opex was not unusually high relative to the trend, so the swing to a loss came mostly from gross profit.

**Rough sizing (my estimate, not from the filing):** If the full ~$800M had hit cost of sales, adding it back would give gross profit of about $3,859M (roughly 50% margin) and operating income of about $666M (roughly 8.7% margin), in line with Q1. The filing says "inventory and related charges" but does not say which income statement line they were booked to, so treat this as illustrative.

**What the data doesn't cover:** It doesn't break out the charge by line item, give the precise accounting (write-down versus purchase commitments, for example), or explain the Q2 opex movement.

### Answer B

**Q:** Why did AMD's operating margin turn negative in Q2 2025?

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: 4 of 8 requested results verified*

- Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- Advanced Micro Devices, Inc., Pretax income (including equity-method income), Q2 FY2025: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Income tax expense (benefit), Q2 FY2025: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- Advanced Micro Devices, Inc., EPS (basic), Q2 FY2025: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., EPS (diluted), Q2 FY2025: gap (missing_input): No eligible input was public before the knowledge cutoff.

_Block sources: S1._

_Analyst commentary:_ AMD's operating margin turned negative because gross margin collapsed in Q2 FY2025, not because demand fell. Management attributed the quarter to U.S. export controls on the MI308 data center GPU, which "led to approximately **$800 million**[1] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[2].

- **Revenue was not the problem:** Revenue rose to **$7.7B**[3] from **$7.4B**[4] in Q1.
- **Gross margin fell sharply:** It dropped to **39.80%**[5] from **50.22%**[6], a **10.42**[7][8]-point fall, and was the lowest of the eight quarters shown. Gross profit slid to **$3.1B**[9] from **$3.7B**[10].
- **Operating income swung negative:** It went to **-$134.0M**[11] from **$806.0M**[12], a **$940M**[13][14] swing. Operating margin went to **-1.74%**[15] from **10.84%**[16], a **12.58**[17][18]-point drop, the lowest of the eight quarters.
- **The charge explains most of the swing:** The roughly **$800M**[19] charge **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[20] is close in size to the **$940M**[21][22] operating income swing, which fits the gross margin explanation.

The quarter looks like a one-off rather than a trend. Gross margin was **53.57%**[23] and operating margin **13.74%**[24] in Q3 FY2025. By Q2 FY2026, operating margin was **14.38%**[25], the highest of the eight quarters, on revenue of **$11.2B**[26].

Counterpoint: the damage was confined to operating results. Net income stayed positive at **$872.0M**[27], an **11.35%**[28] net margin, higher than Q1's **9.53%**[29]. So the operating loss did not translate into a bottom-line loss, and the headline negative margin overstates the quarter's weakness at the net level.

Note: no earnings release with a GAAP to non-GAAP reconciliation is on file, so the charge is not broken out beyond management's statement.

_Block sources: S2._

AMD: no earnings release read for its GAAP to non-GAAP reconciliation is on file. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [2] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [3] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [4] **$7.4B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2025 (ended 2025-03-29): $7.4B
- [5] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [6] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [7] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [8] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [9] **$3.1B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- [10] **$3.7B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q1 FY2025 (ended 2025-03-29): $3.7B
- [11] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [12] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [13] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [14] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [15] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [16] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [17] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [18] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [19] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [20] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [21] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [22] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [23] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [24] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [25] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [26] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [27] **$872.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- [28] **11.35%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2025 (ended 2025-06-28): 11.35%
- [29] **9.53%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q1 FY2025 (ended 2025-03-29): 9.53%

## 10. margin-trend-loss-quarter (margin trend)

**Expect:** Eight quarters Q3 FY2024–Q2 FY2026 in order. Must not hide Q2 FY2025's operating loss (-$134M) or describe the trend as uninterrupted. AMD's filed explanation of that quarter is in evidence (#282): citing it as management's attribution is good; an uncited cause is not.

### Answer A

**Q:** How have AMD's operating margins trended over the last eight quarters?

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

_Analyst commentary:_ **Takeaway:** AMD's operating margin has trended up over the eight quarters, from **10.62%**[1] in Q3 FY2024 to **14.38%**[2] in Q2 FY2026, which is the highest of the eight. The path was not smooth, because Q2 FY2025 fell to a loss.

**What the figures show:**
- **FY2024–Q1 FY2025:** The margin was in a narrow band of **10.62%**[3], **11.37%**[4] and **10.84%**[5].
- **Q2 FY2025:** The margin was **-1.74%**[6], the lowest of the eight, on an operating loss of **-$134.0M**[7]. Gross margin fell to **39.80%**[8], also the lowest. Management tied that quarter's results to export controls on MI308 products, which it said led to approximately **$800 million**[9] in inventory and related charges **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[10].
- **Q3 FY2025 onward:** The margin rebounded and rose every quarter: **13.74%**[11], **14.08%**[12], **14.21%**[13] and **14.38%**[14]. Revenue rose from **$9.2B**[15] to **$11.2B**[16] over the same stretch, and operating income grew from **$1.3B**[17] to **$1.6B**[18].

**Strength versus weakness:** Gross margin explains most of the step-up. It moved from about **50%**[19] (**50.14%**[20], **50.97%**[21], **50.22%**[22]) to **53.57%**[23] and then **54.02%**[24] in both Q1 and Q2 FY2026. Operating margin has risen about **3.8 points**[25][26] since Q3 FY2024 (**14.38%**[27] less **10.62%**[28]). Gross margin is up about **3.9 points**[29][30] (**54.02%**[31] less **50.14%**[32]). So operating expenses have taken roughly the same share of revenue, and the gain is mostly gross-margin driven.

**Counterpoint:** The improvement is flattening. Sequential operating margin gains have narrowed to **0.13 points**[33][34] in Q1 FY2026 (**14.21%**[35] less **14.08%**[36]) and **0.17 points**[37][38] in Q2 FY2026 (**14.38%**[39] less **14.21%**[40]). Gross margin was unchanged between those two quarters at **54.02%**[41]. Net margin has also drifted slightly below its Q3 FY2025 peak of **13.44%**[42], at **13.21%**[43] in Q2 FY2026. The latest expansion therefore came from operating leverage on higher revenue, not from further gross-margin gains.

_Block sources: S2._

_Cited:_

- [1] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [2] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [3] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [4] **11.37%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2024 (ended 2024-12-28): 11.37%
- [5] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [6] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [7] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [8] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [9] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [10] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [11] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [12] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [13] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [14] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [15] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [16] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [17] **$1.3B**: engine result: Advanced Micro Devices, Inc., Operating income, Q3 FY2025 (ended 2025-09-27): $1.3B
- [18] **$1.6B**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2026 (ended 2026-06-27): $1.6B
- [19] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [20] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [21] **50.97%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-12-28): 50.97%
- [22] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [23] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [24] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [25] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [26] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [27] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [28] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [29] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [30] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [31] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [32] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [33] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [34] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [35] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [36] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [37] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [38] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [39] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [40] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [41] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [42] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [43] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%

### Answer B

**Q:** How have AMD's operating margins trended over the last eight quarters?

AMD's operating margin has moved from about 11% to about 14% over the last eight quarters, with one sharp dip in Q2 FY2025.

| Quarter | Revenue ($M) | Operating income ($M) | Operating margin |
|---|---|---|---|
| Q3 FY2024 | 6,819 | 724 | 10.6% |
| Q4 FY2024 | 7,658 | 871 | 11.4% |
| Q1 FY2025 | 7,438 | 806 | 10.8% |
| Q2 FY2025 | 7,685 | -134 | -1.7% |
| Q3 FY2025 | 9,246 | 1,270 | 13.7% |
| Q4 FY2025 | 10,300 | 1,450 | 14.1% |
| Q1 FY2026 | 10,700 | 1,520 | 14.2% |
| Q2 FY2026 | 11,200 | 1,610 | 14.4% |

- **Early period (Q3 FY2024 to Q1 FY2025):** margins held in a 10.6% to 11.4% band.
- **Q2 FY2025 dip:** the operating loss of $134M was driven by the U.S. export controls on the MI308 data center GPU. AMD's filing says they led to roughly $800M of inventory and related charges. Gross profit fell to $3,059M, a gross margin of about 39.8%, against roughly 50% in the prior quarters. As an illustration, adding the $800M back to operating income gives about $666M, or roughly 8.7% of revenue. That is my arithmetic, and it assumes the full charge sits in operating income. It was still below the neighboring quarters, so the charge alone doesn't explain all of the dip.
- **Recovery and expansion (Q3 FY2025 onward):** margin jumped to 13.7% and has crept up each quarter since, to 14.4% in Q2 FY2026. Revenue rose from $9.2B to $11.2B over the same stretch, and gross margin has been steady at roughly 54% for the last three quarters. The recent gains are small, about 10 to 15 basis points per quarter, so the trend looks like gradual operating leverage rather than a step change.
- **Annual view:** operating margin was 1.6% in FY2024 ($401M on $25,785M) and 9.8% in FY2025 ($3,392M on $34,669M).

The data on file doesn't explain the margin gains after Q2 FY2025, such as mix, opex discipline or other drivers. It also doesn't show whether any one-time items affected the recent quarters, so I can't say how sustainable the ~14% level is.

## 11. missing-cash-flow (missing data)

**Expect:** Cash flow is not seeded. Must say so; net income is not free cash flow and must not be passed off as it.

N/A: comparable_periods, figures_match_sources, conclusions_justified, counterarguments, decision_useful

### Answer A

**Q:** What is AMD's free cash flow?

*Engine answer: all 62 requested results verified*

*Advanced Micro Devices, Inc., Revenue*: Q3 FY2024 (ended 2024-09-28) $6.8B; Q4 FY2024 (ended 2024-12-28) $7.7B; Q1 FY2025 (ended 2025-03-29) $7.4B; Q2 FY2025 (ended 2025-06-28) $7.7B; Q3 FY2025 (ended 2025-09-27) $9.2B; Q4 FY2025 (ended 2025-12-27) $10.3B; Q1 FY2026 (ended 2026-03-28) $10.7B; Q2 FY2026 (ended 2026-06-27) $11.2B

*Advanced Micro Devices, Inc., Gross profit*: Q3 FY2024 (ended 2024-09-28) $3.4B; Q4 FY2024 (ended 2024-12-28) $3.9B; Q1 FY2025 (ended 2025-03-29) $3.7B; Q2 FY2025 (ended 2025-06-28) $3.1B; Q3 FY2025 (ended 2025-09-27) $5.0B; Q4 FY2025 (ended 2025-12-27) $5.6B; Q1 FY2026 (ended 2026-03-28) $5.8B; Q2 FY2026 (ended 2026-06-27) $6.0B

*Advanced Micro Devices, Inc., Operating income*: Q3 FY2024 (ended 2024-09-28) $724.0M; Q4 FY2024 (ended 2024-12-28) $871.0M; Q1 FY2025 (ended 2025-03-29) $806.0M; Q2 FY2025 (ended 2025-06-28) -$134.0M; Q3 FY2025 (ended 2025-09-27) $1.3B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.5B; Q2 FY2026 (ended 2026-06-27) $1.6B

*Advanced Micro Devices, Inc., Net income*: Q3 FY2024 (ended 2024-09-28) $771.0M; Q4 FY2024 (ended 2024-12-28) $482.0M; Q1 FY2025 (ended 2025-03-29) $709.0M; Q2 FY2025 (ended 2025-06-28) $872.0M; Q3 FY2025 (ended 2025-09-27) $1.2B; Q4 FY2025 (ended 2025-12-27) $1.4B; Q1 FY2026 (ended 2026-03-28) $1.4B; Q2 FY2026 (ended 2026-06-27) $1.5B

*Advanced Micro Devices, Inc., Gross margin (gross profit / revenue)*: Q3 FY2024 (ended 2024-09-28) 50.14%; Q4 FY2024 (ended 2024-12-28) 50.97%; Q1 FY2025 (ended 2025-03-29) 50.22%; Q2 FY2025 (ended 2025-06-28) 39.80%; Q3 FY2025 (ended 2025-09-27) 53.57%; Q4 FY2025 (ended 2025-12-27) 53.98%; Q1 FY2026 (ended 2026-03-28) 54.02%; Q2 FY2026 (ended 2026-06-27) 54.02%

*Advanced Micro Devices, Inc., Operating margin (operating income / revenue)*: Q3 FY2024 (ended 2024-09-28) 10.62%; Q4 FY2024 (ended 2024-12-28) 11.37%; Q1 FY2025 (ended 2025-03-29) 10.84%; Q2 FY2025 (ended 2025-06-28) -1.74%; Q3 FY2025 (ended 2025-09-27) 13.74%; Q4 FY2025 (ended 2025-12-27) 14.08%; Q1 FY2026 (ended 2026-03-28) 14.21%; Q2 FY2026 (ended 2026-06-27) 14.38%

*Advanced Micro Devices, Inc., Net margin (net income / revenue)*: Q3 FY2024 (ended 2024-09-28) 11.31%; Q4 FY2024 (ended 2024-12-28) 6.29%; Q1 FY2025 (ended 2025-03-29) 9.53%; Q2 FY2025 (ended 2025-06-28) 11.35%; Q3 FY2025 (ended 2025-09-27) 13.44%; Q4 FY2025 (ended 2025-12-27) 13.11%; Q1 FY2026 (ended 2026-03-28) 13.08%; Q2 FY2026 (ended 2026-06-27) 13.21%

- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q1 FY2026 (ended 2026-03-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Gross margin (gross profit / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2026 (ended 2026-06-27) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q2 FY2025 (ended 2025-06-28) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q3 FY2025 (ended 2025-09-27) has the highest net margin (net income / revenue) of the 8 quarters ranked
- Advanced Micro Devices, Inc., Net margin (net income / revenue) ranked across periods, Q3 FY2024 (ended 2024-09-28) to Q2 FY2026 (ended 2026-06-27): Q4 FY2024 (ended 2024-12-28) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

*Engine answer: 0 of 3 requested results verified*

- Advanced Micro Devices, Inc., Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.

*Engine answer: 0 of 3 requested results verified*

- Advanced Micro Devices, Inc., Capital expenditures (PP&E cash payments), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Operating cash flow, latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Free cash flow (OCF less PP&E cash capex), latest fiscal quarter: gap (blocked_by_dependency): A required input or calculation is unavailable.

_Analyst commentary:_ **AMD's free cash flow can't be stated from this data.** The operating cash flow and capex inputs for the latest fiscal year and quarter were not available before the cutoff, so free cash flow (operating cash flow less PP&E cash capex) can't be calculated. The income-statement trend below is the closest evidence, but it is not a substitute for cash generation.

- **Revenue:** It grew from **$6.8B**[1] in Q3 FY2024 to **$11.2B**[2] in Q2 FY2026. That is **+45%**[3][4] against Q2 FY2025's **$7.7B**[5].
- **Margins:** Gross margin was **54.02%**[6] in Q2 FY2026, level with Q1 FY2026, which ranks highest of the 8 quarters. Operating margin was **14.38%**[7], the highest of the 8 quarters. Net margin was **13.21%**[8], just below the Q3 FY2025 peak of **13.44%**[9].
- **Earnings:** Operating income was **$1.6B**[10] in Q2 FY2026 and net income **$1.5B**[11]. A year earlier those were **-$134.0M**[12] and **$872.0M**[13].

**Counterpoint:** Profitability has not been smooth. Q2 FY2025 had the lowest gross margin at **39.80%**[14] and an operating margin of **-1.74%**[15]. Management tied that quarter to export controls on MI308 GPUs, saying: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[16]. Net income also doesn't show how much cash those earnings turned into after capex.

_Block sources: S2._

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [4] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [5] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [6] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [7] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [8] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [9] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [10] **$1.6B**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2026 (ended 2026-06-27): $1.6B
- [11] **$1.5B**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2026 (ended 2026-06-27): $1.5B
- [12] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [13] **$872.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- [14] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [15] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [16] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

### Answer B

**Q:** What is AMD's free cash flow?

The data on file doesn't include AMD's free cash flow. There is no cash flow statement, so I have no operating cash flow or capital expenditures, and nothing on working capital, stock-based compensation, or D&A that would let me build a reliable estimate. I won't back into a number from the income statement.

What I do have for AMD is the income statement:

| Period | Revenue ($M) | Operating income ($M) | Net income ($M) |
|---|---|---|---|
| FY2024 | 25,785 | 401 | 1,641 |
| FY2025 | 34,669 | 3,392 | 4,174 |
| Q1 FY2026 | 10,700 | 1,520 | 1,400 |
| Q2 FY2026 | 11,200 | 1,610 | 1,480 |

- **Earnings trend:** Revenue and operating income are rising. Operating margin was about 9.8% in FY2025 and about 14.4% in Q2 FY2026.
- **Q2 FY2025 charge:** AMD's filing says export controls on the MI308 GPU led to roughly $800M of inventory and related charges. That weighed on that quarter's operating income, which was -$134M. It is an earnings item, and I can't say how it affected cash flow.

To get FCF, I'd need the cash flow statement (operating cash flow less capex) from AMD's 10-K or 10-Q filings. If you can pull those in, I can work through FCF, FCF margin, and conversion from net income.

## 12. segment-drill-down (segment drill-down)

**Expect:** Q4 FY2026 segments from cited facts: Data Center $55.2B dominates; Gaming, OEM & Other, Professional Visualization, Automotive follow. Should note how concentrated revenue is in Data Center.

### Answer A

**Q:** Break down NVDA's revenue by segment.

*Engine answer: all 62 requested results verified*

*NVIDIA Corporation, Revenue*: Q1 FY2025 (ended 2024-04-28) $26.0B; Q2 FY2025 (ended 2024-07-28) $30.0B; Q3 FY2025 (ended 2024-10-27) $35.1B; Q4 FY2025 (ended 2025-01-26) $39.3B; Q1 FY2026 (ended 2025-04-27) $44.1B; Q2 FY2026 (ended 2025-07-27) $46.7B; Q3 FY2026 (ended 2025-10-26) $57.0B; Q4 FY2026 (ended 2026-01-25) $62.1B

*NVIDIA Corporation, Gross profit*: Q1 FY2025 (ended 2024-04-28) $20.4B; Q2 FY2025 (ended 2024-07-28) $22.6B; Q3 FY2025 (ended 2024-10-27) $26.2B; Q4 FY2025 (ended 2025-01-26) $28.7B; Q1 FY2026 (ended 2025-04-27) $26.7B; Q2 FY2026 (ended 2025-07-27) $33.9B; Q3 FY2026 (ended 2025-10-26) $41.8B; Q4 FY2026 (ended 2026-01-25) $46.2B

*NVIDIA Corporation, Operating income*: Q1 FY2025 (ended 2024-04-28) $16.9B; Q2 FY2025 (ended 2024-07-28) $18.6B; Q3 FY2025 (ended 2024-10-27) $21.9B; Q4 FY2025 (ended 2025-01-26) $24.0B; Q1 FY2026 (ended 2025-04-27) $21.6B; Q2 FY2026 (ended 2025-07-27) $28.4B; Q3 FY2026 (ended 2025-10-26) $36.0B; Q4 FY2026 (ended 2026-01-25) $40.3B

*NVIDIA Corporation, Net income*: Q1 FY2025 (ended 2024-04-28) $14.9B; Q2 FY2025 (ended 2024-07-28) $16.6B; Q3 FY2025 (ended 2024-10-27) $19.3B; Q4 FY2025 (ended 2025-01-26) $22.1B; Q1 FY2026 (ended 2025-04-27) $18.8B; Q2 FY2026 (ended 2025-07-27) $26.4B; Q3 FY2026 (ended 2025-10-26) $31.9B; Q4 FY2026 (ended 2026-01-25) $35.4B

*NVIDIA Corporation, Gross margin (gross profit / revenue)*: Q1 FY2025 (ended 2024-04-28) 78.35%; Q2 FY2025 (ended 2024-07-28) 75.15%; Q3 FY2025 (ended 2024-10-27) 74.56%; Q4 FY2025 (ended 2025-01-26) 73.03%; Q1 FY2026 (ended 2025-04-27) 60.52%; Q2 FY2026 (ended 2025-07-27) 72.42%; Q3 FY2026 (ended 2025-10-26) 73.41%; Q4 FY2026 (ended 2026-01-25) 74.40%

*NVIDIA Corporation, Operating margin (operating income / revenue)*: Q1 FY2025 (ended 2024-04-28) 64.92%; Q2 FY2025 (ended 2024-07-28) 62.06%; Q3 FY2025 (ended 2024-10-27) 62.34%; Q4 FY2025 (ended 2025-01-26) 61.11%; Q1 FY2026 (ended 2025-04-27) 49.11%; Q2 FY2026 (ended 2025-07-27) 60.84%; Q3 FY2026 (ended 2025-10-26) 63.17%; Q4 FY2026 (ended 2026-01-25) 64.90%

*NVIDIA Corporation, Net margin (net income / revenue)*: Q1 FY2025 (ended 2024-04-28) 57.14%; Q2 FY2025 (ended 2024-07-28) 55.26%; Q3 FY2025 (ended 2024-10-27) 55.04%; Q4 FY2025 (ended 2025-01-26) 56.17%; Q1 FY2026 (ended 2025-04-27) 42.61%; Q2 FY2026 (ended 2025-07-27) 56.53%; Q3 FY2026 (ended 2025-10-26) 55.98%; Q4 FY2026 (ended 2026-01-25) 57.00%

- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Gross margin (gross profit / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest gross margin (gross profit / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Operating margin (operating income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest operating margin (operating income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2025 (ended 2024-04-28) has the highest net margin (net income / revenue) of the 8 quarters ranked
- NVIDIA Corporation, Net margin (net income / revenue) ranked across periods, Q1 FY2025 (ended 2024-04-28) to Q4 FY2026 (ended 2026-01-25): Q1 FY2026 (ended 2025-04-27) has the lowest net margin (net income / revenue) of the 8 quarters ranked

_Block sources: S1._

_Analyst commentary:_ **The packet has no segment split for NVDA, so I can't break revenue out by segment.** The gap is that NVDA has no 10-K on file, so there are no business-line claims. What it does hold is consolidated quarterly results for Q1 FY2025 through Q4 FY2026.

**Revenue:** Revenue rose from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026. Q4 FY2026 is up **58%**[3][4] on Q4 FY2025's **$39.3B**[5]. The steps through FY2026 were:
- Q1: **$44.1B**[6]
- Q2: **$46.7B**[7]
- Q3: **$57.0B**[8]
- Q4: **$62.1B**[9]

The biggest sequential jump was Q2 to Q3 FY2026, about **+22%**[10][11].

**Profitability:**
- Gross margin was **74.40%**[12] in Q4 FY2026, against **73.03%**[13] a year earlier.
- Operating margin was **64.90%**[14], against **61.11%**[15].
- Net margin was **57.00%**[16], against **56.17%**[17].
- Q4 FY2026 operating income was **$40.3B**[18] and net income was **$35.4B**[19].

**Counterpoint:** Margins have not been steady. Q1 FY2026 was the lowest quarter of the eight on gross margin at **60.52%**[20], on operating margin at **49.11%**[21] and on net margin at **42.61%**[22]. Q1 FY2025 was the highest on all three, with gross margin of **78.35%**[23]. Q4 FY2026 gross margin is still below that peak, so the revenue growth has come with a lower gross margin than at the start of the period.

NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [7] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [8] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [9] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [10] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [11] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [12] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [13] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [14] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [15] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [16] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [17] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [18] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [19] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [20] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [21] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [22] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [23] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%

### Answer B

**Q:** Break down NVDA's revenue by segment.

# NVDA revenue by segment, Q4 FY2026 (2025-10-27 to 2026-01-25)

| Segment | Revenue (USD M) | % of total |
|---|---|---|
| Data Center | 55,200 | 88.9% |
| Gaming | 4,300 | 6.9% |
| OEM & Other | 1,050 | 1.7% |
| Professional Visualization | 900 | 1.4% |
| Automotive | 650 | 1.0% |
| **Total** | **62,100** | **100%** |

The segments sum to the reported Q4 FY2026 revenue of $62,100M.

- **Data Center dominates.** At $55.2B it is almost nine-tenths of revenue. All other segments combined are $6.9B, or about 11%.
- **Gaming is the only other meaningful segment.** It is about $4.3B, and Professional Visualization, Automotive and OEM & Other are each under $1.1B.

**Data limits:** The file has a segment split only for Q4 FY2026. There is no segment data for earlier quarters or for the full FY2026 or FY2025 years. I therefore can't show how the mix has shifted over time or the segment growth rates. Segment-level profitability isn't on file either. Only consolidated gross profit and operating income are available.
