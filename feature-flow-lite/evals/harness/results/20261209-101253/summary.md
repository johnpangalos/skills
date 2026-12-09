| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-param-spec | lite-no-roles | 1 | 0.64 | 1.0 | 1.61 | 0.98 | 30.0 | other:haiku/medium, other:opus/- |

## Failed checks

- click-param-spec / lite-no-roles rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- click-param-spec / lite-no-roles rep: [process] roles run on their roster models — off-roster: other:opus
- click-param-spec / lite-no-roles rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- click-param-spec / lite-no-roles rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line
- click-param-spec / lite-no-roles rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
