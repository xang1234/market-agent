import test from "node:test";
import assert from "node:assert/strict";
import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { companiesNamed, createCompanyNameDirectory, secCompanies } from "../src/company-names.ts";
import type { DiscoveredListing } from "../src/discovery.ts";
import { runSearchToSubjectFlow, type SearchToSubjectFlowResult } from "../src/flow.ts";

type Entry = [cik: number, ticker: string, title: string];

// SEC's own entries, largest first.
const LARGEST: Entry[] = [
  [1067983, "BRK-B", "BERKSHIRE HATHAWAY INC"],
  [19617, "JPM", "JPMORGAN CHASE & CO"],
  [909832, "COST", "COSTCO WHOLESALE CORP /NEW"],
  [4962, "AXP", "AMERICAN EXPRESS CO"],
  [97476, "TXN", "TEXAS INSTRUMENTS INC"],
  [1053507, "AMT", "AMERICAN TOWER CORP"],
  [27419, "TGT", "TARGET CORP"],
  [19617, "JPM-PC", "JPMORGAN CHASE & CO"],
  [1067983, "BRK-A", "BERKSHIRE HATHAWAY INC"],
];
// Entries past SEC's 500 largest.
const SMALLER: Entry[] = [
  [1811074, "TPL", "Texas Pacific Land Corp"],
  [1575965, "GLPI", "Gaming & Leisure Properties, Inc."],
  [104889, "GHC", "Graham Holdings Co"],
  [716314, "GHM", "GRAHAM CORP"],
  [1419275, "DTST", "Data Storage Corp"],
  [351998, "DAIO", "DATA I/O CORP"],
  [1621199, "CBDY", "Target Group Inc."],
];

function companyTickersJson(): Record<string, { cik_str: number; ticker: string; title: string }> {
  const filler: Entry[] = Array.from({ length: 500 }, (_, index) => [7_000_000 + index, `ZZ${index}`, `Registrant ${index} Inc`]);
  return Object.fromEntries([...LARGEST, ...filler, ...SMALLER].map(([cik_str, ticker, title], index) => [index, { cik_str, ticker, title }]));
}

const companies = secCompanies(companyTickersJson());
const tickersNamed = (name: string) => companiesNamed(companies, name).map((company) => company.ticker);

test("SEC's list is read one company per CIK, at its first ticker and SEC's rank", () => {
  const [berkshire, jpmorgan, costco] = companies;
  assert.deepEqual(berkshire, { cik: "1067983", ticker: "BRK.B", title: "BERKSHIRE HATHAWAY INC", rank: 0 });
  assert.deepEqual(jpmorgan, { cik: "19617", ticker: "JPM", title: "JPMORGAN CHASE & CO", rank: 1 });
  assert.equal(costco?.title, "COSTCO WHOLESALE CORP", "without the suffix SEC files it under");
  assert.equal(companies.length, LARGEST.length - 2 + 500 + SMALLER.length);
  assert.deepEqual(
    secCompanies({ 0: { cik_str: { token: "0000320193" }, ticker: "AAPL", title: "Apple Inc." }, 1: { cik_str: null, ticker: "X", title: "X" }, 2: null }),
    [{ cik: "320193", ticker: "AAPL", title: "Apple Inc.", rank: 0 }],
    "a lossless parse's numeric token, and malformed entries skipped",
  );
  assert.throws(() => secCompanies(null));
});

test("a name names the companies going by it, or the one large company its words start (#852)", () => {
  assert.deepEqual(tickersNamed("Costco"), ["COST"]);
  assert.deepEqual(tickersNamed("JPMorgan"), ["JPM"]);
  assert.deepEqual(tickersNamed("JPMorgan Chase"), ["JPM"]);
  assert.deepEqual(tickersNamed("Texas Instruments"), ["TXN"]);
  assert.deepEqual(tickersNamed("Berkshire Hathaway"), ["BRK.B"]);
  assert.deepEqual(tickersNamed("Target"), ["TGT"], "of two going by it, the one among SEC's largest");
  assert.deepEqual(tickersNamed("Graham"), ["GHC", "GHM"], "two going by it, neither among the largest");
  for (const words of ["American", "Texas", "Data", "Gaming", "Data Center", "Revenue", "Costco Holdings", "Cost"]) {
    assert.deepEqual(tickersNamed(words), [], `${words} names no company`);
  }
});

test("SEC's list loads once for every lookup, and a failed load is retried", async () => {
  let loads = 0;
  const failing = createCompanyNameDirectory(async () => {
    loads += 1;
    if (loads === 1) throw new Error("SEC unavailable");
    return companyTickersJson();
  });
  await assert.rejects(failing("Costco"), /SEC unavailable/);
  const [costco, jpmorgan] = await Promise.all([failing("Costco"), failing("JPMorgan")]);
  assert.deepEqual([costco.map((c) => c.ticker), jpmorgan.map((c) => c.ticker)], [["COST"], ["JPM"]]);
  await failing("Texas Instruments");
  assert.equal(loads, 2);
});

