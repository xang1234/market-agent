# A closed high end for debt the face read can't read

Date: 2026-12-22. Follows the approximate debt range (spec 2026-12-21, PR #955) and the debt survey of 2026-12-22.

## Why

The debt survey covered 602 companies, ranked by public float, with balances as of 2026-11-24 (survey scripts in `.claude/skills/verify-market-agent/scripts/debt-survey-*.py`). It found:

- Certified total debt for only 158 companies (26%).
- 372 companies withheld because of balance-sheet lines: 295 by unread lines alone, 54 by unread lines plus off-face lines, 7 by off-face lines alone, 20 by leases, 24 by a face failure.
- The approximate range (#955) gives a **conservative** net cash, with debt at its high end, for only **16** companies. For 213 the high end is open, because a presented line has no stored amount.

The conservative end is the one a pitch decides on ("if it clears there, it clears"). So the range as shipped barely changes what the pitch flow can value.

Resolving lines one by one does not scale. The 40 most common unread concepts, all resolved, clear only 73 of the 356 companies withheld by lines. And 218 of 349 have a company-extension line, which companyfacts can't value at all.

## What the survey shows about the unread lines

I classified each unread line (1,219 lines) by the face total its calculation path reaches, using the 10-K's own MetaLinks calculation role (any weights). The script is `.claude/skills/verify-market-agent/scripts/debt-survey-tree.py` (args: `CACHE FULL_TSV`).

| Path reaches | Lines | Meaning |
|---|---|---|
| `Liabilities` | 914 | a liability; may be debt |
| `LiabilitiesAndStockholdersEquity` directly | 133 | a liability on a face with no `Liabilities` total (ORCL, KO, AMZN) |
| an equity total | 105 | AOCI, partners' capital, ESOP shares, preferred in equity: not debt |
| `Assets` | 42 | contra-assets (allowance for credit loss, accumulated depreciation): not debt |
| no calculation path | 25 | unknown |

`face.assets` today follows only weight-+1 debit paths, so a contra-asset (a credit line at weight −1) counts as possible debt. Nothing excludes equity lines at all.

## Design

Three parts, in order of value. None fetches anything new: each reads the MetaLinks and companyfacts that the face read already has.

### 1. Lines in the Assets or equity tree are not debt

`unreadBalanceLines` drops a line whose calculation path, at any weight, reaches `Assets` or an equity total. The equity totals are `StockholdersEquity`, `StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest`, `MinorityInterest`, `PartnersCapital*` and `MembersEquity*`.

This replaces the weight-+1 debit walk in `secBalanceSheetFace`. It is structural, not an allowlist.

**Effect:** 12 companies have no unread line left. Their debt certifies unless something else withholds it. Every other company carries fewer lines.

### 2. Amounts for unread us-gaap lines

The face read already knows that an unread us-gaap line is stated for the date. That is the `statement.stated` check, and the amount is in companyfacts. The read stores each one: `unread_debt_amounts` keeps the concept and the value of the 10-K's own fact, one exact token for the date. A face with an axis stores none: a cell companyfacts lacks may make the line hold more than the stated amount.

`debtRange` then counts that amount at the high end instead of leaving the end open, but only for an unmapped line (a mapped line the store lacks is disputed, or a lease placed below), at zero or more (a negative amount would lower the end), and in USD (the face read takes USD amounts only).

**Effect:** the high end closes with a tight bound for **115** companies, those whose unread lines are all us-gaap. There, the median sum of unread amounts is 17% of the part-3 ceiling.

### 3. The liabilities ceiling

Total debt can't exceed everything on the face that is neither equity nor an asset. The ceiling is:

> L&SE minus the equity totals that add directly into L&SE in the face's calculation role.

All of these are stated for the balance date in the same 10-K.

The ceiling stands only when **every** other direct child of L&SE is one of:

- a us-gaap line stated with a value ≥ 0, or
- a us-gaap line the 10-K leaves empty, such as `CommitmentsAndContingencies`.

Every child, the equity totals included, must add at weight 1: a child at −1, such as CSL's treasury stock, is refused. And the children must add up to L&SE within their printed rounding: half a unit of each figure's last digit, the unit read from the exact token's trailing zeros, a million at most. MetaLinks keeps one parent per line, so a child calculated elsewhere (NEE's redeemable NCI) is missing, and the sum shows it. A 10-K rounds each line on its own, so the children may miss L&SE by a unit (TMO, BMY, BDX, YUM, BR, CCL and ZBH, #966). The ceiling is then the larger of L&SE less equity and the sum of the other children, never below the liabilities the 10-K prints.

A child the ceiling doesn't subtract and can't check, such as a company-extension child (AMZN `amzn:LeaseLiabilityNoncurrent`, MCD, CHTR: 13 companies), leaves the end open. A negative child the ceiling doesn't subtract, such as a deficit presented straight under L&SE, would put the ceiling below true liabilities. That would close an end on a wrong value, which ADR 0006 forbids.

This needs no `Liabilities` total, so the 133 "L&SE direct" lines are covered. It holds whatever the leases, the off-face lines or the unread lines are: every debt line and finance lease is a liability, and liabilities and mezzanine are exactly what is left.

**Effect:** the high end closes for **300 of 372** companies withheld by lines. The ceiling is loose: its median is 65% of total assets, because it is total liabilities plus mezzanine.

### How the high end is chosen

**high = min(part-2 sum if every line is known, ceiling)**. Each candidate is a valid upper bound, so the smaller one is too. `RangeLine` gains `why: "liabilities_ceiling"`, with `subtracted` naming the equity totals taken from L&SE. When it caps the high end, every other line is marked `counted_at: "under_ceiling"`: the ceiling bounds it in its place, and it is not counted. The inspector and chat text say "at most total liabilities", never "debt".

### Storage

Parts 1 to 3 are computed in the face read (fundamentals), which holds the MetaLinks and the companyfacts. They are stored on the face read row: `unread_debt_amounts jsonb` (concept and value per line) and `liabilities_ceiling jsonb` (value and the subtracted concepts). The face read row names the 10-K already.

This needs migration **0097**. It lands behind 0096, which waits on an approved SEC backfill (#952). Rows read before 0097 hold null, which is today's behavior: the end stays open.

## What stays out

- **Option A, reading values from the 10-K instance** (one more SEC request per filing). It would tighten the 185 ceiling-only companies, which have extension lines, and close the 13 the sign rule refuses. Build it only if ceiling-only conservative ends turn out to decide pitches wrongly.
- **Banks and insurers.** Their unread lines are deposits, policy liabilities and repos (JPM, BAC, PGR). The ceiling closes them, but at about all of liabilities, which is meaningless for a bank's EV. Pitching financials needs a different model. This spec leaves them valued but uninformative.
- The 4 companies with an unread line on no calculation path, and the 9 whose MetaLinks the survey never fetched.

## Owner decisions (2026-12-23)

1. **ADR 0006 amendment: approved.** The amendment ships in the same PR. Each end of the range is a sum, or a difference, of amounts stated in the 10-K itself. It is never an estimate and never from another source.
2. **A ceiling-only conservative end does not fail a pitch.** Only a conservative end bounded by part 2 (every unread amount known) can make a pitch PASS. A ceiling-only end is shown, labelled "conservative end loose (at most total liabilities)", and the pitch is marked as not decided at the conservative end. It never turns into a silent PASS.
3. **Banks and insurers: out of scope, approved.** The ceiling still applies to them, but no pitch rule depends on it.

## Verification

- Unit tests:
  - the reverse DCF at a ceiling-only conservative end carries a "loose" marker, and the pitch reads it as undecided, not PASS;
  - a contra-asset at weight −1 and an AOCI line are no longer unread;
  - a ceiling with an L&SE child that is negative and not subtracted stays open;
  - a ceiling with an extension child stays open;
  - `CommitmentsAndContingencies` left empty is allowed;
  - min(part 2, ceiling) is taken.
- Arrival order: the face read stores the same row whatever order the 10-K's facts arrive in (CLAUDE.md bug class).
- A survey rerun on the cached data (no new fetch). Expected: conservative net cash valued for at least 300 companies, against 16 now. A pitch-test rerun on the spike's 13 names.
