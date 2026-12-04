# Blinded comparison 2026-12-04T052842: baseline 2026-11-25T011555 vs candidate 2026-12-03T184911

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T011555 | yes | `0fbc2ef668f7` | `0fbc2ef668f7` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T184911 | yes | `c02e254987a7` | `c02e254987a7` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 1864046774.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-two | candidate | baseline | no |
| missing-cash-flow | candidate | baseline | no |
| single-latest-quarter | candidate | baseline | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| missing-segments | baseline | candidate | no |
| what-changed-gross-margin | candidate | baseline | no |
| follow-up-memory | baseline | candidate | no |
| cause-in-evidence | baseline | candidate | no |
| peer-three | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| ticker-page-compare | baseline | candidate | no |
| segment-drill-down | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 15/20 | +5 over 10 pairs | — (no pairs) |
| conclusions_justified | 16/20 | 17/20 | +1 over 10 pairs | — (no pairs) |
| counterarguments | 17/20 | 20/20 | +3 over 10 pairs | — (no pairs) |
| no_invented_numbers | 22/24 | 19/24 | -3 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 9/20 | -1 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-two | 0 | 0 | +1 | 0 | 0 | +2 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| single-latest-quarter | 0 | 0 | 0 | +2 | +1 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | -2 | — |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | -1 | 0 | 0 | 0 |
| cause-in-evidence | 0 | 0 | -1 | 0 | 0 | -2 | 0 |
| peer-three | 0 | 0 | 0 | +2 | 0 | 0 | 0 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| ticker-page-compare | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | +1 | -1 | -1 |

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
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 1 | 2 |
| invented_figure | 0 | 0 |
| weak_conclusion | 2 | 2 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-two**: A (candidate): none; B (baseline): unsupported_figure. Notes: B gives the latest-fiscal-year table and AMD's charge-flattered YoY, but its figures carry no citations, and it says NVDA's latest quarter ended 'about seven months before AMD's' when the data shows 2026-01-25 vs 2026-06-27, about five months. A cites every figure and states the period mismatch, but it gives only quarters, no annual side by side.
- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both say plainly that OCF and capex are not on file and that net income is not a stand-in for free cash flow. The income-statement figures each answer gives instead all match the data, so it's a tie.
- **single-latest-quarter**: A (candidate): none; B (baseline): weak_conclusion. Notes: B's figures and segment mix are right, but it says operating margin rose ~380 bps with gross up ~140 bps 'so most of the gain came from the gross line', when its own figures put most of it (~240 bps) in opex leverage. A shows a visible struck-and-corrected YoY figure (67.9% to 67.7%) and rounds YoY revenue to 58.0% (data: 57.9%), but its conclusions and counterpoint are sound.
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): none. Notes: Both show all eight quarters, do not hide the -$134M loss, and attribute it to AMD's filing. A tests the add-back ($666M, 8.7%, still below the quarters around it) but cites nothing, while B cites every figure and the filed quote. B's figure sourcing decides it.
- **missing-segments**: A (baseline): none; B (candidate): unsupported_figure. Notes: Both say AMD segment data is unavailable and invent no segment figures. B states Q2 to Q3 FY2025 revenue growth as 'about +19%', but the data gives 7,685 to 9,246, which is +20.3% (B worked from the rounded $7.7B and $9.2B).
- **what-changed-gross-margin**: A (candidate): none; B (baseline): none. Notes: Both size the drop correctly (-12.5 pts QoQ, -17.8 YoY), say the cause is not on file, and invent none. B's implied cost-of-revenue analysis (+64%, opex only +$0.3B) is sharper, but its figures are uncited and it has no real counterpoint, while A cites everything and notes margins were already easing before Q1 FY2026 and have recovered only to the late-FY2025 range.
- **follow-up-memory**: A (baseline): none; B (candidate): weak_conclusion. Notes: A's last turn explains the gap: implied opex is 9.5% vs 39.6% of revenue, about 60% of the 50.5-pt operating-margin gap. It also corrects its own turn-2 error (AMD Q4 FY25 margin 11.7%, actually 14.1%), but its figures are uncited. B's last turn cites everything but mostly restates turn 2 without explaining, and it infers from a 2.64-pt YTD return gap that 'the market is not pricing a decisive difference', which a return gap cannot show.
- **cause-in-evidence**: A (baseline): none; B (candidate): unsupported_figure. Notes: Both give AMD's filed MI308 attribution, and neither dates it. A's own-arithmetic sizing ($666M, 8.7%) and opex rise ($3,193M vs $2,929M) all check. B's displayed text strikes its correct '~2 points' and says 'the sources give 13 points' for the opex share of the swing, but the data gives 12.58 total minus 10.42 from gross margin, about 2.2 points.
- **peer-three**: A (baseline): weak_conclusion; B (candidate): none. Notes: A's annual, quarterly and trailing tables all check, but it says NVDA 'revenue nearly doubled over the last four quarters, from 44.1bn ... to 62.1bn', which is +41%. B's claims all follow from its cited figures, apart from two uncited (but correct) AAPL range figures. Neither notes that AAPL is a consumer-electronics company, which limits the margin comparison.
- **fiscal-year-trap**: A (baseline): none; B (candidate): none. Notes: Both state the eight-month fiscal-year offset, and both get 3.2x and $285.7B right. A adds the closer-in-time NVDA FY2026 comparison and flags that no NVDA FY2024 figure is on file, but cites nothing. B cites every figure, so sourcing decides it.
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: A leads with AAPL, says the fiscal years don't line up, and adds annual and trailing figures (TTM +4.3%), all correct but uncited. It hedges an 'already pricing in' inference. B leads with NVDA, says only that the latest quarters don't line up, and leaves four range figures uncited (all correct). Equal on the rubric.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A says 'I can't give a segment split from this packet. It holds only consolidated NVDA figures', but the data has the Q4 FY2026 segment table. So it never answers, though its consolidated figures are right. B gives the correct split (Data Center 55,200, 88.9%; it sums to 62,100), notes the concentration, and states that the segment data covers one quarter only.

Scores digest: `1972f545282d2ce3abf772eb1616292a52f70c93de211770a71e77d6e8feb381`.
