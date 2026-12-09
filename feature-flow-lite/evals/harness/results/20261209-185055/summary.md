| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-param-spec | lite-0.7-xhigh | 1 | 0.5 | 1.0 | 2.8 | 0.98 | 59.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- click-param-spec / lite-0.7-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-param-spec / lite-0.7-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- click-param-spec / lite-0.7-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- click-param-spec / lite-0.7-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: none
- click-param-spec / lite-0.7-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-2vtrgjia-workspace/4abd2629-0596-4505-8e53-42c53d75a51b/scratchpad/criteria.md', '/tmp/ff-eval-2vtrgjia/workspace/src/click/core.py', '/tmp/ff-eval-2vtrgjia/workspace/src/click/core.py', '/tmp/ff-eval-2vtrgjia/workspace/src/click/core.py', '/tmp/ff-eval-2vtrgjia/workspace/src/click/core.py']
- click-param-spec / lite-0.7-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-param-spec / lite-0.7-xhigh rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
