import assert from "node:assert/strict";
import test from "node:test";
import {
  balanceComponents,
  callInputOperations,
  callModelOperations,
  DEFAULT_CALL_SETTINGS,
  OPERATION_REGISTRY,
  type OperationKind,
} from "../../financial-core/src/index.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { generateCall } from "../src/call.ts";

const SLOT = "ko";
const ISSUER = "7a000000-0000-4000-8000-000000000001";
const THREAD = "7a000000-0000-4000-8000-000000000002";
const INPUTS_SNAPSHOT = "7a000000-0000-4000-8000-000000000003";
const RUN = "7a000000-0000-4000-8000-000000000004";
const V1_BALANCES = [
  "cash_and_equivalents", "marketable_securities_current", "marketable_securities_noncurrent", "short_term_investments", "debt_securities_current",
  "long_term_debt_current", "long_term_debt_noncurrent", "commercial_paper", "short_term_borrowings",
];
const V2_ONLY = balanceComponents("net_cash").map((component) => component.metric_key).filter((key) => !V1_BALANCES.includes(key));

type Node = Readonly<Record<string, unknown> & { node_id: string }>;

const beforeV2 = (operations: ReadonlyArray<Node>): Node[] => operations
  .filter((node) => node.operation !== "reported_metric" || !V2_ONLY.includes(node.metric_key as string))
  .map((node) => node.operation === "net_cash" ? Object.fromEntries(Object.entries(node).filter(([key]) => !V2_ONLY.includes(key))) as Node : node);

function storedPlan(operations: ReadonlyArray<Node>, netCash: string) {
  return {
    subjects: { members: [{ slot_id: SLOT, subject_ref: { kind: "issuer", id: ISSUER }, display_order: 0, role: "primary" }] },
    time: { knowledge_cutoff: "2026-03-02T21:00:00.000Z", cutoff_timezone: "America/New_York", time_mode: "public_information" },
    operations: operations.map((node) => ({
      ...node,
      operation_version: node.operation === "net_cash" ? netCash : OPERATION_REGISTRY[node.operation as OperationKind].operation_version,
    })),
  };
}

function store(plan: ReturnType<typeof storedPlan>): QueryExecutor {
  const results = plan.operations.map((node, index) => node.node_id === "net_cash"
    ? { result_id: `r${index}`, node_id: node.node_id, disposition: "verified", payload: { kind: "value", value: "-29686000000", unit: { kind: "currency", currency: "USD" } } }
    : { result_id: `r${index}`, node_id: node.node_id, disposition: "missing", payload: { kind: "gap", reason_code: "missing_input" } });
  const answers: ReadonlyArray<readonly [string, ReadonlyArray<Record<string, unknown>>]> = [
    ["from snapshot_financial_runs", [{ run_id: RUN, unit_id: "call", result_ids: results.map((result) => result.result_id), plan }]],
    ["from issuers i", [{ ticker: "KO", legal_name: "The Coca-Cola Company", timezone: "America/New_York" }]],
    ["from financial_results", results],
    ["from financial_run_inputs", []],
    ["from consensus_captures", []],
    ["from listings l join instruments", []],
  ];
  return {
    query: async (text) => {
      const answer = answers.find(([table]) => text.includes(table));
      assert.ok(answer, `unexpected query: ${text}`);
      return { rows: answer[1] as never[] };
    },
  };
}

test("a Call sealed on a net_cash.v1 plan regenerates with that version's basis, beside one on a net_cash.v2 plan (#809)", async () => {
  const shapes = [
    ["call.v3", callInputOperations(SLOT)],
    ["call.v2", callInputOperations(SLOT).filter((node) => node.node_id !== "revenue")],
    ["call.v1", callModelOperations(SLOT)],
  ] as const;
  assert.equal(beforeV2(shapes[0][1]).length, 145, "a Call inputs plan had 145 nodes before #809");
  const cases = [
    ...shapes.map(([version, operations]) => ({ version, netCash: "net_cash.v1", plan: storedPlan(beforeV2(operations), "net_cash.v1") })),
    ...shapes.map(([version, operations]) => ({ version, netCash: "net_cash.v2", plan: storedPlan(operations, "net_cash.v2") })),
  ];
  for (const { version, netCash, plan } of cases) {
    const generated = await generateCall(store(plan), { thread_id: THREAD, inputs_snapshot_id: INPUTS_SNAPSHOT, settings: DEFAULT_CALL_SETTINGS });
    assert.ok(generated, `${version} on ${netCash}`);
    const row = generated.content.facts.find((fact) => fact.id === "net_cash")!;
    assert.deepEqual(
      [generated.content.version, row.basis, row.figure],
      [version, `${netCash}: cash and securities less debt, from the same 10-K's balance sheet`, { kind: "value", text: "USD -29,686,000,000" }],
      `${version} on ${netCash}`,
    );
  }
});

test("a Call plan whose net cash names no version a Call has used regenerates nothing", async () => {
  const plan = storedPlan(callInputOperations(SLOT), "net_cash.v9");
  assert.equal(await generateCall(store(plan), { thread_id: THREAD, inputs_snapshot_id: INPUTS_SNAPSHOT, settings: DEFAULT_CALL_SETTINGS }), null);
});
