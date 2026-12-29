---
layout: page
permalink: /data/
title: Data
description: "Current public statistics on U.S. jobs, pay, and unemployment, charted from Bureau of Labor Statistics data and updated automatically."
nav: true
nav_order: 7
redesign_2026: true
---

{% comment %}
The Data hub (plan: docs/plans/2026-12-29-data-dashboard.md). No number is written in
this page: assets/js/data-charts.js reads assets/data/labor/ when the page loads and
fills the tiles. Charts update by themselves. Any interpretive sentence is written and
dated by Ben; there is none yet, so do not add one.
{% endcomment %}

<div
  class="data-page"
  data-series-url="{{ '/assets/data/labor/series.json' | relative_url }}"
  data-meta-url="{{ '/assets/data/labor/meta.json' | relative_url }}"
>
  <p class="research-intro">
    These pages chart public statistics on the U.S. labor market. Scripts in this site's repository collect each series from the
    Bureau of Labor Statistics (BLS), and the charts redraw themselves when new data are published. The charts describe; they do not
    interpret. Any commentary is written and dated by me, and it is kept apart from the charts.
  </p>

  <p class="data-status" data-status aria-live="polite">Loading the latest figures.</p>
  <noscript>
    <style>
      .data-status,
      .data-tiles,
      .data-range,
      .data-figure__loading {
        display: none;
      }
    </style>
    <p class="data-note">
      The figures on this page are drawn with JavaScript from statistics published by the U.S. Bureau of Labor Statistics. The same
      numbers are in <a href="{{ '/assets/data/labor/series.json' | relative_url }}">this site's data file</a> and at
      <a href="https://www.bls.gov/">bls.gov</a>.
    </p>
  </noscript>

  <div class="data-tiles">
    <div class="data-tile" data-tile="payrolls:change" data-label="Payroll jobs, monthly change" data-compare="prior"></div>
    <div class="data-tile" data-tile="unemp" data-label="Unemployment rate" data-compare="prior year"></div>
    <div class="data-tile" data-tile="u6" data-label="U-6 rate" data-compare="prior year"></div>
    <div class="data-tile" data-tile="epop_prime" data-label="Employment rate, ages 25 to 54" data-compare="prior year"></div>
    <div class="data-tile" data-tile="ahe:pct12" data-label="Hourly pay, 12-month change" data-compare="prior"></div>
    <div class="data-tile" data-tile="ahe:realpct12" data-label="Hourly pay after inflation, 12-month change" data-compare="prior"></div>
  </div>

  <div class="work-card-grid">
    <div class="work-card work-card--academic">
      <span class="work-card__eyebrow">Monthly</span>
      <h2 class="work-card__title"><a href="{{ '/data/jobs/' | relative_url }}">Jobs report</a></h2>
      <p class="work-card__finding">
        Payroll employment, unemployment and U-6, the employment rate for ages 25 to 54, hourly pay before and after inflation, jobs by
        industry, and measures of slack.
      </p>
    </div>
    <div class="work-card work-card--academic">
      <span class="work-card__eyebrow">Monthly</span>
      <h2 class="work-card__title"><a href="{{ '/data/groups/' | relative_url }}">Labor market by group</a></h2>
      <p class="work-card__finding">
        Unemployment by sex, race and ethnicity, age, and education, each against the overall rate, plus participation and employment for
        men and women ages 25 to 54.
      </p>
    </div>
    <div class="work-card work-card--academic">
      <span class="work-card__eyebrow">Monthly</span>
      <h2 class="work-card__title"><a href="{{ '/data/wages/' | relative_url }}">Wages</a></h2>
      <p class="work-card__finding">
        Hourly wages after inflation since 1982, across the wage distribution and by age, education, and sex, from Current Population
        Survey microdata.
      </p>
    </div>
    <div class="work-card work-card--policy">
      <span class="work-card__eyebrow">Daily game</span>
      <h2 class="work-card__title"><a href="{{ '/day-job/' | relative_url }}">Day Job</a></h2>
      <p class="work-card__finding">A daily game: name the occupation from its pay and task mix.</p>
    </div>
  </div>

  <div class="data-section" id="how-this-updates">
    <h2>How this updates</h2>
    <p class="prose">
      A scheduled script asks the BLS public data API for every series three times a day. When a value is new or revised, the script
      checks the file for gaps and implausible values, saves it to this site's repository, and the site rebuilds. If a check fails, the
      pages keep the last good file.
    </p>
    <p class="prose">
      Each chart reads that file when the page loads and states the month its data run through. BLS revises earlier months, so a chart
      always shows the current estimate, which can differ from the number first reported. The
      <a href="https://github.com/bnglasner/bnglasner.github.io/blob/main/bin/labor_series.csv" target="_blank" rel="noopener noreferrer"
        >series list</a
      >
      and the
      <a href="https://github.com/bnglasner/bnglasner.github.io/blob/main/bin/update_labor_data.py" target="_blank" rel="noopener noreferrer"
        >update script</a
      >
      are public.
    </p>
  </div>

  <p class="data-note" id="coming-next">Coming next: Places and Policy simulations.</p>
</div>

<script defer src="{{ '/assets/js/data-charts.js' | relative_url }}"></script>
