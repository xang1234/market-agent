"""A survey universe for `debt-e2e.ts`: 10-K filers ranked by dei:EntityPublicFloat from SEC's bulk companyfacts zip.

Writes each chosen issuer's companyfacts into the debt-e2e cache (so only submissions and MetaLinks are fetched) and
prints the tickers. The cache must already hold www.sec.gov/files/company_tickers.json.
usage: python3 debt-survey-universe.py COMPANYFACTS_ZIP CACHE_DIR TOP SAMPLE_FROM SAMPLE_TO SAMPLE_N SEED [EXTRA_TICKER...]
  TOP: the largest TOP by float; then SAMPLE_N drawn (seeded) from float ranks SAMPLE_FROM..SAMPLE_TO; then EXTRA tickers.
"""
import json
import random
import sys
import zipfile

zip_path, cache, top, lo, hi, n, seed, *extra = sys.argv[1:]
top, lo, hi, n = int(top), int(lo), int(hi), int(n)
with open(f"{cache}/www.sec.gov__files__company_tickers.json") as f:
    tickers = json.load(f).values()
# SEC lists a CIK's tickers in its own order; the first is the primary listing.
ticker_of = {}
for entry in tickers:
    ticker_of.setdefault(int(entry["cik_str"]), entry["ticker"])

floats = []
with zipfile.ZipFile(zip_path) as z:
    for cik, ticker in ticker_of.items():
        name = f"CIK{cik:010d}.json"
        try:
            facts = json.loads(z.read(name))
        except KeyError:
            continue
        # A 10-K filer's float stated for a recent fiscal year; 20-F and 40-F filers have no 10-K face to read.
        points = [p for p in facts.get("facts", {}).get("dei", {}).get("EntityPublicFloat", {}).get("units", {}).get("USD", [])
                  if p.get("form") == "10-K" and p.get("end", "") >= "2024-06-01"]
        if points:
            floats.append((max(points, key=lambda p: (p["end"], p["filed"]))["val"], ticker, name))
floats.sort(key=lambda row: (-row[0], row[1]))
chosen = floats[:top] + random.Random(int(seed)).sample(floats[lo - 1:hi], n)
names = {ticker: name for _, ticker, name in floats}
picked = list(dict.fromkeys([ticker for _, ticker, _ in chosen] + extra))
with zipfile.ZipFile(zip_path) as z:
    for ticker in picked:
        if ticker in names:
            with open(f"{cache}/data.sec.gov__api__xbrl__companyfacts__{names[ticker]}", "wb") as out:
                out.write(z.read(names[ticker]))
print(f"{len(floats)} 10-K filers with a float; chosen {len(picked)}", file=sys.stderr)
print(" ".join(picked))
