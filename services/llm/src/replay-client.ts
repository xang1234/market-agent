import { readFile } from "node:fs/promises";

import type { LlmChatClient } from "./router.ts";

// Recorded model replies for offline tests and no-keys development. Opt-in only,
// via LLM_REPLAY_FILE: a JSON file `{ "cites": { ... }, "replies": [{ "match": "...", "text": "..." }] }`.
// The first reply whose `match` appears in the request's messages answers it;
// a list of substrings matches only a request holding every one. A match with
// no substring, or an empty one, would answer every request, so the file is
// refused when it loads.
// A reply cites a tag the request shows as `{{name}}`, as a model reads it off
// its prompt: `cites[name]` lists substrings found in order, each after the one
// before, and the last is followed by ` [TAG]`, which replaces the `{{name}}`.
// So a recorded reply keeps citing its entry when entries added before it renumber the tags.
// ponytail: substring matching, no request hashing; add exact keys if replies collide.
export type LlmReplayFixture = {
  cites?: Readonly<Record<string, ReadonlyArray<string>>>;
  replies: ReadonlyArray<{ match: string | ReadonlyArray<string>; text: string }>;
};

const CITE = /\{\{([^{}]+)\}\}/gu;

export async function createReplayLlmChatClient(path: string): Promise<LlmChatClient> {
  const fixture = JSON.parse(await readFile(path, "utf8")) as Partial<LlmReplayFixture>;
  if (!Array.isArray(fixture.replies)) {
    throw new Error(`LLM_REPLAY_FILE ${path} must contain a "replies" array`);
  }
  const replies = fixture.replies;
  const cites = fixture.cites ?? {};
  replies.forEach(({ match, text }, index) => {
    const parts: unknown[] = [match].flat();
    if (parts.length === 0 || !parts.every((part) => typeof part === "string" && part !== "")) {
      throw new Error(`LLM_REPLAY_FILE ${path}: reply ${index}'s match must be a non-empty string or a non-empty list of them`);
    }
    for (const [, name] of text.matchAll(CITE)) {
      const walk: unknown = cites[name!];
      if (!Array.isArray(walk) || walk.length === 0 || !walk.every((step) => typeof step === "string" && step !== "")) {
        throw new Error(`LLM_REPLAY_FILE ${path}: reply ${index} names no recorded cite "${name}" (a non-empty list of non-empty strings)`);
      }
    }
  });
  return (_deployment, request) => {
    const transcript = request.messages.map((message) => message.content).join("\n");
    const reply = replies.find(({ match }) => [match].flat().every((part) => transcript.includes(part)));
    if (!reply) {
      throw new Error(`LLM replay: no recorded reply matches this request (${path})`);
    }
    return { text: reply.text.replace(CITE, (_cite: string, name: string) => `[${tagAfter(transcript, name, cites[name]!)}]`) };
  };
}

function tagAfter(transcript: string, name: string, walk: ReadonlyArray<string>): string {
  let at = 0;
  for (const step of walk) {
    const found = transcript.indexOf(step, at);
    if (found < 0) throw new Error(`LLM replay: cite "${name}" finds no ${JSON.stringify(step)} in the request`);
    at = found + step.length;
  }
  const tag = /^ \[([^\]\s]+)\]/u.exec(transcript.slice(at));
  if (!tag) throw new Error(`LLM replay: cite "${name}" ends where the request shows no tag`);
  return tag[1]!;
}
