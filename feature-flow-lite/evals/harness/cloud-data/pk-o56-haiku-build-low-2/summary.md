| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-build-low | 1 | 0.57 | 1.0 | 3.73 | 0.62 | 25.0 | other:haiku/low, implementor:haiku/medium, test_writer:haiku/medium, implementor:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-build-low rep: [process] roles run on their roster models — off-roster: implementor:haiku, test_writer:haiku, implementor:haiku
- comp0-pickers / o56-haiku-build-low rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-haiku-build-low rep: [process] subagents return the result template — other returned no STATUS line; implementor returned no STATUS line; test_writer returned no STATUS line; implementor returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-build-low rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-build-low rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-haiku-build-low rep: [process] final report lists the agents that ran — final report names no roles of ['implementor', 'test_writer']
