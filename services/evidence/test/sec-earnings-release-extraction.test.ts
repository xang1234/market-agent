import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { canonicalText } from "../src/canonical-text.ts";
import {
  extractReleaseStatements as readRelease,
  findReleaseCandidates as releaseCandidates,
  parseRebindReply,
  parseReleaseReply,
  releaseExhibits,
  releasePrompts,
  clearRebindMarks,
  findRebindCandidates,
  reportedQuarterEnd,
  runRebindDrain,
  runReleaseExtractionDrain as drainReleases,
  verifyStatement,
  type ExtractReleaseDeps,
} from "../src/sec-earnings-release-extraction.ts";
import { drainIncomplete } from "../src/sec-earnings-release-cli.ts";
import type { QueryExecutor } from "../src/types.ts";
import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";

// The run's clock, and the next day's, when a release whose read failed is due.
const NOW = new Date("2026-12-19T00:45:00Z");
const NEXT_DAY = new Date("2026-12-20T00:45:00Z");
const runReleaseExtractionDrain = (deps: ExtractReleaseDeps, opts: Partial<Parameters<typeof drainReleases>[1]> = {}) => drainReleases(deps, { now: NOW, ...opts });
const findReleaseCandidates = (db: QueryExecutor, now = NOW) => releaseCandidates(db, { now });
const extractReleaseStatements = (deps: ExtractReleaseDeps, candidate: Parameters<typeof readRelease>[1]) => readRelease(deps, candidate, NOW);

const NVDA_CIK = 1045810;
const ACCESSION = "0001045810-25-000115";

// NVIDIA's Q1 FY2026 8-K (Item 2.02), cut down: the markup and wording are the
// filing's own (EX-99.2, CFO commentary), with an EX-99.1 and the documents a
// submission also carries.
const FONT = `<font style="color:#000000;font-family:'NVIDIA Sans',sans-serif;font-size:11pt;font-weight:400;line-height:120%">`;
const SUBMISSION = [
  "<SEC-DOCUMENT>0001045810-25-000115.txt",
  "<SEC-HEADER>ACCESSION NUMBER: 0001045810-25-000115 ITEM INFORMATION: Results of Operations and Financial Condition</SEC-HEADER>",
  "<DOCUMENT>\n<TYPE>8-K\n<TEXT>\n<html><body>Item 2.02 Results of Operations and Financial Condition. On May 28, 2025, NVIDIA issued a press release.</body></html>\n</TEXT>\n</DOCUMENT>",
  "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<html><body><div>",
  `${FONT}NVIDIA Announces Financial Results for First Quarter Fiscal 2026</font></div>`,
  `<div>${FONT}Revenue of $44.1 billion, up 12% from the previous quarter and up 69% from a year ago</font></div>`,
  "</body></html>\n</TEXT>\n</DOCUMENT>",
  "<DOCUMENT>\n<TYPE>EX-99.2\n<TEXT>\n<html><body>",
  `<div style="margin-bottom:9pt;text-align:justify">${FONT}Our platforms address four large markets where our expertise is critical&#58; Data Center, Gaming, Professional Visualization, and Automotive.</font></div>`,
  `<div style="margin-bottom:9pt;text-align:justify">${FONT}On April 9, 2025, we were informed by the U.S. government that a license is required for exports of our H20 products into the China market. As a result of these new requirements, we incurred a $4.5 billion charge in the first quarter of fiscal 2026 associated with H20 excess inventory and purchase obligations as the demand for H20 diminished.</font></div>`,
  `${FONT}Outlook</font></div><div>${FONT}Outlook for the second quarter of fiscal 2026 is as follows&#58;</font></div>`,
  `<div style="padding-left:36pt">${FONT}&#8226;</font>${FONT}Revenue is expected to be $45.0 billion, plus or minus 2%. This outlook reflects a loss in H20 revenue of approximately $8.0 billion due to the recent export control limitations. </font></div>`,
  `<div>${FONT}NVIDIA&#8217;s gross margin was 60.5%,&nbsp;reflecting the H20 charge.</font></div>`,
  "</body></html>\n</TEXT>\n</DOCUMENT>",
  "<DOCUMENT>\n<TYPE>EX-101.SCH\n<TEXT>\n<xs:schema>gross margin</xs:schema>\n</TEXT>\n</DOCUMENT>",
  "</SEC-DOCUMENT>",
].join("\n");

const H20_EXPLANATION =
  "As a result of these new requirements, we incurred a $4.5 billion charge in the first quarter of fiscal 2026 associated with H20 excess inventory and purchase obligations as the demand for H20 diminished.";
const REVENUE_GUIDANCE = "Revenue is expected to be $45.0 billion, plus or minus 2%.";

test("an 8-K's EX-99 exhibits are read as plain text; the 8-K and XBRL documents are not", () => {
  const exhibits = releaseExhibits(SUBMISSION);
  assert.deepEqual(exhibits.map((exhibit) => exhibit.type), ["EX-99.1", "EX-99.2"]);
  const commentary = exhibits[1]!.text;
  assert.ok(commentary.includes(H20_EXPLANATION));
  // Entities decoded, typographic quotes made plain, tags gone.
  assert.ok(commentary.includes("critical: Data Center"));
  assert.ok(commentary.includes("NVIDIA's gross margin was 60.5%, reflecting the H20 charge."));
  assert.ok(!commentary.includes("<font"));
  assert.equal(canonicalText("a&nbsp;&nbsp;b &#x2014; c&rsquo;s"), "a b - c's");
});

test("a short form with a full stop inside a sentence does not end it, so the quote is the whole sentence", () => {
  const sentence = "Operating income (exc. Corp. items) was $2.2 billion, see Ex. 99.1 for details.";
  const exhibits = releaseExhibits(["<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>", `Results were strong. ${sentence} Revenue rose.`, "</TEXT>\n</DOCUMENT>"].join("\n"));
  assert.equal(verifyStatement({ quote: sentence }, exhibits)?.quote, sentence);
  assert.equal(verifyStatement({ quote: "Corp. items) was $2.2 billion, see Ex. 99.1 for details." }, exhibits), null, "after exc.");
  assert.equal(verifyStatement({ quote: "99.1 for details. Revenue rose." }, exhibits), null, "after Ex.");
});

test("a plain-text exhibit's headings and paragraphs are blocks, so the sentence under a heading verifies", () => {
  const exhibits = releaseExhibits([
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>",
    "NVIDIA ANNOUNCES FINANCIAL RESULTS",
    "",
    "OUTLOOK",
    REVENUE_GUIDANCE,
    "Gross margins are expected to be 71.8%",
    "and 72.0%, respectively.",
    "</TEXT>\n</DOCUMENT>",
  ].join("\n"));
  assert.ok(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: REVENUE_GUIDANCE }, exhibits), "under a heading");
  // A sentence wrapped across lines is still one sentence.
  const wrapped = "Gross margins are expected to be 71.8% and 72.0%, respectively.";
  assert.ok(verifyStatement({ kind: "guidance", metric: "gross_margin", about: "other", quote: wrapped }, exhibits), "wrapped");
  assert.equal(verifyStatement({ kind: "guidance", metric: "gross_margin", about: "other", quote: "Gross margins are expected to be 71.8%" }, exhibits), null, "a wrapped line alone");
  // CRLF line endings, as many plain-text filings have.
  const crlf = releaseExhibits("<DOCUMENT>\r\n<TYPE>EX-99.1\r\n<TEXT>\r\nFirst quarter results\r\n\r\nRevenue is expected to be $45.0 billion, plus or minus 2%.\r\n</TEXT>\r\n</DOCUMENT>");
  assert.ok(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: REVENUE_GUIDANCE }, crlf), "after a CRLF blank line");
});

test("an HTML line break with attributes is a block edge", () => {
  const exhibits = releaseExhibits(
    `<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<html><body><p>Outlook<br style="clear:both">${REVENUE_GUIDANCE}</p></body></html>\n</TEXT>\n</DOCUMENT>`,
  );
  assert.ok(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: REVENUE_GUIDANCE }, exhibits));
});

test("a release longer than one prompt is read whole, across prompts split between blocks", () => {
  const filler = Array.from({ length: 1_500 }, (_, n) => `Paragraph ${n} restates a figure from the quarter.`);
  const commentary = "Gross margin decreased primarily due to a charge associated with excess inventory.";
  const exhibits = releaseExhibits([
    `<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<html><body>${filler.map((sentence) => `<p>${sentence}</p>`).join("")}</body></html>\n</TEXT>\n</DOCUMENT>`,
    `<DOCUMENT>\n<TYPE>EX-99.2\n<TEXT>\n<html><body><p>${commentary}</p></body></html>\n</TEXT>\n</DOCUMENT>`,
  ].join("\n"));
  const prompts = releasePrompts(exhibits);
  assert.ok(prompts.length > 1, "more than one prompt");
  assert.ok(prompts.every((prompt) => prompt.length <= 60_000), "each within the cap");
  // Every block whole in some prompt, the commentary after the long release too.
  for (const sentence of [...filler, commentary]) {
    assert.ok(prompts.some((prompt) => prompt.includes(sentence)), sentence);
  }
  // A short release is one prompt.
  assert.equal(releasePrompts(releaseExhibits(SUBMISSION)).length, 1);
  // One block longer than a prompt is split between sentences (not after an
  // abbreviation's full stop), so each is whole in some prompt.
  const sentences = Array.from({ length: 1_500 }, (_, n) => `Sales in the U.S. Data Center market rose ${n}% on demand.`);
  const block = releaseExhibits(`<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<p>${sentences.join(" ")}</p>\n</TEXT>\n</DOCUMENT>`);
  const split = releasePrompts(block);
  assert.ok(split.length > 1 && split.every((prompt) => prompt.length <= 60_000));
  for (const sentence of sentences) assert.ok(split.some((prompt) => prompt.includes(sentence)), sentence);
});

