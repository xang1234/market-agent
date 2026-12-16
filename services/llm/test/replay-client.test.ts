import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createLlmRouterFromEnv } from "../src/settings-loader.ts";

const CHANNEL_ENV = {
  LLM_CHANNELS: "fixture",
  LLM_FIXTURE_PROTOCOL: "openai",
  LLM_FIXTURE_MODELS: "recorded",
  LITELLM_MODEL: "fixture/recorded",
};

async function replayFile(replies: ReadonlyArray<{ match: string | ReadonlyArray<string>; text: string }>, cites?: Record<string, string[]>): Promise<string> {
  const path = join(await mkdtemp(join(tmpdir(), "llm-replay-")), "replies.json");
  await writeFile(path, JSON.stringify({ replies, ...(cites ? { cites } : {}) }));
  return path;
}

test("LLM_REPLAY_FILE answers with the first recorded reply matching the request", async () => {
  const router = await createLlmRouterFromEnv({
    ...CHANNEL_ENV,
    LLM_REPLAY_FILE: await replayFile([
      { match: "research chat title", text: "NVDA revenue check" },
      { match: "investment research answer", text: "NVIDIA revenue grew." },
    ]),
  });
  assert.ok(router);

  const result = await router.complete({
    messages: [
      { role: "system", content: "Write a concise investment research answer for the chat user." },
      { role: "user", content: "Analyze NVDA" },
    ],
  });

  assert.equal(result.text, "NVIDIA revenue grew.");
});

test("a recorded reply matching several substrings answers only a request holding every one of them", async () => {
  const router = await createLlmRouterFromEnv({
    ...CHANNEL_ENV,
    LLM_REPLAY_FILE: await replayFile([
      { match: ['"route":"financial_engine"', '"company":"AMD"'], text: "Both companies." },
      { match: '"route":"financial_engine"', text: "One company." },
    ]),
  });
  assert.ok(router);
  const ask = async (packet: string) =>
    (await router.complete({ messages: [{ role: "system", content: "Answer." }, { role: "user", content: packet }] })).text;

  assert.equal(await ask('{"route":"financial_engine","coverage":[{"company":"NVDA"},{"company":"AMD"}]}'), "Both companies.");
  assert.equal(await ask('{"route":"financial_engine","coverage":[{"company":"NVDA"}]}'), "One company.");
});

test("a replay file with a recording that matches nothing, or everything, is refused when it loads", async () => {
  for (const match of [[], "", [""], ["Analyze NVDA", ""], 3] as const) {
    const file = await replayFile([
      { match: "Analyze NVDA", text: "NVIDIA revenue grew." },
      { match: match as string, text: "Every request." },
    ]);
    await assert.rejects(
      createLlmRouterFromEnv({ ...CHANNEL_ENV, LLM_REPLAY_FILE: file }),
      /reply 1's match must be a non-empty string or a non-empty list of them/,
      JSON.stringify(match),
    );
  }
});

test("LLM_REPLAY_FILE fails loudly when no recorded reply matches", async () => {
  const router = await createLlmRouterFromEnv({
    ...CHANNEL_ENV,
    LLM_REPLAY_FILE: await replayFile([{ match: "something else", text: "unused" }]),
  });
  assert.ok(router);

  await assert.rejects(
    router.complete({ messages: [{ role: "user", content: "Analyze NVDA" }] }),
    (error: { attempts?: ReadonlyArray<{ message: string }> }) =>
      /no recorded reply matches/.test(error.attempts?.[0]?.message ?? ""),
  );
});

const AMD_GROSS_MARGIN = { "AMD Q2 FY2026 gross margin": ["## AMD", "- Q2 FY2026 (ended", "gross margin 54.02%"] };
const failedWith = (pattern: RegExp) => (error: { attempts?: ReadonlyArray<{ message: string }> }) => pattern.test(error.attempts?.[0]?.message ?? "");

test("a recorded reply cites an entry by name and gets the tag the request shows it under, however entries before it renumber it", async () => {
  const router = await createLlmRouterFromEnv({
    ...CHANNEL_ENV,
    LLM_REPLAY_FILE: await replayFile([{ match: "Compare", text: "AMD's 54.0% {{AMD Q2 FY2026 gross margin}}." }], AMD_GROSS_MARGIN),
  });
  assert.ok(router);
  // The same label and value under another company and another quarter come first, so only the whole walk finds the entry.
  const dossier = (first: number) => [
    "## NVDA", `- Q2 FY2026 (ended 2025-07-27): gross margin 54.02% [D${first}]`,
    "## AMD", `- Q3 FY2026 (ended 2026-09-26): gross margin 54.02% [D${first + 1}]`, `- Q2 FY2026 (ended 2026-06-27): revenue $11.20B [F9]; gross margin 54.02% [D${first + 2}]`,
  ].join("\n");
  const ask = async (first: number) =>
    (await router.complete({ messages: [{ role: "system", content: dossier(first) }, { role: "user", content: "Compare" }] })).text;

  assert.equal(await ask(42), "AMD's 54.0% [D44].");
  assert.equal(await ask(46), "AMD's 54.0% [D48].");
});

test("a cite the request does not show with a tag fails the call, and a reply naming no recorded cite is refused when it loads", async () => {
  const router = await createLlmRouterFromEnv({
    ...CHANNEL_ENV,
    LLM_REPLAY_FILE: await replayFile([{ match: "Compare", text: "54.0% {{AMD Q2 FY2026 gross margin}}" }], AMD_GROSS_MARGIN),
  });
  assert.ok(router);
  for (const dossier of ["## NVDA\n- Q2 FY2026 (ended 2025-07-27): gross margin 54.02% [D1]", "## AMD\n- Q2 FY2026 (ended 2026-06-27): gross margin 54.02%"]) {
    await assert.rejects(
      router.complete({ messages: [{ role: "system", content: dossier }, { role: "user", content: "Compare" }] }),
      failedWith(/cite "AMD Q2 FY2026 gross margin"/),
      dossier,
    );
  }

  await assert.rejects(
    createLlmRouterFromEnv({ ...CHANNEL_ENV, LLM_REPLAY_FILE: await replayFile([{ match: "Compare", text: "54.0% {{AMD gross margin}}" }], AMD_GROSS_MARGIN) }),
    /reply 0 names no recorded cite "AMD gross margin"/,
  );
});
