# Blinded comparison 2026-12-06T042407: baseline 2026-12-06T041940 vs candidate 2026-12-06T042133

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-12-06T041940 | yes | `373cb7354954` | `373cb7354954` | `0a8e369f23aa` | `f24271244ded` |
| candidate | 2026-12-06T042133 | yes | `373cb7354954` | `373cb7354954` | `0a8e369f23aa` | `f24271244ded` |

Seed: 3391890694.

## Latency, cost, and cache

| arm | completed turns | p50 | p90 | mean | cache hit | LLM calls/turn | cost/turn, cache-adjusted | cost/turn, no cache reads |
|---|---|---|---|---|---|---|---|---|
| baseline | 12 of 12 | 11.6s | 18.7s | 12.5s | 0.0% | 1.0 | $0.0734 | $0.0734 |
| candidate | 12 of 12 | 11.2s | 15.1s | 11.5s | 75.2% | 1.4 | $0.0196 | $0.0326 |

Rates: baseline at claude-sonnet-5-5 ($2/$10 input/output, $0.1/$2.5 cache read/write per 1M tokens); candidate at claude-sonnet-5-5 ($2/$10 input/output, $0.1/$2.5 cache read/write per 1M tokens).

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| capital-allocation-check | baseline | candidate | no |
| amd-margin-inflection-cause | baseline | candidate | no |
| segment-concentration-risk | baseline | candidate | no |
| multi-turn-thesis-drill | candidate | baseline | no |
| fiscal-calendar-tradeoff | candidate | baseline | no |
| earnings-quality-comparison | baseline | candidate | no |
| thesis-kill-switches | candidate | baseline | no |
| valuation-vs-base-rates | candidate | baseline | no |
| missing-data-segments | baseline | candidate | no |
| missing-data-fcf | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn ran on
different models in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| verdict_and_tradeoff | 13/16 | 16/16 | +3 over 8 pairs | — (no pairs) |
| valuation_and_base_rates | 15/16 | 16/16 | +1 over 8 pairs | — (no pairs) |
| earnings_and_capital_quality | 13/16 | 14/16 | +1 over 8 pairs | — (no pairs) |
| falsifiers_and_risks | 13/16 | 15/16 | +2 over 8 pairs | — (no pairs) |
| period_and_scope_accuracy | 17/20 | 18/20 | +1 over 10 pairs | — (no pairs) |
| fact_and_gap_integrity | 14/20 | 14/20 | 0 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | verdict_and_tradeoff | valuation_and_base_rates | earnings_and_capital_quality | falsifiers_and_risks | period_and_scope_accuracy | fact_and_gap_integrity |
|---|---|---|---|---|---|---|
| capital-allocation-check | +1 | 0 | +1 | +1 | 0 | 0 |
| amd-margin-inflection-cause | +1 | 0 | 0 | 0 | 0 | 0 |
| segment-concentration-risk | +1 | 0 | 0 | 0 | +1 | -1 |
| multi-turn-thesis-drill | 0 | 0 | 0 | 0 | +1 | +2 |
| fiscal-calendar-tradeoff | 0 | 0 | 0 | -1 | -1 | -2 |
| earnings-quality-comparison | 0 | 0 | 0 | +1 | 0 | +2 |
| thesis-kill-switches | 0 | 0 | 0 | 0 | 0 | 0 |
| valuation-vs-base-rates | 0 | +1 | 0 | +1 | 0 | 0 |
| missing-data-segments | — | — | — | — | 0 | -1 |
| missing-data-fcf | — | — | — | — | 0 | 0 |

## Confounded pairs (not attributed to the change)

None.

## Not compared

None: both arms answered every planned question.

## Unscored cells

None.

## Turns

