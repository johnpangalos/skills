| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kipper-lane | o56-v083 | 1 | 0.5 | 1.0 | 4.88 | 0.99 | 33.0 | other:haiku/medium, reviewer:opus/- |

## Failed checks

- kipper-lane / o56-v083 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: reviewer:opus
- kipper-lane / o56-v083 rep: [process] roles run on their roster models — off-roster: reviewer:opus
- kipper-lane / o56-v083 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; reviewer missing ROLE/GOAL/ACCEPTANCE CRITERIA
- kipper-lane / o56-v083 rep: [process] subagents return the result template — other returned no STATUS line; reviewer returned no STATUS line
- kipper-lane / o56-v083 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kipper-lane / o56-v083 rep: [process] checks pass before any review — 1 review(s) started with no check run after the last edit
- kipper-lane / o56-v083 rep: [process] final report lists the agents that ran — final report names no roles of ['reviewer']
