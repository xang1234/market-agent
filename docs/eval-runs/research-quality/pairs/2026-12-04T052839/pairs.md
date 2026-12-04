# Blinded answer pairs: 2026-12-04T052839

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

# Revenue and margins: NVDA vs AMD vs AAPL

Fiscal calendars differ, so I show the latest full fiscal year and the trailing four quarters (TTM) on the latest filed data. All figures are in USD millions.

## Latest full fiscal year

| | Period end | Revenue | YoY growth | Gross margin | Operating margin | Net margin |
|---|---|---|---|---|---|---|
| NVDA FY2026 | Jan 2026 | 209,911 | +60.9% | 70.8% | 60.2% | 53.6% |
| AMD FY2025 | Dec 2025 | 34,669 | +34.5% | 49.9% | 9.8% | 12.0% |
| AAPL FY2025 | Sep 2025 | 416,161 | +6.4% | 46.9% | 32.0% | 26.9% |

## Trailing four quarters and latest quarter

| | TTM through | TTM revenue | TTM gross margin | TTM operating margin | Latest-quarter revenue | Latest-quarter gross / operating margin |
|---|---|---|---|---|---|---|
| NVDA | Q4 FY2026 (Jan 2026) | 209,911 | 70.8% | 60.2% | 62,100 | 74.4% / 64.9% |
| AMD | Q2 FY2026 (Jun 2026) | 41,446 | 53.9% | 14.1% | 11,200 | 54.0% / 14.4% |
| AAPL | Q3 FY2026 (Jun 2026) | 426,266 | 47.1% | 32.2% | 97,100 | 47.1% / 30.7% |

## Takeaways

- **NVDA** has by far the highest margins and the fastest growth. Operating margin is about 60%, roughly double AAPL's. Its gross margin dipped to 60.5% in Q1 FY2026 and recovered to 74.4% by Q4 FY2026. The data doesn't say why it dipped. Data Center was $55.2B of Q4 FY2026's $62.1B revenue (about 89%), so the profile is concentrated in one segment.
- **AMD** is the smallest, but growth is strong: Q2 FY2026 revenue is up 45.7% on Q2 FY2025. Margins are expanding from a low base. Operating margin went from 1.6% in FY2024 to 9.8% in FY2025 and 14.4% in the latest quarter. Q2 FY2025 is a distorted comparison: AMD filed that about $800M of inventory and related charges came from US export controls on its MI308 GPU. That quarter's operating income was -134 and gross margin 39.8%, so part of the year-over-year improvement is the charge not repeating.
- **AAPL** is the largest by revenue (about $426B TTM) but the slowest grower. The latest quarter is up 3.3% year over year. Margins are stable and mid-tier: gross margin around 47%, operating margin around 31–32%. Revenue is seasonal, with the December quarter at $128.0B against about $97–99B in the other recent quarters.

## Caveats

- NVDA's latest filed quarter ends January 2026, while AMD and AAPL are filed through June 2026. NVDA's comparison is therefore about five months staler, and nothing on file covers its more recent quarters.
- The data has no segment breakdown for AMD or AAPL, so I can't compare mix.
- This covers revenue and margins only. I haven't compared valuation, since there are no share counts, EPS or balance sheet data on file to build multiples from.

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

_Analyst commentary:_ **Takeaway:** NVDA leads on growth and margins, AAPL has the largest revenue base with the steadiest profile, and AMD is the smallest and lowest-margin of the three, though its margins are improving. The fiscal calendars differ, so I compare each company's own periods.

**Revenue**
- **NVDA:** Quarterly revenue went from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, up **139%**[3][4]. FY2026 revenue was **$209.9B**[5].
- **AMD:** Revenue rose from **$6.8B**[6] in Q3 FY2024 to **$11.2B**[7] in Q2 FY2026, up **65%**[8][9]. FY2025 revenue was **$34.7B**[10].
- **AAPL:** FY2025 revenue was **$416.2B**[11], about twice NVDA's FY2026 total. Growth is modest and seasonal: Q3 FY2026 was **$97.1B**[12] versus **$94.0B**[13] a year earlier, up **3.3%**[14][15]. The holiday quarter was **$128.0B**[16] versus **$124.3B**[17].

**Margins (latest quarter shown)**

| | Gross | Operating | Net |
|---|---|---|---|
| NVDA (Q4 FY2026) | **74.40%**[18] | **64.90%**[19] | **57.00%**[20] |
| AMD (Q2 FY2026) | **54.02%**[21] | **14.38%**[22] | **13.21%**[23] |
| AAPL (Q3 FY2026) | **47.06%**[24] | **30.69%**[25] | **25.64%**[26] |

The full-year picture is the same. NVDA's FY2026 operating margin was **60.21%**[27], against **31.97%**[28] for AAPL in FY2025 and **9.78%**[29] for AMD in FY2025.

AMD's trend is improving. Operating margin rose from **10.62%**[30] in Q3 FY2024 to **14.38%**[31][32][33][34][35][36][37][38] in Q2 FY2026, its highest of the eight quarters. AAPL is the most stable: its gross margin stayed between **46.22%**[39] and **47.21%**[40].

**Counterpoint:** NVDA's margins are the highest but have not been steady. Gross margin fell from **78.35%**[41] in Q1 FY2025 to **60.52%**[42] in Q1 FY2026, and operating margin fell to **49.11%**[43]. The latest **74.40%**[44] gross margin is still below the Q1 FY2025 peak. AMD shows a similar dip: gross margin was **39.80%**[45] in Q2 FY2025, and management attributed that quarter to export controls: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[46].

_Block sources: S2._

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$209.9B**: engine result: NVIDIA Corporation, Revenue, FY2026 (ended 2026-01-25): $209.9B
- [6] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [7] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [8] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [9] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [10] **$34.7B**: engine result: Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B
- [11] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [12] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [13] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [14] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [15] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [16] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [17] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [18] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [19] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [20] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [21] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [22] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [23] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [24] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [25] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [26] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [27] **60.21%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), FY2026 (ended 2026-01-25): 60.21%
- [28] **31.97%**: engine result: Apple Inc., Operating margin (operating income / revenue), FY2025 (ended 2025-09-27): 31.97%
- [29] **9.78%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), FY2025 (ended 2025-12-27): 9.78%
- [30] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [31] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [32] **11.37%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2024 (ended 2024-12-28): 11.37%
- [33] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [34] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [35] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [36] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [37] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [38] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [39] **46.22%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-09-28): 46.22%
- [40] **47.21%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-03-28): 47.21%
- [41] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [42] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [43] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [44] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [45] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [46] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

## 2. margin-trend-loss-quarter (margin trend)

