import assert from "node:assert/strict";
import test from "node:test";
import { createRuntimeAuthority, evaluatePlan, METRIC_CATALOG_V1, planSemanticHash, type ValuePayload } from "../../financial-core/src/index.ts";
import { operand } from "../../financial-core/test/operand-fixtures.ts";
import {
  buildDeterministicPlan,
  CLARIFICATION_FIGURES,
  ClarificationError,
  planFinancialRequest,
  planningModelFromRouter,
  resolveClarification,
  UNSUPPORTED_REASONS,
  type PlanningContext,
  type PlanningModel,
  type RequestedSubject,
} from "../src/planner.ts";
import { CASH, DEBT } from "../../financial-core/test/balance-fixtures.ts";
import planSchema from "../../../spec/financial_plan_schema.json" with { type: "json" };

const IDS = ["51111111-1111-4111-8111-111111111111", "52222222-2222-4222-8222-222222222222", "53333333-3333-4333-8333-333333333333", "54444444-4444-4444-8444-444444444444"];
const NAMES = ["Apple", "Microsoft", "Alphabet", "Amazon"];

function resolved(index: number): RequestedSubject {
  return { mention: NAMES[index]!, resolution: { status: "resolved", subject_ref: { kind: "issuer", id: IDS[index]! }, label: `${NAMES[index]} Inc.` } };
}

function context(overrides: Partial<PlanningContext> = {}): PlanningContext {
  return {
    plan_id: "5aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    origin: { kind: "chat_request", ref: "chat:turn:9" },
    knowledge_cutoff: "2024-03-01T23:59:59.999-05:00",
    cutoff_timezone: "America/New_York",
    reporting_basis: "as_reported",
    freshness_max_age_days: null,
    authority: createRuntimeAuthority({
      owner_user_id: "5bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      egress_channel: "chat",
      parent: { kind: "chat_thread", id: "5ccccccc-cccc-4ccc-8ccc-cccccccccccc", version: "3" },
      allowed_source_classes: ["sec_filing"],
      feature: { surface: "chat", capability: "financial-answer", mode: "enforce" },
      approval_state: "not_required",
      lease: null,
    }),
    parent_limits: {},
    max_model_calls: 2,
    requested_subjects: [0, 1, 2, 3].map(resolved),
    publication_unit_kind: "chat_section",
    ...overrides,
  };
}

function revenueProposal(slots: number[], extra: Record<string, unknown> = {}) {
  const letters = ["a", "b", "c", "d"];
  return {
    outcome: "ready",
    subjects: slots.map((index) => ({ slot_id: letters[index], mention: NAMES[index] })),
    operations: slots.map((index) => ({
      node_id: `${letters[index]}_rev`,
      operation: "reported_metric",
      subject_slot: letters[index],
      metric_key: "revenue",
      period: { kind: "fiscal_period", fiscal_year: 2023, fiscal_period: "FY" },
    })),
    outputs: slots.map((index) => ({ output_id: `${letters[index]}_out`, node_id: `${letters[index]}_rev` })),
    thresholds: [],
    ...extra,
  };
}

function scripted(...responses: unknown[]): PlanningModel & { calls: string[][] } {
  const calls: string[][] = [];
  const model = (async (request: { messages: ReadonlyArray<{ role: string; content: string }> }) => {
    calls.push(request.messages.map((message) => message.content));
    const next = responses[calls.length - 1];
    if (next === undefined) throw new Error("unexpected model call");
    return { text: typeof next === "string" ? next : JSON.stringify(next), model: "stub-model" };
  }) as PlanningModel & { calls: string[][] };
  model.calls = calls;
  return model;
}

test("a four-company request plans all four subjects", async () => {
  const model = scripted(revenueProposal([0, 1, 2, 3]));
  const result = await planFinancialRequest(context(), "Compare FY2023 revenue for Apple, Microsoft, Alphabet and Amazon", model);
  assert.equal(result.outcome, "ready");
  if (result.outcome !== "ready") return;
  assert.equal(result.plan.subjects.members.length, 4);
  assert.deepEqual(result.plan.subjects.members.map((member) => member.subject_ref.id), IDS);
  assert.equal(result.plan.planner.kind, "model");
  assert.equal(result.plan.planner.model, "stub-model");
  assert.deepEqual(result.plan.metric_definitions, [{ metric_key: "revenue", definition_version: "revenue.v1" }]);
  assert.equal(result.plan.operations[0]!.operation_version, "reported_metric.v1");
  assert.equal(result.model_calls, 1);
});

