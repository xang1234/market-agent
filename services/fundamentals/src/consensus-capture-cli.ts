// Capture Finviz analyst consensus for the day into consensus_captures
// (captureConsensus). Dev only: it reads Finviz through the dev-providers sidecar.
//
//   DATABASE_URL=... DEV_PROVIDERS_BASE_URL=http://127.0.0.1:4336 \
//     npm run capture:consensus [-- --tickers AAPL,MSFT,COST]
//
// With no tickers, captures every issuer with an active US common stock or ADR
// listing. A ticker that two issuers list, or an issuer with more than one active
// US listing, is a failure and is never fetched. One Finviz request per issuer,
// in turn, at least FINVIZ_PACE_MS apart. A rerun the same UTC day inserts nothing. Exits 2 when Finviz refuses
// a request (403 or 429) and stops there, keeping what it wrote; exits 1 when
// any ticker failed otherwise.

import { parseArgs } from "node:util";
import { Pool } from "pg";
import { logPoolErrors } from "../../shared/src/pool-client.ts";
import { captureConsensus, captureExitCode, type ConsensusSidecar } from "./consensus-capture.ts";
import { postSidecar } from "./dev-provider-sidecar.ts";

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const baseUrl = process.env.DEV_PROVIDERS_BASE_URL;
  if (!databaseUrl || !baseUrl) throw new Error("DATABASE_URL and DEV_PROVIDERS_BASE_URL are required");
  const { values } = parseArgs({ options: { tickers: { type: "string" } } });
  const tickers = values.tickers?.split(",").map((ticker) => ticker.trim().toUpperCase()).filter(Boolean) ?? null;
  const pool = logPoolErrors(new Pool({ connectionString: databaseUrl }));
  // The sidecar waits out finvizfinance's own retries (75s) before it answers.
  const sidecar: ConsensusSidecar = (listing) =>
    postSidecar({ baseUrl, path: "/fundamentals/finviz-consensus", body: listing, fetchImpl: fetch, timeoutMs: 90_000 });
  try {
    const outcome = await captureConsensus(pool, sidecar, {
      tickers,
      now: () => new Date(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      log: console,
    });
    console.log(`consensus capture: ${outcome.inserted} row(s) inserted, ${outcome.failures} ticker(s) failed${outcome.blocked ? ", stopped by Finviz" : ""}`);
    process.exitCode = captureExitCode(outcome);
  } finally {
    await pool.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
