#!/usr/bin/env python3
"""Turn the wage tables of the EIG replication package into the site's chart data.

    python bin/wages/tables_to_json.py <package>/output/tables [--dry-run]

The tables come from the public replication package "Real Hourly Wages in the United
States, 1982-2026" (github.com/EIG-Research/EIG-Wage-Figure-Explain-Everything-replication),
run by bin/wages/update_wages.R. This script computes no statistic. It copies columns
from those tables into assets/data/wages/series.json, in the layout assets/js/data-charts.js
reads, rounds them for display, and records the month the tables run through. A value the
package leaves blank stays blank.

Only aggregates are written. No microdata enter this repository.
"""
import csv, datetime, json, pathlib, re, sys, zipfile
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "data" / "wages"

# (table file, column, key, label, group, unit)
PCT = [("p10", "10th percentile"), ("p25", "25th percentile"), ("p50", "Median"), ("p75", "75th percentile"), ("p90", "90th percentile")]
AGES = [("age_le18", "18 and younger"), ("age_19_24", "19 to 24"), ("age_25_34", "25 to 34"), ("age_35_54", "35 to 54"), ("age_55_64", "55 to 64"), ("age_65_plus", "65 and older")]
SPEC = []
for col, label in PCT:
    SPEC.append(("figure_a_percentiles_level_roll12.csv", col, col, label, "percentile", "dollars"))
    SPEC.append(("figure_a_percentiles_level_monthly.csv", col, col + "_month", label + ", single month", "percentile_month", "dollars"))
    SPEC.append(("figure_a_percentiles_indexed_roll12.csv", col, col + "_index", label, "percentile_index", "index"))
for col, label in AGES:
    SPEC.append(("figure_b_age_bins_roll12.csv", col, col, label, "age", "dollars"))
for col, label in [("r50_10", "Median to 10th percentile"), ("r90_50", "90th percentile to median"), ("r90_10", "90th to 10th percentile")]:
    SPEC.append(("figure_f_ratios_indexed_roll12.csv", col + "_level_num", col, label, "ratio", "ratio"))
for col, label in [("bottom", "Least-educated third"), ("middle", "Middle third"), ("top", "Most-educated third")]:
    SPEC.append(("figure_f_education_indexed_roll12.csv", col + "_level_num", "educ_" + col, label, "education", "dollars"))
    SPEC.append(("figure_f_education_indexed_roll12.csv", col, "educ_" + col + "_index", label, "education_index", "index"))
SEX_BOOK = "figure_a_percentiles_indexed_by_sex_roll12.xlsx"
DECIMALS = {"dollars": 2, "index": 1, "ratio": 3}


def read_csv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def read_xlsx(path):
    """Sheets of a simple workbook as {sheet name: [row dicts]}. Standard library only."""
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main", "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", ns):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % ns["m"])))
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    out = {}
    for sheet in ET.fromstring(z.read("xl/workbook.xml")).find("m:sheets", ns):
        target = rels[sheet.get("{%s}id" % ns["r"])].lstrip("/")
        rows = []
        for row in ET.fromstring(z.read(target if target.startswith("xl/") else "xl/" + target)).iter("{%s}row" % ns["m"]):
            cells = {}
            for c in row.findall("m:c", ns):
                col = re.match(r"[A-Z]+", c.get("r")).group(0)
                v = c.find("m:v", ns)
                if c.get("t") == "s" and v is not None:
                    cells[col] = shared[int(v.text)]
                elif c.get("t") == "inlineStr":
                    cells[col] = "".join(t.text or "" for t in c.iter("{%s}t" % ns["m"]))
                else:
                    cells[col] = v.text if v is not None else ""
            rows.append(cells)
        head = rows[0]
        out[sheet.get("name")] = [{head[k]: r.get(k, "") for k in head} for r in rows[1:]]
    return out


def number(text):
    try:
        return float(text)
    except (TypeError, ValueError):
        return None


