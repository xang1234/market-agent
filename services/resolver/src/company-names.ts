import { goesBy, nameIndex } from "./lookup.ts";
import { normalizeCik } from "./normalize.ts";

// A SEC registrant in company_tickers.json: its CIK, the first ticker SEC lists
// for it, and the name it files under. SEC lists the largest companies first,
// so `rank` is its place in that order.
export type SecCompany = { cik: string; ticker: string; title: string; rank: number };

// The companies a name names, looked up in SEC's list (#852).
export type CompanyNameDirectory = (name: string) => Promise<SecCompany[]>;

// A name that only starts a company's name ("Costco" of Costco Wholesale Corp)
// names it only among SEC's largest. Of 70,209 dictionary words, 298 start
// exactly one of SEC's 7,952 names ("Adaptive", "Avenue", "Gaming"); 15 start
// one of the first 500 ("Cisco", "Dell", but also "Automatic", "Realty").
// ponytail: a rank cut, not a brand list; a sourced alias feed would replace it.
const LARGEST = 500;

/**
 * SEC's company_tickers.json, one entry per CIK in SEC's order, its ticker as
 * listings write it ("BRK.B", not "BRK-B"), and its name without the state or
 * form suffix SEC files it under ("COSTCO WHOLESALE CORP /NEW").
 */
export function secCompanies(json: unknown): SecCompany[] {
  if (typeof json !== "object" || json === null) throw new Error("company_tickers.json is not an object");
  const companies = new Map<string, SecCompany>();
  for (const entry of Object.values(json as Record<string, { cik_str?: unknown; ticker?: unknown; title?: unknown }>)) {
    // A lossless JSON parse (fundamentals' SourceNumber) keeps a number as its token.
    const raw = typeof entry?.cik_str === "object" && entry.cik_str !== null ? (entry.cik_str as { token?: unknown }).token : entry?.cik_str;
    const cik = typeof raw === "number" || typeof raw === "string" ? normalizeCik(String(raw)) : "";
    if (!/^\d+$/.test(cik) || companies.has(cik) || typeof entry.ticker !== "string" || typeof entry.title !== "string") continue;
    companies.set(cik, { cik, ticker: entry.ticker.replaceAll("-", "."), title: entry.title.replace(/\s*[/\\].*$/u, ""), rank: companies.size });
  }
  return [...companies.values()];
}

/**
 * The companies a name names. First those going by it, as resolveByShortName
 * matches ("Apple" is Apple Inc.); of several, the ones among SEC's largest
 * ("Target" is Target Corp, not Target Group Inc). Failing that, the one
 * company whose name starts with it, if it is among the largest: "JPMorgan"
 * is JPMorgan Chase & Co, but "Texas", which starts eight names, and
 * "Gaming", which starts one outside the largest, name none.
 */
export function companiesNamed(companies: ReadonlyArray<SecCompany>, name: string): SecCompany[] {
  const directory = directoryOf(companies);
  const goingBy = directory.goingBy(name);
  if (goingBy.length > 0) {
    const largest = goingBy.filter((company) => company.rank < LARGEST);
    return largest.length > 0 ? largest : goingBy;
  }
  const asked = goesBy(name);
  if (!asked) return [];
  const starting = (directory.byFirstWord.get(firstWord(asked)) ?? [])
    .filter((entry) => entry.short.startsWith(`${asked} `))
    .map((entry) => entry.company);
  return starting.length === 1 && starting[0]!.rank < LARGEST ? starting : [];
}

type Directory = Readonly<{
  goingBy: (name: string) => SecCompany[];
  // By the first word of the name each goes by, as a name that starts one starts with it.
  byFirstWord: ReadonlyMap<string, ReadonlyArray<{ company: SecCompany; short: string }>>;
}>;

const DIRECTORIES = new WeakMap<ReadonlyArray<SecCompany>, Directory>();
const firstWord = (name: string) => name.split(" ", 1)[0]!;

// SEC's list indexed once, so a lookup reads the few names it could match, not all 8k.
function directoryOf(companies: ReadonlyArray<SecCompany>): Directory {
  const known = DIRECTORIES.get(companies);
  if (known) return known;
  const byFirstWord = new Map<string, Array<{ company: SecCompany; short: string }>>();
  for (const company of companies) {
    const short = goesBy(company.title);
    const entries = byFirstWord.get(firstWord(short));
    if (entries) entries.push({ company, short });
    else byFirstWord.set(firstWord(short), [{ company, short }]);
  }
  const directory = { goingBy: nameIndex(companies, (company) => company.title), byFirstWord };
  DIRECTORIES.set(companies, directory);
  return directory;
}

/**
 * companiesNamed over SEC's list, which `load` fetches once per process and
 * indexes on first use, so every later lookup reads memory by name. A failed
 * load is retried by the next lookup.
 */
// ponytail: loaded once per process, so a company SEC adds after it loads
// stays unknown until a restart; reload daily if processes run that long.
export function createCompanyNameDirectory(load: () => Promise<unknown>): CompanyNameDirectory {
  let loaded: Promise<SecCompany[]> | null = null;
  return async (name) => {
    const loading = loaded ??= load().then(secCompanies);
    try {
      return companiesNamed(await loading, name);
    } catch (error) {
      if (loaded === loading) loaded = null;
      throw error;
    }
  };
}
