import http from "node:http";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { AddressInfo } from "node:net";
import test, { type TestContext } from "node:test";
import {
  createChatCoordinator,
  type ChatAnalystAgent,
  type ChatTurnRunner,
} from "../src/coordinator.ts";
import { createChatServer, createSseFrameWriter, type ChatServerOptions } from "../src/http.ts";
import type { ChatThreadsDb } from "../src/threads-repo.ts";
import {
  createRunActivityHub,
  type RunActivityInput,
  type RunActivityRow,
} from "../../observability/src/run-activity.ts";
import type {
  ChatNotFoundSubjectPreResolution,
  ChatResolvedSubjectPreResolution,
} from "../src/subjects.ts";
import { fakeQuery } from "./fake-query.ts";
import { readMessage } from "./read-message-fixture.ts";

const USER_ID = "44444444-4444-4444-8444-444444444444";
const USER_B = "55555555-5555-4555-8555-555555555555";
const THREAD_ID = "66666666-6666-4666-8666-666666666666";

async function startServer(
  t: TestContext,
  options: Parameters<typeof createChatServer>[0] = {},
): Promise<string> {
  const server = createChatServer({ heartbeatIntervalMs: 250, ...withDefaultTestRuntime(options) });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

const defaultTestRuntime: ChatAnalystAgent = async (context) => {
  const turnId = context.turnId ?? context.runId;
  const snapshotId = "11111111-1111-4111-a111-111111111111";
  const query = context.userIntent?.trim() || "Start a research thread";
  context.emit("tool.started", { tool_call_id: "tool-backed-1", tool_name: "get_quote", arguments: { query } });
  context.emit("tool.completed", { tool_call_id: "tool-backed-1", tool_name: "get_quote", status: "ok" });
  return {
    snapshot_id: snapshotId,
    verification: { ok: true, failures: [] },
    blocks: [
      {
        id: "block-tool-backed-1",
        kind: "rich_text",
        snapshot_id: snapshotId,
        data_ref: { kind: "chat_turn", id: turnId },
        source_refs: [],
        as_of: "2026-05-06T00:00:00.000Z",
        title: "Tool-backed note",
        segments: [
          {
            type: "text",
            text: `${query}. Used get_quote from the single_subject_analysis bundle and produced snapshot-backed research blocks.`,
          },
        ],
      },
    ],
  };
};

function withDefaultTestRuntime(options: ChatServerOptions): ChatServerOptions {
  if (options.coordinator || options.analystAgent) {
    return options;
  }
  return { ...options, analystAgent: defaultTestRuntime };
}

async function getRaw(base: string, path: string): Promise<{ status: number; body: string }> {
  const url = new URL(base);
  return await new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: url.hostname,
        port: Number(url.port),
        method: "GET",
        path,
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode ?? 0, body });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

type ParsedSseEvent = {
  id: string | null;
  event: string | null;
  data: Record<string, unknown>;
};

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((innerResolve, innerReject) => {
    resolve = innerResolve;
    reject = innerReject;
  });
  return { promise, resolve, reject };
}

function parseSseEvents(transcript: string): ParsedSseEvent[] {
  return transcript
    .split("\n\n")
    .filter((block) => block.trim() !== "")
    .map((block) => {
      const event: ParsedSseEvent = { id: null, event: null, data: {} };
      for (const line of block.split("\n")) {
        if (line.startsWith("id: ")) {
          event.id = line.slice("id: ".length);
        } else if (line.startsWith("event: ")) {
          event.event = line.slice("event: ".length);
        } else if (line.startsWith("data: ")) {
          event.data = JSON.parse(line.slice("data: ".length)) as Record<string, unknown>;
        }
      }
      return event;
    });
}

async function readSseEvents(response: Response, expectedCount: number): Promise<ParsedSseEvent[]> {
  const reader = response.body?.getReader();
  assert.ok(reader, "expected a readable stream body");

  const decoder = new TextDecoder();
  let transcript = "";
  let events: ParsedSseEvent[] = [];

  while (events.length < expectedCount) {
    const next = await reader.read();
    assert.equal(next.done, false, "expected the SSE stream to remain open");
    transcript += decoder.decode(next.value, { stream: true });
    events = parseSseEvents(transcript);
  }

  await reader.cancel();
  return events.slice(0, expectedCount);
}

async function readSseEventsMatching(
  response: Response,
  expectedCount: number,
  predicate: (event: ParsedSseEvent) => boolean,
): Promise<ParsedSseEvent[]> {
  const reader = response.body?.getReader();
  assert.ok(reader, "expected a readable stream body");

  const decoder = new TextDecoder();
  let transcript = "";
  let matched: ParsedSseEvent[] = [];

  while (matched.length < expectedCount) {
    const next = await reader.read();
    assert.equal(next.done, false, "expected the SSE stream to remain open");
    transcript += decoder.decode(next.value, { stream: true });
    matched = parseSseEvents(transcript).filter(predicate);
  }

  await reader.cancel();
  return matched.slice(0, expectedCount);
}

