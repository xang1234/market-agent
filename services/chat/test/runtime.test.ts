import assert from "node:assert/strict";
import test from "node:test";
import { loadChatServerOptionsFromEnv } from "../src/runtime.ts";

test("runtime config returns empty chat options when no database is configured", async () => {
  assert.deepEqual(await loadChatServerOptionsFromEnv({}), {});
});

for (const variable of ["CHAT_DATABASE_URL", "DATABASE_URL"]) {
  test(`with ${variable} set, the server takes each piece of the in-repo runtime, and every turn is the analyst agent's`, async () => {
    const piece = (name: string) => Object.assign(() => assert.fail(`${name} is not called while the options load`), { piece: name });
    const runtime = {
      persistAssistantMessage: piece("persistAssistantMessage"),
      saveWorkSummary: piece("saveWorkSummary"),
      preResolveSubject: piece("preResolveSubject"),
      loadPriorSubjects: piece("loadPriorSubjects"),
      generateThreadTitle: piece("generateThreadTitle"),
      analystAgent: piece("analystAgent"),
      researchScope: piece("researchScope"),
    };
    for (const flag of [{}, { CHAT_ANALYST_AGENT: "0" }]) {
      assert.deepEqual(await loadChatServerOptionsFromEnv({ [variable]: "postgres://golden.invalid/market_agent", ...flag } as Record<string, string>, async () => runtime as never), {
        persistAssistantMessage: runtime.persistAssistantMessage,
        saveWorkSummary: runtime.saveWorkSummary,
        preResolveSubject: runtime.preResolveSubject,
        loadPriorSubjects: runtime.loadPriorSubjects,
        generateThreadTitle: runtime.generateThreadTitle,
        analystAgent: runtime.analystAgent,
      });
    }
  });
}
