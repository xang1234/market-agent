import { AsyncLocalStorage } from "node:async_hooks";

import {
  buildLlmDeploymentOrder,
  type LlmDeployment,
  type LlmModelRef,
  type LlmPurpose,
  type LlmSettings,
} from "./channel-config.ts";
import type { JsonObject } from "../../shared/src/json.ts";

/** A tool the model may call, its arguments described by the JSON Schema in `parameters`. */
export type LlmTool = {
  name: string;
  description: string;
  parameters: JsonObject;
};

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: JsonObject;
};

export type LlmChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  toolCalls?: never;
};

export type LlmToolCallMessage = {
  role: "assistant";
  content: string;
  toolCalls: ReadonlyArray<LlmToolCall>;
  /** Who made the calls: replayed to another model after a fallback, their ids are rewritten to its format. */
  deployment: Pick<LlmDeployment, "channel" | "model">;
};

export type LlmToolResultMessage = {
  role: "toolResult";
  toolCallId: string;
  toolName: string;
  content: string;
  isError: boolean;
};

export type LlmMessage = LlmChatMessage | LlmToolCallMessage | LlmToolResultMessage;

/** How much a reasoning model should think; each model gets the nearest level it supports. */
export type LlmReasoningLevel = "off" | "minimal" | "low" | "medium" | "high";

export type LlmChatRequest = {
  messages: ReadonlyArray<LlmMessage>;
  temperature?: number;
  /** Ceiling on output tokens, reasoning included. */
  maxTokens?: number;
  /** Omitted: the provider's default (often a lot of reasoning). Ignored by non-reasoning models. */
  reasoning?: LlmReasoningLevel;
  tools?: ReadonlyArray<LlmTool>;
  /** Prompt-cache lifetime ("long" is Anthropic's 1h TTL). Omitted: pi-ai's default, "short". */
  cacheRetention?: "none" | "short" | "long";
};

export type LlmUsage = {
  /** Every prompt token, cache reads and writes included. */
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  /** The part of outputTokens spent reasoning, when the provider reports it. */
  reasoningTokens?: number;
  /** The parts of inputTokens read from and written to the prompt cache, when the provider reports them. */
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};

export type LlmChatResult = {
  text: string;
  /** Optional audit record created by the concrete provider transport. */
  tool_call_id?: string;
  /** Token counts, when the provider reports them. */
  usage?: LlmUsage;
  /** The reply stopped at maxTokens, so its text may end mid-sentence (or be empty). */
  truncated?: boolean;
  /** Present when the model asked to call tools. */
  toolCalls?: ReadonlyArray<LlmToolCall>;
};

/** One provider attempt, for cost/latency logging (analyst mode, #123). A failed
 * attempt is reported too: it may still have been billed, and it explains a fallback. */
export type LlmCompletion = {
  deployment: Pick<LlmDeployment, "channel" | "model">;
  latencyMs: number;
  outcome: "ok" | "failed";
  /** Failure code, for a failed attempt. */
  code?: LlmRouterAttempt["code"];
  usage?: LlmUsage;
};

export type LlmClientExecutionOptions = {
  signal?: AbortSignal;
  onTextDelta?: (delta: string) => void;
};

export type LlmChatClient = (
  deployment: LlmDeployment,
  request: LlmChatRequest,
  options?: LlmClientExecutionOptions,
) => Promise<LlmChatResult> | LlmChatResult;

export type LlmExecutionControls = {
  signal?: AbortSignal;
  maxAttempts?: number;
  /** Exact deployment identities and order captured by the caller's durable work item. */
  deploymentOrder?: ReadonlyArray<LlmModelRef>;
  beforeAttempt?: (attempt: { index: number; channel: string; model: string }) => Promise<void>;
  executeAttempt?: (
    attempt: { index: number; channel: string; model: string },
    dispatch: (signal?: AbortSignal) => Promise<LlmChatResult>,
  ) => Promise<LlmChatResult>;
  onTextDelta?: (delta: string) => void;
  onTextReset?: () => void;
};

export type LlmProviderErrorCode =
  | "auth_failed"
  | "model_not_found"
  | "provider_failed"
  | "rate_limited"
  | "timeout";

export type LlmRouterErrorCode =
  | LlmProviderErrorCode
  | "client_failed"
  | "no_deployments"
  | "all_deployments_failed";

