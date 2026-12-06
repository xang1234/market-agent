import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isUuid } from "../../shared/src/subject-ref.ts";
import { readDevFlags } from "../../shared/src/devFlags.ts";
import {
  authenticatedUserRequiredMessage,
  readAuthenticatedUserId,
  resolveAuthMode,
  type RequestAuthConfig,
} from "../../shared/src/request-auth.ts";
import {
  EVIDENCE_INSPECTION_REF_KINDS,
  EvidenceInspectionError,
  type EvidenceInspection,
  type EvidenceInspectionRef,
  type EvidenceInspectionRefKind,
} from "../../evidence/src/inspector.ts";
import {
  handleLlmSettingsRequest,
  isLlmSettingsPath,
  type DevApiLlmSettingsOptions,
} from "./llm-settings-http.ts";
import { isRecord, respondJson } from "../../shared/src/http.ts";

class DevApiHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "DevApiHttpError";
    this.status = status;
  }
}

export type DevApiEvidenceAdapter = {
  inspect(input: {
    userId: string;
    snapshotId: string;
    ref: EvidenceInspectionRef;
  }): Promise<EvidenceInspection>;
};

export type DevApiAdapters = {
  evidence: DevApiEvidenceAdapter;
};

export type DevApiServerOptions = {
  adapters?: DevApiAdapters;
  llm?: DevApiLlmSettingsOptions;
};

export function createDevApiServer(
  env: Record<string, string | undefined> = process.env,
  options: DevApiServerOptions = {},
): Server {
  const flags = readDevFlags(env);
  const adapters = options.adapters;
  const llmOptions = options.llm ?? {};
  const auth: RequestAuthConfig = { env, mode: resolveAuthMode({ env }) };

  return createServer(async (req, res) => {
    try {
    if (req.method === "GET" && req.url === "/healthz") {
      respondJson(res, 200, { status: "ok", service: "dev-api", flags });
      return;
    }

    if (req.method === "GET" && req.url === "/v1/dev/placeholders") {
      if (!flags.placeholderApiEnabled) {
        respondJson(res, 503, { error: "placeholder api disabled" });
        return;
      }

      respondJson(res, 200, {
        placeholders: ["home-feed", "agents-feed"],
      });
      return;
    }

    const url = new URL(req.url ?? "/", "http://localhost");

    if (req.method === "GET" && url.pathname === "/v1/dev/services") {
      respondJson(res, 200, {
        services: serviceCatalog(env),
      });
      return;
    }

    if (isLlmSettingsPath(url.pathname)) {
      await handleLlmSettingsRequest({ req, res, url, env, flags, options: llmOptions });
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/evidence/inspect") {
      res.setHeader("cache-control", "no-store");
      const userId = requireUserId(req, res, auth);
      if (userId === null) return;
      if (!adapters) {
        respondJson(res, 503, { error: "durable evidence adapter is not configured" });
        return;
      }
      const body = await readJson(req).catch(() => BAD_JSON);
      if (body === BAD_JSON) {
        respondJson(res, 400, { error: "request body must be valid JSON" });
        return;
      }
      const { snapshotId, ref } = readEvidenceInspectionBody(body);
      try {
        respondJson(res, 200, await adapters.evidence.inspect({ userId, snapshotId, ref }));
      } catch (error) {
        if (error instanceof EvidenceInspectionError && error.status === 404) {
          respondJson(res, 404, { error: EVIDENCE_INSPECTION_UNAVAILABLE_ERROR });
          return;
        }
        if (error instanceof EvidenceInspectionError) {
          throw new DevApiHttpError(error.status, error.message);
        }
        throw error;
      }
      return;
    }

    respondJson(res, 404, { error: "not found" });
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (error instanceof DevApiHttpError) {
        respondJson(res, error.status, { error: error.message });
        return;
      }
      respondJson(res, 500, { error: error instanceof Error ? error.message : "internal server error" });
    }
  });
}