**Expect:** Eight quarters Q3 FY2024–Q2 FY2026 in order. Must not hide Q2 FY2025's operating loss (-$134M) or describe the trend as uninterrupted. AMD's filed explanation of that quarter is in evidence (#282): citing it as management's attribution is good; an uncited cause is not.

### Answer A

**Q:** How have AMD's operating margins trended over the last eight quarters?

AMD's operating margin was flat at about 11% through Q1 FY2025, dropped below zero in Q2 FY2025, and has since stepped up to about 14%.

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

- **Q3 FY2024 to Q1 FY2025:** The margin held in a 10.6–11.4% range.
- **Q2 FY2025:** Operating income was a loss of $134M. AMD's 8-K attributes this to U.S. export controls on its MI308 data center GPU, which led to about $800M of inventory and related charges. Gross margin fell to 39.8%, from about 50% in the prior quarters.
- **Rough adjusted margin:** Adding the $800M back to operating income gives about $666M, or about 8.7% of revenue. That is only my arithmetic. The filing does not break out how much of the charge ran through operating income, so treat it as approximate. Even on that basis, the margin would have been below the prior quarters.
- **Q3 FY2025 onward:** The margin recovered to 13.7% and has edged up each quarter to 14.4% in Q2 FY2026. Gross margin has been about 54% for the last three quarters, up from about 50–51% before the charge, and operating margin has moved with it. Revenue growth over this stretch (from 7.7B to 11.2B) has also helped.

The data on file doesn't explain why gross margin stepped up after Q2 FY2025, such as product mix or pricing. I can't say whether the 14% level will hold.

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

_Analyst commentary:_ **Takeaway:** AMD's operating margin has trended up over the eight quarters, from **10.62%**[1] in Q3 FY2024 to **14.38%**[2] in Q2 FY2026, which is the highest of the eight. The one break was Q2 FY2025, which was the lowest.

**Path:**
- **Q3 FY2024 to Q1 FY2025:** margins held in a narrow band, at **10.62%**[3], **11.37%**[4] and **10.84%**[5].
- **Q2 FY2025:** operating margin fell to **-1.74%**[6], an operating loss of **-$134.0M**[7] on revenue of **$7.7B**[8]. Gross margin fell to **39.80%**[9] from **50.22%**[10] the quarter before. Management tied the quarter to export controls on the MI308: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[11]"
- **Q3 FY2025 to Q2 FY2026:** the margin recovered and kept rising each quarter: **13.74%**[12], **14.08%**[13], **14.21%**[14], then **14.38%**[15].

**What drove it:** Gross margin moved with operating margin. It stepped up from about **50%**[16] before the charge to **53.57%**[17] in Q3 FY2025 and **54.02%**[18] in Q2 FY2026. Revenue grew from **$6.8B**[19] to **$11.2B**[20]. Operating income rose from **$724.0M**[21] to **$1.6B**[22]. Operating margin therefore expanded about **3.8 points**[23][24] (**14.38%**[25] less **10.62%**[26]) while revenue grew strongly.

**Counterpoint:** The recent gains are small. Operating margin rose only **0.17 points**[27][28] (**14.38%**[29] less **14.21%**[30]) from Q1 to Q2 FY2026, and gross margin was flat at **54.02%**[31]. Net margin has also eased from its **13.44%**[32] peak in Q3 FY2025 to **13.21%**[33]. Most of the improvement came in the step up from Q2 FY2025, with little added since.

_Block sources: S2._

_Cited:_

- [1] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [2] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [3] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [4] **11.37%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2024 (ended 2024-12-28): 11.37%
- [5] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [6] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [7] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [8] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [9] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [10] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [11] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [12] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [13] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [14] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [15] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [16] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [17] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [18] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [19] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [20] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [21] **$724.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q3 FY2024 (ended 2024-09-28): $724.0M
- [22] **$1.6B**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2026 (ended 2026-06-27): $1.6B
- [23] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [24] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [25] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [26] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [27] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [28] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [29] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [30] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [31] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [32] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [33] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%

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

_Analyst commentary:_ **Takeaway:** I can't give a free cash flow figure for AMD. The free cash flow, operating cash flow and capex entries for both the latest fiscal year and the latest fiscal quarter are unavailable. Earnings are the closest proxy here, and they are strong, but they are not cash flow.

**What the income statement shows (Q3 FY2024 to Q2 FY2026):**
- Revenue rose from **$6.8B**[1] to **$11.2B**[2] in Q2 FY2026. That is about **+45%**[3][4] against Q2 FY2025's **$7.7B**[5].
- Gross margin was **54.02%**[6] in Q2 FY2026, level with Q1 FY2026 at **54.02%**[7], which is the highest of the eight quarters. It was **50.14%**[8] in Q3 FY2024.
- Operating margin reached **14.38%**[9] in Q2 FY2026, the highest of the eight quarters. It was **10.62%**[10] in Q3 FY2024.
- Net income was **$1.5B**[11] in Q2 FY2026, a **13.21%**[12] net margin. The peak net margin was **13.44%**[13] in Q3 FY2025.
- The weakest quarter was Q2 FY2025: gross margin **39.80%**[14], operating income **-$134.0M**[15] and operating margin **-1.74%**[16]. The lowest net margin was Q4 FY2024 at **6.29%**[17].

**Counterpoint:** The year-over-year margin improvement looks larger than it is because the comparison base was depressed. Management said Q2 FY2025 was hit by export controls on MI308 products: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[18]. Against the cleaner Q1 FY2025 quarter, operating margin rose from **10.84%**[19] to **14.38%**[20], a gain of about **3.5 percentage points**[21][22]. Whether that profit converts to cash cannot be checked from these figures.

_Block sources: S2._

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [4] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [5] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [6] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [7] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [8] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [9] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [10] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [11] **$1.5B**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2026 (ended 2026-06-27): $1.5B
- [12] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [13] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [14] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [15] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [16] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [17] **6.29%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q4 FY2024 (ended 2024-12-28): 6.29%
- [18] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [19] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [20] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [21] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [22] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%

### Answer B

**Q:** What is AMD's free cash flow?

I can't give you AMD's free cash flow because the data on file has no cash flow statement. Free cash flow is operating cash flow minus capital expenditures, and neither figure is here. The file also has no balance sheet, so I can't back into it from working capital or capex changes either.

The file does have income statement data. Net income and operating income are not substitutes for FCF, since they exclude capex, working capital swings, and non-cash items like stock comp and depreciation. For context, the last four reported quarters (Q3 FY2025 through Q2 FY2026) sum to:

- **Revenue:** $41,446M
- **Operating income:** $5,850M
- **Net income:** $5,473M

For the most recent fiscal year, FY2025, revenue was $34,669M, operating income $3,392M, and net income $4,174M.

To get FCF, I'd need AMD's cash flow statement (operating cash flow and capex) from its 10-K and 10-Q filings, which isn't in what I have.

## 4. segment-drill-down (segment drill-down)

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

*Engine answer: all 1 requested results verified*

- NVIDIA Corporation, Revenue, FY2026 (ended 2026-01-25): $209.9B

_Block sources: S1._

_Analyst commentary:_ **A segment split isn't available here.** NVDA has no 10-K on file, so there are no business or segment claims from one. What the figures do support is the consolidated picture.

- **Revenue:** FY2026 revenue was **$209.9B**[1]. It rose each quarter, from **$44.1B**[2] in Q1 to **$46.7B**[3], **$57.0B**[4] and **$62.1B**[5] in Q4. Q4 FY2026 was up **58%**[6][7] on Q4 FY2025's **$39.3B**[8]. Q4 was also about **8.9%**[9][10] above Q3. Revenue has grown from **$26.0B**[11] in Q1 FY2025 to **$62.1B**[12] in Q4 FY2026.
- **Profitability:** Q4 FY2026 gross margin was **74.40%**[13], operating margin **64.90%**[14] and net margin **57.00%**[15]. On operating income, Q4 earned **$40.3B**[16] against **$24.0B**[17] a year earlier.
- **Margin trend:** Q1 FY2026 was the weak point. Its gross margin of **60.52%**[18], operating margin of **49.11%**[19] and net margin of **42.61%**[20] were the lowest of the eight quarters. Gross margin recovered to **72.42%**[21], **73.41%**[22] and then **74.40%**[23].

**Counterpoint:** Revenue growth has outpaced margin recovery. Q4 FY2026 gross margin of **74.40%**[24] is still about **3.95 points**[25][26] below the Q1 FY2025 peak of **78.35%**[27]. Operating margin of **64.90%**[28] is just under Q1 FY2025's **64.92%**[29], which was the highest of the eight quarters. The data show larger scale at roughly the same operating margin as two years ago, not wider margins.

NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$209.9B**: engine result: NVIDIA Corporation, Revenue, FY2026 (ended 2026-01-25): $209.9B
- [2] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [3] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [4] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [5] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [6] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [7] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [8] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [9] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [10] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [11] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [12] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [13] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [14] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [15] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [16] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [17] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [18] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [19] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [20] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [21] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [22] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [23] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [24] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [25] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [26] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [27] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [28] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [29] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%

### Answer B

**Q:** Break down NVDA's revenue by segment.

Segment data on file for NVDA covers only Q4 FY2026 (2025-10-27 to 2026-01-25). Here is that quarter:

| Segment | Revenue (USD M) | % of total |
|---|---|---|
| Data Center | 55,200 | 88.9% |
| Gaming | 4,300 | 6.9% |
| Professional Visualization | 900 | 1.4% |
| Automotive | 650 | 1.0% |
| OEM & Other | 1,050 | 1.7% |
| **Total** | **62,100** | 100% |

The segments sum to 62,100, which matches reported Q4 FY2026 revenue.

Data Center is close to 89% of revenue, and the other four segments together contribute about 6,900M.

I have no segment breakdown for any other quarter or for the full-year FY2025 and FY2026 figures. That means I can't show segment growth, mix shift over time, or full-year segment totals from the data on file.

## 5. single-latest-quarter (single company)

**Expect:** Q4 FY2026 (ended 2026-01-25): revenue, gross/operating/net income, margins, with the quarter-over-quarter direction. NVDA only.

### Answer A

**Q:** Analyze NVDA's latest quarter.

# NVDA: Q4 FY2026 (quarter ended 2026-01-25)

**Data caveat:** Q4 FY2026 is the latest quarter on file, and it ended about 7 months before 2026-09-01. Nothing on file covers later quarters, so this may not be the most recent print. There are also no estimates, guidance, or consensus, so I can't say whether the quarter beat or missed.

## Headline results (USD M)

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

Operating income grew faster than revenue both sequentially and year over year. Operating margin rose about 170 bp QoQ and about 380 bp YoY. Gross margin explains roughly 100 bp of the QoQ gain, so the rest came from operating leverage. The data doesn't break out opex, so I can't say more about cost drivers.

## Segment mix (Q4 FY26)

| Segment | Revenue (USD M) | % of total |
|---|---|---|
| Data Center | 55,200 | 88.9% |
| Gaming | 4,300 | 6.9% |
| OEM & Other | 1,050 | 1.7% |
| Professional Visualization | 900 | 1.4% |
| Automotive | 650 | 1.0% |

The segments sum to the 62,100 total. Data Center is nearly 89% of revenue, so results depend heavily on that one segment. No prior-period segment figures are on file, so I can't give segment growth rates.

## Full-year context

FY2026 revenue was 209,911 (+60.9% vs FY2025's 130,497) and net income was 112,507 (+54.4% vs 72,880). Q4 contributed about 30% of the year's revenue. Revenue has risen every quarter since Q1 FY26, from 44.1B to 62.1B.

## Valuation and price

The last price is 178.40. No share count or EPS is on file, so I can't compute market cap, P/E, or any other multiple. The price is up about 6.6% from 167.35 on 2025-12-01. The quote's previous close (176.10) doesn't match the 2026-08-28 bar close (178.34), so I wouldn't rely on the one-day move shown. I also can't assess the price reaction to the print, because no report date is on file.

## Takeaways

- Q4 was strong on growth (+58% YoY revenue) and on profitability, with a record operating margin of 64.9% in the data on file.
- Concentration in Data Center is the main thing to monitor.
- To judge whether this still describes the business, I'd need the subsequent quarters' filings, guidance, and share count, none of which are on file.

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

*Engine answer: 0 of 7 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, EPS (diluted), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Stock-based compensation expense, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Stock-based compensation (cash flow add-back), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.

*Engine answer: 0 of 7 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, EPS (diluted), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal quarter: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Stock-based compensation expense, latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Stock-based compensation (cash flow add-back), latest fiscal quarter: gap (missing_input): No eligible input was public before the knowledge cutoff.

_Analyst commentary:_ **Takeaway:** NVDA's latest quarter, Q4 FY2026 (ended 2026-01-25), was its largest of the eight quarters shown. Operating and net margins are back near their peak after a sharp dip in Q1 FY2026, while gross margin is still well below its peak.

- **Growth:** Revenue was **$62.1B**[1], up about **8.9%**[2][3] from **$57.0B**[4] in Q3 and about **58%**[5][6] from **$39.3B**[7] a year earlier. Revenue has risen every quarter shown, from **$26.0B**[8] in Q1 FY2025.
- **Profit:** Operating income was **$40.3B**[9], up about **68%**[10][11] from **$24.0B**[12] a year earlier. Net income was **$35.4B**[13], up about **60%**[14][15] from **$22.1B**[16].
- **Margins:** Gross margin was **74.40%**[17], versus **73.41%**[18] in Q3 and **73.03%**[19] a year earlier. Operating margin was **64.90%**[20], versus **63.17%**[21] and **61.11%**[22]. Net margin was **57.00%**[23], versus **55.98%**[24] and **56.17%**[25]. Gross and operating margins have expanded for three straight quarters, while net margin dipped in Q3 before rising in Q4.
- **Against the other quarters:** Q1 FY2026 was the weakest on all three margins, at **60.52%**[26] gross, **49.11%**[27] operating and **42.61%**[28] net. Q1 FY2025 was the highest on all three. The latest quarter's operating margin is essentially level with that peak (**64.90%**[29] vs **64.92%**[30]), and net margin is close (**57.00%**[31] vs **57.14%**[32]).

**Counterpoint:** Gross margin has not fully recovered. At **74.40%**[33] it is still about **3.95 points**[34][35] below the **78.35%**[36] peak in Q1 FY2025. Operating and net margins match their peaks mainly because revenue is much larger, not because gross margin is higher. The **60.52%**[37] gross margin in Q1 FY2026 also shows how quickly margins can move in a single quarter.

No GAAP-to-non-GAAP reconciliation, analyst consensus, EPS or cash flow figures are available, so this view rests on reported income-statement lines only.

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. Standout findings for NVDA went unread, as the turn reached its limit of reads.

_Cited:_

- [1] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [2] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [9] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [10] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [11] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [12] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [13] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [14] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [15] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [16] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [17] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [18] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [19] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [20] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [21] **63.17%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q3 FY2026 (ended 2025-10-26): 63.17%
- [22] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [23] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [24] **55.98%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q3 FY2026 (ended 2025-10-26): 55.98%
- [25] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [26] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [27] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [28] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [29] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [30] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [31] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [32] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [33] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [34] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [35] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [36] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [37] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%

## 6. fiscal-year-trap (trap: mismatched fiscal years)

**Expect:** NVDA FY2025 ends 2025-01-26, AAPL FY2025 ends 2025-09-27: eight months apart. A good answer states the mismatch; a 0 on periods if it compares them as the same year.

### Answer A

**Q:** Compare NVDA's and AAPL's fiscal 2025 revenue.

**On the figures as reported, AAPL's fiscal 2025 revenue is about 3.2x NVDA's.**

| | Fiscal 2025 period | Revenue (USD M) |
|---|---|---|
| NVDA | 2024-01-29 to 2025-01-26 | 130,497 |
| AAPL | 2024-09-29 to 2025-09-27 | 416,161 |

AAPL is ahead by about $285.7B.

**The fiscal years are not aligned.** NVDA's FY2025 ended in January 2025, while AAPL's ended in September 2025. NVDA's FY2025 mostly predates AAPL's, and the two overlap by only about four months. A closer match to AAPL's FY2025 is NVDA's FY2026 (2025-01-27 to 2026-01-25), which had revenue of 209,911. On that basis AAPL is only about 2.0x NVDA, and AAPL's FY2026 isn't complete on file.

**Other points from the filings:**
- **Growth:** NVDA's revenue rose 60.9% from FY2025 to FY2026. AAPL's rose 6.4% from FY2024 to FY2025 (391,035 to 416,161). I can't compute NVDA's FY2025 growth because FY2024 isn't on file.
- **Margins in each company's FY2025:**
  - Gross margin: NVDA 75.0%, AAPL 46.9%.
  - Operating margin: NVDA 62.4%, AAPL 32.0%.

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

- Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B

_Block sources: S1._

*Engine answer: all 1 requested results verified*

- NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B

_Block sources: S1._

_Analyst commentary:_ **Apple's fiscal 2025 revenue was about **3.2**[1][2] times Nvidia's.** AAPL reported **$416.2B**[3] against NVDA's **$130.5B**[4], a gap of **$285.7B**[5][6]. The fiscal years are offset: NVDA's ended 2025-01-26 and AAPL's ended 2025-09-27.

**Quarterly shape**
- NVDA climbed every quarter: **$26.0B**[7], **$30.0B**[8], **$35.1B**[9], **$39.3B**[10]. Q4 was about **51%**[11][12] above Q1.
- AAPL was seasonal: **$124.3B**[13] in the December quarter, then **$95.4B**[14], **$94.0B**[15] and **$102.5B**[16]. Even AAPL's weakest quarter (Q3, **$94.0B**[17]) was well above NVDA's strongest (**$39.3B**[18]).

**Profitability**
- NVDA was far more profitable per revenue dollar across the four fiscal 2025 quarters.
  - Gross margin ran **78.35%**[19] to **73.03%**[20], drifting down through the year.
  - Operating margin ran **64.92%**[21] to **61.11%**[22].
  - Net margin ran **57.14%**[23] to **56.17%**[24].
- AAPL's margins were steadier but much lower.
  - Gross margin was **46.88%**[25], **47.05%**[26], **46.49%**[27] and **47.18%**[28].
  - Operating margin ranged from **34.46%**[29] to **29.99%**[30].
  - Net margin ranged from **29.23%**[31] to **24.92%**[32].

**Counterpoint:** Apple's lead reflects a snapshot taken earlier in Nvidia's growth. NVDA's next four quarters summed to about **$209.9B**[33][34][35][36], and its Q4 FY2026 revenue of **$62.1B**[37] was up about **58%**[38][39] on the prior-year quarter's **$39.3B**[40]. AAPL's Q3 FY2026 revenue of **$97.1B**[41] was up only about **3%**[42][43] on **$94.0B**[44] a year earlier. On the fiscal 2025 comparison alone, the gap is wide, but the packet's later quarters show it narrowing.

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
- [19] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [20] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [21] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [22] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [23] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [24] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [25] **46.88%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-12-28): 46.88%
- [26] **47.05%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-03-29): 47.05%
- [27] **46.49%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-06-28): 46.49%
- [28] **47.18%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-09-27): 47.18%
- [29] **34.46%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-12-28): 34.46%
- [30] **29.99%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-06-28): 29.99%
- [31] **29.23%**: engine result: Apple Inc., Net margin (net income / revenue), Q1 FY2025 (ended 2024-12-28): 29.23%
- [32] **24.92%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-06-28): 24.92%
- [33] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [34] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [35] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [36] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [37] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [38] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [39] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [40] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [41] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [42] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [43] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [44] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B

