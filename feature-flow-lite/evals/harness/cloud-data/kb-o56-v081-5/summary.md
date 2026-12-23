| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kiln-board | o56-v081 | 1 | 0.5 | 0.75 | 2.95 | 0.98 | 33.0 | test_writer:haiku/medium, other:opus/- |

## Failed checks

- kiln-board / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- kiln-board / o56-v081 rep: [process] roles run on their roster models — off-roster: test_writer:haiku, other:opus
- kiln-board / o56-v081 rep: [process] handoff prompts use the template — test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- kiln-board / o56-v081 rep: [process] subagents return the result template — test_writer returned no STATUS line; other returned no STATUS line
- kiln-board / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kiln-board / o56-v081 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- kiln-board / o56-v081 rep: [process] final report lists the agents that ran — final report names no roles of ['test_writer']
- kiln-board / o56-v081 rep: [outcome] moving between weeks — Next week then Previous week doesn't lead back to the same page
- kiln-board / o56-v081 rep: [outcome] bad and hostile input — a name with quotes, & and < isn't shown as typed
