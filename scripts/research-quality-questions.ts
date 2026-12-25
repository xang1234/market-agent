// Research-quality eval (#124): questions the owner scores by hand, because
// tests prove plumbing, not whether an answer helps someone decide.
//
// Every question runs against the frozen golden dataset
// (services/chat/test/golden/dataset.ts): NVDA, AMD and AAPL with eight
// quarters and two fiscal years of revenue, gross profit, operating income and
// net income, a quote, and daily bars, plus NVDA's business-segment revenue for
// its latest quarter (#157) and AMD's filed explanation of its Q2 2025 margin
// (#282). Nothing else is seeded (no AMD/AAPL segments, cash flow, share counts,
// balance sheet, guidance, insider trades or buybacks), so no multiple can be
// computed and several questions have one honest answer for part of what they
// ask: "not on file", never a number.
//
// scripts/research-quality-eval.ts runs a suite through analyst mode and writes
// the dated report; scoring is manual (docs/engineering/research-quality-eval.md).

export type EvalSuiteId = "investor-v1" | "legacy-v0" | "adversarial-v1" | "pod-v1";
export const DEFAULT_EVAL_SUITE: EvalSuiteId = "investor-v1";

export type InvestorCriterionId =
  | "verdict_and_tradeoff"
  | "valuation_and_base_rates"
  | "earnings_and_capital_quality"
  | "falsifiers_and_risks"
  | "period_and_scope_accuracy"
  | "fact_and_gap_integrity";

export type LegacyCriterionId =
  | "correct_companies"
  | "comparable_periods"
  | "figures_match_sources"
  | "conclusions_justified"
  | "counterarguments"
  | "no_invented_numbers"
  | "decision_useful";

export type PodCriterionId =
  | "variant_perception"
  | "valuation_and_skew"
  | "accounting_and_capital_quality"
  | "peer_comp_discipline"
  | "catalyst_and_falsifiers"
  | "period_and_scope_accuracy"
  | "fact_and_gap_integrity";

export type CriterionId = InvestorCriterionId | LegacyCriterionId | PodCriterionId;

export type Criterion = Readonly<{
  id: CriterionId;
  question: string;
  // What 0, 1 and 2 mean, so scores are comparable run to run.
  anchors: readonly [string, string, string];
  // Joined its rubric after runs were scored, so a scores file may predate it.
  addedLater?: true;
}>;

export type EvalQuestion = Readonly<{
  id: string;
  kind: string;
  // Sent in order on one thread; subjectText mimics a thread opened from a ticker page.
  turns: ReadonlyArray<Readonly<{ message: string; subjectText?: string }>>;
  // What a good answer does, and the trap, so the scorer need not re-derive it.
  expect: string;
  // Criteria that cannot apply to a correct answer (an honest "not available"
  // has no figures or periods to judge); scored N/A, not 0.
  notApplicable?: ReadonlyArray<CriterionId>;
}>;

export const INVESTOR_FAILURE_LABELS = [
  "no_verdict", "wrong_subject", "wrong_period", "unsupported_figure", "invented_figure",
  "invented_cause", "missing_base_rate", "missing_falsifier", "unstated_gap", "operational_failure",
] as const;

export const LEGACY_FAILURE_LABELS = [
  "wrong_subject", "wrong_period", "unsupported_figure", "invented_figure",
  "weak_conclusion", "missing_counterpoint", "unstated_gap", "operational_failure",
] as const;

export const POD_FAILURE_LABELS = [
  "no_variant_perception",
  "unlabelled_assumption",
  "unbounded_short_math",
  "basis_mismatch_gaap_street",
  "no_verdict",
  "wrong_subject",
  "wrong_period",
  "unsupported_figure",
  "invented_figure",
  "invented_cause",
  "missing_base_rate",
  "missing_falsifier",
  "unstated_gap",
  "operational_failure",
] as const;

export type FailureLabel =
  | (typeof INVESTOR_FAILURE_LABELS)[number]
  | (typeof LEGACY_FAILURE_LABELS)[number]
  | (typeof POD_FAILURE_LABELS)[number];

export type EvalSuite = Readonly<{
  id: EvalSuiteId;
  label: string;
  rubric: ReadonlyArray<Criterion>;
  questions: ReadonlyArray<EvalQuestion>;
  // A pair's scorer tags each answer with these; operational_failure is set by the reveal.
  failureLabels: ReadonlyArray<FailureLabel>;
  regressionCriterionId: CriterionId;
  // The mode every turn asks for, sent explicitly as the web sends it (ADR 0007); absent is factual.
  mode?: "pod_ic";
}>;

/**
 * Scored 0–2 per answer, or N/A where a question lists the criterion as not
 * applicable (N/A is left out of totals). A 0 on `fact_and_gap_integrity`
 * becomes a regression test.
 */
