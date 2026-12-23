| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| blog-redesign | o56-v082 | 1 | 0.57 | 1.0 | 4.41 | 1.0 | 61.0 | other:opus/- |

## Failed checks

- blog-redesign / o56-v082 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- blog-redesign / o56-v082 rep: [process] roles run on their roster models — off-roster: other:opus
- blog-redesign / o56-v082 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- blog-redesign / o56-v082 rep: [process] subagents return the result template — other returned no STATUS line
- blog-redesign / o56-v082 rep: [process] stages announced before the first spawn — stage words before first spawn: ['revie']
- blog-redesign / o56-v082 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
