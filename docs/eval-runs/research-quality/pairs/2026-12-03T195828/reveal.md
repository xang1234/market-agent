# Blinded comparison 2026-12-03T195828: baseline 2026-11-25T013902 vs candidate 2026-11-28T092215

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T013902 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-11-28T092215 | yes | `b0ee9f28c009` | `b0ee9f28c009` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 1119091615.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| fiscal-year-trap | baseline | candidate | no |
| what-changed-gross-margin | candidate | baseline | no |
| peer-three | candidate | baseline | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| peer-two | baseline | candidate | no |
| missing-segments | baseline | candidate | no |
| ticker-page-compare | candidate | baseline | no |
| segment-drill-down | candidate | baseline | no |
| follow-up-memory | baseline | candidate | no |
| cause-in-evidence | candidate | baseline | no |
| missing-cash-flow | candidate | baseline | no |
| single-latest-quarter | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 19/20 | -1 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 20/20 | +10 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 12/20 | -7 over 10 pairs | — (no pairs) |
| counterarguments | 19/20 | 17/20 | -2 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 20/24 | -4 over 12 pairs | — (no pairs) |
| decision_useful | 16/20 | 9/20 | -7 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| peer-three | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| margin-trend-loss-quarter | 0 | -1 | +1 | -2 | -1 | -1 | -1 |
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | 0 | -1 | -1 |
| follow-up-memory | 0 | 0 | +1 | -1 | 0 | 0 | -1 |
| cause-in-evidence | 0 | 0 | +1 | -2 | 0 | -1 | -1 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| single-latest-quarter | 0 | 0 | +1 | 0 | -1 | -1 | -1 |

## Confounded pairs (not attributed to the change)

None.

## Not compared

None: both arms answered every planned question.

## Unscored cells

None.

## Turns

| question | turn | baseline | candidate |
|---|---|---|---|
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 1 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 1 | 5 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **fiscal-year-trap**: A (baseline): none; B (candidate): none. Notes: Both state the eight-month fiscal-year mismatch and every figure checks out (3.2x, 31%, $285.7B). A also computes the closer-in-time NVDA FY2026 comparison (~half of AAPL) and AAPL's 6.4% growth but cites nothing; B cites every figure but only gestures at the overlapping year.
- **what-changed-gross-margin**: A (candidate): none; B (baseline): none. Notes: Both get the drop right (73.03% to 60.52%) and say the cause is not on file. B also shows the recovery to 72.4/73.4/74.4% and the operating-margin hit, which is what makes the dip readable as transient; A omits the recovery though it is on file, and B is uncited.
- **peer-three**: A (candidate): none; B (baseline): none. Notes: All figures in both verify (A's single-quarter margins; B's trailing-four-quarter sums 209,911 / 41,446 / 426,266 and growth rates). A is cited and flags NVDA's five-month-older quarter; B handles the calendar mismatch better with TTM and adds growth and the AMD charge but is uncited; neither notes AAPL is a different industry.
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): wrong_period, weak_conclusion. Notes: A gives all eight quarters (all margins verify), shows the -$134M / -1.7% quarter, attributes the ~$800M charge to AMD's filing and sizes it with caveats. B covers only Q1-Q2 FY2026 and wrongly says the other six quarters are not on file, so it misses the loss quarter entirely.
- **peer-two**: A (baseline): none; B (candidate): none. Notes: Both are accurate on the latest fiscal years and price (A: +6.6%/+3.6% from 2025-12-01; B: YTD 5.81%/3.17%). A adds latest quarters, AMD's Q2 FY2025 base effect, the recency gap and the quote mismatch but is uncited; B is cited with a specific NI-above-OI counterpoint but states scale as a computed 6x ratio and says less about what would change the view.
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say plainly that AMD segment revenue is not on file and invent no split. A lists the consolidated revenue it does have; B wrongly says there is no prior-period figure (FY2024 revenue 25,785 is on file), which does not affect the applicable cells.
- **ticker-page-compare**: A (candidate): none; B (baseline): none. Notes: Both are accurate and state the Sep vs Jan fiscal-year mismatch. A is fully cited (its $6.6B OI gap is from rounded figures; exact is $6,662M); B leads with AAPL, uses trailing four quarters, adds growth, staleness and the quote mismatch, but is uncited, so they come out close.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A says NVDA's segment breakdown is not available, but the Q4 FY2026 segment table is on file, so it fails the question. B gives the full Q4 FY2026 split (Data Center 55,200 = 88.9%; segments sum to 62,100) and states the history gap, though uncited.
- **follow-up-memory**: A (baseline): none; B (candidate): weak_conclusion. Notes: Both keep NVDA, add AMD and use the 2025-12-31 base (5.8%/3.2%). A's turn 3 actually explains the differences with verified quarterly margins, calendar-aligned growth, AMD's charge and data limits (turn 1's 'highest operating margin in the series' is slightly off: Q1 FY2025 was 64.92%), while B's turn 3 restates FY margins and its earlier turns falsely say no other periods or fundamentals are on file.
- **cause-in-evidence**: A (candidate): weak_conclusion; B (baseline): none. Notes: A falls into the trap: it says the evidence gives no stated cause although AMD's 8-K attribution is on file. B gives the MI308 export-control ~$800M charge as AMD's attribution, dated and sourced, with verified gross-profit and opex math (its 'in line with Q1' for the illustrative 8.7% vs 10.8% is loose).
- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both state that cash flow is not on file and neither passes net income off as FCF. B adds the correct income-statement context and says it won't back into a number; on the applicable cells they tie.
- **single-latest-quarter**: A (candidate): weak_conclusion; B (baseline): weak_conclusion. Notes: A's Q4 FY2026 figures are right but it says the packet has no prior-period figures, so it gives no quarter-over-quarter direction although Q3 FY2026 and Q4 FY2025 are on file. B gives verified QoQ/YoY growth, margins and mix, but its bottom line calls the margins record highs when Q1 FY2025 was higher (78.35% gross, 64.92% operating, 57.14% net).

Scores digest: `63bbac4aa2c144c3be7342a95cd2d91ecb9bcd2e8b682954566f1573be394046`.
