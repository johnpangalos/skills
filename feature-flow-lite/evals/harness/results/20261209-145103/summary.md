| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-no-roles-high | 1 | 0.57 | 1.0 | 1.37 | 0.98 | 27.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- click-duration / lite-no-roles-high rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-no-roles-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- click-duration / lite-no-roles-high rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- click-duration / lite-no-roles-high rep: [process] stages announced before the first spawn — stage words before first spawn: none
- click-duration / lite-no-roles-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-l21et4cj/workspace/src/click/types.py']
- click-duration / lite-no-roles-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
