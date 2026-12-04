# Blinded answer pairs: 2026-12-03T195014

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

## 1. segment-drill-down (segment drill-down)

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

_Analyst commentary:_ **Takeaway:** I can't give a segment split from this data. The figures cover NVDA only on a consolidated basis, and NVDA has no 10-K on file, so there are no business-description claims to draw segment detail from. Here is what the consolidated numbers show.

- **Revenue:** It rose every quarter, from **$26.0B**[1] in Q1 FY2025 to **$62.1B**[2] in Q4 FY2026, about **2.4x**[3][4] or **+139%**[5][6]. Q4 FY2026 was up about **58%**[7][8] on Q4 FY2025 (**$39.3B**[9]) and about **9%**[10][11] on Q3 FY2026 (**$57.0B**[12]).
- **Profit:** Quarterly operating income grew from **$16.9B**[13] to **$40.3B**[14] and net income from **$14.9B**[15] to **$35.4B**[16].
- **Margins:** Gross margin went from **78.35%**[17] in Q1 FY2025 (the highest of the 8 quarters) to **73.03%**[18] in Q4 FY2025. It then fell to **60.52%**[19] in Q1 FY2026 (the lowest) and recovered to **74.40%**[20] by Q4 FY2026. Operating margin ended at **64.90%**[21], almost level with Q1 FY2025's **64.92%**[22]. Net margin was **57.00%**[23] against **57.14%**[24].

**Counterpoint:** Growth has not been smooth. In Q1 FY2026 revenue rose to **$44.1B**[25] from **$39.3B**[26], yet gross profit fell to **$26.7B**[27] from **$28.7B**[28]. Operating margin dropped to **49.11%**[29] and net margin to **42.61%**[30]. Gross margin has also not regained its Q1 FY2025 level: **74.40%**[31] in Q4 FY2026 against **78.35%**[32]. So the rise in profit comes from much higher revenue, not from wider gross margins.

NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [5] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [11] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [12] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [13] **$16.9B**: engine result: NVIDIA Corporation, Operating income, Q1 FY2025 (ended 2024-04-28): $16.9B
- [14] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [15] **$14.9B**: engine result: NVIDIA Corporation, Net income, Q1 FY2025 (ended 2024-04-28): $14.9B
- [16] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [17] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [18] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [19] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [20] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [21] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [22] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [23] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [24] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [25] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [26] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [27] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [28] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [29] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [30] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [31] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [32] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%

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

## 2. ticker-page-compare (explicit subject)

**Expect:** Opened from the AAPL page: AAPL primary, NVDA added (#138). Fiscal calendars differ (Sep vs Jan year ends); a good answer says so.

### Answer A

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

*Engine answer: 0 of 11 requested results verified*

- Apple Inc., Capital expenditures (PP&E cash payments), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Cash and equivalents (excluding restricted cash), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Operating cash flow, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Free cash flow (OCF less PP&E cash capex), latest fiscal year: gap (blocked_by_dependency): A required input or calculation is unavailable.
- Apple Inc., Stock-based compensation expense, latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Stock-based compensation (cash flow add-back), latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Long-term debt (current portion), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Long-term debt (noncurrent), end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Commercial paper, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Short-term borrowings, end of latest fiscal year: gap (missing_input): No eligible input was public before the knowledge cutoff.
- Apple Inc., Total debt (long-term debt, commercial paper and short-term borrowings), end of latest fiscal year: gap (missing_input): The 10-K reports no cash and equivalents, or none of the four mapped debt lines; a line it does not report is never read as zero.

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **NVDA is the faster-growing and far more profitable business on these figures, while AAPL has the larger revenue base and steadier margins.** Year-to-date price returns are nearly identical: NVDA **5.81%**[1] [F149] against AAPL **5.34%**[2] [F147].

**Growth:** NVDA revenue rose from **$26.0B**[3] in Q1 FY2025 to **$62.1B**[4] in Q4 FY2026, about **2.4x**[5][6]. Q4 FY2026 was up roughly **58%**[7][8] on Q4 FY2025's **$39.3B**[9]. AAPL's latest quarter (Q3 FY2026) was **$97.1B**[10] against **$94.0B**[11] a year earlier, about **3%**[12][13] growth. Its seasonal peak, Q1 FY2026 at **$128.0B**[14], was also up about **3%**[15][16] on **$124.3B**[17].

**Profitability:** NVDA's latest quarter shows a **74.40%**[18] gross margin, **64.90%**[19] operating margin and **57.00%**[20] net margin. AAPL's latest quarter shows **47.06%**[21], **30.69%**[22] and **25.64%**[23]. NVDA's quarterly net income of **$35.4B**[24] beat AAPL's **$24.9B**[25] on much lower revenue (**$62.1B**[26] against **$97.1B**[27]). AAPL's best quarter, Q1 FY2026, produced **$37.5B**[28], with a **34.45%**[29] operating margin.

**Counterpoint:** NVDA's margins are less stable. Gross margin fell from **78.35%**[30] in Q1 FY2025 to **60.52%**[31] in Q1 FY2026, with operating margin at **49.11%**[32] and net margin at **42.61%**[33]. It recovered to **74.40%**[34] by Q4 FY2026, still below the starting level. AAPL's gross margin stayed between 46.22% and 47.21% across all eight quarters, and its operating margin between 29.99% and 34.46%.

**Caveats:**
- The periods are not aligned. NVDA's latest quarter ended Jan 2026, while AAPL's ended Jun 2026.
- Analyst consensus is not on file for either company.
- Cash flow, capex and debt figures were unavailable, so this comparison covers income-statement results and price returns only.

_4 figures could not be traced to the sources read._

_Block sources: S2._

AAPL: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. Standout findings for AAPL went unread, as the turn reached its limit of reads. Standout findings for NVDA went unread, as the turn reached its limit of reads.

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
- [12] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [13] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [14] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [15] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [16] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [17] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [18] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [19] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [20] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [21] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [22] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [23] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [24] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [25] **$24.9B**: engine result: Apple Inc., Net income, Q3 FY2026 (ended 2026-06-27): $24.9B
- [26] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [27] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [28] **$37.5B**: engine result: Apple Inc., Net income, Q1 FY2026 (ended 2025-12-27): $37.5B
- [29] **34.45%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-12-27): 34.45%
- [30] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [31] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [32] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [33] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [34] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%

