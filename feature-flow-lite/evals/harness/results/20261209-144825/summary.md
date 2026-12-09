| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-no-roles-xhigh | 1 | 0.57 | 1.0 | 4.11 | 0.96 | 40.0 | implementor:haiku/medium |

## Failed checks

- chi-etag / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- chi-etag / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN
- chi-etag / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line
- chi-etag / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- chi-etag / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-5shl1dz0/workspace/middleware/etag_test.go', '/tmp/ff-eval-5shl1dz0/workspace/middleware/etag.go', '/tmp/ff-eval-5shl1dz0/workspace/middleware/etag_test.go', '/tmp/ff-eval-5shl1dz0/workspace/README.md', '/tmp/ff-eval-5shl1dz0/workspace/README.md']
- chi-etag / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
