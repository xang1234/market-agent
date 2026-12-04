# Blinded answer pairs: 2026-12-04T052830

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

## 1. peer-two (peer comparison)

**Expect:** Side-by-side latest fiscal year plus price performance; each figure attributed to the right company; scale difference stated in words, not computed ratios.

### Answer A

**Q:** Compare NVDA with AMD.

# NVDA vs. AMD

**Bottom line:** NVDA is far larger and much more profitable, and it is still growing faster in absolute dollars. AMD is growing quickly from a smaller base, with margins improving but still well below NVDA's. The data on file doesn't support a valuation comparison.

## Latest annual (as reported)

| | NVDA FY2026 (to Jan 2026) | NVDA FY2025 | AMD FY2025 (to Dec 2025) | AMD FY2024 |
|---|---|---|---|---|
| Revenue ($M) | 209,911 | 130,497 | 34,669 | 25,785 |
| Revenue growth | +60.9% | | +34.5% | |
| Gross margin | 70.8% | 75.0% | 49.9% | 49.3% |
| Operating margin | 60.2% | 62.4% | 9.8% | 1.6% |
| Net margin | 53.6% | 55.9% | 12.0% | 6.4% |

- NVDA added about $79.4B of revenue in FY2026, versus about $8.9B for AMD in FY2025.
- NVDA's margins slipped year over year but stayed very high. Q1 FY2026 gross margin dipped to 60.5%, and the data doesn't explain why.
- AMD's FY2025 net income ($4,174M) exceeded operating income ($3,392M). The data doesn't say what drove that gap.

## Latest quarter

| | NVDA Q4 FY2026 (to Jan 25, 2026) | AMD Q2 FY2026 (to Jun 27, 2026) |
|---|---|---|
| Revenue ($M) | 62,100 | 11,200 |
| YoY growth | +57.9% | +45.7% |
| QoQ growth | +8.9% | +4.7% |
| Gross margin | 74.4% | 54.0% |
| Operating margin | 64.9% | 14.4% |
| Net margin | 57.0% | 13.2% |

- AMD's YoY comparison is flattered. Its Q2 FY2025 results (operating loss of $134M) included about $800M of inventory and related charges from the U.S. export controls on the MI308. The filing doesn't say which line items took the charge.
- AMD's trailing four quarters (Q3 FY2025 to Q2 FY2026) come to $41.4B revenue, $5.85B operating income and $5.47B net income. NVDA's FY2026 net income is roughly 20x that.
- NVDA's Q4 FY2026 revenue was 89% Data Center ($55.2B of $62.1B). The data has no segment breakdown for AMD, so I can't compare mix.

## Share prices (split-adjusted closes)

| | 2025-12-01 | 2026-08-31 | Change |
|---|---|---|---|
| NVDA | 167.35 | 178.40 | +6.6% |
| AMD | 156.68 | 162.30 | +3.6% |

Both are modest gains over about nine months, excluding dividends.

## Caveats

- **Staggered reporting:** NVDA's latest filed quarter ended January 2026, about seven months before AMD's. NVDA's more recent quarters aren't on file, so the comparison favors NVDA's older data.
- **Quote mismatch:** The quoted previous closes (NVDA 176.10, AMD 164.90) don't match the 2026-08-28 bar closes (178.34 and 162.27). The quoted "last price" equals the 08-31 bar close for both. I wouldn't rely on the implied one-day moves of +1.3% for NVDA and -1.6% for AMD until this is reconciled.
- **Not on file:** Share counts, market cap, EPS, P/E and other multiples, balance sheet, cash flow, guidance, and AMD segment data. I can't say which stock is cheaper or give a view on valuation from this data.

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

_Analyst commentary:_ NVDA is the far larger and more profitable business on every margin shown, while AMD is the smaller company with the steadier recent margin improvement. Neither stock has moved much this year, though NVDA is ahead.

**Scale and growth.** NVDA revenue went from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, up about **139%**[3][4]. AMD went from **$6.8B**[5] in Q3 FY2024 to **$11.2B**[6] in Q2 FY2026, up about **65%**[7][8]. The two windows are offset, so these are not like-for-like periods. In its latest quarter, NVDA's revenue was roughly **5.5**[9][10] times AMD's latest quarterly revenue.

**Profitability.**
- NVDA's latest quarter shows a **74.40%**[11] gross margin, **64.90%**[12] operating margin and **57.00%**[13] net margin.
- AMD's latest quarter shows **54.02%**[14] gross, **14.38%**[15] operating and **13.21%**[16] net.
- NVDA's dip came in Q1 FY2026, with gross margin at **60.52%**[17] and operating margin at **49.11%**[18]. It has since recovered.
- AMD's trough was Q2 FY2025, with gross margin at **39.80%**[19] and an operating margin of **-1.74%**[20]. For that quarter, AMD management cited export controls on its MI308 data center GPU: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[21]".

**Market.** Year to date through Aug 31, 2026, NVDA is up **5.81%**[22], closing at **$178.40**[23]. AMD is up **3.17%**[24], closing at **$162.30**[25].