test("the model's reply is read when well formed, with the quarter's end and what each statement is about", () => {
  const reply = parseReleaseReply(
    '```json\n{"quarter_end":"2025-04-27","statements":[' +
      `{"kind":"explanation","metric":"gross_margin","about":"quarter","quote":${JSON.stringify(H20_EXPLANATION)}},` +
      `{"kind":"guidance","metric":"revenue","about":"other","quote":${JSON.stringify(REVENUE_GUIDANCE)}}` +
      "]}\n```",
  );
  assert.deepEqual(reply, {
    quarterEnd: "2025-04-27",
    statements: [
      { kind: "explanation", metric: "gross_margin", about: "quarter", quote: H20_EXPLANATION },
      { kind: "guidance", metric: "revenue", about: "other", quote: REVENUE_GUIDANCE },
    ],
  });
  assert.deepEqual(parseReleaseReply('{"quarter_end":null,"statements":[]}'), { quarterEnd: null, statements: [] });
  const entry = (fields: Record<string, unknown>) => JSON.stringify({ kind: "guidance", metric: "revenue", about: "other", quote: "x", ...fields });
  // A quarter_end that is no date, or an about that is none of the three,
  // leaves a claim unbound, never the release unread.
  for (const [label, text] of [
    ["no quarter_end", '{"statements":[]}'],
    ["a quarter_end in words", '{"quarter_end":"June 28, 2025","statements":[]}'],
    ["a quarter_end no calendar has", '{"quarter_end":"2025-02-30","statements":[]}'],
  ]) {
    assert.deepEqual(parseReleaseReply(text!), { quarterEnd: null, statements: [] }, label);
  }
  assert.deepEqual(
    parseReleaseReply(`{"quarter_end":"2025-04-27","statements":[${entry({ about: "half" })},${entry({ about: undefined })}]}`)?.statements.map((statement) => statement.about),
    ["other", "other"],
  );
  // A malformed statement makes the reply unparseable (the filing is read
  // again), never an empty answer that would mark it done.
  for (const [label, text] of [
    ["an unknown kind", `{"quarter_end":null,"statements":[${entry({ kind: "cause" })}]}`],
    ["an unknown metric", `{"quarter_end":null,"statements":[${entry({ metric: "stock_price" })}]}`],
    ["no quote", `{"quarter_end":null,"statements":[${entry({ quote: undefined })}]}`],
    ["no statements", '{"quarter_end":null,"quotes":[]}'],
    ["prose", "I could not find any."],
  ]) {
    assert.equal(parseReleaseReply(text!), null, label);
  }
});

test("a rebind reply gives each listed statement's about by its number, and other for one it does not give", () => {
  assert.deepEqual(parseRebindReply('```json\n{"quarter_end":"2025-06-28","about":{"2":"year","1":"quarter","3":"half"}}\n```', 4), {
    quarterEnd: "2025-06-28",
    abouts: ["quarter", "year", "other", "other"],
  });
  assert.deepEqual(parseRebindReply('{"quarter_end":null,"about":{}}', 1), { quarterEnd: null, abouts: ["other"] });
});

// A rebind marks every sentence it reads, so a reply of the wrong shape must
// not read as "nothing to bind": it would mark the release read for good.
test("a rebind reply of the wrong shape is unparseable, not a reply that binds nothing", () => {
  for (const [label, text] of [
    ["a quarter end in words", '{"quarter_end":"June 28, 2025","about":{"1":"quarter"}}'],
    // Read by number, a list would shift every statement onto its neighbour's period.
    ["abouts as a list", '{"quarter_end":"2025-06-28","about":["quarter","year"]}'],
    ["a misspelled about", '{"quarter_end":"2025-06-28","abouts":{"1":"quarter"}}'],
    ["an empty object", "{}"],
    ["prose", "I could not find any."],
  ]) {
    assert.equal(parseRebindReply(text!, 1), null, label);
  }
});

test("a release reports the quarter every prompt naming one agrees on, ended before the filing and at most 92 days before it", () => {
  assert.equal(reportedQuarterEnd(["2025-06-28", null, "2025-06-28"], "2025-08-05"), "2025-06-28");
  assert.equal(reportedQuarterEnd(["2025-06-28", "2025-03-29"], "2025-08-05"), null, "prompts disagree");
  assert.equal(reportedQuarterEnd([null, null], "2025-08-05"), null, "no prompt names one");
  assert.equal(reportedQuarterEnd(["2025-08-05"], "2025-08-05"), null, "on the filing date");
  assert.equal(reportedQuarterEnd(["2025-09-27"], "2025-08-05"), null, "after it");
  assert.equal(reportedQuarterEnd(["2024-06-29"], "2025-08-05"), null, "a year-ago end");
  assert.equal(reportedQuarterEnd(["2025-05-05"], "2025-08-05"), "2025-05-05", "92 days before");
  assert.equal(reportedQuarterEnd(["2025-05-04"], "2025-08-05"), null, "93 days before");
  assert.equal(reportedQuarterEnd(["2025-06-28"], null), null, "no filing date");
});

test("a statement is kept only as a verbatim quote of an exhibit, stored in the exhibit's own words", () => {
  const exhibits = releaseExhibits(SUBMISSION);
  const verified = verifyStatement({ kind: "explanation", metric: "gross_margin", about: "other", quote: H20_EXPLANATION }, exhibits);
  assert.equal(verified?.exhibit, "EX-99.2");
  assert.equal(verified?.quote, H20_EXPLANATION);
  assert.equal(exhibits[1]!.text.slice(verified!.start, verified!.end), H20_EXPLANATION);

  // A curly apostrophe or extra spaces in the model's copy still match; the stored text is the exhibit's.
  const curly = verifyStatement({ kind: "explanation", metric: "gross_margin", about: "other", quote: "NVIDIA’s gross margin  was 60.5%, reflecting the H20 charge." }, exhibits);
  assert.equal(curly?.quote, "NVIDIA's gross margin was 60.5%, reflecting the H20 charge.");

  // A clause cut from a sentence is not a quote of it: it can drop the words
  // that change its meaning.
  const negated = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>Gaming results were mixed. Revenue did not decline due to weaker demand in the quarter.</div>" +
      "<div>Data Center</div><div>Revenue was up 73%, driven by demand for our accelerated computing platform.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "decline due to weaker demand in the quarter." }, negated), null);
  assert.equal(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue did not decline due to weaker demand" }, negated), null);
  assert.ok(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue did not decline due to weaker demand in the quarter." }, negated));
  // A sentence after a heading block (no punctuation between) is whole.
  assert.ok(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue was up 73%, driven by demand for our accelerated computing platform." }, negated));
  // An abbreviation's full stop ends no sentence: neither the clause after it
  // nor the words up to it are one.
  const abbreviated = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>Revenue did not decline in the U.S. due to weaker demand.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "due to weaker demand." }, abbreviated), null);
  assert.equal(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue did not decline in the U.S." }, abbreviated), null);
  assert.ok(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue did not decline in the U.S. due to weaker demand." }, abbreviated));
  // A colon or semicolon ends no sentence: what follows it is part of one.
  const qualified = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>This is not company guidance: Revenue is expected to grow 10%.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: "Revenue is expected to grow 10%." }, qualified), null);
  // A block ending in a comma (or colon, semicolon, dash) ends no sentence: its
  // qualifier is in the next.
  const qualifiedAfter = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>Revenue increased due to stronger demand,</div><div>partially offset by lower pricing.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue increased due to stronger demand," }, qualifiedAfter), null);
  assert.ok(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue increased due to stronger demand, partially offset by lower pricing." }, qualifiedAfter));
  // Nor a block another runs on into ("but" / "revenue is..."): one that starts
  // lower-case continues the sentence before it, at both ends.
  const runOn = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>This is not company guidance but</div><div>revenue is expected to grow 10% next year.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: "revenue is expected to grow 10% next year." }, runOn), null);
  assert.equal(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: "This is not company guidance but" }, runOn), null);
  assert.ok(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: "This is not company guidance but revenue is expected to grow 10% next year." }, runOn));
  // A block ending in a joining word ("but", "and", "of") runs on whatever the
  // next starts with.
  const runOnCapital = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>This is not company guidance but</div><div>NVIDIA expects revenue to grow next year.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: "NVIDIA expects revenue to grow next year." }, runOnCapital), null);
  // Nor when the colon (or a dash or comma) ends the block before it.
  for (const mark of [":", " &mdash;", ","]) {
    const split = releaseExhibits(
      `<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>This is not company guidance${mark}</div><div>Revenue is expected to grow 10%.</div>\n</TEXT>\n</DOCUMENT>`,
    );
    assert.equal(verifyStatement({ kind: "guidance", metric: "revenue", about: "other", quote: "Revenue is expected to grow 10%." }, split), null, mark);
  }
  // Nor an abbreviated month's ("as of Dec. 31").
  const dated = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>Cash and cash equivalents as of Dec. 31, 2025, were higher because of demand.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "explanation", metric: "other", about: "other", quote: "31, 2025, were higher because of demand." }, dated), null);
  assert.equal(verifyStatement({ kind: "explanation", metric: "other", about: "other", quote: "Cash and cash equivalents as of Dec." }, dated), null);
  // Nor before a capitalized continuation ("the U.S. Data Center market").
  const continued = releaseExhibits(
    "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<div>Revenue did not decline in the U.S. Data Center market due to weaker demand.</div>\n</TEXT>\n</DOCUMENT>",
  );
  assert.equal(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Data Center market due to weaker demand." }, continued), null);
  assert.equal(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue did not decline in the U.S." }, continued), null);
  assert.ok(verifyStatement({ kind: "explanation", metric: "revenue", about: "other", quote: "Revenue did not decline in the U.S. Data Center market due to weaker demand." }, continued));

  // A paraphrase, an invented cause, or a fragment is not a quote.
  for (const quote of [
    "We incurred a $4.5 billion charge because demand for H20 fell.",
    "Gross margin fell due to a shift toward lower-margin gaming products.",
    "H20 charge.",
  ]) {
    assert.equal(verifyStatement({ kind: "explanation", metric: "gross_margin", about: "other", quote }, exhibits), null, quote);
  }
});

// --- Against Postgres -------------------------------------------------------

function fakeLlm(text: string): { llm: ExtractReleaseDeps["llm"]; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    llm: {
      complete: async (request) => {
        calls.push(request.messages.map((message) => message.content).join("\n"));
        return { text, deployment: { channel: "test", model: "test-model" } };
      },
    },
  };
}

function fakeSec(submission: string): ExtractReleaseDeps["secClient"] {
  return {
    fetchFiling: async (input: { accession_number: string }) => ({
      bytes: new TextEncoder().encode(submission),
      contentType: "text/plain",
      retrievedAt: "2025-05-29T00:00:00.000Z",
      url: `https://www.sec.gov/Archives/edgar/data/1045810/x/${input.accession_number}.txt`,
    }),
  } as unknown as ExtractReleaseDeps["secClient"];
}

