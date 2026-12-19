---
name: verify-market-agent
description: Launch market-agent's dev stack and prove behavior on it with scripted checks of issuer identity, CIK discovery, the weekly reference import, the 8-K backfill, page layouts, and a browser scorecard of chat conversations, and run a package's test suite with per-file logs. Use when verifying a resolver, ingestion, evidence, or chat change on the real stack, or when a long local suite needs progress you can read.
---

# Verify market-agent

Every command is `scripts/verify` in this skill. **Run it from inside the checkout you are verifying**: it reads that checkout's `.env.dev`, ports, and Compose project. Below, `$V` means `.claude/skills/verify-market-agent/scripts/verify`.

## Launch

```bash
$V init-env 100                # First time in a worktree. Shifts every port by 100 and takes the main checkout's keys; model settings are read from this worktree's own .env.dev.
$V up                          # DEV_PROFILE=full, DEV_MODE=data on Node 22.18. Takes minutes on a fresh checkout.
$V up analyst                  # DEV_MODE=analyst: also writes chat turn traces and [llm] usage lines, which the scorecard reads.
$V doctor                      # Ready means exit 0 and no FAIL line.
$V import                      # Fresh database only: seeds about 10,000 listings.
```

`up` needs live keys in `.env.dev` for data mode, and it stops with the missing name if one is absent. Pick an offset no other stack uses, since `up` refuses a port that is taken. `doctor` prints the checkout and commit, so check them before trusting a stack.

## Doctor

`$V doctor` is read-only and exits non-zero on any `FAIL`. It checks that this checkout's processes own the web, resolver, dev-api, fundamentals and evidence ports, then probes Postgres, the resolver's API, and the evidence bucket. Run it first whenever something looks off.

## Drive

