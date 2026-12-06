// Strict validation of a derivation proof at its trusted boundary: JSON Schema
// (Ajv, additionalProperties: false everywhere). Validated values are
// deep-frozen copies; callers never mutate them in place.

import Ajv2020 from "ajv/dist/2020.js";
import type { ErrorObject, ValidateFunction } from "ajv";
import schema from "../../../spec/financial_derivation_proof_schema.json" with { type: "json" };
import type { DerivationProofV1, ValidationIssue } from "./contracts.ts";

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: ValidationIssue[] };

// allErrors is off so validation cost stays bounded on oversized inputs; the
// first structural failure is enough to reject.
const derivation: ValidateFunction = new Ajv2020({ allErrors: false, strict: true }).compile(schema);

export function validateDerivationProof(input: unknown): ValidationResult<DerivationProofV1> {
  if (!derivation(input)) return { ok: false, issues: (derivation.errors ?? []).map(issueFromAjv) };
  return { ok: true, value: deepFreeze(structuredClone(input as DerivationProofV1)) };
}

function issueFromAjv(error: ErrorObject): ValidationIssue {
  const path = `$${error.instancePath.replaceAll("/", ".")}`;
  if (error.keyword === "additionalProperties") {
    const property = String((error.params as { additionalProperty?: unknown }).additionalProperty);
    return { path: `${path}.${property}`, code: "unknown_field", message: "is not an allowed field" };
  }
  return { path, code: `schema_${error.keyword}`, message: error.message ?? "is invalid" };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
