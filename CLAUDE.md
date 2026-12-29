# CLAUDE.md — entry point for Claude in this repo

This is Benjamin Glasner's personal academic portfolio (al-folio Jekyll). Two layers of agent guidance live in this repo:

- **`@AGENTS.md`** — al-folio template guidance (build, dev workflow, file-type instructions). Inherited from upstream. Treat as authoritative on Jekyll/Liquid/Docker mechanics.
- **`.claude/`** — Ben-specific guidance for maintaining _this_ portfolio. Treat as authoritative on what content belongs on the site, how it should sound, and how to verify changes before commit.

When the two conflict, `.claude/` wins for any decision about content, voice, or release readiness; `@AGENTS.md` wins for build mechanics.

@AGENTS.md
@.claude/memory/site-facts.md

## How Ben wants Claude to work in this repo

Standing rules every task should respect, regardless of which skill or agent is active:

- Propose a plan before any non-trivial task. Flag your interpretation if the request can be read more than one way; do not silently pick.
- Prefer small, reversible changes. Name tradeoffs when the choice is non-obvious.
- Verify before declaring completion: run the build, spot-check outputs, confirm referenced files exist.
- Do not summarize what you just did at the end of a response. Ben can read the diff.
- For outputs with factual claims, include an Evidence block with **Sources**, **Confidence** (High/Medium/Low), and **Assumptions**. Skip it for purely mechanical work.

## Where to find what

- **Standing rules** — `.claude/rules/`
  - `content-integrity.md` — what is allowed on the personal site (only-genuinely-Ben + EIG-Research carve-out)
  - `voice-and-mechanics.md` — EIG/Ben writing mechanics (snapshot of global prefs as of 2026-05-03)
  - `build-and-verify.md` — pre-commit checklist and `_config.yml` invariants
  - `schema-invariants.md` — required fields per `_data/*` file and `papers.bib`

- **Skills** — `.claude/skills/`
  - `add-short-form/` — add a Substack or guest post to `_data/writing.yml`
  - `add-publication/` — add a peer-reviewed paper or working paper to `_bibliography/papers.bib`
  - `add-policy-report/` — add an EIG report to both `_data/writing.yml` and the policy page
  - `portfolio-audit/` — re-run the cross-source audit (CV ↔ EIG ↔ Substack ↔ Linktree ↔ Scholar ↔ NBER ↔ GitHub)
  - `front-facing-copy-review/` — voice and mechanics pass over a subset of pages
  - `template-residue-triage/` — list and triage al-folio template residue
  - `build-and-preview/` — Docker build, Lighthouse, axe, broken-link spot check
  - `bib-and-citations-sync/` — reconcile `papers.bib` against `_data/citations.yml` and `_data/publications.json`

- **Agents** — `.claude/agents/`
  - `content-publisher.md` — routes a new piece to the right add-\* skill, then runs copy review and build
  - `release-readiness.md` — audit + residue triage + bib sync + build, single dated report

- **Memory** — `.claude/memory/site-facts.md` — load-bearing facts that should not need rediscovery (auto-loaded via the `@` import above; the `portfolio-audit` skill refreshes its **Last verified** stamp)

- **Audits** — `docs/audits/` — dated portfolio and copy-review reports

- **Verification tooling**
  - `bash bin/verify_site.sh` — one-command headless check: authors check, `bin/validate_data.py` schema validation, headless Jekyll build, internal link check. Prefer this for non-visual changes.
  - `python3 bin/validate_data.py` — enforces `.claude/rules/schema-invariants.md`; also runs in pre-commit.
  - `.claude/settings.json` — permission rules deny edits to `_data/citations.yml` and generated output, and require confirmation for the retired-pipeline JSONs; a PostToolUse hook runs Prettier on edited files automatically.

## Hard "do not" list

- Do not present co-authored work as solo. Every entry in `_data/writing.yml` must carry an `authors` field. A pre-commit hook enforces this.
- Do not surface non-Ben content on the personal site. The EIG-Research GitHub organization is the only institutional carve-out.
- Do not overwrite `_data/publications.json`, `_data/mentions.json`, `_data/media.json`, or `_data/cv_assets.json` by hand — they are outputs of the retired profile-sync pipeline (now repo-authoritative; leave alone unless asked). Do not edit `_data/citations.yml` or `assets/data/labor/` at all; scheduled tasks on Ben's research machine update them (`bin/automation/README.md`). `.claude/settings.json` enforces both.
- Do not commit `_site/`, `.jekyll-cache/`, or other generated output (already in `.gitignore`).
- Do not modify `_config.yml` `url` or `baseurl` without updating both together.

## Git practices

See [.github/GIT_WORKFLOW.md](.github/GIT_WORKFLOW.md) for commit format. Run `npx prettier . --write` before any commit that touches markdown, yaml, liquid, or javascript.
