| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-build | 1 | 0.57 | 0.91 | 3.51 | 0.62 | 24.0 | other:haiku/low, implementor:haiku/medium, other:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-build rep: [process] roles run on their roster models — off-roster: implementor:haiku
- comp0-pickers / o56-haiku-build rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; implementor missing ROLE/GOAL/ACCEPTANCE CRITERIA; other missing ROLE/GOAL; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-haiku-build rep: [process] subagents return the result template — other returned no STATUS line; implementor returned no STATUS line; other returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-build rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-build rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-haiku-build rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- comp0-pickers / o56-haiku-build rep: [outcome] hidden spec tests pass — ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯ | AssertionError: expected null to be '2026-05' // Object.is equality |       Tests  1 failed | 5 passed (6)
