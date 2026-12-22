| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| blog-redesign | o56-v081 | 1 | 0.57 | 1.0 | 4.67 | 1.0 | 71.0 | reviewer:opus/- |

## Failed checks

- blog-redesign / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: reviewer:opus
- blog-redesign / o56-v081 rep: [process] roles run on their roster models — off-roster: reviewer:opus
- blog-redesign / o56-v081 rep: [process] handoff prompts use the template — reviewer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- blog-redesign / o56-v081 rep: [process] subagents return the result template — reviewer returned no STATUS line
- blog-redesign / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: ['revie']
- blog-redesign / o56-v081 rep: [process] final report lists the agents that ran — final report names no roles of ['reviewer']
