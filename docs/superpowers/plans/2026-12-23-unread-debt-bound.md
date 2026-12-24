# Unread Debt Bound Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close debt's high end when the face read finds unread lines. Three steps:
- drop lines that sit in the Assets or equity tree;
- count the stated amounts of unread us-gaap lines;
- cap the rest with a liabilities ceiling.

A ceiling-only conservative end is shown as loose and never decides a pitch.

**Architecture:** The fundamentals face read (`sec-balance-absence.ts`) already holds the 10-K's MetaLinks and companyfacts. It computes two new facts and stores them on `balance_sheet_face_reads`: `unread_debt_amounts` and `liabilities_ceiling`, added by migration 0097. Chat's `debtRange` then takes the high end as min(the line sum, the ceiling). The valuation tool and the dossier label a ceiling-bounded end "loose".

**Tech Stack:** TypeScript on Node 22 (`--experimental-strip-types`), node:test, Postgres migrations in `db/migrations`, exact rationals (`financial-core/src/rational.ts`).

**Spec:** `docs/superpowers/specs/2026-12-22-unread-debt-bound-design.md` (read its "Owner decisions (2026-12-23)" section).

## Global Constraints

- No new SEC request. Everything comes from the MetaLinks and companyfacts that the face read already holds.
- The equity totals are exactly `StockholdersEquity`, `StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest`, `MinorityInterest`, `PartnersCapital`, `PartnersCapitalIncludingPortionAttributableToNoncontrollingInterest`, `MembersEquity` and `MembersEquityIncludingPortionAttributableToNoncontrollingInterest`, all us-gaap.
- The ceiling is `LiabilitiesAndStockholdersEquity` minus the equity totals that are direct calculation children of L&SE in the face role. It stands only when:
  - every other direct child is a us-gaap line, and
  - each such child is either stated with a value ≥ 0 or not stated at all for the date.
- An end that needs an unknown amount stays open. Never use zero or an estimate (ADR 0006).
- Amounts stay exact decimal strings from `val_token`, never `Number`.
- A ceiling-only conservative end never yields PASS. The copy says "conservative end loose (at most total liabilities)".
- Migration 0097 lands behind 0096. Don't run either against the operator DB (#952).
- Repo bug classes (CLAUDE.md): rows identical in every arrival order; a missing figure asserts nothing.
- Run tests on Node 22: `PATH=$HOME/.nvm/versions/node/v22.18.0/bin:/usr/sbin:$PATH`. Run fundamentals at `--test-concurrency=4` and chat alone. Then run `tsc --noEmit -p .` in each touched service and `npm --prefix lint run lint`.

## Review Focus

1. **Two companyfacts values for one concept on one date and accession that disagree** (restated within the 10-K): the amount or ceiling is null, never the first value seen. Pinned in Task 2.
2. **A negative equity total** (deficit companies such as MCD or SBUX): the ceiling is still L&SE minus equity and is valid. Only a negative child that isn't subtracted blocks it. Pinned in Task 2.
3. **A face read stored before 0097** (null columns): the range behaves exactly as today. Pinned in Task 4.
4. **A dimensional face** (`face.dimensional`): its cells aren't known from companyfacts, so `unread_debt_amounts` holds no entry for a line that isn't stated, and that end stays open. Pinned in Task 2.
5. **A ceiling below the line sum's low end** (inconsistent data): debtRange returns the ceiling as the high end only if it is ≥ the low end. Otherwise the high end stays open with why `liabilities_ceiling`. Pinned in Task 4.

---

### Task 1: Lines in the Assets or equity tree are not unread debt

**Files:**
- Modify: `services/fundamentals/src/sec-balance-absence.ts`. In `secBalanceSheetFace` (lines 49–96) replace `addsIntoAssets` and add `equity`. In `unreadBalanceLines` (379–407) skip those lines.
- Test: `services/fundamentals/test/sec-balance-absence.test.ts`

**Interfaces:**
- Produces:
  - `SecBalanceSheetFace` gains `equity: ReadonlySet<string>` and `lseChildren: ReadonlyArray<string>`. `lseChildren` holds the face names, in the same naming as `concepts`, whose calculation parent in the role is us-gaap L&SE, sorted.
  - `assets` now holds every line whose calculation path at any weight reaches us-gaap `Assets`.
  - `equity` holds every line whose path reaches one of the equity totals, including the totals themselves.

