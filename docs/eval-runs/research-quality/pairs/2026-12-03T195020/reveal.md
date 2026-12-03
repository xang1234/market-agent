# Blinded comparison 2026-12-03T195020: baseline 2026-11-25T014547 vs candidate 2026-12-03T193416

## Runs

| arm | run | complete | revision | runner | question set | dataset |
|---|---|---|---|---|---|---|
| baseline | 2026-11-25T014547 | yes | `060549c18984` | `060549c18984` | `2a1d31d1c787` | `9714d6e9321f` |
| candidate | 2026-12-03T193416 | yes | `24c622ff8abb` | `24c622ff8abb` | `2a1d31d1c787` | `9714d6e9321f` |

Seed: 3258359207.

## Mapping

| question | A | B | confounded |
|---|---|---|---|
| peer-three | baseline | candidate | no |
| cause-in-evidence | candidate | baseline | no |
| missing-cash-flow | baseline | candidate | no |
| margin-trend-loss-quarter | baseline | candidate | no |
| fiscal-year-trap | baseline | candidate | no |
| ticker-page-compare | baseline | candidate | no |
| follow-up-memory | candidate | baseline | no |
| peer-two | candidate | baseline | no |
| what-changed-gross-margin | baseline | candidate | no |
| missing-segments | candidate | baseline | no |
| segment-drill-down | baseline | candidate | no |
| single-latest-quarter | baseline | candidate | no |

## Totals by criterion

Each arm's total covers that arm's own scored cells, including questions the other arm didn't answer. Deltas are
candidate minus baseline over the pairs both arms answered and scored: confounded over pairs where a turn names a
different model in each arm or an arm's model wasn't recorded, attributed over the rest.

| criterion | baseline (own scored cells) | candidate (own scored cells) | attributed delta | confounded delta |
|---|---|---|---|---|
| correct_companies | 24/24 | 24/24 | 0 over 12 pairs | — (no pairs) |
| comparable_periods | 20/20 | 19/20 | -1 over 10 pairs | — (no pairs) |
| figures_match_sources | 10/20 | 18/20 | +8 over 10 pairs | — (no pairs) |
| conclusions_justified | 19/20 | 17/20 | -2 over 10 pairs | — (no pairs) |
| counterarguments | 17/20 | 20/20 | +3 over 10 pairs | — (no pairs) |
| no_invented_numbers | 22/24 | 16/24 | -6 over 12 pairs | — (no pairs) |
| decision_useful | 10/20 | 10/20 | 0 over 10 pairs | — (no pairs) |

## Per-question deltas (candidate minus baseline)

| question | correct_companies | comparable_periods | figures_match_sources | conclusions_justified | counterarguments | no_invented_numbers | decision_useful |
|---|---|---|---|---|---|---|---|
| peer-three | 0 | -1 | 0 | -1 | 0 | -1 | 0 |
| cause-in-evidence | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| missing-cash-flow | 0 | — | — | — | — | 0 | — |
| margin-trend-loss-quarter | 0 | 0 | +1 | 0 | 0 | -1 | 0 |
| fiscal-year-trap | 0 | 0 | +1 | 0 | 0 | -2 | 0 |
| ticker-page-compare | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| follow-up-memory | 0 | 0 | +1 | +1 | 0 | +2 | 0 |
| peer-two | 0 | 0 | +1 | 0 | 0 | 0 | 0 |
| what-changed-gross-margin | 0 | 0 | +1 | 0 | +1 | 0 | 0 |
| missing-segments | 0 | — | — | — | — | -2 | — |
| segment-drill-down | 0 | 0 | +1 | -2 | +1 | -1 | 0 |
| single-latest-quarter | 0 | 0 | +1 | 0 | +1 | -1 | 0 |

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
| cause-in-evidence | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-cash-flow | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| margin-trend-loss-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| fiscal-year-trap | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| ticker-page-compare | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 2 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| follow-up-memory | 3 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| peer-two | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| what-changed-gross-margin | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| missing-segments | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| segment-drill-down | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |
| single-latest-quarter | 1 | completed, `anthropic/claude-sonnet-5-5` | completed, `anthropic/claude-sonnet-5-5` |

## Failure labels

Questions carrying each label, per arm; `operational_failure` is set wherever an arm gave no answer.

| label | baseline | candidate |
|---|---|---|
| wrong_subject | 0 | 0 |
| wrong_period | 0 | 1 |
| unsupported_figure | 1 | 2 |
| invented_figure | 0 | 0 |
| weak_conclusion | 1 | 2 |
| missing_counterpoint | 0 | 0 |
| unstated_gap | 0 | 3 |
| operational_failure | 0 | 0 |

## Labels and notes per question

