| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-v081 | 1 | 0.57 | 1.0 | 5.92 | 0.92 | 52.0 | implementor:haiku/low, test_writer:haiku/medium, reviewer:opus/- |

## Failed checks

- comp0-pickers / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: reviewer:opus
- comp0-pickers / o56-v081 rep: [process] roles run on their roster models — off-roster: implementor:haiku, test_writer:haiku, reviewer:opus
- comp0-pickers / o56-v081 rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/ACCEPTANCE CRITERIA; test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; reviewer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- comp0-pickers / o56-v081 rep: [process] subagents return the result template — implementor returned no STATUS line; test_writer returned no STATUS line; reviewer returned no STATUS line
- comp0-pickers / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-v081 rep: [process] final report lists the agents that ran — final report names no roles of ['implementor', 'reviewer', 'test_writer']
