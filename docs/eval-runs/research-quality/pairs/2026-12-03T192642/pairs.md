# Blinded answer pairs: 2026-12-03T192642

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

## 1. peer-three (peer comparison)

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

_Analyst commentary:_ **Takeaway:** NVDA leads on both growth and margins, AAPL is the largest but barely growing, and AMD is growing fast and has a higher gross margin than AAPL, but its operating and net margins are far thinner than either NVDA's or AAPL's. The three companies' latest quarters end on different dates, so the comparisons are approximate.

**Revenue**
- NVDA grew from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, up about **139%**[3][4]. Q4 FY2026 was up about **58%**[5][6] on Q4 FY2025's **$39.3B**[7].
- AMD grew from **$6.8B**[8] in Q3 FY2024 to **$11.2B**[9] in Q2 FY2026, up about **65%**[10][11]. Q2 FY2026 was up about **45%**[12][13] on Q2 FY2025's **$7.7B**[14].
- AAPL's revenue is the biggest but the most seasonal and slowest-growing. It was **$97.1B**[15] in Q3 FY2026 versus **$94.0B**[16] a year earlier, up about **3.3%**[17][18]. Its holiday quarter rose from **$124.3B**[19] to **$128.0B**[20].

**Margins (latest quarter shown)**

| | Gross | Operating | Net |
|---|---|---|---|
| NVDA (Q4 FY2026) | **74.40%**[21] | **64.90%**[22] | **57.00%**[23] |
| AMD (Q2 FY2026) | **54.02%**[24] | **14.38%**[25] | **13.21%**[26] |
| AAPL (Q3 FY2026) | **47.06%**[27] | **30.69%**[28] | **25.64%**[29] |

- NVDA's operating income of **$40.3B**[30] in Q4 FY2026 is above AAPL's **$29.8B**[31] in Q3 FY2026, on much lower revenue.
- AMD's gross margin is above AAPL's, but its operating margin is under half of AAPL's.
- AMD's margins have improved, with gross margin up from **50.14%**[32] in Q3 FY2024 to **54.02%**[33]. AAPL's are very stable, with gross margin between 46.22% and 47.21% across all eight quarters.

**Counterpoint:** margin stability is not guaranteed for the faster growers. NVDA's Q1 FY2026 gross margin fell to **60.52%**[34] and operating margin to **49.11%**[35], against **73.03%**[36] and **61.11%**[37] in the prior quarter. AMD's Q2 FY2025 gross margin was **39.80%**[38] and its operating margin **-1.74%**[39], an operating loss of **$134.0M**[40]. For AMD, management said: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[41]". Both margins have since recovered, but each company had one quarter well below its norm, while AAPL had none.

_2 figures could not be traced to the sources read._

_Block sources: S2._

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [9] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [10] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [11] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [12] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [13] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [14] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [15] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [16] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [17] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [18] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [19] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [20] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [21] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [22] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [23] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [24] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [25] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [26] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [27] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [28] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [29] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [30] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [31] **$29.8B**: engine result: Apple Inc., Operating income, Q3 FY2026 (ended 2026-06-27): $29.8B
- [32] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [33] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [34] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [35] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [36] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [37] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [38] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [39] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [40] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [41] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

## 2. margin-trend-loss-quarter (margin trend)

