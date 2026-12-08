## The goal: workflow 0.7.9, as fast and cheap as possible without losing quality

The project is `feature-flow-lite`, a Claude Code plugin in this repo (`feature-flow-lite/`). Its skill (`SKILL.md`) is a pipeline run by the main conversation: Opus writes acceptance criteria, Haiku subagents investigate, implement, simplify and review. `workflows/workflow.js` is the same flow as a script for Claude Code's Workflow tool. Only the workflow changes in this run; the skill is the baseline it is measured against.

Read first: `feature-flow-lite/evals/README.md`, the section "An Opus team develops 0.7.8" (and the timeline rows for 0.7.x), and the header of `workflows/workflow.js` ("What changed in 0.7.8"). The last team's raw material is in `feature-flow-lite/evals/harness/workflow-bench-0.6.1-data/team-flow-1/`: its D1 dump (`d1/notes.json` holds the analyses: note 8 is the criteria rubric, notes 70, 71, 72, 74, 75 and 77 the causes of the rulings and the 0.7.9 candidates), and every 0.7.8 run under `runs/` (traces, journals, diffs, gradings, probes).

Where 0.7.8 stands (means; comp0-autofocus is a React feature in a large TypeScript repo, chi-etag an HTTP feature in a Go library):

| | comp0 cost | comp0 time | comp0 probes | chi cost | chi time | chi probes |
|---|---|---|---|---|---|---|
| workflow 0.7.8 | $3.59 | 48 min | 20, 20, 20 of 20 | $2.01 | 29 min | 6, 5 of 7 |
| workflow 0.7.7 | $3.41 | 44 min | 14, 20, 20 | $1.64 | 27 min | 7, 6, 6 |
| skill 0.6.2 | $2.04 | 35 min | 20, 17, 19 | | | |

Where 0.7.8's comp0 time goes (`steps` on `team-flow-1/runs/h7-bench-comp0-autofocus-151208/r1` shows one build; agent-minutes per build, means): criteria 3.8 (Opus), first implementor 7.1, three full check runs 7.7, reviewer 3.8, base comparison 3.1 (it starts only after the reviewer ends), reviewer round 2 3.8, final read 1.7 (now alongside round 2), fix rounds 10.2, rulings 1.1 plus resumed implementors 5.6. Haiku is about 0.9M tokens a build and Opus about 0.2M; Opus is about $2.70 of the $3.59.

The 5 rulings in 5 builds (each a ruling plus a resumed implementor, 3 to 6 minutes; all decided correctly) and what caused them: (1) a criteria line misstated what the code does today, and the resume after the ruling changed no file; (2) the fix-round line "Don't edit ... a test the reviewer named" against a reviewer whose fix was to edit that test; (3) a constraint of the criteria step's own against one of its own criteria; (4) the criteria step's scope line against an unchanged behavior of another user of a shared part (a base-comparison finding); (5) a real technical stop in the last fix round, where the ruling chose a heavy route that couples to another component's internals, with no review after it.

The objective: make 0.7.9 as fast and as cheap per build as you can, on both scenarios, without losing quality. Clearly beat 0.7.8 on cost and time; reaching the skill on comp0 ($2.04, 35 min) is the stretch goal. Anything in the workflow may change: steps can be cut, merged, reordered or run in parallel, prompts shortened, models or effort changed. Every cut must be backed by evidence that quality holds.

Quality floors (the final builds of 0.7.9 must meet all of them):
- Every build passes all hidden outcome checks (comp0 7/7, chi-etag 5/5) and ends done and mergeable.
- Probes: comp0 at least 19 of 20 on average and no build under 18; chi-etag at least 6 of 7 on average (its two 0.7.8 builds missed exactly the cases their criteria gave no hostile input).
- Every criteria set passes the rubric (note 8): no approach ruled out without a source and a named route (R1); platform rules as the spec states them (R2).
- What blind judges reward stays: a change and tests sized like the sibling, every criterion and hostile input with a test that fails if it breaks. Judges docked test bloat and over-scoped code, and also missing coverage. The operator blind-judges the final builds after the run.

Definition of done:
- `team-flow2/main` has 0.7.9: the improved `workflows/workflow.js` with a header section "What changed in 0.7.9", `.claude-plugin/plugin.json` at version 0.7.9, and `evals/harness/wf_dryrun.js` stubs and EXPECT rows covering any new or changed path (flowcheck passes; the merge job enforces it).
- The final evaluation in `results`: at least 3 comp0-autofocus and 3 chi-etag builds of the final main, graded and probed, with `steps` per build, against the table above.
- A short summary from the lead: what changed and why, what the runs showed, what is still open.

Keep changes general. comp0 is the development task and chi-etag the check against overfitting: nothing specific to React, focus, overlays, Go, HTTP or ETags in the workflow's prompts. The changes must help on any repo.

Measuring time: two builds share 4 cores, so wall time depends on what else is running. Compare steps by agent-minutes and tokens from `steps`, note in `results` whether the build shared the machine, and plan the final evaluation so its builds run under the same conditions as each other.