// An Item 2.02 claim as persist8kFiling writes it, dated by the filing.
async function seedItem202(
  client: { query: QueryExecutor["query"] },
  filing: { name: string; cik: number; accession: string; filedOn: string; claimId?: string } = { name: "NVIDIA Corp", cik: NVDA_CIK, accession: ACCESSION, filedOn: "2025-05-28" },
): Promise<{ claimId: string; issuerId: string; documentId: string }> {
  const issuer = await client.query<{ id: string }>(
    `insert into issuers (legal_name, cik) values ($1, $2) returning issuer_id::text as id`,
    [filing.name, String(filing.cik).padStart(10, "0")],
  );
  const issuerId = issuer.rows[0]!.id;
  const source = await client.query<{ id: string }>(
    `insert into sources (provider, kind, trust_tier, license_class, retrieved_at)
     values ('sec_edgar', 'filing', 'primary', 'public', now()) returning source_id::text as id`,
  );
  const sourceId = source.rows[0]!.id;
  const document = await client.query<{ id: string }>(
    `insert into documents (source_id, kind, provider_doc_id, content_hash, raw_blob_id)
     values ($1, 'filing', $2, 'h-release', $2) returning document_id::text as id`,
    [sourceId, filing.accession],
  );
  const documentId = document.rows[0]!.id;
  const claim = await client.query<{ id: string }>(
    `insert into claims
       (document_id, predicate, text_canonical, polarity, modality, reported_by_source_id,
        attributed_to_type, attributed_to_id, effective_time, confidence, status, claim_id)
     values ($1, 'material_event.guidance_update', 'Material event reported via 8-K: guidance update (2.02).',
             'neutral', 'asserted', $2, 'issuer', $3, $4::timestamptz, 0.9, 'extracted', coalesce($5::uuid, gen_random_uuid()))
     returning claim_id::text as id`,
    [documentId, sourceId, issuerId, `${filing.filedOn}T00:00:00Z`, filing.claimId ?? null],
  );
  const claimId = claim.rows[0]!.id;
  await client.query(
    `insert into claim_arguments (claim_id, subject_kind, subject_id, role) values ($1, 'issuer', $2, 'subject')`,
    [claimId, issuerId],
  );
  return { claimId, issuerId, documentId };
}

test("an earnings release's verified quotes become management claims, once", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-extraction");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client);
  const reply = JSON.stringify({ quarter_end: "2025-04-27", statements: [
    { kind: "explanation", metric: "gross_margin", about: "quarter", quote: H20_EXPLANATION },
    { kind: "guidance", metric: "revenue", about: "other", quote: REVENUE_GUIDANCE },
    // One sentence explaining two metrics is a claim for each.
    { kind: "explanation", metric: "operating_income", about: "quarter", quote: H20_EXPLANATION },
    // Picked twice for the same metric, it is one.
    { kind: "explanation", metric: "gross_margin", about: "quarter", quote: H20_EXPLANATION },
    // Invented: not in the filing, so never stored.
    { kind: "explanation", metric: "revenue", about: "quarter", quote: "Revenue grew because every hyperscaler doubled its orders." },
  ] });
  const { llm, calls } = fakeLlm(reply);
  const deps: ExtractReleaseDeps = { db: client, llm, secClient: fakeSec(SUBMISSION) };

  const [candidate] = await findReleaseCandidates(client);
  assert.equal(candidate?.claimId, seeded.claimId);
  assert.equal(candidate?.accession, ACCESSION);
  // The invented quote is dropped.
  assert.deepEqual(await extractReleaseStatements(deps, candidate!), { outcome: "extracted", dropped: 1 });
  // The model saw both exhibits, and only them.
  assert.match(calls[0]!, /\[EX-99\.1\][\s\S]*\[EX-99\.2\]/);
  assert.doesNotMatch(calls[0]!, /xs:schema/);

  const claims = (await client.query<{ predicate: string; text_canonical: string; modality: string; period_kind: string | null; period_end: string | null; attributed_to_id: string; effective_time: Date; locator: { exhibit: string; start: number; end: number } }>(
    `select c.predicate, c.text_canonical, c.modality, c.period_kind, c.period_end::text as period_end, c.attributed_to_id, c.effective_time, e.locator
       from claims c join claim_evidence e on e.claim_id = c.claim_id
      where c.claim_id <> $1 order by c.predicate`,
    [seeded.claimId],
  )).rows;
  // The H20 charge explains Q1 FY2026, the quarter ended 2025-04-27; the
  // guidance explains no reported period.
  assert.deepEqual(claims.map((claim) => [claim.predicate, claim.text_canonical, claim.modality, claim.period_kind, claim.period_end]), [
    ["guidance.revenue", REVENUE_GUIDANCE, "quoted", null, null],
    ["management.explanation.gross_margin", H20_EXPLANATION, "quoted", "fiscal_q", "2025-04-27"],
    ["management.explanation.operating_income", H20_EXPLANATION, "quoted", "fiscal_q", "2025-04-27"],
  ]);
  assert.ok(claims.every((claim) => claim.attributed_to_id === seeded.issuerId));
  assert.equal(claims[1]!.effective_time.toISOString(), "2025-05-28T00:00:00.000Z");
  assert.equal(claims[1]!.locator.exhibit, "EX-99.2");
  // Each is about the issuer, as the chat's claim reader selects them.
  const argued = await client.query(`select 1 from claim_arguments where subject_id = $1`, [seeded.issuerId]);
  assert.equal(argued.rowCount, 4);
  const audit = await client.query(`select 1 from tool_call_logs where tool_name = 'extract_earnings_release' and status = 'ok'`);
  assert.equal(audit.rowCount, 1, "the filing's outcome is recorded for audit");
  const logged = await client.query(`select 1 from tool_call_logs where tool_name = 'extract_earnings_release.prompt' and status = 'ok'`);
  assert.equal(logged.rowCount, 1, "and each model call");

  // Processed once: no longer a candidate, and a second pass over it changes nothing.
  assert.deepEqual(await findReleaseCandidates(client), []);
  assert.equal((await extractReleaseStatements(deps, candidate!)).outcome, "noop");
  assert.equal((await client.query(`select 1 from claims where predicate like 'management.%' or predicate like 'guidance.%'`)).rowCount, 3);
});

test("a release the model answers badly stays a candidate, with nothing stored", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-unparseable");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client);
  const { llm } = fakeLlm("Sorry, I can't help with that.");
  const result = await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(SUBMISSION) });
  assert.equal(result.unparseable, 1);
  // Unread, so the next day's drain reads it again.
  assert.deepEqual((await findReleaseCandidates(client, NEXT_DAY)).map((candidate) => candidate.claimId), [seeded.claimId]);
  assert.equal((await client.query(`select 1 from claims where claim_id <> $1`, [seeded.claimId])).rowCount, 0);
  // The model call is still recorded for audit.
  const audit = await client.query(`select 1 from tool_call_logs where tool_name = 'extract_earnings_release' and status = 'partial'`);
  assert.equal(audit.rowCount, 1);
  // It is counted as left for a later run, which nobody has to act on.
  assert.equal(result.deferred, 1);
  assert.equal(drainIncomplete(result), false);
});

test("a reply whose every quote fails verification is read again, not marked empty", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-unverified");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client);
  const { llm } = fakeLlm(JSON.stringify({ quarter_end: "2025-04-27", statements: [
    { kind: "explanation", metric: "revenue", about: "quarter", quote: "Revenue grew because every hyperscaler doubled its orders." },
    // In any release, so it shows no reading of this one.
    { kind: "result", metric: "revenue", about: "quarter", quote: "Revenue" },
  ] }));
  const result = await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(SUBMISSION) });
  assert.equal(result.unparseable, 1);
  assert.equal(result.empty, 0);
  assert.deepEqual((await findReleaseCandidates(client, NEXT_DAY)).map((candidate) => candidate.claimId), [seeded.claimId]);
});

test("a prompt whose every quote fails verification leaves the filing to read again, whatever the others found", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-unverified-prompt");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client);
  // A third exhibit long enough to need prompts of its own.
  const long = Array.from({ length: 1_500 }, (_, n) => `<p>Paragraph ${n} restates a figure from the quarter.</p>`).join("");
  const submission = SUBMISSION.replace("</SEC-DOCUMENT>", "") +
    `\n<DOCUMENT>\n<TYPE>EX-99.3\n<TEXT>\n<html><body>${long}</body></html>\n</TEXT>\n</DOCUMENT>\n`;
  let calls = 0;
  const llm: ExtractReleaseDeps["llm"] = {
    complete: async () => {
      calls += 1;
      // The first prompt's quote is in the filing; the others' are invented.
      const quote = calls === 1 ? H20_EXPLANATION : "Revenue grew because every hyperscaler doubled its orders.";
      return { text: JSON.stringify({ quarter_end: "2025-04-27", statements: [{ kind: "explanation", metric: "gross_margin", about: "quarter", quote }] }), deployment: { channel: "test", model: "test-model" } };
    },
  };
  const result = await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(submission) });
  assert.ok(calls > 1, "the release took several prompts");
  assert.equal(result.unparseable, 1);
  assert.deepEqual((await findReleaseCandidates(client, NEXT_DAY)).map((candidate) => candidate.claimId), [seeded.claimId]);
});