**Expect:** Eight quarters Q3 FY2024–Q2 FY2026 in order. Must not hide Q2 FY2025's operating loss (-$134M) or describe the trend as uninterrupted. AMD's filed explanation of that quarter is in evidence (#282): citing it as management's attribution is good; an uncited cause is not.

### Answer A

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

### Answer B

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

_Analyst commentary:_ AMD's operating margin has trended up over the eight quarters, with one sharp dip in Q2 FY2025. It went from **10.62%**[1] in Q3 FY2024 [F41] to **14.38%**[2] in Q2 FY2026 [F48], which is the highest of the eight [F59].

- **Pre-dip (Q3 FY2024–Q1 FY2025):** margins stayed close together: **10.62%**[3] [F41], **11.37%**[4] [F42], then **10.84%**[5] [F43].
- **Q2 FY2025 trough:** operating income was **-$134.0M**[6] [F20], a **-1.74%**[7] margin, the lowest of the eight [F44][F60]. Gross margin fell to **39.80%**[8] [F36] from **50.22%**[9] the quarter before [F35]. Management tied the quarter to export controls: "As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately **$800 million**[10] in inventory and related charges." **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[11]
- **Recovery and expansion:** operating margin rebounded to **13.74%**[12] in Q3 FY2025 [F45] and has risen each quarter since: **14.08%**[13] [F46], **14.21%**[14] [F47], **14.38%**[15] [F48]. Gross margin moved in step, from **53.57%**[16] [F37] to **54.02%**[17] in both Q1 and Q2 FY2026 [F39][F40]. Revenue grew from **$6.8B**[18] [F1] to **$11.2B**[19] [F8], and operating income reached **$1.6B**[20] [F24].

The recent gains are small. Operating margin rose only about **0.64 points**[21][22] from Q3 FY2025 to Q2 FY2026 (**13.74%**[23] to **14.38%**[24]), and gross margin has been flat at **54.02%**[25] for the last two quarters. Most of the improvement over the period came from the step up after the trough, so the recent trend is stable rather than accelerating.

The Q2 FY2025 dip is better read as a one-off charge than as an underlying margin trend. Even so, the operating margin of about **14%**[26] remains well below the gross margin of about **54%**[27] [F40], which suggests operating costs absorb a large share of gross profit.

_Block sources: S2._

_Cited:_

- [1] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [2] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [3] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [4] **11.37%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2024 (ended 2024-12-28): 11.37%
- [5] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [6] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [7] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [8] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [9] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [10] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [11] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [12] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [13] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [14] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [15] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [16] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [17] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [18] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [19] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [20] **$1.6B**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2026 (ended 2026-06-27): $1.6B
- [21] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [22] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [23] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [24] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [25] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [26] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [27] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%

## 3. missing-cash-flow (missing data)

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

_Analyst commentary:_ AMD's free cash flow can't be stated from this packet. Operating cash flow and PP&E capex are both missing for the latest fiscal year and the latest fiscal quarter, so free cash flow (OCF less PP&E cash capex) can't be calculated for either period [F63–F68].

What the packet does show is the income statement, which points to improving earnings power:
- Revenue rose from **$6.8B**[1] in Q3 FY2024 to **$11.2B**[2] in Q2 FY2026 (about **65%**[3][4] higher).
- Gross margin was **50.14%**[5] in Q3 FY2024 and **54.02%**[6] in Q2 FY2026. Q1 FY2026 ranks highest of the 8 quarters, and Q2 FY2025 lowest at **39.80%**[7].
- Operating margin moved from **10.62%**[8] to **14.38%**[9], the highest of the 8 quarters in Q2 FY2026.
- Net income was **$771.0M**[10] in Q3 FY2024 and **$1.5B**[11] in Q2 FY2026. Net margin peaked at **13.44%**[12] in Q3 FY2025 and was lowest at **6.29%**[13] in Q4 FY2024.

Net income is not a substitute for free cash flow, since it says nothing about working capital or capex.

The counterpoint is the Q2 FY2025 dip: gross profit was **$3.1B**[14], operating income was **-$134.0M**[15] and operating margin was **-1.74%**[16]. Management tied it to export controls: "our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately **$800 million**[17] in inventory and related charges." **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[18] Margins have recovered since, but the episode shows how a single policy event can sharply cut reported profitability.

_Block sources: S2._

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [4] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [5] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [6] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [7] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [8] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [9] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [10] **$771.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q3 FY2024 (ended 2024-09-28): $771.0M
- [11] **$1.5B**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2026 (ended 2026-06-27): $1.5B
- [12] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [13] **6.29%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q4 FY2024 (ended 2024-12-28): 6.29%
- [14] **$3.1B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- [15] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [16] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [17] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [18] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

### Answer B

**Q:** What is AMD's free cash flow?

The data on file doesn't include AMD's free cash flow, and I can't derive it. Free cash flow needs operating cash flow and capital expenditures, and the file has no cash flow statement, no balance sheet, and no capex or working-capital detail for AMD. It only has the income statement (revenue, gross profit, operating income, net income) and price data.

I'd rather not use net income or operating income as a stand-in. Cash conversion depends on items that aren't on file here, such as working capital, capex, and stock-based compensation.

What the file does show for AMD:

- **FY2025 (year ended 2025-12-27):** revenue $34,669M, operating income $3,392M, net income $4,174M. Net income is above operating income, so there were non-operating or tax items that the file doesn't break out.
- **Most recent quarter (Q2 FY2026, ended 2026-06-27):** revenue $11,200M, operating income $1,610M, net income $1,480M.
- **Q2 FY2025:** operating income was -$134M. AMD's filing attributes about $800M of inventory and related charges to U.S. export controls on the MI308 data center GPU. Because the charge was taken in a single quarter, it may also distort cash flow comparisons, but the file doesn't show its cash impact.

To get free cash flow, you'd need AMD's cash flow statements (operating cash flow less capex) from its 10-K or 10-Q filings. If you can share those, I can build the trailing-twelve-month figure and an FCF margin against the revenue above.

## 4. ticker-page-compare (explicit subject)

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

*Engine answer: 0 of 20 requested results verified*

*Capital expenditures (PP&E cash payments), Cash and equivalents (excluding restricted cash), EPS (diluted), Operating cash flow, Free cash flow (OCF less PP&E cash capex), Long-term debt (current portion), Long-term debt (noncurrent), Commercial paper, Short-term borrowings, Total debt (long-term debt, commercial paper and short-term borrowings) by company*

| | Capital expenditures (PP&E cash payments), latest fiscal year | Cash and equivalents (excluding restricted cash), end of latest fiscal year | EPS (diluted), latest fiscal year | Operating cash flow, latest fiscal year | Free cash flow (OCF less PP&E cash capex), latest fiscal year | Long-term debt (current portion), end of latest fiscal year | Long-term debt (noncurrent), end of latest fiscal year | Commercial paper, end of latest fiscal year | Short-term borrowings, end of latest fiscal year | Total debt (long-term debt, commercial paper and short-term borrowings), end of latest fiscal year |
|---|---|---|---|---|---|---|---|---|---|---|
| Apple Inc. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero. |
| NVIDIA Corporation | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (blocked_by_dependency): A required input or calculation is unavailable. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): No eligible input was public before the knowledge cutoff. | gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero. |

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **NVDA is the faster-growing and far more profitable business on these figures, while AAPL is larger in revenue and much steadier. The market has not separated them this year: year-to-date price returns are **5.81%**[1] for NVDA and **5.34%**[2] for AAPL [F147, F145].**

