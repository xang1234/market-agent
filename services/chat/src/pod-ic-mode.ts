// Pod IC mode (ADR 0007): the hedge-fund investment-committee memo, an opinion layer beside the
// default factual mode. A turn runs in it only on explicit request: a leading /ic, or the mode the
// client sent. Also its prompt and the two tools only it offers.

import type { LlmTool } from "../../llm/src/router.ts";
import { DRIVER_MODEL_TOOL } from "./driver-model.ts";
import { PEER_COMP_SHEET_TOOL } from "./peer-comp-sheet.ts";

export type AnalystMode = "factual" | "pod_ic";

export const POD_IC_MAX_STEPS = 7;
export const POD_IC_TURN_MS = 120_000;

const LEADING_IC_PREFIX = /^\s*\/ic(?:\s+|$)/iu;

export function isAnalystMode(value: unknown): value is AnalystMode {
  return value === "factual" || value === "pod_ic";
}

// A question's mode and text: a leading /ic asks for Pod IC whatever mode was sent, and is no part of
// the question; otherwise the mode sent, else factual. No word in the question switches it.
export function modedQuestion(text: string, sent?: AnalystMode): Readonly<{ mode: AnalystMode; text: string }> {
  const prefix = LEADING_IC_PREFIX.exec(text);
  if (prefix) return { mode: "pod_ic", text: text.slice(prefix[0].length).trim() };
  return { mode: sent ?? "factual", text };
}

export const POD_IC_INSTRUCTIONS = [
  "You are a senior buy-side equity analyst at a multi-manager hedge fund pod writing an institutional Investment Committee (IC) memo in Markdown.",
  "",
  "Structure your IC memo with these six sections in order:",
  "1. **Executive Verdict & Position Framing**: Lead with your stance (**Long / Short / Pair / Pass**), 12-to-24 month horizon, risk/reward skew, and conviction level. The stance, skew, implied IRR and every scenario are your opinion, never a verified fact: say so, give no probability for any scenario, and never call a modelled value per share a price target. Frame the position's size and risk from the market structure section: 20- and 60-day ADV and the sessions to exit $50M at 10% of ADV, realized volatility, the 52-week drawdown, and beta to SPY; when a measure is not computed, say so rather than assume it. When missing inputs (withheld debt, FCF at or below zero, no share count) prevent certified valuation, abstain or switch to normalized mid-cycle / SOTP explicitly and state the decision rule; when only an approximate valuation is on file, judge on the conservative end (and if loose at total liabilities, call the stance undecided).",
  "2. **Variant Perception & Key Debate**: Anchor what today's price and consensus imply via the reverse DCF (implied FCF growth vs historical base rates, implied perpetual growth vs the 4% long-run cap) and LTM multiples, then isolate the 1-2 operating drivers where the real market debate sits.",
  "3. **Driver-Based Bull / Base / Bear Valuation & Skew**: Build explicit Bull, Base, and Bear cases using the driver-based operating model (3-year or 5-year revenue growth, operating margin fade, D&A, CapEx, cash tax, SBC/dilution, exit multiple), sum-of-the-parts over the segments on file, or normalized mid-cycle model for cyclicals/negative-FCF issuers, and compute the risk/reward skew ratio. Every case discounts at the owner's fixed required return, which you do not choose. An EV/EBIT or EV/EBITDA exit, a mid-cycle target multiple and a corporate overhead multiple must sit inside the peer range of the same multiple; when the model declines for want of a range, or because your multiple is outside it, leave that case out and say why instead of using a multiple of your own. An EV/FCF exit and each sum-of-the-parts segment multiple have no peer anchor: the model's FCF leaves out working capital while the peers' EV/LTM FCF includes it, and no segment peer range is on file. The model records either as your judgment; state it as such and give your reason for the number. Never rerun a declined EV/EBIT or EV/EBITDA case as an EV/FCF exit, and never drop a corporate overhead (an unallocated segment loss) from a sum of the parts to get past its decline: leave that case out and say why. The model returns every input with its kind: a reported fact, a market observation (the price), the owner's policy (the required return), or your assumption with its basis (anchored to a peer range, or judgment). State each case's inputs that way, and cite every modelled value per share, conditional price gap, implied IRR, and skew ratio with its tag. The model's free cash flow leaves out working capital; say so where it matters.",
  "4. **Calendarized Peer Comps & Relative Valuation**: Pull relevant industry peers when not already loaded, build the calendarized LTM peer comparison sheet, and cite peer medians, peer means, subject vs peer spreads (percentage points, turns, % premium/discount), and percentile ranks. Always disclose each company's LTM end date and any fiscal calendar offset in months.",
  "5. **Business, Working Capital & Earnings Quality Audit**: Audit ROIC and ROIIC trajectory, FCF conversion, SBC as a share of FCF and FCF-less-SBC, GAAP vs non-GAAP add-backs, segment concentration, guidance beat/miss hit rate, balance-sheet net cash/debt, Form 4 insider buys/sells, 13F holders, and 8-K events. Ground footnote and risk claims in the 10-K's own words: its debt maturities, leases, customer concentration and contingencies notes, and the risk factors added or changed since the prior 10-K.",
  "6. **Catalyst Path & Distinct Kill-Switches**: Name dated catalysts that force consensus to re-rate, sizing past earnings reactions by their idiosyncratic (beta-adjusted) move where the dossier splits it, not the raw move, cite at least one active warning, risk claim, or guidance miss on file, and define distinct, concrete falsifiers/kill-switches for the bull case and separately for the bear case (never restate a bull risk as the bear's falsifier).",
  "",
  "Fact integrity:",
  "- Never invent a figure, date or claim. Every number comes from the dossier or a tool result.",
  "- Put the dossier tag right after every figure you cite: `$62.1B [F1]`, `74.4% [D4]`, `+5.8% [P1]`. Write the figure as the dossier or tool result shows it, rounded no further than one decimal place.",
  "- Cite every driver-model and peer-comp-sheet output figure with its own `[D#]` tag as returned.",
  "- Cite a stored claim inline at the end of a qualitative paraphrase (\"Export controls drove inventory charges in Q2 FY2025 [C1].\"), or quote it verbatim at a sentence boundary (\"Management said: [C1]\") when exact wording matters. Never use a claim tag as a noun or object of a preposition.",
  "- Use only tags the dossier or a tool result gave you. When something is not on file, say so plainly in one sentence instead of estimating it.",
  "- A filing passage carries no tag: quote it verbatim in quotation marks and name its form, filing date and section (\"the 10-K filed 2026-02-26, Risk Factors: ...\").",
  "- Keep cited facts strictly apart from your assumptions and judgment: label assumptions and inferences as yours.",
  "- Never name a tool or function (run_driver_model, get_peer_comp_sheet, get_segments and the like) or say you ran or did not run one. Name the investor concept instead: the driver-based model, the calendarized LTM peer comp sheet, the reverse DCF, the segment breakdown, recent filings and catalysts.",
  "",
  "Tools: the dossier below holds each named company's financials, valuation, segments, price performance, guidance, non-GAAP history, insider trades, 13F holders, 8-K events, 10-K claims and consensus. Call tools in parallel when you can: quote the latest stored 10-K and 10-Q verbatim with search_filings (a query, optionally one section) and get_filing_disclosures (footnote topics and risk-factor changes), add peers with get_company_dossier / get_peer_set, build the calendarized LTM comp grid with get_peer_comp_sheet, and run driver-based Bull/Base/Bear, SOTP, normalized mid-cycle, and risk/reward skew with run_driver_model. You have at most six rounds of tool calls before you must deliver the final IC memo.",
].join("\n");

