| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-v08 | 1 | 0.5 | 1.0 | 5.78 | 0.81 | 49.0 | other:haiku/low, test_writer:haiku/medium, other:opus/- |

## Failed checks

- comp0-pickers / o56-v08 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- comp0-pickers / o56-v08 rep: [process] roles run on their roster models — off-roster: test_writer:haiku, other:opus
- comp0-pickers / o56-v08 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-v08 rep: [process] subagents return the result template — other returned no STATUS line; test_writer returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-v08 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-v08 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-v08 rep: [process] final report lists the agents that ran — final report names no roles of ['test_writer']