function listing(ticker: string, legalName: string, cik?: string): DiscoveredListing {
  return {
    ticker, legal_name: legalName, market: "stocks", active: true, mic: "XNAS",
    trading_currency: "USD", timezone: "America/New_York", asset_type: "common_stock",
    ...(cik ? { cik } : {}),
  };
}

const outcomeOf = (result: SearchToSubjectFlowResult) => ({
  status: result.status,
  tickers: result.status === "hydrated"
    ? [result.handoff.display_labels.ticker]
    : result.status === "needs_choice" ? result.candidates.map((candidate) => candidate.display_name.split(" ")[0]) : [],
});

test("a company named on an empty database is found in SEC's list and stored by its ticker (#852)", { timeout: 120000 }, async (t) => {
  if (!dockerAvailable()) return t.skip("Docker is required for name discovery coverage");
  const { databaseUrl } = await bootstrapDatabase(t, "cold-company-names");
  const client = await connectedClient(t, databaseUrl);
  // Polygon gives a CIK; Nasdaq Trader (as for JPM here) gives none.
  const provided: Record<string, DiscoveredListing> = {
    COST: listing("COST", "Costco Wholesale Corp", "0000909832"),
    JPM: listing("JPM", "JPMorgan Chase & Co."),
    TXN: listing("TXN", "Texas Instruments Inc", "97476"),
    GHC: listing("GHC", "Graham Holdings Co", "104889"),
    GHM: listing("GHM", "Graham Corp", "716314"),
    TGT: listing("TGT", "Target Hospitality Corp", "1712189"),
  };
  const discovered: string[] = [];
  let loads = 0;
  const options = {
    tickerDiscoveryProvider: {
      discoverTicker: async (ticker: string) => {
        discovered.push(ticker);
        return provided[ticker] ? [provided[ticker]] : [];
      },
    },
    companyNames: createCompanyNameDirectory(async () => {
      loads += 1;
      return companyTickersJson();
    }),
    discoveryAttempts: new Map<string, number>(),
    now: () => 1_000_000,
  };
  const resolve = async (text: string, exactOnly?: true) =>
    outcomeOf(await runSearchToSubjectFlow(client, { text, ...(exactOnly ? { exactOnly } : {}) }, options));

  assert.deepEqual(await resolve("Costco", true), { status: "not_found", tickers: [] }, "a chat message's own words never reach SEC's list");
  assert.deepEqual(await resolve("Costco"), { status: "hydrated", tickers: ["COST"] });
  assert.deepEqual(await resolve("JPMorgan"), { status: "hydrated", tickers: ["JPM"] });
  assert.deepEqual(await resolve("Texas Instruments"), { status: "hydrated", tickers: ["TXN"] });
  assert.deepEqual(await resolve("Graham"), { status: "needs_choice", tickers: ["GHC", "GHM"] });
  assert.deepEqual(await resolve("Target"), { status: "not_found", tickers: [] }, "a listing under another CIK is another company");
  for (const words of ["American", "Texas", "Gaming", "Data Center", "Revenue"]) {
    assert.deepEqual(await resolve(words), { status: "not_found", tickers: [] }, words);
  }
  assert.deepEqual(
    discovered.filter((ticker) => companies.some((company) => company.ticker === ticker)),
    ["COST", "JPM", "TXN", "GHC", "GHM", "TGT"],
    "no discovery for a company a name does not name",
  );

  const { rows } = await client.query<{ ticker: string; mic: string; trading_currency: string; timezone: string; cik: string | null; legal_name: string }>(
    `select l.ticker, l.mic, l.trading_currency, l.timezone, iss.cik, iss.legal_name
       from listings l join instruments i using (instrument_id) join issuers iss using (issuer_id)
      order by l.ticker`,
  );
  assert.deepEqual(rows, [
    { ticker: "COST", mic: "XNAS", trading_currency: "USD", timezone: "America/New_York", cik: "909832", legal_name: "Costco Wholesale Corp" },
    { ticker: "GHC", mic: "XNAS", trading_currency: "USD", timezone: "America/New_York", cik: "104889", legal_name: "Graham Holdings Co" },
    { ticker: "GHM", mic: "XNAS", trading_currency: "USD", timezone: "America/New_York", cik: "716314", legal_name: "Graham Corp" },
    { ticker: "JPM", mic: "XNAS", trading_currency: "USD", timezone: "America/New_York", cik: "19617", legal_name: "JPMorgan Chase & Co." },
    { ticker: "TXN", mic: "XNAS", trading_currency: "USD", timezone: "America/New_York", cik: "97476", legal_name: "Texas Instruments Inc" },
  ], "each with the provider's venue and SEC's CIK, and nothing for Target");

  const before = discovered.length;
  assert.deepEqual(await resolve("Costco"), { status: "hydrated", tickers: ["COST"] }, "asked again, it is on file");
  assert.equal(discovered.length, before, "no discovery for a ticker on file");
  assert.equal(loads, 1, "one SEC download for every name");
});