| Command | What it does |
|---|---|
| `$V resolve NVDA SPY` | Resolves through the resolver HTTP API, then prints the stored listing, issuer, and CIK. |
| `$V identity save before`, then `$V identity diff before` | Fingerprints which instrument each listing and which issuer each instrument belongs to, plus duplicates. `diff` exits non-zero if anything moved. CIK fills don't count as moves. |
| `$V ten-k-sections save before`, then `$V ten-k-sections diff before` | Reads the 10-K fixtures in `services/evidence/test/fixtures/sec-10k` with this checkout's `tenKSections`, one line per fixture and item with its length, block edge count, a hash of both, and opening and closing text. Needs no stack and no `.env.dev`. `diff` exits non-zero if a section moved or the read failed. |
| `$V import [--force]` | Runs the reference import, the CIK fill, and the issuer split repair, and prints their lines. **Exits 3 when the import was skipped**, since the import itself exits 0 with `ingested=0`. |
| `$V fill-ciks` | Only the CIK fill, for a stack imported before the import ran it. Downloads SEC's company_tickers.json at most once a day (`.dev/company_tickers.json`). |
| `$V splits [--repair]` | Lists each issuer that holds a company's listing apart from its SEC issuer, and the issuer it would merge into. Once one golden issuer has gone live, a golden issuer still alone listing its ticker merges into a `new issuer`, which `--repair` makes first and reports in a `moved` line. `--repair` merges them in one transaction, and prints a `skipped issuer` line for each pair whose rows clash where they cannot combine. A rerun prints `merged=0`. |
| `$V backfill-8k AAPL` | Resolves the ticker, then backfills its 8-Ks. |
| `$V blob-strip files DIR...` | Reads each stored-filing file as SEC sent it and without its uuencoded bodies (#757) through the header, exhibit, non-GAAP, XBRL segment and 10-K section readers, one line per file with each reader's output count and hash. Needs no stack. Exits 1 when a reader differs. The XBRL reader takes about 10 minutes on a 136 MB submission as sent. |
| `$V blob-strip seed DIR...`, `$V blob-strip readers save before`, `$V rewrite-blobs [--dry-run]`, then `$V blob-strip readers diff before` | Stores the files as filings the way the code before #757 did, records every stored filing's reader hashes through its `raw_blob_id`, rewrites the blobs with the operator's CLI, and compares by document. `diff` exits 1 when a reader or a `content_hash` changed. |
| `$V blob-strip reingest DIR...` | Ingests each file again as a filing through `ingestDocument`, as a re-fetch of SEC's bytes would. One line per file says whether it found the stored document and how it is stored. Exits 1 when a file made a second filing for its `content_hash`, or got back a user's upload or another kind's document. |
| `$V blob-strip upload DIR...` | Ingests each file as one test user's upload (`kind = 'upload'`, `user_private`), so a following `reingest` shows a filing ingest never returns or shares it. |
| `$V restatements AAPL GE` | After a backfill: each ticker's later-filing rows by relation, how many equal or sit within 0.1% of the figure they replaced, the largest and smallest percent change, and the five smallest changes. Read those five: rounding stored as a restatement is a bug. |
| `$V page-layout [NVDA]` | Agents with an agent selected, the subject's Symbol overview and Screener, plus Review and Home, at 1024, 1280 and 1440 px, light and dark. Exits 1 if a part a page names, such as the thesis panel, the company profile or a key stat, is under its floor, or a pane scrolls sideways. Creates an agent named "Layout check agent" the first time. Saves a still per view and every grid's columns in `report.json`. |
| `$V scorecard [--cases=ID,ID] [--runs=N] [--file=PATH]` | Drives each conversation in `features/chat-cases.json` (or `--file`) in a new thread per run, N runs (1 to 5, default 1), in a real browser. Per turn it records subjects, tools, judge verdicts, time to first answer text, to the saved row and to the rendered reply, long tasks, layout shift, console errors, and model calls and tokens. Exits 1 on a failed expectation, a blown budget, or a reply not saved within 240s. Writes `report.json` and `summary.md`, and prints the summary. Tools, judge and usage need `$V up analyst`; see [chat-scorecard.md](features/chat-scorecard.md). |
| `$V hero` | Records the README hero on this stack and writes `docs/media/hero.gif`: asks "compare GOOGL, AMZN and MSFT as hyperscalers" in a new chat (one live turn, `QUESTION` overrides it), reads the verdict, opens the first revenue figure's SEC source, and sweeps the YTD price chart. Frames are Chrome screencast PNGs, since a webm's codec noise makes the GIF redraw every frame. The analyst's working time plays at 8x; 1200 px, 12 fps, about 2 MB. Needs `ffmpeg` and `gifsicle`. Archive earlier takes first, since the sidebar lists them. |
| `$V chat "AAPL bear 20x, base 25x, bull 30x" "what if base were 22x?"` | The scorecard on one ad-hoc case with no expectations: the questions in one new thread. Exits 1 unless every turn saves within 240s. |
| `$V scroll THREAD_ID [messages.json]` | Opens the thread at heights 700 to 1300 and flags each one where the list never settles (React's "Maximum update depth exceeded"). Then, at 4x CPU throttle and `HISTORY_HEIGHT` (default 800), it wheels from the end to the top and counts content jumps: frames where a visible message moves by something other than the wheel. Last it asks `ASK` at the end, scrolls up mid-stream, and checks that the view holds and that following the end resumes. Prints `report.json`. A `messages.json` from a chat run replaces the thread's history and skips the live question. |
| `$V sql "select ..."` | Read stored state. |
| `$V debt-e2e origin/main 2 LIN IBM MSFT` | Hydrates each ticker's real companyfacts and `MetaLinks.json` into a throwaway Postgres (`postgres:15`, stopped after) with the base ref's code and with this checkout's, then prints both dossiers side by side: how many balance sheet index requests each ticker made, each fiscal year's total debt and net cash, EV at a stub price of 100 a share, the reverse DCF, the newest face read's debt lines, and each balance date's face read verdict (`reads=`). The window is the years read (2, or 10 as chat's cold fetch); `DEBT_E2E_INGEST=backfill` ingests as `backfill:sec-statements --annual-history-years WINDOW` does. SEC bytes are cached in `.dev/sec-cache` (or `$SEC_CACHE`), so both sides read the same bytes; a miss is fetched under `SEC_EDGAR_USER_AGENT`, which needs the owner's approval for SEC fetching. Needs no stack. |
| `node --experimental-strip-types scripts/fixture-sec-cache.ts COMPANYFACTS_ZIP $SEC_CACHE` | Fills a cache for `debt-e2e` from SEC's bulk companyfacts zip and the `MetaLinks.json` test fixtures, so about 58 large caps run both refs with nothing fetched, and prints their tickers. Set `SEC_CACHE` and leave `SEC_EDGAR_USER_AGENT` unset. Only each newest 10-K's index is a fixture. |
| `node --experimental-strip-types scripts/lease-blast-radius.ts BASE_CHECKOUT CHECKOUT PG_URL DATABASE COMPANYFACTS_ZIP AS_OF` | Total debt, net cash and EV before and after finance leases count as debt (#949), for every issuer a restored backup stores, with counts and the reason each one is withheld. Writes only to a copy of the database and fetches nothing. Its header says how to set it up. |
| `$V suite services/resolver [test/x.test.ts]` | Runs tests on Node 22.19 with `REQUIRE_DOCKER=1`, one log and one timeout per file (`SUITE_FILE_TIMEOUT`, default 600s), then lists the slowest. Check the `skipped` count too, since a file that skips everything still exits 0. Use it instead of piping `npm test` through a filter. Needs no `.env.dev`. |

Feature recipes are in [`features/README.md`](features/README.md). A proof that drives one entry point is incomplete when the feature's file lists others.

## Evidence

Everything goes to `.dev/verify/` in the checkout: identity states, import logs, suite logs, for each page-layout run `report.json` and screenshots, and for each scorecard or chat run `report.json`, `summary.md`, and per case and run `turn-N.png`, `page.txt`, and `messages.json`.

Proof standards:
- Use the real path: the resolver's HTTP API and the browser, not internal functions.
- Show the action and the stored result. A 200 is not proof, so follow `resolve` or `import` with the row or identity state.
- Report what the stack can't show. See the gotcha on Polygon calls below.

## Cleanup

```bash
$V down             # stops what this checkout started; data stays
$V down --volumes   # also deletes this stack's database and blobs
```

Neither removes `.dev/verify/`. Copy evidence out before removing a worktree. Never stop services by process name, because other worktrees run the same ones.

## Gotchas

- **Polygon calls can't be seen live.** The resolver logs only failed discoveries, so call limits and cooldowns are proven by tests, not by this skill.
- **A stack dies with the background task that started it.** Run `$V up` in the foreground, and only long steps like `$V import` in the background. An empty answer from the resolver usually means the stack is gone, so run `$V doctor`.
- **A fresh import takes 8 to 30 minutes** and `--force` about 11, depending on machine load, so give them a long timeout. A killed import leaves partial rows and no ledger entry, so rerunning `$V import` completes it.
- **The Docker test suites compete for the machine.** Rerun a failing file alone with `$V suite` before calling it a real failure.
- **Run on Node 22.** `up`, `chat` and `scorecard` use 22.18 (arm64) and `suite` uses 22.19 (CI's version). Both must be installed under nvm, and `suite` needs `timeout` from coreutils.
- **Don't symlink `node_modules`.** `dev-shell up` runs `npm ci`, which empties the target of a symlink.
