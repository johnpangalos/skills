| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-build | 1 | 0.64 | 0.91 | 4.17 | 0.57 | 27.0 | other:haiku/low, implementor:haiku/medium, implementor:haiku/medium, implementor:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-build rep: [process] roles run on their roster models — off-roster: implementor:haiku, implementor:haiku, implementor:haiku
- comp0-pickers / o56-haiku-build rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL
- comp0-pickers / o56-haiku-build rep: [process] subagents return the result template — other returned no STATUS line; implementor returned no STATUS line; implementor returned no STATUS line; implementor returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-build rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-build rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-haiku-build rep: [outcome] hidden keyboard and APG tests pass (Chromium) — VitestBrowserElementError: Cannot find element with locator: getByRole('button', { name: /^W04/ }) | Caused by: Error: Matcher did not succeed in time. |       Tests  2 failed | 29 passed (31)
