## The goal: workflow 0.7.8

The project is `feature-flow-lite`, a Claude Code plugin in this repo (`feature-flow-lite/`). Its skill (`SKILL.md`) is a pipeline run by the main conversation: Opus writes acceptance criteria, Haiku subagents investigate, implement, simplify and review. `workflows/workflow.js` is the same flow as a script for Claude Code's Workflow tool. The team's job is to make the workflow better than the skill, which is still the default.

Where it stands (read `feature-flow-lite/evals/README.md`, sections "0.7.5 to 0.7.7, three rounds on comp0" and "0.7.7 on chi-etag and comp0", and the timeline rows for 0.7.x):
- chi-etag (a Go HTTP ETag feature): 0.7.7 is level with the skill on blind judges (7.67 against 7.75) and the cheapest arm ($1.64, 29 min against 22).
- comp0-autofocus (React `autoFocus` in comp0's overlays): 0.7.7 made the two best builds on the panel (8, 8) but also one that scored 4, so it averages 6.67 against the skill's 7.00. It costs $3.41 and 44 min against the skill's $2.04 and 35 min.
- The 4-scoring build: its criteria ruled out reading React's private `__reactProps$` (the route every good build took) without naming a route that meets every criterion. The implementor patched `HTMLElement.prototype.focus`, the reviewers marked it blocking, the implementor blocked, and the run handed over the patched tree. The same criteria got a platform rule wrong (an element with `tabIndex={-1}` is focusable under the HTML spec).
- Candidate fixes named in the README: (1) when the criteria rule out an approach, they name a route that meets every criterion, or leave it open; (2) a blocked run whose tree still holds code reviewers marked blocking goes back to the base tree or says plainly the tree isn't mergeable. Also: the workflow is still slower and costlier than the skill on comp0.

Definition of done:
- `team-flow/main` has 0.7.8: the improved `workflows/workflow.js`, its header comment describing what changed, `.claude-plugin/plugin.json` at version 0.7.8, and `evals/harness/wf_dryrun.js` stubs covering any new paths (flowcheck passes, which the merge job enforces).
- Evidence on real runs, posted in the `results` table: criteria-only runs showing the criteria fix works, and real builds of the final main on comp0-autofocus (at least 3) and chi-etag (at least 2), graded and probed, compared with 0.7.7's numbers above. Not worse on chi-etag; on comp0, no build should end the way the 4-scoring one did, and cost or time should not grow.
- A short summary from the lead: what changed and why, what the runs showed, what's still open.

Keep changes general. comp0 is the development task and chi-etag the check against overfitting: don't put anything specific to React, focus, overlays or ETags into the workflow's prompts. The changes should help on any repo.
