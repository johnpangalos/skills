| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-0.7-high | 1 | 0.57 | 1.0 | 2.54 | 0.94 | 33.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- chi-etag / lite-0.7-high rep: [process] roles run on their roster models — off-roster: implementor:haiku
- chi-etag / lite-0.7-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- chi-etag / lite-0.7-high rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- chi-etag / lite-0.7-high rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-0.7-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-8cfjykxn-workspace/c4ca1419-dcd1-43c4-8189-fd9b40851a1c/scratchpad/criteria.md', '/tmp/claude-0/-tmp-ff-eval-8cfjykxn-workspace/c4ca1419-dcd1-43c4-8189-fd9b40851a1c/scratchpad/etag.go', '/tmp/claude-0/-tmp-ff-eval-8cfjykxn-workspace/c4ca1419-dcd1-43c4-8189-fd9b40851a1c/scratchpad/zz_redteam_sweep_test.go', '/tmp/ff-eval-8cfjykxn/workspace/middleware/etag_test.go', '/tmp/ff-eval-8cfjykxn/workspace/middleware/etag_test.go']
- chi-etag / lite-0.7-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
