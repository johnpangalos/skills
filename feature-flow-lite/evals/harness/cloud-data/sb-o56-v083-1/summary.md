| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| sqlite-utils-before-swap | o56-v083 | 1 | 0.57 | 1.0 | 2.74 | 1.0 | 17.0 | other:opus/- |

## Failed checks

- sqlite-utils-before-swap / o56-v083 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- sqlite-utils-before-swap / o56-v083 rep: [process] roles run on their roster models — off-roster: other:opus
- sqlite-utils-before-swap / o56-v083 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- sqlite-utils-before-swap / o56-v083 rep: [process] subagents return the result template — other returned no STATUS line
- sqlite-utils-before-swap / o56-v083 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- sqlite-utils-before-swap / o56-v083 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
