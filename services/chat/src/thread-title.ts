import {
  generateThreadTitle,
  type ThreadTitleModel,
} from "../../summary/src/title-generator.ts";
import { createLlmRouterFromEnv, type LlmChatClient, type LlmSettingsLoaderEnv } from "../../llm/src/index.ts";
import type { ChatThreadTitleGenerator } from "./coordinator.ts";
import type { ChatThreadsDb } from "./threads-repo.ts";
import { TITLE_DEADLINES, withDeadlines, type ModelDeadlines } from "./turn-deadline.ts";

export type CreateThreadTitleGenerationJobInput = {
  db: ChatThreadsDb;
  model: ThreadTitleModel;
};

export function createThreadTitleGenerationJob(
  input: CreateThreadTitleGenerationJobInput,
): ChatThreadTitleGenerator {
  return async (job) => {
    if (!job.userId) return;
    const existing = await input.db.query<{ title: string | null }>(
      `select title
         from chat_threads
        where user_id = $1::uuid
          and thread_id = $2::uuid`,
      [job.userId, job.threadId],
    );
    if (!existing.rows[0] || existing.rows[0].title != null) return;

    const title = await generateThreadTitle({
      userIntent: job.userIntent,
      assistantText: job.assistantText,
      model: input.model,
    });
    await input.db.query(
      `update chat_threads
          set title = $3,
              updated_at = now()
        where user_id = $1::uuid
          and thread_id = $2::uuid
          and title is null`,
      [job.userId, job.threadId, title],
    );
  };
}

export function createLlmThreadTitleModel(options: {
  env?: LlmSettingsLoaderEnv;
  createClient?: () => Promise<LlmChatClient> | LlmChatClient;
  deadlines?: ModelDeadlines;
} = {}): ThreadTitleModel {
  return async (input) => {
    const router = await createLlmRouterFromEnv(options.env ?? process.env, { createClient: options.createClient });
    if (!router) throw new Error("LLM router is not configured");
    const result = await router.complete({
      messages: [
        { role: "system", content: "Create a short, specific research chat title. Return only the title." },
        { role: "user", content: [`User intent: ${input.userIntent ?? ""}`, `Assistant answer: ${input.assistantText}`].join("\n") },
      ],
      temperature: 0.2,
      // A title is short, but reasoning models think before answering; 32 tokens
      // truncates them mid-thought and yields an empty title. Leave room to reason.
      maxTokens: 512,
      reasoning: "off",
    }, withDeadlines(options.deadlines ?? TITLE_DEADLINES));
    if (result.truncated) throw new Error("thread title was cut off at the token limit");
    return result.text;
  };
}
