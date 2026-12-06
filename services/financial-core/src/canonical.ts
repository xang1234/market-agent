// Versioned deterministic JSON serialization and domain-separated SHA-256.
//
// Rules (canonical_json.v1): object keys sorted by UTF-16 code unit; array order
// preserved (callers only put order-meaningful data in arrays); explicit null
// only — an undefined property is an error, never silently dropped; numbers must
// be safe integers (financial amounts travel as canonical DecimalString, which
// contract validation enforces before anything is hashed); no non-finite
// numbers, bigint, Dates, Maps, or class instances.

import { createHash } from "node:crypto";
import type { Sha256Hex } from "./contracts.ts";

const MAX_CANONICAL_DEPTH = 64;

export const HASH_DOMAINS = Object.freeze({
  derivation: "market-agent/financial/derivation/v1",
  scenario_price_comparison: "market-agent/financial/scenario-price-comparison/v1",
} as const);
export type HashDomain = keyof typeof HASH_DOMAINS;

export class CanonicalJsonError extends Error {
  readonly path: string;
  constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = "CanonicalJsonError";
    this.path = path;
  }
}

export function canonicalJson(value: unknown): string {
  return serialize(value, "$", 0);
}

export function hashCanonical(domain: HashDomain, value: unknown): Sha256Hex {
  return createHash("sha256")
    .update(HASH_DOMAINS[domain])
    .update("\u0000")
    .update(canonicalJson(value))
    .digest("hex");
}

function serialize(value: unknown, path: string, depth: number): string {
  if (depth > MAX_CANONICAL_DEPTH) throw new CanonicalJsonError(path, "exceeds maximum nesting depth");
  if (value === null) return "null";
  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "string":
      return JSON.stringify(value);
    case "number":
      if (!Number.isSafeInteger(value)) {
        throw new CanonicalJsonError(path, "only safe integers may be JSON numbers; use a decimal string");
      }
      return Object.is(value, -0) ? "0" : String(value);
    case "object":
      break;
    default:
      throw new CanonicalJsonError(path, `unsupported ${typeof value} value`);
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value) || value[index] === undefined) {
        throw new CanonicalJsonError(`${path}[${index}]`, "undefined array element");
      }
      parts.push(serialize(value[index], `${path}[${index}]`, depth + 1));
    }
    return `[${parts.join(",")}]`;
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new CanonicalJsonError(path, "only plain objects are canonical");
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const parts: string[] = [];
  for (const key of keys) {
    const child = record[key];
    if (child === undefined) throw new CanonicalJsonError(`${path}.${key}`, "undefined property; use explicit null");
    parts.push(`${JSON.stringify(key)}:${serialize(child, `${path}.${key}`, depth + 1)}`);
  }
  return `{${parts.join(",")}}`;
}
