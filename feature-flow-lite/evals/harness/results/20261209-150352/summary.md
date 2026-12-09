| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-param-spec | lite-no-roles-high | 1 | 0.5 | 1.0 | 1.81 | 0.97 | 33.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- click-param-spec / lite-no-roles-high rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-param-spec / lite-no-roles-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- click-param-spec / lite-no-roles-high rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- click-param-spec / lite-no-roles-high rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- click-param-spec / lite-no-roles-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-8llnyykd/workspace/CHANGES.md', '/tmp/ff-eval-8llnyykd/workspace/docs/upgrade-guides.md', '/tmp/ff-eval-8llnyykd/workspace/docs/parameters.md']
- click-param-spec / lite-no-roles-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-param-spec / lite-no-roles-high rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
