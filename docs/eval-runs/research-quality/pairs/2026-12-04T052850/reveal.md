# Blinded comparison 2026-12-04T052850: baseline 2026-11-25T015253 vs candidate 2026-12-03T194217

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T015253 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T194217 | yes | `24c622ff8abb` | `24c622ff8abb` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 3027014358.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-two | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| missing-segments | candidate | baseline | no |
| cause-in-evidence | baseline | candidate | no |
| what-changed-gross-margin | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| segment-drill-down | candidate | baseline | no |
| missing-cash-flow | baseline | candidate | no |
| ticker-page-compare | baseline | candidate | no |
| follow-up-memory | candidate | baseline | no |
| peer-three | candidate | baseline | no |
| single-latest-quarter | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 16/20 | +6 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 18/20 | -1 over 10 pairs | — (no pairs) |
| counterarguments | 17/20 | 19/20 | +2 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 19/24 | -5 over 12 pairs | — (no pairs) |
| decision_useful | 15/20 | 10/20 | -5 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-two | 0 | 0 | 0 | 0 | 0 | -2 | -1 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | -2 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| cause-in-evidence | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | +1 | -1 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| ticker-page-compare | 0 | 0 | 0 | 0 | 0 | 0 | -1 |
| follow-up-memory | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| peer-three | 0 | 0 | 0 | 0 | 0 | 0 | -1 |
| single-latest-quarter | 0 | 0 | +1 | +1 | 0 | 0 | -1 |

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
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 2 |
| invented_figure | 0 | 0 |
| weak_conclusion | 1 | 1 |
| missing_counterpoint | 2 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-two**: A (baseline): none; B (candidate): unsupported_figure. Notes: A's figures all recompute (NVDA FY2026 vs AMD TTM 41,446, margins, price moves) and it says the AMD Q2 FY2025 charge flatters YoY comps, but nothing is linked. B says AMD 'held gross margin above 53% for five straight quarters'; the data has four (Q3 FY2025 to Q2 FY2026, 53.57/53.98/54.02/54.02%), and B flags one figure as untraced.
- **fiscal-year-trap**: A (baseline): none; B (candidate): unsupported_figure. Notes: Both state the eight-month mismatch. A goes further: it re-runs the ratio against NVDA FY2026 (about 2.0x, not 3.2x) but links no figures. B cites everything, but says AAPL FY2025 gross margin 'stayed in a narrow 46.88%-47.18% band'; Q3 FY2025 was 46.49% (43,718/94,036), so the band's low end is wrong.
- **missing-segments**: A (candidate): none; B (baseline): none. Notes: Both plainly say AMD has no segment data on file and give only consolidated figures, all correct. No deciding difference; B is more direct and names where segment data would come from.
- **cause-in-evidence**: A (baseline): none; B (candidate): none. Notes: Both give the MI308 charge as AMD's attribution, and every number checks. A names and dates the 8-K exhibit (2025-08-05) and splits the $940M swing into gross profit and opex, but its statement figures are unlinked. B cites each figure and adds that net income ($872M) did not fall, but leaves the filing undated in its text.
- **what-changed-gross-margin**: A (baseline): missing_counterpoint; B (candidate): none. Notes: Both get the drop right (73.03% to 60.52%) and say the cause is not in the data. B wins on the counterpoint (gross margin was already sliding 78.35% to 73.03% across FY2025 and has not regained the peak) and on citations. A only calls the dip a one-quarter event.
- **margin-trend-loss-quarter**: A (candidate): none; B (baseline): none. Notes: Both list all eight quarters, show the -$134M loss, and attribute it to AMD's filing. A flags 4 untraced figures; B links none but adds an add-back (~8.7%, still below prior quarters) and says the step-up's cause is not on file. Close to even.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): missing_counterpoint. Notes: A says the evidence 'holds only consolidated figures' and gives no segment split, but Q4 FY2026 segments are on file (Data Center 55,200 of 62,100). B gives the full, correct split summing to 62,100 and states the single-quarter gap, but offers no counterpoint and does not say why the 88.9% concentration matters.
- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Both say FCF cannot be computed and keep net income separate from cash flow; every income-statement figure checks (A's TTM 41,446/5,850/5,473). No deciding difference; A also explains why net income is not a substitute.
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: Both are accurate and both flag the misaligned calendars. A leads with AAPL, states the Sep vs Jan year-ends, and adds the AAPL TTM (426.3B, 27.2% net margin), the 88.9% concentration, and the gap between ~60% earnings growth and a flat price. B's YTD returns (5.81%/5.34%) are right, but it flags 2 untraced figures and is thinner on what to act on.
- **follow-up-memory**: A (candidate): none; B (baseline): none. Notes: Both keep NVDA and AMD and use the right YTD base (Dec 31 close). A's last turn mostly repeats turn 2, cited. B's last turn explains the gap: costs below gross profit are 10.6% vs 40.1% of revenue, and the gap stays after adding back AMD's charge (FY2025 gross margin 52.2%); all figures recompute but none are linked. B's turn 1 wrongly says Q4 operating margin of 64.9% beat every FY2025 quarter (Q1 FY2025 was 64.92%); that turn is not scored.
- **peer-three**: A (candidate): none; B (baseline): none. Notes: All figures check on both sides (B's AAPL TTM 426,266 at 47.1% gross and 32.2% operating margin). B sets full-year and TTM side by side, names NVDA's five-month staleness, and says part of AMD's YoY gain is the charge not repeating. A compares latest quarters only and flags 2 untraced figures. Neither notes that AAPL is in a different industry.
- **single-latest-quarter**: A (candidate): none; B (baseline): weak_conclusion. Notes: Both get Q4 FY2026 right, with QoQ and YoY. A cites everything, correctly calls operating margin 'essentially level with' Q1 FY2025's 64.92%, and flags the sequential slowdown (22% to 8.9%). B adds segments and names Data Center concentration as the thing to monitor, but calls 64.9% a 'record operating margin in the data on file', which Q1 FY2025 (64.92%) contradicts.

Scores digest: `61f0c7518473067fbc35a25a00ba08a346fabf008a448dcc60bad0159133c82a`.
