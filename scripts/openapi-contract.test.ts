import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test from "node:test";
import { load } from "../web/node_modules/js-yaml/dist/js-yaml.mjs";
import Ajv2020 from "../web/node_modules/ajv/dist/2020.js";
import { deriveBlockProof, UNPROVEN } from "../services/snapshot/src/block-proof.ts";
import { guidanceRecord } from "../services/evidence/src/guidance-record.ts";

const REPO_ROOT = dirname(dirname(new URL(import.meta.url).pathname));
const OPENAPI_PATH = join(REPO_ROOT, "spec", "finance_research_openapi.yaml");

const FRONTEND_V1_ROUTES = [
  "/v1/agents",
  "/v1/agents/{agentId}",
  "/v1/agents/{agentId}/runs",
  "/v1/chat/threads",
  "/v1/chat/threads/{threadId}/messages",
  "/v1/chat/threads/{threadId}/stream",
  "/v1/chat/threads/{threadId}/runs/{runId}/stop",
  "/v1/evidence/fact-review-queue",
  "/v1/evidence/fact-review-queue/{reviewId}/approve",
  "/v1/evidence/fact-review-queue/{reviewId}/candidate",
  "/v1/evidence/fact-review-queue/{reviewId}/reject",
  "/v1/evidence/guidance-record",
  "/v1/fundamentals/consensus",
  "/v1/fundamentals/earnings",
  "/v1/fundamentals/holders",
  "/v1/fundamentals/profile",
  "/v1/fundamentals/segments",
  "/v1/fundamentals/statements",
  "/v1/fundamentals/stats",
  "/v1/home/summary",
  "/v1/market/quote",
  "/v1/market/series",
  "/v1/portfolios",
  "/v1/portfolios/{portfolioId}",
  "/v1/portfolios/{portfolioId}/holdings",
  "/v1/portfolios/{portfolioId}/holdings/{holdingId}",
  "/v1/portfolios/overlays",
  "/v1/run-activities/stream",
  "/v1/screener/screens",
  "/v1/screener/screens/{screenId}",
  "/v1/screener/search",
  "/v1/subjects/resolve",
  "/v1/watchlists",
  "/v1/watchlists/{watchlist_id}",
  "/v1/watchlists/default/members",
  "/v1/watchlists/default/members/{subject_kind}/{subject_id}",
] as const;

const IMPLEMENTED_SERVICE_V1_ROUTES = [
  ...FRONTEND_V1_ROUTES,
  "/v1/dev/placeholders",
  "/v1/dev/services",
  "/v1/evidence/healthz",
  "/v1/financial/results/{resultId}",
  "/v1/financial/runs/{runId}",
  "/v1/financial/runs/{runId}/replays",
  "/v1/home/healthz",
  "/v1/market/cache-audit",
] as const;

const FRONTEND_V1_OPERATIONS = [
  ["get", "/v1/agents"],
  ["post", "/v1/agents"],
  ["patch", "/v1/agents/{agentId}"],
  ["delete", "/v1/agents/{agentId}"],
  ["post", "/v1/agents/{agentId}/runs"],
  ["get", "/v1/chat/threads/{threadId}/messages"],
  ["post", "/v1/chat/threads/{threadId}/messages"],
  ["post", "/v1/chat/threads/{threadId}/runs/{runId}/stop"],
] as const;

test("OpenAPI includes every frontend /v1 route", async () => {
  const routes = await openApiRoutes();

  assert.deepEqual(
    FRONTEND_V1_ROUTES.filter((route) => !routes.has(route)),
    [],
  );
});

test("OpenAPI route inventory documents implemented service /v1 routes", async () => {
  const spec = await readFile(OPENAPI_PATH, "utf8");

  for (const route of IMPLEMENTED_SERVICE_V1_ROUTES) {
    assert.match(spec, new RegExp(escapeRegExp(route)));
  }
});

test("OpenAPI includes frontend-used HTTP methods for mutable agent routes", async () => {
  const spec = await readFile(OPENAPI_PATH, "utf8");

  assert.deepEqual(
    FRONTEND_V1_OPERATIONS.filter(([method, route]) => !openApiRouteMethods(spec, route).has(method)),
    [],
  );
});

