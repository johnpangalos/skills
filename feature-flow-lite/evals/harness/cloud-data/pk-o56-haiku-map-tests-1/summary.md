| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-map-tests | 1 | 0.5 | 0.91 | 3.65 | 0.78 | 23.0 | summarizer:haiku/low, implementor:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-map-tests rep: [process] roles run on their roster models — off-roster: implementor:haiku
- comp0-pickers / o56-haiku-map-tests rep: [process] handoff prompts use the template — summarizer missing ROLE/GOAL/RETURN; implementor missing ROLE/GOAL/ACCEPTANCE CRITERIA; other missing ROLE/GOAL
- comp0-pickers / o56-haiku-map-tests rep: [process] subagents return the result template — summarizer returned no STATUS line; implementor returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-map-tests rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-map-tests rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/work/criteria.md']
- comp0-pickers / o56-haiku-map-tests rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-haiku-map-tests rep: [process] final report lists the agents that ran — final report names no roles of ['implementor', 'summarizer']
- comp0-pickers / o56-haiku-map-tests rep: [outcome] hidden composition tests pass — ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯ | TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Billing March 2026" |       Tests  1 failed | 2 passed (3)
