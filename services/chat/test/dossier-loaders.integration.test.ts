import assert from "node:assert/strict";
import test from "node:test";

import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { loadIssuerConsensus } from "../src/dossier-loaders.ts";
import { buildTurnDossier, renderDossierMarkdown } from "../src/dossier.ts";
import { companyRead } from "./dossier-fixtures.ts";
import { GOLDEN_COMPANIES, seedGoldenDataset } from "./golden/dataset.ts";

const NVDA = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!;
const FINVIZ = "00000000-0000-4000-a000-000000000015";
const USER = "7a000000-0000-4000-8000-000000000011";
const OTHER_USER = "7a000000-0000-4000-8000-000000000012";
const AS_OF = "2026-09-01T00:00:00.000Z";

test("consensus captures are read back 107 days from the cutoff, retrieved by it and visible to the user, and none when the latest is over 7 days old", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for consensus history coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-consensus-history");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  for (const [id, email] of [[USER, "consensus@chat.example.test"], [OTHER_USER, "other-consensus@chat.example.test"]]) {
    await client.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  const { rows: [{ source_id: privateSource }] } = await client.query<{ source_id: string }>(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
     values ('finviz_dev_consensus', 'reference_data', 'https://finviz.com/private', 'tertiary', 'free_dev', '2026-01-01T00:00:00Z', $1::uuid) returning source_id::text`,
    [OTHER_USER],
  );
  const capture = (day: string, value: string, retrievedAt = `${day}T21:00:00.000Z`, source = FINVIZ) => client.query(
    `insert into consensus_captures (issuer_id, listing_id, source_id, captured_on, retrieved_at, field_key, raw_label, raw_value, value, unit)
     values ($1::uuid, $2::uuid, $3::uuid, $4::date, $5::timestamptz, 'eps_growth_next_5y', 'EPS next 5Y', $6 || '%', $6::numeric, 'percent')`,
    [NVDA.issuer_id, NVDA.listing_id, source, day, retrievedAt, value],
  );
  await capture("2026-08-28", "25.5");
  await capture("2026-07-27", "22");
  await capture("2026-05-30", "20");
  // Before the window, after the cutoff, retrieved after the cutoff, and another user's.
  await capture("2026-05-16", "10");
  await capture("2026-09-03", "99");
  await capture("2026-08-30", "98", "2026-09-02T00:00:00.000Z");
  await capture("2026-08-31", "97", "2026-08-31T21:00:00.000Z", privateSource);

  const read = (asOf: string) => loadIssuerConsensus(client as unknown as QueryExecutor, { issuer_id: NVDA.issuer_id, as_of: asOf, user_id: USER });
  const rows = await read(AS_OF);
  assert.deepEqual(rows.map((row) => [row.captured_on, row.raw_value]), [["2026-08-28", "25.5%"], ["2026-07-27", "22%"], ["2026-05-30", "20%"]]);
  const markdown = renderDossierMarkdown(buildTurnDossier({ as_of: AS_OF, companies: [companyRead([], { consensus: { status: "ok", data: rows } })] }));
  assert.match(markdown, /- Analyst consensus: EPS next 5Y, captured 2026-08-28: 25\.50% \[D1\]; 30-day change since 2026-07-27: 3\.50 pp \[D2\]; 90-day change since 2026-05-30: 5\.50 pp \[D3\]\n- No 60-day change: no capture on file from 2026-06-19 to 2026-06-29\.\n/u);
  // Seventeen days after the latest capture, consensus is not current, so no history is read as it.
  assert.deepEqual(await read("2026-09-20T00:00:00.000Z"), []);
});
