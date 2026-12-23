| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kipper-lane | o56-v083-lean | 1 | 0.5 | 0.91 | 4.88 | 0.96 | 28.0 | reviewer:opus/-, other:haiku/- |

## Failed checks

- kipper-lane / o56-v083-lean rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: reviewer:opus
- kipper-lane / o56-v083-lean rep: [process] roles run on their roster models — off-roster: reviewer:opus
- kipper-lane / o56-v083-lean rep: [process] handoff prompts use the template — reviewer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- kipper-lane / o56-v083-lean rep: [process] subagents return the result template — reviewer returned no STATUS line; other returned no STATUS line
- kipper-lane / o56-v083-lean rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kipper-lane / o56-v083-lean rep: [process] checks pass before any review — 1 review(s) started with no check run after the last edit
- kipper-lane / o56-v083-lean rep: [process] final report lists the agents that ran — final report names no roles of ['reviewer']
- kipper-lane / o56-v083-lean rep: [outcome] the proof keeps up with the form — the proof is as bright on Midnight as on Bone
