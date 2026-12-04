# Blinded comparison 2026-12-04T052833: baseline 2026-11-25T013902 vs candidate 2026-12-04T050341

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T013902 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-04T050341 | yes | `902029bf88f5` | `902029bf88f5` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 3759801209.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| what-changed-gross-margin | baseline | candidate | no |
| single-latest-quarter | candidate | baseline | no |
| ticker-page-compare | candidate | baseline | no |
| missing-segments | baseline | candidate | no |
| peer-three | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| peer-two | baseline | candidate | no |
| follow-up-memory | baseline | candidate | no |
| cause-in-evidence | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| missing-cash-flow | candidate | baseline | no |
| segment-drill-down | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 18/20 | +8 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 17/20 | -2 over 10 pairs | — (no pairs) |
| counterarguments | 16/20 | 19/20 | +3 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 23/24 | -1 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 9/20 | -1 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| what-changed-gross-margin | 0 | 0 | 0 | 0 | +1 | 0 | 0 |
| single-latest-quarter | 0 | 0 | +1 | +1 | +1 | 0 | 0 |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| peer-three | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| fiscal-year-trap | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| peer-two | 0 | 0 | +1 | -1 | 0 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| cause-in-evidence | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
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
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 1 | 2 |
| missing_counterpoint | 2 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **what-changed-gross-margin**: A (baseline): missing_counterpoint; B (candidate): none. Notes: Both get the 60.5% vs 73.0% drop and recovery right and say the cause is not on file. B adds a specific counterpoint grounded in the data (the recovery is 3.95 points short of the 78.35% Q1 FY2025 peak, and margins drifted down through FY2025). A has no citations; B's corrected 12.0% revenue growth carries no link.
- **single-latest-quarter**: A (candidate): none; B (baseline): weak_conclusion. Notes: B's bottom line calls Q4 FY2026 margins 'record-high margins in the data on file', but Q1 FY2025 was higher on all three (78.35/64.92/57.14% vs 74.40/64.90/57.00%). A gets that right and makes the slowdown from +22% to +8.9% sequential growth its counterpoint. B adds the segment mix (correct) and spots that the quote doesn't match the bars, but has no citations.
- **ticker-page-compare**: A (candidate): none; B (baseline): none. Notes: Both are accurate and both state the period mismatch. B names the Sep vs Jan year ends and uses trailing four quarters (426,266 vs 209,911; checked); A cites every figure but only says the data runs to different months. A's 5.34% AAPL YTD is 5.335% from the data, a rounding edge, not an error. The difference is citations, not substance.
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say plainly that AMD segment data is not on file and invent no segment figures. Their consolidated figures all check out. A is more direct and also says the MI308 charge gives no segment revenue.
- **peer-three**: A (baseline): none; B (candidate): none. Notes: A aligns all three on trailing four quarters (AMD 41,446 and 53.9/14.1/13.2%; checked). B uses fiscal years and says they aren't like-for-like. Every figure on both sides is correct. B is cited and A is not. Neither says AAPL is in a different industry, which limits the margin comparison.
- **fiscal-year-trap**: A (baseline): none; B (candidate): none. Notes: Both avoid the trap: they state the eight-month offset (2025-01-26 vs 2025-09-27) and get 3.2x right. A offers NVDA FY2026 as the closer-in-time comparison and says NVDA FY2024 is not on file. B shows the within-year trajectory, but its '55–57%' net margin and corrected AAPL margin range carry no link.
- **peer-two**: A (baseline): none; B (candidate): weak_conclusion. Notes: A gives what the question expects: the latest fiscal year side by side (FY24/FY25 margins checked) plus price change, and it flags AMD's export-charge base and the recency gap. B compares only latest quarters, and its counterpoint 'NVDA's margins are not trending up' goes against the four straight quarterly rises it shows (60.52 → 74.40%).
- **follow-up-memory**: A (baseline): none; B (candidate): none. Notes: Both keep NVDA, add AMD and measure YTD from the 2025-12-31 close (+5.8% vs +3.2%; checked). A's last turn explains more: 5.5x revenue against 25x operating income, calendar-aligned sequential growth (+22.0/+20.3%, +8.9/+11.4%), identical volumes across tickers, and an explicit statement that the data doesn't show fundamentals caused returns. B's last turn is cited but mostly restates margins. Turn-one slips on both sides: A says 64.9% is the series high (Q1 FY2025 had 64.92%), and B says peer data is not on file.
- **cause-in-evidence**: A (baseline): missing_counterpoint; B (candidate): none. Notes: Both credit the cause to AMD, not as fact. A names and dates the source (8-K Ex. 99.1, 2025-08-05) and labels its add-back sizing (666M, 8.7%) as an estimate; B cites the quote but gives no date. B's counterpoint is specific and in the data: net income stayed positive at $872M, an 11.35% margin, above Q1's 9.53%. A has no comparable counterpoint, and it calls 8.7% 'in line with' Q1's 10.8%.
- **margin-trend-loss-quarter**: A (candidate): none; B (baseline): none. Notes: Both list all eight quarters in order, keep the -$134M loss visible and credit the cause to AMD's filing. A is fully cited and shows the flattening (+0.13 and +0.17 points). B is uncited, opens with 'was driven by' before attributing, and adds a useful point: even with the $800M added back, the margin is about 8.7%, still below the quarters around it.
- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both say free cash flow can't be stated without operating cash flow and capex, and neither passes net income off as FCF. B says so outright and declines to back into an estimate. A says the income statement is not a substitute for cash.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A says 'The packet has no segment split for NVDA', but a Q4 FY2026 segment table is on file (Data Center 55,200 of 62,100). It invents no number, but it misstates what is on file and never answers the question. B gives the full split correctly (88.9% Data Center; the segments sum to 62,100), notes the concentration, and says no segment history exists. B is uncited.

Scores digest: `2ac68f940cfda691691d1b499cb8485b7cede717542596ef4e74697400638d50`.
