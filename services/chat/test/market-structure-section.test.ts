import assert from "node:assert/strict";
import test from "node:test";

import { buildTurnDossier, renderDossierMarkdown, type DerivedEntry } from "../src/dossier.ts";
import type { MarketBarsRead } from "../src/market-structure-section.ts";
import { AS_OF, companyRead, ok } from "./dossier-fixtures.ts";
import { marketBars, SPY_SOURCE, TARGET_SOURCE, weekdays } from "./market-structure-fixtures.ts";

const DATES = weekdays("2025-06-02", "2026-08-31");

function built(read: MarketBarsRead) {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([], { market_bars: ok(read) })] });
  const markdown = renderDossierMarkdown(dossier);
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.startsWith("### Market structure"));
  assert.notEqual(start, -1, markdown);
  return { dossier, company: dossier.companies[0]!, section: lines.slice(start, lines.indexOf("", start)), entry: (id: string) => dossier.entries.get(id) as DerivedEntry };
}

test("every figure is a derived entry on the bars' source dated by their last session, and beta rests on SPY's bars too", () => {
  const { company, section, entry } = built(marketBars(DATES, DATES));
  assert.equal(company.market_structure.status, "ok");
  const data = company.market_structure.data;
  assert.equal(data.as_of_date, "2026-08-31");
  const figures = [data.liquidity.adv_20d, data.liquidity.adv_60d, data.liquidity.days_to_exit, data.volatility.vol_20d, data.volatility.vol_60d, data.volatility.vol_252d, data.range_52w.high, data.range_52w.low, data.range_52w.drawdown];
  const ids = figures.map((figure) => (figure.kind === "value" ? figure.id : assert.fail(`declined: ${figure.text}`)));
  for (const id of ids) {
    assert.deepEqual(entry(id).source_ids, [TARGET_SOURCE]);
    assert.equal(entry(id).period_end, "2026-08-31");
    assert.deepEqual(entry(id).operand_fact_ids, []);
  }
  // A million shares a session at the last 20 closes; $50M at 10% of that.
  const adv = Number(entry(ids[0]!).numeric_value);
  assert.ok(Math.abs(Number(entry(ids[2]!).numeric_value) - 50_000_000 / (adv * 0.1)) < 1e-6);
  assert.ok(data.beta.beta.kind === "value" && data.beta.r_squared.kind === "value");
  const beta = entry(data.beta.beta.id);
  assert.ok(Math.abs(Number(beta.numeric_value) - 2) < 1e-6, `beta ${beta.numeric_value}`);
  assert.deepEqual(beta.source_ids, [TARGET_SOURCE, SPY_SOURCE]);
  assert.equal(beta.period, `252 daily return pairs, ${DATES.at(-253)} to 2026-08-31`);
  assert.ok(Math.abs(Number(entry(data.beta.r_squared.id).numeric_value) - 1) < 1e-6);
  assert.match(section[1]!, /^- Liquidity: 20-day ADV \$\d+\.\d\dM \[D\d+\]; 60-day ADV \$\d+\.\d\dM \[D\d+\]; sessions to exit \$50M at 10% of 20-day ADV \d+\.\d\d \[D\d+\]\.$/);
  assert.match(section[4]!, /^- Beta to SPY \(252 daily return pairs, .+\): beta 2\.00 \[D\d+\]; correlation 1\.00 \[D\d+\]; R² 1\.00 \[D\d+\]; beta-adjusted return -?\d+\.\d\d% \[D\d+\]\.$/);
});

test("with no SPY on file, beta is a sentence naming why, never a figure, and the rest still stands", () => {
  const { company, section, dossier } = built(marketBars(DATES, null));
  assert.ok(company.market_structure.status === "ok");
  const { beta } = company.market_structure.data;
  assert.deepEqual([beta.beta, beta.correlation, beta.r_squared, beta.excess_return].map((figure) => figure.kind), ["declined", "declined", "declined", "declined"]);
  assert.equal(section[4], "- Beta to SPY: not computed (benchmark not on file): no SPY listing is on file.");
  assert.ok(![...dossier.entries.values()].some((entry) => entry.kind === "derived" && /SPY/.test(entry.label)), "no SPY entry is issued");
  assert.match(section[1]!, /^- Liquidity: 20-day ADV \$/);
});

