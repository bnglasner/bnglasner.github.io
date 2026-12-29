#!/usr/bin/env python3
"""Wrap the built Day Job game as a Jekyll page.

The game is one self-contained HTML file built outside this repo (holiday-lab/day-job: `python code/03_pack.py`
writes day-job.html). This script copies it to _pages/day-job.html under front matter that gives it the /day-job/
address and a tab in the top navigation. The body sits inside a Liquid raw block so Jekyll passes it through untouched.

Usage: python3 bin/sync_day_job.py /path/to/day-job.html
"""
import pathlib, sys

FRONT = """---
layout: none
permalink: /day-job/
title: Day Job
description: "A daily guessing game: name the occupation from what it pays and how its work divides across activities."
nav: true
nav_order: 7
---
"""
src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
if "endraw" in src:
    sys.exit("The game file contains a Liquid endraw tag; it cannot be wrapped safely.")
out = pathlib.Path(__file__).resolve().parent.parent / "_pages" / "day-job.html"
out.write_text(FRONT + "{% raw %}" + src.rstrip("\n") + "{% endraw %}\n", encoding="utf-8", newline="\n")
print(f"wrote {out} ({out.stat().st_size:,} bytes)")