test("a model that drops a requested company is repaired once, then asked to clarify, never narrowed silently", async () => {
  const repaired = await planFinancialRequest(context(), "Compare revenue", scripted(revenueProposal([0]), revenueProposal([0, 1, 2, 3])));
  assert.equal(repaired.outcome, "ready");
  assert.equal(repaired.model_calls, 2);

  const stubborn = scripted(revenueProposal([0]), revenueProposal([0, 1]));
  const result = await planFinancialRequest(context(), "Compare revenue", stubborn);
  assert.equal(result.outcome, "needs_clarification");
  assert.match(result.outcome === "needs_clarification" ? result.clarification.question : "", /Alphabet|Amazon/u);
  assert.match(stubborn.calls[1]!.join("\n"), /subject_not_planned/u, "the repair call names the problem");
});

test("an ambiguous or unknown company asks before any model call", async () => {
  const model = scripted();
  const ambiguous: RequestedSubject = {
    mention: "Alpha",
    resolution: {
      status: "ambiguous",
      options: [
        { subject_ref: { kind: "issuer", id: IDS[2]! }, label: "Alphabet Inc." },
        { subject_ref: { kind: "issuer", id: IDS[3]! }, label: "Alpha Metallurgical" },
      ],
    },
  };
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0), ambiguous] }), "Apple vs Alpha revenue", model);
  assert.equal(result.outcome, "needs_clarification");
  if (result.outcome !== "needs_clarification") return;
  assert.equal(result.clarification.kind, "subject");
  assert.deepEqual(result.clarification.choices.map((choice) => choice.label), ["Alphabet Inc.", "Alpha Metallurgical"]);
  assert.equal(model.calls.length, 0);

  const missing = await planFinancialRequest(context({ requested_subjects: [{ mention: "Zzzz Corp", resolution: { status: "not_found" } }] }), "Zzzz revenue", model);
  assert.equal(missing.outcome, "needs_clarification");
  assert.equal(model.calls.length, 0);
});

test("an unrecognized metric definition asks for a choice instead of guessing", async () => {
  const proposal = revenueProposal([0]);
  (proposal.operations[0] as Record<string, unknown>).metric_key = "ebitda";
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple EBITDA", scripted(proposal));
  assert.equal(result.outcome, "needs_clarification");
  if (result.outcome !== "needs_clarification") return;
  assert.equal(result.clarification.kind, "metric");
  assert.ok(result.clarification.choices.some((choice) => choice.choice_id === "operating_income"));
  // Only figures the engine plans alone: a share price is planned only as a valuation's price.
  assert.deepEqual(result.clarification.choices.map((choice) => choice.choice_id), Object.keys(CLARIFICATION_FIGURES));
  assert.match(result.clarification.question, /ebitda/u);
});

test("a model's clarification offers only figures an approved definition computes, worded by the server, naming the ones it cannot compute (#643)", async () => {
  const model = scripted({
    outcome: "needs_clarification",
    question: "Which metric should I use? Also, SNDK is in your request but not in the requested-company list. Should I include it?",
    choices: ["revenue", "gross_margin", "ebitda_margin", "Market cap and P/E", "free_cash_flow", "pe_ratio", "share_price", "revenue"],
  });
  const result = await planFinancialRequest(context({ requested_subjects: [0, 1, 2].map(resolved) }), "compare Apple, SNDK, Microsoft and Alphabet", model);
  assert.equal(result.outcome, "needs_clarification");
  if (result.outcome !== "needs_clarification") return;
  assert.equal(result.clarification.kind, "metric");
  // The options it offered outside the figures are named, so "all" doesn't drop them unsaid; its question is not shown.
  assert.equal(result.clarification.question, "Which figures should I compare for Apple, Microsoft and Alphabet? I can't compute ebitda margin, Market cap and P/E or share price.");
  assert.deepEqual(result.clarification.choices.map((choice) => [choice.choice_id, choice.label]), [
    ["revenue", "Revenue"],
    ["gross_margin", "Gross margin"],
    ["free_cash_flow", "Free cash flow"],
    ["pe_ratio", "P/E ratio"],
  ]);

  // With no figure it can offer, the model's question stands alone, with no options.
  const period = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple revenue", scripted({ outcome: "needs_clarification", question: "Which fiscal year?", choices: ["2023", "2024"] }));
  assert.ok(period.outcome === "needs_clarification");
  assert.deepEqual([period.clarification.kind, period.clarification.question, period.clarification.choices], ["request", "Which fiscal year?", []]);
});

