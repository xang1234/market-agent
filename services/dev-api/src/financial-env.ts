export type FinancialEnv = {
  FINANCIAL_WORKER_ENABLED?: string;
};

export type FinancialConfig = Readonly<{
  /** The supervised recovery worker, which writes certificates too. */
  worker: boolean;
}>;

export function activeFinancialSurfaces(config: FinancialConfig): [string, ...string[]] {
  return ["thesis", ...(config.worker ? ["worker"] : [])];
}

function financialWorkerEnabled(env: Pick<FinancialEnv, "FINANCIAL_WORKER_ENABLED">): boolean {
  const value = env.FINANCIAL_WORKER_ENABLED?.trim() ?? "";
  if (value === "" || value === "true") return true;
  if (value === "false") return false;
  throw new Error(`FINANCIAL_WORKER_ENABLED must be true or false (got ${JSON.stringify(env.FINANCIAL_WORKER_ENABLED)})`);
}

export function loadFinancialConfig(env: FinancialEnv): FinancialConfig {
  return Object.freeze({ worker: financialWorkerEnabled(env) });
}