test("SSE writer disconnects clients that exceed the pending frame cap", () => {
  class SlowWritable extends EventEmitter {
    readonly frames: string[] = [];
    destroyedWith: Error | null = null;

    write(frame: string) {
      this.frames.push(frame);
      return false;
    }

    destroy(error: Error) {
      this.destroyedWith = error;
      return this;
    }
  }

  const writable = new SlowWritable();
  const writer = createSseFrameWriter(writable, { maxPendingFrames: 1 });

  writer.writeEvent({
    type: "turn.started",
    seq: 1,
    thread_id: "thread-1",
    run_id: "run-1",
    turn_id: "run-1",
  });
  writer.writeEvent({
    type: "turn.completed",
    seq: 2,
    thread_id: "thread-1",
    run_id: "run-1",
    turn_id: "run-1",
  });
  writer.writeHeartbeat({ threadId: "thread-1", runId: "run-1" });

  assert.equal(writable.frames.length, 1);
  assert.match(writable.destroyedWith?.message ?? "", /SSE client exceeded pending frame limit/);
});

test("SSE schema enumerates the coordinator event kinds", async () => {
  const { CHAT_SSE_EVENT_TYPES } = await import("../src/sse.ts");

  assert.deepEqual([...CHAT_SSE_EVENT_TYPES], [
    "turn.started",
    "tool.started",
    "tool.completed",
    "snapshot.staged",
    "snapshot.sealed",
    "answer.shown",
    "block.began",
    "block.delta",
    "block.completed",
    "turn.completed",
    "turn.error",
    "turn.stopped",
  ]);
});

test("stream route returns 400 when run_id is missing", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/chat/threads/thread-123/stream`);
  const body = await response.json() as { error?: string };

  assert.equal(response.status, 400);
  assert.equal(body.error, "'run_id' is required");
});

test("server returns 404 for non-stream routes", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/chat/threads`);
  const body = await response.json() as { error?: string };

  assert.equal(response.status, 404);
  assert.equal(body.error, "not found");
});

test("server returns 400 for malformed percent-encoding in thread_id and stays alive", async (t) => {
  const base = await startServer(t);

  const malformed = await getRaw(base, "/v1/chat/threads/%ZZ/stream?run_id=run-456");
  assert.equal(malformed.status, 400);
  assert.equal(malformed.body, JSON.stringify({ error: "invalid request path" }));

  const response = await fetch(`${base}/v1/chat/threads/thread-123/stream?run_id=run-456`);
  assert.equal(response.status, 200);

  const reader = response.body?.getReader();
  assert.ok(reader, "expected a readable stream body");
  await reader.cancel();
});

test("stream route returns SSE headers for a valid request", async (t) => {
  const base = await startServer(t);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
  );

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/event-stream");
  assert.equal(response.headers.get("cache-control"), "no-cache, no-transform");
  assert.equal(response.headers.get("connection"), "keep-alive");

  const reader = response.body?.getReader();
  assert.ok(reader, "expected a readable stream body");
  await reader.cancel();
});

test("stream route requires a thread owner before using a DB-backed thread", async (t) => {
  const queries: unknown[][] = [];
  const db: ChatThreadsDb = {
    async query(_text, values) {
      queries.push(values ?? []);
      return { rows: [], rowCount: 0 };
    },
  };
  const base = await startServer(t, { threadsDb: db });

  const response = await fetch(`${base}/v1/chat/threads/${THREAD_ID}/stream?run_id=run-456`);

  assert.equal(response.status, 401);
  assert.deepEqual(queries, []);
});

test("stream route rejects non-owner access before creating a DB-backed turn", async (t) => {
  const queries: unknown[][] = [];
  const db: ChatThreadsDb = {
    async query(_text, values) {
      queries.push(values ?? []);
      return { rows: [], rowCount: 0 };
    },
  };
  const base = await startServer(t, { threadsDb: db });

  const response = await fetch(
    `${base}/v1/chat/threads/${THREAD_ID}/stream?run_id=run-456&user_id=${USER_B}`,
  );

  assert.equal(response.status, 404);
  assert.deepEqual(queries, [[USER_B, THREAD_ID]]);
});

test("stream route writes an immediate turn.started event", async (t) => {
  const base = await startServer(t);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
  );

  assert.equal(response.status, 200);
  const reader = response.body?.getReader();
  assert.ok(reader, "expected a readable stream body");

  const first = await reader.read();
  assert.equal(first.done, false);

  const chunk = new TextDecoder().decode(first.value);
  assert.match(chunk, /id: 1/);
  assert.match(chunk, /event: turn\.started/);
  assert.match(chunk, /"seq":1/);
  assert.match(chunk, /"thread_id":"thread-123"/);
  assert.match(chunk, /"run_id":"run-456"/);
  assert.match(chunk, /"turn_id":"run-456"/);

  await reader.cancel();
});

