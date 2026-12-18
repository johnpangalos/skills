| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-mount-routes | lite-0.7-codereview | 3 | 0.86 | 1.0 | 1.29 | 0.99 | 21.33 | none; none; other:haiku/medium |
| chi-mount-routes | lite-article-nofreeze | 3 | 0.86 | 1.0 | 1.43 | 0.92 | 18.67 | none; other:haiku/medium; none |
| click-duration | lite-0.7-codereview | 3 | 0.71 | 1.0 | 1.78 | 0.99 | 36.0 | implementor:haiku/medium; other:haiku/medium; other:haiku/medium |
| click-duration | lite-article-nofreeze | 3 | 0.67 | 1.0 | 1.77 | 0.99 | 30.33 | implementor:haiku/medium; other:haiku/medium; implementor:haiku/medium |
| fd-count | lite-0.7-codereview | 3 | 0.64 | 0.95 | 1.71 | 0.99 | 37.33 | debugger:haiku/medium; debugger:haiku/medium; debugger:haiku/medium |
| fd-count | lite-article-nofreeze | 3 | 0.62 | 1.0 | 1.71 | 0.99 | 31.0 | debugger:haiku/medium; implementor:haiku/medium; implementor:haiku/medium |

## Failed checks

- fd-count / lite-article-nofreeze rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-article-nofreeze rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-article-nofreeze rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-article-nofreeze rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- fd-count / lite-article-nofreeze rep: [process] roles run on their roster models — off-roster: implementor:haiku
- fd-count / lite-article-nofreeze rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- fd-count / lite-article-nofreeze rep: [process] subagents return the result template — implementor returned no STATUS line
- fd-count / lite-article-nofreeze rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-ry163x5h/workspace/contrib/completion/_fd']
- fd-count / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-article-nofreeze rep: [process] roles run on their roster models — off-roster: implementor:haiku
- fd-count / lite-article-nofreeze rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- fd-count / lite-article-nofreeze rep: [process] subagents return the result template — implementor returned no STATUS line
- fd-count / lite-article-nofreeze rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-hfu8tzrw/workspace/src/walk.rs', '/tmp/ff-eval-hfu8tzrw/workspace/src/walk.rs']
- fd-count / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-article-nofreeze rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- fd-count / lite-0.7-codereview rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-0.7-codereview rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-0.7-codereview rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-0.7-codereview rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- fd-count / lite-0.7-codereview rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-0.7-codereview rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-0.7-codereview rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-0.7-codereview rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- fd-count / lite-0.7-codereview rep: [outcome] hidden --count tests pass — ok   --max-results caps a large count |  | 2 failed
- fd-count / lite-0.7-codereview rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-0.7-codereview rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-0.7-codereview rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-0.7-codereview rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- chi-mount-routes / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-article-nofreeze rep: [process] handoff prompts use the template — other missing ROLE/GOAL
- chi-mount-routes / lite-article-nofreeze rep: [process] subagents return the result template — other returned no STATUS line
- chi-mount-routes / lite-article-nofreeze rep: [process] stages announced before the first spawn — stage words before first spawn: ['revie']
- chi-mount-routes / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-0.7-codereview rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- chi-mount-routes / lite-0.7-codereview rep: [process] subagents return the result template — other returned no STATUS line
- chi-mount-routes / lite-0.7-codereview rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-mount-routes / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article-nofreeze rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-article-nofreeze rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- click-duration / lite-article-nofreeze rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article-nofreeze rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- click-duration / lite-article-nofreeze rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- click-duration / lite-article-nofreeze rep: [process] subagents return the result template — other returned no STATUS line
- click-duration / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article-nofreeze rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-article-nofreeze rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN
- click-duration / lite-article-nofreeze rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-article-nofreeze rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-k5eboelv/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-k5eboelv/workspace/src/click/types.py']
- click-duration / lite-article-nofreeze rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article-nofreeze rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- click-duration / lite-0.7-codereview rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-0.7-codereview rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- click-duration / lite-0.7-codereview rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-0.7-codereview rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-vl8bofud/workspace/tests/test_types/test_Duration.py']
- click-duration / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-0.7-codereview rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- click-duration / lite-0.7-codereview rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- click-duration / lite-0.7-codereview rep: [process] subagents return the result template — other returned no STATUS line
- click-duration / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-0.7-codereview rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- click-duration / lite-0.7-codereview rep: [process] subagents return the result template — other returned no STATUS line
- click-duration / lite-0.7-codereview rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
