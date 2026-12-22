| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| blog-redesign | o56-v08 | 1 | 0.57 | 0.9 | 4.5 | 1.0 | 67.0 | other:opus/- |

## Failed checks

- blog-redesign / o56-v08 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- blog-redesign / o56-v08 rep: [process] roles run on their roster models — off-roster: other:opus
- blog-redesign / o56-v08 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- blog-redesign / o56-v08 rep: [process] subagents return the result template — other returned no STATUS line
- blog-redesign / o56-v08 rep: [process] stages announced before the first spawn — stage words before first spawn: ['revie']
- blog-redesign / o56-v08 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- blog-redesign / o56-v08 rep: [outcome] text contrast meets WCAG AA in both themes — axe color-contrast: 2 elements, first on /blog/the-making-of light: <span class="ml-2 text-gray-900 bg-black hover:bg-gray-300 hover:text-red-800 p-0.5 -m-0.5">The devil, | woooo,