test("a figure a clarification may offer reads only approved metrics", () => {
  for (const [key, figure] of Object.entries(CLARIFICATION_FIGURES)) {
    assert.ok(figure.reads.length > 0 && figure.reads.every((read) => read.length > 0) && figure.reads.flat().every((metric) => METRIC_CATALOG_V1.has(metric)), key);
  }
});

test("model JSON cannot carry ownership, budgets, verification, or executable content", async () => {
  for (const [label, extra] of [
    ["owner", { user_id: "5bbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }],
    ["verified", { verified: true }],
    ["budget", { limits: { max_subjects: 1000 } }],
    ["mode", { mode: "enforce" }],
  ] as const) {
    const model = scripted(revenueProposal([0], extra), revenueProposal([0], extra));
    const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple revenue", model);
    assert.equal(result.outcome, "unsupported", label);
    assert.equal(model.calls.length, 2, `${label}: one repair, then stop`);
  }
  const sql = revenueProposal([0]);
  (sql.operations[0] as Record<string, unknown>).sql = "select * from facts";
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple revenue", scripted(sql, sql));
  assert.equal(result.outcome, "unsupported");
  assert.equal(await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "x", scripted("not json", "still not json")).then((r) => r.outcome), "unsupported");
});

test("a model that declines a request gives one of the listed reasons, and any other is other (#425)", async () => {
  const declined = async (reason: unknown) => {
    const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple revenue by segment", scripted({ outcome: "unsupported", reason }));
    return result.outcome === "unsupported" ? [result.reason, result.issues] : result.outcome;
  };
  for (const reason of UNSUPPORTED_REASONS) assert.deepEqual(await declined(reason), [reason, []], reason);
  for (const reason of ["segment revenue has no approved definition", "three segments are reported", "", 42, undefined]) {
    assert.deepEqual(await declined(reason), ["other", []], String(reason));
  }
});

test("the schema repair stays within the parent's model budget", async () => {
  const model = scripted(revenueProposal([0], { verified: true }));
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)], max_model_calls: 1 }), "Apple revenue", model);
  assert.equal(result.outcome, "unsupported");
  assert.equal(model.calls.length, 1);
  const none = await planFinancialRequest(context({ requested_subjects: [resolved(0)], max_model_calls: 0 }), "Apple revenue", scripted());
  assert.equal(none.outcome, "unsupported");
});

test("parent limits are enforced from server authority", async () => {
  const tooMany = await planFinancialRequest(context({ parent_limits: { max_subjects: 2 } }), "Compare revenue", scripted(revenueProposal([0, 1, 2, 3])));
  assert.equal(tooMany.outcome, "unsupported");
  assert.match(tooMany.outcome === "unsupported" ? tooMany.reason : "", /scope_limit_exceeded/u);
});

test("deterministic plans need no model and match an equivalent model plan semantically", async () => {
  const draft = revenueProposal([0, 1, 2, 3]);
  const deterministic = buildDeterministicPlan(context(), draft);
  assert.equal(deterministic.outcome, "ready");
  const viaModel = await planFinancialRequest(context(), "Compare revenue", scripted(draft));
  assert.ok(deterministic.outcome === "ready" && viaModel.outcome === "ready");
  if (deterministic.outcome !== "ready" || viaModel.outcome !== "ready") return;
  assert.equal(deterministic.plan.planner.kind, "deterministic");
  assert.equal(deterministic.model_calls, 0);
  assert.equal(planSemanticHash(deterministic.plan), planSemanticHash(viaModel.plan));
  // Background ambiguity cannot wait for a user: it becomes configuration-needed.
  const ambiguous = buildDeterministicPlan(context({ requested_subjects: [{ mention: "Alpha", resolution: { status: "not_found" } }] }), draft);
  assert.equal(ambiguous.outcome, "configuration_needed");
});

test("the surface's mode is server-owned: a model draft cannot carry one", async () => {
  const draft = { ...revenueProposal([0, 1, 2, 3]), mode: "enforce", feature: { surface: "chat", capability: "financial-answer", mode: "enforce" } };
  const result = await planFinancialRequest(context(), "Compare revenue", scripted(draft, draft));
  assert.equal(result.outcome, "unsupported");
  assert.ok(result.outcome === "unsupported" && result.issues.some((issue) => issue.code === "unknown_field"));
  assert.equal(buildDeterministicPlan(context(), draft).outcome, "unsupported");
});

