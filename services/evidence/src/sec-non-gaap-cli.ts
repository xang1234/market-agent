// Read the non-GAAP reconciliations of stored earnings releases
// (sec-non-gaap-reconciliations.ts) from their stored bytes, with no model
// call. With SEC_EDGAR_USER_AGENT set, a release stored without its bytes, as
// a chat turn stores one (#860), is read from EDGAR's copy; without it, such a
// release is counted "without stored bytes" and no SEC request is made.
//
//   DATABASE_URL=... [S3_*=...] [SEC_EDGAR_USER_AGENT=...] npm run extract:non-gaap [-- --reread]
//
// Idempotent: each release read keeps its row, so a rerun reads only new ones.
// --reread deletes rows whose source is available (all rows with
// SEC_EDGAR_USER_AGENT set; only stored-bytes rows without it) so a reader fix
// reaches releases read before it without wiping EDGAR-fetched rows. Exits
// non-zero when any release failed, so it is read again next run.
import { parseArgs } from "node:util";
import { Pool } from "pg";
import { logPoolErrors } from "../../shared/src/pool-client.ts";
import { createEvidenceStoreRuntime } from "./evidence-cli-runtime.ts";
import { SecEdgarClient } from "./sec-edgar.ts";
import { clearReconciliationsForReread, runReconciliationDrain } from "./sec-non-gaap-reconciliations.ts";

async function main(): Promise<void> {
  const { values: flags } = parseArgs({ options: { reread: { type: "boolean" } } });
  const secClient = process.env.SEC_EDGAR_USER_AGENT?.trim() ? SecEdgarClient.fromEnv() : undefined;
  // Standalone DEV_PROFILE=chat databases have no S3/MinIO; allow running with
  // SEC_EDGAR_USER_AGENT alone when S3_BUCKET and S3_REGION are both omitted.
  const hasS3 = Boolean(process.env.S3_BUCKET || process.env.S3_REGION);
  const { db, objectStore } = !hasS3 && secClient
    ? (() => {
        const databaseUrl = process.env.DATABASE_URL;
        if (!databaseUrl) throw new Error("DATABASE_URL is required");
        const pool = new Pool({ connectionString: databaseUrl });
        logPoolErrors(pool);
        return { db: pool, objectStore: null };
      })()
    : createEvidenceStoreRuntime();
  try {
    if (flags.reread) {
      const cleared = await clearReconciliationsForReread(db, { includeEphemeral: Boolean(secClient) });
      console.log(`reread: ${cleared} releases to read again`);
    }
    const result = await runReconciliationDrain({ db, objectStore, secClient }, {
      onRelease: (candidate, outcome) => {
        const name = candidate.accession ?? candidate.documentId;
        if (typeof outcome === "object") console.error(`${name}: failed:`, outcome.error instanceof Error ? outcome.error.message : outcome.error);
        else console.log(`${name}: ${outcome}`);
      },
    });
    console.log(`done: ${result.read} read, ${result.undated} undated, ${result.no_bytes} without stored bytes, ${result.noop} already read, ${result.failed} failed`);
    if (result.failed > 0) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
