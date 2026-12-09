| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-no-roles-high | 1 | 0.57 | 1.0 | 2.06 | 0.91 | 26.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- chi-etag / lite-no-roles-high rep: [process] roles run on their roster models — off-roster: implementor:haiku
- chi-etag / lite-no-roles-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- chi-etag / lite-no-roles-high rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- chi-etag / lite-no-roles-high rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-no-roles-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-lgj57nzd-workspace/ffbef8d3-f04d-4abc-bf0c-4e9712dbd775/scratchpad/criteria.md', '/tmp/ff-eval-lgj57nzd/workspace/middleware/etag.go', '/tmp/claude-0/-tmp-ff-eval-lgj57nzd-workspace/ffbef8d3-f04d-4abc-bf0c-4e9712dbd775/scratchpad/etag.go']
- chi-etag / lite-no-roles-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
