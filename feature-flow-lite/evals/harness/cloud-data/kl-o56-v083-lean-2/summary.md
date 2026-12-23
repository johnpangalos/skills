| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kipper-lane | o56-v083-lean | 1 | 0.5 | 1.0 | 5.38 | 0.99 | 55.0 | test_writer:haiku/-, other:opus/- |

## Failed checks

- kipper-lane / o56-v083-lean rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- kipper-lane / o56-v083-lean rep: [process] roles run on their roster models — off-roster: test_writer:haiku, other:opus
- kipper-lane / o56-v083-lean rep: [process] handoff prompts use the template — test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- kipper-lane / o56-v083-lean rep: [process] subagents return the result template — test_writer returned no STATUS line; other returned no STATUS line
- kipper-lane / o56-v083-lean rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kipper-lane / o56-v083-lean rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- kipper-lane / o56-v083-lean rep: [process] final report lists the agents that ran — final report names no roles of ['test_writer']