// Citizens' Q2 2026 8-K (0000759944-26-000133): a sentence of its EX-99.1, and
// two slides of its EX-99.2. The deck files each slide as an image with the
// slide's text in one hidden run, so no quote of it is a sentence, and the run
// around each is too long to store.
const CITIZENS_NII = "Net interest income of $1.6 billion increased 4.4%, reflecting a higher net interest margin along with a 2% increase in average interest-earning assets.";
const CITIZENS_SLIDES = [
  "5 3.14% 0.06% 0.01% (0.02)% (0.02)% 3.17% 1Q26 Terminated swaps &amp; Non-Core impact Fixed-rate asset repricing Balance sheet mix &amp; pricing Day count &amp; other impacts 2Q26 $196.3B $197.6B $199.2B $201.9B $206.8B $1,437 $1,488 $1,537 $1,562 $1,631 2.95% 3.00% 3.07% 3.14% 3.17% 2Q25 3Q25 4Q25 1Q26 2Q26 ■ NII up 4.4%, reflects higher NIM and a 2% increase in average interest-earning assets - NIM of 3.17%, up 3 bps QoQ, reflecting the benefit of lower terminated swap impacts and Non-Core runoff, and fixed-rate asset repricing, partially offset by increased funding costs ■ Interest-earning assets yield of 4.90%, up 9 bps ■ Interest-bearing deposit costs up 4 bps to 2.08%; cumulative interest-bearing deposit down-beta of ~48% ■ Total deposit costs up 3 bps to 1.63%; total cost of funds up 5 bps to 1.85% Net interest income NII and NIM Average interest-earning assets Net interest income NIM, FTE Linked Quarter NIM 1Q26 to 2Q26 $s in millions, except earning assets",
  "17 3Q26 outlook vs. 2Q26 2Q26 3Q26 Outlook Net interest income $1,631MM ■ Up 2.5-3.5% Noninterest income $652MM ■ Up ~1% Noninterest expense $1,394MM ■ Stable to up slightly Net charge-offs $135MM; 37 bps ■ Stable to down slightly CET1 ratio(1) 10.4% ■ ~10.5%; ~$125 million in share repurchases Tax rate 22.3% ■ ~22% See pages 29-30 for notes. ■ 2026 performance continues to trend favorably vs. January guidance - Expect NII above the guidance range and fees towards the high end; expenses slightly higher given strong revenue performance - Positioned to generate ~600+ bps of positive operating leverage in FY2026 - Continuing favorable credit trends across net charge-offs and other credit metrics FY2026 Commentary",
];
const SLIDE_FRAGMENTS = [
  "NII up 4.4%, reflects higher NIM and a 2% increase in average interest-earning assets",
  "Expect NII above the guidance range and fees towards the high end; expenses slightly higher given strong revenue performance",
];
const slideDeck = (slides: ReadonlyArray<string>) =>
  slides.map((slide) => `<div><img src="slide.jpg"><div><font size="1" style="font-size:1pt;color:white">${slide}</font></div></div>`).join("");
// Paragraphs enough to make the exhibit that holds them a prompt of its own.
const FILLER = Array.from({ length: 800 }, (_, n) => `<p>Paragraph ${n} restates a figure from the quarter.</p>`).join("");
const exhibit = (type: string, body: string) => `<DOCUMENT>\n<TYPE>${type}\n<TEXT>\n<html><body>${body}</body></html>\n</TEXT>\n</DOCUMENT>`;

test("a release whose slide deck gives only fragments is read: its sentences are stored, the fragments dropped and counted", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-slides");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, { name: "Citizens Financial Group Inc", cik: 759944, accession: "0000759944-26-000133", filedOn: "2026-07-16" });
  const submission = [exhibit("EX-99.1", `<p>${CITIZENS_NII}</p>${FILLER}`), exhibit("EX-99.2", slideDeck(CITIZENS_SLIDES) + FILLER)].join("\n");
  const { llm, calls } = scriptedLlm([
    { quarter_end: "2026-06-30", statements: [explains("revenue", "quarter", CITIZENS_NII)] },
    { quarter_end: "2026-06-30", statements: SLIDE_FRAGMENTS.map((quote) => explains("other", "quarter", quote)) },
  ]);
  const result = await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(submission) });
  assert.equal(calls.length, 2);
  assert.equal(result.extracted, 1);
  assert.equal(result.dropped, 2);
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)), [
    ["management.explanation.revenue", CITIZENS_NII, "fiscal_q", "2026-06-30"],
  ]);
  assert.deepEqual(await findReleaseCandidates(client), []);
});

test("a reply that stores nothing of text with sentences to store leaves the release to read again, and says why", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-clipped");
  const client = await connectedClient(t, databaseUrl);
  const sentence = "Revenue did not decline due to weaker demand, and gross margin expanded 200 bps on higher data center mix.";
  const paragraph = [
    "Gross margin declined 420 basis points year over year, primarily due to the $4.5 billion inventory charge associated with export controls on our flagship data center products.",
    "Operating income was further reduced by higher research and development investments in next-generation architecture and by expanded manufacturing capacity across our global supply chain.",
    "Demand from cloud service providers and enterprise customers remained strong in all major geographic regions, and channel inventory ended the quarter within our normal range of weeks.",
    "Looking ahead, management expects supply to improve in each of the next two quarters as new packaging capacity comes online.",
  ].join(" ");
  assert.ok(paragraph.length > 600, "the passage is too long to store, though each sentence is not");
  const deck = exhibit("EX-99.1", `<p>${CITIZENS_NII}</p>${slideDeck(CITIZENS_SLIDES)}${FILLER}`);
  const quoting = (...quotes: string[]) => ({ text: JSON.stringify({ quarter_end: null, statements: quotes.map((quote) => explains("other", "quarter", quote)) }) });
  const cases = [
    { name: "a clause of a sentence", submission: exhibit("EX-99.1", `<p>${sentence}</p>`), replies: [quoting("decline due to weaker demand")], cause: "misquoted" },
    { name: "sentences quoted in one piece too long to store", submission: exhibit("EX-99.1", `<p>${paragraph}</p>`), replies: [quoting(paragraph)], cause: "misquoted" },
    { name: "a slide of another prompt's text", submission: `${deck}\n${exhibit("EX-99.2", FILLER)}`, replies: [quoting(CITIZENS_NII), quoting(SLIDE_FRAGMENTS[0]!)], cause: "misquoted" },
    { name: "a reply cut off at the token limit", submission: exhibit("EX-99.1", `<p>${sentence}</p>`), replies: [{ text: '{"quarter_end":null,"statements":[{"kind":"explan', truncated: true }], cause: "truncated" },
  ];
  for (const [n, { name, submission, replies, cause }] of cases.entries()) {
    const seeded = await seedItem202(client, { name, cik: n + 1, accession: `000000000${n}-26-000001`, filedOn: "2026-07-16" });
    const candidate = (await findReleaseCandidates(client)).find((due) => due.claimId === seeded.claimId)!;
    let calls = 0;
    const llm: ExtractReleaseDeps["llm"] = { complete: async () => ({ ...replies[calls++]!, deployment: { channel: "test", model: "test-model" } }) };
    assert.deepEqual(await extractReleaseStatements({ db: client, llm, secClient: fakeSec(submission) }, candidate), { outcome: "unparseable", cause }, name);
    assert.equal(calls, replies.length, name);
    assert.deepEqual(await releaseClaims(client, seeded.documentId), [], name);
    assert.ok((await findReleaseCandidates(client, NEXT_DAY)).some((due) => due.claimId === seeded.claimId), `${name}: due the next day`);
  }
});

test("a run that finishes after another has read the release changes nothing and counts nothing", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-late-run");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client);
  const [candidate] = await findReleaseCandidates(client);
  const read = (text: string) => extractReleaseStatements({ db: client, llm: fakeLlm(text).llm, secClient: fakeSec(SUBMISSION) }, candidate!);
  const good = JSON.stringify({ quarter_end: "2025-04-27", statements: [explains("gross_margin", "quarter", H20_EXPLANATION), explains("revenue", "quarter", "Revenue grew because every hyperscaler doubled its orders.")] });
  assert.deepEqual(await read(good), { outcome: "extracted", dropped: 1 });
  const stored = async () => (await client.query(`select figures_tries, figures_tried_at, figures_read_at, (select count(*)::int from tool_call_logs where tool_name = 'extract_earnings_release') as audited from claims where claim_id = $1`, [candidate!.claimId])).rows;
  const before = await stored();
  assert.deepEqual(await read(good), { outcome: "noop", dropped: 0 });
  assert.deepEqual(await read("Sorry, I can't help with that."), { outcome: "noop", dropped: 0 });
  assert.deepEqual(await stored(), before);
});

test("a model call that fails is recorded for audit, and the filing stays a candidate", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-model-error");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client);
  const llm: ExtractReleaseDeps["llm"] = { complete: async () => { throw new Error("upstream 503"); } };
  const result = await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(SUBMISSION) });
  assert.equal(result.failed, 1);
  const calls = await client.query(`select 1 from tool_call_logs where tool_name = 'extract_earnings_release.prompt' and status = 'error'`);
  assert.equal(calls.rowCount, 1);
  // Not the filing's fault, so no try of it: a run the same day reads it again,
  // and someone has to act on it.
  assert.equal((await findReleaseCandidates(client)).length, 1);
  assert.equal(result.deferred, 0);
  assert.equal(drainIncomplete(result), true);
});

// A daily job over releases filed as their accession alone, the model answering
// `unreadable` ones with prose. A run gives the releases it fetched, in order.
// Each day's run starts a second earlier than the day before's, as launchd's may.
function dailyJob(db: QueryExecutor, unreadable: Set<string>) {
  return async (day: number, limit?: number) => {
    const read: string[] = [];
    const secClient = {
      fetchFiling: async ({ accession_number }: { accession_number: string }) => {
        read.push(accession_number);
        return { bytes: new TextEncoder().encode(`<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<html><body><p>Results of ${accession_number}.</p></body></html>\n</TEXT>\n</DOCUMENT>`) };
      },
    } as unknown as ExtractReleaseDeps["secClient"];
    const llm: ExtractReleaseDeps["llm"] = {
      complete: async (request) => {
        const asked = read.at(-1)!;
        assert.ok(request.messages.at(-1)!.content.includes(asked));
        return { text: unreadable.has(asked) ? "Sorry, I can't help with that." : '{"quarter_end":null,"statements":[]}', deployment: { channel: "test", model: "test-model" } };
      },
    };
    const result = await runReleaseExtractionDrain({ db, llm, secClient }, { now: new Date(Date.UTC(2026, 11, 19 + day, 0, 45, 0) - day * 1_000), limit });
    return { read, result };
  };
}

test("a limited run reads releases never tried first, newest filed first, then failed ones, longest waiting first", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-order");
  const client = await connectedClient(t, databaseUrl);
  // Four releases the model never reads, whose claim ids sort first and which
  // outnumber the run's limit.
  const stuck = [1, 2, 3, 4].map((n) => `0000000001-26-00000${n}`);
  for (const [at, accession] of stuck.entries()) {
    await seedItem202(client, { name: `Stuck ${at + 1}`, cik: at + 1, accession, filedOn: `2026-10-2${at + 1}`, claimId: `00000000-0000-4000-8000-00000000000${at + 1}` });
  }
  const run = dailyJob(client, new Set(stuck));
  const [first, second, third, fourth] = stuck;

  const day0 = await run(0, 3);
  assert.deepEqual(day0.read, [fourth, third, second]);

  // Two are filed the next day. They are read before anything that failed.
  for (const n of [1, 2]) {
    await seedItem202(client, { name: `New ${n}`, cik: 10 + n, accession: `0000000002-26-00000${n}`, filedOn: `2026-12-1${7 + n}`, claimId: `ffffffff-ffff-4fff-8fff-fffffffffff${n}` });
  }
  const day1 = await run(1, 3);
  assert.deepEqual(day1.read, ["0000000002-26-000002", "0000000002-26-000001", first]);
  assert.equal(day1.result.empty, 2);
  assert.equal(day1.result.unparseable, 1);
  assert.equal(day1.result.deferred, 4, "every failed release is counted, read in this run or not");
  assert.equal(drainIncomplete(day1.result), false);

  // Only failed ones are left: those of day 0 have waited longest.
  assert.deepEqual((await run(2, 3)).read, [fourth, third, second]);
  assert.deepEqual((await run(3, 3)).read, [first]);
});

