# Blinded comparison 2026-12-03T195014: baseline 2026-11-25T013902 vs candidate 2026-12-03T192633

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T013902 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T192633 | yes | `24c622ff8abb` | `24c622ff8abb` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 4253315550.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| segment-drill-down | candidate | baseline | no |
| ticker-page-compare | baseline | candidate | no |
| what-changed-gross-margin | baseline | candidate | no |
| peer-three | baseline | candidate | no |
| missing-segments | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| peer-two | candidate | baseline | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| cause-in-evidence | baseline | candidate | no |
| follow-up-memory | candidate | baseline | no |
| missing-cash-flow | baseline | candidate | no |
| single-latest-quarter | baseline | candidate | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 17/20 | +7 over 10 pairs | — (no pairs) |
| conclusions_justified | 18/20 | 18/20 | 0 over 10 pairs | — (no pairs) |
| counterarguments | 16/20 | 20/20 | +4 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 23/24 | -1 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 10/20 | 0 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| segment-drill-down | 0 | 0 | +1 | -2 | +1 | -1 | 0 |
| ticker-page-compare | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| peer-three | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| peer-two | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| cause-in-evidence | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| single-latest-quarter | 0 | 0 | +1 | +2 | +1 | 0 | 0 |

## Confounded pairs (not attributed to the change)

None.

## Not compared

None: both arms answered every planned question.

## Unscored cells

None.

## Turns

| question | turn | baseline | candidate |
|---|---|---|---|
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 1 | 1 |
| missing_counterpoint | 1 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): missing_counterpoint. Notes: A says it 'can't give a segment split' and returns consolidated figures, though the Q4 FY2026 segment table is on file (Data Center 55,200 of 62,100). Its numbers are all right, but the gap it claims doesn't exist. B gives the correct split (88.9/6.9/1.7/1.4/1.0%, summing to 62,100) and states the real limit (one quarter only), but cites nothing and offers no counterpoint.
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: Both are accurate and both state the period mismatch. A's TTM figures (AAPL 426,266 revenue, 115,766 net income) check out, and it notes the Sep vs Jan year ends, NVDA's 7-month staleness and the quote/bar mismatch, but it cites nothing. B is cited but has '4 figures could not be traced' plus raw engine dumps. Its AAPL YTD 5.34% is 5.33% in the data (231.60/219.87), a rounding wobble.
- **what-changed-gross-margin**: A (baseline): none; B (candidate): none. Notes: Both get the 73.03% to 60.52% drop and the recovery right, and both say the cause is not in the data. A correctly refuses to carry AMD's export-control explanation over to NVDA, and its implied cost-of-revenue step (10,608 to 17,394, +64%) is right, but it cites nothing. B cites every figure and gives a data-grounded counterpoint: margin is back above Q4 FY2025 but still below the 78.35% peak.
- **peer-three**: A (baseline): none; B (candidate): none. Notes: Even. A's trailing-four-quarter table is right (AMD 41,446, GM 53.9%, OM 14.1%) and it states the calendar mismatch, but it cites nothing. B cites the latest-quarter margins, but its range claims are uncited ('2 figures could not be traced'), and it buries the analysis under raw dumps. Neither notes that AAPL is a consumer-electronics company, which limits the margin comparison.
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say plainly that AMD has no segment data and invent no segment figure. A is cleaner. B's '12%' Q3 to Q4 FY2025 sequential growth is 11.4% on reported figures (9,246 to 10,300), a slip from rounding, not an invented number.
- **fiscal-year-trap**: A (baseline): none; B (candidate): none. Notes: Both state the 8-month fiscal-year offset and get 3.2x and 285,664 right. A adds a closer-in-time view (NVDA FY2026 is about half of AAPL FY2025) and correctly says NVDA FY2024 isn't on file, but it cites nothing. B cites everything, and its summed net income (72.9B, 112.0B) matches the annual figures.
- **peer-two**: A (candidate): none; B (baseline): none. Notes: Both are accurate. B follows the expectation better: it uses fiscal-year figures (NVDA FY2026 vs AMD FY2025), puts scale in words, adds the Data Center concentration and warns that AMD's Q2 FY2025 charge distorts y/y comparisons. A leans on computed ratios (5.5x across unaligned quarters, though it flags that). Neither fully links its figures: A has 1 untraced, B cites nothing. YTD 5.81%/3.17% and +6.6%/+3.6% all verify.
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): none. Notes: Both show all eight quarters in order, keep the -134M loss and attribute the charge to AMD's filing. A's add-back (666M, 8.7%) usefully shows the charge doesn't explain the whole dip, but A is uncited and its '10 to 15 bp per quarter' understates the 34 bp Q3 to Q4 FY2025 step. B is fully cited and splits the gain into gross margin (+3.88 pts) and operating margin (+3.76 pts).
- **cause-in-evidence**: A (baseline): none; B (candidate): none. Notes: Both give AMD's own export-control attribution. A also dates it (8-K Ex. 99.1, 2025-08-05) and does correct opex and add-back arithmetic (3,193 vs 2,929, 666M), but it calls an 8.7% adjusted margin 'in line with' Q1's 10.8% and cites nothing. B quotes and cites the filing, though without a date. Its counterpoint is specific: net income of 872M rose, so the operating line overstates the hit.
- **follow-up-memory**: A (candidate): none; B (baseline): none. Notes: Both keep NVDA, add AMD, use the 2025-12-31 to 2026-08-31 YTD window (5.81% vs 3.17%) and keep both companies in turn 3. A's last turn is fully cited, but its 'explain the differences' mostly repeats turn 2. Its turn 1 also says FY2025 quarters sum to $130.4B, while the data has 130,497 ($130.5B), a rounding slip outside the scored turn. B explains more (calendar-aligned q/q 22.0% vs 20.3%, identical volumes across tickers as a data artifact), but it cites nothing. In turn 1, B wrongly calls Q4 FY2026's 64.9% operating margin the highest; Q1 FY2025's was 64.92%.
- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Both say plainly that AMD free cash flow is not on file, refuse to use net income as a stand-in, and use only figures from the data.
- **single-latest-quarter**: A (baseline): weak_conclusion; B (candidate): none. Notes: A's QoQ/YoY table and mix are right (OI +11.9%/+67.7%, +380 bps), but its bottom line claims 'record-high margins in the data on file', while Q1 FY2025 was higher on all three (78.35/64.92/57.14% vs 74.40/64.90/57.00%). It is also uncited. B is fully cited, names Q1 FY2025 as the peak, and has a specific counterpoint (sequential growth fell from 22% to 8.9%; gross margin 3.9 pts below peak). B omits the segment mix and data staleness, which the expectation doesn't require.

Scores digest: `de1ce0802b421aa75cbee9626695c7bbb3a9c0f7462e80212da3b3c5cca772a3`.