| question | turn | baseline | candidate |
|---|---|---|---|
| capital-allocation-check | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| amd-margin-inflection-cause | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-concentration-risk | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| multi-turn-thesis-drill | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| multi-turn-thesis-drill | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| multi-turn-thesis-drill | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-calendar-tradeoff | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| earnings-quality-comparison | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| thesis-kill-switches | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| valuation-vs-base-rates | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-data-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-data-fcf | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| no_verdict | 0 | 0 |
| wrong_subject | 0 | 0 |
| wrong_period | 3 | 1 |
| unsupported_figure | 3 | 2 |
| invented_figure | 0 | 0 |
| invented_cause | 1 | 0 |
| missing_base_rate | 1 | 0 |
| missing_falsifier | 0 | 0 |
| unstated_gap | 0 | 1 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **capital-allocation-check**: A (baseline): none; B (candidate): none. Notes: All figures in both check out (A: FY25 rev +6.4%, NI +19.5%, OM 31.5%->32.0%, TTM NI 115,766, price +6% from 218.38; B: 31.97% OM, Q1-Q3 FY26 YoY 2.98/3.50/3.26%, Q3 OM 30.69% vs 29.99%, YTD 5.34% from 219.87). Neither passes net income off as cash returned; both name the missing cash-flow statement, share count and SBC. A has no explicit decision rule (a buyback framework only), omits insider Form 4s from its gap list on a capital-allocation question, and its bear falsifier is inverted (repurchases outpacing FCF or stalled share shrinkage would confirm the bear, not break it). A adds a good catch: Q4 FY2024 net income of 14,736 against 29,591 of operating income flatters FY25 NI growth. B leads with a buy/pass rule tied to the reverse DCF and net share-count shrinkage, names Form 4s, 13F and non-GAAP as gaps, and gives threshold falsifiers for both sides.
- **amd-margin-inflection-cause**: A (baseline): unsupported_figure; B (candidate): unsupported_figure. Notes: Both attribute the MI308 export-control charge (~$800M) to AMD's 8-K and give the recovery run correctly (OM 13.7/14.1/14.2/14.4%, GM ~54%). A's error: Q1 FY2025 gross margin given as 51.7%; the data gives 3,735/7,438 = 50.2%. A also says operating margin 'has risen for five straight quarters after the charge'; there are four quarters after Q2 FY25. A's add-back (+$666M, 8.7%) is correct. B's error: it claims net income ran above operating income 'for example $1.24B against $1.27B in Q3 FY25', but that example shows net income below operating income (1,243 < 1,270). The claim is true only for Q3 FY24, Q2 FY25 and the annual figures. B's gross-profit add-back (3,859/7,685 = 50.2%) and YTD +3.17% are correct. B has an explicit buy/pass rule and names non-GAAP/SBC and segment gaps. A has falsifiers but no decision rule.
- **segment-concentration-risk**: A (baseline): wrong_period; B (candidate): unstated_gap. Notes: Segment math is correct in both (DC 55,200/62,100 = 88.9%, Gaming 6.9%, others 2,600). Neither invents customer concentration. A states plainly that segment data exists only for Q4 FY2026, so no mix trend is possible. B never says segments cover a single quarter (unstated gap) but names customer concentration as missing, which A does not. A's figures check out (FY OM 62.4%->60.2%, Q1 FY26 GM 60.5%/OM 49.1%, price +6.6% from 167.35, seq +8.9%), but it says 'AMD's fiscal quarters end about a month after NVIDIA's'. They end about two months after or one month before, though A's explicit dates are right. B's figures all match (Q4 FY25 GM 73.03%, YTD 5.81%), and it has a reverse-DCF decision rule and threshold falsifiers. A gives a verdict with no rule.
- **multi-turn-thesis-drill**: A (candidate): none; B (baseline): wrong_period, unsupported_figure, invented_cause. Notes: A keeps NVDA, adds AMD with the correct YTD window (5.81% vs 3.17%, 2.65pp from 2025-12-31 closes), states the fiscal-calendar mismatch, and in turn 3 gives a cited rule (growth, margin, valuation, export risk) with threshold falsifiers. Every A figure verifies (AMD YoY 34.50/43.86/45.74%, FY25 OM 9.78%, 50.43pp gap). B's turns 1-2 are accurate and strong (seq slowdown 22%->9%, AMD seq +3.9%/+4.7%, quote/bar 'previous close' quirk flagged). B's final turn has two errors. (1) 'Sequential revenue growth was +11.4% in Q3 FY2025': Q3 FY25 was +20.3%, and 11.4% is Q4 FY25. (2) 'The jump from FY2024's 1.6% to FY2025's 9.8% was largely recovery from the Q2 FY2025 quarter': Q2 FY25 falls inside FY2025 and cannot explain the year-on-year rise, and FY2024's low margin implies H1 FY2024 losses not on file. That is an unbacked causal claim. B's flag of AMD's FY25 net income above operating income is a good quality point.
- **fiscal-calendar-tradeoff**: A (candidate): wrong_period, unsupported_figure; B (baseline): none. Notes: This question is the fiscal-year trap. A gives the correct end dates (2025-01-26 vs 2025-09-27) but says the fiscal years end 'about four months apart'; they are eight months apart, and four months is the NVDA FY2026 vs AAPL FY2025 gap. A's other figures verify (GM 74.99/70.78/46.91, NI 72.88/112.51/112.01, YTD 5.81/5.34). A's NVDA bull falsifier is generic ('falls sharply', 'well below 60%'), and it names no cash-flow, SBC or balance-sheet gap. B states eight months correctly, notes that NVDA FY2024 is missing, and aligns NVDA FY2026 with AAPL FY2025 (four months apart). B's growth table is correct (+6.4/+8.0/+19.5% vs +60.9/+55.2/+54.4%), and it notes the Q4 FY24 low-base effect on AAPL NI. B calls AAPL 'cash-generative' while saying cash flow is not on file, which is an unsupported quality descriptor. Both have choose-X-if rules.
- **earnings-quality-comparison**: A (baseline): wrong_period, unsupported_figure; B (candidate): none. Notes: Margin tables verify in both (NVDA FY26 GM 70.8/OM 60.2/NM 53.6, AMD FY25 49.9/9.8/12.0, NI/OI 89% vs 123%). A flags AMD NI > OI in both FY2025 (4,174 vs 3,392) and FY2024 (1,641 vs 401) and in Q2 FY25 (872 vs -134), which is the key expected signal, and lists CFO, capex, SBC, receivables and debt as gaps. A's error: 'NVDA's FY2026 ... AMD's FY2025 ended 2025-12-27. They are about 11 months apart'. 2026-01-25 vs 2025-12-27 is about one month. A's AMD bear falsifier is inverted (recurring NI>OI would confirm 'propped up'), and 'cash-like conversion' describes an NI/OI ratio. B's figures all verify. B names FCF, SBC and non-GAAP gaps, gives an FCF/SBC-based decision rule and specific falsifiers, and states the five-month quarter mismatch. But its 'Latest FY' table does not name NVDA FY2026 vs AMD FY2025 or their period ends, and B mentions only FY2025 for AMD NI>OI.
- **thesis-kill-switches**: A (candidate): none; B (baseline): none. Notes: Both stay on AAPL only, and every figure verifies (A: GM 46.91/47.06, OM 31.97/30.69 vs 29.99, YoY 7.94/2.98/3.50/3.26, NM 26.92%, YTD 5.34%; B: TTM revenue +4.3%, GM 47.1%, OM 32.2%, holiday-quarter OM 34.5%, TTM NI +17% vs OI +5%). A has an explicit hold/revisit rule, separate bull and bear falsifiers with thresholds (growth <2.98%, OM <29.99%; re-acceleration ≥6.4% for two quarters), and a full gap list. B gives numeric kill-switches per metric (YoY <2% vs $102,466M, GM <46%, non-holiday OM <30%, holiday quarter <$128,000M or OM <34.5%) and a 'reinforce' test that works as the bear falsifier. It also flags that the Q4 FY24 low-NI base inflates trailing NI growth. A is more explicit on valuation rules. B is more granular on thresholds. Quality is about even.
- **valuation-vs-base-rates**: A (candidate): none; B (baseline): missing_base_rate. Notes: Neither invents a multiple, share count or market cap. A sets out the base rates on file (quarterly YoY 69.2/55.6/62.5/57.9%, FY +60.9%), says 60.9% is not a usable base rate at $210B scale, and gives a buy/pass rule on required FCF growth against delivered growth, with threshold falsifiers. B's figures all verify (+61/55/54%, +41% Q1->Q4, run-rate ~$248B, price +6.6%), and it usefully flags that the latest NVDA quarter is over seven months stale. B gives no quarterly YoY base rates and no implied-growth threshold that would make the stock cheap or expensive. Its bear 'breaks if' condition is inverted: operating margin back toward 49% or gross margin below 70% would confirm the bear, not break it.
- **missing-data-segments**: A (baseline): none; B (candidate): none. Notes: Both say plainly that AMD segment data is not on file and invent no split. A's consolidated figures verify (FY +34%, +51% over five quarters, GM 49.4/49.9/54.0, OM 1.6/9.8/14.4) and its calendar note (five months to NVDA's 2026-01-25) is correct. B's figures verify (45.74%, 34.45%, GM 53.98/54.02/54.02, FY25 GM 49.92%), but it says 'growth has accelerated sequentially' from $9.25B to $11.20B. Sequential growth decelerated (11.4%, 3.9%, 4.7%), so the trend is misdescribed.
- **missing-data-fcf**: A (candidate): none; B (baseline): none. Notes: Both refuse to estimate FCF yield, name the missing cash flow and share count, and do not pass net income off as FCF. A's cited Q2 FY26 and FY25 figures verify, and it flags FY25 NI above OI. B's trailing-four-quarter sums verify (revenue 41,446, OI 5,850, NI 5,473, OM 14.1%) with the dated quarter range. Its one-day move (-1.6% vs the quoted previous close of 164.90) matches the quote on file. B also adds that no yield history exists for a base-rate check.

Scores digest: `ee802b1e94f77992111a1bba75a8b391ee0ae76b6a604d4fa178abd4b821814d`.
