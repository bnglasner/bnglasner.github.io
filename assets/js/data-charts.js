/*
 * Charts and stat tiles for the Data section (/data/ and the pages under it).
 *
 * One dependency-free script. It fetches the series.json and meta.json a page
 * names once, then fills every placeholder the page declares with data
 * attributes. No number lives in a page: every value drawn here comes from
 * those two files. assets/data/labor/ is rewritten by bin/update_labor_data.py
 * when BLS publishes; assets/data/wages/ by bin/wages/ when IPUMS posts a new
 * month of the Current Population Survey.
 *
 * Vocabulary (see docs/plans/2026-12-29-data-dashboard.md):
 *
 *   Page root      [data-series-url][data-meta-url]   where the two files live
 *                    data-ranges="1982|2000|2y"  range buttons: a start year, or 2y
 *                    data-range-default="2000"   the one selected at load
 *                    data-source-name, data-source-url  where the error state points
 *                  meta.json may also carry: source (the source line), updated_label,
 *                  gap_clause, and shade {from, to, label}, a span drawn behind every
 *                  time series.
 *   Status line    [data-status]                      "Data through ..." or the error
 *   Range control  [data-range]                       filled with the three range buttons
 *   Stat tile      [data-tile="TOKEN"] data-label, data-compare="prior year"
 *   Figure         <figure data-chart="line|bars|multiples|hbars" data-series="TOKEN TOKEN">
 *                    data-claim="TOKEN"     the teal series (default: the first)
 *                    data-compare="TOKEN"   the amber series
 *                    data-labels="A|B"      display names, in data-series order
 *                    data-baseline="TOKEN"  multiples: the grey line in every panel
 *                    data-baseline-label    multiples: its name
 *                    data-columns="change change12"  hbars: one bar column per transform
 *                    data-file="name"       stem of the CSV download
 *                  The figure holds an element with [data-plot]; the script draws there
 *                  and appends the note, source line, download link, and table.
 *
 *   TOKEN is key[:transform[:other]], with key from bin/labor_series.csv:
 *     level (default)   the published value
 *     change            difference from the prior month
 *     avg3              three-month average of the monthly change
 *     change12          difference from 12 months earlier
 *     pct12             percent change from 12 months earlier
 *     real              deflated by the cpi series, in latest-month dollars
 *     realpct12         pct12 of the series divided by cpi
 *     share:other       the series as a percent of another series
 *   A missing input month makes the result missing; nothing is interpolated.
 *
 * Colour comes only from CSS (see _sass/_data.scss): teal for the claim,
 * amber for the comparison, a neutral for context. The SVG carries class
 * names, never colours, so dark mode needs no redraw.
 */