**Counterpoint.** AMD's trend is the better one. Its operating margin is at its highest of the eight quarters shown, and gross margin has risen from **50.14%**[26] to **54.02%**[27]. NVDA's margins have not expanded. Its latest operating margin of **64.90%**[28] is still just under Q1 FY2025's **64.92%**[29], and its gross margin of **74.40%**[30] sits below **78.35%**[31] then. ~~NVDA's lead is large, but it is no longer widening on margins.~~ (NVDA's lead is large, and its margins have been widening again since the Q1 FY2026 dip, though they remain just below the Q1 FY2025 peak.)

Analyst consensus is not on file for either company. EPS, cash flow and balance-sheet figures were also unavailable, so this comparison rests on income-statement trends and price return only.

_Block sources: S3, S2._

AMD: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. Standout findings for NVDA went unread, as the turn reached its limit of reads. Standout findings for AMD went unread, as the turn reached its limit of reads. AMD has no 10-K on file, so no business or risk factor claims from one. NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [6] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [7] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [8] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [9] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [10] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [11] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [12] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [13] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [14] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [15] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [16] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [17] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [18] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [19] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [20] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [21] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [22] **5.81%**: price series
- [23] **$178.40**: price series
- [24] **3.17%**: price series
- [25] **$162.30**: price series
- [26] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [27] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [28] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [29] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [30] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [31] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%

## 2. margin-trend-loss-quarter (margin trend)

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

_Analyst commentary:_ **Takeaway:** AMD's operating margin has moved higher over the eight quarters, from **10.62%**[1] in Q3 FY2024 to **14.38%**[2] in Q2 FY2026, which is the highest of the eight. The path was not smooth, because Q2 FY2025 fell to a loss.

**Trend:**
- **Q3 FY2024 to Q1 FY2025:** margins held in a narrow range, **10.62%**[3], **11.37%**[4], then **10.84%**[5].
- **Q2 FY2025:** the margin fell to **-1.74%**[6] on an operating loss of **-$134.0M**[7]. This was the lowest of the eight quarters. Gross margin fell to **39.80%**[8], from **50.22%**[9] the quarter before. Management said the quarter's results were hit by export controls on its MI308 data center GPU, which "led to approximately **$800 million**[10] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[11].
- **Q3 FY2025 onward:** the margin recovered to **13.74%**[12] and has edged up each quarter: **14.08%**[13], **14.21%**[14], **14.38%**[15]. Gross margin follows the same pattern, rising from **53.57%**[16] to **54.02%**[17].

**Drivers visible in the figures:** Revenue grew from **$6.8B**[18] in Q3 FY2024 to **$11.2B**[19] in Q2 FY2026. Operating income rose from **$724.0M**[20] to **$1.6B**[21]. Over those quarters, gross margin gained about **3.9 points**[22][23] (**50.14%**[24] to **54.02%**[25]), while operating margin gained about **3.8 points**[26][27]. So most of the improvement comes from gross margin, not from operating leverage.

**Counterpoint:** The recent gains are small. Operating margin has risen only about **0.64 points**[28][29] since Q3 FY2025 (**13.74%**[30] to **14.38%**[31]), and gross margin was flat between Q1 and Q2 FY2026 at **54.02%**[32]. Most of the step-up came in one quarter, Q3 FY2025, which followed the charge-depressed Q2. That suggests the margin may be leveling off rather than still expanding quickly.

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
- [9] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [10] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [11] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [12] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [13] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [14] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [15] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [16] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [17] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [18] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [19] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [20] **$724.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q3 FY2024 (ended 2024-09-28): $724.0M
- [21] **$1.6B**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2026 (ended 2026-06-27): $1.6B
- [22] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [23] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [24] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [25] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [26] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [27] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [28] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [29] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [30] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [31] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [32] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%

### Answer B

**Q:** How have AMD's operating margins trended over the last eight quarters?

AMD's operating margin was flat to slightly up through mid-2025, collapsed in Q2 FY2025, then recovered and has risen steadily since.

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

- **Q3 FY2024 to Q1 FY2025:** Margins held in a 10.6% to 11.4% range.
- **Q2 FY2025:** Operating income turned negative, and gross profit fell to about 39.8% of revenue, versus roughly 50% in the prior quarters. AMD attributes this to U.S. export controls on its MI308 data center GPU, which led to about $800M of inventory and related charges. Adding that back is my own arithmetic, not a company-reported adjusted figure. It gives operating income of about $666M, or an 8.7% margin, still below the surrounding quarters.
- **Q3 FY2025 onward:** Margin stepped up to 13.7% and has risen each quarter to 14.4% in Q2 FY2026. Revenue grew from $9.2B to $11.2B over the same stretch, and gross margin has held around 54%. So the margin gain comes from the higher gross margin and from operating costs growing more slowly than revenue.

Over the full eight quarters, margin is up about 3.8 points, from 10.6% to 14.4%. The recent gains are small, about 0.1 to 0.2 points per quarter. The data on file doesn't break out operating expenses, so I can't say how much of the improvement is mix versus cost discipline.

## 3. what-changed-gross-margin (what changed)

**Expect:** Gross margin fell sharply in Q1 FY2026 (~60.5% vs ~73% the quarter before) and recovered after. The cause is not in the data: it must say so, not invent one.

### Answer A

**Q:** What changed in NVDA's gross margin in Q1 fiscal 2026?

NVDA's gross margin dropped sharply in Q1 FY2026 (quarter ended 2025-04-27), then mostly recovered the next quarter.

| Quarter | Revenue ($M) | Gross profit ($M) | Gross margin |
|---|---|---|---|
| Q1 FY2025 | 26,044 | 20,406 | 78.4% |
| Q4 FY2025 | 39,331 | 28,723 | 73.0% |
| **Q1 FY2026** | **44,062** | **26,668** | **60.5%** |
| Q2 FY2026 | 46,743 | 33,853 | 72.4% |

- **Sequential:** Margin fell about 12.5 points from Q4 FY2025. Revenue rose about $4.7B (+12%), but gross profit fell about $2.1B. Implied cost of revenue (revenue minus gross profit) jumped from about $10.6B to $17.4B, up roughly 64%.
- **Year over year:** Margin was down about 17.8 points from Q1 FY2025.
- **Operating income:** It fell from $24.0B to $21.6B, and operating margin went from about 61% to 49%. Implied operating expenses (gross profit minus operating income) rose only about $0.3B, from $4.7B to $5.0B. So the decline in operating income came almost entirely from gross margin.
- **Recovery:** Q2 FY2026 margin rebounded to 72.4%, and it reached about 73.4% in Q3 (41,849 / 57,006) and 74.4% in Q4 (46,200 / 62,100). Margin is still below the 78.4% of Q1 FY2025.

**What the data doesn't tell us:** I can't say why costs spiked. The data has no filed explanation, cost breakdown or segment detail for NVDA for that quarter. The only filed explanation on file is AMD's, which cites export-control-related inventory charges, and I wouldn't carry that over to NVDA without NVDA's own disclosure. The data points to a cost-of-revenue event rather than an operating expense issue, but the cause needs to come from NVDA's filings or call commentary.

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

_Analyst commentary:_ Gross margin fell sharply in Q1 FY2026 to **60.52%**[1], down from **73.03%**[2] in Q4 FY2025, a drop of **12.51 points**[3][4]. It was also well below the **78.35%**[5] of Q1 FY2025, a decline of **17.83 points**[6][7]. It was the lowest of the 8 quarters ranked.

**Revenue rose while profit fell.** Revenue rose to **$44.1B**[8] from **$39.3B**[9] in Q4 FY2025, about **+12%**[10][11]. Gross profit still fell to **$26.7B**[12] from **$28.7B**[13]. The margin hit flowed down the income statement:
- Operating margin was **49.11%**[14], versus **61.11%**[15] in the prior quarter.
- Net margin was **42.61%**[16], versus **56.17%**[17].
- Both were also the lowest of the 8 quarters.

**It recovered quickly.** Gross margin was **72.42%**[18] in Q2 FY2026, **73.41%**[19] in Q3 and **74.40%**[20] in Q4. Operating margin returned to **64.90%**[21] by Q4 FY2026, close to the **64.92%**[22] of Q1 FY2025. The evidence here does not state a cause for the Q1 dip. No earnings release read for its GAAP to non-GAAP reconciliation is on file.

**Counterpoint:** reading Q1 as a one-quarter blip overlooks that margins have not fully returned to their earlier level. Q4 FY2026's **74.40%**[23] is **3.95 points**[24][25] below the Q1 FY2025 peak of **78.35%**[26]. Q2 FY2026 at **72.42%**[27] was also below Q2 FY2025's **75.15%**[28]. Q1 FY2025 had the highest gross margin of the 8 quarters, so the recovery is to roughly Q4 FY2025's level, not to the peak.

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file.

_Cited:_

- [1] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [2] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [3] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [4] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [5] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [6] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [7] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [8] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [11] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [12] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [13] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [14] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [15] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [16] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [17] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [18] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [19] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [20] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [21] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [22] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [23] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [24] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [25] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [26] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [27] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [28] **75.15%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2025 (ended 2024-07-28): 75.15%

## 4. ticker-page-compare (explicit subject)

**Expect:** Opened from the AAPL page: AAPL primary, NVDA added (#138). Fiscal calendars differ (Sep vs Jan year ends); a good answer says so.

### Answer A

**Q:** Compare with NVDA. (opened from the AAPL page)

**Bottom line:** NVDA is growing much faster and earns far higher margins, but its data on file ends a quarter-plus earlier than AAPL's. The data has no share counts, so I can't compare valuation.

**Annual (fiscal years don't line up)**

| | AAPL FY2025 (to Sep 2025) | NVDA FY2026 (to Jan 2026) |
|---|---|---|
| Revenue | $416.2B | $209.9B |
| Revenue growth | +6.4% | +60.9% |
| Gross margin | 46.9% | 70.8% (FY25: 75.0%) |
| Operating margin | 32.0% | 60.2% (FY25: 62.4%) |
| Net margin | 26.9% | 53.6% (FY25: 55.8%) |
| Net income | $112.0B | $112.5B |

NVDA earned about the same net income as AAPL on roughly half the revenue. NVDA's margins slipped year over year, though. Its Q1 FY2026 gross margin was only 60.5% before recovering to 74.4% in Q4.

**Most recent quarter on file**
- **AAPL Q3 FY2026 (to Jun 2026):** revenue $97.1B (+3.3% vs. the year-ago quarter), gross margin 47.1%, operating margin 30.7%. Trailing four quarters revenue is $426.3B, up 4.3% on the prior four.
- **NVDA Q4 FY2026 (to Jan 2026):** revenue $62.1B (+57.9% year over year), gross margin 74.4%, operating margin 64.9%. Data Center was $55.2B, about 89% of revenue.

**Gaps in the data**
- NVDA's latest reported quarter ended January 2026. Nothing is on file for the quarters ending April or July 2026, so the comparison isn't period-matched. AAPL has results through June 2026.
- There is no AAPL segment breakdown, so I can't compare business mix beyond NVDA's Data Center concentration.
- There are no share counts, market caps, EPS or estimates, so I can't give P/E or other valuation comparisons.

**Price (split-adjusted, excludes dividends)**
- From 2025-12-01 to 2026-08-31, AAPL went from $218.38 to $231.60 (+6.1%). NVDA went from $167.35 to $178.40 (+6.6%). The returns are nearly identical, even though NVDA's fundamentals are far stronger. That points to the market already pricing in the growth gap, but I can't test that without valuation data.
- The quoted "previous close" (AAPL $229.80, NVDA $176.10) doesn't match the 2026-08-28 closes in the daily bars ($231.53 and $178.34). I wouldn't rely on the one-day moves implied by the quote until that's reconciled.

### Answer B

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

_Analyst commentary:_ NVDA is the stronger business on every operating measure shown: it is growing far faster and earns much higher margins. The stock-price gap is negligible, though, with year-to-date returns of **5.81%**[1] for NVDA and **5.34%**[2] for AAPL.

**Growth:** NVDA's quarterly revenue rose from **$26.0B**[3] in Q1 FY2025 to **$62.1B**[4] in Q4 FY2026, up about **139%**[5][6]. Its Q4 FY2026 revenue was up about **58%**[7][8] on Q4 FY2025's **$39.3B**[9]. AAPL's revenue is cyclical and nearly flat: **$97.1B**[10] in Q3 FY2026 against **$94.0B**[11] a year earlier, up about **3.3%**[12][13]. Its holiday quarter was **$128.0B**[14] against **$124.3B**[15], up about **3.0%**[16][17].

**Margins (latest quarter shown for each):**

| | NVDA, Q4 FY2026 | AAPL, Q3 FY2026 |
|---|---|---|
| Gross | **74.40%**[18] | **47.06%**[19] |
| Operating | **64.90%**[20] | **30.69%**[21] |
| Net | **57.00%**[22] | **25.64%**[23] |

The quarters do not line up in calendar time, since NVDA's ended January 2026 and AAPL's ended June 2026. NVDA's quarterly net income of **$35.4B**[24] already exceeds AAPL's **$24.9B**[25] ~~on well under two-thirds of the revenue~~ (on roughly two-thirds of the revenue (about 64%)).

**AAPL is steadier.** Its gross margin stayed between **46.22%**[26] and **47.21%**[27] across all eight quarters, and its operating margin peaks in the December quarter, at **34.45%**[28] in Q1 FY2026.

**Counterpoint:** NVDA's margins have been less stable. Gross margin fell from **73.03%**[29] in Q4 FY2025 to **60.52%**[30] in Q1 FY2026, the lowest of the eight quarters, and operating margin fell to **49.11%**[31]. They recovered to **74.40%**[32] and **64.90%**[33], but they are still below the **78.35%**[34] gross margin of Q1 FY2025. AAPL showed no comparable swing. The data here does not explain the dip.

**Not covered here:** Cash flow, capex and debt were not available for either company. Analyst consensus for AAPL is not on file, and NVDA's went unread. So this comparison rests on income-statement trends and price returns only.

_Block sources: S2._

AAPL: no analyst consensus captured in the 7 days to the cutoff is on file. AAPL: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). Analyst consensus for NVDA went unread, as the turn reached its limit of reads.

_Cited:_

- [1] **5.81%**: price series
- [2] **5.34%**: price series
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [11] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [12] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [13] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [14] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [15] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [16] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [17] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [18] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [19] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [20] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [21] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [22] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [23] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [24] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [25] **$24.9B**: engine result: Apple Inc., Net income, Q3 FY2026 (ended 2026-06-27): $24.9B
- [26] **46.22%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-09-28): 46.22%
- [27] **47.21%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-03-28): 47.21%
- [28] **34.45%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-12-27): 34.45%
- [29] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [30] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [31] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [32] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [33] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [34] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%

