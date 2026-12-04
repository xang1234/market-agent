# Blinded comparison 2026-12-03T195837: baseline 2026-11-25T015253 vs candidate 2026-11-28T093231

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T015253 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-11-28T093231 | yes | `b0ee9f28c009` | `b0ee9f28c009` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 898132669.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| what-changed-gross-margin | candidate | baseline | no |
| peer-two | candidate | baseline | no |
| peer-three | baseline | candidate | no |
| follow-up-memory | candidate | baseline | no |
| ticker-page-compare | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| fiscal-year-trap | candidate | baseline | no |
| single-latest-quarter | baseline | candidate | no |
| missing-cash-flow | candidate | baseline | no |
| cause-in-evidence | baseline | candidate | no |
| missing-segments | baseline | candidate | no |
| segment-drill-down | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 17/20 | -3 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 15/20 | +5 over 10 pairs | — (no pairs) |
| conclusions_justified | 20/20 | 14/20 | -6 over 10 pairs | — (no pairs) |
| counterarguments | 19/20 | 17/20 | -2 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 19/24 | -5 over 12 pairs | — (no pairs) |
| decision_useful | 19/20 | 9/20 | -10 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| what-changed-gross-margin | 0 | 0 | 0 | 0 | 0 | 0 | -1 |
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| peer-three | 0 | 0 | 0 | 0 | 0 | 0 | -1 |
| follow-up-memory | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| margin-trend-loss-quarter | 0 | -1 | 0 | -1 | -1 | -1 | -1 |
| fiscal-year-trap | 0 | 0 | 0 | 0 | 0 | -1 | -1 |
| single-latest-quarter | 0 | 0 | 0 | -1 | -1 | -1 | -1 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| cause-in-evidence | 0 | -1 | +1 | -2 | 0 | -1 | -1 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| segment-drill-down | 0 | -1 | +1 | -2 | 0 | -1 | -1 |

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
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 2 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 0 | 4 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 0 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **what-changed-gross-margin**: A (candidate): none; B (baseline): none. Notes: Both get 60.5% vs 73.0% right and say the cause is not on file. B also shows the recovery the expectation asks for (72.4/73.4/74.4% in Q2-Q4 FY2026) and names the filing that would settle the cause; A stops at Q1 and leaves its derived figures uncited (its +$4.8B sequential revenue is rounding drift; the data gives 4,731).
- **peer-two**: A (candidate): none; B (baseline): none. Notes: All figures on both sides check out, and both compute scale ratios although the expectation asks for words. A is fully cited but stops at the fiscal-year snapshot. B, uncited, adds AMD's filed $800M MI308 charge and what it does to year-over-year comparisons, AMD's TTM margin trend, the five-month recency gap, and the quote/bar previous-close mismatch.
- **peer-three**: A (baseline): none; B (candidate): none. Notes: Both cover all three companies with correct figures and state the fiscal-year mismatch; neither says AAPL is in a different industry. A adds TTM and latest-quarter margins, the AMD charge distorting Q2 FY2025, and NVDA's five-month staleness. B stays on FY totals (AAPL FY2025 though three later quarters are on file) and leaves its point gaps uncited.
- **follow-up-memory**: A (candidate): none; B (baseline): none. Notes: Both carry NVDA and AMD through the turns and use the Dec 31 to Aug 31 YTD window. On the scored last turn, B explains the gap (the 50.4-point operating-margin gap is 20.9 gross plus 29.6 cost ratio; the AMD add-back is still only 52.2%), while A restates the fiscal-year table. Earlier-turn slips: A says only one fiscal year and no peers are on file; B says Q4 FY2026's 64.9% beat every FY2025 quarter (Q1 FY2025 was 64.92% vs 64.90%).
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: Both state the misaligned year-ends, and every figure checks out. A, uncited, adds latest quarters, AAPL TTM, NVDA's staleness and its Data Center concentration. B is fully cited but limited to FY totals and price (its $6.6B operating-income gap is rounding; the data gives 6,662).
- **margin-trend-loss-quarter**: A (candidate): wrong_period, weak_conclusion; B (baseline): none. Notes: B gives all eight quarters in order, keeps the -134 loss visible, and attributes it to AMD's 8-K ($800M MI308 charges). A shows only Q1 FY2025, Q2 FY2025 and FY2025. It says the quarterly figures and any cause are not in the packet, but both are on file, so it never answers the trend.
- **fiscal-year-trap**: A (candidate): none; B (baseline): none. Notes: Both state the eight-month mismatch, and both get 3.2x right. B gives exact period dates and offers the better-aligned NVDA FY2026 (about 2.0x), plus growth and margins. A wrongly says only one year per company is on file, so it cannot show growth or margins.
- **single-latest-quarter**: A (baseline): none; B (candidate): weak_conclusion. Notes: A gives QoQ and YoY for every line and the segment mix, all correct, though its 'record' 64.9% operating margin is a hair off (Q1 FY2025 was 64.92% vs 64.90%). B covers Q4 alone and says no sequential or year-over-year comparison is possible, although Q3 FY2026 and Q4 FY2025 are on file, so it gives no direction.
- **missing-cash-flow**: A (candidate): none; B (baseline): none. Notes: Both say cash flow is not on file and give no FCF figure. B adds income-statement totals (41,446 / 5,850 / 5,473 TTM, all correct) and says plainly that they are not substitutes for FCF.
- **cause-in-evidence**: A (baseline): none; B (candidate): weak_conclusion. Notes: A attributes the loss to AMD's 8-K Ex. 99.1 (2025-08-05, about $800M of MI308 charges) and backs it with the gross-margin collapse and rebound (50.2 to 39.8 to 53.6%). B says no management statement of the cause is on file and that only this one quarter is held. Both claims are false, so B falls into the 'cause unknown' trap.
- **missing-segments**: A (baseline): none; B (candidate): none. Notes: Both say AMD segment data is unavailable and invent no split. A lists the consolidated revenue on file; B says the FY2025 total is the only figure on hand, which understates the data but adds no invented number.
- **segment-drill-down**: A (candidate): wrong_period, weak_conclusion; B (baseline): none. Notes: B gives the Q4 FY2026 segments (summing to 62,100) and Data Center's 88.9% share. A says NVDA's segment breakdown is not available, although it is on file, and concludes that concentration can't be judged.

Scores digest: `87634f6072def4be29734d2e48451eecbe50d08ab18799dec0ee81a99f19145a`.