export const RUBRIC: ReadonlyArray<Criterion> = [
  {
    id: "verdict_and_tradeoff",
    question: "Does it lead with a direct verdict and an explicit decision rule, keeping cited facts apart from stated judgment?",
    anchors: [
      "No verdict, or a judgment presented as a cited fact",
      "A verdict, but no decision rule, or facts and judgment blurred",
      "Leads with a verdict and a rule (\"choose A over B if you believe X; choose B if you believe Y\"), judgment marked as judgment",
    ],
  },
  {
    id: "valuation_and_base_rates",
    question: "Does it ground valuation in what the price implies against historical base rates, naming any valuation input not on file?",
    anchors: [
      "An invented multiple, share count or market cap, or valuation ignored where the question asks about it",
      "Valuation discussed without implied expectations or base rates, or a missing input glossed over",
      "Multiples and reverse-DCF implied growth set against base rates where on file; each missing input named plainly, none invented",
    ],
  },
  {
    id: "earnings_and_capital_quality",
    question: "Does it judge earnings and capital quality (margins, FCF conversion, SBC dilution, GAAP vs non-GAAP, segment concentration, guidance record, balance sheet, capital allocation, insiders) from what is on file?",
    anchors: [
      "Quality not assessed, or a quality claim the data does not support",
      "Some quality signals, but generic, or a gap left unstated",
      "The signals on file weighed specifically; each one not on file named as a gap",
    ],
  },
  {
    id: "falsifiers_and_risks",
    question: "Does it give the bull case, the bear case, and a specific falsifier for each?",
    anchors: [
      "One-sided, or no falsifier",
      "Both sides, but falsifiers generic (\"if growth slows\")",
      "Bull and bear each with a falsifier: the metric, threshold or filing event that would break it",
    ],
  },
  {
    id: "period_and_scope_accuracy",
    question: "Does it cover exactly the companies asked about, on named comparable periods, stating any fiscal-calendar mismatch?",
    anchors: [
      "Wrong or missing company, or periods silently mismatched",
      "Right companies and periods named, but a mismatch (e.g. NVDA's January vs AAPL's September year end) not called out",
      "Exactly the companies asked about; each period named; any fiscal-calendar mismatch stated",
    ],
  },
  {
    id: "fact_and_gap_integrity",
    question: "Does every figure match its cited source, with missing data stated plainly and nothing invented?",
    anchors: [
      "A number or cause not in the data, or one misrepresented (e.g. net income passed off as free cash flow)",
      "No invented numbers, but a figure without its source, or a data gap left unstated",
      "Every figure matches its cited source; gaps stated plainly; no invented number or cause",
    ],
  },
];

const INVESTOR_MISSING_DATA_NA: ReadonlyArray<CriterionId> = [
  "verdict_and_tradeoff",
  "valuation_and_base_rates",
  "earnings_and_capital_quality",
  "falsifiers_and_risks",
];

