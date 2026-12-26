import assert from "node:assert/strict";
import test from "node:test";
import { BALANCE_COMPONENTS, METRIC_CATALOG_V1, resolveMetricDefinition } from "../src/definitions.ts";

const EXPECTED_NEW_METRICS: ReadonlyArray<readonly [key: string, value_kind: "flow" | "balance"]> = [
  ["research_and_development", "flow"],
  ["sga_expense", "flow"],
  ["interest_expense", "flow"],
  ["accounts_receivable", "balance"],
  ["inventory", "balance"],
  ["accounts_payable", "balance"],
  ["deferred_revenue", "balance"],
  ["goodwill", "balance"],
  ["intangible_assets", "balance"],
  ["ppe_net", "balance"],
  ["preferred_stock", "balance"],
  ["noncontrolling_interest", "balance"],
  ["operating_lease_liabilities", "balance"],
  ["acquisitions_cash", "flow"],
];

test("working capital, opex, EV-bridge, and acquisitions metrics are catalogued with exact value and unit kinds", () => {
  for (const [key, valueKind] of EXPECTED_NEW_METRICS) {
    const def = resolveMetricDefinition(key);
    assert.ok(def !== null, `${key} should be in METRIC_CATALOG_V1`);
    assert.equal(def.metric_key, key);
    assert.equal(def.definition_version, `${key}.v1`);
    assert.equal(def.value_kind, valueKind, `${key} value_kind`);
    assert.equal(def.unit_kind, "currency", `${key} unit_kind`);
    assert.equal(METRIC_CATALOG_V1.get(key), def);
  }
});

test("working capital and non-debt EV bridge metrics are never added to BALANCE_COMPONENTS", () => {
  const componentKeys = new Set<string>(BALANCE_COMPONENTS.map((component) => component.metric_key));
  for (const key of [
    "accounts_receivable",
    "inventory",
    "accounts_payable",
    "deferred_revenue",
    "goodwill",
    "intangible_assets",
    "ppe_net",
    "preferred_stock",
    "noncontrolling_interest",
    "operating_lease_liabilities",
  ]) {
    assert.equal(componentKeys.has(key), false, `${key} must not enter cash/debt BALANCE_COMPONENTS`);
  }
});
