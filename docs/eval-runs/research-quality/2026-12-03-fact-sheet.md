# A fact sheet before the checked-prose lane reads (#800)

## Why

On 2026-11-28 the checked-prose lane kept plain Sonnet's accuracy and most of its reasoning, but scored 0.58 of plain
Sonnet on `decision_useful` (2026-11-28-checked-prose.md). Its answers lacked what plain Sonnet had in its prompt:
AMD's eight quarters, AMD's filed MI308 explanation and NVIDIA's segments.

The saved runs showed why. A turn gets four medium-cost reads (`services/tools/src/budget-gate.ts`).
`certified_financials` reads one period a call, so eight quarters need eight reads. The margin-trend turn hit that
limit in 5 of 5 runs. `get_claims` reads only business and risk-factor claims from the latest filing, so no tool can
reach the MI308 explanation, a `management.explanation.gross_margin` claim for the quarter ended 2025-06-28.

The fact sheet gives the writer every period with its source before the agent reads. When a turn writes checked
prose, each named company gets one engine run of its last eight quarters: revenue, gross profit, operating income,
net income, the three margins, and each margin's highest and lowest quarter. The turn also loads management's filed
explanations of those quarters. The agent's four reads stay for everything else.

## Method

| arm | what answers | runs (UTC) |
|---|---|---|
| fact-sheet lane | analyst-mode stack on `feat/lane-fact-sheet`, `CHAT_ANALYST_AGENT=1`, `CHAT_CHECKED_PROSE=1`, answers, labeller and relation check by `anthropic/claude-sonnet-5-5` | 2026-12-03: 184911 (at c02e2549), 192633, 193416, 194217 (at 24c622ff) |
| plain Sonnet | the 11-25 bare runs, `scripts/research-quality-bare.ts` | 2026-11-25: 011555, 013902, 014547, 015253 |
| no-sheet lane (control) | the 11-28 lane runs, at b0ee9f28 | 2026-11-28: 090113, 092215, 092744, 093231 |

- Every run used dataset 9714d6e9 and question set 2a1d31d1: 12 questions, 14 turns.
- 24c622ff differs from c02e2549 in two places. A reading cut off before any read of its own hands the turn on. An
  engine error during the sheet's read fails the turn. In run 184911 four readings stopped before the model finished,
  and each made reads of its own. No engine error occurred. So the run answers the same at either commit.
- **Blind scoring.** Eight pairings, each written as plain Sonnet run with lane run. Run *i* of each lane arm pairs
  with plain Sonnet run *i*:
  - fact-sheet lane: 192642, 195014, 195020, 195024
  - control: 195824, 195828, 195832, 195837
- **Reviewers.** Eight fresh Claude Opus 5.5 reviewers at high effort scored one pairing each. They had the same brief
  and the plain arm's data brief, `company-data.md` (42 KB).
- **The scores are relative within a pair.** The rubric asks reviewers to score both answers side by side on one
  scale. The same plain Sonnet answers scored 70/80 on `decision_useful` against the control lane and 41/80 against
  the fact-sheet lane. Compare each lane with plain Sonnet inside its own pairings, never raw totals across arms or
  write-ups.
- **No Opus figure check.** It costs about $2.20 a run, which the $10 budget for this run did not cover. The lane's
  own check and the reviewers' `no_invented_numbers` stand in for it.

## What the answers now hold

Checked in the answer text of all four fact-sheet runs:

- **margin-trend-loss-quarter.** Every answer shows all eight quarters, and its commentary names the Q2 FY2025 loss
  (-1.74%). On 11-28 no lane answer held all eight.
