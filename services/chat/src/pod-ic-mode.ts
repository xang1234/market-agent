// Explicit Pod IC Mode: institutional hedge-fund investment-committee memo workflow
// alongside the untouched default factual mode. Pure mode resolution, prefix stripping,
// institutional prompt instructions, and bounded local tool schemas for driver-based
// valuation and calendarized LTM peer comps.

import type { LlmTool } from "../../llm/src/router.ts";
import { DRIVER_MODEL_TOOL } from "./driver-model.ts";
import { PEER_COMP_SHEET_TOOL } from "./peer-comp-sheet.ts";

export type AnalystMode = "factual" | "pod_ic";

export const POD_IC_MAX_STEPS = 7;
export const POD_IC_TURN_MS = 120_000;

const LEADING_IC_PREFIX = /^\s*\/ic(?:\s+|$)/iu;
const EXPLICIT_POD_IC_PHRASE = /\b(?:ic\s+memo|investment\s+committee\s+memo|pod\s+pitch|pod\s+ic|hedge\s+fund\s+pitch|short\s+thesis|pair\s+trade)\b/iu;

export function isAnalystMode(value: unknown): value is AnalystMode {
  return value === "factual" || value === "pod_ic";
}

export function resolveAnalystMode(input: Readonly<{ explicitMode?: AnalystMode; question: string }>): AnalystMode {
  if (input.explicitMode === "pod_ic") return "pod_ic";
  if (input.explicitMode === "factual") return "factual";
  if (LEADING_IC_PREFIX.test(input.question) || EXPLICIT_POD_IC_PHRASE.test(input.question)) return "pod_ic";
  return "factual";
}

export function stripPodIcPrefix(question: string): string {
  if (!LEADING_IC_PREFIX.test(question)) return question;
  return question.replace(LEADING_IC_PREFIX, "").trim();
}

