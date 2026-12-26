# Fundamentals

Tracking beads: `fra-cw0.3` (and child beads `fra-cw0.3.1` … `fra-cw0.3.4`).

The fundamentals service: the issuer-anchored layer that turns
filing-backed or vendor-backed statement inputs into canonical value
objects keyed by metric definitions (spec §6.3.1).

## Filing Extraction Boundary

Filing extraction remains an integrated Evidence/Fundamentals boundary for the
current implementation stage; see
`docs/adr/0003-filing-extraction-boundary.md`.

Fundamentals owns the issuer-normalization side of the contract:

- SEC companyfacts ingestion for issuer-level statement facts;
- fiscal calendar and period normalization;
- metric mapping into canonical statement lines;
- segment fact and fundamentals read models.

Evidence owns raw filing documents, Inline XBRL extension/candidate extraction,
claims/events, review promotion, and raw blob storage. Callers should hand
Fundamentals issuer identity and Evidence-promoted facts or normalized filing
inputs, not raw filing bytes or ticker-only identifiers.

All four child beads of `fra-cw0.3` have landed:

- `fra-cw0.3.1` — canonical statement value object
- `fra-cw0.3.2` — fiscal-calendar normalization
- `fra-cw0.3.3` — metric mapper
- `fra-cw0.3.4` — SEC EDGAR primary-source anchor (this module)

## Fiscal calendar

`src/fiscal-calendar.ts` maps issuer-specific fiscal calendars to the
canonical period labels that `normalizedStatement` consumes. Three calendar
kinds cover the dominant patterns:

- `calendar` — FY = calendar year; quarters end on the last day of Mar /
  Jun / Sep / Dec.
- `fixed_month_end` — FY ends on the last day of a chosen month (e.g.
  Microsoft, June 30); quarters are the last day of each prior 3-month step.
- `last_weekday` — 52/53-week fiscal year ending on the last `<weekday>`
  of a chosen month (e.g. Apple, last Saturday of September). Quarters Q2–Q4
  are exactly 13 weeks back from FY end; Q1 absorbs the 53rd week when
  present.

The acceptance criterion (`fra-cw0.3.2`) is that AAPL FY25 and calendar
2025 are not silently merged: their `period_end`s are `2025-09-27` and
`2025-12-31` respectively.

## Metric mapper

`src/metric-mapper.ts` resolves `metric_key` strings on `StatementLine`s
to canonical `metric_id` UUIDs from the `metrics` table. The contract is
that **every normalized line maps to exactly one metric_id** — an
unmapped line would let a displayed number reach a surface without a
backing row in `Fact`/`Computation`, violating I1.

`createMetricRegistry(definitions[])` builds an immutable registry that
rejects duplicate keys and duplicate ids. `mapStatement(registry, s)`
returns the same statement with `metric_id` and `canonical_source_class`
attached to every line, plus a unit-class compatibility check (e.g., a
`currency` line cannot map to a `shares` metric). Callers can pass
`{ canonical_source_class: "ifrs" }` to require IFRS metric definitions
and fail fast instead of silently mapping IFRS statements onto GAAP rows.

## SEC EDGAR primary-source anchor

