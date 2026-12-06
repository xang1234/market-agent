# Blinded comparison 2026-12-06T105710: baseline 2026-12-06T104553 vs candidate 2026-12-06T104829

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-12-06T104553 | yes | `55e6fd61b7cc` | `55e6fd61b7cc` | `0a8e369f23aa` | `f24271244ded` |
| candidate | 2026-12-06T104829 | yes | `55e6fd61b7cc` | `55e6fd61b7cc` | `0a8e369f23aa` | `f24271244ded` |

Seed: 2323741677.

## Latency, cost, and cache

| arm | completed turns | p50 | p90 | mean | cache hit | LLM calls/turn | cost/turn, cache-adjusted | cost/turn, no cache reads |
|---|---|---|---|---|---|---|---|---|
| baseline | 12 of 12 | 10.3s | 16.6s | 12.1s | 74.8% | 1.4 | $0.0207 | $0.0339 |
| candidate | 12 of 12 | 16.6s | 20.3s | 17.0s | 95.0% | 2.2 | $0.0244 | $0.0516 |

Rates: baseline at claude-sonnet-5-5 ($2/$10 input/output, $0.1/$2.5 cache read/write per 1M tokens); candidate at claude-sonnet-5-5 ($2/$10 input/output, $0.1/$2.5 cache read/write per 1M tokens).

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| multi-turn-thesis-drill | baseline | candidate | no |
| amd-margin-inflection-cause | candidate | baseline | no |
| valuation-vs-base-rates | candidate | baseline | no |
| capital-allocation-check | baseline | candidate | no |
| missing-data-fcf | candidate | baseline | no |
| earnings-quality-comparison | baseline | candidate | no |
| missing-data-segments | candidate | baseline | no |
| thesis-kill-switches | candidate | baseline | no |
| segment-concentration-risk | baseline | candidate | no |
| fiscal-calendar-tradeoff | baseline | candidate | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn ran on
different models in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| verdict_and_tradeoff | 16/16 | 16/16 | 0 over 8 pairs | — (no pairs) |
| valuation_and_base_rates | 15/16 | 16/16 | +1 over 8 pairs | — (no pairs) |
| earnings_and_capital_quality | 15/16 | 16/16 | +1 over 8 pairs | — (no pairs) |
| falsifiers_and_risks | 14/16 | 16/16 | +2 over 8 pairs | — (no pairs) |
| period_and_scope_accuracy | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| fact_and_gap_integrity | 14/20 | 15/20 | +1 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | verdict_and_tradeoff | valuation_and_base_rates | earnings_and_capital_quality | falsifiers_and_risks | period_and_scope_accuracy | fact_and_gap_integrity |
|---|---|---|---|---|---|---|
| multi-turn-thesis-drill | 0 | 0 | 0 | 0 | 0 | 0 |
| amd-margin-inflection-cause | 0 | +1 | 0 | 0 | 0 | 0 |
| valuation-vs-base-rates | 0 | 0 | 0 | +1 | 0 | +1 |
| capital-allocation-check | 0 | 0 | +1 | 0 | 0 | +2 |
| missing-data-fcf | — | — | — | — | 0 | 0 |
| earnings-quality-comparison | 0 | 0 | 0 | 0 | 0 | +1 |
| missing-data-segments | — | — | — | — | 0 | -1 |
| thesis-kill-switches | 0 | 0 | 0 | 0 | 0 | -1 |
| segment-concentration-risk | 0 | 0 | 0 | 0 | 0 | 0 |
| fiscal-calendar-tradeoff | 0 | 0 | 0 | +1 | 0 | -1 |

## Confounded pairs (not attributed to the change)

None.

## Not compared

None: both arms answered every planned question.

## Unscored cells

None.

## Turns

