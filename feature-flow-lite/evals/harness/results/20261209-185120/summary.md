| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-0.7-high | 1 | 0.79 | 0.86 | 1.69 | 0.99 | 35.0 | other:haiku/medium |

## Failed checks

- fd-count / lite-0.7-high rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- fd-count / lite-0.7-high rep: [process] subagents return the result template — other returned no STATUS line
- fd-count / lite-0.7-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-0.7-high rep: [outcome] hidden --count tests pass — ok   --max-results caps a large count |  | 2 failed
