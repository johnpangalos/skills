| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-v08-low | 1 | 0.57 | 1.0 | 5.21 | 0.89 | 52.0 | other:haiku/low, test_writer:haiku/medium, reviewer:opus/- |

## Failed checks

- comp0-pickers / o56-v08-low rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: reviewer:opus
- comp0-pickers / o56-v08-low rep: [process] roles run on their roster models — off-roster: test_writer:haiku, reviewer:opus
- comp0-pickers / o56-v08-low rep: [process] handoff prompts use the template — other missing ROLE/GOAL; test_writer missing ROLE/GOAL/ACCEPTANCE CRITERIA; reviewer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- comp0-pickers / o56-v08-low rep: [process] subagents return the result template — other returned no STATUS line; test_writer returned no STATUS line; reviewer returned no STATUS line
- comp0-pickers / o56-v08-low rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-v08-low rep: [process] final report lists the agents that ran — final report names no roles of ['reviewer', 'test_writer']
