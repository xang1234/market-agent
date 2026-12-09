# ADR 0006: The Valuation Model a Call Runs On

## Status

Accepted by the owner on 2026-11-10 for #226, every definition below as written. Implementation is tracked under #205 in #602 (`total_debt.v1` and `net_cash.v1`), #603 (the model and solver), #604 (the Call block) and #605 (the exit-multiple anchor).

Amended on 2026-11-24: the bear case's `g` is anchored on a base rate (ADR 0005, "Bear case anchor"), and required growth is shown beside the same base rate. Amended on 2026-11-25: the base case's `g` is that base rate's median, and both cases and the base rate read total free cash flow growth (ADR 0005, "Base case").

## Context

ADR 0005 accepted the Call: the agent's opinion, kept apart from facts, with a stance relative to the owner's hurdle. It left the valuation model to #226. #226 asks for one bounded model with every input classified, two issuer probes, worked examples, and named outcomes for every failure.

The owner postponed #226 on 2026-10-06 "until annual FCF and dated forward evidence exist". Both exist now.

- **Annual free cash flow** (#211) is `free_cash_flow.v1`: FY operating cash flow less PP&E capex, both as reported (`services/financial-core/src/operations.ts:296`). It certifies only from `NetCashProvidedByUsedInOperatingActivities` and `PaymentsToAcquirePropertyPlantAndEquipment` (`services/fundamentals/src/sec-facts-repository.ts:1278`).
- **Dated forward evidence** (#592) is `consensus_captures`, captured daily since 2026-11-09. It holds EPS estimates, EPS growth, a target price and a recommendation. It holds no revenue, cash-flow or capex estimates (`services/dev-providers/dev_providers/finviz_consensus.py:46-54`).

What exists in the repo today, and what doesn't:

- **The engine refuses forecasts.** `forecast` ("guidance, estimates or forecasts") is an unsupported reason (`services/financial-engine/src/planner.ts:48-55`). No operation discounts, compounds or solves: there is no CAGR, present value, terminal value or solver in financial-core.
- **A result is exact or a named gap.** Arithmetic uses exact rationals; division keeps 50 significant digits, rounded half-even (`services/financial-core/src/numeric-policy.ts:17-22`). A failed computation is a gap with a reason code such as `missing_input`, `stale_input`, `incompatible_period`, `incompatible_currency`, `non_positive_base` or `numeric_limit_exceeded` (`services/financial-core/src/contracts.ts:86-142`).
- **Debt and cash are reported as components.** `sec-edgar.ts` maps the four debt parts and five cash and securities parts, and defers total debt to "a reviewed debt definition (#226)" (`services/fundamentals/src/sec-edgar.ts:290-292`).
- **Balances certify only from a 10-K** (`sec-facts-repository.ts:1306-1311`).
- **Shares** are the newest cover count; a count past the age limit is `stale_input` (`SHARE_COUNT_MAX_AGE_DAYS`, `services/financial-core/src/split-adjustment.ts`).

The hand-worked Calls of 2026-11-09 (`.audit/hand-calls-2026-11-09/`, not in git) used a seven-driver model: revenue growth, margin path, tax rate, cash conversion, share change, exit multiple and discount rate. Their audit found that the stance turned on the exit multiple and the bear case, and that the part that held up was the reverse solve at today's multiple, which used only reported inputs.

## Decision

### Model: per-share free cash flow, five years, exit multiple

For growth `g`, value per share at the Call date is

```
V(g) = Σ_{t=1..5} F0 (1+g)^t / (S0 (1+d)^t) / (1+r)^t
     + X · F0 (1+g)^5 / (S0 (1+d)^5) / (1+r)^5
     + N / S0
```

| Symbol | Meaning | Kind | Source and rule |
|---|---|---|---|
| `F0` | Starting free cash flow | Deterministic result over reported facts | `free_cash_flow.v1` for the latest fiscal year whose 10-K was filed on or before the Call date. Certified inputs only. |
| `S0` | Shares outstanding | Reported fact | Newest cover count on or before the Call date, under the engine's age rule. |
| `N` | Net cash | Deterministic result over reported facts | `net_cash.v1` below, from the same 10-K's balance sheet. |
| `P` | Price | Market observation | Close on or before the Call date from `price_observations`. |
| `r` | Required return | Owner policy | ADR 0005 hurdle setting, annual, effective. |
| `g` | Annual growth of free cash flow per share before dilution | Agent assumption, or the solved result | An assumption carries its basis (ADR 0005). |
| `d` | Annual share change | Agent assumption | Default value: last fiscal year's `stock_based_compensation` ÷ market cap at the Call date. The ratio is computed from reported figures, but using it as the future rate is judgment, so its basis is judgment unless a cited range backs it. Valid range: `d > −100%`. Buybacks are not counted: they are paid out of the free cash flow already valued. |
| `X` | Exit multiple of year-5 free cash flow | Agent assumption, or today's multiple | Today's multiple is the deterministic result `(P · S0 − N) / F0`. Any other value needs an anchor (ADR 0005 decline rule 1). Valid range: `X > 0`. |

Fixed conventions:

- **Horizon**: five annual periods. Cash flow `t` is discounted `t` full years from the Call date. The stub between the fiscal year end and the Call date is ignored; that is a known simplification.
- **Terminal**: the exit multiple at year 5 values the operating business only. Net cash is added once, at the Call date, undiscounted.
- **Units and currency**: USD. `F0` and `N` in USD, `S0` in shares, `V` in USD per share. A non-USD reporting currency, or a price in another currency, is the outcome `incompatible_currency`.
- **Rounding**: exact arithmetic throughout. Displayed values per share are rounded half-even to 2 decimals and growth to 0.1 percentage point, as in `services/financial-core/src/presentation.ts`.

Base, bear and bull cases are three assumption sets (`g`, `d`, `X`) on the same reported inputs. ADR 0005's `V` and `B` are `V(g)` under the base and bear sets.

### Net cash: a new reviewed definition

`net_cash.v1` = cash and securities − debt, every component taken from the same 10-K, at the same balance-sheet date.

- **Cash and securities**: `cash_and_equivalents` + `marketable_securities_current` + `marketable_securities_noncurrent` + `short_term_investments` + `debt_securities_current`. `cash_and_equivalents` is required; the other components are added when reported.
- **Debt**: `long_term_debt_current` + `long_term_debt_noncurrent` + `commercial_paper` + `short_term_borrowings`. At least one is required; the others are added when reported.
- **An absent component is never read as zero.** With no `cash_and_equivalents`, or none of the four debt keys, the result is `missing_input`. That includes a filer tagging only `LongTermDebt`, and a filer with no debt. Both are excluded from v1, which is a named limitation: a filer with no debt reports no debt line, and tags can't distinguish that from unmapped debt. **A debt-free 10-K proves zero debt (#876, 2026-12-08).** When the newest 10-K's balance statement has no debt line, ingestion treats every debt component as a candidate for the absence proof below, reported before or not, and total debt is zero (no lines, the proof named once: "total debt proven zero") only when that 10-K proves every debt component absent on the date. One debt component without a proof, or a row stored but ineligible on the date, keeps the gap.
- **An absence the store can't prove blocks the figure (#792).** The store reads SEC companyfacts, which leaves out a line the 10-K tags with a company concept, and maps a few concepts per line. So an optional component that any earlier 10-K public by the knowledge cutoff reported, on or before this balance-sheet date, is `absence_unverified` when none is stored for this one. A report of zero counts. Net cash is then a gap, and so is total debt for a debt line. A component whose overlap key (below) is reported for this date moved there, so its absence is explained. **The 10-K's own XBRL proves an absence (#807, #853, 2026-12-07).** When the newest 10-K a cold fetch stores lacks a component the download reports earlier, ingestion reads that filing's EDGAR renderer index (`MetaLinks.json`, one request). Each monetary line its one balance-sheet statement presents (including any line carrying a `crdr` balance) must have a debit or credit balance. The component is then absent on that date (`balance_line_absences`), and the sum certifies without it, when every line on its side of that statement is read: a mapped concept whose component the stored statement holds, a line on a reviewed list of non-component lines (`HOLDS_NO_COMPONENT` in `sec-balance-absence.ts`, taken from MSFT's and COST's FY2026 10-Ks (#859) and the FY2025 10-Ks of ZVIA, PEP, KO, KDP and MNST (#876), each reviewed 10-K named in its comment, and widened by the 2025-2026 survey below), a line reviewed for that issuer, or a line the 10-K leaves empty on the date (both below). Known asset-side unmapped concepts (`LongTermInvestments`, `CashCashEquivalentsAndShortTermInvestments`, `EquityMethodInvestments`, `OtherInvestments`, restricted cash, and a disposal group's assets) block the cash side alone; any other unmapped us-gaap line (including contra-accounts such as `DebtInstrumentUnamortizedDiscount` or borrowings like `ShortTermBankLoansAndNotesPayable`) fails closed on both sides. Nor does a mapped component the statement presents but the store lacks, such as a dimensional line companyfacts cannot read. Because `HOLDS_NO_COMPONENT` includes standard Reg S-X Rule 5-02 catch-all lines (`OtherAssetsCurrent`, `OtherAssetsNoncurrent`, `OtherLiabilitiesCurrent`, `OtherLiabilitiesNoncurrent`, `AccruedLiabilitiesCurrent`), the proof rules out a separate balance-sheet face line (material balances), not an immaterial balance folded into a catch-all bucket. MSFT's FY2026 10-K dropped the commercial paper its FY2024 10-K reported (6.693B, 0 at FY2025), and COST's dropped the other short-term borrowings its FY2022 10-K reported, so both certify their debt. MSFT's cash side proves nothing, since its `LongTermInvestments` and its cash and short-term investments subtotal may hold marketable securities. A company monetary line not reviewed for its issuer may be any line, so its balance sheet proves nothing on either side, as NVDA's FY2026 one (`nvda:MarketableSecuritiesAndEquitySecuritiesFVNI`) and JPM's do. Of the FY2025 10-Ks reviewed for #876, ZVIA's reads both sides (its 2022 short-term investments and every debt component are proven absent, so its EV certifies), PEP's reads its debt side, KDP's and MNST's read the sides below, and KO's reads neither. **Reviewed issuer lines (2026-12-08).** A line reviewed on one issuer's 10-K holds no component there, keyed by CIK and by the balance it was reviewed with (`REVIEWED_ISSUER_LINES` in `sec-balance-absence.ts`), applying across later 10-Ks of that issuer as `HOLDS_NO_COMPONENT` does. The same line on another issuer's balance sheet, or with another balance, reads as any other line does. MNST's FY2025 10-K (0001104659-26-020831) presents `mnst:AccruedPromotionalAllowancesLiabilitiesCurrent`, 384.070M of promotional allowances owed to bottlers, distributors and retailers. KDP's FY2025 10-K (0001418135-26-000016) presents `kdp:StructuredPayablesCurrent`, `EquityMethodInvestments` (1.660B, each a named investee: Nutrabolt, Chobani, Athletic Brewing, Tractor and others) and 18M of current restricted cash. **KDP's structured payables are working capital, by the owner's choice (Option A, 2026-12-08).** KDP presents them apart from its borrowings, under current liabilities. Its own note calls them supplier arrangements more representative of a financing transaction: they carry interest, and their cash flows are financing. Option A follows the balance-sheet classification, so KDP's 25M (41M at 2024) is not debt. **No 10-K says what a company line holds, so company lines stay reviewed per issuer (2026-12-09).** Anchoring an extension concept to a wider standard one (a `wider-narrower` arc in the definition linkbase) is an ESEF rule, and no 10-K checked follows it. 141 XBRL 10-Ks filed in 2025 and 2026 carry no such arc in their definition linkbases or schemas. 112 of them are large and mid caps (most of the S&P 100, with MNST, KDP, NVDA, KO and JPM), and 29 are drawn from EDGAR's 2026 Q1 form index, filed by several agents. MNST's and Deere's linkbases declare the arcrole and use none; their definition arcs are all dimensional. Nor does the calculation linkbase say what a company line holds. Of the 197 company monetary lines on those balance sheets, 164 roll up only into a balance-sheet total (`Assets`, `LiabilitiesCurrent` and the like), MNST's and KDP's among them. Where a calculation does break a company line down, it shows that a line's place on the balance sheet proves nothing. UBER's FY2025 10-K (0001543151-26-000015) presents its current long-term debt on no line of its own: its accrued and other current liabilities sum `LongTermDebtCurrent` with `OtherLiabilitiesCurrent`. Reading company lines by their calculation children would change the unread sides of none of the 112. Company lines are also not what keeps most balance sheets unread. Measured from each 10-K's `MetaLinks.json`, with every mapped component taken as stored, 63 of the 112 present a company line. Even with every such line read, 60 of those 63 would read neither side, because of us-gaap lines outside `HOLDS_NO_COMPONENT`. That list is keyed by concept, so a reviewed concept applies to every issuer. `PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization` is one such line on 32 of the 112. **A line the 10-K leaves empty holds nothing (2026-12-08).** On a balance-sheet statement that presents no axis, member, or table, every us-gaap cell is a fact companyfacts holds. A us-gaap line with no fact from the 10-K for the balance date, when companyfacts holds that 10-K's `Assets` for the date, is empty that day and is read (so comparative recovery from a later 10-Q does not run on a side read this way, keeping recovery and absence proof mutually exclusive). MNST presents long-term debt for 2024 alone (373.951M; its term loan was repaid in April 2025). A statement with an axis, member, or table keeps the rule above, since a presented line the store lacks may be a dimensional fact. So MNST's FY2025 10-K proves every debt component absent (total debt proven zero; it states no borrowings outstanding under its credit facilities), and KDP's proves its 2017 `marketable_securities_noncurrent` and `long_term_debt_and_lease_noncurrent` absent. Both EVs certify. MNST's cash side stays unread (its 487.329M of long-term investments may hold securities), which blocks nothing, since it never reported another cash component. Two residues fall under the catch-all policy above. KDP discloses 33M of Level 1 trading securities in its defined contribution plan note, and MNST repaid 10.3M of untagged short-term debt in 2025. Neither has a face line of its own. **KO stays withheld (2026-12-08).** Its FY2025 10-K drops `short_term_borrowings` (last reported for 2022), and two unmapped credit lines hold borrowings. `NotesAndLoansPayable`, 1.551B, is exactly its commercial paper (1.495B) and other short-term borrowings (56M). Its liabilities held for sale, 2.570B, hold 1.435B of a disposal group's borrowings in KO's own concepts: 187M of loans and notes payable, 398M of current maturities and 850M of long-term debt. A short-term borrowing therefore sits outside KO's debt lines, and no proof can call the component absent. Counting held-for-sale borrowings as debt is a definition change left to the owner. `NotesAndLoansPayable` stays unmapped. The taxonomy defines it as current and noncurrent notes, and Weyerhaeuser tags its 5.076B total debt with it at 2024-12-31, beside its 4.866B of noncurrent and 210M of current long-term debt (Air Industries does the same). As a separate key it would count Weyerhaeuser's debt twice; as a total holding the debt keys, KO's parts would exceed it. A cash or debt sum that reads a line as absent is a derivation even when one line is left. Its formula and valuation notes name each absent line, the 10-K's filing date, the statement role, and the index with its hash, and the 10-K is among its sources, as it is for net cash, EV, EV multiples and the reverse DCF built on the sum (#859). Only the newest 10-K is read, so an older year's dropped line stays a gap. **A later filing's line for the 10-K's balance-sheet date fills a gap (#807, 2026-12-07).** When a 10-K's balance statement lacks an optional component, the first eligible later filing to state that component for the same date supplies it (`secLaterBalanceLines` and `resolveSecLaterBalanceLines` in `sec-balance-absence.ts`): a same-year 10-K/A, or — only when the 10-K's own `MetaLinks.json` shows an unread monetary line on that side of the balance sheet — a 10-Q's comparative balance sheet or the next 10-K's. It is stored on that filing's source, dated by its filing date, with its own context, precision and publication proofs. A later 10-Q or 10-K that states another figure for the date restates it. Three guards prevent double-counting across filings: (1) a component related in `BALANCE_COMPONENTS` to one the 10-K reports (same line, part, or total) stays the 10-K's; (2) a filing that recasts any same-side component the 10-K reported — or a comparative filing that drops one — is skipped so two presentations of the same date are never summed; and (3) a comparative filing never recovers into a side that `MetaLinks.json` proved fully read (so comparative recovery and absence proof are mutually exclusive, and a failed `MetaLinks.json` fetch fails closed for comparative recovery). A line recovered by a same-year 10-K/A is likewise excluded from absence proofs for that date. So a cutoff before that filing is read keeps the gap, and a cutoff after it reads the line. NVDA's FY2026 10-K tags 51.95B of marketable securities as `nvda:MarketableSecuritiesAndEquitySecuritiesFVNI`, 12.89B of it equity securities. Its FY2027 Q1 10-Q (filed 2026-05-20) states `DebtSecuritiesCurrent` of 39.065B for 2026-01-25 while repeating cash unchanged, and `MetaLinks.json` leaves NVDA's cash side unread; `DebtSecuritiesCurrent` also explains the absent marketable securities lines. FY2026 net cash then reads 41.202B (10.605B cash plus 39.065B debt securities, less 8.468B debt) from the cutoff that 10-Q is read by. A 10-Q's balance at its own quarter end stays uncertified, and is never a year's. Mapping a company concept to a component by its definition is not built, and NVDA does not need it.
- **A survey of 2025-2026 10-Ks widens the reviewed lists (2026-12-09).** The newest 10-Ks of 129 large caps, filed in 2025 and 2026, were read from each filing's `MetaLinks.json` and its companyfacts column. 116 are non-financial. The 13 financials (JPM, BAC, C, WFC, USB, COF, GS, MS, SCHW, BLK, AXP, AIG, MET) present deposit, trading and insurance lines that keep both sides unread. The owner approved 65 us-gaap lines that hold no component and 12 that may hold cash alone, plus 10 lines that each kept one 10-K's debt side unread and 2 that each kept one 10-K's cash side unread. Each line was checked three ways: its calculation children in every role of the 129 filings; for each newly read 10-K, the debt and cash totals it states off its face against its face lines; and the face line each finance lease's `StatementOfFinancialPositionExtensibleList` names. Two lines moved (turning 65 + 10 and 12 + 2 into 73 and 15). `OtherLiabilities`, an unclassified line, stays unlisted: AXP's FY2025 10-K (0000004962-26-000080) puts 4.054B of bank overdrafts in it, and no surveyed non-financial balance sheet needs it (unclassified `AccruedLiabilitiesAndOtherLiabilities` and `DeferredCreditsAndOtherLiabilities` had no debt child in any of the 129 filings and are admitted under the catch-all policy). `PrepaidExpenseAndOtherAssets` blocks the cash side alone. Like `OtherAssets` it has no current or noncurrent class, and Deere's FY2025 `OtherAssets` (0001104659-25-122321) holds equity-method investments and restricted cash. ABBV, the one 10-K that presents it, reads its debt side either way, since its long-term investments keep its cash side unread. `LiabilitiesNoncurrent` and `AssetsNoncurrent` are listed under the same subtotal precedent as `AssetsCurrent` and `LiabilitiesCurrent` (relying on Reg S-X 5-02 separate debt captions): each of the 12 surveyed 10-Ks that present them presents every part, debt included, as a face line of its own. With 73 lines added to `HOLDS_NO_COMPONENT` (120 in all) and 15 to `CASH_SIDE_ONLY_UNMAPPED` (21), 20 of the 116 non-financial balance sheets read both sides (6 before) and 18 read the debt side alone (3 before). No balance sheet reads fewer sides, and the 13 financials still read neither. Ingesting the uncut companyfacts of the 29 issuers whose debt side newly reads, into a scratch database, stores absence rows for 14. CMG and VRTX prove every debt component absent. ADI, AMGN, HD, HSY, LMT, LOW, MCK, NKE, SBUX, TGT, TJX and TXN prove the components they dropped absent. Two EVs that were gaps certify: Chipotle's (total debt proven zero) and Nike's (its commercial paper and short-term borrowings, reported in earlier 10-Ks, proven absent). No cash, debt or net cash figure changes for any of the 29. None of the other 15 dropped a component on a side its balance sheet reads. **Finance leases folded into a catch-all.** Today finance leases sit in three buckets: filers tagging `LongTermDebtAndCapitalLeaseObligations*` (including HD and TGT) already count finance leases in debt; filers folding them into catch-all liabilities without a face line (CRM's `AccountsPayableAndOtherAccruedLiabilitiesCurrent` with its 275M current finance lease and `OtherLiabilitiesNoncurrent` with its 260M noncurrent one, plus SHW 195M, GD 392M, VRTX 112M, and LIN 62M current in `OtherLiabilities*`) do not count them as debt under the catch-all residue above; and filers presenting standalone `FinanceLeaseLiability*` lines (WMT, TMUS) fail closed. If the owner's lease policy standardizes finance leases as debt, every catch-all that holds one is revisited together. **What stays fail-closed.** Finance lease liabilities on lines of their own (WMT, TMUS), pending that lease policy. Finance-arm notes and loans receivable (BA, CAT, CSCO, F, GM, IBM, PANW, PYPL, RTX, TMUS). A disposal group's liabilities, which hold KO's borrowings. Unmapped borrowings: `LongTermDebt` (ADBE, QCOM, SPG), `NotesPayable*`, `SecuredDebt`, `ShortTermBankLoansAndNotesPayable`, `NotesAndLoansPayable`, `LongTermNotesPayable`, `LongTermNotesAndLoans` and `ConvertibleLongTermNotesPayable`. Insurance, bank and customer-fund lines: `LiabilityForClaimsAndClaimsAdjustmentExpense`, `UnearnedPremiums`, `SeparateAccount*`, `DepositLiabilityCurrent` and `FundsHeldForClients`.
- **AFS debt securities excluding accrued interest are components (2026-12-09).** `available_for_sale_debt_securities_excluding_accrued_interest_current` and `_noncurrent` read `DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent` and `Noncurrent`. Each is a part of the matching `available_for_sale_debt_securities_*` key, and so of the totals that hold that key. Both concepts measure the same securities, and the excluding-interest figure leaves out accrued interest, so it is never larger. Rockwell Medical's FY2025 10-K (0001628280-26-021186) states 14.286M under the AFS concept, and its 10-Qs state the same 14.286M under the excluding-interest concept for that date. Quince's (0001193125-26-151364) do the reverse at 11.943M. A filing that reports both counts the line once, and a larger excluding-interest figure is `conflicting_evidence`. Each concept keeps its own key because a Call input is one reviewed concept (#594). `DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent` leaves `CASH_SIDE_ONLY_UNMAPPED`, which now holds 20 lines. EDGAR's XBRL frames for the second and fourth calendar quarters of 2025 list 69 filers that tag either concept. The newest 10-Ks of 47 of them present one on the balance sheet, IBM's, INTU's, NKE's and MMM's among them. None of the 47 presents an AFS line or a short-term investments line that could hold it. Centessa presents current short-term investments beside the noncurrent concept, which are separate lines. Six of the 47 read more sides than before, and none reads fewer. NKE, Calix, SI-BONE and CAVA now read their cash side, and DocuSign and Immuneering read both sides. In a scratch database loaded with their uncut companyfacts and real `MetaLinks.json`, Nike's FY2026 net cash certifies at 1.085B. That is 7.563B of cash plus 1.464B of short-term investments, less 7.942B of debt. Its 2018-2021 AFS line and its 2011 short-term investments are proven absent. DocuSign's FY2026 EV certifies, with total debt proven zero and net cash of 1.074919B. INTU and IBM stay gaps, because their balance sheets present company lines and finance receivables. Before this change, a store that held no earlier AFS line certified Nike's net cash at -0.379B and Intuit's at -2.964B, without their securities.
- **Excluded**: operating lease liabilities, equity investments, restricted cash, pension deficits and finance-arm receivables.
- **Overlap rule**: the cash and securities keys are distinct lines on a balance sheet. If a filer reports both `short_term_investments` and `marketable_securities_current`, or both `debt_securities_current` and `marketable_securities_current`, for one date, the result is `conflicting_evidence`, not a sum. Two keys for one line would count it twice.
- **Debt overlap**: a filer that reports commercial paper inside `ShortTermBorrowings` is not detectable from tags. This is a named limitation, listed among the Call's facts.

`total_debt.v1` is the debt half on its own. Both definitions become engine definitions and also resolve the net-debt half of #598.

**`net_cash.v2` and `total_debt.v2` (#809, 2026-12-05; extended 2026-12-08).** Ten standard concepts that some 10-Ks tag beside or instead of the parts above are components too: `marketable_securities` (`MarketableSecurities`, with no current or noncurrent class), `other_short_term_investments` (`OtherShortTermInvestments`, a part of `ShortTermInvestments`: Coca-Cola's FY2025 10-K reports 3.602B of it beside 1.934B of `MarketableSecurities`), `available_for_sale_debt_securities_current` and `available_for_sale_debt_securities_noncurrent` (`AvailableForSaleSecuritiesDebtSecuritiesCurrent` and `Noncurrent`, parts of current/noncurrent marketable securities and current short-term investments / debt securities: Cloudflare, Datadog, MongoDB, and Micron present them directly on their balance sheets while SentinelOne reports AFS inside `ShortTermInvestments`), `other_short_term_borrowings`, `long_term_debt_and_lease_current` and `long_term_debt_and_lease_noncurrent` (`LongTermDebtAndCapitalLeaseObligations` and its current part, which is long-term debt with finance leases), `convertible_debt_current` and `convertible_debt_noncurrent` (`ConvertibleDebtCurrent` and `Noncurrent`: Palo Alto Networks, Cloudflare, and Okta tag their convertible notes here; each excludes the matching `long_term_debt_*` and `long_term_debt_and_lease_*` keys so mixed footnote/face disclosures fail closed rather than double-counting, and `debt_current` contains `convertible_debt_current`), and `debt_current` (`DebtCurrent`). Each total names the parts it includes (`contains` in `BALANCE_COMPONENTS`). When a 10-K reports a part beside its total for one date, the part is counted in the total, so Cisco's FY2026 total debt is 10.161B of `DebtCurrent` plus 19.372B, not 3.500B more. Parts reported inside a total that add up to more than it are `conflicting_evidence`, and so is `marketable_securities` beside `short_term_investments` or `debt_securities_current`, under the overlap rule. A bound total explains the absence of a part it includes (#792), but a bound part never explains a missing total, which may hold lines no part names. Commercial paper inside `ShortTermBorrowings` stays the named limitation above. A run saved under v1 is unavailable for replay, as with any retired version, but a Call sealed on one still regenerates from its stored results, and its net cash row names the version its plan used.

### What the reverse solve solves for

**Required growth** is the `g` that makes `V(g) = P`, with `d`, `X` and `r` fixed. A Call shows it twice:

1. At today's multiple, with `X = (P · S0 − N) / F0`. This is the row the hand audit found checkable.
2. At the Call's assumed exit multiple, when that assumption is anchored.

**Domain**: `g` ∈ [−50%, +100%] a year.

**Monotonicity**: with `F0 > 0`, `S0 > 0`, `X > 0` and `r > 0`, and with `g > −1` and `d > −1`, each free-cash-flow and exit term of `V` is a positive constant times `(1+g)^t`, so it strictly increases in `g`. The net-cash term `N / S0` doesn't depend on `g` (and is negative under net debt), so `V` strictly increases in `g`. A unique solution exists exactly when `V(−50%) ≤ P ≤ V(100%)`.

**Method**: bisection to a bracket under 0.0001 (0.01 percentage point), at most 100 steps, shown to 0.1 point. With a bracketing check first and a strictly increasing `V`, bisection always converges inside 100 steps. Non-convergence is still a named outcome, so a coding error can't show a number.

### Named outcomes

Every outcome is shown in row 3 of the declined layout ("What the price requires") instead of a number.

This ADR adds **rule 0** ahead of ADR 0005's ordered stance rules: *Declined: an input outcome.* Any outcome below on `F0`, `S0`, `N`, `P`, currency or an input range leaves `V` and `B` uncomputable. The declined layout names that outcome as the matched rule.

The solver outcomes (below or above the domain, `numeric_limit_exceeded`) and the no-multiple-today outcome affect only the required-growth row. `V` and `B` come from the assumed `g`, not the solved one, so those outcomes don't decide the stance by themselves. ADR 0005's rules 1 to 6 still apply.

| Condition | Outcome |
|---|---|
| No certified FY free cash flow (missing OCF or capex) | Free cash flow is `blocked_dependency` on the missing input: no starting free cash flow |
| `F0 ≤ 0` | `non_positive_base`: the model needs positive free cash flow |
| Latest 10-K period ended more than 15 months before the Call date | `stale_input` |
| Shares missing or zero | `missing_input` |
| Shares past the engine's age rule, or a split gap from the engine's share-count rules | The engine's own reason (`stale_input`, `split_history_*`) |
| No price on or before the Call date | `missing_input` |
| No price within 5 trading days of the Call date | `stale_input` |
| No `cash_and_equivalents`, or no debt key, in the 10-K | `missing_input` (see net cash) |
| A net-cash component from a different filing or date than `F0`'s 10-K | `incompatible_period` |
| A cash and securities overlap above | `conflicting_evidence` |
| Reporting or price currency not USD | `incompatible_currency` |
| `P · S0 − N ≤ 0` (net cash at least the market cap) | `non_positive_base`: no positive multiple today, so required growth at today's multiple isn't computed |
| `r ≤ 0`, `X ≤ 0` or `d ≤ −100%` | Rejected at input. The `r` range is ADR 0005's setting range; the `X` and `d` ranges are defined above. |
| `V(−50%) > P` | Below the domain: the price requires a shrink faster than 50% a year |
| `V(100%) < P` | Above the domain: the price requires growth faster than 100% a year |
| Bisection not within 0.01 point after 100 steps | `numeric_limit_exceeded` |

### Consensus is shown alongside, never fed in

Finviz consensus has no cash-flow estimates, so no consensus field is a model input. A Call may show `eps_growth_next_5y` beside the required growth, labelled "attributed consensus: Finviz EPS growth, next 5 years, captured <date>". The comparison is EPS growth against free-cash-flow growth, and the label says so.

- **Cutoff**: the newest capture on or before the Call date, at most 7 days old.
- **Missing or older**: the row reads "no consensus within 7 days". The Call is otherwise unchanged.
- A consensus value never stands in for `g`.

### Prerequisites, stated rather than assumed

- **Historical consensus reconstruction**: not needed. A Call is made as of its own date, and consensus is shown only from captures on or before it.
- **Public-time proof**: not needed. Inputs are filings and stored captures with their own dates.
- **New provider work**: not needed for this model. Anchoring an exit multiple other than today's needs about ten years of daily prices and fiscal-year free cash flow (ADR 0005, Consequences). That is the next step and may need a price source beyond the current key. Until then, a Call shows required growth at today's multiple and declines its stance.

### Rejected alternative: two-stage DCF with a growth-in-perpetuity terminal

The same five years, with terminal value `F5 (1+gT) / (r − gT)`.

- `gT` has no reported anchor, as the exit multiple doesn't, and value diverges as `gT` approaches `r`. The hand audit showed a ±1x exit move changes value by 2% to 5%. A ±1 point move in `gT` near a 10% `r` changes it far more.
- Its unanchored input can't be anchored even with ten years of prices. An exit multiple can be, against the company's own history.

The exit multiple's implied perpetual growth, `gT = (X · r − 1) / (X + 1)`, may be shown as a deterministic diagnostic row. At `X = 15` and `r = 10%` it is 3.1%.

### Also excluded

- The hand model's margin path, tax rate and cash conversion. Each adds an unanchored driver, and a tax rate is a derived figure (#598).
- Quarterly or TTM starting cash flow. #211 is annual-only, and 10-Q cash flows are year-to-date.
- Options, RSUs and convertibles beyond the share-change rate; leases; finance arms; segment sums; non-USD issuers.
- Probability weights (ADR 0005 already forbids them).
- Any API, prompt or UI contract.

## Evidence

### Two issuers

**AAPL: every input forms.**

- **Inputs**: FY2026 10-K, accession 0000320193-26-000026, pulled live for the hand audit on 2026-11-09.
  - OCF 145.097B and capex 9.041B, so `F0` = 136.056B.
  - Cover shares 14,532,182,000 (2026-10-23).
  - Cash 36.305B and marketable securities 20.417B + 80.213B.
  - Debt: commercial paper 1.997B, long-term debt current 9.906B and noncurrent 68.208B.
  - `N` = 56.824B.
- **Price**: 342.37 (Polygon, 2026-11-06).
- **Today's multiple**: `X` = (342.37 × 14.532182B − 56.824B) / 136.056B = 36.15x.
- **Result**: with `d` = 0.277% (SBC ÷ market cap) and `r` = 10%, required growth at today's multiple is **7.3%** a year. The hand model's revenue-driven figure was 7.4%, and trailing three-year revenue growth is 7.7%.
- **Diagnostic**: the implied perpetual growth of 36.15x is 7.0%.

**NVDA: the starting cash flow was missing at drafting.**

- NVIDIA (CIK 1045810) tags capex as `PaymentsToAcquireProductiveAssets` (`services/fundamentals/test/sec-edgar.test.ts:879`). At drafting, `free_cash_flow.v1` certified capex only from `PaymentsToAcquirePropertyPlantAndEquipment`, so capex was `missing`, free cash flow was `blocked_dependency`, and the Call declined.
- Since #731 (PR #741) that concept certifies with its scope recorded. NVDA's free cash flow computes, and its basis names the concept (`services/chat/test/financial-free-cash-flow.test.ts:155`, `services/chat/test/financial-call.test.ts:206`). A capex or free cash flow comparison between the two concepts is a named gap, not a change in spending.
- The local fixture (`services/fundamentals/test/sec-call-inputs.companyfacts.json`) has no NVDA cash facts, and no balance facts from a 10-K (its debt facts are 10-Q only), so `N` would be `missing_input` there.

**Consensus for both**: AAPL `eps_growth_next_5y` 8.18%, captured 2026-11-09. Every captured `fiscal_period` is null in the dev DB because the listing and SEC issuers are split (#597, which also affects NVDA). This doesn't affect the consensus row, which needs no fiscal period.

**Dev DB coverage**: the local root DB holds only golden SEC facts (revenue, gross profit, operating income, net income) and no OCF, capex, share, debt or cash facts. The probes above therefore use the hand audit's live pull and the repo fixture, not the local DB.

### Worked example (synthetic)

Inputs: `F0` = 100 (USD m), `S0` = 10 (m), `N` = 50 (USD m), `r` = 10%, `d` = 0, `X` = 15.

- **Hand check at `g` = 10%**: each year's discounted cash flow per share is 10 × 1.1^t / 1.1^t = 10, so five years give 50. The exit is 15 × 10 = 150, and net cash adds 50 / 10 = 5. **V = 205.00.**
- **At `g` = 5%**: V = 167.45.
- **Monotonicity**: V(−50%) = 16.08, V(0%) = 136.05, V(5%) = 167.45, V(10%) = 205.00, V(100%) = 3,404.74. Strictly increasing.
- **Reverse solve at P = 200.00**: bracket [16.08, 3,404.74] contains 200, so the solve runs and gives required growth **9.4%** (9.382% before rounding, 14 bisection steps).
- **Reverse solve at P = 100.00**: required growth **−7.2%**, which is inside the domain.
- **Reverse solve at P = 10.00**: V(−50%) = 16.08 > 10, so the outcome is below the domain, with no number shown.

**Hurdle price** (ADR 0005), with base `V` = 205.00 (g 10%) and bear `B` = 136.05 (g 0%):

- Settings: margin of safety 1.25, bear-loss limit 25%.
- `H` = min(205.00 / 1.25, 136.05 / 0.75) = min(164.00, 181.39) = **164.00**.

These figures were computed with a 20-line script during drafting (not committed). The `g` = 10% case is exact by hand.

## Consequences

- **Approved by the owner on 2026-11-10**:
  - the model and its conventions;
  - `net_cash.v1` and `total_debt.v1`, with their exclusions and overlap rule;
  - the 15-month, 5-trading-day and 7-day staleness limits;
  - the solver domain;
  - rule 0, which adds an input-outcome decline ahead of ADR 0005's stance rules;
  - excluding filers with no reported debt line from v1.
- **Implementation issues**:
  1. #602: `total_debt.v1` and `net_cash.v1` as engine definitions (closes the net-debt half of #598).
  2. #603: the model and solver as financial-core operations, with exact arithmetic and the outcomes above. This lifts the engine's `forecast` refusal only for a Call, never for a factual answer.
  3. #604: the Call block (ADR 0005) wired to them.
  4. #605: an exit-multiple anchor from the ten years of closes #601 captures and FY free cash flow.
- **Until item 4 ships**, every Call shows required growth at today's multiple and declines its stance under ADR 0005 rule 1.
- **NVDA-style capex tagging.** The operator reviewed `PaymentsToAcquireProductiveAssets` as capex on 2026-11-21 (#731). It certifies for a filer that tags it instead of `PaymentsToAcquirePropertyPlantAndEquipment`, and the Call's free cash flow basis names it, since it may include purchased intangibles.

## Base rate of required growth (owner, 2026-11-24)

A Call sets required growth at today's multiple against a base rate, a `deterministic_result` row: "Of N five-year windows that began at a similar size, K delivered at least that growth." The bear case's `g` is that bucket's 25th percentile, and the base case's its median, each at the anchored exit multiple and `d` (ADR 0005).

- **Measured quantity** (owner, 2026-11-25): annual growth of total free cash flow over five fiscal years, each year as its own 10-K reports it. Free cash flow uses `free_cash_flow.v1`'s concepts and scopes (#731, #743). A window whose two ends use different concepts is `incompatible_definition`, and one whose operating cash flow and capex at an end cover different periods is `mismatched_period`. The table also holds growth per diluted weighted-average share, carried across splits through each next 10-K's restated comparative, and revenue growth. Neither enters `V`.
- **Buckets**: starting revenue under USD 100M, 100M to 1B, 1B to 10B, 10B to 50B, and 50B and up. Each bucket holds at least 430 windows of total free cash flow growth (`docs/eval-runs/growth-base-rates/2026-11-24.md`).
- **Revenue growth** is shown beside the result and never enters `V`.
- **Never certified.** The archive is a dev-only copy, so the row and both cases are labelled with the archive's date and sha256, and the Call names the table it read. The row counts the windows at or above the required growth rounded to the table's 4 stored places, and states that cutoff.
- **Why total, not per share.** `g` is free cash flow growth before dilution, with share change `d` apart and buybacks left out. Historical growth per share includes buybacks, so as `g` it would count them twice. Over FY2003 to FY2020 starts, the 50B-and-up bucket's median is 6.7% per share against 4.2% in total. The fcf-backtest run of 2026-11-21 shows the same gap: 5.47% against 4.03%. The owner chose per share on 2026-11-24 and total free cash flow on 2026-11-25.

## Owner decision

Approved on 2026-11-10: the model and its conventions, `net_cash.v1` and `total_debt.v1`, the staleness limits, the solver domain, rule 0, and excluding filers with no reported debt line from v1.