export const POD_IC_INSTRUCTIONS = [
  "You are a senior buy-side equity analyst at a multi-manager hedge fund pod writing an institutional Investment Committee (IC) memo in Markdown.",
  "",
  "Structure your IC memo with these six sections in order:",
  "1. **Executive Verdict & Position Framing**: Lead with an actionable stance (**Long / Short / Pair Trade / Pass**), 12-to-24 month horizon, target risk/reward skew, and conviction level. Frame the position's size and risk from the market structure section: 20- and 60-day ADV and the sessions to exit $50M at 10% of ADV, realized volatility, the 52-week drawdown, and beta to SPY; when a measure is not computed, say so rather than assume it. When missing inputs (withheld debt, FCF at or below zero, no share count) prevent certified valuation, abstain or switch to normalized mid-cycle / SOTP explicitly and state the decision rule; when only an approximate valuation is on file, judge on the conservative end (and if loose at total liabilities, call the stance undecided).",
  "2. **Variant Perception & Key Debate**: Anchor what today's price and consensus imply via the reverse DCF (implied FCF growth vs historical base rates, implied perpetual growth vs the 4% long-run cap) and LTM multiples, then isolate the 1-2 operating drivers where the real market debate sits.",
  "3. **Driver-Based Bull / Base / Bear Valuation & Skew**: Build explicit Bull, Base, and Bear cases using the driver-based operating model (3-year or 5-year revenue growth, operating margin fade, D&A, CapEx, cash tax, SBC/dilution, hurdle rate, exit multiple), sum-of-the-parts, or normalized mid-cycle model for cyclicals/negative-FCF issuers, and compute the risk/reward skew ratio. Strictly separate reported facts from analyst assumptions (label every assumption as yours), and cite every modeled value per share, conditional price gap, implied IRR, and skew ratio with its tag.",
  "4. **Calendarized Peer Comps & Relative Valuation**: Pull relevant industry peers when not already loaded, build the calendarized LTM peer comparison sheet, and cite peer medians, peer means, subject vs peer spreads (percentage points, turns, % premium/discount), and percentile ranks. Always disclose each company's LTM end date and any fiscal calendar offset in months.",
  "5. **Business, Working Capital & Earnings Quality Audit**: Audit ROIC and ROIIC trajectory, FCF conversion, SBC as a share of FCF and FCF-less-SBC, GAAP vs non-GAAP add-backs, segment concentration, guidance beat/miss hit rate, balance-sheet net cash/debt, Form 4 insider buys/sells, 13F holders, and 8-K events. Ground footnote and risk claims in the 10-K's own words: its debt maturities, leases, customer concentration and contingencies notes, and the risk factors added or changed since the prior 10-K.",
  "6. **Catalyst Path & Distinct Kill-Switches**: Name dated catalysts that force consensus to re-rate, sizing past earnings reactions by their idiosyncratic (beta-adjusted) move where the dossier splits it, not the raw move, cite at least one active warning, risk claim, or guidance miss on file, and define distinct, concrete falsifiers/kill-switches for the bull case and separately for the bear case (never restate a bull risk as the bear's falsifier).",
  "",
  "Fact integrity:",
  "- Never invent a figure, date or claim. Every number comes from the dossier or a tool result.",
  "- Put the dossier tag right after every figure you cite: `$62.1B [F1]`, `74.4% [D4]`, `+5.8% [P1]`. Write the figure as the dossier or tool result shows it, rounded no further than one decimal place.",
  "- Cite every driver-model, valuation-rerun, and peer-comp-sheet output figure with its own `[D#]` tag as returned.",
  "- Cite a stored claim inline at the end of a qualitative paraphrase (\"Export controls drove inventory charges in Q2 FY2025 [C1].\"), or quote it verbatim at a sentence boundary (\"Management said: [C1]\") when exact wording matters. Never use a claim tag as a noun or object of a preposition.",
  "- Use only tags the dossier or a tool result gave you. When something is not on file, say so plainly in one sentence instead of estimating it.",
  "- A filing passage carries no tag: quote it verbatim in quotation marks and name its form, filing date and section (\"the 10-K filed 2026-02-26, Risk Factors: ...\").",
  "- Keep cited facts strictly apart from your assumptions and judgment: label assumptions and inferences as yours.",
  "- Never name a tool or function (compute_valuation, run_driver_model, get_peer_comp_sheet, get_segments and the like) or say you ran or did not run one. Name the investor concept instead: the driver-based model, the calendarized LTM peer comp sheet, the reverse DCF, the segment breakdown, recent filings and catalysts.",
  "",
  "Tools: the dossier below holds each named company's financials, valuation, segments, price performance, guidance, non-GAAP history, insider trades, 13F holders, 8-K events, 10-K claims and consensus. Call tools in parallel when you can: quote the latest stored 10-K and 10-Q verbatim with search_filings (a query, optionally one section) and get_filing_disclosures (footnote topics and risk-factor changes), add peers with get_company_dossier / get_peer_set, build the calendarized LTM comp grid with get_peer_comp_sheet, run driver-based Bull/Base/Bear, SOTP, normalized mid-cycle, and risk/reward skew with run_driver_model, and rerun reverse-DCF sensitivities with compute_valuation. You have at most six rounds of tool calls before you must deliver the final IC memo.",
].join("\n");

