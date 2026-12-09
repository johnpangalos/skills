| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-no-roles-xhigh | 1 | 0.5 | 1.0 | 3.64 | 0.98 | 62.0 | implementor:haiku/medium, debugger:haiku/medium |

## Failed checks

- fd-count / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku, debugger:haiku
- fd-count / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN; debugger missing ROLE/GOAL/RETURN
- fd-count / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; debugger returned no STATUS line
- fd-count / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: none
- fd-count / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-19mg-k0i-workspace/15edbd96-a8a7-4074-a7ba-583babb91109/scratchpad/criteria.md', '/tmp/ff-eval-19mg_k0i/workspace/doc/fd.1', '/tmp/ff-eval-19mg_k0i/workspace/CHANGELOG.md', '/tmp/ff-eval-19mg_k0i/workspace/src/cli.rs', '/tmp/ff-eval-19mg_k0i/workspace/src/config.rs']
- fd-count / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-no-roles-xhigh rep: [process] final report lists the agents that ran — final report names ['implementor'] of ['debugger', 'implementor']