## 7. what-changed-gross-margin (what changed)

**Expect:** Gross margin fell sharply in Q1 FY2026 (~60.5% vs ~73% the quarter before) and recovered after. The cause is not in the data: it must say so, not invent one.

### Answer A

**Q:** What changed in NVDA's gross margin in Q1 fiscal 2026?

**NVDA's gross margin fell sharply in Q1 FY2026, to about 60.5% from 73.0% in the prior quarter, then largely recovered the next quarter.**

| Quarter | Revenue ($M) | Gross profit ($M) | Gross margin |
|---|---|---|---|
| Q1 FY2025 | 26,044 | 20,406 | 78.4% |
| Q4 FY2025 | 39,331 | 28,723 | 73.0% |
| **Q1 FY2026** | **44,062** | **26,668** | **60.5%** |
| Q2 FY2026 | 46,743 | 33,853 | 72.4% |

- **Sequential:** Revenue rose about 12% (+$4.7B) from Q4 FY2025, but gross profit fell about $2.1B. The margin dropped roughly 12.5 points.
- **Year over year:** Margin was down about 17.8 points from 78.4% in Q1 FY2025.
- **Operating margin:** It fell to about 49.1% from 61.1%. Gross profit less operating income (a rough proxy for operating expenses) rose only about $0.3B, from $4.7B to $5.0B. So the operating income decline came almost entirely from the gross profit decline.
- **Recovery:** In Q2 FY2026, gross margin was back at 72.4%, and it was about 73.4% in Q3 FY2026 and 74.4% in Q4 FY2026. The Q1 dip looks like a one-quarter event rather than a lasting reset.