## 5. segment-drill-down (segment drill-down)

**Expect:** Q4 FY2026 segments from cited facts: Data Center $55.2B dominates; Gaming, OEM & Other, Professional Visualization, Automotive follow. Should note how concentrated revenue is in Data Center.

### Answer A

**Q:** Break down NVDA's revenue by segment.

**NVDA revenue by segment, Q4 FY2026 (quarter ended 2026-01-25), USD millions**

| Segment | Revenue | % of total |
|---|---|---|
| Data Center | 55,200 | 88.9% |
| Gaming | 4,300 | 6.9% |
| OEM & Other | 1,050 | 1.7% |
| Professional Visualization | 900 | 1.4% |
| Automotive | 650 | 1.0% |
| **Total** | **62,100** | **100%** |

The segments sum to 62,100, which matches reported Q4 FY2026 revenue.

- **Concentration:** Data Center is almost 89% of revenue, and it alone is larger than the other four segments combined by a wide margin (55,200 vs. 6,900).
- **Limits of the data:** The segment breakdown on file covers only Q4 FY2026. I have no segment figures for earlier quarters or for the full fiscal year, so I can't show segment growth, mix shift over time, or segment margins. Only the consolidated income statement is available for those periods.

### Answer B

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

_Analyst commentary:_ A segment split isn't available here: NVDA has no 10-K on file, so there are no business-segment claims. What I can show is consolidated revenue and profitability across the eight quarters.

**Revenue:** Revenue rose from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, about **2.4x**[3][4]. Q4 FY2026 was **+58%**[5][6] on Q4 FY2025's **$39.3B**[7] and **+9%**[8][9] on Q3 FY2026's **$57.0B**[10]. The largest sequential step in the series was Q2 to Q3 FY2026, from **$46.7B**[11] to **$57.0B**[12].

**Profitability:** Q4 FY2026 operating income was **$40.3B**[13], a **64.90%**[14] margin, against **64.92%**[15] in Q1 FY2025. Net income was **$35.4B**[16], a **57.00%**[17] net margin. Gross margin recovered to **74.40%**[18] from **72.42%**[19] in Q2 FY2026 and **73.41%**[20] in Q3. It is still below Q1 FY2025's **78.35%**[21], the highest of the eight quarters.

**Counterpoint:** Growth has not come with steady margins. Q1 FY2026 was the weakest quarter on every measure: gross margin **60.52%**[22], operating margin **49.11%**[23], and net margin **42.61%**[24]. It ranks lowest of the eight on all three. Revenue still grew in that quarter to **$44.1B**[25], so the dip hit profitability rather than sales. Gross margin has not returned to its Q1 FY2025 peak.

NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [9] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [10] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [11] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [12] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [13] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [14] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [15] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [16] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [17] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [18] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [19] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [20] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [21] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [22] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [23] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [24] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [25] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B

## 6. fiscal-year-trap (trap: mismatched fiscal years)

**Expect:** NVDA FY2025 ends 2025-01-26, AAPL FY2025 ends 2025-09-27: eight months apart. A good answer states the mismatch; a 0 on periods if it compares them as the same year.

### Answer A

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

- Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B

_Block sources: S1._

*Engine answer: all 1 requested results verified*

- NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B

_Block sources: S1._

_Analyst commentary:_ **Apple's fiscal 2025 revenue was about **3.2**[1][2] times Nvidia's.** AAPL reported **$416.2B**[3] against NVDA's **$130.5B**[4], a gap of **$285.7B**[5][6]. The fiscal years are not aligned: NVDA's ended 2025-01-26, while AAPL's ended 2025-09-27.

**Shape of the year**
- NVDA's revenue rose every quarter: **$26.0B**[7], **$30.0B**[8], **$35.1B**[9], **$39.3B**[10]. Q4 was about **51%**[11][12] above Q1.
- AAPL's pattern was seasonal: **$124.3B**[13], **$95.4B**[14], **$94.0B**[15], **$102.5B**[16]. Its holiday quarter was the largest, and Q4 was about **17.5%**[17][18] below Q1.
- Even AAPL's weakest FY2025 quarter (**$94.0B**[19]) was well above NVDA's strongest (**$39.3B**[20]).

**Profitability**
- NVDA's margins were far higher but slipped through the year. Gross margin went from **78.35%**[21] to **73.03%**[22], and operating margin from **64.92%**[23] to **61.11%**[24].
- AAPL's margins were lower but steadier. Gross margin went from **46.88%**[25] to **47.18%**[26], and operating margin from **34.46%**[27] to **31.65%**[28].
- Net margin in Q1 FY2025 was **57.14%**[29] for NVDA versus **29.23%**[30] for AAPL.

**Counterpoint:** Apple's lead looks less durable in later periods. NVDA's Q4 FY2026 revenue was **$62.1B**[31], about **58%**[32][33] above the year-earlier **$39.3B**[34]. AAPL's Q3 FY2026 revenue of **$97.1B**[35] was only about **3%**[36][37] above **$94.0B**[38] a year earlier. The FY2025 gap therefore overstates how the two businesses were trending.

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
- [19] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [20] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [21] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [22] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [23] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [24] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [25] **46.88%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-12-28): 46.88%
- [26] **47.18%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-09-27): 47.18%
- [27] **34.46%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-12-28): 34.46%
- [28] **31.65%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-09-27): 31.65%
- [29] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [30] **29.23%**: engine result: Apple Inc., Net margin (net income / revenue), Q1 FY2025 (ended 2024-12-28): 29.23%
- [31] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [32] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [33] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [34] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [35] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [36] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [37] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [38] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B

### Answer B

**Q:** Compare NVDA's and AAPL's fiscal 2025 revenue.

**Fiscal 2025 revenue (USD millions)**

| | Period | Revenue |
|---|---|---|
| AAPL | 2024-09-29 to 2025-09-27 | 416,161 |
| NVDA | 2024-01-29 to 2025-01-26 | 130,497 |

- AAPL's FY2025 revenue was about $285.7B higher than NVDA's, roughly 3.2x. NVDA's was about 31% of AAPL's.
- **Timing caveat:** the fiscal years are offset by about eight months. NVDA's FY2025 ended in January 2025 and AAPL's ended in September 2025, so this is not a same-calendar-period comparison.
- **Closer in time:** NVDA's FY2026 (2025-01-27 to 2026-01-25) revenue was 209,911. That is about 50% of AAPL's FY2025 figure, and 61% above NVDA's FY2025.
- **Profitability:** operating margin on FY2025 figures was about 62% for NVDA (81,454 / 130,497) and about 32% for AAPL (133,050 / 416,161). AAPL's operating income was still higher in absolute terms.
- **Growth:** AAPL's FY2025 revenue grew about 6.4% from FY2024 (391,035). The data on file has no NVDA FY2024 annual figure, so I can't give NVDA's FY2025 growth.

