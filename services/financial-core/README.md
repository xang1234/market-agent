# financial-core

Pure financial semantics shared by evidence, fundamentals, market and chat:
exact decimals and rationals, period identity, split restatement, derivation
proofs, public-time rules, and the valuation model. The plan-and-certificate
engine it once held was retired with its tables (#845).
No database, provider, model, network, wall-clock, global arithmetic
configuration, or feature-service imports — `test/boundaries.test.ts` enforces this.

| Module | Responsibility |
|---|---|
| `contracts.ts` | Shared shapes: fiscal periods, reason codes, units, `SplitAdjustmentV2`, `DerivationProofV1`, fact inferences and concept scopes, price observation kinds. |
| `validate.ts` | Strict Ajv validation of a derivation proof against `spec/financial_derivation_proof_schema.json`; returns deep-frozen copies. |
| `derivation.ts` | A derived value's proof (#481): checks it and computes its value exactly. |
| `canonical.ts` | `canonical_json.v1` serialization and domain-separated SHA-256. |
| `exact-decimal.ts` | Lossless source-token parsing and canonical rendering. No financial arithmetic. Dependency-free: the web build type-checks it. |
| `rational.ts` | All financial arithmetic: every operand value is an exact reduced fraction. |
| `numeric-policy.ts` | `numeric-policy.v1`: private 50-significant-digit, half-even `decimal.js` clone for division and display rounding. |
| `value-text.ts` | How an exact value reads at a fixed number of places. |
| `definitions.ts` | Catalog v1: approved metrics and their concept scopes. |
| `evidence-vocabulary.ts` | Source, precision and context vocabulary the database checks enumerate. |
| `periods.ts` | Exact period identity (52/53-week aware): prior periods by end date. |
| `public-time.ts`, `session-calendar.ts` | Publication timing at a cutoff, and the sessions a listing's exchange holds. |
| `split-adjustment.ts` | Restating as-filed per-share values and share counts to a reference date's split basis. |
| `valuation-model.ts`, `growth-base-rates.ts` | ADR 0006's valuation model and the growth base rates it is set against. |
| `figure-check.ts`, `hedge.ts` | The figure check (#800): the numerals a text states, and each one's verdict against the values its label points at. |

## Numeric limits (numeric-policy.v1)

Source tokens ≤ 256 characters, |exponent| ≤ 1,000, coefficients ≤ 4,096 digits,
checked before expansion. Exceeding them returns `numeric_limit_exceeded`.

## Dependencies

Pinned exactly in `package.json`; `npm audit` reported 0 vulnerabilities when added.

| Package | Version | License |
|---|---|---|
| ajv | 8.20.0 (same as `web`) | MIT |
| decimal.js | 10.6.0 | MIT |
| fast-deep-equal, json-schema-traverse, require-from-string (via ajv) | locked | MIT |
| fast-uri (via ajv) | locked | BSD-3-Clause |

```bash
npm ci --prefix services/financial-core
npm test --prefix services/financial-core
```
