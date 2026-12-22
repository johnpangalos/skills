| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-map-tests | 1 | 0.64 | 0.91 | 3.95 | 0.83 | 31.0 | summarizer:haiku/low, other:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-map-tests rep: [process] handoff prompts use the template — summarizer missing ROLE/GOAL/RETURN; other missing ROLE/GOAL; other missing ROLE/GOAL
- comp0-pickers / o56-haiku-map-tests rep: [process] subagents return the result template — summarizer returned no STATUS line; other returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-map-tests rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-map-tests rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-haiku-map-tests rep: [process] final report lists the agents that ran — final report names no roles of ['summarizer']
- comp0-pickers / o56-haiku-map-tests rep: [outcome] hidden keyboard and APG tests pass (Chromium) — VitestBrowserElementError: Cannot find element with locator: getByRole('button', { name: /^W04/ }) | Caused by: Error: Matcher did not succeed in time. |       Tests  2 failed | 29 passed (31)
