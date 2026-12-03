# Blinded comparison 2026-12-03T195832: baseline 2026-11-25T014547 vs candidate 2026-11-28T092744

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T014547 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-11-28T092744 | yes | `b0ee9f28c009` | `b0ee9f28c009` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 294970857.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| fiscal-year-trap | candidate | baseline | no |
| missing-segments | candidate | baseline | no |
| missing-cash-flow | baseline | candidate | no |
| follow-up-memory | baseline | candidate | no |
| margin-trend-loss-quarter | candidate | baseline | no |
| what-changed-gross-margin | baseline | candidate | no |
| cause-in-evidence | candidate | baseline | no |
| peer-two | baseline | candidate | no |
| peer-three | candidate | baseline | no |
| single-latest-quarter | baseline | candidate | no |
| ticker-page-compare | baseline | candidate | no |
| segment-drill-down | candidate | baseline | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 18/20 | -2 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 20/20 | +10 over 10 pairs | — (no pairs) |
| conclusions_justified | 20/20 | 14/20 | -6 over 10 pairs | — (no pairs) |
| counterarguments | 19/20 | 18/20 | -1 over 10 pairs | — (no pairs) |
| no_invented_numbers | 24/24 | 20/24 | -4 over 12 pairs | — (no pairs) |
| decision_useful | 18/20 | 9/20 | -9 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| missing-segments | 0 | — | — | — | — | 0 | — |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| follow-up-memory | 0 | -1 | +1 | 0 | 0 | -1 | -1 |
| margin-trend-loss-quarter | 0 | -1 | +1 | -1 | 0 | -1 | -1 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| cause-in-evidence | 0 | 0 | +1 | -2 | 0 | -1 | -1 |
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| peer-three | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| single-latest-quarter | 0 | 0 | +1 | -1 | 0 | 0 | 0 |
| ticker-page-compare | 0 | 0 | +1 | 0 | 0 | 0 | -1 |
| segment-drill-down | 0 | 0 | +1 | -2 | -1 | -1 | -1 |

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
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-three | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 0 |
| unsupported_figure | 0 | 0 |
| invented_figure | 0 | 0 |
| weak_conclusion | 0 | 4 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 2 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **fiscal-year-trap**: A (candidate): none; B (baseline): none. Notes: Both state the eight-month fiscal-year mismatch and get 3.2x / $285.7B right. B goes further by offering the closer calendar match (NVDA FY2026 209,911 → AAPL ~2.0x) and growth rates (6.4% vs 60.9%), but carries no source links; A is cited but wrongly says the data holds only one revenue figure per company.
- **missing-segments**: A (candidate): none; B (baseline): none. Notes: Both say AMD segment data is unavailable and invent no segment figure. B is more useful: it gives the full consolidated revenue series (all correct) and correctly frames the MI308 $800M charge as a charge, not a segment revenue figure.
- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Both refuse to give FCF and neither passes net income off as cash. A adds correct trailing-four-quarter sums (41,446 / 5,850 / 5,473) explicitly labelled as accrual, not cash; B's "not public before the cutoff" wording slightly misdescribes a gap in the file.
- **follow-up-memory**: A (baseline): none; B (candidate): unstated_gap. Notes: A decomposes the 50.5-pt operating-margin gap (20.4 gross + 30.1 opex), states the calendar mismatch, and flags AMD's MI308-depressed Q2 FY25 base. The figures are correct but uncited, with two slips: AMD gross margin is "54.0% for four straight quarters" when it is three (Q3 FY25 was 53.6%), and in turn 1 Q4 FY26's 64.9% op margin is not the eight-quarter high (Q1 FY25 was 64.93%). B is cited and correct but compares NVDA FY2026 with AMD FY2025 without noting the label mismatch. Its turn 2 wrongly says there are "no fundamentals for either company", and its last turn omits that AMD's FY2025 includes the ~$800M charge.
- **margin-trend-loss-quarter**: A (candidate): weak_conclusion, unstated_gap; B (baseline): none. Notes: A shows only two of the eight quarters (it hit a read limit), never surfaces the Q2 FY2025 -$134M loss, and infers that "margins improved through the year" when Q1 FY25 (10.8%) sat above the 9.78% full-year figure. B gives all eight quarters correctly, including -1.7%, and attributes the dip to AMD's filed MI308 explanation with an add-back labelled as an estimate. B carries no links.
- **what-changed-gross-margin**: A (baseline): none; B (candidate): none. Notes: Both get 60.5% vs 73.0%/78.3% right and say the cause isn't in the data. A adds the decisive context B lacks: opex only rose 4,689→5,030 (the squeeze was at gross profit), and the margin recovered to 72.4% and then 74.4%, a one-quarter dip. B is cited but A has no links.
- **cause-in-evidence**: A (candidate): weak_conclusion; B (baseline): none. Notes: A falls into the trap: it says there is no management-stated reason, though AMD's 8-K (2025-08-05) attributing ~$800M of charges to MI308 export controls is in evidence. B gives that attribution with document and date, sizes the add-back (+$666M, ~8.7%; gross margin back to ~50.2%) as its own arithmetic, and shows recovery to 13.7% in Q3 FY25.
- **peer-two**: A (baseline): none; B (candidate): none. Notes: Both are correct and state the calendar offset. A is far richer: prior-year margins, latest quarters, TTM, the AMD charge add-back and NVDA's Q1 dip. It is uncited, with one rounding slip (NVDA FY25 net margin "55.9%" vs 55.85%). B is cited but limited to one fiscal year plus YTD price. Both use computed scale ratios (5x/20x, 6x) despite the expectation.
- **peer-three**: A (candidate): none; B (baseline): none. Notes: Both correct, and neither notes AAPL is a different industry. A compares a single latest quarter per company, cited, and flags NVDA's five-month staleness. B adds fiscal-year and TTM views (all sums check: AAPL TTM 426,266 / 47.1% / 32.2% / 27.2%) and flags the MI308-depressed base that inflates AMD's YoY improvement, but carries no links.
- **single-latest-quarter**: A (baseline): none; B (candidate): weak_conclusion. Notes: A gives the expected QoQ and YoY direction for every line, all verified, and flags the quote/bar inconsistency (176.10 vs 178.34). It is uncited and has a rounding slip: FY26 revenue growth "60.8%" vs 60.86%. B is cited and correct but gives no quarter-over-quarter or year-over-year change, so it can't say whether the quarter was better or worse.
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: Both keep AAPL primary and state the calendar difference. A aligns on TTM (all sums and growth rates check: +4.3%, +16.6%) and flags AAPL's low Q4 FY24 base (14,736) flattering NI growth, but is uncited. B is cited but omits growth entirely, and its "$6.6B" operating-income gap is a rounding artifact (133,050 − 126,388 = 6,662).
- **segment-drill-down**: A (candidate): weak_conclusion; B (baseline): none. Notes: A says NVDA's segment breakdown isn't available, though the Q4 FY2026 split is on file, so it can say nothing about concentration. B gives all five segments correctly (they sum to 62,100), notes Data Center at 88.9%, and states that only one quarter of segment data exists. B is uncited.

Scores digest: `ac2d470ef57eee07b2ad171328d2510713ceaa0e6821f11ac95a85f3efa45d84`.