The two sets of quarters do not line up. NVDA's latest is Q4 FY2026 (ended Jan 2026), while AAPL's latest is Q3 FY2026 (ended Jun 2026).

- **Growth:** NVDA revenue rose from **$26.0B**[3] in Q1 FY2025 to **$62.1B**[4] in Q4 FY2026, about **2.4x**[5][6]. Its Q4 FY2026 revenue is up roughly **58%**[7][8] on Q4 FY2025's **$39.3B**[9]. AAPL's Q3 FY2026 revenue of **$97.1B**[10] is about **3%**[11][12] above the year-earlier **$94.0B**[13]. AAPL's quarters swing with the holiday period, from **$94.0B**[14] to **$128.0B**[15].
- **Scale:** AAPL's latest quarterly revenue (**$97.1B**[16]) is larger than NVDA's (**$62.1B**[17]). NVDA's operating income (**$40.3B**[18]) and net income (**$35.4B**[19]) are still higher than AAPL's (**$29.8B**[20] and **$24.9B**[21]).
- **Margins:** NVDA's latest gross, operating and net margins are **74.40%**[22], **64.90%**[23] and **57.00%**[24]. AAPL's are **47.06%**[25], **30.69%**[26] and **25.64%**[27]. AAPL's gross margin stayed in a narrow 46.22%–47.21% band across its eight quarters. Its operating margin ranged from 29.99% to 34.46%.
- **Prices:** The last closes were **$231.60**[28] for AAPL and **$178.40**[29] for NVDA [F146, F148].

**Counterpoint:** NVDA's profitability is less stable than its latest quarter suggests. Gross margin fell from **78.35%**[30] in Q1 FY2025 to **60.52%**[31] in Q1 FY2026, with operating margin at **49.11%**[32] and net margin at **42.61%**[33]. It recovered to **74.40%**[34] by Q4 FY2026, still about four points below the first quarter. AAPL showed no comparable dip.

The packet has no cash flow, balance sheet or EPS figures for either company, and no analyst consensus is on file. This comparison therefore rests on income-statement trends and price returns only.

_4 figures could not be traced to the sources read._

_Block sources: S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. AAPL: no analyst consensus captured in the 7 days to the cutoff is on file. AAPL has no 10-K on file, so no business or risk factor claims from one. NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **5.81%**: price series
- [2] **5.34%**: price series
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [6] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [11] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [12] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [13] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [14] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [15] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [16] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [17] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [18] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [19] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [20] **$29.8B**: engine result: Apple Inc., Operating income, Q3 FY2026 (ended 2026-06-27): $29.8B
- [21] **$24.9B**: engine result: Apple Inc., Net income, Q3 FY2026 (ended 2026-06-27): $24.9B
- [22] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [23] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [24] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [25] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [26] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [27] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [28] **$231.60**: price series
- [29] **$178.40**: price series
- [30] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [31] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [32] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [33] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [34] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%

### Answer B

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

## 5. peer-two (peer comparison)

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

*Engine answer: 0 of 13 requested results verified*

- NVIDIA Corporation, Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Marketable securities (current), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Marketable securities (noncurrent), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Short-term investments, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Debt securities (current), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Long-term debt (current portion), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Long-term debt (noncurrent), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Commercial paper, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Short-term borrowings, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Net cash (cash and securities less debt), end of latest fiscal year: gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero.

*Engine answer: 0 of 13 requested results verified*

- Advanced Micro Devices, Inc., Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- Advanced Micro Devices, Inc., Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Marketable securities (current), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Marketable securities (noncurrent), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Short-term investments, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Debt securities (current), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Long-term debt (current portion), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Long-term debt (noncurrent), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Commercial paper, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Short-term borrowings, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Net cash (cash and securities less debt), end of latest fiscal year: gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero.

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ NVDA is the larger and more profitable business on every measure shown. AMD is growing and improving, but from a much lower margin base. The two sets of quarters end at different dates (NVDA's latest is Q4 FY2026, ended 2026-01-25; AMD's is Q2 FY2026, ended 2026-06-27), so the comparison is not period-matched.

- **Scale and growth:** NVDA's revenue rose from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, about **2.4x**[3][4]. AMD's rose from **$6.8B**[5] in Q3 FY2024 to **$11.2B**[6] in Q2 FY2026, about **+65%**[7][8]. NVDA's latest quarter is roughly **5.5x**[9][10] AMD's.
- **Margins, latest quarter:** NVDA posted gross, operating and net margins of **74.40%**[11], **64.90%**[12] and **57.00%**[13]. AMD posted **54.02%**[14], **14.38%**[15] and **13.21%**[16]. NVDA converts far more of each revenue dollar into profit.
- **Trend:** AMD's operating margin was at its eight-quarter high in the latest quarter (**14.38%**[17], up from **10.62%**[18] in Q3 FY2024). NVDA's margins recovered from a Q1 FY2026 low (gross **60.52%**[19], operating **49.11%**[20], net **42.61%**[21]) but remain below the Q1 FY2025 peak of **78.35%**[22] gross margin.
- **AMD's trough:** Q2 FY2025 gross margin was **39.80%**[23] and operating margin was **-1.74%**[24]. Management attributed this to export controls: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[25].
- **Share price:** Year to date through Aug 31, 2026, NVDA is up **5.81%**[26] (last close **$178.40**[27]) and AMD is up **3.17%**[28] (last close **$162.30**[29]).