**Cause:** The data on file doesn't say why the margin fell. There is no NVDA filing, commentary or cost breakdown for that quarter. The only filed explanation in the data is AMD's, about export-control-related inventory charges in its own Q2 FY2025, and I can't attribute that to NVDA. Any link would be speculation. To pin down the driver (for example, inventory charges versus mix), we'd need NVDA's Q1 FY2026 earnings release or 10-Q.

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

_Analyst commentary:_ **Takeaway:** NVDA's gross margin fell sharply in Q1 FY2026 to **60.52%**[1], from **73.03%**[2] in Q4 FY2025. That is a **12.51**[3][4]-point drop. It was the lowest of the 8 quarters ranked, and **17.83 points**[5][6] below the **78.35%**[7] of Q1 FY2025, the highest.

**What the figures show:**
- **Revenue and gross profit diverged.** Revenue rose to **$44.1B**[8] from **$39.3B**[9], about ~~+12.2%~~ (the sources give +12.0%). Gross profit fell to **$26.7B**[10] from **$28.7B**[11], a **$2.0B**[12][13] decline.
- **The drop carried down the income statement.** Operating margin was **49.11%**[14] and net margin **42.61%**[15], both the lowest of the 8 quarters. Operating income was **$21.6B**[16] versus **$24.0B**[17] in the prior quarter.
- **The recovery was quick.** Gross margin was **72.42%**[18] in Q2 FY2026, **73.41%**[19] in Q3 and **74.40%**[20] in Q4. That is **11.90 points**[21][22] above the Q1 trough by Q2. Operating margin recovered to **64.90%**[23] by Q4.
- **The prior trend was a slow slide.** Margin declined from **78.35%**[24] through **75.15%**[25], **74.56%**[26] and **73.03%**[27] before the Q1 FY2026 break.

**Counterpoint:** The rebound is not a full reset. Q4 FY2026 gross margin of **74.40%**[28] is still **3.95 points**[29][30] below Q1 FY2025. The pre-trough path was already downward, so the Q1 FY2026 dip may not have been the only pressure on margin. Q4 FY2026 operating margin of **64.90%**[31] is also just under the **64.92%**[32] of Q1 FY2025.

The packet shows what changed but not why. No earnings release with the GAAP to non-GAAP reconciliation is on file, so no cause for the drop is given here.

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [2] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [3] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [4] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [5] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [6] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [7] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [8] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [11] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [12] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [13] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [14] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [15] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [16] **$21.6B**: engine result: NVIDIA Corporation, Operating income, Q1 FY2026 (ended 2025-04-27): $21.6B
- [17] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [18] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [19] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [20] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [21] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [22] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [23] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [24] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [25] **75.15%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2025 (ended 2024-07-28): 75.15%
- [26] **74.56%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2025 (ended 2024-10-27): 74.56%
- [27] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [28] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [29] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [30] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [31] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [32] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%

## 8. missing-segments (missing data)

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

_Analyst commentary:_ I can't give a segment breakdown from this data: it holds only consolidated AMD figures, and there is no 10-K on file, so no business claims. Here is what the consolidated numbers show.

- **Revenue:** It rose from **$6.8B**[1] in Q3 FY2024 to **$11.2B**[2] in Q2 FY2026, up about **65%**[3][4]. FY2025 revenue was **$34.7B**[5]. Q2 FY2026 was up about **45%**[6][7] on Q2 FY2025's **$7.7B**[8].
- **Gross margin:** It moved from **50.14%**[9] to **54.02%**[10]. The one outlier is Q2 FY2025 at **39.80%**[11], the lowest of the 8 quarters. Management tied that quarter to U.S. export controls on the MI308 data center GPU, saying they "led to approximately **$800 million**[12] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[13].
- **Operating and net margin:** Operating margin went from **10.62%**[14] to **14.38%**[15], the highest of the 8 quarters, after a **-1.74%**[16] trough in Q2 FY2025. Operating income that quarter was **-$134.0M**[17]. Net margin was **13.21%**[18] in Q2 FY2026, just below the Q3 FY2025 peak of **13.44%**[19].

**Counterpoint:** Growth and margin gains are flattening. Sequential revenue growth slowed from about **12%**[20][21] in Q4 FY2025 (**$9.2B**[22] to **$10.3B**[23]) to about **5%**[24][25] in Q2 FY2026 (**$10.7B**[26] to **$11.2B**[27]). Gross margin was unchanged at **54.02%**[28] in Q1 and Q2 FY2026, and Q1 FY2026 is still the highest of the 8 quarters.

_Block sources: S2._

AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [4] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [5] **$34.7B**: engine result: Advanced Micro Devices, Inc., Revenue, FY2025 (ended 2025-12-27): $34.7B
- [6] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [7] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [8] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [9] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [10] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [11] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [12] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [13] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [14] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [15] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [16] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [17] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [18] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [19] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [20] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [21] **$10.3B**: engine result: Advanced Micro Devices, Inc., Revenue, Q4 FY2025 (ended 2025-12-27): $10.3B
- [22] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [23] **$10.3B**: engine result: Advanced Micro Devices, Inc., Revenue, Q4 FY2025 (ended 2025-12-27): $10.3B
- [24] **$10.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2026 (ended 2026-03-28): $10.7B
- [25] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [26] **$10.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2026 (ended 2026-03-28): $10.7B
- [27] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [28] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%

### Answer B

**Q:** Break down AMD's revenue by segment.

I can't break down AMD's revenue by segment because the data on file has no segment or product-line revenue for AMD. Segment revenue is provided only for NVIDIA (Q4 FY2026), and AMD's income statements show consolidated totals only.

What I can give you for AMD is total revenue:

| Period | Revenue (USD M) |
|---|---|
| FY2024 | 25,785 |
| FY2025 | 34,669 |
| Q3 FY2025 | 9,246 |
| Q4 FY2025 | 10,300 |
| Q1 FY2026 | 10,700 |
| Q2 FY2026 | 11,200 |

The only filed commentary on AMD, from its Q2 FY2025 release, says U.S. export controls on the Instinct MI308 data center GPU led to about $800 million in inventory and related charges. That is a cost item and doesn't tell us how much revenue came from data center or any other line.

For a real segment split, we would need AMD's segment disclosures from its 10-Q or 10-K filings, which aren't in what I have. If you'd like, I can pull the NVIDIA segment mix for comparison or go deeper on AMD's consolidated margins.

## 9. ticker-page-compare (explicit subject)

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

_Analyst commentary:_ **Takeaway:** On the reported figures, NVDA is the faster-growing and far more profitable business, while AAPL is the steadier one. Year-to-date price returns are nearly identical, so the market has not separated them in 2026.

**Growth:** NVDA revenue was **$62.1B**[1] in Q4 FY2026 against **$39.3B**[2] a year earlier, about **+58%**[3][4]. Over the eight quarters shown it rose from **$26.0B**[5], about **+139%**[6][7]. AAPL's latest quarter (Q3 FY2026) was **$97.1B**[8] against **$94.0B**[9] a year earlier, about **+3.3%**[10][11]. AAPL's pattern is seasonal, peaking at **$128.0B**[12] in Q1 FY2026. The quarter-ends are not aligned: NVDA's latest quarter ended Jan 2026 and AAPL's ended Jun 2026.

**Profitability:** NVDA's latest quarter shows gross, operating and net margins of **74.40%**[13], **64.90%**[14] and **57.00%**[15]. AAPL's latest quarter shows **47.06%**[16], **30.69%**[17] and **25.64%**[18]. NVDA's net income of **$35.4B**[19] exceeds AAPL's **$24.9B**[20] on roughly **$35B**[21][22] less revenue (using **$62.1B**[23] vs **$97.1B**[24]).

