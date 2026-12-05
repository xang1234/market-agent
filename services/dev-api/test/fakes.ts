import type { QueryResult } from "pg";

// Adapts a hand-written fake to the generic `query<R>()` signature the
// repositories declare (a full pg QueryResult). The fake decides which rows
// come back; asserting them as R[] is the test double's contract, kept in
// this one place.
type FakeResult = { rows: unknown[]; rowCount?: number | null };

export function fakePgQuery(
  handler: (text: string, values?: unknown[]) => FakeResult | Promise<FakeResult>,
) {
  return async <R extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>> => {
    const result = await handler(text, values);
    return { command: "", oid: 0, fields: [], rowCount: result.rowCount ?? null, rows: result.rows as R[] };
  };
}