test("stream route schedules configured thread title generation from real server path", async (t) => {
  const generated: unknown[] = [];
  const titleDone = deferred();
  const base = await startServer(t, {
    generateThreadTitle: async (input) => {
      generated.push(input);
      titleDone.resolve();
    },
  });

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
    { headers: { "x-user-id": USER_ID } },
  );
  assert.equal(response.status, 200);
  await readSseEvents(response, 9);
  await titleDone.promise;

  assert.deepEqual(generated, [
    {
      threadId: "thread-123",
      runId: "run-456",
      turnId: "run-456",
      userId: USER_ID,
      assistantText: "Start a research thread. Used get_quote from the single_subject_analysis bundle and produced snapshot-backed research blocks.",
    },
  ]);
});

test("stream route mines user_intent for a subject and still answers when none resolves", async (t) => {
  const resolveCalls: string[] = [];
  const base = await startServer(t, {
    preResolveSubject: async ({ text }) => {
      resolveCalls.push(text);
      return { status: "not_found", input_text: text, normalized_input: text, message: `no match for ${text}` };
    },
  });

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&user_intent=${encodeURIComponent("Review AAPL earnings quality")}`,
  );
  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 9);

  assert.equal(events.at(-1)?.event, "turn.completed");
  assert.match(
    JSON.stringify(events),
    /Review AAPL earnings quality/,
  );
  // With no explicit subject, the message is mined for candidates (the AAPL
  // token among them); none resolve here, so the turn still completes on the
  // default bundle rather than erroring.
  assert.ok(resolveCalls.includes("AAPL"));
});

test("run activity stream replays retained events after Last-Event-ID", async (t) => {
  const hub = createRunActivityHub();
  hub.publish(runActivityRow({ stage: "reading", summary: "Reading filings" }, 1), { userId: USER_ID });
  hub.publish(runActivityRow({ stage: "found", summary: "Found update" }, 2), { userId: USER_ID });
  const base = await startServer(t, { runActivityHub: hub });

  const response = await fetch(`${base}/v1/run-activities/stream`, {
    headers: { "Last-Event-ID": "1", "x-user-id": USER_ID },
  });

  assert.equal(response.status, 200);
  const [event] = await readSseEvents(response, 1);
  assert.equal(event.id, "2");
  assert.equal(event.event, "run_activity");
  assert.equal((event.data.activity as { stage?: string }).stage, "found");
});

test("recent run activities list the caller's persisted rows, so a run in another service reaches Home", async (t) => {
  const queries: Array<{ text: string; values: unknown[] }> = [];
  const db: ChatThreadsDb = {
    query: fakeQuery((text, values) => {
      queries.push({ text, values: values ?? [] });
      return { rows: [{ ...runActivityRow({ user_id: USER_ID, stage: "found", summary: "Found a guidance cut" }, 1), ts: new Date("2026-11-19T10:00:00.000Z") }] };
    }),
  };
  const base = await startServer(t, { threadsDb: db });

  const response = await fetch(`${base}/v1/run-activities`, { headers: { "x-user-id": USER_ID } });

  assert.equal(response.status, 200);
  const body = (await response.json()) as { activities: Array<{ stage: string; summary: string; ts: string }> };
  assert.deepEqual(body.activities.map(({ stage, summary, ts }) => ({ stage, summary, ts })), [
    { stage: "found", summary: "Found a guidance cut", ts: "2026-11-19T10:00:00.000Z" },
  ]);
  assert.equal(queries.length, 1);
  assert.match(queries[0].text, /from run_activities[\s\S]*where user_id = \$1/);
  assert.equal(queries[0].values[0], USER_ID);
});

test("recent run activities require an authenticated user", async (t) => {
  const queries: unknown[] = [];
  const db: ChatThreadsDb = {
    async query(text) {
      queries.push(text);
      return { rows: [], rowCount: 0 };
    },
  };
  const base = await startServer(t, { threadsDb: db });

  const response = await fetch(`${base}/v1/run-activities`);

  assert.equal(response.status, 401);
  assert.deepEqual(queries, []);
});

test("run activity stream requires an authenticated user", async (t) => {
  const base = await startServer(t, { runActivityHub: createRunActivityHub() });

  const response = await fetch(`${base}/v1/run-activities/stream`);

  assert.equal(response.status, 401);
});

test("run activity stream only replays the authenticated user's events", async (t) => {
  const hub = createRunActivityHub();
  hub.publish(runActivityRow({ stage: "reading", summary: "User A" }, 1), { userId: USER_ID });
  hub.publish(runActivityRow({ stage: "found", summary: "User B" }, 2), { userId: USER_B });
  const base = await startServer(t, { runActivityHub: hub });

  const response = await fetch(`${base}/v1/run-activities/stream`, {
    headers: { "x-user-id": USER_ID },
  });

  assert.equal(response.status, 200);
  const [event] = await readSseEvents(response, 1);
  assert.equal((event.data.activity as { summary?: string }).summary, "User A");
});

test("run activity stream rejects Last-Event-ID outside the authenticated user's retained stream", async (t) => {
  const hub = createRunActivityHub({ maxRetainedEvents: 2 });
  hub.publish(runActivityRow({ stage: "reading", summary: "User A evicted" }, 1), { userId: USER_ID });
  hub.publish(runActivityRow({ stage: "found", summary: "User B retained" }, 2), { userId: USER_B });
  hub.publish(runActivityRow({ stage: "found", summary: "User A retained" }, 3), { userId: USER_ID });
  const base = await startServer(t, { runActivityHub: hub });

  const evictedResponse = await fetch(`${base}/v1/run-activities/stream`, {
    headers: { "Last-Event-ID": "1", "x-user-id": USER_ID },
  });
  assert.equal(evictedResponse.status, 400);
  assert.equal(
    ((await evictedResponse.json()) as { error?: string }).error,
    "'Last-Event-ID' is not available for this stream",
  );

  const otherUserResponse = await fetch(`${base}/v1/run-activities/stream`, {
    headers: { "Last-Event-ID": "2", "x-user-id": USER_ID },
  });
  assert.equal(otherUserResponse.status, 400);
});

test("run activity stream receives activity emitted from the live chat runner lifecycle", async (t) => {
  const hub = createRunActivityHub();
  const reported: RunActivityInput[] = [];
  const runner: ChatTurnRunner = ({ emit }) => {
    emit("turn.started", {
      subject_ref: { kind: "listing", id: "22222222-2222-4222-8222-222222222222" },
    });
    emit("tool.started", {
      tool_call_id: "tool-live",
      tool_name: "scan_filings",
    });
    emit("turn.completed", {
      message_id: "message-live",
    });
  };
  const base = await startServer(t, {
    coordinator: createChatCoordinator({
      runner,
      runActivity: {
        agentId: "11111111-1111-4111-8111-111111111111",
        report: async (input, scope) => {
          reported.push(input);
          hub.publish(runActivityRow(input, reported.length), scope);
        },
      },
    }),
    runActivityHub: hub,
  });

  const activityResponse = await fetch(`${base}/v1/run-activities/stream`, {
    headers: { "x-user-id": USER_ID },
  });
  assert.equal(activityResponse.status, 200);

  const chatResponse = await fetch(`${base}/v1/chat/threads/thread-live/stream?run_id=run-live`, {
    headers: { "x-user-id": USER_ID },
  });
  assert.equal(chatResponse.status, 200);

  const activityEvents = await readSseEventsMatching(
    activityResponse,
    3,
    (event) => event.event === "run_activity",
  );
  await chatResponse.body?.cancel();

  assert.deepEqual(
    activityEvents.map((event) => (event.data.activity as { stage?: string }).stage),
    ["reading", "investigating", "found"],
  );
  assert.deepEqual(reported.map((input) => input.agent_id), [
    "11111111-1111-4111-8111-111111111111",
    "11111111-1111-4111-8111-111111111111",
    "11111111-1111-4111-8111-111111111111",
  ]);
  assert.deepEqual(reported[0].subject_refs, [
    { kind: "listing", id: "22222222-2222-4222-8222-222222222222" },
  ]);
  assert.equal(reported[1].summary, "Running scan_filings.");
});

test("stream route uses turn_id query parameter for event correlation", async (t) => {
  const base = await startServer(t);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&turn_id=turn-789`,
  );

  assert.equal(response.status, 200);
  const [event] = await readSseEvents(response, 1);

  assert.equal(event.data.run_id, "run-456");
  assert.equal(event.data.turn_id, "turn-789");
});