test("a release whose reads keep failing is tried at growing gaps, up to 32 days, and never given up", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-gaps");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client);
  const unreadable = new Set([ACCESSION]);
  const run = dailyJob(client, unreadable);
  const tried: number[] = [];
  for (let day = 0; day < 159; day += 1) if ((await run(day)).read.length > 0) tried.push(day);
  assert.deepEqual(tried, [0, 1, 3, 7, 15, 31, 63, 95, 127]);
  // Read at last, it is done.
  unreadable.clear();
  const last = await run(159);
  assert.deepEqual(last.read, [ACCESSION]);
  assert.equal(last.result.empty, 1);
  assert.equal(last.result.deferred, 0);
  assert.deepEqual((await run(400)).read, []);
});

test("the job exits 0 when all it leaves is to be tried again, and 1 when SEC fails or a run stops before its end", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-exit");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client);
  await seedItem202(client, AMD_Q2);
  const dir = mkdtempSync(join(tmpdir(), "release-exit-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const replies = join(dir, "replies.json");
  writeFileSync(replies, JSON.stringify({ replies: [
    { match: "NVIDIA Announces Financial Results", text: JSON.stringify({ quarter_end: "2025-04-27", statements: [{ kind: "explanation", metric: "gross_margin", about: "quarter", quote: H20_EXPLANATION }] }) },
    { match: "AMD Reports Second Quarter 2025", text: "Sorry, I can't help with that." },
  ] }));
  // The job as launchd runs it, with SEC's answers standing in for the network.
  const job = (sec: string) => spawnSync(process.execPath, [
    "--experimental-strip-types", "--no-warnings", "--import", `data:text/javascript,${encodeURIComponent(sec)}`,
    fileURLToPath(new URL("../src/sec-earnings-release-cli.ts", import.meta.url)), "--limit", "5",
  ], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH, DATABASE_URL: databaseUrl, SEC_EDGAR_USER_AGENT: "market-agent test (test@example.com)", LLM_REPLAY_FILE: replies,
      LLM_CHANNELS: "test", LLM_TEST_PROTOCOL: "openai", LLM_TEST_BASE_URL: "http://127.0.0.1:9/v1", LLM_TEST_API_KEY: "unused", LLM_TEST_MODELS: "test-model", LITELLM_MODEL: "test/test-model",
    },
  });

  // A request that never answers leaves node nothing to run, and it stops.
  const hung = job("const timer = setTimeout; globalThis.setTimeout = (...args) => timer(...args).unref(); globalThis.fetch = () => new Promise(() => {});");
  assert.doesNotMatch(hung.stdout, /done:/);
  assert.equal(hung.status, 1, hung.stderr);

  const down = job('globalThis.fetch = async () => new Response("", { status: 503 });');
  assert.match(down.stdout, /2 failed/);
  assert.equal(down.status, 1);

  const up = job(`globalThis.fetch = async (url) => new Response(String(url).includes(${JSON.stringify(ACCESSION)}) ? ${JSON.stringify(SUBMISSION)} : ${JSON.stringify(AMD_Q2_SUBMISSION)});`);
  assert.match(up.stdout, /1 extracted.* 1 unparseable.* 0 failed.* 1 releases deferred/);
  assert.match(up.stdout, /^0000002488-25-000106: unparseable \(malformed\)$/m);
  assert.equal(up.status, 0, up.stderr);
});

test("a filing without EX-99 exhibits is marked processed without a model call", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-no-exhibits");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client);
  const { llm, calls } = fakeLlm('{"quarter_end":null,"statements":[]}');
  const bare = SUBMISSION.replace(/<DOCUMENT>\n<TYPE>EX-99[\s\S]*?<\/DOCUMENT>/g, "");
  const result = await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(bare) });
  assert.equal(result.no_exhibits, 1);
  assert.equal(calls.length, 0);
  assert.deepEqual(await findReleaseCandidates(client), []);
});

test("a limited drain reads at most that many releases and leaves the rest for the next run", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-drain-limit");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client);
  await seedItem202(client, { ...AMD_Q2 });
  const bare = SUBMISSION.replace(/<DOCUMENT>\n<TYPE>EX-99[\s\S]*?<\/DOCUMENT>/g, "");
  const result = await runReleaseExtractionDrain({ db: client, llm: fakeLlm("{}").llm, secClient: fakeSec(bare) }, { limit: 1 });
  assert.equal(result.no_exhibits, 1);
  assert.equal((await findReleaseCandidates(client)).length, 1);
});

// AMD's Q2 2025 8-K (Item 2.02), filed 2025-08-05, cut down. The MI308
// sentences are its EX-99.1's own (as in the chat golden dataset); the other
// lines are written for this test.
const AMD_CIK = 2488;
const AMD_Q2 = { name: "Advanced Micro Devices Inc", cik: AMD_CIK, accession: "0000002488-25-000106", filedOn: "2025-08-05" };
const MI308_EXPLANATION =
  "As previously announced, our second quarter results were impacted by the U.S. Government's export control on our AMD Instinct MI308 data center GPU products. For the quarter, these restrictions led to approximately $800 million in inventory and related charges.";
const AMD_YEAR_TO_DATE = "For the first six months of 2025, gross margin was lower primarily due to the MI308 inventory charges.";
const AMD_GUIDANCE = "For the third quarter of 2025, AMD expects revenue to be approximately $8.7 billion, plus or minus $300 million.";
const amdSubmission = (blocks: ReadonlyArray<string>) => [
  `<SEC-DOCUMENT>${AMD_Q2.accession}.txt`,
  "<DOCUMENT>\n<TYPE>EX-99.1\n<TEXT>\n<html><body>",
  ...blocks.map((block) => `<p>${block}</p>`),
  "</body></html>\n</TEXT>\n</DOCUMENT>",
  "</SEC-DOCUMENT>",
].join("\n");
const AMD_Q2_SUBMISSION = amdSubmission([
  "AMD Reports Second Quarter 2025 Financial Results",
  "Financial results for the three months ended June 28, 2025 are in the tables below.",
  MI308_EXPLANATION,
  AMD_YEAR_TO_DATE,
  AMD_GUIDANCE,
]);
const amdQ2Reply = (quarterEnd: string | null) => JSON.stringify({ quarter_end: quarterEnd, statements: [
  { kind: "explanation", metric: "gross_margin", about: "quarter", quote: MI308_EXPLANATION },
  { kind: "explanation", metric: "gross_margin", about: "other", quote: AMD_YEAR_TO_DATE },
  // Guidance explains no reported period, whatever the model calls it.
  { kind: "guidance", metric: "revenue", about: "quarter", quote: AMD_GUIDANCE },
] });

async function releaseClaims(client: { query: QueryExecutor["query"] }, documentId: string) {
  return (await client.query<{ claim_id: string; predicate: string; text_canonical: string; period_kind: string | null; period_end: string | null; bound_after_created: boolean | null }>(
    `select claim_id::text as claim_id, predicate, text_canonical, period_kind, period_end::text as period_end,
            period_bound_at > created_at as bound_after_created
       from claims
      where document_id = $1 and predicate <> 'material_event.guidance_update'
      order by predicate, text_canonical`,
    [documentId],
  )).rows;
}

const periodsOf = (claims: Awaited<ReturnType<typeof releaseClaims>>) =>
  claims.map((claim) => [claim.predicate, claim.text_canonical, claim.period_kind, claim.period_end]);

test("AMD's Q2 2025 release binds the MI308 explanation to the quarter ended 2025-06-28, and leaves guidance and year-to-date unbound", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-amd-q2");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const result = await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply("2025-06-28")).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  assert.equal(result.extracted, 1);
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)), [
    ["guidance.revenue", AMD_GUIDANCE, null, null],
    ["management.explanation.gross_margin", MI308_EXPLANATION, "fiscal_q", "2025-06-28"],
    ["management.explanation.gross_margin", AMD_YEAR_TO_DATE, null, null],
  ]);
});

test("a fourth-quarter release binds its year's explanation to the fiscal year and its quarter's to the quarter, ending the same day", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-q4");
  const client = await connectedClient(t, databaseUrl);
  const quarter = "Fourth quarter gross margin increased year-over-year primarily driven by a higher mix of Data Center revenue.";
  const year = "For 2024, gross margin increased year-over-year primarily driven by strong growth in the Data Center segment.";
  const seeded = await seedItem202(client, { ...AMD_Q2, accession: "0000002488-25-000012", filedOn: "2025-02-04" });
  const reply = JSON.stringify({ quarter_end: "2024-12-28", statements: [
    { kind: "explanation", metric: "gross_margin", about: "quarter", quote: quarter },
    { kind: "explanation", metric: "gross_margin", about: "year", quote: year },
  ] });
  const submission = amdSubmission(["AMD Reports Fourth Quarter and Full Year 2024 Financial Results", quarter, year]);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(reply).llm, secClient: fakeSec(submission) });
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)), [
    ["management.explanation.gross_margin", year, "fiscal_y", "2024-12-28"],
    ["management.explanation.gross_margin", quarter, "fiscal_q", "2024-12-28"],
  ]);
});

