// Append-only writers for verified-finance proofs. These are server-side
// ingestion paths only: nothing here is reachable from model output, and a
// proof must name the exact source version (content hash) it attests.

import {
  canonicalDecimalString,
  compareExactDecimals,
  parseDerivedDecimalText,
  parseFinancialDecimal,
  type ExactDecimal,
} from "../../financial-core/src/exact-decimal.ts";
import { hashCanonical } from "../../financial-core/src/canonical.ts";
import type { DerivationProofV1 } from "../../financial-core/src/contracts.ts";
import { resolveMetricDefinition } from "../../financial-core/src/definitions.ts";
import { derivationIssue, derivationValue, type DerivationIssue } from "../../financial-core/src/derivation.ts";
import { validateDerivationProof } from "../../financial-core/src/validate.ts";
import {
  PRECISION_CLASSES,
  PUBLICATION_TIMING_PRECISIONS,
  type PrecisionClass,
  type PublicationTimingPrecision,
} from "../../financial-core/src/evidence-vocabulary.ts";
import { recordFactFinancialContext, type FactFinancialContext } from "./financial-context.ts";
import type { RowQueryExecutor } from "./types.ts";
import { assertIso8601WithOffset, assertNonEmptyString, assertOneOf, assertUuidV4 } from "./validators.ts";

export { PRECISION_CLASSES, PUBLICATION_TIMING_PRECISIONS, type PrecisionClass, type PublicationTimingPrecision };

export const PUBLICATION_PROOF_METHODS = Object.freeze([
  "controlled_public_fetch",
  "provider_publication_mapping",
  "accession_bound_archive",
  "fixture_declaration",
] as const);
export type PublicationProofMethod = (typeof PUBLICATION_PROOF_METHODS)[number];

export class FinancialAttestationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FinancialAttestationError";
  }
}

export type SourcePublicationAttestationInput = Readonly<{
  source_id: string;
  document_id: string | null;
  source_version_hash: string;
  available_not_before: string | null;
  available_no_later_than: string;
  timing_precision: PublicationTimingPrecision;
  source_timezone: string;
  proof_method: PublicationProofMethod;
  proof_ref: string;
  proof_hash: string;
  mapping_version: string;
}>;

export type SourcePublicationAttestationRow = SourcePublicationAttestationInput & Readonly<{
  attestation_id: string;
  attested_at: string;
  supersedes: string | null;
  supersession_reason: "correction" | "reclassification" | null;
}>;

const SHA256_HEX = /^[0-9a-f]{64}$/u;

export async function recordSourcePublicationAttestation(
  db: RowQueryExecutor,
  input: SourcePublicationAttestationInput,
): Promise<SourcePublicationAttestationRow> {
  await assertPublicationInput(db, input);
  return insertPublicationAttestation(db, input, null, null);
}

/** Corrections are new rows linked to the attestation they replace; nothing is rewritten. */
export async function supersedeSourcePublicationAttestation(
  db: RowQueryExecutor,
  previousAttestationId: string,
  input: SourcePublicationAttestationInput,
  reason: "correction" | "reclassification",
): Promise<SourcePublicationAttestationRow> {
  assertUuidV4(previousAttestationId, "previousAttestationId");
  assertOneOf(reason, ["correction", "reclassification"] as const, "reason");
  const previous = await db.query<{ source_id: string; source_version_hash: string }>(
    `select source_id::text, source_version_hash from source_publication_attestations where attestation_id = $1`,
    [previousAttestationId],
  );
  const row = previous.rows[0];
  if (!row) throw new FinancialAttestationError("superseded attestation does not exist");
  if (row.source_id !== input.source_id || row.source_version_hash !== input.source_version_hash) {
    throw new FinancialAttestationError("a correction must attest the same source version");
  }
  await assertPublicationInput(db, input);
  return insertPublicationAttestation(db, input, previousAttestationId, reason);
}

export type FactPrecisionAttestationInput = Readonly<
  | {
      fact_id: string;
      precision_class: "source_token_preserved" | "revalidated_against_source";
      raw_token: string;
      token_proof_hash: string;
      source_locator: string | null;
      validation_method: string;
    }
  | {
      fact_id: string;
      precision_class: "derived_from_source_tokens";
      derivation: DerivationProofV1;
      source_locator: string | null;
      validation_method: string;
    }
  | { fact_id: string; precision_class: "legacy_unverified"; validation_method: string }
>;

export type FactPrecisionAttestationRow = Readonly<{
  precision_attestation_id: string;
  fact_id: string;
  source_id: string;
  precision_class: PrecisionClass;
  raw_token: string | null;
  token_proof_hash: string | null;
  value_text: string | null;
  scale_text: string | null;
  source_locator: string | null;
  validation_method: string;
  attested_at: string;
  supersedes: string | null;
  derivation: DerivationProofV1 | null;
}>;

