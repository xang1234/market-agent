import assert from "node:assert/strict";
import test from "node:test";

import { activeFinancialSurfaces, loadFinancialConfig } from "../src/financial-env.ts";

const EVERY_FINANCE_FLAG = {
  FINANCIAL_WORKER_ENABLED: "true",
};

test("thesis always needs readiness; the recovery worker is on unless the server's environment says otherwise", () => {
  assert.deepEqual(loadFinancialConfig({}), { worker: true });
  assert.deepEqual(activeFinancialSurfaces(loadFinancialConfig({})), ["thesis", "worker"]);
  assert.deepEqual(loadFinancialConfig({ FINANCIAL_WORKER_ENABLED: "false" }), { worker: false });
  assert.deepEqual(activeFinancialSurfaces(loadFinancialConfig({ FINANCIAL_WORKER_ENABLED: "false" })), ["thesis"]);
  assert.deepEqual(loadFinancialConfig(EVERY_FINANCE_FLAG), { worker: true });
  assert.deepEqual(activeFinancialSurfaces(loadFinancialConfig(EVERY_FINANCE_FLAG)), ["thesis", "worker"]);
});

test("a malformed worker flag stops startup", () => {
  assert.throws(() => loadFinancialConfig({ FINANCIAL_WORKER_ENABLED: "1" }), /FINANCIAL_WORKER_ENABLED must be true or false/u);
});
