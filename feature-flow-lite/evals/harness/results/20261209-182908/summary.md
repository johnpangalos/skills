| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-0.7-high | 1 | 0.57 | 0.83 | 1.49 | 0.98 | 29.0 | implementor:haiku/medium, implementor:haiku/medium |

## Failed checks

- click-duration / lite-0.7-high rep: [process] roles run on their roster models — off-roster: implementor:haiku, implementor:haiku
- click-duration / lite-0.7-high rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; implementor missing ROLE/GOAL/RETURN
- click-duration / lite-0.7-high rep: [process] subagents return the result template — implementor returned no STATUS line; implementor returned no STATUS line
- click-duration / lite-0.7-high rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- click-duration / lite-0.7-high rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-7tnvstlr-workspace/0642c03a-6f34-4cb7-8508-b2674ed21641/scratchpad/criteria.md', '/tmp/ff-eval-7tnvstlr/workspace/src/click/types.py', '/tmp/ff-eval-7tnvstlr/workspace/src/click/types.py', '/tmp/ff-eval-7tnvstlr/workspace/src/click/types.py', '/tmp/ff-eval-7tnvstlr/workspace/src/click/types.py']
- click-duration / lite-0.7-high rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- click-duration / lite-0.7-high rep: [outcome] hidden Duration tests pass — =========================== short test summary info ============================ | FAILED tests/test_zz_duration_hidden.py::test_bounds_shown_in_help_like_intrange | 1 failed, 34 passed in 0.05s
