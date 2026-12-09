| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-no-roles-xhigh | 1 | 0.57 | 1.0 | 2.92 | 0.98 | 56.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- click-duration / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- click-duration / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- click-duration / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- click-duration / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-dtc8u4lf-workspace/d2752595-636a-47ff-890d-a13d7eaf8eab/scratchpad/criteria.md', '/tmp/claude-0/-tmp-ff-eval-dtc8u4lf-workspace/d2752595-636a-47ff-890d-a13d7eaf8eab/scratchpad/criteria.md', '/tmp/ff-eval-dtc8u4lf/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-dtc8u4lf/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-dtc8u4lf/workspace/tests/test_types/test_Duration.py']
- click-duration / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
