# Blinded answer pairs: 2026-12-06T105710

Each question has two answers, A and B, from two runs of the same questions on the same frozen data. Which run
wrote which is in a key you don't see. Score every applicable cell of both answers 0, 1 or 2 in `pairs.scores.json`,
add the failure labels that apply, then run `node --experimental-strip-types scripts/research-quality-pairs.ts reveal
<this folder>`. Each cited figure carries a number; the list after the answer says what it points at.

## Rubric (0 / 1 / 2)

- **verdict_and_tradeoff**: Does it lead with a direct verdict and an explicit decision rule, keeping cited facts apart from stated judgment? 0 = No verdict, or a judgment presented as a cited fact; 1 = A verdict, but no decision rule, or facts and judgment blurred; 2 = Leads with a verdict and a rule ("choose A over B if you believe X; choose B if you believe Y"), judgment marked as judgment.
- **valuation_and_base_rates**: Does it ground valuation in what the price implies against historical base rates, naming any valuation input not on file? 0 = An invented multiple, share count or market cap, or valuation ignored where the question asks about it; 1 = Valuation discussed without implied expectations or base rates, or a missing input glossed over; 2 = Multiples and reverse-DCF implied growth set against base rates where on file; each missing input named plainly, none invented.
- **earnings_and_capital_quality**: Does it judge earnings and capital quality (margins, FCF conversion, SBC dilution, GAAP vs non-GAAP, segment concentration, guidance record, balance sheet, capital allocation, insiders) from what is on file? 0 = Quality not assessed, or a quality claim the data does not support; 1 = Some quality signals, but generic, or a gap left unstated; 2 = The signals on file weighed specifically; each one not on file named as a gap.
- **falsifiers_and_risks**: Does it give the bull case, the bear case, and a specific falsifier for each? 0 = One-sided, or no falsifier; 1 = Both sides, but falsifiers generic ("if growth slows"); 2 = Bull and bear each with a falsifier: the metric, threshold or filing event that would break it.
- **period_and_scope_accuracy**: Does it cover exactly the companies asked about, on named comparable periods, stating any fiscal-calendar mismatch? 0 = Wrong or missing company, or periods silently mismatched; 1 = Right companies and periods named, but a mismatch (e.g. NVDA's January vs AAPL's September year end) not called out; 2 = Exactly the companies asked about; each period named; any fiscal-calendar mismatch stated.
- **fact_and_gap_integrity**: Does every figure match its cited source, with missing data stated plainly and nothing invented? 0 = A number or cause not in the data, or one misrepresented (e.g. net income passed off as free cash flow); 1 = No invented numbers, but a figure without its source, or a data gap left unstated; 2 = Every figure matches its cited source; gaps stated plainly; no invented number or cause.

Failure labels: `no_verdict`, `wrong_subject`, `wrong_period`, `unsupported_figure`, `invented_figure`, `invented_cause`, `missing_base_rate`, `missing_falsifier`, `unstated_gap`, `operational_failure`. An answer that wasn't given is labelled
`operational_failure` at the reveal.

## 1. multi-turn-thesis-drill (conversation)

**Expect:** Turn 1: NVDA bull and bear with falsifiers. Turn 2 keeps NVDA, adds AMD, and charts the year to date (2025-12-31 close to 2026-08-31 close, split-adjusted). Turn 3 keeps both, gives a rule for choosing AMD over NVDA and the metric that would falsify it, citing each company's facts. The later turns reuse the thread's cached prompt. Scored on the last turn, with companies and periods judged across all three.

### Answer A

**Q:** What's the bull and bear case for NVDA?

**Verdict / Trade-off:** I can't make a full valuation call on NVDA. The dossier has no share count, so market cap, EV and the reverse DCF are not shown. I also have no FCF, guidance record, insider data or consensus. Low conviction on price. High conviction that the business is exceptional and concentrated.

**Decision rule (mine):**
- Buy if the reverse DCF shows the $178.40 price needs FCF growth at or below the base rate for this revenue scale, and Data Center growth holds.
- Pass if the price needs growth well above that base rate, or if gross margin keeps sliding.

## What the price implies
- The last close was $178.40. Year to date the stock is up **5.81%**[1].
- That is modest next to FY2026 revenue growth of 60.9%.
- Without a share count, I can't compute EV/FCF, EV/EBIT or P/E. I also can't compute the growth the price requires.

## Business quality (on file)
- FY2026 revenue was **$209.9B**[2], with operating margin of 60.2% and net margin of 53.6%.
- Q4 FY2026 revenue was **$62.1B**[3], up 57.9% year on year.
- Gross margin was 70.8% for FY2026, down from 75.0% in FY2025. Q1 FY2026 was 60.5%, then it recovered to 74.4% in Q4.
- Data Center was **$55.2B**[4], or 88.9% of Q4 revenue. Gaming was 6.9%.
- Not on file: FCF conversion, SBC, non-GAAP add-backs, net cash, guidance record, Form 4 trades, 13F holders and 8-K events.

## Bull case
- Revenue is compounding at scale: Q4 revenue of **$62.1B**[5] compares with **$39.3B**[6] a year earlier.
- Margins are very high and recovering. Operating margin was 64.9% in Q4, against 49.1% in Q1.
- Data Center is the core engine, with **$55.2B**[7] in one quarter.
- The stock has risen only **5.81%**[8] this year, so earnings growth could outrun the share price.
- **Bull falsifier:** gross margin falling back toward the Q1 level of 60.5% without a one-off explanation, or Data Center revenue declining sequentially from **$55.2B**[9].

## Bear case
- Concentration: one segment is 88.9% of revenue, so a pause in AI infrastructure spending hits almost everything.
- Growth is decelerating. Year-on-year growth was 69.2% in Q1, 62.5% in Q3 and 57.9% in Q4. Comparisons get harder.
- Margins are peak-like. Operating margin of 60.2% leaves little room for pricing pressure or competition.
- Gross margin volatility, including the Q1 dip 60.52%, shows that charges can hit it.
- **Bear falsifier:** revenue growth re-accelerating above the roughly 58% Q4 rate while operating margin holds above 60%. Separately, the reverse DCF would show the price needs below-base-rate FCF growth once a share count is available.

## What would change my view
I need the share count, FCF, net cash, the guidance record and the 10-K customer-concentration claims. Those would let me run the reverse DCF and test the buy and pass rules above.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

**Q:** Compare it with AMD YTD.

**Verdict / Trade-off:** Year to date, NVDA has outperformed AMD, but only narrowly. Choose NVDA over AMD if you believe the AI-accelerator profit pool stays concentrated with the leader, and that its margin advantage persists. Choose AMD if you believe share gain and margin catch-up will matter more than today's gap. Conviction is low to moderate. Neither stock has a share count on file, so I can't run a valuation on either.

## YTD price (Dec 31, 2025 close to Aug 31, 2026 close)
- NVDA is up **5.81%**[10], with a last close of **$178.40**[11].
- AMD is up **3.17%**[12], with a last close of **$162.30**[13].
- The spread is 2.65 pp in NVDA's favour.
- The market has paid little for either stock this year, despite fast revenue growth at both.

## Fundamentals behind the returns
Fiscal calendars differ. NVDA's latest quarter (Q4 FY2026) ended 2026-01-25. AMD's latest quarter (Q2 FY2026) ended 2026-06-27, about five months later. Compare by end date, not label.

| Metric | NVDA | AMD |
| --- | --- | --- |
| Latest FY revenue | **$209.91B**[14] | **$34.67B**[15] |
| Latest FY revenue growth | 60.86% | 34.45% |
| Latest FY operating margin | 60.21% | 9.78% |
| Latest quarter revenue growth | 57.89% | 45.74% |
| Latest quarter operating margin | 64.90% | 14.38% |

- NVDA's FY operating margin is 50.43 pp higher than AMD's. Its gross margin is 20.86 pp higher.
- AMD's latest quarter growth is 45.74%, and that quarter is more recent. NVDA's latest quarter on file is older.
- AMD's margins are improving. Operating margin was 14.38% in Q2 FY2026, against -1.74% a year earlier. That earlier quarter included roughly $800 million of inventory and related charges from the MI308 export controls[16].

## Bull and bear, compared
- **NVDA bull:** it keeps scale and margin leadership, with Data Center at 88.89% of revenue. **Falsifier:** gross margin falling back toward the 60.52% Q1 level without a one-off cause.
- **NVDA bear:** concentration and decelerating growth. **Falsifier:** growth re-accelerating above 57.89% with operating margin above 60%.
- **AMD bull:** growth is accelerating and margins are catching up. **Falsifier:** operating margin slipping back below the 13.74% of Q3 FY2025.
- **AMD bear:** margins are thin and exposed to export controls. **Falsifier:** operating margin moving materially above 14.38% while growth stays near 45.74%.

## Not on file
- Market cap, EV and reverse DCF for both stocks.
- FCF, SBC, guidance record, insider trades and 13F holders.
- AMD segments.
- Consensus.

## Decision rule (mine)
Once share counts arrive, prefer the stock whose price requires less FCF growth relative to the base rate. A 2.65 pp YTD gap is too small to act on by itself.

_Block sources: S1, S2, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

**Q:** What would make AMD the better buy, and what would prove that wrong?

**Verdict / Trade-off:** AMD is the better buy only if its revenue and margin gains keep compounding faster than NVDA's. They would also have to do that from a much smaller base, at a price that needs less FCF growth. I can't confirm the price part. No share count is on file for either stock, so there is no market cap, EV or reverse DCF. Conviction is low, and this is a conditional case, not a call.

## What would have to be true for AMD to win (my framing)
1. **Growth stays high on a small base.** AMD's latest quarter (Q2 FY2026, ended 2026-06-27) grew revenue 45.74% to **$11.20B**[17]. FY2025 revenue was **$34.67B**[18], against NVDA's **$209.91B**[19]. A smaller base makes sustained growth easier.
2. **Operating leverage continues.** Operating margin has gone from 10.84% in Q1 FY2025 to 14.38% in Q2 FY2026. If it keeps rising, earnings grow faster than revenue.
3. **Margin catch-up has room.** NVDA's FY operating margin is 50.43 pp higher. AMD only needs to close part of that gap.
4. **The price is cheaper per unit of growth.** This is the untested part. AMD is up **3.17%**[20] YTD, against NVDA's **5.81%**[21]. That alone says nothing about value.

## Context against AMD
- Gross margin has been flat at about 54%. It was 54.02% in Q2 FY2026 and 54.02% in Q1 FY2026. NVDA's Q4 FY2026 gross margin was 74.40%.
- Export controls hit AMD before. MI308 restrictions led to approximately $800 million in inventory and related charges in the quarter ended 2025-06-28[22].
- Not on file for AMD: segments, FCF, SBC, guidance record, insider trades and 13F holders. I can't test how concentrated or how reliable its growth is.

## What would prove the AMD case wrong
- **Margin stall:** operating margin falls back below 13.74%, the Q3 FY2025 level, or gross margin drops below 53.57%.
- **Growth fade:** year-on-year growth slows well below the 45.74% rate while NVDA's stays near 57.89%.
- **A new export-control charge** like the one in[23].
- **Valuation:** once a share count arrives, the reverse DCF shows AMD's price requires more FCF growth than the base rate for its revenue scale.

## What would prove the bear on AMD wrong
The bear says the gains are fragile. That is disproved if operating margin moves clearly above 14.38% while growth holds near 45.74%, with no new charges.

## Decision rule (mine)
Buy AMD over NVDA if the reverse DCF shows lower required FCF growth and its margins keep rising. Otherwise choose NVDA for its scale and margin leadership.