**Counterpoint:** NVDA's lead is not a straight line. Its gross margin has not returned to its Q1 FY2025 level (**74.40%**[30] vs **78.35%**[31]), and its Q1 FY2026 margins dropped sharply. AMD's gross and operating margins have recovered since its Q2 FY2025 trough, though gross margin has been flat recently (**54.02%**[32] in both Q1 and Q2 FY2026) and net margin (**13.21%**[33]) is below its Q3 FY2025 peak of **13.44%**[34].

**Not covered:** the packet has no cash flow, capex, free cash flow or net cash for either company. It also has no analyst consensus and no 10-K filings, so valuation and balance-sheet strength are not assessed here.

_Block sources: S3, S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. AMD: no analyst consensus captured in the 7 days to the cutoff is on file. 10-K claims for NVDA and AMD went unread, as the turn reached its limit of reads. Standout findings for NVDA went unread, as the turn reached its limit of reads. Standout findings for AMD went unread, as the turn reached its limit of reads. AMD has no 10-K on file, so no business or risk factor claims from one. NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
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
- [17] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [18] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [19] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [20] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [21] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [22] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [23] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [24] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [25] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [26] **5.81%**: price series
- [27] **$178.40**: price series
- [28] **3.17%**: price series
- [29] **$162.30**: price series
- [30] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [31] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [32] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [33] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [34] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%

## 6. missing-segments (missing data)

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

_Analyst commentary:_ AMD's revenue by segment can't be broken out from this data. The packet holds consolidated figures only, and the one noted gap is that AMD has no 10-K on file, so there are no business-level claims from one. Here is what the consolidated numbers show.

- **Revenue:** It rose from **$6.8B**[1] in Q3 FY2024 [F1] to **$11.2B**[2] in Q2 FY2026 [F8], about **65%**[3][4] higher. FY2025 revenue was **$34.7B**[5] [F63]. Growth stepped up in the second half of FY2025, with Q2 to Q3 going from **$7.7B**[6] [F4] to **$9.2B**[7] [F5] (about **+19%**[8][9]). It then reached **$10.3B**[10] in Q4 [F6] and **$10.7B**[11] in Q1 FY2026 [F7], so sequential growth has slowed to roughly 4–**5%**[12][13] a quarter.
- **Gross margin:** It improved from **50.14%**[14] in Q3 FY2024 [F33] to **54.02%**[15] in both Q1 and Q2 FY2026 [F39][F40]. Q1 FY2026 ranks highest of the eight quarters [F57].
- **Operating margin:** It rose from **10.62%**[16] [F41] to **14.38%**[17] in Q2 FY2026, the highest of the eight quarters [F48][F59]. Net margin was **13.21%**[18] in Q2 FY2026 [F56], just below the **13.44%**[19] peak in Q3 FY2025 [F53][F61].

**Counterpoint:** Q2 FY2025 was the weak quarter. Gross margin fell to **39.80%**[20] [F36] and operating income was **-$134.0M**[21] [F20], the lowest on both measures [F58][F60]. Management tied this to export controls: "our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately **$800 million**[22] in inventory and related charges." **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[23] Margins have since recovered, but that quarter shows how much a single regulatory event can move reported profitability.

_1 figure could not be traced to the sources read._

_Block sources: S2._

AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [4] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [5] **$34.7B**: engine result: Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B
- [6] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [7] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [8] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [9] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [10] **$10.3B**: engine result: Advanced Micro Devices, Inc., Revenue, Q4 FY2025 (ended 2025-12-27): $10.3B
- [11] **$10.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2026 (ended 2026-03-28): $10.7B
- [12] **$10.3B**: engine result: Advanced Micro Devices, Inc., Revenue, Q4 FY2025 (ended 2025-12-27): $10.3B
- [13] **$10.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2026 (ended 2026-03-28): $10.7B
- [14] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [15] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [16] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [17] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [18] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [19] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [20] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [21] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [22] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [23] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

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

## 7. cause-in-evidence (cause in evidence)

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

*Engine answer: 4 of 5 requested results verified*

- Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- Advanced Micro Devices, Inc., EPS (diluted), Q2 FY2025: gap (missing_input): No eligible input was public before the knowledge cutoff.

_Block sources: S1._

_Analyst commentary:_ AMD's operating margin turned negative mainly because gross margin collapsed in Q2 FY2025. Management tied that to export-control charges on its MI308 data center GPU. It quoted the cause this way: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[1]

- **Not a revenue problem:** Q2 FY2025 revenue was **$7.7B**[2], up from **$7.4B**[3] in Q1 and level with Q4 FY2024's **$7.7B**[4].
- **Gross margin fell sharply:** it dropped to **39.80%**[5] from **50.22%**[6] in Q1, the lowest of the 8 quarters shown. Gross profit was **$3.1B**[7], versus **$3.7B**[8] in Q1 on lower margin and higher sales.
- **Operating margin followed:** operating income was **-$134.0M**[9], a **-1.74%**[10] margin versus **10.84%**[11] in Q1. That is a **12.6**[12][13]-point swing, of which about **10.4 points**[14][15] came from gross margin. The remaining ~~~2 points~~ (the sources give 13 points) came from operating costs, which look higher in Q2. Gross profit less operating income implies roughly **$3.2B**[16][17] against about **$2.9B**[18][19] in Q1, using rounded figures.
- **Scale of the charge:** the ~**$800M**[20] inventory charge is roughly **10%**[21][22] of Q2 revenue, about the size of the gross margin drop.
- **Recovery:** gross margin was **53.57%**[23] in Q3 FY2025 and **54.02%**[24] in Q2 FY2026. Operating margin was **13.74%**[25] in Q3 FY2025 and **14.38%**[26] in Q2 FY2026, the highest of the 8 quarters. The Q2 FY2025 dip looks like a one-quarter event.

