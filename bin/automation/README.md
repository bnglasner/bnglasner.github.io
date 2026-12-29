# Scheduled updates on Ben's research machine

Two Windows scheduled tasks keep generated data on the site current. They replaced GitHub's scheduler on 2026-12-29: GitHub started the weekly job 9 to 20 hours late, and Google Scholar throttled its runners.

| Task                        | Runs (Eastern)                                          | Script                                                        | Files it may change   |
| --------------------------- | ------------------------------------------------------- | ------------------------------------------------------------- | --------------------- |
| `bnglasner-site-labor-data` | BLS release days at 8:40 a.m., 9:10 a.m., and 1:00 p.m. | `bin/update_labor_data.py`, then `bin/validate_labor_data.py` | `assets/data/labor/`  |
| `bnglasner-site-scholar`    | Mondays at 7:00 a.m.                                    | `bin/update_scholar_citations.py`                             | `_data/citations.yml` |

## How a run works

`run_update.py` does the same thing for both jobs:

1. Resets its own clone of the site to `origin/main`. The clone lives in `C:\Users\Research\site-automation\bnglasner.github.io` and nothing else uses it, so a run never touches a checkout someone is working in.
2. Runs the update script.
3. Checks the result. A failed check stops the run and leaves the last good files on `main`.
4. Commits the job's own files if they changed, and pushes to `main`. The push triggers the normal deploy.
5. Appends to `C:\Users\Research\site-automation\logs\<job>.log`. Each run ends with `OK`, `NOCHANGE`, `SKIP`, or `FAIL`.

## When the labor task pulls

Task Scheduler starts the labor task three times every day, but it pulls from BLS only when a release is due:

- On the days BLS publishes the jobs report (Employment Situation) or the Consumer Price Index, from the 8:30 a.m. release time on. The dates are in `bin/bls_release_calendar.csv`.
- On a later day, if the data file has not changed since the most recent release. This catches up after the machine was off or a pull failed.

On every other day the run logs `SKIP` with the date of the next release and contacts nothing but GitHub.

**Once a year:** add the next year's dates to `bin/bls_release_calendar.csv` from the BLS release schedule (bls.gov/schedule/news_release/). If the calendar runs out, the task goes back to pulling on every run and says so in the log, so the pages do not go stale.

To pull outside the calendar, run `python C:\Users\Research\site-automation\run_update.py labor --force`.

## Requirements

- Both tasks run only while Ben is logged in, and start at the next opportunity after a missed time.
- The BLS key is read from `C:\Users\Research\Documents\.Renviron` (`BLS_API_KEY`). It is never written to the repo or a log. Without it the script still runs under the public limits.
- Pushing uses Ben's saved GitHub sign-in.

## Install, change, remove

```powershell
powershell -ExecutionPolicy Bypass -File bin\automation\install.ps1
```

Run it again after changing `run_update.py` or the schedule: the tasks use the installed copy in `C:\Users\Research\site-automation\`, not the one in a working checkout.

```powershell
Start-ScheduledTask -TaskName bnglasner-site-labor-data
```

```powershell
Unregister-ScheduledTask -TaskName bnglasner-site-labor-data, bnglasner-site-scholar -Confirm:$false
```

To test without pushing, run `python C:\Users\Research\site-automation\run_update.py labor --no-push`.
