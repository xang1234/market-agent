# ADR 0007: Pod IC Mode, an Explicit Opinion Layer Beside Factual Mode

## Status

Accepted by the owner on 2026-12-25 for the Wave 2 pull request, the scope below as written. Amended by the owner on 2026-12-27 (#975 items 2 and 3): an EV/FCF exit and a SOTP segment's multiple are judgment, not anchored; see "An exit multiple needs an anchor". The owner chose to keep strict factual mode as the default and to add an explicit Pod IC mode beside it: long, short and pair-trade views, variant perception, risk/reward skew, EV/EBITDA exits and driver models. The scope below applies ADR 0005's separation rules and ADR 0006's fixed settings to that mode.

## Context

ADR 0005 built the Call, the agent's opinion kept apart from facts. It forbids buy, sell, target, upside and expected-return wording, gives the hurdle settings to the owner, declines a stance whose exit multiple has no anchor, and renders the opinion as its own block, headed "Agent opinion", with no verified badge. ADR 0006 fixes the model's required return `r` as owner policy, 10% to start (`REQUIRED_RETURN` in `services/chat/src/dossier.ts`).

A hedge-fund pod writes a different memo: a Long, Short, Pair or Pass stance, the variant perception behind it, the skew between bull and bear cases, and an implied IRR. The first implementation of that memo (commits c2cf66ca1 and 82e4c99b5) failed review on four counts:

- **No scope.** It stated a stance, an implied IRR and a skew ratio that ADR 0005 forbids, and rendered the memo as a factual answer.
- **Keywords switched it on.** A Factual turn that named "short thesis" or "pair trade" ran as Pod IC. "What did AMD's 10-K say about the short thesis risk from export controls?" was one.
- **The agent set the hurdle.** `run_driver_model` took `hurdle_rate` from the model, and any `exit_multiple` above zero ran.
- **Assumptions labelled as facts.** A base revenue, share count, net cash or price the model passed was labelled `reported_fact` and bound to the company's filed facts. A SOTP segment's revenue came only from the model's arguments, so an invented 999B "Data Center" revenue produced a value per share bound to NVDA's facts.

## Decision

### Only on explicit request

A turn runs in Pod IC mode only when the user asks for it: a leading `/ic` on the question, or the composer's Pod IC toggle. Nothing else switches a turn. No keyword in the question does.

- The web sends the mode on every turn, `factual` or `pod_ic`, both when it saves the question and when it opens the turn's stream. The server reads it on both.
- A leading `/ic` asks for Pod IC whatever the toggle says. The server strips it and stores the question without it.
- The question's saved block carries `analyst_mode: "pod_ic"`. A factual question's block is saved as before.

### What Pod IC may say

A Pod IC answer may state, as the agent's opinion:

- a stance: Long, Short, Pair or Pass;
- the variant perception behind it;
- skew: the conditional differences between price and the bull, base and bear values, and their ratio;
- an implied IRR: the discount rate at which the modelled value per share equals the price.

It may not assign probabilities or a probability-weighted value, as ADR 0005's skew rule says. A modelled value per share is conditional on its assumptions and is never called a price target or a fact.

### The hurdle is fixed

The required return is ADR 0006's `r`, an owner policy setting, 10% to start. The agent cannot choose it. `run_driver_model` takes no hurdle input and discounts at `REQUIRED_RETURN`. Every run shows the value it used, labelled owner policy.

### An exit multiple needs an anchor

An exit multiple is an agent assumption. An EV/EBITDA or EV/EBIT exit is used only when it falls inside a cited range:

- the peer range: the lowest to the highest value of the same LTM multiple among at least two peers in the turn's calendarized peer comp sheet (EV/LTM EBITDA or EV/LTM EBIT), counting only the peers the sheet's statistics count (`in_statistics` on each cell): those whose figures end within 45 days of the target's own figure in that row, or, when the target has none there, of the target's end of the same column (its latest twelve months, or its fiscal year for a fiscal-year figure);
- or the company's own multiple history.

The same holds for capitalized corporate overhead, anchored to EV/LTM EBIT, and a normalized mid-cycle target multiple, anchored to EV/LTM EBIT or EV/LTM EBITDA by its margin.

Two multiples are judgment, with no peer anchor (amended by the owner on 2026-12-27). An EV/FCF exit is one: the driver model's FCF (NOPAT + D&A − capex) leaves out working capital, which the peers' EV/LTM FCF (operating cash flow − capex) includes, so the peer range does not measure the same thing. Each SOTP segment's multiple is the other: the dossier holds no segment-level peers, and whole-company multiples are not a segment's range. Each is used only as an explicit input, labelled an analyst assumption with that reason as its basis, and never presented as peer-backed. "Inside" is judged at the precision the sheet prints, two decimals, so a multiple read off the sheet is inside.

Otherwise an anchored multiple's scenario declines and names why: no peer range on file, too few peers, or the multiple outside the range. The run returns the range it checked, each end tagged so the memo can cite it. The dossier holds no multiple history of the company's own yet (ADR 0005's ten years of closes, #605, are not read by chat), so until it does only the peer range anchors.

In Pod IC, `compute_valuation` is not offered, since its grid capitalizes at multiples nothing anchors. Its reverse DCF is already in the dossier.

### Every input is labelled with its kind and basis

ADR 0005's input kinds apply to every driver-model run:

| Kind | In a driver-model run |
|---|---|
| Reported fact | Base revenue, base operating margin, shares, net cash and SOTP segment figures, each read from a dossier entry, binding that entry's facts and sources |
| Market observation | The price, from the dossier's price entry |
| Owner policy | The required return |
| Agent assumption | Anything the model supplies: growth, margins, D&A, capex, tax, SBC, dilution, exit multiples, and any override of a reported input. Each carries its basis: anchored (the range it falls inside) or judgment |
| Deterministic result | Every figure computed from the rows above |

An override is an assumption and binds no fact. A run binds only the facts and sources of the inputs it used. A SOTP reads each segment's revenue or operating income from the dossier's segment rows for a fiscal year, and declines when they are not on file. The model cannot supply them.

### Opinion renders apart from facts

A Pod IC answer's prose is saved as a rich_text block marked `agent_opinion: true`. It renders headed "Agent opinion" and dated, with no block-level verification label, as ADR 0005's Call did. A figure it cites from a filing keeps its own chip and sources. A driver-model figure (a value per share, an IRR, a skew ratio) is computed from assumptions and shows as plain text, never with a verified badge. The citation audit still runs, so every figure must still match its tag.

### Factual turns read Pod IC answers as opinion

When a later turn reads the thread's history, a Pod IC answer is prefixed as the agent's opinion, so a factual answer does not restate its stance as a fact. A factual turn's prompt, tools and blocks are otherwise unchanged.

### Pod IC has its own eval

The `pod-v1` suite in `scripts/research-quality-questions.ts` runs every question in Pod IC mode, so the peer comp sheet and the driver model are offered. Factual suites keep their mode and rubric, and still forbid stance wording in a factual answer.

## Consequences

- **The stance is the model's judgment.** Unlike ADR 0005's `callStance`, no rule engine decides Long or Short. The stance is labelled as opinion and rests on the cited rows, the anchored assumptions and the fixed hurdle.
- **More declines.** A run with no peers loaded, or with fewer than two peers reporting the multiple, declines an anchored exit (EV/EBITDA, EV/EBIT). The memo says the valuation is not anchored rather than guess one.
- **No owner settings page.** The hurdle is a constant until settings exist. A change to it is a code change and changes every later Pod IC run.
- **Single user.** As with ADR 0005, the opinions are for the owner's own use.

## Not decided here

- **The `pe` exit.** A P/E applies to net income, which the driver model does not project. It is dropped rather than applied to NOPAT. An EV/NOPAT exit has no peer range to anchor it.
- **Working capital.** Driver free cash flow is NOPAT plus D&A less capex. It leaves out the change in working capital, and its label says so.
- **Own-history anchors.** Reading the company's own multiple history into the dossier.
