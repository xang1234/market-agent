# Approximate debt range when total debt is withheld

Date: 2026-12-21. Owner decisions in this conversation: approach A (a range from the filing's own lines), shown in chat and in pitches.

## Why

The event-led pitch spike of 2026-12-21 (13 post-earnings movers, two rounds) produced no pitch. The reverse DCF ran for only 3 of the 13. For 8 it was blocked because total debt or net cash was withheld, so the analyst answered PASS without a valuation (artifacts: worktree `event-pitches`, `.audit/event-pitch-spike-2026-12-21/`).

Total debt stays withheld on purpose (ADR 0006, #886, #890, #949): the store can't prove the sum. But in most of these cases the uncertainty is a known, named line whose amount is on file or in SEC data. The question "is the stock cheap with debt counted at its widest?" can be answered even when "what is total debt?" can't.

## Goals

- When certified total debt is withheld, compute a **debt range** from the 10-K's own lines. Its low end leaves out every uncertain line, and its high end counts every one in full.
- Carry the range into **net cash, enterprise value and the reverse DCF at both ends**, labelled approximate.
- Show it in **chat** (dossier and `compute_valuation`) and therefore in **pitches**, which run through chat today (the spike's `pitch.sh`). A productized pitch job is a separate design.
- Decide on the **conservative end**: most debt and least cash. If a stock clears there, it clears.

## Non-goals

- Changing certified total debt, `net_cash.v1`, or any rule that withholds them. The strict figure, its verified label and its gaps stay as they are.
- Vendor debt figures (approach B) and reading every balance-sheet amount from the 10-K's rendered R pages (approach C).
- Company-extension lines whose amount companyfacts doesn't hold (CPRT's `cprt:OperatingAndFinanceLeaseLiability*`, LEN's `len:` lines). These leave that end of the range open.
- The "insufficient data" outcome, kept separate from PASS. That is a follow-up prompt change.
- The `conflict` and `mixed_currency` withholding reasons: overlapping lines that disagree, or mixed currencies.

## Anti-goals

- The range must never read as verified, never be cited as a fact, and never fill the certified total debt, EV or net cash slots.
- No figure appears that the filing doesn't state. Each end is a sum of stated amounts, never an estimate or an interpolation.
- An unknown end stays open and is named. It is never filled from another source and never counted as zero.

## Constraints

- **ADR 0006 needs an amendment** in the same PR: an "Approximate net cash (owner, 2026-12-21)" section that defines the bounds, the label, and that the result is never certified. ADR 0005's input-kind table gains the kind "approximate result (bounded)".
- **Migration order.** The operator database is at 0095, and 0096 waits on an approved SEC backfill (#952). Stage 2's migration is 0097 and lands behind 0096.
- The repo's known bug classes apply (CLAUDE.md). A missing amount asserts nothing; values keep their unit and precision (exact rationals); ends are keyed by balance date, not by label.

## Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | Range from the filing's own lines: stored facts first, then the amounts of unread face lines from companyfacts | Traceable to the 10-K and no new source; extension lines stay open | **Chosen** |
| B | Vendor total debt (yfinance or Finviz through dev-providers) | Covers nearly every issuer, but it's a dev-only, unofficial source with no filing trace | Rejected |
| C | Read every face amount from the 10-K's rendered balance-sheet page | Covers extension lines, but costs one more SEC request per filing and a new parser | Deferred until CPRT-like cases matter |

## Design

### The bounds

`debtRange(balances, rows, end, presence, faces)` sits beside `balanceSum` in `services/chat/src/dossier.ts`. The approximate path runs only when certified net cash is absent because `balanceSum(..., "debt")` returned `unverified / debt_withheld`, or `balanceSum(..., "cash")` returned `unverified / missing` (see the cash range below). A side that sums cleanly is used as is, at both ends. `debtRange` returns:

```ts
type DebtRange = Readonly<{
  low: ExactRational | null;   // null: an end can't be summed
  high: ExactRational | null;
  // Every line that differs between the ends, with its amount (null when not on file) and the end it is counted at.
  lines: ReadonlyArray<Readonly<{ concept: string; amount: ExactRational | null; counted_at: "high"; why: "off_face" | "unread_face" | "lease_placement" }>>;
  rows: ReadonlyArray<FactRow>; // facts summed at either end, for provenance
  face: BalanceFaceRead;        // the read that withheld the strict sum
}>;
```

- **Base:** the debt components `balanceSum` would sum, with the face check skipped and the overlap rules (`selectBalanceComponents`) kept. Off-face lines are among them, because `offFaceDebtLines` returns only components the statement already holds.
- **Off-face lines** (`off_face_debt_lines`, #890): a presented line may already hold one, so the base may count it twice.
  - The high end is the base.
  - The low end is the same sum with the off-face components excluded (`componentSum`'s `excluded`), so a presented line an off-face total held counts there in its place. ADI's note states 1.681B of `DebtCurrent` over its face commercial paper and current debt: the low end keeps those two lines, not zero for them (Gemini review of #955).
  - Their amounts are stored (ADI `short_term_borrowings`, ORCL `debt_current`, VSXY `long_term_debt_noncurrent`).
- **Unread face lines** (`unread_debt_lines`, #886): the low end leaves them out, and the high end adds each one's full amount, even a line that is only partly debt. DELL's and DLTR's `LiabilitiesOfDisposalGroupIncludingDiscontinuedOperationCurrent` is the example. An unread line whose row the base sums itself adds nothing. A read part the base drops for its total is presented beside that total, and each adds into total liabilities (#900), so the high end adds it and the low end counts it inside the total. Stage 2 stores the amounts of the rest.
- **Finance leases** (#949). `debtRange` reads each lease term as the certified sum places it (`readFinanceLeases`, `placeFinanceLeases`), against every debt component stored on the date, so a missing component never makes a lease look unheld. Each term on its own:
  - **Counted** (its line proves it apart from debt): at both ends.
  - **Held** by a debt line: at neither end.
  - **Unplaced:** the high end only, at the largest figure stated for it: for an undivided lease, itself, either part, or the parts together. Parts that disagree with the undivided figure beyond their rounding are unplaced too (Caesars: 13.096B noncurrent beside 147M), since a debt and lease line may hold either (HD), so the low end takes none of them. Parts within rounding are placed term by term (Brookdale FY2024).
  - **No usable figure, or nothing stated on the date** (disputed, ineligible, reported before and not now, or a lease line the face presents with no stored row): the high end is `null`.
  - **Held, with no usable figure:** a debt line that holds a lease holds it whatever its figure, so it opens nothing (Lam Research, Owens Corning).
  - **Presented on a line of its own** among the unread lines: no debt line holds it, so it counts at the high end even where a debt and lease line could.
  - **An undivided lease and a part on two lines of their own:** each may be a lease, so the high end counts both.
  - **A face read made before leases were recorded (pre-0096):** the stored rows are placed as above. With no lease row stored and none disputed on the date, the lease side adds nothing.
- **A debt component reported earlier that is missing on this date:** the low end is the components present, and the high end is `null`. This mirrors the cash rule below.
- **A face read that failed (`face.failure`), or one whose unread or off-face line list is null (read before migration 0094):** no range. The base can't be shown to be a lower bound when the face wasn't read, so `debtRange` returns nothing and the strict decline stands.
- **A line whose amount isn't on file** makes the high end `null`. The low end stays, labelled "at least".

### Net cash and the reverse DCF at both ends

- **Cash range:** when `balanceSum(..., "cash")` returns `unverified / missing` because a component reported earlier is missing (HPQ), the cash low end is the components present. The cash high end is `null`.
- **Net cash:** the conservative end is `cash_low − debt_high`, and the optimistic end is `cash_high − debt_low`. Either is `null` when an operand is.
- **Reverse DCF:** for each end that isn't null, run `reverseDcf` with `net_cash` set to that end. Everything else is unchanged: FCF, shares, price, base rate. The required growth is shown as "X% (debt at its widest) to Y% (at its narrowest)", or as one end when only one exists.
- **Shape:** `ValuationData` gains an optional field. `inputs`, `reverse_dcf` and the EV values keep their meaning, so certified readers don't change.

```ts
approximate?: Readonly<{
  debt: DebtRange;
  net_cash: Readonly<{ conservative: ExactRational | null; optimistic: ExactRational | null }>;
  reverse_dcf: Readonly<{ conservative: ReverseDcfSection; optimistic: ReverseDcfSection | null }>;
  ev: Readonly<{ conservative: ExactRational | null; optimistic: ExactRational | null }>;
}>;
```

### How it shows in chat

- The dossier markdown prints an "Approximate valuation" block under the declined certified line. It names the withheld reason, each differing line with its amount and the end that counts it, and both ends of EV, EV/FCF and the required growth.
- Each figure is a derived dossier entry with a tag, so the citation and figure audits work. Derived entries already render as plain text with their operands sealed on the block, never as a fact chip (`citation-resolver.ts`, `numericSegment`). So this change stays inside chat: no schema, snapshot or web change. The word "approximate" goes in the entry's label (for example "Enterprise value, approximate (debt at its widest)"), and the prompt makes the analyst say it. The inspector lists the lines counted at each end and the face read (`evidence_ref`, hash).
- `compute_valuation` (`services/chat/src/valuation-tool.ts`) runs on the conservative inputs when certified inputs are absent and `approximate` exists. Its result says "on approximate net cash, debt counted at its widest", and its tags carry the approximate provenance. The optimistic end is a second run when one exists.
- **Prompt (`cached-analyst.ts` INSTRUCTIONS):** when the dossier shows only an approximate valuation, use it, say it's approximate, and judge on the conservative end. A wide range whose ends disagree on the verdict is reported as such.

### Stage 2: store the amounts of unread face lines

- `readSecBalanceFace` (`services/fundamentals/src/sec-balance-absence.ts`) already has the filing's companyfacts in `input.facts`. For each unread or off-face line that is a us-gaap concept, it records the amount stated for the balance date outside any dimension (as `secStatedConcepts` reads them). A line with no such amount is recorded as null.
- Migration 0097 adds `debt_line_amounts jsonb` to `balance_sheet_face_reads`, a map from concept to an exact decimal string or null. The table is append-only, so older reads have no amounts. The existing retry rule (`secFaceRetryDueSql`) or a one-off re-read fills them. The re-read for the 13 spike tickers falls under the SEC fetch approved on 2026-12-21.
- `debtRange` reads amounts from stored facts first, then from `debt_line_amounts`.

### Expected coverage (spike set)

Counted on the conservative end, the end a pitch is judged on:

| Stage | Conservative valuation for | Count |
|---|---|---|
| Today | CRWD, NKE, S (certified) | 3 of 13 |
| Stage 1 (stored facts) | + ADI (off-face `short_term_borrowings`), JBL (finance leases), HPQ (cash floor) | 6 of 13 |
| Stage 2 (face amounts) | + DELL, DLTR (disposal-group liabilities), ORCL (`NotesPayableCurrent`) | 9 of 13 |
| Optimistic end only | VSXY: its unread `vsco:` line is a company extension with no companyfacts amount, so its high end stays open | |
| Still open | CPRT, LEN (extension lines; LEN has no share count), SNPS (no filings) | |

## Verification

- **Unit tests** for `debtRange`, one per reason (off-face, unread face, lease placement, amount missing, cash missing). Inputs are fed in every order and must give the same result (arrival-order bug class). Each test fails on current main.
- **Real filings:** run `debt-e2e` on ADI, ORCL, VSXY, JBL, HPQ, DELL and DLTR, with both ends printed next to the strict outcome. The strict outcome must not change.
- **Spike rerun:** the 13-name rerun (`pitch.sh`, two turns) on a data-mode stack. Success is a conservative valuation, approximate or certified, for at least 6 of 13 after Stage 1 and 9 of 13 after Stage 2, with no answer calling an approximate figure verified.
- **Before the PR:** full suites for chat, fundamentals and financial-core, plus each consumer suite.

## Delivery

Two PRs, each gated on its own spike rerun:

1. **Stage 1:** `debtRange`, the cash range, the dossier block, `compute_valuation`, the prompt line, and the ADR 0006 amendment. There's no migration. The gate is a conservative valuation for at least 6 of the 13 spike names.
2. **Stage 2:** migration 0097, the face-amount read, and `debtRange` reading `debt_line_amounts`. The gate is at least 9 of 13. 0097 can merge to main, since the 0096 file is already there, but the operator DB takes it only after the #952 backfill is approved.

## Calls settled after the builder check (not owner decisions)

The off-face arithmetic, the treatment of each lease reason, the missing debt component, and the failed face read above are design calls made in this pass. So are the plain-text rendering and the two-PR split.

## Left to the builder

- Whether `debtRange` shares a helper with `balanceSum` or wraps it.
- The exact wording of the approximate labels and dossier lines, within the anti-goals above.
- Whether the re-read of older face reads is a CLI flag or relies on the retry rule.