test("clarification answers are bound to the clarification they answer", async () => {
  const result = await planFinancialRequest(context({ requested_subjects: [{ mention: "Zzzz", resolution: { status: "ambiguous", options: [{ subject_ref: { kind: "issuer", id: IDS[0]! }, label: "Apple Inc." }] } }] }), "x", scripted());
  assert.ok(result.outcome === "needs_clarification");
  if (result.outcome !== "needs_clarification") return;
  const choice = result.clarification.choices[0]!;
  assert.deepEqual(resolveClarification(result.clarification, { clarification_id: result.clarification.clarification_id, choice_id: choice.choice_id }), choice);
  assert.throws(() => resolveClarification(result.clarification, { clarification_id: "0".repeat(64), choice_id: choice.choice_id }), ClarificationError);
  assert.throws(() => resolveClarification(result.clarification, { clarification_id: result.clarification.clarification_id, choice_id: "invented" }), ClarificationError);
});

test("thresholds from the request are attributed configuration, and the interpretation describes the validated plan", async () => {
  const proposal = revenueProposal([0], {
    thresholds: [{ threshold_id: "floor", value: "100000000000", unit: { kind: "currency", currency: "USD" } }],
  });
  proposal.operations.push({ node_id: "check", operation: "threshold", subject: "a_rev", threshold_id: "floor", comparison: "gte" } as never);
  proposal.outputs.push({ output_id: "check_out", node_id: "check" });
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Is Apple revenue above 100bn?", scripted(proposal));
  assert.equal(result.outcome, "ready");
  if (result.outcome !== "ready") return;
  assert.deepEqual(result.plan.thresholds[0]!.attribution, { kind: "user_request", ref: "chat:turn:9" });
  const text = result.plan.interpretation?.text ?? "";
  for (const fragment of ["Apple Inc.", "revenue (revenue.v1)", "FY 2023", "as originally reported", "2024-03-01T23:59:59.999-05:00", "America/New_York", "threshold check", "100000000000 currency USD"]) {
    assert.ok(text.includes(fragment), `${fragment} in ${text}`);
  }
});

test("the planner runs on the existing model router's complete() with deterministic settings", async () => {
  const requests: unknown[] = [];
  const model = planningModelFromRouter({
    async complete(request) {
      requests.push(request);
      return { text: JSON.stringify(revenueProposal([0])), deployment: { model: "router-model" } };
    },
  });
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple revenue", model);
  assert.equal(result.outcome === "ready" && result.plan.planner.model, "router-model");
  assert.equal((requests[0] as { temperature: number }).temperature, 0);
});

test("a free cash flow answer always publishes the OCF and capex it subtracts, before the result (#324 review)", async () => {
  const period = { kind: "fiscal_period", fiscal_year: 2023, fiscal_period: "FY" };
  const model = scripted({
    outcome: "ready",
    subjects: [{ slot_id: "a", mention: "Apple" }],
    operations: [
      { node_id: "ocf", operation: "reported_metric", subject_slot: "a", metric_key: "operating_cash_flow", period },
      { node_id: "capex", operation: "reported_metric", subject_slot: "a", metric_key: "capex", period },
      { node_id: "fcf", operation: "free_cash_flow", operating_cash_flow: "ocf", capex: "capex" },
    ],
    outputs: [{ output_id: "ocf_input", node_id: "fcf" }],
    thresholds: [],
  });
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple's FY2023 free cash flow", model);
  assert.equal(result.outcome, "ready", JSON.stringify(result));
  assert.deepEqual(
    result.outcome === "ready" && result.plan.outputs.map((output) => [output.output_id, output.node_id, output.unit_id]),
    [["ocf_input_2", "ocf", "answer"], ["capex_input", "capex", "answer"], ["ocf_input", "fcf", "answer"]],
  );
});

function freeCashFlowDraft(ocfNode: string, outputs: Array<{ output_id: string; node_id: string }>, extra: Array<Record<string, unknown>> = []) {
  const period = { kind: "fiscal_period", fiscal_year: 2023, fiscal_period: "FY" };
  return {
    subjects: [{ slot_id: "a", mention: "Apple" }],
    operations: [
      { node_id: ocfNode, operation: "reported_metric", subject_slot: "a", metric_key: "operating_cash_flow", period },
      { node_id: "capex", operation: "reported_metric", subject_slot: "a", metric_key: "capex", period },
      { node_id: "fcf", operation: "free_cash_flow", operating_cash_flow: ocfNode, capex: "capex" },
      ...extra,
    ],
    outputs,
    thresholds: [{ threshold_id: "ten_billion", value: "10000000000", unit: { kind: "currency", currency: "USD" } }],
  };
}

function outputRows(result: ReturnType<typeof buildDeterministicPlan>) {
  assert.equal(result.outcome, "ready", JSON.stringify(result));
  return result.outcome === "ready" ? result.plan.outputs.map((output) => [output.output_id, output.node_id, output.unit_id]) : [];
}

