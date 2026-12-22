| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| blog-redesign | o56-v081 | 1 | 0.57 | 1.0 | 5.32 | 1.0 | 70.0 | other:opus/- |

## Failed checks

- blog-redesign / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- blog-redesign / o56-v081 rep: [process] roles run on their roster models — off-roster: other:opus
- blog-redesign / o56-v081 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- blog-redesign / o56-v081 rep: [process] subagents return the result template — other returned no STATUS line
- blog-redesign / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: ['revie']
- blog-redesign / o56-v081 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
