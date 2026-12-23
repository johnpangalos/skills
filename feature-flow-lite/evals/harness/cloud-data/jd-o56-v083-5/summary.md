| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| just-dotenv-attribute | o56-v083 | 1 | 0.57 | 1.0 | 2.66 | 1.0 | 27.0 | other:opus/- |

## Failed checks

- just-dotenv-attribute / o56-v083 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- just-dotenv-attribute / o56-v083 rep: [process] roles run on their roster models — off-roster: other:opus
- just-dotenv-attribute / o56-v083 rep: [process] handoff prompts use the template — other missing ROLE/GOAL
- just-dotenv-attribute / o56-v083 rep: [process] subagents return the result template — other returned no STATUS line
- just-dotenv-attribute / o56-v083 rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- just-dotenv-attribute / o56-v083 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
