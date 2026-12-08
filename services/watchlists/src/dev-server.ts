import type { Server } from "node:http";
import { Pool } from "pg";
import { logPoolErrors } from "../../shared/src/pool-client.ts";
import { createWatchlistsServer } from "./http.ts";

// The watchlists dev server, unlistened, so it can run alone (dev.ts) or inside the
// one-process dev app (services/app, #122).
// A shared pool (services/app) is its caller's to end.
export async function buildWatchlistsDevServer(
  env: NodeJS.ProcessEnv = process.env,
  shared?: Pool,
): Promise<{ server: Server; close: () => Promise<void> }> {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for watchlists dev server");
  }

  const pool = shared ?? logPoolErrors(new Pool({ connectionString: databaseUrl }));
  return { server: createWatchlistsServer(pool), close: async () => { if (!shared) await pool.end(); } };
}