test("an added input's output id stays a valid local id when the input node id is long (#335)", () => {
  const ocfNode = `o${"x".repeat(62)}`;
  const taken = `${ocfNode.slice(0, 58)}_input`;
  const result = buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), freeCashFlowDraft(ocfNode, [{ output_id: taken, node_id: "fcf" }]));
  assert.deepEqual(outputRows(result), [[`${ocfNode.slice(0, 56)}_input_2`, ocfNode, "answer"], ["capex_input", "capex", "answer"], [taken, "fcf", "answer"]]);
});

test("free cash flow that only feeds a threshold still publishes its OCF and capex (#335)", () => {
  const draft = freeCashFlowDraft("ocf", [{ output_id: "above", node_id: "above" }], [
    { node_id: "above", operation: "threshold", subject: "fcf", threshold_id: "ten_billion", comparison: "gt" },
  ]);
  assert.deepEqual(outputRows(buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), draft)), [
    ["ocf_input", "ocf", "answer"],
    ["capex_input", "capex", "answer"],
    ["above", "above", "answer"],
  ]);
});

test("OCF published in another unit is still published beside free cash flow in its own unit (#335)", () => {
  const draft = freeCashFlowDraft("ocf", [{ output_id: "ocf_out", node_id: "ocf" }, { output_id: "fcf_out", node_id: "fcf" }]);
  const units = [{ unit_id: "cash_section", output_ids: ["ocf_out"] }, { unit_id: "fcf_section", output_ids: ["fcf_out"] }];
  assert.deepEqual(outputRows(buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), draft, units)), [
    ["ocf_out", "ocf", "cash_section"],
    ["ocf_input", "ocf", "fcf_section"],
    ["capex_input", "capex", "fcf_section"],
    ["fcf_out", "fcf", "fcf_section"],
  ]);
});

test("net cash and total debt always publish every balance they read, each once, before the results (#602)", () => {
  const period = { kind: "latest", period_type: "annual", offset: 0 };
  const [cash, debt] = [CASH, DEBT];
  const wired = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, key]));
  const draft = {
    subjects: [{ slot_id: "a", mention: "Apple" }],
    operations: [
      ...[...cash, ...debt].map((key) => ({ node_id: key, operation: "reported_metric", subject_slot: "a", metric_key: key, period })),
      { node_id: "net_cash", operation: "net_cash", ...wired([...cash, ...debt]) },
      { node_id: "total_debt", operation: "total_debt", ...wired(debt) },
    ],
    outputs: [{ output_id: "out_net_cash", node_id: "net_cash" }, { output_id: "out_total_debt", node_id: "total_debt" }],
    thresholds: [],
  };
  assert.deepEqual(outputRows(buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), draft)), [
    ...[...cash, ...debt].map((key) => [`${key}_input`, key, "answer"]),
    ["out_net_cash", "net_cash", "answer"],
    ["out_total_debt", "total_debt", "answer"],
  ]);
});

/** One company's market cap and P/E: its price at the cutoff, its latest cover count, and its latest fiscal year's diluted EPS. */
function valuationDraft(operations = 5, extraOutputs: Array<{ output_id: string; node_id: string }> = []) {
  const reported = (node_id: string, metric_key: string, period: Record<string, unknown>) => ({ node_id, operation: "reported_metric", subject_slot: "a", metric_key, period });
  return {
    subjects: [{ slot_id: "a", mention: NAMES[0] }],
    operations: [
      reported("px", "share_price", { kind: "at_cutoff" }),
      reported("shares", "shares_outstanding", { kind: "latest", period_type: "quarterly", offset: 0 }),
      reported("eps", "eps_diluted", { kind: "latest", period_type: "annual", offset: 0 }),
      { node_id: "cap", operation: "market_cap", price: "px", shares: "shares" },
      { node_id: "pe", operation: "pe_ratio", price: "px", earnings: "eps" },
    ].slice(0, operations),
    outputs: [...(operations === 5 ? [{ output_id: "out_cap", node_id: "cap" }, { output_id: "out_pe", node_id: "pe" }] : []), ...extraOutputs],
    thresholds: [],
  };
}