export type LlmRouterAttempt = {
  deployment: Pick<LlmDeployment, "channel" | "model">;
  code: LlmProviderErrorCode | "client_failed" | "unknown";
  message: string;
};

export type LlmRouterResult = LlmChatResult & {
  deployment: Pick<LlmDeployment, "channel" | "model">;
};

export type ControlledRouter = {
  complete(request: LlmChatRequest, controls?: LlmExecutionControls): Promise<LlmRouterResult>;
};

export class LlmProviderError extends Error {
  readonly code: LlmProviderErrorCode;

  constructor(code: LlmProviderErrorCode, message: string) {
    super(message);
    this.name = "LlmProviderError";
    this.code = code;
  }
}

/** The client itself failed, not a provider: a defect every deployment would hit. */
export class LlmClientError extends Error {
  readonly code = "client_failed";

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "LlmClientError";
  }
}

export class LlmRouterError extends Error {
  readonly code: LlmRouterErrorCode;
  readonly attempts: ReadonlyArray<LlmRouterAttempt>;

  constructor(code: LlmRouterErrorCode, message: string, attempts: ReadonlyArray<LlmRouterAttempt>) {
    super(message);
    this.name = "LlmRouterError";
    this.code = code;
    this.attempts = Object.freeze([...attempts]);
  }
}

export type CreateLlmRouterInput = {
  settings: LlmSettings;
  purpose?: LlmPurpose;
  client: LlmChatClient;
  onCompletion?: (completion: LlmCompletion) => void;
};

const callerSignal = new AsyncLocalStorage<AbortSignal>();

/**
 * Runs `fn` with every routed LLM call made inside it, including async work it
 * starts, ending when `signal` aborts, as one passed in its controls would.
 */
export function withLlmAbortSignal<T>(signal: AbortSignal, fn: () => T): T {
  return callerSignal.run(signal, fn);
}

export function createLlmRouter(input: CreateLlmRouterInput): ControlledRouter {
  const deployments = buildLlmDeploymentOrder(input.settings, input.purpose);
  // Telemetry must never change routing: a throwing hook or log sink can't turn a
  // (billed) success into a failure or stop a fallback.
  const report = (completion: LlmCompletion) => {
    try {
      // An async hook may return a promise: consume its rejection without awaiting
      // telemetry on the routing path.
      const returned: unknown = input.onCompletion?.(completion);
      if (returned instanceof Promise) returned.catch(() => {});
    } catch {
      // ponytail: dropped silently; a broken sink shouldn't also flood the logs.
    }
  };
  return Object.freeze({
    async complete(request, given = {}) {
      const controls: LlmExecutionControls = { ...given, signal: combineSignals(given.signal, callerSignal.getStore()) };
      const onTextDelta = guarded(controls.onTextDelta);
      const onTextReset = guarded(controls.onTextReset);
      const selectedDeployments = selectDeployments(deployments, controls.deploymentOrder);
      if (selectedDeployments.length === 0) {
        throw new LlmRouterError("no_deployments", "no enabled LLM deployments configured", []);
      }

      const maximumAttempts = maxAttemptsFor(selectedDeployments.length, controls.maxAttempts);
      const attempts: LlmRouterAttempt[] = [];
      for (const [index, deployment] of selectedDeployments.entries()) {
        if (index >= maximumAttempts) break;
        throwIfAborted(controls.signal);
        const attempt = Object.freeze({ index, channel: deployment.channel, model: deployment.model });
        await controls.beforeAttempt?.(attempt);
        throwIfAborted(controls.signal);
        const startedAt = performance.now();
        const attemptDeployment = Object.freeze({
          channel: deployment.channel,
          model: deployment.model,
        });
        let streamed = false;
        let open = true;
        const attemptText = onTextDelta && ((delta: string) => {
          if (!open || delta === "") return;
          streamed = true;
          onTextDelta(delta);
        });
        try {
          const dispatch = async (attemptSignal?: AbortSignal): Promise<LlmChatResult> => {
            const signal = combineSignals(controls.signal, attemptSignal);
            throwIfAborted(signal);
            try {
              // Ends at the signal even when the client ignores it: a provider that
              // accepts the request and never answers must not hold the turn (#184).
              const result = await untilAborted(Promise.resolve(input.client(deployment, request, { signal, ...(attemptText ? { onTextDelta: attemptText } : {}) })), signal);
              if (controls.signal?.aborted) throw abortReason(controls.signal);
              if (signal?.aborted) throw new LlmProviderError("timeout", "LLM provider attempt timed out");
              return result;
            } catch (error) {
              if (controls.signal?.aborted) throw abortReason(controls.signal);
              if (error instanceof ProviderDispatchError) throw error;
              // The attempt's own deadline: a timeout, so the router tries the next deployment.
              if (signal?.aborted) throw new ProviderDispatchError(new LlmProviderError("timeout", "LLM provider attempt timed out"));
              throw new ProviderDispatchError(error);
            }
          };
          const result = controls.executeAttempt === undefined
            ? await dispatch()
            : await controls.executeAttempt(attempt, dispatch);
          open = false;
          report({
            deployment: attemptDeployment,
            latencyMs: Math.round(performance.now() - startedAt),
            outcome: "ok",
            ...(result.usage === undefined ? {} : { usage: result.usage }),
          });
          return Object.freeze({
            ...result,
            deployment: attemptDeployment,
          });
        } catch (error) {
          open = false;
          if (streamed) onTextReset?.();
          if (!(error instanceof ProviderDispatchError)) throw error;
          const providerAttempt = attemptFromError(deployment, error.cause);
          report({
            deployment: attemptDeployment,
            latencyMs: Math.round(performance.now() - startedAt),
            outcome: "failed",
            code: providerAttempt.code,
          });
          attempts.push(providerAttempt);
          if (isTerminalProviderCode(providerAttempt.code)) {
            throw new LlmRouterError(providerAttempt.code, providerAttempt.message, attempts);
          }
        }
      }

      throw new LlmRouterError("all_deployments_failed", "all LLM deployments failed", attempts);
    },
  });
}

