import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";

import { bootstrapDatabase, connectedClient, connectedPool, dockerAvailable } from "../../../db/test/docker-pg.ts";
import { GDELT_ARTICLE_DISCOVERY_PROVIDER, GDELT_DISCOVERY_DISCLOSURE, GDELT_DISCOVERY_LICENSE_CLASS } from "../../evidence/src/gdelt-source.ts";
import type { ControlledRouter, LlmChatRequest, LlmToolCall } from "../../llm/src/router.ts";
import { cachedAnalystRunner } from "../src/cached-analyst.ts";
import { createChatCoordinator } from "../src/coordinator.ts";
import { loadRecentCatalysts, searchFilingClaims } from "../src/dossier-loaders.ts";
import type { ChatResolvedSubjectPreResolution, ChatSubjectPreResolution } from "../src/subjects.ts";
import { NVDA, OTHER_USER, seedNvdaRows, USER_ID, type Db } from "./dossier-db-fixtures.ts";
import { GOLDEN_AS_OF, seedGoldenDataset } from "./golden/dataset.ts";

type SourceOptions = { kind?: string; provider?: string; license?: string; user?: string };

async function source(db: Db, url: string, options: SourceOptions = {}): Promise<string> {
  const { rows } = await db.query(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id, content_hash)
     values ($1, $2::source_kind, $3, 'primary', $4, '2026-01-01T00:00:00Z', $5::uuid, $6) returning source_id::text as id`,
    [options.provider ?? "issuer_ir", options.kind ?? "press_release", url, options.license ?? "public", options.user ?? null, `sha256:${createHash("sha256").update(url).digest("hex")}`],
  );
  return rows[0]!.id as string;
}

async function document(db: Db, input: { sourceId: string; kind: string; title: string; publishedAt: string | null; createdAt?: string; linkedAt?: string; prominence?: string }): Promise<string> {
  const createdAt = input.createdAt ?? input.publishedAt;
  const { rows } = await db.query(
    `insert into documents (source_id, kind, title, published_at, content_hash, raw_blob_id, parse_status, created_at, provider_doc_id)
     values ($1::uuid, $2::document_kind, $3, $4::timestamptz, $5, $6, 'parsed', $7::timestamptz, $8) returning document_id::text as id`,
    [input.sourceId, input.kind, input.title, input.publishedAt, `sha256:${randomUUID().replaceAll("-", "").padEnd(64, "0")}`, `blob:${randomUUID()}`, createdAt, `catalyst-${randomUUID().slice(0, 8)}`],
  );
  await db.query(
    `insert into mentions (document_id, subject_kind, subject_id, prominence, confidence, created_at) values ($1::uuid, 'issuer', $2::uuid, $3, 1, $4::timestamptz)`,
    [rows[0]!.id, NVDA, input.prominence ?? "headline", input.linkedAt ?? createdAt],
  );
  return rows[0]!.id as string;
}

async function claim(db: Db, input: { documentId: string; sourceId: string; predicate: string; text: string; createdAt: string; linkedAt?: string }): Promise<string> {
  const { rows } = await db.query(
    `insert into claims (document_id, predicate, text_canonical, polarity, modality, reported_by_source_id, attributed_to_type, attributed_to_id,
                         effective_time, confidence, status, created_at, updated_at)
     values ($1::uuid, $2, $3, 'neutral', 'asserted', $4::uuid, 'issuer', $5, $6::timestamptz, 0.9, 'extracted', $6::timestamptz, $6::timestamptz)
     returning claim_id::text as id`,
    [input.documentId, input.predicate, input.text, input.sourceId, NVDA, input.createdAt],
  );
  await db.query(
    `insert into claim_arguments (claim_id, subject_kind, subject_id, role, created_at) values ($1::uuid, 'issuer', $2::uuid, 'subject', $3::timestamptz)`,
    [rows[0]!.id, NVDA, input.linkedAt ?? input.createdAt],
  );
  return rows[0]!.id as string;
}

async function event(db: Db, input: { type: string; occurredAt: string; createdAt?: string; linkedAt?: string; sourceIds: string[]; claimIds?: string[]; payload?: Record<string, unknown>; status?: string }): Promise<void> {
  const { rows } = await db.query(
    `insert into events (event_type, occurred_at, status, source_claim_ids, source_ids, payload_json, created_at)
     values ($1, $2::timestamptz, $3::event_status, $4::jsonb, $5::jsonb, $6::jsonb, $7::timestamptz) returning event_id::text as id`,
    [input.type, input.occurredAt, input.status ?? "reported", JSON.stringify(input.claimIds ?? []), JSON.stringify(input.sourceIds), JSON.stringify(input.payload ?? { extractor: "issuer_ir_rules_v1" }), input.createdAt ?? input.occurredAt],
  );
  await db.query(
    `insert into event_subjects (event_id, subject_kind, subject_id, role, created_at) values ($1::uuid, 'issuer', $2::uuid, 'subject', $3::timestamptz)`,
    [rows[0]!.id, NVDA, input.linkedAt ?? input.createdAt ?? input.occurredAt],
  );
}

async function seedCatalysts(db: Db) {
  const ir = await source(db, "https://investor.nvidia.com/news/q2-fy2027");
  const release = await document(db, { sourceId: ir, kind: "press_release", title: "NVIDIA Announces Financial Results for Second Quarter Fiscal 2027", publishedAt: "2026-08-27T20:20:00Z" });
  const guide = await claim(db, { documentId: release, sourceId: ir, predicate: "guidance.change", text: "Revenue is expected to be $54.0 billion, plus or minus 2%.", createdAt: "2026-08-27T21:00:00Z" });
  await claim(db, { documentId: release, sourceId: ir, predicate: "kpi.commentary", text: "Data Center revenue was a record $41.1 billion.", createdAt: "2026-08-27T21:00:00Z" });
  await claim(db, { documentId: release, sourceId: ir, predicate: "segment.commentary", text: "Gaming revenue rose on Blackwell demand.", createdAt: "2026-08-27T21:00:00Z" });
  await claim(db, { documentId: release, sourceId: ir, predicate: "kpi.commentary", text: "LATE claim written after the cutoff.", createdAt: "2026-09-03T00:00:00Z" });
  await event(db, { type: "earnings_release", occurredAt: "2026-08-27T20:20:00Z", sourceIds: [ir] });
  await event(db, { type: "guidance_update", occurredAt: "2026-08-27T20:21:00Z", sourceIds: [ir], claimIds: [guide] });

  const sec = await source(db, "https://www.sec.gov/nvda-catalyst-10q", { kind: "filing", provider: "sec_edgar" });
  const tenQ = await document(db, { sourceId: sec, kind: "filing", title: "10-Q", publishedAt: "2026-08-27T21:30:00Z" });
  await claim(db, { documentId: tenQ, sourceId: sec, predicate: "management.explanation.revenue", text: "Revenue grew on Blackwell systems shipments.", createdAt: "2026-08-28T00:00:00Z" });
  await claim(db, { documentId: tenQ, sourceId: sec, predicate: "business.description", text: "BOILERPLATE business description.", createdAt: "2026-08-28T00:00:00Z" });
  const tenK = await document(db, { sourceId: sec, kind: "filing", title: "10-K", publishedAt: "2026-03-20T21:00:00Z" });
  await claim(db, { documentId: tenK, sourceId: sec, predicate: "risk.factor", text: "BOILERPLATE risk factor.", createdAt: "2026-03-21T00:00:00Z" });
  const eightK = await document(db, { sourceId: sec, kind: "filing", title: "8-K", publishedAt: "2026-07-15T20:00:00Z" });
  const agreement = await claim(db, { documentId: eightK, sourceId: sec, predicate: "material_event.material_agreement", text: "Material event reported via 8-K: material agreement (1.01).", createdAt: "2026-07-16T00:00:00Z" });
  const detail = await claim(db, { documentId: eightK, sourceId: sec, predicate: "material_event.material_agreement.detail", text: "NVIDIA agreed to a multi-year supply agreement for HBM memory.", createdAt: "2026-07-16T01:00:00Z" });
  await event(db, { type: "material_agreement", occurredAt: "2026-07-15T20:00:00Z", sourceIds: [sec], claimIds: [agreement, detail], payload: { form: "8-K", item_code: "1.01" } });

  const gdelt = await source(db, "https://news.example.test/nvda-rubin", { kind: "article", provider: GDELT_ARTICLE_DISCOVERY_PROVIDER, license: GDELT_DISCOVERY_LICENSE_CLASS });
  await document(db, { sourceId: gdelt, kind: "article", title: "NVIDIA unveils Rubin", publishedAt: "2026-08-20T12:00:00Z", prominence: "lead" });
  await event(db, { type: "product_launch", occurredAt: "2026-08-20T12:00:00Z", sourceIds: [gdelt] });
  await event(db, { type: "m_and_a", occurredAt: "2026-06-01T12:00:00Z", sourceIds: [ir] });

  const call = await source(db, "https://investor.nvidia.com/events/q2-fy2027-call", { kind: "transcript" });
  const transcript = await document(db, { sourceId: call, kind: "transcript", title: "NVIDIA Q2 FY2027 earnings call", publishedAt: "2026-08-28T00:00:00Z" });
  await claim(db, { documentId: transcript, sourceId: call, predicate: "management.tone", text: "We are confident in Blackwell demand.", createdAt: "2026-08-28T01:00:00Z" });

  const late = await document(db, { sourceId: ir, kind: "press_release", title: "LATE release", publishedAt: "2026-09-02T12:00:00Z" });
  await claim(db, { documentId: late, sourceId: ir, predicate: "guidance.change", text: "LATE release guidance.", createdAt: "2026-09-02T13:00:00Z" });
  const ingestedLate = await document(db, { sourceId: ir, kind: "press_release", title: "LATE ingest", publishedAt: "2026-08-30T12:00:00Z", createdAt: "2026-09-05T00:00:00Z" });
  await claim(db, { documentId: ingestedLate, sourceId: ir, predicate: "guidance.change", text: "LATE ingest guidance.", createdAt: "2026-08-30T13:00:00Z" });
  await event(db, { type: "lawsuit", occurredAt: "2026-09-03T00:00:00Z", sourceIds: [ir] });
  await event(db, { type: "rating_change", occurredAt: "2026-08-25T00:00:00Z", createdAt: "2026-09-04T00:00:00Z", sourceIds: [ir] });
  await event(db, { type: "insider_transaction", occurredAt: "2026-08-01T00:00:00Z", sourceIds: [sec] });
  await event(db, { type: "auditor_change", occurredAt: "2026-08-02T00:00:00Z", sourceIds: [sec], status: "canceled" });

  const old = await document(db, { sourceId: ir, kind: "press_release", title: "OLD release", publishedAt: "2026-01-15T12:00:00Z" });
  await claim(db, { documentId: old, sourceId: ir, predicate: "kpi.commentary", text: "OLD kpi commentary.", createdAt: "2026-01-15T13:00:00Z" });
  await event(db, { type: "split", occurredAt: "2026-02-01T00:00:00Z", sourceIds: [ir] });

  const mine = await source(db, "https://example.test/other-user-memo", { user: OTHER_USER });
  const memo = await document(db, { sourceId: mine, kind: "press_release", title: "PRIVATE memo", publishedAt: "2026-08-15T12:00:00Z" });
  const privateKpi = await claim(db, { documentId: memo, sourceId: mine, predicate: "kpi.commentary", text: "PRIVATE kpi commentary.", createdAt: "2026-08-15T13:00:00Z" });
  await event(db, { type: "dividend", occurredAt: "2026-08-15T12:00:00Z", sourceIds: [mine], claimIds: [privateKpi] });

  return { guide, agreement, detail };
}

const day = (instant: string | null) => instant?.slice(0, 10);
const newestFirst = (instants: ReadonlyArray<string | null>) => instants.every((instant, index) => index === 0 || instant! <= instants[index - 1]!);

test("recent catalysts read at the cutoff", { skip: !dockerAvailable(), timeout: 300_000 }, async (t) => {
  const { databaseUrl } = await bootstrapDatabase(t, "chat-recent-catalysts");
  const client = await connectedClient(t, databaseUrl);
  for (const [id, email] of [[USER_ID, "catalysts@chat.example.test"], [OTHER_USER, "other@chat.example.test"]]) {
    await client.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  await seedGoldenDataset(client);
  await seedNvdaRows(client as unknown as Db);
  const seeded = await seedCatalysts(client as unknown as Db);
  const read = { issuer_id: NVDA, as_of: GOLDEN_AS_OF, user_id: USER_ID };

  await t.test("commentary, guidance, 8-K details, corporate events and stored documents, newest first", async () => {
    const recent = await loadRecentCatalysts(client, read);
    assert.equal(recent.lookback_days, 180);
    assert.deepEqual(recent.claims.map((row) => row.text).sort(), [
      "Data Center revenue was a record $41.1 billion.",
      "Gaming revenue rose on Blackwell demand.",
      "Material event reported via 8-K: material agreement (1.01).",
      "Material event reported via 8-K: officer change (5.02).",
      "NVIDIA agreed to a multi-year supply agreement for HBM memory.",
      "Revenue grew on Blackwell systems shipments.",
      "Revenue is expected to be $54.0 billion, plus or minus 2%.",
      "We are confident in Blackwell demand.",
    ]);
    assert.ok(newestFirst(recent.claims.map((row) => row.published_at)));
    const guide = recent.claims.find((row) => row.claim_id === seeded.guide)!;
    assert.deepEqual(
      { kind: guide.document_kind, title: guide.document_title, provider: guide.provider, url: guide.url, period: guide.period, disclosure: guide.source_disclosure },
      { kind: "press_release", title: "NVIDIA Announces Financial Results for Second Quarter Fiscal 2027", provider: "issuer_ir", url: "https://investor.nvidia.com/news/q2-fy2027", period: "press release published 2026-08-27", disclosure: null },
    );
    assert.equal(recent.claims.find((row) => row.predicate === "management.explanation.revenue")!.period, "10-Q filed 2026-08-27");

    assert.deepEqual(recent.events.map((row) => [row.event_type, day(row.occurred_at), row.form, row.item_code]), [
      ["guidance_update", "2026-08-27", null, null],
      ["earnings_release", "2026-08-27", null, null],
      ["product_launch", "2026-08-20", null, null],
      ["material_agreement", "2026-07-15", "8-K", "1.01"],
      ["m_and_a", "2026-06-01", null, null],
      ["officer_change", "2026-05-01", "8-K", "5.02"],
    ]);
    assert.deepEqual(recent.events[0]!.claims.map((row) => row.claim_id), [seeded.guide]);
    assert.deepEqual(recent.events[3]!.claims.map((row) => row.claim_id).sort(), [seeded.agreement, seeded.detail].sort());

    assert.deepEqual(recent.documents.map((row) => [row.kind, row.title, day(row.published_at)]), [
      ["transcript", "NVIDIA Q2 FY2027 earnings call", "2026-08-28"],
      ["filing", "10-Q", "2026-08-27"],
      ["press_release", "NVIDIA Announces Financial Results for Second Quarter Fiscal 2027", "2026-08-27"],
      ["article", "NVIDIA unveils Rubin", "2026-08-20"],
      ["filing", "8-K", "2026-07-15"],
      ["filing", "8-K", "2026-05-01"],
    ]);
    const article = recent.documents.find((row) => row.kind === "article")!;
    assert.deepEqual([article.provider, article.url, article.source_disclosure], [GDELT_ARTICLE_DISCOVERY_PROVIDER, "https://news.example.test/nvda-rubin", GDELT_DISCOVERY_DISCLOSURE]);
    assert.equal(recent.documents.find((row) => row.kind === "press_release")!.source_disclosure, null);
  });

  await t.test("nothing published, written, ingested or occurring after the cutoff is read", async () => {
    const recent = await loadRecentCatalysts(client, read);
    const texts = [...recent.claims.map((row) => row.text), ...recent.documents.map((row) => row.title ?? "")];
    assert.ok(texts.every((text) => !text.startsWith("LATE")), JSON.stringify(texts));
    assert.ok(recent.events.every((row) => row.event_type !== "lawsuit" && row.event_type !== "rating_change"));
    const later = await loadRecentCatalysts(client, { ...read, as_of: "2026-09-10T00:00:00.000Z" });
    assert.ok(later.claims.some((row) => row.text === "LATE release guidance."), "the same rows are read once the cutoff passes them");
    assert.ok(later.claims.some((row) => row.text === "LATE ingest guidance."));
    assert.ok(later.claims.some((row) => row.text === "LATE claim written after the cutoff."));
    assert.deepEqual(later.events.slice(0, 2).map((row) => row.event_type), ["lawsuit", "guidance_update"]);
    assert.ok(later.events.some((row) => row.event_type === "rating_change"));
  });

  await t.test("another user's private release, claim and event stay theirs", async () => {
    const mine = await loadRecentCatalysts(client, read);
    assert.ok(!mine.claims.some((row) => row.text.startsWith("PRIVATE")));
    assert.ok(!mine.documents.some((row) => row.title === "PRIVATE memo"));
    assert.ok(!mine.events.some((row) => row.event_type === "dividend"));
    const theirs = await loadRecentCatalysts(client, { ...read, user_id: OTHER_USER });
    assert.ok(theirs.claims.some((row) => row.text === "PRIVATE kpi commentary."));
    assert.ok(theirs.claims.some((row) => row.predicate === "material_event.material_agreement" && row.published_at?.startsWith("2026-05-03")));
    assert.ok(theirs.documents.some((row) => row.title === "PRIVATE memo"));
    assert.deepEqual(theirs.events.find((row) => row.event_type === "dividend")?.claims.map((row) => row.text), ["PRIVATE kpi commentary."]);
  });

  await t.test("the lookback window and limit are clamped to their bounds, boilerplate and owned-tool events left out", async () => {
    const recent = await loadRecentCatalysts(client, read);
    assert.ok(!recent.claims.some((row) => row.text.startsWith("OLD") || row.text.startsWith("BOILERPLATE")));
    assert.ok(!recent.documents.some((row) => row.title === "OLD release" || row.title === "10-K"));
    assert.ok(!recent.events.some((row) => ["split", "insider_transaction", "auditor_change"].includes(row.event_type)));
    const year = await loadRecentCatalysts(client, { ...read, lookback_days: 1_000 });
    assert.equal(year.lookback_days, 365);
    assert.ok(year.claims.some((row) => row.text === "OLD kpi commentary."));
    assert.ok(year.events.some((row) => row.event_type === "split"));
    assert.ok(!year.claims.some((row) => row.text.startsWith("BOILERPLATE")));
    const week = await loadRecentCatalysts(client, { ...read, lookback_days: 3 });
    assert.equal(week.lookback_days, 7);
    assert.deepEqual(week.events.map((row) => row.event_type), ["guidance_update", "earnings_release"]);
    assert.equal(week.claims.length, 5);
    const one = await loadRecentCatalysts(client, { ...read, limit: 0 });
    assert.deepEqual([one.claims.length, one.events.length, one.documents.length], [1, 1, 1]);
    assert.equal(one.claims[0]!.text, "We are confident in Blackwell demand.");
    assert.equal((await loadRecentCatalysts(client, { ...read, limit: 2.5 })).claims.length, 8);
  });

  await t.test("the analyst quotes a catalyst by its tag, and the answer seals with it as a claim ref", async () => {
    const previous = process.env.CHAT_DATABASE_URL;
    process.env.CHAT_DATABASE_URL = databaseUrl;
    const runtime = await import("../src/local-runtime.ts");
    t.after(async () => {
      await runtime.closeLocalRuntimePoolForTests();
      if (previous === undefined) delete process.env.CHAT_DATABASE_URL;
      else process.env.CHAT_DATABASE_URL = previous;
    });
    const pool = await connectedPool(t, databaseUrl);
    const sent: LlmChatRequest[] = [];
    let answer: { claims: Array<{ tag: string; predicate: string }>; events: Array<{ event_type: string; sources: Array<Record<string, string>>; tags: string[] }> } | undefined;
    const steps = [
      (): { toolCalls: LlmToolCall[] } => ({ toolCalls: [{ id: `call-${randomUUID()}`, name: "get_recent_catalysts", arguments: { company: "NVDA", lookback_days: 90 } }] }),
      (request: LlmChatRequest) => {
        const result = request.messages.find((message) => message.role === "toolResult" && message.toolName === "get_recent_catalysts");
        answer = JSON.parse(result!.content);
        const tagOf = (predicate: string) => answer!.claims.find((row) => row.predicate === predicate)!.tag;
        return { text: `**Verdict / Trade-off:** Management guided: [${tagOf("guidance.change")}] An 8-K added: [${tagOf("material_event.material_agreement.detail")}]` };
      },
    ];
    const router: ControlledRouter = {
      complete: async (request) => {
        sent.push(request);
        const reply = steps[sent.length - 1]!(request);
        return { text: "text" in reply ? reply.text : "", ...("toolCalls" in reply ? { toolCalls: reply.toolCalls } : {}), deployment: { channel: "anthropic", model: "claude-sonnet-5-5" } };
      },
    };
    const notFound = async (mention: string) => ({ status: "not_found", input_text: mention }) as unknown as ChatSubjectPreResolution;
    const threadId = randomUUID();
    await client.query(`insert into chat_threads (thread_id, user_id, title) values ($1::uuid, $2::uuid, 'Catalysts')`, [threadId, USER_ID]);
    const coordinator = createChatCoordinator({
      analystAgent: cachedAnalystRunner({
        db: () => pool, resolveMention: notFound, router: async () => router, asOf: () => GOLDEN_AS_OF, frozenPrices: true,
        researchScope: runtime.researchScope, logToolCalls: runtime.writeLocalToolCallLogs,
      }),
      persistAssistantMessage: runtime.persistAssistantMessage,
      preResolveSubject: runtime.preResolveSubject,
    });
    const turnId = randomUUID();
    const handle = coordinator.getOrCreateTurn({ threadId, userId: USER_ID, runId: turnId, turnId, userIntent: "What are the recent catalysts for NVDA?" });
    await handle.completed;
    assert.deepEqual(handle.events.filter((entry) => entry.type === "turn.error"), []);
    assert.equal(sent.length, 2);
    assert.ok(sent[0]!.tools!.some((tool) => tool.name === "get_recent_catalysts"));
    assert.ok(handle.events.some((entry) => entry.type === "tool.started" && entry.label === "Reading NVDA's recent catalysts"));
    const tags = answer!.claims.map((row) => row.tag);
    assert.equal(new Set(tags).size, tags.length, "an event's claims already listed are registered once");
    assert.ok(answer!.events.find((row) => row.event_type === "material_agreement")!.tags.every((tag) => tags.includes(tag)));
    assert.deepEqual(answer!.events.find((row) => row.event_type === "earnings_release")!.sources, [{ url: "https://investor.nvidia.com/news/q2-fy2027" }]);
    assert.deepEqual(answer!.events.find((row) => row.event_type === "product_launch")!.sources, [{ url: "https://news.example.test/nvda-rubin", source_disclosure: GDELT_DISCOVERY_DISCLOSURE }]);
    const sealed = handle.events.find((entry) => entry.type === "snapshot.sealed");
    assert.equal((sealed?.verification as { ok?: boolean } | undefined)?.ok, true);

    const { rows: [message] } = await client.query<{ blocks: Array<{ kind: string; claim_refs?: string[]; segments: Array<{ type: string; ref_kind?: string; ref_id?: string }> }> }>(
      `select blocks from chat_messages where thread_id = $1::uuid and role = 'assistant'`,
      [threadId],
    );
    const card = message!.blocks[0]!;
    assert.equal(card.kind, "rich_text");
    assert.deepEqual(card.segments.filter((segment) => segment.type === "ref").map((segment) => [segment.ref_kind, segment.ref_id]), [["claim", seeded.guide], ["claim", seeded.detail]]);
    assert.deepEqual([...card.claim_refs!].sort(), [seeded.guide, seeded.detail].sort());
  });

  await t.test("a claimless event keeps its own source links when the document list leaves its source out", async () => {
    const recent = await loadRecentCatalysts(client, { ...read, limit: 3 });
    assert.ok(!recent.documents.some((row) => row.url === "https://news.example.test/nvda-rubin"));
    const launch = recent.events.find((row) => row.event_type === "product_launch")!;
    assert.deepEqual(launch.claims, []);
    assert.deepEqual(launch.sources, [{ url: "https://news.example.test/nvda-rubin", source_disclosure: GDELT_DISCOVERY_DISCLOSURE }]);
  });

  await t.test("a lookback or limit that is not a whole number is refused, never read as the default", async () => {
    const pool = await connectedPool(t, databaseUrl);
    const nvda = async (mention: string) => ({
      status: "resolved", input_text: mention, subject_ref: { kind: "issuer", id: NVDA }, display_label: "NVDA", handoff: { display_labels: { ticker: "NVDA" } },
    }) as unknown as ChatResolvedSubjectPreResolution;
    const asked: Array<LlmToolCall["arguments"]> = [{ lookback_days: "14" }, { limit: "5" }, { lookback_days: 14.5 }, { limit: Number.NaN }, { lookback_days: null }, { lookback_days: 1_000, limit: 1 }];
    const calls: LlmToolCall[] = asked.map((args) => ({ id: `call-${randomUUID()}`, name: "get_recent_catalysts", arguments: { company: "NVDA", ...args } }));
    let results: Array<{ status: string; reason?: string; lookback_days?: number }> = [];
    const deployment = { channel: "anthropic", model: "claude-sonnet-5-5" };
    const router: ControlledRouter = {
      complete: async (request) => {
        const answered = request.messages.flatMap((message) => (message.role === "toolResult" ? [message] : []));
        if (answered.length === 0) return { text: "", toolCalls: calls, deployment };
        results = calls.map((call) => JSON.parse(answered.find((message) => message.toolCallId === call.id)!.content));
        return { text: "**Verdict / Trade-off:** Hold until the next release.", deployment };
      },
    };
    const runner = cachedAnalystRunner({ db: () => pool, resolveMention: nvda, router: async () => router, asOf: () => GOLDEN_AS_OF, frozenPrices: true });
    await runner({
      threadId: randomUUID(), runId: randomUUID(), turnId: randomUUID(), userId: USER_ID, userIntent: "What moved NVDA?",
      subjectPreResolutions: [await nvda("NVDA")], emit: () => ({}) as never,
    });
    assert.deepEqual(results.map((result) => result.status), ["invalid_arguments", "invalid_arguments", "invalid_arguments", "invalid_arguments", "invalid_arguments", "ok"]);
    assert.equal(results[0]!.reason, "lookback_days and limit are whole numbers when given");
    assert.equal(results.at(-1)!.lookback_days, 365);
  });

  await t.test("an 8-K stored without a publish date reads by its filing date, not the day it was backfilled", async () => {
    const db = client as unknown as Db;
    const ingested = "2026-08-31T00:00:00Z";
    const backfilled = await source(db, "https://www.sec.gov/nvda-backfilled-8k", { kind: "filing", provider: "sec_edgar" });
    const backfilledDoc = await document(db, { sourceId: backfilled, kind: "filing", title: "8-K", publishedAt: null, createdAt: ingested });
    const backfilledClaim = await claim(db, { documentId: backfilledDoc, sourceId: backfilled, predicate: "material_event.restatement", text: "BACKFILLED 8-K restatement.", createdAt: ingested });
    await event(db, { type: "restatement", occurredAt: "2025-06-02T00:00:00Z", createdAt: ingested, sourceIds: [backfilled], claimIds: [backfilledClaim], payload: { form: "8-K", item_code: "4.02" } });
    const filed = await source(db, "https://www.sec.gov/nvda-recent-8k", { kind: "filing", provider: "sec_edgar" });
    const filedDoc = await document(db, { sourceId: filed, kind: "filing", title: "8-K", publishedAt: null, createdAt: ingested });
    const filedClaim = await claim(db, { documentId: filedDoc, sourceId: filed, predicate: "material_event.officer_change", text: "Material event reported via 8-K: officer change (5.02).", createdAt: ingested });
    await event(db, { type: "officer_change", occurredAt: "2026-08-26T00:00:00Z", createdAt: ingested, sourceIds: [filed], claimIds: [filedClaim], payload: { form: "8-K", item_code: "5.02" } });

    const week = await loadRecentCatalysts(client, { ...read, lookback_days: 7 });
    assert.deepEqual(week.documents.map((row) => [row.kind, row.title, day(row.published_at)]), [
      ["transcript", "NVIDIA Q2 FY2027 earnings call", "2026-08-28"],
      ["filing", "10-Q", "2026-08-27"],
      ["press_release", "NVIDIA Announces Financial Results for Second Quarter Fiscal 2027", "2026-08-27"],
      ["filing", "8-K", "2026-08-26"],
    ]);
    assert.ok(newestFirst(week.claims.map((row) => row.published_at)));
    assert.deepEqual([week.claims.at(-1)!.claim_id, week.claims.at(-1)!.period], [filedClaim, "8-K filed 2026-08-26"]);
    for (const lookbackDays of [7, 180, 365]) {
      const recent = await loadRecentCatalysts(client, { ...read, lookback_days: lookbackDays });
      assert.ok(!recent.claims.some((row) => row.claim_id === backfilledClaim), `a ${lookbackDays}-day read leaves the backfilled 8-K's claim out`);
      assert.ok(!recent.documents.some((row) => row.document_id === backfilledDoc), `a ${lookbackDays}-day read leaves the backfilled 8-K out`);
    }
  });

  await t.test("a release, claim or event linked to the issuer after the cutoff is not read at it", async () => {
    const db = client as unknown as Db;
    const linkedAt = "2026-09-03T00:00:00Z";
    const gdelt = await source(db, "https://news.example.test/nvda-late-link", { kind: "article", provider: GDELT_ARTICLE_DISCOVERY_PROVIDER, license: GDELT_DISCOVERY_LICENSE_CLASS });
    const article = await document(db, { sourceId: gdelt, kind: "article", title: "LATE LINK article", publishedAt: "2026-08-29T12:00:00Z", linkedAt, prominence: "lead" });
    await claim(db, { documentId: article, sourceId: gdelt, predicate: "kpi.commentary", text: "LATE LINK kpi commentary.", createdAt: "2026-08-29T13:00:00Z", linkedAt });
    await event(db, { type: "m_and_a", occurredAt: "2026-08-29T12:00:00Z", linkedAt, sourceIds: [gdelt] });
    const lateLink = (recent: Awaited<ReturnType<typeof loadRecentCatalysts>>) => [
      recent.documents.some((row) => row.document_id === article),
      recent.claims.some((row) => row.text === "LATE LINK kpi commentary."),
      recent.events.some((row) => row.event_type === "m_and_a" && day(row.occurred_at) === "2026-08-29"),
    ];
    assert.deepEqual(lateLink(await loadRecentCatalysts(client, read)), [false, false, false]);
    assert.deepEqual(lateLink(await loadRecentCatalysts(client, { ...read, as_of: "2026-09-10T00:00:00.000Z" })), [true, true, true]);
  });

  await t.test("undated 10-Qs and canceled, unrelated or post-cutoff filing events do not fabricate recent catalysts", async () => {
    const db = client as unknown as Db;
    const ingested = "2026-08-31T00:00:00Z";
    const undatedTenQSource = await source(db, "https://www.sec.gov/nvda-undated-10q", { kind: "filing", provider: "sec_edgar" });
    const undatedTenQDoc = await document(db, { sourceId: undatedTenQSource, kind: "filing", title: "10-Q", publishedAt: null, createdAt: ingested });
    const undatedTenQClaim = await claim(db, { documentId: undatedTenQDoc, sourceId: undatedTenQSource, predicate: "management.explanation.revenue", text: "UNDATED 10-Q revenue commentary.", createdAt: ingested });

    const invalidEventSource = await source(db, "https://www.sec.gov/nvda-invalid-event-8k", { kind: "filing", provider: "sec_edgar" });
    const invalidEventDoc = await document(db, { sourceId: invalidEventSource, kind: "filing", title: "8-K", publishedAt: null, createdAt: ingested });
    const invalidEventClaim = await claim(db, { documentId: invalidEventDoc, sourceId: invalidEventSource, predicate: "material_event.officer_change", text: "INVALID EVENT 8-K claim.", createdAt: ingested });
    await event(db, { type: "officer_change", occurredAt: "2026-08-30T00:00:00Z", createdAt: ingested, sourceIds: [invalidEventSource], status: "canceled", payload: { form: "8-K", item_code: "5.02" } });
    await event(db, { type: "product_launch", occurredAt: "2026-08-30T00:00:00Z", createdAt: ingested, sourceIds: [invalidEventSource], payload: {} });
    await event(db, { type: "officer_change", occurredAt: "2026-09-05T00:00:00Z", createdAt: ingested, sourceIds: [invalidEventSource], claimIds: [invalidEventClaim], payload: { form: "8-K", item_code: "5.02" } });

    for (const lookbackDays of [7, 180, 365]) {
      const recent = await loadRecentCatalysts(client, { ...read, lookback_days: lookbackDays });
      assert.ok(!recent.documents.some((row) => row.document_id === undatedTenQDoc || row.document_id === invalidEventDoc));
      assert.ok(!recent.claims.some((row) => row.claim_id === undatedTenQClaim || row.claim_id === invalidEventClaim));
    }
    const afterFuture = await loadRecentCatalysts(client, { ...read, as_of: "2026-09-06T00:00:00.000Z", lookback_days: 7 });
    assert.ok(afterFuture.documents.some((row) => row.document_id === invalidEventDoc && day(row.published_at) === "2026-09-05"));
    assert.ok(afterFuture.claims.some((row) => row.claim_id === invalidEventClaim && day(row.published_at) === "2026-09-05"));
  });

  await t.test("a filing search reads the issuer's filing and release claims holding every query word at the cutoff, the exact phrase first", async () => {
    const db = client as unknown as Db;
    const ir = await source(db, "https://investor.nvidia.com/news/demand-update");
    const update = await document(db, { sourceId: ir, kind: "press_release", title: "Demand update", publishedAt: "2026-08-29T12:00:00Z" });
    await claim(db, { documentId: update, sourceId: ir, predicate: "kpi.commentary", text: "Demand for Blackwell outpaced supply.", createdAt: "2026-08-29T13:00:00Z" });
    const texts = async (query: string, extra: { as_of?: string; user_id?: string; limit?: number } = {}) =>
      (await searchFilingClaims(client, { ...read, ...extra, query })).map((row) => row.text);

    assert.deepEqual(await texts("blackwell  DEMAND"), [
      "Gaming revenue rose on Blackwell demand.",
      "Demand for Blackwell outpaced supply.",
      "Data Center revenue grew on demand for Blackwell systems.",
    ], "the phrase first, then newest first; the transcript's \"We are confident in Blackwell demand.\" is neither a filing nor a release");
    assert.deepEqual((await texts("boilerplate")).sort(), ["BOILERPLATE business description.", "BOILERPLATE risk factor."], "10-K and 10-Q claims of every predicate");
    const [supply] = await searchFilingClaims(client, { ...read, query: "HBM memory" });
    assert.deepEqual([supply!.period, supply!.url, supply!.predicate], ["8-K filed 2026-07-15", "https://www.sec.gov/nvda-catalyst-10q", "material_event.material_agreement.detail"]);

    const late = async (as_of: string) => (await texts("late", { as_of })).filter((text) => text.startsWith("LATE"));
    assert.deepEqual(await late(GOLDEN_AS_OF), [], "nothing published, written or ingested after the cutoff");
    assert.deepEqual(await late("2026-09-10T00:00:00.000Z"), ["LATE release guidance.", "LATE ingest guidance.", "LATE claim written after the cutoff."]);
    assert.deepEqual(await texts("private"), []);
    assert.deepEqual(await texts("private", { user_id: OTHER_USER }), ["PRIVATE kpi commentary."]);

    assert.deepEqual(await texts("2%"), ["Revenue is expected to be $54.0 billion, plus or minus 2%.", "Revenue is expected to be $62.0 billion, plus or minus 2%."], "% and _ match themselves");
    assert.deepEqual(await texts("_"), []);
    assert.deepEqual(await texts("  "), []);
    assert.equal((await texts("revenue", { limit: 1 })).length, 1);
  });
});
