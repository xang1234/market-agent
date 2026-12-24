"""Classify each unread debt line by the face total its calculation path reaches (any weight). Args: CACHE FULL_TSV."""
import json, re, sys, collections
from pathlib import Path
cache, tsv = Path(sys.argv[1]), Path(sys.argv[2])
tickers = {v["ticker"]: v["cik_str"] for v in json.loads((cache / "www.sec.gov__files__company_tickers.json").read_text()).values()}
US = re.compile(r"^http://fasb\.org/us-gaap/")
EQUITY = {"StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "PartnersCapital",
          "PartnersCapitalIncludingPortionAttributableToNoncontrollingInterest", "MembersEquity", "MembersEquityIncludingPortionAttributableToNoncontrollingInterest", "MinorityInterest"}
tight = []
strict_fail = []
lineclass, company, closed_cap = collections.Counter(), collections.Counter(), collections.Counter()
examples = collections.defaultdict(list)
for line in tsv.read_text().splitlines():
    f = line.split("\t"); status = f[2]
    if not status.startswith("debt=withheld") or "face_failure" in status: continue
    m = re.search(r"unread=\[(.*?)\] off_face=\[(.*?)\]", line)
    unread = [c for c in m.group(1).split(",") if c]; off = [c for c in m.group(2).split(",") if c]
    approx = re.search(r"approx=(\S+)", line).group(1); high_open = approx.startswith("—")
    end, t = f[4], f[0]; cik = tickers.get(t)
    fp = cache / f"data.sec.gov__api__xbrl__companyfacts__CIK{cik:010d}.json"
    if not unread: company["no unread lines (off_face/lease only)"] += 1; continue
    facts = json.loads(fp.read_text())["facts"].get("us-gaap", {})
    st = lambda c: [v for v in facts.get(c, {}).get("units", {}).get("USD", []) if v.get("form", "").startswith("10-K") and v["end"] == end and "start" not in v]
    assets = st("Assets")
    accn = sorted(v["accn"] for v in assets)[-1]
    ml = cache / f"www.sec.gov__Archives__edgar__data__{cik}__{accn.replace('-', '')}__MetaLinks.json"
    if not ml.exists(): company["MetaLinks not cached"] += 1; continue
    inst = list(json.loads(ml.read_text())["instance"].values())[0]; tags = inst["tag"]
    on = lambda tg, r: r in (tg.get("presentation") or [])
    roles = [r["role"] for r in inst["report"].values() if r.get("groupType") == "statement" and
             {"Assets", "LiabilitiesAndStockholdersEquity"} <= {tg["localname"] for tg in tags.values() if on(tg, r["role"]) and US.match(tg.get("nsuri", ""))}]
    role = roles[0]
    def cls(concept):
        tid = f"{concept.replace(':', '_', 1)}" if ":" in concept else f"us-gaap_{concept}"
        seen, plus = set(), True
        while tid not in seen:
            seen.add(tid)
            step = (tags.get(tid, {}).get("calculation") or {}).get(role)
            if not step or not step.get("parentTag"): return "no path"
            plus = plus and step.get("weight") == 1
            tid = step["parentTag"]; name = tid.removeprefix("us-gaap_")
            if name == "Assets": return "assets"
            if name in EQUITY: return "equity"
            if name == "Liabilities": return "liabilities" if plus else "liabilities(-)"
            if name == "LiabilitiesAndStockholdersEquity": return "L&SE direct"
        return "cycle"
    classes = [cls(c) for c in unread]
    for c, k in zip(unread, classes):
        lineclass[k] += 1
        if len(examples[k]) < 12: examples[k].append(f"{t}:{c}")
    debt_like = [k for k in classes if k not in ("assets", "equity")]
    # Ceiling: L&SE minus the equity totals that add straight into it, all stated for the date.
    kids = [tid.removeprefix("us-gaap_") for tid, tg in tags.items() if ((tg.get("calculation") or {}).get(role) or {}).get("parentTag") == "us-gaap_LiabilitiesAndStockholdersEquity"]
    eq_kids = [k for k in kids if k in EQUITY]
    others = [k for k in kids if k not in EQUITY]
    nonneg = all("_" not in k and (not st(k) or min(v["val"] for v in st(k)) >= 0) for k in others)
    ceiling = bool(st("LiabilitiesAndStockholdersEquity")) and bool(eq_kids) and all(st(k) for k in eq_kids) and nonneg
    if not nonneg and bool(eq_kids): strict_fail.append((t, [k for k in others if "_" in k or (st(k) and min(v["val"] for v in st(k)) < 0)]))
    tag = " [conservative open now]" if high_open else " [conservative valued now]"
    if debt_like and all(k in ("liabilities", "L&SE direct") for k in debt_like):
        if ceiling:
            val = lambda c: max(v["val"] for v in st(c)) if st(c) else None
            cap = val("LiabilitiesAndStockholdersEquity") - sum(val(k) for k in eq_kids)
            amounts = [val(c) if ":" not in c else None for c, k in zip(unread, classes) if k not in ("assets", "equity")]
            tight.append((t, cap, None if None in amounts else sum(amounts), val("Assets")))
        company[("CEILING closes" if ceiling else "ceiling missing (L&SE or equity total unstated)") + tag] += 1; continue
    if not debt_like:
        company["all unread lines are assets/equity -> unread clears" + (" (off_face remains)" if off else "") + (" (lease)" if "lease" in status else "")] += 1
    elif all(k == "liabilities" for k in debt_like):
        company["rest under Liabilities -> cap " + ("states Liabilities" if st("Liabilities") else "NO Liabilities fact") + (" [high open now]" if high_open else " [high closed now]")] += 1
    else:
        company["some line off any total: " + ",".join(sorted(set(debt_like) - {"liabilities"}))] += 1
print("lines:"); [print(f"{n:5d}  {k}") for k, n in lineclass.most_common()]
print("companies:"); [print(f"{n:5d}  {k}") for k, n in company.most_common()]
for k in ("no path", "L&SE direct", "liabilities(-)"): print(k, examples[k])

import statistics
print("ceiling / total assets, median:", round(statistics.median(c / a for _, c, _, a in tight), 2))
both = [(t, c, u) for t, c, u, _ in tight if u is not None]
print(f"unread amounts all in companyfacts: {len(both)}/{len(tight)}; median (sum unread)/ceiling:", round(statistics.median(u / c for _, c, u in both), 2))
for t, c, u in both[:12]: print(f"  {t:6s} ceiling {c/1e9:8.2f}B  unread sum {u/1e9:8.2f}B")

print("strict sign rule fails:", len(strict_fail)); [print("  ", t, k[:3]) for t, k in strict_fail[:15]]
