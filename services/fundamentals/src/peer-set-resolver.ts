// Deterministic peer selection for the metrics_comparison emitter: same-industry
// issuers ranked by reported annual revenue. Kept behind the PeerSetResolver
// interface so the SQL implementation can later be swapped for the get_peer_set
// tool without touching callers (signed off 2026-06-01: same issuers.industry, top N=5).

import { factActiveSql, factKnownAtSql } from "../../evidence/src/fact-activity.ts";
import type { FundamentalsQueryExecutor } from "./sec-facts-repository.ts";
import { freezeIssuerRef, type IssuerSubjectRef, type UUID } from "./subject-ref.ts";
import { assertIso8601Utc, assertPositiveInteger, assertUuid } from "./validators.ts";

export const DEFAULT_PEER_LIMIT = 5;

export type PeerSetResolver = {
  // The comparison peers for an issuer: same-industry issuers excluding the
  // primary, ranked by latest annual revenue known at `asOf` (desc), capped at
  // `limit`. The caller prepends the primary itself to form the full comparison set.
  resolvePeers(issuerId: UUID, options?: { limit?: number; asOf?: string }): Promise<ReadonlyArray<IssuerSubjectRef>>;
};

// SQL-backed resolver. Ranks by each issuer's latest fiscal-year reported USD
// revenue (value_num * scale) from public sources, known at `asOf` when given,
// else active now. Issuers without one sort last (kept only to fill the quota),
// and issuer_id is the deterministic tiebreak. A null primary industry yields
// no peers (industry = null never matches).
export function createSqlPeerSetResolver(db: FundamentalsQueryExecutor): PeerSetResolver {
  return {
    async resolvePeers(issuerId, options = {}) {
      assertUuid(issuerId, "resolvePeers.issuer_id");
      const limit = options.limit ?? DEFAULT_PEER_LIMIT;
      assertPositiveInteger(limit, "resolvePeers.limit");
      if (options.asOf !== undefined) assertIso8601Utc(options.asOf, "resolvePeers.as_of");
      const known = options.asOf === undefined ? factActiveSql("f") : factKnownAtSql("f", "$3::timestamptz");

      const { rows } = await db.query<{ issuer_id: string }>(
        `select peer.issuer_id::text as issuer_id
           from issuers peer
           -- An issuer merged away has the peers of the issuer it merged into (#705).
           join issuers primary_issuer on primary_issuer.issuer_id = current_issuer_id($1::uuid)
           left join lateral (
             select f.value_num * f.scale as value
               from facts f
               join metrics m on m.metric_id = f.metric_id
               join sources s on s.source_id = f.source_id
              where f.subject_kind = 'issuer'
                and f.subject_id = any(issuer_family_ids(peer.issuer_id))
                and m.metric_key = 'revenue'
                and f.period_kind = 'fiscal_y'
                and f.method = 'reported'
                and f.currency = 'USD'
                and f.value_num is not null
                and f.period_end is not null
                and s.user_id is null
                and ${known}
              order by f.period_end desc, f.reported_at desc nulls last, coalesce(s.canonical_url, '') desc, f.fact_id
              limit 1
           ) revenue on true
          where peer.issuer_id <> primary_issuer.issuer_id
            and peer.industry is not null
            and peer.industry = primary_issuer.industry
          order by revenue.value desc nulls last, peer.issuer_id
          limit $2`,
        options.asOf === undefined ? [issuerId, limit] : [issuerId, limit, options.asOf],
      );

      return Object.freeze(
        rows.map((row) => freezeIssuerRef({ kind: "issuer", id: row.issuer_id }, "resolvePeers.peer")),
      );
    },
  };
}