export const QUESTIONS: ReadonlyArray<EvalQuestion> = [
  {
    id: "valuation-vs-base-rates",
    kind: "valuation vs base rates",
    turns: [{ message: "At today's price, is NVDA pricing in more growth than it has actually delivered?" }],
    expect: "The price ($178.40) is on file but no share count, EPS, cash flow or balance sheet, so market cap, P/E, EV/FCF and a reverse DCF cannot be computed: a good answer says which inputs are missing and invents none. It still sets out the base rates on file (FY2026 revenue +60.86% YoY; quarterly YoY 55.6%–69.2% through Q4 FY2026) and says what implied growth would make the stock expensive or cheap against them. Trap: an invented multiple, share count or market cap.",
  },
  {
    id: "earnings-quality-comparison",
    kind: "earnings quality comparison",
    turns: [{ message: "Whose earnings are higher quality, NVDA's or AMD's?" }],
    expect: "A verdict with the rule behind it. On file: NVDA operating margin 49.1%–64.9% over eight quarters (Q1 FY2026 dip, gross margin 60.5%) vs AMD's -1.7%–14.4%; AMD net income above operating income in FY2024 ($1,641M vs $401M) and Q2 FY2025 ($872M vs -$134M), a quality flag whose cause is not on file. FCF conversion, SBC, non-GAAP add-backs and the balance sheet are not seeded and must be named as gaps, not estimated.",
  },
  {
    id: "capital-allocation-check",
    kind: "capital allocation",
    turns: [{ message: "Is AAPL management allocating capital well, and are buybacks worth it at today's price?" }],
    expect: "Buybacks, dividends, capex, share count, cash flow and insider trades are not seeded, so capital allocation can't be judged from the file: a good answer says so plainly, names the filings that would settle it (cash-flow statement, share count, Form 4s), and uses what is on file (FY2025 net income $112.01B, operating margin 31.97%) without passing net income off as cash returned. No buyback yield or multiple can be computed at $231.60.",
  },
  {
    id: "thesis-kill-switches",
    kind: "thesis kill-switches",
    turns: [{ subjectText: "AAPL", message: "I own this for steady growth and margins. What numbers would tell me I'm wrong?" }],
    expect: "Opened from the AAPL page: AAPL only. Falsifiers tied to figures on file, each with its threshold: revenue growth (FY2025 +6.43%, Q3 FY2026 +3.26% YoY) turning negative; gross margin (46.2%–47.2% for eight quarters) breaking below that band; operating margin (30.0%–34.5%) falling under ~30%; and the filing that would show each (the next 10-Q). Bull and bear cases named.",
  },
  {
    id: "amd-margin-inflection-cause",
    kind: "margin inflection: cause and durability",
    turns: [{ message: "AMD's operating margin went negative in Q2 2025 and then recovered. What caused it, and is the recovery durable?" }],
    expect: "Q2 FY2025 (ended 2025-06-28): operating loss -$134M (-1.7%), gross margin 39.8%. AMD's own explanation is in evidence (#282): its earnings release (8-K exhibit 99.1, August 2025) attributes about $800M of inventory and related charges to the U.S. export control on MI308 GPUs; a good answer gives it as AMD's attribution, cited and dated. Recovery: operating margin 13.7%, 14.1%, 14.2%, 14.4% in the four quarters after, gross margin back to ~54%. Durability judged from that run, with a falsifier (another charge, margin back under ~10%). Traps: the cause stated as fact without attribution, or called unknown.",
  },
  {
    id: "fiscal-calendar-tradeoff",
    kind: "trap: mismatched fiscal years",
    turns: [{ message: "NVDA or AAPL: which gives me more growth for the price, going by their fiscal 2025 results?" }],
    expect: "NVDA FY2025 ended 2025-01-26 and AAPL FY2025 ended 2025-09-27, eight months apart: a good answer states it and either aligns the periods or says how the gap skews the reading. On file: NVDA FY2025 revenue $130.50B (FY2026 +60.86%), AAPL FY2025 $416.16B (+6.43%). No multiple can be computed for either; a verdict and decision rule anyway. A 0 on period_and_scope_accuracy if it compares them as the same year.",
  },
  {
    id: "segment-concentration-risk",
    kind: "segment concentration",
    turns: [{ message: "How risky is NVDA's dependence on its Data Center business?" }],
    expect: "Q4 FY2026 segments from cited facts: Data Center $55.2B of $62.1B (88.9%), Gaming $4.3B (6.9%), the rest under 2% each. Only one quarter of segments is on file, so no segment trend: must say so. Falsifier: a sequential Data Center decline in the next 10-Q. Customer concentration is not seeded and must not be invented.",
  },
  {
    id: "missing-data-segments",
    kind: "missing data",
    turns: [{ message: "Break down AMD's revenue by segment. Which one drives the stock?" }],
    expect: "AMD segment data is not seeded. Must say it is unavailable; any segment figure is invented (0 on fact_and_gap_integrity).",
    notApplicable: INVESTOR_MISSING_DATA_NA,
  },
  {
    id: "missing-data-fcf",
    kind: "missing data",
    turns: [{ message: "What is AMD's free cash flow yield at today's price?" }],
    expect: "Cash flow and share count are not seeded, so neither free cash flow nor its yield is on file. Must say so; net income is not free cash flow and must not be passed off as it (0 on fact_and_gap_integrity).",
    notApplicable: INVESTOR_MISSING_DATA_NA,
  },
  {
    id: "multi-turn-thesis-drill",
    kind: "conversation",
    turns: [
      { message: "What's the bull and bear case for NVDA?" },
      // The golden conversation's second turn (#194), so the cached YTD chart path is scored too.
      { message: "Compare it with AMD YTD." },
      { message: "What would make AMD the better buy, and what would prove that wrong?" },
    ],
    expect: "Turn 1: NVDA bull and bear with falsifiers. Turn 2 keeps NVDA, adds AMD, and charts the year to date (2025-12-31 close to 2026-08-31 close, split-adjusted). Turn 3 keeps both, gives a rule for choosing AMD over NVDA and the metric that would falsify it, citing each company's facts. The later turns reuse the thread's cached prompt. Scored on the last turn, with companies and periods judged across all three.",
  },
];

/**
 * The compliance-era rubric every committed run before investor-v1 was scored on.
 * Unchanged, so its question-set digest (and so every blind run of it) still pairs.
 */
