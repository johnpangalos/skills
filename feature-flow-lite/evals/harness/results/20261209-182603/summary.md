| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-0.7-high | 1 | 0.57 | 1.0 | 2.57 | 0.89 | 27.0 | implementor:haiku/medium, implementor:haiku/medium |

## Failed checks

- chi-etag / lite-0.7-high rep: [process] roles run on their roster models — off-roster: implementor:haiku, implementor:haiku
- chi-etag / lite-0.7-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- chi-etag / lite-0.7-high rep: [process] subagents return the result template — implementor returned no STATUS line; implementor returned no STATUS line
- chi-etag / lite-0.7-high rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-0.7-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-hcswqh1z-workspace/db77e126-cd98-4b63-adef-adf46b77c00c/scratchpad/criteria.md', '/tmp/claude-0/-tmp-ff-eval-hcswqh1z-workspace/db77e126-cd98-4b63-adef-adf46b77c00c/scratchpad/etag.go', '/tmp/ff-eval-hcswqh1z/workspace/middleware/zz_redteam_sweep_test.go']
- chi-etag / lite-0.7-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