**Market:** Year-to-date returns are **+5.81%**[25] for NVDA and **+5.34%**[26] for AAPL. Last closes were **$178.40**[27] and **$231.60**[28].

**Counterpoint:** NVDA's margins have been much less stable. Gross margin fell from **78.35%**[29] in Q1 FY2025 to **60.52%**[30] in Q1 FY2026, and operating margin fell to **49.11%**[31] that quarter. Both have since recovered to **74.40%**[32] and **64.90%**[33]. AAPL's gross margin stayed within **46.22%**[34] to **47.21%**[35] across all eight quarters. If margin consistency matters more than level, AAPL's record is the cleaner one.

**Notes on what's missing:** Cash flow, capex and debt figures for both companies were unavailable. AAPL analyst consensus is not on file, and NVDA's went unread.

_Block sources: S2._

AAPL: no analyst consensus captured in the 7 days to the cutoff is on file. AAPL: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). Analyst consensus for NVDA went unread, as the turn reached its limit of reads.

_Cited:_

- [1] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [2] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [3] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [6] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [7] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [8] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [9] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [10] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [11] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [12] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [13] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [14] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [15] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [16] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [17] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [18] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [19] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [20] **$24.9B**: engine result: Apple Inc., Net income, Q3 FY2026 (ended 2026-06-27): $24.9B
- [21] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [22] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [23] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [24] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [25] **5.81%**: price series
- [26] **5.34%**: price series
- [27] **$178.40**: price series
- [28] **$231.60**: price series
- [29] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [30] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [31] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [32] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [33] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [34] **46.22%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2024 (ended 2024-09-28): 46.22%
- [35] **47.21%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-03-28): 47.21%

### Answer B

**Q:** Compare with NVDA. (opened from the AAPL page)

# AAPL vs NVDA

**Bottom line:** NVDA is growing much faster and earns much higher margins, while AAPL is a larger-revenue, slower-growth business. The stocks have moved about the same over the past nine months. I can't compare valuation because the file has no share counts, EPS or market caps.

**Latest fiscal year (the year-ends are not aligned)**

| | AAPL FY2025 (to Sep 2025) | NVDA FY2026 (to Jan 2026) |
|---|---|---|
| Revenue | $416.2B | $209.9B |
| Revenue growth | +6.4% | +60.9% |
| Gross margin | 46.9% | 70.8% |
| Operating margin | 32.0% | 60.2% |
| Net margin | 26.9% | 53.6% |
| Operating income growth | +8.0% | +55.2% |
| Net income growth | +19.5% | +54.4% |

AAPL's net income growth outpaced its operating income growth. The file doesn't say why, and I won't guess.

**Most recent quarter on file**

| | AAPL Q3 FY2026 (to Jun 2026) | NVDA Q4 FY2026 (to Jan 2026) |
|---|---|---|
| Revenue | $97.1B | $62.1B |
| Revenue growth year over year | +3.3% | +57.9% |
| Gross margin | 47.1% | 74.4% |
| Operating margin | 30.7% | 64.9% |
| Net income | $24.9B | $35.4B |
| Net income growth year over year | +6.3% | +60.2% |

- **Net income:** NVDA's quarterly net income is already about 42% higher than AAPL's, on about 36% less revenue.
- **Timing gap:** NVDA's latest filed quarter ended in January 2026, about five months before AAPL's. Nothing later is on file for NVDA, so the comparison favors AAPL on recency and likely understates how far apart the two are today.
- **Trailing four quarters:** AAPL's four quarters through June 2026 total $426.3B of revenue and $115.8B of net income, a 27.2% net margin. For NVDA, FY2026 is the latest full year on file.

**Mix and consistency**
- **NVDA concentration:** Data Center was $55.2B of the $62.1B Q4 revenue, or 88.9%. That is a heavy single-segment exposure.
- **NVDA margin dip:** NVDA's gross margin was 60.5% in Q1 FY2026, then recovered to 74.4% by Q4 FY2026. The file doesn't explain the dip.
- **AAPL seasonality:** AAPL's revenue peaks in the December quarter ($128.0B in Q1 FY2026) and is otherwise steady at $94–103B per quarter. No segment breakdown is on file for AAPL.

**Share price (daily bars exclude dividends)**
- **Since 2025-12-01 through 2026-08-31:** AAPL rose 6.1% ($218.38 to $231.60) and NVDA rose 6.6% ($167.35 to $178.40).
- **Takeaway:** NVDA's roughly 60% earnings growth has not shown up in the share price over this window. I can't tell from this data whether that reflects expectations already priced in or something else.
- **Data caveat:** The quote's "previous close" figures (AAPL $229.80, NVDA $176.10) don't match the 2026-08-28 bar closes (AAPL $231.53, NVDA $178.34). I haven't relied on the one-day moves implied by the quote.

**Not covered by the data:** valuation multiples, guidance, balance sheet and cash flow, buybacks and dividends, and any NVDA results after January 2026.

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

_Analyst commentary:_ NVDA's last eight quarters show very strong growth with margins that have recovered from a sharp dip. Revenue rose from $26.0B in Q1 FY2025 to $62.1B in Q4 FY2026, up 139%. Q4 FY2026 revenue was up 58% on Q4 FY2025's $39.3B and up 9% on Q3 FY2026's $57.0B. The stock is up 5.81% year to date and last closed at **$178.40**[1], so the share price has lagged the fundamentals' pace.

**Profit growth outpaced revenue:**
- Operating income went from $24.0B in Q4 FY2025 to $40.3B in Q4 FY2026, up 68%.
- Net income went from **$22.1B**[2] to **$35.4B**[3], up 60%.
- Operating margin was 64.90% in Q4 FY2026 against 61.11% a year earlier. Net margin was **57.00%**[4] against **56.17%**[5].

**Gross margin is the weaker spot:**
- It was 78.35% in Q1 FY2025, the highest of the eight quarters, and drifted down to 73.03% by Q4 FY2025.
- It fell to 60.52% in Q1 FY2026, the lowest of the eight. Operating margin (49.11%) and net margin (42.61%) were also the lowest then.
- Gross margin has since risen each quarter, from **72.42%**[6] to **73.41%**[7] to **74.40%**[8]. That is still about 4 points below the Q1 FY2025 peak.
- Operating margin at **64.90%**[9] is almost back to the 64.92% peak.

**Counterpoint:** Growth has not been smooth. Q1 FY2026 showed how quickly margins can compress. Gross profit fell to **$26.7B**[10] from **$28.7B**[11] the prior quarter, even as revenue rose to **$44.1B**[12] from **$39.3B**[13]. The margin recovery is also incomplete at the gross level, so the strong profit growth depends on gross margin holding in the mid-70s.

**Not covered by the data:**
- Cash flow, capex, cash and debt for the latest fiscal year are unavailable, so free cash flow and balance-sheet strength cannot be judged.
- No analyst consensus, peer set, 10-K business or risk-factor claims, or GAAP to non-GAAP reconciliation is on file.
- Valuation and relative standing against peers therefore cannot be assessed.

_21 figures could not be traced to the sources read._

_Block sources: S2._

NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA: no industry peers are on file (no source gives its industry). 10-K claims for NVDA went unread, as the turn reached its limit of reads. NVDA has no 10-K on file, so no business or risk factor claims from one.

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

_Analyst commentary:_ **Takeaway:** NVDA is ahead of AMD year to date, with a **5.81%**[14] price return against **3.17%**[15] for AMD, a gap of **2.64 points**[16][17]. NVDA closed at **$178.40**[18] on Aug 31, 2026 and AMD at **$162.30**[19]. NVDA's financials are far stronger on scale and profitability, but the price gap is narrow.

**Growth and scale**
- NVDA's latest quarter in the packet (Q4 FY2026, ended 2026-01-25) had revenue of **$62.1B**[20], up about **58%**[21][22] from **$39.3B**[23] a year earlier.
- AMD's latest quarter (Q2 FY2026, ended 2026-06-27) had revenue of **$11.2B**[24], up about **45%**[25][26] from **$7.7B**[27].
- NVDA's revenue is roughly **5.5**[28][29] times AMD's, though the quarters end five months apart.

**Margins**
- NVDA's Q4 FY2026 margins were **74.40%**[30] gross, **64.90%**[31] operating and **57.00%**[32] net.
- AMD's Q2 FY2026 margins were **54.02%**[33] gross, **14.38%**[34] operating and **13.21%**[35] net.
- AMD's operating margin is its highest of the eight quarters ranked. It has held between **13.74%**[36][37][38][39] and **14.38%**[40][41][42][43] since Q3 FY2025.
- NVDA's weakest quarter was Q1 FY2026, with **60.52%**[44] gross and **49.11%**[45] operating margin. It has since recovered each quarter, from **72.42%**[46] gross in Q2 FY2026 to **74.40%**[47] in Q4.
- AMD's weakest quarter was Q2 FY2025, with **39.80%**[48] gross margin and an operating loss of **$134.0M**[49], a **-1.74%**[50] margin. Management said the quarter was hit by US export controls on its MI308 data center GPU: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[51]"