test("OpenAPI documents the per-block proofs a chat message read returns (#193)", async () => {
  const text = await readFile(OPENAPI_PATH, "utf8");
  const spec = load(text) as {
    paths: Record<string, Record<string, { responses: Record<string, { content: Record<string, { schema: Record<string, unknown> }> }> }>>;
    components: { schemas: Record<string, Record<string, unknown>> };
  };
  const messages = spec.paths["/v1/chat/threads/{threadId}/messages"];
  const listed = messages.get.responses["200"].content["application/json"].schema as {
    properties: { messages: { items: { $ref: string } } };
  };
  assert.equal(listed.properties.messages.items.$ref, "#/components/schemas/ChatReadMessage", "reads return proofs");
  const persisted = messages.post.responses["201"].content["application/json"].schema as {
    properties: { message: { $ref: string } };
  };
  assert.equal(persisted.properties.message.$ref, "#/components/schemas/ChatMessage", "the persist response is unchanged");
  // Every proof the server derives fits the schema, and nothing else does.
  const validate = new Ajv2020({ strict: false }).compile(spec.components.schemas.BlockProof);
  const snapshot = { fact_refs: [], claim_refs: [], event_refs: [], document_refs: [], source_ids: [], series_refs: [], certificates: [{ run_id: "r", unit_id: "u", presentation_hash: "h" }] };
  for (const proof of [UNPROVEN, deriveBlockProof({ kind: "financial_answer", presentation_hash: "h", financial: { run_id: "r", unit_id: "u" } }, snapshot)]) {
    assert.ok(validate(proof), JSON.stringify(validate.errors));
  }
  assert.equal(validate({ ...UNPROVEN, trust_score: 1 }), false);
});

test("OpenAPI documents the runs a chat messages read reports (#332)", async () => {
  const spec = load(await readFile(OPENAPI_PATH, "utf8")) as {
    paths: Record<string, Record<string, { responses: Record<string, { content: Record<string, { schema: { required: string[]; properties: Record<string, object> } }> }> }>>;
  };
  const schema = spec.paths["/v1/chat/threads/{threadId}/messages"].get.responses["200"].content["application/json"].schema;
  assert.deepEqual(schema.required, ["messages", "active_run", "runs"]);
  const validate = new Ajv2020({ strict: false }).compile(schema.properties.runs);
  assert.ok(validate([
    { run_id: "r0", turn_id: "u0", status: "completed", message_id: "a0" },
    { run_id: "r1", turn_id: "u1", status: "completed" },
    { run_id: "r2", turn_id: "u2", status: "failed" },
    { run_id: "r3", turn_id: "u3", status: "in_flight" },
    { run_id: "r4", turn_id: "u4", status: "stopped" },
  ]), JSON.stringify(validate.errors));
  assert.equal(validate([{ run_id: "r1", turn_id: "u1", status: "queued" }]), false, "status is one of four");
  assert.equal(validate([{ run_id: "r1", turn_id: "u1", status: "stopped", message_id: "a1" }]), false, "a stopped run names no message");
  assert.equal(validate([{ run_id: "r1", turn_id: "u1", status: "in_flight", message_id: "a1" }]), false, "only a completed run names a message");
});

test("OpenAPI documents the guidance record and the review of a release figure (#733)", async () => {
  type Schema = Record<string, unknown>;
  const spec = load(await readFile(OPENAPI_PATH, "utf8")) as {
    paths: Record<string, Record<string, { security?: unknown[]; parameters?: Array<{ name: string; required: boolean }>; requestBody?: { content: Record<string, { schema: Schema }> }; responses: Record<string, { content?: Record<string, { schema: Schema }> }> }>>;
    components: Schema;
  };
  // A schema with the document's components beside it, where its references point.
  const compile = (schema: Schema) => new Ajv2020({ strict: false }).compile({ ...schema, components: spec.components });
  const read = spec.paths["/v1/evidence/guidance-record"].get;
  assert.deepEqual(read.security, [], "a public read, as the symbol page is");
  assert.deepEqual(read.parameters?.map(({ name, required }) => [name, required]), [["issuer_id", true]]);
  const validate = compile(read.responses["200"].content!["application/json"].schema);
  const release = (document_id: string, quarter_end: string, filed_on: string) => ({ document_id, quarter_end, filed_on, url: null });
  const [q1, q2] = [release("q1", "2025-04-27", "2025-05-28"), release("q2", "2025-07-27", "2025-08-27")];
  const figure = (of: typeof q1, kind: "guidance" | "result", metric: "revenue" | "eps", low: number, high: number) =>
    ({ document_id: of.document_id, claim_id: kind === "guidance" ? "c" : null, kind, metric, basis: "gaap" as const, low, high, quote: "q" });
  const record = guidanceRecord([q1, q2], [
    figure(q1, "guidance", "revenue", 44e9, 46e9), figure(q2, "result", "revenue", 47e9, 47e9),
    figure(q1, "guidance", "eps", 1, 1.1), figure(q2, "result", "eps", 1.2, 1.2), figure(q2, "guidance", "revenue", 50e9, 52e9),
  ], { checked_through: null, splits: [] });
  assert.deepEqual(record.rows.map((row) => row.outcome), ["not_yet_reported", "beat", "not_comparable"]);
  const envelope = { issuer_id: "00000000-0000-4000-8000-000000000001", quarters: 8, record };
  assert.ok(validate(envelope), JSON.stringify(validate.errors));
  assert.equal(validate({ ...envelope, record: { ...record, rows: [{ ...record.rows[1], outcome: "better" }] } }), false, "an outcome is one of five");

  for (const action of ["approve", "candidate"] as const) {
    const operation = spec.paths[`/v1/evidence/fact-review-queue/{reviewId}/${action}`][action === "approve" ? "post" : "patch"];
    const body = compile(operation.requestBody!.content["application/json"].schema);
    const candidate = { key: "k", document_id: "d", claim_id: "c", kind: "guidance", metric: "gross_margin", quote: "Non-GAAP gross margin is expected to be approximately 54%.", figure: { basis: "gaap", value: "54%" }, basis: "non_gaap", low: 54, high: 54 };
    assert.ok(body({ candidate, notes: "the sentence says non-GAAP" }), JSON.stringify(body.errors));
    assert.equal(body({ candidate: { ...candidate, basis: "adjusted" } }), false, "a figure's basis is gaap or non_gaap");
  }
});

