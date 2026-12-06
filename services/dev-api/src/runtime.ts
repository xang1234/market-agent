import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  createFixtureDevApiAdapters,
  createServiceDevApiAdapters,
  type DevApiAdapters,
  type DevApiServiceAdapterDeps,
} from "./http.ts";

export type DevApiRuntimeEnv = {
  MA_DEV_API_FIXTURE_ADAPTER?: string;
  DEV_API_DATABASE_URL?: string;
  DATABASE_URL?: string;
  DEV_API_RUNTIME_MODULE?: string;
};

const DEFAULT_DEV_API_RUNTIME_MODULE = new URL("./local-runtime.ts", import.meta.url).href;

export async function createDevApiRuntimeFromEnv(
  env: DevApiRuntimeEnv = process.env,
  cwd = process.cwd(),
): Promise<DevApiAdapters | undefined> {
  if (env.MA_DEV_API_FIXTURE_ADAPTER === "true") return createFixtureDevApiAdapters();
  const databaseUrl = env.DEV_API_DATABASE_URL ?? env.DATABASE_URL;
  if (!databaseUrl) return undefined;
  const runtimeModulePath = env.DEV_API_RUNTIME_MODULE?.trim() || DEFAULT_DEV_API_RUNTIME_MODULE;

  const module = await import(moduleSpecifier(runtimeModulePath, cwd));
  if (module.inspectEvidence !== undefined && typeof module.inspectEvidence !== "function") {
    throw new Error("DEV_API_RUNTIME_MODULE inspectEvidence export must be a function");
  }
  return createServiceDevApiAdapters({
    inspectEvidence: module.inspectEvidence as DevApiServiceAdapterDeps["inspectEvidence"],
  });
}

function moduleSpecifier(specifier: string, cwd: string): string {
  if (specifier.startsWith("file:")) return specifier;
  if (specifier.startsWith(".") || isAbsolute(specifier)) {
    return pathToFileURL(resolve(cwd, specifier)).href;
  }
  return specifier;
}
