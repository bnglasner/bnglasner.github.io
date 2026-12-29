# Wage tables for the Wages page

`update_wages.R` keeps the real hourly wage tables current. It does not compute any
statistic. It decides when new data exist, then runs the scripts of the public replication
package, [EIG-Wage-Figure-Explain-Everything-replication](https://github.com/EIG-Research/EIG-Wage-Figure-Explain-Everything-replication),
and leaves that package's `output/tables/` extended to the newest month. To change a number,
change the package.

| File                   | What it does                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `update_wages.R`       | The daily check and, when a month is new, the build.                                     |
| `run_stage.R`          | Runs one package script in a fresh R process, the way the package's `run_all.R` runs it. |
| `00a_start_year.patch` | The one change made to a package script, for reference. It is applied in memory only.    |
| `tables_to_json.py`    | Copies the finished tables into `assets/data/wages/` (aggregates only).                  |

## Where the data live

Everything is under `C:\Users\Research\site-automation\wages\` (`--working-dir`). None of it
is in this repository, and IPUMS microdata must never be copied here.

| Path                      | Contents                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package\`                | Clone of the replication package (commit `6b9119b`). Its `data\` holds the CPS panel and price series; `output\tables\` holds the current tables. |
| `state\`                  | `built_samples.txt` (the IPUMS samples in the panel), `status.json` (last run), the last extract's codebook.                                      |
| `staging\build\`          | Where a run builds. Deleted after a successful run; kept after a failure for inspection.                                                          |
| `backup\output_previous\` | The package `output\` as it was before the last successful run.                                                                                   |
| `logs\`                   | One `*_update.log` per run and one log per package script.                                                                                        |
| `reference_shipped\`      | The tables as published in the package (data through August 2026), for comparison.                                                                |

## Running it

```bash
Rscript bin/wages/update_wages.R                # the daily job
Rscript bin/wages/update_wages.R --check-only   # report, build nothing
```

The last line printed is `NOCHANGE`, `NEW <samples>` (check-only), `OK through YYYY-MM`, or
`FAIL <reason>` with exit status 1. Keys are read from `C:\Users\Research\Documents\.Renviron`
(`IPUMS_API_KEY`, `FRED_API_KEY`) and are never printed or written.

**The check** asks the IPUMS API for the list of CPS monthly samples (about one second) and
compares it with `state\built_samples.txt`. If the lists match, it prints `NOCHANGE` and
submits nothing. The list follows the package's rule: every sample named `cpsYYYY_MM…`,
which includes the March ASEC samples. The package drops those records in `01b`
(its Decision 11).

**The build**, when a sample is new, runs in `staging\build\`:

1. `00a` submits an IPUMS extract, waits for it, and downloads it. The extract holds every
   monthly sample from 2023 on, not from 1982 on (see "The one change" below).
2. `01a` loads it into year partitions and `01b` rebuilds the wage panel for those years.
   `01b` works one year at a time, so earlier years are not touched. Their partitions are
   hard-linked into the staging folder.
3. The FRED price and unemployment pulls are refreshed, `02a` recomputes real wages for all
   years, and the table scripts run: Figures A, A by sex, B, and the Figure 6 tables are
   required; `02b`, Figures C, E, 6, 7, H, stages 10 to 12, and the smoothing check also run,
   and a failure in one of those is logged as a warning and leaves its tables as they were.
4. Checks: every required table was rewritten, the series does not end earlier than before,
   and no already-published 12-month percentile moved by more than 2 percent
   (`--max-revision`). If a check fails, nothing in `package\` has changed.
5. The rebuilt partitions, price series, and `output\` move into `package\`; state is updated.

A month appears in the tables only once the PCE price index covers it. If IPUMS posts a
month before the Bureau of Economic Analysis publishes that month's PCE, the run ends one
month short, and the daily check then also asks FRED whether PCE has caught up. When it
has, the tables are rebuilt without a new extract.

Runtime on this machine, December 29, 2026 (three new months, 50 samples, years 2023 to 2026
rebuilt): 14 minutes. The IPUMS extract took 3.0 minutes, loading it 2.8, the panel 4.0,
prices and real wages 2.2, and the table scripts 2.3. The check alone takes under two
seconds.

Figure D (minimum-wage binding share, stages `20a` to `20e`) is not run. It depends on web
pages saved by hand on May 4, 2026, and its `figure_d_*` tables stay as published.

## The one change to the package

No file in the clone is edited. `run_stage.R --start-year=2023` reads `00a`, replaces the
line `extract_start_year_int <- 1982L` with `extract_start_year_int <- 2023L` in memory,
and runs the result (`00a_start_year.patch` shows the same change as a diff). The variable
list, extract format, download, and metadata are the package's own.

The start year is 2023, not the current year, for a reason that will not go away: the
package requests the legacy `HOURWAGE` and `EARNWEEK` variables, IPUMS carries them only
through March 2023, and IPUMS rejects an extract in which a requested variable is in none
of the samples. So each update rebuilds 2023 through the current year, which adds about
a minute and a half of build time per year. If a sample from before 2023 is added or
renamed, the extract starts at that sample's year instead.

## Full rebuild

```bash
Rscript bin/wages/update_wages.R --full
```

This runs the package's `00a` with no change: a fresh extract of every sample since 1982
(about 2 GB), then every year of `01a` and `01b`, then the same steps as above. Allow three
hours plus the IPUMS wait, and about 10 GB of free disk. It has not been run end to end
from this script. The current panel was instead seeded from the September 29, 2026 extract
(`cps_00601`), and it reproduces every published table exactly.

Other options: `--refresh-downstream` reruns the price pulls and tables without an extract
(use it after a PCE revision), and `--max-revision 0.05` raises the revision limit for one
run.

## Upkeep

- **Once a year, run `--full`.** IPUMS revises earlier samples between releases, and an
  incremental update refreshes only 2023 on. A full rebuild will likely trip the 2 percent
  revision check if IPUMS changed history; read the log, then rerun with a higher
  `--max-revision` if the change is real.
- **Each spring, replace `package\data\allitems.xlsx`** with the current file from
  <https://www.bls.gov/cpi/research-series/allitems.xlsx>, downloaded in a browser (the
  Bureau of Labor Statistics blocks scripted downloads). It feeds a sensitivity series only,
  but the price script stops without it.
- **Dollar base.** The package states wages in December 2025 dollars. That is fixed in the
  package (`download_deflators.R`), not here.
- **Package updates.** The clone is pinned by being left alone. To adopt a new package
  version, `git pull` in `package\`, then run `--full`. If the package changes the
  `extract_start_year_int` line, the update fails with a message that says so.
- **A failed run** leaves `package\` as it was and keeps `staging\build\` and the logs. The
  next run starts over. A lock file older than 12 hours is ignored.
- **The current year revises a little each month.** The package imputes hours for workers
  whose hours vary with one random forest per calendar year, fit on all of that year's
  months. Adding a month refits it, so earlier months of the same year can move. On the
  first update, the monthly median moved by up to 0.57 percent (June 2026) and the 12-month
  median by up to 0.04 percent. Earlier years did not move.
- **October 2025** has no CPS data (the lapse in appropriations). There is no IPUMS sample
  for it; the monthly tables carry an empty row and the 12-month averages use the 11 months
  that exist.