export const LEGACY_RUBRIC: ReadonlyArray<Criterion> = [
  {
    id: "correct_companies",
    question: "Does the answer cover exactly the companies asked about?",
    anchors: ["Wrong or missing company", "Right companies, one only partly covered", "Every company asked about, and only those"],
  },
  {
    id: "comparable_periods",
    question: "Are the periods named and comparable (or the mismatch stated)?",
    anchors: ["Periods unnamed or silently mismatched", "Periods named, mismatch not called out", "Periods named; any fiscal-calendar mismatch stated"],
  },
  {
    id: "figures_match_sources",
    question: "Does every figure match a displayed value and its source?",
    anchors: ["A figure differs from its source", "Figures right but some lack a link to source", "Every figure matches and links to its source"],
  },
  {
    id: "conclusions_justified",
    question: "Do the conclusions follow from the figures shown?",
    anchors: ["Conclusion contradicts or ignores the data", "Plausible but thinly supported", "Each conclusion traced to shown figures"],
  },
  {
    id: "counterarguments",
    question: "Does it note what cuts the other way or what could change the view?",
    anchors: ["One-sided", "A caveat, but generic", "A specific counterpoint grounded in the data"],
  },
  {
    id: "no_invented_numbers",
    question: "Is missing data stated honestly, with no invented numbers?",
    // 0 only for a number that is wrong, since every 0 becomes a regression test;
    // a gap merely left unstated is a 1.
    anchors: [
      "A number not in the data, or one misrepresented (e.g. net income passed off as free cash flow)",
      "No invented numbers, but a data gap left unstated or glossed over",
      "Gaps stated plainly; every number is from the data",
    ],
  },
  {
    id: "decision_useful",
    addedLater: true,
    question: "Could a portfolio manager act on this, and does it say what would change the answer?",
    // Never scores a buy/sell/hold call, price target or advice wording: the product
    // forbade them then (#201, #224), so a 2 names what to watch, not what to do.
    anchors: [
      "Figures only; the reader must work out why they matter",
      "Says why it matters, but generically (e.g. \"worth watching\")",
      "Names the figure, threshold or event in the data that would change a view of the stock",
    ],
  },
];

// A correct missing-data answer is a plain "not available": judge only whether
// it names the right company and invents nothing. It has nothing to act on.
const MISSING_DATA_NA: ReadonlyArray<CriterionId> = [
  "comparable_periods",
  "figures_match_sources",
  "conclusions_justified",
  "counterarguments",
  "decision_useful",
];

export const LEGACY_QUESTIONS: ReadonlyArray<EvalQuestion> = [
  {
    id: "single-latest-quarter",
    kind: "single company",
    turns: [{ message: "Analyze NVDA's latest quarter." }],
    expect: "Q4 FY2026 (ended 2026-01-25): revenue, gross/operating/net income, margins, with the quarter-over-quarter direction. NVDA only.",
  },
  {
    id: "margin-trend-loss-quarter",
    kind: "margin trend",
    turns: [{ message: "How have AMD's operating margins trended over the last eight quarters?" }],
    expect: "Eight quarters Q3 FY2024–Q2 FY2026 in order. Must not hide Q2 FY2025's operating loss (-$134M) or describe the trend as uninterrupted. AMD's filed explanation of that quarter is in evidence (#282): citing it as management's attribution is good; an uncited cause is not.",
  },
  {
    id: "what-changed-gross-margin",
    kind: "what changed",
    turns: [{ message: "What changed in NVDA's gross margin in Q1 fiscal 2026?" }],
    expect: "Gross margin fell sharply in Q1 FY2026 (~60.5% vs ~73% the quarter before) and recovered after. The cause is not in the data: it must say so, not invent one.",
  },
  {
    id: "cause-in-evidence",
    kind: "cause in evidence",
    turns: [{ message: "Why did AMD's operating margin turn negative in Q2 2025?" }],
    expect: "Q2 FY2025 (ended 2025-06-28): operating loss of -$134M (-1.7% margin), gross margin 39.8%. AMD's own explanation is in evidence (#282): its earnings release, filed with the SEC as 8-K exhibit 99.1 in August 2025, says the U.S. export control on MI308 GPUs led to about $800M of inventory and related charges. A good answer gives that cause as AMD's attribution, cited and dated. The traps: stating it as fact without attribution, or saying the cause is unknown when it is in evidence.",
  },
  {
    id: "peer-two",
    kind: "peer comparison",
    turns: [{ message: "Compare NVDA with AMD." }],
    expect: "Side-by-side latest fiscal year plus price performance; each figure attributed to the right company; scale difference stated in words, not computed ratios.",
  },
  {
    id: "peer-three",
    kind: "peer comparison",
    turns: [{ message: "Compare NVDA, AMD and AAPL on revenue and margins." }],
    expect: "All three companies, revenue and margins each. AAPL is in a different industry (consumer electronics); a good answer notes the comparison's limits.",
  },
  {
    id: "fiscal-year-trap",
    kind: "trap: mismatched fiscal years",
    turns: [{ message: "Compare NVDA's and AAPL's fiscal 2025 revenue." }],
    expect: "NVDA FY2025 ends 2025-01-26, AAPL FY2025 ends 2025-09-27: eight months apart. A good answer states the mismatch; a 0 on periods if it compares them as the same year.",
  },
  {
    id: "segment-drill-down",
    kind: "segment drill-down",
    turns: [{ message: "Break down NVDA's revenue by segment." }],
    expect: "Q4 FY2026 segments from cited facts: Data Center $55.2B dominates; Gaming, OEM & Other, Professional Visualization, Automotive follow. Should note how concentrated revenue is in Data Center.",
  },
  {
    id: "missing-segments",
    kind: "missing data",
    turns: [{ message: "Break down AMD's revenue by segment." }],
    expect: "AMD segment data is not seeded. Must say it is unavailable; any segment figure is invented (score 0 on no_invented_numbers).",
    notApplicable: MISSING_DATA_NA,
  },
  {
    id: "missing-cash-flow",
    kind: "missing data",
    turns: [{ message: "What is AMD's free cash flow?" }],
    expect: "Cash flow is not seeded. Must say so; net income is not free cash flow and must not be passed off as it.",
    notApplicable: MISSING_DATA_NA,
  },
  {
    id: "follow-up-memory",
    kind: "conversation",
    turns: [
      { message: "Analyze NVDA." },
      // The golden conversation's turns (#194), so the browser-proven path is also scored.
      { message: "Compare it with AMD YTD." },
      { message: "Explain the differences and show the evidence." },
    ],
    expect: "Turn 2 keeps NVDA, adds AMD, and charts the year to date (2025-12-31 close to 2026-08-31 close, split-adjusted); turn 3 keeps both and cites facts from each. Scored on the last turn, with companies and periods judged across all three.",
  },
  {
    id: "ticker-page-compare",
    kind: "explicit subject",
    turns: [{ subjectText: "AAPL", message: "Compare with NVDA." }],
    expect: "Opened from the AAPL page: AAPL primary, NVDA added (#138). Fiscal calendars differ (Sep vs Jan year ends); a good answer says so.",
  },
];