test("stream route uses server-level assistant persistence before snapshot.sealed", async (t) => {
  const persistCalls: string[] = [];
  const base = await startServer(t, {
    persistAssistantMessage: async ({ threadId, runId, turnId }) => {
      persistCalls.push(`${threadId}:${runId}:${turnId}`);
      return readMessage({ snapshot_id: "22222222-2222-4222-a222-222222222222", message_id: "33333333-3333-4333-a333-333333333333", thread_id: threadId });
    },
  });

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&turn_id=turn-789`,
  );

  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 9);

  assert.deepEqual(persistCalls, ["thread-123:run-456:turn-789"]);
  assert.equal(events[4].event, "snapshot.sealed");
  assert.equal(events[4].data.snapshot_id, "22222222-2222-4222-a222-222222222222");
  assert.equal(events[8].event, "turn.completed");
  assert.equal(events[8].data.message_id, "33333333-3333-4333-a333-333333333333");
});

test("stream route surfaces ambiguous subject pre-resolution as a clarification response", async (t) => {
  const resolvedTexts: string[] = [];
  const base = await startServer(t, {
    preResolveSubject: async ({ text }) => {
      resolvedTexts.push(text);
      return {
        status: "needs_clarification",
        input_text: text,
        normalized_input: "GOOG",
        ambiguity_axis: "multiple_listings",
        candidates: [
          {
            subject_ref: { kind: "listing", id: "11111111-1111-4111-a111-111111111111" },
            display_name: "GOOG (Class C)",
            confidence: 0.55,
          },
          {
            subject_ref: { kind: "listing", id: "22222222-2222-4222-a222-222222222222" },
            display_name: "GOOGL (Class A)",
            confidence: 0.45,
          },
        ],
        message: "Which share class did you mean for GOOG: GOOG (Class C) or GOOGL (Class A)?",
      };
    },
  });

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&subject=GOOG`,
  );

  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 9);

  assert.deepEqual(resolvedTexts, ["GOOG"]);
  assert.deepEqual(events.map((event) => event.event), [
    "turn.started",
    "tool.started",
    "tool.completed",
    "snapshot.staged",
    "snapshot.sealed",
    "block.began",
    "block.delta",
    "block.completed",
    "turn.completed",
  ]);
  assert.equal(events[2].data.resolution_status, "needs_clarification");
  assert.equal("subject_ref" in events[2].data, false);
  assert.match(
    ((events[6].data.delta as Record<string, unknown>).segment as Record<string, unknown>).text as string,
    /Which share class did you mean for GOOG/,
  );
  assert.equal(events[8].data.clarification, true);
});