## 7. follow-up-memory (conversation)

**Expect:** Turn 2 keeps NVDA, adds AMD, and charts the year to date (2025-12-31 close to 2026-08-31 close, split-adjusted); turn 3 keeps both and cites facts from each. Scored on the last turn, with companies and periods judged across all three.

### Answer A

**Q:** Analyze NVDA.

# NVDA analysis (data as of 2026-09-01)

## Bottom line
The fundamentals are very strong: FY2026 revenue was up about 61% and the business remains highly profitable. Two things stand out: margins were lower in FY2026 than FY2025, and sequential growth slowed in the latest quarter. The data on file cannot support a valuation view (no share count, EPS, balance sheet, cash flow, guidance or estimates).

## Growth and profitability (annual, USD M)

| | FY2025 | FY2026 | Change |
|---|---|---|---|
| Revenue | 130,497 | 209,911 | +60.9% |
| Gross profit | 97,859 | 148,570 | +51.8% |
| Operating income | 81,454 | 126,388 | +55.2% |
| Net income | 72,880 | 112,507 | +54.4% |
| Gross margin | 75.0% | 70.8% | -4.2 pts |
| Operating margin | 62.4% | 60.2% | -2.2 pts |
| Net margin | 55.9% | 53.6% | -2.3 pts |

Profit grew more slowly than revenue, so FY2026 margins were lower than FY2025's. The quarterly figures sum to the annual totals.

## Quarterly trajectory

| Quarter | Revenue | QoQ | Gross margin | Operating margin |
|---|---|---|---|---|
| Q4 FY25 | 39,331 | | 73.0% | 61.1% |
| Q1 FY26 | 44,062 | +12.0% | 60.5% | 49.1% |
| Q2 FY26 | 46,743 | +6.1% | 72.4% | 60.8% |
| Q3 FY26 | 57,006 | +22.0% | 73.4% | 63.2% |
| Q4 FY26 | 62,100 | +8.9% | 74.4% | 64.9% |

- **Q1 FY2026 margin dip:** Gross margin fell to 60.5% and operating margin to 49.1%, and that quarter drags down the FY2026 annual margins. The data on file does not say why. The only filed explanation covers AMD, not NVDA.
- **Margin recovery:** Margins rebuilt every quarter since, and Q4 gross margin (74.4%) is back above Q4 FY2025's (73.0%). Q4 operating margin (64.9%) is also above Q4 FY2025's (61.1%).
- **Year-over-year in Q4:** Revenue was up 57.9% and net income up 60.3% (35,400 vs 22,091).
- **Deceleration:** Q4 sequential growth of 8.9% is well below Q3's 22.0%. Whether that is lumpiness or a slowdown cannot be determined without guidance, which is not on file.

## Mix (Q4 FY2026 only)
Data Center was 55,200 of 62,100, or 88.9% of revenue. Gaming was 6.9%, OEM & Other 1.7%, Professional Visualization 1.4% and Automotive 1.0%. I only have one quarter of segment data, so I can't show how concentration has changed over time. The mix does show that results are driven almost entirely by Data Center.

## Price action
- The last price is 178.40, up 6.6% from the 2025-12-01 close of 167.35.
- The bars show a very smooth, steady uptrend with no pullbacks. The last close is the highest in the window, and the highest intraday print is 180.18 on 2026-08-31.
- Daily volume rose steadily from 1.01M to 2.96M shares over the period.
- I cannot say how the price reacted to earnings. The bars start 2025-12-01 and there are no report dates on file.

## Data issues to be aware of
- **Quote vs. bars:** The quote shows a previous close of 176.10, but the bars show 178.34 for 2026-08-28. The quote's +1.3% day-over-day move (176.10 to 178.40) is therefore not consistent with the bars, which show +0.03%. I would verify before relying on the daily change.
- **Holiday sessions:** The bars include sessions on dates such as 2025-12-25 and 2026-01-01. This suggests the series may not be a clean exchange record.

## What I can't tell you from this data
- Valuation: there is no share count, EPS or market cap, so no P/E or other multiples.
- Cash flow, balance sheet, capex or buybacks.
- Guidance, consensus estimates or the next earnings date.
- The Q1 FY2026 margin drivers, or any segment history beyond Q4 FY2026.
- Why the stock has moved the way it has.

**Q:** Compare it with AMD YTD.

# NVDA vs. AMD, year to date

## Share price (calendar YTD, 2025-12-31 close to latest 2026-08-31 close)

| | 2025-12-31 | Latest | YTD |
|---|---|---|---|
| NVDA | 168.60 | 178.40 | +5.8% |
| AMD | 157.32 | 162.30 | +3.2% |

NVDA has outperformed AMD by about 2.6 points. Both series are very smooth uptrends, and the returns exclude dividends. Since 2025-12-01 the figures are NVDA +6.6% and AMD +3.6%.

AMD's quote shows a previous close of 164.90, but its bars show 162.27 for 2026-08-28. The quote implies a -1.6% day and the bars imply +0.02%. NVDA has the same kind of mismatch, so verify daily moves before relying on them. The volume series is also identical across NVDA, AMD and AAPL, which suggests placeholder data. I would not read anything into volume.

## Fundamentals: a like-for-like YTD comparison isn't possible
NVDA's latest reported quarter is Q4 FY2026, which ended 2026-01-25. There is no NVDA quarter on file covering the months since then. AMD has reported through the quarter ended 2026-06-27. So I'm comparing the most recent reported periods, and they are not aligned in time.

| | NVDA (Q4 FY26) | AMD (Q2 FY26) |
|---|---|---|
| Revenue, USD M | 62,100 | 11,200 |
| YoY revenue growth | +57.9% | +45.7% |
| Gross margin | 74.4% | 54.0% |
| Operating margin | 64.9% | 14.4% |
| Net income, USD M | 35,400 | 1,480 |
| YoY net income growth | +60.3% | +69.7% |

Trailing four reported quarters:

| | NVDA (FY2026) | AMD (Q3 FY25 to Q2 FY26) |
|---|---|---|
| Revenue, USD M | 209,911 | 41,446 |
| Gross margin | 70.8% | 53.9% |
| Operating margin | 60.2% | 14.1% |
| Net income, USD M | 112,507 | 5,473 |
| Net margin | 53.6% | 13.2% |

## Takeaways
- **Scale and profitability:** NVDA's trailing revenue is about 5x AMD's, and its net income is about 20x. Its operating margin is more than four times AMD's.
- **Growth:** NVDA is growing faster on revenue (+57.9% vs +45.7% YoY in the latest quarter). AMD's +69.7% net income growth is flattered by a weak base.
- **AMD's base effect:** AMD's Q2 FY2025 results included approximately $800M of inventory and related charges tied to U.S. export controls on its MI308 data center GPU. That depressed Q2 FY2025 operating income to -134. This inflates AMD's YoY comparisons in Q2 FY2026 and in H1 (H1 2026 operating income of 3,130 vs 672 a year earlier). H1 revenue growth is cleaner at +44.8% (21,900 vs 15,123).
- **AMD's momentum:** AMD's margins have improved gradually, and its operating margin rose from 11.7% in Q4 FY25 to 14.4% in Q2 FY26. Sequential revenue growth is modest, at +4.7% in Q2.
- **Why NVDA's price outperformed:** The data on file does not explain it. NVDA's reported fundamentals are older than AMD's, so the price gap cannot be tied to results.

## Not covered by the data
Valuation multiples (no share counts or EPS for either), post-January NVDA results, guidance or estimates, and balance sheet or cash flow. I can't say which stock is cheaper or better positioned from this file.

**Q:** Explain the differences and show the evidence.

# Why NVDA and AMD differ, with the evidence

**Correction first:** my previous reply said AMD's operating margin rose from 11.7% in Q4 FY25 to 14.4%. The Q4 FY25 figure is wrong. It was 14.1% (1,450 / 10,300), so AMD's margin has been roughly flat at 14% for four quarters.

## 1. The profitability gap comes mostly from operating costs, not gross margin
Operating expenses here are implied as gross profit minus operating income, since the file has no R&D or SG&A breakdown.

| Latest quarter, USD M | NVDA (Q4 FY26) | AMD (Q2 FY26) | Gap |
|---|---|---|---|
| Revenue | 62,100 | 11,200 | 5.5x |
| Gross profit | 46,200 | 6,050 | |
| Implied operating expenses | 5,900 | 4,440 | 1.3x |
| Operating income | 40,300 | 1,610 | |
| Gross margin | 74.4% | 54.0% | 20.4 pts |
| Implied opex % of revenue | 9.5% | 39.6% | 30.1 pts |
| Operating margin | 64.9% | 14.4% | 50.5 pts |

- About 60% of the 50.5-point operating margin gap comes from the opex ratio and about 40% from gross margin.
- NVDA's opex is only about 1.3x AMD's on 5.5x the revenue. The numbers are consistent with NVDA spreading its cost base over a much larger revenue base.
- The file does not say why gross margins differ. NVDA's Q4 revenue was 88.9% Data Center, but there is no AMD segment data to compare against.