/**
 * Records precision evidence for a stored fact. A proven class requires the
 * source token to equal the stored value exactly; a rounded value can never be
 * promoted by converting it back to text.
 */
export async function recordFactPrecisionAttestation(
  db: RowQueryExecutor,
  input: FactPrecisionAttestationInput,
): Promise<FactPrecisionAttestationRow> {
  return (await recordFactPrecisionAttestations(db, [input]))[0]!;
}

type AttestedFact = {
  fact_id: string;
  source_id: string;
  value_text: string | null;
  scale_text: string;
  period_start: string | null;
  period_end: string;
  fiscal_year: number;
  metric_key: string | null;
};

type PrecisionProof = {
  raw_token: string | null;
  token_proof_hash: string | null;
  value_text: string | null;
  scale_text: string | null;
  source_locator: string | null;
  derivation: DerivationProofV1 | null;
};

/**
 * Records precision evidence for several stored facts in three statements,
 * each checked as recordFactPrecisionAttestation checks one. A batch attests
 * each fact once, and nothing is written unless every proof holds. Rows come
 * back in input order.
 */
export async function recordFactPrecisionAttestations(
  db: RowQueryExecutor,
  inputs: ReadonlyArray<FactPrecisionAttestationInput>,
): Promise<FactPrecisionAttestationRow[]> {
  if (inputs.length === 0) return [];
  for (const input of inputs) {
    assertUuidV4(input.fact_id, "fact_id");
    assertOneOf(input.precision_class, PRECISION_CLASSES, "precision_class");
    assertNonEmptyString(input.validation_method, "validation_method");
  }
  const factIds = inputs.map((input) => input.fact_id);
  if (new Set(factIds).size !== factIds.length) throw new FinancialAttestationError("a batch attests each fact once");
  const facts = new Map((await db.query<AttestedFact>(
    `select f.fact_id::text, f.source_id::text, f.value_num::text as value_text, f.scale::text as scale_text,
            f.period_start::text, f.period_end::text, f.fiscal_year, m.metric_key
       from facts f left join metrics m on m.metric_id = f.metric_id
      where f.fact_id = any($1::uuid[])`,
    [factIds],
  )).rows.map((fact) => [fact.fact_id, fact]));
  const previous = new Map((await db.query<{ fact_id: string; precision_attestation_id: string }>(
    `select fact_id::text, precision_attestation_id::text from current_fact_precision_attestations where fact_id = any($1::uuid[])`,
    [factIds],
  )).rows.map((row) => [row.fact_id, row.precision_attestation_id]));
  const rows = inputs.map((input) => {
    const fact = facts.get(input.fact_id);
    if (!fact) throw new FinancialAttestationError("fact does not exist");
    return { input, fact, proof: precisionProof(input, fact) };
  });

  const inserted = await db.query<FactPrecisionAttestationRow>(
    `insert into fact_precision_attestations
       (fact_id, source_id, precision_class, raw_token, token_proof_hash, value_text, scale_text, source_locator, validation_method, supersedes, derivation)
     select r.fact_id, r.source_id, r.precision_class, r.raw_token, r.token_proof_hash, r.value_text, r.scale_text, r.source_locator,
            r.validation_method, r.supersedes, r.derivation::jsonb
       from unnest($1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::uuid[], $11::text[])
            as r(fact_id, source_id, precision_class, raw_token, token_proof_hash, value_text, scale_text, source_locator, validation_method, supersedes, derivation)
     returning precision_attestation_id::text, fact_id::text, source_id::text, precision_class, raw_token, token_proof_hash,
               value_text, scale_text, source_locator, validation_method, attested_at::text, supersedes::text, derivation`,
    [
      rows.map(({ input }) => input.fact_id),
      rows.map(({ fact }) => fact.source_id),
      rows.map(({ input }) => input.precision_class),
      rows.map(({ proof }) => proof.raw_token),
      rows.map(({ proof }) => proof.token_proof_hash),
      rows.map(({ proof }) => proof.value_text),
      rows.map(({ proof }) => proof.scale_text),
      rows.map(({ proof }) => proof.source_locator),
      rows.map(({ input }) => input.validation_method),
      rows.map(({ input }) => previous.get(input.fact_id) ?? null),
      rows.map(({ proof }) => (proof.derivation === null ? null : JSON.stringify(proof.derivation))),
    ],
  );
  const byFact = new Map(inserted.rows.map((row) => [row.fact_id, row]));
  return factIds.map((factId) => byFact.get(factId)!);
}

