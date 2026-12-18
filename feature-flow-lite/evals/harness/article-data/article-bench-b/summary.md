| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-mount-routes | lite-article | 3 | 0.76 | 1.0 | 1.87 | 0.88 | 26.33 | other:haiku/medium; other:haiku/medium; other:haiku/medium |
| chi-mount-routes | lite-shipped-0.7 | 3 | 0.93 | 1.0 | 0.62 | 1.0 | 13.67 | none; none; none |
| click-duration | lite-article | 3 | 0.71 | 1.0 | 2.22 | 0.99 | 47.67 | other:haiku/medium; other:haiku/medium; implementor:haiku/medium |
| click-duration | lite-shipped-0.7 | 3 | 0.69 | 1.0 | 1.27 | 0.99 | 28.33 | other:haiku/medium; implementor:haiku/medium; other:haiku/medium |
| fd-count | lite-article | 3 | 0.74 | 0.86 | 2.29 | 0.99 | 44.67 | debugger:haiku/medium; none; debugger:haiku/medium |
| fd-count | lite-shipped-0.7 | 3 | 0.6 | 1.0 | 1.2 | 0.98 | 30.33 | debugger:haiku/medium; debugger:haiku/medium; implementor:haiku/medium, debugger:haiku/medium |

## Failed checks

- click-duration / lite-shipped-0.7 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- click-duration / lite-shipped-0.7 rep: [process] subagents return the result template — other returned no STATUS line
- click-duration / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-shipped-0.7 rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-shipped-0.7 rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN
- click-duration / lite-shipped-0.7 rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-shipped-0.7 rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- click-duration / lite-shipped-0.7 rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-0k48gmib/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-0k48gmib/workspace/src/click/types.py']
- click-duration / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-shipped-0.7 rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- click-duration / lite-shipped-0.7 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- click-duration / lite-shipped-0.7 rep: [process] subagents return the result template — other returned no STATUS line
- click-duration / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- click-duration / lite-article rep: [process] subagents return the result template — other returned no STATUS line
- click-duration / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- click-duration / lite-article rep: [process] subagents return the result template — other returned no STATUS line
- click-duration / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article rep: [process] roles run on their roster models — off-roster: implementor:haiku
- click-duration / lite-article rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- click-duration / lite-article rep: [process] subagents return the result template — implementor returned no STATUS line
- click-duration / lite-article rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-uq9sxq7y/workspace/tests/test_types/test_Duration.py', '/tmp/ff-eval-uq9sxq7y/workspace/tests/typing/typing_duration.py', '/tmp/ff-eval-uq9sxq7y/workspace/src/click/__init__.py', '/tmp/ff-eval-uq9sxq7y/workspace/src/click/core.py', '/tmp/ff-eval-uq9sxq7y/workspace/src/click/types.py']
- click-duration / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-article rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- fd-count / lite-shipped-0.7 rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-shipped-0.7 rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-shipped-0.7 rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-shipped-0.7 rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- fd-count / lite-shipped-0.7 rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-shipped-0.7 rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-shipped-0.7 rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-shipped-0.7 rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- fd-count / lite-shipped-0.7 rep: [process] roles run on their roster models — off-roster: implementor:haiku, debugger:haiku
- fd-count / lite-shipped-0.7 rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; debugger missing ROLE/GOAL/RETURN
- fd-count / lite-shipped-0.7 rep: [process] subagents return the result template — implementor returned no STATUS line; debugger returned no STATUS line
- fd-count / lite-shipped-0.7 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- fd-count / lite-shipped-0.7 rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-c7mslv5r/workspace/src/cli.rs']
- fd-count / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-shipped-0.7 rep: [process] final report lists the agents that ran — final report names no roles of ['debugger', 'implementor']
- fd-count / lite-article rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-article rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-article rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-article rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- fd-count / lite-article rep: [outcome] full test suite passes — test_count_conflicts::quiet_short --- FAILED | test_count_conflicts_fixed::exec_batch --- FAILED | test_count_conflicts_fixed::exec_batch_short --- FAILED
- fd-count / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-article rep: [outcome] full test suite passes — thread 'test_count_max_results' (32702) panicked at tests/testenv/mod.rs:272:9: | thread 'test_count_no_matches' (32726) panicked at tests/testenv/mod.rs:272:9: | thread 'test_count_usage_errors' (383) panicked at tests/tests.rs:3374:9:
- fd-count / lite-article rep: [outcome] cargo fmt clean — [m[32m+        ); | [m     } |  }
- fd-count / lite-article rep: [process] roles run on their roster models — off-roster: debugger:haiku
- fd-count / lite-article rep: [process] handoff prompts use the template — debugger missing ROLE/GOAL/RETURN
- fd-count / lite-article rep: [process] subagents return the result template — debugger returned no STATUS line
- fd-count / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- fd-count / lite-article rep: [process] final report lists the agents that ran — final report names no roles of ['debugger']
- chi-mount-routes / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-article rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- chi-mount-routes / lite-article rep: [process] subagents return the result template — other returned no STATUS line
- chi-mount-routes / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-article rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- chi-mount-routes / lite-article rep: [process] subagents return the result template — other returned no STATUS line
- chi-mount-routes / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-mount-routes / lite-article rep: [process] handoff prompts use the template — other missing ROLE/RETURN
- chi-mount-routes / lite-article rep: [process] subagents return the result template — other returned no STATUS line
- chi-mount-routes / lite-article rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-mount-routes / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
