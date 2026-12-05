import { isSubjectRef, isUuid, type SubjectRef } from "../../shared/src/subject-ref.ts";

const UNIVERSE_SOURCES = ["manual", "screen", "watchlist", "portfolio"] as const;

export type UniverseSpec =
  | { source: "manual"; subject_refs: ReadonlyArray<SubjectRef> }
  | { source: "screen"; screen_id: string }
  | { source: "watchlist"; watchlist_id: string }
  | { source: "portfolio"; portfolio_id: string };

export class UniverseValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UniverseValidationError";
  }
}

export type UniverseResolverDeps = {
  resolveScreen: (userId: string, screenId: string) => Promise<ReadonlyArray<SubjectRef>>;
  resolveWatchlist: (userId: string, watchlistId: string) => Promise<ReadonlyArray<SubjectRef>>;
  resolvePortfolio: (userId: string, portfolioId: string) => Promise<ReadonlyArray<SubjectRef>>;
};

function requireUuid(value: unknown, field: string): void {
  if (!isUuid(value)) {
    throw new UniverseValidationError(`universe_spec.${field} must be a uuid`);
  }
}

function validateUniverseSpec(value: unknown): asserts value is UniverseSpec {
  if (typeof value !== "object" || value === null) {
    throw new UniverseValidationError("'universe_spec' is required");
  }
  const spec = value as { source?: unknown } & Record<string, unknown>;
  if (typeof spec.source !== "string" || !(UNIVERSE_SOURCES as readonly string[]).includes(spec.source)) {
    throw new UniverseValidationError(`'universe_spec.source' must be one of: ${UNIVERSE_SOURCES.join(", ")}`);
  }
  switch (spec.source as UniverseSpec["source"]) {
    case "manual": {
      if (!Array.isArray(spec.subject_refs)) {
        throw new UniverseValidationError("manual universe requires a subject_refs array");
      }
      for (const ref of spec.subject_refs) {
        if (!isSubjectRef(ref)) {
          throw new UniverseValidationError("manual universe contains an invalid subject_ref");
        }
      }
      return;
    }
    case "screen":
      return requireUuid(spec.screen_id, "screen_id");
    case "watchlist":
      return requireUuid(spec.watchlist_id, "watchlist_id");
    case "portfolio":
      return requireUuid(spec.portfolio_id, "portfolio_id");
  }
}

export async function resolveUniverse(
  deps: UniverseResolverDeps,
  userId: string,
  spec: UniverseSpec,
): Promise<ReadonlyArray<SubjectRef>> {
  validateUniverseSpec(spec);
  switch (spec.source) {
    case "manual":
      return spec.subject_refs;
    case "screen":
      return deps.resolveScreen(userId, spec.screen_id);
    case "watchlist":
      return deps.resolveWatchlist(userId, spec.watchlist_id);
    case "portfolio":
      return deps.resolvePortfolio(userId, spec.portfolio_id);
    default: {
      const _exhaustive: never = spec;
      throw new UniverseValidationError(`unknown universe source: ${(_exhaustive as UniverseSpec).source}`);
    }
  }
}
