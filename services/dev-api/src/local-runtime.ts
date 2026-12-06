import { Pool } from "pg";

import { loadEvidenceInspection } from "../../evidence/src/inspector.ts";
import { logPoolErrors } from "../../shared/src/pool-client.ts";
import type { DevApiServiceAdapterDeps } from "./http.ts";

let localPool: Pool | null = null;

export async function inspectEvidence(
  input: Parameters<NonNullable<DevApiServiceAdapterDeps["inspectEvidence"]>>[0],
) {
  return loadEvidenceInspection(pool(), {
    user_id: input.userId,
    snapshot_id: input.snapshotId,
    ref: input.ref,
  });
}

function pool(): Pool {
  if (localPool) return localPool;
  const databaseUrl = process.env.DEV_API_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for dev-api local runtime");
  }
  localPool = logPoolErrors(new Pool({ connectionString: databaseUrl }));
  return localPool;
}
