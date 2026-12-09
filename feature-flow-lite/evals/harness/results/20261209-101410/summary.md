| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-no-roles | 1 | 0.64 | 1.0 | 1.18 | 0.99 | 34.0 | debugger:haiku/medium |

## Failed checks

- fd-count / lite-no-roles rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-no-roles rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-no-roles rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-no-roles rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-no-roles rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