test("a deterministic plan asks for market cap and P/E, reading a share price only as their price (#444)", () => {
  const planned = buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), valuationDraft());
  assert.ok(planned.outcome === "ready", JSON.stringify(planned));
  assert.deepEqual(planned.plan.operations.flatMap((node) => (node.operation === "reported_metric" ? [] : [[node.node_id, node.operation_version]])), [["cap", "market_cap.v1"], ["pe", "pe_ratio.v1"]]);
  assert.deepEqual(outputRows(planned), [
    ["px_input", "px", "answer"], ["shares_input", "shares", "answer"], ["out_cap", "cap", "answer"], ["eps_input", "eps", "answer"], ["out_pe", "pe", "answer"],
  ]);
  assert.equal(planned.plan.interpretation?.text, [
    "Subjects: Apple Inc. (issuer:51111111-1111-4111-8111-111111111111); 1 requested subject.",
    "Metrics: share_price (share_price.v1), shares_outstanding (shares_outstanding.v1), eps_diluted (eps_diluted.v1).",
    "Periods: latest known at the cutoff, latest fiscal quarter at the cutoff, latest fiscal year at the cutoff; as originally reported.",
    "Information public by 2024-03-01T23:59:59.999-05:00 (America/New_York).",
    "Calculations: market capitalization (share price × shares outstanding), P/E ratio (share price / latest fiscal year diluted EPS).",
  ].join(" "));
  // The price may be shown beside the figures it feeds, never alone; one the draft publishes is not added again.
  const shown = buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), valuationDraft(5, [{ output_id: "out_px", node_id: "px" }]));
  assert.deepEqual(shown.outcome === "ready" && shown.plan.outputs.map((output) => output.output_id), ["shares_input", "out_cap", "eps_input", "out_pe", "out_px"]);
  const alone = buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), valuationDraft(1, [{ output_id: "out_px", node_id: "px" }]));
  assert.deepEqual(alone.outcome === "unsupported" && alone.issues.map((issue) => [issue.code, issue.message]), [
    ["price_without_valuation", "px reads a share price, which is planned only as the price of market_cap or pe_ratio"],
  ]);
});