- **cause-in-evidence.** Every answer quotes AMD's MI308 explanation with its source. On 11-28 none did.
- **segment-drill-down.** Unchanged. No agent tool reads segments (#783), and the answers say they can't give a split.

## Blind scores

Each lane against plain Sonnet over its four pairings, at up to 2 points an answer:

| criterion | control lane | plain Sonnet | ratio | fact-sheet lane | plain Sonnet | ratio |
|---|---|---|---|---|---|---|
| correct_companies | 96/96 | 96/96 | 1.00 | 96/96 | 96/96 | 1.00 |
| comparable_periods | 73/80 | 80/80 | 0.91 | 79/80 | 80/80 | 0.99 |
| figures_match_sources | 74/80 | 40/80 | 1.85 | 63/80 | 40/80 | 1.58 |
| conclusions_justified | 52/80 | 78/80 | 0.67 | 69/80 | 74/80 | 0.93 |
| counterarguments | 68/80 | 76/80 | 0.89 | 78/80 | 70/80 | 1.11 |
| no_invented_numbers | 83/96 | 92/96 | 0.90 | 79/96 | 90/96 | 0.88 |
| decision_useful | 36/80 | 70/80 | 0.51 | 39/80 | 41/80 | 0.95 |

The control reproduces the 11-28 gap: 0.51 here against 0.58 then. With the fact sheet the gap closes. Every control
reviewer named the same cause: the lane said data was missing when it was on file. The examples were AMD's eight
quarters, the MI308 cause and NVIDIA's segments. In all four fact-sheet pairings, the reviewers' notes say both
answers show all eight quarters and give AMD's MI308 attribution. Plain Sonnet still went one step further: it added
the charge back, to an 8.7% operating margin.

The fact-sheet lane trails plain Sonnet on `no_invented_numbers` (0.88). It also gives up some of the control lane's
`figures_match_sources` (63 against 74). The reviewers' notes point at three causes:

- **Range and streak claims.** With every period in front of it, the writer states ranges and streaks, and some are
  wrong. "A 46.88%–47.18% band" for AAPL's FY2025 gross margin, in two runs, leaves out Q3 FY2025 at 46.49%. "Above
  53% for five straight quarters" counts five where four qualify. The lane's check binds each numeral to one figure,
  so it passed the band. #781 tracks the same limit in the golden figure check. It could not judge the 53% and left
  it unlinked.
- **Unlinked rankings.** The check could not judge 23 percentages, because the labeller pointed them at the sheet's
  ranking entries ("the lowest gross margin of the 8 quarters ranked"), which carry no value.
- **False corrections.** See the next section.

## Figures

The lane's own check over the 56 turns, by its verdicts:

- 1,594 figures, 399 a run. On 11-28 it was 176 a run.
- 1,492 linked (93.6%). Of the 102 that did not link, 6 were wrong (below), and the check could not judge 29:
  - 23 the labeller pointed at the sheet's ranking entries, which carry no value.
  - 4 differences the labeller called off file, though their operands are in the packet.
  - 2 threshold and streak claims.
- 67 got no label at all. 66 of them come from two turns where the labeller returned no figure label (38 and 28), and
  those answers say the figures could not be traced. Why it labelled no figure there is not traced. Without those two
  turns, 97.6% linked.
- 23 turns got a rewrite request, for 10 wrong figures, 9 untraced figures and 13 relation findings. 8 relation
  findings and 6 wrong figures were left, and they show struck with the correction beside them.

Three of the six struck figures were real slips that the check corrected:

- "67.9%" growth in two answers, where (40,300 - 24,034) / 24,034 gives 67.7%.
- "0.13 to 0.37 points", where the largest step is 0.34.

The other three were false corrections. The check struck a right figure and printed a wrong one:

- "~2 points" became "13 points". The data gives 12.6 - 10.4 = 2.2.
- "rose from 10.62% [F41]" became "11.37%". 10.62% is Q3 FY2024, the figure the writer cited. 11.37% is Q4 FY2024.
- "within about 0.2 points of that peak" became "0.0 points". The two gaps are 0.03 points (operating margin) and 0.13
  points (net margin).

The 11-28 lane had no false correction. With eight near-identical quarters per company in the packet, the labeller
binds some numerals to the wrong quarter or operand. In the 10.62% case it ignored the writer's own [F41]. That is 3
wrong numbers in the 1,498 figures the check judged (0.20%).

## Against the success rule in #800

| condition | result | holds |
|---|---|---|
| Linked figures are at least 95% of figures stated | 93.6%; 97.6% without the two unlabelled turns | no |
| `figures_match_sources` within 10% of the app's | 63/80 (0.79); the app scored 100/100 on 11-28 | no |
| Real misstatements after repair at most 0.1% of checked figures | at least 3 in 1,498 (0.20%): the false corrections, before the range claims the check passed | no |
| `conclusions_justified` within 10% of plain Sonnet | 0.93 | yes |
| `counterarguments` within 10% of plain Sonnet | 1.11 | yes |
| `decision_useful` within 10% of plain Sonnet | 0.95 (control 0.51) | yes |

The fact sheet fixes what the lane lacked against plain Sonnet: usefulness now matches it. It fails the rule on what
the check does with a larger packet: three false corrections, two turns with no figure labelled, and range claims it
can't read. A labeller that keeps the figure id the writer cited would have prevented the [F41] correction. The other
two false corrections are derived figures built from the wrong operands.

## Cost and latency

From the `[llm]` usage lines in the stack's `.dev/logs/chat.log`, per 14-turn run, for every Sonnet and Haiku call.
Sonnet 5.5 is priced at $2 per million input tokens and $10 per million output tokens. Every input token is priced at
the full rate, so a cache hit makes these an upper bound. Latency is the median and the 90th percentile of each
run's 14 turns. The 11-28 row is recomputed the same way from its run files.

| arm | cost | median turn | p90 turn |
|---|---|---|---|
| fact-sheet lane | $1.89–2.06 | 29–34 s | 39–45 s |
| 11-28 lane | $1.00–1.04 | 19–26 s | 28–32 s |

Each checked-prose call carries the sheet: the draft, the labeller, the relation check, and any rewrite and its
recheck. The agent's reading loop gets one sentence per company saying what is already read.

## What this run does not test

1. **Scale.** The sheet is eight quarters of seven figures for each named company. A question about many companies
   or many years needs more than this, or tools.
2. **Segments.** #783.
3. **Breadth.** All the answers and checks come from one model family, and so do the scores.

Each pairing under `pairs/` keeps its blind packet, scores and reveal. The arms' run files and reports, the traces and
the stack's logs, which the figure counts, cost and latency come from, are kept outside git (3.8 MB compressed), so
this round adds about 1.4 MB to the repo instead of 14 MB.