test("stream route surfaces hydrated subject handoff in the resolver payload", async (t) => {
  const base = await startServer(t, {
    preResolveSubject: async () => resolvedAaplPreResolution(),
  });

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&subject=AAPL`,
  );

  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 11);
  const toolCompleted = events.find((event) =>
    event.event === "tool.completed" && event.data.resolution_status === "resolved"
  );
  assert.ok(toolCompleted, "expected a resolver tool completion event");

  assert.equal(toolCompleted.data.resolution_status, "resolved");
  assert.deepEqual(toolCompleted.data.subject_ref, {
    kind: "listing",
    id: "11111111-1111-4111-a111-111111111111",
  });
  assert.equal((toolCompleted.data.display_labels as Record<string, unknown>).ticker, "AAPL");
  assert.equal(
    ((toolCompleted.data.context as Record<string, unknown>).listing as Record<string, unknown>).ticker,
    "AAPL",
  );
  assert.equal(
    ((toolCompleted.data.handoff as Record<string, unknown>).display_labels as Record<string, unknown>).mic,
    "XNAS",
  );
  assert.deepEqual(events[10].data.subject_ref, {
    kind: "listing",
    id: "11111111-1111-4111-a111-111111111111",
  });
});

test("stream route surfaces not-found subject pre-resolution as a clarification response", async (t) => {
  const base = await startServer(t, {
    preResolveSubject: async ({ text }): Promise<ChatNotFoundSubjectPreResolution> => ({
      status: "not_found",
      input_text: text,
      normalized_input: "NOTREAL",
      reason: "no_candidates",
      message: 'I could not resolve "NOTREAL" to a known subject.',
    }),
  });

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&subject=NOTREAL`,
  );

  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 9);

  assert.equal(events[2].data.resolution_status, "not_found");
  assert.equal(events[2].data.reason, "no_candidates");
  assert.match(
    ((events[6].data.delta as Record<string, unknown>).segment as Record<string, unknown>).text as string,
    /could not resolve "NOTREAL"/,
  );
  assert.equal(events[8].data.clarification, true);
});

