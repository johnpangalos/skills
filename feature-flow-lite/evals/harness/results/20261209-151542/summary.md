| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| fd-count | lite-no-roles-xhigh | 1 | 0.57 | 1.0 | 2.56 | 0.98 | 57.0 | implementor:haiku/medium, other:haiku/medium |

## Failed checks

- fd-count / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku
- fd-count / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- fd-count / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; other returned no STATUS line
- fd-count / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: none
- fd-count / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-4pwta8b5-workspace/233230f3-7045-4a7b-8ea7-a032f1cb2ab5/scratchpad/criteria.md', '/tmp/ff-eval-4pwta8b5/workspace/CHANGELOG.md', '/tmp/ff-eval-4pwta8b5/workspace/doc/fd.1', '/tmp/ff-eval-4pwta8b5/workspace/contrib/completion/_fd', '/tmp/ff-eval-4pwta8b5/workspace/src/cli.rs']
- fd-count / lite-no-roles-xhigh rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
