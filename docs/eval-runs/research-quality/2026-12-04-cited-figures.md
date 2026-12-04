# Cited figures and range checks in the checked-prose lane (#800)

## Why

On 2026-12-03 the fact-sheet lane matched plain Sonnet on `decision_useful`, but it failed #800's rule
on what its own check did with the larger packet (2026-12-03-fact-sheet.md):
- it made three false corrections;
- two turns had no figure labelled;
- it passed range claims such as "a 46.88%–47.18% band";
- its answers showed raw "[Fn]" markers.

#824 changed three things:
- **Citations:** the writer cites the entries after each figure, and a figure is struck only when the
  writer cited nothing or when its citation and the labeller name the same entries.
- **Ranges:** lowest, highest, floor and ceiling claims are checked.
- **Raw replies:** each check's raw reply is kept in the turn trace.

This run measures #824 against #800's rule before the lane goes on by default.

## Method

| arm | what answers | runs (UTC) |
|---|---|---|
| cited lane | analyst-mode stack at 902029bf (#824 merged), `CHAT_ANALYST_AGENT=1`, `CHAT_CHECKED_PROSE=1`, answers, labeller and relation check by `anthropic/claude-sonnet-5-5` | 2026-12-04: 045633, 050341, 051114, 051838 |
| plain Sonnet | the 11-25 bare runs, `scripts/research-quality-bare.ts` | 2026-11-25: 011555, 013902, 014547, 015253 |
| fact-sheet lane (control) | the 12-03 lane runs, at c02e2549 and 24c622ff | 2026-12-03: 184911, 192633, 193416, 194217 |

- Every run used dataset 9714d6e9 and question set 2a1d31d1: 12 questions, 14 turns.
- **Blind scoring.** There are eight pairings in one round. Run *i* of each lane arm is paired with plain
  Sonnet run *i*:
  - cited lane: 052830, 052833, 052836, 052839;
  - control: 052842, 052845, 052847, 052850.
- **Reviewers.** Eight fresh Claude Opus 5.5 reviewers, at high effort, scored one pairing each in
  shuffled order. They worked from the same brief and data (`company-data.md`) as on 12-03.
- **The scores are relative within a pair.** Compare each lane with plain Sonnet inside its own pairings.
  Never compare raw totals across arms or write-ups.
- **Committed files.** Each pairing under `pairs/` keeps its blind packet, scores and reveal. The run
  files, traces and logs are kept outside git.

## The lane's own check

From the turn traces of the four runs, 56 turns:

| | 2026-12-04 cited | 2026-12-03 fact sheet |
|---|---|---|
| figures | 1,576 | 1,594 |
| linked | 1,544 (97.97%) | 1,492 (93.6%) |
| struck as wrong | 5 | 6 |
| false corrections among them | 0 | 3 |
| figures with no label | 21, in one turn | 67, 66 of them in two turns |
| raw "[Fn]" markers shown | 0 | 119 in one run's answers |

- **Struck figures.** All five are the writer computing a growth rate from rounded figures. The check gave
  the exact value each time:
  - "12.2%" twice, where the data gives 12.0%;
  - "61.0%" (60.8%);
  - "67.9%" (67.7%);
  - "+5.9%" (+6.1%).
- **Citations.** The writer cited 967 of the 1,576 figures (61%), and 955 of those linked. Five cited
  figures stayed plain, all in the turn below.
- **Rewrites.** 15 turns got a rewrite request: 13 relation findings, 5 wrong figures and 1 untraced
  figure.

## Why figures went unlabelled

The archived 12-03 draft "Analyze NVDA." was replayed through today's labeller. The labeller wrote a
`labels` block with no figures, called it malformed, and repeated it twice more. The parser read the
first block, so the turn counted as labelled while 38 figures went unlabelled.

In this run one turn did the same. Its first block had no figures, but its second block was a correct
labelling, and reading the first left 21 figures unlabelled. Reading the last block that parses fixes
that turn; that fix ships with the default-on change. No turn's labeller failed outright.

## Blind scores

Each lane against plain Sonnet over its four pairings, at up to 2 points an answer:

| criterion | cited lane | plain Sonnet | ratio | control lane | plain Sonnet | ratio |
|---|---|---|---|---|---|---|
| correct_companies | 96/96 | 96/96 | 1.00 | 96/96 | 96/96 | 1.00 |
| comparable_periods | 80/80 | 80/80 | 1.00 | 79/80 | 80/80 | 0.99 |
| figures_match_sources | 75/80 | 40/80 | 1.88 | 66/80 | 40/80 | 1.65 |
| conclusions_justified | 69/80 | 77/80 | 0.90 | 70/80 | 72/80 | 0.97 |
| counterarguments | 77/80 | 69/80 | 1.12 | 78/80 | 67/80 | 1.16 |
| no_invented_numbers | 89/96 | 96/96 | 0.93 | 81/96 | 92/96 | 0.88 |
| decision_useful | 36/80 | 39/80 | 0.92 | 37/80 | 45/80 | 0.82 |

**No wrong number.** No reviewer scored a cited-lane answer 0 on `no_invented_numbers`. In the same round
the control lane got five 0s, each of a kind the cited lane's check now catches:
- the "46.88%–47.18%" band, twice;
- "above 53% for five straight quarters";
- the false correction of "~2 points" to "13 points";
- "+19%" growth computed from rounded figures, where the data gives +20.3%.

Plain Sonnet got two 0s, both in the control pairings: "seven months" for a five-month gap, and "54.0%
for four straight quarters".

**Where the cited lane lost points:**
- **segment-drill-down:** all four answers say NVDA has no segment split, though the data has one. No
  agent tool reads segments (#783), and the control does the same. This one question cost 8 points on
  `conclusions_justified` and 4 on `no_invented_numbers`, and it scored 0 on `decision_useful` in all
  four pairings.
- **Gaps left unstated:** the "latest" NVDA quarter is seven months older than the cutoff, and five
  months older than the quarters beside it in peer-three.
- **Conclusions:**
  - one counterpoint ("NVDA's margins are not trending up") contradicts the four rises it shows;
  - two follow-up turns restate the previous turn instead of explaining the gap.
- **Uncited figures:** corrected and derived figures carry no link. One reviewer also noted lane notes
  such as "the turn reached its limit of reads".

## Against the success rule in #800

| condition | result | holds |
|---|---|---|
| Linked figures are at least 95% of figures stated | 97.97% | yes |
| `figures_match_sources` within 10% of the app's | 75/80 (0.94); the app scored 100/100 on 11-28 | yes |
| Real misstatements after repair at most 0.1% of checked figures | 0 false corrections; no reviewer found a wrong number | yes |
| `conclusions_justified` within 10% of plain Sonnet | 69/77 = 0.896 | no, by one point |
| `counterarguments` within 10% of plain Sonnet | 1.12 | yes |
| `decision_useful` within 10% of plain Sonnet | 0.92 (control 0.82 in this round) | yes |

The lane passes five of the six conditions. The sixth misses by one point. Its largest loss is the
segment question, which the lane can't answer until a tool reads segments (#783).

## Cost and latency

From the `[llm]` usage lines, per 14-turn run, priced at Sonnet 5.5's $2 and $10 per million input and
output tokens. Every input token is priced at the full rate, so these are upper bounds.

| arm | cost | median turn | p90 turn |
|---|---|---|---|
| cited lane | $1.86–1.98 | 30.6–32.9 s | 38.4–42.9 s |
| 12-03 fact-sheet lane | $1.89–2.06 | 29–34 s | 39–45 s |

The four runs and the labeller replay cost $7.82.

## What this run does not test

1. **Segments** (#783).
2. **Breadth.** The answers, the checks and the scores all come from one model family.
3. **Scale.** The fact sheet holds eight quarters for each named company.