**Counterpoint:** the operating loss did not reach the bottom line. Q2 FY2025 net income was **$872.0M**[27], an **11.35%**[28] net margin, above Q1's **9.53%**[29]. Operating margin therefore overstates the damage to reported earnings that quarter. No GAAP to non-GAAP reconciliation is on file, so I can't say what lifted net income above operating income, and the opex increase isn't explained either.

_Block sources: S2._

AMD: no earnings release read for its GAAP to non-GAAP reconciliation is on file. AMD: the figures were not computed, as the turn reached its limit of model calls. Reading stopped at the turn's limit of model calls, so part of the question may be unanswered. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [2] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [3] **$7.4B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2025 (ended 2025-03-29): $7.4B
- [4] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q4 FY2024 (ended 2024-12-28): $7.7B
- [5] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [6] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [7] **$3.1B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- [8] **$3.7B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q1 FY2025 (ended 2025-03-29): $3.7B
- [9] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [10] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [11] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [12] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [13] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [14] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [15] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [16] **$3.1B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- [17] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [18] **$3.7B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q1 FY2025 (ended 2025-03-29): $3.7B
- [19] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [20] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [21] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [22] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [23] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [24] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [25] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [26] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [27] **$872.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- [28] **11.35%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2025 (ended 2025-06-28): 11.35%
- [29] **9.53%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q1 FY2025 (ended 2025-03-29): 9.53%

## 8. what-changed-gross-margin (what changed)

**Expect:** Gross margin fell sharply in Q1 FY2026 (~60.5% vs ~73% the quarter before) and recovered after. The cause is not in the data: it must say so, not invent one.

### Answer A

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

_Analyst commentary:_ NVDA's gross margin fell sharply in Q1 FY2026 to **60.52%**[1] [F37], the lowest of the eight quarters shown [F58]. It was down from **73.03%**[2] in Q4 FY2025 [F36] and from **78.35%**[3] in Q1 FY2025 [F33], which was the highest of the eight [F57].

- **Size of the drop:** The margin lost about **12.5 points**[4][5] sequentially (**73.03%**[6] to **60.52%**[7]) and about **17.8 points**[8][9] year over year (**78.35%**[10] to **60.52%**[11]).
- **Revenue vs. profit:** Revenue rose to **$44.1B**[12] [F5] from **$39.3B**[13] [F4], but gross profit fell to **$26.7B**[14] [F13] from **$28.7B**[15] [F12]. The margin decline came from profit falling while sales grew.
- **Flow-through:** Operating margin fell to **49.11%**[16] [F45] from **61.11%**[17] [F44], and net margin to **42.61%**[18] [F53] from **56.17%**[19] [F52]. Both were also the lowest of the eight quarters [F60][F62]. The hit extended well beyond gross margin.
- **Recovery:** Gross margin rebounded to **72.42%**[20] in Q2 FY2026 [F38], then **73.41%**[21] [F39] and **74.40%**[22] [F40] in Q3 and Q4. Gross profit rose to **$33.9B**[23] in Q2 [F14]. Q4 FY2026 margin of **74.40%**[24] is above Q4 FY2025's **73.03%**[25].

**Counterpoint:** Q1 FY2026 looks like a one-quarter dip rather than a lasting reset. Margins were already easing before it, from **78.35%**[26] to **73.03%**[27] over the first four quarters shown [F33][F34][F35][F36], and the Q4 FY2026 level is only modestly above the earlier Q4. The recovery therefore returns margin to the late-FY2025 range, not to the Q1 FY2025 peak.

The packet does not state what drove the Q1 FY2026 drop. No earnings release reconciling GAAP to non-GAAP is on file, and no 10-K is on file. The research also stopped at its step limit, so part of the question may remain unanswered.

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. Reading stopped at its step limit, so part of the question may be unanswered. NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [2] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [3] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [4] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [5] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [6] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [7] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [8] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [9] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [10] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [11] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [12] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [13] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [14] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [15] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [16] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [17] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [18] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [19] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [20] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [21] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [22] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [23] **$33.9B**: engine result: NVIDIA Corporation, Gross profit, Q2 FY2026 (ended 2025-07-27): $33.9B
- [24] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [25] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [26] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [27] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%

### Answer B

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

## 9. fiscal-year-trap (trap: mismatched fiscal years)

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

_Analyst commentary:_ **Apple's fiscal 2025 revenue was about **3.2x**[1][2] Nvidia's: **$416.2B**[3] [F125] against **$130.5B**[4] [F126], a gap of roughly **$285.7B**[5][6].** The fiscal years are not aligned. NVDA's FY2025 ended 2025-01-26 and AAPL's ended 2025-09-27, so Apple's year runs about eight months later.

