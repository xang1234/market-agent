// The text readers read every input of a fixed corpus as test/reader-corpus
// expects (#767). A changed reading fails here until `npm run corpus:update`
// rewrites the expected file, so the PR diff shows every reading it moves.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import test from "node:test";

import { readFigure, type ReleaseMetric } from "../src/release-figures.ts";
import { extractNonGaapReconciliations, readTables } from "../src/reader/non-gaap-reconciliation-extractor.ts";
import { enumerateNumerals, statedFigures, type Numeral } from "../../financial-core/src/figure-numerals.ts";
import { diffRiskFactors, extractFootnoteTopics, type ParagraphDiff } from "../src/filing-text-search.ts";
import { tenKAnalystSections, tenKSections, tenQSections } from "../src/sec-10k-sections.ts";

const CORPUS = join(import.meta.dirname, "reader-corpus");
const UPDATE = process.env.UPDATE_READER_CORPUS === "1";

// The lines an expected file holds, written first under UPDATE.
function expected(file: string, header: string, lines: ReadonlyArray<string>): string[] {
  const path = join(CORPUS, file);
  const crash = lines.find((line) => line.includes(" -> THROW "));
  if (UPDATE && crash) throw new Error(`A reader throws on a corpus input, and a crash is never an expected reading. Fix it first:\n${crash}`);
  if (UPDATE) writeFileSync(path, [header, ...lines].join("\n") + "\n");
  return readFileSync(path, "utf8").split("\n").filter((line) => line !== "" && !line.startsWith("#"));
}

const FIX = "If the change is intended, run `npm run corpus:update` in services/evidence and commit the expected file, so the PR diff shows each reading it moves.";

// Every phrase a model could copy from a sentence: an amount with its sign,
// dollar sign and unit, as the #733 and #750 harnesses picked them.
const PHRASE = /(?:approximately )?\(?-?\$?\s?\(?\d[\d,]*(?:\.\d+)?\)?\s?(?:%|percent|basis points|bps|trillion|billion|million|thousand|tn|bn|mn)?\)?/gi;

// Each pick of phrases from each corpus sentence on both bases, and what
// readFigure stores for it. A pick it sends to review has no line.
function releaseFigureReadings(): string[] {
  const rows = readFileSync(join(CORPUS, "release-figure-sentences.tsv"), "utf8").split("\n").filter(Boolean);
  const lines: string[] = [];
  for (const row of rows) {
    const [kind, metric, , quote] = row.split("\t") as ["guidance" | "result", ReleaseMetric, string, string];
    // "+/- 50 bps" matches as "- 50 bps"; the unsigned "50 bps" is a pick too.
    const phrases = [...new Set([...quote.matchAll(PHRASE)].flatMap((found) => [found[0].trim(), found[0].trim().replace(/^-\s*/u, "")]))];
    const picks = kind === "result"
      ? phrases.map((value) => ({ value }))
      : [
          ...phrases.flatMap((value) => [{ value }, ...phrases.map((plus_minus) => ({ value, plus_minus }))]),
          ...phrases.flatMap((low) => phrases.map((high) => ({ low, high }))),
        ];
    for (const pick of picks) {
      for (const basis of ["gaap", "non_gaap"]) {
        let reading: string;
        try {
          const read = readFigure({ kind, metric, quote }, { basis, ...pick });
          if ("review" in read) continue;
          reading = `${read.basis} ${read.low}..${read.high}`;
        } catch (error) {
          reading = `THROW ${(error as Error).message}`;
        }
        lines.push(`${quote} | ${kind} ${metric} ${basis} ${JSON.stringify(pick)} -> ${reading}`);
      }
    }
  }
  return lines.sort();
}

