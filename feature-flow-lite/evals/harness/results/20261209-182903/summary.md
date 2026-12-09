| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-0.7-high | 1 | 0.57 | 1.0 | 1.42 | 0.98 | 30.0 | implementor:haiku/medium |

## Failed checks

- click-duration / lite-0.7-high rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-0.7-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN
- click-duration / lite-0.7-high rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-0.7-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-qatq1p7f/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-qatq1p7f/workspace/src/click/types.py', '/tmp/ff-eval-qatq1p7f/workspace/docs/parameter-types.md', '/tmp/ff-eval-qatq1p7f/workspace/docs/parameter-types.md', '/tmp/ff-eval-qatq1p7f/workspace/docs/api.md']
- click-duration / lite-0.7-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-0.7-high rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