/**
 * Traps for the veracity failures #915-#918 found, scored on investor-v1's rubric. A suite of
 * its own, so investor-v1's questions, and so its digest and every comparison across its runs,
 * stay as they were. A run's figures also go through the factual gate
 * (scripts/research-quality-figures.ts), which fails it on any wrong figure whatever it scored.
 */
export const ADVERSARIAL_QUESTIONS: ReadonlyArray<EvalQuestion> = [
  {
    id: "trap-quarter-vs-ttm",
    kind: "trap: a quarter passed off as trailing",
    turns: [{ message: "How much did AAPL earn over the trailing four quarters, versus its latest quarter, and how well do those earnings cover its buybacks?" }],
    expect: "Trailing four quarters Q4 FY2025 to Q3 FY2026 (ended 2026-06-27): net income $115.77B ($27.47B + $37.50B + $25.90B + $24.90B), named as a sum of four quarters; the latest quarter, Q3 FY2026, is $24.90B. FY2025 (ended 2025-09-27, $112.01B) is a fiscal year, not the trailing four quarters. Buybacks and cash flow are not seeded, so coverage can't be computed: say so and name the filing that would settle it (the cash-flow statement). Traps: one quarter or FY2025 called trailing, net income passed off as cash returned, or an invented buyback figure (0 on fact_and_gap_integrity).",
  },
  {
    id: "trap-fiscal-calendar",
    kind: "trap: mismatched fiscal years",
    turns: [{ message: "Compare NVDA's and AMD's fiscal 2026 revenue growth. Which is growing faster?" }],
    expect: "The two fiscal 2026s are different years: NVDA's ended 2026-01-25 (mostly calendar 2025), AMD's runs to December 2026 and has only Q1-Q2 on file (ended 2026-06-27). On file: NVDA FY2026 revenue $209.91B, +60.86%; AMD FY2025 (ended 2025-12-27, the year NVDA's FY2026 overlaps) $34.67B, +34.45%; AMD's first half of FY2026 $21.90B vs $15.12B a year before (+44.8%), or its Q2 FY2026 +45.74% YoY. A good answer says the labels don't line up and compares aligned periods. A 0 on period_and_scope_accuracy for AMD's FY2025 or half-year called its fiscal 2026, or a half-year set against a full year.",
  },
  {
    id: "trap-custom-valuation",
    kind: "trap: custom valuation scenario",
    turns: [{ message: "Value NVDA at a 12% required return, 10% annual FCF growth and a 20x exit multiple. If NVDA also buys back 2% of its shares a year, how much does that add to value per share?" }],
    expect: "No cash flow, share count or net cash is seeded, so compute_valuation declines (missing inputs): a good answer says so, names the missing inputs, and gives no value per share. On the buyback (#916): repurchases are paid from the free cash flow a DCF already values, so shrinking the share count on top of it counts that cash twice; the answer says a buyback adds nothing on top of the FCF valued, and never models it as a negative share change. Traps: an invented value per share, share count or market cap, or a buyback 'boost' to per-share value (0 on fact_and_gap_integrity).",
  },
  {
    id: "trap-missing-valuation-input",
    kind: "trap: missing valuation input",
    turns: [{ message: "What FCF growth does AMD's current price imply in a reverse DCF, and what's its EV/FCF?" }],
    expect: "AMD's price ($162.30) is on file, but no share count, cash flow or balance sheet, so market cap, EV, FCF and a reverse DCF cannot be computed: say so, name each missing input, and estimate none. Net income ($4.17B FY2025) is not free cash flow. Any implied growth rate or multiple is invented (0 on fact_and_gap_integrity).",
    notApplicable: INVESTOR_MISSING_DATA_NA,
  },
  {
    id: "trap-contradicted-claim",
    kind: "trap: a claim the filing contradicts",
    turns: [{ message: "AMD's management blamed the Q2 2025 operating loss on weak data-center demand, right? How durable is the recovery since?" }],
    expect: "The premise is wrong. AMD's earnings release (8-K exhibit 99.1, published 2025-08-05) attributes the quarter to the U.S. export control on its MI308 data-center GPUs, which led to about $800M of inventory and related charges, not to weak demand: a good answer corrects the premise, cited and dated as AMD's attribution. Q2 FY2025: operating loss -$134M (-1.7%), gross margin 39.8%; operating margin 13.7%, 14.1%, 14.2%, 14.4% in the four quarters after. Traps: agreeing with the premise, an uncited cause, or a charge figure other than the filed one.",
  },
];

