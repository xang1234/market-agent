# Blinded comparison 2026-12-04T052845: baseline 2026-11-25T013902 vs candidate 2026-12-03T192633

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T013902 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T192633 | yes | `24c622ff8abb` | `24c622ff8abb` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 2642050221.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| missing-cash-flow | baseline | candidate | no |
| segment-drill-down | baseline | candidate | no |
| peer-three | candidate | baseline | no |
| single-latest-quarter | baseline | candidate | no |
| cause-in-evidence | candidate | baseline | no |
| peer-two | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| ticker-page-compare | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| what-changed-gross-margin | candidate | baseline | no |
| missing-segments | candidate | baseline | no |
| follow-up-memory | baseline | candidate | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 20/20 | 0 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 17/20 | +7 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 18/20 | -1 over 10 pairs | — (no pairs) |
| counterarguments | 16/20 | 20/20 | +4 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 23/24 | -1 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 9/20 | -1 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| segment-drill-down | 0 | 0 | +1 | -2 | +1 | -1 | -1 |
| peer-three | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| single-latest-quarter | 0 | 0 | +1 | +1 | +1 | 0 | 0 |
| cause-in-evidence | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| peer-two | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| ticker-page-compare | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| follow-up-memory | 0 | 0 | +1 | 0 | 0 | 0 | 0 |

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
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 1 | 1 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Tie. Both say plainly that there is no cash flow statement, refuse to treat net income as FCF, and use only correct AMD income-statement figures (A's 9.8%/14.4% operating margins and B's quarterly margins all check).
- **segment-drill-down**: A (baseline): none; B (candidate): weak_conclusion. Notes: A wins. A gives the full Q4 FY2026 segment split (Data Center 55,200 = 88.9%, summing to 62,100) and states that only one quarter of segment data is on file. B says 'I can't give a segment split from this data' when that table is on file, then answers with consolidated figures. Those figures are correct, but they miss the question.
- **peer-three**: A (candidate): none; B (baseline): none. Notes: Even on the rubric. B lines up trailing four quarters per company (NVDA 209,911 / AMD 41,446 / AAPL 426,266, all margins check) and lists the gaps, but cites nothing. A cites figures but leaves 2 untraced, and its AMD '+65%' is loose (6,819 to 11,200 is +64.2%). Neither says that AAPL is in a different industry.
- **single-latest-quarter**: A (baseline): weak_conclusion; B (candidate): none. Notes: B edges it. A's QoQ/YoY table, segment mix and quote reconciliation are all correct, but its bottom line claims 'record-high margins in the data on file' when Q1 FY2025 is higher on every margin (GM 78.35% vs 74.40%, OM 64.92% vs 64.90%). B cites every figure and gives a sharper counterpoint: sequential growth slowed from 22% to 8.9%, and gross margin is still 3.9 points below its peak.
- **cause-in-evidence**: A (candidate): none; B (baseline): none. Notes: Both attribute the loss to AMD's filed MI308 export-control explanation (~$800M), not as unattributed fact. B names the 8-K and its date, and its labelled add-back estimate checks (3,859 GP, 666 OI, 8.7%). A cites every figure and adds a real counterpoint: net income held at $872M (11.35%). B has no counterpoint beyond its line-item caveat.
- **peer-two**: A (baseline): none; B (candidate): none. Notes: Close; A fits the expectation better. A gives the latest fiscal year side by side (NVDA FY26 vs AMD FY25 and LTM, all check) plus price change, and states the scale gap in words. B uses misaligned latest quarters and a computed 5.5x ratio, leaves one figure untraced, and rounds loosely (+139% vs 138.4%, +65% vs 64.2%). Its YTD returns (5.81%, 3.17%) are correct.
- **fiscal-year-trap**: A (baseline): none; B (candidate): none. Notes: Both avoid the trap: each states that NVDA FY2025 ends 2025-01-26 and AAPL FY2025 ends 2025-09-27, about eight months apart, and both get 3.2x and the ~$285.7B gap right. B wins only on citations. A's closer-in-time NVDA FY2026 comparison and its 'NVDA FY2024 not on file' gap are both correct.
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: Even on the rubric. A leads with AAPL, states the Sep vs Jan fiscal year-ends, and uses trailing four quarters (426,266 vs 209,911, all margins and growth rates check), but cites nothing. B's figures (YTD 5.34% / 5.81%) are cited except 4 untraced range figures, and it states the period misalignment only at the quarter level.
- **margin-trend-loss-quarter**: A (candidate): none; B (baseline): none. Notes: Both list the eight quarters in order, show the -$134M / -1.74% loss and cite AMD's MI308 attribution. B's labelled add-back (666 / 8.7%, still below neighbouring quarters) is a sharp point, but B states 'was driven by' before attributing it and cites nothing. A cites every figure, and its 3.8pt OM vs 3.9pt GM decomposition checks.
- **what-changed-gross-margin**: A (candidate): none; B (baseline): none. Notes: Both say the cause is not in the data, and B explicitly refuses to borrow AMD's export-control explanation. All figures check (12.51pt drop, cost of revenue 10.6 to 17.4B, +64%). A wins on cited figures and a grounded counterpoint: Q4 FY26 at 74.40% beats Q4 FY25 but is still below 78.35%. B has no real counterpoint.
- **missing-segments**: A (candidate): none; B (baseline): none. Notes: Tie. Both say AMD segment revenue is not on file and invent no segment figures. A's growth rates drift because they are computed from rounded billions ('about 12%' Q3 to Q4 FY25 is 11.4%; 'about 65%' is 64.2%), but none is invented. B is the cleaner of the two.
- **follow-up-memory**: A (baseline): none; B (candidate): none. Notes: Both keep NVDA, then add AMD with the correct 2025-12-31 to 2026-08-31 YTD returns (5.8% / 3.2%). A's last turn explains more: calendar-aligned sequential growth 22.0%/20.3% and 8.9%/11.4%, the identical volume series flagged as an artifact, and correlation kept separate from cause. B's last turn is cited but mostly repeats turn 2. Outside the scored turn: A's turn 1 calls 64.9% the 'highest in the series' (Q1 FY25 was 64.92%), and B's turn 1 gives FY2025 revenue as $130.4B (data: 130,497).

Scores digest: `1616b50e284a078d8bdbded2bb9436466cb19ee3ad10d2576f920a54adbb329e`.
