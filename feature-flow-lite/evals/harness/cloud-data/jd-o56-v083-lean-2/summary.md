| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| just-dotenv-attribute | o56-v083-lean | 1 | 0.57 | 1.0 | 2.38 | 1.0 | 21.0 | other:opus/- |

## Failed checks

- just-dotenv-attribute / o56-v083-lean rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- just-dotenv-attribute / o56-v083-lean rep: [process] roles run on their roster models — off-roster: other:opus
- just-dotenv-attribute / o56-v083-lean rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- just-dotenv-attribute / o56-v083-lean rep: [process] subagents return the result template — other returned no STATUS line
- just-dotenv-attribute / o56-v083-lean rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- just-dotenv-attribute / o56-v083-lean rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