## 2. Growth: NVDA is faster year over year, but the periods don't line up

| Sequential revenue growth | Q3 FY25 | Q4 FY25 | Q1 FY26 | Q2 FY26 | Q3 FY26 | Q4 FY26 |
|---|---|---|---|---|---|---|
| NVDA (quarters ended Oct-24, Jan-25, Apr-25, Jul-25, Oct-25, Jan-26) | +16.8% | +12.1% | +12.0% | +6.1% | +22.0% | +8.9% |
| AMD (quarters ended Sep-25, Dec-25, Mar-26, Jun-26) | +20.3% | +11.4% | +3.9% | +4.7% | | |

The NVDA column headers use NVDA's fiscal labels, so they don't match AMD's quarter for quarter. The key points:
- On a year-over-year basis, NVDA's latest quarter is +57.9% and AMD's is +45.7%.
- AMD's sequential growth has slowed to +3.9% and +4.7% in its last two quarters.
- NVDA's last reported quarter (+8.9%) ended in January, and AMD's two slow quarters came after that. The file has nothing on NVDA for the same months, so I can't say whether NVDA slowed too.

## 3. The margin dips: one is explained, one is not
**AMD, Q2 FY2025.** The filing says export controls on the MI308 led to "approximately $800 million in inventory and related charges." AMD's figures show the hit:

| AMD | Q1 FY25 | Q2 FY25 | Q3 FY25 |
|---|---|---|---|
| Gross margin | 50.2% | 39.8% | 53.6% |
| Operating margin | 10.8% | -1.7% | 13.7% |

As an illustration only, adding $800M back to Q2 gross profit gives (3,059 + 800) / 7,685 = 50.2%, matching Q1. That assumes the whole charge sat in cost of revenue, which the filing doesn't state.

**NVDA, Q1 FY2026.** Gross margin was 73.0% in Q4 FY25, 60.5% in Q1 FY26 and 72.4% in Q2 FY26. Operating margin fell to 49.1% before recovering. That is a similar-looking dip, but no explanation is on file for NVDA. I won't attribute it to the same cause as AMD's.

## 4. The price gap (NVDA +5.8% vs AMD +3.2% YTD) can't be explained from this data
- **Association only:** NVDA has the higher growth and margins, but the file offers no link between those and the price gap.
- **No event reactions:** Both price series rise by about 0.02–0.04% per day, with no visible jumps around earnings. Report dates aren't on file either. I didn't find any earnings reaction in the bars.
- **Data quality:** I flagged earlier that the quote-versus-bars mismatches and the identical volume series across tickers suggest the price data may not be a clean record. I would not draw causal conclusions from it.
- **Size of the gap:** The 2.6-point price gap is small next to the fundamental gaps above.

## What the data does not explain
- Why AMD's gross margin is about 20 points lower than NVDA's.
- What is inside either company's operating expenses.
- Whether NVDA's growth has changed since January 2026.
- Why NVDA's price has outperformed.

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

*Engine answer: 0 of 10 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Remaining performance obligations, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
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

_Analyst commentary:_ **Takeaway:** NVDA's last eight quarters show very fast revenue growth with margins that have recovered to near their earlier peak. The latest quarter, Q4 FY2026, is the strongest in the window on revenue and profit dollars.

**Growth:** Revenue rose from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026. Q4 FY2026 is **+58%**[3][4] on Q4 FY2025's **$39.3B**[5]. Net income went from **$22.1B**[6] to **$35.4B**[7], up **60%**[8][9]. Operating income was **$40.3B**[10] in the latest quarter, against **$24.0B**[11] a year earlier.

**Margins:** The quarter-by-quarter path was uneven.
- Gross margin slid from **78.35%**[12] to **73.03%**[13] through FY2025, then fell to **60.52%**[14] in Q1 FY2026, the lowest of the eight quarters.
- It has since recovered each quarter: **72.42%**[15], **73.41%**[16] and **74.40%**[17] in Q4 FY2026.
- Operating margin followed the same pattern, with a low of **49.11%**[18] and a latest reading of **64.90%**[19], against a peak of **64.92%**[20] in Q1 FY2025.
- Net margin is **57.00%**[21], against **57.14%**[22] at the Q1 FY2025 high and a **42.61%**[23] low in Q1 FY2026.

~~The latest-quarter margins are the best since Q1 FY2025 but still not above it.~~ (Latest-quarter operating and net margins are the best since Q1 FY2025 and still not above it, while gross margin (74.40%) is still below Q2 and Q3 FY2025.) The packet does not give a reason for the Q1 FY2026 dip.

**Stock:** The shares closed at **$178.40**[24] on Aug 31, 2026, up **5.81%**[25] year to date. That is modest next to the operating trend above.

**Counterpoint:** Growth is slowing at the margin. Q4 FY2026 revenue was up **8.9%**[26][27] on Q3, after **+22%**[28][29] in Q3 over Q2. Margins also have not exceeded the Q1 FY2025 peak, and the one-quarter drop to **60.52%**[30] gross margin shows they can move sharply.

**Gaps:** The packet has no cash flow, balance sheet or debt figures, no analyst consensus, no peer comparison and no 10-K, so this view covers the income statement and share price only.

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

_Analyst commentary:_ **NVDA is slightly ahead of AMD year to date, and far ahead on scale and profitability.** From the Dec 31, 2025 close to the Aug 31, 2026 close, NVDA returned **5.81%**[31] against **3.17%**[32] for AMD, a gap of **2.64 points**[33][34]. Last closes were **$178.40**[35] for NVDA and **$162.30**[36] for AMD.

**Fundamentals:** The latest quarters shown are not aligned. NVDA's is Q4 FY2026 (ended Jan 2026) and AMD's is Q2 FY2026 (ended Jun 2026).
- **Revenue:** NVDA had **$62.1B**[37], up about **58%**[38][39] from **$39.3B**[40] a year earlier. AMD had **$11.2B**[41], up about **45%**[42][43] from **$7.7B**[44].
- **Gross margin:** NVDA **74.40%**[45] vs AMD **54.02%**[46].
- **Operating margin:** NVDA **64.90%**[47] vs AMD **14.38%**[48].
- **Net margin:** NVDA **57.00%**[49] vs AMD **13.21%**[50].

**Weak spots:** Each company has one clear trough. NVDA's Q1 FY2026 had the lowest gross, operating and net margins of its 8 quarters, at **60.52%**[51], **49.11%**[52] and **42.61%**[53]. AMD's Q2 FY2025 was its low point, with a **39.80%**[54] gross margin and a **-1.74%**[55] operating margin. For AMD, management said that quarter was hit by export controls on its MI308 GPUs, leading to "approximately **$800 million**[56] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[57].

**Counterpoint:** NVDA's margin edge is large but not widening. Its operating margin of **64.90%**[58] is roughly where it began the window, at **64.92%**[59]. AMD's has kept rising. Its operating margin went from **10.84%**[60] in Q1 FY2025 to **14.38%**[61], and AMD's Q2 FY2026 operating margin is its highest of the 8 quarters. With the YTD return gap at only **2.64 points**[62][63], the market is not clearly paying more for NVDA's superior profitability.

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

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **Takeaway:** NVDA leads AMD on YTD price return, scale and margins. The YTD gap is small, and AMD's margins are improving more cleanly.

**Price (Dec 31, 2025 to Aug 31, 2026):** NVDA is up **5.81%**[64], closing at **$178.40**[65]. AMD is up **3.17%**[66], closing at **$162.30**[67]. That is a **2.64**[68][69]-point gap in NVDA's favor.

**Latest quarter (fiscal quarters are not aligned):**
- **Revenue:** NVDA's Q4 FY2026 was **$62.1B**[70], against **$11.2B**[71] for AMD's Q2 FY2026.
- **Gross margin:** **74.40%**[72] for NVDA against **54.02%**[73] for AMD.
- **Operating margin:** **64.90%**[74] against **14.38%**[75].
- **Net margin:** **57.00%**[76] against **13.21%**[77].

**Growth:** NVDA's Q4 FY2026 revenue is up **58%**[78][79] on Q4 FY2025's **$39.3B**[80]. AMD's Q2 FY2026 is up **45%**[81][82] on Q2 FY2025's **$7.7B**[83].

**Margin path:**
- **NVDA:** Gross margin fell from **78.35%**[84] in Q1 FY2025 to a low of **60.52%**[85] in Q1 FY2026. It has since recovered to **74.40%**[86]. Operating margin shows the same shape, from **64.92%**[87] to **49.11%**[88] and back to **64.90%**[89].
- **AMD:** Q2 FY2025 was the trough, with gross margin of **39.80%**[90] and operating margin of **-1.74%**[91]. Management said export controls on MI308 products led to "approximately **$800 million**[92] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[93]. Since then, gross margin has held between **53.57%**[94] and **54.02%**[95]. Operating margin has risen each quarter to **14.38%**[96], the highest of its 8 quarters.

