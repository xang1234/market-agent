# Approximate Debt Range, Stage 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When certified total debt or cash is withheld, chat shows a labelled approximate debt range, net cash range and reverse DCF at both ends, using only facts already stored.

**Architecture:** A new pure module, `services/chat/src/debt-range.ts`, computes the bounds next to `balanceSum`. `valuationSection` in `dossier.ts` adds an optional `approximate` field to `ValuationData`, with derived entries and a dossier markdown block. `compute_valuation` falls back to the conservative inputs. One prompt line tells the analyst to judge on the conservative end. Certified fields, labels and gaps don't change.

**Tech Stack:** TypeScript (Node 22, `--experimental-strip-types`), `node:test`, exact rationals from `services/financial-core/src/rational.ts`.

**Spec:** `docs/superpowers/specs/2026-12-21-approximate-debt-range-design.md`

## Global Constraints

- Certified `total_debt`, `net_cash`, `enterprise_value`, EV multiples, `inputs` and `reverse_dcf` keep their current values and declines exactly. Every existing test in `services/chat/test/dossier.test.ts` still passes unchanged.
- An approximate figure is never a fact ref, never certified, and its label contains the word "approximate".
- Each end is a sum of stated, stored amounts. An unknown end is `null` and is named, never zero and never estimated.
- The conservative end is the most debt and the least cash: `cash_low − debt_high`.
- No migration, no SEC fetch and no schema, snapshot or web change in Stage 1.
- Exact arithmetic: use `ExactRational` throughout and `decimalText` for text. Never use floats.
- Results must not depend on the order of rows or face reads (CLAUDE.md, arrival-order bug class).
- Run suites on Node 22. Typecheck with `npm run typecheck` in `services/chat`.

## Review Focus

1. **A face read that failed or predates line lists:** no range, and the strict decline text is unchanged. Pinned in Task 1.
2. **A high end that is null:** the conservative reverse DCF is declined with a reason that names the open line, never computed from the optimistic end. Pinned in Tasks 2 and 3.
3. **Rows and face reads in shuffled order:** identical `approximate` output. Pinned in Task 1.
4. **A company whose certified valuation exists:** no `approximate` field at all, so certified and approximate never appear side by side. Pinned in Task 2.
5. **Price currency differs from the balance-sheet currency:** no approximate EV or reverse DCF, the same rule the certified path uses. Pinned in Task 2.

---

### Task 1: `debtRange` and `cashRange`

**Files:**
- Create: `services/chat/src/debt-range.ts`
- Test: `services/chat/test/debt-range.test.ts`

**Interfaces:**
- Consumes:
  - `balanceSum`, `balancesAt`, `rational`, `decimalText`, and the types `FactRow`, `BalanceFaceRead`, `BalanceComponentPresence`, `IsoDate`, from `./dossier.ts`;
  - `financeLeasesAt` from `./finance-leases.ts`;
  - `US_GAAP_TO_METRIC_KEY` from `services/fundamentals/src/sec-edgar.ts`, to map an unread `us-gaap:` line to a stored metric key;
  - `FINANCE_LEASE_KEYS` from `services/financial-core/src/definitions.ts`.
  - Follow the import pattern of `finance-leases.ts`, which already imports from `dossier.ts`.
- Produces:

```ts
export type RangeLine = Readonly<{
  concept: string;                       // "us-gaap:ShortTermBorrowings", "vsco:…", or a finance_lease* key
  amount: ExactRational | null;          // null: no stored amount on the date
  counted_at: "high" | "low_and_high";   // "low_and_high" only for the smaller of disagreeing lease figures
  why: "off_face" | "unread_face" | "lease_placement" | "lease_disagreement" | "lease_unread" | "missing_component";
}>;
export type DebtRange = Readonly<{
  low: ExactRational | null; high: ExactRational | null;
  lines: ReadonlyArray<RangeLine>;       // sorted by concept
  rows: ReadonlyArray<FactRow>;          // every fact summed at either end
  face: BalanceFaceRead;
}>;
export type CashRange = Readonly<{ low: ExactRational; high: ExactRational | null; rows: ReadonlyArray<FactRow>; missing: ReadonlyArray<string> }>;

export function debtRange(input: Readonly<{
  end: IsoDate; balances: ReadonlyMap<string, FactRow>; rows: ReadonlyArray<FactRow>;
  presence: BalanceComponentPresence | undefined; faces: ReadonlyArray<BalanceFaceRead>;
}>): DebtRange | null;
export function cashRange(input: Readonly<{
  end: IsoDate; balances: ReadonlyMap<string, FactRow>; rows: ReadonlyArray<FactRow>; presence: BalanceComponentPresence | undefined;
}>): CashRange | null;
```

`debtRange` returns `null` unless `balanceSum(..., "debt", ..., faces)` is `unverified / debt_withheld`. `cashRange` returns `null` unless `balanceSum(..., "cash", ...)` is `unverified / missing` and `cash_and_equivalents` is stored.

The fixtures reuse COST FY2026 from `dossier.test.ts`: `cash_and_equivalents` 20207000000, `short_term_investments` 1094000000, `long_term_debt_current` 2248000000 and `long_term_debt_noncurrent` 3914000000, so the base debt is 6162000000. Copy `faceAt`, `FY`, `INDEX` and `ROLE` into the new test file, or export them from `dossier-fixtures.ts`.

- [ ] **Step 1: Write the failing tests** in `test/debt-range.test.ts`, one `test()` per case, asserting `decimalText` of each end:
  - `"an off-face line the base sums is left out of the low end only"`: `off_face_debt_lines: ["LongTermDebtCurrent"]` gives low `"3914000000"`, high `"6162000000"`, and one line `{ concept: "us-gaap:LongTermDebtCurrent", why: "off_face" }`.
  - `"an unread us-gaap line with a stored amount adds it to the high end"`: `unread_debt_lines: ["ShortTermBorrowings"]` plus a stored `short_term_borrowings` point fact of 500000000 at FY gives low `"6162000000"`, high `"6662000000"`.
  - `"an unread line with no stored amount leaves the high end open"`: `unread_debt_lines: ["NotesPayableCurrent", "orcl:NotesPayable"]` gives low `"6162000000"`, high `null`, and two lines with `amount: null`.
  - `"an unread line the base already sums adds nothing"`: `unread_debt_lines: ["LongTermDebtCurrent"]` gives high `"6162000000"`.
  - `"a finance lease whose placement is unsettled counts at the high end only"`: `finance_lease` 300000000 stored, `finance_lease_lines: { finance_lease: null }` gives low `"6162000000"`, high `"6462000000"`.
  - `"disagreeing lease figures take the smaller at the low end and the larger at the high end"`: current 100000000 plus noncurrent 150000000 against an undivided 300000000 gives low `"6412000000"`, high `"6462000000"`.
  - `"a read made before leases were recorded adds the stored leases at the high end"`: `finance_lease_lines: null` with `finance_lease` 300000000 stored gives high `"6462000000"`, low `"6162000000"`. With no lease stored, `financeLeasesAt` still withholds, but the spec says the lease side adds nothing. So `debtRange` returns low = high = `"6162000000"` with no lines. This is the common case on a database whose face reads predate 0096.
  - `"a debt component reported earlier and missing now: low is what is present, high is open"`: a `commercial_paper` fact at an earlier year-end and none at FY, plus an off-face line, gives low `"3914000000"` and high `null`.
  - `"a failed face read or null line lists give no range"`: the `failure` read and `{ unread_debt_lines: null, off_face_debt_lines: null }` both return `null`.
  - `"certified debt gives no range"`: `faceAt()` returns `null`.
  - `"order does not move the range"`: for the off-face and unread cases, every permutation of `rows` and of two face reads gives a `deepEqual` result.
  - `"cash with a component reported earlier and missing now has a floor and an open ceiling"`: `short_term_investments` is stored at an earlier year-end only. `cashRange` gives low `"20207000000"`, high `null`, and `missing: ["short_term_investments"]`.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `cd services/chat && node --experimental-strip-types --test test/debt-range.test.ts`
