# Blinded comparison 2026-12-03T195824: baseline 2026-11-25T011555 vs candidate 2026-11-28T090113

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T011555 | yes | `0fbc2ef668f7` | `0fbc2ef668f7` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-11-28T090113 | yes | `b0ee9f28c009` | `b0ee9f28c009` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 2497507504.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-two | baseline | candidate | no |
| follow-up-memory | baseline | candidate | no |
| ticker-page-compare | candidate | baseline | no |
| missing-segments | baseline | candidate | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| cause-in-evidence | baseline | candidate | no |
| what-changed-gross-margin | baseline | candidate | no |
| missing-cash-flow | baseline | candidate | no |
| peer-three | baseline | candidate | no |
| segment-drill-down | baseline | candidate | no |
| single-latest-quarter | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 19/20 | -1 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 19/20 | +9 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 12/20 | -7 over 10 pairs | — (no pairs) |
| counterarguments | 19/20 | 16/20 | -3 over 10 pairs | — (no pairs) |
| no_invented_numbers | 20/24 | 24/24 | +4 over 12 pairs | — (no pairs) |
| decision_useful | 17/20 | 9/20 | -8 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-two | 0 | 0 | +1 | -1 | 0 | +2 | -1 |
| follow-up-memory | 0 | 0 | 0 | 0 | 0 | 0 | -1 |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| margin-trend-loss-quarter | 0 | -1 | +1 | -1 | -1 | 0 | 0 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | -1 | 0 | -1 |
| cause-in-evidence | 0 | 0 | +1 | -2 | 0 | 0 | -1 |
| what-changed-gross-margin | 0 | 0 | +1 | -1 | 0 | 0 | -1 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| peer-three | 0 | 0 | +1 | +1 | 0 | +2 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | 0 | 0 | -1 |
| single-latest-quarter | 0 | 0 | +1 | -1 | -1 | 0 | -1 |

## Confounded pairs (not attributed to the change)

None.

## Not compared

None: both arms answered every planned question.

## Unscored cells

None.

## Turns

| question | turn | baseline | candidate |
|---|---|---|---|
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 1 |
| unsupported_figure | 0 | 0 |
| invented_figure | 2 | 0 |
| weak_conclusion | 0 | 6 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-two**: A (baseline): invented_figure; B (candidate): weak_conclusion. Notes: A is the richer analysis (latest quarter, MI308 base effect, quote mismatch) but says NVDA's latest quarter ended 'about seven months before AMD's'; the data has 2026-01-25 vs 2026-06-27, about five months. B is fully cited and accurate but thin, and its claim that NVDA's lead is 'already reflected in its price' has no valuation data behind it.
- **follow-up-memory**: A (baseline): none; B (candidate): none. Notes: A's last turn actually explains the gap (opex 9.5% vs 39.6% of revenue, ~60/40 split of the 50.5-pt operating-margin gap, AMD's MI308 base effect) and openly corrects its turn-2 error (11.7% -> 14.1% for AMD Q4 FY25); every last-turn figure checks out. B's last turn restates FY margins and YTD returns with no citations ('23 figures could not be traced') and offers no explanation beyond AMD's net-above-operating income.
- **ticker-page-compare**: A (candidate): none; B (baseline): none. Notes: Both accurate and both state the Sep vs Jan fiscal-year offset; A is fully cited but stops at FY margins and YTD returns. B is uncited but adds growth, latest quarters, AAPL TTM ($426.3B, +4.3%) and names the missing NVDA April/July 2026 quarters as what a view would need.
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say AMD segment data is not on file and invent no segment figure. A lists the consolidated quarterly and annual revenue that is on file; B gives only FY2025 and wrongly says no prior-period figure exists (FY2024 is on file).
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): wrong_period, weak_conclusion. Notes: A shows all eight quarters correctly, surfaces the Q2 FY2025 -$134M loss with AMD's own MI308 attribution, and labels its +$666M add-back as its own arithmetic. B covers only Q1-Q2 FY2026 and says it cannot describe the eight-quarter trend, so the loss quarter never appears though all eight quarters are on file.
- **fiscal-year-trap**: A (baseline): none; B (candidate): none. Notes: Both avoid the trap and state the eight-month offset with exact dates. A goes further with the closer-in-time NVDA FY2026 figure (209,911, about 50% of AAPL FY2025), which changes the picture; B's counterpoint just restates the timing caveat.
- **cause-in-evidence**: A (baseline): none; B (candidate): weak_conclusion. Notes: A gives AMD's filed MI308 explanation (~$800M inventory and related charges) as the company's attribution, though without link or date, and sizes it correctly. B falls into the trap: it says no management-stated cause exists when the 8-K exhibit is in evidence, leaving only the tautology that opex exceeded gross profit.
- **what-changed-gross-margin**: A (baseline): none; B (candidate): weak_conclusion. Notes: Both get the drop right (60.5% vs 73.0% and 78.4%) and say the cause is not in the data. A shows the recovery to 72.4/73.4/74.4% and pins the hit on cost of revenue, not opex; B omits the recovery and says compression 'runs across all three periods shown', which reads as an ongoing trend the data contradicts.
- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Both say free cash flow is not on file and neither passes net income off as FCF. A explicitly refuses the net-income stand-in and shows the income-statement figures that are on file; B states the gap for both year and quarter.
- **peer-three**: A (baseline): invented_figure; B (candidate): none. Notes: A covers annual, quarterly and TTM views and AMD's base effect, but says NVDA revenue 'nearly doubled ... from 44.1bn in Q1 FY2026 to 62.1bn in Q4'; the data gives 44,062 to 62,100, +41%. B is narrower (latest quarter only) but every figure is cited and correct and it states NVDA's five-month lag; neither notes AAPL is a different industry.
- **segment-drill-down**: A (baseline): none; B (candidate): weak_conclusion. Notes: A gives the full Q4 FY2026 segment table (Data Center 55,200, 88.9%), checks it sums to 62,100, and notes only one quarter of segment data exists. B says NVDA's segment breakdown is unavailable when it is on file, then speculates that concentration 'can't be confirmed', which the data does confirm.
- **single-latest-quarter**: A (candidate): weak_conclusion; B (baseline): none. Notes: A's Q4 FY2026 figures are cited and correct but it says it cannot tell whether margins are expanding, though Q3 FY2026 and Q4 FY2025 are on file. B gives QoQ and YoY for every line (e.g. operating income +11.9% / +67.7%), all of which check out, plus mix and the post-January data gap.

Scores digest: `dfcee1600354498ad6a83dfc6bf8fa1ce158ef809c827e7fcba0e0c32eb9293b`.