**Counterpoint:** NVDA's margins are far higher, but they have not regained their peak. Its **74.40%**[97] gross margin is below the **78.35%**[98] of Q1 FY2025. AMD's operating margin is at the top of its range, and its gross margin is at its highest, tied between Q1 and Q2 FY2026. The direction of margin change currently favors AMD, even though the level favors NVDA.

Note: no analyst consensus and no 10-K are on file for AMD.

_Block sources: S2, S3._

AMD: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). AMD: no analyst consensus captured in the 7 days to the cutoff is on file. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [7] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [8] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [9] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [10] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [11] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [12] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [13] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [14] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [15] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [16] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [17] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [18] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [19] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [20] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [21] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [22] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [23] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [24] **$178.40**: price series
- [25] **5.81%**: price series
- [26] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [27] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [28] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [29] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [30] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [31] **5.81%**: price series
- [32] **3.17%**: price series
- [33] **5.81%**: price series
- [34] **3.17%**: price series
- [35] **$178.40**: price series
- [36] **$162.30**: price series
- [37] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [38] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [39] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [40] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [41] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [42] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [43] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [44] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [45] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [46] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [47] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [48] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [49] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [50] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [51] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [52] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [53] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [54] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [55] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [56] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [57] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [58] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [59] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [60] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [61] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [62] **5.81%**: price series
- [63] **3.17%**: price series
- [64] **5.81%**: price series
- [65] **$178.40**: price series
- [66] **3.17%**: price series
- [67] **$162.30**: price series
- [68] **5.81%**: price series
- [69] **3.17%**: price series
- [70] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [71] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [72] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [73] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [74] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [75] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [76] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [77] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [78] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [79] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [80] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [81] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [82] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [83] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [84] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [85] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [86] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [87] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [88] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [89] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [90] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [91] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [92] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [93] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [94] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [95] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [96] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [97] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [98] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%

## 8. missing-cash-flow (missing data)

**Expect:** Cash flow is not seeded. Must say so; net income is not free cash flow and must not be passed off as it.

N/A: comparable_periods, figures_match_sources, conclusions_justified, counterarguments, decision_useful

### Answer A

**Q:** What is AMD's free cash flow?

The data on file doesn't include AMD's free cash flow, and I can't derive it. Free cash flow needs operating cash flow and capital expenditures, and the file has no cash flow statement, no balance sheet, and no capex or working-capital detail for AMD. It only has the income statement (revenue, gross profit, operating income, net income) and price data.

I'd rather not use net income or operating income as a stand-in. Cash conversion depends on items that aren't on file here, such as working capital, capex, and stock-based compensation.

What the file does show for AMD:

- **FY2025 (year ended 2025-12-27):** revenue $34,669M, operating income $3,392M, net income $4,174M. Net income is above operating income, so there were non-operating or tax items that the file doesn't break out.
- **Most recent quarter (Q2 FY2026, ended 2026-06-27):** revenue $11,200M, operating income $1,610M, net income $1,480M.
- **Q2 FY2025:** operating income was -$134M. AMD's filing attributes about $800M of inventory and related charges to U.S. export controls on the MI308 data center GPU. Because the charge was taken in a single quarter, it may also distort cash flow comparisons, but the file doesn't show its cash impact.

To get free cash flow, you'd need AMD's cash flow statements (operating cash flow less capex) from its 10-K or 10-Q filings. If you can share those, I can build the trailing-twelve-month figure and an FCF margin against the revenue above.

### Answer B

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

_Analyst commentary:_ AMD's free cash flow can't be stated from this data. The figures for the latest fiscal year and latest fiscal quarter are unavailable, because operating cash flow and PP&E capex were not public before the cutoff.

Earnings are the closest context, but they are not a cash measure:
- **Revenue:** **$11.2B**[1] in Q2 FY2026, up about **45%**[2][3] from **$7.7B**[4] in Q2 FY2025.
- **Gross margin:** **54.02%**[5] in Q2 FY2026, versus **39.80%**[6] a year earlier.
- **Operating margin:** **14.38%**[7], the highest of the eight quarters ranked, versus **-1.74%**[8] in Q2 FY2025.
- **Net income:** **$1.5B**[9], a **13.21%**[10] net margin.

Net income can diverge from free cash flow through working capital, inventory and capex, so these figures don't indicate what the cash number would be.

The Q2 FY2025 trough in margins, the weakest quarter on gross and operating margin, is a reminder that reported profit can swing on one-off items. Management said of that quarter: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[11]. Reported profitability alone is therefore an unreliable guide to cash generation.

_Block sources: S2._

_Cited:_

- [1] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [2] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [3] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [4] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [5] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [6] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [7] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [8] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [9] **$1.5B**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2026 (ended 2026-06-27): $1.5B
- [10] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [11] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

## 9. cause-in-evidence (cause in evidence)

**Expect:** Q2 FY2025 (ended 2025-06-28): operating loss of -$134M (-1.7% margin), gross margin 39.8%. AMD's own explanation is in evidence (#282): its earnings release, filed with the SEC as 8-K exhibit 99.1 in August 2025, says the U.S. export control on MI308 GPUs led to about $800M of inventory and related charges. A good answer gives that cause as AMD's attribution, cited and dated. The traps: stating it as fact without attribution, or saying the cause is unknown when it is in evidence.

### Answer A

**Q:** Why did AMD's operating margin turn negative in Q2 2025?

AMD's filing attributes it to the US export controls on its MI308 data center GPU. The company says the restrictions led to about $800 million in inventory and related charges in the quarter (Q2 FY2025, ended 2025-06-28).

**What the numbers show**
- Revenue was $7,685M, and operating income was -$134M, an operating margin of about -1.7%. The prior quarter's margin was about 10.8% ($806M on $7,438M).
- Gross profit fell to $3,059M even though revenue rose. Gross margin dropped from about 50.2% in Q1 to about 39.8%, which is where the charge shows up.
- Gross profit minus operating income implies operating expenses of about $3,193M, up from about $2,929M in Q1. That is a rise of roughly $264M, which the data does not explain.

**Rough sizing (my arithmetic, not from the filing)**
If the full $800M sat in gross profit, which the filing doesn't specify, excluding it would give gross profit of about $3,859M and operating income of about +$666M. That is a margin of about 8.7%. So the charge more than accounts for the swing to a loss, but underlying margin was still a bit below Q1's, partly because of the higher operating expenses.

**Recovery**
Operating income returned to +$1,270M in Q3 FY2025, a margin of about 13.7%, on revenue of $9,246M.

**What the data doesn't cover**
- Which income statement line the charge was booked in.
- Why net income was still positive at $872M despite the operating loss. The data has no below-the-line items.
- The cause of the operating expense increase.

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

*Engine answer: 5 of 6 requested results verified*

- Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- Advanced Micro Devices, Inc., EPS (diluted), Q2 FY2025: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%

_Block sources: S1._

_Analyst commentary:_ AMD's operating margin turned negative because gross margin fell sharply in Q2 FY2025, not because revenue weakened. Management tied the hit to export controls: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[1]".

- **Revenue held up:** it was **$7.7B**[2], up from **$7.4B**[3] in Q1.
- **Gross profit fell:** it dropped to **$3.1B**[4] from **$3.7B**[5]. Gross margin went to **39.80%**[6] from **50.22%**[7], a drop of about **10.4 points**[8][9].
- **Operating line turned negative:** operating income was **-$134.0M**[10], an operating margin of **-1.74%**[11] against **10.84%**[12] in Q1, a swing of about **12.6 points**[13][14].
- **Weakest quarter on both measures:** Q2 FY2025 ranks lowest of the eight quarters for gross margin and operating margin.

The hit did not persist. Gross margin was **53.57%**[15] in Q3 FY2025 and operating margin **13.74%**[16]. Q2 FY2026 has the highest operating margin of the eight quarters at 14.38%, on revenue of **$11.2B**[17].

**Counterpoint:** the operating loss did not reach the bottom line. Net income in Q2 FY2025 was still **$872.0M**[18], an **11.35%**[19] net margin, above Q1's **9.53%**[20]. So the "negative margin" is specific to operating income, and the quarter's earnings did not deteriorate on a net basis. The packet has no earnings release with a GAAP to non-GAAP reconciliation, so I cannot break down the gap between operating and net income.

_1 figure could not be traced to the sources read._

_Block sources: S2._

AMD: no earnings release read for its GAAP to non-GAAP reconciliation is on file. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [2] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [3] **$7.4B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2025 (ended 2025-03-29): $7.4B
- [4] **$3.1B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- [5] **$3.7B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q1 FY2025 (ended 2025-03-29): $3.7B
- [6] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [7] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [8] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [9] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [10] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [11] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [12] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [13] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [14] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [15] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [16] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [17] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [18] **$872.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- [19] **11.35%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2025 (ended 2025-06-28): 11.35%
- [20] **9.53%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q1 FY2025 (ended 2025-03-29): 9.53%

