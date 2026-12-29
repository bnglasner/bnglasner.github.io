# run_stage.R -- run ONE script of the EIG wage replication package, unmodified, in a fresh R
# process, the way the package's own code/run_all.R runs it: anchor `here` at the project
# root, load code/_utils/00_packages.R, then source the script in a child environment.
#
#   Rscript run_stage.R <project-root> <script path relative to root> [--start-year=YYYY]
#
# <project-root> is the package clone or a staging copy of it (code/ plus a .here file).
#
# --start-year applies to code/00a_download-ipums-cps.R only. It is the single change made
# to any package script, and it is made in memory, never on disk: the line
#     extract_start_year_int <- 1982L
# becomes
#     extract_start_year_int <- YYYYL
# so the extract holds the monthly samples from YYYY on instead of from 1982 on. Variables,
# extract format, download and metadata handling are the package's own. See README.md.

args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 2L) stop("usage: Rscript run_stage.R <project-root> <script> [--start-year=YYYY]")
root_chr   <- args[[1L]]
script_chr <- args[[2L]]
start_arg  <- grep("^--start-year=", args, value = TRUE)

setwd(root_chr)
options(scipen = 999)
set.seed(42)
here::i_am("code/run_all.R")
source(here::here("code", "_utils", "00_packages.R"))

path_chr <- here::here(script_chr)
if (!file.exists(path_chr)) stop("run_stage.R -- no such script: ", path_chr)

if (length(start_arg) == 1L) {
  if (basename(script_chr) != "00a_download-ipums-cps.R") stop("--start-year applies to 00a only")
  year_int <- as.integer(sub("^--start-year=", "", start_arg))
  if (is.na(year_int) || year_int < 1982L || year_int > 2100L) stop("bad --start-year")
  lines_chr <- readLines(path_chr, warn = FALSE, encoding = "UTF-8")
  hit_int   <- which(lines_chr == "extract_start_year_int <- 1982L")
  if (length(hit_int) != 1L) {
    stop("run_stage.R -- expected exactly one line `extract_start_year_int <- 1982L` in 00a; found ",
         length(hit_int), ". The package changed; review bin/wages/README.md before continuing.")
  }
  lines_chr[hit_int] <- sprintf("extract_start_year_int <- %dL", year_int)
  path_chr <- file.path(root_chr, "_00a_start_year_override.R")
  writeLines(lines_chr, path_chr, useBytes = TRUE)
  message("run_stage.R -- 00a start year overridden in memory: 1982 -> ", year_int)
}

message("run_stage.R -- [", script_chr, "] starting in ", root_chr)
t0 <- Sys.time()
source(path_chr, local = new.env(parent = globalenv()), chdir = FALSE)
message("run_stage.R -- [", script_chr, "] done in ",
        round(as.numeric(difftime(Sys.time(), t0, units = "secs")), 1), "s")