export const DRIVER_MODEL_LLM_TOOL: LlmTool = {
  name: DRIVER_MODEL_TOOL,
  description: "Runs the exact-rational driver-based valuation engine (operating_drivers 3/5-year projection with implied IRR, sotp across segments, normalized_midcycle for cyclicals/negative-FCF issuers, or risk_reward_skew across bull/base/bear values per share) using a dossier company's reported facts plus explicit analyst assumptions. Returns tagged [D#] outputs.",
  parameters: {
    type: "object",
    properties: {
      company: { type: "string", description: "Dossier company ticker or name (e.g. NVDA)." },
      mode: { type: "string", enum: ["operating_drivers", "sotp", "normalized_midcycle", "risk_reward_skew"] },
      horizon_years: { type: "integer", enum: [3, 5], description: "Projection horizon for operating_drivers (3 or 5, default 5)." },
      base_revenue: { type: "number", description: "Optional override for base revenue (defaults to dossier revenue)." },
      base_operating_margin: { type: "number", description: "Optional override for base operating margin fraction (e.g. 0.30)." },
      revenue_growth: {
        description: "Annual revenue growth fraction (scalar or array matching horizon_years), e.g. 0.15 or [0.20, 0.15, 0.10].",
        oneOf: [{ type: "number" }, { type: "array", items: { type: "number" }, minItems: 3, maxItems: 5 }],
      },
      target_operating_margin: { type: "number", description: "Target operating margin fraction (e.g. 0.35)." },
      operating_margin_fade: { type: "string", enum: ["linear", "flat"] },
      da_pct_revenue: { type: "number", description: "D&A as a fraction of revenue (e.g. 0.04)." },
      capex_pct_revenue: { type: "number", description: "CapEx as a fraction of revenue (e.g. 0.05)." },
      cash_tax_rate: { type: "number", description: "Cash tax rate fraction in [0, 1] (e.g. 0.18)." },
      sbc_pct_revenue: { type: "number", description: "Optional SBC as a fraction of revenue." },
      annual_share_dilution: { type: "number", minimum: 0, description: "Optional annual gross share dilution fraction (>= 0)." },
      deduct_sbc_from_fcf: { type: "boolean", description: "Discount FCF-less-SBC instead of headline FCF (cannot combine with positive annual_share_dilution)." },
      hurdle_rate: { type: "number", description: "Annual discount / hurdle rate fraction (> 0, e.g. 0.10)." },
      exit_metric: { type: "string", enum: ["ev_to_ebitda", "ev_to_ebit", "ev_to_fcf", "pe"] },
      exit_multiple: { type: "number", description: "Terminal exit multiple (> 0)." },
      segments: {
        type: "array",
        minItems: 1,
        maxItems: 12,
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            revenue: { type: "number" },
            operating_income: { type: "number" },
            ebitda: { type: "number" },
            metric: { type: "string", enum: ["revenue", "ebit", "ebitda"] },
            exit_multiple: { type: "number" },
          },
          required: ["name", "revenue", "metric", "exit_multiple"],
          additionalProperties: false,
        },
      },
      corporate_overhead: { type: "number", minimum: 0 },
      corporate_overhead_multiple: { type: "number" },
      normalized_revenue: { type: "number" },
      margin_metric: { type: "string", enum: ["operating_margin", "ebitda_margin"] },
      midcycle_margin: { type: "number" },
      target_multiple: { type: "number" },
      bull: { type: "number", description: "Bull case value per share (for risk_reward_skew)." },
      base: { type: "number", description: "Base case value per share (for risk_reward_skew)." },
      bear: { type: "number", description: "Bear case value per share (for risk_reward_skew)." },
      shares: { type: "number", description: "Optional shares override." },
      net_cash: { type: "number", description: "Optional net cash/(debt) override." },
      current_price: { type: "number", description: "Optional share price override." },
    },
    required: ["company", "mode"],
    additionalProperties: false,
  },
};

export const PEER_COMP_SHEET_LLM_TOOL: LlmTool = {
  name: PEER_COMP_SHEET_TOOL,
  description: "Builds a calendarized LTM peer comparison sheet across companies loaded in the turn dossier (recording each company's LTM end date and calendar offset in months), with exact peer medians, peer means, subject vs peer spreads, percentile ranks, and a Markdown table with [F#]/[D#] tags.",
  parameters: {
    type: "object",
    properties: {
      target: { type: "string", description: "Optional target subject ticker/name (excluded from peer median/mean and used for spread & percentile calculations)." },
      companies: {
        type: "array",
        items: { type: "string" },
        minItems: 1,
        maxItems: 8,
        description: "Optional subset of loaded dossier companies to include; defaults to all companies in the dossier.",
      },
    },
    additionalProperties: false,
  },
};

export const POD_IC_TOOLS_EXTRA: ReadonlyArray<LlmTool> = [
  DRIVER_MODEL_LLM_TOOL,
  PEER_COMP_SHEET_LLM_TOOL,
];