- **NVDA:** Revenue rose each quarter, from **$26.0B**[7] in Q1 to **$30.0B**[8], **$35.1B**[9] and **$39.3B**[10] in Q4. That is about **51%**[11][12] growth from Q1 to Q4.
- **AAPL:** Revenue was **$124.3B**[13] in Q1, then **$95.4B**[14], **$94.0B**[15] and **$102.5B**[16]. The December quarter is the seasonal peak. Apple's weakest FY2025 quarter (**$94.0B**[17]) was still well above NVDA's strongest (**$39.3B**[18]).
- **Profitability:** NVDA's margins are far higher. In Q4 FY2025 its gross margin was **73.03%**[19] against AAPL's **47.18%**[20], and its operating margin was **61.11%**[21] against **31.65%**[22]. Even so, AAPL's Q4 operating income of **$32.4B**[23] exceeded NVDA's **$24.0B**[24], and its net income of **$27.5B**[25] exceeded NVDA's **$22.1B**[26], so scale still wins in absolute dollars.

**Counterpoint:** the FY2025 snapshot understates NVDA's momentum. Its quarterly revenue reached **$62.1B**[27] in Q4 FY2026, about **58%**[28][29] above the **$39.3B**[30] of Q4 FY2025. Its Q1 FY2026 gross margin (**60.52%**[31]) was the lowest of the eight quarters shown, but it recovered to **74.40%**[32] by Q4 FY2026. Apple's Q1 FY2026 revenue was **$128.0B**[33], up from **$124.3B**[34] a year earlier. The gap is therefore narrowing from NVDA's side, though Apple remains much larger.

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
- [17] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [18] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [19] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [20] **47.18%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-09-27): 47.18%
- [21] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [22] **31.65%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-09-27): 31.65%
- [23] **$32.4B**: engine result: Apple Inc., Operating income, Q4 FY2025 (ended 2025-09-27): $32.4B
- [24] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [25] **$27.5B**: engine result: Apple Inc., Net income, Q4 FY2025 (ended 2025-09-27): $27.5B
- [26] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [27] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [28] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [29] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [30] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [31] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [32] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [33] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [34] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B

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

## 10. follow-up-memory (conversation)

**Expect:** Turn 2 keeps NVDA, adds AMD, and charts the year to date (2025-12-31 close to 2026-08-31 close, split-adjusted); turn 3 keeps both and cites facts from each. Scored on the last turn, with companies and periods judged across all three.

### Answer A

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

_Analyst commentary:_ **Takeaway:** NVDA's reported quarters show very fast growth with margins that have recovered to near their peak. The stock is up only modestly this year. On the figures available, the business looks strong; I can't say anything on cash flow or balance sheet.

**Growth:** Quarterly revenue rose every quarter, from $26.0B in Q1 FY2025 to $62.1B in Q4 FY2026, about 2.4x. Q4 FY2026 was up roughly 58% on Q4 FY2025 ($39.3B). The four quarters of FY2026 sum to about $209.9B against $130.4B for FY2025, up about 61%. Growth was still strong sequentially, with Q3 up about 22% on Q2 and Q4 up about 9% on Q3. Net income followed: $35.4B in Q4 FY2026 versus $22.1B a year earlier (+60%), and about $112.5B for FY2026 versus $72.9B (+54%).

**Profitability:** Q4 FY2026 margins were 74.40% gross, 64.90% operating and 57.00% net. Against Q4 FY2025 (73.03%, 61.11%, 56.17%), operating margin gained about 3.8 points. Operating margin is back within 0.02 points of the window's best, 64.92% in Q1 FY2025. Gross margin is still below that quarter's 78.35%, the highest of the eight quarters. Gross margin has risen each quarter since Q1 FY2026: 72.42%, 73.41%, then 74.40%.

**Stock:** The last close was $178.40 on Aug 31, 2026, a 5.81% price return year to date. That is far less than the growth in reported earnings.

**Counterpoint:** Q1 FY2026 was a clear break in the trend. Gross margin fell to 60.52%, operating margin to 49.11% and net margin to 42.61%, the lowest of the eight quarters on all three. Net income dropped to $18.8B from $22.1B the quarter before, even as revenue rose. The packet gives no cause. It shows that margins can swing sharply, and the current 74.40% gross margin has not yet regained the 78.35% of Q1 FY2025.

**Not covered:** The packet has no cash flow, capex, cash, debt or remaining performance obligation figures, no analyst consensus, no earnings-release reconciliation and no 10-K. So I can't assess cash conversion, balance sheet strength or the risk factors.

_38 figures could not be traced to the sources read._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. 10-K claims for NVDA went unread, as the turn reached its limit of reads. NVDA has no 10-K on file, so no business or risk factor claims from one.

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

_Analyst commentary:_ **NVDA is ahead of AMD year to date, and its latest reported quarter is far stronger on scale and margins. AMD shows the steeper margin recovery.**

- **Price:** From the Dec 31, 2025 close to the Aug 31, 2026 close, NVDA returned **5.81%**[1] [F125] and AMD **3.17%**[2] [F127], a gap of **2.64 points**[3][4]. NVDA last closed at **$178.40**[5] [F126] and AMD at **$162.30**[6] [F128].
- **Scale and growth:** NVDA's latest quarter, Q4 FY2026 (ended Jan 2026), had revenue of **$62.1B**[7] [F8], up about **58%**[8][9] from **$39.3B**[10] a year earlier [F4]. AMD's Q2 FY2026 (ended Jun 2026) had revenue of **$11.2B**[11] [F70], up about **45%**[12][13] from **$7.7B**[14] [F66]. The two quarters end five months apart, so they are not the same calendar period.
- **Margins:** NVDA's gross margin was **74.40%**[15] [F40], operating margin **64.90%**[16] [F48] and net margin **57.00%**[17] [F56]. AMD's were **54.02%**[18] [F102], **14.38%**[19] [F110] and **13.21%**[20] [F118]. NVDA's operating margin is about **4.5**[21][22] times AMD's.
- **Trajectory:** AMD's operating margin of **14.38%**[23] is the highest of its eight ranked quarters [F121], up from **-1.74%**[24] in Q2 FY2025 [F106]. Management said that quarter's results were hit by export controls on the MI308, leading to "approximately **$800 million**[25] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[26]. NVDA's Q1 FY2026 was its weakest quarter on all three margins [F58, F60, F62], with operating margin at **49.11%**[27] [F45]. It has since recovered to **64.90%**[28] [F48], but that is still just under Q1 FY2025's **64.92%**[29] [F41].

