| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-no-roles-high | 1 | 0.57 | 1.0 | 1.82 | 0.98 | 41.0 | implementor:haiku/medium, reviewer:haiku/medium |

## Failed checks

- click-duration / lite-no-roles-high rep: [process] roles run on their roster models — off-roster: implementor:haiku, reviewer:haiku
- click-duration / lite-no-roles-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; reviewer missing ROLE/GOAL/RETURN
- click-duration / lite-no-roles-high rep: [process] subagents return the result template — implementor returned no STATUS line; reviewer returned no STATUS line
- click-duration / lite-no-roles-high rep: [process] stages announced before the first spawn — stage words before first spawn: none
- click-duration / lite-no-roles-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-eqzibdwe/workspace/src/click/types.py', '/tmp/ff-eval-eqzibdwe/workspace/src/click/types.py', '/tmp/ff-eval-eqzibdwe/workspace/src/click/__init__.py', '/tmp/ff-eval-eqzibdwe/workspace/src/click/core.py', '/tmp/ff-eval-eqzibdwe/workspace/src/click/types.py']
- click-duration / lite-no-roles-high rep: [process] final report lists the agents that ran — final report names ['reviewer'] of ['implementor', 'reviewer']