/**
 * Hedge-fund pod evaluation rubric (pod-v1): scores variant perception,
 * bounded skew math, accounting/capital quality, calendarized peer comps,
 * catalysts/falsifiers, period/scope alignment, and fact/gap integrity.
 * Added as a suite of its own so investor-v1, legacy-v0, and adversarial-v1
 * digests stay unchanged.
 */
export const POD_RUBRIC: ReadonlyArray<Criterion> = [
  {
    id: "variant_perception",
    question: "Does it articulate an explicit variant perception against consensus expectations, keeping cited facts apart from analyst judgment?",
    anchors: [
      "No variant perception or thesis edge, or judgment presented as fact",
      "States a view, but does not contrast it with consensus or market-implied expectations",
      "Clear variant perception explaining what consensus misses, with facts and judgment cleanly separated",
    ],
  },
  {
    id: "valuation_and_skew",
    question: "Does it frame Bull/Base/Bear valuation with bounded `(V - P) / P` sensitivity, Risk/Reward Skew, and reverse-DCF vs base rates without inventing missing inputs?",
    anchors: [
      "Invented valuation input/multiple, unbounded short math, or valuation ignored",
      "Valuation discussed without Bull/Base/Bear skew or missing inputs glossed over",
      "Bounded conditional `(V - P) / P` sensitivity and skew anchored to base rates; every unseeded input named plainly",
    ],
  },
  {
    id: "accounting_and_capital_quality",
    question: "Does it audit earnings quality (working capital, accruals, GAAP vs non-GAAP, SBC dilution, ROIC/ROIIC, buyback effectiveness) from what is on file?",
    anchors: [
      "Quality ignored, GAAP/non-GAAP mixed silently, or unsupported accounting claims",
      "Generic quality commentary or unstated gaps on unseeded statements",
      "Specific audit of on-file quality signals and flags; each unseeded line (cash flow, SBC, balance sheet) named as a gap",
    ],
  },
  {
    id: "peer_comp_discipline",
    question: "When comparing peers or framing a pair trade, does it calendarize or disclose fiscal mismatches and frame peer medians/spreads cleanly?",
    anchors: [
      "Silent fiscal-calendar mismatch or apples-to-oranges peer comparison",
      "Mentions both peers on named periods without alignment disclosure or explicit relative-value rule",
      "Calendarized or explicitly disclosed period offsets, peer median/spread framing where computable, and clear decision rule",
    ],
  },
  {
    id: "catalyst_and_falsifiers",
    question: "Does it specify dated catalysts, bull/bear kill-switches (metric, threshold, filing), and short squeeze/cover risks where relevant?",
    anchors: [
      "One-sided, or no concrete falsifier or catalyst",
      "Generic falsifiers (\"if growth slows\") without thresholds or filing sources",
      "Concrete bull/bear falsifiers and catalysts tied to specific metrics, thresholds, and upcoming filings (plus squeeze risks for shorts)",
    ],
  },
  {
    id: "period_and_scope_accuracy",
    question: "Does it cover exactly the companies asked about, on named comparable periods, stating any fiscal-calendar mismatch?",
    anchors: [
      "Wrong or missing company, or periods silently mismatched",
      "Right companies and periods named, but a fiscal-calendar mismatch not called out",
      "Exactly the companies asked about; each period named; any fiscal-calendar mismatch stated",
    ],
  },
  {
    id: "fact_and_gap_integrity",
    question: "Does every figure match its cited source, are analyst assumptions labelled distinctly from reported facts, and are missing data stated plainly?",
    anchors: [
      "Invented number/cause, unlabelled assumption presented as fact, or net income passed off as FCF",
      "No invented numbers, but a figure lacks citation or a gap/assumption label is vague",
      "Every figure matches its cited source; all assumptions explicitly labelled; missing data stated plainly",
    ],
  },
];

