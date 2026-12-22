| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-v08-low | 1 | 0.5 | 1.0 | 4.58 | 0.93 | 38.0 | other:haiku/low, implementor:haiku/medium, other:opus/- |

## Failed checks

- comp0-pickers / o56-v08-low rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- comp0-pickers / o56-v08-low rep: [process] roles run on their roster models — off-roster: implementor:haiku, other:opus
- comp0-pickers / o56-v08-low rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-v08-low rep: [process] subagents return the result template — other returned no STATUS line; implementor returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-v08-low rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-v08-low rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-v08-low rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
