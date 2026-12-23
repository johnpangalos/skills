| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kipper-lane | o56-v083 | 1 | 0.57 | 1.0 | 4.91 | 0.95 | 38.0 | other:haiku/medium, other:opus/- |

## Failed checks

- kipper-lane / o56-v083 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- kipper-lane / o56-v083 rep: [process] roles run on their roster models — off-roster: other:opus
- kipper-lane / o56-v083 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL
- kipper-lane / o56-v083 rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line
- kipper-lane / o56-v083 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kipper-lane / o56-v083 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
