#!/usr/bin/env python3
"""Run one scheduled site update on this machine: pull, validate, commit, push.

    python run_update.py labor   [--no-push]
    python run_update.py scholar [--no-push]
    python run_update.py wages   [--no-push]

Windows Task Scheduler calls the installed copy of this file (see install.ps1). It works
only inside its own clone of the site, HOME/bnglasner.github.io, which it resets to
origin/main at the start of every run, so it never touches a checkout someone is working
in. It commits only the files its job owns, and only when they changed and passed their
checks. A push to main triggers the site's normal deploy. Each run appends to
HOME/logs/<job>.log; the last line of a run is OK, NOCHANGE, SKIP or FAIL.

HOME is the folder this file is installed in (C:\\Users\\Research\\site-automation).
"""
import datetime, pathlib, shutil, subprocess, sys

HOME = pathlib.Path(__file__).resolve().parent
CLONE = HOME / "bnglasner.github.io"
VENV_PY = HOME / "venv" / "Scripts" / "python.exe"
JOBS = {
    "labor": dict(paths=["assets/data/labor"], needs="bin/update_labor_data.py", message="chore: Update labor market data"),
    "scholar": dict(paths=["_data/citations.yml"], needs="bin/update_scholar_citations.py", message="Update Google Scholar citations"),
    "wages": dict(paths=["assets/data/wages"], needs="bin/wages/update_wages.R", message="chore: Update wage data"),
}
WAGES = HOME / "wages"  # working area of bin/wages/update_wages.R: the replication package and the microdata, never committed
RSCRIPT = next(iter(sorted(pathlib.Path("C:/Program Files/R").glob("R-*/bin/Rscript.exe"), reverse=True)), "Rscript")


class Fail(Exception):
    pass


def main():
    job = sys.argv[1] if len(sys.argv) > 1 else ""
    if job not in JOBS:
        sys.exit("usage: run_update.py labor|scholar|wages [--no-push]")
    push = "--no-push" not in sys.argv
    (HOME / "logs").mkdir(exist_ok=True)
    log = open(HOME / "logs" / f"{job}.log", "a", encoding="utf-8")

    def say(msg):
        log.write(f"{datetime.datetime.now():%Y-%m-%d %H:%M:%S}  {msg}\n")
        log.flush()

    def run(cmd, timeout=300, check=True):
        p = subprocess.run(cmd, cwd=CLONE, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        out = (p.stdout + p.stderr).strip()
        if check and p.returncode != 0:
            raise Fail(f"{' '.join(map(str, cmd[:4]))} exited {p.returncode}: {out[-600:]}")
        return out

    J = JOBS[job]
    say(f"start {job}")
    try:
        run(["git", "fetch", "--quiet", "origin", "main"], 120)
        run(["git", "checkout", "--quiet", "-B", "main", "origin/main"])
        run(["git", "reset", "--quiet", "--hard", "origin/main"])
        run(["git", "clean", "-fdq", "--"] + J["paths"])
        if not (CLONE / J["needs"]).exists():
            say(f"SKIP  {J['needs']} is not on main yet")
            return 0
        if job == "labor":
            old = HOME / "logs" / "series.previous.json"
            cur = CLONE / "assets/data/labor/series.json"
            if cur.exists():
                shutil.copyfile(cur, old)
            say(run([sys.executable, "bin/update_labor_data.py"], 300).splitlines()[0])
            say(run([sys.executable, "bin/validate_labor_data.py"] + (["--against", str(old)] if old.exists() else []), 60))
        elif job == "wages":
            # update_wages.R asks IPUMS whether a new CPS month exists and, only then, reruns the
            # replication package (hours). Its last line is NOCHANGE, "OK through YYYY-MM" or FAIL.
            old = HOME / "logs" / "wages.previous.json"
            cur = CLONE / "assets/data/wages/series.json"
            if cur.exists():
                shutil.copyfile(cur, old)
            out = run([str(RSCRIPT), "bin/wages/update_wages.R", "--working-dir", str(WAGES)], 6 * 3600)
            say((out.splitlines() or ["no output"])[-1][:300])
            say(run([sys.executable, "bin/wages/tables_to_json.py", str(WAGES / "package" / "output" / "tables")], 120).splitlines()[0])
            say(run([sys.executable, "bin/wages/validate_wages_data.py"] + (["--against", str(old)] if old.exists() else []), 60))
        else:
            if not VENV_PY.exists():
                raise Fail(f"{VENV_PY} is missing; run install.ps1")
            out = run([str(VENV_PY), "bin/update_scholar_citations.py"], 600)
            say(out.splitlines()[-1] if out else "no output")
            # refuse a truncated file: Scholar sometimes returns a partial profile
            run([str(VENV_PY), "-c", "import yaml,sys; d=yaml.safe_load(open('_data/citations.yml')); sys.exit(0 if d and len(d.get('papers') or {})>=5 else 1)"], 60)
        if not run(["git", "status", "--porcelain", "--"] + J["paths"]):
            say("NOCHANGE")
            return 0
        changed = run(["git", "diff", "--name-only"]).splitlines() + run(["git", "ls-files", "--others", "--exclude-standard"]).splitlines()
        other = [f for f in changed if not any(f.strip().startswith(p) for p in J["paths"])]
        if other:
            raise Fail(f"unexpected changes outside {J['paths']}: {other[:5]}")
        run(["git", "add", "--"] + J["paths"])
        run(["git", "commit", "--quiet", "-m", J["message"]])
        if push:
            run(["git", "push", "--quiet", "origin", "main"], 180)
        say(f"OK    committed{' and pushed' if push else ' (not pushed)'}: {run(['git', 'log', '--oneline', '-1'])}")
        return 0
    except (Fail, subprocess.TimeoutExpired) as e:
        say(f"FAIL  {str(e)[:900]}")
        try:  # leave the clone clean; the last good files stay on main
            run(["git", "reset", "--quiet", "--hard", "origin/main"], check=False)
            run(["git", "clean", "-fdq", "--"] + J["paths"], check=False)
        except Exception:
            pass
        return 1
    finally:
        log.close()


if __name__ == "__main__":
    sys.exit(main())
