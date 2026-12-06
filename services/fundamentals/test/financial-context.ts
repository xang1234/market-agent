// The financial context an SEC ingest records on a fact it stores, for tests that
// store a fact by hand.

export function originalContext(factId: string, relation: "original" | "economic_restatement" = "original") {
  return {
    fact_id: factId,
    context_version: "context.v1",
    period_type: "duration" as const,
    dimension_scope: "consolidated" as const,
    dimension_members: [],
    reporting_basis: relation === "original" ? ("as_reported" as const) : ("as_restated" as const),
    adjustment_basis: "unadjusted" as const,
    share_basis: "not_applicable" as const,
    fiscal_calendar_version: "fiscal-calendar.v1",
    disclosure_relation: relation,
    source_context_ref: null,
  };
}
