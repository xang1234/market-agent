// subjectMentionsIn reads every real question in test/subject-mention-corpus.tsv
// as that file expects (#934). A changed reading fails here until `npm run
// corpus:update` rewrites the file, so the PR diff shows each question whose
// companies it moves.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { subjectMentionsIn } from "../src/subject-extraction.ts";

const CORPUS = join(import.meta.dirname, "subject-mention-corpus.tsv");

function reading(question: string): string {
  const mentions = subjectMentionsIn(question).map((mention) => (mention.name ? `"${mention.text}"` : mention.text));
  return mentions.length > 0 ? mentions.join(" ") : "-";
}

test("subjectMentionsIn reads each real question as subject-mention-corpus.tsv expects", () => {
  const lines = readFileSync(CORPUS, "utf8").split("\n").filter(Boolean);
  const rows = lines.filter((line) => !line.startsWith("#")).map((line) => line.split("\t"));
  const got = rows.map(([source, question]) => [source, question, reading(question!)].join("\t"));
  const update = process.env.UPDATE_READER_CORPUS === "1";
  if (update) writeFileSync(CORPUS, [...lines.filter((line) => line.startsWith("#")), ...got].join("\n") + "\n");
  const want = update ? got : rows.map((row) => row.join("\t"));
  const moved = want.flatMap((line, at) => (line === got[at] ? [] : [`- ${line}`, `+ ${got[at]}`]));
  assert.ok(moved.length === 0, [
    "subjectMentionsIn reads these questions differently from test/subject-mention-corpus.tsv (- expected, + now):",
    ...moved,
    "If the change is intended, run `npm run corpus:update` in services/chat and commit the file.",
  ].join("\n"));
});