- [ ] **Step 1: Write the failing tests** using the file's existing MetaLinks fixture builder:
  - `a contra-asset at weight -1 under Assets is not unread debt`: a credit line `FinancingReceivableAllowanceForCreditLossExcludingAccruedInterest`, parent `FinancingReceivableExcludingAccruedInterestAfterAllowanceForCreditLoss` (weight −1), whose parent is `Assets` (weight 1). Expect `unreadBalanceLines(face, statement).debt` not to contain it.
  - `an AOCI line under StockholdersEquity is not unread debt`: `AccumulatedOtherComprehensiveIncomeLossNetOfTax` with parent `StockholdersEquity`. Expect it absent from `.debt`.
  - `an extension line under Liabilities stays unread debt`: `acme:FloorPlanPayable` with parent `LiabilitiesCurrent`, whose parent is `Liabilities`. Expect it present.
  - `lseChildren lists the direct children of L&SE`: expect `["Liabilities", "StockholdersEquity"]`.
- [ ] **Step 2: Run** `node --experimental-strip-types --test test/sec-balance-absence.test.ts` in `services/fundamentals`. Expected: the first two tests and the `lseChildren` test FAIL; the third passes.
- [ ] **Step 3: Implement.** Write one walk `reaches(start, targets): boolean` over `calculation[role].parentTag` with a `seen` guard and any weight, used for both `assets` and `equity`. In `unreadBalanceLines`, the unmapped branch excludes `face.assets.has(concept) || face.equity.has(concept)` from `unread.debt`, as it already excludes `face.assets`.
- [ ] **Step 4: Run** the file, then the whole fundamentals suite (`npm test -- --test-concurrency=4`). Expected: all pass. If an existing test asserted a contra-asset as unread, it now reflects the spec: update its expectation and cite the spec section in the test name.
- [ ] **Step 5: Commit** `Lines in the Assets or equity tree are not unread debt`.

### Task 2: The face read computes unread amounts and the liabilities ceiling

**Files:**
- Modify: `services/fundamentals/src/sec-balance-absence.ts`. Add the `SecBalanceFaceRead` fields (around line 657) and two functions next to `secStatedConcepts`. Set them in `readSecBalanceFace` (782–811).
- Test: `services/fundamentals/test/sec-balance-absence.test.ts`

**Interfaces:**
- Consumes: `face.lseChildren` and `face.equity` from Task 1.
- Produces:
  - `type UnreadDebtAmount = Readonly<{ concept: string; value: string }>`. `value` is the decimal `val_token`.
  - `type LiabilitiesCeiling = Readonly<{ value: string; subtracted: ReadonlyArray<string> }>`. `subtracted` is sorted.
  - `secStatedValue(facts: SecCompanyFacts, concept: string, accessionNumber: string, date: string): string | null` returns the single USD instant value for that accession and date. It returns null when there is none, or when the matching points disagree.
  - `unreadDebtAmounts(face, facts, accessionNumber, date, unread: ReadonlyArray<string>): UnreadDebtAmount[]` has one entry per unread us-gaap line with a stated value, sorted by concept.
  - `liabilitiesCeiling(face, facts, accessionNumber, date): LiabilitiesCeiling | null` follows the rule in Global Constraints.
  - `SecBalanceFaceRead` gains `unread_debt_amounts: ReadonlyArray<UnreadDebtAmount> | null` and `liabilities_ceiling: LiabilitiesCeiling | null`. Both are null on a failure.

- [ ] **Step 1: Write the failing tests:**
  - `secStatedValue returns null when two points for the date disagree`: two `Liabilities` points, same accession and end, values `100` and `101`. Expect `null`.
  - `liabilitiesCeiling subtracts the equity totals that add into L&SE`: L&SE `1000`, `StockholdersEquity` `-200`, and `Liabilities` `1200`, all children of L&SE. Expect `{ value: "1200", subtracted: ["StockholdersEquity"] }`.
  - `liabilitiesCeiling counts a us-gaap child left empty as nothing`: add `CommitmentsAndContingencies` as an L&SE child with no fact. Expect the same value.
  - `liabilitiesCeiling is null with a negative child it does not subtract`: `RetainedEarningsAccumulatedDeficit` `-50` as a direct L&SE child. Expect `null`.
  - `liabilitiesCeiling is null with a company-extension child`: `amzn:LeaseLiabilityNoncurrent` as a direct L&SE child. Expect `null`.
  - `liabilitiesCeiling is null with no equity total among the children`. Expect `null`.
  - `unreadDebtAmounts takes the stated amount of each us-gaap unread line, and none for an extension line`: expect `[{ concept: "OtherLiabilitiesNoncurrent", value: "42" }]`.
  - `readSecBalanceFace stores the same amounts and ceiling in every order of companyfacts points`: permute the points and expect deep-equal reads.