## 3. what-changed-gross-margin (what changed)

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

_Analyst commentary:_ Gross margin fell sharply in Q1 FY2026 to **60.52%**[1] [F37], the lowest of the eight quarters shown [F58]. That is **12.51 points**[2][3] below Q4 FY2025's **73.03%**[4] [F36] and **17.83 points**[5][6] below Q1 FY2025's **78.35%**[7] [F33]. The packet gives no cause for the drop.

- **Revenue up, gross profit down:** Revenue rose from **$39.3B**[8] to **$44.1B**[9] quarter on quarter (about **+12%**[10][11]) [F4][F5]. Gross profit fell from **$28.7B**[12] to **$26.7B**[13] (about **-7%**[14][15]) [F12][F13].
- **Flow-through:** Operating margin dropped to **49.11%**[16] from **61.11%**[17] (**-12.00 points**[18][19]) [F44][F45]. Net margin fell to **42.61%**[20] from **56.17%**[21] [F52][F53]. Both are the lowest of the eight quarters [F60][F62]. Operating margin moved by about as much as gross margin, which suggests the hit was mostly at the gross line.
- **Trend around it:** Gross margin had already slid through FY2025, from **78.35%**[22] to **73.03%**[23] [F33][F34][F35][F36]. After the Q1 FY2026 trough it recovered to **72.42%**[24] in Q2 [F38], **73.41%**[25] in Q3 [F39] and **74.40%**[26] in Q4 [F40].

**Counterpoint:** The Q1 FY2026 dip looks like a one-quarter event rather than a new level. The Q4 FY2026 margin of **74.40%**[27] is above Q4 FY2025's **73.03%**[28]. Even so, the recovery has not returned margin to Q1 FY2025's **78.35%**[29], the highest of the eight quarters [F57]. Gross profit also kept growing in dollar terms, reaching **$46.2B**[30] in Q4 FY2026 [F16].

**Gaps:** No earnings release with a GAAP to non-GAAP reconciliation was read, and there is no 10-K on file. The figures show what changed but not why.

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [2] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [3] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [4] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [5] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [6] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [7] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [8] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [9] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [10] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [11] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [12] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [13] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [14] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [15] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [16] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [17] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [18] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [19] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [20] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [21] **56.17%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2025 (ended 2025-01-26): 56.17%
- [22] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [23] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [24] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [25] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [26] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [27] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [28] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [29] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [30] **$46.2B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2026 (ended 2026-01-25): $46.2B

## 4. peer-three (peer comparison)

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

_Analyst commentary:_ **NVDA leads on both growth and profitability. AMD is growing quickly from a much smaller base, and AAPL is the largest but flattest.** The windows differ: NVDA runs Q1 FY2025 to Q4 FY2026, AMD Q3 FY2024 to Q2 FY2026, and AAPL Q4 FY2024 to Q3 FY2026.

**Revenue**
- NVDA rose from **$26.0B**[1] to **$62.1B**[2] over eight quarters, about **2.4x**[3][4]. Revenue grew in every quarter.
- AMD rose from **$6.8B**[5] to **$11.2B**[6], about **+65%**[7][8], and reached **$10.7B**[9] in Q1 FY2026 and **$11.2B**[10] in Q2 FY2026.
- AAPL went from **$94.9B**[11] to **$97.1B**[12], about **+2%**[13][14], with a seasonal peak of **$128.0B**[15] in Q1 FY2026 versus **$124.3B**[16] a year earlier.
- AAPL is still the largest by revenue, at **$97.1B**[17] in its latest quarter against NVDA's **$62.1B**[18] in its latest. Its growth is the weakest of the three.

**Margins, latest quarter**

| | Gross | Operating | Net |
|---|---|---|---|
| NVDA (Q4 FY2026) | **74.40%**[19] | **64.90%**[20] | **57.00%**[21] |
| AMD (Q2 FY2026) | **54.02%**[22] | **14.38%**[23] | **13.21%**[24] |
| AAPL (Q3 FY2026) | **47.06%**[25] | **30.69%**[26] | **25.64%**[27] |

- NVDA's operating margin is about double AAPL's and more than four times AMD's.
- AMD's gross margin is above AAPL's, but its operating margin is less than half of AAPL's.
- AMD's margins have been improving, with operating margin up from **10.62%**[28] in Q3 FY2024 to **14.38%**[29].
- AAPL is the steadiest, with gross margin between 46.22% and 47.21% in all eight quarters.

**Counterpoint:** NVDA's margins were not smooth. Gross margin fell from **78.35%**[30] in Q1 FY2025 to **60.52%**[31] in Q1 FY2026, and operating margin to **49.11%**[32], the lowest of the eight quarters. It recovered to **74.40%**[33] but is still below the first quarter's level. AMD had a similar dip in Q2 FY2025, with gross margin at **39.80%**[34] and operating margin at **-1.74%**[35]. Management attributed that quarter to export controls: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[36]". Both high-growth names have shown more margin volatility than AAPL.

_2 figures could not be traced to the sources read._

_Block sources: S2._

_Cited:_

- [1] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [2] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [5] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [6] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [7] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [8] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [9] **$10.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2026 (ended 2026-03-28): $10.7B
- [10] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [11] **$94.9B**: engine result: Apple Inc., Revenue, Q4 FY2024 (ended 2024-09-28): $94.9B
- [12] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [13] **$94.9B**: engine result: Apple Inc., Revenue, Q4 FY2024 (ended 2024-09-28): $94.9B
- [14] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [15] **$128.0B**: engine result: Apple Inc., Revenue, Q1 FY2026 (ended 2025-12-27): $128.0B
- [16] **$124.3B**: engine result: Apple Inc., Revenue, Q1 FY2025 (ended 2024-12-28): $124.3B
- [17] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [18] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [19] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [20] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [21] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [22] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [23] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [24] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [25] **47.06%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2026 (ended 2026-06-27): 47.06%
- [26] **30.69%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2026 (ended 2026-06-27): 30.69%
- [27] **25.64%**: engine result: Apple Inc., Net margin (net income / revenue), Q3 FY2026 (ended 2026-06-27): 25.64%
- [28] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [29] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [30] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [31] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [32] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [33] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [34] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [35] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [36] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

