# Paired `investor-v1` eval on post-Step-3D `cached-analyst`: `low` vs `medium` reasoning (`55e6fd61`)

## Why

After merging `#839` (inline `[C#]` claim citation polish, fiscal calendar period labels, single-period segment note, and raw tool-name guard) and Step 3 (`#842`–`#848`), we ran a paired `investor-v1` benchmark at `55e6fd61` to test two questions:

1. Did `#839` and the Step 3 cleanup hold or improve `cached-analyst` at `reasoning: "low"` relative to the `373cb735` baseline (`93/104`)?
2. Does raising `CHAT_ANALYST_REASONING` to `medium` (with `maxTokens` expanded from `4096` to `8192`) eliminate the remaining arithmetic and relational prose slips, and what is the latency and cost trade-off?

## Method

| arm | what answers | run (UTC) |
|---|---|---|
| baseline (`cached-analyst`, `low`) | isolated `DEV_PROFILE=chat DEV_MODE=analyst CHAT_ANALYST_REASONING=low` stack at `55e6fd61`, `anthropic/claude-sonnet-5-5` (`maxTokens: 4096`) | `2026-12-06T104553` |
| candidate (`cached-analyst`, `medium`) | isolated `DEV_PROFILE=chat DEV_MODE=analyst CHAT_ANALYST_REASONING=medium` stack at `55e6fd61`, `anthropic/claude-sonnet-5-5` (`maxTokens: 8192`) | `2026-12-06T104829` |

- Both arms ran at revision `55e6fd61b7cc` on frozen golden dataset `f24271244ded` and `investor-v1` question set `0a8e369f23aa` (10 questions, 12 turns). Zero confounded pairs, zero timeouts, zero fallbacks.
- **Blind scoring.** Pairing `2026-12-06T105710` shuffled A/B independently per question (seed `2323741677`). One fresh Claude Opus 5.5 reviewer (`effort: high`) scored all 10 pairs from `pairs.md`, `pairs.scores.json`, and the dataset fact sheet (`dataBrief()`) without seeing `.dev/eval-keys/` or `.dev/eval-runs/`.
- **Figure check.** `scripts/research-quality-figures.ts check` ran on both run records, and every flagged `wrong` verdict was audited against the dataset.
- **Committed files.** `pairs/2026-12-06T105710/` keeps the blind packet, scores, digest, and reveal. Raw run records, keys, and logs remain outside git.

## Latency, cache, and cost

| metric | `cached-analyst` (`low`) | `cached-analyst` (`medium`) | delta |
|---|---:|---:|---:|
| Completed turns | 12 / 12 | 12 / 12 | 0 |
| Latency p50 | 10.3s | 16.6s | +6.3s (+61.2%) |
| Latency p90 | 16.6s | 20.3s | +3.7s (+22.3%) |
| Latency mean | 12.1s | 17.0s | +4.9s (+40.5%) |
| Prompt cache hit rate | 74.8% | 95.0%* | +20.2 pp |
| LLM calls per turn | 1.4 | 2.2 | +0.8 |
| Cost per turn (cache-adjusted) | $0.0207 | $0.0244* | +$0.0037 (+17.9%) |
| Cost per turn (no cache reads) | $0.0339 | $0.0516 | +$0.0177 (+52.2%) |

\* **Cache-warming caveat:** the `medium` arm ran immediately after the `low` arm within Anthropic's 5-minute prompt-cache TTL on the identical system + dossier prefix, lifting its cache hit rate to `95.0%` (`$0.0244/turn`). On a cold session with the normal `~75%` cache hit rate, `medium` lands around `~$0.030–$0.035/turn` (still more than 2× cheaper than plain Sonnet's `$0.0734/turn` from `2026-12-06-investor-v1.md`).

## Blind scores (`2026-12-06T105710`)

