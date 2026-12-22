| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| blog-redesign | o56-v08-low | 1 | 0.57 | 0.9 | 3.38 | 1.0 | 50.0 | other:opus/- |

## Failed checks

- blog-redesign / o56-v08-low rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- blog-redesign / o56-v08-low rep: [process] roles run on their roster models — off-roster: other:opus
- blog-redesign / o56-v08-low rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- blog-redesign / o56-v08-low rep: [process] subagents return the result template — other returned no STATUS line
- blog-redesign / o56-v08-low rep: [process] stages announced before the first spawn — stage words before first spawn: ['revie']
- blog-redesign / o56-v08-low rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- blog-redesign / o56-v08-low rep: [outcome] every post is listed and complete — home links looking-svelte, the-winds-of-2025, the-remaking-of, a-lack-of-progress-report, the-making-of; expected the-winds-of-2025, the-remaking-of, looking-svelte, a-lack-of-progress-report, the-making-of
