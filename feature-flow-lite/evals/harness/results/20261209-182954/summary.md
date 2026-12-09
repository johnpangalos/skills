| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-0.7-xhigh | 1 | 0.57 | 1.0 | 1.94 | 0.98 | 36.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- click-duration / lite-0.7-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-0.7-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- click-duration / lite-0.7-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- click-duration / lite-0.7-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- click-duration / lite-0.7-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-ua2338oz-workspace/dc7fe470-8b39-4425-9a50-e7e19556dda0/scratchpad/criteria.md', '/tmp/ff-eval-ua2338oz/workspace/src/click/types.py', '/tmp/ff-eval-ua2338oz/workspace/src/click/types.py', '/tmp/ff-eval-ua2338oz/workspace/src/click/__init__.py', '/tmp/ff-eval-ua2338oz/workspace/src/click/core.py']
- click-duration / lite-0.7-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
