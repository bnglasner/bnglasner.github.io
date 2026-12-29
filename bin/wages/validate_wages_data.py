#!/usr/bin/env python3
"""Check assets/data/wages before it is committed or deployed. Exit code 1 on any problem.

    python3 bin/wages/validate_wages_data.py [--against <older series.json>]

Checks: exactly the series bin/wages/tables_to_json.py writes; values inside a plausible
range for the unit; the five percentiles in order in every month; no gaps except the
single-month series in October 2025, when the survey was not collected; every series
ends in the same recent month; and, with --against, no series ends earlier than before
and no earlier month moved by more than 3 percent (revisions to the price index and the
survey are much smaller than that).
"""
import datetime, importlib.util, json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
D = ROOT / "assets" / "data" / "wages"
RANGE = {"dollars": (3, 150), "index": (60, 400), "ratio": (1, 10)}
MAX_REVISION = 0.03


def expected_keys():
    spec = importlib.util.spec_from_file_location("tables_to_json", HERE / "tables_to_json.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    keys = {row[2] for row in mod.SPEC}
    keys |= {f"{col}_{word}_index" for word in ("men", "women") for col, _ in mod.PCT}
    return keys


def main():
    errs = []
    try:
        data = json.loads((D / "series.json").read_text(encoding="utf-8"))
        meta = json.loads((D / "meta.json").read_text(encoding="utf-8"))
    except Exception as e:
        sys.exit(f"wages data: cannot read files: {e}")
    S = data.get("series", {})
    want = expected_keys()
    if set(S) != want:
        errs.append(f"series mismatch: missing {sorted(want - set(S))}, extra {sorted(set(S) - want)}")
    y0, m0 = map(int, data["start"].split("-"))
    iso = lambda i: "%04d-%02d" % ((y0 * 12 + m0 - 1 + i) // 12, (y0 * 12 + m0 - 1 + i) % 12 + 1)
    lengths = {len(s["values"]) for s in S.values()}
    if len(lengths) != 1:
        errs.append(f"series lengths differ: {sorted(lengths)}")
    n = max(lengths)
    for key, s in S.items():
        lo, hi = RANGE.get(s.get("unit"), (None, None))
        if lo is None:
            errs.append(f"{key}: unknown unit {s.get('unit')}")
            continue
        for i, v in enumerate(s["values"]):
            if v is None:
                if not (key.endswith("_month") and iso(i) == "2025-10"):
                    errs.append(f"{key}: no value for {iso(i)}")
            elif not isinstance(v, (int, float)) or not lo <= v <= hi:
                errs.append(f"{key}: {v} in {iso(i)} is outside {lo} to {hi}")
        if s.get("last") != iso(n - 1):
            errs.append(f"{key}: ends {s.get('last')}, not {iso(n - 1)}")
    for suffix in ("", "_month"):
        cols = [S.get(p + suffix, {}).get("values", []) for p in ("p10", "p25", "p50", "p75", "p90")]
        for i in range(min(map(len, cols), default=0)):
            row = [c[i] for c in cols]
            if None not in row and row != sorted(row):
                errs.append(f"percentiles{suffix} out of order in {iso(i)}: {row}")
    through = (meta.get("through") or {}).get("wages")
    if through != iso(n - 1):
        errs.append(f"meta.through.wages is {through}, series end {iso(n - 1)}")
    for field in ("updated", "source", "shade"):
        if not meta.get(field):
            errs.append(f"meta.json lacks {field}")
    end = datetime.date(*map(int, iso(n - 1).split("-")), 1)
    if (datetime.date.today() - end).days > 240:
        errs.append(f"data end {iso(n - 1)}, more than eight months ago")
    if "--against" in sys.argv:
        old = json.loads(pathlib.Path(sys.argv[sys.argv.index("--against") + 1]).read_text(encoding="utf-8"))
        if old.get("start") != data["start"]:
            errs.append("start month changed")
        else:
            for key, o in old.get("series", {}).items():
                new = S.get(key)
                if not new:
                    continue
                if new["last"] < o["last"]:
                    errs.append(f"{key}: ends {new['last']}, earlier than {o['last']} before")
                worst = max(((abs(b - a) / abs(a), i) for i, (a, b) in enumerate(zip(o["values"], new["values"])) if a and b is not None), default=(0, 0))
                if worst[0] > MAX_REVISION:
                    errs.append(f"{key}: {iso(worst[1])} moved {worst[0]:.1%} from the earlier file")
    if errs:
        print("wages data: FAILED")
        for e in errs[:40]:
            print("  " + e)
        sys.exit(1)
    print(f"wages data: ok ({len(S)} series, {data['start']} through {iso(n - 1)})")


if __name__ == "__main__":
    main()