- **peer-three**: A (baseline): none; B (candidate): weak_conclusion, unstated_gap. Notes: A states the fiscal-calendar mismatch and that NVDA's data is five months staler, and every FY/TTM figure checks out. B compares NVDA's Jan-2026 quarter with AAPL's Jun-2026 quarter ('gap is narrowing') without flagging the mismatch, and claims 'both dips were tied to export-control effects' though the data gives no cause for NVDA's Q1 FY2026 dip. Neither notes AAPL is in a different industry.
- **cause-in-evidence**: A (candidate): none; B (baseline): none. Notes: Both give AMD's MI308 export-control attribution as management's. B names and dates the filing (8-K Ex. 99.1, 2025-08-05) and sizes the add-back correctly ($666M, 8.7%), but carries no source links. A cites every figure but leaves the filing undated, and adds the specific counterpoint that net income stayed positive ($872M).
- **missing-cash-flow**: A (baseline): none; B (candidate): none. Notes: Both say plainly that there is no cash flow data and do not pass net income off as FCF. A's TTM sums (41,446 / 5,850 / 5,473) are correct. B's answer has visible strikethrough editing, but it adds no wrong numbers.
- **margin-trend-loss-quarter**: A (baseline): none; B (candidate): unstated_gap. Notes: Both show all eight quarters, the -$134M loss quarter and the cited MI308 attribution. A has no source links but states what the data can't tell (durability, drivers beyond the charge) and gives the ex-charge margin of ~8.7%. B cites every figure but states no data gap.
- **fiscal-year-trap**: A (baseline): none; B (candidate): unsupported_figure. Notes: Both state the eight-month fiscal-year offset, and A adds the closer calendar match (NVDA FY2026, AAPL ~2.0x). B says AAPL's FY2025 quarterly gross margin 'ran 46.88%-47.18%', but the data's low is 46.49% (Q3 FY2025: 43,718/94,036).
- **ticker-page-compare**: A (baseline): none; B (candidate): none. Notes: A builds an aligned AAPL TTM against NVDA's FY2026 (all checks: +4.3% revenue, +16.6% net income), flags AAPL's low Q4 FY24 net-income base and the quote/bar mismatch (231.53 and 178.34 vs quoted previous closes). B is accurate but leans on unaligned single quarters and says 4 of its figures are untraced. Close to a tie, with A's analysis deeper.
- **follow-up-memory**: A (candidate): none; B (baseline): unsupported_figure, weak_conclusion. Notes: Both keep NVDA, add AMD and use the 2025-12-31 to 2026-08-31 YTD (+5.8% / +3.2%). B's turn 3 has the sharper margin-gap decomposition, but it says AMD 'gross margin has been 54.0% for four straight quarters' when Q3 FY2025 was 53.57% (4,953/9,246), as B's own table shows (53.6%). B also says NVDA 'recovered to a new high' when Q1 FY2025's 78.35% gross and 64.92% operating margins are still the highs. A's turn-1 rounding drift (FY2025 $130.4B vs 130,497) is not in the scored turn.
- **peer-two**: A (candidate): wrong_period; B (baseline): none. Notes: B gives the expected latest-fiscal-year side by side plus price change, staleness and AMD's FY2025 net income above operating income, but cites nothing. A uses latest quarters only, with no fiscal-year view, and oddly shows AMD's growth on Q4 FY2025 rather than its latest quarter. Both state scale as computed ratios (24x; 5x/20x).
- **what-changed-gross-margin**: A (baseline): none; B (candidate): none. Notes: Both give the 60.5% trough versus 73.0% and say the cause isn't in the data. A adds the useful opex split (4,689 to 5,030) but cites nothing. B cites every figure and gives a grounded counterpoint: Q4 FY2026's 74.40% is still below the 78.35% peak.
- **missing-segments**: A (candidate): unsupported_figure; B (baseline): none. Notes: Both say plainly that AMD segment data isn't on file, and neither invents a segment figure. A's inline correction reads 'Operating margin rose from ~~10.62%~~ (the sources give 11.37%) [F41]', but F41, Q3 FY2024, is 10.62% (724/6,819), and 11.37% is Q4 FY2024. B is clean.
- **segment-drill-down**: A (baseline): none; B (candidate): weak_conclusion. Notes: A gives the Q4 FY2026 segment table correctly (Data Center 55,200 = 88.9%), notes the concentration and that only one quarter of segment data exists. B wrongly says 'I can't give a segment split for NVDA. The packet has consolidated figures only' when the segment table is on file, so it never answers the question.
- **single-latest-quarter**: A (baseline): none; B (candidate): unstated_gap. Notes: Both get Q4 FY2026's QoQ and YoY numbers right. A states that the quarter is ~7 months old with later quarters missing, adds segment mix and flags the quote mismatch, but cites nothing. B cites everything and makes the grounded counterpoint that sequential growth slowed (8.9% vs 22%), but it never says that two later NVDA quarters are missing.

Scores digest: `5b51a57b5f093126d35079df31fbbafa1014b1204c877e1590ef342818b9a316`.