test("a deterministic plan asks for a lead between two companies and a window's high, each at its approved version (#398)", () => {
  const quarter = (node_id: string, subject_slot: string, fiscal_period: string) =>
    ({ node_id, operation: "reported_metric", subject_slot, metric_key: "revenue", period: { kind: "fiscal_period", fiscal_year: 2023, fiscal_period } });
  const planned = buildDeterministicPlan(context({ requested_subjects: [resolved(0), resolved(1)] }), {
    subjects: [{ slot_id: "a", mention: NAMES[0] }, { slot_id: "b", mention: NAMES[1] }],
    operations: [
      quarter("a_q3", "a", "Q3"),
      quarter("a_q4", "a", "Q4"),
      quarter("b_q4", "b", "Q4"),
      { node_id: "lead", operation: "spread", left: "a_q4", right: "b_q4" },
      { node_id: "high", operation: "period_rank", members: ["a_q3", "a_q4"], direction: "highest" },
    ],
    outputs: ["lead", "high"].map((node_id) => ({ output_id: `out_${node_id}`, node_id })),
    thresholds: [],
  });
  assert.ok(planned.outcome === "ready", JSON.stringify(planned));
  assert.deepEqual(planned.plan.operations.flatMap((node) => (node.operation === "reported_metric" ? [] : [[node.node_id, node.operation_version]])), [["lead", "spread.v1"], ["high", "period_rank.v1"]]);
  assert.match(planned.plan.interpretation?.text ?? "", / Calculations: difference between two companies, each in its own fiscal period, ranking across one company's periods\.$/u);
});

test("the model is never offered a lead or a window, and a draft that plans one is refused (#398)", async () => {
  const quarter = (node_id: string, fiscal_period: string) =>
    ({ node_id, operation: "reported_metric", subject_slot: "a", metric_key: "revenue", period: { kind: "fiscal_period", fiscal_year: 2023, fiscal_period } });
  const drafted = (operation: Record<string, unknown>) => ({
    outcome: "ready",
    subjects: [{ slot_id: "a", mention: NAMES[0] }],
    operations: [quarter("q3", "Q3"), quarter("q4", "Q4"), { node_id: "x", ...operation }],
    outputs: [{ output_id: "out_x", node_id: "x" }],
    thresholds: [],
  });
  for (const operation of [{ operation: "spread", left: "q4", right: "q3" }, { operation: "period_rank", members: ["q3", "q4"], direction: "highest" }]) {
    const model = scripted(drafted(operation), drafted(operation));
    const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple's revenue lead", model);
    assert.deepEqual(result.outcome === "unsupported" && result.issues.map((issue) => [issue.code, issue.message]), [
      ["deterministic_operation", `x is a ${operation.operation}, which only a deterministic plan asks for`],
    ], operation.operation);
    assert.match(model.calls[0]![0]!, /^Approved metric keys: .*\. Approved operations: reported_metric, absolute_change, percent_change_positive_base, gross_margin, operating_margin, net_margin, free_cash_flow, net_cash, total_debt, ratio, trailing_sum, threshold, peer_compare, market_cap, pe_ratio\.$/mu);
  }
});

test("the model is told a change in a margin or a percent change, and a threshold on it, is in percentage points (#539)", async () => {
  const model = scripted(revenueProposal([0]));
  await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Did Apple's gross margin fall by more than 2 points in FY2023?", model);
  assert.match(model.calls[0]![0]!, /^An absolute_change of a margin or of a percent_change_positive_base is in percentage points, and so is a threshold on it, with unit \{"kind":"percentage_points"\}\. Its value is in points, not a fraction: a 2-point fall is \{"value":"-2","unit":\{"kind":"percentage_points"\}\}, never -0\.02\.$/mu);
});

test("the model is told every balance field a net_cash or total_debt node requires (#809)", async () => {
  const model = scripted(revenueProposal([0]));
  await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple's revenue in FY2023", model);
  const nodeFields = new Set(["node_id", "operation", "operation_version"]);
  for (const [operation, node] of [["net_cash", "NetCashNode"], ["total_debt", "TotalDebtNode"]] as const) {
    const offered = new RegExp(`\\b${operation} \\{([^}]*)\\}`, "u").exec(model.calls[0]![0]!)?.[1]?.split(", ");
    assert.deepEqual(new Set(offered), new Set(planSchema.$defs[node].required.filter((field) => !nodeFields.has(field))), operation);
  }
});

test("a margin that fell 1.5 points did not fall by more than 2 points, when the model writes the threshold in points (#539)", async () => {
  const fiscalYear = (fiscal_year: number) => ({ kind: "fiscal_period", fiscal_year, fiscal_period: "FY" });
  const reported = (node_id: string, metric_key: string, fiscal_year: number) => ({ node_id, operation: "reported_metric", subject_slot: "a", metric_key, period: fiscalYear(fiscal_year) });
  const draft = (value: string) => ({
    outcome: "ready",
    subjects: [{ slot_id: "a", mention: "Apple" }],
    operations: [
      reported("gp23", "gross_profit", 2023), reported("rev23", "revenue", 2023),
      reported("gp22", "gross_profit", 2022), reported("rev22", "revenue", 2022),
      { node_id: "gm23", operation: "gross_margin", numerator: "gp23", revenue: "rev23" },
      { node_id: "gm22", operation: "gross_margin", numerator: "gp22", revenue: "rev22" },
      { node_id: "gm_change", operation: "absolute_change", current: "gm23", prior: "gm22" },
      { node_id: "fell", operation: "threshold", subject: "gm_change", threshold_id: "fall", comparison: "lt" },
    ],
    outputs: [{ output_id: "out_fell", node_id: "fell" }],
    thresholds: [{ threshold_id: "fall", value, unit: { kind: "percentage_points" } }],
  });
  // Gross margin 40 / 100 = 40% in FY2022 and 38.5 / 100 = 38.5% in FY2023: a 1.5-point fall.
  const VALUES: Record<string, string> = { gp22: "40", rev22: "100", gp23: "38.5", rev23: "100" };
  const verdict = async (value: string) => {
    const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Did Apple's gross margin fall by more than 2 points in FY2023?", scripted(draft(value)));
    assert.equal(result.outcome, "ready", JSON.stringify(result));
    if (result.outcome !== "ready") return null;
    const evaluation = evaluatePlan(result.plan, (node) => {
      const year = node.node_id.endsWith("23") ? 2023 : 2022;
      const input = operand(node.node_id, { metric: node.metric_key, value: VALUES[node.node_id]!, start: `${year}-01-01`, end: `${year}-12-31` });
      return { ok: true, operand: input, payload: { kind: "value", value: VALUES[node.node_id]!, unit: input.measurement.unit, exact: true, rounding: null } as ValuePayload };
    });
    const state = evaluation.outputs[0]!.state;
    return state.status === "computed" && state.payload.kind === "predicate" ? state.payload.outcome : state;
  };
  assert.equal(await verdict("-2"), false, "-1.5 points is not below -2 points");
  assert.equal(await verdict("-0.02"), true, "read as a fraction, the same threshold answers yes");
});

test("a market cap or P/E answer always publishes the price and the count or EPS it reads, before the result (#444)", async () => {
  const draft = valuationDraft();
  const model = scripted({ outcome: "ready", ...draft, outputs: [{ output_id: "out_cap", node_id: "cap" }] });
  const result = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple's market cap", model);
  assert.equal(result.outcome, "ready", JSON.stringify(result));
  assert.deepEqual(
    result.outcome === "ready" && result.plan.outputs.map((output) => [output.output_id, output.node_id, output.unit_id]),
    [["px_input", "px", "answer"], ["shares_input", "shares", "answer"], ["out_cap", "cap", "answer"]],
  );
});

const SCENARIO_ATTRIBUTION = { kind: "user_request", ref: "chat:turn:9", captured_at: "2024-03-01T15:00:00.000Z" };
function scenarioDraft(extra: Record<string, unknown> = {}) {
  const scenario = (name: string) => ({ node_id: name, operation: "scenario_eps_multiple", earnings: "eps", assumption_id: `pe_${name}` });
  return {
    subjects: [{ slot_id: "a", mention: NAMES[0] }],
    operations: [
      { node_id: "eps", operation: "reported_metric", subject_slot: "a", metric_key: "eps_diluted", period: { kind: "fiscal_period", fiscal_year: 2023, fiscal_period: "FY" } },
      scenario("bear"), scenario("base"), scenario("bull"),
    ],
    outputs: ["bear", "base", "bull"].map((node) => ({ output_id: `out_${node}`, node_id: node })),
    thresholds: [],
    assumptions: [["bear", "20"], ["base", "25"], ["bull", "30"]].map(([scenario, value]) => ({ assumption_id: `pe_${scenario}`, scenario, value, attribution: SCENARIO_ATTRIBUTION })),
    ...extra,
  };
}

test("a server-built scenario draft is a v2 plan that publishes its EPS and states the user's multiples (#201)", () => {
  const result = buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), scenarioDraft());
  assert.ok(result.outcome === "ready", JSON.stringify(result));
  const { plan } = result;
  assert.equal(plan.schema_version, "financial_plan.v2");
  assert.deepEqual(plan.assumptions?.map((assumption) => [assumption.scenario, assumption.value, assumption.attribution.ref]), [["bear", "20", "chat:turn:9"], ["base", "25", "chat:turn:9"], ["bull", "30", "chat:turn:9"]]);
  assert.deepEqual(plan.outputs.map((output) => [output.output_id, output.node_id]), [["eps_input", "eps"], ["out_bear", "bear"], ["out_base", "base"], ["out_bull", "bull"]]);
  assert.deepEqual(plan.operations.map((node) => node.operation_version), ["reported_metric.v1", "scenario_eps_multiple.v1", "scenario_eps_multiple.v1", "scenario_eps_multiple.v1"]);
  assert.match(plan.interpretation!.text, / Calculations: P\/E scenario value per share \(diluted EPS × a user-supplied P\/E\)\. Assumptions \(user-supplied, not reported data\): bear P\/E 20, base P\/E 25, bull P\/E 30\.$/u);
});

