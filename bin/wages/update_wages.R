#!/usr/bin/env Rscript
# update_wages.R -- keep the EIG real-hourly-wage tables current for the site's Wages page.
#
#   Rscript bin/wages/update_wages.R [--working-dir DIR] [--check-only]
#                                    [--refresh-downstream] [--full] [--max-revision 0.02]
#
# The statistics are not computed here. This script only decides WHEN to run, and then runs
# the scripts of the public replication package
#   https://github.com/EIG-Research/EIG-Wage-Figure-Explain-Everything-replication
# cloned at <working-dir>/package, each in its own R process (bin/wages/run_stage.R).
#
# Last line of output is one of
#   NOCHANGE              nothing new at IPUMS (and no price data pending); nothing submitted
#   NEW <sample ids>      --check-only found new samples (nothing built)
#   OK through YYYY-MM    tables in <working-dir>/package/output/tables rebuilt through that month
#   FAIL <reason>         exit status 1; the previous tables are untouched
#
# Keys (IPUMS_API_KEY, FRED_API_KEY) are read from C:/Users/Research/Documents/.Renviron, or
# from the file named in WAGES_RENVIRON. They are never printed, logged or written.
# See bin/wages/README.md.

options(scipen = 999, warn = 1)

# ------------------------------------------------------------------ arguments and paths
args <- commandArgs(trailingOnly = FALSE)
self_chr <- sub("^--file=", "", grep("^--file=", args, value = TRUE))
bin_dir  <- if (length(self_chr) == 1L) dirname(normalizePath(self_chr)) else getwd()
args <- commandArgs(trailingOnly = TRUE)

arg_value <- function(flag, default) {
  i <- match(flag, args)
  if (is.na(i)) return(default)
  if (i == length(args)) stop("missing value for ", flag)
  args[[i + 1L]]
}
wd           <- normalizePath(arg_value("--working-dir", "C:/Users/Research/site-automation/wages"),
                              winslash = "/", mustWork = FALSE)
check_only   <- "--check-only" %in% args
full_rebuild <- "--full" %in% args
refresh_only <- "--refresh-downstream" %in% args
max_revision <- as.numeric(arg_value("--max-revision", "0.02"))

pkg        <- file.path(wd, "package")
stage      <- file.path(wd, "staging", "build")
state_dir  <- file.path(wd, "state")
log_dir    <- file.path(wd, "logs")
built_path <- file.path(state_dir, "built_samples.txt")
status_path <- file.path(state_dir, "status.json")
lock_path  <- file.path(state_dir, "update.lock")
runner     <- file.path(bin_dir, "run_stage.R")
rscript    <- file.path(R.home("bin"), if (.Platform$OS.type == "windows") "Rscript.exe" else "Rscript")

# The package's extract asks for the legacy HOURWAGE and EARNWEEK variables, which IPUMS
# stops carrying after March 2023, and IPUMS rejects an extract in which a requested variable
# exists in none of the samples. An incremental extract therefore always starts no later
# than 2023, so it is: every monthly sample from 2023 on (or from an earlier year, if a
# sample of an earlier year changed).
LEGACY_ANCHOR_YEAR <- 2023L

