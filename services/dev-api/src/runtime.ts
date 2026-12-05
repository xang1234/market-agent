import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  createFixtureDevApiAdapters,
  createServiceDevApiAdapters,
  type DevApiAdapters,
  type DevApiAgentLoopStageFactory,
  type DevApiServiceAdapterDeps,
} from "./http.ts";
import { startFinancialWorkerFromEnv, type FinancialWorkerEnv } from "./financial-worker-bootstrap.ts";
import { activeFinancialSurfaces, loadFinancialConfig, type FinancialEnv } from "./financial-env.ts";
import type { FinancialPool } from "../../financial-engine/src/ports.ts";
import { requireFinancialReadiness } from "../../financial-engine/src/readiness.ts";
import type { ParentRecovery } from "../../financial-engine/src/recovery.ts";
import type { FinancialWorker } from "../../financial-engine/src/worker.ts";
import { screenerUniverseRecovery } from "./screener-certification.ts";
import { logPoolErrors } from "../../shared/src/pool-client.ts";
import { startAgentSchedulerFromEnv, type AgentScheduler } from "./agent-scheduler.ts";

export type DevApiRuntimeEnv = FinancialWorkerEnv & FinancialEnv & {
  MA_DEV_API_FIXTURE_ADAPTER?: string;
  DEV_API_DATABASE_URL?: string;
  DATABASE_URL?: string;
  DEV_API_RUNTIME_MODULE?: string;
  AGENT_SCHEDULER_INTERVAL_MS?: string;
};

/** The adapters to serve, and the financial worker and agent scheduler whose lifetimes the caller owns. */
export type DevApiRuntime = Readonly<{
  adapters: DevApiAdapters | undefined;
  worker: FinancialWorker | null;
  scheduler: AgentScheduler | null;
}>;

const DEFAULT_DEV_API_RUNTIME_MODULE = new URL("./local-runtime.ts", import.meta.url).href;

export async function createDevApiRuntimeFromEnv(
  env: DevApiRuntimeEnv = process.env,
  cwd = process.cwd(),
): Promise<DevApiRuntime> {
  if (env.MA_DEV_API_FIXTURE_ADAPTER === "true") {
    return { adapters: createFixtureDevApiAdapters(), worker: null, scheduler: null };
  }
  const databaseUrl = env.DEV_API_DATABASE_URL ?? env.DATABASE_URL;
  const runtimeModulePath = env.DEV_API_RUNTIME_MODULE?.trim() || DEFAULT_DEV_API_RUNTIME_MODULE;
  if (!databaseUrl) return { adapters: undefined, worker: null, scheduler: null };
  const financialConfig = loadFinancialConfig(env);

  const module = await import(moduleSpecifier(runtimeModulePath, cwd));
  if (module.createAgentLoopStages !== undefined && typeof module.createAgentLoopStages !== "function") {
    throw new Error("DEV_API_RUNTIME_MODULE createAgentLoopStages export must be a function");
  }
  if (module.inspectEvidence !== undefined && typeof module.inspectEvidence !== "function") {
    throw new Error("DEV_API_RUNTIME_MODULE inspectEvidence export must be a function");
  }

  const { Pool } = await import("pg");
  const pool = logPoolErrors(new Pool({ connectionString: databaseUrl }));
  // Nothing financial starts, the worker included, until its schema and versions are in place.
  await requireFinancialReadiness(pool, activeFinancialSurfaces(financialConfig));
  const worker = financialConfig.worker ? startFinancialWorkerFromEnv(pool, env, recoveryParents(pool)) : null;
  if (!worker) console.warn("dev-api: FINANCIAL_WORKER_ENABLED=false, so interrupted financial runs are not recovered");
  const adapters = createServiceDevApiAdapters({
    db: pool,
    createAgentLoopStages: module.createAgentLoopStages as DevApiServiceAdapterDeps["createAgentLoopStages"],
    inspectEvidence: module.inspectEvidence as DevApiServiceAdapterDeps["inspectEvidence"],
  });
  const scheduler = module.createAgentLoopStages === undefined
    ? null
    : startAgentSchedulerFromEnv({ db: pool, createAgentLoopStages: module.createAgentLoopStages as DevApiAgentLoopStageFactory }, env);
  return { adapters, worker, scheduler };
}

export function recoveryParents(db: FinancialPool): Readonly<Record<string, ParentRecovery>> {
  return {
    screener_valuation_run: screenerUniverseRecovery(db),
  };
}

function moduleSpecifier(specifier: string, cwd: string): string {
  if (specifier.startsWith("file:")) return specifier;
  if (specifier.startsWith(".") || isAbsolute(specifier)) {
    return pathToFileURL(resolve(cwd, specifier)).href;
  }
  return specifier;
}
