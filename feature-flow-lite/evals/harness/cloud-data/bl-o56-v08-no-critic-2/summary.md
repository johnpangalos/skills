| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| blog-redesign | o56-v08-no-critic | 1 | 0.71 | 0.9 | 3.32 | 0.99 | 48.0 | other:haiku/medium |

## Failed checks

- blog-redesign / o56-v08-no-critic rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- blog-redesign / o56-v08-no-critic rep: [process] subagents return the result template — other returned no STATUS line
- blog-redesign / o56-v08-no-critic rep: [process] stages announced before the first spawn — stage words before first spawn: none
- blog-redesign / o56-v08-no-critic rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- blog-redesign / o56-v08-no-critic rep: [outcome] text contrast meets WCAG AA in both themes — axe color-contrast: 1 elements, first on / dark: <span class="theme-toggle-label">lights on</span>