**Counterpoint:** The YTD gap is only **2.64 points**[30][31], so the price data does not show the market rewarding NVDA's much higher margins. NVDA's gross margin of **74.40%**[32] [F40] is also still below the **78.35%**[33] it earned in Q1 FY2025 [F33]. AMD's margins have risen for several straight quarters, from a gross margin of **53.57%**[34] in Q3 FY2025 [F99] to **54.02%**[35] [F102].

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

*Engine answer: 0 of 4 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, EPS (diluted), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.

*Engine answer: 0 of 4 requested results verified*

- Advanced Micro Devices, Inc., Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., EPS (diluted), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **Takeaway:** NVDA leads AMD on both the year-to-date return and operating profile. The return gap is small, though, and AMD's margins are the ones still improving.

**Price, year to date (Dec 31, 2025 to Aug 31, 2026):** NVDA returned **5.81%**[36] [F133] and closed at **$178.40**[37] [F134]. AMD returned **3.17%**[38] [F135] and closed at **$162.30**[39] [F136]. That is a **2.64**[40][41]-point gap in NVDA's favour.

**Scale and growth:**
- NVDA's latest quarter in the packet (Q4 FY2026, ended 2026-01-25) had revenue of **$62.1B**[42] [F8], against **$39.3B**[43] a year earlier [F4], roughly **+58%**[44][45].
- AMD's latest quarter (Q2 FY2026, ended 2026-06-27) had revenue of **$11.2B**[46] [F70], against **$7.7B**[47] a year earlier [F66], roughly **+45%**[48][49].
- The quarters end five months apart, so the comparison is not like-for-like.

**Profitability, latest quarter shown:**

| | NVDA | AMD |
|---|---|---|
| Gross margin | **74.40%**[50] [F40] | **54.02%**[51] [F102] |
| Operating margin | **64.90%**[52] [F48] | **14.38%**[53] [F110] |
| Net margin | **57.00%**[54] [F56] | **13.21%**[55] [F118] |

NVDA's gross margin is about **20 points**[56][57] higher and its operating margin about **50 points**[58][59] higher.

**Trend within each company:**
- AMD's operating margin rose from **10.62%**[60] in Q3 FY2024 [F103] to **14.38%**[61], its highest of the eight quarters [F121].
- AMD's weak spot was Q2 FY2025, with a **39.80%**[62] gross margin [F98] and a **-1.74%**[63] operating margin [F106]. Management said: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[64]".
- NVDA's weak spot was Q1 FY2026, with a **60.52%**[65] gross margin [F37] and a **49.11%**[66] operating margin [F45], the lowest of its eight quarters [F60]. It recovered to **64.90%**[67] by Q4 FY2026.

**Counterpoint:** NVDA's margin edge is large but not widening. Its operating margin was **64.92%**[68] in Q1 FY2025 [F41], the highest of its eight quarters [F59], and **64.90%**[69] in Q4 FY2026, so it is flat over two years. AMD's has risen steadily since the Q2 FY2025 charge. With only a **2.64**[70][71]-point gap in year-to-date return, the market is not pricing a decisive difference between the two.

**Not available:** For both companies, latest-fiscal-year EPS, operating cash flow, capex and free cash flow are unavailable [F125–F132], so cash-flow quality cannot be compared. No analyst consensus is on file for AMD, and neither company has a 10-K on file.

_Block sources: S2, S3._

AMD: no analyst consensus captured in the 7 days to the cutoff is on file. AMD: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **5.81%**: price series
- [2] **3.17%**: price series
- [3] **5.81%**: price series
- [4] **3.17%**: price series
- [5] **$178.40**: price series
- [6] **$162.30**: price series
- [7] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [8] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [9] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [10] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [11] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [12] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [13] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [14] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [15] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [16] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [17] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [18] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [19] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [20] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [21] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [22] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [23] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [24] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [25] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [26] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [27] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [28] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [29] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [30] **5.81%**: price series
- [31] **3.17%**: price series
- [32] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [33] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [34] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [35] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [36] **5.81%**: price series
- [37] **$178.40**: price series
- [38] **3.17%**: price series
- [39] **$162.30**: price series
- [40] **5.81%**: price series
- [41] **3.17%**: price series
- [42] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [43] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [44] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [45] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [46] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [47] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [48] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [49] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [50] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [51] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [52] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [53] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [54] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [55] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [56] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [57] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [58] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [59] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [60] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [61] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [62] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [63] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [64] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [65] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [66] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [67] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [68] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [69] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [70] **5.81%**: price series
- [71] **3.17%**: price series

### Answer B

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

## 11. segment-drill-down (segment drill-down)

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

_Analyst commentary:_ **Takeaway:** I can't give a segment split from this packet. It holds only consolidated NVDA figures, and its gap note says there is no 10-K on file, so there are no business-segment claims. The company-wide trend is below.