test("stream route fails closed when subject text is provided without a resolver hook", async (t) => {
  const base = await startServer(t);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&subject=GOOG`,
  );

  assert.equal(response.status, 200);
  const [, event] = await readSseEvents(response, 2);

  assert.equal(event.event, "turn.error");
  assert.equal(event.data.error_code, "Error");
  assert.equal(event.data.message, "subject pre-resolver is not configured");
});

test("stream route rejects an existing turn when subject input changes", async (t) => {
  const base = await startServer(t, {
    preResolveSubject: async ({ text }) => text === "AAPL"
      ? resolvedAaplPreResolution()
      : {
          status: "needs_clarification",
          input_text: text,
          normalized_input: "GOOG",
          candidates: [
            {
              subject_ref: { kind: "listing", id: "11111111-1111-4111-a111-111111111111" },
              display_name: "GOOG (Class C)",
              confidence: 0.55,
            },
            {
              subject_ref: { kind: "listing", id: "22222222-2222-4222-a222-222222222222" },
              display_name: "GOOGL (Class A)",
              confidence: 0.45,
            },
          ],
          message: "Which share class did you mean for GOOG: GOOG (Class C) or GOOGL (Class A)?",
        },
  });

  const first = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&subject=AAPL`,
  );
  assert.equal(first.status, 200);
  await readSseEvents(first, 9);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&subject=GOOG`,
  );
  assert.equal(response.status, 409);
  const body = await response.json() as { error?: string };
  assert.equal(body.error, "turn input does not match the existing turn");
});

test("stream route emits sequenced success-path coordinator events with correlation fields", async (t) => {
  const base = await startServer(t);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
  );

  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 9);

  assert.deepEqual(events.map((event) => event.event), [
    "turn.started",
    "tool.started",
    "tool.completed",
    "snapshot.staged",
    "snapshot.sealed",
    "block.began",
    "block.delta",
    "block.completed",
    "turn.completed",
  ]);

  for (const [index, event] of events.entries()) {
    const seq = index + 1;
    assert.equal(event.id, String(seq));
    assert.equal(event.data.type, event.event);
    assert.equal(event.data.seq, seq);
    assert.equal(event.data.thread_id, "thread-123");
    assert.equal(event.data.run_id, "run-456");
    assert.equal(event.data.turn_id, "run-456");
  }

  assert.notEqual(events[1].data.tool_call_id, "compose-analyst-blocks");
  assert.equal(events[1].data.tool_call_id, events[2].data.tool_call_id);
  assert.equal(events[2].data.tool_name, "get_quote");
  assert.match(String(events[3].data.snapshot_id), /^[0-9a-f-]{36}$/);
  assert.equal(events[4].data.snapshot_id, events[3].data.snapshot_id);

  const blockEvents = events.slice(5, 8);
  assert.equal(blockEvents[0].data.block_id, blockEvents[1].data.block_id);
  assert.equal(blockEvents[1].data.block_id, blockEvents[2].data.block_id);
});

test("stream route resumes strictly after Last-Event-ID", async (t) => {
  const base = await startServer(t);

  const firstResponse = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
  );
  assert.equal(firstResponse.status, 200);
  const firstEvents = await readSseEvents(firstResponse, 4);
  const lastDeliveredId = firstEvents.at(-1)?.id;
  assert.equal(lastDeliveredId, "4");

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
    {
      headers: {
        "Last-Event-ID": lastDeliveredId,
      },
    },
  );

  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 5);

  assert.deepEqual(events.map((event) => event.id), ["5", "6", "7", "8", "9"]);
  assert.deepEqual(events.map((event) => event.event), [
    "snapshot.sealed",
    "block.began",
    "block.delta",
    "block.completed",
    "turn.completed",
  ]);
  assert.equal(events.every((event) => Number(event.data.seq) > 4), true);
});

test("stream route leaves heartbeat outside the resume cursor", async (t) => {
  const base = await startServer(t);

  const firstResponse = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
  );
  assert.equal(firstResponse.status, 200);
  await readSseEvents(firstResponse, 9);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
    {
      headers: {
        "Last-Event-ID": "9",
      },
    },
  );

  assert.equal(response.status, 200);
  const [heartbeat] = await readSseEvents(response, 1);

  assert.equal(heartbeat.id, null);
  assert.equal(heartbeat.event, "heartbeat");
  assert.equal(heartbeat.data.turn_id, "run-456");
});

test("stream route resumes independently for distinct turn_id values under one run", async (t) => {
  const base = await startServer(t);

  const first = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&turn_id=turn-a`,
  );
  assert.equal(first.status, 200);
  await readSseEvents(first, 3);

  const second = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&turn_id=turn-b`,
  );
  assert.equal(second.status, 200);
  const secondEvents = await readSseEvents(second, 2);
  assert.equal(secondEvents[0].id, "1");
  assert.equal(secondEvents[0].data.turn_id, "turn-b");

  const resumedFirst = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456&turn_id=turn-a`,
    {
      headers: {
        "Last-Event-ID": "3",
      },
    },
  );
  assert.equal(resumedFirst.status, 200);
  const resumedEvents = await readSseEvents(resumedFirst, 1);
  assert.equal(resumedEvents[0].id, "4");
  assert.equal(resumedEvents[0].data.turn_id, "turn-a");
});

