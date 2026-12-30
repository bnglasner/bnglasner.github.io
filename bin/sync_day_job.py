#!/usr/bin/env python3
"""Wrap the built Workle game (called Day Job until 2026-12-30) as a Jekyll page.

The game is one self-contained HTML file built outside this repo (holiday-lab/day-job: `python code/03_pack.py`
writes day-job.html). This script copies it to _pages/workle.html under front matter that gives it the /workle/
address; _pages/day-job.html redirects the old /day-job/ address there. The Data hub (/data/) links to it. The body sits inside a Liquid raw block so Jekyll passes it through untouched.

Usage: python3 bin/sync_day_job.py /path/to/day-job.html
"""
import pathlib, sys

FRONT = """---
layout: none
permalink: /workle/
title: Workle
description: "A daily guessing game: name the occupation from what it pays and how its work divides across activities."
nav: false
---
"""
src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
if "endraw" in src:
    sys.exit("The game file contains a Liquid endraw tag; it cannot be wrapped safely.")
out = pathlib.Path(__file__).resolve().parent.parent / "_pages" / "workle.html"
out.write_text(FRONT + "{% raw %}" + src.rstrip("\n") + "{% endraw %}\n", encoding="utf-8", newline="\n")
print(f"wrote {out} ({out.stat().st_size:,} bytes)")