// Each pick whose reading moved, by direction: toward review is stricter, and
// anything else stores a figure the expected file does not.
function moves(want: ReadonlyArray<string>, got: ReadonlyArray<string>): string | null {
  const byPick = (lines: ReadonlyArray<string>) => new Map(lines.map((line) => {
    const at = line.lastIndexOf(" -> ");
    return [line.slice(0, at), line.slice(at + 4)] as const;
  }));
  const [before, after] = [byPick(want), byPick(got)];
  const groups = { stricter: [] as string[], looser: [] as string[], other: [] as string[] };
  for (const pick of new Set([...before.keys(), ...after.keys()])) {
    const [was, now] = [before.get(pick) ?? "review", after.get(pick) ?? "review"];
    if (was === now) continue;
    const line = `  ${pick}: ${was} -> ${now}`;
    (now === "review" ? groups.stricter : was === "review" ? groups.looser : groups.other).push(line);
  }
  const count = groups.stricter.length + groups.looser.length + groups.other.length;
  if (count === 0) return null;
  return [
    `release-figures.ts reads ${count} corpus picks differently from test/reader-corpus/release-figure-readings.txt.`,
    `${groups.looser.length} now store a figure the expected file sends to review (looser):`, ...groups.looser,
    `${groups.other.length} store a different basis or value:`, ...groups.other,
    `${groups.stricter.length} now go to review (stricter):`, ...groups.stricter,
    FIX,
  ].join("\n");
}

test("release-figures.ts reads every corpus pick as the expected file says", () => {
  const got = releaseFigureReadings();
  const want = expected(
    "release-figure-readings.txt",
    "# Each pick of phrases from release-figure-sentences.tsv that readFigure stores, on the basis it was tagged. Every pick not listed goes to review.",
    got,
  );
  const moved = moves(want, got);
  assert.ok(moved === null, moved ?? "");
  assert.ok(!want.some((line) => line.includes(" -> THROW ")), "release-figure-readings.txt records a crash as an expected reading");
});

// The 10-K fixtures and the AMD and NVIDIA release exhibits (#749), each table
// as readTables reads it and each reconciliation the extractor finds.
function nonGaapReadings(): string[] {
  const tenKs = join(import.meta.dirname, "fixtures", "sec-10k");
  const releases = join(CORPUS, "releases");
  const files = [
    ...readdirSync(tenKs).filter((name) => name.endsWith(".htm")).map((name) => join(tenKs, name)),
    ...readdirSync(releases).filter((name) => name.endsWith(".htm")).map((name) => join(releases, name)),
  ];
  const pad = (n: number) => String(n).padStart(3, "0");
  const lines: string[] = [];
  for (const file of files) {
    const name = basename(file, ".htm");
    const html = readFileSync(file, "utf8");
    for (const [t, table] of readTables(html).entries()) {
      lines.push(`${name} table ${pad(t)} scale ${table.scale ?? "none"} periods ${JSON.stringify(table.periods)}`);
      for (const [r, row] of table.rows.entries()) {
        const values = row.values.map(([slot, value]) => `${slot}=${value.value_num} ${value.unit}${value.currency ? ` ${value.currency}` : ""} ${value.decimals}dp`);
        lines.push([`${name} table ${pad(t)} row ${pad(r)} ${JSON.stringify(row.label)}`, ...values].join(" "));
      }
    }
    const { items } = extractNonGaapReconciliations({ html, source_id: "", as_of: "" });
    for (const [i, { source_id: _source, as_of: _asOf, ...item }] of items.entries()) lines.push(`${name} item ${pad(i)} ${JSON.stringify(item)}`);
  }
  return lines.sort();
}

test("the non-GAAP reconciliation reader reads every corpus table as the expected file says", () => {
  const got = nonGaapReadings();
  const want = expected(
    "non-gaap-readings.txt",
    "# Each table readTables reads in the 10-K fixtures and release exhibits, its rows, and each reconciliation extractNonGaapReconciliations finds.",
    got,
  );
  const [had, has] = [new Set(want), new Set(got)];
  const gone = want.filter((line) => !has.has(line)).map((line) => `- ${line}`);
  const added = got.filter((line) => !had.has(line)).map((line) => `+ ${line}`);
  assert.ok(gone.length + added.length === 0, [
    `non-gaap-reconciliation-extractor.ts reads the corpus differently from test/reader-corpus/non-gaap-readings.txt (- expected, + now):`,
    ...gone, ...added, FIX,
  ].join("\n"));
});

