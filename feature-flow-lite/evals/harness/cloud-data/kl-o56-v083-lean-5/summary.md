| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kipper-lane | o56-v083-lean | 1 | 0.57 | 1.0 | 4.61 | 1.0 | 26.0 | other:opus/- |

## Failed checks

- kipper-lane / o56-v083-lean rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- kipper-lane / o56-v083-lean rep: [process] roles run on their roster models — off-roster: other:opus
- kipper-lane / o56-v083-lean rep: [process] handoff prompts use the template — other missing ROLE/GOAL
- kipper-lane / o56-v083-lean rep: [process] subagents return the result template — other returned no STATUS line
- kipper-lane / o56-v083-lean rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kipper-lane / o56-v083-lean rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
