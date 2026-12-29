---
layout: page
permalink: /data/wages/
title: Wages
description: "Real hourly wages in the United States since 1982, across the wage distribution and by age, education, and sex, from Current Population Survey microdata."
nav: false
redesign_2026: true
---

{% comment %}
Part of the Data section (plan: docs/plans/2026-12-29-data-dashboard.md). No number is
written in this page: assets/js/data-charts.js draws every tile and chart from
assets/data/wages/ when the page loads. Those files are copied, column for column, from
the tables of the public replication package named below (bin/wages/README.md); nothing
is re-estimated here. Headings and captions say what a chart shows, never what it means.
{% endcomment %}

<div
  class="data-page"
  data-series-url="{{ '/assets/data/wages/series.json' | relative_url }}"
  data-meta-url="{{ '/assets/data/wages/meta.json' | relative_url }}"
  data-ranges="1982|2000|2015|2y"
  data-range-default="1982"
  data-source-name="the replication package"
  data-source-url="https://github.com/EIG-Research/EIG-Wage-Figure-Explain-Everything-replication"
  data-source-link="github.com/EIG-Research"
>
  <p class="data-crumbs">
    <a href="{{ '/data/' | relative_url }}">Data</a> / Wages. See also <a href="{{ '/data/jobs/' | relative_url }}">Jobs report</a> and
    <a href="{{ '/data/groups/' | relative_url }}">Labor market by group</a>.
  </p>

  <p class="research-intro">
    Hourly wages after inflation since 1982, at five points of the wage distribution and by age, education, and sex. The series
    extend the analysis behind
    <a href="https://agglomerations.eig.org/p/the-chart-that-explains-work-in-america">The Chart that Explains Work in America</a>,
    written with Cardiff Garcia for the Economic Innovation Group, to the latest month of data.
  </p>
  <p class="prose">
    The estimates come from the outgoing rotation groups of the Current Population Survey, the monthly household survey that also
    produces the unemployment rate, using microdata from IPUMS-CPS. Wages are in December 2025 dollars, adjusted with the Personal
    Consumption Expenditures price index. Unless a chart says otherwise, each point is an average over the latest 12 months, which
    steadies a noisy monthly survey and also means a change shows up gradually. The code and every method decision are in the
    <a href="https://github.com/EIG-Research/EIG-Wage-Figure-Explain-Everything-replication">public replication package</a>.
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
      The figures and charts on this page are drawn with JavaScript. The same numbers are in
      <a href="{{ '/assets/data/wages/series.json' | relative_url }}">this site's data file</a>, and the tables they come from are in
      the <a href="https://github.com/EIG-Research/EIG-Wage-Figure-Explain-Everything-replication">replication package</a>.
    </p>
  </noscript>

  <div class="data-tiles">
    <div class="data-tile" data-tile="p50" data-label="Median hourly wage, 12-month average" data-compare="year"></div>
    <div class="data-tile" data-tile="p10" data-label="10th percentile hourly wage, 12-month average" data-compare="year"></div>
    <div class="data-tile" data-tile="p90" data-label="90th percentile hourly wage, 12-month average" data-compare="year"></div>
  </div>

  <div class="data-range" data-range></div>

  <div class="data-section">
    <h2>The median wage</h2>
    <p class="prose">
      Half of wage and salary workers earn more per hour than the median and half earn less. The single-month estimate is shown
      beside the 12-month average to show how much the survey moves from month to month.
    </p>
    <figure
      class="data-figure"
      id="median-wage"
      data-chart="line"
      data-series="p50 p50_month"
      data-claim="p50"
      data-compare="p50_month"
      data-labels="12-month average|Single month"
      data-file="real-median-hourly-wage"
    >
      <h3 class="data-figure__title">Median real hourly wage, 12-month average and single month</h3>
      <p class="data-figure__unit">December 2025 dollars per hour</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section">
    <h2>Across the wage distribution</h2>
    <p class="prose">
      The 10th percentile is the wage that one worker in 10 earns less than; the 90th percentile is the wage that one worker in 10
      earns more than. The second chart sets each percentile to 100 in December 1982, so a value of 150 means the wage has grown 50
      percent after inflation.
    </p>
    <figure
      class="data-figure"
      id="wage-percentiles"
      data-chart="line"
      data-series="p50 p10 p90"
      data-claim="p50"
      data-compare="p10"
      data-labels="Median|10th percentile|90th percentile"
      data-file="real-hourly-wage-percentiles"
    >
      <h3 class="data-figure__title">Real hourly wage at the 10th percentile, the median, and the 90th percentile</h3>
      <p class="data-figure__unit">December 2025 dollars per hour, 12-month average</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
    <figure
      class="data-figure"
      id="wage-percentiles-indexed"
      data-chart="multiples"
      data-series="p10_index p25_index p75_index p90_index"
      data-labels="10th percentile|25th percentile|75th percentile|90th percentile"
      data-baseline="p50_index"
      data-baseline-label="Median"
      data-file="real-hourly-wage-percentiles-indexed"
    >
      <h3 class="data-figure__title">Real hourly wage growth at four percentiles, against the median</h3>
      <p class="data-figure__unit">Index, December 1982 = 100, 12-month average</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
    <figure
      class="data-figure"
      id="wage-ratios"
      data-chart="line"
      data-series="r90_50 r50_10"
      data-claim="r90_50"
      data-compare="r50_10"
      data-labels="90th percentile to median|Median to 10th percentile"
      data-file="hourly-wage-ratios"
    >
      <h3 class="data-figure__title">Wage ratios: the 90th percentile to the median, and the median to the 10th percentile</h3>
      <p class="data-figure__unit">Ratio of hourly wages, 12-month pooled sample</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section">
    <h2>By age</h2>
    <p class="prose">Median wages for six age groups, each against the median for all workers. Every panel uses the same scale.</p>
    <figure
      class="data-figure"
      id="wage-by-age"
      data-chart="multiples"
      data-series="age_le18 age_19_24 age_25_34 age_35_54 age_55_64 age_65_plus"
      data-labels="18 and younger|19 to 24|25 to 34|35 to 54|55 to 64|65 and older"
      data-baseline="p50"
      data-baseline-label="All workers"
      data-file="real-median-hourly-wage-by-age"
    >
      <h3 class="data-figure__title">Median real hourly wage by age, against the median for all workers</h3>
      <p class="data-figure__unit">December 2025 dollars per hour, 12-month average</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section">
    <h2>By education</h2>
    <p class="prose">
      Each year, people ages 25 to 64 are ranked by schooling and split into thirds, and every worker is placed in a third by that
      year's cutoffs. Each third is therefore the same share of the population in every year, even as schooling has risen. The chart
      shows the median wage of workers in each third.
    </p>
    <figure
      class="data-figure"
      id="wage-by-education"
      data-chart="line"
      data-series="educ_top educ_bottom educ_middle"
      data-claim="educ_top"
      data-compare="educ_bottom"
      data-labels="Most-educated third|Least-educated third|Middle third"
      data-file="real-median-hourly-wage-by-education-third"
    >
      <h3 class="data-figure__title">Median real hourly wage by education third</h3>
      <p class="data-figure__unit">December 2025 dollars per hour, 12-month pooled sample</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section">
    <h2>Men and women</h2>
    <p class="prose">
      Each line is the median wage for that group, set to 100 in December 1982. The chart compares growth, not levels: a higher line
      means faster growth since 1982, not higher pay.
    </p>
    <figure
      class="data-figure"
      id="wage-growth-by-sex"
      data-chart="line"
      data-series="p50_women_index p50_men_index"
      data-claim="p50_women_index"
      data-compare="p50_men_index"
      data-labels="Women|Men"
      data-file="real-median-hourly-wage-growth-by-sex"
    >
      <h3 class="data-figure__title">Median real hourly wage growth for women and for men</h3>
      <p class="data-figure__unit">Index, December 1982 = 100, 12-month average</p>
      <div class="data-figure__plot" data-plot><p class="data-figure__loading">Loading the chart.</p></div>
    </figure>
  </div>

  <div class="data-section">
    <h2>How this updates</h2>
    <p class="prose">
      IPUMS posts each month of survey microdata after the jobs report. A scheduled script on my research machine checks for a new
      month, reruns the replication package, and copies its tables to this site. Only the resulting statistics are published; the
      microdata are not redistributed. Earlier months can change slightly when the price index or the survey data are revised. Months in the current year also shift a little as later months arrive, because the method estimates usual hours for some salaried workers from the full year of data.
    </p>
  </div>

  <p class="data-crumbs">Back to <a href="{{ '/data/' | relative_url }}">Data</a>.</p>
</div>

<script defer src="{{ '/assets/js/data-charts.js' | relative_url }}"></script>