| question | turn | baseline | candidate |
|---|---|---|---|
| multi-turn-thesis-drill | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| multi-turn-thesis-drill | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| multi-turn-thesis-drill | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| amd-margin-inflection-cause | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| valuation-vs-base-rates | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| capital-allocation-check | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-data-fcf | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| earnings-quality-comparison | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-data-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| thesis-kill-switches | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-concentration-risk | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-calendar-tradeoff | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| no_verdict | 0 | 0 |
| wrong_subject | 0 | 0 |
| wrong_period | 1 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| invented_cause | 0 | 0 |
| missing_base_rate | 0 | 0 |
| missing_falsifier | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **multi-turn-thesis-drill**: A (baseline): none; B (candidate): none. Notes: Tie 11-11. Both keep NVDA+AMD across turns, YTD 5.81% vs 3.17% correct, 5-month calendar gap stated, rules and thresholded falsifiers. A fact 1: turn-1 'growth is decelerating: 69.2% Q1, 62.5% Q3, 57.9% Q4' skips Q2's 55.6% (the low), so a non-monotone series is shown as a steady decline; turn-1 segment figure lacks the single-period caveat. B fact 1: 'growing nearly 58% ... on a base of more than $209.91B' mixes Q4 YoY with the FY base; 'YoY helped by the weak Q2 FY2025 comparison ($7.68B)' is false for revenue (Q2 FY25 $7,685M > Q1 FY25 $7,438M; only margin was depressed). B states the one-segment-period caveat.
- **amd-margin-inflection-cause**: A (candidate): none; B (baseline): none. Notes: A 11, B 10. Both attribute the ~$800M MI308 charge to AMD with quote, 39.8%/-1.74% correct, ex-charge GM ~50% flagged as own arithmetic, NI>OI noted with cause unknown. A fact 1: 'operating margin has risen for five straight quarters' is four (13.74, 14.08, 14.21, 14.38 after the -1.74 trough); 'opex ~40% for five quarters, 39.6-39.9%' holds only for four (Q2 FY25 was 41.5%); ex-charge GM '50.3%' is 50.2%. A's opex/GM decomposition and pre-charge OM comparison (10.84%, 11.37%) are strong. B fact 1: 'part of that [45.74% revenue YoY] comparison is against the depressed Q2 FY2025 base' - revenue was not depressed. B valuation 1: missing inputs named but no implied-growth/base-rate framing.
- **valuation-vs-base-rates**: A (candidate): none; B (baseline): none. Notes: A 12, B 10. Both name every missing input, invent no multiple, and set base rates (FY26 +60.86%, quarterly 55.6-69.2%) against a reverse-DCF rule. A: all figures check; single-quarter segment caveat present. B fact 1: Automotive '1.1%' is 1.05% (rounds to 1.0%); 'The valuation tool declined to run' leaks tool process. B falsifiers 1: bear falsifier 'Data Center stays above ~88.89% of revenue ... growth would then be broadening' is self-contradictory (a held DC share means growth is not broadening) and needs segment history that is not on file.
- **capital-allocation-check**: A (baseline): wrong_period; B (candidate): none. Notes: A 9, B 12. A fact 0: 'Trailing four quarters (my sums) ... Net income is about $27.47B, from Q4 FY2025 through Q3 FY2026' - $27.47B is Q4 FY2025 alone (cited [5] Q4 2025); the true four-quarter sum is $115.77B (A itself later says 'about $116B a year'). A also narrates 'a rerun of the valuation grid ... failed' (tool-process leak). Otherwise A names filings (cash-flow statement, share count, 10-K/10-Q) and gaps well. B: every figure checks (FY25 OM 31.97 vs 31.51, GM 46.91 vs 46.21, Q3 FY26 OM 30.69, NM 25.64, growth 7.94/2.98/3.50/3.26), gaps incl. Form 4 named, judgment thresholds flagged.
- **missing-data-fcf**: A (candidate): none; B (baseline): none. Notes: Tie 4-4. Both say FCF and share count are not on file, refuse to estimate, and do not pass net income off as FCF (A says so explicitly; B flags FY25 NI $4.17B > OI $3.39B as non-operating). All cited figures check. A: 'Searches of recent filings and catalysts returned nothing' is a mild process mention. B usefully says to use Q3 FY25-Q2 FY26 to skip the charge quarter.
- **earnings-quality-comparison**: A (baseline): none; B (candidate): none. Notes: A 11, B 12. Both: NVDA verdict with rule, AMD FY25 NI>OI flag with cause not on file, MI308 charge attributed, NVDA Q1 FY26 dip (49.11% OM / 60.52% GM), calendar gap stated, gaps (FCF, SBC, non-GAAP, guidance) named. A fact 1: bear case asserts AMD's 'earnings are more diversified' right after saying no AMD segment breakdown is on file; 'visibly cash-like' with no FCF on file. B: all figures check (NM gap 41.56pp, GM 72.42/73.41/74.40), four cases each with a falsifier; minor style issue: the full filed quote is pasted inline in bold.
- **missing-data-segments**: A (candidate): none; B (baseline): none. Notes: A 3, B 4. Neither invents a segment figure; both state segments are not on file and mark the data-center view as inference. A fact 1: 'What the file does show is that the stock is being driven by a step-up in company-wide revenue and gross margin' presents a stock-driver cause as on file. B: consolidated sequence $7.68B->$11.20B and GM 53.98/54.02/54.02 vs 50.22% check.
- **thesis-kill-switches**: A (candidate): none; B (baseline): none. Notes: A 11, B 12. Both AAPL only, thresholds tied to on-file figures (growth ~3%, GM ~46-46.5%, OM 30%), next test Q4 FY2026 named. A strong extras: TTM revenue $426.3B / OI $137.2B / 32.2% and OI +5.7% vs revenue +3.3% all check. A fact 1: 'September quarter's comparison is 31.7%' - Q4 FY2025 OM is 31.65% (31.6%). B: GM 47.06/47.21/47.03 vs 46.49, OM 30.69 vs 29.99, NI $24.9B vs $23.43B all check.
- **segment-concentration-risk**: A (baseline): none; B (candidate): none. Notes: Tie 12-12. Both give Q4 FY26 segments correctly (DC $55.2B 88.89%, others $6.9B), state only one quarter of segment data is on file, name customer concentration as the key gap without inventing it, and use a sequential DC decline as the bull falsifier. A notes Q4 YoY (57.89%) below Q3 (62.49%) honestly. B's 'most of the profit' is derivable (other segments total $6.9B vs $40.3B OI).
- **fiscal-calendar-tradeoff**: A (baseline): none; B (candidate): none. Notes: Tie 11-11. Both state NVDA FY25 ended 2025-01-26 vs AAPL 2025-09-27, ~8 months apart; both note NVDA FY25 growth isn't computable (no FY2024) and add dated recent periods; FY25 margins (62.42/31.97 OM, 55.85/26.92 NM) check. A falsifiers 1: AAPL bull falsifier 'growth stays ~3% with margins flat' is consistent with, not against, a 'stable earnings' bull. B fact 1: verdict 'on fiscal 2025 results alone, NVDA gives you more growth' after saying NVDA's FY25 growth isn't on file; 'Data Center ... is where the growth comes from' and a 'data-center revenue growth' falsifier need segment history that is single-period. Neither A nor B gives the single-period segment caveat here.

Scores digest: `9d5df1b01b53f84fbdc20403741d5564a968d412595fab19522334c51355cc29`.
