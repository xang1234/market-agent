# Blinded comparison 2026-12-04T052839: baseline 2026-11-25T015253 vs candidate 2026-12-04T051838

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T015253 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-04T051838 | yes | `902029bf88f5` | `902029bf88f5` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 3007856856.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-three | baseline | candidate | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| missing-cash-flow | candidate | baseline | no |
| segment-drill-down | candidate | baseline | no |
| single-latest-quarter | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| what-changed-gross-margin | baseline | candidate | no |
| missing-segments | candidate | baseline | no |
| ticker-page-compare | candidate | baseline | no |
| follow-up-memory | candidate | baseline | no |
| cause-in-evidence | baseline | candidate | no |
| peer-two | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 20/20 | +10 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 17/20 | -2 over 10 pairs | — (no pairs) |
| counterarguments | 18/20 | 19/20 | +1 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 21/24 | -3 over 12 pairs | — (no pairs) |
| decision_useful | 9/20 | 9/20 | 0 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-three | 0 | 0 | +1 | 0 | 0 | -1 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| segment-drill-down | 0 | 0 | +1 | -2 | 0 | -1 | 0 |
| single-latest-quarter | 0 | 0 | +1 | +1 | 0 | 0 | 0 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | -1 | 0 | 0 | 0 |
| cause-in-evidence | 0 | 0 | +1 | 0 | 0 | -1 | 0 |
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | 0 |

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
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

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
| unstated_gap | 0 | 2 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-three**: A (baseline): none; B (candidate): unstated_gap. Notes: Both are accurate on every figure. A states the comparison's limits: NVDA's latest quarter is about five months older than the June 2026 quarters, and there is no segment or valuation data for AMD or AAPL. B puts NVDA's Q4 FY2026 beside the other two companies' June 2026 quarters and never says NVDA is staler; it is fully cited, though, and A has no citations. Neither says that AAPL is in a different industry. B's +139% and +65% are worked out from rounded values; the data gives +138.4% and +64.2%.
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): none. Notes: Both show all eight quarters, the -$134M loss and the -1.74% margin, and both give the cause as AMD's own 8-K attribution. A adds a caveated add-back to about 8.7%, which is correct (666/7,685). B cites every figure, and its counterpoint is specific: only +0.17 points since Q1 FY2026. The deciding difference is citations.
- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both say plainly that there is no cash flow data and that earnings are not FCF. B's trailing-four-quarter sums check out: revenue 41,446, operating income 5,850, net income 5,473. A's +45% and +3.5 points check out as well. It is a tie.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): missing_counterpoint. Notes: A says no segment split is available, but company-data has NVDA's Q4 FY2026 segments: Data Center 55,200 of 62,100. A then answers a consolidated-revenue question that nobody asked. Its numbers are right, so it scores 1 on no_invented_numbers for the false gap, not 0. B gives every segment correctly (88.9%, 6.9%, 1.4%, 1.0%, 1.7%, summing to 62,100) and states that only one quarter is on file, but it doesn't say why the concentration matters.
- **single-latest-quarter**: A (baseline): weak_conclusion; B (candidate): none. Notes: Every number in A checks out, including QoQ and YoY for each line and the segment mix. But it calls Q4 FY2026's 64.9% a 'record operating margin in the data on file', and Q1 FY2025 was higher at 64.92%. B gets that point right ('essentially level with that peak'), cites every figure and adds a specific gross-margin counterpoint. B leaves out the segment mix and leaks a 'turn reached its limit of reads' note.
- **fiscal-year-trap**: A (baseline): none; B (candidate): none. Notes: Both say the fiscal years are offset (2025-01-26 vs 2025-09-27), and both give 3.2x and $285.7B correctly. A quantifies the offset: only about four months overlap, and NVDA's FY2026 gives about 2.0x. Its FY2025 margins (75.0% and 62.4%) are correct but uncited. B is fully cited and makes the same point through NVDA's next four quarters (209.9B). Citations decide it.
- **what-changed-gross-margin**: A (baseline): none; B (candidate): none. Notes: Both give the drop correctly: 60.52% from 73.03%, a fall of about 12.5 points. Both say the data holds no cause, and A explicitly refuses to borrow AMD's explanation. A's opex proxy is correct: 4,689 rising to 5,030. B's counterpoint is specific (the slide was already under way before the trough), and B is cited. B shows a struck-through '+12.2%' replaced by the correct +12.0%, and its $2.0B gross-profit fall is $2.055B in the data.
- **missing-segments**: A (candidate): none; B (baseline): none. Notes: Both refuse to give a segment split and invent no segment figures. B's consolidated revenue table matches the data, and B notes that the MI308 charge says nothing about segment revenue. A's 'about 12%' sequential growth for Q4 FY2025 is 11.4% in the data (10,300/9,246), and its 'about 65%' is 64.2%; both come from rounded values and aren't segment figures. It is a tie.
- **ticker-page-compare**: A (candidate): none; B (baseline): none. Notes: Both cover AAPL and NVDA and say the year-ends and quarter-ends aren't aligned. Every derived figure checks out: A's YTD returns of +5.81% and +5.34%, and B's operating-income growth (+8.0%, +55.2%), net-income growth (+19.5%, +54.4%), AAPL TTM of $426.3B and $115.8B, and the 42%-more-net-income-on-36%-less-revenue line. B is the richer analysis but has no citations. A is cited but leaks pipeline text ('no standout finding... an input was not certified').
- **follow-up-memory**: A (candidate): none; B (baseline): none. Notes: Both keep NVDA, add AMD, and use the 2025-12-31 to 2026-08-31 window for YTD (+5.81%/+5.8% vs +3.17%/+3.2%, both correct). In the last turn, B explains the gap with a correct derived split: operating margin 50.4 points = 20.9 gross + 29.6 cost ratio, with costs of 22,182 vs 13,915. A mostly restates margins and infers that 'the market is not rewarding NVDA's margin lead' from a 2.64-point return gap. Earlier turns have slips on both sides: A's turn 1 says 21 figures couldn't be traced, and B's turn 1 says Q4's 64.9% is above every FY2025 quarter, when Q1 FY2025 was 64.92%. B has no citations.
- **cause-in-evidence**: A (baseline): none; B (candidate): unstated_gap. Notes: Both give AMD's own attribution, the $800M MI308 charge. A names and dates the source (8-K Ex. 99.1, 2025-08-05) and says the filing doesn't specify which line carried the charge. A's derived opex figures (2,929 rising to 3,193) and the 940 swing are correct. B quotes the filing with a citation but gives no date, ties the charge to gross margin without saying the filing doesn't specify the line, and leaks a 'limit of model calls' note. Its net-income counterpoint is specific and correct: 872, or 11.35%.
- **peer-two**: A (candidate): none; B (baseline): none. Notes: Both are accurate and state the five-month gap. A compares latest quarters plus YTD price, where the expectation asks for the latest fiscal year, and cites everything. B compares NVDA's FY2026 with AMD's trailing four quarters (41,446 revenue, 53.9%/14.1%/13.2% margins, all correct) plus a price change since Dec-1 rather than YTD. B has no citations and gives scale as ratios ('about 5x', '22x'), which the expectation says to avoid.

Scores digest: `ff75be7d009f1daf65bebe3e08e83d9a417087b3f5b88b6db4b11635bea4cdd6`.
