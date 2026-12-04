# Blinded comparison 2026-12-04T052836: baseline 2026-11-25T014547 vs candidate 2026-12-04T051114

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T014547 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-04T051114 | yes | `902029bf88f5` | `902029bf88f5` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 4223216266.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| fiscal-year-trap | candidate | baseline | no |
| cause-in-evidence | candidate | baseline | no |
| peer-two | candidate | baseline | no |
| missing-cash-flow | candidate | baseline | no |
| ticker-page-compare | candidate | baseline | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| follow-up-memory | candidate | baseline | no |
| what-changed-gross-margin | candidate | baseline | no |
| missing-segments | baseline | candidate | no |
| single-latest-quarter | baseline | candidate | no |
| segment-drill-down | candidate | baseline | no |
| peer-three | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 18/20 | +8 over 10 pairs | — (no pairs) |
| conclusions_justified | 20/20 | 18/20 | -2 over 10 pairs | — (no pairs) |
| counterarguments | 17/20 | 19/20 | +2 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 22/24 | -2 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 9/20 | -1 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| cause-in-evidence | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| single-latest-quarter | 0 | 0 | 0 | 0 | +1 | -1 | 0 |
| segment-drill-down | 0 | 0 | +1 | -2 | 0 | -1 | -1 |
| peer-three | 0 | 0 | +1 | 0 | 0 | 0 | 0 |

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
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 0 | 1 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 1 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **fiscal-year-trap**: A (candidate): none; B (baseline): none. Notes: Both state the eight-month fiscal-year mismatch and get 3.2x / $285.7B right. B adds a closer calendar match (AAPL FY2025 about 2.0x NVDA FY2026) and says plainly that NVDA FY2024 is missing, but cites nothing; A links every figure and backs its counterpoint with the 58% vs 3% growth figures.
- **cause-in-evidence**: A (candidate): none; B (baseline): none. Notes: Both give the $800M MI308 charge as AMD's attribution. B names and dates the source (8-K Ex. 99.1, 2025-08-05) and sizes it: the add-back restores about 50.2% gross margin but only an 8.7% operating margin, leaving a $264M opex gap. A links each figure to its source but never dates the attribution; its counterpoint is that net income was still $872M positive.
- **peer-two**: A (candidate): none; B (baseline): none. Notes: B gives the expected latest-fiscal-year side-by-side, TTM, NVDA staleness and the quote/bar mismatch, but cites nothing and has one rounding slip (NVDA FY25 net margin shown as 55.9%; 72,880/130,497 = 55.8%). A compares latest quarters only, cites every figure, and gets YTD 5.81% vs 3.17% right. B also puts the scale gap as computed ratios (5x, 20x), which the expectation discourages.
- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both refuse to give FCF and say OCF and capex are not on file. Neither passes net income off as FCF: A calls net income a poor stand-in, and B labels its TTM sums ($41,446M / $5,850M / $5,473M, all correct) as accrual earnings, not cash.
- **ticker-page-compare**: A (candidate): none; B (baseline): none. Notes: Both cover AAPL and NVDA and state the calendar mismatch. B aligns AAPL TTM with NVDA FY2026, catches AAPL's low Q4 FY24 net income base (14,736) flattering NI growth, and flags the quote mismatch; it is uncited and misdescribes AAPL gross margin as 'rising to 47.0% in Q1 FY26' (it fell from 47.18%). A cites everything; its YTD figures 5.81% / 5.34% check out.
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): none. Notes: Both show all eight quarters in order, keep the -$134M loss quarter visible, and attribute it to AMD's filing. A adds the $800M add-back (about 8.7%, still below prior quarters) but carries no citations. B cites the engine values but leaves its own derived deltas (3.76, 0.64, 0.45 pts) unlinked, and flags '4 figures could not be traced'.
- **follow-up-memory**: A (candidate): none; B (baseline): none. Notes: Both keep NVDA then add AMD across turns, and both use the correct YTD window (12-31 close to 08-31 close: 5.81% / 3.17%). B's last turn actually explains the gap: a 50.5-pt operating margin gap = 20.4 gross + 30.1 opex, from $5.9B vs $4.4B of costs. It is uncited, and two loose claims slip in: AMD gross margin '54.0% four straight quarters' (Q3 FY25 was 53.6%) and NVDA operating margin at a 'new high' (64.90% vs 64.92%). A's last turn is fully cited but mostly restates the differences rather than explaining them; turn 1 shows struck-through self-corrections (+5.9% to +6.1%).
- **what-changed-gross-margin**: A (candidate): none; B (baseline): none. Notes: Both say the cause is not in the data. B usefully refuses to read AMD's charge across to NVDA, and shows from implied opex (4,689 to 5,030) that the squeeze was at the gross line. A cites every figure and gives the specific counterpoint that gross margin had already slid 78.35% to 73.03% through FY2025. B has no real counterpoint, and shows Q1 FY25 gross margin as 78.3% (20,406/26,044 = 78.35%, so 78.4%).
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say AMD segment data is not on file and invent no segment figures. A also says outright that the $800M charge is not a revenue figure. B gives only consolidated trends.
- **single-latest-quarter**: A (baseline): none; B (candidate): unstated_gap. Notes: A names Q4 FY2026 with dates and says it ended about 7 months before the cutoff, so later quarters are missing. It also adds segment mix and the quote mismatch, but has no citations and no real counterpoint (it shows FY26 revenue growth as 60.8%; the data gives 60.86%). B is cited and has the better counterpoint (QoQ growth slowed from 22% to 8.9%), but never says the 'latest' quarter is seven months stale. Its struck-through self-corrections (61.0% to 60.8%, 67.9% to 67.7%) leave the corrected figures unlinked.
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A wrongly says NVDA's segment split isn't available, though Q4 FY2026 segments are on file (Data Center 55,200 of 62,100), and gives consolidated margins instead. B gives the full segment table summing to 62,100, states the 88.9% Data Center concentration, and notes that segment data exists for one quarter only.
- **peer-three**: A (candidate): none; B (baseline): none. Notes: Both cover all three companies with correct latest-FY revenue and margins and say the fiscal calendars differ. B adds latest-quarter and TTM tables, NVDA staleness and AMD's charge-depressed comparison base, but is uncited. A cites everything (operating margin 2x AAPL, 4.5x AMD). Neither notes that AAPL is in a different industry.

Scores digest: `a2a86b84a91d52660b1c6b3d9d5c4d269b56c6c0f2888c6969f875d7fa76ebe8`.