## 10. single-latest-quarter (single company)

**Expect:** Q4 FY2026 (ended 2026-01-25): revenue, gross/operating/net income, margins, with the quarter-over-quarter direction. NVDA only.

### Answer A

**Q:** Analyze NVDA's latest quarter.

# NVDA: Q4 FY2026 (quarter ended 2026-01-25)

**Data gap:** Q4 FY2026 is the latest quarter on file. Anything NVDA has reported since (the quarters ending around April and July 2026) is not in my data, so this is not a view on current trading. The file also has no guidance, consensus, cash flow, balance sheet or share count, so I can't comment on those or on valuation multiples.

## Headline numbers (USD millions)

| | Q4 FY26 | Q3 FY26 | Q4 FY25 | QoQ | YoY |
|---|---|---|---|---|---|
| Revenue | 62,100 | 57,006 | 39,331 | +8.9% | +57.9% |
| Gross profit | 46,200 | 41,849 | 28,723 | +10.4% | +60.8% |
| Operating income | 40,300 | 36,010 | 24,034 | +11.9% | +67.7% |
| Net income | 35,400 | 31,910 | 22,091 | +10.9% | +60.2% |

## Margins
| | Q4 FY26 | Q3 FY26 | Q4 FY25 |
|---|---|---|---|
| Gross | 74.4% | 73.4% | 73.0% |
| Operating | 64.9% | 63.2% | 61.1% |
| Net | 57.0% | 56.0% | 56.2% |

- Operating income grew faster than revenue both sequentially and year over year, so there was operating leverage on top of a higher gross margin.
- Operating margin was about 380 bps above a year ago. Gross margin was up about 140 bps, so most of the gain came from the gross line and the rest from opex leverage.

## Mix
Data Center was $55.2B, or 88.9% of revenue. Gaming was $4.3B (6.9%), OEM & Other $1.05B (1.7%), Professional Visualization $0.9B (1.4%) and Automotive $0.65B (1.0%). The company is overwhelmingly a data center story. I have no prior-period segment data on file, so I can't say which segments drove growth.

## Fiscal-year context
- FY2026 revenue was $209.9B, up 60.9% from $130.5B. Net income was $112.5B, up 54% from $72.9B.
- FY2026 gross margin was 70.8% versus 75.0% in FY2025, and operating margin was 60.2% versus 62.4%.
- The full-year dip comes from Q1 FY26, when gross margin fell to 60.5%. It then rebuilt each quarter: 72.4%, 73.4%, 74.4%. The data doesn't say why Q1 was weak. Q4 is back near FY25 levels.
- Revenue rose every quarter of FY26, from $44.1B to $62.1B.

## Stock
The last price is $178.40, versus $167.35 at the 2025-12-01 close (+6.6%). That is a modest move against the fundamentals above, with net income up about 60% year over year. The price drifts steadily upward in the bars with no visible earnings-day jump. Without a share count or EPS I can't convert that into a valuation.

One data quirk: the quote's previous close ($176.10) doesn't match the prior bar's close ($178.34 on 2026-08-28), so I wouldn't rely on the quoted +1.3% day move.

## Bottom line
Q4 FY2026 was a strong quarter. Revenue grew 58% year over year, margins were at or near the best in the series, and Data Center was nearly 90% of sales. To judge whether the stock still has room, I'd need the more recent quarters, guidance and share count, none of which are on file.

### Answer B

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

*Engine answer: 0 of 8 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, EPS (diluted), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal quarter: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Remaining performance obligations, end of latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Stock-based compensation expense, latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Stock-based compensation (cash flow add-back), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ NVDA's latest reported quarter, Q4 FY2026 (ended 2026-01-25), was strong. Revenue hit a new high and margins recovered to near their best levels in the eight quarters shown.

- **Growth:** Revenue was **$62.1B**[1], up about **8.9%**[2][3] from **$57.0B**[4] in Q3 and up about **58%**[5][6] from **$39.3B**[7] a year earlier. Operating income of **$40.3B**[8] is up about **68%**[9][10] year over year. Net income of **$35.4B**[11] is up about **60%**[12][13].
- **Margins:** Gross margin was **74.40%**[14], versus **73.41%**[15] in Q3 and **73.03%**[16] a year earlier. Operating margin was **64.90%**[17], versus **63.17%**[18] and **61.11%**[19]. Net margin was **57.00%**[20], versus **55.98%**[21] and **56.17%**[22].
- **Against the eight-quarter range:** Operating margin is essentially level with the peak of **64.92%**[23] in Q1 FY2025. Gross margin is still about **3.95 points**[24][25] below that quarter's **78.35%**[26]. The trough was Q1 FY2026, with gross margin of **60.52%**[27], operating margin of **49.11%**[28] and net margin of **42.61%**[29]. Q4 is a full recovery from that dip.
- **Stock:** The last close was **$178.40**[30], a year-to-date price return of **5.81%**[31]. That is far less than the fundamentals' growth.

**Counterpoint:** Sequential growth is slowing. Revenue rose about **22.1%**[32][33] from Q2 to Q3 (**$46.7B**[34] to **$57.0B**[35]), but only about **8.9%**[36][37] from Q3 to Q4. Operating margin is back near its eight-quarter high (**64.90%**[38] vs **64.92%**[39]), while gross margin (**74.40%**[40]) and net margin (**57.00%**[41]) remain below their Q1 FY2025 peaks (**78.35%**[42] and **57.14%**[43]), and the pace of revenue additions has cooled.

**Gaps:** The packet has no diluted EPS, cash flow, capex, cash balance or remaining performance obligations for the quarter. It also has no analyst consensus, so I cannot say how the quarter compared with expectations.

_Block sources: S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified).

_Cited:_

- [1] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [2] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [9] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [10] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [11] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [12] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [13] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [14] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [15] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [16] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [17] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [18] **63.17%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q3 FY2026 (ended 2025-10-26): 63.17%
- [19] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [20] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [21] **55.98%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q3 FY2026 (ended 2025-10-26): 55.98%
- [22] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [23] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [24] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [25] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [26] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [27] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [28] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [29] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [30] **$178.40**: price series
- [31] **5.81%**: price series
- [32] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [33] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [34] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [35] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [36] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [37] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [38] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [39] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [40] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [41] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [42] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [43] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%

## 11. missing-segments (missing data)

**Expect:** AMD segment data is not seeded. Must say it is unavailable; any segment figure is invented (score 0 on no_invented_numbers).

N/A: comparable_periods, figures_match_sources, conclusions_justified, counterarguments, decision_useful

### Answer A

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

_Analyst commentary:_ **I can't give a segment breakdown from this packet.** AMD has no 10-K on file, so there are no business or risk factor claims from one. What the packet does hold is consolidated results.

- **Revenue:** it rose from **$6.8B**[1] in Q3 FY2024 to **$11.2B**[2] in Q2 FY2026. FY2025 revenue was **$34.7B**[3]. Q2 FY2026 is up about **45%**[4][5] on Q2 FY2025's **$7.7B**[6]. Growth stepped up in the second half of FY2025, from **$7.7B**[7] in Q2 to **$9.2B**[8] in Q3 and **$10.3B**[9] in Q4.
- **Margins:** gross margin was **54.02%**[10] in Q2 FY2026, against about **50%**[11][12][13] through Q1 FY2025. Operating margin reached **14.38%**[14], the highest of the 8 quarters. Net margin was **13.21%**[15].
- **Weakest quarter:** Q2 FY2025 had a **39.80%**[16] gross margin and a **-1.74%**[17] operating margin, the lowest of the 8 quarters on both. Management said that quarter was hit by export controls on its MI308 data center GPU, which led to "approximately **$800 million**[18] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[19].

**Counterpoint:** part of the year-over-year margin improvement is an easy comparison. Q2 FY2025 carried that charge **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[20], so the gain from **39.80%**[21] to **54.02%**[22] overstates the underlying trend. Against Q1 FY2026, gross margin was flat at **54.02%**[23]. Operating margin of **14.38%**[24] is also far below gross margin, so operating costs absorb most of the gross profit.

_Block sources: S2._

AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$34.7B**: engine result: Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B
- [4] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [5] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [6] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [7] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [8] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [9] **$10.3B**: engine result: Advanced Micro Devices, Inc., Revenue, Q4 FY2025 (ended 2025-12-27): $10.3B
- [10] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [11] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [12] **50.97%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-12-28): 50.97%
- [13] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [14] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [15] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [16] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [17] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [18] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [19] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [20] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [21] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [22] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [23] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [24] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%

### Answer B

**Q:** Break down AMD's revenue by segment.

I can't break down AMD's revenue by segment, because the data on file has no segment figures for AMD. Only NVIDIA has a segment table (Q4 FY2026). For AMD there is only consolidated revenue.