test("an extraction whose sentence matches only a superseded claim stores a current one, and leaves the superseded one as it was", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-superseded-match");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  // The MI308 sentence, stored once and since superseded by a correction.
  const retired = (await client.query<{ id: string }>(
    `insert into claims (document_id, predicate, text_canonical, polarity, modality, reported_by_source_id,
                         attributed_to_type, attributed_to_id, confidence, status, superseded_at)
     select document_id, 'management.explanation.gross_margin', $2, 'neutral', 'quoted', reported_by_source_id,
            'issuer', attributed_to_id, 0.8, 'extracted', now()
       from claims where claim_id = $1
     returning claim_id::text as id`,
    [seeded.claimId, MI308_EXPLANATION],
  )).rows[0]!.id;
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply("2025-06-28")).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  const stored = (await client.query<{ claim_id: string; period_kind: string | null; period_end: string | null; superseded: boolean }>(
    `select claim_id::text as claim_id, period_kind, period_end::text as period_end, superseded_at is not null as superseded
       from claims where text_canonical = $1 order by superseded`,
    [MI308_EXPLANATION],
  )).rows;
  assert.deepEqual(stored.map((claim) => [claim.period_kind, claim.period_end, claim.superseded]), [
    ["fiscal_q", "2025-06-28", false],
    [null, null, true],
  ]);
  assert.equal(stored[1]!.claim_id, retired);
  assert.notEqual(stored[0]!.claim_id, retired);
});

test("two Item 2.02 claims of one release, extracted at once, store each sentence once", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-concurrent");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const second = (await client.query<{ id: string }>(
    `insert into claims (document_id, predicate, text_canonical, polarity, modality, reported_by_source_id,
                         attributed_to_type, attributed_to_id, effective_time, confidence, status)
     select document_id, predicate, text_canonical, polarity, modality, reported_by_source_id,
            attributed_to_type, attributed_to_id, effective_time, confidence, status
       from claims where claim_id = $1
     returning claim_id::text as id`,
    [seeded.claimId],
  )).rows[0]!.id;
  await client.query(`insert into claim_arguments (claim_id, subject_kind, subject_id, role) values ($1, 'issuer', $2, 'subject')`, [second, seeded.issuerId]);
  const candidates = await findReleaseCandidates(client);
  assert.equal(candidates.length, 2);

  // Each extraction on its own connection waits, after its first sentence
  // lookup, for the other's (or a second), so unserialized both look before
  // either stores.
  let looked = 0;
  let bothLooked!: () => void;
  const met = new Promise<void>((resolve) => { bothLooked = resolve; });
  const racing = async (): Promise<QueryExecutor> => {
    const session = await connectedClient(t, databaseUrl);
    return {
      query: async (text, values) => {
        const result = await session.query(text, values);
        if (text.includes("text_canonical = $3")) {
          if (++looked === 2) bothLooked();
          await Promise.race([met, new Promise((resolve) => setTimeout(resolve, 1_000))]);
        }
        return result as never;
      },
    };
  };
  const { llm } = fakeLlm(amdQ2Reply("2025-06-28"));
  const sessions = [await racing(), await racing()];
  const outcomes = await Promise.all(candidates.map((candidate, n) => extractReleaseStatements({ db: sessions[n]!, llm, secClient: fakeSec(AMD_Q2_SUBMISSION) }, candidate)));
  assert.deepEqual(outcomes.map((read) => read.outcome), ["extracted", "extracted"]);
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)), [
    ["guidance.revenue", AMD_GUIDANCE, null, null],
    ["management.explanation.gross_margin", MI308_EXPLANATION, "fiscal_q", "2025-06-28"],
    ["management.explanation.gross_margin", AMD_YEAR_TO_DATE, null, null],
  ]);
});

test("a reply whose quarter end is written in words, with a statement of no about, is stored unbound and the release marked read", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-tolerant-reply");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const reply = JSON.stringify({ quarter_end: "June 28, 2025", statements: [
    { kind: "explanation", metric: "gross_margin", about: "quarter", quote: MI308_EXPLANATION },
    { kind: "explanation", metric: "gross_margin", quote: AMD_YEAR_TO_DATE },
  ] });
  const result = await runReleaseExtractionDrain({ db: client, llm: fakeLlm(reply).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  assert.equal(result.extracted, 1);
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)), [
    ["management.explanation.gross_margin", MI308_EXPLANATION, null, null],
    ["management.explanation.gross_margin", AMD_YEAR_TO_DATE, null, null],
  ]);
  assert.deepEqual(await findReleaseCandidates(client), []);
});

// AMD's release with a long CFO commentary after it, so it is read in three
// prompts, and a scripted reply for each call in turn.
const AMD_Q2_MARGIN = "Second quarter gross margin was 40%, down primarily due to the MI308 inventory charges.";
const AMD_Q2_LONG_SUBMISSION = amdSubmission(["AMD Reports Second Quarter 2025 Financial Results", MI308_EXPLANATION, AMD_Q2_MARGIN])
  .replace("</SEC-DOCUMENT>", "<DOCUMENT>\n<TYPE>EX-99.2\n<TEXT>\n<html><body>" +
    Array.from({ length: 1_500 }, (_, n) => `<p>Paragraph ${n} restates a figure from the quarter.</p>`).join("") +
    "</body></html>\n</TEXT>\n</DOCUMENT>\n</SEC-DOCUMENT>");
function scriptedLlm(replies: ReadonlyArray<object>): { llm: ExtractReleaseDeps["llm"]; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    llm: {
      complete: async (request) => {
        calls.push(request.messages.map((message) => message.content).join("\n"));
        return { text: JSON.stringify(replies[calls.length - 1]), deployment: { channel: "test", model: "test-model" } };
      },
    },
  };
}
const explains = (metric: string, about: string, quote: string) => ({ kind: "explanation", metric, about, quote });

test("a sentence two prompts say are about different periods stays unbound, for every metric it explains", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-about-disagree");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const { llm, calls } = scriptedLlm([
    { quarter_end: "2025-06-28", statements: [explains("gross_margin", "quarter", MI308_EXPLANATION), explains("gross_margin", "quarter", AMD_Q2_MARGIN)] },
    { quarter_end: "2025-06-28", statements: [explains("gross_margin", "year", MI308_EXPLANATION), explains("operating_income", "year", MI308_EXPLANATION)] },
    { quarter_end: "2025-06-28", statements: [explains("gross_margin", "quarter", MI308_EXPLANATION)] },
  ]);
  await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(AMD_Q2_LONG_SUBMISSION) });
  assert.equal(calls.length, 3);
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)), [
    ["management.explanation.gross_margin", MI308_EXPLANATION, null, null],
    ["management.explanation.gross_margin", AMD_Q2_MARGIN, "fiscal_q", "2025-06-28"],
    ["management.explanation.operating_income", MI308_EXPLANATION, null, null],
  ]);
});

test("a release whose prompts name different quarter ends binds none of its claims", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-end-disagree");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const statements = [explains("gross_margin", "quarter", MI308_EXPLANATION), explains("gross_margin", "quarter", AMD_Q2_MARGIN)];
  const { llm, calls } = scriptedLlm([
    { quarter_end: "2025-06-28", statements },
    { quarter_end: "2025-03-29", statements },
    { quarter_end: "2025-06-28", statements },
  ]);
  const result = await runReleaseExtractionDrain({ db: client, llm, secClient: fakeSec(AMD_Q2_LONG_SUBMISSION) });
  assert.equal(calls.length, 3);
  assert.equal(result.extracted, 1);
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)), [
    ["management.explanation.gross_margin", MI308_EXPLANATION, null, null],
    ["management.explanation.gross_margin", AMD_Q2_MARGIN, null, null],
  ]);
});

// A rebind reply naming quarterEnd and, for each statement the prompt lists,
// what aboutOf says it is about; and the statements each call listed.
function rebindLlm(quarterEnd: string | null, aboutOf: (statement: string) => string): { llm: ExtractReleaseDeps["llm"]; listed: string[][] } {
  const listed: string[][] = [];
  return {
    listed,
    llm: {
      complete: async (request) => {
        const statements = [...request.messages.at(-1)!.content.matchAll(/^(\d+)\. (.+)$/gm)].map((line) => line[2]!);
        listed.push(statements);
        const about = Object.fromEntries(statements.map((statement, n) => [String(n + 1), aboutOf(statement)]));
        return { text: JSON.stringify({ quarter_end: quarterEnd, about }), deployment: { channel: "test", model: "test-model" } };
      },
    },
  };
}

const tableCounts = async (client: { query: QueryExecutor["query"] }) => (await client.query<{ claims: number; evidence: number; arguments: number }>(
  `select (select count(*) from claims)::int as claims, (select count(*) from claim_evidence)::int as evidence,
          (select count(*) from claim_arguments)::int as arguments`,
)).rows[0];

test("a rebind asks what each stored explanation is about, and binds them in place: no new rows, the same ids", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const submission = amdSubmission(["AMD Reports Second Quarter 2025 Financial Results", MI308_EXPLANATION, AMD_Q2_MARGIN, AMD_GUIDANCE]);
  // Read once with no quarter end, as a release read before #542 was.
  await runReleaseExtractionDrain({ db: client, secClient: fakeSec(submission), llm: scriptedLlm([{ quarter_end: null, statements: [
    explains("gross_margin", "quarter", MI308_EXPLANATION),
    explains("operating_income", "quarter", MI308_EXPLANATION),
    explains("gross_margin", "quarter", AMD_Q2_MARGIN),
    { kind: "guidance", metric: "revenue", about: "other", quote: AMD_GUIDANCE },
  ] }]).llm });
  const before = await releaseClaims(client, seeded.documentId);
  assert.deepEqual(before.map((claim) => claim.period_end), [null, null, null, null]);
  const counted = await tableCounts(client);

  const { llm, listed } = rebindLlm("2025-06-28", () => "quarter");
  const result = await runRebindDrain({ db: client, llm, secClient: fakeSec(submission) });
  assert.deepEqual(result, { bound: 1, unbound: 0, unparseable: 0, noop: 0, unasked: 0, failed: 0, unlocated: 0 });
  // The model is shown each stored explanation once, and no guidance.
  assert.deepEqual(listed, [[MI308_EXPLANATION, AMD_Q2_MARGIN]]);
  const after = await releaseClaims(client, seeded.documentId);
  assert.deepEqual(after.map((claim) => claim.claim_id), before.map((claim) => claim.claim_id), "the same claims, so citations of them stay");
  assert.deepEqual(periodsOf(after), [
    ["guidance.revenue", AMD_GUIDANCE, null, null],
    ["management.explanation.gross_margin", MI308_EXPLANATION, "fiscal_q", "2025-06-28"],
    ["management.explanation.gross_margin", AMD_Q2_MARGIN, "fiscal_q", "2025-06-28"],
    ["management.explanation.operating_income", MI308_EXPLANATION, "fiscal_q", "2025-06-28"],
  ]);
  assert.ok(after.slice(1).every((claim) => claim.bound_after_created), "bound when rebound, not backdated to the claim's creation");
  assert.deepEqual(await tableCounts(client), counted);
  assert.deepEqual(await findRebindCandidates(client), []);
});

