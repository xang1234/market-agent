import assert from "node:assert/strict";
import test from "node:test";
import { BALANCE_COMPONENTS, FINANCE_LEASE_KEYS, METRIC_CATALOG_V1 } from "../../financial-core/src/definitions.ts";
import { CASH_SIDE_ONLY_UNMAPPED, HOLDS_NO_COMPONENT } from "../src/sec-balance-absence.ts";
import { BALANCE_KEYS, US_GAAP_TO_METRIC_KEY } from "../src/sec-edgar.ts";
import { SEC_CERTIFIED_CONCEPTS } from "../src/sec-facts-repository.ts";

// A component missing from one of these drops its figure while CI stays green: NOW reads missing_input without its catalog entry (#900).
test("every balance component is wired from a us-gaap concept to a certified currency metric (#900)", () => {
  for (const { metric_key: key } of BALANCE_COMPONENTS) {
    const concepts = Object.entries(US_GAAP_TO_METRIC_KEY).filter(([, metric]) => metric === key).map(([concept]) => concept);
    assert.equal(METRIC_CATALOG_V1.get(key)?.unit_kind, "currency", `${key}: a currency catalog entry`);
    assert.ok(BALANCE_KEYS.has(key), `${key}: a balance key`);
    assert.ok(concepts.length > 0, `${key}: a us-gaap concept maps to it`);
    const certified = SEC_CERTIFIED_CONCEPTS[key];
    if (concepts.length > 1) assert.ok(certified !== undefined, `${key}: ${concepts.length} concepts map to it, so one is the reviewed one`);
    if (certified !== undefined) assert.equal(US_GAAP_TO_METRIC_KEY[certified], key, `${key}: its reviewed concept ${certified} maps back to it`);
    for (const concept of concepts) assert.ok(!HOLDS_NO_COMPONENT.has(concept) && !CASH_SIDE_ONLY_UNMAPPED.has(concept), `${concept}: mapped and listed as unmapped`);
  }
});

test("each finance lease key reads its us-gaap liability and its capital lease name before ASC 842, both certified (#949)", () => {
  for (const [key, concepts] of Object.entries({
    finance_lease_current: ["FinanceLeaseLiabilityCurrent", "CapitalLeaseObligationsCurrent"],
    finance_lease_noncurrent: ["FinanceLeaseLiabilityNoncurrent", "CapitalLeaseObligationsNoncurrent"],
    finance_lease: ["FinanceLeaseLiability", "CapitalLeaseObligations"],
  })) {
    assert.ok((FINANCE_LEASE_KEYS as ReadonlyArray<string>).includes(key) && BALANCE_KEYS.has(key), key);
    assert.equal(METRIC_CATALOG_V1.get(key)?.unit_kind, "currency", key);
    assert.deepEqual(Object.entries(US_GAAP_TO_METRIC_KEY).filter(([, metric]) => metric === key).map(([concept]) => concept), concepts, "the current name first");
    assert.equal(SEC_CERTIFIED_CONCEPTS[key], undefined, `${key}: no one concept is the reviewed one, so either certifies`);
    for (const concept of concepts) assert.ok(!HOLDS_NO_COMPONENT.has(concept) && !CASH_SIDE_ONLY_UNMAPPED.has(concept), concept);
  }
  assert.ok(!BALANCE_COMPONENTS.some(({ metric_key }) => (FINANCE_LEASE_KEYS as ReadonlyArray<string>).includes(metric_key)), "a lease is placed, never summed as a component");
});