def column(rows, col, start, n, unit):
    """One column as a list of n monthly values from `start` (year, month); blanks stay None.

    The package's indexed percentile tables hold March 2020 through December 2021 in a
    separate `<col>_covid` column, which the published charts draw dashed: pandemic job
    losses changed who was employed. Those months are read from that column, and the
    page shades the span.
    """
    values = [None] * n
    for r in rows:
        i = (int(float(r["year_int"])) - start[0]) * 12 + int(float(r["month_int"])) - start[1]
        v = number(r.get(col))
        if v is None:
            v = number(r.get(col + "_covid"))
        if 0 <= i < n and v is not None:
            values[i] = round(v, DECIMALS[unit])
    return values


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    tables = pathlib.Path(sys.argv[1])
    dry = "--dry-run" in sys.argv
    cache = {}
    base = read_csv(tables / "figure_a_percentiles_level_monthly.csv")
    months = sorted((int(r["year_int"]), int(r["month_int"])) for r in base)
    start, end = months[0], months[-1]
    n = (end[0] - start[0]) * 12 + end[1] - start[1] + 1
    iso = lambda i: "%04d-%02d" % ((start[0] * 12 + start[1] - 1 + i) // 12, (start[0] * 12 + start[1] - 1 + i) % 12 + 1)
    series = {}

    def add(key, label, group, unit, values, table, col):
        last = max((i for i, v in enumerate(values) if v is not None), default=None)
        if last is None:
            sys.exit(f"FAIL: {table} column {col} has no values")
        notes = [f"{iso(i)}: the Current Population Survey was not collected during the 2025 lapse in appropriations" for i, v in enumerate(values) if v is None and iso(i) == "2025-10"]
        series[key] = {"label": label, "group": group, "unit": unit, "survey": "wages", "table": f"{table}: {col}", "last": iso(last), "values": values, "notes": notes}

    for table, col, key, label, group, unit in SPEC:
        if table not in cache:
            cache[table] = read_csv(tables / table)
        if col not in cache[table][0]:
            sys.exit(f"FAIL: {table} has no column {col}")
        add(key, label, group, unit, column(cache[table], col, start, n, unit), table, col)
    book = read_xlsx(tables / SEX_BOOK)
    for sheet, word, name in [("Male", "men", "Men"), ("Female", "women", "Women")]:
        for col, label in PCT:
            add(f"{col}_{word}_index", f"{name}, {label[0].lower() + label[1:]}", "sex_index", "index", column(book[sheet], col, start, n, "index"), f"{SEX_BOOK} [{sheet}]", col)

    through = max(s["last"] for s in series.values())
    data = {"start": "%04d-%02d" % start, "series": series}
    text = json.dumps(data, separators=(",", ":"), allow_nan=False)
    text = text.replace('"series":{', '"series":{\n').replace('},"', '},\n"')  # one series per line, so diffs stay readable
    print(f"{len(series)} series, {n} months, {data['start']} through {through}")
    if dry:
        return
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / "series.json"
    if target.exists() and target.read_text(encoding="utf-8") == text + "\n":
        print("no change")
        return
    target.write_text(text + "\n", encoding="utf-8", newline="\n")
    meta = {
        "updated": datetime.datetime.now().astimezone().replace(microsecond=0).isoformat(),
        "through": {"wages": through},
        "source": "Benjamin Glasner, Economic Innovation Group, from IPUMS-CPS microdata",
        "source_name": "the replication package on GitHub",
        "source_url": "https://github.com/EIG-Research/EIG-Wage-Figure-Explain-Everything-replication",
        "updated_label": "Last rebuilt on",
        "gap_clause": "which has no survey data",
        "shade": {"from": "2020-03", "to": "2021-12", "label": "Pandemic: job losses changed who was employed"},
        "dollars": "December 2025 dollars, PCE price index",
    }
    (OUT / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