function precisionProof(input: FactPrecisionAttestationInput, fact: AttestedFact): PrecisionProof {
  if (input.precision_class === "derived_from_source_tokens") {
    // Hashed only once valid: a malformed proof is refused, not thrown inside canonical JSON.
    const checked = validateDerivationProof(input.derivation);
    const token_proof_hash = checked.ok ? hashCanonical("derivation", checked.value) : null;
    const issue = derivationIssue(input.derivation, {
      value_kind: (fact.metric_key === null ? null : resolveMetricDefinition(fact.metric_key)?.value_kind) ?? null,
      source_id: fact.source_id,
      token_proof_hash,
      value_text: fact.value_text,
      period: { start: fact.period_start, end: fact.period_end, fiscal_year: fact.fiscal_year },
    });
    if (issue !== null) throw new FinancialAttestationError(DERIVATION_REFUSALS[issue]);
    const sum = canonicalDecimalString(derivationValue(input.derivation)!);
    return {
      raw_token: sum,
      token_proof_hash,
      value_text: sum,
      scale_text: storedScale(fact.scale_text),
      source_locator: input.source_locator,
      derivation: input.derivation,
    };
  }
  if (input.precision_class === "legacy_unverified") {
    return { raw_token: null, token_proof_hash: null, value_text: null, scale_text: null, source_locator: null, derivation: null };
  }
  if (!SHA256_HEX.test(input.token_proof_hash)) throw new FinancialAttestationError("token_proof_hash must be a sha256 hex digest");
  const check = checkTokenAgainstStoredValue(input.raw_token, fact.value_text);
  if (check.status !== "match") {
    throw new FinancialAttestationError(check.status === "invalid_token" ? "raw_token is not a supported decimal" : "raw_token does not equal the stored fact value");
  }
  return {
    raw_token: input.raw_token,
    token_proof_hash: input.token_proof_hash,
    value_text: canonicalDecimalString(check.token),
    scale_text: storedScale(fact.scale_text),
    source_locator: input.source_locator,
    derivation: null,
  };
}

// recordFactFinancialContext run against this validates a context and writes nothing.
const VALIDATE_ONLY: RowQueryExecutor = { query: async () => ({ rows: [] }) } as unknown as RowQueryExecutor;

/**
 * Records several facts' financial contexts in one statement, each validated
 * as recordFactFinancialContext validates one. Contexts are append-only, so a
 * fact that already has one fails the whole batch.
 */
export async function recordFactFinancialContexts(db: RowQueryExecutor, contexts: ReadonlyArray<FactFinancialContext>): Promise<void> {
  if (contexts.length === 0) return;
  for (const context of contexts) await recordFactFinancialContext(VALIDATE_ONLY, context);
  const column = <T>(read: (context: FactFinancialContext) => T) => contexts.map(read);
  await db.query(
    `insert into fact_financial_contexts
       (fact_id, context_version, period_type, dimension_scope, dimension_members, reporting_basis, adjustment_basis,
        as_filed_on, share_basis, fiscal_calendar_version, disclosure_relation, source_context_ref)
     select c.fact_id, c.context_version, c.period_type, c.dimension_scope, c.dimension_members::jsonb, c.reporting_basis, c.adjustment_basis,
            c.as_filed_on, c.share_basis, c.fiscal_calendar_version, c.disclosure_relation, c.source_context_ref
       from unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::date[], $9::text[], $10::text[], $11::text[], $12::text[])
            as c(fact_id, context_version, period_type, dimension_scope, dimension_members, reporting_basis, adjustment_basis,
                 as_filed_on, share_basis, fiscal_calendar_version, disclosure_relation, source_context_ref)`,
    [
      column((context) => context.fact_id),
      column((context) => context.context_version),
      column((context) => context.period_type),
      column((context) => context.dimension_scope),
      column((context) => JSON.stringify(context.dimension_members)),
      column((context) => context.reporting_basis),
      column((context) => context.adjustment_basis),
      column((context) => context.as_filed_on ?? null),
      column((context) => context.share_basis),
      column((context) => context.fiscal_calendar_version),
      column((context) => context.disclosure_relation),
      column((context) => context.source_context_ref),
    ],
  );
}

function storedScale(scaleText: string): string {
  const scale = parseDerivedDecimalText(scaleText);
  if (!scale.ok || scale.value.coefficient <= 0n) throw new FinancialAttestationError("stored fact scale is not a positive decimal");
  return canonicalDecimalString(scale.value);
}

export type TokenCheck = { status: "match"; token: ExactDecimal } | { status: "value_mismatch" | "invalid_token" };

/** Whether a source token equals a stored numeric value exactly (text from `value_num::text`). */
export function checkTokenAgainstStoredValue(rawToken: string, storedValueText: string | null): TokenCheck {
  const token = parseFinancialDecimal(rawToken);
  if (!token.ok) return { status: "invalid_token" };
  const stored = storedValueText === null ? null : parseDerivedDecimalText(storedValueText);
  if (stored === null || !stored.ok || compareExactDecimals(token.value, stored.value) !== 0) return { status: "value_mismatch" };
  return { status: "match", token: token.value };
}

