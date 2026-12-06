// A provider can accept a request and never answer (one held a turn 516 s, #184), so each attempt gets a deadline.

import { createLlmRouterFromEnv, withLlmAbortSignal, type LlmChatClient, type LlmExecutionControls, type LlmSettingsLoaderEnv } from "../../llm/src/index.ts";
import type { ControlledRouter } from "../../llm/src/router.ts";
import { turnStopSignal } from "./turn-stop.ts";

export type ModelDeadlines = { attemptMs: number; totalMs: number };
export const ANSWER_DEADLINES: ModelDeadlines = { attemptMs: 80_000, totalMs: 180_000 };
export const TITLE_DEADLINES: ModelDeadlines = { attemptMs: 20_000, totalMs: 45_000 };

export function withDeadlines(deadlines: ModelDeadlines): LlmExecutionControls {
  const { attemptMs, totalMs } = deadlines;
  if (!Number.isInteger(attemptMs) || !Number.isInteger(totalMs) || attemptMs <= 0 || attemptMs >= totalMs) {
    throw new RangeError(`model deadlines need 0 < attemptMs < totalMs (integers); got ${attemptMs} and ${totalMs}`);
  }
  const endsAt = performance.now() + totalMs;
  return {
    maxAttempts: Math.ceil(totalMs / attemptMs) - 1,
    executeAttempt: (_attempt, dispatch) =>
      dispatch(AbortSignal.timeout(Math.max(1, Math.min(attemptMs, Math.floor(endsAt - performance.now()))))),
  };
}

export class TurnDeadline extends Error {
  constructor() {
    super("the turn ran out of time");
    this.name = "TurnDeadline";
  }
}

export async function analystAgentRouter(
  env: LlmSettingsLoaderEnv,
  options: { createClient?: () => Promise<LlmChatClient> | LlmChatClient } = {},
): Promise<ControlledRouter | null> {
  const router = await createLlmRouterFromEnv(env, { purpose: "agent", ...options });
  return router && { complete: (request, controls) => router.complete(request, { ...controls, ...withDeadlines(ANSWER_DEADLINES) }) };
}

export async function withTurnDeadline<T>(turnMs: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(new TurnDeadline()), turnMs);
  const stop = turnStopSignal();
  const signal = stop ? AbortSignal.any([stop, deadline.signal]) : deadline.signal;
  try {
    return await withLlmAbortSignal(signal, () => run(signal));
  } finally {
    clearTimeout(timer);
  }
}
