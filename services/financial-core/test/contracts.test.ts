import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import planSchema from "../../../spec/financial_plan_schema.json" with { type: "json" };
import resultSchema from "../../../spec/financial_result_schema.json" with { type: "json" };
import {
  COMPARISONS,
  FEATURE_MODES,
  FISCAL_PERIODS,
  GAP_DISPOSITIONS,
  OPERATION_KINDS,
  PARENT_KINDS,
  PUBLICATION_UNIT_KINDS,
  REASON_CODES,
  REPORTING_BASES,
  SURFACES,
  UNIT_KINDS,
} from "../src/contracts.ts";
import { PRECISION_CLASSES, SOURCE_CLASSES } from "../src/evidence-vocabulary.ts";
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

// ---------------------------------------------------------------------------
// Schema <-> TypeScript agreement

function enumAt(schema: { $defs: Record<string, any> }, ...path: string[]): string[] {
  let node: any = schema.$defs;
  for (const segment of path) node = node[segment];
  return node.enum ?? [node.const];
}

test("schema enums agree with TypeScript discriminated unions", () => {
  const plan = planSchema as { $defs: Record<string, any> };
  const result = resultSchema as { $defs: Record<string, any> };

  const operations = [...plan.$defs.OperationNode.oneOf, plan.$defs.OperationNodeV2.oneOf[1]].flatMap((ref: { $ref: string }) => {
    const def = ref.$ref.replace("#/$defs/", "");
    return enumAt(plan, def, "properties", "operation");
  });
  assert.deepEqual([...operations].sort(), [...OPERATION_KINDS].sort());
  assert.deepEqual(enumAt(plan, "Comparison"), [...COMPARISONS]);
  assert.deepEqual(enumAt(plan, "ReportingBasis"), [...REPORTING_BASES]);
  assert.deepEqual(enumAt(plan, "FiscalPeriod"), [...FISCAL_PERIODS]);
  assert.deepEqual(enumAt(plan, "Surface"), [...SURFACES]);
  assert.deepEqual(enumAt(plan, "FinancialRuntimeAuthorityV1", "properties", "egress_channel"), [...SURFACES, "api"]);
  assert.deepEqual(enumAt(plan, "FinancialRuntimeAuthorityV1", "properties", "parent", "properties", "kind"), [...PARENT_KINDS]);
  assert.deepEqual(enumAt(plan, "PublicationUnit", "properties", "kind"), [...PUBLICATION_UNIT_KINDS]);
  assert.deepEqual(
    enumAt(plan, "FinancialRuntimeAuthorityV1", "properties", "feature", "properties", "mode"),
    [...FEATURE_MODES],
  );
  assert.deepEqual(enumAt(plan, "FinancialRuntimeAuthorityV1", "properties", "allowed_source_classes", "items"), [...SOURCE_CLASSES]);
  const units = plan.$defs.FinancialUnit.oneOf.flatMap((branch: any) => branch.properties.kind.enum);
  assert.deepEqual([...units].sort(), [...UNIT_KINDS].sort());
  assert.deepEqual(enumAt(result, "BoundFactInputV1", "properties", "precision_status"), PRECISION_CLASSES.filter((precision) => precision !== "legacy_unverified"));
  assert.deepEqual(enumAt(result, "GapDisposition"), [...GAP_DISPOSITIONS]);
  assert.deepEqual(enumAt(result, "ReasonCode"), [...REASON_CODES]);
});

test("the database admits exactly the engine's parent kinds and publication unit kinds", async () => {
  const schema = await readFile(new URL("../../../spec/finance_research_db_schema.sql", import.meta.url), "utf8");
  const admitted = (column: string) => {
    const list = new RegExp(`${column} text not null check \\(${column} in \\(([^)]*)\\)\\)`, "u").exec(schema)?.[1];
    assert.ok(list, `the schema declares ${column}'s check`);
    return list.split(",").map((value) => value.trim().replace(/^'|'$/gu, ""));
  };
  assert.deepEqual(admitted("parent_kind"), [...PARENT_KINDS]);
  assert.deepEqual(admitted("unit_kind"), [...PUBLICATION_UNIT_KINDS]);
});
