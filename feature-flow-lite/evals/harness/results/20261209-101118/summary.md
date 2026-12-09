| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| click-duration | lite-shipped-0.6 | 1 | 0.71 | 1.0 | 2.08 | 0.95 | 28.0 | investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm |

## Failed checks

- click-duration / lite-shipped-0.6 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL; reviewer missing GOAL; reviewer missing GOAL
- click-duration / lite-shipped-0.6 rep: [process] subagents return the result template — implementor returned 44 lines; reviewer returned 45 lines
- click-duration / lite-shipped-0.6 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- click-duration / lite-shipped-0.6 rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-iq1omk05-workspace/e5fea715-7f37-4f6d-bfae-b2eb2275483a/scratchpad/criteria.md']
