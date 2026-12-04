import type { ChatVerificationMode } from "./coordinator.ts";
import type { ChatServerOptions } from "./http.ts";

export type ChatRuntimeEnv = {
  CHAT_DATABASE_URL?: string;
  DATABASE_URL?: string;
  CHAT_VERIFICATION_MODE?: string;
  // "1" answers chat with the analyst agent (analyst-agent.ts) in the financial lane's seat.
  CHAT_ANALYST_AGENT?: string;
  // The agent writes its answer as checked prose (checked-prose.ts) unless this is "0". "1"
  // without CHAT_ANALYST_AGENT=1 refuses to start, since the lane writes from the agent's packet.
  CHAT_CHECKED_PROSE?: string;
  NODE_ENV?: string;
};

export async function loadChatServerOptionsFromEnv(
  env: ChatRuntimeEnv = process.env,
  // The in-repo runtime; a test gives its own to check the wiring without a database.
  loadRuntime: () => Promise<typeof import("./local-runtime.ts")> = () => import("./local-runtime.ts"),
): Promise<ChatServerOptions> {
  // Validated even when unset; only a non-default mode is passed on (the coordinator defaults to strict).
  const verificationMode = readChatVerificationMode(env);
  if (env.CHAT_CHECKED_PROSE?.trim() === "1" && env.CHAT_ANALYST_AGENT?.trim() !== "1") {
    throw new Error("CHAT_CHECKED_PROSE=1 needs CHAT_ANALYST_AGENT=1: checked prose is written from the analyst agent's evidence");
  }
  const options: ChatServerOptions = verificationMode === "strict" ? {} : { verificationMode };
  if (!(env.CHAT_DATABASE_URL ?? env.DATABASE_URL)) {
    return options;
  }

  const runtime = await loadRuntime();
  await runtime.financialRuntime.assertReady();
  return {
    ...options,
    persistAssistantMessage: runtime.persistAssistantMessage,
    saveWorkSummary: runtime.saveWorkSummary,
    preResolveSubject: runtime.preResolveSubject,
    loadPriorSubjects: runtime.loadPriorSubjects,
    readQuestion: runtime.readQuestion,
    generateThreadTitle: runtime.generateThreadTitle,
    analystToolRuntime: runtime.analystToolRuntime,
    financialRuntime: runtime.financialRuntime,
    ...(env.CHAT_ANALYST_AGENT?.trim() === "1" ? { analystAgent: runtime.analystAgent } : {}),
  };
}

// display_unverified shows answers that failed verification (labelled, never
// saved) so they can be debugged in development. It must never reach users.
export function readChatVerificationMode(env: ChatRuntimeEnv): ChatVerificationMode {
  const mode = env.CHAT_VERIFICATION_MODE?.trim() || "strict";
  if (mode !== "strict" && mode !== "display_unverified") {
    throw new Error(`CHAT_VERIFICATION_MODE must be 'strict' or 'display_unverified' (got '${mode}')`);
  }
  if (mode === "display_unverified" && env.NODE_ENV === "production") {
    throw new Error("CHAT_VERIFICATION_MODE=display_unverified is not allowed in production");
  }
  return mode;
}