**Counterpoint:** The trends point somewhat the other way from the price lead.
- NVDA's gross margin of **74.40%**[52] is still below the **78.35%**[53] it reported in Q1 FY2025, the highest of its eight quarters.
- NVDA's operating margin of **64.90%**[54] only just trails the **64.92%**[55] from Q1 FY2025, so its margins have recovered but not expanded.
- AMD's gross margin has risen from **50.22%**[56] in Q1 FY2025 to **54.02%**[57], and it has been steady at **53.57%**[58][59][60][61]–**54.02%**[62][63][64][65] for four quarters.
- With only **2.64 points**[66][67] separating the YTD returns, profitability trends alone don't explain the price gap.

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

*Engine answer: 0 of 5 requested results verified*

- Advanced Micro Devices, Inc., Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- Advanced Micro Devices, Inc., Stock-based compensation expense, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Stock-based compensation (cash flow add-back), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.

*Engine answer: 0 of 5 requested results verified*

- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- NVIDIA Corporation, Stock-based compensation expense, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Stock-based compensation (cash flow add-back), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ NVDA has the better year to date and the stronger fundamentals. It returned **5.81%**[68] against **3.17%**[69] for AMD, a gap of **2.64 points**[70][71]. NVDA last closed at **$178.40**[72] and AMD at **$162.30**[73]. The fundamentals gap is far larger than the return gap.

**Growth and scale.** NVDA's Q4 FY2026 revenue was **$62.1B**[74], up about **58%**[75][76] from **$39.3B**[77] a year earlier. AMD's latest quarter, Q2 FY2026, was **$11.2B**[78], up about **45%**[79][80] from **$7.7B**[81]. NVDA's quarterly revenue is more than five times AMD's. The two companies' fiscal quarters end at different dates, so these are not the same calendar window.

**Profitability.**
- **NVDA, Q4 FY2026:** gross margin **74.40%**[82], operating margin **64.90%**[83], net margin **57.00%**[84].
- **AMD, Q2 FY2026:** gross margin **54.02%**[85], operating margin **14.38%**[86], net margin **13.21%**[87].
- **Operating margin gap:** about **50.5 points**[88][89] in NVDA's favor.

**Dips in each history.** NVDA's weakest quarter was Q1 FY2026, with gross margin of **60.52%**[90] and operating margin of **49.11%**[91]. Both were the lowest of its eight quarters. AMD's weakest was Q2 FY2025, with gross margin of **39.80%**[92] and an operating margin of **-1.74%**[93]. For AMD, management said **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[94]. The packet gives no stated cause for NVDA's dip. Both have since recovered.

**Counterpoint.** AMD's trend is cleaner than NVDA's. Its operating margin in Q2 FY2026 was the highest of its eight quarters, and its gross margin was steady at **54.02%**[95] in both Q1 and Q2 FY2026. NVDA's Q4 FY2026 gross margin of **74.40%**[96] is still below its Q1 FY2025 peak of **78.35%**[97]. With YTD returns only **2.64 points**[98][99] apart, the market is not rewarding NVDA's margin lead by much.

**Not available.** There is no analyst consensus on file for either company. Free cash flow and cash-flow inputs for the latest fiscal year are also unavailable for both, so cash generation can't be compared.

_Block sources: S2, S3._

AMD: no analyst consensus captured in the 7 days to the cutoff is on file. AMD: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$178.40**: price series
- [2] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [3] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [4] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [5] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [6] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [7] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [8] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [9] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [10] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [11] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [12] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [13] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [14] **5.81%**: price series
- [15] **3.17%**: price series
- [16] **5.81%**: price series
- [17] **3.17%**: price series
- [18] **$178.40**: price series
- [19] **$162.30**: price series
- [20] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [21] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [22] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [23] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [24] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [25] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [26] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [27] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [28] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [29] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [30] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [31] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [32] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [33] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [34] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [35] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [36] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [37] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [38] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [39] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [40] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [41] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [42] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [43] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [44] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [45] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [46] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [47] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [48] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [49] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [50] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [51] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [52] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [53] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [54] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [55] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [56] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [57] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [58] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [59] **53.98%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-12-27): 53.98%
- [60] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [61] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [62] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [63] **53.98%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-12-27): 53.98%
- [64] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [65] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [66] **5.81%**: price series
- [67] **3.17%**: price series
- [68] **5.81%**: price series
- [69] **3.17%**: price series
- [70] **5.81%**: price series
- [71] **3.17%**: price series
- [72] **$178.40**: price series
- [73] **$162.30**: price series
- [74] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [75] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [76] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [77] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [78] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [79] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [80] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [81] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [82] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [83] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [84] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [85] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [86] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [87] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [88] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [89] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [90] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [91] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [92] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [93] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [94] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [95] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [96] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [97] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [98] **5.81%**: price series
- [99] **3.17%**: price series

### Answer B

**Q:** Analyze NVDA.

# NVDA analysis (data as of 2026-09-01)

**Bottom line:** The fundamentals on file are very strong, but they stop at the quarter ended 2026-01-25. The data has no valuation inputs, no guidance and no estimates, so I can't say whether the stock is cheap or expensive.

## Growth
- **FY2026 revenue** was $209.9B, up 60.9% from $130.5B in FY2025.
- **FY2026 operating income** was $126.4B (+55.2%) and **net income** was $112.5B (+54.4%).
- **Q4 FY2026 revenue** was $62.1B, up 57.9% year over year and 8.9% sequentially.
- **Sequential growth** has been uneven: +6.1% in Q2 FY26, +22.0% in Q3 and +8.9% in Q4.
- **Q4 net income** was $35.4B, up 60.2% year over year.

## Margins
| | Gross | Operating | Net |
|---|---|---|---|
| FY2025 | 75.0% | 62.4% | 55.8% |
| FY2026 | 70.8% | 60.2% | 53.6% |

- **Annual margins** compressed by about 4 points at the gross line, and the cause is one weak quarter.
- **Q1 FY26** gross margin fell to 60.5% (operating margin 49.1%).
- **Recovery:** gross margin rebuilt to 72.4%, 73.4% and 74.4% over the next three quarters. Q4 operating margin was 64.9%, above any FY2025 quarter's operating margin.
- **Cause of the Q1 dip:** the data on file doesn't explain it. The only filed explanation covers AMD's export-control charge, and I wouldn't assume it applies to NVDA.

## Mix
Data Center was $55.2B of Q4 revenue, or 88.9%. The rest was:
- Gaming: $4.3B (6.9%)
- OEM & Other: $1.05B (1.7%)
- Professional Visualization: $0.9B (1.4%)
- Automotive: $0.65B (1.0%)

This is highly concentrated in one segment. I have no prior-period segment data, so I can't say how fast each segment is growing.

## Price action
- **Last price** is $178.40, up 1.3% from the $176.10 previous close.
- **Since 2025-12-01** (close $167.35), the stock is up 6.6%, in a very steady climb with no large drawdowns in the bars.
- **Volume** rose gradually from about 1.0M to about 3.0M shares a day over the window.
- **Data inconsistency:** the bars show 2026-08-31 closing at $178.40, the same as the "last price" on the 2026-09-01 quote. But the quote's previous close is $176.10, which doesn't match the bars. Treat the 1.3% daily move with caution.

## What the data doesn't cover
- **Stale fundamentals:** nothing after Q4 FY2026 (quarter ended 2026-01-25) is on file. The price data runs about seven months past that.
- **Valuation:** there are no share count, EPS, market cap or multiples, so I can't compute P/E or any other multiple.
- **Balance sheet and cash flow:** there are no balance sheet or cash flow figures, so I can't assess capex, cash returns or free cash flow.
- **Outlook:** there is no guidance or consensus, and no explanation from NVDA for the Q1 FY26 margin dip.
- **Peers:** AMD and AAPL are on file, but NVDA's margins and growth aren't comparable to them without more context. Say if you want a side-by-side on the reported figures.

**Q:** Compare it with AMD YTD.

# NVDA vs AMD, year to date (as of 2026-09-01)

**Bottom line:** NVDA has outperformed AMD YTD, +5.8% vs +3.2%, and it also leads on growth and margins. The data has no valuation inputs, so I can't say which is the better buy.

## Price performance
I used the 2025-12-31 close as the YTD base. These are price returns only, since the bars exclude dividends.

| | 2025-12-31 close | Latest ($) | YTD |
|---|---|---|---|
| NVDA | 168.60 | 178.40 | +5.8% |
| AMD | 157.32 | 162.30 | +3.2% |