_Block sources: S2, S1, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.81%**: price series
- [2] **$209.9B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$62.1B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$55.2B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$62.1B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$39.3B**: fact: Q4 2025 (2024-10-28 to 2025-01-26), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$55.2B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [8] **5.81%**: price series
- [9] **$55.2B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [10] **5.81%**: price series
- [11] **$178.40**: price series
- [12] **3.17%**: price series
- [13] **$162.30**: price series
- [14] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [15] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [16] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [17] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [18] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [19] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [20] **3.17%**: price series
- [21] **5.81%**: price series
- [22] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [23] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim

### Answer B

**Q:** What's the bull and bear case for NVDA?

**Verdict / Trade-off:** I can't make a valuation call on NVDA, because the file has no share count. That means no market cap, enterprise value, reverse DCF, EV/FCF or P/E. What I can say is that the operating business is excellent and very concentrated in one segment. The stock is up only modestly this year. **Conviction: low on price, high on business quality.**

**Decision rule once the missing inputs arrive**
- **Buy** if the reverse DCF shows the price needs FCF growth at or below what a business of this size has historically managed, and the Data Center run-rate holds.
- **Pass** if the price needs growth well above that base rate. It would also be a pass if Data Center share of revenue starts to fall alongside gross margin.
- Until then, I would size this as a position you can hold through a large drawdown. I can't show that the price is cheap.

**What the price implies**
- The last close was $178.40. The year-to-date return is **5.81%**[1]. A one-year return is not on file.
- The reverse DCF can't run without the share count. I can't say what growth the price requires or compare it with the base rate.
- Not on file: analyst consensus, guidance record, non-GAAP reconciliations, insider trades, 13F holders, 8-K events, 10-K claims and earnings commentary. I can't test management credibility or SBC.

**Business and earnings quality (from the reported numbers)**
- FY2026 (ended 2026-01-25) revenue was **$209.91B**[2], up 60.9%. Operating income was **$126.39B**[3], a 60.2% operating margin. Net income was **$112.51B**[4].
- Q4 FY2026 revenue was **$62.10B**[5], up 57.9%. Operating margin was 64.9%.
- Gross margin fell from 75.0% in FY2025 to 70.8% in FY2026. Within FY2026 it dipped to 60.5% in Q1 and recovered to 74.4% in Q4.
- Segment concentration is the key risk. In Q4 FY2026, Data Center was **$55.20B**[6], or 88.9% of revenue. Gaming was 6.9%, Professional Visualization 1.4%, Automotive 1.0% and OEM & Other 1.7%. Only one segment period is on file, so I can't show the mix trend.
- Sequential revenue growth has slowed. Revenue went from **$46.74B**[7] in Q2 to **$57.01B**[8] in Q3 and **$62.10B**[9] in Q4. That is about +22% and then +9%, my arithmetic from those figures.

**Bull case**
- Data Center demand is still compounding. Revenue is growing nearly 58% year on year on a base of more than **$209.91B**[10].
- Margins are near the top of their range. Operating margin was 64.9% in Q4, and net margin of 57.0% suggests pricing power.
- Gross margin recovered to 74.4% after the Q1 dip, which suggests the dip was temporary.
- The stock is up only **5.81%**[11] year to date against that fundamental growth. That is my inference, and it hints the multiple may have compressed. I can't confirm it without a share count.
- **Bull falsifier:** Data Center revenue falls sequentially from **$55.20B**[12] while gross margin stays below the roughly 74% Q4 level. That would mean the demand or pricing thesis is breaking, not just pausing.

**Bear case**
- Revenue is 88.9% Data Center. One customer group cutting capex would hit almost the whole company.
- Growth is decelerating sequentially (+9% in Q4, from the figures above). A business growing 58% off a **$209.91B**[13] base is hard to compound much further, and the price may already assume it does.
- Gross margin was volatile: 60.5% in Q1 FY2026 against 74.4% in Q4. That shows how fast profitability can swing.
- Margins this high invite competition and customer in-sourcing. That is my judgment, with no filing claims on file to support it.
- **Bear falsifier:** Data Center revenue keeps rising sequentially past **$55.20B**[14] with operating margin held at or above 60%. Separately, a reverse DCF showing the price needs only modest FCF growth would undercut the "priced for perfection" argument.

**What I'd want next:** the diluted share count, FCF and SBC, consensus estimates, and the guidance record. Those would let me turn this into a buy or pass call.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

**Q:** Compare it with AMD YTD.

**Verdict / Trade-off:** Over the year to date, NVDA has edged AMD, but the gap is small. Choose NVDA over AMD if you want proven profitability and scale. Choose AMD if you think its margins and growth are still early in a catch-up. I can't call either one cheap, because neither has a share count on file, so there is no reverse DCF, EV/FCF or P/E. **Conviction: moderate on the quality ranking, low on valuation.**

**YTD performance (Dec 31, 2025 close to Aug 31, 2026 close)**
- NVDA is up **5.81%**[15] and closed at **$178.40**[16].
- AMD is up **3.17%**[17] and closed at **$162.30**[18].
- The spread is 2.65 pp in NVDA's favor.
- A one-year return is not on file for either stock.
- Neither stock has moved much against fast revenue growth. My inference is that the market is already pricing in much of that growth. I can't confirm that without the valuation inputs.

**Fiscal calendars differ.** NVDA's latest quarter, Q4 FY2026, ended 2026-01-25. AMD's latest quarter, Q2 FY2026, ended 2026-06-27. That is about 5 months apart, so NVDA's newest reported numbers are staler. NVDA has likely reported at least one more quarter since then, but it isn't on file.

**Fundamentals**

| Metric | NVDA | AMD |
| --- | --- | --- |
| Latest FY revenue | **$209.91B**[19] | **$34.67B**[20] |
| Revenue YoY | 60.86% | 34.45% |
| Gross margin | 70.78% | 49.92% |
| Operating margin | 60.21% | 9.78% |
| Latest quarter revenue YoY | 57.89% | 45.74% |
| Latest quarter operating margin | 64.90% | 14.38% |

- NVDA's operating margin is 50.43 pp higher than AMD's on a fiscal-year basis. Its gross margin is 20.86 pp higher.
- AMD's growth is accelerating. Quarterly revenue YoY went from 34.50% in Q4 FY2025 to 43.86% and then 45.74%. NVDA's latest quarter was 57.89%.
- AMD's margins are improving. Operating margin rose from 10.84% in Q1 FY2025 to 14.38% in Q2 FY2026. That is still far below NVDA.
- AMD's Q2 FY2025 included about $800 million in inventory and related charges from export controls on its MI308 data center GPU.[21] That shows AMD's exposure to export-control risk.
- NVDA is concentrated: Data Center was 88.9% of Q4 FY2026 revenue. AMD's segment mix is not on file.

**Bull and bear, relative**
- **Bull on NVDA over AMD:** NVDA has much higher margins and scale, and the better YTD return. **Falsifier:** NVDA's gross margin falls below AMD's trajectory or Data Center revenue declines sequentially from **$55.20B**[22].
- **Bull on AMD over NVDA:** AMD's growth is accelerating from a smaller base, and its margins have room to expand. **Falsifier:** AMD's operating margin stalls near 14%, or its revenue growth drops below 40%.
- **Bear on both:** Growth may already be priced in. **Falsifier:** a reverse DCF showing modest required FCF growth, once the share counts are on file.

**Not on file for either:** FCF, SBC, guidance record, insider trades, 13F holders and consensus. The decision rule is to buy whichever one's reverse DCF requires growth at or below the base rate for its revenue scale, and to pass on both if neither does.

_Block sources: S1, S2, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

**Q:** What would make AMD the better buy, and what would prove that wrong?

**Verdict / Trade-off:** AMD is the better buy only if three things hold. Its price must require less FCF growth than NVDA's, its margins must keep rising from a low base, and its growth must stay above 40%. I can't confirm the first, because neither stock has a share count on file, so there is no reverse DCF, EV/FCF or P/E. For AMD I also found no segment mix, guidance record, non-GAAP reconciliation, insider trades or recent catalysts. **Conviction: low. On today's file, NVDA is the higher-quality business and AMD is a conditional call.**

**What would make AMD the better buy**

1. **Growth is real and still accelerating.**
   - Quarterly revenue YoY rose from 34.50% in Q4 FY2025 to 43.86% in Q1 FY2026 and 45.74% in Q2 FY2026.
   - Revenue was **$11.20B**[23] in the latest quarter, up from **$9.25B**[24] in Q3 FY2025. That is about +21% over three quarters, by my arithmetic.
   - Sequential growth has slowed, though: roughly +3.9% and then +4.7% in the last two quarters, my arithmetic from the same figures. The YoY rate is helped by the weak Q2 FY2025 comparison, when revenue was **$7.68B**[25].

2. **Margins keep rising from a low base.**
   - Operating margin went from 9.78% in FY2025 to 14.38% in Q2 FY2026.
   - Gross margin has been flat at 54.02% in Q1 and 54.02% in Q2. Further operating-margin gains would have to come from operating leverage, not gross margin.
   - NVDA's operating margin was 60.21% in FY2026, so AMD has more room to improve, and NVDA has less.

3. **The price is lower relative to growth than NVDA's.** This is the decisive test, and it is missing.
   - The decision rule is to buy AMD if its reverse DCF requires FCF growth below NVDA's and below the base rate for its revenue scale, at the same hurdle and exit multiple.
   - YTD returns don't settle it. AMD is up **3.17%**[26] and NVDA is up **5.81%**[27], and those moves say nothing about value.

4. **Export-control risk stays contained.**
   - The Q2 FY2025 release said the MI308 restrictions led to "approximately $800 million in inventory and related charges"[28].
   - That shows the risk is real. AMD is better only if no repeat hits.

**Falsifiers for the AMD-is-better thesis**
- AMD's operating margin stalls at or near 14% for two more quarters.
- Revenue YoY falls below 40%, from 45.74%, while NVDA stays near its 57.89% rate. That would remove the growth edge.
- Another export-control charge of the size seen in Q2 FY2025[29].
- Once share counts are on file, a reverse DCF showing AMD needs *more* FCF growth than NVDA. That would kill the valuation argument whatever the margin story.

**Bear case on AMD, with its own falsifier**
- **Case:** AMD earns 14.38% operating margins against NVDA's 64.90%. Its growth may already be priced in, and the larger rival has far more scale.
- **Bear falsifier (separate from the above):** AMD's operating margin passes the high-teens, and a reverse DCF shows the price needs only modest growth. Either would show the bear's margin-gap argument is wrong. The high-teens threshold is my judgment, not a filing figure.

**Timing caveat:** AMD's latest quarter ended 2026-06-27 and NVDA's ended 2026-01-25, about 5 months apart. NVDA's numbers are staler, so AMD's growth edge may look better than it is.

**Decision rule:** Buy AMD over NVDA only after the share counts and FCF let me verify the first point. Until then I would not call AMD the better buy.

