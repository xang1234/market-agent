import assert from "node:assert/strict";
import test from "node:test";
import { hashCanonical } from "../src/canonical.ts";
import type { PeriodDifferenceProofV1 } from "../src/contracts.ts";
import { derivationIssue, type DerivedFact } from "../src/derivation.ts";

const OWN = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const EARLIER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

type Term = PeriodDifferenceProofV1["terms"][number];

function term(sign: "+" | "-", fiscal_period: Term["fiscal_period"], start: string, end: string, raw_token: string, filed: string, source_id = EARLIER): Term {
  return {
    sign,
    span: fiscal_period === "FY" ? "fiscal_year" : "quarter",
    fiscal_year: 2024,
    fiscal_period,
    start,
    end,
    raw_token,
    token_proof_hash: "c".repeat(64),
    source: { source_id, accession: `0001234567-24-${fiscal_period}`, form: fiscal_period === "FY" ? "10-K" : "10-Q", filed, locator: `loc:${fiscal_period}` },
  };
}

const proof = (terms: Term[]): PeriodDifferenceProofV1 => ({ version: "period_difference.v1", concept: "Revenues", unit: "USD", terms });

const YEAR = term("+", "FY", "2024-01-01", "2024-12-31", "620", "2025-02-15", OWN);
const Q1 = term("-", "Q1", "2024-01-01", "2024-03-31", "140", "2024-05-01");
const Q2 = term("-", "Q2", "2024-04-01", "2024-06-30", "150", "2024-08-01");
const Q3 = term("-", "Q3", "2024-07-01", "2024-09-30", "160", "2024-11-01");
const FOURTH = proof([YEAR, Q1, Q2, Q3]);
type Fact = Omit<DerivedFact, "token_proof_hash">;
const issueOf = (derivation: unknown, fact: Fact, token_proof_hash: string | null = hashCanonical("derivation", derivation)) =>
  derivationIssue(derivation, { ...fact, token_proof_hash });

const Q4_FACT: Fact = { value_kind: "flow", source_id: OWN, value_text: "170", period: { start: "2024-10-01", end: "2024-12-31", fiscal_year: 2024 } };

test("a fourth quarter is its year less the first three quarters (#481)", () => {
  assert.equal(issueOf(FOURTH, Q4_FACT), null);
  assert.equal(issueOf(FOURTH, { ...Q4_FACT, source_id: OWN.toUpperCase() }), null, "source ids compare as uuids");
});

test("a cash-flow quarter is its year to date less the previous one (#481)", () => {
  const sixMonths = { ...term("+", "Q2", "2024-01-01", "2024-06-30", "290", "2024-08-01", OWN), span: "year_to_date" as const };
  const fact: Fact = { value_kind: "flow", source_id: OWN, value_text: "150", period: { start: "2024-04-01", end: "2024-06-30", fiscal_year: 2024 } };
  assert.equal(issueOf(proof([sixMonths, Q1]), fact), null);
});

test("subtracted terms tile in any order (#481)", () => {
  assert.equal(issueOf(proof([YEAR, Q3, Q1, Q2]), Q4_FACT), null);
});

