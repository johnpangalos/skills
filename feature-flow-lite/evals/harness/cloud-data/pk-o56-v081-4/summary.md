| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-v081 | 1 | 0.57 | 1.0 | 5.13 | 0.86 | 56.0 | summarizer:haiku/low, test_writer:haiku/medium, other:haiku/- |

## Failed checks

- comp0-pickers / o56-v081 rep: [process] roles run on their roster models — off-roster: test_writer:haiku
- comp0-pickers / o56-v081 rep: [process] handoff prompts use the template — summarizer missing ROLE/GOAL; test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-v081 rep: [process] subagents return the result template — summarizer returned no STATUS line; test_writer returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-v081 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-v081 rep: [process] final report lists the agents that ran — final report names no roles of ['summarizer', 'test_writer']
