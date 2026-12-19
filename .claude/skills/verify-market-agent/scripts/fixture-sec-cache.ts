// A SEC cache for `verify debt-e2e` from what the repository and SEC's bulk companyfacts zip hold, so the large caps
// whose 10-K balance sheet index is a test fixture run both refs with nothing fetched. Prints their tickers.
// usage: SEC_CACHE=DIR; node --experimental-strip-types fixture-sec-cache.ts COMPANYFACTS_ZIP $SEC_CACHE
//        SEC_CACHE=DIR verify debt-e2e origin/main 2 $(the tickers printed)
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const [zip, cacheDir] = process.argv.slice(2);
if (!zip || !cacheDir) throw new Error("usage: fixture-sec-cache.ts COMPANYFACTS_ZIP CACHE_DIR");
mkdirSync(cacheDir, { recursive: true });
const fixtures = `${import.meta.dirname}/../../../../services/fundamentals/test`;
const tickers = new Map<string, number>();
for (const name of readdirSync(fixtures).filter((file) => /^sec-balance-sheet-metalinks.*\.json$/u.test(file)).sort()) {
  const entries = Object.entries(JSON.parse(readFileSync(`${fixtures}/${name}`, "utf8")) as Record<string, { cik?: number | string; accn?: string; metaLinks?: unknown }>);
  for (const [ticker, { cik, accn, metaLinks }] of entries) {
    // A fixture that names no filing is keyed by accession alone, or predates the field.
    if (cik === undefined || accn === undefined || metaLinks === undefined) continue;
    tickers.set(ticker, Number(cik));
    writeFileSync(`${cacheDir}/www.sec.gov__Archives__edgar__data__${Number(cik)}__${accn.replaceAll("-", "")}__MetaLinks.json`, JSON.stringify(metaLinks));
  }
}
for (const cik of tickers.values()) {
  const file = `CIK${String(cik).padStart(10, "0")}.json`;
  writeFileSync(`${cacheDir}/data.sec.gov__api__xbrl__companyfacts__${file}`, execFileSync("unzip", ["-p", zip, file], { maxBuffer: 1 << 28 }));
}
writeFileSync(`${cacheDir}/www.sec.gov__files__company_tickers.json`, JSON.stringify(Object.fromEntries([...tickers].map(([ticker, cik_str], index) => [index, { ticker, cik_str }]))));
console.log([...tickers.keys()].join(" "));