function guarded<A extends unknown[]>(hook: ((...args: A) => void) | undefined): ((...args: A) => void) | undefined {
  if (hook === undefined) return undefined;
  let failed = false;
  return (...args) => {
    if (failed) return;
    try {
      hook(...args);
    } catch (error) {
      failed = true;
      console.warn("[llm] a streaming hook failed, so it is not called again for this request", error);
    }
  };
}

function selectDeployments(deployments: readonly LlmDeployment[], requested: ReadonlyArray<LlmModelRef> | undefined): readonly LlmDeployment[] {
  if (requested === undefined) return deployments;
  const byIdentity = new Map(deployments.map((deployment) => [`${deployment.channel}\u0000${deployment.model}`, deployment]));
  return requested.flatMap((entry) => {
    const deployment = byIdentity.get(`${entry.channel}\u0000${entry.model}`);
    return deployment === undefined ? [] : [deployment];
  });
}

class ProviderDispatchError extends Error {
  readonly cause: unknown;

  constructor(cause: unknown) {
    super("LLM provider dispatch failed");
    this.name = "ProviderDispatchError";
    this.cause = cause;
  }
}

function maxAttemptsFor(deploymentCount: number, requested: number | undefined): number {
  if (requested === undefined) return deploymentCount;
  if (!Number.isInteger(requested) || requested < 1) {
    throw new RangeError("maxAttempts must be a positive integer");
  }
  return Math.min(deploymentCount, requested);
}

function untilAborted<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) return work;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortReason(signal));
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

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortReason(signal);
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException("LLM request aborted", "AbortError");
}

function combineSignals(primary: AbortSignal | undefined, secondary: AbortSignal | undefined): AbortSignal | undefined {
  if (primary === undefined) return secondary;
  if (secondary === undefined || secondary === primary) return primary;
  return AbortSignal.any([primary, secondary]);
}

function attemptFromError(deployment: LlmDeployment, error: unknown): LlmRouterAttempt {
  const providerError = error instanceof LlmProviderError ? error : null;
  return Object.freeze({
    deployment: Object.freeze({
      channel: deployment.channel,
      model: deployment.model,
    }),
    code: providerError?.code ?? (error instanceof LlmClientError ? error.code : "unknown"),
    message: error instanceof Error ? error.message : "unknown LLM provider failure",
  });
}

function isTerminalProviderCode(code: LlmRouterAttempt["code"]): code is "auth_failed" | "model_not_found" | "client_failed" {
  return code === "auth_failed" || code === "model_not_found" || code === "client_failed";
}
