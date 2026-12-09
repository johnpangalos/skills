| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-no-roles-xhigh | 1 | 0.57 | 1.0 | 3.84 | 0.95 | 38.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- chi-etag / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- chi-etag / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- chi-etag / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- chi-etag / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-alzujsto-workspace/16d1902d-ffd4-4c28-9553-97a5ead471de/scratchpad/criteria.md', '/tmp/ff-eval-alzujsto/workspace/middleware/etag.go', '/tmp/claude-0/-tmp-ff-eval-alzujsto-workspace/16d1902d-ffd4-4c28-9553-97a5ead471de/scratchpad/etag.go.draft', '/tmp/ff-eval-alzujsto/workspace/README.md', '/tmp/ff-eval-alzujsto/workspace/README.md']
- chi-etag / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
