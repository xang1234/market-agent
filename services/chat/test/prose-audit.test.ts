// The prose audit on scripted attacks and controls, then on every saved cached-analyst answer
// in docs/eval-runs/research-quality/pairs, re-tagged over the golden dataset's dossier: each
// figure it flags there is in test/prose-audit-corpus.txt, so a rule that moves a reading
// shows in the PR diff (CLAUDE.md, "prose read by regex or keyword rules").
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { bootstrapDatabase, connectedClient, connectedPool, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { enumerateNumerals } from "../../financial-core/src/figure-numerals.ts";
import { resolveDossierCitations } from "../src/citation-resolver.ts";
import { buildTurnDossier, extendTurnDossier, renderDossierMarkdown, type DossierEntry, type TurnDossier } from "../src/dossier.ts";
import { loadIssuerEvents, loadRecentCatalysts, loadTurnDossier } from "../src/dossier-loaders.ts";
import { auditAnswerProse, knownFigures } from "../src/prose-audit.ts";
import { GOLDEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { AS_OF, companyRead, quarter, QUARTERS, YEARS, ytdChart, ytdCompany } from "./dossier-fixtures.ts";
import { GOLDEN_AS_OF, seedGoldenDataset } from "./golden/dataset.ts";

const UPDATE = process.env.UPDATE_READER_CORPUS === "1";

// ---------------------------------------------------------------------------
// Scripted attacks and controls on one synthetic company, NVDA

const NVDA = buildTurnDossier({
  as_of: "2026-09-01T00:00:00.000Z",
  companies: [companyRead([...QUARTERS, ...YEARS], { company: "NVDA", profile: { status: "ok", data: { ticker: "NVDA", legal_name: "NVIDIA Corp", cik: "1045810", sector: "Technology", industry: "Semiconductors", listing_id: null, exchange: "XNAS", listing_timezone: "America/New_York" } } as never })],
});
const entry = (test: (held: DossierEntry) => boolean) => {
  const found = [...NVDA.entries.values()].find(test);
  assert.ok(found);
  return found as Exclude<DossierEntry, { kind: "claim" }>;
};
const quarterRevenue = entry((held) => held.kind === "fact" && held.metric_key === "revenue" && held.binding.period_kind === "fiscal_q");
const yearRevenue = entry((held) => held.kind === "fact" && held.metric_key === "revenue" && held.binding.period_kind === "fiscal_y");
const dossierText = renderDossierMarkdown(NVDA);

const audit = (markdown: string, shown: ReadonlyArray<string> = []) => auditAnswerProse({
  markdown,
  dossier: NVDA,
  resolved: resolveDossierCitations(markdown, NVDA),
  known: knownFigures([dossierText, ...shown]),
});
const kinds = (markdown: string, shown?: ReadonlyArray<string>) => audit(markdown, shown).map((failure) => [failure.kind, failure.figure]);

test("a figure nothing the model read states, with no tag, fails; one the dossier states passes untagged", () => {
  assert.deepEqual(kinds(`Revenue was ${quarterRevenue.value_text} [${quarterRevenue.id}]. Revenue rose 999%.`), [["untagged_figure", "999%"]]);
  assert.deepEqual(kinds("Operating margin is 45%."), [["untagged_figure", "45%"]]);
  assert.deepEqual(kinds("Revenue was $91.3B."), [["untagged_figure", "$91.3B"]]);
  assert.deepEqual(kinds(`Revenue was ${quarterRevenue.value_text}, untagged but on file.`), []);
});

test("a scenario value no tool returned fails; the scenario's own inputs, from the question and the tool call, pass (#918)", () => {
  const asked = ["Run NVDA at 12% required return, 10% growth and a 20x exit.", JSON.stringify({ required_return: 0.12, growth_rates: [0.1], exit_multiples: [20] })];
  assert.deepEqual(kinds("At 12% required return, 10% growth and 20x exit the model gives $999.99 per share.", asked), [["untagged_figure", "$999.99"]]);
  // Digits inside UUIDs, SHA-256 hashes, SEC accessions, and URLs never whitelist a fabricated figure.
  const noisyIds = [
    ...asked,
    JSON.stringify({
      id: "call-12345678-1000-4123-8123-1000deadbeef",
      table_sha256: "26286bd73e961000deadbeef00001000abcdef1234567890abcdef1234567890",
      accession: "0001045810-26-001000",
      url: "https://www.sec.gov/Archives/edgar/data/1000/000104581026001000/index.htm",
    }),
  ];
  assert.deepEqual(kinds("At 12% required return, 10% growth and 20x exit the model gives $999.99 per share.", noisyIds), [["untagged_figure", "$999.99"]]);
  assert.deepEqual(kinds("At 12% required return, 10% growth and 20x exit the model gives $93.21 per share.", [...asked, `"value_per_share": "$93.21"`]), []);
  assert.deepEqual(kinds("At a 15% hurdle and a 25x exit, I would want more margin of safety."), [], "inputs the model assumes itself are labelled as inputs");
});

test("decision rules, falsifiers, hedges, dates and labels set no asserted figure", () => {
  for (const control of [
    "Choose NVDA if gross margin stays above 70% for two consecutive quarters.",
    "Buy below $150 or if operating margin exceeds 35%.",
    "**Bear falsifier:** gross margin falling back toward 60% without a one-off cause.",
    "Pass if the price needs growth well above 25% a year.",
    "Growth was roughly 58% in the quarter, about $60B of revenue.",
    "Form 4 filings, Item 2.02 of the 8-K, the 10-K and 13F holders over 365 days and 8 quarters, filed 2026-02-25.",
    "1. Revenue\n2. Margins",
  ]) assert.deepEqual(kinds(control), [], control);
});

test("a tag whose sentence gives its figure to another company fails, a dossier company or a bare ticker; the right company and a comparison pass (#915)", () => {
  const tag = `${quarterRevenue.value_text} [${quarterRevenue.id}]`;
  assert.deepEqual(kinds(`AMD's revenue was ${tag}.`), [["cross_company_tag", quarterRevenue.value_text]], "AMD is not in the dossier, and still not NVDA");
  assert.deepEqual(kinds(`NVDA's revenue was ${tag}.`), []);
  assert.deepEqual(kinds(`AMD trails badly: NVDA's revenue was ${tag}.`), []);
  assert.deepEqual(kinds(`Against AMD, revenue of ${tag} leads.`), []);
  assert.deepEqual(kinds(`TTM FCF and GAAP EPS aside, the YTD figure for revenue was ${tag}.`).filter(([kind]) => kind === "cross_company_tag"), [], "acronyms name no company");
});

test("a quarter's figure called trailing or annual fails, as a full year's called a quarter's does; a quarter named after the cue passes", () => {
  const quarterTag = `${quarterRevenue.value_text} [${quarterRevenue.id}]`;
  assert.deepEqual(kinds(`NVDA trailing revenue was ${quarterTag}.`), [["period_kind_mismatch", quarterRevenue.value_text]]);
  assert.deepEqual(kinds(`- **Trailing four quarters (my sums of the quarterly figures).** Revenue is about ${quarterTag}.`), [["period_kind_mismatch", quarterRevenue.value_text]], "the AAPL slip from 2026-12-06-investor-v1-medium.md");
  assert.deepEqual(kinds(`Full-year revenue was ${quarterTag}.`), [["period_kind_mismatch", quarterRevenue.value_text]]);
  assert.deepEqual(kinds(`Over the trailing four quarters growth held up, and Q2 FY2027 revenue was ${quarterTag}.`), []);
  assert.deepEqual(kinds(`Q2 of FY2027 revenue was ${quarterTag}.`), [], "a fiscal-year label names the quarter's year");
  assert.deepEqual(kinds(`Q4 revenue was ${yearRevenue.value_text} [${yearRevenue.id}].`), [["period_kind_mismatch", yearRevenue.value_text]]);
  assert.deepEqual(kinds(`FY2026 revenue was ${yearRevenue.value_text} [${yearRevenue.id}].`), []);
});

test("the #915 reproduction fails on its company, its period and its untagged figure", () => {
  assert.deepEqual(kinds(`AMD trailing net income was ${quarterRevenue.value_text} [${quarterRevenue.id}]. Revenue rose 999%.`), [
    ["untagged_figure", "999%"],
    ["cross_company_tag", quarterRevenue.value_text],
    ["period_kind_mismatch", quarterRevenue.value_text],
  ]);
});

test("a figure beside a tag the dossier does not hold fails; minor rounding passes, material same-unit drift and unit changes fail", () => {
  const grossMargin = entry((held) => held.kind === "derived" && held.label === "Gross margin" && held.period === quarterRevenue.period);
  assert.deepEqual(kinds("Revenue was $62.1B [F999]."), [["unknown_tag", "$62.1B"]]);
  assert.deepEqual(kinds("Revenue was $91.3B [F999]. Net income was $91.3B."), [["unknown_tag", "$91.3B"], ["untagged_figure", "$91.3B"]], "an unknown tag does not suppress a separate untagged occurrence of the same number");
  assert.deepEqual(kinds("Revenue was strong [F999]."), [], "a dropped tag with no figure before it states nothing");
  assert.deepEqual(kinds(`Revenue was $62.5B [${quarterRevenue.id}].`), [], "a tiny rounding slip is fixed in place without failing audit");
  const truncated = `${(Math.trunc(Number(grossMargin.numeric_value) * 10) / 10).toFixed(1)}%`;
  assert.deepEqual(kinds(`Gross margin was ${truncated} [${grossMargin.id}].`), [], "a slip of one unit in the last printed decimal passes");
  const offByHalfPoint = `${(Math.trunc(Number(grossMargin.numeric_value) * 10) / 10 + 0.5).toFixed(1)}%`;
  assert.deepEqual(kinds(`Gross margin was ${offByHalfPoint} [${grossMargin.id}].`), [["material_figure_mismatch", offByHalfPoint]], "past one unit of its last printed decimal, a percent drifts materially");
  assert.deepEqual(kinds(`Revenue was $71.4B [${quarterRevenue.id}].`), [["material_figure_mismatch", "$71.4B"]], "a >5% same-unit error fails audit so repair fixes the prose");
  assert.deepEqual(kinds(`Rapid 45% gross margin [${grossMargin.id}].`), [["material_figure_mismatch", "45%"]], "a same-unit percent error fails audit");
  assert.deepEqual(kinds(`Revenue was -$62.1B [${quarterRevenue.id}].`), [], "a figure that differs only in sign states the same size; the chip shows the sign");
  assert.deepEqual(kinds(`Revenue was 71.4% [${quarterRevenue.id}].`), [["unit_changed", "71.4%"]]);
});

test("single-company compound sentences with 'and' or ',' keep company ownership, while explicit comparisons and second companies reset it", () => {
  const amdQuarters = quarter("2026-06-27", 2026, "Q2", { revenue: "7500000000", gross_profit: "3900000000", operating_income: "1365000000" })
    .map((row) => ({ ...row, fact_id: randomUUID() }));
  const amd = companyRead(amdQuarters, {
    issuer_id: "b2222222-2222-4222-8222-222222222222",
    company: "AMD",
    profile: { status: "ok", data: { ticker: "AMD", legal_name: "Advanced Micro Devices", cik: "2488", sector: "Technology", industry: "Semiconductors", listing_id: null, exchange: "XNAS", listing_timezone: "America/New_York" } } as never,
  });
  const nvdaRead = companyRead([...QUARTERS, ...YEARS], {
    company: "NVDA",
    profile: { status: "ok", data: { ticker: "NVDA", legal_name: "NVIDIA Corp", cik: "1045810", sector: "Technology", industry: "Semiconductors", listing_id: null, exchange: "XNAS", listing_timezone: "America/New_York" } } as never,
  });
  const both = buildTurnDossier({ as_of: "2026-09-01T00:00:00.000Z", companies: [nvdaRead, amd] });
  const findEntry = (company: string, label: string) => {
    const found = [...both.entries.values()].find((held) => held.kind !== "claim" && held.company === company && held.label === label);
    assert.ok(found && found.kind !== "claim");
    return found;
  };
  const nvdaRev = findEntry("NVDA", "Revenue");
  const nvdaGm = findEntry("NVDA", "Gross margin");
  const amdOm = findEntry("AMD", "Operating margin");
  const amdRev = findEntry("AMD", "Revenue");
  const bothKnown = knownFigures([renderDossierMarkdown(both)]);
  const bothKinds = (markdown: string) => auditAnswerProse({ markdown, dossier: both, resolved: resolveDossierCitations(markdown, both), known: bothKnown }).map((failure) => [failure.kind, failure.figure]);

  assert.deepEqual(
    bothKinds(`NVDA's revenue was ${nvdaRev.value_text} [${nvdaRev.id}] and operating margin was ${amdOm.value_text} [${amdOm.id}].`),
    [["cross_company_tag", amdOm.value_text]],
    "plain 'and' without a second company keeps NVDA as owner",
  );
  assert.deepEqual(
    bothKinds(`NVDA reported revenue of ${nvdaRev.value_text} [${nvdaRev.id}], gross margin of ${nvdaGm.value_text} [${nvdaGm.id}], and operating margin of ${amdOm.value_text} [${amdOm.id}].`),
    [["cross_company_tag", amdOm.value_text]],
    "commas and 'and' in a single-company sentence keep NVDA as owner",
  );
  assert.deepEqual(
    bothKinds(`NVDA's revenue was ${nvdaRev.value_text} [${nvdaRev.id}] and AMD's operating margin was ${amdOm.value_text} [${amdOm.id}].`),
    [],
    "naming a second company transfers ownership to it",
  );
  for (const comparison of [
    `NVDA's revenue was ${nvdaRev.value_text} [${nvdaRev.id}] vs ${amdRev.value_text} [${amdRev.id}].`,
    `NVDA's revenue was ${nvdaRev.value_text} [${nvdaRev.id}] compared to ${amdRev.value_text} [${amdRev.id}].`,
    `NVDA's revenue was ${nvdaRev.value_text} [${nvdaRev.id}], whereas operating margin was ${amdOm.value_text} [${amdOm.id}].`,
    `NVDA's revenue was ${nvdaRev.value_text} [${nvdaRev.id}], while operating margin was ${amdOm.value_text} [${amdOm.id}].`,
    `Against AMD, revenue of ${nvdaRev.value_text} [${nvdaRev.id}] leads.`,
    `NVDA and AMD posted revenue of ${nvdaRev.value_text} [${nvdaRev.id}] and ${amdRev.value_text} [${amdRev.id}].`,
    `Quarterly revenue was ${nvdaRev.value_text} [${nvdaRev.id}] for NVDA and ${amdRev.value_text} [${amdRev.id}] for AMD.`,
    `Its gross margin was ${nvdaGm.value_text} [${nvdaGm.id}], against AMD's ${amdOm.value_text} [${amdOm.id}] operating margin, and its revenue was ${nvdaRev.value_text} [${nvdaRev.id}].`,
  ]) {
    assert.deepEqual(bothKinds(comparison), [], comparison);
  }
  assert.deepEqual(
    bothKinds(`Quarterly revenue was ${nvdaRev.value_text} [${nvdaRev.id}] for NVDA and ${amdRev.value_text} [${amdRev.id}] for NVDA.`),
    [["cross_company_tag", amdRev.value_text]],
    "post-positioned owner catches a misattributed tag",
  );
});

test("bare tags, derived quarterly/annual figures, and two-company spreads are audited accurately", () => {
  // A bare tag without a preceding written figure still binds and is audited for company and period mismatches.
  assert.deepEqual(kinds(`AMD trailing net income was [${quarterRevenue.id}].`), [
    ["cross_company_tag", quarterRevenue.value_text],
    ["period_kind_mismatch", quarterRevenue.value_text],
  ]);

  // Derived quarterly/annual entries (e.g. quarterly free cash flow) also catch period mismatches.
  const quarterFcf = entry((held) => held.kind === "derived" && held.label === "Free cash flow" && /^Q[1-4] FY\d{4}$/u.test(held.period));
  assert.deepEqual(kinds(`NVDA trailing four-quarter FCF was ${quarterFcf.value_text} [${quarterFcf.id}].`), [
    ["period_kind_mismatch", quarterFcf.value_text],
  ]);

  // A comparison spread ("ACME vs PEER") belongs to either party, not to an unrelated third company.
  const [acme, peer] = ["e6666666-6666-4666-8666-666666666666", "e7777777-7777-4777-8777-777777777777"];
  const chart = ytdChart([acme, peer].map((series_ref) => ({ series_ref, baseline_date: "2025-12-31", end_date: "2026-08-31", adjustment_basis: "split_adjusted" })));
  const comparison = buildTurnDossier({ as_of: AS_OF, companies: [ytdCompany("ACME", acme, "12.5", [chart]), ytdCompany("PEER", peer, "5", [])] });
  const spread = [...comparison.entries.values()].find((held) => held.kind === "derived" && held.label.startsWith("YTD return spread"))!;
  const cmpKnown = knownFigures([renderDossierMarkdown(comparison)]);
  const cmpKinds = (markdown: string) => auditAnswerProse({ markdown, dossier: comparison, resolved: resolveDossierCitations(markdown, comparison), known: cmpKnown }).map((failure) => [failure.kind, failure.figure]);
  assert.deepEqual(cmpKinds(`ACME leads PEER by 7.50 pp [${spread.id}] this year.`), []);
  assert.deepEqual(cmpKinds(`PEER lags ACME by 7.50 pp [${spread.id}] this year.`), []);
  assert.deepEqual(cmpKinds(`INTC's spread was 7.50 pp [${spread.id}] this year.`), [["cross_company_tag", "7.50 pp"]]);
});

// ---------------------------------------------------------------------------
// Every saved cached-analyst answer, re-tagged over the golden dataset

const PAIRS = join(import.meta.dirname, "..", "..", "..", "docs", "eval-runs", "research-quality", "pairs");
// Each pairing and which of its arms answered on cached-analyst.
const RUNS: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [["2026-12-06T105710", ["baseline", "candidate"]], ["2026-12-06T042407", ["candidate"]]];
const CORPUS = join(import.meta.dirname, "prose-audit-corpus.txt");
const TICKERS = ["NVDA", "AMD", "AAPL"] as const;

type Turn = Readonly<{ question: string; prose: string }>;
type Answer = Readonly<{ id: string; turns: ReadonlyArray<Turn>; cited: ReadonlyMap<string, Readonly<{ value: string | null; what: string }>> }>;

function savedAnswers(): Answer[] {
  return RUNS.flatMap(([run, arms]) => {
    const text = readFileSync(join(PAIRS, run, "pairs.md"), "utf8");
    const reveal = readFileSync(join(PAIRS, run, "reveal.md"), "utf8");
    const arm = new Map([...reveal.matchAll(/^\| ([a-z-]+) \| (baseline|candidate) \| (baseline|candidate) \| /gmu)].flatMap((row) => [[`${row[1]}:A`, row[2]!], [`${row[1]}:B`, row[3]!]]));
    return [...text.matchAll(/^## \d+\. (\S+)[^\n]*\n([\s\S]*?)(?=^## \d+\. |(?![\s\S]))/gmu)].flatMap(([, question, body]) =>
      [...body!.matchAll(/^### Answer ([AB])\n([\s\S]*?)(?=^### Answer |(?![\s\S]))/gmu)].flatMap(([, letter, answer]) => {
        if (!arms.includes(arm.get(`${question}:${letter}`)!)) return [];
        const [prose, list = ""] = answer!.split(/^_Cited:_$/mu);
        const cited = new Map([...list.matchAll(/^- \[(\d+)\] (?:\*\*([^*]+)\*\*: )?(.*)$/gmu)].map((row) => [row[1]!, { value: row[2] ?? null, what: row[3]! }]));
        const turns = prose!.split(/^\*\*Q:\*\* /mu).slice(1).map((turn) => {
          const [questionLine, ...rest] = turn.split("\n");
          return { question: questionLine!, prose: rest.join("\n").split(/^_Block sources:/mu)[0]!.trim() };
        });
        return [{ id: `${run} ${question} ${letter}`, turns, cited }];
      }));
  });
}

const valueOf = (text: string) => enumerateNumerals(text).find((numeral) => numeral.unit !== "date");

// The entry a rendered chip stood for: a series by its shown value, a fact by its value and
// period end, a claim by its text (a quote shows it in bold, an inline citation in its source).
function entryFor(dossier: TurnDossier, chip: Readonly<{ value: string | null; what: string }>): string | null {
  const entries = [...dossier.entries.values()];
  const quote = chip.value !== null && /\p{L}{3}/u.test(chip.value.replace(/[KMBT]|billion|million/gu, "")) ? chip.value : null;
  if (chip.value === null || quote !== null) {
    const text = quote ?? chip.what.slice(chip.what.indexOf(": ") + 2);
    return entries.find((held) => held.kind === "claim" && (held.text.startsWith(text) || text.startsWith(held.text)))?.id ?? null;
  }
  const written = valueOf(chip.value);
  if (!written) return null;
  const end = /to (\d{4}-\d{2}-\d{2})\)/u.exec(chip.what)?.[1];
  const kind = chip.what.startsWith("price series") ? "series" : "fact";
  const hits = entries.filter((held) => held.kind === kind && (held.kind === "series" || (held.kind === "fact" && held.period_end === end))
    && Math.abs(Math.abs(Number((held as { numeric_value: string }).numeric_value)) - Math.abs(written.value)) <= written.step / 2);
  return hits.length === 1 ? hits[0]!.id : null;
}

test("the audit flags no figure in a saved cached-analyst answer but those prose-audit-corpus.txt lists", { skip: !dockerAvailable(), timeout: 300_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "chat-prose-audit-corpus");
  const client = await connectedClient(t, databaseUrl);
  const user = randomUUID();
  await client.query(`insert into users (user_id, email) values ($1::uuid, 'corpus@chat.example.test')`, [user]);
  await seedGoldenDataset(client);
  const pool = await connectedPool(t, databaseUrl);
  const read = { as_of: GOLDEN_AS_OF, user_id: user };

  const lines: string[] = [];
  const timings: number[] = [];
  let unmapped = 0;
  let figures = 0;
  for (const answer of savedAnswers()) {
    const all = answer.turns.map((turn) => `${turn.question}\n${turn.prose}`).join("\n");
    const issuers = TICKERS.filter((ticker) => new RegExp(`\\b${ticker}\\b`, "u").test(all)).map((ticker) => GOLDEN_ISSUER_IDS[ticker]);
    let dossier = await loadTurnDossier(pool, { issuer_ids: issuers, ...read, snapshot_id: randomUUID(), frozen_prices: true });
    const results: string[] = [];
    for (const issuer of issuers) {
      const label = dossier.companies.find((company) => company.issuer_id === issuer)!.company;
      const recent = await loadRecentCatalysts(pool, { issuer_id: issuer, ...read });
      const claims = [...recent.claims, ...recent.events.flatMap((event) => event.claims), ...await loadIssuerEvents(pool, { issuer_id: issuer, ...read })];
      dossier = extendTurnDossier(dossier, { claims: claims.map((row) => ({ row, company: { issuer_id: issuer, label }, category: row.predicate })) }).dossier;
      results.push(JSON.stringify(recent));
    }
    const known = knownFigures([renderDossierMarkdown(dossier), ...results, ...answer.turns.map((turn) => turn.question)]);
    for (const [index, turn] of answer.turns.entries()) {
      const markdown = turn.prose.replace(/(?:\*\*([^*]+)\*\*)?\[(\d+)\]/gu, (chip, value: string | undefined, n: string) => {
        const cited = answer.cited.get(n);
        const id = cited ? entryFor(dossier, cited) : null;
        figures += 1;
        if (id === null) unmapped += 1;
        if (id === null) return value ?? "";
        // A quote is the claim's own text, which the writer gives as its tag alone.
        return id.startsWith("C") ? ` [${id}]` : `${value ?? ""} [${id}]`;
      });
      const started = performance.now();
      const failures = auditAnswerProse({ markdown, dossier, resolved: resolveDossierCitations(markdown, dossier), known });
      timings.push(performance.now() - started);
      for (const failure of failures) lines.push(`${answer.id} turn ${index + 1} | ${failure.kind} | ${failure.detail}`);
    }
  }
  const sorted = [...timings].sort((a, b) => a - b);
  t.diagnostic(`${timings.length} turns, ${figures} chips (${unmapped} not re-tagged), audit p50 ${sorted[Math.floor(sorted.length / 2)]!.toFixed(2)} ms, p99 ${sorted[Math.ceil(sorted.length * 0.99) - 1]!.toFixed(2)} ms`);
  const got = lines.sort();
  if (UPDATE) writeFileSync(CORPUS, ["# Each figure auditAnswerProse flags in a saved cached-analyst answer (prose-audit.test.ts). Every line is a real misstatement; a clean answer has none.", ...got].join("\n") + "\n");
  const want = readFileSync(CORPUS, "utf8").split("\n").filter((line) => line !== "" && !line.startsWith("#"));
  const [had, has] = [new Set(want), new Set(got)];
  const moved = [...want.filter((line) => !has.has(line)).map((line) => `- ${line}`), ...got.filter((line) => !had.has(line)).map((line) => `+ ${line}`)];
  assert.ok(moved.length === 0, ["prose-audit.ts reads the saved answers differently from test/prose-audit-corpus.txt (- expected, + now):", ...moved, "If the change is intended, run `npm run corpus:update` in services/chat and commit the file."].join("\n"));
  assert.ok(sorted.at(-1)! < 50, "the audit stays well inside a turn's budget");
});
