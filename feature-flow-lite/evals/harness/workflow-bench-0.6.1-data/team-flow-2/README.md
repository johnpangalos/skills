The 0.7.9 team run: a lead and 8 Opus helpers, D1 database `ff-flow-2`, 17:45 to 21:06 UTC on 2026-12-08. The write-up is in `evals/README.md`, under "An Opus team develops 0.7.9".

- `d1/`: every table at the end of the run: `announce`, `assign`, `notes`, `results`, `landed` and `subtasks`. `results` has one row per criteria-only run and per build, with cost, minutes, outcome, probes, rulings and per-step notes.
- `runs/`: every criteria-only (`crit`) run and every build (`bench`), with gzipped traces, journals, diffs, gradings, probes and step timings. RC0 is `5b15330`, RC1 `5a67a6c`, and RC2 = 0.7.9 = `1403688`.
- `remote-test-1/`: one RC2 chi-etag build run by a separate Claude Code session on its own container.
- `patches/`:
  - `0.7.10-h6/` (format-patch), `0.7.10-h6.diff` and `workflow-0.7.10-candidate.js`: the 0.7.10 candidate (`team-flow2/h6` at `b157832`), not built.
  - `h1-unmerged/`: h1's dropped repair-any-failure change.
- `prompts/`: the goal, the shared rules, and the lead and helper prompts.
- `bin/`: the team's scripts (flowcheck, crit, bench, steps, run-wait, slot, the merge job, spend).
- `audit/`:
  - merge, slot, resource and spend logs;
  - `transcript-audit.py` and its output, `transcript-audit.txt`. Its FLAG lines are pattern hits: most are reads of main, or SQL text containing the words it looks for. The README lists the real rule breaks.