test("OpenAPI no longer exposes the retired home feed route", async () => {
  const routes = await openApiRoutes();

  assert.equal(routes.has("/v1/home/feed"), false);
});

test("OpenAPI financial operations reference the one shared financial HTTP payload schema", async () => {
  const document = await openApiDocument();
  const httpSchemaText = await readFile(join(REPO_ROOT, "spec", "financial_answer_http_schema.json"), "utf8");
  const httpSchema = JSON.parse(httpSchemaText) as { $defs: Record<string, unknown> };
  const shared = (name: string) => `./financial_answer_http_schema.json#/$defs/${name}`;
  const operations = [
    ["get", "/v1/financial/runs/{runId}", "200", "FinancialRunStatus"],
    ["get", "/v1/financial/results/{resultId}", "200", "FinancialResultInspection"],
    ["post", "/v1/financial/runs/{runId}/replays", "202", "FinancialReplayAccepted"],
    ["post", "/v1/financial/runs/{runId}/replays", "200", "FinancialReplayAccepted"],
  ] as const;
  for (const [method, path, status, name] of operations) {
    const operation = record(record(record(document.paths, "paths")[path], `paths.${path}`)[method], `${method} ${path}`);
    assert.equal(operation.security, undefined, `${method.toUpperCase()} ${path} inherits bearer authentication`);
    const responses = record(operation.responses, `${method} ${path}.responses`);
    const content = record(record(record(responses[status], `${path} ${status}`).content, `${path} ${status}.content`)["application/json"], `${path} ${status} json`);
    assert.deepEqual(content.schema, { $ref: shared(name) }, `${method.toUpperCase()} ${path} ${status} uses the shared ${name}`);
    assert.deepEqual(responses["404"], { $ref: "#/components/responses/FinancialNotFound" }, `${method.toUpperCase()} ${path} has one indistinguishable not-found`);
    assert.ok(httpSchema.$defs[name], `${name} exists in the shared schema`);
  }
  const spec = await readFile(OPENAPI_PATH, "utf8");
  for (const [, name] of spec.matchAll(/financial_answer_http_schema\.json#\/\$defs\/([A-Za-z]+)/gu)) {
    assert.ok(httpSchema.$defs[name!], `OpenAPI reference ${name} resolves in the shared schema`);
  }

  const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
  for (const file of ["finance_research_block_schema.json", "financial_plan_schema.json", "financial_result_schema.json"]) {
    ajv.addSchema(JSON.parse(await readFile(join(REPO_ROOT, "spec", file), "utf8")));
  }
  ajv.addSchema(httpSchema);
  for (const name of Object.keys(httpSchema.$defs)) {
    assert.ok(ajv.getSchema(`https://example.com/schemas/financial_answer_http_schema.json#/$defs/${name}`), `${name} compiles with its cross-file references`);
  }
});

async function openApiRoutes(): Promise<ReadonlySet<string>> {
  const spec = await readFile(OPENAPI_PATH, "utf8");
  return new Set(
    [...spec.matchAll(/^  (\/v1\/[^:]+):$/gm)].map((match) => match[1]),
  );
}

type OpenApiDocument = Record<string, unknown>;

async function openApiDocument(): Promise<OpenApiDocument> {
  return record(load(await readFile(OPENAPI_PATH, "utf8")), "OpenAPI document");
}

function record(value: unknown, label: string): Record<string, unknown> {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value), `${label} is an object`);
  return value as Record<string, unknown>;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function openApiRouteMethods(spec: string, route: string): ReadonlySet<string> {
  return new Set(
    [...openApiRouteSection(spec, route).matchAll(/^    (get|post|patch|delete|put):$/gm)].map((match) => match[1]),
  );
}

function openApiRouteSection(spec: string, route: string): string {
  const routeHeader = `  ${route}:`;
  const start = spec.indexOf(routeHeader);
  if (start === -1) return "";

  const nextRoute = spec.slice(start + routeHeader.length).search(/\n  \/v1\//);
  return spec.slice(start, nextRoute === -1 ? spec.length : start + routeHeader.length + nextRoute);
}