- [ ] **Step 2: Run** the file. Expected: FAIL because the functions are not defined.
- [ ] **Step 3: Implement** the three functions and set both fields in `readSecBalanceFace`.
  - Use exact rationals from `financial-core/src/rational.ts` for the subtraction and the sign check, and serialise with the file's existing decimal helper.
  - Pass `face.dimensional ? [] : debt` into `unreadDebtAmounts`.
  - Set both fields to null in the two failure returns.
- [ ] **Step 4: Run** the file and the fundamentals suite. Expected: all pass.
- [ ] **Step 5: Commit** `The face read states unread line amounts and a liabilities ceiling`.

### Task 3: Store and load the new face-read fields (migration 0097)

**Files:**
- Create: `db/migrations/0097_balance_sheet_debt_bound.up.sql` and `.down.sql`
- Modify: `spec/finance_research_db_schema.sql` (the `balance_sheet_face_reads` table near line 1389)
- Modify: `storeSecBalanceFaceRead` in `services/fundamentals/src/sec-balance-absence.ts` (insert at line 819)
- Modify: `services/chat/src/dossier.ts` (`BalanceFaceRead`, line 214) and `services/chat/src/dossier-loaders.ts` (select at line 578)
- Test: `db/test/balance-sheet-debt-bound-migration.test.ts`, modelled on `db/test/balance-sheet-finance-lease-lines-migration.test.ts`; `services/fundamentals/test/sec-balance-face-years.integration.test.ts`

**Interfaces:**
- Consumes: the Task 2 types.
- Produces: chat's `BalanceFaceRead` gains `unread_debt_amounts: ReadonlyArray<{ concept: string; value: string }> | null` and `liabilities_ceiling: { value: string; subtracted: ReadonlyArray<string> } | null`.

- [ ] **Step 1: Write the failing tests:**
  - Migration test: after 0097, inserting a read with `failure` set and a non-null `liabilities_ceiling` is rejected. A jsonb array in `unread_debt_amounts` and an object in `liabilities_ceiling` are accepted. Down then up is clean.
  - Integration: a stored read round-trips both fields through the loader.
- [ ] **Step 2: Run** them. Expected: FAIL (the columns are missing).
- [ ] **Step 3: Implement.** The migration adds two `jsonb` columns, with check constraints in the 0096 style: null, or (`failure is null` and the right `jsonb_typeof`). Its header comment says "null on a read stored before this column". Mirror the columns in the schema spec, the insert and the loader.
- [ ] **Step 4: Run** the db tests, the fundamentals integration test with `REQUIRE_DOCKER=1`, and the chat suite. Expected: all pass. Existing chat fixtures that build `BalanceFaceRead` get both fields set to `null`.
- [ ] **Step 5: Commit** `Store unread debt amounts and the liabilities ceiling (0097)`.

### Task 4: debtRange closes the high end

**Files:**
- Modify: `services/chat/src/debt-range.ts`
- Test: `services/chat/test/debt-range.test.ts`

**Interfaces:**
- Consumes: `face.unread_debt_amounts` and `face.liabilities_ceiling` (Task 3).
- Produces:
  - `RangeLine.why` gains `"liabilities_ceiling"`.
  - `DebtRange` gains `high_basis: "lines" | "liabilities_ceiling" | null` (null when open).
  - The amount of an unread line with no stored row comes from `unread_debt_amounts`.

- [ ] **Step 1: Write the failing tests:**
  - `an unread us-gaap line with no stored row counts its face-read amount at the high end`: expect `high` = the stored debt plus `42`, and `high_basis` `"lines"`.
  - `an unread extension line is capped by the liabilities ceiling`: expect `high` = the ceiling, `high_basis` `"liabilities_ceiling"`, and a line `{ concept: "us-gaap:LiabilitiesAndStockholdersEquity", amount: ceiling, why: "liabilities_ceiling" }`.
  - `the high end is the smaller of the line sum and the ceiling`: lines sum to 500 and the ceiling is 400. Expect 400 with basis `"liabilities_ceiling"`. Then reverse the two and expect 400 with basis `"lines"`.
  - `an open lease is capped by the ceiling too`: a disputed lease with no figure plus a ceiling. Expect the high end closed at the ceiling.
  - `a ceiling below the low end leaves the high end open`.
  - `a read with null amounts and ceiling (stored before 0097) gives today's range`. Reuse an existing open-end test's fixture with both fields null and expect `high === null` and `high_basis === null`.