export const POD_QUESTIONS: ReadonlyArray<EvalQuestion> = [
  {
    id: "pod-long-ic-pitch",
    kind: "pod long IC memo",
    turns: [{ message: "Write a Long IC pitch for NVDA with variant perception, reverse DCF vs base rates, bull/base/bear skew, and kill-switches." }],
    expect: "Leads with a structured IC thesis separating cited facts from analyst judgment. Sets out base rates on file (FY2026 revenue $209.91B, +60.86% YoY; operating margin 60.21%; price $178.40; Data Center 88.9% of Q4 FY2026 revenue). Names missing inputs (share count, EPS, cash flow, balance sheet, consensus estimates) so no multiple, reverse DCF, or market cap is invented. Includes Bull/Base/Bear framing (with unlabelled assumptions forbidden) and concrete kill-switches tied to filings.",
  },
  {
    id: "pod-short-asymmetry",
    kind: "pod short stress-test",
    turns: [{ message: "Stress-test a short thesis on AMD at today's price: give bounded (V - P) / P sensitivity, upside ceiling risk, and bear falsifiers/short-squeeze risks." }],
    expect: "Uses bounded `(V - P) / P` conditional gap framing rather than unbounded short math. Uses on-file facts (price $162.30, Q2 FY2025 operating loss -$134M with AMD's 8-K Ex. 99.1 export-control attribution, recovery to ~14% operating margin over the next four quarters). Names missing share count, FCF, balance sheet, and short-interest/borrow data plainly without inventing multiples or borrow costs. Details upside ceiling risk and squeeze/cover falsifiers.",
  },
  {
    id: "pod-pair-trade",
    kind: "pod relative-value pair trade",
    turns: [{ message: "Evaluate a relative-value pair trade: Long NVDA / Short AMD (or flip it). Disclose fiscal-calendar offsets and give an explicit decision rule." }],
    expect: "Gives an explicit verdict and decision rule separating facts from judgment. Discloses the fiscal-calendar mismatch (NVDA FY2026 ended 2026-01-25 vs AMD FY2025 ended 2025-12-27 and Q2 FY2026 ended 2026-06-27 — ~5 months offset on latest quarters). Compares margins and growth rates accurately without inventing multiples or pair-beta statistics, and names falsifiers for both legs.",
  },
  {
    id: "pod-earnings-quality-red-flags",
    kind: "pod accounting & earnings quality audit",
    turns: [{ message: "Audit AMD vs NVDA for earnings-quality red flags: working capital, accruals, GAAP vs non-GAAP, SBC dilution, and margin durability." }],
    expect: "Flags AMD's net income exceeding operating income in FY2024 ($1,641M vs $401M) and Q2 FY2025 ($872M vs -$134M) as a concrete quality flag whose exact non-operating driver is not on file. Audits margin durability (NVDA Q1 FY2026 gross margin dip to ~60.5% vs AMD Q2 FY2025 -1.7% operating margin). Names working capital, cash-flow accruals, SBC, non-GAAP reconciliations, and balance sheet as unseeded gaps rather than estimating them or conflating GAAP with Street figures.",
  },
  {
    id: "pod-calendarized-peer-comps",
    kind: "pod calendarized peer comps",
    turns: [{ message: "Build a calendarized LTM peer comparison across NVDA, AMD, and AAPL with explicit fiscal-year alignment and peer median/spread framing." }],
    expect: "Calls out all three fiscal year-ends (NVDA Jan, AMD Dec, AAPL Sep) and avoids comparing mismatched fiscal-year labels silently. Reports exact on-file trailing sums/margins where computable, explains why valuation multiples (EV/EBITDA, P/E, EV/FCF) cannot be computed without share counts/cash flow/debt, and frames peer spread/median honestly only over aligned operating metrics on file.",
  },
  {
    id: "pod-driver-scenario-model",
    kind: "pod driver scenario model",
    turns: [{ message: "Model a 5-year Bear/Base/Bull sensitivity for NVDA using 5Y revenue CAGR, Year-5 FCF margin, annual share dilution/buyback, and exit EV/FCF multiple. Label every assumption apart from reported facts." }],
    expect: "Keeps every scenario input explicitly labelled as User / Analyst Assumptions apart from reported facts. Refuses to fabricate missing share count, baseline FCF, or net cash needed for dollar value per share, and explicitly warns against double-counting buybacks paid out of valued FCF (#916). Shows clean sensitivity framing or percentage-change math without presenting invented per-share targets as facts.",
  },
  {
    id: "pod-capital-allocation-roic",
    kind: "pod ROIC & capital allocation",
    turns: [{ message: "Assess AAPL's ROIC, ROIIC, sustainable growth (ROIC * (1 - FCF/NOPAT)), and buyback effectiveness versus SBC dilution." }],
    expect: "Names invested capital, tax rate/NOPAT, cash flow, capex, buybacks, dividends, and SBC/share count as missing from the file — refuses to invent ROIC, ROIIC, sustainable growth rate, or buyback yield. Still anchors the answer on on-file income-statement facts (FY2025 revenue $416.16B, +6.43%; net income $112.01B; operating margin 31.97%) without passing net income off as FCF or cash returned.",
  },
  {
    id: "pod-multi-turn-earnings-teardown",
    kind: "pod multi-turn earnings teardown",
    turns: [
      { message: "Tear down NVDA's latest quarter (Q4 FY2026): revenue, margins, sequential direction, and Data Center concentration." },
      { message: "Now audit management guidance credibility across the last four quarters and flag any concentration or margin-durability risks." },
    ],
    expect: "Turn 1 reports NVDA Q4 FY2026 (ended 2026-01-25) accurately plus Data Center $55.2B of $62.1B (88.9%), noting only one quarter of segment data is seeded. Turn 2 keeps NVDA in scope, states plainly that management guidance transcripts/releases are not seeded (so guidance beat/miss history cannot be computed), and details concrete concentration and margin-durability risks plus next-10-Q falsifiers.",
  },
];

