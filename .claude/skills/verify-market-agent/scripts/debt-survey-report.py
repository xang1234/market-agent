"""Ranks why total debt is withheld across a `debt-e2e.ts` survey (one TSV line per ticker, with its debt= column).

usage: python3 debt-survey-report.py SURVEY_TSV [ERRORS_LOG]
Prints markdown: the debt status mix, the valuation each status still gets, and the face lines that withhold debt with
how many issuers each blocks. A line named like an asset is marked: it cannot hold debt, so it withholds for nothing.
"""
import collections
import re
import sys

# A survey heuristic, not the product's rule: concept names that read as assets.
ASSET = re.compile(r"Asset|Receivable|Investment|Securities|Intangible|Goodwill|Inventor|Cash|Prepaid|PropertyPlant|Deposits(?!Liab)Assets?", re.I)

rows = []
for line in open(sys.argv[1]):
    cols = line.rstrip("\n").split("\t")
    get = lambda prefix: next((c[len(prefix):] for c in cols if c.startswith(prefix)), "")
    face = next((c for c in cols if c.startswith("unread=") or c == "no face read"), "")
    unread = re.search(r"unread=\[(.*?)\]", face)
    off = re.search(r"off_face=\[(.*?)\]", face)
    rows.append({
        "ticker": cols[0], "debt": get("debt="), "approx": get("approx="),
        "unread": [x for x in (unread.group(1).split(",") if unread else []) if x],
        "off": [x for x in (off.group(1).split(",") if off else []) if x],
        # The certified reverse DCF is the column before approx=.
        "certified_rdcf": any(c.startswith("approx=") and cols[i - 1] == "value" for i, c in enumerate(cols)),
    })

n = len(rows)
print(f"# Debt survey: {n} issuers\n")
print("| Debt status (newest fiscal year) | Issuers | Share | Certified reverse DCF | Approx. conservative end valued | Approx. optimistic end only |")
print("|---|---|---|---|---|---|")
by = collections.defaultdict(list)
for r in rows:
    by[r["debt"]].append(r)
for status, group in sorted(by.items(), key=lambda kv: -len(kv[1])):
    cons = sum(1 for r in group if re.search(r"rdcf=value/", r["approx"]))
    opt = sum(1 for r in group if re.search(r"rdcf=[a-z_]+/value", r["approx"]) and not re.search(r"rdcf=value/", r["approx"]))
    cert = sum(1 for r in group if r["certified_rdcf"])
    print(f"| {status} | {len(group)} | {100 * len(group) / n:.0f}% | {cert} | {cons} | {opt} |")

for kind, label in (("unread", "Presented lines nothing reads"), ("off", "Debt lines stated off the face")):
    counts = collections.Counter(c for r in rows if r["debt"].startswith("withheld") for c in set(r[kind]))
    print(f"\n## {label} (issuers whose debt each withholds, top 40)\n")
    print("| Concept | Issuers | Reads as an asset |\n|---|---|---|")
    for concept, count in counts.most_common(40):
        print(f"| {concept} | {count} | {'yes' if ASSET.search(concept.split(':')[-1]) else ''} |")

# Issuers withheld only by lines that read as assets: what the heuristic says a liability-only rule would certify.
only_assets = [r["ticker"] for r in rows if r["debt"] == "withheld:unread" and r["unread"] and all(ASSET.search(c.split(":")[-1]) for c in r["unread"])]
print(f"\n## Withheld only by unread lines that read as assets: {len(only_assets)}\n\n{' '.join(only_assets)}")
if len(sys.argv) > 2:
    errors = [l.split("\t")[0] for l in open(sys.argv[2]) if l.strip()]
    print(f"\n## Failed to run: {len(errors)}\n\n{' '.join(errors)}")
