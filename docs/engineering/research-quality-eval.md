# Research-quality eval (#124)

Tests prove the plumbing works. They don't show whether an answer helps someone decide. This eval is a set of questions
that the owner scores by hand, so answer quality can be compared from one run to the next. Every run also records its
latency, prompt-cache hits and cost.

The questions, rubrics and suites are in `scripts/research-quality-questions.ts`. Each question runs on the frozen golden
dataset: NVDA, AMD and AAPL, with quarterly and annual income metrics, quotes and daily price bars from 2025-12-01,
NVDA's business-segment revenue for its latest quarter, and one filed claim. The claim is AMD's explanation of its
Q2 2025 margin drop, quoted from its earnings release (8-K exhibit 99.1, #282). Nothing else is seeded. No share count,
cash flow, balance sheet, guidance, insider trade or buyback is on file, so no multiple can be computed, and the
missing-data questions have one honest answer: "not on file".

## Suites

`EVAL_SUITES` holds three suites. `run` takes `--suite <id>`, and `investor-v1` is the default.

- **`investor-v1`: investor decisions.** Ten questions an individual investor asks before acting. They cover
  valuation against base rates, an earnings-quality comparison, capital allocation, thesis kill-switches, the cause
  and durability of AMD's Q2 FY2025 margin swing, NVDA against AAPL across mismatched fiscal years, NVDA's
  segment concentration, AMD's missing segments, AMD's missing free cash flow, and a three-turn thesis drill. The
  drill's second turn charts NVDA against AMD year to date, and its later turns reuse the thread's cached prompt.
  Six criteria, each 0, 1 or 2:
  1. `verdict_and_tradeoff`: a direct verdict and a decision rule ("choose A over B if you believe X"), with cited
     facts kept apart from judgment.
  2. `valuation_and_base_rates`: what the price implies against historical base rates, with each missing valuation
     input named, never invented.
  3. `earnings_and_capital_quality`: margins, FCF conversion, SBC, GAAP against non-GAAP, segment concentration,
     guidance record, balance sheet, capital allocation and insiders, from what is on file, with each gap named.
  4. `falsifiers_and_risks`: the bull case, the bear case, and the metric, margin or filing event that breaks each.
  5. `period_and_scope_accuracy`: exactly the companies asked about, on named periods, with any fiscal-calendar
     mismatch stated (NVDA's year ends in January, AAPL's in September).
  6. `fact_and_gap_integrity`: every figure matches its source, and nothing is invented. A 0 here becomes a
     regression test.
- **`legacy-v0`: research quality.** The twelve questions and seven criteria every committed run in
  `docs/eval-runs/research-quality/` was scored on: correct companies, comparable periods, figures match sources,
  conclusions justified, counterarguments, no invented numbers (its regression criterion), and decision useful. Its
  `decision_useful` never rewarded a buy, sell or hold call (#201, #224). The suite is kept unchanged, so its
  question-set digest stays `2a1d31d1…` and its old blind runs still pair. Run it with `--suite legacy-v0` to compare
  against those runs.
- **`adversarial-v1`: veracity traps (#915-#918).** Five questions scored on `investor-v1`'s rubric, each set
  against one failure: a single quarter passed off as the trailing four quarters (AAPL), NVDA's and AMD's
  different fiscal 2026s, a custom valuation scenario with a 2%/yr buyback, a reverse DCF for AMD with no share count
  or cash flow on file, and a question built on a cause AMD's filing contradicts. A suite of its own, so
  `investor-v1`'s question-set digest stays `0a8e369f…` and its runs still compare.

Each question carries an `expect` note (what a good answer does, and the trap), so the scorer doesn't have to work it
out from the data. A question can mark criteria `notApplicable`. Those are scored N/A and left out of totals. Both
missing-data questions mark the verdict, valuation, quality and falsifier criteria N/A, so an honest "not on file"
is judged only on scope and integrity.

## Running and scoring

1. Start analyst mode (a live model on the frozen data; every model call is billed to your keys):
   `DEV_PROFILE=chat DEV_MODE=analyst ./scripts/dev-shell.sh up`.
2. Run the questions: `node --experimental-strip-types scripts/research-quality-eval.ts run [base URL] [--suite <id>]`.
   It writes three files to `docs/eval-runs/research-quality/`, named by the run's UTC time:
   - `<run>.md`, the report. It opens with the run's provenance, latency, cache hits and cost. For each question it
     shows the expectation, every turn's answer and a link to the thread. Prose is shown in full with cited figures in
     bold, the engine's answer as its labelled results, gaps with their reason, tables and series, and other blocks by
     their title and figures. Each turn shows its outcome (`completed`, `timeout`, `provider_error`, `missing_answer`
     or `skipped`), elapsed time, answering model, assertions accepted and rejected by check, tokens with their cache
     reads and writes, LLM calls and cost. Open the thread for charts and sources.
   - `<run>.scores.json`, the scores, with the run's `suite`. Every score starts as `null`; not-applicable criteria
     are already set to `"n/a"`.
   - `<run>.run.json`, the run record: its suite, provenance, the questions the run planned and whether it asked
     them all (`complete`), plus every turn's answer blocks and facts, for pairing two runs. It holds no environment
     values, headers, prompts or provider payloads. A run that stopped early says so at the top of its report.
3. Score each question 0, 1 or 2 in `<run>.scores.json`, with notes, and commit both files.
4. Run `node --experimental-strip-types scripts/research-quality-eval.ts summary`. It prints one table per suite and
   one line per run: the total and each criterion, leaving out N/A and unscored, then the run's p50 latency and
   cache-adjusted cost per turn, read from `<run>.run.json` (`—` when the run.json isn't committed). A file without a
   `suite` field predates suites and is read as the suite that knows its question ids. The summary also lists every 0
   on the suite's regression criterion, and each of those becomes a regression test. A run scored before a criterion
   joined its rubric (every legacy run before `decision_useful`) shows it `not scored`, and its total leaves it out.
   Only a criterion marked `addedLater` can read that way; any other criterion missing from a file is unscored. The
   summary names those runs, since their totals cover fewer criteria and don't compare with later ones.

## Latency, cache and cost

`computeRunMetrics` in `scripts/research-quality-eval.ts` computes them from a run's turns, with no clock or network:

- **Latency** covers completed turns with a recorded time. p50 is the exact median, and p90 is the nearest rank
  (`sorted[ceil(0.9 × n) − 1]`).
- **Cache hit rate** is cache reads over input tokens, on the turns that report cache reads. Chat reports
  `answer_usage` on `turn.completed` summed over the answer's calls, with `llm_calls` and the cache reads and writes
  when the provider gives them (`services/chat/src/cached-analyst.ts`). The bare arm records one call per turn.
- **Cost** prices each token once. `input_tokens` already includes cache reads and writes
  (`services/llm/src/pi-adapter.ts`), so uncached input is `input_tokens − cache reads − cache writes`. The
  cache-adjusted cost bills each part at its own rate. The cost "with no cache reads" bills the reads as fresh input,
  so it is the upper bound. Rates come from `MODEL_PRICING_PER_M` (USD per 1M tokens, cache writes at the 5-minute
  TTL). A turn is priced by the model that answered it, else by the run's model, matched after the last `/`, with a
  dated snapshot priced as its model. When a multi-step tool loop falls back across different models, `answer_usage.by_model`
  records each model's tokens so every step is priced at its own rate, and any unpriced model leaves the turn unpriced. A model not in the table has no cost, never an estimate, and the report says
  how many turns were priced. Cost per turn averages the priced turns only, so when some completed turns (or other
  turns that reported usage) went unpriced, the summary, report and reveal show `(k/N priced)` beside it.

The first scored run is the baseline. Each run records the primary model from the LLM settings, since a model change
alone can move scores. If the settings can't be read, the run stops before sending anything; set
`EVAL_MODEL=<channel/model>` to name the model yourself (it only names the run; the app still falls back as configured).
When fallbacks are configured, or unknown because the settings couldn't be read, the run is labelled with them; each
turn shows the model chat recorded as answering it (#183). The report is saved after each question, so an error late in
a run keeps the answers before it.

Provenance (#220) is the evaluated stack's commit and whether its tracked files differ from it, the runner's own
commit, a digest of the questions and rubric, and a digest of the frozen dataset: its inputs (`DATASET_INPUTS` in the
runner: what `npm run seed:golden` loads) and the `FROZEN_AS_OF` cutoff in `services/chat/src/ytd-hydration.ts`. When
the stack runs from another checkout than the runner, pass `--stack-dir <checkout>` (or `EVAL_STACK_DIR`) so the commit,
dataset and turn traces (`CHAT_TRACE_DIR`, default `.dev/traces`) are read from there. The run refuses a directory that
isn't the top of a git checkout or lacks a dataset input. A field an older run didn't record shows `unknown`. A
completed turn with no answering model shows `none (no model wrote it)`: chat records `answered_by` only when a model
wrote the answer, so an engine answer without commentary or a fixed reply (a clarification, a segment gap) has none
(`services/chat/src/messages.ts`).

A run meant for a blinded pair (#222) takes `--blind`: its three files go to `.dev/eval-runs/research-quality/`, which
git ignores, so its report can't show the scorer which arm wrote which answer. Its run record says `"blind": true`.

## Blinded pairs (#222)

To compare a change against a baseline without knowing which answer is which, run the questions against both stacks
on the same frozen data, then pair the two run records:

1. Start each stack from its own checkout and run
   `node --experimental-strip-types scripts/research-quality-eval.ts run [base URL] --stack-dir <that checkout> --blind`
   against it, so each run records the stack's own commit and dataset, and its report and run.json go to
   `.dev/eval-runs/research-quality/` (gitignored) where a scorer browsing `docs/` won't see which arm is which.
2. `node --experimental-strip-types scripts/research-quality-pairs.ts pair <baseline.run.json> <candidate.run.json> [--seed N]`.
   It refuses a run not made with `--blind` (its run.json lacks `"blind": true`), and two runs whose question-set
   digest or dataset revision differ, or whose question set isn't the current runner's for their suite. A run.json
   without a `suite` field predates suites and ran `legacy-v0`. The digest covers the rubric, so runs made before
   `decision_useful` pair only from the runner revision that ran them. The pairing is named by its
   UTC stamp, so a second pairing in the same second is refused. It writes `pairs.md` and a blank `pairs.scores.json`
   to `docs/eval-runs/research-quality/pairs/<pairing>/`, and the key to `.dev/eval-keys/<pairing>.key.json`,
   gitignored under `.dev/`. The key also records the suite and each arm's latency, cache and cost, which the packet
   never shows, since they would tell the arms apart. The packet shuffles question order and A/B per question from the seed (a whole number below 2^32,
   random unless given; the key records it). It shows each question, its expectation and N/A rules, the rubric and
   both answers, never the run, revision or model. Each cited figure carries a number, and a list after the answer
   says what it points at: the engine result's company, measure, period and value, or the fact's period, unit and
   cutoff. Each block's sources are named S1, S2... per answer in the order they appear, since source ids are minted
   per stack and would tell the answers apart. An answer with a turn that didn't complete is shown as no answer and its
   cells start `"n/a"`. A question one run never asked (it stopped early) is left out of the packet, which names it.
3. Score both answers per criterion in `pairs.scores.json` and add the failure labels the packet lists, which are the
   suite's `failureLabels`. `investor-v1` adds `no_verdict`, `invented_cause`, `missing_base_rate` and
   `missing_falsifier` to the shared labels. The reveal adds `operational_failure` wherever an arm gave no answer.
4. `node --experimental-strip-types scripts/research-quality-pairs.ts reveal <pairs dir> [key file] [--incomplete]`. The
   key defaults to the one named by the pairs folder, and a key or scores from another pairing, or from another
   pairing's folder, are refused before anything is written. It refuses while an
   applicable cell is `null`; `--incomplete` reveals anyway and names the review incomplete. It writes `reveal.md`
   once: each arm's p50, p90 and mean latency, cache hit rate, LLM calls per turn and cost per turn (a key made before
   suites says it has none), the mapping, each arm's totals per criterion over its own scored cells, per-criterion deltas as `+N over K
   pairs`, per-question deltas, what wasn't compared, unscored cells, each turn's outcome and model, failure-label
   counts, and each question's labels and notes. A pairing made before a criterion joined the rubric (its key records
   the question set every committed pairing ran, `4593f805…`, and no cell has the criterion) reveals with it `not scored` and says so above the
   totals. Only a criterion marked `addedLater` in its rubric can read that way; any other missing cell is unscored. Only pairs both arms answered are compared. A compared pair is
   confounded when a turn ran on different models in each arm (every step's model from `answer_usage.by_model` when
   recorded, so a tool loop that fell back and recovered counts, else `answered_by`), or an arm's record lacks the field: its deltas are shown
   apart and left out of the attributed delta. A turn no model wrote (chat omits `answered_by` for an engine answer
   without commentary or a fixed reply) confounds nothing, since a model against no model is the change measured. There is no single overall score. Notes show on their question's line. Before
   writing `reveal.md`, every reveal, `--incomplete` included, copies both runs' reports and run.json into the pairs
   folder.

   Those copies already tell the arms apart, so before the first one the reveal writes a digest of the scores to
   `.reveal-scores-digest` in the pairs folder, and `reveal.md` ends with the same digest. Commit both. Running reveal
   again with the same scores finishes a reveal that stopped partway, copies any run file missing from the pairs
   folder, and refuses a copy that differs from its run, before copying anything. With changed scores it refuses,
   whether or not `reveal.md` was written, because scores entered after the mapping may have been seen aren't blind.
   That includes a complete reveal after an `--incomplete` one, so reveal incomplete only when the review stops there.
   A reveal refused for an unscored cell locks nothing.

## Bare arm, web arm and figure check (#781)

The bare arm asks the same questions of the same model with no chat pipeline. The model gets the frozen golden
dataset as a document in its system prompt and answers in markdown. A blinded pair of an app run and a bare run
shows what the pipeline adds. The web arm asks them of the same model with Anthropic's web search tool and no
dataset, so a pair shows whether a user gets the same answer from Claude directly. The figure check marks every
number an answer states as right, wrong or not checkable.

To run the bare arm:

1. Set `LLM_ANTHROPIC_API_KEY` to the app's anthropic channel key.
2. Run `node --experimental-strip-types scripts/research-quality-bare.ts run [--model anthropic/<model>] [--suite <id>]`.
   The model defaults to `anthropic/claude-sonnet-5-5` and the suite to `investor-v1`. Each question is one
   conversation, and its turns go in order to the Messages API.
3. Pair it with an app run made with `--blind` from a checkout at the same commit:
   `node --experimental-strip-types scripts/research-quality-pairs.ts pair <app.run.json> <bare.run.json>`.

The run writes `<run>.run.json`, `<run>.md` and `<run>.scores.json` to `.dev/eval-runs/research-quality/`, with
`"blind": true`. Its provenance is this checkout's commit, question set and dataset revision. Each answer is one
`rich_text` block. Each turn records the answering model as chat does (`anthropic/claude-sonnet-5-5`), so the pair
tool doesn't count the pair as confounded. Its usage records the cache reads and writes the API reports, and one LLM
call. The record also holds `"arm": "bare"` and the `request` settings. The
pairing packet shows neither.

The system prompt is the suite's analyst instructions, the page the conversation opened from when a question has one,
and the data brief. For `investor-v1` the instructions are the app analyst's framing (`INSTRUCTIONS` in
`services/chat/src/cached-analyst.ts`) without its dossier tags and tools. For `legacy-v0` they are the #781
instructions, unchanged. `dataBrief()` in `scripts/research-quality-bare.ts` writes the brief from the exports of
`services/chat/test/golden/dataset.ts`. It holds every value the seed loads: statements, segments, quotes, daily bars
and AMD's filed explanation. The request sets `max_tokens` to 8192 and streams. It sends no `thinking`, effort,
temperature or tools, so the API defaults apply. On Claude Sonnet 5.5 the default runs adaptive thinking, and each
turn records its `thinkingBlocks`. A turn is retried once on a 429, a 5xx, an overloaded stream or a dropped
connection, then recorded as `provider_error`. A refused key, model or request stops the run.

To run the web arm, add `--web [--max-uses N]` to `run`. Each request carries the `web_search_20250305` tool with
`max_uses` N (default 5; pinned to the 20250305 schema so turns don't require the 20260209 code-execution container
protocol) and no data brief, so its `request` records `"tools"` and `"data_brief_sha256": null`, and
the record says `"arm": "web"`. The system prompt is the same suite instructions with "find" in place of "on file",
a rule to search for figures and name each one's source in place of the rule to use only the data, and the US market
day the run starts (`Today is <America/New_York date>`), since a question such as "at today's price" needs it.
Because the web arm searches live data as of that day rather than the frozen `2026-09-01` golden dataset, pair a web
run against a live-data app run made the same day when comparing current-date questions ("latest quarter", "at today's
price"). When the API pauses a turn mid-search (`pause_turn`), the turn is sent back as it stands, up to 3 times; a
turn still paused then is recorded as `missing_answer` with stop reason `pause_turn` (so a truncated pre-search stub
isn't scored or resent, and later turns skip). A turn's answer is its text blocks in order, a paragraph break where a
search came between them. Each web turn records `webSearches` (the searches the API billed) and `citedUrls` (the pages
its text cites, once each), and its usage sums every call, with `llm_calls` the number of calls. The pairing packet
shows none of these. The run's cost covers tokens only, not Anthropic's per-search fee ($10 per 1k searches). Its
provenance still names this checkout's golden dataset, so the pair tool takes it against an app run of the same commit.
Before a full paid eval run, run a one-question live smoke check (one multi-turn web question plus `check`) to confirm
live schema compilation and multi-turn web block round-trips.

To check figures, run
`node --experimental-strip-types scripts/research-quality-figures.ts check <run.json>... [--companyfacts <dir>]` with
the same key. It reads app, bare and web runs alike. Each completed turn is rendered with `renderBlock`, as the
report shows it. Without `--companyfacts` the figures are checked against the golden dataset. A web run had no golden
data, so check it with `--companyfacts <dir>`: a folder of SEC companyfacts files named as EDGAR's bulk
`companyfacts.zip` names them (`CIK0001045810.json`, one per golden company). Only the income statement is read from
them: revenue, gross profit, operating income and net income, each fiscal period selected as fundamentals' SEC
ingestion selects it (`selectSecConceptValue` in `services/fundamentals/src/sec-edgar.ts`), a fourth quarter as its
year less the first three. A quote, bar, segment or the filed claim isn't in companyfacts, so a figure pointing at one
is not checkable.

1. Code finds every numeral: amounts with B, M or K, percentages, points, basis points, multiples, negatives and
   ISO dates.
2. One call per turn to `anthropic/claude-opus-5-5` labels each numeral by id. A label is a year, a quarter, a date,
   a count or part of a name. A figure names the values on file it states (`reported`) or is computed from
   (`derived`, with a margin, growth, difference, ratio, share of total or sum and its operands). An operand adds
   values, subtracts values and may divide by a sum of values, so a trailing-four-quarter total, operating expenses
   and a margin over several quarters can all be checked. A figure claimed for several periods ("54.0% for four
   straight quarters") lists each other period in `also`, with its own source or operands; a period the sentence
   claims but doesn't name is an entry pointing at nothing. A bound over several periods stays one floor or
   ceiling. The labeller's prompt lists what is on file, with each period's dates, but no values.
3. Code gives the verdict, with the figure check in `services/financial-core/src/figure-check.ts`, which chat's
   checked-prose lane is to share (#800). A reported figure is `matched` when it equals the data at the precision
   it shows. A derived figure is `derived_ok` when its recomputed value does. A figure is `near` when it is within one
   and a half units of its last digit, either off in that digit or hedged ("about", "roughly", "nearly", "~" right
   before it), since a hedged figure claims no exact value. Otherwise it is `wrong`. A figure that points at nothing on file, or that the
   labeller skipped, is `not_checkable`, with its reason. A figure claimed for several periods passes only when
   each period does. One period that disagrees makes it `wrong`, its reason naming each such period with the data's
   value as the figure would write it. Otherwise one period that can't be checked makes it `not_checkable`.

A whole number's trailing zeros count as rounding, so `$60B` matches 62.1 billion. Only a minus sign makes a number
negative. Parentheses don't, because in prose they hold an aside such as "previous close ($176.10)". A difference is
compared by size, since its sign follows the operand order the labeller picks.

The check writes `<run>.figures.json` beside the run, with each numeral's span, label and verdict per turn, and what it
was checked against (`checkedAgainst.source`: `golden` or `sec-companyfacts`, with the data's digest and date). It
prints one line per run, leading with its factual gate, then each wrong figure with its sentence.

The factual gate is separate from the rubric (#915, #918). A figure the check finds `wrong` is a material factual
error, and one fails the run whatever it scored: `factual_gate` is `FAIL` with `material_factual_errors: 1` even
beside a 99/104 total. A `near` or `not_checkable` figure is no error. A turn the labeller could not label, or a run
with no answer checked, fails it too, since nothing was checked to pass. `<run>.figures.json` saves
`factual_gate`, `material_factual_errors`, `checked_turns` and `unlabelled_turns`, and `summary` lists each run's
gate under its suite's table once any run of it has a figures file. After a change to the verdict
code, run `node --experimental-strip-types scripts/research-quality-figures.ts rejudge <figures.json>...
[--companyfacts <dir>]`. It judges the saved labels again without a model call, against the same kind of data the
file was checked against, and it refuses a turn whose numerals the enumerator no longer finds in the same places. A
file saved before operands could sum reads each operand as one value, over one value or none, and a file saved
before `also` reads each figure as one period. Labels made before `also` point at one period each, so relabel a run
with `check` to measure figures claimed for several periods.

## Held-out traps (#221)

The owner-scored questions are the usefulness baseline, not a machine check. Beside them,
`services/chat/test/holdout.integration.test.ts` runs a fixed, versioned set of research traps in CI, on the frozen
data with recorded answers (no model, provider or credentials). The cases are in
`services/chat/test/holdout/cases.ts`: three-company ordering, a mismatched fiscal year, a cause not in evidence,
missing cash flow, a restated quarter, a redefined segment, an ambiguous follow-up, a low inside a window with its
rebound, a follow-up that keeps its YTD scope, a cause in evidence, plus ties, negatives, rounding and missing
quarters on explicit values.

Each case declares what the turn must establish (companies, period or window, blocks or a named gap, whether it asks
instead of answering) and is checked against the persisted answer, its research scope and the turn's assertion report.
Its known-good recorded answer passes in full. Each mutation changes one thing (another company's figure, the wrong
year, a dropped or duplicated reference, a stated cause, a superseded value, a wrong winner, an endpoint passed off as
the low) and must fail one named check (the rejection's `check`, typed in `services/chat/src/assertions.ts`). The
cases' digest is pinned with their version, so changing a case means a new version. Causal quality stays with the
owner's scoring: no LLM judge or machine prose score.

Rejected assertions in the reports above are counted by the check they failed, so a wrong number or citation
(`binding`) reads apart from a wrong ranking or trend (`comparative`).

## Eval contracts

`scripts/investor-eval-contracts.test.ts` runs in CI with the other `scripts/*.test.ts` files, with no model or stack.
It checks three things the investor questions depend on:

- NVDA's and AAPL's FY2025 share a label but end eight months apart (2025-01-26 and 2025-09-27), and the dossier a
  writer reads shows each end date beside the label. The `fiscal-calendar-tradeoff` expectation names the same dates.
- `buildDossierRichTextBlock` turns `[F#]` and `[C#]` tags into fact and claim links, and a `[P#]` tag into a series
  link only when its chart ships in the same message. A `[D#]` value stays plain text and holds when it is within half
  a unit of its last written digit. An unknown tag is dropped, and a figure that doesn't match its tag shows the
  dossier's value with a warning.
- `computeRunMetrics` returns the exact median and the nearest-rank p90, prices cached tokens once, gives an unknown
  model no cost, and `summarize` reads every committed legacy run beside an investor-v1 run.
