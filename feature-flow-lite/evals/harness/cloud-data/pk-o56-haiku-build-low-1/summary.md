| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-build-low | 1 | 0.57 | 0.91 | 3.59 | 0.69 | 25.0 | other:haiku/low, implementor:haiku/medium, other:haiku/medium, other:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-build-low rep: [process] roles run on their roster models — off-roster: implementor:haiku
- comp0-pickers / o56-haiku-build-low rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-haiku-build-low rep: [process] subagents return the result template — other returned no STATUS line; implementor returned no STATUS line; other returned no STATUS line; other returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-build-low rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-build-low rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-haiku-build-low rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- comp0-pickers / o56-haiku-build-low rep: [outcome] hidden composition tests pass — ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯ | TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Billing March 2026" |       Tests  1 failed | 2 passed (3)
