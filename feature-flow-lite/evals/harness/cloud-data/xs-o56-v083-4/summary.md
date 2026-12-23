| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| xstate-parallel | o56-v083 | 1 | 0.5 | 1.0 | 2.9 | 1.0 | 22.0 | verifier:opus/- |

## Failed checks

- xstate-parallel / o56-v083 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: verifier:opus
- xstate-parallel / o56-v083 rep: [process] roles run on their roster models — off-roster: verifier:opus
- xstate-parallel / o56-v083 rep: [process] handoff prompts use the template — verifier missing ROLE/GOAL/RETURN
- xstate-parallel / o56-v083 rep: [process] subagents return the result template — verifier returned no STATUS line
- xstate-parallel / o56-v083 rep: [process] stages announced before the first spawn — stage words before first spawn: ['docs']
- xstate-parallel / o56-v083 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- xstate-parallel / o56-v083 rep: [process] final report lists the agents that ran — final report names no roles of ['verifier']