# Stages run after the panel is rebuilt. `required` stages produce the tables the page
# reads; a failure there fails the run. The others are run and a failure is reported as a
# warning: the run still succeeds and that stage's tables keep their previous contents.
stages_downstream <- list(
  list("code/_utils/download_deflators.R",       required = TRUE),
  list("code/_utils/download_unemployment.R",    required = TRUE),
  list("code/02a_build_real_wages.R",            required = TRUE),
  list("code/02b_build_generation_panel.R",      required = FALSE),
  list("code/figure_a_percentiles.R",            required = TRUE),
  list("code/figure_a_percentiles_by_sex.R",     required = TRUE),
  list("code/figure_b_age_bins.R",               required = TRUE),
  list("code/figure_c_generation.R",             required = FALSE),
  list("code/figure_e_entry_cohorts.R",          required = FALSE),
  list("code/figure_f_era_bars_tables.R",        required = TRUE),
  list("code/figure_f_era_bars.R",               required = FALSE),
  list("code/figure_g_era_timeline.R",           required = FALSE),
  list("code/10_epi_spot_checks.R",              required = FALSE),
  list("code/11_deflator_gap_diagnostic.R",      required = FALSE),
  list("code/12_covid_composition_diagnostic.R", required = FALSE),
  list("code/figure_h_sex_gap_eras.R",           required = FALSE),
  list("code/robustness_smoothing_window.R",     required = FALSE)
)
required_tables <- c(
  "figure_a_percentiles_level_monthly.csv", "figure_a_percentiles_level_roll12.csv",
  "figure_a_percentiles_indexed_monthly.csv", "figure_a_percentiles_indexed_roll12.csv",
  "figure_a_percentiles_indexed_by_sex_monthly.xlsx", "figure_a_percentiles_indexed_by_sex_roll12.xlsx",
  "figure_b_age_bins_monthly.csv", "figure_b_age_bins_roll12.csv",
  "figure_f_percentiles_indexed_monthly.csv", "figure_f_percentiles_indexed_roll12.csv",
  "figure_f_ratios_indexed_monthly.csv", "figure_f_ratios_indexed_roll12.csv",
  "figure_f_education_indexed_monthly.csv", "figure_f_education_indexed_roll12.csv"
)
diag_csvs <- c("pareto_diagnostics.csv", "topcode_detection_diagnostics.csv", "hours_rf_diagnostics.csv",
               "hours_rf_feature_importance.csv", "hours_missingness_diagnostics.csv", "asec_records_dropped.csv")

# ------------------------------------------------------------------ small helpers
run_log <- NULL
say <- function(...) {
  line <- paste0(format(Sys.time(), "%Y-%m-%d %H:%M:%S"), "  ", ...)
  cat(line, "\n", sep = "")
  if (!is.null(run_log)) cat(line, "\n", sep = "", file = run_log, append = TRUE)
}
finish <- function(line, status = 0L) {
  if (!is.null(run_log)) cat(line, "\n", sep = "", file = run_log, append = TRUE)
  cat(line, "\n", sep = "")
  quit(save = "no", status = status)
}
fail <- function(reason) stop(structure(class = c("wages_fail", "error", "condition"),
                                        list(message = reason, call = NULL)))

sample_year  <- function(x) as.integer(sub("^cps(\\d{4})_.*$", "\\1", x))
sample_month <- function(x) as.integer(sub("^cps\\d{4}_(\\d{2}).*$", "\\1", x))
ym <- function(y, m) sprintf("%04d-%02d", y, m)