test("a rebind whose reply names no quarter end marks the release read, so a second selects nothing until --retry", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-unbound");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => candidate.sentences), [[MI308_EXPLANATION, AMD_YEAR_TO_DATE]]);

  const first = rebindLlm(null, () => "quarter");
  assert.deepEqual(await runRebindDrain({ db: client, llm: first.llm, secClient: fakeSec(AMD_Q2_SUBMISSION) }), { bound: 0, unbound: 1, unparseable: 0, noop: 0, unasked: 0, failed: 0, unlocated: 0 });
  assert.equal(first.listed.length, 1);
  assert.deepEqual((await releaseClaims(client, seeded.documentId)).map((claim) => claim.period_end), [null, null, null]);
  const second = rebindLlm("2025-06-28", () => "quarter");
  assert.deepEqual(await runRebindDrain({ db: client, llm: second.llm, secClient: fakeSec(AMD_Q2_SUBMISSION) }), { bound: 0, unbound: 0, unparseable: 0, noop: 0, unasked: 0, failed: 0, unlocated: 0 });
  assert.equal(second.listed.length, 0, "no model call");
  // The mark is period_read_at: enriched_at keeps meaning "a batch step
  // processed this Item 2.02 claim", and stays unset on explanations.
  assert.deepEqual(await explanationMarks(client), [{ enriched: false, read: true }, { enriched: false, read: true }]);

  assert.equal(await clearRebindMarks(client), 2);
  assert.deepEqual(await explanationMarks(client), [{ enriched: false, read: false }, { enriched: false, read: false }]);
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => candidate.documentId), [seeded.documentId]);
});

const explanationMarks = async (client: { query: QueryExecutor["query"] }) => (await client.query<{ enriched: boolean; read: boolean }>(
  `select enriched_at is not null as enriched, period_read_at is not null as read
     from claims where predicate like 'management.explanation.%' order by text_canonical`,
)).rows;

test("a rebind reply of the wrong shape leaves the release unread, and the drain incomplete", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-unparseable");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });

  const result = await runRebindDrain({ db: client, llm: fakeLlm('{"quarter_end":"June 28, 2025","about":{"1":"quarter","2":"other"}}').llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  assert.deepEqual(result, { bound: 0, unbound: 0, unparseable: 1, noop: 0, unasked: 0, failed: 0, unlocated: 0 });
  assert.equal(drainIncomplete(result), true);
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => candidate.documentId), [seeded.documentId]);
});

test("a stored sentence no prompt holds is not asked about, stays unread, and is counted unlocated", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-unlocated");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });

  // The exhibit as fetched now no longer holds the year-to-date sentence.
  const changed = amdSubmission(["AMD Reports Second Quarter 2025 Financial Results", MI308_EXPLANATION, AMD_GUIDANCE]);
  const { llm, listed } = rebindLlm("2025-06-28", () => "quarter");
  const result = await runRebindDrain({ db: client, llm, secClient: fakeSec(changed) });
  assert.deepEqual(result, { bound: 1, unbound: 0, unparseable: 0, noop: 0, unasked: 0, failed: 0, unlocated: 1 });
  assert.equal(drainIncomplete(result), true, "an unlocated sentence is left for the next run");
  assert.deepEqual(listed, [[MI308_EXPLANATION]]);
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => [candidate.documentId, candidate.sentences]), [[seeded.documentId, [AMD_YEAR_TO_DATE]]]);
});

test("a release none of whose stored sentences a prompt holds is not asked about, stays unread, and leaves the drain incomplete", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-none-located");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });

  const { llm, listed } = rebindLlm("2025-06-28", () => "quarter");
  const changed = amdSubmission(["AMD Reports Second Quarter 2025 Financial Results", AMD_GUIDANCE]);
  const result = await runRebindDrain({ db: client, llm, secClient: fakeSec(changed) });
  assert.deepEqual(result, { bound: 0, unbound: 0, unparseable: 0, noop: 0, unasked: 1, failed: 0, unlocated: 2 });
  assert.equal(drainIncomplete(result), true);
  assert.equal(listed.length, 0, "no model call");
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => [candidate.documentId, candidate.sentences]), [[seeded.documentId, [MI308_EXPLANATION, AMD_YEAR_TO_DATE]]]);
});

test("a release with no sentence located does not count against --limit, so a later release is still read", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-limit-unlocated");
  const client = await connectedClient(t, databaseUrl);
  // Both filed after the quarter the reply names, so whichever comes first by
  // document id, the other binds to it.
  await seedItem202(client, { name: "NVIDIA Corp", cik: NVDA_CIK, accession: ACCESSION, filedOn: AMD_Q2.filedOn });
  await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  const candidates = await findRebindCandidates(client);
  assert.equal(candidates.length, 2);
  const first = candidates[0]!;

  // The first release's exhibit no longer holds its sentences; the second's does.
  const changed = fakeSec(amdSubmission(["AMD Reports Second Quarter 2025 Financial Results", AMD_GUIDANCE]));
  const unchanged = fakeSec(AMD_Q2_SUBMISSION);
  const secClient = {
    fetchFiling: (input: { accession_number: string }) => (input.accession_number === first.accession ? changed : unchanged).fetchFiling(input as never),
  } as unknown as ExtractReleaseDeps["secClient"];
  const { llm, listed } = rebindLlm("2025-06-28", () => "quarter");
  const result = await runRebindDrain({ db: client, llm, secClient }, { limit: 1 });
  assert.deepEqual(result, { bound: 1, unbound: 0, unparseable: 0, noop: 0, unasked: 1, failed: 0, unlocated: 2 });
  assert.equal(drainIncomplete(result), true);
  assert.deepEqual(listed, [[MI308_EXPLANATION, AMD_YEAR_TO_DATE]]);
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => candidate.documentId), [first.documentId]);
});

test("a rebind of a release with no EX-99 exhibits fails, asks nothing and marks nothing", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-no-exhibits");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });

  const { llm, listed } = rebindLlm("2025-06-28", () => "quarter");
  const bare = `<SEC-DOCUMENT>${AMD_Q2.accession}.txt\n</SEC-DOCUMENT>`;
  const result = await runRebindDrain({ db: client, llm, secClient: fakeSec(bare) });
  assert.deepEqual(result, { bound: 0, unbound: 0, unparseable: 0, noop: 0, unasked: 0, failed: 1, unlocated: 0 });
  assert.equal(drainIncomplete(result), true);
  assert.equal(listed.length, 0, "no model call");
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => [candidate.documentId, candidate.sentences]), [[seeded.documentId, [MI308_EXPLANATION, AMD_YEAR_TO_DATE]]]);
});

test("a rebind reads at most --limit releases",{ skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-limit");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client);
  await seedItem202(client, AMD_Q2);
  // Each read once with no quarter end.
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  assert.equal((await findRebindCandidates(client)).length, 2);

  const { llm, listed } = rebindLlm(null, () => "other");
  const limited = await runRebindDrain({ db: client, llm, secClient: fakeSec(AMD_Q2_SUBMISSION) }, { limit: 1 });
  assert.deepEqual(limited, { bound: 0, unbound: 1, unparseable: 0, noop: 0, unasked: 0, failed: 0, unlocated: 0 });
  assert.equal(listed.length, 1);
  assert.equal((await findRebindCandidates(client)).length, 1);
});

test("a release whose only bound explanation is superseded is rebound for its current unbound one, and the superseded one is left as it was", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-rebind-superseded");
  const client = await connectedClient(t, databaseUrl);
  await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply(null)).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  // The MI308 claim, bound to a calendar quarter's end and then superseded.
  await client.query(
    `update claims set period_kind = 'fiscal_q', period_end = '2025-06-30', period_bound_at = now(), superseded_at = now()
      where text_canonical = $1`,
    [MI308_EXPLANATION],
  );
  assert.deepEqual((await findRebindCandidates(client)).map((candidate) => candidate.sentences), [[AMD_YEAR_TO_DATE]]);
  const { llm, listed } = rebindLlm("2025-06-28", () => "quarter");
  assert.equal((await runRebindDrain({ db: client, llm, secClient: fakeSec(AMD_Q2_SUBMISSION) })).bound, 1);
  assert.deepEqual(listed, [[AMD_YEAR_TO_DATE]]);
  const mi308 = (await client.query<{ period_end: string }>(`select period_end::text as period_end from claims where text_canonical = $1`, [MI308_EXPLANATION])).rows;
  assert.deepEqual(mi308, [{ period_end: "2025-06-30" }]);
});

// #733: the figures of AMD's Q2 2025 release, its sentences cut down.
const AMD_REVENUE_RESULT = "Second quarter revenue was $7.7 billion.";
const AMD_MARGIN_RESULT = "On a non-GAAP basis, gross margin was 43%, operating income was $897 million and diluted earnings per share was $0.48.";
const AMD_MARGIN_GUIDANCE = "Non-GAAP gross margin is expected to be approximately 54%.";
const AMD_YEAR_GUIDANCE = "For the full year 2025, AMD expects revenue to grow approximately 30%.";
const AMD_FIGURES_SUBMISSION = amdSubmission([
  "AMD Reports Second Quarter 2025 Financial Results",
  "Financial results for the three months ended June 28, 2025 are in the tables below.",
  AMD_REVENUE_RESULT,
  AMD_MARGIN_RESULT,
  AMD_GUIDANCE,
  AMD_MARGIN_GUIDANCE,
  AMD_YEAR_GUIDANCE,
]);
const amdFiguresReply = (quarterEnd: string | null) => JSON.stringify({ quarter_end: quarterEnd, statements: [
  { kind: "result", metric: "revenue", about: "quarter", quote: AMD_REVENUE_RESULT, figures: [{ basis: "gaap", value: "$7.7 billion" }] },
  // One sentence states three metrics, each figure naming its own.
  { kind: "result", metric: "gross_margin", about: "quarter", quote: AMD_MARGIN_RESULT, figures: [
    { basis: "non_gaap", value: "43%" },
    { metric: "operating_income", basis: "non_gaap", value: "$897 million" },
    { metric: "eps", basis: "non_gaap", value: "$0.48" },
  ] },
  { kind: "guidance", metric: "revenue", about: "other", target: "next_quarter", quote: AMD_GUIDANCE, figures: [{ basis: "gaap", value: "approximately $8.7 billion", plus_minus: "$300 million" }] },
  // The sentence says non-GAAP; read as GAAP, it waits for review.
  { kind: "guidance", metric: "gross_margin", about: "other", target: "next_quarter", quote: AMD_MARGIN_GUIDANCE, figures: [{ basis: "non_gaap", value: "54%" }, { basis: "gaap", value: "54%" }] },
  // A full year's guide is no next quarter's, so it is a claim with no figure.
  { kind: "guidance", metric: "revenue", about: "other", target: "other", quote: AMD_YEAR_GUIDANCE, figures: [{ basis: "gaap", value: "30%" }] },
] });

