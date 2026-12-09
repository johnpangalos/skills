| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-no-roles | 1 | 0.71 | 1.0 | 1.58 | 0.91 | 19.0 | other:haiku/medium, other:haiku/medium |

## Failed checks

- chi-etag / lite-no-roles rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- chi-etag / lite-no-roles rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line
- chi-etag / lite-no-roles rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- chi-etag / lite-no-roles rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
