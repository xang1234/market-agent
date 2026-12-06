import assert from "node:assert/strict";
import test from "node:test";
import { validateDerivationProof } from "../src/validate.ts";

const HASH = "a".repeat(64);

test("a derivation's terms are filed values of the year's first three quarters or the year (#481)", () => {
  const term = (sign: string, span: string, fiscal_period: string, start: string, end: string, filed: string) => ({
    sign, span, fiscal_year: 2023, fiscal_period, start, end, raw_token: "1", token_proof_hash: HASH,
    source: { source_id: "77777777-7777-4777-8777-777777777777", accession: `0000320193-23-${fiscal_period}`, form: "10-Q", filed, locator: "us-gaap:NetCashProvidedByUsedInOperatingActivities" },
  });
  const yearToDate = term("+", "year_to_date", "Q2", "2022-09-25", "2023-04-01", "2023-05-05");
  const firstQuarter = term("-", "quarter", "Q1", "2022-09-25", "2022-12-31", "2023-02-03");
  const derivation = { version: "period_difference.v1", concept: "NetCashProvidedByUsedInOperatingActivities", unit: "USD", terms: [yearToDate, firstQuarter] };
  const validated = validateDerivationProof(derivation);
  assert.equal(validated.ok, true);
  assert.ok(validated.ok && Object.isFrozen(validated.value.terms[0]), "a validated proof is a deep-frozen copy");
  for (const tampered of [{ ...firstQuarter, fiscal_period: "Q4" }, { ...firstQuarter, sign: "*" }, { ...firstQuarter, value: "1" }]) {
    assert.equal(validateDerivationProof({ ...derivation, terms: [yearToDate, tampered] }).ok, false, JSON.stringify(tampered));
  }
  assert.equal(validateDerivationProof({ ...derivation, terms: [yearToDate] }).ok, false, "a derivation has at least two terms");
});