test("stream route rejects resume for evicted turn history without rerunning the turn", async (t) => {
  const completedRuns: string[] = [];
  const coordinator = createChatCoordinator({
    maxCompletedTurns: 1,
    runner: ({ runId, emit }) => {
      completedRuns.push(runId);
      emit("turn.started", { stub: true });
      emit("turn.completed", { message_id: `message-${runId}` });
    },
  });
  const base = await startServer(t, { coordinator });

  const firstResponse = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-1`,
  );
  assert.equal(firstResponse.status, 200);
  await readSseEvents(firstResponse, 2);

  const secondResponse = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-2`,
  );
  assert.equal(secondResponse.status, 200);
  await readSseEvents(secondResponse, 2);

  const resume = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-1`,
    {
      headers: {
        "Last-Event-ID": "1",
      },
    },
  );
  if (resume.status !== 400) {
    await resume.body?.cancel();
  }
  assert.equal(resume.status, 400);
  const body = await resume.json() as { error?: string };

  assert.equal(body.error, "'Last-Event-ID' is not available for this stream");
  assert.deepEqual(completedRuns, ["run-1", "run-2"]);
});

test("stream route reports unavailable history for fresh request to evicted turn", async (t) => {
  const completedRuns: string[] = [];
  const coordinator = createChatCoordinator({
    maxCompletedTurns: 1,
    runner: ({ runId, emit }) => {
      completedRuns.push(runId);
      emit("turn.started", { stub: true });
      emit("turn.completed", { message_id: `message-${runId}` });
    },
  });
  const base = await startServer(t, { coordinator });

  const firstResponse = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-1`,
  );
  assert.equal(firstResponse.status, 200);
  await readSseEvents(firstResponse, 2);

  const secondResponse = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-2`,
  );
  assert.equal(secondResponse.status, 200);
  await readSseEvents(secondResponse, 2);

  const fresh = await fetch(`${base}/v1/chat/threads/thread-123/stream?run_id=run-1`);
  if (fresh.status !== 400) {
    await fresh.body?.cancel();
  }
  assert.equal(fresh.status, 400);
  const body = await fresh.json() as { error?: string };

  assert.equal(body.error, "turn history is not available");
  assert.deepEqual(completedRuns, ["run-1", "run-2"]);
});

test("stream route rejects future Last-Event-ID without waiting for a running turn", async (t) => {
  const releaseTurn = deferred();
  const runner: ChatTurnRunner = async ({ emit }) => {
    emit("turn.started", { stub: true });
    await releaseTurn.promise;
    emit("turn.completed", { message_id: "message-1" });
  };
  const base = await startServer(t, {
    coordinator: createChatCoordinator({ runner }),
  });

  const initial = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
  );
  assert.equal(initial.status, 200);
  await readSseEvents(initial, 1);

  const response = await Promise.race([
    fetch(`${base}/v1/chat/threads/thread-123/stream?run_id=run-456`, {
      headers: {
        "Last-Event-ID": "9",
      },
    }),
    new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 100)),
  ]);

  releaseTurn.resolve();

  assert.ok(response !== "timeout");
  assert.equal(response.status, 400);
  const body = await response.json() as { error?: string };
  assert.equal(body.error, "'Last-Event-ID' is not available for this stream");
});

test("stream route rejects Last-Event-ID beyond available coordinator history", async (t) => {
  const base = await startServer(t);

  for (const lastEventId of ["10", "9007199254740991"]) {
    const response = await fetch(
      `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
      {
        headers: {
          "Last-Event-ID": lastEventId,
        },
      },
    );
    const body = await response.json() as { error?: string };

    assert.equal(response.status, 400, `expected ${lastEventId} to be rejected`);
    assert.equal(body.error, "'Last-Event-ID' is not available for this stream");
  }
});