Expected: FAIL with `Cannot find module '../src/debt-range.ts'`.

- [ ] **Step 3: Implement `debtRange` and `cashRange` in `src/debt-range.ts`**
  - **Base:** call `balanceSum(balances, "debt", rows, end, ok(presence), undefined)`. With no face reads there is no face check, and the overlap rules run as usual.
  - **Lease reasons:** classify them with `financeLeasesAt({ …, face: newest, faces })` on the real face.
  - **Newest read:** pick it with the same sort as `newestFaceRead` in `dossier.ts`. Export that function rather than copying it.
  - **Missing debt component:** when the base itself is `unverified / missing`, the low end is the components present, the high end is `null`, and a `missing_component` line is added for each component lacking a row.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `cd services/chat && node --experimental-strip-types --test test/debt-range.test.ts`
Expected: every test passes.

- [ ] **Step 5: Commit**

```bash
git add services/chat/src/debt-range.ts services/chat/test/debt-range.test.ts services/chat/src/dossier.ts services/chat/test/dossier-fixtures.ts
git commit -m "feat(chat): bound total debt and cash when the certified sum is withheld"
```

---

### Task 2: Approximate valuation in the dossier

**Files:**
- Modify: `services/chat/src/dossier.ts`. That's `ValuationData` (about line 341), `valuationSection` (about lines 1108 to 1333) and `renderDossierMarkdown` (about line 1913).
- Test: `services/chat/test/dossier.test.ts`, next to the #886 and #890 tests (about line 1378).

**Interfaces:**
- Consumes: `debtRange` and `cashRange` (Task 1), and `reverseDcf(text, { required_return })` from `valuation-tool.ts`.
- Produces:

```ts
// on ValuationData
approximate?: Readonly<{
  debt: DebtRange | null;             // null when the debt side certified and only cash is bounded
  cash: CashRange | null;
  net_cash: Readonly<{ conservative: string | null; optimistic: string | null }>;      // entry ids
  ev: Readonly<{ conservative: string | null; optimistic: string | null }>;            // entry ids
  ev_to_fcf: Readonly<{ conservative: string | null; optimistic: string | null }>;     // entry ids
  inputs: Readonly<{ conservative: ValuationInputsText | null; optimistic: ValuationInputsText | null }>;
  reverse_dcf: Readonly<{ conservative: ReverseDcfSection; optimistic: ReverseDcfSection | null }>;
  provenance: DerivedProvenance;
}>;
```

The entry labels are fixed copy, such as `"Net cash, approximate (debt at its widest)"`, `"Net cash, approximate (debt at its narrowest)"`, `"Enterprise value, approximate (debt at its widest)"` and `"EV / FY2026 FCF, approximate (debt at its widest)"`. The narrowest variants use the same words.

- [ ] **Step 1: Write the failing tests** in `dossier.test.ts`, on `faceDossier` from the existing #886 block:
  - `"a withheld debt side shows approximate net cash, EV and reverse DCF at both ends, labelled approximate (#spec 2026-12-21)"`. Use `off_face_debt_lines: ["LongTermDebtCurrent"]` and assert:
    - the conservative net cash entry's `numeric_value` is `"15139000000"` and the optimistic one's is `"17387000000"`;
    - both labels match `/approximate/`;
    - `reverse_dcf.conservative.kind === "value"`;
    - the certified fields stay as `debtWithheld` asserts them;
    - `renderDossierMarkdown` contains `"Approximate valuation"` and `"us-gaap:LongTermDebtCurrent"`.
  - `"an open high end declines the conservative reverse DCF and names the open line"`. Use `unread_debt_lines: ["NotesPayableCurrent"]`. Assert that `reverse_dcf.conservative.kind === "declined"` and that its text includes `"us-gaap:NotesPayableCurrent"` and `"no stored amount"`.
  - `"a certified valuation has no approximate field"`: `debtCertified` cases have `valuation.data.approximate === undefined`.
  - `"a price in another currency gives no approximate EV or reverse DCF"`: use the currency fixture of the existing mixed-currency test (about line 1226).
  - `"approximate figures are never fact refs"`: build the rich text block from an answer that cites the approximate net cash tag. Assert it renders as a text segment, not `ref_kind: "fact"`, as `citation-resolver.ts` `numericSegment` does for derived entries.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `cd services/chat && node --experimental-strip-types --test test/dossier.test.ts`