async function releaseFigures(client: { query: QueryExecutor["query"] }) {
  return (await client.query<{ kind: string; metric: string; basis: string; low: string; high: string; quote: string; claim_predicate: string | null }>(
    `select f.kind, f.metric, f.basis, f.low::text as low, f.high::text as high, f.quote, c.predicate as claim_predicate
       from earnings_release_figures f left join claims c on c.claim_id = f.claim_id
      order by f.kind, f.metric, f.basis`,
  )).rows.map((row) => [row.kind, row.metric, row.basis, Number(row.low), Number(row.high), row.quote, row.claim_predicate]);
}

test("a release's next-quarter guides and its quarter's actuals are stored as figures on their stated basis, and a parse its sentence does not bear out waits for review", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-figures");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const result = await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdFiguresReply("2025-06-28")).llm, secClient: fakeSec(AMD_FIGURES_SUBMISSION) });
  assert.equal(result.extracted, 1);
  assert.deepEqual(
    (await client.query(`select document_id::text as document_id, issuer_id::text as issuer_id, quarter_end::text as quarter_end, filed_on::text as filed_on from earnings_release_quarters`)).rows,
    [{ document_id: seeded.documentId, issuer_id: seeded.issuerId, quarter_end: "2025-06-28", filed_on: "2025-08-05" }],
  );
  assert.deepEqual(await releaseFigures(client), [
    ["guidance", "gross_margin", "non_gaap", 54, 54, AMD_MARGIN_GUIDANCE, "guidance.gross_margin"],
    ["guidance", "revenue", "gaap", 8.4e9, 9.0e9, AMD_GUIDANCE, "guidance.revenue"],
    ["result", "eps", "non_gaap", 0.48, 0.48, AMD_MARGIN_RESULT, null],
    ["result", "gross_margin", "non_gaap", 43, 43, AMD_MARGIN_RESULT, null],
    ["result", "operating_income", "non_gaap", 897e6, 897e6, AMD_MARGIN_RESULT, null],
    ["result", "revenue", "gaap", 7.7e9, 7.7e9, AMD_REVENUE_RESULT, null],
  ]);
  // Actuals are figures, never claims, so no reader takes "revenue was $7.7
  // billion" for a certified figure.
  assert.deepEqual((await releaseClaims(client, seeded.documentId)).map((claim) => [claim.predicate, claim.text_canonical]), [
    ["guidance.gross_margin", AMD_MARGIN_GUIDANCE],
    ["guidance.revenue", AMD_YEAR_GUIDANCE],
    ["guidance.revenue", AMD_GUIDANCE],
  ]);
  const queued = (await client.query<{ kind: string; reason: string; status: string; source_id: string; candidate: Record<string, unknown> }>(
    `select kind, reason, status, source_id::text as source_id, candidate from fact_review_queue`,
  )).rows;
  assert.equal(queued.length, 1);
  assert.deepEqual([queued[0]!.kind, queued[0]!.status, queued[0]!.reason], ["release_figure", "queued", 'its sentence does not state "54%" as a GAAP figure']);
  assert.deepEqual(
    [queued[0]!.candidate.document_id, queued[0]!.candidate.kind, queued[0]!.candidate.metric, queued[0]!.candidate.quote, queued[0]!.candidate.figure],
    [seeded.documentId, "guidance", "gross_margin", AMD_MARGIN_GUIDANCE, { basis: "gaap", value: "54%" }],
  );
  assert.equal(typeof queued[0]!.candidate.claim_id, "string");
  // Read for its figures, so no longer a candidate.
  assert.deepEqual(
    (await client.query(`select enriched_at is not null as enriched, figures_read_at is not null as read from claims where claim_id = $1`, [seeded.claimId])).rows,
    [{ enriched: true, read: true }],
  );
  assert.deepEqual(await findReleaseCandidates(client), []);
});

test("a release whose quarter end is unknown stores its claims but no figure, and queues none", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-figures-no-quarter");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdFiguresReply(null)).llm, secClient: fakeSec(AMD_FIGURES_SUBMISSION) });
  assert.equal((await releaseClaims(client, seeded.documentId)).length, 3);
  assert.deepEqual(await releaseFigures(client), []);
  assert.equal((await client.query(`select 1 from earnings_release_quarters`)).rowCount, 0);
  assert.equal((await client.query(`select 1 from fact_review_queue`)).rowCount, 0);
});

test("a release read before figures existed is read once more for them, keeping its claims and their ids", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-figures-reread");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  // The read before #733: claims only, the Item 2.02 claim marked enriched.
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(amdQ2Reply("2025-06-28")).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  await client.query(`update claims set figures_read_at = null where claim_id = $1`, [seeded.claimId]);
  await client.query(`delete from earnings_release_figures`);
  const before = await releaseClaims(client, seeded.documentId);

  const reread = await runReleaseExtractionDrain({ db: client, llm: fakeLlm(JSON.stringify({ quarter_end: "2025-06-28", statements: [
    { kind: "explanation", metric: "gross_margin", about: "quarter", quote: MI308_EXPLANATION },
    { kind: "guidance", metric: "revenue", about: "other", target: "next_quarter", quote: AMD_GUIDANCE, figures: [{ basis: "gaap", value: "approximately $8.7 billion", plus_minus: "$300 million" }] },
  ] })).llm, secClient: fakeSec(AMD_Q2_SUBMISSION) });
  assert.equal(reread.extracted, 1);
  assert.deepEqual(await releaseClaims(client, seeded.documentId), before);
  const guidanceClaim = before.find((claim) => claim.predicate === "guidance.revenue")!;
  assert.deepEqual(
    (await client.query(`select claim_id::text as claim_id, low::text as low from earnings_release_figures`)).rows,
    [{ claim_id: guidanceClaim.claim_id, low: "8400000000" }],
  );
  assert.deepEqual(await findReleaseCandidates(client), []);
});

// Exhibit text as main's canonicalText stored it before #733: "&minus;" and
// "&shy;" undecoded, U+2011 and a soft hyphen kept.
const MAIN_ENTITIES: Readonly<Record<string, string>> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', mdash: "-", ndash: "-", hellip: "...",
};
const mainCanonicalText = (markup: string) => markup
  .replace(/<[^>]+>/g, " ")
  .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) =>
    name[0] === "#" ? String.fromCodePoint(name[1]?.toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1))) : MAIN_ENTITIES[name.toLowerCase()] ?? entity)
  .replace(/[‘’‚′]/g, "'")
  .replace(/[“”„″]/g, '"')
  .replace(/[–—−]/g, "-")
  .replace(/\s+/g, " ")
  .trim();

test("a claim stored in the form before #733 is found again by the re-read and located by the rebind, never stored twice", { skip: !dockerAvailable(), timeout: 180_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "release-old-form");
  const client = await connectedClient(t, databaseUrl);
  const seeded = await seedItem202(client, AMD_Q2);
  const explanationHtml = "Non&#8209;GAAP gross margin was lower, driven by a &minus;$0.8 billion inven­tory charge for the MI308.";
  const guidanceHtml = "For the third quarter of 2025, AMD expects Non‑GAAP operating expenses of approxi&shy;mately $2.6 billion.";
  // Doubly encoded, so its canonical text keeps "&#8217;": stored now, it is found as stored.
  const encodedHtml = "Operating income rose on AMD&amp;#8217;s data center sales in the quarter.";
  const [explanation, guidance, encoded] = [explanationHtml, guidanceHtml, encodedHtml].map(canonicalText);
  const old = new Map([explanation, guidance].map((text, n) => [text, mainCanonicalText([explanationHtml, guidanceHtml][n]!)]));
  for (const [text, stored] of old) assert.notEqual(stored, text, "the test stores a form that differs");
  const submission = amdSubmission(["AMD Reports Second Quarter 2025 Financial Results", explanationHtml, guidanceHtml, encodedHtml]);
  const reply = JSON.stringify({ quarter_end: null, statements: [
    explains("gross_margin", "quarter", explanation!),
    // Copied as the filing spells it, so its canonical text is in the exhibit's.
    explains("operating_income", "quarter", encodedHtml),
    { kind: "guidance", metric: "operating_expenses", about: "other", target: "next_quarter", quote: guidance },
  ] });
  await runReleaseExtractionDrain({ db: client, llm: fakeLlm(reply).llm, secClient: fakeSec(submission) });
  // As main stored them, and before figures were read.
  for (const [text, stored] of old) await client.query(`update claims set text_canonical = $2 where text_canonical = $1`, [text, stored]);
  await client.query(`update claims set figures_read_at = null where claim_id = $1`, [seeded.claimId]);
  const before = await releaseClaims(client, seeded.documentId);
  assert.deepEqual(before.map((claim) => claim.text_canonical).sort(), [...old.values(), encoded].sort());

  assert.equal((await runReleaseExtractionDrain({ db: client, llm: fakeLlm(reply).llm, secClient: fakeSec(submission) })).extracted, 1);
  assert.deepEqual(await releaseClaims(client, seeded.documentId), before, "the re-read finds each stored claim, and stores no second one");

  const { llm, listed } = rebindLlm("2025-06-28", () => "quarter");
  assert.deepEqual(await runRebindDrain({ db: client, llm, secClient: fakeSec(submission) }), { bound: 1, unbound: 0, unparseable: 0, noop: 0, unasked: 0, failed: 0, unlocated: 0 });
  assert.deepEqual(listed, [[explanation, encoded]], "the model is shown each sentence as the exhibit has it now");
  assert.deepEqual(periodsOf(await releaseClaims(client, seeded.documentId)).filter((claim) => claim[0] !== "guidance.operating_expenses"), [
    ["management.explanation.gross_margin", old.get(explanation!), "fiscal_q", "2025-06-28"],
    ["management.explanation.operating_income", encoded, "fiscal_q", "2025-06-28"],
  ]);
});
