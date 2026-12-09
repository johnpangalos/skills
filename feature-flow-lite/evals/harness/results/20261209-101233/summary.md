| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-param-spec | lite-shipped-0.6 | 1 | 0.71 | 1.0 | 1.26 | 0.93 | 20.0 | investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm |

## Failed checks

- click-param-spec / lite-shipped-0.6 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL; implementor missing GOAL
- click-param-spec / lite-shipped-0.6 rep: [process] subagents return the result template — investigator returned 43 lines
- click-param-spec / lite-shipped-0.6 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- click-param-spec / lite-shipped-0.6 rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-6is_zdx5/workspace/CHANGES.md']
