#!/usr/bin/env python3
"""Pull the Data section's labor market series from the BLS public API.

Reads bin/labor_series.csv, asks BLS for each series from START_YEAR, and writes
assets/data/labor/series.json (the numbers), meta.json (when, and data-through dates)
and, when any value is new or revised, one file in vintages/ listing what changed.
The files are rewritten only when a number changed, so a run with nothing new leaves
the repo clean. Standard library only.

    python3 bin/update_labor_data.py            # pull and write
    python3 bin/update_labor_data.py --dry-run  # pull and report, write nothing

The API key is read from the BLS_API_KEY environment variable, or from a .Renviron file
named in BLS_RENVIRON (default: ~/Documents/.Renviron). Without a key the public limits
apply (25 series a request, 10 years), which this script also handles.
"""
import csv, datetime, json, os, pathlib, re, sys, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "data" / "labor"
START_YEAR = 2016
API = "https://api.bls.gov/publicAPI/v2/timeseries/data/"
DRY = "--dry-run" in sys.argv[1:]


def api_key():
    k = os.environ.get("BLS_API_KEY")
    if k:
        return k.strip()
    f = pathlib.Path(os.environ.get("BLS_RENVIRON", pathlib.Path.home() / "Documents" / ".Renviron"))
    if f.exists():
        for line in f.read_text(encoding="utf-8", errors="replace").splitlines():
            m = re.match(r"\s*BLS_API_KEY\s*=\s*[\"']?([^\"'\s]+)", line)
            if m:
                return m.group(1)
    return None


def fetch(ids, key, y0, y1):
    body = {"seriesid": ids, "startyear": str(y0), "endyear": str(y1), "catalog": bool(key)}
    if key:
        body["registrationkey"] = key
    req = urllib.request.Request(API, json.dumps(body).encode(), {"Content-Type": "application/json", "User-Agent": "labor-data-updater"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            if d.get("status") == "REQUEST_SUCCEEDED":
                return d["Results"]["series"]
            err = "; ".join(d.get("message", []))[:300]
        except Exception as e:  # network errors: retry
            err = repr(e)[:300]
        time.sleep(5 * (attempt + 1))
    sys.exit(f"BLS request failed: {err}")


def main():
    reg = list(csv.DictReader(open(ROOT / "bin" / "labor_series.csv", encoding="utf-8")))
    key = api_key()
    this_year = datetime.date.today().year
    size, span = (50, 20) if key else (25, 10)
    months = [f"{y}-{m:02d}" for y in range(START_YEAR, this_year + 1) for m in range(1, 13)]
    raw = {}
    for y0 in range(START_YEAR, this_year + 1, span):
        y1 = min(y0 + span - 1, this_year)
        for i in range(0, len(reg), size):
            for s in fetch([r["id"] for r in reg[i : i + size]], key, y0, y1):
                e = raw.setdefault(s["seriesID"], {"title": (s.get("catalog") or {}).get("series_title", ""), "v": {}, "notes": set()})
                for d in s["data"]:
                    if not d["period"].startswith("M") or d["period"] == "M13":
                        continue
                    ym = f"{d['year']}-{d['period'][1:]}"
                    try:
                        e["v"][ym] = float(d["value"].replace(",", ""))
                    except ValueError:
                        e["v"][ym] = None  # BLS prints "-" for a month it did not publish
                    for fn in d.get("footnotes", []):
                        if fn.get("text") and fn.get("code") not in ("P",):
                            e["notes"].add(f"{ym}: {fn['text']}")
    series, through = {}, {}
    for r in reg:
        e = raw.get(r["id"])
        if not e or not any(v is not None for v in e["v"].values()):
            sys.exit(f"No data returned for {r['id']} ({r['label']})")
        last = max(m for m, v in e["v"].items() if v is not None)
        vals = [e["v"].get(m) for m in months if m <= last]
        series[r["key"]] = {"id": r["id"], "label": r["label"], "group": r["group"], "unit": r["unit"], "bls_title": e["title"], "last": last, "values": vals, "notes": sorted(e["notes"])}
        g = "prices" if r["group"] == "prices" else "payroll" if r["id"].startswith("CES") else "household"
        through[g] = max(through.get(g, ""), last)
    new = {"start": months[0], "series": series}
    old_path = OUT / "series.json"
    old = json.loads(old_path.read_text(encoding="utf-8")) if old_path.exists() else {"start": months[0], "series": {}}
    changes = []
    for k, s in series.items():
        o = old["series"].get(k, {}).get("values", [])
        for i, v in enumerate(s["values"]):
            ov = o[i] if i < len(o) else None
            if v != ov:
                changes.append({"key": k, "month": months[i], "was": ov, "now": v})
    print(f"{len(series)} series; through {through}; {len(changes)} changed values; key {'yes' if key else 'no'}")
    if DRY or (not changes and old["series"].keys() == series.keys()):
        print("nothing written" if DRY else "no change")
        return
    now = datetime.datetime.now().astimezone().replace(microsecond=0)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "vintages").mkdir(exist_ok=True)
    body = "{\n" + f'"start": "{months[0]}",\n"series": {{\n' + ",\n".join(f"{json.dumps(k)}: {json.dumps(s, separators=(',', ':'))}" for k, s in series.items()) + "\n}\n}\n"
    old_path.write_text(body, encoding="utf-8", newline="\n")
    first = not old["series"]
    meta = {"updated": now.isoformat(), "through": through, "source": "U.S. Bureau of Labor Statistics, public data API", "changed_values": len(changes), "first_pull": first}
    (OUT / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8", newline="\n")
    if not first:  # the first pull would list every value; later pulls record only what moved
        (OUT / "vintages" / f"{now:%Y-%m-%dT%H%M}.json").write_text(json.dumps({"pulled": now.isoformat(), "changes": changes}, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print("written")


if __name__ == "__main__":
    main()