const DERIVATION_REFUSALS: Readonly<Record<DerivationIssue, string>> = {
  not_a_flow: "only a flow metric's value can be derived over periods",
  invalid_derivation: "derivation is not a period_difference.v1 proof with a supported decimal token in every term",
  proof_hash_mismatch: "token_proof_hash does not bind the derivation",
  own_term_sign: "a derivation adds exactly one term, its first, and subtracts the rest",
  own_term_source: "a derivation's first term is not from the fact's own source",
  own_term_end: "a derivation's first term does not end on the fact's period end",
  periods_not_contiguous: "a derivation's subtracted terms do not cover its first term exactly up to the fact's period start",
  fiscal_year_mismatch: "a derivation term is not of the fact's fiscal year",
  value_mismatch: "derivation does not sum to the stored fact value",
  own_term_not_last_filed: "a derivation term was filed on or after the fact's own filing",
};

async function assertPublicationInput(db: RowQueryExecutor, input: SourcePublicationAttestationInput): Promise<void> {
  assertUuidV4(input.source_id, "source_id");
  if (input.document_id !== null) assertUuidV4(input.document_id, "document_id");
  if (!SHA256_HEX.test(input.source_version_hash)) throw new FinancialAttestationError("source_version_hash must be a sha256 hex digest");
  if (!SHA256_HEX.test(input.proof_hash)) throw new FinancialAttestationError("proof_hash must be a sha256 hex digest");
  assertIso8601WithOffset(input.available_no_later_than, "available_no_later_than");
  if (input.available_not_before !== null) {
    assertIso8601WithOffset(input.available_not_before, "available_not_before");
    if (Date.parse(input.available_not_before) > Date.parse(input.available_no_later_than)) {
      throw new FinancialAttestationError("available_not_before must not follow available_no_later_than");
    }
  }
  assertOneOf(input.timing_precision, PUBLICATION_TIMING_PRECISIONS, "timing_precision");
  assertOneOf(input.proof_method, PUBLICATION_PROOF_METHODS, "proof_method");
  assertNonEmptyString(input.proof_ref, "proof_ref");
  assertNonEmptyString(input.mapping_version, "mapping_version");
  if (!isKnownTimeZone(input.source_timezone)) throw new FinancialAttestationError("source_timezone must be an IANA time zone");

  const version = (await db.query<{ source_hash: string | null; document_hash: string | null; document_source_id: string | null }>(
    `select normalized_content_hash(s.content_hash) as source_hash, normalized_content_hash(d.content_hash) as document_hash,
            d.source_id::text as document_source_id
       from sources s
       left join documents d on d.document_id = $2
      where s.source_id = $1`,
    [input.source_id, input.document_id],
  )).rows[0];
  if (!version) throw new FinancialAttestationError("source does not exist");
  if (input.document_id !== null && version.document_source_id !== input.source_id) {
    throw new FinancialAttestationError("document does not belong to the attested source");
  }
  const attestedVersion = input.document_id !== null ? version.document_hash : version.source_hash;
  if (attestedVersion !== input.source_version_hash) {
    throw new FinancialAttestationError("source_version_hash does not identify the stored source version");
  }
}

async function insertPublicationAttestation(
  db: RowQueryExecutor,
  input: SourcePublicationAttestationInput,
  supersedes: string | null,
  reason: "correction" | "reclassification" | null,
): Promise<SourcePublicationAttestationRow> {
  const result = await db.query<SourcePublicationAttestationRow>(
    `insert into source_publication_attestations
       (source_id, document_id, source_version_hash, available_not_before, available_no_later_than, timing_precision,
        source_timezone, proof_method, proof_ref, proof_hash, mapping_version, supersedes, supersession_reason)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     returning attestation_id::text, source_id::text, document_id::text, source_version_hash,
               to_char(available_not_before at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as available_not_before,
               to_char(available_no_later_than at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as available_no_later_than,
               timing_precision, source_timezone, proof_method, proof_ref, proof_hash, mapping_version,
               attested_at::text, supersedes::text, supersession_reason`,
    [
      input.source_id,
      input.document_id,
      input.source_version_hash,
      input.available_not_before,
      input.available_no_later_than,
      input.timing_precision,
      input.source_timezone,
      input.proof_method,
      input.proof_ref,
      input.proof_hash,
      input.mapping_version,
      supersedes,
      reason,
    ],
  );
  return result.rows[0]!;
}

function isKnownTimeZone(zone: string): boolean {
  if (typeof zone !== "string" || zone.trim() === "") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
