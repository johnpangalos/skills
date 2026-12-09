| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-0.7-xhigh | 1 | 0.57 | 1.0 | 1.98 | 0.99 | 36.0 | implementor:haiku/medium |

## Failed checks

- click-duration / lite-0.7-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-0.7-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN
- click-duration / lite-0.7-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-0.7-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-v2srzhvr/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-v2srzhvr/workspace/tests/test_info_dict.py', '/tmp/ff-eval-v2srzhvr/workspace/tests/test_info_dict.py', '/tmp/ff-eval-v2srzhvr/workspace/tests/typing/typing_duration.py', '/tmp/ff-eval-v2srzhvr/workspace/src/click/types.py']
- click-duration / lite-0.7-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-0.7-xhigh rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
