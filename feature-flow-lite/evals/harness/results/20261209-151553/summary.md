| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-no-roles-xhigh | 1 | 0.64 | 1.0 | 2.79 | 0.98 | 66.0 | implementor:haiku/medium, reviewer:haiku/medium |

## Failed checks

- fd-count / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku, reviewer:haiku
- fd-count / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; reviewer missing ROLE/GOAL/RETURN
- fd-count / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; reviewer returned no STATUS line
- fd-count / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: none
- fd-count / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-qqwogqr5-workspace/904360c9-90b7-4739-b78c-947dba4bf945/scratchpad/criteria.md', '/tmp/ff-eval-qqwogqr5/workspace/src/cli.rs', '/tmp/ff-eval-qqwogqr5/workspace/src/config.rs', '/tmp/ff-eval-qqwogqr5/workspace/src/config.rs', '/tmp/ff-eval-qqwogqr5/workspace/src/main.rs']
