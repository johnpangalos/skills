| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-no-roles-xhigh | 1 | 0.57 | 1.0 | 5.71 | 0.85 | 44.0 | implementor:haiku/medium, other:haiku/medium, other:haiku/medium |

## Failed checks

- chi-etag / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- chi-etag / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- chi-etag / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line; other returned no STATUS line
- chi-etag / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-f9wy6ejz-workspace/750fe88f-91d9-44a5-8567-5c8cdd2c76cc/scratchpad/criteria.md', '/tmp/claude-0/-tmp-ff-eval-f9wy6ejz-workspace/750fe88f-91d9-44a5-8567-5c8cdd2c76cc/scratchpad/etag.go', '/tmp/ff-eval-f9wy6ejz/workspace/middleware/etag.go']
- chi-etag / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
