| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-build | 1 | 0.57 | 1.0 | 3.23 | 0.71 | 27.0 | summarizer:haiku/low, test_writer:haiku/medium, other:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-build rep: [process] roles run on their roster models — off-roster: test_writer:haiku
- comp0-pickers / o56-haiku-build rep: [process] handoff prompts use the template — summarizer missing ROLE/GOAL/RETURN; test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-haiku-build rep: [process] subagents return the result template — summarizer returned no STATUS line; test_writer returned no STATUS line; other returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-build rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-build rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-haiku-build rep: [process] final report lists the agents that ran — final report names no roles of ['summarizer', 'test_writer']
