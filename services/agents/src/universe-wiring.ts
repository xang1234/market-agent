import type { SubjectRef } from "../../shared/src/subject-ref.ts";
import { PortfolioNotFoundError, getPortfolio, listHoldings } from "../../portfolio/src/queries.ts";
import type { ScreenSubject } from "../../screener/src/screen-subject.ts";
import type { QueryExecutor } from "./agent-repo.ts";
import { UniverseValidationError } from "./universe.ts";

export type ScreenResolverPorts = {
  find: (screenId: string) => Promise<ScreenSubject | null>;
  execute: (screen: ScreenSubject) => Promise<{ rows: ReadonlyArray<{ subject_ref: SubjectRef }> }>;
};

export async function resolveScreenWith(
  ports: ScreenResolverPorts,
  userId: string,
  screenId: string,
): Promise<ReadonlyArray<SubjectRef>> {
  const screen = await ports.find(screenId);
  if (!screen || screen.user_id !== userId) {
    throw new UniverseValidationError("screen not found or not accessible");
  }
  const result = await ports.execute(screen);
  return result.rows.map((r) => ({ kind: r.subject_ref.kind, id: r.subject_ref.id }));
}

export async function resolvePortfolio(
  db: QueryExecutor,
  userId: string,
  portfolioId: string,
): Promise<ReadonlyArray<SubjectRef>> {
  try {
    await getPortfolio(db, userId, portfolioId);
  } catch (error) {
    if (error instanceof PortfolioNotFoundError) {
      throw new UniverseValidationError("portfolio not found or not accessible");
    }
    throw error;
  }
  const holdings = await listHoldings(db, portfolioId);
  return holdings.map((h) => h.subject_ref);
}
