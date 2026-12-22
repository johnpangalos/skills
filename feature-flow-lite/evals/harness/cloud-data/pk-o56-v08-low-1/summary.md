| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-v08-low | 1 | 0.57 | 1.0 | 4.13 | 0.9 | 46.0 | other:haiku/low, other:haiku/medium, other:opus/- |

## Failed checks

- comp0-pickers / o56-v08-low rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- comp0-pickers / o56-v08-low rep: [process] roles run on their roster models — off-roster: other:opus
- comp0-pickers / o56-v08-low rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-v08-low rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-v08-low rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-v08-low rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