Expected: the five new tests fail, and every existing test passes.

- [ ] **Step 3: Implement in `valuationSection`**
  - **When it runs:** only when `inputs === null`, and only because of `debtWithheld`, or because the cash sum is `unverified / missing`.
  - **Entries:** build the approximate entries with `book.derived`, with operands from `debt.rows` and `cash.rows`, and the face read's `source_id` among the sources.
  - **Inputs and reverse DCF:** build each end's `ValuationInputsText` like the certified one, with `net_cash` set to that end, and run `reverseDcfSection` on it.
  - **Open end:** a `null` end gives `declined("approximate_open", "The approximate reverse DCF at its widest debt is not computed: <concepts> have no stored amount on <end>.")`.
  - **Markdown:** under the certified line, print an `Approximate valuation` block. It names the withheld reason, each `RangeLine` with its amount or `"no stored amount"` and the end that counts it, then both ends of net cash, EV, EV/FCF and required growth with their tags.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `cd services/chat && node --experimental-strip-types --test test/dossier.test.ts test/debt-range.test.ts`
Expected: everything passes.

- [ ] **Step 5: Commit**

```bash
git add services/chat/src/dossier.ts services/chat/test/dossier.test.ts
git commit -m "feat(chat): approximate net cash, EV and reverse DCF at both ends of the debt range"
```

---

### Task 3: `compute_valuation` on approximate inputs

**Files:**
- Modify: `services/chat/src/valuation-tool.ts`. That's `companyValuation` (about line 369), where it declines `missing_inputs` today.
- Test: `services/chat/test/valuation-tool.test.ts`

**Interfaces:**
- Consumes: `ValuationData.approximate.inputs` and `provenance` (Task 2).
- Produces:
  - an ok result with a new field `basis: "certified" | "approximate_conservative" | "approximate_optimistic"`, set to `"certified"` on every existing path;
  - an `approximate_note: string` on approximate runs;
  - a second company entry for the optimistic end when it exists.

- [ ] **Step 1: Write the failing tests:**
  - `"with certified inputs withheld, compute_valuation runs on the conservative end and says so"`. Use the dossier from Task 2's off-face case. The result has `basis: "approximate_conservative"`, and `approximate_note` contains `"approximate"` and `"debt counted at its widest"`. Its `required_growth_tag` is the conservative entry's tag.
  - `"an open conservative end declines with the open lines named, even when the optimistic end exists"`. Use the unread `NotesPayableCurrent` case. Assert `status: "declined"` and `reason_code: "approximate_open"`.
  - `"certified inputs are unchanged and say basis certified"`. Every existing ok fixture gains `basis: "certified"`, and its numbers don't change.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `cd services/chat && node --experimental-strip-types --test test/valuation-tool.test.ts`
Expected: the new tests fail.

- [ ] **Step 3: Implement.** When `data.inputs` is null and `data.approximate?.inputs.conservative` exists, run the existing path on it with `approximate.provenance`. Then repeat for the optimistic end, as an entry whose label says "debt at its narrowest". An `approximate_open` conservative end returns the decline above.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `cd services/chat && node --experimental-strip-types --test test/valuation-tool.test.ts test/dossier.test.ts`
Expected: everything passes.

- [ ] **Step 5: Commit**

```bash
git add services/chat/src/valuation-tool.ts services/chat/test/valuation-tool.test.ts
git commit -m "feat(chat): compute_valuation reruns the approximate valuation, conservative end first"
```

