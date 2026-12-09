| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-no-roles | 1 | 0.57 | 1.0 | 1.2 | 0.98 | 22.0 | implementor:haiku/medium |

## Failed checks

- click-duration / lite-no-roles rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-no-roles rep: [process] handoff prompts use the template — implementor missing ROLE/RETURN
- click-duration / lite-no-roles rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-no-roles rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-ipj10izf/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-ipj10izf/workspace/src/click/types.py']
- click-duration / lite-no-roles rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-no-roles rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
