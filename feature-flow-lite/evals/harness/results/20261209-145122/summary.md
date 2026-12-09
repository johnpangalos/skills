| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-no-roles-xhigh | 1 | 0.64 | 1.0 | 2.43 | 0.98 | 40.0 | implementor:haiku/medium, reviewer:haiku/medium |

## Failed checks

- click-duration / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku, reviewer:haiku
- click-duration / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/RETURN/ACCEPTANCE CRITERIA; reviewer missing ROLE/GOAL/RETURN
- click-duration / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; reviewer returned no STATUS line
- click-duration / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-i-kdq6aa-workspace/d15d7d42-545c-4327-aa17-2f6349145367/scratchpad/criteria.md', '/tmp/claude-0/-tmp-ff-eval-i-kdq6aa-workspace/d15d7d42-545c-4327-aa17-2f6349145367/scratchpad/duration_impl.py', '/tmp/ff-eval-i_kdq6aa/workspace/docs/parameter-types.md', '/tmp/ff-eval-i_kdq6aa/workspace/docs/parameter-types.md', '/tmp/ff-eval-i_kdq6aa/workspace/docs/api.md']
- click-duration / lite-no-roles-xhigh rep: [process] final report lists the agents that ran — final report names ['implementor'] of ['implementor', 'reviewer']