`src/sec-edgar.ts` integrates the `data.sec.gov` companyfacts API: it
models the response schema, fetches via an injected `SecEdgarFetcher`
(matching the market service's adapter pattern), maps US-GAAP concept
names to canonical `metric_key`s aligned with `db/seed/metrics.sql`, and
extracts a `NormalizedStatementInput` for a given (fiscal_year,
fiscal_period, family) tuple. `buildSecSource(...)` produces the `Source`
row that downstream `Fact` rows reference for primary-source provenance.

Acceptance criterion (`fra-cw0.3.4`): pulling AAPL FY2024 companyfacts,
extracting the income statement, and mapping through the metric registry
produces a `MappedStatement` whose every line carries both an SEC
`source_id` and a resolved `metric_id`.

The US-GAAP concept map collapses naming-convention drift across GAAP
revisions — e.g. `Revenues`, `SalesRevenueNet`, and the post-ASC 606
`RevenueFromContractWithCustomerExcludingAssessedTax` and
`RevenueFromContractWithCustomerIncludingAssessedTax` all map to
`metric_key: "revenue"` so a 20-year history reads as one series.

## Commands

```bash
cd services/fundamentals
npm test         # contract + AAPL FY2024 income statement verification
```

## Contract notes

- Statement reads anchor on **issuer** identity (not listing or ticker);
  fra-6al.4 / P0.3b is the upstream subject handoff.
- The three statement families are explicit: `income`, `balance`,
  `cashflow`. They are never collapsed into a single "fundamentals" blob.
- Statement basis is explicit: `as_reported` and `as_restated` are
  distinct normalization modes and must not be silently merged. A
  restatement is a separate `NormalizedStatement` whose later promotion
  path (`facts.supersedes` / `superseded_by`) keeps the original visible.
- SEC ingestion records a financial context (`fact_financial_contexts`)
  for every fact taken from a source token: `as_reported`, `original`,
  consolidated, unadjusted. EPS and weighted-average share counts are
  `as_filed` instead, on the split basis of the filing date companyfacts
  lists beside them (#387). Capex is
  certified from `PaymentsToAcquirePropertyPlantAndEquipment`, or from
  `PaymentsToAcquireProductiveAssets` for a filing that tags only that
  (#731). That concept may add purchased intangibles, so its fact carries a
  `productive_assets_capex` inference in its `quality_flags` that the
  inspectors and the Call's free cash flow basis show. The engine never
  compares it with PP&E capex, and an answer labels it as a measure of its
  own. A later filing's PP&E line for a derived quarter's input is the same
  figure when equal within rounding, and otherwise an unverified
  restatement. Its PP&E line for the period itself changes the scope, as
  below. Operating cash
  flow is certified from the total
  `NetCashProvidedByUsedInOperatingActivities`, the scope capex covers, or
  from `NetCashProvidedByUsedInOperatingActivitiesContinuingOperations` for a
  filing that tags only that (#743). That line excludes discontinued
  operations, so its fact carries a `continuing_operations_ocf` inference that
  is read the same way as the capex one, later filings included. For either
  scoped concept (#752 for OCF, #758 for capex), a later filing that states
  the period only in the reviewed concept, the total or PP&E, at an equal
  figure, within the coarser rounding, restates it in that scope. A filing
  that states the reviewed concept too keeps it there, and only one that
  states it in the scoped concept alone restates it back, at an equal
  figure. At any other figure that line cannot tell a change of figure from
  the change of scope, so it is unverified. A quarter's reviewed line switches
  it even when the filing also repeats its derivation's inputs, if none moved.
  Each such
  restatement stores the figure that stands, with the proof and locator of
  the filing that states it, so no number changes. A derivation proves a
  figure only on its own filing's source, so a derived quarter restates
  this way only at its exact figure, and at one equal only within rounding
  it is unverified. A later figure that
  differs leaves it unverified. So do filings on one date, the original
  included, whose order is unknown, when reading them in another order
  leaves another figure or scope standing. A derived quarter that no later
  filing stands on yet is unverified by any two filings on one date. Ingest
  does this in `recordSecRestatements`, which reads each such date in every
  order (`opposed` in `src/sec-facts-repository.ts`). A
  discontinuation changes which businesses that line covers under the same
  concept, so a quarter derived from another filing's year to date stays
  uncertified. Basic and diluted EPS are certified from
  `EarningsPerShareBasic` and `EarningsPerShareDiluted`, or from
  `IncomeLossFromContinuingOperationsPerBasicShare` and
  `IncomeLossFromContinuingOperationsPerDilutedShare` for a filing that tags
  only those (MNST, #875). Their facts carry a `continuing_operations_eps`
  inference, read as the OCF one is, later filings included. The dossier's
  P/E names that scope in its label and a note. Per-share figures are never
  derived, so no EPS quarter is computed across filings. Issuers ingested
  before #875 gain these facts on the next `npm run backfill:sec-statements`.
  Dividends paid and share repurchases are certified from
  `PaymentsOfDividendsCommonStock` and `PaymentsForRepurchaseOfCommonStock`,
  or from `PaymentsOfDividends` and `PaymentsForRepurchaseOfEquity` for a
  filing that tags only those (AAPL and NVDA tag `PaymentsOfDividends`,
  #910). Those cover every class of equity, so their facts carry an
  `all_classes_dividends` or `all_equity_repurchases` inference, read as the
  capex one is, later filings included. Interest expense is certified from
  `InterestExpense`, or from `InterestExpenseNonoperating` (added in the 2024
  taxonomy) for a filing that tags only that, with a
  `nonoperating_interest_expense` inference, or from `InterestExpenseDebt`
  (interest on debt alone) with a `debt_interest_expense` inference. Depreciation and amortization is
  the cash flow add-back, `DepreciationDepletionAndAmortization`, or for a
  filing that tags only a narrower line, `DepreciationAndAmortization` (MCD)
  with a `without_depletion_da` inference or `Depreciation` (UNP) with a
  `depreciation_only_da` one (#932). `Depreciation` stands in only where the
  filing reports no amortization of intangibles for the period. A dividends,
  repurchases, interest or D&A line whose period disagrees with its
  statement's is left out alone.
  Every download is read through `correctSecTaggingErrors`
  (`src/sec-tagging-errors.ts`) first (#932). A share count whose own filing's
  net income over EPS ties to it only at a power of 1,000 times the filed
  figure, within the printed digits of all three, keeps its token at that
  scale with a `share_count_scale` inference (MCD files 716.4 diluted shares
  from its FY2023 10-K on), and the restatement walk compares each filing's
  count at its own scale. A D&A figure below a narrower D&A concept's figure of
  the same filing and period, past both figures' printed digits, is a part
  tagged as the whole and is left out (MCD's 457M
  `DepreciationDepletionAndAmortization` beside its 2,199M add-back). Pretax
  income a 10-K tags only as `...BeforeIncomeTaxesDomestic` and `...Foreign`
  is their sum, proven by a `parts_sum.v1` derivation and certified with a
  `pretax_from_parts` inference, only where that 10-K's net income including
  noncontrolling interest plus income tax expense equals the sum exactly and
  no filing states another total for the period; one that later does retires
  it (#914). Issuers ingested before #932 gain these on the next
  `npm run backfill:sec-statements`, which also retires a D&A fact read from a
  refuted figure, a quarter derived from one included, when its filing states no
  replacement. A retired fact's restatements are retired with it.
  Net income is
  `NetIncomeLoss`, attributable to the parent. `ProfitLoss`, which adds
  noncontrolling interest, is `net_income_consolidated`, the denominator
  of cash conversion (#342). For a period the filer reports no
  noncontrolling interest for, the two are one figure, so either one
  stands in for the other, certified with a `no_noncontrolling_interest`
  inference in its `quality_flags` that the inspectors show ("Equal to
  NetIncomeLoss: the filer reports no noncontrolling interest for this
  period."). The concepts checked are `SEC_NONCONTROLLING_INTEREST_CONCEPTS`
  (`src/sec-edgar.ts`), nonzero, over spans overlapping the period, a `ProfitLoss`
  that differs from `NetIncomeLoss` over the same span inside it, and
  equity including noncontrolling interest that differs from the
  parent's at an instant inside it. Every ingestion invalidates an inferred fact
  once the download shows a noncontrolling interest for its period. A
  `ProfitLoss` whose period disagrees with the statement's is dropped
  alone. A balance is certified
  only from a 10-K: the statement contract labels every balance `FY` of
  its fiscal year, so a 10-Q balance is stored as `FY` at the quarter's
  end, and it appears in statements but gets no context.
- A Call's inputs (`docs/adr/0005-the-call-opinion-layer.md`) are each one
  reported figure: `pretax_income` beside
  `pretax_income_before_equity_method` (what a filer that reports its
  affiliates' profit after tax, such as CAT, tags), `income_tax_expense`,
  `stock_based_compensation` (the cash flow add-back) beside
  `stock_based_compensation_expense` (the expense recognized, which can
  differ), current and noncurrent long-term debt, `commercial_paper`,
  `short_term_borrowings`, current and noncurrent marketable securities,
  `debt_securities_current`, `short_term_investments`, and
  `remaining_performance_obligations`. Some filers tag other standard
  lines (#809): `debt_current`, current and noncurrent
  `long_term_debt_and_lease_*`, `other_short_term_borrowings`,
  `other_short_term_investments`, unclassified
  `marketable_securities`, current and noncurrent AFS debt securities
  with and without accrued interest, and noncurrent notes and loans and
  convertible notes (#887), and finance lease liabilities, current,
  noncurrent and undivided (#949), each under its own key. Concepts
  that are not the same figure keep their own keys, and no key sums tags:
  the chat dossier derives total and net debt from these keys
  (`total_debt.v3`, `net_cash.v3`, ADR 0006), and neither is stored.
- A 10-K's comparative for an earlier year that differs from the figure
  that stands for it, walking filings by filing date, is stored as a
  restatement: `method = 'restated'`, on the later filing's source,
  `reported_at` its filing date, `supersedes` naming the original, with
  an `as_restated` / `economic_restatement` context. What stands is the
  original or the last restatement, so a filing that reverses a restatement
  is stored too. Every ingest checks each stored original against every
  later 10-K in its companyfacts download, which lists all of the issuer's
  filings, so the result does not depend on which year was ingested first.
  An unchanged comparative, two different values in one filing, or an
  original without a recorded concept adds nothing. A quarter is compared
  the same way with later 10-Qs and 10-Ks, and amendments count as later
  filings. Readers of as-reported facts filter `method = 'reported'`, or
  `method <> 'restated'` where they also read vendor and derived facts
  (analyst grids, thesis evidence), so they never see a restatement; only
  certified selection with `as_restated` picks it, taking the restatement
  filed last among those public at the cutoff.
- Two figures are the same within half the coarser of their filings'
  roundings, so `16053123000` in thousands then `16053000000` in millions
  is one figure, and `16000000000` then `15999800000` from two filings in
  thousands is a restatement. Companyfacts drops a filing's rounding, so it
  is read from the finest figure the filing states for that concept and unit,
  from thousands to millions. A filing stating fewer than two different
  figures cannot show it and is read exactly, unless its own zeros could hide
  the difference. That is stored as an `unverified_restatement`, since it may
  be no restatement at all. A per-share figure's zeros are never rounding: its
  filing's rounding is its finest stated places, `-2` for cents, and a filing
  showing no cents cannot show it.
- Two filings of one date that state a figure differently, beyond rounding,
  have no order, since accession order is not filing order. Each case is an
  `unverified_restatement`, for the period or for an input of a derived quarter.
- A derived quarter also takes its own filing's statement of it, when its
  inputs as they then stand give that figure within the sum of each figure's
  own half unit, even a statement repeating the figure. Otherwise, or from the
  first later filing that moves an input without stating the quarter, it is
  stored as an `unverified_restatement`, a gap on the restated basis.
- A later filing does not clear an `unverified_restatement`. Such a period
  stays a gap with the final figures on file, even when a later filing states
  figures that agree again. A gap can only be late, and a stale figure shown
  as verified would be wrong. Only a rerun that changes the verdict on the
  filing itself clears it, as a sync of the listing's splits does below.
- An as-filed EPS or share count is compared after restating the standing
  figure by the listing's splits between the two filing dates, at the coarser
  of the filings' roundings with the splits scaling the earlier one. A
  comparative those splits explain adds nothing, and one they do not is a
  restatement as filed on its 10-K's date, an equal figure across a split
  included. While the listing's splits through its filing date are not on
  file, an equal comparative adds nothing and any other is an
  `unverified_restatement`. Selection with `as_restated` reports
  `restatement_unverified` for it until a rerun after
  `npm run sync:splits` decides it.
- Period selection, fiscal labels, scale, and unit are part of the
  contract, not caller-side cleanup. `value_num × scale` resolves to the
  native unit (e.g. millions × 1_000_000 = native USD).
- A line whose `value_num` is `null` MUST carry `coverage_level !=
  "full"`; this preserves coverage when source material is incomplete or
  pending promotion instead of inventing a UI-only "unknown" cell.