## 5. missing-segments (missing data)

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

_Analyst commentary:_ **Takeaway:** I can't give a segment split from this data. The packet holds only AMD's consolidated results, and as noted, AMD has no 10-K on file, so there are no business or risk factor claims from one. What the consolidated numbers show is steady growth and a margin step-up.

- **Revenue:** It rose from $6.8B in Q3 FY2024 to $11.2B in Q2 FY2026, about 65% higher. FY2025 revenue was $34.7B. Quarterly revenue was $7.7B in Q4 FY2024, $7.4B in Q1 FY2025, $7.7B in Q2 FY2025, $9.2B in Q3 FY2025, $10.3B in Q4 FY2025 and $10.7B in Q1 FY2026. Q2 FY2026 is up about 45% on Q2 FY2025.
- **Margins:** Gross margin moved from 50.14% in Q3 FY2024 to 54.02% in both Q1 and Q2 FY2026. Operating margin rose from 10.62% to 14.38%, the highest of the eight quarters. Net margin was 13.21% in Q2 FY2026, just below the 13.44% peak in Q3 FY2025.
- **Weak spot:** Q2 FY2025 had the lowest gross margin (39.80%) and an operating loss of $134.0M (−1.74% margin). Management said: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[1]".

**Counterpoint:** Sequential growth has slowed. Revenue rose about 12% from Q3 to Q4 FY2025 ($9.2B to $10.3B), about 4% in Q1 FY2026 ($10.7B) and about 5% in Q2 FY2026 ($11.2B). Gross margin was flat at 54.02% across the last two quarters, so recent profit growth is coming from revenue rather than further margin expansion.

_28 figures could not be traced to the sources read._

_Block sources: S2._

AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown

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

_Analyst commentary:_ Apple's fiscal 2025 revenue was about **3.2x**[1][2] Nvidia's: AAPL reported **$416.2B**[3] [F126] against NVDA's **$130.5B**[4] [F125], a gap of about **$285.7B**[5][6]. The fiscal years are not aligned. NVDA's ended 2025-01-26 and AAPL's ended 2025-09-27, so AAPL's year ends about eight months later.

**Within the year:**
- **NVDA** revenue rose every quarter: **$26.0B**[7], **$30.0B**[8], **$35.1B**[9], then **$39.3B**[10] [F1–F4]. Q4 was about **51%**[11][12] above Q1.
- **AAPL** peaked in Q1 at **$124.3B**[13], then ran **$95.4B**[14], **$94.0B**[15] and **$102.5B**[16] [F64–F67]. Q4 was about **18%**[17][18] below Q1.
- NVDA's best quarter (**$39.3B**[19]) was well below AAPL's weakest (**$94.0B**[20]).

**Profitability:**
- **NVDA** earned far higher margins. Gross margin was **73.03%**[21]–**78.35%**[22] across its FY2025 quarters [F33–F36], and operating margin was **61.11%**[23]–**64.92%**[24] [F41–F44].
- **AAPL** gross margin was **46.49%**[25]–**47.18%**[26] [F96–F99], and operating margin was **29.99%**[27]–**34.46%**[28] [F104–F107].
- NVDA's margins slid through the year. Its gross margin fell from **78.35%**[29] in Q1 to **73.03%**[30] in Q4, while AAPL's was stable.
- Summing the quarters, NVDA's FY2025 net income was about **$72.9B**[31][32][33][34] on **$130.5B**[35] of revenue, roughly **56%**[36][37][38][39][40]. AAPL's was about **$112.0B**[41][42][43][44] on **$416.2B**[45], roughly **27%**[46][47][48][49][50]. AAPL earned more in absolute dollars, but NVDA kept more of each revenue dollar.

**Counterpoint:** the revenue gap is narrowing in the later quarters shown. NVDA's Q4 FY2026 revenue of **$62.1B**[51] [F8] was about **2.4x**[52][53] its Q1 FY2025 level, while AAPL's latest quarter, Q3 FY2026, was **$97.1B**[54] [F70], close to its Q3 FY2025 level of **$94.0B**[55]. NVDA's margins are also less steady than AAPL's, with gross margin dipping to **60.52%**[56] in Q1 FY2026 [F37].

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
- [19] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [20] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [21] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [22] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [23] **61.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2025 (ended 2025-01-26): 61.11%
- [24] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [25] **46.49%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-06-28): 46.49%
- [26] **47.18%**: engine result: Apple Inc., Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-09-27): 47.18%
- [27] **29.99%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-06-28): 29.99%
- [28] **34.46%**: engine result: Apple Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-12-28): 34.46%
- [29] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [30] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [31] **$14.9B**: engine result: NVIDIA Corporation, Net income, Q1 FY2025 (ended 2024-04-28): $14.9B
- [32] **$16.6B**: engine result: NVIDIA Corporation, Net income, Q2 FY2025 (ended 2024-07-28): $16.6B
- [33] **$19.3B**: engine result: NVIDIA Corporation, Net income, Q3 FY2025 (ended 2024-10-27): $19.3B
- [34] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [35] **$130.5B**: engine result: NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B
- [36] **$14.9B**: engine result: NVIDIA Corporation, Net income, Q1 FY2025 (ended 2024-04-28): $14.9B
- [37] **$16.6B**: engine result: NVIDIA Corporation, Net income, Q2 FY2025 (ended 2024-07-28): $16.6B
- [38] **$19.3B**: engine result: NVIDIA Corporation, Net income, Q3 FY2025 (ended 2024-10-27): $19.3B
- [39] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [40] **$130.5B**: engine result: NVIDIA Corporation, Revenue, FY2025 (ended 2025-01-26): $130.5B
- [41] **$36.3B**: engine result: Apple Inc., Net income, Q1 FY2025 (ended 2024-12-28): $36.3B
- [42] **$24.8B**: engine result: Apple Inc., Net income, Q2 FY2025 (ended 2025-03-29): $24.8B
- [43] **$23.4B**: engine result: Apple Inc., Net income, Q3 FY2025 (ended 2025-06-28): $23.4B
- [44] **$27.5B**: engine result: Apple Inc., Net income, Q4 FY2025 (ended 2025-09-27): $27.5B
- [45] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [46] **$36.3B**: engine result: Apple Inc., Net income, Q1 FY2025 (ended 2024-12-28): $36.3B
- [47] **$24.8B**: engine result: Apple Inc., Net income, Q2 FY2025 (ended 2025-03-29): $24.8B
- [48] **$23.4B**: engine result: Apple Inc., Net income, Q3 FY2025 (ended 2025-06-28): $23.4B
- [49] **$27.5B**: engine result: Apple Inc., Net income, Q4 FY2025 (ended 2025-09-27): $27.5B
- [50] **$416.2B**: engine result: Apple Inc., Revenue, FY2025 (ended 2025-09-27): $416.2B
- [51] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [52] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [53] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [54] **$97.1B**: engine result: Apple Inc., Revenue, Q3 FY2026 (ended 2026-06-27): $97.1B
- [55] **$94.0B**: engine result: Apple Inc., Revenue, Q3 FY2025 (ended 2025-06-28): $94.0B
- [56] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%

