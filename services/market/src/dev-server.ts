import type { Server } from "node:http";
import { createMarketServer } from "./http.ts";
import { refreshListingSplits } from "./split-repository.ts";
import { createMarketStackFromEnv } from "./stack.ts";

// The market dev server, unlistened, so it can run alone (dev.ts) or inside the
// one-process dev app (services/app, #122).
export async function buildMarketDevServer(
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ server: Server; close: () => Promise<void> }> {
  const { pool, listings, adapter, polygonFetcher } = createMarketStackFromEnv(env);
  const server = createMarketServer({
    adapter,
    listings,
    db: pool,
    // The quote's Polygon client and pacing refresh a stale split history.
    refreshSplits: polygonFetcher ? (listing, at) => refreshListingSplits(pool, polygonFetcher, listing, at) : undefined,
  });
  return { server, close: () => pool.end() };
}
