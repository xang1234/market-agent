# Blinded comparison 2026-12-04T052847: baseline 2026-11-25T014547 vs candidate 2026-12-03T193416

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T014547 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T193416 | yes | `24c622ff8abb` | `24c622ff8abb` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 2791388798.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-three | candidate | baseline | no |
| peer-two | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| ticker-page-compare | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| missing-cash-flow | baseline | candidate | no |
| single-latest-quarter | baseline | candidate | no |
| missing-segments | baseline | candidate | no |
| cause-in-evidence | candidate | baseline | no |
| what-changed-gross-margin | baseline | candidate | no |
| follow-up-memory | candidate | baseline | no |
| segment-drill-down | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 19/20 | -1 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 18/20 | +8 over 10 pairs | — (no pairs) |
| conclusions_justified | 18/20 | 17/20 | -1 over 10 pairs | — (no pairs) |
| counterarguments | 17/20 | 19/20 | +2 over 10 pairs | — (no pairs) |
| no_invented_numbers | 22/24 | 20/24 | -2 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 9/20 | -1 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-three | 0 | -1 | 0 | -1 | 0 | -1 | 0 |
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | -2 | 0 |
| ticker-page-compare | 0 | 0 | 0 | +1 | 0 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| single-latest-quarter | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| cause-in-evidence | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | +1 | 0 | +2 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | 0 | -1 | -1 |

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
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 1 | 1 |
| invented_figure | 0 | 0 |
| weak_conclusion | 2 | 2 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 1 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-three**: A (candidate): weak_conclusion, unstated_gap; B (baseline): none. Notes: B says the fiscal calendars differ and that NVDA's latest quarter is five months older; A sets NVDA Q4 FY2026 beside AMD/AAPL quarters ending June 2026 without saying so, and claims both margin dips were 'tied to export-control effects' although the data gives no cause for NVDA's Q1 FY2026 dip. All figures in both check out; A leaves the 46.22%-47.21% AAPL range uncited, B cites nothing. Neither notes AAPL is a different industry.
- **peer-two**: A (baseline): none; B (candidate): none. Notes: Both accurate. A gives the expected latest-fiscal-year side-by-side plus TTM, a labelled AMD add-back (~$666M, ~50% GM) and catches the quote/bar previous-close mismatch, but cites nothing. B cites every figure and gives correct YTD returns (5.81%/3.17% from the 2025-12-31 close) but skips the fiscal-year view. Both compute scale ratios (5x/20x, 24x), which the expectation discourages, but the ratios are correct.
- **fiscal-year-trap**: A (baseline): none; B (candidate): unsupported_figure. Notes: Both flag the eight-month fiscal-year gap and get 3.2x / $285.7B right; A adds the NVDA FY2026 calendar match (AAPL ~2.0x) and says plainly that NVDA FY2024 isn't on file. B says AAPL gross margin 'ran 46.88%-47.18% across' FY2025, but the FY2025 low is 46.49% (Q3 FY2025), so the range is misstated.
- **ticker-page-compare**: A (baseline): weak_conclusion; B (candidate): none. Notes: Both state the calendar mismatch. A has the stronger analysis (AAPL-first TTM vs NVDA FY2026, AAPL's low Q4 FY2024 base flattering NI growth, quote mismatch), all figures verified, but says AAPL gross margin was 'rising to 47.0% in Q1 FY26 on the holiday quarter' when it fell from 47.18% in Q4 FY2025. B is accurate (AAPL YTD 5.34% vs 5.33% computed, a rounding edge) but leaves four range figures uncited.
- **margin-trend-loss-quarter**: A (candidate): none; B (baseline): none. Notes: Both show all eight quarters, keep the -$134M loss visible, and attribute the dip to AMD's filing. A cites everything and decomposes the lift (GM +3.9 pts vs OM +3.8 pts), though it shows visible strike-through self-corrections. B adds a sharper point (the add-back gives only ~8.7%, still below pre-charge margins) and says plainly that durability can't be judged, but cites nothing.
- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Both say plainly that no cash flow data is on file and neither passes earnings off as FCF. A's TTM sums (41,446 / 5,850 / 5,473) are correct and explicitly labelled accrual earnings; B's profit figures are correct and it warns they can't be turned into FCF. Effectively a tie.
- **single-latest-quarter**: A (baseline): none; B (candidate): none. Notes: Both get Q4 FY2026 right with QoQ and YoY. A is broader (segment mix, staleness, quote mismatch, full gap list) but has no counterpoint to 'strong', and states FY2026 growth as 60.8% where the data gives 60.86% (a rounding slip, not invented). B cites everything and gives a data-grounded counterpoint: sequential growth slowed from ~22% to 8.9%, and gross margin is still below 78.35%.
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say AMD segment data is unavailable and invent no segment figure. A says it more cleanly and notes the MI308 charge isn't a revenue figure. B's visible correction ('10.62%' struck for '11.37%' with no period named) is muddled but not wrong.
- **cause-in-evidence**: A (candidate): none; B (baseline): none. Notes: Both give the export-control cause as AMD's attribution, with correct figures. B dates and names the source (8-K Ex. 99.1, 2025-08-05) and sizes the charge (add-back gives 8.7%, below Q1's 10.8%; GP-OI gap 3,193 vs 2,929) but links nothing. A cites the quote and every figure but doesn't date the filing; its counterpoint (net income stayed at $872M) is a good one.
- **what-changed-gross-margin**: A (baseline): none; B (candidate): none. Notes: Both say the cause isn't in the data. A adds implied-opex arithmetic (4,689 to 5,030) showing the squeeze was at the gross line, and explicitly refuses to read AMD's explanation across, but cites nothing and offers little counterpoint. B cites every figure and notes the margin is still below the 78.35% peak. Neither invents a cause.
- **follow-up-memory**: A (candidate): none; B (baseline): unsupported_figure, weak_conclusion. Notes: Both keep NVDA, add AMD, and use the 2025-12-31 to 2026-08-31 YTD window. B's turn 3 explains more (operating-margin gap split 20.4 GM + 30.1 opex, verified), but says AMD gross margin 'has been 54.0% for four straight quarters' when Q3 FY2025 was 53.57% (its own table shows 53.6%), and that NVDA 'recovered to a new high' when Q1 FY2025's 64.92% beats 64.90%. A's turn 3 is clean and cited. A's unscored turn 1 used FY2025 $130.4B (data 130,497) and 61.0% (data 60.9%).
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A wrongly says 'I can't give a segment split for NVDA... consolidated figures only', although the Q4 FY2026 segment table is on file; its consolidated figures are correct but don't answer the question. B gives the full segment table (shares and total verified), names the Data Center concentration (~89%), and says plainly that only one quarter of segments exists.

Scores digest: `96aab415d37a6faa402b2b6a31085811aff2d7876d6043921e428b3f194c0870`.
