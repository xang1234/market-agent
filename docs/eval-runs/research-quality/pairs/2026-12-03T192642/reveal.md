# Blinded comparison 2026-12-03T192642: baseline 2026-11-25T011555 vs candidate 2026-12-03T184911

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T011555 | yes | `0fbc2ef668f7` | `0fbc2ef668f7` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T184911 | yes | `c02e254987a7` | `c02e254987a7` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 1324193096.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-three | baseline | candidate | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| missing-cash-flow | candidate | baseline | no |
| ticker-page-compare | candidate | baseline | no |
| peer-two | baseline | candidate | no |
| missing-segments | candidate | baseline | no |
| cause-in-evidence | baseline | candidate | no |
| what-changed-gross-margin | candidate | baseline | no |
| fiscal-year-trap | candidate | baseline | no |
| follow-up-memory | candidate | baseline | no |
| segment-drill-down | candidate | baseline | no |
| single-latest-quarter | baseline | candidate | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 15/20 | +5 over 10 pairs | — (no pairs) |
| conclusions_justified | 18/20 | 17/20 | -1 over 10 pairs | — (no pairs) |
| counterarguments | 19/20 | 19/20 | 0 over 10 pairs | — (no pairs) |
| no_invented_numbers | 20/24 | 21/24 | +1 over 12 pairs | — (no pairs) |
| decision_useful | 11/20 | 9/20 | -2 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-three | 0 | 0 | 0 | +1 | 0 | +2 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| ticker-page-compare | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| peer-two | 0 | 0 | +1 | 0 | 0 | +2 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| cause-in-evidence | 0 | 0 | -1 | 0 | 0 | -2 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | -1 | 0 | 0 | 0 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| segment-drill-down | 0 | 0 | +1 | -2 | 0 | -1 | -1 |
| single-latest-quarter | 0 | 0 | 0 | +1 | 0 | 0 | 0 |

## Confounded pairs (not attributed to the change)

None.

## Not compared

None: both arms answered every planned question.

## Unscored cells

None.

## Turns

| question | turn | baseline | candidate |
|---|---|---|---|
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 2 | 1 |
| invented_figure | 0 | 0 |
| weak_conclusion | 2 | 2 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-three**: A (baseline): unsupported_figure, weak_conclusion; B (candidate): none. Notes: Both cover all three companies and state the period mismatch; neither notes AAPL is a consumer-electronics company rather than a chipmaker. A says NVDA revenue 'nearly doubled over the last four quarters, from 44.1bn to 62.1bn' when the data gives +41% (44,062 to 62,100), and its figures carry no citations; B's figures all check and are cited except the 46.22%-47.21% AAPL band.
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): none. Notes: Both list all eight quarters in order, show the -$134M Q2 FY2025 loss, and give the MI308 charge as AMD's own attribution; A adds a correct add-back (666/7,685 = 8.7%) showing the underlying margin was still below the quarters around it. The deciding difference is sourcing: every B figure links to a source and A's carry no citations.
- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both say plainly that free cash flow can't be derived (no OCF or capex on file) and that net income is not a substitute. Every figure in both checks against the data, so they tie.
- **ticker-page-compare**: A (candidate): none; B (baseline): none. Notes: Both cover AAPL and NVDA, state that the fiscal periods don't line up, and give correct figures (A: YTD 5.81% vs 5.34%; B: 2025-12-01 to 2026-08-31, +6.6% vs +6.1%). B leads with AAPL as the page context implies and flags that the quoted previous close doesn't match the 08-28 bars; A cites most figures but leaves 4 uncited. Net tie.
- **peer-two**: A (baseline): unsupported_figure; B (candidate): none. Notes: A has the side-by-side fiscal-year view the expectation asks for, but it says NVDA's latest quarter 'ended January 2026, about seven months before AMD's'; the data gives 2026-01-25 vs 2026-06-27, about five months. A's figures are also uncited. B's figures are all correct and cited, though it gives only latest-quarter figures with no annual view, and both answers use computed scale ratios (20x, 5.5x) that the expectation discourages.
- **missing-segments**: A (candidate): none; B (baseline): none. Notes: Both say AMD segment data isn't on file and invent no segment figures. A's '+19%' Q2-to-Q3 step is a rounding artifact (actual 20.3%), within tolerance. Tie.
- **cause-in-evidence**: A (baseline): none; B (candidate): unsupported_figure. Notes: Both give the MI308 export-control charge as AMD's own attribution (neither dates the August 2025 8-K), and A's opex and add-back arithmetic is correct (3,193 vs 2,929; +666 / 8.7%). B's operating-margin bridge strikes the correct '~2 points' and prints '(the sources give 13 points)' as what came from operating costs; the data gives 12.58 - 10.42 = 2.16 points.
- **what-changed-gross-margin**: A (candidate): weak_conclusion; B (baseline): none. Notes: Both report the 73.0% to 60.5% drop and the recovery, and both say the cause is not on file. B refuses to carry AMD's cause over to NVDA and shows opex rose only ~$0.3B (4,689 to 5,030), so the hit was almost all in gross margin. A says the hit 'extended well beyond gross margin', but operating margin fell 12.0 pts against 12.5 pts for gross margin. A's figures are cited and B's are not.
- **fiscal-year-trap**: A (candidate): none; B (baseline): none. Notes: Both state the ~8-month fiscal-year offset (2025-01-26 vs 2025-09-27) and give correct figures (416.2B vs 130.5B, ~3.2x). B also notes NVDA FY2024 is not on file, so NVDA's growth can't be given. A wins only on citation links.
- **follow-up-memory**: A (candidate): none; B (baseline): none. Notes: Both keep NVDA, add AMD, use 2025-12-31 to 2026-08-31 for YTD (5.81% vs 3.17%) and flag the five-month quarter offset. On the last turn A mostly restates the gaps with cited figures. B explains them with correct implied-opex arithmetic (9.5% vs 39.6% of revenue, about 60% of the 50.5-pt operating-margin gap) and names NVDA's missing post-January quarters as the open question. B also corrects its turn-2 error (11.7%, which is really 14.1%) in the last turn, but its last-turn figures are uncited.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A wrongly says the data has no NVDA segment split, though Q4 FY2026 segments are on file (Data Center 55,200 of 62,100), so it never answers the question. B gives all five segments correctly (88.9% Data Center), notes the concentration, and says segment data covers only one quarter.
- **single-latest-quarter**: A (baseline): weak_conclusion; B (candidate): none. Notes: Both give the Q4 FY2026 revenue, profit lines and margins with QoQ and YoY direction, and every figure checks. A flags that two later quarters are missing and the quote mismatch. But it says most of the 380 bp operating-margin gain 'came from the gross line', when gross margin rose only ~140 bp, so most came from opex leverage. B's struck 67.9% is corrected to 67.7% (40,300/24,034), which matches the data.

Scores digest: `eeaf41084d727f146b953d97d545149402692bf574a598a6112f8bfbb32e740c`.