test("each way a derivation can fail to prove its fact is named (#481)", () => {
  const nineMonths = { ...term("-", "Q3", "2024-01-01", "2024-09-30", "450", "2024-11-01"), span: "year_to_date" as const };
  const ends = term("-", "Q3", "2024-10-01", "2024-09-30", "-30", "2024-11-01");
  const cases: Array<[string, unknown, Fact]> = [
    ["not_a_flow", FOURTH, { ...Q4_FACT, value_kind: "per_share" }],
    ["not_a_flow", FOURTH, { ...Q4_FACT, value_kind: null }],
    ["invalid_derivation", { ...FOURTH, version: "period_difference.v0" }, Q4_FACT],
    ["own_term_sign", proof([{ ...YEAR, sign: "-" }, Q1, Q2, Q3]), Q4_FACT],
    ["own_term_sign", proof([YEAR, Q1, { ...Q2, sign: "+" }, Q3]), Q4_FACT],
    ["own_term_source", FOURTH, { ...Q4_FACT, source_id: EARLIER }],
    ["own_term_end", FOURTH, { ...Q4_FACT, period: { ...Q4_FACT.period, end: "2024-12-30" } }],
    ["periods_not_contiguous", FOURTH, { ...Q4_FACT, period: { ...Q4_FACT.period, start: null } }],
    ["periods_not_contiguous", proof([YEAR, Q1, Q1, Q3]), { ...Q4_FACT, value_text: "180" }],
    ["periods_not_contiguous", proof([YEAR, Q1, { ...Q3, raw_token: "310" }]), Q4_FACT],
    ["periods_not_contiguous", proof([YEAR, nineMonths, ends]), { ...Q4_FACT, value_text: "200" }],
    ["fiscal_year_mismatch", proof([YEAR, Q1, { ...Q2, fiscal_year: 2023 }, Q3]), Q4_FACT],
    ["value_mismatch", FOURTH, { ...Q4_FACT, value_text: "171" }],
    ["value_mismatch", FOURTH, { ...Q4_FACT, value_text: null }],
    ["own_term_not_last_filed", proof([YEAR, Q1, Q2, { ...Q3, source: { ...Q3.source, filed: "2025-02-15" } }]), Q4_FACT],
  ];
  for (const [issue, derivation, fact] of cases) {
    assert.equal(issueOf(derivation, fact), issue, JSON.stringify([derivation, fact]));
  }
});

test("a derivation is the one its recorded hash binds (#481)", () => {
  const recorded = hashCanonical("derivation", FOURTH);
  assert.equal(issueOf(proof([YEAR, Q1, Q2, Q3]), Q4_FACT, recorded), null, "the hash binds the proof's canonical form");
  assert.equal(issueOf(proof([YEAR, Q3, Q1, Q2]), Q4_FACT, recorded), "proof_hash_mismatch", "a reordered proof is another proof");
  assert.equal(issueOf(FOURTH, Q4_FACT, "f".repeat(64)), "proof_hash_mismatch");
  assert.equal(issueOf(FOURTH, Q4_FACT, null), "proof_hash_mismatch");
  assert.equal(issueOf({ ...FOURTH, version: "period_difference.v0" }, Q4_FACT, "f".repeat(64)), "invalid_derivation", "a malformed proof is invalid before its hash is read");
});

test("a total its filing states only as parts is their sum, from that filing, for the fact's own period (#914)", () => {
  const part = (concept: string, raw_token: string, source_id = OWN) => ({
    concept, fiscal_year: 2025, start: "2025-01-01", end: "2025-12-31", raw_token, token_proof_hash: "c".repeat(64),
    source: { source_id, accession: "0000063908-26-000035", form: "10-K", filed: "2026-02-24", locator: `loc:${concept}` },
  });
  const sum = (terms: ReturnType<typeof part>[]) => ({ version: "parts_sum.v1", unit: "USD", terms });
  const PARTS = sum([part("IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic", "3291000000"), part("IncomeLossFromContinuingOperationsBeforeIncomeTaxesForeign", "7606000000")]);
  const fact: Fact = { value_kind: "flow", source_id: OWN, value_text: "10897000000", period: { start: "2025-01-01", end: "2025-12-31", fiscal_year: 2025 } };
  assert.equal(issueOf(PARTS, fact), null);
  const cases: Array<[string, unknown, Fact]> = [
    ["value_mismatch", PARTS, { ...fact, value_text: "10898000000" }],
    ["own_term_source", sum([PARTS.terms[0]!, { ...PARTS.terms[1]!, source: { ...PARTS.terms[1]!.source, source_id: EARLIER } }]), fact],
    ["periods_not_contiguous", PARTS, { ...fact, period: { ...fact.period, start: "2025-04-01" } }],
    ["fiscal_year_mismatch", PARTS, { ...fact, period: { ...fact.period, fiscal_year: 2024 } }],
    ["invalid_derivation", { ...PARTS, terms: [{ ...PARTS.terms[0]!, sign: "+" }, PARTS.terms[1]!] }, fact],
    ["invalid_derivation", sum([PARTS.terms[0]!]), fact],
    ["not_a_flow", PARTS, { ...fact, value_kind: "share_count" }],
  ];
  for (const [issue, derivation, against] of cases) assert.equal(issueOf(derivation, against), issue, issue);
});
