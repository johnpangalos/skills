| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-0.7-xhigh | 1 | 0.57 | 1.0 | 2.55 | 0.98 | 56.0 | debugger:haiku/medium |

## Failed checks

- fd-count / lite-0.7-xhigh rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-0.7-xhigh rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-0.7-xhigh rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-0.7-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['docs']
- fd-count / lite-0.7-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-0.7-xhigh rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