(function () {
  "use strict";

  var root = document.querySelector("[data-series-url]");
  if (!root) {
    return;
  }

  var SVG_NS = "http://www.w3.org/2000/svg";
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MINUS = "\u2212";
  var TIMEOUT_MS = 8000;
  var BLS_URL = "https://www.bls.gov/";

  // Range buttons: a four-digit id starts the charts in that January; "2y" shows the last two years.
  var RANGES = (root.getAttribute("data-ranges") || "2016|2022|2y").split("|").map(function (id) {
    return { id: id, label: id === "2y" ? "Last two years" : "Since " + id };
  });
  var SOURCE_NAME = root.getAttribute("data-source-name") || "the U.S. Bureau of Labor Statistics";
  // The error state links here. Only an https address from the page is accepted.
  var SOURCE_URL = BLS_URL;
  try {
    var declared = new URL(root.getAttribute("data-source-url") || BLS_URL);
    if (declared.protocol === "https:") {
      SOURCE_URL = declared.href;
    }
  } catch (error) {
    SOURCE_URL = BLS_URL;
  }
  var SOURCE_LINK = root.getAttribute("data-source-link") || "bls.gov";

  var UNIT_DECIMALS = { percent: 1, thousands: 0, dollars: 2, hours: 1, index: 1, ratio: 2 };

  var state = {
    data: null,
    meta: null,
    startYear: 0,
    startMonth: 0,
    length: 0,
    range: root.getAttribute("data-range-default") || "2022",
    cache: {},
    figures: [],
  };

  // ---------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text != null) {
      node.textContent = text;
    }
    return node;
  }

  function svgEl(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (name) {
        node.setAttribute(name, attrs[name]);
      });
    }
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  function clear(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function isNum(value) {
    return typeof value === "number" && isFinite(value);
  }

  function round(value, places) {
    var factor = Math.pow(10, places);
    return Math.round(value * factor) / factor;
  }

  function monthParts(index) {
    var total = state.startYear * 12 + (state.startMonth - 1) + index;
    return { year: Math.floor(total / 12), month: (total % 12) + 1 };
  }

  function monthLabel(index) {
    var parts = monthParts(index);
    return MONTHS[parts.month - 1] + " " + parts.year;
  }

  function monthShort(index) {
    var parts = monthParts(index);
    return MONTHS[parts.month - 1].slice(0, 3) + " " + parts.year;
  }

  function monthIso(index) {
    var parts = monthParts(index);
    return parts.year + "-" + (parts.month < 10 ? "0" : "") + parts.month;
  }

  function isoToIndex(iso) {
    var bits = String(iso).split("-");
    return (Number(bits[0]) - state.startYear) * 12 + (Number(bits[1]) - state.startMonth);
  }

  function isoToLabel(iso) {
    var bits = String(iso).split("-");
    var month = MONTHS[Number(bits[1]) - 1];
    return month ? month + " " + bits[0] : String(iso);
  }

  function withCommas(text) {
    var bits = text.split(".");
    bits[0] = bits[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return bits.join(".");
  }

  // Display format. `signed` puts a plus on gains; the minus is a true minus sign.
  function formatValue(value, unit, signed, decimals) {
    if (!isNum(value)) {
      return "no data";
    }
    var places = decimals != null ? decimals : UNIT_DECIMALS[unit] != null ? UNIT_DECIMALS[unit] : 1;
    var rounded = round(value, places);
    var body = withCommas(Math.abs(rounded).toFixed(places));
    var sign = rounded < 0 ? MINUS : signed && rounded > 0 ? "+" : "";
    if (unit === "percent") {
      return sign + body + "%";
    }
    if (unit === "dollars") {
      return sign + "$" + body;
    }
    return sign + body;
  }

  function csvCell(value) {
    var text = value == null ? "" : String(value);
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  // ---------------------------------------------------------------------
  // Series tokens and transforms
  // ---------------------------------------------------------------------

  function parseToken(token) {
    var bits = token.split(":");
    return { token: token, key: bits[0], transform: bits[1] || "level", other: bits[2] || null };
  }

  function rawValues(key) {
    var series = state.data.series[key];
    if (!series) {
      throw new Error("Unknown series: " + key);
    }
    return series.values;
  }

  function mapValues(fn) {
    var out = [];
    for (var i = 0; i < state.length; i++) {
      var value = fn(i);
      out.push(isNum(value) ? value : null);
    }
    return out;
  }

  function ratio(a, b) {
    return mapValues(function (i) {
      return isNum(a[i]) && isNum(b[i]) && b[i] !== 0 ? a[i] / b[i] : null;
    });
  }

  function difference(values, lag) {
    return mapValues(function (i) {
      return i >= lag && isNum(values[i]) && isNum(values[i - lag]) ? values[i] - values[i - lag] : null;
    });
  }

  function percentChange(values, lag) {
    return mapValues(function (i) {
      return i >= lag && isNum(values[i]) && isNum(values[i - lag]) && values[i - lag] !== 0 ? (values[i] / values[i - lag] - 1) * 100 : null;
    });
  }

  function lastValid(values, upTo) {
    for (var i = upTo == null ? values.length - 1 : upTo; i >= 0; i--) {
      if (isNum(values[i])) {
        return i;
      }
    }
    return -1;
  }

  function compute(token) {
    if (state.cache[token]) {
      return state.cache[token];
    }
    var spec = parseToken(token);
    var base = rawValues(spec.key);
    var out;
    if (spec.transform === "level") {
      out = mapValues(function (i) {
        return base[i];
      });
    } else if (spec.transform === "change") {
      out = difference(base, 1);
    } else if (spec.transform === "change12") {
      out = difference(base, 12);
    } else if (spec.transform === "avg3") {
      var monthly = difference(base, 1);
      out = mapValues(function (i) {
        return i >= 2 && isNum(monthly[i]) && isNum(monthly[i - 1]) && isNum(monthly[i - 2])
          ? (monthly[i] + monthly[i - 1] + monthly[i - 2]) / 3
          : null;
      });
    } else if (spec.transform === "pct12") {
      out = percentChange(base, 12);
    } else if (spec.transform === "real") {
      var cpi = rawValues("cpi");
      var anchor = lastValid(cpi);
      var deflated = ratio(base, cpi);
      out = mapValues(function (i) {
        return anchor >= 0 && isNum(deflated[i]) ? deflated[i] * cpi[anchor] : null;
      });
    } else if (spec.transform === "realpct12") {
      out = percentChange(ratio(base, rawValues("cpi")), 12);
    } else if (spec.transform === "share") {
      var whole = rawValues(spec.other);
      out = mapValues(function (i) {
        return isNum(base[i]) && isNum(whole[i]) && whole[i] !== 0 ? (base[i] / whole[i]) * 100 : null;
      });
    } else {
      throw new Error("Unknown transform: " + spec.transform);
    }
    state.cache[token] = out;
    return out;
  }

  function tokenUnit(spec) {
    if (spec.transform === "pct12" || spec.transform === "realpct12" || spec.transform === "share") {
      return "percent";
    }
    return state.data.series[spec.key].unit;
  }

  function tokenSigned(spec) {
    return (
      spec.transform === "change" ||
      spec.transform === "change12" ||
      spec.transform === "avg3" ||
      spec.transform === "pct12" ||
      spec.transform === "realpct12"
    );
  }

  // Every published series a token depends on.
  function tokenInputs(spec) {
    var keys = [spec.key];
    if (spec.transform === "real" || spec.transform === "realpct12") {
      keys.push("cpi");
    }
    if (spec.transform === "share" && spec.other) {
      keys.push(spec.other);
    }
    return keys;
  }

  function buildSeries(tokens, labels, claim, compare) {
    return tokens.map(function (token, position) {
      var spec = parseToken(token);
      var role = "context";
      if (token === claim || (!claim && position === 0)) {
        role = "claim";
      } else if (token === compare) {
        role = "compare";
      }
      return {
        token: token,
        spec: spec,
        label: labels[position] || state.data.series[spec.key].label,
        values: compute(token),
        unit: tokenUnit(spec),
        signed: tokenSigned(spec),
        role: role,
        mark: "line",
      };
    });
  }

  function rangeBounds() {
    var last = state.length - 1;
    var first = 0;
    if (state.range === "2y") {
      first = last - 24;
    } else if (/^\d{4}$/.test(state.range)) {
      first = isoToIndex(state.range + "-01");
    }
    return { first: Math.max(0, Math.min(first, last)), last: last };
  }

  // ---------------------------------------------------------------------
  // Notes, source line, download, table
  // ---------------------------------------------------------------------

  function surveyOf(key) {
    if (state.data.series[key].survey) {
      return state.data.series[key].survey;
    }
    var id = state.data.series[key].id || "";
    if (id.indexOf("CES") === 0) {
      return "payroll";
    }
    if (id.indexOf("CU") === 0) {
      return "prices";
    }
    return "household";
  }

  var SURVEY_NAMES = { payroll: "Payroll survey", household: "Household survey", prices: "Price index", wages: "Wage" };

  function sourceText(seriesList) {
    var through = (state.meta && state.meta.through) || {};
    var seen = [];
    seriesList.forEach(function (series) {
      tokenInputs(series.spec).forEach(function (key) {
        var survey = surveyOf(key);
        if (seen.indexOf(survey) < 0) {
          seen.push(survey);
        }
      });
    });
    var months = seen
      .map(function (survey) {
        return through[survey];
      })
      .filter(Boolean);
    var same = months.every(function (month) {
      return month === months[0];
    });
    var text = "Source: " + ((state.meta && state.meta.source) || "U.S. Bureau of Labor Statistics") + ".";
    if (!months.length) {
      return text;
    }
    if (same) {
      return text + " Data through " + isoToLabel(months[0]) + ".";
    }
    return (
      text +
      " " +
      seen
        .filter(function (survey) {
          return through[survey];
        })
        .map(function (survey) {
          return SURVEY_NAMES[survey] + " data through " + isoToLabel(through[survey]);
        })
        .join("; ") +
      "."
    );
  }

  // Months with no value inside the plotted span, and why.
  function gapNote(seriesList, first, last) {
    var published = [];
    var derived = [];
    var reasons = [];
    seriesList.forEach(function (series) {
      var start = -1;
      var end = lastValid(series.values, last);
      for (var i = first; i <= last; i++) {
        if (isNum(series.values[i])) {
          start = i;
          break;
        }
      }
      if (start < 0 || end < start) {
        return;
      }
      for (var j = start; j <= end; j++) {
        if (isNum(series.values[j])) {
          continue;
        }
        var unpublished = false;
        tokenInputs(series.spec).forEach(function (key) {
          var input = state.data.series[key];
          if (isNum(input.values[j])) {
            return;
          }
          unpublished = true;
          var prefix = monthIso(j) + ":";
          (input.notes || []).forEach(function (note) {
            if (note.indexOf(prefix) === 0) {
              var reason = note.slice(prefix.length).trim().replace(/\.$/, "");
              if (reasons.indexOf(reason) < 0) {
                reasons.push(reason);
              }
            }
          });
        });
        var list = unpublished ? published : derived;
        if (list.indexOf(j) < 0) {
          list.push(j);
        }
      }
    });
    if (!published.length && !derived.length) {
      return "";
    }
    function names(list) {
      var sorted = list.slice().sort(function (a, b) {
        return a - b;
      });
      var labels = sorted.map(monthLabel);
      if (labels.length <= 2) {
        return labels.join(" and ");
      }
      return labels.slice(0, -1).join(", ") + ", and " + labels[labels.length - 1];
    }
    var text = "";
    if (published.length) {
      var clause = state.meta && state.meta.gap_clause;
      text = "No value is drawn for " + names(published) + ", " + (clause || "which BLS did not publish") + ".";
      if (reasons.length) {
        text += clause
          ? " " + reasons[0].charAt(0).toUpperCase() + reasons.join("; ").slice(1) + "."
          : " BLS note: \u201c" + reasons.join("; ") + ".\u201d";
      }
    }
    if (derived.length) {
      text += (text ? " " : "") + "No value is drawn for " + names(derived) + ", because the calculation needs an unpublished month.";
    }
    return text + " Gaps are left as breaks, not filled in.";
  }

  // The note under a time series: what the shaded span marks, then any gaps.
  function plotNote(seriesList, first, last) {
    var shade = state.meta && state.meta.shade;
    var text = "";
    if (shade && isoToIndex(shade.to) > first && isoToIndex(shade.from) < last) {
      text = "Shaded, " + isoToLabel(shade.from) + " to " + isoToLabel(shade.to) + ": " + shade.label + ".";
    }
    var gaps = gapNote(seriesList, first, last);
    return text && gaps ? text + " " + gaps : text || gaps;
  }

  function seriesIdsText(seriesList) {
    var ids = [];
    var tables = [];
    seriesList.forEach(function (series) {
      tokenInputs(series.spec).forEach(function (key) {
        var id = state.data.series[key].id;
        if (id && ids.indexOf(id) < 0) {
          ids.push(id);
        }
        var table = String(state.data.series[key].table || "").split(":")[0];
        if (table && tables.indexOf(table) < 0) {
          tables.push(table);
        }
      });
    });
    if (!ids.length) {
      return tables.length ? "Replication package tables: " + tables.join(", ") + "." : "";
    }
    return "BLS series: " + ids.join(", ") + ".";
  }

  function unitWord(unit) {
    return unit === "percent" ? "%" : unit;
  }

  function seriesCsv(seriesList) {
    var rows = [
      ["month"].concat(
        seriesList.map(function (series) {
          return series.label + " (" + unitWord(series.unit) + ")";
        })
      ),
    ];
    for (var i = 0; i < state.length; i++) {
      rows.push(
        [monthIso(i)].concat(
          seriesList.map(function (series) {
            return isNum(series.values[i]) ? round(series.values[i], 4) : "";
          })
        )
      );
    }
    return rows
      .map(function (row) {
        return row.map(csvCell).join(",");
      })
      .join("\r\n");
  }

  function seriesTable(seriesList, first, last, captionText) {
    var table = el("table", "data-table__table");
    table.appendChild(el("caption", "data-table__caption", captionText));
    var head = el("thead");
    var headRow = el("tr");
    var corner = el("th", null, "Month");
    corner.setAttribute("scope", "col");
    headRow.appendChild(corner);
    seriesList.forEach(function (series) {
      var th = el("th", null, series.label);
      th.setAttribute("scope", "col");
      headRow.appendChild(th);
    });
    head.appendChild(headRow);
    table.appendChild(head);
    var body = el("tbody");
    for (var i = last; i >= first; i--) {
      var row = el("tr");
      var month = el("th", null, monthShort(i));
      month.setAttribute("scope", "row");
      row.appendChild(month);
      for (var s = 0; s < seriesList.length; s++) {
        row.appendChild(el("td", null, formatValue(seriesList[s].values[i], seriesList[s].unit, seriesList[s].signed)));
      }
      body.appendChild(row);
    }
    table.appendChild(body);
    return table;
  }

  // The parts every figure carries below its plot. Built once per figure and
  // refilled on each render, so an open table stays open across a range change.
  function figureFooter(figure) {
    var parts = figure._parts;
    if (parts) {
      return parts;
    }
    parts = {};
    parts.note = el("p", "data-figure__note");
    parts.note.hidden = true;
    parts.source = el("p", "data-figure__source");
    parts.sourceText = el("span", "data-figure__source-text");
    parts.download = el("a", "data-figure__download", "Download the data");
    parts.source.appendChild(parts.sourceText);
    parts.source.appendChild(document.createTextNode(" "));
    parts.source.appendChild(parts.download);
    parts.details = el("details", "data-table");
    parts.details.appendChild(el("summary", "data-table__summary", "Show the data as a table"));
    parts.tableWrap = el("div", "data-table__scroll");
    parts.tableWrap.setAttribute("tabindex", "0");
    parts.tableWrap.setAttribute("role", "region");
    parts.ids = el("p", "data-table__ids");
    parts.details.appendChild(parts.tableWrap);
    parts.details.appendChild(parts.ids);
    figure.appendChild(parts.note);
    figure.appendChild(parts.source);
    figure.appendChild(parts.details);
    figure._parts = parts;
    return parts;
  }

  function fillFooter(figure, options) {
    var parts = figureFooter(figure);
    parts.note.textContent = options.note || "";
    parts.note.hidden = !options.note;
    parts.sourceText.textContent = options.source;
    if (parts.blobUrl) {
      URL.revokeObjectURL(parts.blobUrl);
    }
    parts.blobUrl = URL.createObjectURL(new Blob([options.csv], { type: "text/csv;charset=utf-8" }));
    parts.download.href = parts.blobUrl;
    parts.download.setAttribute("download", (figure.getAttribute("data-file") || figure.id || "bls-data") + ".csv");
    clear(parts.tableWrap);
    parts.tableWrap.setAttribute("aria-label", "Data table: " + options.title);
    parts.tableWrap.appendChild(options.table);
    parts.ids.textContent = options.ids;
  }

  function figureTitle(figure) {
    var title = figure.querySelector(".data-figure__title");
    return title ? title.textContent.trim() : "Chart";
  }

  function figureUnit(figure) {
    var unit = figure.querySelector(".data-figure__unit");
    return unit ? unit.textContent.trim() : "";
  }

  // ---------------------------------------------------------------------
  // Scales
  // ---------------------------------------------------------------------

  // The finest round step that keeps the axis to `most` ticks or fewer.
  function niceTicks(min, max, most) {
    if (min === max) {
      min -= 1;
      max += 1;
    }
    var power = Math.pow(10, Math.floor(Math.log((max - min) / most) / Math.LN10));
    var multiples = [1, 2, 2.5, 5, 10, 20, 25, 50, 100];
    var step = power;
    var start = 0;
    var end = 0;
    for (var m = 0; m < multiples.length; m++) {
      step = multiples[m] * power;
      start = Math.floor(min / step + 1e-9) * step;
      end = Math.ceil(max / step - 1e-9) * step;
      if (Math.round((end - start) / step) + 1 <= most) {
        break;
      }
    }
    var ticks = [];
    for (var value = start; value <= end + step * 1e-6; value += step) {
      ticks.push(round(value, 6));
    }
    var decimals = 0;
    while (decimals < 3 && Math.abs(round(step, decimals) - step) > 1e-9) {
      decimals++;
    }
    return { ticks: ticks, min: ticks[0], max: ticks[ticks.length - 1], decimals: decimals };
  }

  function extent(seriesList, first, last, includeZero) {
    var min = Infinity;
    var max = -Infinity;
    seriesList.forEach(function (series) {
      for (var i = first; i <= last; i++) {
        var value = series.values[i];
        if (isNum(value)) {
          min = Math.min(min, value);
          max = Math.max(max, value);
        }
      }
    });
    if (min === Infinity) {
      return null;
    }
    if (includeZero) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    return { min: min, max: max };
  }

  function tickText(value, decimals) {
    var body = withCommas(Math.abs(value).toFixed(decimals));
    return (value < 0 ? MINUS : "") + body;
  }

  // ---------------------------------------------------------------------
  // The time-series plot: lines, or columns with lines over them
  // ---------------------------------------------------------------------

  var ROLE_LINE = { claim: "dc-line dc-line--claim", compare: "dc-line dc-line--compare", context: "dc-line dc-line--context" };
  var ROLE_BAR = { claim: "dc-bar dc-bar--claim", compare: "dc-bar dc-bar--compare", context: "dc-bar dc-bar--context" };
  var ROLE_DOT = { claim: "dc-dot dc-dot--claim", compare: "dc-dot dc-dot--compare", context: "dc-dot dc-dot--context" };
  var ROLE_KEY = { claim: "data-key data-key--claim", compare: "data-key data-key--compare", context: "data-key data-key--context" };
  var DRAW_ORDER = { context: 0, compare: 1, claim: 2 };

  function barPath(x, width, yZero, yValue) {
    var left = x - width / 2;
    var right = x + width / 2;
    var radius = Math.min(3, width / 2, Math.abs(yValue - yZero));
    var bend = yValue < yZero ? radius : -radius;
    return (
      "M" +
      left.toFixed(2) +
      "," +
      yZero.toFixed(2) +
      "V" +
      (yValue + bend).toFixed(2) +
      "Q" +
      left.toFixed(2) +
      "," +
      yValue.toFixed(2) +
      " " +
      (left + radius).toFixed(2) +
      "," +
      yValue.toFixed(2) +
      "H" +
      (right - radius).toFixed(2) +
      "Q" +
      right.toFixed(2) +
      "," +
      yValue.toFixed(2) +
      " " +
      right.toFixed(2) +
      "," +
      (yValue + bend).toFixed(2) +
      "V" +
      yZero.toFixed(2) +
      "Z"
    );
  }

  /*
   * options: series, first, last, height, domain ({min, max}, optional),
   * tickCount, endNames (name the lines at their ends), endLabels (which
   * roles get an end label), label (accessible name).
   */
  function drawPlot(container, options) {
    clear(container);
    var seriesList = options.series;
    var first = options.first;
    var last = options.last;
    var count = last - first + 1;
    var width = Math.max(220, Math.floor(container.clientWidth || 600));
    var height = options.height;
    var hasBars = seriesList.some(function (series) {
      return series.mark === "bar";
    });

    var range = options.domain || extent(seriesList, first, last, hasBars);
    if (!range) {
      container.appendChild(el("p", "data-figure__message", "No values to draw for this period."));
      return;
    }
    var scale = niceTicks(range.min, range.max, options.tickCount || 7);
    var endRoles = options.endLabels || ["claim", "compare", "context"];

    // End labels: the latest value, and the name where there is room.
    var ends = [];
    seriesList.forEach(function (series) {
      if (endRoles.indexOf(series.role) < 0) {
        return;
      }
      var index = lastValid(series.values, last);
      if (index < first) {
        return;
      }
      ends.push({
        series: series,
        index: index,
        value: formatValue(series.values[index], series.unit, series.signed),
        name: options.endNames ? series.label : "",
      });
    });
    var labelWidth = 0;
    ends.forEach(function (end) {
      labelWidth = Math.max(labelWidth, end.value.length * 7.4 + (end.name ? end.name.length * 6.3 + 6 : 0));
    });

    var tickLabels = scale.ticks.map(function (tick) {
      return tickText(tick, scale.decimals);
    });
    var tickWidth = 0;
    tickLabels.forEach(function (label) {
      tickWidth = Math.max(tickWidth, label.length * 6.7);
    });

    var margin = { top: 12, right: Math.ceil(labelWidth + 14), bottom: 26, left: Math.ceil(tickWidth + 10) };
    var plotWidth = Math.max(60, width - margin.left - margin.right);
    var plotHeight = height - margin.top - margin.bottom;
    var band = plotWidth / count;
    var step = count > 1 ? plotWidth / (count - 1) : 0;

    function x(index) {
      return hasBars ? margin.left + (index - first + 0.5) * band : margin.left + (index - first) * step;
    }
    function y(value) {
      return margin.top + plotHeight - ((value - scale.min) / (scale.max - scale.min)) * plotHeight;
    }

    var wrap = el("div", "dc-plot");
    wrap.setAttribute("tabindex", "0");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", options.label + ". Use the left and right arrow keys to read the values month by month.");
    var svg = svgEl(
      "svg",
      { class: "dc-svg", width: width, height: height, viewBox: "0 0 " + width + " " + height, "aria-hidden": "true", focusable: "false" },
      wrap
    );

    // Grid and y-axis values.
    scale.ticks.forEach(function (tick, position) {
      var ty = y(tick);
      svgEl("line", { class: tick === 0 ? "dc-grid dc-grid--zero" : "dc-grid", x1: margin.left, x2: margin.left + plotWidth, y1: ty, y2: ty }, svg);
      var label = svgEl("text", { class: "dc-tick", x: margin.left - 8, y: ty + 3.5, "text-anchor": "end" }, svg);
      label.textContent = tickLabels[position];
    });

    // A span the data file marks, drawn behind the series (meta.json "shade").
    var shade = state.meta && state.meta.shade;
    if (shade && !hasBars) {
      var from = Math.max(first, isoToIndex(shade.from));
      var to = Math.min(last, isoToIndex(shade.to));
      if (to > from) {
        svgEl("rect", { class: "dc-shade", x: x(from), y: margin.top, width: x(to) - x(from), height: plotHeight }, svg);
      }
    }

    // X axis: a tick and a label at each January.
    var baseline = margin.top + plotHeight;
    var yearWidth = 12 * (hasBars ? band : step);
    var every = Math.max(1, Math.ceil(46 / Math.max(1, yearWidth)));
    for (var i = first; i <= last; i++) {
      var parts = monthParts(i);
      if (parts.month === 1) {
        // On a long span, tick only the labelled years; a tick every year turns into a hatch.
        if (yearWidth >= 8 || parts.year % every === 0) {
          svgEl("line", { class: "dc-axis-tick", x1: x(i), x2: x(i), y1: baseline, y2: baseline + 5 }, svg);
        }
        if (parts.year % every === 0) {
          var anchor = x(i) > margin.left + plotWidth - 16 ? "end" : x(i) < margin.left + 16 ? "start" : "middle";
          var yearLabel = svgEl("text", { class: "dc-tick", x: x(i), y: baseline + 18, "text-anchor": anchor }, svg);
          yearLabel.textContent = String(parts.year);
        }
      } else if (count <= 40 && (parts.month === 4 || parts.month === 7 || parts.month === 10)) {
        svgEl("line", { class: "dc-axis-tick dc-axis-tick--minor", x1: x(i), x2: x(i), y1: baseline, y2: baseline + 3 }, svg);
      }
    }

    // Marks: columns first, then lines from context up to the claim.
    var barWidth = Math.min(24, Math.max(1, band - (band >= 8 ? 2 : band >= 4 ? 1 : 0.5)));
    var bars = {};
    var ordered = seriesList.slice().sort(function (a, b) {
      return DRAW_ORDER[a.role] - DRAW_ORDER[b.role];
    });
    ordered.forEach(function (series) {
      if (series.mark !== "bar") {
        return;
      }
      var zero = y(Math.max(scale.min, Math.min(0, scale.max)));
      for (var b = first; b <= last; b++) {
        if (!isNum(series.values[b]) || series.values[b] === 0) {
          continue;
        }
        bars[b] = svgEl("path", { class: ROLE_BAR[series.role], d: barPath(x(b), barWidth, zero, y(series.values[b])) }, svg);
      }
    });
    ordered.forEach(function (series) {
      if (series.mark === "bar") {
        return;
      }
      var path = "";
      var pen = false;
      for (var p = first; p <= last; p++) {
        var value = series.values[p];
        if (!isNum(value)) {
          pen = false;
          continue;
        }
        var alone = !pen && !(p < last && isNum(series.values[p + 1]));
        if (alone) {
          svgEl("circle", { class: ROLE_DOT[series.role] + " dc-dot--lone", cx: x(p), cy: y(value), r: 2 }, svg);
        }
        path += (pen ? "L" : "M") + x(p).toFixed(2) + "," + y(value).toFixed(2);
        pen = true;
      }
      if (path) {
        svgEl("path", { class: ROLE_LINE[series.role], d: path }, svg);
      }
    });

    // End dots and labels, nudged apart where two lines finish close together.
    ends.forEach(function (end) {
      end.y = y(end.series.values[end.index]);
      end.labelY = end.y;
    });
    var sortedEnds = ends.slice().sort(function (a, b) {
      return a.y - b.y;
    });
    var gap = 14;
    for (var pass = 0; pass < 6; pass++) {
      for (var e = 1; e < sortedEnds.length; e++) {
        var overlap = sortedEnds[e - 1].labelY + gap - sortedEnds[e].labelY;
        if (overlap > 0) {
          sortedEnds[e - 1].labelY -= overlap / 2;
          sortedEnds[e].labelY += overlap / 2;
        }
      }
    }
    sortedEnds.forEach(function (end) {
      end.labelY = Math.max(margin.top + 4, Math.min(baseline - 2, end.labelY));
    });
    ends.forEach(function (end) {
      var ex = x(end.index);
      if (end.series.mark !== "bar") {
        svgEl("circle", { class: ROLE_DOT[end.series.role], cx: ex, cy: end.y, r: 4 }, svg);
      }
      var text = svgEl("text", { class: "dc-end", x: ex + (end.series.mark === "bar" ? barWidth / 2 + 5 : 9), y: end.labelY + 4 }, svg);
      var valueSpan = svgEl("tspan", { class: "dc-end__value" }, text);
      valueSpan.textContent = end.value;
      if (end.name) {
        var nameSpan = svgEl("tspan", { class: "dc-end__name", dx: 6 }, text);
        nameSpan.textContent = end.name;
      }
    });

    // Hover and keyboard layer.
    var cross = svgEl("line", { class: "dc-cross", y1: margin.top, y2: baseline, x1: 0, x2: 0, visibility: "hidden" }, svg);
    var hoverDots = seriesList.map(function (series) {
      return series.mark === "bar"
        ? null
        : svgEl("circle", { class: ROLE_DOT[series.role] + " dc-dot--hover", r: 4, cx: 0, cy: 0, visibility: "hidden" }, svg);
    });
    var hit = svgEl("rect", { class: "dc-hit", x: margin.left, y: 0, width: plotWidth, height: height }, svg);

    var tip = el("div", "dc-tip");
    tip.hidden = true;
    var live = el("p", "dc-live");
    live.setAttribute("aria-live", "polite");
    wrap.appendChild(tip);
    wrap.appendChild(live);
    container.appendChild(wrap);

    var current = -1;
    var litBar = null;

    function show(index, announce) {
      index = Math.max(first, Math.min(last, index));
      current = index;
      var cx = x(index);
      cross.setAttribute("x1", cx);
      cross.setAttribute("x2", cx);
      cross.setAttribute("visibility", "visible");
      if (litBar) {
        litBar.classList.remove("dc-bar--lit");
      }
      litBar = bars[index] || null;
      if (litBar) {
        litBar.classList.add("dc-bar--lit");
      }
      clear(tip);
      tip.appendChild(el("p", "dc-tip__month", monthLabel(index)));
      var spoken = [];
      seriesList.forEach(function (series, position) {
        var value = series.values[index];
        var dot = hoverDots[position];
        if (dot) {
          if (isNum(value)) {
            dot.setAttribute("cx", cx);
            dot.setAttribute("cy", y(value));
            dot.setAttribute("visibility", "visible");
          } else {
            dot.setAttribute("visibility", "hidden");
          }
        }
        var row = el("p", "dc-tip__row");
        row.appendChild(el("span", ROLE_KEY[series.role] + (series.mark === "bar" ? " data-key--bar" : "")));
        row.appendChild(el("strong", "dc-tip__value", formatValue(value, series.unit, series.signed)));
        row.appendChild(el("span", "dc-tip__name", series.label));
        tip.appendChild(row);
        spoken.push(series.label + " " + formatValue(value, series.unit, series.signed));
      });
      tip.hidden = false;
      var tipWidth = tip.offsetWidth || 160;
      var left = cx + 12;
      // Flip to the left of the crosshair before the box would cover the end labels.
      if (left + tipWidth > margin.left + plotWidth) {
        left = cx - 12 - tipWidth;
      }
      tip.style.left = Math.max(2, left) + "px";
      tip.style.top = margin.top + "px";
      if (announce) {
        live.textContent = monthLabel(index) + ": " + spoken.join("; ") + ".";
      }
    }

    function hide() {
      cross.setAttribute("visibility", "hidden");
      hoverDots.forEach(function (dot) {
        if (dot) {
          dot.setAttribute("visibility", "hidden");
        }
      });
      if (litBar) {
        litBar.classList.remove("dc-bar--lit");
        litBar = null;
      }
      tip.hidden = true;
    }

    function indexAt(event) {
      var box = svg.getBoundingClientRect();
      var px = ((event.clientX - box.left) / Math.max(1, box.width)) * width - margin.left;
      return first + (hasBars ? Math.floor(px / band) : Math.round(px / Math.max(1e-6, step)));
    }

    hit.addEventListener("pointermove", function (event) {
      show(indexAt(event), false);
    });
    hit.addEventListener("pointerdown", function (event) {
      show(indexAt(event), false);
    });
    hit.addEventListener("pointerleave", function () {
      if (document.activeElement !== wrap) {
        hide();
      }
    });
    wrap.addEventListener("focus", function () {
      show(current >= first ? current : last, true);
    });
    wrap.addEventListener("blur", hide);
    wrap.addEventListener("keydown", function (event) {
      var target = null;
      if (event.key === "ArrowLeft") {
        target = (current < 0 ? last : current) - 1;
      } else if (event.key === "ArrowRight") {
        target = (current < 0 ? last : current) + 1;
      } else if (event.key === "Home") {
        target = first;
      } else if (event.key === "End") {
        target = last;
      } else if (event.key === "Escape") {
        hide();
        return;
      }
      if (target != null) {
        event.preventDefault();
        show(target, true);
      }
    });
  }

  function legend(seriesList, last) {
    var list = el("ul", "data-legend");
    seriesList.forEach(function (series) {
      var item = el("li", "data-legend__item");
      item.appendChild(el("span", ROLE_KEY[series.role] + (series.mark === "bar" ? " data-key--bar" : "")));
      item.appendChild(el("span", "data-legend__name", series.label));
      var index = lastValid(series.values, last);
      if (index >= 0) {
        item.appendChild(el("strong", "data-legend__value", formatValue(series.values[index], series.unit, series.signed)));
      }
      list.appendChild(item);
    });
    return list;
  }

  // ---------------------------------------------------------------------
  // Figure forms
  // ---------------------------------------------------------------------

  function figureConfig(figure) {
    var tokens = (figure.getAttribute("data-series") || "").split(/\s+/).filter(Boolean);
    var labels = (figure.getAttribute("data-labels") || "").split("|").map(function (label) {
      return label.trim();
    });
    return {
      tokens: tokens,
      labels: labels,
      claim: figure.getAttribute("data-claim"),
      compare: figure.getAttribute("data-compare"),
      form: figure.getAttribute("data-chart"),
    };
  }

  function renderTimeFigure(figure) {
    var config = figureConfig(figure);
    var plot = figure.querySelector("[data-plot]");
    var seriesList = buildSeries(config.tokens, config.labels, config.claim, config.compare);
    if (config.form === "bars") {
      seriesList[0].mark = "bar";
    }
    var bounds = rangeBounds();
    var width = plot.clientWidth || 600;
    var named = seriesList.length > 1 && width >= 640;
    clear(plot);
    var holder = el("div", "data-figure__canvas");
    if (seriesList.length > 1 && !named) {
      plot.appendChild(legend(seriesList, bounds.last));
    }
    plot.appendChild(holder);
    drawPlot(holder, {
      series: seriesList,
      first: bounds.first,
      last: bounds.last,
      height: width < 480 ? 230 : 290,
      tickCount: 7,
      endNames: named,
      label: figureTitle(figure),
    });
    var title = figureTitle(figure);
    fillFooter(figure, {
      title: title,
      note: plotNote(seriesList, bounds.first, bounds.last),
      source: sourceText(seriesList),
      csv: seriesCsv(seriesList),
      table: seriesTable(seriesList, bounds.first, bounds.last, title + ". " + figureUnit(figure)),
      ids: seriesIdsText(seriesList),
    });
  }

  function renderMultiples(figure) {
    var config = figureConfig(figure);
    var plot = figure.querySelector("[data-plot]");
    var baselineToken = figure.getAttribute("data-baseline");
    var groups = buildSeries(config.tokens, config.labels, null, null);
    groups.forEach(function (series) {
      series.role = "claim";
    });
    var baseline = null;
    if (baselineToken) {
      baseline = buildSeries([baselineToken], [figure.getAttribute("data-baseline-label") || ""], null, null)[0];
      baseline.role = "context";
    }
    var all = baseline ? groups.concat([baseline]) : groups;
    var bounds = rangeBounds();
    var domain = extent(all, bounds.first, bounds.last, false);
    clear(plot);
    if (baseline) {
      var key = el("ul", "data-legend");
      var groupItem = el("li", "data-legend__item");
      groupItem.appendChild(el("span", ROLE_KEY.claim));
      groupItem.appendChild(el("span", "data-legend__name", figure.getAttribute("data-group-label") || "The group named above each panel"));
      key.appendChild(groupItem);
      var baseItem = el("li", "data-legend__item");
      baseItem.appendChild(el("span", ROLE_KEY.context));
      baseItem.appendChild(el("span", "data-legend__name", baseline.label));
      var baseIndex = lastValid(baseline.values, bounds.last);
      if (baseIndex >= 0) {
        baseItem.appendChild(el("strong", "data-legend__value", formatValue(baseline.values[baseIndex], baseline.unit, baseline.signed)));
      }
      key.appendChild(baseItem);
      plot.appendChild(key);
    }
    var grid = el("div", groups.length > 2 ? "data-multiples data-multiples--four" : "data-multiples data-multiples--two");
    plot.appendChild(grid);
    var title = figureTitle(figure);
    groups.forEach(function (series) {
      var panel = el("div", "data-multiples__panel");
      panel.appendChild(el("p", "data-multiples__name", series.label));
      var holder = el("div", "data-figure__canvas");
      panel.appendChild(holder);
      grid.appendChild(panel);
      drawPlot(holder, {
        series: baseline ? [series, baseline] : [series],
        first: bounds.first,
        last: bounds.last,
        height: 170,
        domain: domain,
        tickCount: 5,
        endNames: false,
        endLabels: ["claim"],
        label: title + ": " + series.label,
      });
    });
    fillFooter(figure, {
      title: title,
      note: plotNote(all, bounds.first, bounds.last),
      source: sourceText(all),
      csv: seriesCsv(all),
      table: seriesTable(all, bounds.first, bounds.last, title + ". " + figureUnit(figure)),
      ids: seriesIdsText(all),
    });
  }

  var COLUMN_HEADS = { change: "Over the month", change12: "Over 12 months", pct12: "Over 12 months, percent" };
  var COLUMN_LAG = { change: 1, change12: 12, pct12: 12 };
  var COLUMN_ROLE = ["claim", "compare"];

  // Horizontal bars: one row per series, one bar column per transform, read at
  // the latest month. Built from HTML so long row names wrap on a phone.
  function renderHbars(figure) {
    var config = figureConfig(figure);
    var plot = figure.querySelector("[data-plot]");
    var transforms = (figure.getAttribute("data-columns") || "change change12").split(/\s+/).filter(Boolean).slice(0, 2);
    var title = figureTitle(figure);
    var latest = state.length - 1;
    config.tokens.forEach(function (key) {
      latest = Math.min(latest, lastValid(rawValues(key)));
    });

    var columns = transforms.map(function (transform, position) {
      var cells = config.tokens.map(function (key, row) {
        var spec = parseToken(key + ":" + transform);
        return {
          key: key,
          label: config.labels[row] || state.data.series[key].label,
          value: compute(spec.token)[latest],
          unit: tokenUnit(spec),
          spec: spec,
        };
      });
      var min = 0;
      var max = 0;
      cells.forEach(function (cell) {
        if (isNum(cell.value)) {
          min = Math.min(min, cell.value);
          max = Math.max(max, cell.value);
        }
      });
      if (min === max) {
        max = 1;
      }
      return { transform: transform, head: COLUMN_HEADS[transform] || transform, role: COLUMN_ROLE[position], cells: cells, min: min, max: max };
    });

    clear(plot);
    var wrap = el("div", "data-hbars");
    var headRow = el("div", "data-hbars__row data-hbars__row--head");
    headRow.appendChild(el("span", "data-hbars__label"));
    columns.forEach(function (column) {
      var head = el("span", "data-hbars__head");
      head.appendChild(el("span", ROLE_KEY[column.role] + " data-key--bar"));
      head.appendChild(
        el(
          "span",
          "data-hbars__head-text",
          column.head + ", " + monthShort(latest - (COLUMN_LAG[column.transform] || 1)) + " to " + monthShort(latest)
        )
      );
      headRow.appendChild(head);
    });
    wrap.appendChild(headRow);

    var tip = el("div", "dc-tip");
    tip.hidden = true;

    config.tokens.forEach(function (key, row) {
      var line = el("div", "data-hbars__row");
      line.setAttribute("tabindex", "0");
      var name = columns[0].cells[row].label;
      line.appendChild(el("span", "data-hbars__label", name));
      var spoken = [];
      columns.forEach(function (column) {
        var cell = column.cells[row];
        var track = el("span", "data-hbars__track");
        var inner = el("span", "data-hbars__scale");
        var span = column.max - column.min;
        var zero = ((0 - column.min) / span) * 100;
        var axis = el("span", "data-hbars__zero");
        axis.style.left = zero + "%";
        inner.appendChild(axis);
        var text = formatValue(cell.value, cell.unit, true);
        if (isNum(cell.value)) {
          var at = ((cell.value - column.min) / span) * 100;
          var bar = el("span", ROLE_BAR[column.role] + (cell.value < 0 ? " data-hbars__bar data-hbars__bar--down" : " data-hbars__bar"));
          bar.style.left = Math.min(zero, at) + "%";
          bar.style.width = Math.abs(at - zero) + "%";
          inner.appendChild(bar);
          var value = el("span", cell.value < 0 ? "data-hbars__value data-hbars__value--down" : "data-hbars__value", text);
          if (cell.value < 0) {
            value.style.right = 100 - at + "%";
          } else {
            value.style.left = at + "%";
          }
          inner.appendChild(value);
        } else {
          inner.appendChild(el("span", "data-hbars__value", text));
        }
        track.appendChild(inner);
        line.appendChild(track);
        spoken.push(column.head.toLowerCase() + " " + text);
      });
      line.setAttribute("aria-label", name + ": " + spoken.join("; ") + ", in " + unitWord(columns[0].cells[row].unit) + ".");

      function showTip() {
        clear(tip);
        tip.appendChild(el("p", "dc-tip__month", name));
        columns.forEach(function (column) {
          var cell = column.cells[row];
          var lag = COLUMN_LAG[column.transform] || 1;
          var levels = rawValues(key);
          var rowEl = el("p", "dc-tip__row");
          rowEl.appendChild(el("span", ROLE_KEY[column.role] + " data-key--bar"));
          rowEl.appendChild(el("strong", "dc-tip__value", formatValue(cell.value, cell.unit, true)));
          rowEl.appendChild(
            el(
              "span",
              "dc-tip__name",
              column.head +
                ": " +
                formatValue(levels[latest - lag], state.data.series[key].unit, false) +
                " in " +
                monthShort(latest - lag) +
                ", " +
                formatValue(levels[latest], state.data.series[key].unit, false) +
                " in " +
                monthShort(latest)
            )
          );
          tip.appendChild(rowEl);
        });
        tip.hidden = false;
        tip.style.top = line.offsetTop + line.offsetHeight + 2 + "px";
        tip.style.left = "0px";
      }
      function hideTip() {
        tip.hidden = true;
      }
      line.addEventListener("pointerenter", showTip);
      line.addEventListener("pointerleave", function () {
        if (document.activeElement !== line) {
          hideTip();
        }
      });
      line.addEventListener("focus", showTip);
      line.addEventListener("blur", hideTip);
      line.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          hideTip();
        }
      });
      wrap.appendChild(line);
    });
    wrap.appendChild(tip);
    plot.appendChild(wrap);

    // Table and CSV: one row per series, one column per bar column.
    var table = el("table", "data-table__table");
    table.appendChild(el("caption", "data-table__caption", title + ". " + figureUnit(figure)));
    var thead = el("thead");
    var tr = el("tr");
    var corner = el("th", null, "Industry");
    corner.setAttribute("scope", "col");
    tr.appendChild(corner);
    var csvRows = [["series"]];
    columns.forEach(function (column) {
      var heading = column.head + ", " + monthShort(latest - (COLUMN_LAG[column.transform] || 1)) + " to " + monthShort(latest);
      var th = el("th", null, heading);
      th.setAttribute("scope", "col");
      tr.appendChild(th);
      csvRows[0].push(heading + " (" + unitWord(column.cells[0].unit) + ")");
    });
    thead.appendChild(tr);
    table.appendChild(thead);
    var tbody = el("tbody");
    config.tokens.forEach(function (key, row) {
      var bodyRow = el("tr");
      var th = el("th", null, columns[0].cells[row].label);
      th.setAttribute("scope", "row");
      bodyRow.appendChild(th);
      var csvRow = [columns[0].cells[row].label];
      columns.forEach(function (column) {
        var cell = column.cells[row];
        bodyRow.appendChild(el("td", null, formatValue(cell.value, cell.unit, true)));
        csvRow.push(isNum(cell.value) ? round(cell.value, 4) : "");
      });
      tbody.appendChild(bodyRow);
      csvRows.push(csvRow);
    });
    table.appendChild(tbody);

    var asSeries = config.tokens.map(function (key) {
      return { spec: parseToken(key) };
    });
    fillFooter(figure, {
      title: title,
      note: "",
      source: sourceText(asSeries),
      csv: csvRows
        .map(function (row) {
          return row.map(csvCell).join(",");
        })
        .join("\r\n"),
      table: table,
      ids: seriesIdsText(asSeries),
    });
  }

  function renderFigure(figure) {
    var form = figure.getAttribute("data-chart");
    try {
      if (form === "multiples") {
        renderMultiples(figure);
      } else if (form === "hbars") {
        renderHbars(figure);
      } else {
        renderTimeFigure(figure);
      }
      figure.setAttribute("data-state", "ready");
    } catch (error) {
      figureError(figure, "This chart could not be drawn.");
    }
  }

  // ---------------------------------------------------------------------
  // Stat tiles
  // ---------------------------------------------------------------------

  // Tiles print counts in full: a payroll change of 64 (thousands) reads 64,000.
  function tileValue(value, series) {
    if (series.unit === "thousands") {
      return formatValue(isNum(value) ? value * 1000 : value, "count", series.signed, 0);
    }
    return formatValue(value, series.unit, series.signed);
  }

  function tileDelta(series, latest, earlier) {
    var now = series.values[latest];
    var then = earlier >= 0 ? series.values[earlier] : null;
    if (!isNum(then)) {
      return "No " + monthLabel(earlier) + " figure to compare";
    }
    // A change or a growth rate is compared by showing the earlier reading.
    if (series.signed) {
      return tileValue(then, series) + " in " + monthLabel(earlier);
    }
    var places = UNIT_DECIMALS[series.unit] != null ? UNIT_DECIMALS[series.unit] : 1;
    var delta = round(round(now, places) - round(then, places), places);
    if (delta === 0) {
      return "Unchanged from " + monthLabel(earlier);
    }
    if (series.unit === "percent") {
      var size = Math.abs(delta).toFixed(1);
      return (delta > 0 ? "+" : MINUS) + size + (Math.abs(delta) > 1 ? " points" : " point") + " from " + monthLabel(earlier);
    }
    var scaled = series.unit === "thousands" ? delta * 1000 : delta;
    return (
      formatValue(scaled, series.unit === "thousands" ? "count" : series.unit, true, series.unit === "thousands" ? 0 : null) +
      " from " +
      monthLabel(earlier)
    );
  }

  function renderTile(tile) {
    clear(tile);
    var series;
    try {
      series = buildSeries([tile.getAttribute("data-tile")], [tile.getAttribute("data-label") || ""], null, null)[0];
    } catch (error) {
      tile.appendChild(el("p", "data-tile__label", tile.getAttribute("data-label") || "Unavailable"));
      tile.appendChild(el("p", "data-tile__value", "\u2014"));
      return;
    }
    var latest = lastValid(series.values);
    tile.appendChild(el("p", "data-tile__label", series.label));
    tile.appendChild(el("p", "data-tile__value", latest >= 0 ? tileValue(series.values[latest], series) : "\u2014"));
    if (latest < 0) {
      return;
    }
    tile.appendChild(el("p", "data-tile__month", monthLabel(latest)));
    var compare = (tile.getAttribute("data-compare") || "prior").split(/\s+/);
    if (compare.indexOf("prior") >= 0) {
      tile.appendChild(el("p", "data-tile__delta", tileDelta(series, latest, latest - 1)));
    }
    if (compare.indexOf("year") >= 0) {
      tile.appendChild(el("p", "data-tile__delta", tileDelta(series, latest, latest - 12)));
    }
    tile.setAttribute("data-state", "ready");
  }

  // ---------------------------------------------------------------------
  // Page chrome: range control, status line, error state
  // ---------------------------------------------------------------------

  function renderAll() {
    state.figures.forEach(renderFigure);
  }

  function buildRangeControl(holder) {
    clear(holder);
    holder.setAttribute("role", "group");
    holder.setAttribute("aria-label", "Period shown in the charts");
    holder.appendChild(el("span", "data-range__label", "Period"));
    var buttons = RANGES.map(function (range) {
      var button = el("button", "data-range__button", range.label);
      button.type = "button";
      button.setAttribute("aria-pressed", range.id === state.range ? "true" : "false");
      button.addEventListener("click", function () {
        if (state.range === range.id) {
          return;
        }
        state.range = range.id;
        Array.prototype.forEach.call(document.querySelectorAll(".data-range__button"), function (other) {
          other.setAttribute("aria-pressed", other.textContent === range.label ? "true" : "false");
        });
        renderAll();
      });
      holder.appendChild(button);
      return button;
    });
    return buttons;
  }

  function statusText() {
    var through = (state.meta && state.meta.through) || {};
    var parts = [];
    Object.keys(through).forEach(function (survey) {
      if (through[survey]) {
        parts.push({ survey: survey, month: through[survey] });
      }
    });
    var text = "";
    if (parts.length) {
      var same = parts.every(function (part) {
        return part.month === parts[0].month;
      });
      text = same
        ? "Data through " + isoToLabel(parts[0].month) + "."
        : parts
            .map(function (part) {
              return SURVEY_NAMES[part.survey] + " data through " + isoToLabel(part.month);
            })
            .join("; ") + ".";
    }
    var updated = state.meta && state.meta.updated ? String(state.meta.updated).slice(0, 10).split("-") : null;
    if (updated && updated.length === 3 && MONTHS[Number(updated[1]) - 1]) {
      text +=
        " " +
        ((state.meta && state.meta.updated_label) || "Last checked against BLS on") +
        " " +
        MONTHS[Number(updated[1]) - 1] +
        " " +
        Number(updated[2]) +
        ", " +
        updated[0] +
        ".";
    }
    return text.trim();
  }

  function errorMessage(node, text) {
    clear(node);
    node.appendChild(document.createTextNode(text + " The figures come from " + SOURCE_NAME + ", at "));
    var link = el("a", null, SOURCE_LINK);
    link.href = SOURCE_URL;
    link.rel = "noopener noreferrer";
    node.appendChild(link);
    node.appendChild(document.createTextNode("."));
  }

  function figureError(figure, text) {
    var plot = figure.querySelector("[data-plot]");
    if (!plot) {
      return;
    }
    clear(plot);
    var message = el("p", "data-figure__message");
    errorMessage(message, text);
    plot.appendChild(message);
    figure.setAttribute("data-state", "error");
  }

  function showError(text) {
    root.setAttribute("data-state", "error");
    Array.prototype.forEach.call(document.querySelectorAll("[data-status]"), function (node) {
      errorMessage(node, text);
      node.setAttribute("data-state", "error");
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-tile]"), function (tile) {
      clear(tile);
      tile.appendChild(el("p", "data-tile__label", tile.getAttribute("data-label") || "Unavailable"));
      tile.appendChild(el("p", "data-tile__value", "\u2014"));
      tile.appendChild(el("p", "data-tile__month", "Could not load"));
      tile.setAttribute("data-state", "error");
    });
    Array.prototype.forEach.call(document.querySelectorAll("figure[data-chart]"), function (figure) {
      figureError(figure, text);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-range]"), function (holder) {
      holder.hidden = true;
    });
  }

  // ---------------------------------------------------------------------
  // Load
  // ---------------------------------------------------------------------

  function fetchJson(url, signal) {
    return fetch(url, { signal: signal, credentials: "same-origin" }).then(function (response) {
      if (!response.ok) {
        throw new Error("The data file did not load.");
      }
      return response.json();
    });
  }

  function start(series, meta) {
    if (!series || !series.series || !series.start) {
      throw new Error("The data file is not in the expected form.");
    }
    var bits = String(series.start).split("-");
    state.data = series;
    state.meta = meta || {};
    state.startYear = Number(bits[0]);
    state.startMonth = Number(bits[1]);
    state.length = 0;
    Object.keys(series.series).forEach(function (key) {
      state.length = Math.max(state.length, series.series[key].values.length);
    });
    if (!state.length || !state.startYear || !state.startMonth) {
      throw new Error("The data file is not in the expected form.");
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-status]"), function (node) {
      node.textContent = statusText();
      node.setAttribute("data-state", "ready");
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-tile]"), renderTile);
    state.figures = Array.prototype.slice.call(document.querySelectorAll("figure[data-chart]"));
    if (state.figures.length) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-range]"), buildRangeControl);
    }
    renderAll();
    root.setAttribute("data-state", "ready");

    // Redraw when the column width changes (rotation, window resize).
    var lastWidth = root.clientWidth;
    var pending = 0;
    function onResize() {
      if (pending) {
        return;
      }
      pending = window.requestAnimationFrame(function () {
        pending = 0;
        if (root.clientWidth !== lastWidth) {
          lastWidth = root.clientWidth;
          renderAll();
        }
      });
    }
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(onResize).observe(root);
    } else {
      window.addEventListener("resize", onResize);
    }
  }

  function load() {
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller
      ? setTimeout(function () {
          controller.abort();
        }, TIMEOUT_MS)
      : null;
    var signal = controller ? controller.signal : undefined;
    root.setAttribute("data-state", "loading");

    Promise.all([
      fetchJson(root.getAttribute("data-series-url"), signal),
      // The charts can draw without meta.json; only the "data through" lines need it.
      fetchJson(root.getAttribute("data-meta-url"), signal).catch(function () {
        return null;
      }),
    ])
      .then(function (results) {
        start(results[0], results[1]);
      })
      .catch(function (error) {
        showError(error && error.name === "AbortError" ? "The data took too long to load." : "The data could not load.");
      })
      .then(function () {
        if (timer) {
          clearTimeout(timer);
        }
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
})();
