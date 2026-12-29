# Data dashboard plan

Written 2026-12-29. This is the reference plan for the Data section of bnglasner.github.io. Update it when a decision changes.

## Goal

A Data section that gives current reads on the labor market, wages, and the geography of policy and the safety net. It is built from public statistics, in the site's own look, and it updates without anyone having to remember to run it.

## Decisions made

| Decision             | Choice                                                                                                  | Why                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where updates run    | Windows Task Scheduler on Ben's research machine                                                        | Ben's instruction, 2026-12-29. GitHub's scheduler ran the citations job 9 to 20 hours late, and Google Scholar throttles GitHub's runners.                                                                            |
| Where the data lives | `assets/data/labor/` in this repo                                                                       | With updates pushed from this machine, a push to `main` already triggers the normal deploy. A separate data repo would add a second thing to maintain for no gain at this size. Revisit if the files pass about 5 MB. |
| How pages get data   | They fetch the JSON at view time                                                                        | Same pattern as the Code page. The pages do not need Liquid to know the numbers.                                                                                                                                      |
| Charts               | Inline SVG drawn by one small script, `assets/js/data-charts.js`, no chart library                      | The site loads no chart library today, and SVG styled with the site's CSS variables follows dark mode for free.                                                                                                       |
| Colour               | Teal for the claim, amber for the comparison, grey for the rest                                         | The site's two-accent rule. Many groups are shown as small multiples with direct labels, not many colours.                                                                                                            |
| Navigation           | A "Data" tab replaces the "Day Job" tab. Day Job moves to a card on the Data hub and keeps its address. | Tested on the live site at 768 px: nine links push the search and theme buttons off the bar.                                                                                                                          |
| Commentary           | Charts update by themselves. Interpretive sentences are written by Ben and dated.                       | The site's content rules require that claims trace to a checked source.                                                                                                                                               |
| Source repos         | Reuse series lists and logic only                                                                       | Many source repos carry a notice that they are internal to EIG. Nothing is copied from them except public series identifiers.                                                                                         |

## Sections

| Page                  | Address              | Content                                                                                                                                                                                                                                                                                   | Source                    | Phase     |
| --------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | --------- |
| Hub                   | `/data/`             | Latest headline numbers, links to each page, the Day Job card, "data through" dates                                                                                                                                                                                                       | all                       | 1         |
| Jobs report           | `/data/jobs/`        | Payroll change, unemployment, U-6, prime-age employment rate, participation, hourly pay growth (nominal and real), jobs by industry, long-term unemployment, part-time for economic reasons                                                                                               | BLS API                   | 1         |
| Labor market by group | `/data/groups/`      | Unemployment by sex, race and ethnicity, age, and education; participation and employment rates by sex and age                                                                                                                                                                            | BLS API                   | 1         |
| Places                | `/data/places/`      | County wages and jobs (QCEW), county unemployment (LAUS), transfer income share (BEA), SNAP reach, state minimum wages, EITC claims (IRS)                                                                                                                                                 | public downloads and APIs | 2         |
| Wages                 | `/data/wages/`       | Real hourly wages since 1982 by percentile, age, education third, and sex, from Ben's public replication package (decided 2026-12-29: use the published EIG method, not EPI's and not a new one). Published BLS series (Employment Cost Index, median weekly earnings) can be added later | CPS microdata via IPUMS   | 3 (built) |
| Policy simulations    | `/data/simulations/` | The 80-80 subsidy by state, a $25 floor by county, labeled as modeled                                                                                                                                                                                                                     | EIG model, holiday-lab    | 4         |

Not to be shown: unpublished EIG work, purchased election data, anything read straight from a repo marked internal, and unreviewed modeled estimates presented as measurements.

## How updates work

Two scheduled tasks on the research machine. Both work in a separate clone of the site at `C:\Users\Research\site-automation\bnglasner.github.io`, so they never touch a checkout Ben is working in.

Each run does the same thing:

1. Reset the automation clone to `origin/main`.
2. Run the update script.
3. Validate the output. If validation fails, stop, keep the last good files, and write the reason to the log.
4. If the files changed, commit them and push to `main`. The push triggers the site's normal deploy.
5. Append one line to `C:\Users\Research\site-automation\logs\`.

| Task                        | Script                            | When (Eastern)                              | Changes                    |
| --------------------------- | --------------------------------- | ------------------------------------------- | -------------------------- |
| `bnglasner-site-labor-data` | `bin/update_labor_data.py`        | Daily at 8:40 a.m., 9:10 a.m. and 1:00 p.m. | `assets/data/labor/*.json` |
| `bnglasner-site-scholar`    | `bin/update_scholar_citations.py` | Mondays at 7:00 a.m.                        | `_data/citations.yml`      |

- The labor task runs daily rather than on BLS's calendar. It commits only when a series has a new or revised value, so most runs do nothing. This also picks up CPI and the Employment Cost Index on their own release days.
- Both tasks run when Ben is logged in, and run at the next opportunity if the machine was off or asleep at the scheduled time.
- The BLS key is read from `C:\Users\Research\Documents\.Renviron`. It is never written to the repo or the log.
- The GitHub Actions schedule for citations is removed. The workflow stays for manual runs.

## Data files

- `assets/data/labor/series.json`: every series, with its label, unit, and monthly values from 2016.
- `assets/data/labor/meta.json`: when the pull ran, the latest month for each survey, and notes that a reader needs (for example, a month BLS did not publish).
- `assets/data/labor/vintages/`: one small file per pull that changed something, so revisions can be shown later.

`bin/validate_labor_data.py` checks the files before every commit and in the deploy workflow: required series present, no gaps other than the ones listed in `meta.json`, values inside plausible ranges, latest month not older than the previous file.

## Phase 1 build list

1. `bin/labor_series.csv`: the series list (headline, groups, industries, pay, prices).
2. `bin/update_labor_data.py` and `bin/validate_labor_data.py`.
3. `assets/js/data-charts.js` and `_sass/_data.scss`.
4. `_pages/data.md`, `_pages/data-jobs.md`, `_pages/data-groups.md`.
5. Nav change: Data in, Day Job to the hub.
6. `bin/automation/`: the two runner scripts and the task definitions, with a README.
7. Deploy workflow: add the validation step. `.prettierignore`: the data files.
8. Site memory and header comment updated to match.

## Checks before it ships

- The validator passes on a real pull.
- Every chart's latest value matches the BLS number for that series and month, checked by hand for the headline series.
- Pages checked at 390, 768 and 1280 px, in light and dark mode, with no console errors.
- A dry run of each scheduled task, then one real run of each.

## Open items for Ben

- EIG: this overlaps EIG's own jobs-day work, and phase 4 uses EIG's model. Ben decides whether to clear it with EIG.
- Wage method for phase 3: settled 2026-12-29. The page runs the public replication package unmodified.
- New pulls needed later: JOLTS, jobless claims, state payrolls, a current state safety-net policy table.