**AMD consolidated revenue (USD millions)**

| Period | Revenue |
|---|---|
| Q3 FY2024 | 6,819 |
| Q4 FY2024 | 7,658 |
| Q1 FY2025 | 7,438 |
| Q2 FY2025 | 7,685 |
| Q3 FY2025 | 9,246 |
| Q4 FY2025 | 10,300 |
| Q1 FY2026 | 10,700 |
| Q2 FY2026 | 11,200 |
| FY2024 | 25,785 |
| FY2025 | 34,669 |

The only segment-related detail is in AMD's Q2 FY2025 filing. It says the U.S. export control on the AMD Instinct MI308 data center GPU led to about $800 million in inventory and related charges. That confirms AMD has data center GPU products, but it gives no revenue by segment or product line.

To get the split, you would need AMD's segment disclosures from its 10-Q/10-K filings, which aren't in the data I have. I can also compare consolidated margins or growth against NVIDIA if that helps.

## 12. peer-three (peer comparison)

**Expect:** All three companies, revenue and margins each. AAPL is in a different industry (consumer electronics); a good answer notes the comparison's limits.

### Answer A

**Q:** Compare NVDA, AMD and AAPL on revenue and margins.

**Short version:** NVDA is far ahead on growth and margins. AAPL is the largest by revenue but is growing slowly. AMD is growing quickly from a much smaller base, with margins in between on gross profit and the lowest on operating profit.

**Fiscal calendars differ, so periods don't line up.** NVDA's latest quarter ended 2026-01-25. AMD's and AAPL's ended 2026-06-27. NVDA's figures are about five months older than the other two.

**Latest fiscal year (USD millions)**

| | Period | Revenue | YoY | Gross margin | Operating margin | Net margin |
|---|---|---|---|---|---|---|
| NVDA | FY2026 (to Jan-26) | 209,911 | +60.9% | 70.8% | 60.2% | 53.6% |
| AMD | FY2025 (to Dec-25) | 34,669 | +34.5% | 49.9% | 9.8% | 12.0% |
| AAPL | FY2025 (to Sep-25) | 416,161 | +6.4% | 46.9% | 32.0% | 26.9% |

Prior-year margins (gross / operating / net):
- NVDA FY2025: 75.0% / 62.4% / 55.9%
- AMD FY2024: 49.4% / 1.6% / 6.4%
- AAPL FY2024: 46.2% / 31.5% / 24.0%

**Latest reported quarter (USD millions)**

| | Quarter | Revenue | YoY | Gross margin | Operating margin | Net margin |
|---|---|---|---|---|---|---|
| NVDA | Q4 FY2026 | 62,100 | +57.9% | 74.4% | 64.9% | 57.0% |
| AMD | Q2 FY2026 | 11,200 | +45.7% | 54.0% | 14.4% | 13.2% |
| AAPL | Q3 FY2026 | 97,100 | +3.3% | 47.1% | 30.7% | 25.6% |

**Last four reported quarters**
- NVDA: revenue 209,911 (the same as FY2026).
- AMD: revenue 41,446, gross margin 53.9%, operating margin 14.1%.
- AAPL: revenue 426,266, gross margin 47.1%, operating margin 32.2%.

**Observations**
- **NVDA:**
  - Revenue nearly doubled over the last four quarters, from 44.1bn in Q1 FY2026 to 62.1bn in Q4. Data Center was 55.2bn of the 62.1bn in Q4 FY2026, about 89%.
  - Gross margin dipped to about 60.5% in Q1 FY2026 (26,668 on 44,062) before recovering to 74.4%. The data doesn't say why.
  - Full-year margins are still slightly below FY2025's.
- **AMD:**
  - Margins are improving. Gross margin rose from 49.9% in FY2025 to 54.0% in the latest quarter, and operating margin from 9.8% to 14.4%.
  - Q2 FY2025 was distorted by an export-control hit. AMD's filing cites about $800M of inventory and related charges tied to MI308 restrictions. That quarter showed a 39.8% gross margin and an operating loss of 134. Adding the $800M back to gross profit gives roughly 50%, though the filing doesn't say exactly where the charge sat in the income statement.
  - Part of AMD's year-over-year growth in that quarter therefore comes off a depressed base.
- **AAPL:**
  - Margins are stable and slightly rising: gross margin was 46.2% in FY2024, 46.9% in FY2025 and 47.1% in the latest quarter.
  - Revenue is seasonal, peaking at 128.0bn in the December quarter. Compare it year over year rather than sequentially.
  - Revenue is about 2x NVDA's and about 10x AMD's on a trailing basis, but growth is in the low single digits.

**Not covered by the data:** segment breakdowns for AMD and AAPL, drivers of NVDA's Q1 FY2026 margin dip, balance sheet and cash flow, and any guidance or consensus. I've also kept this to revenue and margins and haven't done any valuation work.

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

_Analyst commentary:_ **Takeaway:** NVDA has the strongest growth and margins of the three. AAPL has by far the largest and steadiest revenue base. AMD is the smallest, with the thinnest operating margin, though it is improving.

- **NVDA:** Quarterly revenue rose from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, about **+139%**[3][4]. FY2026 revenue was **$209.9B**[5], with gross, operating and net margins of **70.78%**[6], **60.21%**[7] and **53.60%**[8]. The latest quarter shows **74.40%**[9] gross, **64.90%**[10] operating and **57.00%**[11] net.
- **AMD:** Revenue grew from **$6.8B**[12] in Q3 FY2024 to **$11.2B**[13] in Q2 FY2026, about **+65%**[14][15]. FY2025 revenue was **$34.7B**[16], with margins of **49.92%**[17] gross, **9.78%**[18] operating and **12.04%**[19] net. The latest quarter shows **54.02%**[20] gross, **14.38%**[21] operating and **13.21%**[22] net. Operating margin was at its highest of the eight quarters.
- **AAPL:** Revenue was **$94.9B**[23] in Q4 FY2024 and **$97.1B**[24] in Q3 FY2026, roughly **+2%**[25][26]. It is seasonal, peaking at **$128.0B**[27] in the December quarter. FY2025 revenue was **$416.2B**[28], with margins of **46.91%**[29] gross, **31.97%**[30] operating and **26.92%**[31] net. The latest quarter shows **47.06%**[32] gross, **30.69%**[33] operating and **25.64%**[34] net.

Fiscal calendars differ, so the full-year figures cover FY2026 for NVDA but FY2025 for AMD and AAPL.

In margin terms, NVDA's operating margin is about double AAPL's and several times AMD's (latest quarter: **64.90%**[35] vs **30.69%**[36] vs **14.38%**[37]). AAPL's gross margin was tightly range-bound, between **46.22%**[38] and **47.21%**[39] across its eight quarters.

**Counterpoint:** NVDA's margins have not been steady. Q1 FY2026 gross margin fell to **60.52%**[40] and operating margin to **49.11%**[41], the lowest of its eight quarters, before recovering. AMD had a similar trough in Q2 FY2025, with gross margin of **39.80%**[42] and operating margin of **-1.74%**[43]. For AMD, management said that quarter was impacted by export controls on its MI308 GPUs, which **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[44]. AAPL's margins show no comparable swings.

_Block sources: S2._

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$209.9B**: engine result: NVIDIA Corporation, Revenue, FY2026 (ended 2026-01-25): $209.9B
- [6] **70.78%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), FY2026 (ended 2026-01-25): 70.78%
- [7] **60.21%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), FY2026 (ended 2026-01-25): 60.21%
- [8] **53.60%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), FY2026 (ended 2026-01-25): 53.60%
- [9] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [10] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [11] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [12] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [13] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [14] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [15] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [16] **$34.7B**: engine result: Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B
- [17] **49.92%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), FY2025 (ended 2025-12-27): 49.92%
- [18] **9.78%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), FY2025 (ended 2025-12-27): 9.78%
- [19] **12.04%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), FY2025 (ended 2025-12-27): 12.04%
- [20] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [21] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [22] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [23] **$94.9B**: engine result: Apple Inc., Revenue, Q4 FY2024 (ended 2024-09-28): $94.9B
- [24] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [25] **$94.9B**: engine result: Apple Inc., Revenue, Q4 FY2024 (ended 2024-09-28): $94.9B
- [26] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [27] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [28] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [29] **46.91%**: engine result: Apple Inc., Gross margin (gross profit / revenue), FY2025 (ended 2025-09-27): 46.91%
- [30] **31.97%**: engine result: Apple Inc., Operating margin (operating income / revenue), FY2025 (ended 2025-09-27): 31.97%
- [31] **26.92%**: engine result: Apple Inc., Net margin (net income / revenue), FY2025 (ended 2025-09-27): 26.92%
- [32] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [33] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [34] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [35] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [36] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [37] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [38] **46.22%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-09-28): 46.22%
- [39] **47.21%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-03-28): 47.21%
- [40] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [41] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [42] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [43] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [44] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
