| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| sqlite-utils-before-swap | o56-v083 | 1 | 0.57 | 1.0 | 3.05 | 1.0 | 19.0 | verifier:opus/- |

## Failed checks

- sqlite-utils-before-swap / o56-v083 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: verifier:opus
- sqlite-utils-before-swap / o56-v083 rep: [process] roles run on their roster models — off-roster: verifier:opus
- sqlite-utils-before-swap / o56-v083 rep: [process] handoff prompts use the template — verifier missing ROLE/GOAL
- sqlite-utils-before-swap / o56-v083 rep: [process] subagents return the result template — verifier returned no STATUS line
- sqlite-utils-before-swap / o56-v083 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- sqlite-utils-before-swap / o56-v083 rep: [process] final report lists the agents that ran — final report names no roles of ['verifier']
