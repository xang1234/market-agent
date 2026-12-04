# Blinded comparison 2026-12-04T052830: baseline 2026-11-25T011555 vs candidate 2026-12-04T045633

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T011555 | yes | `0fbc2ef668f7` | `0fbc2ef668f7` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-04T045633 | yes | `902029bf88f5` | `902029bf88f5` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 2651382026.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-two | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| what-changed-gross-margin | baseline | candidate | no |
| ticker-page-compare | baseline | candidate | no |
| segment-drill-down | baseline | candidate | no |
| fiscal-year-trap | candidate | baseline | no |
| follow-up-memory | baseline | candidate | no |
| missing-cash-flow | baseline | candidate | no |
| cause-in-evidence | baseline | candidate | no |
| single-latest-quarter | baseline | candidate | no |
| missing-segments | candidate | baseline | no |
| peer-three | baseline | candidate | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 19/20 | +9 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 17/20 | -2 over 10 pairs | — (no pairs) |
| counterarguments | 18/20 | 20/20 | +2 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 23/24 | -1 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 9/20 | -1 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | +1 | -1 | -1 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | -1 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| cause-in-evidence | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| single-latest-quarter | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| peer-three | 0 | 0 | +1 | +1 | 0 | 0 | 0 |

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
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 1 | 2 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-two**: A (baseline): none; B (candidate): none. Notes: Every figure in both answers checks out (A: +60.9%, 70.8% GM, AMD TTM 41,446/5,850/5,473; B: YTD 5.81%/3.17%, 5.5x). A gives the expected latest-fiscal-year side by side and flags the 7-month reporting stagger and the quote-vs-bar mismatch, but nothing is cited. B cites every figure but shows only offset 8-quarter windows with no annual comparison, and leaves a visible struck-through self-correction in its counterpoint.
- **margin-trend-loss-quarter**: A (candidate): none; B (baseline): none. Notes: Both show all eight quarters in order, keep the -$134M loss quarter visible, and give the MI308 charge as AMD's attribution. A cites the filing and every margin. B's table is correct and its labelled add-back (666 / 7,685 = 8.7%) is right, but it carries no citations. Its 'recent gains 0.1 to 0.2 points per quarter' understates the 0.34-point Q3-to-Q4 FY2025 step.
- **what-changed-gross-margin**: A (baseline): none; B (candidate): none. Notes: Both get the 73.0% to 60.5% drop and the recovery right, and both say the cause is not on file. A goes further: implied cost of revenue rose 10,608 to 17,394 while implied opex rose only about 0.34B, and it refuses to carry over AMD's explanation. It cites nothing, though. B cites every figure and frames the incomplete recovery (74.40% vs 78.35%) as a counterpoint.
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: Both state the fiscal mismatch and all their figures are right. A: AAPL TTM 426,266, +4.3% on the prior four quarters (408,625), NI 112.0B vs 112.5B. B: AAPL YTD 5.34%, NVDA revenue about 64% of AAPL's. The deciding difference is sourcing: B cites every figure and A cites none. A adds the annual view and the quote-vs-bar mismatch.
- **segment-drill-down**: A (baseline): none; B (candidate): weak_conclusion. Notes: A answers correctly: the Q4 FY2026 segment table sums to 62,100, Data Center is 88.9%, and it says only one quarter of segment data exists. B wrongly says no segment split is available, though the Q4 FY2026 segment table is in the data. It falls back to consolidated figures, so the question goes unanswered.
- **fiscal-year-trap**: A (candidate): none; B (baseline): none. Notes: Both avoid the trap: 416,161 vs 130,497 (3.2x), with fiscal year-ends stated. B names the eight-month offset outright, adds NVDA FY2026 as the closer-in-time figure, and states that NVDA has no FY2024 annual figure, but it cites nothing. A cites every figure, though its Q1 FY2025 net-margin line pairs fiscal quarters eight months apart.
- **follow-up-memory**: A (baseline): none; B (candidate): weak_conclusion. Notes: Both keep NVDA, add AMD, and use the 2025-12-31 to 2026-08-31 YTD window (5.81%/3.17%). A's last turn really explains the gap: implied opex 5,900 vs 4,440, and about 60/40 of the 50.5-point operating-margin gap is opex vs gross margin. It also corrects its own turn-2 error (AMD Q4 FY25 operating margin given as 11.7%; the data gives 14.08%), but nothing is cited. B's last turn cites everything but mostly restates turn 2 without explaining why the companies differ.
- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Both say plainly that free cash flow is not on file, refuse to use net income as a stand-in, and give only correct income-statement context. This pair is a tie.
- **cause-in-evidence**: A (baseline): none; B (candidate): none. Notes: Both give the MI308 charge as AMD's own attribution. A sizes it correctly (3,859 GP, +666 OI, 8.7%) and finds the unexplained roughly $264M opex rise (3,193 vs 2,929), but neither cites nor dates the filing. B quotes the filing with a citation and notes net income stayed positive (872), but leaves its 14.38% figure uncited and misses the opex rise.
- **single-latest-quarter**: A (baseline): none; B (candidate): none. Notes: Both get Q4 FY2026 right, quarter on quarter and year on year (A: +10.4%/+11.9%/+10.9% QoQ; B: +68% OI YoY). A adds the segment mix and opex leverage (+380 bps OM vs +140 bps GM) but cites nothing and never raises the sequential slowdown. B cites everything and makes the 22% to 8.9% sequential slowdown its counterpoint.
- **missing-segments**: A (candidate): none; B (baseline): none. Notes: Both say AMD segment data is unavailable and invent no segment figures. B is more precise, noting that only NVDA has a segment table and listing consolidated revenue exactly. Otherwise this pair is a tie.
- **peer-three**: A (baseline): weak_conclusion; B (candidate): none. Notes: All three companies are covered with correct annual and latest-quarter margins on both sides (A's AAPL TTM 47.1%/32.2% checks out). Neither notes that AAPL is a different industry. A says NVDA revenue 'nearly doubled' from 44.1bn to 62.1bn, which is only +41% (1.41x), and A cites nothing. B cites every figure, though its AAPL '+2%' compares a September quarter with a June quarter.

Scores digest: `abd797c1c42d7b63f633603c387ec219191eb3396698297c8a77742955cc480e`.
