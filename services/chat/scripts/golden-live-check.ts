// Data mode (#123): the golden conversation (#118) against a live stack, as an opt-in
// check. Live figures and model wording vary, so this checks structure only (turns
// complete; the charts and tables the frozen golden test pins appear), never values.
// It first warms NVDA's and AMD's live identities and SEC facts through the stack
// (golden-live-warmup.ts, #152), since chat reads persisted facts only.
//
//   npm run golden:live -- [base URL, default http://127.0.0.1:5173]
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";

import { warmGoldenLiveData } from "./golden-live-warmup.ts";

type Block = { id?: string; kind?: string; segments?: ReadonlyArray<{ type?: string; ref_kind?: string }>; series?: ReadonlyArray<unknown> };
type TurnOutcome = "turn.completed" | "turn.error" | "timeout";
export type GoldenTurn = { question: string; check: (blocks: ReadonlyArray<Block>) => { failures: string[]; notes: string[] } };

// The analyst's answer: text citing a sealed fact, as golden-conversation.test.ts pins.
const citedFact = (blocks: ReadonlyArray<Block>) =>
  blocks.some((block) => block.kind === "rich_text" && block.segments?.some((segment) => segment.ref_kind === "fact")) ? [] : ["expected a rich_text answer citing a fact"];

export const GOLDEN_TURNS: ReadonlyArray<GoldenTurn> = [
  { question: "Analyze NVDA", check: (blocks) => ({ failures: citedFact(blocks), notes: [] }) },
  {
    question: "Compare it with AMD",
    check: (blocks) => ({
      failures: [
        ...citedFact(blocks),
        ...(blocks.some((block) => block.kind === "perf_comparison" && block.series?.length === 2) ? [] : ["expected a perf_comparison charting both companies"]),
      ],
      notes: [],
    }),
  },
  { question: "Explain the differences and show the evidence", check: () => ({ failures: [], notes: [] }) },
];

export function evaluateGoldenTurn(
  turn: GoldenTurn,
  result: { outcome: TurnOutcome; blocks: ReadonlyArray<Block> },
): { failures: string[]; notes: string[] } {
  if (result.outcome !== "turn.completed") return { failures: [`turn ended with ${result.outcome}`], notes: [] };
  const kinds = new Set(result.blocks.map((block) => String(block.kind)));
  const { failures, notes } = turn.check(result.blocks);
  return {
    failures: failures.map((failure) => `${failure}; got [${[...kinds].join(", ")}]`),
    notes,
  };
}

const USER_ID = "00000000-0000-4000-8000-000000000001";

const REQUEST_TIMEOUT_MS = 60_000;

// Every request is bounded: by the caller's signal, else by a per-request timeout, so a
// server that accepts a connection and never answers fails the check instead of hanging it.
export async function api<T>(
  base: string,
  method: string,
  path: string,
  body?: unknown,
  signal: AbortSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS),
): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { "x-user-id": USER_ID, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal,
  });
  if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

// As the web client does: save the user's message, then stream the turn until it ends.
export async function runTurn(
  base: string,
  threadId: string,
  question: string,
  timeoutMs = 180_000,
  // A thread opened from a ticker page (#138) names its subject on the stream.
  subject?: string,
  // Receives turn.completed's data (answered_by, answer_usage, ...), for the eval (#181).
  onCompleted?: (data: Record<string, unknown>) => void,
  // Sent on the message and the stream, factual included, as the web sends it (ADR 0007).
  mode: "factual" | "pod_ic" = "factual",
): Promise<TurnOutcome> {
  // One deadline for the whole turn: the message POST, the stream request, and every
  // body read (it rejects a pending read too), so a server that stops answering at any
  // point (crash, half-open connection) ends the turn instead of hanging the check.
  const signal = AbortSignal.timeout(timeoutMs);
  const decoder = new TextDecoder();
  let transcript = "";
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const { message } = await api<{ message: { message_id: string } }>(base, "POST", `/v1/chat/threads/${threadId}/messages`, { content: question, mode }, signal);
    const params = new URLSearchParams({
      run_id: randomUUID(),
      turn_id: message.message_id,
      user_intent: question,
      mode,
      user_id: USER_ID,
      ...(subject ? { subject } : {}),
    });
    const response = await fetch(`${base}/v1/chat/threads/${threadId}/stream?${params}`, {
      headers: { "x-user-id": USER_ID },
      signal,
    });
    reader = response.body!.getReader();
    for (;;) {
      // Raced against the deadline: an abort doesn't always reach a pending read on an
      // open stream (a 180 s turn waited 460 s, until the server closed it, #185).
      const { value, done } = await untilAborted(reader.read(), signal);
      if (done) return "timeout"; // the server closed the stream before the turn ended
      transcript += decoder.decode(value, { stream: true });
      const completed = /event: turn\.completed\ndata: (.*)\n/.exec(transcript);
      if (completed) {
        onCompleted?.(JSON.parse(completed[1]) as Record<string, unknown>);
        return "turn.completed";
      }
      // The event line arrived but its data line hasn't yet: keep reading.
      if (/event: turn\.completed/.test(transcript)) continue;
      if (/event: turn\.error/.test(transcript)) return "turn.error";
    }
  } catch (error) {
    if (signal.aborted) return "timeout";
    throw error;
  } finally {
    // Not awaited: cancelling a stalled stream can wait on the same stall.
    void reader?.cancel().catch(() => {});
  }
}

function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

export async function runGoldenLiveCheck(
  base: string,
  { requestTimeoutMs = REQUEST_TIMEOUT_MS, turnTimeoutMs = 180_000, warmup = warmGoldenLiveData } = {},
): Promise<number> {
  const warmupFailures = await warmup(base);
  if (warmupFailures.length > 0) {
    // The turns would only fail on missing data; don't spend live LLM calls on them.
    for (const failure of warmupFailures) console.log(`FAIL  warm-up  ${failure}`);
    return 1;
  }
  const bounded = () => AbortSignal.timeout(requestTimeoutMs);
  const thread = await api<{ thread_id: string }>(
    base, "POST", "/v1/chat/threads", { title: "Golden (live data)" }, bounded(),
  );
  let failed = 0;
  for (const turn of GOLDEN_TURNS) {
    const startedAt = Date.now();
    const outcome = await runTurn(base, thread.thread_id, turn.question, turnTimeoutMs);
    const { messages } = await api<{ messages: Array<{ role: string; blocks: Block[] }> }>(
      base, "GET", `/v1/chat/threads/${thread.thread_id}/messages`, undefined, bounded(),
    );
    const answer = messages.filter((message) => message.role === "assistant").at(-1);
    const { failures, notes } = evaluateGoldenTurn(turn, { outcome, blocks: answer?.blocks ?? [] });
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`${failures.length === 0 ? "PASS" : "FAIL"}  ${turn.question}  (${seconds}s)`);
    for (const line of [...failures, ...notes.map((note) => `note: ${note}`)]) console.log(`      ${line}`);
    failed += failures.length === 0 ? 0 : 1;
  }
  console.log(`thread: ${base}/chat/${thread.thread_id}`);
  return failed === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await runGoldenLiveCheck(process.argv[2] ?? process.env.GOLDEN_BASE_URL ?? "http://127.0.0.1:5173");
}