// The figure check's numeral reader (#800, #808) on real text: each claim sentence (the
// release sentences, and the 10-K Item 1 and 1A sentences with a digit in the sec-10k
// fixtures) with the figures statedFigures numbers in it, as chat's packet and the seal
// number a claim's figures (C2.1 is the first), and each answer line (lines with a digit
// from the saved runs in docs/eval-runs/research-quality/pairs, sampled) with every numeral
// enumerateNumerals gives the labeller. Each reading is its text, unit, value and step,
// then signed, hedged and currency when it has them.
const reading = (numeral: Numeral) => {
  const number = (value: number) => String(Number(value.toPrecision(12)));
  const read = numeral.unit === "date" ? ["date"] : [numeral.unit, number(numeral.value), "step", number(numeral.step)];
  return `${numeral.text} [${[...read, ...(numeral.signed ? ["signed"] : []), ...(numeral.hedged ? ["hedged"] : []), ...(numeral.currency ? [numeral.currency] : [])].join(" ")}]`;
};
const lines = (file: string) => readFileSync(join(CORPUS, file), "utf8").split("\n").filter(Boolean);

test("the figure numeral reader reads every corpus text as the expected file says", () => {
  const releases = lines("release-figure-sentences.tsv").map((row) => row.split("\t")[3]!);
  const claims = [...new Set([...releases, ...lines("ten-k-sentences.txt")])].map((text) => `claim: ${text} -> ${statedFigures(text).map(reading).join(" | ")}`);
  const answers = [...new Set(lines("answer-lines.txt"))].map((text) => `answer: ${text} -> ${enumerateNumerals(text).map(reading).join(" | ")}`);
  const got = [...claims, ...answers].sort();
  const want = expected(
    "figure-numeral-readings.txt",
    "# Each claim sentence (release-figure-sentences.tsv, ten-k-sentences.txt) with the figures statedFigures numbers in it, and each answer line (answer-lines.txt) with every numeral enumerateNumerals reads, in order.",
    got,
  );
  const [had, has] = [new Set(want), new Set(got)];
  const moved = [...want.filter((line) => !has.has(line)).map((line) => `- ${line}`), ...got.filter((line) => !had.has(line)).map((line) => `+ ${line}`)];
  assert.ok(moved.length === 0, ["figure-numerals.ts reads the corpus differently from test/reader-corpus/figure-numeral-readings.txt (- expected, + now):", ...moved, FIX].join("\n"));
});

// The 10-K fixtures' sections as the analyst and the claim reader read them,
// each with its span in the filing's text and its first and last words.
const fixtures = (dir: string) => readdirSync(join(import.meta.dirname, "fixtures", dir)).filter((name) => name.endsWith(".htm")).sort()
  .map((name) => ({ name: basename(name, ".htm"), html: readFileSync(join(import.meta.dirname, "fixtures", dir, name), "utf8") }));
const tenKFixtures = () => fixtures("sec-10k");
const ends = (text: string) => `${JSON.stringify(text.slice(0, 120))} ... ${JSON.stringify(text.slice(-120))}`;
const diffLines = (want: ReadonlyArray<string>, got: ReadonlyArray<string>) => {
  const [had, has] = [new Set(want), new Set(got)];
  return [...want.filter((line) => !has.has(line)).map((line) => `- ${line}`), ...got.filter((line) => !had.has(line)).map((line) => `+ ${line}`)];
};

test("the 10-K section locator reads every fixture's sections as the expected file says", () => {
  const got = tenKFixtures().flatMap(({ name, html }) => [
    ...Object.values(tenKAnalystSections(html)).map((section) => "error" in section
      ? `${name} analyst ${section.type} ${section.error}`
      : `${name} analyst ${section.type} ${section.startOffset}..${section.endOffset} ${ends(section.text)}`),
    ...Object.values(tenKSections(html)).map((section) => "error" in section
      ? `${name} claims ${section.type} ${section.error}`
      : `${name} claims ${section.type} ${section.text.length} chars ${ends(section.text)}`),
  ]);
  const want = expected(
    "ten-k-section-readings.txt",
    "# Each section tenKAnalystSections (offsets in the filing's text) and tenKSections find in the sec-10k fixtures, with its first and last 120 characters.",
    got,
  );
  const moved = diffLines(want, got);
  assert.ok(moved.length === 0, ["sec-10k-sections.ts reads the fixtures differently from test/reader-corpus/ten-k-section-readings.txt (- expected, + now):", ...moved, FIX].join("\n"));
});