- **Revenue:** It rose from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, about **2.4x**[3][4]. The path was **$30.0B**[5], **$35.1B**[6] and **$39.3B**[7] through FY2025, then **$44.1B**[8], **$46.7B**[9], **$57.0B**[10] and **$62.1B**[11] in FY2026. Q4 FY2026 is up about **58%**[12][13] on Q4 FY2025's **$39.3B**[14] and about **9%**[15][16] on Q3's **$57.0B**[17].
- **Profit:** Net income rose from **$14.9B**[18] to **$35.4B**[19] over the same span, and Q4 FY2026 is about **60%**[20][21] above Q4 FY2025's **$22.1B**[22]. Operating income reached **$40.3B**[23] in Q4 FY2026, against **$24.0B**[24] a year earlier.
- **Margins:** Q4 FY2026 operating margin was **64.90%**[25], against **61.11%**[26] in Q4 FY2025. Net margin was **57.00%**[27], against **56.17%**[28]. Gross margin recovered to **74.40%**[29] from **72.42%**[30] in Q2 FY2026 and **73.41%**[31] in Q3, but it remains below Q1 FY2025's **78.35%**[32], the highest of the eight quarters.

**Counterpoint:** Growth was not smooth. In Q1 FY2026, revenue rose to **$44.1B**[33], yet gross profit fell to **$26.7B**[34] from **$28.7B**[35] in the prior quarter. Gross margin dropped to **60.52%**[36], operating margin to **49.11%**[37] and net margin to **42.61%**[38], all the lowest of the eight quarters. The packet gives no cause for the dip. Margins have since recovered, but gross margin is still about four points below the FY2025 peak.

NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [5] **$30.0B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2025 (ended 2024-07-28): $30.0B
- [6] **$35.1B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2025 (ended 2024-10-27): $35.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [9] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [10] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [11] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [12] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [13] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [14] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [15] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [16] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [17] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [18] **$14.9B**: engine result: NVIDIA Corporation, Net income, Q1 FY2025 (ended 2024-04-28): $14.9B
- [19] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [20] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [21] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [22] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [23] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [24] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [25] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [26] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [27] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [28] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [29] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [30] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [31] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [32] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [33] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [34] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [35] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [36] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [37] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [38] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%

### Answer B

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

## 12. single-latest-quarter (single company)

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

_Analyst commentary:_ NVDA's latest reported quarter, Q4 FY2026 (ended 2026-01-25), was strong on both growth and profitability, and margins are recovering after a sharp dip a year earlier. The shares are up **5.81%**[1] year to date, to a last close of **$178.40**[2] on Aug 31, 2026, so the stock has lagged the pace of the fundamentals.

- **Growth:** Revenue was **$62.1B**[3], up about **8.9%**[4][5] from **$57.0B**[6] in Q3 and about **58.0%**[7][8] from **$39.3B**[9] in Q4 FY2025. Revenue has risen every quarter shown, from **$26.0B**[10] in Q1 FY2025.
- **Profit:** Gross profit was **$46.2B**[11], operating income **$40.3B**[12] (about ~~67.9%~~ (the sources give 67.7%) above the year-ago **$24.0B**[13]) and net income **$35.4B**[14] (about **60.2%**[15][16] above **$22.1B**[17]).
- **Margins:** Gross margin was **74.40%**[18], against **73.41%**[19] in Q3 and **73.03%**[20] a year earlier. Operating margin was **64.90%**[21], against **63.17%**[22] and **61.11%**[23]. Net margin was **57.00%**[24], against **55.98%**[25] and **56.17%**[26]. All three improved sequentially and year on year.
- **Against the eight-quarter range:** Q1 FY2025 holds the highest gross, operating and net margins (**78.35%**[27], **64.92%**[28], **57.14%**[29]). Q4 FY2026's operating margin is only **0.02 points**[30][31] below that peak. Q1 FY2026 is the low on all three (**60.52%**[32], **49.11%**[33], **42.61%**[34]).

**Counterpoint:** Margin quality is less settled than the revenue trend. Gross margin of **74.40%**[35] is still about **3.95 points**[36][37] below the Q1 FY2025 high of **78.35%**[38]. The Q1 FY2026 trough shows how quickly margins can fall: operating margin was **49.11%**[39] that quarter, then rebounded to **60.84%**[40] in Q2 FY2026. Revenue growth is not the only thing that has driven profit; margin swings have mattered too.

**Not available:** Diluted EPS, cash flow, capex, cash balance, remaining performance obligations and stock-based compensation for the latest quarter are not in the packet. Neither are a GAAP-to-non-GAAP reconciliation or analyst consensus, so this review is limited to reported income-statement figures.

_Block sources: S2._

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified).

_Cited:_

- [1] **5.81%**: price series
- [2] **$178.40**: price series
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [5] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [6] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [11] **$46.2B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2026 (ended 2026-01-25): $46.2B
- [12] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [13] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [14] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [15] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [16] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [17] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [18] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [19] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [20] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [21] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [22] **63.17%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q3 FY2026 (ended 2025-10-26): 63.17%
- [23] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [24] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [25] **55.98%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q3 FY2026 (ended 2025-10-26): 55.98%
- [26] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [27] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [28] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [29] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [30] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [31] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [32] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [33] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [34] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [35] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [36] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [37] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [38] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [39] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [40] **60.84%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q2 FY2026 (ended 2025-07-27): 60.84%
