| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| just-dotenv-attribute | o56-v083 | 1 | 0.57 | 1.0 | 2.83 | 1.0 | 25.0 | debugger:opus/- |

## Failed checks

- just-dotenv-attribute / o56-v083 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: debugger:opus
- just-dotenv-attribute / o56-v083 rep: [process] roles run on their roster models — off-roster: debugger:opus
- just-dotenv-attribute / o56-v083 rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL
- just-dotenv-attribute / o56-v083 rep: [process] subagents return the result template — debugger returned no STATUS line
- just-dotenv-attribute / o56-v083 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- just-dotenv-attribute / o56-v083 rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
