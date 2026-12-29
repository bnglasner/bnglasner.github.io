---
layout: page
permalink: /data/jobs/
title: Jobs report
description: "The monthly U.S. jobs report in charts: payroll employment, unemployment, pay, industries, and slack, from Bureau of Labor Statistics data."
nav: false
redesign_2026: true
---

{% comment %}
Part of the Data section (plan: docs/plans/2026-12-29-data-dashboard.md). No number is
written in this page: assets/js/data-charts.js draws every tile and chart from
assets/data/labor/ when the page loads; its header comment documents the data
attributes. Headings and captions say what a chart shows, never what it means.
{% endcomment %}

<div
  class="data-page"
  data-series-url="{{ '/assets/data/labor/series.json' | relative_url }}"
  data-meta-url="{{ '/assets/data/labor/meta.json' | relative_url }}"
>
  <p class="data-crumbs">
    <a href="{{ '/data/' | relative_url }}">Data</a> / Jobs report. See also
    <a href="{{ '/data/groups/' | relative_url }}">Labor market by group</a>.
  </p>

  <p class="research-intro">
    The headline measures from the monthly Employment Situation release of the Bureau of Labor Statistics (BLS), with hourly pay set
    against consumer prices. Payroll and pay figures come from the survey of employers; unemployment, participation, and employment
    rates come from the survey of households. All series are seasonally adjusted, and earlier months reflect the latest BLS revisions.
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
    <div class="data-tile" data-tile="payrolls:change" data-label="Payroll jobs, monthly change" data-compare="prior"></div>
    <div class="data-tile" data-tile="unemp" data-label="Unemployment rate" data-compare="prior year"></div>
    <div class="data-tile" data-tile="u6" data-label="U-6 rate" data-compare="prior year"></div>
    <div class="data-tile" data-tile="epop_prime" data-label="Employment rate, ages 25 to 54" data-compare="prior year"></div>
    <div class="data-tile" data-tile="ahe:pct12" data-label="Hourly pay, 12-month change" data-compare="prior"></div>
    <div class="data-tile" data-tile="ahe:realpct12" data-label="Hourly pay after inflation, 12-month change" data-compare="prior"></div>
  </div>

  <div class="data-range" data-range></div>

  <div class="data-section" id="payrolls">
    <h2>Payroll employment</h2>
    <p class="prose">
      Each bar is the change in nonfarm payroll employment from the month before. The line averages the three most recent monthly
      changes.
    </p>
    <figure
      class="data-figure"
      id="payroll-change"
      data-chart="bars"
      data-series="payrolls:change payrolls:avg3"
      data-claim="payrolls:change"
      data-compare="payrolls:avg3"
      data-labels="Monthly change|Three-month average"
      data-file="bls-payroll-employment-change"
    >
      <h3 class="data-figure__title">Monthly change in nonfarm payroll employment, with the three-month average</h3>
      <p class="data-figure__unit">Thousands of jobs, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="unemployment">
    <h2>Unemployment and U-6</h2>
    <p class="prose">
      The unemployment rate counts people without a job who looked for work in the past four weeks. U-6 adds people marginally
      attached to the labor force and people working part time for economic reasons.
    </p>
    <figure
      class="data-figure"
      id="unemployment-u6"
      data-chart="line"
      data-series="unemp u6"
      data-claim="unemp"
      data-compare="u6"
      data-labels="Unemployment rate|U-6"
      data-file="bls-unemployment-and-u6"
    >
      <h3 class="data-figure__title">Unemployment rate and the U-6 rate</h3>
      <p class="data-figure__unit">Percent, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="prime-age">
    <h2>Employment and participation, ages 25 to 54</h2>
    <p class="prose">
      The employment rate is the share of people ages 25 to 54 with a job. The participation rate adds those who are unemployed and
      looking for work.
    </p>
    <figure
      class="data-figure"
      id="prime-age-rates"
      data-chart="line"
      data-series="epop_prime lfpr_prime"
      data-claim="epop_prime"
      data-compare="lfpr_prime"
      data-labels="Employment rate|Participation rate"
      data-file="bls-prime-age-employment-and-participation"
    >
      <h3 class="data-figure__title">Employment rate and labor force participation rate, ages 25 to 54</h3>
      <p class="data-figure__unit">Percent of the population ages 25 to 54, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="pay">
    <h2>Hourly pay growth, before and after inflation</h2>
    <p class="prose">
      Both lines are the change from 12 months earlier in average hourly earnings of all private-sector employees. The second line
      first divides earnings by the Consumer Price Index for All Urban Consumers.
    </p>
    <figure
      class="data-figure"
      id="pay-growth"
      data-chart="line"
      data-series="ahe:realpct12 ahe:pct12"
      data-claim="ahe:realpct12"
      data-compare="ahe:pct12"
      data-labels="After inflation|Before inflation"
      data-file="bls-hourly-pay-growth"
    >
      <h3 class="data-figure__title">Average hourly earnings, change from 12 months earlier, before and after inflation</h3>
      <p class="data-figure__unit">Percent, all private-sector employees, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="industries">
    <h2>Jobs by industry</h2>
    <p class="prose">
      Payroll employment change in each major industry over the latest month and over the latest 12 months. The two columns use
      different scales. This chart does not follow the period control.
    </p>
    <figure
      class="data-figure"
      id="industry-change"
      data-chart="hbars"
      data-series="ind_mining ind_construction ind_manufacturing ind_trade ind_information ind_finance ind_professional ind_edhealth ind_leisure ind_other ind_government"
      data-columns="change change12"
      data-labels="Mining and logging|Construction|Manufacturing|Trade, transportation, and utilities|Information|Financial activities|Professional and business services|Private education and health services|Leisure and hospitality|Other services|Government"
      data-file="bls-jobs-by-industry"
    >
      <h3 class="data-figure__title">Change in payroll employment by industry, over one month and over 12 months</h3>
      <p class="data-figure__unit">Thousands of jobs, seasonally adjusted</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section" id="slack">
    <h2>Slack</h2>
    <p class="prose">
      Three measures of unused labor: the share of unemployed people who have been looking for 27 weeks or more, the number of people
      working part time who want full-time work, and employment at temporary help agencies.
    </p>
    <div class="data-figure-row">
      <figure
        class="data-figure"
        id="long-term-share"
        data-chart="line"
        data-series="ltu:share:unemployed"
        data-labels="Unemployed 27 weeks or more, share of the unemployed"
        data-file="bls-long-term-unemployed-share"
      >
        <h3 class="data-figure__title">People unemployed 27 weeks or more, as a share of all unemployed people</h3>
        <p class="data-figure__unit">Percent, seasonally adjusted</p>
        <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
      </figure>
      <figure
        class="data-figure"
        id="part-time-economic"
        data-chart="line"
        data-series="pter"
        data-labels="Part time for economic reasons"
        data-file="bls-part-time-for-economic-reasons"
      >
        <h3 class="data-figure__title">People working part time for economic reasons</h3>
        <p class="data-figure__unit">Thousands of people, seasonally adjusted</p>
        <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
      </figure>
      <figure
        class="data-figure"
        id="temporary-help"
        data-chart="line"
        data-series="temp"
        data-labels="Temporary help services employment"
        data-file="bls-temporary-help-employment"
      >
        <h3 class="data-figure__title">Employment in temporary help services</h3>
        <p class="data-figure__unit">Thousands of jobs, seasonally adjusted</p>
        <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
      </figure>
    </div>
  </div>

  <p class="data-crumbs">
    Back to <a href="{{ '/data/' | relative_url }}">Data</a>, or on to
    <a href="{{ '/data/groups/' | relative_url }}">Labor market by group</a>.
  </p>
</div>

<script defer src="{{ '/assets/js/data-charts.js' | relative_url }}"></script>
