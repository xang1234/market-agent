import assert from "node:assert/strict";
import test from "node:test";

import { MemoryObjectStore, type ObjectStore } from "../../evidence/src/object-store.ts";
import { ObjectTooLargeError } from "../../evidence/src/s3-object-store.ts";
import { tenKAnalystSections } from "../../evidence/src/sec-10k-sections.ts";
import { stableUuid } from "../src/chat-ids.ts";
import { filingDisclosures, readFilingText, searchFilingTexts, type StoredFiling } from "../src/filing-text.ts";
import { RISKS_2025, RISKS_2026, tenKHtml } from "./filing-text-fixtures.ts";

const encode = (html: string) => new TextEncoder().encode(html);

async function stored(store: ObjectStore, html: string, filedOn: string): Promise<StoredFiling> {
  const { blob } = await store.put(encode(html));
  return {
    document_id: stableUuid(`filing-text-test:doc:${filedOn}`), source_id: stableUuid(`filing-text-test:source:${filedOn}`), form: "10-K", filed_on: filedOn,
    accession: `0001045810-${filedOn.slice(2, 4)}-000001`, url: `https://www.sec.gov/${filedOn}`, raw_blob_id: blob.raw_blob_id,
  };
}

test("each passage is a verbatim slice of its section's text, with the filing's ids, form, date and section", async () => {
  const store = new MemoryObjectStore();
  const html = tenKHtml(RISKS_2026);
  const filing = await stored(store, html, "2026-02-26");
  const { passages, notes } = searchFilingTexts([await readFilingText(store, filing)], "foundries wafer capacity");
  assert.deepEqual(notes, []);
  assert.ok(passages.length > 0);
  const sections = tenKAnalystSections(html);
  for (const passage of passages) {
    const item = { business: "1", risk_factors: "1A", mdna: "7", market_risk: "7A", financial_statements: "8" }[passage.section as "business"] as "1";
    const section = sections[item];
    assert.ok(!("error" in section));
    assert.equal(passage.quote, section.text.slice(passage.start_offset, passage.end_offset));
    assert.deepEqual([passage.document_id, passage.source_id, passage.form, passage.filed_on], [filing.document_id, filing.source_id, "10-K", "2026-02-26"]);
  }
  assert.equal(passages[0]!.section, "risk_factors");
  assert.equal(passages[0]!.section_title, "Risk Factors");
  assert.match(passages[0]!.quote, /third-party foundries to manufacture our wafers/u);

  // One section asked for: nothing from the others.
  const mdna = searchFilingTexts([await readFilingText(store, filing)], "revenue demand accelerators", "mdna");
  assert.ok(mdna.passages.length > 0 && mdna.passages.every((passage) => passage.section === "mdna"));
});

test("text that cannot be read says why, with its cause, and is never read as saying nothing", async () => {
  const filing = await stored(new MemoryObjectStore(), tenKHtml(RISKS_2026), "2026-02-26");
  const none = searchFilingTexts([await readFilingText(null, filing)], "foundries");
  assert.deepEqual(none, { passages: [], notes: ["the 10-K filed 2026-02-26 was not read: chat has no object store configured (S3_BUCKET and S3_REGION are unset), so no stored filing text can be read."] });

  assert.equal((await readFilingText(null, filing) as { failed?: boolean }).failed, false, "no store is a known limit, not a failed read");

  const missing = await readFilingText(new MemoryObjectStore(), filing);
  assert.deepEqual(missing, { kind: "unreadable", filing, reason: "its stored bytes are missing from the object store", failed: true });

  const memory = new MemoryObjectStore();
  const down: ObjectStore = { put: (bytes) => memory.put(bytes), has: (id) => memory.has(id), delete: (id) => memory.delete(id), get: async () => { throw new Error("connect ECONNREFUSED 127.0.0.1:9000"); } };
  const failed = await readFilingText(down, filing);
  assert.deepEqual(failed, { kind: "unreadable", filing, reason: "the object store read failed (connect ECONNREFUSED 127.0.0.1:9000), so nothing is known of its text", failed: true });

  // A filing over the byte ceiling is not decoded or searched, whether the store refuses it or hands it over.
  const huge = await stored(memory, `${tenKHtml(RISKS_2026)}<!--${"x".repeat(25_000_000)}-->`, "2026-02-26");
  const tooLarge = "its stored text is over the 25,000,000-byte ceiling for one filing read, so it was not read";
  assert.deepEqual(await readFilingText(memory, huge), { kind: "unreadable", filing: huge, reason: tooLarge, failed: false });
  const refusing: ObjectStore = { ...down, get: async () => { throw new ObjectTooLargeError("blobs/sha256/x", 30_000_000, 25_000_000); } };
  assert.deepEqual(await readFilingText(refusing, filing), { kind: "unreadable", filing, reason: tooLarge, failed: false });

  const store = new MemoryObjectStore();
  const notIn10K = searchFilingTexts([await readFilingText(store, await stored(store, tenKHtml(RISKS_2026), "2026-02-26"))], "lawsuit", "legal_proceedings");
  assert.deepEqual(notIn10K.notes, ["the 10-K filed 2026-02-26: its legal proceedings section was not found, as a 10-K has none."]);
});

test("disclosures quote the latest 10-K's footnote topics and diff its risk factors against the 10-K before it", async () => {
  const store = new MemoryObjectStore();
  const latestHtml = tenKHtml(RISKS_2026);
  const latest = await readFilingText(store, await stored(store, latestHtml, "2026-02-26"));
  const prior = await readFilingText(store, await stored(store, tenKHtml(RISKS_2025), "2025-02-26"));
  const disclosures = filingDisclosures([latest, prior]);

  assert.ok("topics" in disclosures.footnotes);
  const item8 = tenKAnalystSections(latestHtml)["8"];
  assert.ok(!("error" in item8));
  const byTopic = new Map(disclosures.footnotes.topics.map((topic) => [topic.topic, topic]));
  assert.equal(byTopic.get("debt_maturities")?.note_heading, "Note 5 - Debt");
  assert.equal(byTopic.get("leases")?.note_heading, "Note 6 - Leases");
  for (const topic of disclosures.footnotes.topics) assert.equal(topic.quote, item8.text.slice(topic.start_offset, topic.end_offset));

  assert.ok("counts" in disclosures.risk_factors);
  const risks = disclosures.risk_factors;
  assert.deepEqual([risks.current.filed_on, risks.prior.filed_on], ["2026-02-26", "2025-02-26"]);
  assert.deepEqual(risks.added.map((paragraph) => paragraph.text), [RISKS_2026[2]]);
  assert.deepEqual(risks.materially_changed.map((change) => [change.prior_text, change.current_text]), [[RISKS_2025[1], RISKS_2026[1]]]);
  assert.equal(risks.removed.length, 0);
  assert.equal(risks.shown, "at most 6 of each kind; added and materially changed paragraphs in the order the current 10-K prints them, removed ones in the order the prior 10-K printed them");

  const alone = filingDisclosures([latest]);
  assert.deepEqual(alone.risk_factors, { unavailable: "only one 10-K is stored (filed 2026-02-26), so there is no earlier risk factors section to compare" });
  assert.deepEqual(filingDisclosures([]), { footnotes: { unavailable: "no 10-K is stored for the company" }, risk_factors: { unavailable: "no 10-K is stored for the company" } });
});