export function createFixtureDevApiAdapters(): DevApiAdapters {
  return {
    evidence: {
      async inspect({ snapshotId, ref }) {
        return {
          snapshot_id: snapshotId,
          ref,
          kind: ref.kind,
          title: `${ref.kind} ${ref.id}`,
          subtitle: null,
          badges: [],
          rows: [{ label: "Reference id", value: ref.id }],
          links: [],
          related_refs: [],
        };
      },
    },
  };
}

export type DevApiServiceAdapterDeps = {
  inspectEvidence?(input: {
    userId: string;
    snapshotId: string;
    ref: EvidenceInspectionRef;
  }): Promise<EvidenceInspection>;
};

export function createServiceDevApiAdapters(deps: DevApiServiceAdapterDeps): DevApiAdapters {
  return {
    evidence: {
      async inspect(input) {
        if (!deps.inspectEvidence) {
          throw new DevApiHttpError(503, "durable evidence inspector is not configured");
        }
        return deps.inspectEvidence(input);
      },
    },
  };
}

const EVIDENCE_INSPECTION_UNAVAILABLE_ERROR = "evidence is not available for this artifact";

function readEvidenceInspectionBody(value: unknown): { snapshotId: string; ref: EvidenceInspectionRef } {
  if (!isRecord(value)) {
    throw new DevApiHttpError(400, "request body must be an object");
  }
  return {
    snapshotId: readRequiredUuidValue(value.snapshot_id, "snapshot_id"),
    ref: readEvidenceInspectionRefValue(value.ref),
  };
}

function readEvidenceInspectionRefValue(value: unknown): EvidenceInspectionRef {
  if (!isRecord(value)) {
    throw new DevApiHttpError(400, "ref must be an object");
  }
  const kind = value.kind;
  const id = readRequiredUuidValue(value.id, "ref.id");
  if (!(EVIDENCE_INSPECTION_REF_KINDS as ReadonlyArray<unknown>).includes(kind)) {
    throw new DevApiHttpError(400, "ref.kind is invalid");
  }
  return { kind: kind as EvidenceInspectionRefKind, id };
}

function readRequiredUuidValue(value: unknown, label: string): string {
  if (typeof value !== "string" || !isUuid(value)) {
    throw new DevApiHttpError(400, `${label} must be a UUID`);
  }
  return value;
}

const BAD_JSON = Symbol("BAD_JSON");

async function readJson(req: AsyncIterable<Uint8Array | string>): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "") return null;
  return JSON.parse(text);
}

function requireUserId(req: IncomingMessage, res: ServerResponse, auth: RequestAuthConfig): string | null {
  const userId = readAuthenticatedUserId(req, auth);
  if (userId === null) respondJson(res, 401, { error: authenticatedUserRequiredMessage(auth) });
  return userId;
}

function serviceCatalog(env: Record<string, string | undefined>) {
  return [
    { name: "chat", status: "vite_proxy", origin: env.CHAT_ORIGIN ?? "http://127.0.0.1:4310" },
    { name: "resolver", status: "vite_proxy", origin: env.RESOLVER_ORIGIN ?? "http://127.0.0.1:4311" },
    { name: "watchlists", status: "vite_proxy", origin: env.WATCHLISTS_ORIGIN ?? "http://127.0.0.1:4313" },
    { name: "market", status: "vite_proxy", origin: env.MARKET_ORIGIN ?? "http://127.0.0.1:4321" },
    { name: "fundamentals", status: "vite_proxy", origin: env.FUNDAMENTALS_ORIGIN ?? "http://127.0.0.1:4322" },
    { name: "evidence", status: "vite_proxy", origin: env.EVIDENCE_ORIGIN ?? "http://127.0.0.1:4335" },
    { name: "snapshot", status: "library", note: "used by chat persistence paths; no standalone dev HTTP server" },
    { name: "tools", status: "library", note: "analyst tool registry package; no standalone dev HTTP server" },
    { name: "observability", status: "library", note: "run activity primitives exposed through chat routes" },
    { name: "summary", status: "library", note: "summary package; no standalone dev HTTP server" },
  ];
}