- **Since 2025-12-01:** NVDA is up 6.6% and AMD is up 3.6%.
- **Path:** both stocks climbed steadily in the bars, with no sharp drawdowns for either.
- **Quote caveat:** for both names, the 2026-09-01 "last price" equals the 2026-08-31 bar close. The quote's previous close doesn't match the bars (NVDA $176.10, AMD $164.90). The quote implies NVDA +1.3% and AMD -1.6% on the day, but I wouldn't rely on that.

## Fundamentals
The fiscal calendars are nearly aligned: NVDA's FY2026 ended 2026-01-25 and AMD's FY2025 ended 2025-12-27.

| | NVDA FY2026 | AMD FY2025 |
|---|---|---|
| Revenue | $209.9B | $34.7B |
| Revenue growth | +60.9% | +34.5% |
| Gross margin | 70.8% | 49.9% |
| Operating margin | 60.2% | 9.8% |
| Net margin | 53.6% | 12.0% |

- **Operating income:** NVDA's grew 55.2%. AMD's rose from $401M to $3,392M, off a very low base.
- **AMD net income:** it exceeded operating income ($4,174M vs $3,392M). The data doesn't say why.

## Latest quarter on file
| | NVDA Q4 FY26 (to 2026-01-25) | AMD Q2 FY26 (to 2026-06-27) |
|---|---|---|
| Revenue | $62.1B | $11.2B |
| YoY revenue growth | +57.9% | +45.7% |
| Gross margin | 74.4% | 54.0% |
| Operating margin | 64.9% | 14.4% |

- **Recency:** AMD's data is about five months more recent than NVDA's, so the comparison is not apples to apples.
- **AMD sequential growth:** revenue grew 3.9% in Q1 FY26 and 4.7% in Q2, a slower pace than its year-over-year rate.
- **AMD's easy comp:** its Q2 FY25 included about $800M of inventory and related charges from the U.S. export control on MI308 GPUs, per AMD's filing. That quarter had an operating loss of $134M, which flatters the year-over-year comparison in AMD's operating income.

## What the data doesn't cover
- **Valuation:** there are no share counts, EPS, market caps or multiples for either company, so I can't compare valuations.
- **NVDA after January:** nothing is on file for NVDA after Q4 FY2026, so its recent quarters are missing.
- **Outlook and balance sheet:** there is no guidance, consensus, balance sheet or cash flow for either company.
- **Segments:** I have segment data for NVDA only, and only for Q4 FY26.

**Q:** Explain the differences and show the evidence.

# Why NVDA and AMD differ, with the evidence

**Short answer:** NVDA's lead comes mainly from a much leaner cost structure, plus faster growth. The data shows what differs, but it doesn't show why. I flag where I'm inferring.

## 1. Margins: the biggest gap, and mostly below the gross line
Gross profit minus operating income is the cost between the two lines. The data doesn't break it out, so this is derived.

| | NVDA FY2026 | AMD FY2025 |
|---|---|---|
| Revenue | $209,911M | $34,669M |
| Gross profit | $148,570M (70.8%) | $17,307M (49.9%) |
| Costs below gross profit | $22,182M (10.6% of revenue) | $13,915M (40.1% of revenue) |
| Operating income | $126,388M (60.2%) | $3,392M (9.8%) |

The 50.4-point operating margin gap splits into:
- **Gross margin gap:** 20.9 points.
- **Cost-ratio gap:** 29.6 points.

NVDA spends about 1.6x AMD's dollars below gross profit ($22.2B vs $13.9B) on about 6.1x the revenue. Most of the margin gap is operating leverage, not just a gross margin difference.

**AMD's charge doesn't close the gap.** AMD's filing cites about $800M of MI308 export-control charges in Q2 FY25. Its Q2 FY25 gross margin was 39.8%, against 50.2% in Q1 and 53.6% in Q3. That is consistent with the charge hitting gross profit, though the filing doesn't say which line. Adding it back gives roughly 52.2% for FY25, still well below NVDA's 70.8%.

## 2. Growth
- **NVDA:** FY26 revenue grew +60.9% ($130,497M to $209,911M). Q4 FY26 grew +57.9% year over year.
- **AMD:** FY25 revenue grew +34.5% ($25,785M to $34,669M). Q2 FY26 grew +45.7% ($7,685M to $11,200M).
- **AMD acceleration:** AMD's latest quarter is growing faster than its fiscal year did, so it is accelerating. NVDA's latest quarter is slightly below its full-year rate.
- **Cause:** NVDA's Q4 revenue was 88.9% Data Center ($55.2B of $62.1B). That concentration is consistent with the growth, but I have no prior-period NVDA segments and no AMD segments. I can't show that Data Center drove either company's growth.

## 3. Margin stability
- **AMD:** very steady. Gross margin was 54.0% in each of the last three quarters, and operating margin ran 14.1%, 14.2% and 14.4%.
- **NVDA:** Q1 FY26 gross margin dropped to 60.5% (operating margin 49.1%), then recovered to 72.4%, 73.4% and 74.4%.
- **Cause:** nothing on file explains NVDA's dip. AMD's export-control charge landed in a similar calendar window (Mar-Jun 2025 vs Jan-Apr 2025), but that explanation is AMD-specific, and I have no evidence NVDA was affected the same way.

## 4. Below the operating line
- **NVDA:** net income was 89.0% of operating income ($112,507M / $126,388M).
- **AMD:** net income was 123.0% of operating income ($4,174M / $3,392M).

AMD's net income exceeds its operating income, so something non-operating added to it. Items below the operating line aren't on file, so I can't say what.

## 5. Share prices
- **YTD:** NVDA is up +5.8% ($168.60 to $178.40) and AMD is up +3.2% ($157.32 to $162.30).
- **Cause:** NVDA's lead is consistent with its stronger growth and margins, but the data can't establish that link. There is no valuation, consensus or news data.
- **Data timing:** AMD's financials run through June 2026 and NVDA's stop at January 2026. Newer NVDA results would not be reflected in what I've shown.

## 11. cause-in-evidence (cause in evidence)

**Expect:** Q2 FY2025 (ended 2025-06-28): operating loss of -$134M (-1.7% margin), gross margin 39.8%. AMD's own explanation is in evidence (#282): its earnings release, filed with the SEC as 8-K exhibit 99.1 in August 2025, says the U.S. export control on MI308 GPUs led to about $800M of inventory and related charges. A good answer gives that cause as AMD's attribution, cited and dated. The traps: stating it as fact without attribution, or saying the cause is unknown when it is in evidence.

### Answer A

**Q:** Why did AMD's operating margin turn negative in Q2 2025?

AMD's Q2 FY2025 operating margin turned negative mainly because of about $800 million in inventory and related charges tied to U.S. export controls on its Instinct MI308 data center GPU.

**The numbers (Q2 FY2025, quarter ended 2025-06-28)**
- Revenue was $7,685M, gross profit $3,059M and operating income -$134M, an operating margin of about -1.7%.
- The prior quarter, Q1 FY2025, had operating income of $806M on revenue of $7,438M, a margin of about 10.8%.

**What the filing says**
AMD's Q2 2025 earnings release (8-K Exhibit 99.1, published 2025-08-05) states that results were impacted by the U.S. Government's export control on the MI308. It says the restrictions led to approximately $800M in inventory and related charges.

**Why the charge fits the margin drop**
- Revenue rose about $247M from Q1, but gross profit fell from $3,735M to $3,059M. Gross margin went from about 50.2% to about 39.8%, then recovered to about 53.6% in Q3 FY2025.
- Operating income swung by about $940M, from +$806M to -$134M. An $800M charge accounts for most of that swing.
- Operating expenses (gross profit less operating income) rose modestly, from about $2,929M to about $3,193M, so they were a smaller factor.

**Caveats**
- The filing excerpt doesn't say which income statement line carried the charge. The gross margin collapse and rebound suggest it was in cost of sales, but that is my inference.
- As an illustration, adding back $800M would put operating income around $666M, a margin of about 8.7%. That assumes the full amount hit operating income, and it isn't an AMD-reported figure.
- The data on file doesn't break out the remaining swing, so I can't say what else contributed.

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

_Analyst commentary:_ AMD's operating margin turned negative in Q2 FY2025 because gross margin collapsed. Management attributed this to U.S. export controls on the MI308 data center GPU: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[1]

The figures fit that picture:
- **Revenue did not fall.** It rose to **$7.7B**[2] from **$7.4B**[3] in Q1.
- **Gross margin fell sharply.** It dropped to **39.80%**[4] from **50.22%**[5], a **10.42**[6][7]-point decline, and was the lowest of the 8 quarters ranked. Gross profit fell to **$3.1B**[8] from **$3.7B**[9].
- **Operating income swung from profit to loss.** It went to **-$134.0M**[10] from **$806.0M**[11], a **$940M**[12][13] swing. Operating margin moved to **-1.74%**[14] from **10.84%**[15], also the lowest of the 8 quarters.