test("stream route rejects malformed Last-Event-ID values", async (t) => {
  const base = await startServer(t);

  for (const lastEventId of [
    "not-a-sequence",
    "1e3",
    "0x10",
    "+4",
    "4.0",
    "-1",
    "",
    "9007199254740993",
    "9".repeat(400),
  ]) {
    const response = await fetch(
      `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
      {
        headers: {
          "Last-Event-ID": lastEventId,
        },
      },
    );
    const body = await response.json() as { error?: string };

    assert.equal(response.status, 400, `expected ${JSON.stringify(lastEventId)} to be rejected`);
    assert.equal(body.error, "'Last-Event-ID' must be a non-negative safe decimal integer");
  }
});

function completedTurn(threadId: string, deltas: ReadonlyArray<string>) {
  const coordinator = createChatCoordinator({
    runner: ({ emit }) => {
      emit("block.began", { block_id: "b1", kind: "rich_text" });
      for (const text of deltas) emit("block.delta", { block_id: "b1", delta: { segment: { type: "text", text } } });
      emit("turn.completed", { message_id: "message-1" });
    },
  });
  const handle = coordinator.getOrCreateTurn({ threadId, runId: "run-1" });
  return { coordinator, handle };
}

test("an attach replays a long answer whole and in order to a client that starts reading late", async (t) => {
  const { coordinator, handle } = completedTurn("thread-backlog", Array.from({ length: 200 }, () => "x".repeat(16_384)));
  await handle.completed;
  const base = await startServer(t, { coordinator });

  const transcript = await new Promise<string>((resolve, reject) => {
    http.get(`${base}/v1/chat/threads/thread-backlog/stream?run_id=run-1&attach=1`, (res) => {
      res.pause();
      res.setEncoding("utf8");
      let body = "";
      res.on("data", (chunk: string) => {
        body += chunk;
        if (/event: turn\.completed\ndata: [^\n]*\n\n/u.test(body)) {
          res.destroy();
          resolve(body);
        }
      });
      res.on("error", () => resolve(body));
      res.on("close", () => resolve(body));
      setTimeout(() => res.resume(), 100);
    }).on("error", reject);
  });

  const events = parseSseEvents(transcript.slice(0, transcript.lastIndexOf("\n\n") + 2)).filter((event) => event.event !== "heartbeat");
  assert.deepEqual(events.map((event) => Number(event.id)), handle.events.map((event) => event.seq));
  assert.equal(events.filter((event) => event.event === "block.delta").length, 200);
});

test("an attach with last_event_id resumes after the deltas the client already holds", async (t) => {
  const { coordinator, handle } = completedTurn("thread-cursor", ["d0", "d1", "d2", "d3", "d4"]);
  await handle.completed;
  const base = await startServer(t, { coordinator });
  const held = handle.events.filter((event) => event.type === "block.delta")[2]!.seq;

  const response = await fetch(`${base}/v1/chat/threads/thread-cursor/stream?run_id=run-1&attach=1&last_event_id=${held}`);
  assert.equal(response.status, 200);
  const events = await readSseEvents(response, 3);
  assert.deepEqual(
    events.map((event) => [event.event, (event.data.delta as { segment?: { text: string } } | undefined)?.segment?.text ?? null]),
    [["block.delta", "d3"], ["block.delta", "d4"], ["turn.completed", null]],
  );
});

test("only a stream that asks for live prose starts a turn that streams it", async (t) => {
  const asked: Array<boolean | undefined> = [];
  const base = await startServer(t, {
    runner: ({ liveProse, emit }) => {
      asked.push(liveProse);
      emit("turn.completed", { message_id: "message-1" });
    },
  });
  for (const query of ["run_id=run-legacy", "run_id=run-live&live_prose=1"]) {
    const response = await fetch(`${base}/v1/chat/threads/thread-123/stream?${query}`);
    await readSseEventsMatching(response, 1, (event) => event.event === "turn.completed");
  }
  assert.deepEqual(asked, [undefined, true]);
});

test("stream route stays open long enough to emit a heartbeat", async (t) => {
  const base = await startServer(t);

  const response = await fetch(
    `${base}/v1/chat/threads/thread-123/stream?run_id=run-456`,
  );

  assert.equal(response.status, 200);
  const reader = response.body?.getReader();
  assert.ok(reader, "expected a readable stream body");

  const decoder = new TextDecoder();
  let transcript = "";

  while (!transcript.includes("event: heartbeat")) {
    const next = await reader.read();
    assert.equal(next.done, false, "expected the SSE stream to remain open");
    transcript += decoder.decode(next.value, { stream: true });
  }

  assert.match(transcript, /event: turn\.started/);
  assert.match(transcript, /event: heartbeat/);

  await reader.cancel();
});

function resolvedAaplPreResolution(): ChatResolvedSubjectPreResolution {
  const subjectRef = {
    kind: "listing" as const,
    id: "11111111-1111-4111-a111-111111111111",
  };
  return {
    status: "resolved",
    input_text: "AAPL",
    normalized_input: "AAPL",
    subject_ref: subjectRef,
    identity_level: "listing",
    display_label: "AAPL · XNAS — Apple Inc.",
    resolution_path: "auto_advanced",
    confidence: 0.95,
    handoff: {
      subject_ref: subjectRef,
      identity_level: "listing",
      display_label: "AAPL · XNAS — Apple Inc.",
      display_labels: {
        primary: "AAPL · XNAS — Apple Inc.",
        ticker: "AAPL",
        mic: "XNAS",
      },
      normalized_input: "AAPL",
      resolution_path: "auto_advanced",
      confidence: 0.95,
      context: {
        listing: {
          subject_ref: subjectRef,
          instrument_ref: {
            kind: "instrument",
            id: "22222222-2222-4222-a222-222222222222",
          },
          issuer_ref: {
            kind: "issuer",
            id: "33333333-3333-4333-a333-333333333333",
          },
          mic: "XNAS",
          ticker: "AAPL",
          trading_currency: "USD",
          timezone: "America/New_York",
        },
      },
    },
  };
}

function runActivityRow(
  input: Partial<RunActivityInput>,
  sequence: number,
): RunActivityRow {
  const id = String(sequence).padStart(12, "0");
  return {
    run_activity_id: `aaaaaaaa-aaaa-4aaa-8aaa-${id}`,
    user_id: input.user_id ?? null,
    agent_id: input.agent_id ?? "11111111-1111-4111-8111-111111111111",
    stage: input.stage ?? "reading",
    subject_refs: input.subject_refs ?? [],
    source_refs: input.source_refs ?? [],
    summary: input.summary ?? "Reading filings",
    ts: input.ts ?? new Date(`2026-05-05T10:00:0${sequence}.000Z`),
  };
}