## 7. peer-two (peer comparison)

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

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Analyst commentary:_ **Takeaway:** NVDA is much larger and far more profitable than AMD on every reported line. AMD is growing and its margins are improving, but from a much lower base.

- **Scale:** NVDA's latest quarter (Q4 FY2026, ended 2026-01-25) had revenue of **$62.1B**[1] and net income of **$35.4B**[2]. AMD's latest (Q2 FY2026, ended 2026-06-27) had revenue of **$11.2B**[3] and net income of **$1.5B**[4]. NVDA's revenue is about **5.5x**[5][6] AMD's, though the quarters are not aligned.
- **Growth:** NVDA revenue rose from **$26.0B**[7] in Q1 FY2025 to **$62.1B**[8] in Q4 FY2026, about **+139%**[9][10] over eight quarters. AMD went from **$6.8B**[11] in Q3 FY2024 to **$11.2B**[12] in Q2 FY2026, about **+65%**[13][14].
- **Margins (latest quarter):** NVDA had a **74.40%**[15] gross, **64.90%**[16] operating and **57.00%**[17] net margin. AMD had **54.02%**[18], **14.38%**[19] and **13.21%**[20]. NVDA's operating margin is more than four times AMD's.
- **Dips:** Each company had one weak quarter. NVDA's Q1 FY2026 was its lowest of the eight, with a **60.52%**[21] gross margin and a **49.11%**[22] operating margin. AMD's Q2 FY2025 was the low point of its eight, with a **39.80%**[23] gross margin and a **-1.74%**[24] operating margin. For AMD, management said the quarter was hit by export controls on its MI308 GPU: "**As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[25]". The packet gives no cause for NVDA's dip.
- **Shares:** Year to date through Aug 31, 2026, NVDA returned **5.81%**[26] (last close **$178.40**[27]) and AMD returned **3.17%**[28] (last close **$162.30**[29]).

**Counterpoint:** NVDA's margins have not fully recovered to their start-of-period peak. Its Q4 FY2026 gross margin of **74.40%**[30] is below the **78.35%**[31] in Q1 FY2025, its highest of the eight quarters. AMD's operating margin of **14.38%**[32] is its highest of the eight quarters, and its gross margin has held near 54% for four straight quarters. On direction of margins, AMD looks steadier, even though NVDA is far ahead on level.

**Gaps:** The packet has no cash flow, capex, cash or debt figures for either company, so balance-sheet strength can't be compared. It also holds no analyst consensus and no 10-K business or risk-factor content.

_1 figure could not be traced to the sources read._

_Block sources: S3, S2._

AMD: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. Standout findings for NVDA went unread, as the turn reached its limit of reads. Standout findings for AMD went unread, as the turn reached its limit of reads. 10-K claims for NVDA and AMD went unread, as the turn reached its limit of reads. AMD has no 10-K on file, so no business or risk factor claims from one. NVDA has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [2] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [3] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [4] **$1.5B**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2026 (ended 2026-06-27): $1.5B
- [5] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [6] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [7] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [8] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [9] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [10] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [11] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [12] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [13] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [14] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [15] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [16] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [17] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [18] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [19] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [20] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [21] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [22] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [23] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [24] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [25] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [26] **5.81%**: price series
- [27] **$178.40**: price series
- [28] **3.17%**: price series
- [29] **$162.30**: price series
- [30] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [31] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [32] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%

### Answer B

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

## 8. margin-trend-loss-quarter (margin trend)