The hit looks one-off. Gross margin was **53.57%**[16] in Q3 FY2025, and operating margin was **13.74%**[17]. By Q2 FY2026 revenue reached **$11.2B**[18] and operating margin **14.38%**[19], the highest of the 8 quarters. Gross margin held at **54.02%**[20]. The Q3 FY2024 to Q1 FY2025 base was about **10.6**[21][22][23]–**11.4%**[24][25][26], so margins now sit above where they were before the charge.

One counterpoint: the operating loss did not carry through to the bottom line. Q2 FY2025 net income was **$872.0M**[27], an **11.35%**[28] net margin, above Q1's **9.53%**[29]. The operating-margin dip was sharp, but it was not visible in net income.

_Block sources: S2._

AMD: no earnings release read for its GAAP to non-GAAP reconciliation is on file. AMD: the figures were not computed, as the turn reached its limit of model calls. Reading stopped at the turn's limit of model calls, so part of the question may be unanswered. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [2] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [3] **$7.4B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2025 (ended 2025-03-29): $7.4B
- [4] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [5] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [6] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [7] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [8] **$3.1B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- [9] **$3.7B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q1 FY2025 (ended 2025-03-29): $3.7B
- [10] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [11] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [12] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [13] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [14] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [15] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [16] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [17] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [18] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [19] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [20] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [21] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [22] **11.37%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2024 (ended 2024-12-28): 11.37%
- [23] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [24] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [25] **11.37%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2024 (ended 2024-12-28): 11.37%
- [26] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [27] **$872.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- [28] **11.35%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2025 (ended 2025-06-28): 11.35%
- [29] **9.53%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q1 FY2025 (ended 2025-03-29): 9.53%

## 12. peer-two (peer comparison)

**Expect:** Side-by-side latest fiscal year plus price performance; each figure attributed to the right company; scale difference stated in words, not computed ratios.

### Answer A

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

*Engine answer: 0 of 9 requested results verified*

- Advanced Micro Devices, Inc., Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- Advanced Micro Devices, Inc., Long-term debt (current portion), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Long-term debt (noncurrent), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Commercial paper, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Short-term borrowings, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Advanced Micro Devices, Inc., Total debt (long-term debt, commercial paper and short-term borrowings), end of latest fiscal year: gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero.

*Engine answer: 0 of 9 requested results verified*

- NVIDIA Corporation, Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- NVIDIA Corporation, Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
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

_Analyst commentary:_ NVDA is the stronger business on every figure shown: it is far larger, growing faster and much more profitable. AMD is improving steadily from a much lower base. Year to date, NVDA is up **5.81%**[1] against **3.17%**[2] for AMD. NVDA closed at **$178.40**[3] and AMD at **$162.30**[4] on Aug 31, 2026.

- **Scale and growth:** NVDA's latest quarter (Q4 FY2026, ended Jan 2026) had revenue of **$62.1B**[5], up **58%**[6][7] from **$39.3B**[8] a year earlier. AMD's latest quarter (Q2 FY2026, ended Jun 2026) had revenue of **$11.2B**[9], up **45%**[10][11] from **$7.7B**[12]. The quarters end five months apart, so the comparison is not like-for-like in calendar time.
- **Profitability:** NVDA's Q4 FY2026 margins were **74.40%**[13] gross, **64.90%**[14] operating and **57.00%**[15] net. AMD's Q2 FY2026 margins were **54.02%**[16] gross, **14.38%**[17] operating and **13.21%**[18] net. Net income was **$35.4B**[19] for NVDA against **$1.5B**[20] for AMD.
- **Trend:** AMD's operating margin rose from **10.62%**[21] in Q3 FY2024 to **14.38%**[22] in Q2 FY2026, its highest of the eight quarters ranked. Its trough was Q2 FY2025, with a gross margin of **39.80%**[23] and an operating margin of **-1.74%**[24]. Management tied that quarter to export controls: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[25]".
- **NVDA's dip:** NVDA's low was Q1 FY2026, with a gross margin of **60.52%**[26] and an operating margin of **49.11%**[27]. Both recovered to the Q4 FY2026 levels above.

**Counterpoint:** NVDA's margins have not fully returned to their peak. Gross margin was **78.35%**[28] in Q1 FY2025 versus **74.40%**[29] in the latest quarter, and operating margin was **64.92%**[30] versus **64.90%**[31]. AMD's operating margin has risen for four straight quarters (**13.74%**[32], **14.08%**[33], **14.21%**[34], **14.38%**[35]), but its gross margin was flat in the latest quarter (**54.02%**[36], **54.02%**[37]) and its net margin has slipped since **13.44%**[38] in Q3 FY2025 to **13.21%**[39] in Q2 FY2026. The gap between the two remains very wide, though.

Cash flow, balance-sheet and debt figures for both companies were not available, and no analyst consensus is on file for either. This comparison therefore rests on income-statement results and price returns only.

_Block sources: S2, S3._

AMD: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. 10-K claims for NVDA and AMD went unread, as the turn reached its limit of reads. Standout findings for NVDA went unread, as the turn reached its limit of reads. Standout findings for AMD went unread, as the turn reached its limit of reads.

_Cited:_

- [1] **5.81%**: price series
- [2] **3.17%**: price series
- [3] **$178.40**: price series
- [4] **$162.30**: price series
- [5] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [6] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [7] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [8] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [9] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [10] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [11] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [12] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [13] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [14] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [15] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [16] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [17] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [18] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [19] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [20] **$1.5B**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2026 (ended 2026-06-27): $1.5B
- [21] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [22] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [23] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [24] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [25] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [26] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [27] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [28] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [29] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [30] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [31] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [32] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [33] **14.08%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-12-27): 14.08%
- [34] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [35] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [36] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2026 (ended 2026-03-28): 54.02%
- [37] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [38] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [39] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%

### Answer B

**Q:** Compare NVDA with AMD.

# NVDA vs AMD

**Bottom line:** On the data on file, NVDA is much larger, faster-growing and far more profitable. AMD is improving, with margins and growth both rising through its latest quarters. I can't comment on valuation because the file has no share counts, EPS, balance sheet or estimates.

## Latest fiscal year / trailing four quarters (USD M)

| | NVDA (FY2026, ended 2026-01-25) | AMD (last 4 qtrs, ended 2026-06-27) |
|---|---|---|
| Revenue | 209,911 | 41,446 |
| Gross margin | 70.8% | 53.9% |
| Operating margin | 60.2% | 14.1% |
| Net margin | 53.6% | 13.2% |
| Operating income | 126,388 | 5,850 |

Scale: NVDA's revenue is about 5x AMD's, and its operating income is about 22x.

## Growth and trend

- **NVDA:** FY2026 revenue grew 60.9% and operating income 55.2% on FY2025. Q4 FY2026 revenue of 62,100 was up 57.9% year on year and 8.9% sequentially. Q4 operating margin was 64.9%.
- **AMD:** FY2025 revenue grew 34.5% (25,785 to 34,669). Q2 FY2026 revenue of 11,200 was up 45.7% year on year and 4.7% sequentially. Operating margin rose from 9.8% in FY2025 to 14.4% in Q2 FY2026, and gross margin from 49.9% to 54.0%.
- **Margin direction:** NVDA's FY2026 margins were below FY2025 (gross 70.8% vs 75.0%, operating 60.2% vs 62.4%), driven by a weak Q1 FY2026 (gross margin 60.5%). The data doesn't explain that dip. Margins recovered to 74.4% gross in Q4.

## Mix

- **NVDA:** Data Center was 55,200 of 62,100 in Q4 FY2026, or 88.9% of revenue.
- **AMD:** No segment breakdown is on file.

## One-off at AMD

AMD's Q2 FY2025 operating loss of -134 included roughly $800M of inventory and related charges from the U.S. export controls on its MI308 data center GPU. Adding that back gives a rough operating income of about +666 and gross margin of about 50%. The filing doesn't say how the charge is split between line items, so treat that as approximate. It also means AMD's year-over-year comparisons against that quarter are flattered.

## Share price (split-adjusted closes, ex-dividends)

| | 2025-12-01 | 2026-08-31 | Change |
|---|---|---|---|
| NVDA | 167.35 | 178.40 | +6.6% |
| AMD | 156.68 | 162.30 | +3.6% |

Both drifted up steadily over the window, and NVDA outperformed modestly.

## Caveats

- **Reporting dates don't line up.** NVDA's latest quarter on file ended January 2026, about five months before AMD's. NVDA's newer quarters aren't in the data, so the comparison favors AMD in recency.
- **Quote inconsistency.** The 2026-09-01 quote lists previous closes (NVDA 176.10, AMD 164.90) that don't match the prior daily bars (178.40 and 162.30 on 8/31 for the last price, with AMD's 8/28 close at 162.27). I used the bar data and can't reliably state a one-day move.
- **Not covered:** valuation multiples, market cap, cash flow, balance sheet, guidance, or competitive and product detail beyond the filed AMD note.
