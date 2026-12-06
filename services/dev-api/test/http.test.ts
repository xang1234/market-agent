import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test, { type TestContext } from "node:test";
import {
  createDevApiServer,
  createFixtureDevApiAdapters,
} from "../src/http.ts";
import { EvidenceInspectionError } from "../../evidence/src/inspector.ts";
import { signTrustedUserId } from "../../shared/src/request-auth.ts";

async function startServer(
  t: TestContext,
  env: Record<string, string | undefined> = {},
  options: Parameters<typeof createDevApiServer>[1] = { adapters: createFixtureDevApiAdapters() },
): Promise<string> {
  const server = createDevApiServer(env, options);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

test("health endpoint reports ok plus parsed flags", async (t) => {
  const base = await startServer(t, { MA_FLAG_SHOW_DEV_BANNER: "true" });

  const response = await fetch(`${base}/healthz`);
  const body = await response.json() as Record<string, unknown>;

  assert.equal(response.status, 200);
  assert.equal(body.status, "ok");
  assert.deepEqual(body.flags, {
    llmSettingsEnabled: false,
    placeholderApiEnabled: true,
    showDevBanner: true,
  });
});

test("placeholder route returns 503 when placeholder API is disabled", async (t) => {
  const base = await startServer(t, { MA_FLAG_PLACEHOLDER_API: "false" });

  const response = await fetch(`${base}/v1/dev/placeholders`);
  const body = await response.json() as Record<string, unknown>;

  assert.equal(response.status, 503);
  assert.equal(body.error, "placeholder api disabled");
});

test("POST /v1/evidence/inspect requires x-user-id", async (t) => {
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async () => {
          throw new Error("should not inspect without auth");
        },
      },
    } as never,
  });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      snapshot_id: "11111111-1111-4111-8111-111111111111",
      ref: { kind: "source", id: "22222222-2222-4222-8222-222222222222" },
    }),
  });

  assert.equal(response.status, 401);
});

test("POST /v1/evidence/inspect returns adapter inspection", async (t) => {
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async ({ snapshotId, ref }) => ({
          snapshot_id: snapshotId,
          ref,
          kind: ref.kind,
          title: "sec filing",
          subtitle: "https://www.sec.gov/Archives/example",
          badges: ["primary"],
          rows: [{ label: "Provider", value: "sec" }],
          links: [{ label: "Open source", href: "https://www.sec.gov/Archives/example" }],
          related_refs: [],
        }),
      },
    },
  });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-user-id": "00000000-0000-4000-8000-000000000001",
    },
    body: JSON.stringify({
      snapshot_id: "11111111-1111-4111-8111-111111111111",
      ref: { kind: "source", id: "22222222-2222-4222-8222-222222222222" },
    }),
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json() as { title?: string; rows?: Array<{ label: string; value: string }> };
  assert.equal(body.title, "sec filing");
  assert.equal(body.rows?.[0]?.value, "sec");
});

test("POST /v1/evidence/inspect passes every inspectable kind to the adapter, a series included (#317)", async (t) => {
  const seen: string[] = [];
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async ({ snapshotId, ref }) => {
          seen.push(ref.kind);
          return { snapshot_id: snapshotId, ref, kind: ref.kind, title: "t", subtitle: null, badges: [], rows: [], links: [], related_refs: [] };
        },
      },
    },
  });
  const inspect = (kind: string) => fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-id": "00000000-0000-4000-8000-000000000001" },
    body: JSON.stringify({ snapshot_id: "11111111-1111-4111-8111-111111111111", ref: { kind, id: "22222222-2222-4222-8222-222222222222" } }),
  });
  for (const kind of ["source", "document", "claim", "event", "fact", "series"]) {
    assert.equal((await inspect(kind)).status, 200, kind);
  }
  assert.deepEqual(seen, ["source", "document", "claim", "event", "fact", "series"]);
  assert.equal((await inspect("chart")).status, 400);
});

test("POST /v1/evidence/inspect hides missing and authorization reason", async (t) => {
  const base = await startServer(t, {}, {
    adapters: {
      ...createFixtureDevApiAdapters(),
      evidence: {
        inspect: async () => {
          throw new EvidenceInspectionError(404, "source not found");
        },
      },
    } as never,
  });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-user-id": "00000000-0000-4000-8000-000000000001",
    },
    body: JSON.stringify({
      snapshot_id: "11111111-1111-4111-8111-111111111111",
      ref: { kind: "source", id: "22222222-2222-4222-8222-222222222222" },
    }),
  });

  assert.equal(response.status, 404);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json() as { error?: string };
  assert.equal(body.error, "evidence is not available for this artifact");
  assert.equal(JSON.stringify(body).includes("source not found"), false);
});


test("POST /v1/evidence/inspect rejects an x-user-id that is not a UUID", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-id": "not-a-uuid" },
    body: "{}",
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "'x-user-id' header is required" });
});

test("trusted_proxy mode rejects an unsigned user id", async (t) => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const base = await startServer(t, { MA_AUTH_MODE: "trusted_proxy", MA_AUTH_PROXY_SECRET: "proxy-secret" });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-id": userId, "x-authenticated-user-id": userId },
    body: "{}",
  });
  assert.equal(response.status, 401);
  assert.deepEqual(
    await response.json(),
    { error: "'x-authenticated-user-id and x-authenticated-user-signature' headers are required" },
  );
});

test("an unrecognized MA_AUTH_MODE fails when the server is built", () => {
  assert.throws(() => createDevApiServer({ MA_AUTH_MODE: "prod" }), /unrecognized MA_AUTH_MODE 'prod'/);
});

test("trusted_proxy mode accepts a signed user id", async (t) => {
  const userId = "00000000-0000-4000-8000-000000000001";
  const base = await startServer(t, { MA_AUTH_MODE: "trusted_proxy", MA_AUTH_PROXY_SECRET: "proxy-secret" });

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-authenticated-user-id": userId,
      "x-authenticated-user-signature": signTrustedUserId(userId, "proxy-secret"),
    },
    body: JSON.stringify({ snapshot_id: "11111111-1111-4111-8111-111111111111", ref: { kind: "source", id: "22222222-2222-4222-8222-222222222222" } }),
  });

  assert.equal(response.status, 200);
});

test("POST /v1/evidence/inspect returns 400 for malformed JSON", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/evidence/inspect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-user-id": "00000000-0000-4000-8000-000000000001",
    },
    body: "{not json",
  });
  const body = await response.json() as Record<string, unknown>;

  assert.equal(response.status, 400);
  assert.equal(body.error, "request body must be valid JSON");
});

test("GET /v1/dev/services documents local BFF routing and intentional exclusions", async (t) => {
  const base = await startServer(t);

  const response = await fetch(`${base}/v1/dev/services`);
  const body = await response.json() as { services?: Array<{ name: string; status: string }> };

  assert.equal(response.status, 200);
  assert.ok(body.services?.some((service) => service.name === "chat" && service.status === "vite_proxy"));
  assert.deepEqual(
    body.services?.filter((service) => ["agents", "home", "portfolio", "screener"].includes(service.name)),
    [],
  );
});
