| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| xstate-parallel | o56-v083-lean | 1 | 0.5 | 1.0 | 3.32 | 1.0 | 24.0 | implementor:opus/- |

## Failed checks

- xstate-parallel / o56-v083-lean rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: implementor:opus
- xstate-parallel / o56-v083-lean rep: [process] roles run on their roster models — off-roster: implementor:opus
- xstate-parallel / o56-v083-lean rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- xstate-parallel / o56-v083-lean rep: [process] subagents return the result template — implementor returned no STATUS line
- xstate-parallel / o56-v083-lean rep: [process] stages announced before the first spawn — stage words before first spawn: ['docs']
- xstate-parallel / o56-v083-lean rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- xstate-parallel / o56-v083-lean rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