test("beta reads only sessions both traded, and too few shared sessions decline it by name", () => {
  // SPY on every other session: returns run between consecutive shared sessions.
  const alternate = DATES.filter((_, n) => n % 2 === 0);
  const { company, entry } = built(marketBars(DATES, alternate));
  assert.ok(company.market_structure.status === "ok" && company.market_structure.data.beta.beta.kind === "value");
  assert.equal(alternate.length, 163);
  assert.equal(entry(company.market_structure.data.beta.beta.id).period, `162 daily return pairs, ${alternate[0]} to ${alternate.at(-1)}`);

  // SPY's bars all fall on days the listing did not trade.
  const { company: apart, section } = built(marketBars(DATES.slice(0, 200), DATES.slice(200)));
  assert.ok(apart.market_structure.status === "ok" && apart.market_structure.data.beta.beta.kind === "declined");
  assert.equal(section[4], "- Beta to SPY: not computed (insufficient overlapping returns): beta needs 30 return pairs on shared sessions; got 0.");
});

test("too few bars decline each measure with its own sentence, and no bars read is no section", () => {
  const recent = DATES.slice(-25);
  const { section } = built(marketBars(recent, recent));
  assert.match(section[1]!, /^- Liquidity: 20-day ADV \$[\d.]+M \[D1\]; 60-day ADV not computed \(insufficient bars\): 60-day ADV needs 60 sessions; got 25; sessions to exit \$50M at 10% of 20-day ADV [\d.]+ \[D2\]\.$/);
  assert.match(section[2]!, /^- Realized volatility, annualized: 20-day [\d.]+% \[D3\]; 60-day not computed \(insufficient bars\): 60-day volatility needs 61 sessions; got 25; 252-day not computed \(insufficient bars\): 252-day volatility needs 253 sessions; got 25\.$/);
  assert.equal(section[3], "- 52-week range: not computed (insufficient bars): a 52-week range needs 252 sessions; got 25.");
  assert.equal(section[4], "- Beta to SPY: not computed (insufficient overlapping returns): beta needs 30 return pairs on shared sessions; got 24.");
  const none = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([], {})] });
  assert.equal(none.companies[0]!.market_structure.status, "not_on_file");
});

test("a non-USD listing's ADV is traded value in its own currency, and days to exit a dollar position says no FX rate is on file", () => {
  // 3,000 yen × 10M shares a session: 30B yen, about $200M, never "$30B" or 0.02 sessions to exit $50M.
  const read = marketBars(DATES, DATES);
  const yen = { ...read, target: { ...read.target, currency: "JPY", bars: read.target.bars.map((bar) => ({ ...bar, high: "3000", low: "3000", close: "3000", volume: "10000000" })) } };
  const { company, section, entry } = built(yen);
  assert.ok(company.market_structure.status === "ok");
  const { liquidity } = company.market_structure.data;
  assert.ok(liquidity.adv_20d.kind === "value");
  assert.equal(entry(liquidity.adv_20d.id).label, "20-day average daily traded value");
  assert.equal(entry(liquidity.adv_20d.id).value_text, "30.00B JPY");
  assert.deepEqual(liquidity.days_to_exit, {
    kind: "declined",
    text: "not computed (non usd listing): the listing trades in JPY and no JPY/USD rate is on file, so a $50M position cannot be sized against its ADV",
  });
  assert.match(section[1]!, /^- Liquidity: 20-day ADV 30\.00B JPY \[D\d+\]; 60-day ADV 30\.00B JPY \[D\d+\]; sessions to exit \$50M at 10% of 20-day ADV not computed \(non usd listing\): the listing trades in JPY and no JPY\/USD rate is on file, so a \$50M position cannot be sized against its ADV\.$/);
});
