import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { createDevApiRuntimeFromEnv } from "../src/runtime.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
// The local runtime opens its pool on the first inspection, so building adapters needs no database.
const DATABASE_URL = "postgres://postgres@127.0.0.1:1/market_agent";

test("dev-api serves no durable adapter without a database", async () => {
  assert.equal(await createDevApiRuntimeFromEnv({}), undefined);
});

test("dev-api wires the in-repo evidence inspector when only DATABASE_URL is configured", async () => {
  const adapters = await createDevApiRuntimeFromEnv({ DATABASE_URL });

  assert.equal(typeof adapters?.evidence.inspect, "function");
});

test("dev-api default runtime module resolves when loader cwd is the repo root", async () => {
  const adapters = await createDevApiRuntimeFromEnv({ DATABASE_URL }, repoRoot);

  assert.equal(typeof adapters?.evidence.inspect, "function");
});

test("dev-api imports evidence inspector without evaluating evidence's optional object-store deps", () => {
  const source = readFileSync(resolve(repoRoot, "services/dev-api/src/local-runtime.ts"), "utf8");

  assert.doesNotMatch(source, /\.\.\/\.\.\/evidence\/src\/index\.ts/);
  assert.match(source, /\.\.\/\.\.\/evidence\/src\/inspector\.ts/);
});
