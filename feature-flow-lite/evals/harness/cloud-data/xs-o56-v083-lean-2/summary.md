| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| xstate-parallel | o56-v083-lean | 1 | 0.57 | 1.0 | 2.99 | 1.0 | 23.0 | other:opus/- |

## Failed checks

- xstate-parallel / o56-v083-lean rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- xstate-parallel / o56-v083-lean rep: [process] roles run on their roster models — off-roster: other:opus
- xstate-parallel / o56-v083-lean rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- xstate-parallel / o56-v083-lean rep: [process] subagents return the result template — other returned no STATUS line
- xstate-parallel / o56-v083-lean rep: [process] stages announced before the first spawn — stage words before first spawn: ['docs']
- xstate-parallel / o56-v083-lean rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
