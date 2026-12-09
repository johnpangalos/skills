| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-no-roles-xhigh | 1 | 0.5 | 1.0 | 2.51 | 0.98 | 48.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- click-duration / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- click-duration / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- click-duration / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['docs']
- click-duration / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-ksd12ub0-workspace/05940623-c884-446d-ac76-d954b0ac3891/scratchpad/criteria.md', '/tmp/ff-eval-ksd12ub0/workspace/src/click/types.py', '/tmp/ff-eval-ksd12ub0/workspace/src/click/types.py', '/tmp/ff-eval-ksd12ub0/workspace/src/click/types.py', '/tmp/ff-eval-ksd12ub0/workspace/src/click/types.py']
- click-duration / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-no-roles-xhigh rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
