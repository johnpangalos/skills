| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-0.7-xhigh | 1 | 0.57 | 1.0 | 3.25 | 0.98 | 63.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- click-duration / lite-0.7-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-0.7-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- click-duration / lite-0.7-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- click-duration / lite-0.7-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- click-duration / lite-0.7-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-424f38go-workspace/0a17ed04-b727-4c4f-a5e0-be82d4356b65/scratchpad/criteria.md', '/tmp/ff-eval-424f38go/workspace/src/click/types.py', '/tmp/ff-eval-424f38go/workspace/src/click/types.py', '/tmp/ff-eval-424f38go/workspace/src/click/types.py', '/tmp/ff-eval-424f38go/workspace/src/click/types.py']
- click-duration / lite-0.7-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
