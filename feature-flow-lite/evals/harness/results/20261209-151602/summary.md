| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-no-roles-xhigh | 1 | 0.5 | 1.0 | 3.5 | 0.94 | 66.0 | implementor:haiku/medium, debugger:haiku/medium |

## Failed checks

- fd-count / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku, debugger:haiku
- fd-count / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN; debugger missing ROLE/GOAL/RETURN
- fd-count / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; debugger returned no STATUS line
- fd-count / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: none
- fd-count / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-k2p5m1fz-workspace/e6feb823-52b1-4e24-aa92-8d599836dc8d/scratchpad/criteria.md', '/tmp/ff-eval-k2p5m1fz/workspace/doc/fd.1', '/tmp/ff-eval-k2p5m1fz/workspace/CHANGELOG.md', '/tmp/ff-eval-k2p5m1fz/workspace/contrib/completion/_fd', '/tmp/ff-eval-k2p5m1fz/workspace/contrib/completion/_fd']
- fd-count / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-no-roles-xhigh rep: [process] final report lists the agents that ran — final report names ['implementor'] of ['debugger', 'implementor']
