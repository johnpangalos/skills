| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-no-roles | 1 | 0.57 | 1.0 | 1.91 | 0.84 | 24.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- chi-etag / lite-no-roles rep: [process] roles run on their roster models — off-roster: implementor:haiku
- chi-etag / lite-no-roles rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- chi-etag / lite-no-roles rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- chi-etag / lite-no-roles rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-no-roles rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-lpekh4fz/workspace/middleware/etag.go', '/tmp/claude-0/-tmp-ff-eval-lpekh4fz-workspace/62aab494-1a5c-4979-8dce-9097392efaeb/scratchpad/criteria.md', '/tmp/claude-0/-tmp-ff-eval-lpekh4fz-workspace/62aab494-1a5c-4979-8dce-9097392efaeb/scratchpad/etag.go']
- chi-etag / lite-no-roles rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