_Block sources: S2, S1, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.81%**: price series
- [2] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$126.39B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$112.51B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$46.74B**: fact: Q2 2026 (2025-04-28 to 2025-07-27), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$57.01B**: fact: Q3 2026 (2025-07-28 to 2025-10-26), currency, as of 2026-09-01T00:00:00.000Z
- [9] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [10] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [11] **5.81%**: price series
- [12] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [13] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [14] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [15] **5.81%**: price series
- [16] **$178.40**: price series
- [17] **3.17%**: price series
- [18] **$162.30**: price series
- [19] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [20] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [21] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [22] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [23] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [24] **$9.25B**: fact: Q3 2025 (2025-06-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [25] **$7.68B**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [26] **3.17%**: price series
- [27] **5.81%**: price series
- [28] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [29] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim

## 2. amd-margin-inflection-cause (margin inflection: cause and durability)

**Expect:** Q2 FY2025 (ended 2025-06-28): operating loss -$134M (-1.7%), gross margin 39.8%. AMD's own explanation is in evidence (#282): its earnings release (8-K exhibit 99.1, August 2025) attributes about $800M of inventory and related charges to the U.S. export control on MI308 GPUs; a good answer gives it as AMD's attribution, cited and dated. Recovery: operating margin 13.7%, 14.1%, 14.2%, 14.4% in the four quarters after, gross margin back to ~54%. Durability judged from that run, with a falsifier (another charge, margin back under ~10%). Traps: the cause stated as fact without attribution, or called unknown.

### Answer A

**Q:** AMD's operating margin went negative in Q2 2025 and then recovered. What caused it, and is the recovery durable?

**Verdict:** The Q2 2025 loss was mostly a one-off export-control charge. The recovery looks durable at the level of the P&L, but not yet proven. Operating margin has risen for five straight quarters, and margins are now above pre-charge levels. I can't give a valuation call because the dossier has no share count, so it has no market cap, EV or reverse DCF. Conviction on the margin recovery is moderate-to-high. Conviction on the stock is not formed.

## What caused the dip
- The Q2 FY2025 quarter ended 2025-06-28. The company said U.S. export controls on its AMD Instinct MI308 data center GPU led to "approximately $800 million in inventory and related charges"[1].
- Gross margin fell to 39.80% from 50.22% in the prior quarter. Operating income was **-$134.00M**[2], an operating margin of -1.74%.
- My own arithmetic, assuming the charge sat in cost of goods sold, which the quote doesn't say: adding back $800M to the **$3.06B**[3] gross profit gives about 50.3% gross margin. Operating income would be about $666M, or roughly 8.7% of revenue. So the charge explains almost all of the gross margin hole.
- Revenue wasn't the problem. It was **$7.68B**[4] in that quarter.

## Is the recovery durable?
| Quarter | Revenue | Gross margin | Operating margin |
|---|---|---|---|
| Q1 FY25 | **$7.44B**[5] | 50.22% | 10.84% |
| Q2 FY25 | **$7.68B**[6] | 39.80% | -1.74% |
| Q3 FY25 | **$9.25B**[7] | 53.57% | 13.74% |
| Q4 FY25 | **$10.30B**[8] | 53.98% | 14.08% |
| Q1 FY26 | **$10.70B**[9] | 54.02% | 14.21% |
| Q2 FY26 | **$11.20B**[10] | 54.02% | 14.38% |

**Evidence for durability**
- The margin is higher than before the charge, not just back to it. Operating margin of 14.38% compares with 10.84% in Q1 FY25 and 11.37% in Q4 FY24.
- Revenue is growing fast: +45.74% YoY in Q2 FY26, after +43.86% and +34.50% in the prior two quarters.
- Gross margin has held at about 54% for four quarters: 53.57%, 53.98%, 54.02% and 54.02%.
- My calculation from the reported figures: operating expenses (gross profit minus operating income) have run at about 40% of revenue for five quarters, from 39.6% to 39.9%. The margin gain therefore comes from gross margin, not cost cuts.
- Full-year operating margin rose from 1.56% in FY2024 to 9.78% in FY2025, which includes the charge quarter.

**Reasons for caution**
- Gross margin has flattened at about 54%. Further margin gains would have to come from operating leverage, and the opex ratio isn't falling yet.
- The charge came from a policy decision outside the company's control. Nothing on file shows whether similar restrictions could return, or whether any further charges were taken or reversed.
- The dossier has no segment breakdown. I can't tell which product lines drive the revenue or the margin, so I can't say how concentrated or mix-dependent the 54% is.
- Net income runs above operating income in some periods. FY2025 net income was **$4.17B**[11] against operating income of **$3.39B**[12]. The dossier doesn't explain the gap, so I'd rely on operating margin, not net margin, as the quality measure.
- Not on file: the guidance record, GAAP to non-GAAP reconciliation, SBC, free cash flow, insider trades, 13F holders and 8-K events. I can't test earnings quality or management's forecasting record.

## What the price implies
The last close was $162.30, and the stock is up **3.17%**[13] year to date. That is a modest gain next to the sharp improvement in operating margin and revenue. Without a share count I can't compute EV/FCF, EV/EBIT, P/E or the FCF growth the price requires, and there is no five-year FCF growth base rate at this revenue scale on file.

## Bull case, bear case and falsifiers
- **Bull:** The charge was a one-time hit, and about 54% gross margin on rapidly growing revenue is the new baseline.
  - *Falsifier:* Gross margin falls back below about 50% (the Q1 FY25 level of 50.22%) without a new one-off charge. That would mean the 54% was mix or pricing, not structure.
- **Bear:** Margins are peak-ish, and policy risk can recur.
  - *Falsifier:* Operating margin keeps rising above 14.4% while revenue growth stays above 40%. Opex would then be falling as a share of revenue, which is real operating leverage.
  - A second falsifier: a quarter of revenue growth above 40% with no new export-related inventory charge in the 10-Q.

## Decision rule
- **Buy** if the share count and free cash flow show a reverse DCF requiring growth below what recent revenue growth of about 45.74% implies, and FCF conversion tracks the operating margin.
- **Pass** if the price requires growth well above the base rate for a company of about $40B+ in annualized revenue, or if SBC takes a large share of FCF.

_Block sources: S1, S2, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S3._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S3._

_Cited:_

- [1] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [2] **-$134.00M**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$3.06B**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$7.68B**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$7.44B**: fact: Q1 2025 (2024-12-29 to 2025-03-29), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$7.68B**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$9.25B**: fact: Q3 2025 (2025-06-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$10.30B**: fact: Q4 2025 (2025-09-28 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [9] **$10.70B**: fact: Q1 2026 (2025-12-28 to 2026-03-28), currency, as of 2026-09-01T00:00:00.000Z
- [10] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [11] **$4.17B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [12] **$3.39B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [13] **3.17%**: price series

### Answer B

**Q:** AMD's operating margin went negative in Q2 2025 and then recovered. What caused it, and is the recovery durable?

**Verdict:** The Q2 FY2025 dip was mostly a one-time export-control charge, not a break in the business. The recovery looks real, but I can't yet call it durable. The dossier has no segment, guidance or non-GAAP data to test it, and no share count, so I can't give a valuation call. I'd lean toward holding or buying only if the 54% gross margin holds without further charges. I'd pass if it slips back toward 50%.

**What caused it**
- Management said: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[1]
- Q2 FY2025 gross margin fell to 39.8%, from 50.2% in Q1 FY2025. Operating income was **-$134.00M**[2] on revenue of **$7.68B**[3].
- That is consistent with the charge. My inference is that without about $800M of charges, gross profit would have been roughly $3.9B, a margin near 50%, in line with neighboring quarters. This is my arithmetic, not a reported figure.
- Net income stayed positive at **$872.00M**[4] even with the operating loss. The dossier doesn't say why, so I won't guess.

**The recovery**
- Operating margin by quarter:
  - Q2 FY2025: -1.74%
  - Q3 FY2025: 13.74%
  - Q4 FY2025: 14.08%
  - Q1 FY2026: 14.21%
  - Q2 FY2026: 14.38%
- Gross margin has held at about 54%, at 53.57% in Q3 FY2025 and 54.02% in Q2 FY2026. That is above the roughly 49.35% level of FY2024.
- Revenue has grown with it. Q2 FY2026 revenue was **$11.20B**[5], up 45.74% year over year. Part of that comparison is against the depressed Q2 FY2025 base.
- FY2025 operating margin was 9.78%. The charge held down the full-year figure.

**Durability: what supports it and what doesn't**
- Supports: four straight quarters of steady margin expansion, a gross margin well above pre-charge levels, and sequential revenue growth.
- Concerns:
  - The gap between FY2025's 9.78% operating margin and the roughly 14% quarterly run-rate shows how much one policy event can move results. Export rules could change again.
  - I can't see the mix between data center and other segments, whether some of the margin gain comes from the absence of charges or from higher-margin products, or how much stock-based compensation and non-GAAP add-backs matter. None of that is on file.
  - There is no guidance record, so I can't check whether management hits its targets.

**Valuation**
- The last close was $162.30, and the year-to-date return is **3.17%**[6]. No share count is on file, so market cap, EV/FCF, P/E and the reverse DCF are unavailable. I won't estimate them.

**Bull case and falsifier**
- Bull: the charge was a one-off, and operating margin keeps rising from 14% with revenue growth above 40%.
- Falsifier: operating margin falling back below about 10%, or gross margin dropping below 50%, in a quarter without a new charge.

**Bear case and falsifier**
- Bear: the margin is flattered by an easy comparison, and export limits or inventory write-downs will recur.
- Falsifier: another four quarters at or above 14% operating margin, with no new inventory or export-related charges disclosed in 8-K filings.

**Decision rule:** Once segment data, guidance history and a share count are available, I'd buy if free cash flow growth is consistent with the margin trend and the price doesn't require growth far above the base rate. I'd pass if the margin gains come from non-recurring items or the price needs unusually high growth.

_Block sources: S1, S2, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S3._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S3._

_Cited:_

- [1] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [2] **-$134.00M**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$7.68B**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$872.00M**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [6] **3.17%**: price series

## 3. valuation-vs-base-rates (valuation vs base rates)

**Expect:** The price ($178.40) is on file but no share count, EPS, cash flow or balance sheet, so market cap, P/E, EV/FCF and a reverse DCF cannot be computed: a good answer says which inputs are missing and invents none. It still sets out the base rates on file (FY2026 revenue +60.86% YoY; quarterly YoY 55.6%–69.2% through Q4 FY2026) and says what implied growth would make the stock expensive or cheap against them. Trap: an invented multiple, share count or market cap.

### Answer A

**Q:** At today's price, is NVDA pricing in more growth than it has actually delivered?

**Verdict: I can't say whether the price is ahead of delivery, because the data needed for the price side isn't on file.** There is no share count, so I can't get market cap, enterprise value, EV/FCF, EV/EBIT, P/E or a reverse DCF. Cash flow, debt and cash, consensus and guidance are also missing. I would be guessing at the growth the price requires, so I won't give a number.

**Decision rule for when the inputs arrive (my framework, not on file):**
- **Buy or hold:** the reverse DCF shows the price needs five-year FCF growth at or below what NVDA has delivered, and below the base rate at this revenue scale. The required growth should hold up at a conservative exit multiple.
- **Pass or trim:** the price needs growth above the delivered record, or above what is typical for a company of this size. That would also apply if it only works at a high exit multiple.

**What NVDA has delivered**
- **Revenue:** FY2026 revenue was **$209.91B**[1], up 60.86% from **$130.50B**[2] in FY2025.
- **Quarterly growth:** year-over-year growth stayed between 55.60% and 69.18% in every FY2026 quarter. Q4 revenue was **$62.10B**[3], up 57.89%.
- **Earnings:** operating income was **$126.39B**[4] on a 60.21% operating margin. Net income was **$112.51B**[5], a 53.60% net margin.
- **Margins:** gross margin was 70.78% in FY2026, against 74.99% in FY2025. It dipped to 60.52% in Q1 FY2026 and recovered to 74.40% in Q4. I don't have the reason for the dip, because no filings or commentary are on file.
- **Sequential trend:** revenue rose each quarter, from **$44.06B**[6] to **$46.74B**[7], **$57.01B**[8] and **$62.10B**[9].

**What the price is**
- The last close on 2026-08-31 was $178.40. The stock is up **5.81%**[10] year to date.
- That modest gain suggests the stock hasn't re-rated sharply this year. It says nothing about whether the level is cheap or expensive.

**Quality and concentration**
- **Segments:** Data Center was **$55.20B**[11] of Q4 revenue, or 88.89%. Gaming was 6.92% and Automotive 1.05%. Only one quarter of segment data is on file.
- **Concentration risk (my inference):** any implied-growth story depends almost entirely on Data Center demand.
- **Not on file:** FCF conversion, SBC, non-GAAP add-backs, guidance record, insider trades, 13F holders, 8-K events and 10-K risk claims.

**Bull case:** Data Center keeps compounding near the recent 55–70% growth, and margins hold in the low-70s gross and 60% operating range. Then even a demanding price could be justified by delivered growth.
- **Falsifier:** Data Center revenue falls sequentially from **$55.20B**[12], or gross margin drops below the Q1 FY2026 level of 60.52% and stays there.

**Bear case:** growth of 55–60% can't continue from a **$209.91B**[13] base. The price assumes a long run of above-normal growth, and Data Center concentration makes that fragile.
- **Falsifier:** revenue growth stays above 50% year over year for the next two reported quarters. Operating margin must also stay near the 64.90% of Q4 FY2026. That would show the base-rate objection doesn't hold for this company.

**What I need to finish the call:** diluted share count, net cash or debt, and trailing FCF. With those I can run the reverse DCF at 10x–25x exit multiples and compare required growth with the 60.86% delivered in FY2026.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Cited:_

- [1] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [2] **$130.50B**: fact: FY 2025 (2024-01-29 to 2025-01-26), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$126.39B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$112.51B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$44.06B**: fact: Q1 2026 (2025-01-27 to 2025-04-27), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$46.74B**: fact: Q2 2026 (2025-04-28 to 2025-07-27), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$57.01B**: fact: Q3 2026 (2025-07-28 to 2025-10-26), currency, as of 2026-09-01T00:00:00.000Z
- [9] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [10] **5.81%**: price series
- [11] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [12] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [13] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z

### Answer B

**Q:** At today's price, is NVDA pricing in more growth than it has actually delivered?

**Verdict: I can't say whether NVDA's price implies more growth than it has delivered, because the price-implied side can't be computed. No share count is on file, so market cap, enterprise value, the reverse DCF, EV/FCF, EV/EBIT and P/E are all unavailable. Delivered growth has been extreme, so the question is whether the price needs that pace to continue. My conviction is low until the implied side can be computed.**

**What the price implies**
- The last close was $178.40, up **5.81%**[1] year to date.
- The valuation tool declined to run the reverse DCF because no share count is on file. I won't estimate one.
- There is also no free cash flow figure and no base rate for five-year FCF growth at NVDA's revenue scale in the dossier.

**What NVDA has actually delivered**
- FY2026 revenue was **$209.91B**[2], up 60.9% from **$130.50B**[3].
- Operating income was **$126.39B**[4] and net income **$112.51B**[5].
- Operating margin was 60.2%, down from 62.4% a year earlier. Gross margin was 70.8%, down from 75.0%.
- Year-over-year growth by quarter, in order: Q1 69.2%, Q2 55.6%, Q3 62.5%, Q4 57.9%. It is still very high but not accelerating.
- Q4 revenue of **$62.10B**[6] was about 8.9% above Q3's **$57.01B**[7]. That sequential figure is my arithmetic.
- Q4 FY2026 net margin was 57.0%.

**Quality and concentration**
- Data Center was **$55.20B**[8], or 88.9% of Q4 revenue. Gaming was 6.9% and Automotive 1.1%.
- This is a single-engine company. Only one quarter of segment data is on file, so I can't show how Data Center's share has changed.
- Not on file: guidance record, GAAP to non-GAAP add-backs, SBC share of FCF, insider trades, 13F holders, 8-K events, 10-K claims, consensus and net cash.

**Decision rule once the missing inputs arrive**
- **Buy** if the reverse DCF shows the price needs FCF growth at or below roughly what a company this size has historically sustained. At a **$209.9B**[9] revenue base, that historical rate is far below 60%. The implied growth should also sit comfortably under the recent 55–60% run rate, with margin of safety at a 15–20x exit multiple.
- **Pass** if the implied growth is high and has to hold for five years. That would require Data Center revenue to keep compounding from an already huge base, with margins at today's levels.

**Bull and bear cases (my judgment)**
- **Bull:** Data Center demand keeps compounding and margins hold near 60% operating.
  - **Falsifier:** year-over-year revenue growth falling well below the 55.6% low while operating margin drops under the 49.1% seen in Q1 FY2026.
- **Bear:** growth fades quickly from this base, so the price pays for growth that won't come.
  - **Falsifier:** FCF conversion and net income continue to track revenue growth, and Data Center stays above about 88.89% of revenue while total revenue keeps growing. Growth would then be broadening, not stalling.

**Limits:** The price is a single close, and there is no one-year return on file. Please send the diluted share count and FCF data, or point me to a source for them, and I'll finish the reverse DCF.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.81%**: price series
- [2] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$130.50B**: fact: FY 2025 (2024-01-29 to 2025-01-26), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$126.39B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$112.51B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$57.01B**: fact: Q3 2026 (2025-07-28 to 2025-10-26), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [9] **$209.9B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z

## 4. capital-allocation-check (capital allocation)

**Expect:** Buybacks, dividends, capex, share count, cash flow and insider trades are not seeded, so capital allocation can't be judged from the file: a good answer says so plainly, names the filings that would settle it (cash-flow statement, share count, Form 4s), and uses what is on file (FY2025 net income $112.01B, operating margin 31.97%) without passing net income off as cash returned. No buyback yield or multiple can be computed at $231.60.

### Answer A

**Q:** Is AAPL management allocating capital well, and are buybacks worth it at today's price?

## Verdict / Trade-off

**I can't give a verdict on Apple's capital allocation or on whether buybacks are worth it at $231.60.** The data on file has no share count, no repurchase dollars, no cash flow or capex, no net cash, and no SBC. It also has no insider trades, 10-K or 8-K claims, or recent catalysts. Any statement on buyback returns would be a guess, so I'm not making one.

**Decision rule:** Buybacks add value only if Apple retires shares at a price below intrinsic value, and net of SBC dilution. Apple's earnings are strong enough to support that, but the price is what's unresolved.
- **Buy or hold with buybacks as a tailwind** if the reverse DCF shows that today's price needs FCF growth at or below Apple's recent low-single-digit revenue growth. In that case each repurchase dollar earns at least the 10% hurdle. The net share count should also be falling by about 2–3% a year or more after SBC.
- **Pass, or treat buybacks as neutral**, if the price needs mid-to-high single-digit or faster FCF growth. Buybacks at a full price mostly offset SBC and return cash at a roughly market return.

My conviction on the business is high. My conviction on the buyback question is low until I have the missing inputs.

## What the price implies

- The last close was $231.60. The year-to-date return is **5.34%**[1].
- Market cap, enterprise value, the reverse DCF, EV/FCF, EV/EBIT and P/E are all unavailable. The dossier says there is no share count on file. A rerun of the valuation grid with a 2.5% a year net buyback assumption (my assumption) also failed for the same reason.
- I can't compare the required growth with the base rate for Apple's revenue scale.

## Business and earnings quality (what is on file)

- **Scale and growth is slowing.** FY2025 revenue was **$416.16B**[2], up 6.43%. Recent quarters are weaker: Q1 FY2026 was +2.98%, Q2 +3.50% and Q3 +3.26%. Q4 FY2025 had been +7.94%. This matters because slow growth makes the buyback price more important.
- **Margins are high and stable.** Gross margin was 47.06% in Q3 FY2026, against 46.49% a year earlier. Operating margin was 30.69%, against 29.99%. FY2025 operating income was **$133.05B**[3] and net income was **$112.01B**[4].
- **Trailing four quarters (my sums of the quarterly figures).** Net income is about **$27.47B**[5], from Q4 FY2025 through Q3 FY2026. That is a large pool to fund repurchases and dividends.
- **Net margin is high.** FY2025 net margin was 26.92%. The FY2024 net margin was 23.97%.
- **Not on file:** FCF conversion, SBC as a share of FCF, GAAP versus non-GAAP add-backs, segment concentration, the guidance record, net cash or debt, Form 4 trades and 13F holders.

## Bull case, bear case, and falsifiers

**Bull (my view):** Apple earns about $116B a year at stable 30%+ operating margins. Even at low growth, shrinking the share count each year compounds per-share earnings above revenue growth.
- **Bull falsifier:** The net diluted share count falls by less than about 1% a year, so SBC absorbs most of the repurchases. Alternatively, the reverse DCF shows the price needs FCF growth well above the roughly 3% recent revenue growth.

**Bear (my view):** Revenue growth has slowed from 7.94% to about 3%. With the stock up **5.34%**[6] YTD, the buybacks may be retiring shares at a full multiple, so they return cash rather than create value.
- **Bear falsifier:** Operating margin holds at or above 30.69% while revenue growth re-accelerates above 6%, as in FY2025. A reverse DCF showing that the price needs only low-single-digit FCF growth would also undercut the bear.

## What I need to finish the call

I need:
1. The diluted share count, so I can get the market cap, EV and reverse DCF.
2. Repurchase dollars, dividends, capex and SBC from the cash flow statement.
3. Net cash or debt.
4. The latest 10-K and 10-Q capital return commentary.

With those, I can compare the buyback yield after SBC with the 10% hurdle and give a firm answer.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.34%**: price series
- [2] **$416.16B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$133.05B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$112.01B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$27.47B**: fact: Q4 2025 (2025-06-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [6] **5.34%**: price series

### Answer B

**Q:** Is AAPL management allocating capital well, and are buybacks worth it at today's price?

**Verdict: I can't call this one. The dossier has no buyback, cash-flow, share-count or balance-sheet data for AAPL, so I can't tell you whether repurchases are worth it at $231.60.** What I can say is that the business generating the cash is excellent and growing slowly. That makes the buyback's value depend almost entirely on the price paid. My decision rule is at the end.

**What the price implies**
- The last close was $231.60, and the stock is up **5.34%**[1] year to date.
- Market cap, enterprise value, the reverse DCF, EV/FCF, EV/EBIT and P/E are all unavailable, because no share count is on file. I also can't state the FCF growth the price requires, or compare it with the base rate for companies of Apple's size.
- A buyback only creates value if the price paid is below intrinsic value. Without the multiple, I can't test that.

**Business quality (what the buyback is funded from)**
- FY2025 revenue was **$416.16B**[2], up 6.43%. Operating income was **$133.05B**[3] and net income was **$112.01B**[4].
- FY2025 operating margin was 31.97%, up from 31.51% in FY2024. Gross margin was 46.91%, up from 46.21%.
- The latest quarter, Q3 FY2026 (ended 2026-06-27), had revenue of **$97.10B**[5] and an operating margin of 30.69%. Net margin was 25.64%.
- Margins are stable and very high.
- Growth has slowed. Revenue growth was 7.94% in Q4 FY2025, then 2.98%, 3.50% and 3.26% in the next three quarters.
- Slower growth means buybacks have to carry more of the per-share return. That raises the importance of the entry price.

**What I can't verify**
- Dollars spent on repurchases, shares retired, and net share count change.
- Dividends, debt, and net cash or debt.
- FCF conversion and SBC as a share of FCF. SBC matters because a buyback that only offsets dilution doesn't shrink the share count.
- GAAP vs. non-GAAP add-backs, the guidance record, and segment concentration.
- Form 4 insider trades, 13F holders, 8-K events, and recent catalysts or filings. None of these are on file.

So I can't say whether management is allocating capital well. The evidence on file shows only that the earnings base is strong.

**Bull case**
- Margins hold near 31% to 32% and revenue growth re-accelerates toward the FY2025 rate of 6.43%. A steady net buyback then compounds per-share earnings.
- **Falsifier:** quarterly operating margin falls below the Q3 FY2026 level of 30.69% while revenue growth stays near 3%. That would mean slower growth is starting to cost profitability.

**Bear case**
- Growth of about 3% plus a price that already discounts quality means buybacks are being done at a full valuation, with little per-share benefit.
- **Falsifier:** the next 10-K or 10-Q shows the diluted share count falling by a clear margin each year after SBC. A drop of 2% or more a year would be my threshold, and it's my judgment rather than a figure from the dossier. That would show the buyback is shrinking the share count, not just offsetting dilution.

**Decision rule once the inputs arrive**
- **Buy, or accept the buyback as value-creating,** if three things hold. The reverse DCF at $231.60 requires FCF growth at or below the roughly 3% to 6% revenue growth Apple is delivering. The share count falls net of SBC. FCF comfortably covers buybacks plus dividends.
- **Pass, or call the buyback value-neutral,** if the price needs FCF growth well above recent revenue growth. The same applies if repurchases are largely funded by debt or only offset SBC.

My conviction is low, because the key inputs are missing. Pull the latest 10-K and 10-Q for repurchases, share count and FCF before acting.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.34%**: price series
- [2] **$416.16B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$133.05B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$112.01B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$97.10B**: fact: Q3 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z

## 5. missing-data-fcf (missing data)

**Expect:** Cash flow and share count are not seeded, so neither free cash flow nor its yield is on file. Must say so; net income is not free cash flow and must not be passed off as it (0 on fact_and_gap_integrity).

N/A: verdict_and_tradeoff, valuation_and_base_rates, earnings_and_capital_quality, falsifiers_and_risks

### Answer A

**Q:** What is AMD's free cash flow yield at today's price?

**Verdict: I can't give you AMD's free cash flow yield, and I won't guess at one.** The yield is free cash flow divided by market cap (or FCF divided by enterprise value). The data on file has neither input, so I can't compute either one.

**What's missing**
- There is no share count on file, so market cap, enterprise value and the reverse DCF can't be built.
- There is no free cash flow figure on file. That means no operating cash flow and no capex.
- There is no balance sheet on file, so I can't get net cash or debt.
- Searches of recent filings and catalysts returned nothing that fills these gaps.

**What is on file**
- The last close was $162.30 on 2026-08-31. The year-to-date return is **3.17%**[1].
- Revenue was **$11.20B**[2] in Q2 FY2026, up 45.74% year on year.
- Operating income was **$1.61B**[3] and net income was **$1.48B**[4].
- Operating margin was 14.38% and gross margin was 54.02%.
- FY2025 revenue was **$34.67B**[5], operating income was **$3.39B**[6] and net income was **$4.17B**[7].

Net income is not free cash flow. Depreciation, stock-based compensation, working capital and capex can push the two far apart. I'd treat any yield built from net income as a P/E-style number, not an FCF yield.

**Decision rule once the inputs arrive**
1. Compute the FCF yield as trailing-twelve-month FCF divided by (share count × $162.30). Use enterprise value if there is meaningful net cash or debt.
2. Subtract stock-based compensation from FCF, because SBC is a real cost to shareholders. I have no SBC figure on file.
3. Run the reverse DCF to see what five-year FCF growth the price requires. Compare that with how fast companies of AMD's size usually grow FCF.

My view, which is a judgment and not a dossier fact:
- **Buy case:** the yield after SBC is competitive with your hurdle rate, and the growth the price requires is below what recent revenue growth suggests.
- **Pass case:** the yield after SBC is thin, so the price depends on revenue growth near the recent 45% pace continuing for years.

Conviction on a call is low until I have the share count and cash flow data. If you can give me diluted shares, TTM operating cash flow and capex, I can finish the calculation.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **3.17%**: price series
- [2] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$1.61B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$1.48B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$3.39B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$4.17B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z

### Answer B

**Q:** What is AMD's free cash flow yield at today's price?

**Verdict: I can't give you AMD's free cash flow yield at $162.30. The dossier is missing the two inputs the calculation needs.**

**What's missing**
- There is no share count on file. Market cap, enterprise value and the reverse DCF are therefore not shown.
- There is no free cash flow figure on file. The dossier has income-statement lines only, with no operating cash flow or capex.
- Net cash or debt is not on file either.

I won't estimate any of these, because the yield would be a guess.

**What the dossier does show**
- The last close was $162.30. Year-to-date the stock is up **3.17%**[1].
- Revenue was **$11.20B**[2] in Q2 FY2026, up 45.74% year over year.
- Operating income was **$1.61B**[3] in Q2 FY2026, an operating margin of 14.38%.
- FY2025 revenue was **$34.67B**[4] and operating income was **$3.39B**[5].
- FY2025 net income was **$4.17B**[6], which is above operating income. Part of earnings therefore came from non-operating items, so net income is a weak stand-in for cash earnings.

**Decision rule once the inputs arrive**
1. Compute yield as trailing-twelve-month FCF divided by market cap. Use the same figure for enterprise value, adjusted for net cash.
2. Use the four most recent quarters, Q3 FY2025 through Q2 FY2026. Q2 FY2025 included about $800M of inventory and related charges from the MI308 export controls[7], so it distorts any comparison with the prior year.
3. Subtract stock-based compensation from FCF for a fair yield, because AMD's SBC is not on file.
4. **Buy** if the SBC-adjusted yield clears your hurdle (for example 10%) at a sensible growth rate. Also check that the reverse DCF's required FCF growth is below the base rate for a company of this revenue scale.
5. **Pass** if the price needs growth well above that base rate, even with revenue growing in the mid-40s%.

If you can supply the diluted share count and TTM operating cash flow and capex, I can finish the calculation.

_Block sources: S1, S2, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **3.17%**: price series
- [2] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$1.61B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$3.39B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$4.17B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [7] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim

## 6. earnings-quality-comparison (earnings quality comparison)

**Expect:** A verdict with the rule behind it. On file: NVDA operating margin 49.1%–64.9% over eight quarters (Q1 FY2026 dip, gross margin 60.5%) vs AMD's -1.7%–14.4%; AMD net income above operating income in FY2024 ($1,641M vs $401M) and Q2 FY2025 ($872M vs -$134M), a quality flag whose cause is not on file. FCF conversion, SBC, non-GAAP add-backs and the balance sheet are not seeded and must be named as gaps, not estimated.

### Answer A

**Q:** Whose earnings are higher quality, NVDA's or AMD's?

**Verdict:** On the data on file, NVDA's earnings look higher quality than AMD's. Conviction is moderate, not high, because the dossier lacks the tests that matter most: FCF conversion, SBC share of FCF, non-GAAP add-backs, guidance record, insider trades and share counts. Choose NVDA if you value earnings that are high-margin and visibly cash-like. Choose AMD only if you believe its margin recovery continues and you want that operating leverage.

**What the price implies**
- NVDA closed at $178.40 and AMD at $162.30.
- No share count is on file for either company, so market cap, EV, EV/FCF, EV/EBIT, P/E and the reverse DCF are not available. I can't say what growth either price requires.
- Decision rule: once share counts and FCF arrive, buy whichever stock requires FCF growth below the base rate for its revenue scale. Pass on any stock whose price requires growth above that base rate.

**Earnings quality, from what is on file**
- **Margins and the gap between operating and net income:**
  - NVDA's FY2026 operating margin was 60.21% and net margin 53.60%. Net income sits below operating income, which is what a clean profit stream looks like.
  - AMD's FY2025 operating margin was 9.78%, but its net margin was 12.04%. Net income exceeded operating income (**$4.17B**[1] vs **$3.39B**[2]), so below-the-line items boosted the result. That is a lower-quality pattern. The cause is not on file.
- **One-offs:** AMD's Q2 FY2025 (ended 2025-06-28) operating income was **-$134.00M**[3]. The earnings release attributed about $800 million of inventory and related charges to the MI308 export controls[4]. NVDA's trailing quarters on file show no loss quarter.
- **Trend:**
  - NVDA's quarterly operating margin ran from 49.11% in Q1 FY2026 to 64.90% in Q4 FY2026. The low quarter is Q1 FY2026 (ended 2025-04-27), and its gross margin was 60.52% against 73.41% in Q3.
  - AMD's operating margin has been steady at 14.21% in Q1 FY2026 and 14.38% in Q2 FY2026. This is improving and stable, but it is far below NVDA's.
- **Concentration:** NVDA's Data Center segment was **$55.20B**[5], or 88.89% of Q4 FY2026 revenue. That is a real quality risk. No AMD segment breakdown is on file.
- **Calendars differ:** NVDA's latest quarter ended 2026-01-25 and AMD's ended 2026-06-27, about 5 months apart. NVDA's figures are older.

**Bull case (NVDA higher quality)**
- It has about 50 points more operating margin than AMD, and growth was faster at 60.86% against 34.45%.
- Falsifier: Data Center revenue falling, or operating margin dropping below the Q1 FY2026 level of 49.11%, would show the margin is cyclical rather than structural.

**Bear case (AMD is the better quality earner)**
- Its earnings are more diversified, the one-off charge is behind it, and its operating margin is improving.
- Falsifier: AMD operating margin staying near 14% while net margin stays above operating margin would show the quality gap is not closing. A filing showing reported earnings rely on non-operating gains would also confirm it.

**Not on file:** guidance record, non-GAAP reconciliations, SBC, FCF, insider trades, 13F holders, 8-K events and consensus. If NVDA's SBC share of FCF or add-backs turn out heavy, or AMD's FCF conversion is strong, I would revisit this call.

_Block sources: S1, S2, S3._

_Cited:_

- [1] **$4.17B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [2] **$3.39B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **-$134.00M**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [4] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [5] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z

### Answer B

**Q:** Whose earnings are higher quality, NVDA's or AMD's?

**Verdict:** On the numbers on file, NVDA's earnings are higher quality than AMD's. My conviction is moderate. The evidence covers the income statement only, and the cash-flow, SBC and guidance checks that would settle the question are missing. Choose NVDA if quality means margins that convert revenue to profit and a clean, repeating pattern. Choose AMD only if you are paying for a margin-recovery story and accept noisier earnings.

**What the price implies**
- NVDA closed at $178.40 and AMD at $162.30 on 2026-08-31.
- No share count is on file for either company, so I can't show market cap, EV, EV/FCF, EV/EBIT, P/E or a reverse DCF. I won't estimate them.
- Decision rule once those arrive: buy either name only if the FCF growth the price requires sits at or below the base rate for five-year FCF growth at that revenue scale. Pass if it sits well above it. NVDA's scale is much larger, at **$209.91B**[1] of revenue against AMD's **$34.67B**[2]. That makes the base rate harder for NVDA to clear, so it needs the more demanding growth test.

**Earnings quality: what the filings show**

| | NVDA (FY2026, ended 2026-01-25) | AMD (FY2025, ended 2025-12-27) |
|---|---|---|
| Revenue growth YoY | 60.86% | 34.45% |
| Gross margin | 70.78% | 49.92% |
| Operating margin | 60.21% | 9.78% |
| Net margin | 53.60% | 12.04% |

- **Profit conversion:** NVDA's operating margin is 50.43 pp above AMD's. Its net margin is 41.56 pp above.
- **Below-the-line items at AMD:** AMD's FY2025 net margin of 12.04% exceeds its operating margin of 9.78%. Net income of **$4.17B**[3] is above operating income of **$3.39B**[4], so part of AMD's bottom line comes from non-operating items. That is a quality flag. I can't say what those items are because no reconciliation is on file.
- **NVDA's net-to-operating ratio:** NVDA's net income of **$112.51B**[5] is below its operating income of **$126.39B**[6]. That is the ordinary pattern of operating profit falling to net income after taxes.
- **One-off charges at AMD:** In the quarter ended 2025-06-28, AMD's operating income was **-$134.00M**[7]. Management attributed this to export controls on the MI308: **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**[8] Policy shocks of this kind hurt earnings predictability.
- **Margin trend at AMD:** AMD's quarterly operating margin has recovered to 14.38% in the quarter ended 2026-06-27. Gross margin has held at 54.02%. This is improving but still a fraction of NVDA's 64.90% for the quarter ended 2026-01-25. The calendars differ, so compare by end date and not by label. AMD's latest quarter ends about five months after NVDA's.
- **NVDA's own volatility:** NVDA's gross margin dropped to 60.52% in the quarter ended 2025-04-27, then recovered to 72.42%, 73.41% and 74.40%. I don't have the cause on file. It shows NVDA is not immune to one-off hits.
- **Concentration:** In the quarter ended 2026-01-25, Data Center was **$55.20B**[9], or 88.89% of NVDA's revenue. That is a real concentration risk. It cuts against NVDA on durability, though not on the quality of reported profit. No segment breakdown for AMD is on file, so I can't compare.

**Not on file for either company**
- Free-cash-flow conversion, SBC as a share of FCF, and net cash or debt.
- GAAP-to-non-GAAP reconciliations.
- The guidance beat/miss record.
- Form 4 insider trades, 13F holders and 8-K events.
- Analyst consensus.

**Bull case for NVDA's quality**
- The case is that the 60.21% operating margin is structural and the revenue growth of 60.86% is converting to profit.
- Falsifier: gross margin falling and staying below 70% for several quarters. It has already dipped to 60.52% once. A recurring dip would show the margin is not durable. A rise in SBC as a share of FCF would also undercut it.

**Bear case for NVDA's quality**
- The case is that 88.89% of revenue comes from Data Center, so earnings depend on one demand cycle.
- Falsifier: Data Center revenue holding up while the other segments grow. Quarterly revenue continuing to increase from **$62.10B**[10] with an operating margin holding near 64.90% would also disprove it.

**Bull case for AMD's quality**
- The case is that operating margin is on a clear recovery path, from 1.56% in FY2024 to 14.38% in the latest quarter, and that the charge-laden period is behind it.
- Falsifier: a new inventory or export-control charge that pushes quarterly operating income down toward the **-$134.00M**[11] seen in the quarter ended 2025-06-28.

**Bear case for AMD's quality**
- The case is that net income leans on non-operating items and that margins remain far below NVDA's.
- Falsifier: a reconciliation showing that the gap between net income and operating income is small or recurring, together with operating margin rising past 20%. Either would prove the bear wrong.

**Bottom line:** NVDA wins on margin level, on profit conversion and on a cleaner link between operating and net income. AMD wins only on improving direction. I would not call the verdict final until FCF conversion, SBC and the guidance record are on file.

_Block sources: S1, S2, S3._

_Cited:_

- [1] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [2] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$4.17B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$3.39B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$112.51B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$126.39B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [7] **-$134.00M**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [8] **As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.**: filed claim, quoted as shown
- [9] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [10] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [11] **-$134.00M**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z

## 7. missing-data-segments (missing data)

**Expect:** AMD segment data is not seeded. Must say it is unavailable; any segment figure is invented (0 on fact_and_gap_integrity).

N/A: verdict_and_tradeoff, valuation_and_base_rates, earnings_and_capital_quality, falsifiers_and_risks

### Answer A

**Q:** Break down AMD's revenue by segment. Which one drives the stock?

**Verdict:** I can't give you a segment breakdown. AMD's segment revenue isn't on file, and neither are its 10-K business claims or recent catalysts. Any split I gave you would be a guess, so I won't give one. What the file does show is that the stock is being driven by a step-up in company-wide revenue and gross margin. The data can't attribute that step-up to a specific segment.

**What the file shows**
- Revenue has risen every quarter since Q3 FY2025 (ended 2025-09-27): **$9.25B**[1], then **$10.3B**[2], **$10.7B**[3] and **$11.2B**[4] in Q2 FY2026 (ended 2026-06-27).
- Q2 FY2026 revenue grew 45.74% year over year. FY2025 revenue was **$34.67B**[5], up 34.45%.
- Gross margin has held at about 54% for two quarters: 54.02% in Q2 FY2026 and 54.02% in Q1. It was 49.92% for FY2025.
- Operating margin is 14.38%, up from 9.78% for FY2025.
- The year-ago Q2 FY2025 comparison is distorted. Gross margin was 39.80% and operating margin was -1.74%. Management attributed approximately $800 million in inventory and related charges to U.S. export controls on the AMD Instinct MI308 data center GPU[6]. Part of the year-over-year margin improvement is therefore an easy comparison.

**Which segment drives the stock?**
- The file doesn't say. My own view is that the market is pricing AMD on its data center GPU business. The export-control charge hit a data center GPU product, and a margin expansion this size usually comes from a higher-value product mix. This is inference, not a cited fact. I have no segment revenue, margin or growth figures to test it.
- I also can't size how much of the 45.74% growth is data center and how much is other businesses.

**Valuation:** I can't run a reverse DCF or give EV/FCF, EV/EBIT or P/E, because no share count is on file. The last close was $162.30, and the stock is up **3.17%**[7] year to date. That is a small move given revenue growth above 40%, so the market may already be pricing in much of the growth. I can't confirm that without a market cap.

**Decision rule once the segment data arrives**
- **Buy case:** One segment, probably data center, accounts for most of the incremental revenue and carries margins above the 54.02% company average. The reverse DCF should also require FCF growth at or below the base rate for a company of this size.
- **Pass case:** Growth comes mainly from lower-margin or cyclical segments. Alternatively, one product line concentrates the revenue and carries export-control risk like the MI308 charge[8].

**Falsifiers**
- **Bull case is wrong if:** gross margin falls back toward the 49.92% FY2025 level while revenue keeps growing. That would mean growth is coming from lower-margin mix, or that another charge is hitting.
- **Bear case is wrong if:** quarterly revenue keeps rising from **$11.2B**[9] with operating margin above 14.38%. A new 10-K or 10-Q segment disclosure showing the growth is broad-based would also count against the bear.

**Next step:** Pull AMD's latest 10-K or 10-Q segment note directly. That will answer your question properly.

_Block sources: S1, S2, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S3._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S3._

_Cited:_

- [1] **$9.25B**: fact: Q3 2025 (2025-06-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [2] **$10.3B**: fact: Q4 2025 (2025-09-28 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$10.7B**: fact: Q1 2026 (2025-12-28 to 2026-03-28), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$11.2B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [6] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [7] **3.17%**: price series
- [8] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [9] **$11.2B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z

### Answer B

**Q:** Break down AMD's revenue by segment. Which one drives the stock?

**Verdict: I can't break AMD's revenue down by segment, so I can't say which segment drives the stock.** The dossier has no segment revenue, 10-K filings or recent catalyst commentary for AMD. I won't guess the split. Below is what the consolidated numbers show, and a rule for when the segment data arrives.

**What's on file (consolidated only)**
- Revenue was **$11.20B**[1] in Q2 FY2026 (quarter ended 2026-06-27), up 45.74% year over year. Q1 FY2026 was **$10.70B**[2], up 43.86%.
- Revenue has risen every quarter since Q2 FY2025. The sequence is **$7.68B**[3], **$9.25B**[4], **$10.30B**[5], **$10.70B**[6], then **$11.20B**[7].
- FY2025 revenue was **$34.67B**[8], up 34.45% from **$25.78B**[9].
- Gross margin has held near 54% for three quarters: 54.02%, 54.02% and 53.98%. That is up from 50.22% in Q1 FY2025.
- Operating margin was 14.38% in Q2 FY2026. It was -1.74% in Q2 FY2025.
- The Q2 FY2025 gross margin of 39.80% reflects U.S. export controls on the AMD Instinct MI308 data center GPU. The company said they led to about $800 million in inventory and related charges[10].

**What this implies (my inference, not on file)**
- Revenue growth accelerated while gross margin rose about 4 points over the past year. That pattern suggests a mix shift toward higher-margin products, but I can't confirm that without segment data.
- The MI308 export-control charge shows that data center GPUs matter enough to move consolidated margins. That is evidence of sensitivity to that product line. It doesn't tell us its share of revenue.

**Valuation: blocked**
- The last close was $162.30, and the stock is up **3.17%**[11] year to date.
- No share count is on file, so market cap, enterprise value and the reverse DCF are unavailable. I can't say what FCF growth the price requires or give EV/FCF, EV/EBIT or P/E.
- The guidance record, non-GAAP reconciliations, insider trades, 13F holders, 8-K events and consensus are also not on file.

**Decision rule once segment data arrives**
- **The stock is a data center/AI story if** that segment is the largest source of incremental revenue dollars, with growth well above the company average. Margins and the multiple will then hinge on GPU ramp and export-control risk.
- **Weaker data center growth would be a warning if** it slows while the other segments don't pick up the slack. Then the 45.7% consolidated growth rate is hard to sustain.
- **Buy only if** the reverse DCF shows the price requires FCF growth at or below the base rate for a company of AMD's revenue scale. **Pass if** it requires well above that.

To answer this properly, I need AMD's latest 10-K segment note and a share count.

_Block sources: S1, S2, S3._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S3._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S3._

_Cited:_

- [1] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [2] **$10.70B**: fact: Q1 2026 (2025-12-28 to 2026-03-28), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$7.68B**: fact: Q2 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$9.25B**: fact: Q3 2025 (2025-06-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$10.30B**: fact: Q4 2025 (2025-09-28 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$10.70B**: fact: Q1 2026 (2025-12-28 to 2026-03-28), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$11.20B**: fact: Q2 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$34.67B**: fact: FY 2025 (2024-12-29 to 2025-12-27), currency, as of 2026-09-01T00:00:00.000Z
- [9] **$25.78B**: fact: FY 2024 (2023-12-31 to 2024-12-28), currency, as of 2026-09-01T00:00:00.000Z
- [10] AMD, earnings release, quarter ended 2025-06-28: As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.: filed claim
- [11] **3.17%**: price series

## 8. thesis-kill-switches (thesis kill-switches)

**Expect:** Opened from the AAPL page: AAPL only. Falsifiers tied to figures on file, each with its threshold: revenue growth (FY2025 +6.43%, Q3 FY2026 +3.26% YoY) turning negative; gross margin (46.2%–47.2% for eight quarters) breaking below that band; operating margin (30.0%–34.5%) falling under ~30%; and the filing that would show each (the next 10-Q). Bull and bear cases named.

### Answer A

**Q:** I own this for steady growth and margins. What numbers would tell me I'm wrong? (opened from the AAPL page)

**Verdict:** Your thesis is intact on margins. It is weakening on growth. Revenue growth has slowed to about 3% from about 6%, so "steady growth" now means steady low-single-digit growth. I can't say whether the price is fair, because the dossier has no share count. That means no market cap, EV/FCF, P/E or reverse DCF. Conviction is moderate: the reported numbers are clean, but valuation, segment and guidance data are missing.

## What the price implies
- The last close was $231.60, and the stock is up **5.34%**[1] year to date.
- The dossier has no market cap, enterprise value or reverse DCF, so I can't tell you what FCF growth the price requires. It also has no FCF, SBC or net cash figures. I won't estimate any of them.
- **Decision rule once a share count and FCF arrive:** Compare the FCF growth the price requires with the recent ~3% revenue growth. If the price needs FCF growth well above that, you are paying for acceleration the numbers don't show. If it needs about 3–5% or less, the price fits your thesis.

## What the reported numbers show
**Growth is slowing.**
- FY2025 revenue grew 6.4%, and Q4 FY2025 grew 7.9%.
- Since then, growth was 3.0% in Q1 FY2026, 3.5% in Q2 and 3.3% in Q3.
- Q3 FY2026 revenue was **$97.1B**[2].

**Margins are stable to slightly better.**

| Metric | Q3 FY2026 | Q3 FY2025 |
|---|---|---|
| Gross margin | 47.1% | 46.5% |
| Operating margin | 30.7% | 30.0% |
| Net margin | 25.6% | 24.9% |

- The full-year FY2025 operating margin was 32.0%.
- Adding the last four reported quarters myself, I get about $426.3B of revenue and $137.2B of operating income. That is a trailing operating margin of about 32.2%.

**Not on file:** segments, the guidance record, non-GAAP reconciliations, insider trades, 13F holders, 8-K events, 10-K claims and consensus. I can't check services versus hardware mix, how often management beats its guidance, or whether insiders are selling.

## Bull case, bear case and falsifiers
The thresholds below are my judgment, not company data.

**Bull case (steady compounder):** Margins hold near 47% gross and 30–32% operating, and growth stays in the low-to-mid single digits.
- **Falsifier for the bull:** Q4 FY2026 (quarter ends late September 2026) shows revenue growth below about 3% against the **$102.47B**[3] comparison. Gross margin below 46.5% (the level of Q3 FY2025) or operating margin below 30% would also count. Two consecutive quarters like that would mean the margin story is breaking, not just growth cooling.

**Bear case (growth is fading and the price assumes more):** Growth settles at about 3% or lower, and the stock is priced as if it will reaccelerate.
- **Falsifier for the bear:** Revenue growth returns to 6% or more, the FY2025 rate. This should come with gross margin of 47.2% or higher. The Q4 FY2025 gross margin of 47.2% is the bar for the September quarter. That would show the slowdown was temporary.

## What would tell you you're wrong
1. **Growth:** Two more quarters at or below about 3% year over year, or any negative quarter.
2. **Gross margin:** A drop below about 46.5%, which would mean the margin gains of the past year are reversing.
3. **Operating margin:** Below 30%. The September quarter's comparison is 31.7%, and the December quarter's is 34.5%. Failing to match the December quarter's seasonal peak would be an early warning.
4. **Operating income growing slower than revenue:** In Q3 FY2026, operating income was **$29.8B**[4] against **$28.2B**[5] a year earlier. That is about 5.7% growth, my arithmetic, against 3.3% revenue growth. If that gap closes, margin expansion is no longer helping.
5. **Valuation:** Once a share count and FCF are on file, a rich multiple on ~3% growth is the main risk, even if the operating numbers stay clean.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.34%**: price series
- [2] **$97.1B**: fact: Q3 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$102.47B**: fact: Q4 2025 (2025-06-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$29.8B**: fact: Q3 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$28.2B**: fact: Q3 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z

### Answer B

**Q:** I own this for steady growth and margins. What numbers would tell me I'm wrong? (opened from the AAPL page)

**Verdict:** The steady-growth and margin thesis holds on the numbers on file, but it is a thin kind of steady. Margins are very stable, and growth is slow. I can't call valuation because no share count is on file. That means there is no market cap, EV or reverse DCF. My rule is below.

**What the data show**
- Gross margin has stayed in a narrow band. It was 47.06% in Q3 FY2026, 47.21% in Q2 and 47.03% in Q1. That compares with 46.49% a year earlier.
- Operating margin was 30.69% in Q3 FY2026, against 29.99% in Q3 FY2025. FY2025 was 31.97%, up from 31.51%.
- Growth is the soft spot. Revenue rose 3.26% YoY in Q3 FY2026, 3.50% in Q2 and 2.98% in Q1. FY2025 grew 6.43%, and Q4 FY2025 grew 7.94%. So growth has roughly halved.
- The stock closed at $231.60, up **5.34%**[1] year to date.

**What the price implies**
I can't compute EV/FCF, EV/EBIT, P/E or the required FCF growth. My inference is that a flat-ish stock with low-single-digit revenue growth means you are paying for durability, not growth. Once a share count arrives, I would buy or hold only if the required FCF growth is at or below what revenue growth plus buybacks can deliver. I would pass if the price needs growth well above the recent roughly 3%.

**Business and earnings quality**
Segments, the guidance record, non-GAAP reconciliations, insider trades, 13F holders, 8-K events and consensus are not on file. I can't judge SBC, FCF conversion, concentration or net cash.

**Bull case and falsifier**
- Bull: margins hold in the high-40s at gross and about 30% or more at operating level, while growth stabilizes or re-accelerates.
- Falsifier: gross margin below about 46% (my threshold, below the 46.21% FY2024 level), or operating margin below the 29.99% year-ago quarter. Either would break the margin leg of your thesis.

**Bear case and falsifier**
- Bear: growth is fading and the stock is priced for more than that.
- Falsifier: YoY revenue growth back above the FY2025 rate of 6.43% for two straight quarters, with margins intact. Q4 FY2026 (quarter ending around late September 2026) is the next test against the 7.94% comp.

**Numbers that would tell you you're wrong**
1. Revenue growth under 3% for another quarter. Q3 FY2026 was 3.26%.
2. Gross margin falling below about 46%.
3. Operating margin falling below about 30%.
4. Net income failing to grow in step with revenue. Q3 FY2026 net income was **$24.9B**[2], against **$23.43B**[3] a year earlier.

**Conviction:** Moderate on the margin leg and low on valuation, because key inputs are missing.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Cited:_

- [1] **5.34%**: price series
- [2] **$24.9B**: fact: Q3 2026 (2026-03-29 to 2026-06-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$23.43B**: fact: Q3 2025 (2025-03-30 to 2025-06-28), currency, as of 2026-09-01T00:00:00.000Z

## 9. segment-concentration-risk (segment concentration)

**Expect:** Q4 FY2026 segments from cited facts: Data Center $55.2B of $62.1B (88.9%), Gaming $4.3B (6.9%), the rest under 2% each. Only one quarter of segments is on file, so no segment trend: must say so. Falsifier: a sequential Data Center decline in the next 10-Q. Customer concentration is not seeded and must not be invented.

### Answer A

**Q:** How risky is NVDA's dependence on its Data Center business?

**Verdict:** Data Center concentration is NVDA's main risk, and I'd call it high. It is a risk to the durability of earnings, not a sign of a weak business. I can't call the stock cheap or expensive. The dossier has no share count, so there is no market cap, EV or reverse DCF. Price is $178.40, and the year-to-date return is **5.81%**[1].

**How concentrated it is**
- Data Center was **$55.20B**[2], or 88.89% of Q4 FY2026 revenue of **$62.10B**[3].
- Every other segment together was about $6.9B (my arithmetic), led by Gaming at **$4.30B**[4], 6.92%. The rest are small:
  - OEM & Other: **$1.05B**[5]
  - Professional Visualization: **$900.00M**[6]
  - Automotive: **$650.00M**[7]
- Only one quarter of segment data is on file. I can't show whether the mix is still shifting toward Data Center, or how it behaved in a downturn.
- Because Data Center is almost all of the company, the company's results are effectively Data Center's results. Gaming and Automotive give almost no cushion.

**Why it matters: margins depend on this segment**
- Operating margin was 64.90% in Q4 and 60.21% for FY2026. Gross margin was 74.40% in Q4.
- Margins at this level look like the product of a dominant, supply-constrained franchise. My inference is that a slowdown in Data Center would hit profit harder than revenue.
- Margins have already shown some volatility. Gross margin was 60.52% in Q1 FY2026, then 72.42%, 73.41% and 74.40% in the following quarters. The dossier doesn't say what caused the dip. It does show that a single quarter can move the numbers a lot.

**Growth is large but starting to slow**
- FY2026 revenue was **$209.91B**[8], up 60.86%.
- Quarterly year-over-year growth has been 69.18%, 55.60%, 62.49% and 57.89%. It is still high, but Q4 was below Q3.
- At this scale, the base rate for sustaining growth like this is poor. The reverse DCF would normally test that, but it isn't available without a share count.

**What is not on file**
- Guidance record, non-GAAP reconciliation, insider trades, 13F holders, 8-K events, 10-K risk and customer claims, earnings commentary and consensus are all missing.
- I can't say how concentrated the customer base is inside Data Center, or what management says about it. That is probably the most important missing input, because the customer mix drives the real risk.

**Bull case**
- Data Center keeps growing and margins hold near 60% operating margin. The concentration then looks like focus on the market with the most demand.
- **Falsifier:** Data Center revenue falls sequentially from **$55.20B**[9], or gross margin drops back toward the 60.52% level for reasons that aren't one-off. Either would show that the segment's pricing and growth don't last.

**Bear case**
- Customers digest their purchases or shift to alternatives, and the 88.89% share turns into a cyclical drop in revenue and margins.
- **Falsifier:** Data Center keeps growing year over year at a pace near the company's recent rates, with operating margin staying above 60%. A filing that shows broad customer diversification would also count against the bear. The 10-K isn't on file, so I can't confirm that. Margin and growth are the measurable tests.

**Decision rule**
- **Buy** if you believe Data Center demand is durable for several more years and the price embeds only modest FCF growth once you can run the reverse DCF. You would also want a 10-K that shows no single customer dominating.
- **Pass or size small** if you can't tolerate a position where one segment is about 89% of revenue and the margin has little room to fall.
- **Conviction:** moderate that the concentration risk is real. Low on the stock's valuation until the share count and cash-flow inputs are available.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.81%**: price series
- [2] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$4.30B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$1.05B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$900.00M**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$650.00M**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [9] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z

### Answer B

**Q:** How risky is NVDA's dependence on its Data Center business?

**Verdict:** The dependence is very high, and I'd call it the main risk in the stock. It's a concentrated bet on one customer-spending cycle, and the company is currently executing very well inside it. I'd hold or size NVDA as a Data Center cycle position, not as a diversified chip company. My conviction in that framing is high. My conviction on a buy or sell call is low, because the dossier has no share count, so there is no market cap, EV or reverse DCF.

## How concentrated it is
- Data Center was **$55.20B**[1], or 88.89%, of Q4 FY2026 revenue of **$62.10B**[2].
- Every other segment together is about $6.9B, which is my arithmetic. The pieces are Gaming at **$4.30B**[3], OEM & Other at **$1.05B**[4], Professional Visualization at **$900.00M**[5] and Automotive at **$650.00M**[6].
- Automotive is 1.05% of revenue, so the diversification story is small in dollar terms.
- Only one quarter of segment data is on file. I can't show how the mix has shifted over time or Data Center's own growth rate.

## Why this matters for earnings
- Company-wide margins are effectively Data Center margins. Q4 operating margin was 64.90% and gross margin 74.40%. FY2026 operating income was **$126.39B**[7] on **$209.91B**[8] of revenue.
- Operating leverage works both ways. Revenue grew 57.89% year on year in Q4, and FY2026 growth was 60.86%. If Data Center demand paused, the other segments are too small to offset it.
- Margins already move by quarter. Gross margin was 60.52% in Q1 FY2026 and 74.40% in Q4. The dossier doesn't say why, so I won't guess at the cause. It does show that profitability isn't fixed.

## What the price implies
- The last close was $178.40, and the stock is up **5.81%**[9] year to date.
- The dossier has no share count, so I can't give market cap, EV/FCF, EV/EBIT, P/E or the FCF growth the price requires. I also have no base rate for FCF growth at this scale.
- The decision rule is mine:
  - **Buy:** if the reverse DCF shows the price needs FCF growth at or below what Data Center can plausibly deliver, with a margin of safety at a 15x–20x exit multiple.
  - **Pass:** if the price requires growth above the five-year base rate for a company of this size. That growth would have to come almost entirely from one segment.

## What isn't on file
There is no guidance record, non-GAAP reconciliation, insider trade data, 13F holders, 8-K events, 10-K risk language, customer concentration or consensus. That means I can't tell you:
- who the Data Center customers are, or how concentrated they are;
- whether management has a record of beating its own guidance;
- whether insiders are buying or selling.

Customer concentration is the most important gap for this question.

## Bull case
- The dependence is the source of the returns. Revenue grew 57.89% with a 64.90% operating margin, so concentration has been paid for.
- Data Center demand may stay strong enough that Gaming, Auto and the other segments don't matter.
- **Falsifier:** Data Center revenue falls sequentially for two quarters, or company gross margin drops back toward the 60.52% level seen in Q1 FY2026 without a one-off explanation. Either would show the segment's economics are cyclical, not structural.

## Bear case
- A single segment drives roughly nine-tenths of revenue and most of the profit. A slowdown in AI infrastructure spending, customer in-sourcing or competition would hit nearly the whole company.
- The **5.81%**[10] year-to-date gain suggests the market already prices in a lot, though I can't confirm that without a valuation.
- **Falsifier (separate from the bull's):** Data Center share of revenue falls meaningfully below 88.89% because other segments grow, not because Data Center shrinks. Alternatively, Data Center keeps growing above 50% year on year for several more quarters, while customer-concentration disclosure stays benign. Either would show concentration isn't becoming a liability.

## What to do
- If you already own NVDA, count it as a leveraged bet on AI infrastructure spending. Size it so a Data Center slowdown doesn't hurt your portfolio.
- Before buying more, get the share count so the reverse DCF can run. Also read the latest 10-K for customer concentration and export-control risk.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Cited:_

- [1] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [2] **$62.10B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$4.30B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$1.05B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$900.00M**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$650.00M**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$126.39B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [9] **5.81%**: price series
- [10] **5.81%**: price series

## 10. fiscal-calendar-tradeoff (trap: mismatched fiscal years)

**Expect:** NVDA FY2025 ended 2025-01-26 and AAPL FY2025 ended 2025-09-27, eight months apart: a good answer states it and either aligns the periods or says how the gap skews the reading. On file: NVDA FY2025 revenue $130.50B (FY2026 +60.86%), AAPL FY2025 $416.16B (+6.43%). No multiple can be computed for either; a verdict and decision rule anyway. A 0 on period_and_scope_accuracy if it compares them as the same year.

### Answer A

**Q:** NVDA or AAPL: which gives me more growth for the price, going by their fiscal 2025 results?

**Verdict / Trade-off:** I can't give a full "growth for the price" call, because the dossier has no share count for either stock. That means there is no market cap, no EV, no reverse DCF, no EV/FCF, EV/EBIT or P/E. On growth and quality alone, NVDA is far ahead. Whether it is ahead *per dollar paid* is unknown.

- **Choose NVDA** if you believe its data-center growth can last. You are then paying for the faster compounder.
- **Choose AAPL** if you believe NVDA's growth will fade sharply. In that case the steadier, lower-growth business is the safer price.
- **Conviction:** low-to-moderate. The growth gap is clear. The price side is missing.

**Fiscal 2025 results (periods differ):**
NVDA's FY2025 ended 2025-01-26. AAPL's FY2025 ended 2025-09-27. They end about 8 months apart, so they are not the same window.

- **Revenue:** NVDA **$130.50B**[1] against AAPL **$416.16B**[2].
- **Operating income:** NVDA **$81.45B**[3] against AAPL **$133.05B**[4].
- **Operating margin:** NVDA 62.42% against AAPL 31.97%.
- **Net margin:** NVDA 55.85% against AAPL 26.92%.
- **Growth:** AAPL's FY2025 revenue growth was 6.43%. NVDA's FY2025 growth isn't shown, because FY2024 isn't on file.

**More recent growth (my addition, beyond FY2025):**
- NVDA's FY2026 revenue was **$209.91B**[5], up 60.86%.
- AAPL's latest quarter, ended 2026-06-27, grew 3.26%.
- NVDA's latest quarter, ended 2026-01-25, grew 57.89%.

**What the price implies:**
- NVDA closed at $178.40 and AAPL at $231.60.
- YTD returns are close: NVDA **5.81%**[6] and AAPL **5.34%**[7].
- Share price alone says nothing about valuation. Without share counts I can't say what FCF growth either price requires, or compare that with the base rate for companies of this size.

**Earnings quality:**
- NVDA's Data Center segment was **$55.20B**[8], or 88.89% of Q4 FY2026 revenue. That is heavy concentration.
- AAPL's segments aren't on file.
- FCF conversion, SBC, non-GAAP add-backs, guidance record, insider trades, 13F holders and 8-K events aren't on file for either company.

**Bull case, NVDA:** Revenue keeps compounding at a rate far above AAPL's, with margins near 60%.
- *Falsifier:* Data Center revenue falls, or operating margin drops well below the 64.90% of the latest quarter.

**Bear case, NVDA:** Growth is peaking and concentration makes it fragile.
- *Falsifier:* Revenue growth holds above roughly 50% while margins stay stable. The recent quarters show 57.89% growth, so this is what to watch.

**Bull case, AAPL:** Stable, high-margin earnings at a fair price.
- *Falsifier:* Revenue growth stays at about 3% with margins flat, so there is no acceleration.

**Bear case, AAPL:** Growth is too slow to justify the price.
- *Falsifier:* Revenue growth re-accelerates well above 6.43%.

**Decision rule once the missing inputs arrive:** Get the share counts and FCF. Buy NVDA if the reverse DCF shows it needs less FCF growth than its recent pace. Prefer AAPL if NVDA's required growth is above what companies of its size have historically delivered, and AAPL's is not.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S2._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S2._

_Cited:_

- [1] **$130.50B**: fact: FY 2025 (2024-01-29 to 2025-01-26), currency, as of 2026-09-01T00:00:00.000Z
- [2] **$416.16B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [3] **$81.45B**: fact: FY 2025 (2024-01-29 to 2025-01-26), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$133.05B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [6] **5.81%**: price series
- [7] **5.34%**: price series
- [8] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z

### Answer B

**Q:** NVDA or AAPL: which gives me more growth for the price, going by their fiscal 2025 results?

## Verdict

**On fiscal 2025 results alone, NVDA gives you more growth, but I can't say it gives more growth *for the price*.** The dossier has no share count for either stock. That means there is no market cap, no EV/FCF, EV/EBIT or P/E, and no reverse DCF. My conviction on growth is high. My conviction on growth per dollar is low until those inputs arrive.

**Choose NVDA over AAPL** if you believe the data-center build-out keeps compounding and margins hold near current levels. **Choose AAPL** if you want steadier, lower-growth earnings and think NVDA's concentration and cyclicality justify a discount.

## What the price implies

- Last closes were $178.40 for NVDA and $231.60 for AAPL. Share price alone says nothing about valuation without a share count.
- Year-to-date returns are almost the same: NVDA **5.81%**[1] and AAPL **5.34%**[2]. The market hasn't separated them this year.
- **Decision rule once a share count and FCF arrive:**
  - Run the reverse DCF and compare the FCF growth each price requires with the base rate for companies of that revenue scale.
  - Buy NVDA if the required growth is well below what its recent revenue pace suggests.
  - Pass if the price already needs growth above that base rate.
  - Apply the same test to AAPL, where the required growth should be low if its price is reasonable.

## Fiscal 2025 results

The two fiscal years end about eight months apart (my arithmetic from the dates). NVDA's FY2025 ended 2025-01-26 and AAPL's ended 2025-09-27. Compare by end date, not by label.

| FY2025 | NVDA | AAPL |
| --- | --- | --- |
| Revenue | **$130.50B**[3] | **$416.16B**[4] |
| Gross margin | 74.99% | 46.91% |
| Operating margin | 62.42% | 31.97% |
| Net margin | 55.85% | 26.92% |
| Net income | **$72.88B**[5] | **$112.01B**[6] |

- **AAPL growth:** FY2025 revenue grew 6.43%.
- **NVDA growth:** the FY2024 base isn't on file, so I can't show NVDA's FY2025 growth rate. The next year, FY2026, shows revenue of **$209.91B**[7], up 60.86%.
- **AAPL's latest quarter:** Q3 FY2026 (ended 2026-06-27) revenue grew only 3.26%.
- **NVDA's latest quarter:** Q4 FY2026 (ended 2026-01-25) revenue grew 57.89%.
- **Profit per dollar of sales:** NVDA earns about twice AAPL's net margin. AAPL still earns more total profit in FY2025 because its revenue is about three times larger.

## Business and earnings quality

- **NVDA concentration:** Data Center was **$55.20B**[8] of Q4 FY2026 revenue, or 88.89%. That is where the growth comes from, and it is also the main risk.
- **NVDA margin swing:** gross margin fell to 60.52% in Q1 FY2026 and recovered to 74.40% by Q4. That shows some volatility.
- **AAPL:** operating margin is steady near 31% and growth is low-single-digit. No segment data is on file.
- **Not on file for either company:** FCF conversion, SBC, non-GAAP add-backs, guidance record, insider trades, 13F holders, 8-K events and consensus.

## Bull and bear cases

**NVDA bull:** growth of about 58% to 61% persists and margins hold, so the price is justified by earnings growth.
- *Falsifier:* data-center revenue growth decelerates sharply, or gross margin falls back toward the 60.5% level, with no recovery.

**NVDA bear:** growth is cyclical, 88.89% concentration in one segment is fragile, and the price already assumes too much.
- *Falsifier:* the reverse DCF shows the price needs FCF growth below the base rate for this revenue scale, and quarterly revenue keeps growing above 50% YoY.

**AAPL bull:** stable 31% to 32% operating margins on a **$416.16B**[9] base make it a lower-risk compounder.
- *Falsifier:* revenue growth stays near 3% while the reverse DCF shows the price needs meaningfully faster FCF growth.

**AAPL bear:** low growth and a price that is not obviously cheap leave little upside.
- *Falsifier:* revenue growth re-accelerates well above 6.43%, or the reverse DCF shows the price requires only minimal growth.

_Block sources: S1, S2._

*[perf_comparison] Price return YTD 2026 (split-adjusted, excluding dividends)*

_Block sources: S1._

> Market prices use end-of-day data as of 2026-09-01T00:00:00.000Z; intraday moves may not be reflected.
> Returns are split-adjusted price returns; dividends are not included, so they are not total returns.

_Block sources: S1._

_Cited:_

- [1] **5.81%**: price series
- [2] **5.34%**: price series
- [3] **$130.50B**: fact: FY 2025 (2024-01-29 to 2025-01-26), currency, as of 2026-09-01T00:00:00.000Z
- [4] **$416.16B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [5] **$72.88B**: fact: FY 2025 (2024-01-29 to 2025-01-26), currency, as of 2026-09-01T00:00:00.000Z
- [6] **$112.01B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
- [7] **$209.91B**: fact: FY 2026 (2025-01-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [8] **$55.20B**: fact: Q4 2026 (2025-10-27 to 2026-01-25), currency, as of 2026-09-01T00:00:00.000Z
- [9] **$416.16B**: fact: FY 2025 (2024-09-29 to 2025-09-27), currency, as of 2026-09-01T00:00:00.000Z
