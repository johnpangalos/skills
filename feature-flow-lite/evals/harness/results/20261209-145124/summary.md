| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-no-roles-xhigh | 1 | 0.71 | 1.0 | 2.69 | 0.98 | 49.0 | other:haiku/medium, reviewer:haiku/medium |

## Failed checks

- click-duration / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: reviewer:haiku
- click-duration / lite-no-roles-xhigh rep: [process] handoff prompts use the template — other missing ROLE/RETURN; reviewer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- click-duration / lite-no-roles-xhigh rep: [process] subagents return the result template — other returned no STATUS line; reviewer returned no STATUS line
- click-duration / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['docs']