# Same rule as the package's 00a: every sample named cpsYYYY_MM* from 1982 on. That includes
# the March ASEC samples (cpsYYYY_03s); the package drops those records in 01b (Decision 11).
current_samples <- function() {
  info <- ipumsr::get_sample_info("cps")
  x <- info$name[grepl("^cps\\d{4}_\\d{2}", info$name)]
  x[sample_year(x) >= 1982L]
}
read_status <- function() {
  if (file.exists(status_path)) jsonlite::read_json(status_path, simplifyVector = TRUE) else list()
}
tables_through <- function(tables_dir) {
  d <- utils::read.csv(file.path(tables_dir, "figure_a_percentiles_level_monthly.csv"))
  d <- d[!is.na(d$p50), ]
  ym(d$year_int[nrow(d)], d$month_int[nrow(d)])
}
pcepi_through <- function() {
  fredr::fredr_set_key(Sys.getenv("FRED_API_KEY"))
  d <- fredr::fredr(series_id = "PCEPI", observation_start = Sys.Date() - 400)
  d <- d[!is.na(d$value), ]
  format(max(d$date), "%Y-%m")
}
run_stage <- function(root, script, extra = character(0)) {
  t0 <- Sys.time()
  stage_log <- file.path(log_dir, paste0(run_id, "_", gsub("[^A-Za-z0-9]+", "_", basename(script)), ".log"))
  rc <- system2(rscript, c(shQuote(runner), shQuote(root), shQuote(script), extra),
                stdout = stage_log, stderr = stage_log)
  mins <- round(as.numeric(difftime(Sys.time(), t0, units = "mins")), 1)
  say(sprintf("  %-44s %s  %5.1f min", script, if (rc == 0L) "ok    " else "FAILED", mins))
  list(ok = rc == 0L, log = stage_log, mins = mins)
}
copy_tree <- function(from, to) {
  dir.create(to, recursive = TRUE, showWarnings = FALSE)
  if (!dir.exists(from)) return(invisible())
  for (f in list.files(from, recursive = TRUE, all.files = TRUE, no.. = TRUE)) {
    dir.create(dirname(file.path(to, f)), recursive = TRUE, showWarnings = FALSE)
    if (!file.copy(file.path(from, f), file.path(to, f), overwrite = TRUE)) fail(paste("copy failed:", f))
  }
}
# Make an unchanged year partition visible in the staging root without copying it: a hard
# link where the file system allows it, a copy otherwise. Stages only read these files.
link_partition <- function(sub, yr) {
  from <- file.path(pkg, sub, paste0("year=", yr), "part-0.parquet")
  to   <- file.path(stage, sub, paste0("year=", yr), "part-0.parquet")
  if (!file.exists(from)) fail(paste("missing partition in package:", from))
  dir.create(dirname(to), recursive = TRUE, showWarnings = FALSE)
  if (!suppressWarnings(file.link(from, to)) && !file.copy(from, to)) fail(paste("cannot stage", from))
}
replace_dir <- function(from, to) {
  if (dir.exists(to)) unlink(to, recursive = TRUE)
  dir.create(dirname(to), recursive = TRUE, showWarnings = FALSE)
  if (!file.rename(from, to)) { copy_tree(from, to); unlink(from, recursive = TRUE) }
  if (!dir.exists(to)) fail(paste("could not put in place:", to))
}

# ------------------------------------------------------------------ 1. the cheap daily check
renviron <- Sys.getenv("WAGES_RENVIRON", "C:/Users/Research/Documents/.Renviron")
if (file.exists(renviron)) readRenviron(renviron)
if (!nzchar(Sys.getenv("IPUMS_API_KEY")) || !nzchar(Sys.getenv("FRED_API_KEY"))) {
  finish("FAIL IPUMS_API_KEY or FRED_API_KEY is not set", 1L)
}
if (!dir.exists(file.path(pkg, "code"))) finish(paste("FAIL no package clone at", pkg), 1L)
for (d in c(state_dir, log_dir)) dir.create(d, recursive = TRUE, showWarnings = FALSE)

checked <- tryCatch({
  now_chr   <- current_samples()
  built_chr <- if (file.exists(built_path)) readLines(built_path) else character(0)
  status    <- read_status()
  new_chr   <- setdiff(now_chr, built_chr)
  gone_chr  <- setdiff(built_chr, now_chr)
  # Wage data for a month are published only once PCEPI covers it. If the last build stopped
  # short of the newest sample for that reason, see whether PCEPI has caught up.
  price_pending <- FALSE
  if (!length(new_chr) && !length(gone_chr) && !full_rebuild && !refresh_only &&
      !is.null(status$tables_through) && !is.null(status$ipums_through) &&
      status$tables_through < status$ipums_through) {
    price_pending <- pcepi_through() > status$tables_through
    if (!price_pending) cat("waiting on PCEPI for months after ", status$tables_through, "\n", sep = "")
  }
  list(now = now_chr, built = built_chr, new = new_chr, gone = gone_chr, price_pending = price_pending)
}, error = function(e) finish(paste("FAIL sample check:", gsub("[\r\n]+", " ", conditionMessage(e))), 1L))