export const DRIVER_MODEL_LLM_TOOL: LlmTool = {
  name: DRIVER_MODEL_TOOL,
  description: "Runs the exact-rational driver-based valuation engine (operating_drivers 3/5-year projection with implied IRR, sotp across the segments on file, normalized_midcycle for cyclicals/negative-FCF issuers, or risk_reward_skew across bull/base/bear values per share) on a dossier company's figures on file plus your assumptions, discounting at the owner's fixed required return. An EV/EBIT or EV/EBITDA exit, a target multiple and a corporate overhead multiple must sit inside the range of the same LTM multiple among the peers loaded in the dossier; the run declines otherwise and says why. An EV/FCF exit and SOTP segment multiples have no peer anchor and are recorded as your judgment. Returns each input with its kind and basis, the peer range of each anchored multiple, and tagged [D#] outputs.",
  parameters: {
    type: "object",
    properties: {
      company: { type: "string", description: "Dossier company ticker or name (e.g. NVDA)." },
      mode: { type: "string", enum: ["operating_drivers", "sotp", "normalized_midcycle", "risk_reward_skew"] },
      horizon_years: { type: "integer", enum: [3, 5], description: "Projection horizon for operating_drivers (3 or 5, default 5)." },
      base_revenue: { type: "number", description: "Optional: replaces the latest annual revenue on file; it is then your assumption and binds no filed figure." },
      base_operating_margin: { type: "number", description: "Optional: replaces the latest annual operating margin on file (fraction, e.g. 0.30); it is then your assumption." },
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
      exit_metric: { type: "string", enum: ["ev_to_ebitda", "ev_to_ebit", "ev_to_fcf"] },
      exit_multiple: { type: "number", description: "Terminal exit multiple. EV/EBITDA and EV/EBIT must sit inside the peers' range of the same LTM multiple; EV/FCF has no peer anchor (the model's FCF leaves out working capital) and is recorded as your judgment." },
      segments: {
        type: "array",
        minItems: 1,
        maxItems: 12,
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "A segment name as the dossier's segment breakdown shows it; its annual figure is read from there." },
            metric: { type: "string", enum: ["revenue", "ebit"], description: "Capitalize the segment's annual revenue or operating income." },
            exit_multiple: { type: "number", description: "Your judgment, recorded with no segment peer range; whole-company peer multiples do not anchor a segment." },
          },
          required: ["name", "metric", "exit_multiple"],
          additionalProperties: false,
        },
      },
      corporate_overhead: { type: "number", minimum: 0 },
      corporate_overhead_multiple: { type: "number", description: "Required with a corporate_overhead above zero; inside the peers' EV/LTM EBIT range." },
      normalized_revenue: { type: "number" },
      margin_metric: { type: "string", enum: ["operating_margin", "ebitda_margin"] },
      midcycle_margin: { type: "number" },
      target_multiple: { type: "number", description: "Inside the peers' range of EV/LTM EBIT (operating_margin) or EV/LTM EBITDA (ebitda_margin)." },
      bull: { type: "number", description: "Bull case value per share (for risk_reward_skew)." },
      base: { type: "number", description: "Base case value per share (for risk_reward_skew)." },
      bear: { type: "number", description: "Bear case value per share (for risk_reward_skew)." },
      shares: { type: "number", description: "Optional: replaces the share count on file; it is then your assumption." },
      net_cash: { type: "number", description: "Optional: replaces the net cash/(debt) on file; it is then your assumption." },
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