---

### Task 4: Prompt line and ADR amendment

**Files:**
- Modify: `services/chat/src/cached-analyst.ts`, the `INSTRUCTIONS` list (about line 396).
- Test: `services/chat/test/cached-analyst.test.ts`
- Modify: `docs/adr/0006-valuation-model-for-the-call.md`, a new section at the end.
- Modify: `docs/adr/0005-the-call-opinion-layer.md`, a new row in "Every input is labelled with its kind".

- [ ] **Step 1: Write the failing test** `"the prompt tells the analyst to judge an approximate valuation on its conservative end and to call it approximate"`. Assert that the system prompt contains exactly:

```
- When only an approximate valuation is on file, use it, call it approximate, and judge on the end with debt counted at its widest. If that end is not computed, say the valuation is incomplete and name the open line, rather than reading the narrower end as the answer.
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `cd services/chat && node --experimental-strip-types --test test/cached-analyst.test.ts`
Expected: the new test fails.

- [ ] **Step 3: Add the line** after the abstention bullet that begins `"- When missing inputs (withheld debt"`.

- [ ] **Step 4: Write the ADR amendments**
  - **ADR 0006:** add the section `## Approximate net cash (owner, 2026-12-21)`. It defines the low and high ends as Task 1 implements them, the conservative end, the "approximate" label, that the range is never certified or cited as a fact, and that an unknown end stays open. It cites the spec path.
  - **ADR 0005:** add a kind row, `| Approximate result (bounded) | Net cash 15.1B to 17.4B, debt at its widest and narrowest | Exact arithmetic over stated lines whose placement the store can't prove |`.

- [ ] **Step 5: Run the test, then commit**

Run: `cd services/chat && node --experimental-strip-types --test test/cached-analyst.test.ts`
Expected: everything passes.

```bash
git add services/chat/src/cached-analyst.ts services/chat/test/cached-analyst.test.ts docs/adr/0005-the-call-opinion-layer.md docs/adr/0006-valuation-model-for-the-call.md
git commit -m "docs(adr): approximate net cash, and the prompt judges on its conservative end"
```

---

### Task 5: Verification on real filings and the spike rerun

**Files:** none changed, unless a check fails.

- [ ] **Step 1: Run the full suites and checks**

Run: `.claude/skills/verify-market-agent/scripts/verify suite services/chat`, then `cd services/chat && npm run typecheck`, then `npm --prefix lint run lint`, after `npm ci` in `lint`, `db` and each service.
Expected: 0 failures, 0 type errors and 0 lint errors. The suite's `skipped` count matches main's.

- [ ] **Step 2: Check the strict outcome on real filings**

Run: `.claude/skills/verify-market-agent/scripts/verify debt-e2e origin/main 2 ADI JBL HPQ ORCL VSXY`
Expected: each ticker's strict total debt and net cash are identical on both refs, and this branch also prints the approximate ends. In the dossier, ADI and JBL have a computed conservative reverse DCF, while ORCL and VSXY decline with `approximate_open`.

- [ ] **Step 3: Rerun the spike**
  - Set up a data-mode stack on this branch (`verify init-env 700`, `verify up`).
  - Run the release and 10-K readers as in the spike (`dev-shell.sh daily-releases`, `extract:10k-claims --backfill` for the 13 tickers).
  - Run the 13 threads with `/Users/admin/.t3/worktrees/market-agent/event-pitches/.audit/event-pitch-spike-2026-12-21/pitch.sh`, using `batch2.txt` from the same folder. Edit the script's `cd` line to this worktree.

Expected:
  - at least 6 of 13 answers state a conservative valuation, certified or approximate;
  - every answer that uses an approximate figure calls it approximate;
  - none calls an approximate figure verified.

Check with `/usr/bin/grep -c` on each `page.txt`.

- [ ] **Step 4: Record the result.** Add the per-ticker table (certified, approximate conservative, open, or none) to the PR body as the spike rerun evidence.