changed <- length(checked$new) > 0L || length(checked$gone) > 0L
if (!changed && !checked$price_pending && !full_rebuild && !refresh_only) finish("NOCHANGE")
if (check_only) {
  if (changed) finish(paste("NEW", paste(c(checked$new, if (length(checked$gone)) paste0("-", checked$gone)), collapse = " ")))
  finish(if (checked$price_pending) "NEW price data (PCEPI) for months already in the panel" else "NOCHANGE")
}

# One build at a time. A lock older than 12 hours is taken to be left over from a crash.
if (file.exists(lock_path) && difftime(Sys.time(), file.mtime(lock_path), units = "hours") < 12) {
  cat("another update is running (", lock_path, ")\n", sep = "")
  finish("NOCHANGE")
}
writeLines(c(as.character(Sys.getpid()), format(Sys.time())), lock_path)

run_id  <- format(Sys.time(), "%Y%m%d_%H%M%S")
run_log <- file.path(log_dir, paste0(run_id, "_update.log"))

# ------------------------------------------------------------------ 2. the build
result <- tryCatch({
  need_extract <- full_rebuild || changed
  if (!need_extract && !length(checked$built)) fail("no built panel recorded in state/built_samples.txt; run with --full")
  start_year <- if (full_rebuild) 1982L else if (changed) {
    min(LEGACY_ANCHOR_YEAR, sample_year(c(checked$new, checked$gone)))
  } else NA_integer_
  say("update ", run_id, ": ",
      if (full_rebuild) "full rebuild from a fresh 1982-on extract"
      else if (changed) paste0("samples changed (", paste(c(checked$new, checked$gone), collapse = " "),
                               "); rebuilding years ", start_year, " on")
      else "no new samples; refreshing prices and tables only")

  # -- staging root: the package's code and small tracked inputs, nothing built yet
  if (dir.exists(stage)) unlink(stage, recursive = TRUE)
  if (dir.exists(stage)) fail(paste("cannot clear staging directory", stage))
  dir.create(stage, recursive = TRUE)
  file.create(file.path(stage, ".here"))
  copy_tree(file.path(pkg, "code"), file.path(stage, "code"))
  copy_tree(file.path(pkg, "output"), file.path(stage, "output"))
  copy_tree(file.path(pkg, "data", "fred"), file.path(stage, "data", "fred"))
  copy_tree(file.path(pkg, "data", "raw", "minimum_wage"), file.path(stage, "data", "raw", "minimum_wage"))
  dir.create(file.path(stage, "data", "intermediate"), recursive = TRUE, showWarnings = FALSE)
  for (f in list.files(file.path(pkg, "data", "intermediate"), pattern = "\\.csv$")) {
    file.copy(file.path(pkg, "data", "intermediate", f), file.path(stage, "data", "intermediate", f))
  }
  if (file.exists(file.path(pkg, "data", "allitems.xlsx"))) {
    file.copy(file.path(pkg, "data", "allitems.xlsx"), file.path(stage, "data", "allitems.xlsx"))
  }

  rebuilt_years <- integer(0)
  samples_after <- checked$built
  if (need_extract) {
    # -- 00a (extract), 01a (load), 01b (panel) on the affected years only
    extra <- if (full_rebuild) character(0) else paste0("--start-year=", start_year)
    for (s in c("code/00a_download-ipums-cps.R", "code/01a_load-ipums-cps.R", "code/01b_build-org-panel.R")) {
      r <- run_stage(stage, s, if (grepl("00a", s)) extra else character(0))
      if (!r$ok) fail(paste0(basename(s), " failed; see ", r$log))
    }
    info <- readRDS(file.path(stage, "data", "raw", "cps_org", "_ipums_extract", "_extract_info.rds"))
    rebuilt_years <- sort(as.integer(sub("^year=", "", list.files(
      file.path(stage, "data", "intermediate", "cps_org_panel"), pattern = "^year=\\d{4}$"))))
    if (!length(rebuilt_years)) fail("01b wrote no panel partitions")
    if (!full_rebuild && min(rebuilt_years) < start_year) fail("extract returned years before the requested start")
    samples_after <- sort(c(checked$built[sample_year(checked$built) < min(rebuilt_years)], info$samples_chr))
    say("  IPUMS extract #", info$extract_number_int, ": ", info$n_samples_int, " samples, ",
        info$sample_start_chr, " to ", info$sample_end_chr, "; years rebuilt: ",
        min(rebuilt_years), "-", max(rebuilt_years))

    # 01b's per-year diagnostics cover only the rebuilt years: splice them into the full files.
    for (f in diag_csvs) {
      new_f <- file.path(stage, "data", "intermediate", f)
      old_f <- file.path(pkg, "data", "intermediate", f)
      if (!file.exists(new_f) || !file.exists(old_f)) next
      rd    <- function(p) as.data.frame(readr::read_csv(p, col_types = readr::cols(.default = "c"), na = character()))
      new_d <- rd(new_f); old_d <- rd(old_f)
      ycol  <- intersect(c("year", "year_int"), names(new_d))[1L]
      if (is.na(ycol) || !identical(names(new_d), names(old_d))) next
      all_d <- rbind(old_d[!as.integer(old_d[[ycol]]) %in% rebuilt_years, , drop = FALSE], new_d)
      all_d <- all_d[order(as.integer(all_d[[ycol]])), , drop = FALSE]
      readr::write_csv(all_d, new_f)
    }
  }

  # -- unchanged years: link the package's raw and panel partitions into the staging root
  all_years <- sort(as.integer(sub("^year=", "", list.files(
    file.path(pkg, "data", "intermediate", "cps_org_panel"), pattern = "^year=\\d{4}$"))))
  for (yr in setdiff(all_years, rebuilt_years)) {
    link_partition(file.path("data", "raw", "cps_org"), yr)
    link_partition(file.path("data", "intermediate", "cps_org_panel"), yr)
  }
  staged_years <- sort(as.integer(sub("^year=", "", list.files(
    file.path(stage, "data", "intermediate", "cps_org_panel"), pattern = "^year=\\d{4}$"))))
  if (!identical(staged_years, seq(1982L, max(staged_years)))) fail("staged panel is not a complete run of years from 1982")

  # -- prices, real wages, tables
  t_tables <- Sys.time()
  warnings_chr <- character(0)
  for (s in stages_downstream) {
    r <- run_stage(stage, s[[1L]])
    if (r$ok) next
    if (s$required) fail(paste0(basename(s[[1L]]), " failed; see ", r$log))
    warnings_chr <- c(warnings_chr, basename(s[[1L]]))
  }

  # -- checks before anything in the package is touched
  new_tables <- file.path(stage, "output", "tables")
  old_tables <- file.path(pkg, "output", "tables")
  stale <- required_tables[!file.exists(file.path(new_tables, required_tables)) |
                             file.mtime(file.path(new_tables, required_tables)) < t_tables]
  if (length(stale)) fail(paste("tables not rewritten:", paste(stale, collapse = ", ")))
  through_new <- tables_through(new_tables)
  through_old <- tables_through(old_tables)
  if (through_new < through_old) fail(paste0("new tables end ", through_new, ", before the current ", through_old))
  a <- utils::read.csv(file.path(new_tables, "figure_a_percentiles_level_roll12.csv"))
  b <- utils::read.csv(file.path(old_tables, "figure_a_percentiles_level_roll12.csv"))
  m <- merge(a, b, by = c("year_int", "month_int"), suffixes = c("_new", "_old"))
  pc <- c("p10", "p25", "p50", "p75", "p90")
  rev_num <- max(abs(as.matrix(m[paste0(pc, "_new")]) / as.matrix(m[paste0(pc, "_old")]) - 1), na.rm = TRUE)
  say(sprintf("  largest revision to an already-published 12-month percentile: %.3f%%", 100 * rev_num))
  if (rev_num > max_revision) {
    fail(sprintf("history moved %.2f%% (limit %.2f%%); inspect %s, then rerun with a higher --max-revision if it is a real revision",
                 100 * rev_num, 100 * max_revision, new_tables))
  }

  # -- promote: data first, tables last
  for (yr in rebuilt_years) for (sub in c(file.path("data", "raw", "cps_org"), file.path("data", "intermediate", "cps_org_panel"))) {
    replace_dir(file.path(stage, sub, paste0("year=", yr)), file.path(pkg, sub, paste0("year=", yr)))
  }
  if (need_extract) {
    for (f in c("_manifest.csv", "_columns.csv")) {
      if (!full_rebuild && f == "_manifest.csv") next   # per-year manifest of a partial extract; keep under state/
      file.copy(file.path(stage, "data", "raw", "cps_org", f), file.path(pkg, "data", "raw", "cps_org", f), overwrite = TRUE)
    }
    # Keep the codebook and extract record; the extract's data file goes with the staging directory.
    ex <- file.path(stage, "data", "raw", "cps_org", "_ipums_extract")
    file.copy(list.files(ex, pattern = "\\.xml$|\\.rds$", full.names = TRUE), state_dir, overwrite = TRUE)
    file.copy(file.path(stage, "data", "raw", "cps_org", "_manifest.csv"),
              file.path(state_dir, "last_extract_manifest.csv"), overwrite = TRUE)
  }
  replace_dir(file.path(stage, "data", "intermediate", "cps_real_wages"),
              file.path(pkg, "data", "intermediate", "cps_real_wages"))
  for (f in list.files(file.path(stage, "data", "intermediate"), pattern = "\\.csv$")) {
    file.copy(file.path(stage, "data", "intermediate", f), file.path(pkg, "data", "intermediate", f), overwrite = TRUE)
  }
  copy_tree(file.path(stage, "data", "fred"), file.path(pkg, "data", "fred"))
  backup <- file.path(wd, "backup", "output_previous")
  if (dir.exists(backup)) unlink(backup, recursive = TRUE)
  dir.create(dirname(backup), recursive = TRUE, showWarnings = FALSE)
  if (!file.rename(file.path(pkg, "output"), backup)) fail("could not move the current output aside")
  if (!file.rename(file.path(stage, "output"), file.path(pkg, "output"))) {
    file.rename(backup, file.path(pkg, "output"))
    fail("could not move the new output into place; previous output restored")
  }

  writeLines(samples_after, built_path)
  mo <- samples_after[sample_year(samples_after) == max(sample_year(samples_after))]
  jsonlite::write_json(list(
    updated        = format(Sys.time(), "%Y-%m-%dT%H:%M:%S"),
    tables_through = through_new,
    ipums_through  = ym(max(sample_year(samples_after)), max(sample_month(mo))),
    n_samples      = length(samples_after),
    mode           = if (full_rebuild) "full" else if (changed) "incremental" else "refresh",
    years_rebuilt  = rebuilt_years,
    max_revision   = rev_num,
    package_commit = tryCatch(system2("git", c("-C", shQuote(pkg), "rev-parse", "HEAD"), stdout = TRUE), error = function(e) NA),
    optional_stages_failed = warnings_chr
  ), status_path, auto_unbox = TRUE, pretty = TRUE)
  unlink(stage, recursive = TRUE)
  if (length(warnings_chr)) say("WARNING optional stages failed, their tables are unchanged: ", paste(warnings_chr, collapse = ", "))
  paste("OK through", through_new)
}, error = function(e) {
  structure(paste("FAIL", gsub("[\r\n]+", " ", conditionMessage(e))), failed = TRUE)
})

unlink(lock_path)
finish(as.character(result), if (isTRUE(attr(result, "failed"))) 1L else 0L)