| criterion | `cached-analyst` (`low`) | `cached-analyst` (`medium`) | attributed delta |
|---|---:|---:|---:|
| `verdict_and_tradeoff` | 16 / 16 | 16 / 16 | 0 |
| `valuation_and_base_rates` | 15 / 16 | 16 / 16 | +1 |
| `earnings_and_capital_quality` | 15 / 16 | 16 / 16 | +1 |
| `falsifiers_and_risks` | 14 / 16 | 16 / 16 | +2 |
| `period_and_scope_accuracy` | 20 / 20 | 20 / 20 | 0 |
| `fact_and_gap_integrity` | 14 / 20 | 15 / 20 | +1 |
| **Total** | **94 / 104 (90.4%)** | **99 / 104 (95.2%)** | **+5 (+4.8 pp)** |

For historical context against `373cb735` (`2026-12-06-investor-v1.md`, separate blind scorer run): bare Sonnet (`low`) scored `85/104 (81.7%)`, `cached-analyst` (`low` pre-`#839`) scored `93/104 (89.4%)`, `cached-analyst` (`low` post-`#839`) scored `94/104 (90.4%)`, and `cached-analyst` (`medium`) scored `99/104 (95.2%)` with perfect scores on 5 of 6 criteria and zero `0`-point cells.

## Automated figure check

| arm | stated figures | matched | derived_ok | near | flagged wrong | real numerical misstatements |
|---|---:|---:|---:|---:|---:|---:|
| `cached-analyst` (`low`) | 323 | 74 | 183 | 23 | 12 | 2 |
| `cached-analyst` (`medium`) | 406 | 102 | 228 | 32 | 4 | 0 |

- **`low` real misstatements (2):** `capital-allocation-check` labelled AAPL's single-quarter Q4 FY2025 net income (`$27.47B`) as a four-quarter trailing sum (actual sum `$115.77B`, causing its only `0` on `fact_and_gap_integrity`), and `missing-data-segments` claimed gross margin rose `~4 points` over the past year (the actual jump vs Q2 FY2025's charge-depressed quarter was `14.21 pp`, or `+3.76–3.80 pp` vs Q1 FY2025). The remaining `low` flags were labeller false positives (`$162.30` vs `164.9`, `3.17%` vs `4.82%`, `"mid-40s%"` vs `45.74%`, quarterly margin ordering, and FY2026 `$209.91B` labelled against FY2025 `$130.50B`).
- **`medium` real misstatements (0):** all 4 flagged verdicts were labeller false positives (`$162.30` vs `164.9`, `3.17%` vs `4.82%`, and `"revenue growth above 40%"` against `45.74%`).

## Effect of `#839` and remaining polish items

- **Confirmed fixed by `#839`:**
  - `period_and_scope_accuracy` reached a perfect **20/20** on both arms (up from `18/20` at `373cb735`). Both arms accurately stated the 8-month fiscal-year gap on `fiscal-calendar-tradeoff` and the single-quarter segment caveat on `segment-concentration-risk`.
  - **0 raw tool names** (`compute_valuation`, `get_segments`, `get_recent_catalysts`) leaked in any of the 20 answers.
- **Minor remaining items observed:**
  - Three answers still narrated tool execution in prose ("The valuation tool declined to run", "a rerun of the valuation grid … failed", "Searches of recent filings and catalysts returned nothing").
  - `medium` had five small `1/2` deductions on `fact_and_gap_integrity` (none fabricated): one rounding slip (`31.7%` vs `31.65%`), calling AMD's Q2 FY2025 revenue base "depressed" (revenue rose sequentially while margin fell), saying "for five quarters" instead of four, stating a stock-driver cause as on file on `missing-data-segments`, and omitting the single-period segment caveat on `fiscal-calendar-tradeoff`.

## Takeaway

`CHAT_ANALYST_REASONING=medium` lifts `investor-v1` from `94/104 (90.4%)` to **`99/104 (95.2%)`** with perfect scores on 5/6 criteria and zero real numerical misstatements, at a trade-off of `+4.9s` mean latency (`12.1s` -> `17.0s`) and roughly `+$0.01/turn` at steady-state cache rates. Keeping `low` as the fast default while making `medium` configurable via `CHAT_ANALYST_REASONING` preserves low-latency interactive chat and gives deep-research runs a verified high-accuracy tier.