test("a scenario draft with a missing or malformed multiple is refused, never defaulted (#201)", () => {
  const two = scenarioDraft();
  two.assumptions = two.assumptions.slice(0, 2);
  const zero = scenarioDraft();
  zero.assumptions[1] = { ...zero.assumptions[1]!, value: "0" };
  for (const draft of [two, zero, scenarioDraft({ assumptions: [] })]) {
    const result = buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), draft);
    assert.equal(result.outcome, "unsupported", JSON.stringify(draft.assumptions));
  }
  const { assumptions: _assumptions, ...unstated } = scenarioDraft();
  const result = buildDeterministicPlan(context({ requested_subjects: [resolved(0)] }), unstated);
  assert.ok(result.outcome === "unsupported");
  assert.match(result.reason, /schema_oneOf$/u, "a v1 plan has no scenario node");
});

test("the model can neither declare an assumption nor plan a scenario (#201)", async () => {
  const declared = scripted({ outcome: "ready", ...scenarioDraft() }, { outcome: "ready", ...scenarioDraft() });
  const withAssumptions = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple at 20x, 25x, 30x", declared);
  assert.deepEqual(withAssumptions.outcome === "unsupported" && withAssumptions.issues.map((issue) => [issue.code, issue.message]), [["unknown_field", "fields not allowed in a plan draft: assumptions"]]);
  const { assumptions: _assumptions, ...nodesOnly } = scenarioDraft();
  const planned = scripted({ outcome: "ready", ...nodesOnly }, { outcome: "ready", ...nodesOnly });
  const scenario = await planFinancialRequest(context({ requested_subjects: [resolved(0)] }), "Apple at 20x, 25x, 30x", planned);
  assert.deepEqual(scenario.outcome === "unsupported" && [...new Set(scenario.issues.map((issue) => issue.code))], ["deterministic_operation"]);
});