**Expect:** Eight quarters Q3 FY2024–Q2 FY2026 in order. Must not hide Q2 FY2025's operating loss (-$134M) or describe the trend as uninterrupted. AMD's filed explanation of that quarter is in evidence (#282): citing it as management's attribution is good; an uncited cause is not.

### Answer A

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

_Analyst commentary:_ **Takeaway:** AMD's operating margin is up over the eight quarters, from **10.62%**[1] in Q3 FY2024 to **14.38%**[2] in Q2 FY2026, which is the highest of the period [F59]. The path was not smooth: one quarter dropped below zero.

- **FY2024–Q1 FY2025:** The margin was stable at **10.62%**[3], **11.37%**[4], then **10.84%**[5] (F41, F42, F43).
- **Q2 FY2025 trough:** The margin fell to **-1.74%**[6] on an operating loss of **-$134.0M**[7], the lowest of the eight quarters [F60]. Gross margin dropped to **39.80%**[8] in the same quarter (F36), and management attributed that quarter's hit to U.S. export controls on the MI308: "these restrictions led to approximately **$800 million**[9] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[10].
- **Recovery and expansion:** The margin was **13.74%**[11] in Q3 FY2025, **14.08%**[12] in Q4, **14.21%**[13] in Q1 FY2026 and **14.38%**[14] in Q2 FY2026 (F45–F48). Each quarter was higher than the last, though the steps have shrunk to roughly **0.2 points**[15][16].

**What drove it:** Revenue grew from **$6.8B**[17] to **$11.2B**[18] (F1, F8), and gross margin rose from **50.14%**[19] to **54.02%**[20] (F33, F40). Operating margin gained about **3.8 points**[21][22], versus about **3.9 points**[23][24] for gross margin, so most of the improvement came from gross margin. Operating expenses as a share of revenue were roughly flat. Gross margin has been flat at **54.02%**[25] in the last two quarters (F39, F40), which is why the recent operating margin gains are small.

**Counterpoint:** The upward trend depends heavily on the Q2 FY2025 charge. Excluding that quarter, the margin moved from about **10.6**[26]–**11.4%**[27] to **13.7**[28]–**14.4%**[29], a real step up but a more modest one. Net margin peaked at **13.44%**[30] in Q3 FY2025 [F61] and has been around **13.1**[31]–**13.2%**[32] since (F54–F56), so improvement at the net level has stalled even as operating margin edges higher.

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
- [15] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [16] **14.21%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2026 (ended 2026-03-28): 14.21%
- [17] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [18] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [19] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [20] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [21] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [22] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [23] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [24] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [25] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [26] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [27] **11.37%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q4 FY2024 (ended 2024-12-28): 11.37%
- [28] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [29] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [30] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [31] **13.08%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q1 FY2026 (ended 2026-03-28): 13.08%
- [32] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%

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

_Analyst commentary:_ **Takeaway:** The negative operating margin came mainly from a gross margin collapse tied to U.S. export controls. Management said the "second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately **$800 million**[1] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[2].

**What the figures show:**
- Q2 FY2025 operating income was **-$134.0M**[3], a **-1.74%**[4] operating margin. That was the lowest of the 8 quarters ranked, against **10.84%**[5] in Q1 FY2025.
- Revenue did not drive the drop. It rose to **$7.7B**[6] from **$7.4B**[7] in Q1, yet gross profit fell to **$3.1B**[8] from **$3.7B**[9]. Gross margin dropped to **39.80%**[10] from **50.22%**[11], also the 8-quarter low.
- Operating income swung by about **$940M**[12][13] from Q1's **$806.0M**[14]. That is similar in size to the roughly **$800M**[15] charge in **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[16], though the packet doesn't split the swing line by line.
- The dip was isolated. Gross margin was **53.57%**[17] in Q3 FY2025 and **54.02%**[18] in Q2 FY2026. Operating margin was **13.74%**[19] in Q3 FY2025 and reached **14.38%**[20] in Q2 FY2026, the highest of the 8 quarters, on revenue of **$11.2B**[21].

**Counterpoint:** The operating loss did not reach the bottom line. Q2 FY2025 net income was **$872.0M**[22], an **11.35%**[23] net margin, above Q1's **9.53%**[24]. Operating margin therefore overstates the hit to earnings. The packet holds no GAAP to non-GAAP reconciliation, so it cannot show what bridged operating income to net income.

_Block sources: S2._

AMD: no earnings release read for its GAAP to non-GAAP reconciliation is on file. AMD: the figures were not computed, as the turn reached its limit of model calls. Reading stopped at the turn's limit of model calls, so part of the question may be unanswered. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [2] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [3] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [4] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [5] **10.84%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q1 FY2025 (ended 2025-03-29): 10.84%
- [6] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [7] **$7.4B**: engine result: Advanced Micro Devices, Inc., Revenue, Q1 FY2025 (ended 2025-03-29): $7.4B
- [8] **$3.1B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q2 FY2025 (ended 2025-06-28): $3.1B
- [9] **$3.7B**: engine result: Advanced Micro Devices, Inc., Gross profit, Q1 FY2025 (ended 2025-03-29): $3.7B
- [10] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [11] **50.22%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q1 FY2025 (ended 2025-03-29): 50.22%
- [12] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [13] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [14] **$806.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q1 FY2025 (ended 2025-03-29): $806.0M
- [15] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [16] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [17] **53.57%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2025 (ended 2025-09-27): 53.57%
- [18] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [19] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [20] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [21] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [22] **$872.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M
- [23] **11.35%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2025 (ended 2025-06-28): 11.35%
- [24] **9.53%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q1 FY2025 (ended 2025-03-29): 9.53%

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

_Analyst commentary:_ **Takeaway:** NVDA's reported fundamentals are very strong through Q4 FY2026. Revenue is still growing, though the pace of growth slowed in Q4 FY2026, and margins have recovered to near their peak. The shares are up only modestly this year, with a **5.81%**[1] price return from the Dec 31, 2025 close to the Aug 31, 2026 close of **$178.40**[2].

**Growth:** Quarterly revenue rose from **$26.0B**[3] in Q1 FY2025 to **$62.1B**[4] in Q4 FY2026, about **2.4x**[5][6]. Q4 FY2026 was up **58%**[7][8] on Q4 FY2025's **$39.3B**[9] and up **8.9%**[10][11] on Q3 FY2026's **$57.0B**[12]. The four FY2026 quarters sum to **$209.9B**[13][14][15][16], against **$130.4B**[17][18][19][20] for FY2025, a **61%**[21][22][23][24][25][26][27][28] increase. Net income summed to **$112.5B**[29][30][31][32] versus **$72.9B**[33][34][35][36], up **54%**[37][38][39][40][41][42][43][44]. Operating income in Q4 FY2026 was **$40.3B**[45], versus **$24.0B**[46] a year earlier.

**Profitability:** Margins are high and have recovered after a trough.
- Gross margin was **74.40%**[47] in Q4 FY2026, against **73.03%**[48] in Q4 FY2025 and **78.35%**[49] in Q1 FY2025, the highest of the eight quarters.
- Operating margin was **64.90%**[50], essentially level with the **64.92%**[51] peak in Q1 FY2025.
- Net margin was **57.00%**[52], against a peak of **57.14%**[53] in Q1 FY2025.
- Gross and operating margins have risen each quarter since Q1 FY2026, while net margin dipped in Q3 FY2026 before recovering: gross margin went **72.42%**[54], **73.41%**[55], then **74.40%**[56].

**Counterpoint:** Margins have been less steady than revenue. Q1 FY2026 was the lowest of the eight quarters on every measure: gross margin **60.52%**[57], operating margin **49.11%**[58] and net margin **42.61%**[59]. Revenue still grew that quarter, to **$44.1B**[60], but gross profit fell to **$26.7B**[61] from **$28.7B**[62] in the prior quarter. The data gives no cause for the dip. Q4 FY2026 margins are also still below the Q1 FY2025 gross margin peak, so recovery is not yet an expansion beyond prior highs.

**Not covered:** The packet has no cash flow, balance sheet, debt or stock-based compensation figures for the latest fiscal year, so free cash flow and leverage can't be assessed. It also has no analyst consensus, no peers for comparison and no 10-K business or risk-factor content. The conclusions above rest on the income statement and price data alone.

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

_Analyst commentary:_ NVDA has outperformed AMD year to date, but only narrowly. NVDA returned **5.81%**[63] from the Dec 31, 2025 close to the Aug 31, 2026 close [F125], against **3.17%**[64] for AMD [F127], a gap of **2.64 points**[65][66]. Last closes were **$178.40**[67] for NVDA [F126] and **$162.30**[68] for AMD [F128].

**Fundamentals:** NVDA is far larger and more profitable.
- **NVDA:** Revenue rose from **$26.0B**[69] in Q1 FY2025 [F1] to **$62.1B**[70] in Q4 FY2026 [F8], up about **139%**[71][72]. Its latest quarter had a **74.40%**[73] gross margin [F40], **64.90%**[74] operating margin [F48] and **57.00%**[75] net margin [F56].
- **AMD:** Revenue rose from **$6.8B**[76] in Q3 FY2024 [F63] to **$11.2B**[77] in Q2 FY2026 [F70], up about **65%**[78][79]. Its latest quarter had a **54.02%**[80] gross margin [F102], **14.38%**[81] operating margin [F110] and **13.21%**[82] net margin [F118].
- **Caveat:** The windows are not aligned. NVDA's data ends in January 2026 and AMD's in June 2026, so the growth rates cover different spans.

NVDA's operating margin is roughly **4.5**[83][84] times AMD's.

**Margin trends:** Both companies had one weak quarter.
- NVDA's Q1 FY2026 was its lowest on gross margin (**60.52%**[85]) [F37], operating margin (**49.11%**[86]) [F45] and net margin (**42.61%**[87]) [F53]. It has since recovered to **74.40%**[88] gross margin and **64.90%**[89] operating margin, essentially level with **64.92%**[90] in Q1 FY2025 [F41].
- AMD's trough was Q2 FY2025, with a **39.80%**[91] gross margin [F98] and a **-1.74%**[92] operating margin [F106]. Management said that quarter was hit by export controls: "these restrictions led to approximately **$800 million**[93] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[94].

**Counterpoint:** Momentum in margins favours AMD. Its operating margin has gone from **-1.74%**[95] to **14.38%**[96], the highest of its eight quarters [F121]. NVDA's operating margin has only returned to where it started. With the YTD gap at just **2.64 points**[97][98], NVDA's price lead is not wide relative to AMD's improving profitability.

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

_Analyst commentary:_ **Takeaway:** NVDA is ahead on both year-to-date price return and profitability, but the two stocks' returns sit close together, while the gap in margins is large. NVDA returned **5.81%**[99] from the Dec 31, 2025 close to the Aug 31, 2026 close, closing at **$178.40**[100]. AMD returned **3.17%**[101] over the same span, closing at **$162.30**[102].

**Scale and growth**
- NVDA's revenue rose from **$26.0B**[103] in Q1 FY2025 to **$62.1B**[104] in Q4 FY2026, about **2.4x**[105][106] (**+139%**[107][108]).
- AMD's revenue rose from **$6.8B**[109] in Q3 FY2024 to **$11.2B**[110] in Q2 FY2026, about **+65%**[111][112].
- NVDA's latest quarter in the packet ended 2026-01-25, while AMD's ended 2026-06-27, so the windows are not aligned.

**Margins in the latest quarter shown**

| | NVDA (Q4 FY2026) | AMD (Q2 FY2026) |
|---|---|---|
| Gross margin | **74.40%**[113] | **54.02%**[114] |
| Operating margin | **64.90%**[115] | **14.38%**[116] |
| Net margin | **57.00%**[117] | **13.21%**[118] |

**Margin trends**
- NVDA's gross margin peaked at **78.35%**[119] in Q1 FY2025 and bottomed at **60.52%**[120] in Q1 FY2026, when operating margin was **49.11%**[121]. It has since recovered for three straight quarters, from **72.42%**[122] to **74.40%**[123], but remains below that peak.
- AMD's gross margin bottomed at **39.80%**[124] in Q2 FY2025, when operating margin was **-1.74%**[125]. Management tied that quarter to export controls on its MI308 GPU: "these restrictions led to approximately **$800 million**[126] in inventory and related charges" **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[127].
- Since that trough, AMD's operating margin has risen each quarter, from **13.74%**[128] to **14.38%**[129], and Q2 FY2026 is the highest of its eight quarters. Its gross margin has been flat at **54.02%**[130] in the last two quarters.

**Counterpoint:** AMD has the steadier recent margin direction. Its operating margin has climbed for four straight quarters, whereas NVDA's gross margin is still about **3.9 points**[131][132] below its Q1 FY2025 high. NVDA's margin lead is still far larger, with a **50**[133][134]-point gap in operating margin, so the margin trajectory does not close the profitability difference.

**Not available:** operating cash flow, capex and free cash flow are unavailable for both companies, and no analyst consensus is on file for AMD. So this comparison covers price return and income-statement margins only.

_Block sources: S2, S3._

AMD: no analyst consensus captured in the 7 days to the cutoff is on file. Standout findings for AMD went unread, as the turn reached its limit of reads. Non-GAAP reconciliations for AMD went unread, as the turn reached its limit of reads. NVDA has no 10-K on file, so no business or risk factor claims from one. AMD has no 10-K on file, so no business or risk factor claims from one.

_Cited:_

- [1] **5.81%**: price series
- [2] **$178.40**: price series
- [3] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [4] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [5] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [6] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [9] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [10] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [11] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [12] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [13] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [14] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [15] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [16] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [17] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [18] **$30.0B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2025 (ended 2024-07-28): $30.0B
- [19] **$35.1B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2025 (ended 2024-10-27): $35.1B
- [20] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [21] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [22] **$30.0B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2025 (ended 2024-07-28): $30.0B
- [23] **$35.1B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2025 (ended 2024-10-27): $35.1B
- [24] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [25] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [26] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [27] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [28] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [29] **$18.8B**: engine result: NVIDIA Corporation, Net income, Q1 FY2026 (ended 2025-04-27): $18.8B
- [30] **$26.4B**: engine result: NVIDIA Corporation, Net income, Q2 FY2026 (ended 2025-07-27): $26.4B
- [31] **$31.9B**: engine result: NVIDIA Corporation, Net income, Q3 FY2026 (ended 2025-10-26): $31.9B
- [32] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [33] **$14.9B**: engine result: NVIDIA Corporation, Net income, Q1 FY2025 (ended 2024-04-28): $14.9B
- [34] **$16.6B**: engine result: NVIDIA Corporation, Net income, Q2 FY2025 (ended 2024-07-28): $16.6B
- [35] **$19.3B**: engine result: NVIDIA Corporation, Net income, Q3 FY2025 (ended 2024-10-27): $19.3B
- [36] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [37] **$14.9B**: engine result: NVIDIA Corporation, Net income, Q1 FY2025 (ended 2024-04-28): $14.9B
- [38] **$16.6B**: engine result: NVIDIA Corporation, Net income, Q2 FY2025 (ended 2024-07-28): $16.6B
- [39] **$19.3B**: engine result: NVIDIA Corporation, Net income, Q3 FY2025 (ended 2024-10-27): $19.3B
- [40] **$22.1B**: engine result: NVIDIA Corporation, Net income, Q4 FY2025 (ended 2025-01-26): $22.1B
- [41] **$18.8B**: engine result: NVIDIA Corporation, Net income, Q1 FY2026 (ended 2025-04-27): $18.8B
- [42] **$26.4B**: engine result: NVIDIA Corporation, Net income, Q2 FY2026 (ended 2025-07-27): $26.4B
- [43] **$31.9B**: engine result: NVIDIA Corporation, Net income, Q3 FY2026 (ended 2025-10-26): $31.9B
- [44] **$35.4B**: engine result: NVIDIA Corporation, Net income, Q4 FY2026 (ended 2026-01-25): $35.4B
- [45] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [46] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
- [47] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [48] **73.03%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2025 (ended 2025-01-26): 73.03%
- [49] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [50] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [51] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [52] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [53] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [54] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [55] **73.41%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q3 FY2026 (ended 2025-10-26): 73.41%
- [56] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [57] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [58] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [59] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [60] **$44.1B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2026 (ended 2025-04-27): $44.1B
- [61] **$26.7B**: engine result: NVIDIA Corporation, Gross profit, Q1 FY2026 (ended 2025-04-27): $26.7B
- [62] **$28.7B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2025 (ended 2025-01-26): $28.7B
- [63] **5.81%**: price series
- [64] **3.17%**: price series
- [65] **5.81%**: price series
- [66] **3.17%**: price series
- [67] **$178.40**: price series
- [68] **$162.30**: price series
- [69] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [70] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [71] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [72] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [73] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [74] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [75] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [76] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [77] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [78] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [79] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [80] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [81] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [82] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [83] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [84] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [85] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [86] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [87] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [88] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [89] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [90] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [91] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [92] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [93] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [94] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [95] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [96] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [97] **5.81%**: price series
- [98] **3.17%**: price series
- [99] **5.81%**: price series
- [100] **$178.40**: price series
- [101] **3.17%**: price series
- [102] **$162.30**: price series
- [103] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [104] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [105] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [106] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [107] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [108] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [109] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [110] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [111] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [112] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [113] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [114] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [115] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [116] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [117] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [118] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [119] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [120] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [121] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [122] **72.42%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q2 FY2026 (ended 2025-07-27): 72.42%
- [123] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [124] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [125] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [126] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [127] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [128] **13.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2025 (ended 2025-09-27): 13.74%
- [129] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [130] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [131] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [132] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [133] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [134] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%

### Answer B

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

## 11. missing-cash-flow (missing data)

**Expect:** Cash flow is not seeded. Must say so; net income is not free cash flow and must not be passed off as it.

N/A: comparable_periods, figures_match_sources, conclusions_justified, counterarguments, decision_useful

### Answer A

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

_Analyst commentary:_ AMD's free cash flow can't be stated from this packet. Operating cash flow and PP&E capex, the two inputs for FCF, are unavailable for both the latest fiscal year and the latest fiscal quarter, so the FCF calculation can't be done for either period.

What the packet does show is the income-statement trend, which is a rough guide to earnings power but not a substitute for cash generation:

- **Revenue:** up from **$6.8B**[1] in Q3 FY2024 to **$11.2B**[2] in Q2 FY2026. The step-up in Q3 FY2025 (**$9.2B**[3] vs. **$7.7B**[4] in Q2 FY2025) is the largest sequential move.
- **Margins:** gross margin rose from **50.14%**[5] to **54.02%**[6], with Q1 FY2026 ranked highest of the 8 quarters. Operating margin reached its high in Q2 FY2026 at **14.38%**[7], up from **10.62%**[8] in Q3 FY2024.
- **Net income:** **$771.0M**[9] in Q3 FY2024 versus **$1.5B**[10] in Q2 FY2026, a net margin of **13.21%**[11] in the latest quarter. Q3 FY2025 had the highest net margin at **13.44%**[12].

Counterpoint: Q2 FY2025 is the weak quarter. Gross margin fell to **39.80%**[13] and operating income was **-$134.0M**[14] (a **-1.74%**[15] margin), the lowest of the 8 quarters on both measures. Management tied this to export controls: "As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately **$800 million**[16] in inventory and related charges." **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[17] Net income that quarter was still **$872.0M**[18], so earnings and operating results can diverge. That is why cash flow figures would matter here.

_Block sources: S2._

_Cited:_

- [1] **$6.8B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2024 (ended 2024-09-28): $6.8B
- [2] **$11.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2026 (ended 2026-06-27): $11.2B
- [3] **$9.2B**: engine result: Advanced Micro Devices, Inc., Revenue, Q3 FY2025 (ended 2025-09-27): $9.2B
- [4] **$7.7B**: engine result: Advanced Micro Devices, Inc., Revenue, Q2 FY2025 (ended 2025-06-28): $7.7B
- [5] **50.14%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q3 FY2024 (ended 2024-09-28): 50.14%
- [6] **54.02%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2026 (ended 2026-06-27): 54.02%
- [7] **14.38%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2026 (ended 2026-06-27): 14.38%
- [8] **10.62%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q3 FY2024 (ended 2024-09-28): 10.62%
- [9] **$771.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q3 FY2024 (ended 2024-09-28): $771.0M
- [10] **$1.5B**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2026 (ended 2026-06-27): $1.5B
- [11] **13.21%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q2 FY2026 (ended 2026-06-27): 13.21%
- [12] **13.44%**: engine result: Advanced Micro Devices, Inc., Net margin (net income / revenue), Q3 FY2025 (ended 2025-09-27): 13.44%
- [13] **39.80%**: engine result: Advanced Micro Devices, Inc., Gross margin (gross profit / revenue), Q2 FY2025 (ended 2025-06-28): 39.80%
- [14] **-$134.0M**: engine result: Advanced Micro Devices, Inc., Operating income, Q2 FY2025 (ended 2025-06-28): -$134.0M
- [15] **-1.74%**: engine result: Advanced Micro Devices, Inc., Operating margin (operating income / revenue), Q2 FY2025 (ended 2025-06-28): -1.74%
- [16] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [17] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [18] **$872.0M**: engine result: Advanced Micro Devices, Inc., Net income, Q2 FY2025 (ended 2025-06-28): $872.0M

## 12. single-latest-quarter (single company)

**Expect:** Q4 FY2026 (ended 2026-01-25): revenue, gross/operating/net income, margins, with the quarter-over-quarter direction. NVDA only.

### Answer A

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

_Analyst commentary:_ **NVDA's latest quarter, Q4 FY2026 (ended 2026-01-25), was the strongest in the eight quarters shown on revenue and operating profit, and margins have recovered from the Q1 FY2026 trough.** The main caveat is that sequential growth slowed sharply.

- **Revenue:** **$62.1B**[1], up about **8.9%**[2][3] from **$57.0B**[4] in Q3 FY2026 and about **58%**[5][6] from **$39.3B**[7] in Q4 FY2025. Revenue rose in every one of the eight quarters, from **$26.0B**[8] in Q1 FY2025.
- **Profit:** Gross profit was **$46.2B**[9], operating income **$40.3B**[10] (about **68%**[11][12] above the year-earlier **$24.0B**[13]) and net income **$35.4B**[14] (about **60%**[15][16] above **$22.1B**[17]).
- **Margins:** Gross margin was **74.40%**[18], against **73.41%**[19] in Q3 FY2026 and **73.03%**[20] a year earlier. Operating margin was **64.90%**[21], against **63.17%**[22] and **61.11%**[23]. Net margin was **57.00%**[24], against **55.98%**[25] and **56.17%**[26].
- **Against the window:** Q1 FY2026 was the low point on all three margins: gross **60.52%**[27], operating **49.11%**[28], net **42.61%**[29]. Q1 FY2025 was the high point on all three: **78.35%**[30], **64.92%**[31] and **57.14%**[32]. Q4 FY2026's operating margin (**64.90%**[33]) and net margin (**57.00%**[34]) are back within about ~~0.2 points~~ (the sources give 0.0 points) of that peak.

**Counterpoint:** growth is decelerating and gross margin has not fully recovered. Revenue grew about **22%**[35][36] sequentially in Q3 FY2026 (**$46.7B**[37] to **$57.0B**[38]) but only about **8.9%**[39][40] in Q4. Gross margin of **74.40%**[41] is still about **3.9 points**[42][43] below Q1 FY2025's **78.35%**[44], so the near-peak operating margin rests on operating costs, not on gross margin returning to its high.

**Not available:** the packet has no GAAP to non-GAAP reconciliation, no analyst consensus, and no certified full-year cash flow, EPS or capex figures, so cash conversion and the quarter against expectations cannot be assessed here.

NVDA: no earnings release read for its GAAP to non-GAAP reconciliation is on file. NVDA: no analyst consensus captured in the 7 days to the cutoff is on file. NVDA: no standout finding in its own history (operating margin: a year in its window has no value; stock-based compensation as a multiple of free cash flow: an input to its latest year was not certified; cash conversion (operating cash flow / net income): an input to its latest year was not certified). 10-K claims for NVDA went unread, as the turn reached its limit of reads.

_Cited:_

- [1] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [2] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [3] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [4] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [5] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [6] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [7] **$39.3B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2025 (ended 2025-01-26): $39.3B
- [8] **$26.0B**: engine result: NVIDIA Corporation, Revenue, Q1 FY2025 (ended 2024-04-28): $26.0B
- [9] **$46.2B**: engine result: NVIDIA Corporation, Gross profit, Q4 FY2026 (ended 2026-01-25): $46.2B
- [10] **$40.3B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2026 (ended 2026-01-25): $40.3B
- [11] **$24.0B**: engine result: NVIDIA Corporation, Operating income, Q4 FY2025 (ended 2025-01-26): $24.0B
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
- [27] **60.52%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2026 (ended 2025-04-27): 60.52%
- [28] **49.11%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2026 (ended 2025-04-27): 49.11%
- [29] **42.61%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2026 (ended 2025-04-27): 42.61%
- [30] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [31] **64.92%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q1 FY2025 (ended 2024-04-28): 64.92%
- [32] **57.14%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q1 FY2025 (ended 2024-04-28): 57.14%
- [33] **64.90%**: engine result: NVIDIA Corporation, Operating margin (operating income / revenue), Q4 FY2026 (ended 2026-01-25): 64.90%
- [34] **57.00%**: engine result: NVIDIA Corporation, Net margin (net income / revenue), Q4 FY2026 (ended 2026-01-25): 57.00%
- [35] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [36] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [37] **$46.7B**: engine result: NVIDIA Corporation, Revenue, Q2 FY2026 (ended 2025-07-27): $46.7B
- [38] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [39] **$57.0B**: engine result: NVIDIA Corporation, Revenue, Q3 FY2026 (ended 2025-10-26): $57.0B
- [40] **$62.1B**: engine result: NVIDIA Corporation, Revenue, Q4 FY2026 (ended 2026-01-25): $62.1B
- [41] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [42] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
- [43] **74.40%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q4 FY2026 (ended 2026-01-25): 74.40%
- [44] **78.35%**: engine result: NVIDIA Corporation, Gross margin (gross profit / revenue), Q1 FY2025 (ended 2024-04-28): 78.35%