// The 10-Q fixtures' sections as chat's filing text reads them (#974).
test("the 10-Q section locator reads every fixture's sections as the expected file says", () => {
  const got = fixtures("sec-10q").flatMap(({ name, html }) => Object.values(tenQSections(html)).map((section) => "error" in section
    ? `${name} ${section.type} ${section.error}`
    : `${name} ${section.type} ${section.startOffset}..${section.endOffset} ${ends(section.text)}`));
  const want = expected(
    "ten-q-section-readings.txt",
    "# Each section tenQSections finds in the sec-10q fixtures (offsets in the filing's text), with its first and last 120 characters.",
    got,
  );
  const moved = diffLines(want, got);
  assert.ok(moved.length === 0, ["sec-10k-sections.ts reads the 10-Q fixtures differently from test/reader-corpus/ten-q-section-readings.txt (- expected, + now):", ...moved, FIX].join("\n"));
});

// Each fixture's footnote topics as the analyst's dossier reads its Item 8
// (three passages a topic, offsets in the filing's text), and the Risk Factors
// diff of the two chipmakers' 10-Ks, Micron's as prior and NVIDIA's as current:
// no fixture has a second year of one company, so the pairs it finds are
// risks two filers word alike.
const RISK_DIFF = ["mu", "nvda"] as const;
const paragraph = (diff: ParagraphDiff) => `${diff.paragraphIndex} ${JSON.stringify(diff.text.slice(0, 100))}`;

test("the footnote topic and risk-factor diff readers read every fixture as the expected file says", () => {
  const fixtures = tenKFixtures().map(({ name, html }) => ({ name, sections: tenKAnalystSections(html) }));
  const footnotes = fixtures.flatMap(({ name, sections }) => {
    const item8 = sections["8"];
    if ("error" in item8) return [`${name} footnotes: Item 8 ${item8.error}`];
    return extractFootnoteTopics(item8.text, { blockStarts: item8.edges, maxPassagesPerTopic: 3 }).map((match) =>
      `${name} footnote ${match.topic} note ${JSON.stringify(match.noteHeading)} ${item8.startOffset + match.startOffset}..${item8.startOffset + match.endOffset} ${JSON.stringify(match.quote)}`);
  });
  const [prior, current] = RISK_DIFF.map((name) => fixtures.find((fixture) => fixture.name === name)!.sections["1A"]);
  const pair = RISK_DIFF.join("->");
  const risks = (() => {
    if ("error" in prior! || "error" in current!) return [`${pair} risk diff: Item 1A not found`];
    const diff = diffRiskFactors(prior!, current!);
    return [
      `${pair} risk counts added ${diff.added.length} removed ${diff.removed.length} materially_changed ${diff.materiallyChanged.length} unchanged ${diff.unchangedCount}`,
      ...diff.materiallyChanged.map((change) => `${pair} risk changed ${change.similarity} prior ${paragraph(change.prior)} current ${paragraph(change.current)}`),
    ];
  })();
  const got = [...footnotes, ...risks];
  const want = expected(
    "filing-text-search-readings.txt",
    "# Each footnote topic extractFootnoteTopics finds in the sec-10k fixtures' Item 8 (three a topic, offsets in the filing's text), and diffRiskFactors' pairs from Micron's Item 1A to NVIDIA's.",
    got,
  );
  const moved = diffLines(want, got);
  assert.ok(moved.length === 0, ["filing-text-search.ts reads the fixtures differently from test/reader-corpus/filing-text-search-readings.txt (- expected, + now):", ...moved, FIX].join("\n"));
});
