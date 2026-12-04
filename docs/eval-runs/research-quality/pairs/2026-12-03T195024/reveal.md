# Blinded comparison 2026-12-03T195024: baseline 2026-11-25T015253 vs candidate 2026-12-03T194217

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T015253 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T194217 | yes | `24c622ff8abb` | `24c622ff8abb` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 2894559636.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| missing-cash-flow | candidate | baseline | no |
| peer-two | baseline | candidate | no |
| follow-up-memory | candidate | baseline | no |
| cause-in-evidence | candidate | baseline | no |
| what-changed-gross-margin | baseline | candidate | no |
| segment-drill-down | candidate | baseline | no |
| fiscal-year-trap | baseline | candidate | no |
| peer-three | candidate | baseline | no |
| single-latest-quarter | candidate | baseline | no |
| missing-segments | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| ticker-page-compare | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 13/20 | +3 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 17/20 | -2 over 10 pairs | — (no pairs) |
| counterarguments | 18/20 | 19/20 | +1 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 19/24 | -5 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 10/20 | 0 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| peer-two | 0 | 0 | -1 | 0 | 0 | -2 | 0 |
| follow-up-memory | 0 | 0 | +1 | -1 | 0 | 0 | 0 |
| cause-in-evidence | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | 0 | -1 | 0 |
| fiscal-year-trap | 0 | 0 | -1 | 0 | 0 | -2 | 0 |
| peer-three | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| single-latest-quarter | 0 | 0 | +1 | +1 | 0 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| margin-trend-loss-quarter | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ticker-page-compare | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Confounded pairs (not attributed to the change)

None.

## Not compared

None: both arms answered every planned question.

## Unscored cells

None.

## Turns

| question | turn | baseline | candidate |
|---|---|---|---|
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 2 |
| weak_conclusion | 1 | 2 |
| missing_counterpoint | 1 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both say plainly that OCF and capex are missing and keep net income separate from FCF. Every figure checks against the data, including B's last-four-quarter sums (41,446 / 5,850 / 5,473) and A's margins. A tie; A buries the answer under a dump of irrelevant tables.
- **peer-two**: A (baseline): none; B (candidate): invented_figure. Notes: Deciding difference: B says AMD 'has since held gross margin above 53% for five straight quarters', but the data has only four quarters after Q2 FY2025 (53.57, 53.98, 54.02, 54.02). A's figures all check out (FY margins, AMD TTM, price change 2025-12-01 to 2026-08-31), but none carry a source link. A also states scale as computed ratios ('about 5x', '22x') where the expectation asked for words.
- **follow-up-memory**: A (candidate): weak_conclusion; B (baseline): none. Notes: Both keep NVDA, add AMD with a correct YTD window (5.81% vs 3.17%) and flag the Jan-vs-Jun quarter offset. B's turn 3 explains the gap with checked evidence: costs below gross profit of 22,182 vs 13,915, a 20.9-point gross gap plus a 29.6-point cost gap, and net income at 123% of operating income at AMD. A ends on an unsupported valuation claim that prices 'do not reflect NVDA's margin advantage'. B's uncited figures cost it the link point, and its turn-1 claim that 64.9% beat every FY2025 operating margin is wrong (Q1 FY2025 was 64.92%), but turn 1 is not scored.
- **cause-in-evidence**: A (candidate): none; B (baseline): none. Notes: Both attribute the loss to AMD's own $800M export-control statement, and all their arithmetic checks ($940M swing, 10.4 points, opex 2,929 to 3,193, add-back to about 8.7%). B names and dates the source (8-K Ex. 99.1, 2025-08-05) and marks the cost-of-sales placement as inference, but gives no links. A links every figure but neither dates the filing nor flags that 'charges that hit gross margin' is its own inference.
- **what-changed-gross-margin**: A (baseline): missing_counterpoint; B (candidate): none. Notes: Both get the 73.0% to 60.5% drop and the recovery right, and both say the cause isn't in the data without borrowing AMD's charge. B wins on its counterpoint, grounded in the data, that margin was already sliding before the dip (78.35% to 73.03% across FY2025), and on cited figures. A has a useful opex-proxy check (+$0.3B) but no source links.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A says segments 'can't be broken out' because the evidence 'holds only consolidated figures'. The data does hold the Q4 FY2026 segment table, so A's conclusion contradicts it and A answers a different question. B gives the correct split (Data Center 55,200 = 88.9%, sum to 62,100) and states that only one quarter is on file, but it never says why the concentration matters.
- **fiscal-year-trap**: A (baseline): none; B (candidate): invented_figure. Notes: Both state the Jan-vs-Sep year-end mismatch. A quantifies the roughly 4-month overlap and re-bases on NVDA FY2026 (AAPL about 2.0x, not 3.2x). B says AAPL gross margin 'stayed in a narrow 46.88%-47.18% band' in FY2025, but Q3 FY2025 was 46.49% in the data. B's other sums (133,050 / 81,454 / 112,010 / 72,880) check out.
- **peer-three**: A (candidate): none; B (baseline): none. Notes: Even on the rubric. B uses comparable bases (latest FY plus a TTM, AAPL TTM 426,266, all checked), names NVDA's five-month staleness and notes the AMD charge flattering YoY. A compares latest quarters with a generic 'not calendar-aligned' note and leaves its 46.22%-47.21% band uncited. Neither notes that AAPL is in a different industry, which the expectation asked for.
- **single-latest-quarter**: A (candidate): none; B (baseline): weak_conclusion. Notes: Both give a correct QoQ/YoY table for Q4 FY2026. B adds the segment mix and flags that the quarter is about 7 months stale, but its takeaway calls 64.9% a 'record operating margin ... in the data on file', and Q1 FY2025 was higher at 64.92%. A states that correctly ('essentially level with the eight-quarter high') and cites every figure. Its counterpoint is the sequential slowdown from 22% to 8.9%.
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say AMD segment data is unavailable and invent no split. Their consolidated figures all match the data. A also notes the $800M charge says nothing about data-center revenue. A tie.
- **margin-trend-loss-quarter**: A (candidate): none; B (baseline): none. Notes: Both show all eight quarters in order, keep the -$134M loss visible and attribute it to AMD's filing. A's counterpoint is that the gain was a one-time step with net margin drifting lower; it leaves several computed figures (3.8, 0.17 points) unlinked. B's add-back (about 8.7%, still below the 10.6-11.4% band) is the sharper point, and B states that the post-charge step-up is unexplained. B carries no links. A tie on the rubric.
- **ticker-page-compare**: A (candidate): none; B (baseline): none. Notes: Both cover AAPL and NVDA with checked figures (A's YTD 5.34% vs 5.81%; B's +8.0% / +19.5% AAPL growth and TTM 115,766 net income). B leads with AAPL, states the Sep-vs-Jan year-ends and the five-month staleness, and builds an FY table, so it is the better read. A notes only the quarter offset and leaves two figures untraced. Both lose the link point, so they tie on the rubric.

Scores digest: `5485d9207882bdbedef8b44f962b59b003ffd075c350bb9f81fd155f7edf754f`.
