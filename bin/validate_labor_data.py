#!/usr/bin/env python3
"""Check assets/data/labor before it is committed or deployed. Exit code 1 on any problem.

    python3 bin/validate_labor_data.py [--against <older series.json>]

Checks: every series in bin/labor_series.csv is present and no others; values are numbers
inside a plausible range for the unit; the only gaps are months BLS did not publish
(listed in KNOWN_GAPS); series end within the last four months; and, with --against,
no series ends earlier than it did in the older file.
"""
import csv, datetime, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / "assets" / "data" / "labor"
# The October 2025 household survey was not collected during the federal shutdown, and BLS published no October 2025 CPI.
KNOWN_GAPS = {"2025-10"}
RANGE = {"percent": (0, 100), "thousands": (100, 400000), "dollars": (5, 200), "hours": (20, 60), "index": (50, 1000)}


def months_from(start, n):
    y, m = map(int, start.split("-"))
    out = []
    for _ in range(n):
        out.append(f"{y}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def main():
    errs = []
    try:
        data = json.loads((D / "series.json").read_text(encoding="utf-8"))
        meta = json.loads((D / "meta.json").read_text(encoding="utf-8"))
    except Exception as e:
        sys.exit(f"labor data: cannot read files: {e}")
    reg = {r["key"]: r for r in csv.DictReader(open(ROOT / "bin" / "labor_series.csv", encoding="utf-8"))}
    S = data.get("series", {})
    if set(S) != set(reg):
        errs.append(f"series mismatch: missing {sorted(set(reg) - set(S))}, extra {sorted(set(S) - set(reg))}")
    today = datetime.date.today()
    floor = (today.year * 12 + today.month - 1) - 4
    for k, s in S.items():
        r = reg.get(k)
        if not r:
            continue
        if s.get("id") != r["id"] or s.get("unit") != r["unit"]:
            errs.append(f"{k}: id or unit differs from bin/labor_series.csv")
        v = s.get("values", [])
        ms = months_from(data["start"], len(v))
        if not v or ms[-1] != s.get("last") or v[-1] is None:
            errs.append(f"{k}: 'last' does not match the final value")
            continue
        lo, hi = RANGE[s["unit"]]
        for m, x in zip(ms, v):
            if x is None:
                if m not in KNOWN_GAPS:
                    errs.append(f"{k}: gap at {m}")
            elif not isinstance(x, (int, float)) or not lo <= x <= hi:
                errs.append(f"{k}: {x} at {m} is outside {lo} to {hi}")
        y, mo = map(int, s["last"].split("-"))
        if y * 12 + mo - 1 < floor:
            errs.append(f"{k}: ends {s['last']}, more than four months ago")
        if len(v) < 60:
            errs.append(f"{k}: only {len(v)} months")
    for f in ("updated", "through", "source"):
        if f not in meta:
            errs.append(f"meta.json: no '{f}'")
    if "--against" in sys.argv:
        old = json.loads(pathlib.Path(sys.argv[sys.argv.index("--against") + 1]).read_text(encoding="utf-8"))
        for k, s in old.get("series", {}).items():
            if k in S and S[k]["last"] < s["last"]:
                errs.append(f"{k}: ends {S[k]['last']}, earlier than the previous file ({s['last']})")
    if errs:
        print("labor data: FAILED\n  " + "\n  ".join(errs[:40]))
        sys.exit(1)
    print(f"labor data: ok ({len(S)} series, through {meta['through']})")


if __name__ == "__main__":
    main()
