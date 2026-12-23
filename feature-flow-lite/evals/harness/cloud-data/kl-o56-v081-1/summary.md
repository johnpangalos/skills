| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kipper-lane | o56-v081 | 1 | 0.57 | 1.0 | 6.39 | 0.96 | 71.0 | other:opus/-, other:haiku/medium |

## Failed checks

- kipper-lane / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- kipper-lane / o56-v081 rep: [process] roles run on their roster models — off-roster: other:opus
- kipper-lane / o56-v081 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- kipper-lane / o56-v081 rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line
- kipper-lane / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kipper-lane / o56-v081 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