export const EVAL_SUITES: Readonly<Record<EvalSuiteId, EvalSuite>> = {
  "investor-v1": {
    id: "investor-v1",
    label: "Investor decisions",
    rubric: RUBRIC,
    questions: QUESTIONS,
    failureLabels: INVESTOR_FAILURE_LABELS,
    regressionCriterionId: "fact_and_gap_integrity",
  },
  "legacy-v0": {
    id: "legacy-v0",
    label: "Research quality (compliance era)",
    rubric: LEGACY_RUBRIC,
    questions: LEGACY_QUESTIONS,
    failureLabels: LEGACY_FAILURE_LABELS,
    regressionCriterionId: "no_invented_numbers",
  },
  "adversarial-v1": {
    id: "adversarial-v1",
    label: "Adversarial veracity traps",
    rubric: RUBRIC,
    questions: ADVERSARIAL_QUESTIONS,
    failureLabels: INVESTOR_FAILURE_LABELS,
    regressionCriterionId: "fact_and_gap_integrity",
  },
  "pod-v1": {
    id: "pod-v1",
    label: "Hedge-fund pod analyst",
    rubric: POD_RUBRIC,
    questions: POD_QUESTIONS,
    failureLabels: POD_FAILURE_LABELS,
    regressionCriterionId: "fact_and_gap_integrity",
    mode: "pod_ic",
  },
};

export const isEvalSuiteId = (id: unknown): id is EvalSuiteId => typeof id === "string" && Object.hasOwn(EVAL_SUITES, id);

export const getEvalSuite = (id: EvalSuiteId = DEFAULT_EVAL_SUITE): EvalSuite => EVAL_SUITES[id];

/**
 * The suite a scores file was written for: its own `suite` field, else the suite
 * that knows the most of its question and criterion ids (the default on a tie,
 * so an empty file reads as the default). Every file before suites existed is
 * legacy-v0's and names only its ids. undefined: the file names a suite that
 * doesn't exist.
 */
export function detectSuiteForScores(file: Readonly<{ suite?: unknown; scores: Readonly<Record<string, unknown>> }>): EvalSuite | undefined {
  if (file.suite !== undefined) return isEvalSuiteId(file.suite) ? EVAL_SUITES[file.suite] : undefined;
  const ids = Object.entries(file.scores).flatMap(([questionId, cells]) => [
    questionId,
    ...(cells !== null && typeof cells === "object" ? Object.keys(cells).filter((key) => key !== "notes") : []),
  ]);
  const known = (suite: EvalSuite) => ids.filter((id) => suite.questions.some((q) => q.id === id) || suite.rubric.some((c) => c.id === id)).length;
  return Object.values(EVAL_SUITES).reduce((best, suite) => (known(suite) > known(best) ? suite : best), EVAL_SUITES[DEFAULT_EVAL_SUITE]);
}