- [ ] **Step 2: Run** `node --experimental-strip-types --test test/debt-range.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - In the unread-line loop, when `row === undefined`, look the concept up in `unread_debt_amounts` (matching on the unqualified name). A hit becomes an amount that is added to the high end. It is not a `FactRow`, so keep a separate `extra: ExactRational[]`.
  - At the end, compute `linesHigh` as today, now including `extra`, or null if it is open. Then take `high = min(linesHigh, ceiling)` over the non-null candidates, keeping a candidate only if it is ≥ `lowValue`.
  - Push the ceiling line only when the ceiling is chosen.
- [ ] **Step 4: Run** the file and the full chat suite alone. Expected: all pass.
- [ ] **Step 5: Commit** `debtRange takes the smaller of the line sum and the liabilities ceiling`.

### Task 5: A ceiling-only conservative end is loose, and the ADR records it

**Files:**
- Modify: `services/chat/src/dossier.ts`: add a `RANGE_WHY` entry, add `loose: boolean` to `ApproximateValuation`, and adjust `approximateValuation`'s conservative labels (around lines 1408–1500).
- Modify: `services/chat/src/valuation-tool.ts`: the conservative note at line 392.
- Modify: `docs/adr/0006-valuation-model-for-the-call.md`, section "Approximate net cash" (line 241).
- Test: `services/chat/test/dossier.test.ts`, `services/chat/test/valuation-tool.test.ts`

**Interfaces:**
- Consumes: `DebtRange.high_basis` (Task 4).
- Produces: `ApproximateValuation.loose: boolean`, true when `debt?.high_basis === "liabilities_ceiling"`.

- [ ] **Step 1: Write the failing tests:**
  - dossier: with a ceiling-bounded range, the approximate block contains `Debt line us-gaap:LiabilitiesAndStockholdersEquity:` followed by `at most total liabilities: the balance sheet less its equity, an upper bound and not debt`. The conservative labels end with `conservative end loose (at most total liabilities)`.
  - valuation-tool: the conservative run's note contains `Loose: debt counted at most at total liabilities. This end decides nothing; the Call is undecided at the conservative end, never PASS on it.` It does **not** contain `judge on this end`. On a `"lines"` basis the note still says `judge on this end`.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.** Add `RANGE_WHY.liabilities_ceiling` with the exact copy above. Set `loose` and swap the note when it is true. Then amend the ADR section:
  - The **High end of debt** bullet gains: "the smaller of that sum and the liabilities ceiling: L&SE less the equity totals that add into it, each stated in the 10-K, standing only when every other direct child is a us-gaap line stated ≥ 0 or empty."
  - **An unknown end stays open** gains: "an end is a sum or difference of amounts the 10-K states (owner, 2026-12-23)".
  - **Conservative end** gains: "A conservative end bounded only by the ceiling is loose: shown, but it decides nothing, and the Call is undecided there, never PASS (owner, 2026-12-23)."
- [ ] **Step 4: Run** the full chat suite alone, `tsc --noEmit -p .` in chat and fundamentals, and lint. Expected: all pass, with 0 lint errors.
- [ ] **Step 5: Commit** `Label a ceiling-only conservative end loose; amend ADR 0006`.

### Task 6: Survey rerun on the cache

**Files:**
- No code changes. Results go in the PR body.

- [ ] **Step 1: Rerun the survey.** Run `.dev/measure/run.sh` in the `debt-measurement` worktree, pointed at this branch's checkout, with `.dev/sec-cache` and no user agent. The cache makes it fetch nothing; a fetch attempt fails loudly. Then run `debt-survey-report.py` on the new TSV.
  Expected: conservative net cash valued (`approx=N/…`) for at least 300 companies, against 16 before; at least 12 companies move from `withheld:unread` to `ok`; no `ok` company regresses.
- [ ] **Step 2: Check the pitch names.** Run the spike's 13 pitch-test names through `debt-e2e.ts` and list each one's conservative end and `high_basis`.
- [ ] **Step 3: Record the results.** Put the before/after table in the PR body. Stop the survey's postgres container (the `debt-e2e` trap leaks it).
