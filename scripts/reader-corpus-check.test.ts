import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";

import { load } from "../web/node_modules/js-yaml/dist/js-yaml.mjs";
import { missingExpectations, READER_CORPUS } from "./reader-corpus-check.ts";

const REPO_ROOT = dirname(dirname(new URL(import.meta.url).pathname));
const RELEASE_FIGURES = "services/evidence/src/release-figures.ts";
const NON_GAAP = "services/evidence/src/reader/non-gaap-reconciliation-extractor.ts";
const NUMERALS = "services/financial-core/src/figure-numerals.ts";

test("a reader changed without its expected file fails, naming the rule", () => {
  const [problem, ...rest] = missingExpectations([RELEASE_FIGURES, "services/evidence/test/release-figures.test.ts"]);
  assert.equal(rest.length, 0);
  assert.match(problem!, /release-figures\.ts changed but its corpus did not\..*release-figure-readings\.txt.*If no reading moved, add corpus inputs/u);
  assert.match(problem!, /Known bug classes here/u);
  assert.equal(missingExpectations([NON_GAAP, READER_CORPUS[RELEASE_FIGURES]![0]!]).length, 1, "the other reader's file does not count");
});

test("a reader changed with its expected file, or no reader changed, passes", () => {
  assert.deepEqual(missingExpectations([RELEASE_FIGURES, READER_CORPUS[RELEASE_FIGURES]![0]!, NON_GAAP, READER_CORPUS[NON_GAAP]![0]!]), []);
  assert.deepEqual(missingExpectations(["services/evidence/src/canonical-text.ts", "README.md"]), []);
});

test("a reader changed with only new corpus inputs passes", () => {
  assert.deepEqual(missingExpectations([RELEASE_FIGURES, "services/evidence/test/reader-corpus/release-figure-sentences.tsv"]), []);
  assert.deepEqual(missingExpectations([NON_GAAP, "services/evidence/test/reader-corpus/releases/0000000000-26-000001.htm"]), []);
  assert.equal(missingExpectations([NON_GAAP, "services/evidence/test/reader-corpus/releases-old/x.htm"]).length, 1, "a sibling folder is not the corpus");
});

test("the figure check's numeral reader and its hedge words are registered, and its verdicts are not (#808)", () => {
  assert.match(missingExpectations([NUMERALS])[0]!, /figure-numerals\.ts changed but its corpus did not\..*figure-numeral-readings\.txt/u);
  assert.equal(missingExpectations(["services/financial-core/src/hedge.ts"]).length, 1);
  assert.deepEqual(missingExpectations([NUMERALS, "services/evidence/test/reader-corpus/figure-numeral-readings.txt"]), []);
  assert.deepEqual(missingExpectations([NUMERALS, "services/evidence/test/reader-corpus/answer-lines.txt"]), [], "a new answer line is a corpus input");
  assert.deepEqual(missingExpectations(["services/financial-core/src/figure-check.ts"]), [], "a verdict-only change reads no prose");
});

test("the chat answer's figure audit is registered with its saved-answer corpus (#915)", () => {
  assert.match(missingExpectations(["services/chat/src/prose-audit.ts"])[0]!, /prose-audit\.ts changed but its corpus did not\..*prose-audit-corpus\.txt/u);
  assert.deepEqual(missingExpectations(["services/chat/src/prose-audit.ts", "services/chat/test/prose-audit-corpus.txt"]), []);
});

test("chat's company-mention reader is registered with its real-question corpus (#934)", () => {
  assert.match(missingExpectations(["services/chat/src/subject-extraction.ts"])[0]!, /subject-extraction\.ts changed but its corpus did not\..*code \(services\/chat\/test\/subject-mention-corpus\.tsv\)/u);
  assert.deepEqual(missingExpectations(["services/chat/src/subject-extraction.ts", "services/chat/test/subject-mention-corpus.tsv"]), []);
});

test("the analyst's 10-K section locator and filing text search are registered with their fixture readings", () => {
  const SECTIONS = "services/evidence/src/sec-10k-sections.ts";
  const SEARCH = "services/evidence/src/filing-text-search.ts";
  assert.match(missingExpectations([SECTIONS])[0]!, /sec-10k-sections\.ts changed but its corpus did not\..*ten-k-section-readings\.txt/u);
  assert.match(missingExpectations([SEARCH])[0]!, /filing-text-search\.ts changed but its corpus did not\..*filing-text-search-readings\.txt/u);
  assert.deepEqual(missingExpectations([SECTIONS, "services/evidence/test/reader-corpus/ten-k-section-readings.txt"]), []);
  assert.deepEqual(missingExpectations([SECTIONS, "services/evidence/test/reader-corpus/ten-q-section-readings.txt"]), [], "a 10-Q heading change moves only the 10-Q readings");
  assert.deepEqual(missingExpectations([SECTIONS, "services/evidence/test/fixtures/sec-10q/hvt.htm"]), [], "a new 10-Q fixture is a corpus input");
  assert.deepEqual(missingExpectations([SEARCH, "services/evidence/test/fixtures/sec-10k/msft.htm"]), [], "a new 10-K fixture is a corpus input");
  assert.equal(missingExpectations([SEARCH, "services/evidence/test/reader-corpus/ten-k-section-readings.txt"]).length, 1, "the locator's file does not count for search");
});

test("every reader and expected file the check names exists", () => {
  for (const [reader, corpus] of Object.entries(READER_CORPUS)) {
    assert.ok(existsSync(join(REPO_ROOT, reader)), reader);
    for (const path of corpus) assert.ok(existsSync(join(REPO_ROOT, path)), path);
  }
});

test("CI runs the check against the merge's base commit", () => {
  type Step = { uses?: string; run?: string; with?: Record<string, unknown> };
  const workflow = load(readFileSync(join(REPO_ROOT, ".github/workflows/ci.yml"), "utf8")) as { jobs: Record<string, { steps: Step[] }> };
  const steps = workflow.jobs.scripts!.steps;
  const checkout = steps.find((step) => step.uses?.startsWith("actions/checkout@"));
  assert.ok(Number(checkout?.with?.["fetch-depth"]) >= 2, "the checkout holds the merge's first parent");
  assert.ok(steps.some((step) => step.run === "node --experimental-strip-types scripts/reader-corpus-check.ts HEAD^1"));
});
