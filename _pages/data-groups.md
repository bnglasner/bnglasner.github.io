---
layout: page
permalink: /data/groups/
title: Labor market by group
description: "U.S. unemployment by sex, race and ethnicity, age, and education, and participation and employment for men and women ages 25 to 54."
nav: false
redesign_2026: true
---

{% comment %}
Part of the Data section (plan: docs/plans/2026-12-29-data-dashboard.md). No number is
written in this page: assets/js/data-charts.js draws every tile and chart from
assets/data/labor/ when the page loads; its header comment documents the data
attributes. Groups are small multiples, each in teal against the overall rate in grey;
do not give groups their own colours. Headings and captions say what a chart shows,
never what it means.
{% endcomment %}

<div
  class="data-page"
  data-series-url="{{ '/assets/data/labor/series.json' | relative_url }}"
  data-meta-url="{{ '/assets/data/labor/meta.json' | relative_url }}"
>
  <p class="data-crumbs">
    <a href="{{ '/data/' | relative_url }}">Data</a> / Labor market by group. See also
    <a href="{{ '/data/jobs/' | relative_url }}">Jobs report</a>.
  </p>

  <p class="research-intro">
    Unemployment rates for groups of workers, each drawn against the overall rate, from the household survey of the Bureau of Labor
    Statistics (BLS). All series are seasonally adjusted. Within each chart, every panel uses the same vertical scale.
  </p>
  <p class="prose">
    These rates come from a survey. Estimates for smaller groups rest on fewer respondents, so they move more from month to month
    than the overall rate, and a single month's change can be sampling noise. Read several months together.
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
      The figures and charts on this page are drawn with JavaScript from statistics published by the U.S. Bureau of Labor Statistics.
      The same numbers are in <a href="{{ '/assets/data/labor/series.json' | relative_url }}">this site's data file</a> and at
      <a href="https://www.bls.gov/">bls.gov</a>.
    </p>
  </noscript>

  <div class="data-tiles">
    <div class="data-tile" data-tile="unemp" data-label="Unemployment rate, overall" data-compare="prior year"></div>
    <div class="data-tile" data-tile="epop_prime_men" data-label="Employment rate, men 25 to 54" data-compare="prior year"></div>
    <div class="data-tile" data-tile="epop_prime_women" data-label="Employment rate, women 25 to 54" data-compare="prior year"></div>
  </div>

  <div class="data-range" data-range></div>

  <div class="data-section" id="sex">
    <h2>Unemployment by sex</h2>
    <p class="prose">The rates for men and women cover ages 20 and older. The overall rate covers ages 16 and older.</p>
    <figure
      class="data-figure"
      id="unemployment-by-sex"
      data-chart="multiples"
      data-series="unemp_men unemp_women"
      data-labels="Men, 20 and older|Women, 20 and older"
      data-baseline="unemp"
      data-baseline-label="Overall rate"
      data-file="bls-unemployment-by-sex"
    >
      <h3 class="data-figure__title">Unemployment rate for men and for women, against the overall rate</h3>
      <p class="data-figure__unit">Percent, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="race-ethnicity">
    <h2>Unemployment by race and ethnicity</h2>
    <p class="prose">
      The categories are those BLS publishes. People of Hispanic or Latino ethnicity may be of any race, so the groups overlap.
    </p>
    <figure
      class="data-figure"
      id="unemployment-by-race"
      data-chart="multiples"
      data-series="unemp_white unemp_black unemp_hispanic unemp_asian"
      data-labels="White|Black or African American|Hispanic or Latino|Asian"
      data-baseline="unemp"
      data-baseline-label="Overall rate"
      data-file="bls-unemployment-by-race-and-ethnicity"
    >
      <h3 class="data-figure__title">Unemployment rate by race and ethnicity, against the overall rate</h3>
      <p class="data-figure__unit">Percent, ages 16 and older, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="age">
    <h2>Unemployment by age</h2>
    <p class="prose">Four age groups that together cover everyone ages 16 and older.</p>
    <figure
      class="data-figure"
      id="unemployment-by-age"
      data-chart="multiples"
      data-series="unemp_1619 unemp_2024 unemp_2554 unemp_55"
      data-labels="Ages 16 to 19|Ages 20 to 24|Ages 25 to 54|Ages 55 and older"
      data-baseline="unemp"
      data-baseline-label="Overall rate"
      data-file="bls-unemployment-by-age"
    >
      <h3 class="data-figure__title">Unemployment rate by age, against the overall rate</h3>
      <p class="data-figure__unit">Percent, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="education">
    <h2>Unemployment by education</h2>
    <p class="prose">The rates by education cover ages 25 and older. The overall rate covers ages 16 and older.</p>
    <figure
      class="data-figure"
      id="unemployment-by-education"
      data-chart="multiples"
      data-series="unemp_lths unemp_hs unemp_somecol unemp_ba"
      data-labels="Less than a high school diploma|High school graduates, no college|Some college or associate degree|Bachelor's degree or higher"
      data-baseline="unemp"
      data-baseline-label="Overall rate"
      data-file="bls-unemployment-by-education"
    >
      <h3 class="data-figure__title">Unemployment rate by education, against the overall rate</h3>
      <p class="data-figure__unit">Percent, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="prime-age-by-sex">
    <h2>Participation and employment, men and women ages 25 to 54</h2>
    <p class="prose">
      The participation rate is the share of people who have a job or are looking for one. The employment rate is the share with a
      job.
    </p>
    <div class="data-figure-row">
      <figure
        class="data-figure"
        id="participation-by-sex"
        data-chart="line"
        data-series="lfpr_prime_men lfpr_prime_women"
        data-claim="lfpr_prime_men"
        data-compare="lfpr_prime_women"
        data-labels="Men|Women"
        data-file="bls-prime-age-participation-by-sex"
      >
        <h3 class="data-figure__title">Labor force participation rate, men and women ages 25 to 54</h3>
        <p class="data-figure__unit">Percent of the population ages 25 to 54, seasonally adjusted</p>
        <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
      </figure>
      <figure
        class="data-figure"
        id="employment-by-sex"
        data-chart="line"
        data-series="epop_prime_men epop_prime_women"
        data-claim="epop_prime_men"
        data-compare="epop_prime_women"
        data-labels="Men|Women"
        data-file="bls-prime-age-employment-by-sex"
      >
        <h3 class="data-figure__title">Employment rate, men and women ages 25 to 54</h3>
        <p class="data-figure__unit">Percent of the population ages 25 to 54, seasonally adjusted</p>
        <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
      </figure>
    </div>
  </div>

  <p class="data-crumbs">
    Back to <a href="{{ '/data/' | relative_url }}">Data</a>, or on to <a href="{{ '/data/jobs/' | relative_url }}">Jobs report</a>.
  </p>
</div>

<script defer src="{{ '/assets/js/data-charts.js' | relative_url }}"></script>
