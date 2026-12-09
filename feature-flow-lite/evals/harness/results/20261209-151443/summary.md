| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-no-roles-high | 1 | 0.57 | 0.86 | 1.4 | 0.98 | 33.0 | debugger:haiku/medium |

## Failed checks

- fd-count / lite-no-roles-high rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-no-roles-high rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-no-roles-high rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-no-roles-high rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- fd-count / lite-no-roles-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-no-roles-high rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- fd-count / lite-no-roles-high rep: [outcome] hidden --count tests pass — ok   --max-results caps a large count |  | 2 failed
